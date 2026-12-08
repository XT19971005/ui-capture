from functools import lru_cache
import base64
from PIL import Image
from runtime import ROOT, STATE
import concurrent.futures, copy, io, json, logging, math, os, re, secrets, tempfile, threading, time, uuid
from session_outputs import SESSIONS,CAPTURES
from pathlib import Path
from flask import Flask, request, jsonify, send_from_directory, send_file
from werkzeug.serving import make_server
from image_wire import decode_job,measure,MAX_HTTP_BYTES
from local_project_store import LocalProjectStore,ProjectConflict

PORT=19217
TOKEN=secrets.token_urlsafe(32)
app=Flask(__name__);app.config['MAX_CONTENT_LENGTH']=MAX_HTTP_BYTES
from feedback_routes import register_feedback_routes
register_feedback_routes(app,STATE/'用户反馈')
PROJECT_LOCATION_CONFIG=STATE/'project-library.local.json'
DEFAULT_PROJECT_DIRECTORY=ROOT.parent/'工程文件'
PROJECT_LOCATION_ERROR=None
def configured_project_directory():
    if not PROJECT_LOCATION_CONFIG.exists():return DEFAULT_PROJECT_DIRECTORY
    value=json.loads(PROJECT_LOCATION_CONFIG.read_text('utf8'))
    directory=Path(value['directory'])
    return (directory if directory.is_absolute() else ROOT.parent/directory).resolve()
def persist_project_location(directory):
    try:value=str(directory.relative_to(ROOT.parent.resolve()))
    except ValueError:value=str(directory)
    temp=None
    try:
        with tempfile.NamedTemporaryFile(dir=PROJECT_LOCATION_CONFIG.parent,suffix='.tmp',delete=False) as stream:
            temp=Path(stream.name);stream.write(json.dumps({'directory':value},ensure_ascii=False).encode('utf8'));stream.flush();os.fsync(stream.fileno())
        os.replace(temp,PROJECT_LOCATION_CONFIG)
    finally:
        if temp is not None:temp.unlink(missing_ok=True)
try:SAVED_PROJECTS=LocalProjectStore(configured_project_directory())
except (OSError,ValueError,KeyError,TypeError):
    SAVED_PROJECTS=LocalProjectStore(DEFAULT_PROJECT_DIRECTORY);PROJECT_LOCATION_ERROR='本地工程目录配置损坏，请重新连接工程目录'
PROJECT_LOCATION_LOCK=threading.RLock()
JOB_WORKERS=64
JOB_WAITING_LIMIT=0
app.config.update(JOB_WORKERS=JOB_WORKERS,JOB_WAITING_LIMIT=JOB_WAITING_LIMIT)
jobs={};lock=threading.Lock();pool=concurrent.futures.ThreadPoolExecutor(max_workers=JOB_WORKERS)
logging.getLogger('werkzeug').setLevel(logging.ERROR)
LOCAL_ORIGINS={'http://127.0.0.1:19217','http://localhost:19217'}
ALLOWED_ORIGINS=LOCAL_ORIGINS|{o.rstrip('/') for o in json.loads(Path(__file__).with_name('native-host.json').read_text('utf-8-sig')).get('allowed_origins',[])}

def workflow_directories():
    return SAVED_PROJECTS.root.resolve(), (ROOT.parent / '画布文件').resolve()

def workflow_path(directory, legacy, name):
    current = directory / name
    previous = legacy / name
    if not current.exists() and previous.is_file() and previous.resolve().parent == legacy:
        return previous
    return current

@app.get('/saved-projects/workflow-library')
def workflow_library():
    directory, legacy = workflow_directories()
    files = sorted({f.name for folder in (directory, legacy) for f in folder.glob('*.workflow.json') if f.is_file() and f.resolve().parent == folder})
    versions = {}
    for name in files:
        try: versions[name] = str(workflow_path(directory, legacy, name).stat().st_mtime_ns)
        except FileNotFoundError: continue
    return jsonify(directory=str(directory), files=list(versions), versions=versions)

@lru_cache(maxsize=96)
def workflow_preview(path, version):
    with path.open('rb') as stream:
        nodes = json.load(stream)['nodes']
    cover = None
    for node in reversed(nodes):
        src = node.get('src', '')
        if not isinstance(src, str) or not src.startswith('data:image/'):
            continue
        with Image.open(io.BytesIO(base64.b64decode(src.split(',', 1)[1]))) as image:
            image.thumbnail((400, 225))
            output = io.BytesIO()
            image.convert('RGBA').save(output, 'WEBP', quality=78)
        cover = 'data:image/webp;base64,' + base64.b64encode(output.getvalue()).decode('ascii')
        break
    return dict(count=len(nodes), cover=cover)

@app.get('/saved-projects/workflow-library/<name>')
def workflow_library_file(name):
    directory, legacy = workflow_directories()
    if not name.endswith('.workflow.json') or Path(name).name != name or (directory / name).resolve().parent != directory:
        return jsonify(error='画布名称无效'), 400
    path = workflow_path(directory, legacy, name)
    if request.args.get('preview') == '1':
        if not path.is_file():return jsonify(error='画布文件不存在'), 404
        return jsonify(workflow_preview(path,path.stat().st_mtime_ns))
    if request.args.get('document') == 'raw':
        if not path.is_file():return jsonify(error='画布文件不存在'), 404
        stream = path.open('rb')
        response = send_file(stream, mimetype='application/json', max_age=0, conditional=False)
        response.headers['X-Workflow-Version'] = str(os.fstat(stream.fileno()).st_mtime_ns)
        response.headers['Access-Control-Expose-Headers'] = 'X-Workflow-Version'
        return response
    if request.args.get('document') == '1':
        if not path.is_file():return jsonify(error='画布文件不存在'), 404
        with PROJECT_LOCATION_LOCK, path.open('rb') as stream:
            return jsonify(board=json.load(stream), version=str(os.fstat(stream.fileno()).st_mtime_ns))
    return send_from_directory(path.parent, name, mimetype='application/json', max_age=0)

@app.put('/saved-projects/workflow-library/<name>')
def save_workflow_library_file(name):
    directory, legacy = workflow_directories()
    path = directory / name
    if Path(name).name != name or not name.endswith('.workflow.json') or any(c in name for c in '<>:"/\\|?*') or path.resolve().parent != directory:
        return jsonify(error='画布名称无效'), 400
    data = request.get_json()
    board = data.get('board') if isinstance(data, dict) else None
    if not isinstance(board, dict) or board.get('format') != 'workflow-1' or not isinstance(board.get('nodes'), list):
        return jsonify(error='画布内容无效'), 400
    with PROJECT_LOCATION_LOCK:
        previous = workflow_path(directory, legacy, name)
        version = str(previous.stat().st_mtime_ns) if previous.exists() else None
        if 'version' not in data or data['version'] != version:
            return jsonify(error='磁盘上的同名画布已更新，请重新打开后再保存'), 409
        directory.mkdir(parents=True, exist_ok=True)
        tmp = None
        try:
            with tempfile.NamedTemporaryFile(dir=directory, delete=False, mode='w', encoding='utf8') as stream:
                tmp = Path(stream.name)
                json.dump(board, stream, ensure_ascii=False, separators=(',', ':'))
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(tmp, path)
            return jsonify(version=str(path.stat().st_mtime_ns))
        finally:
            if tmp:tmp.unlink(missing_ok=True)

@app.route('/saved-projects/workflow-library/<name>', methods=['PATCH', 'DELETE'])
def manage_workflow_library_file(name):
    folders = tuple(dict.fromkeys(workflow_directories()))

    def valid(filename):
        return (isinstance(filename, str) and filename.endswith('.workflow.json')
                and len(filename) > len('.workflow.json')
                and not any(c in '<>:"/\\|?*' or ord(c) < 32 for c in filename)
                and all((folder / filename).resolve().parent == folder for folder in folders))

    data = request.get_json(silent=True)
    if not valid(name) or not isinstance(data, dict):
        return jsonify(error='画布名称或请求无效'), 400
    with PROJECT_LOCATION_LOCK:
        paths = [folder / name for folder in folders if (folder / name).is_file()]
        if not paths:
            return jsonify(error='画布文件不存在'), 404
        if len(paths) > 1:
            return jsonify(error='两个工程目录有同名画布，请先在文件管理器中处理重名'), 409
        source = paths[0]
        if data.get('version') != str(source.stat().st_mtime_ns):
            return jsonify(error='画布已更新，请重新打开后再试'), 409
        if request.method == 'DELETE':
            source.unlink()
            return jsonify(ok=True)
        target = data.get('name')
        if not valid(target):
            return jsonify(error='新画布名称无效'), 400
        if any((folder / target).exists() for folder in folders):
            return jsonify(error='已有同名画布'), 409
        destination = source.parent / target
        source.rename(destination)
        return jsonify(version=str(destination.stat().st_mtime_ns))


@app.errorhandler(413)
def payload_too_large(error):return jsonify(error='工程传输数据超过容量限制，原工程已保留。请保存工程后重试；不会自动重新拆分或压缩图片。'),413

@app.before_request
def guard():
    if request.host not in ('127.0.0.1:'+str(PORT),'localhost:'+str(PORT)):return jsonify(error='Invalid host'),403
    origin=request.headers.get('Origin')
    if origin and origin not in ALLOWED_ORIGINS:return jsonify(error='Origin not allowed'),403
    if request.method=='OPTIONS':return '',204
    if request.path=='/saved-projects' or request.path.startswith('/saved-projects/'):
        registered_extension=origin in ALLOWED_ORIGINS-LOCAL_ORIGINS
        if origin and origin not in ALLOWED_ORIGINS:return jsonify(error='本地工程库仅允许本机网页或已注册的AI拆图助手扩展访问'),403
        if not registered_extension and request.headers.get('Sec-Fetch-Site') not in (None,'same-origin','none'):return jsonify(error='Same-origin request required'),403
        if not secrets.compare_digest(request.headers.get('X-Shijie-Token',''),TOKEN):return jsonify(error='连接已过期，请重新连接本机引擎'),401
        return None
    if request.path in ('/ping','/') or request.path.endswith(('.html','.js','.css','.png','.svg','.ico','.wasm','.gz','.traineddata')):return None
    if request.path=='/connection':
        if request.headers.get('Sec-Fetch-Site') not in (None,'same-origin','none'):return jsonify(error='Same-origin connection required'),403
        return None
    if not secrets.compare_digest(request.headers.get('X-Shijie-Token',''),TOKEN):return jsonify(error='连接已过期，请重新连接本机引擎'),401

@app.after_request
def cors(response):
    origin=request.headers.get('Origin')
    if origin in ALLOWED_ORIGINS:
        response.headers['Access-Control-Allow-Origin']=origin
        response.headers['Vary']='Origin'
        response.headers['Access-Control-Allow-Headers']='Content-Type, X-Shijie-Token'
        response.headers['Access-Control-Allow-Methods']='GET, POST, PUT, PATCH, DELETE, OPTIONS'
        response.headers['Access-Control-Allow-Private-Network']='true'
    static_asset = request.endpoint == 'static_editor' and request.path.endswith(('.js', '.css', '.woff2', '.ico')) and response.status_code in (200, 304)
    response.headers['Cache-Control']='private, no-cache' if static_asset else 'no-store'
    response.headers['X-Content-Type-Options']='nosniff'
    return response

@app.get('/')
def home():return send_from_directory(ROOT/'插件程序/edge','image-editor.html')

@app.post('/calibrate-image')
def calibrate_image():
    from selected_registration import process
    try:return jsonify(process(decode_job(request.get_json(silent=True))))
    except (ValueError,TypeError,KeyError) as exc:return jsonify(error=str(exc)),400

@app.get('/connection')
def local_connection():return jsonify(url='http://127.0.0.1:19217',token=TOKEN)

@app.get('/<path:name>')
def static_editor(name):
    if name.startswith(('api/','projects/','saved-projects/')):return jsonify(error='Not found'),404
    return send_from_directory(ROOT/'插件程序/edge',name)

@app.get('/extension/install-info')
def extension_install_info():
    return jsonify(directory=str((ROOT/'插件程序/edge').resolve()),version=json.loads((ROOT/'插件程序/edge/manifest.json').read_text('utf8'))['version'])

@app.get('/extension/download')
def extension_download():
    import zipfile
    folder=(ROOT/'插件程序/edge').resolve();buffer=io.BytesIO()
    with zipfile.ZipFile(buffer,'w',zipfile.ZIP_DEFLATED) as archive:
        for file in sorted(folder.rglob('*')):
            relative=file.relative_to(folder)
            if file.is_file() and not file.is_symlink() and not any(part.startswith('.') or part.startswith('test-') for part in relative.parts) and (file.suffix.lower() in {'.js','.css','.html','.png','.svg','.ico'} or file==folder/'manifest.json'):
                archive.write(file,'AI拆图助手插件/'+relative.as_posix())
    buffer.seek(0)
    return send_file(buffer,mimetype='application/zip',as_attachment=True,download_name='AI拆图助手_浏览器插件.zip')

@app.post('/extension/setup')
def extension_setup():
    import subprocess
    body=request.get_json(silent=True) or {};browser=body.get('browser')
    if browser not in ('chrome','edge','brave','opera','vivaldi','chromium','qq','browser360'):return jsonify(error='请选择支持的浏览器安装指引'),400
    if os.name!='nt' or request.remote_addr not in ('127.0.0.1','::1'):return jsonify(error='此功能仅供本机 Windows 使用，请下载插件包安装'),400
    try:os.startfile(str(ROOT/'插件程序/edge'))
    except OSError:return jsonify(error='无法打开插件目录，请复制路径或下载插件包'),500
    return jsonify(ok=True,directoryOpened=True)

@app.get('/saved-projects')
def list_saved_projects():
    if PROJECT_LOCATION_ERROR:return jsonify(error=PROJECT_LOCATION_ERROR),503
    store=SAVED_PROJECTS
    from generation_recovery import is_checkpoint
    try:return jsonify(projects=[record for record in store.list() if not is_checkpoint(record['id'])],directory=str(store.root.resolve()))
    except OSError:return jsonify(error='无法读取本地工程库；请检查磁盘与目录权限。'),503

@app.route('/saved-projects/settings/location',methods=['GET','PUT'])
def project_location():
    global SAVED_PROJECTS,PROJECT_LOCATION_ERROR
    if request.method=='GET':
        if PROJECT_LOCATION_ERROR:return jsonify(error=PROJECT_LOCATION_ERROR),503
        return jsonify(directory=str(SAVED_PROJECTS.root.resolve()),defaultDirectory=str(DEFAULT_PROJECT_DIRECTORY.resolve()))
    try:
        data=request.get_json(silent=True);value=data.get('directory') if isinstance(data,dict) else None
        if not isinstance(value,str) or not value.strip() or '\x00' in value:raise ValueError('请填写有效的本地工程目录')
        directory=Path(value.strip())
        if not directory.is_absolute() or not directory.is_dir():raise ValueError('工程目录不存在，请填写现有文件夹的完整路径')
        directory=directory.resolve();candidate=LocalProjectStore(directory);candidate.list()
        with PROJECT_LOCATION_LOCK:
            persist_project_location(directory);SAVED_PROJECTS=candidate;PROJECT_LOCATION_ERROR=None
        return jsonify(directory=str(directory),defaultDirectory=str(DEFAULT_PROJECT_DIRECTORY.resolve()))
    except (ValueError,TypeError) as error:return jsonify(error=str(error)),400
    except OSError:return jsonify(error='目录连接或配置保存失败；仍保留原工程目录'),507

@app.route('/saved-projects/<ident>',methods=['GET','PUT','DELETE'])
def saved_project(ident):
    try:
        store=SAVED_PROJECTS
        if request.method=='GET':
            check_project_directory(store,request.args.get('directory'))
            from generation_recovery import is_checkpoint,read_checkpoint
            project=read_checkpoint(store,ident) if is_checkpoint(ident) else store.get(ident,wire=True)
            if isinstance(project,dict) and project.get('wireFormat')=='shijie-image-table':project['job']['reuseProjectImages']=True
            return jsonify(project=project,directory=str(store.root.resolve()))
        data,_=store.decode_save_request(ident,request.get_json(silent=True))
        check_project_directory(store,data.pop('_expectedDirectory',None))
        expected=data.get('_expectedVersion')
        if expected is not None and (not isinstance(expected,str) or len(expected)>160):raise ValueError('工程版本无效')
        if request.method=='DELETE':
            store.delete(ident,expected);return jsonify(deleted=True)
        saved=store.save(ident,data,expected)
        # Task failures can bypass the final receipt acknowledgement. A later
        # successful main save must recheck the durable copy before retiring it.
        with lock:idle=not any(j['status'] in ('queued','running') for j in jobs.values())
        if idle and not data.get('doc',{}).get('_generationRecovery'):
            try:
                from generation_recovery import retire_saved_recovery
                retire_saved_recovery(store,ident)
            except (OSError,ValueError,KeyError):pass # Keep the safety copy on uncertainty.
        return jsonify(project={**saved,'reuseProjectImages':True},directory=str(store.root.resolve()))
    except ProjectConflict as error:return jsonify(error=str(error)),409
    except FileNotFoundError:return jsonify(error='本地工程不存在或已被删除'),404
    except (ValueError,TypeError,RecursionError) as error:return jsonify(error=str(error) or '本地工程内容无效'),400
    except OSError:
        logging.exception('Local project disk operation failed')
        return jsonify(error='本地工程保存或读取失败；请检查磁盘空间与目录权限。当前编辑仍未保存，请重试或导出工程。'),507

@app.post('/saved-projects/archive-browser')
def archive_browser_project():
    try:
        store=SAVED_PROJECTS;record=decode_job(request.get_json(silent=True));check_project_directory(store,record.pop('_expectedDirectory',None))
        return jsonify(store.archive_browser(record))
    except ProjectConflict as error:return jsonify(error=str(error)),409
    except (ValueError,TypeError,RecursionError) as error:return jsonify(error=str(error)),400
    except OSError:return jsonify(error='本地备份未完成，浏览器原记录保留'),507

def check_project_directory(store,expected):
    if expected is not None and (not isinstance(expected,str) or not Path(expected).is_absolute() or Path(expected).resolve()!=store.root.resolve()):raise ProjectConflict('工程目录已在其他页面切换，请刷新工程库后重试；当前修改仍在页面中。')

def stored_projects():
    import hashlib
    items={}
    for root in (ROOT.parent/'交付包',ROOT/'项目'):
      if not root.exists():continue
      for p in root.iterdir():
        file=p/'1_过程/02_结构/工程.scene.json'
        if not p.is_dir() or not file.is_file() or not file.resolve().is_relative_to(root.resolve()):continue
        ident='codex-'+hashlib.sha256(str(p.resolve()).encode('utf8')).hexdigest()[:20];items[ident]=file
    return items

@app.get('/projects')
def list_projects():
    items=[]
    for ident,file in stored_projects().items():
        try:
            scene=json.loads(file.read_text('utf8'))
            if not scene.get('delivery'):continue
            items.append({'id':ident,'title':scene.get('title','图片拆分'),'updated':int(file.stat().st_mtime*1000)})
        except (OSError,ValueError):continue
    return jsonify(items=items)

@app.get('/projects/<ident>')
def read_project(ident):
    file=stored_projects().get(ident)
    if file is None:return jsonify(error='项目不存在'),404
    scene=json.loads(file.read_text('utf8'));scene['_projectId']=ident
    return jsonify(scene)

@app.get('/projects/<ident>/psd')
def download_verified_psd(ident):
    import hashlib
    file=stored_projects().get(ident)
    if file is None:return jsonify(error='项目不存在'),404
    try:
        scene=json.loads(file.read_text('utf8'));project=file.parents[2].resolve()
        target=Path(scene['delivery']['psd']).resolve();output=(project/'2_输出').resolve()
        if target.parent!=output or target.suffix.lower()!='.psd' or not target.is_file():return jsonify(error='项目输出路径无效'),409
        audit=json.loads((project/'1_过程/03_检查/检查结果.json').read_text('utf8'))
        digest=hashlib.sha256(target.read_bytes()).hexdigest()
        if audit.get('structuralChecks')!='PASS' or audit.get('assetChecks')!='PASS' or audit.get('psdSHA256')!=digest:return jsonify(error='PSD 已变化或独立检查未通过，请重新导出并检查'),409
        from session_outputs import visual_records
        visual_records(scene,project/'1_过程/03_检查')
        response=send_file(target,as_attachment=True,download_name=target.name,mimetype='image/vnd.adobe.photoshop')
        response.headers['X-Shijie-PSD-SHA256']=digest
        return response
    except (OSError,ValueError,KeyError):return jsonify(error='项目输出或实际画面复核未通过'),409

@app.get('/ping')
def ping():return jsonify(service='shijie-engine',version='0.9.0')

@app.get('/sessions/<ident>/scene')
def session_scene(ident):
    item=SESSIONS.get(ident)
    if item is None:return jsonify(error='当前会话已释放或过期'),404
    return jsonify(item['scene'])

@app.get('/sessions/<ident>/psd')
def session_psd(ident):
    import hashlib
    item=SESSIONS.get(ident)
    if item is None:return jsonify(error='当前会话已释放或过期'),404
    if item['psd'] is None:return jsonify(error='独立画面检查尚未通过，请校对后重新导出'),409
    item=SESSIONS.take(ident)
    if item is None:return jsonify(error='当前会话已释放或过期'),404
    digest=hashlib.sha256(item['psd']).hexdigest() if item['psd'] is not None else None
    if digest is None or digest!=item['scene']['delivery'].get('psdSHA256'):return jsonify(error='PSD 会话字节已变化，请重新导出并检查'),409
    response=send_file(io.BytesIO(item['psd']),as_attachment=True,download_name=item['filename'],mimetype='image/vnd.adobe.photoshop')
    response.headers['X-Shijie-PSD-SHA256']=digest
    return response

@app.get('/sessions/<ident>/review')
def session_review(ident):
    item=SESSIONS.get(ident)
    if item is None:return jsonify(error='当前会话已释放或过期'),404
    return jsonify(item['audit'] or {})

@app.delete('/sessions/<ident>')
def release_session(ident):
    SESSIONS.take(ident)
    return jsonify(ok=True)

@app.post('/captures')
def create_capture():
    data=request.get_json(silent=True)
    if not isinstance(data,dict) or set(data)-{'image','title','token'}:return jsonify(error='框选参数无效'),400
    image=data.get('image')
    if not isinstance(image,str) or len(image)>36000000 or not re.fullmatch(r'data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+',image):return jsonify(error='框选图片无效'),400
    try:
        from engine import load_source
        loaded=load_source(image);loaded.close()
    except Exception:return jsonify(error='框选图片无法读取或超过尺寸限制'),400
    result=CAPTURES.put({'src':image,'title':str(data.get('title') or '框选截图')[:160],'created':int(time.time()*1000)},None)
    return jsonify(id=result['_sessionId']),201

@app.get('/captures/<ident>')
def consume_capture(ident):
    item=CAPTURES.take(ident)
    if item is None:return jsonify(error='框选图片已读取或过期'),404
    return jsonify({k:item['scene'][k] for k in ('src','title','created')})

@app.delete('/captures/<ident>')
def release_capture(ident):
    CAPTURES.take(ident)
    return jsonify(ok=True)

@app.get('/health')
def health():
    from codex_pipeline import requirements
    from codex_client import command
    missing=requirements()
    try:command();available=True
    except RuntimeError:available=False
    with lock:active_jobs=sum(j['status'] in ('queued','running') for j in jobs.values())
    return jsonify(service='shijie-engine',version='0.9.0',ready=not missing,missing=missing,codexAvailable=available,activeJobs=active_jobs,freeAssistantVersion=1,annotationPlanVersion=2,phaseGenerationVersion=1,assistantSplitVersion=1,partialObjectDeliveryVersion=1,concurrentImageVersion=1,imageProviderVersion=1,sourceAnnotationsVersion=1,imageWireVersion=1,regionRefineVersion=1,selectedDialogueVersion=1,imageReplaceSelectionVersion=1,imageGenerateVersion=1,fullCompositionVersion=1,localProjectStoreVersion=2,jobModes=['codex','refine-ui','refine-selected','repair-order','replace-image'])

@app.get('/codex/status')
def codex_status():
    from codex_client import CLIENT
    try:
        a=CLIENT.account();models=CLIENT.models() if a['ready'] and not a.get('loginPending') else []
        selected=next((m['id'] for m in models if m['id']==CLIENT.selected_model),next((m['id'] for m in models if m.get('default')),models[0]['id'] if models else None))
        return jsonify(ok=True,**a,models=models,model=selected)
    except Exception as e:return jsonify(ok=False,ready=False,error=str(e)[:400])

@app.post('/codex/model')
def codex_model():
    from codex_client import CLIENT
    data=request.get_json(silent=True) or {}
    if set(data)!={'model'} or not isinstance(data['model'],str):return jsonify(error='模型参数无效'),400
    if data['model'] not in [m['id'] for m in CLIENT.models()]:return jsonify(error='该模型不在当前账号可用列表中'),400
    CLIENT.selected_model=data['model'];return jsonify(ok=True,model=data['model'])

@app.post('/codex/login')
def codex_login():
    from codex_client import CLIENT
    with lock:
        if any(j['status'] in ('queued','running') for j in jobs.values()):return jsonify(error='请先完成或取消当前任务，再切换 Codex 账号'),409
    try:return jsonify(ok=True,**CLIENT.login())
    except Exception as e:return jsonify(error=str(e)[:400]),400

@app.post('/codex/login/cancel')
def codex_login_cancel():
    from codex_client import CLIENT
    try:return jsonify(CLIENT.cancel_login())
    except Exception:return jsonify(error='取消登录未完成，请稍后检查连接'),400

@app.post('/open-output')
def open_output():
    import subprocess
    data=request.get_json(silent=True) or {}
    if set(data)!={'project'} or not isinstance(data['project'],str):return jsonify(error='项目参数无效'),400
    target=(Path(data['project'])/'2_输出').resolve()
    if not any(target.is_relative_to(r.resolve()) for r in (ROOT/'项目',ROOT.parent/'交付包')) or not target.is_dir():return jsonify(error='项目不存在'),400
    subprocess.Popen(['explorer.exe',str(target)],creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    return jsonify(ok=True)

def validate_resume(value):
    if value is None:return None
    measure(value)
    if not isinstance(value,dict) or value.get('format')!='shijie-scene' or value.get('version')!=2:raise ValueError('续拆工程格式无效')
    def number(n,low,high):return isinstance(n,(int,float)) and not isinstance(n,bool) and math.isfinite(n) and low<=n<=high
    def valid_id(ident):return isinstance(ident,str) and bool(ident) and len(ident)<=160
    if not all(number(value.get(k),1,6000) for k in ('width','height')):raise ValueError('续拆画板尺寸无效')
    def node_ids(nodes):
        if not isinstance(nodes,list) or len(nodes)>700:raise ValueError('续拆图层数量无效')
        ids=set()
        for n in nodes:
            if not isinstance(n,dict) or n.get('type') not in ('text','image','path','rect','ellipse'):raise ValueError('续拆图层类型无效')
            ident=n.get('id')
            if not valid_id(ident) or ident in ids:raise ValueError('续拆图层标识无效')
            ids.add(ident)
            if not all(number(n.get(k),-12000,12000) for k in ('x','y')) or not all(number(n.get(k),.001,12000) for k in ('width','height')):raise ValueError('续拆图层尺寸无效')
        return ids
    ids=node_ids(value.get('nodes'))
    for k in ('edges','groups'):
        if k in value and (not isinstance(value[k],list) or len(value[k])>1400):raise ValueError('续拆工程结构无效')
    def groups_valid(groups):
        if not isinstance(groups,list) or len(groups)>1400:raise ValueError('续拆分组数量无效')
        seen=set();owners={}
        for group in groups:
            if not isinstance(group,dict) or not valid_id(group.get('id')) or group['id'] in seen or not isinstance(group.get('children'),list) or not group['children'] or len(group['children'])>2100:raise ValueError('续拆分组结构无效')
            seen.add(group['id'])
            for ident in group['children']:
                if not valid_id(ident) or ident in owners or ident==group['id']:raise ValueError('续拆分组成员无效')
                owners[ident]=group['id']
        for ident in owners:
            path=set();current=ident
            while current in owners:
                if current in path:raise ValueError('续拆分组循环引用')
                path.add(current);current=owners[current]
    groups_valid(value.get('groups',[]))
    recognition=value.get('recognition',{})
    if not isinstance(recognition,dict):raise ValueError('续拆恢复记录无效')
    if 'resumePendingNodes' in recognition and len(ids|node_ids(recognition['resumePendingNodes']))>700:raise ValueError('续拆待完成图层数量无效')
    if 'resumeGroups' in recognition:groups_valid(recognition['resumeGroups'])
    for key in ('resumeNodeOrder','pendingGenerationIds'):
        if key in recognition:
            entries=recognition[key]
            if not isinstance(entries,list) or len(entries)>1400 or any(not valid_id(ident) for ident in entries) or len(set(entries))!=len(entries):raise ValueError('续拆恢复图层标识无效')
    if 'resumePlan' in recognition and not isinstance(recognition['resumePlan'],dict):raise ValueError('续拆恢复规划无效')
    def inspect(v,depth=0):
        if depth>40:raise ValueError('续拆工程层级过多')
        if isinstance(v,float) and not math.isfinite(v):raise ValueError('续拆工程数值无效')
        if isinstance(v,dict):
            for k,item in v.items():
                if k in ('src','source','originalSource','comparisonSource') and item is not None and (not isinstance(item,str) or not item.startswith('data:image/') or len(item)>36000000):raise ValueError('续拆图片必须内嵌在工程中')
                inspect(item,depth+1)
        elif isinstance(v,list):
            for item in v:inspect(item,depth+1)
    inspect(value)
    result=copy.deepcopy(value)
    for k in ('delivery','_sessionId','_projectId'):result.pop(k,None)
    return result

def run(ident,source,title,mode,original,resume=None,selected_ids=None,region=None,replacement=None,dialogue=None,annotations=None):
    item=jobs[ident]
    def progress(value,message):
        with lock:item.update(progress=max(item.get('progress',0),float(value)),message=message)
    def preview(scene):
        with lock:
            if item['status']=='running' and not item['cancel'].is_set():item.update(partial=copy.deepcopy(scene),partialRevision=item.get('partialRevision',0)+1)
    try:
        if item['cancel'].is_set():raise InterruptedError('已取消')
        item['status']='running'
        if mode=='replace-image':
            from image_replace import process
        elif mode=='repair-order':
            from layer_order import process
        elif mode=='refine-selected':
            from selected_refine import process
        elif mode=='refine-ui':
            from refine_ui import process
        else:
            from codex_pipeline import process
        options={'selected_ids':selected_ids,**({'region':region} if region is not None else {})} if mode=='refine-selected' else {}
        if mode=='codex' and annotations is not None:options['annotations']=annotations
        if mode=='replace-image':options={'replacement':replacement}
        if dialogue is not None:options['dialogue']=dialogue
        result=process(source,title,progress,item['cancel'].is_set,original_source=original,on_scene=preview,resume_scene=resume,**options)
        with lock:
            if item['cancel'].is_set():
                SESSIONS.take(result.get('_sessionId'));item.update(status='cancelled',message='已取消')
            else:
                missing=result.get('recognition',{}).get('pendingGenerationIds',[])
                split_message=('仍有'+str(len(missing))+'项未完成，可继续拆分') if missing else '尚未全部完成，可继续拆分' if result.get('_partial') or result.get('recognition',{}).get('extractionStatus')=='INCOMPLETE' else '拆分完成'
                item.update(status='completed',progress=1,message=('独立素材已生成，可下载或添加新图层' if replacement.get('intent')=='generate' else '替换候选已生成，请预览后应用') if mode=='replace-image' else '层级修复完成，请核对遮挡关系' if mode=='repair-order' else '选中项处理完成' if mode=='refine-selected' else '精修完成，请校对标记项' if mode=='refine-ui' else split_message,sessionId=result['_sessionId'])
    except InterruptedError:item.update(status='cancelled',message='已取消，临时文件已清理')
    except Exception as e:
        # Local processing errors only; no source pixels or credentials are logged.
        logging.exception('Local pipeline failed')
        item.update(status='failed',message=(('独立生图未完成：' if replacement.get('intent')=='generate' else '图片替换未完成：') if mode=='replace-image' else '层级修复未完成：' if mode=='repair-order' else '选中项处理未完成：' if mode=='refine-selected' else '精修未完成：' if mode=='refine-ui' else '智能拆图未完成：')+str(e)[:240])
        if isinstance(getattr(e,'diagnostics',None),dict):item['diagnostics']=e.diagnostics
    finally:
        with lock:
            if item['status']=='completed':item.pop('partial',None)
            item['finished']=time.time()

@app.post('/jobs')
def submit():
    try:data=decode_job(request.get_json(silent=True))
    except (ValueError,TypeError,RecursionError,UnicodeError) as exc:return jsonify(error=str(exc)[:240]),400
    if not isinstance(data,dict) or set(data)-{'image','title','mode','original','resume','selectedIds','region','replacement','dialogue','annotations'}:return jsonify(error='任务参数无效'),400
    source=data.get('image');original=data.get('original',source);title=str(data.get('title') or '智能拆图')[:160];mode=data.get('mode','codex')
    if mode not in ('codex','refine-ui','refine-selected','repair-order','replace-image'):return jsonify(error='处理方式无效'),400
    if not isinstance(source,str) or len(source)>36000000 or not source.startswith('data:image/'):return jsonify(error='请选择有效图片'),400
    if not isinstance(original,str) or len(original)>36000000 or not original.startswith('data:image/'):return jsonify(error='原图无效'),400
    try:resume=validate_resume(data.get('resume'))
    except (ValueError,TypeError,RecursionError) as exc:return jsonify(error=str(exc)),400
    annotations=data.get('annotations')
    if annotations is not None:
        if mode!='codex':return jsonify(error='当前处理方式不接受整图标注'),400
        from source_annotations import validate as validate_annotations
        from image_replace import _image
        try:
            with _image(source) as image:annotations=validate_annotations(annotations,source,image.width,image.height)
        except (ValueError,TypeError,RecursionError):return jsonify(error='原画标注与原图不匹配或格式无效'),400
    selected_ids=data.get('selectedIds');region=data.get('region')
    if mode=='refine-selected':
        from selected_refine import validate_selection
        try:validate_selection(resume,selected_ids,region)
        except (ValueError,TypeError) as exc:return jsonify(error=str(exc)),400
    elif selected_ids is not None or region is not None:return jsonify(error='当前处理方式不接受选中图层或检查区域'),400
    dialogue=data.get('dialogue')
    if dialogue is not None:
        if mode!='refine-selected':return jsonify(error='当前处理方式不接受对话'),400
        from selected_dialogue import validate_dialogue
        try:dialogue=validate_dialogue(dialogue)
        except (ValueError,TypeError) as exc:return jsonify(error=str(exc)),400
    replacement=data.get('replacement')
    if mode=='replace-image':
        from image_replace import validate_replacement
        try:validate_replacement(resume,replacement)
        except (ValueError,TypeError,RecursionError) as exc:return jsonify(error=str(exc)),400
    elif 'replacement' in data:return jsonify(error='当前处理方式不接受图片替换参数'),400
    if mode=='repair-order':
        from layer_order import hierarchy
        try:hierarchy(resume)
        except (ValueError,TypeError,RecursionError) as exc:return jsonify(error=str(exc)),400
    if mode=='refine-ui':
        from refine_ui import can_refine
        if not can_refine(resume):return jsonify(error='当前工程没有可精修的完整、未锁定文字或矢量图层；请先完成拆图'),400
    with lock:
        for key in list(jobs):
            if jobs[key].get('finished',float('inf'))<time.time()-3600:del jobs[key]
        if sum(j['status'] in ('queued','running') for j in jobs.values())>=app.config['JOB_WORKERS']+app.config['JOB_WAITING_LIMIT']:return jsonify(error=f"任务队列已满（{app.config['JOB_WORKERS']}个执行、最多{app.config['JOB_WAITING_LIMIT']}个等待），请稍后提交"),409
        ident=uuid.uuid4().hex;jobs[ident]={'status':'queued','progress':0,'message':('准备生成独立素材…' if replacement.get('intent')=='generate' else '准备生成替换候选…') if mode=='replace-image' else '准备修复层级…' if mode=='repair-order' else '准备精修…' if mode=='refine-ui' else '准备智能拆图…','mode':mode,'cancel':threading.Event()}
    if resume:
        with lock:jobs[ident].update(partial=copy.deepcopy(resume),partialRevision=1)
    try:pool.submit(run,ident,source,title,mode,original,resume,selected_ids,*([region] if region is not None else []),**({'replacement':replacement} if mode=='replace-image' else {}),**({'dialogue':dialogue} if dialogue is not None else {}),**({'annotations':annotations} if annotations is not None else {}))
    except Exception:
        with lock:jobs.pop(ident,None)
        logging.exception('Local job dispatch failed')
        return jsonify(error='任务未能启动，原工程已保留，请重试'),503
    return jsonify(id=ident),202

@app.get('/jobs/<ident>')
def status(ident):
    item=jobs.get(ident)
    if not item:return jsonify(error='任务不存在或已过期'),404
    with lock:
        data={k:v for k,v in item.items() if k not in ('cancel','finished','sessionId','partial','splitProject','splitScope')}
        try:after=int(request.args.get('afterRevision','-1'))
        except ValueError:after=-1
        if item.get('partial') and after<item.get('partialRevision',0):data['partial']=item['partial']
        if item.get('sessionId'):
            session=SESSIONS.get(item['sessionId'])
            if session:data['result']=session['scene']
            else:data.update(status='expired',message='当前会话已释放或过期')
        return jsonify(data)

@app.delete('/jobs/<ident>')
def cancel(ident):
    with lock:
        item=jobs.get(ident)
        if not item:return jsonify(error='任务不存在'),404
        item['cancel'].set()
        if item['status'] not in ('queued','running') and request.args.get('preserve')!='1':
            # Order results contain no downloadable PSD; DELETE owns their fresh
            # result session even if an in-flight GET has not delivered its ID.
            if item['status']=='completed' and item.get('mode') in ('repair-order','replace-image'):SESSIONS.take(item.get('sessionId'))
            jobs.pop(ident,None)
    return jsonify(ok=True)

from web_capture import register_web_capture
register_web_capture(app)
from assistant_routes import register as register_assistant
register_assistant(app,jobs,lock,pool,lambda:SAVED_PROJECTS)

if __name__=='__main__':
    logging.basicConfig(filename=STATE/'引擎错误.log',level=logging.ERROR,encoding='utf-8')
    from local_http import make_local_server
    server=make_local_server(app,PORT)
    record={'service':'shijie-engine','version':'0.9.0','port':PORT,'token':TOKEN,'pid':os.getpid()}
    # Registry is optional: a Windows sharing lock must not stop the live engine.
    tmp=None
    try:
        with tempfile.NamedTemporaryFile(dir=STATE,prefix='service-',suffix='.tmp',delete=False) as stream:
            tmp=Path(stream.name);stream.write(json.dumps(record).encode('utf8'));stream.flush();os.fsync(stream.fileno())
        for attempt in range(5):
            try:tmp.replace(STATE/'service.json');break
            except PermissionError:
                if attempt==4:logging.error('Service registry locked; live connection remains available')
                else:time.sleep(.1)
    except OSError:logging.error('Service registry unavailable; live connection remains available')
    finally:
        if tmp:
            try:tmp.unlink(missing_ok=True)
            except OSError:pass
    try:server.serve_forever()
    finally:
        server.server_close()
        file=STATE/'service.json'
        try:
            if json.loads(file.read_text()).get('pid')==os.getpid():file.unlink()
        except (OSError,ValueError):pass
