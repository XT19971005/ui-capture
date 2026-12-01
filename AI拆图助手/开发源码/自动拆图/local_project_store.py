"""Explicit saves only: atomic project files, bounded deduplicated bodies, cheap lists."""
import base64, codecs, gzip, hashlib, io, json, os, re, tempfile, threading, time, uuid, zlib
from pathlib import Path
from image_wire import decode_job, measure, IMAGE_FIELDS, MAX_HTTP_BYTES, MAX_IMAGES

HEADER_LIMIT=65536
PROJECT_EXTENSION='.aisplit-project'
INTERACTION_PROJECT_EXTENSION='.aiinteraction-project'
LEGACY_PROJECT_EXTENSION='.shijie-project'
_STORE_LOCKS={}
_STORE_LOCKS_GUARD=threading.Lock()
class ProjectConflict(ValueError):pass


def project_kind(kind,doc):
 if kind!='image' or not isinstance(doc,dict):return kind
 plan=doc.get('_interactionProject')
 if doc.get('_interactionWorkspace') is True or isinstance(plan,dict) and type(plan.get('version')) is int and plan['version']==1 and isinstance(plan.get('behaviors'),list):
  return 'interaction'
 return 'image'


def legacy_project_kind(stream):
 # The packed job precedes the image table. Inspect the document without
 # loading or decoding image bytes into the library listing.
 with gzip.GzipFile(fileobj=stream,mode='rb') as body:
  utf8=codecs.getincrementaldecoder('utf-8')()
  decoder=json.JSONDecoder()
  text='';received=0;job_start=None
  while received<MAX_HTTP_BYTES:
   chunk=body.read(min(max(16384,received),MAX_HTTP_BYTES-received))
   if not chunk:return 'image'
   received+=len(chunk);text+=utf8.decode(chunk)
   if job_start is None:
    start=len(text)-len(text.lstrip())
    if re.match(r'\{\s*"wireFormat"',text[start:]):
     marker=re.search(r'"job"\s*:\s*',text)
     if not marker:continue
     job_start=marker.end()
    else:job_start=start
   try:record,_=decoder.raw_decode(text,job_start)
   except json.JSONDecodeError:continue
   return project_kind('image',record.get('doc')) if isinstance(record,dict) else 'image'
 return 'image'


def _windows_replace_is_locked(source, destination):
 # MoveFileEx may report access denied (5) for a reader denying DELETE sharing.
 # Probe the required access to distinguish that from genuine ACL/read-only errors.
 import ctypes
 from ctypes import wintypes
 kernel=ctypes.WinDLL('kernel32',use_last_error=True)
 kernel.CreateFileW.argtypes=[wintypes.LPCWSTR,wintypes.DWORD,wintypes.DWORD,ctypes.c_void_p,wintypes.DWORD,wintypes.DWORD,wintypes.HANDLE]
 kernel.CreateFileW.restype=wintypes.HANDLE
 kernel.CloseHandle.argtypes=[wintypes.HANDLE];kernel.CloseHandle.restype=wintypes.BOOL
 kernel.GetFileAttributesW.argtypes=[wintypes.LPCWSTR];kernel.GetFileAttributesW.restype=wintypes.DWORD
 attributes=kernel.GetFileAttributesW(str(destination))
 if attributes!=0xFFFFFFFF and attributes & (1|0x10):return False
 locked=False;destination_accessible=False
 for path in (source,destination):
  handle=kernel.CreateFileW(str(path),0x00010000,1|2|4,None,3,0,None)
  if handle==ctypes.c_void_p(-1).value:
   code=ctypes.get_last_error()
   if code in (32,33):locked=True
   elif code!=2:return False
  else:
   kernel.CloseHandle(handle)
   if path==destination:destination_accessible=True
 # A short-lived reader may have closed between replace and this probe.
 return locked or destination_accessible

def atomic_replace(source, destination):
 """Retry only transient Windows reader locks, keeping the same complete temp file."""
 deadline=time.monotonic()+2.0
 delay=0.01
 while True:
  try:
   os.replace(source,destination)
   return
  except OSError as error:
   if os.name!='nt':raise
   code=getattr(error,'winerror',None)
   if code not in (32,33) and not (code==5 and _windows_replace_is_locked(source,destination)):raise
   remaining=deadline-time.monotonic()
   if remaining<=0:raise
   time.sleep(min(delay,remaining))
   delay=min(delay*2,0.1)

def _windows_read_is_transient(path):
 import ctypes
 from ctypes import wintypes
 kernel=ctypes.WinDLL('kernel32',use_last_error=True)
 kernel.CreateFileW.argtypes=[wintypes.LPCWSTR,wintypes.DWORD,wintypes.DWORD,ctypes.c_void_p,wintypes.DWORD,wintypes.DWORD,wintypes.HANDLE]
 kernel.CreateFileW.restype=wintypes.HANDLE
 kernel.CloseHandle.argtypes=[wintypes.HANDLE]
 handle=kernel.CreateFileW(str(path),0x80000000,1|2|4,None,3,0,None)
 if handle==ctypes.c_void_p(-1).value:return ctypes.get_last_error() in (32,33)
 kernel.CloseHandle(handle)
 return True # The replace window ended before the access probe.

def read_json_atomic(path):
 """Read one complete snapshot, retrying only verified transient Windows access."""
 deadline=time.monotonic()+2.0;delay=0.01
 while True:
  try:return json.loads(Path(path).read_text(encoding='utf8'))
  except OSError as error:
   if os.name!='nt':raise
   code=getattr(error,'winerror',None)
   denied=code==5 or (code is None and isinstance(error,PermissionError) and error.errno==13)
   if code not in (32,33) and not (denied and _windows_read_is_transient(path)):raise
   remaining=deadline-time.monotonic()
   if remaining<=0:raise
   time.sleep(min(delay,remaining));delay=min(delay*2,0.1)

def pack_record(record):
 images=[];indexes={}
 def walk(value,key=None):
  if isinstance(value,str) and key in IMAGE_FIELDS and value.startswith('data:image/'):
   if value not in indexes:
    if len(images)>=MAX_IMAGES:raise ValueError('工程独立图片数量超过4096限制，原工程已保留')
    indexes[value]=len(images);images.append(value)
   return {'$image':indexes[value]}
  if isinstance(value,dict):
   if '$image' in value:raise ValueError('工程包含保留的图片引用字段')
   return {k:walk(v,k) for k,v in value.items()}
  if isinstance(value,list):return [walk(v) for v in value]
  return value
 return {'wireFormat':'shijie-image-table','wireVersion':1,'job':walk(record),'images':images}

class LocalProjectStore:
 def __init__(self,root):
  self.root=Path(root)
  self._legacy_kinds={}
  with _STORE_LOCKS_GUARD:self.lock=_STORE_LOCKS.setdefault(os.path.normcase(str(self.root.resolve())),threading.RLock())
 def _legacy_path(self,ident):
  if not isinstance(ident,str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,160}',ident):raise ValueError('工程标识无效')
  path=self.root/(hashlib.sha256(ident.encode('utf8')).hexdigest()+'.shijie-project')
  if path.resolve().parent!=self.root.resolve():raise ValueError('工程路径无效')
  return path
 def _entries(self):
  if not self.root.exists():return
  for path in self.root.iterdir():
   if path.suffix.lower() not in (PROJECT_EXTENSION,INTERACTION_PROJECT_EXTENSION,LEGACY_PROJECT_EXTENSION):continue
   if path.is_symlink() or path.resolve().parent!=self.root.resolve():continue
   try:
    with path.open('rb') as stream:meta=self._header(stream)
    self._legacy_path(meta.get('id'))
    yield path,meta
   except (OSError,ValueError,TypeError):continue
 def path(self,ident):
  legacy=self._legacy_path(ident)
  matches=[(p,m) for p,m in self._entries() if m['id']==ident]
  return max(matches,key=lambda pair:(pair[1]['updated'],pair[0].name))[0] if matches else legacy
 def _destination(self,title,current,rename_legacy=False,kind='image'):
  extension=INTERACTION_PROJECT_EXTENSION if kind=='interaction' else PROJECT_EXTENSION
  if kind!='interaction' and current.exists() and current.suffix.lower()==LEGACY_PROJECT_EXTENSION and not rename_legacy:return current
  name=re.sub(r'[<>:"/\\|?*\x00-\x1f]','_',title).strip(' .')[:80].rstrip(' .') or '未命名工程'
  if re.fullmatch(r'(?i:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])',name.split('.')[0].rstrip(' ')):name='工程_'+name
  index=1
  while True:
   path=self.root/(name+('' if index==1 else f'（{index}）')+extension)
   if path.resolve().parent!=self.root.resolve():raise ValueError('工程路径无效')
   if not path.exists() or os.path.normcase(str(path))==os.path.normcase(str(current)):return path
   index+=1
 def _header(self,stream):
  line=stream.readline(HEADER_LIMIT+1)
  if len(line)>HEADER_LIMIT or not line.endswith(b'\n'):raise ValueError('本地工程索引损坏')
  meta=json.loads(line)
  if not isinstance(meta,dict) or meta.get('storageVersion')!='local-disk-v1':raise ValueError('本地工程格式无效')
  if not isinstance(meta.get('updated'),int) or not isinstance(meta.get('title'),str):raise ValueError('本地工程索引无效')
  if not isinstance(meta.get('persistedVersion'),str) or not meta['persistedVersion'] or len(meta['persistedVersion'])>160:raise ValueError('本地工程版本索引损坏；原文件已保留')
  return meta
 def list(self):
  with self.lock:
   entries={}
   seen_legacy=set()
   for path,meta in self._entries():
    if meta.get('kind')=='image' and meta.get('projectTypeVersion')!=1:
     seen_legacy.add(path)
     try:
      stat=path.stat()
      stamp=(stat.st_mtime_ns,stat.st_size,meta['persistedVersion'])
      cached=self._legacy_kinds.get(path)
      if cached is None or cached[0]!=stamp:
       with path.open('rb') as stream:
        self._header(stream)
        cached=(stamp,legacy_project_kind(stream))
       self._legacy_kinds[path]=cached
      meta={**meta,'kind':cached[1]}
     except (OSError,EOFError,ValueError,zlib.error):
      pass
    old=entries.get(meta['id'])
    if old is None or (meta['updated'],path.name)>(old[1]['updated'],old[0].name):entries[meta['id']]=(path,meta)
   self._legacy_kinds={p:v for p,v in self._legacy_kinds.items() if p in seen_legacy}
   return sorted((meta for _,meta in entries.values()),key=lambda p:p['updated'],reverse=True)
 def get(self,ident,wire=False):
  with self.lock,self.path(ident).open('rb') as stream:
   meta=self._header(stream)
   if meta.get('id')!=ident:raise ValueError('本地工程索引不匹配')
   try:
    with gzip.GzipFile(fileobj=stream,mode='rb') as body:raw=body.read(MAX_HTTP_BYTES+1)
   except (EOFError,gzip.BadGzipFile,zlib.error):raise ValueError('本地工程压缩内容损坏或不完整；原文件已保留，请导入有效工程副本') from None
   if len(raw)>MAX_HTTP_BYTES:raise ValueError('工程文件超过容量限制')
   packed=json.loads(raw);record=decode_job(packed)
   if record.get('id')!=ident:raise ValueError('本地工程内容不匹配')
   kind=project_kind(record.get('kind'),record.get('doc'))
   if kind=='interaction':
    record['kind']=kind
    if wire:packed['job']['kind']=kind
   return packed if wire else record
 def decode_save_request(self,ident,packed):
  if not isinstance(packed,dict) or 'baseProjectVersion' not in packed:
   return decode_job(packed),0
  version=packed.pop('baseProjectVersion')
  job=packed.get('job');images=packed.get('images')
  if not isinstance(version,str) or not version or not isinstance(job,dict) or job.get('id')!=ident or job.get('_expectedVersion')!=version or not isinstance(images,list) or len(images)>MAX_IMAGES:
   raise ValueError('工程增量保存参数无效')
  prior=self.get(ident)
  if prior.get('persistedVersion')!=version:raise ProjectConflict('工程版本已改变，请重新打开后保存')
  doc=prior['doc'];nodes=doc.get('nodes',[])
  slots=[doc.get('source'),doc.get('originalSource')]+[n.get('src') if isinstance(n,dict) else None for n in nodes] if isinstance(nodes,list) else [doc.get('source'),doc.get('originalSource')]
  reused_bytes=0
  for i,slot in enumerate(images):
   if type(slot) is not int:continue
   if not 0<=slot<len(slots) or not isinstance(slots[slot],str) or not slots[slot].startswith('data:image/'):
    raise ValueError('工程旧版图片引用无效')
   images[i]=slots[slot];reused_bytes+=len(images[i])
   if reused_bytes>MAX_HTTP_BYTES:raise ValueError('工程文件超过容量限制')
  return decode_job(packed),reused_bytes
 def _check_version(self,path,expected):
  previous=None
  if path.exists():
   with path.open('rb') as stream:previous=self._header(stream)
  actual=previous.get('persistedVersion') if previous else None
  if actual!=expected:raise ProjectConflict('工程已在另一个页面更新或删除；当前修改仍在页面中，请重新打开或导出工程副本。')
  return previous
 def save(self,ident,record,expected):
  self._legacy_path(ident)
  if not isinstance(record,dict) or record.get('id')!=ident or record.get('saveMode')!='saved' or record.get('kind') not in ('image','web','interaction') or not isinstance(record.get('doc'),dict):raise ValueError('保存工程参数无效')
  if record['doc'].get('_projectId')!=ident:raise ValueError('工程内容标识不匹配')
  kind=project_kind(record['kind'],record['doc'])
  if kind=='interaction' and project_kind('image',record['doc'])!='interaction':
   raise ValueError('交互工程缺少交互文档标识')
  title=record.get('title')
  if not isinstance(title,str) or len(title)>1000:raise ValueError('工程名称无效或过长')
  measure(record)
  now=int(time.time()*1000)
  meta={'id':ident,'kind':kind,'projectTypeVersion':1,'title':title,'updated':now,'savedAt':now,'persistedAt':now,'persistedVersion':str(uuid.uuid4()),'revision':record.get('revision') or str(uuid.uuid4()),'saveMode':'saved','source':'local-disk','storageVersion':'local-disk-v1'}
  for key in ('width','height'):
   value=record['doc'].get(key)
   if isinstance(value,(int,float)) and not isinstance(value,bool) and 0<value<=1000000:meta[key]=value
  if not isinstance(meta['revision'],str) or len(meta['revision'])>160:raise ValueError('工程版本无效')
  thumbnail=record.get('thumbnail')
  if thumbnail is not None:
   if not isinstance(thumbnail,str) or len(thumbnail)>48*1024 or not re.fullmatch(r'data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+',thumbnail):raise ValueError('工程封面格式无效或超过48KiB限制')
   try:
    from PIL import Image
    with Image.open(io.BytesIO(base64.b64decode(thumbnail.split(',',1)[1],validate=True))) as image:
     if image.format not in ('PNG','JPEG','WEBP') or image.width>480 or image.height>300:raise ValueError('工程封面尺寸过大')
     image.verify()
   except (OSError,ValueError) as error:raise ValueError('工程封面图片无效') from error
   meta.update(thumbnail=thumbnail,thumbnailRevision=meta['revision'])
  saved={**record,**meta};saved.pop('_expectedVersion',None)
  raw=json.dumps(pack_record(saved),ensure_ascii=False,separators=(',',':'),allow_nan=False).encode('utf8')
  if len(raw)>MAX_HTTP_BYTES:raise ValueError('工程文件超过容量限制')
  header=json.dumps(meta,ensure_ascii=False,separators=(',',':')).encode('utf8')+b'\n'
  if len(header)>HEADER_LIMIT:raise ValueError('工程索引过大，原工程已保留')
  compressed=gzip.compress(raw,compresslevel=1,mtime=0)
  with self.lock:
   path=self.path(ident);previous=self._check_version(path,expected)
   self.root.mkdir(parents=True,exist_ok=True)
   destination=self._destination(title,path,record['doc'].get('_titleSource') in ('manual','ai') and title!=(previous or {}).get('title'),kind)
   temp=None
   try:
    with tempfile.NamedTemporaryFile(dir=self.root,prefix='.saving-',suffix='.tmp',delete=False) as stream:
     temp=Path(stream.name);stream.write(header);stream.write(compressed);stream.flush();os.fsync(stream.fileno())
    # Keep the previous complete bytes available if writing the new version
    # fails after a title change. IDs and CAS versions do not depend on names.
    if path.exists() and os.path.normcase(str(path))!=os.path.normcase(str(destination)):atomic_replace(path,destination)
    atomic_replace(temp,destination)
   finally:
    if temp is not None:temp.unlink(missing_ok=True)
  return meta
 def delete(self,ident,expected):
  with self.lock:
   path=self.path(ident);self._check_version(path,expected);path.unlink(missing_ok=True)
 def archive_browser(self,record):
  if not isinstance(record,dict) or not isinstance(record.get('doc'),dict):raise ValueError('旧工程内容无效')
  self._legacy_path(record.get('id'))
  current=self.get(record['id']) # Never remove a browser copy without an openable main project.
  raw=json.dumps(record,ensure_ascii=False,sort_keys=True,allow_nan=False).encode('utf8')
  ident='browser-'+hashlib.sha256(raw).hexdigest()
  archive=LocalProjectStore(self.root/'旧版浏览器备份')
  doc={**record['doc'],'_projectId':ident}
  value={'id':ident,'kind':record.get('kind'),'title':current['title'],'saveMode':'saved','doc':doc,'legacyOriginal':record}
  with self.lock:
   previous=next((p for p in archive.list() if p['id']==ident),None)
   if previous is None:archive.save(ident,value,None)
   restored=archive.get(ident)
   if restored.get('legacyOriginal')!=record:raise ValueError('旧工程备份回读不一致，浏览器原记录保留')
   return {'verified':True,'id':record['id'],'archive':archive.path(ident).name}
