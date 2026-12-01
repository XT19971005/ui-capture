"""Re-run generation registration for exactly one existing raster layer."""
import base64, hashlib, io, math
from asset_registration import calibrate
from image_replace import _image

def source_scope(scene,scope):
 """Resolve a saved object box against the exact reference bytes and its live canvas frame."""
 digest=scope.get('sourceHash') or scope.get('sourcePngHash')
 if not digest:return scope
 current=scene.get('comparisonSource') or scene.get('source')
 def matches(src):
  if not isinstance(src,str) or not src.startswith('data:image/'):return False
  if scope.get('sourceHash'):return hashlib.sha256(src.encode()).hexdigest()==digest
  with _image(src) as image:
   if hashlib.sha256(base64.b64decode(src.split(',',1)[1])).hexdigest()==digest:return True
   # Legacy extraction receipts hashed the RGBA work PNG written by assistant_split.
   buffer=io.BytesIO();image.save(buffer,format='PNG');return hashlib.sha256(buffer.getvalue()).hexdigest()==digest
 target_id=scope.get('targetId')
 if not target_id and matches(current):return {**scope,'image':current}
 refs=[n for n in scene['nodes'] if (n.get('id')==target_id if target_id else n.get('provenance')=='source-reference' and not n.get('versionArchived')) and matches(n.get('src'))]
 if len(refs)!=1:raise ValueError('无法定位原轮次参考图在当前画布的位置，已保留图层')
 return {**scope,'image':refs[0]['src'],'node':refs[0]}

def process(value):
 if not isinstance(value,dict) or set(value)!={'scene','targetId'}:raise ValueError('校对参数无效')
 scene=value['scene'];ident=value['targetId']
 if not isinstance(scene,dict) or not isinstance(scene.get('nodes'),list):raise ValueError('工程无效')
 matches=[n for n in scene['nodes'] if n.get('id')==ident]
 if len(matches)!=1:raise ValueError('请选择一张图片')
 node=matches[0]
 if node.get('type')!='image' or node.get('locked') or node.get('versionArchived') or node.get('provenance')=='source-reference':raise ValueError('请选择未锁定的素材图片')
 targets=scene.get('recognition',{}).get('requestedLayers',[])
 targets=[t for t in targets if (t.get('id') and (t.get('id')==node.get('sourceAssetId') or t.get('id')==ident))] or [t for t in targets if t.get('name')==node.get('name')]
 if len(targets)!=1:raise ValueError('未找到该图层在原图中的唯一对象范围，未修改图片')
 target=targets[0].get('box',{})
 if not all(isinstance(target.get(k),(int,float)) and math.isfinite(target[k]) for k in ('x','y','width','height')) or min(target['width'],target['height'])<=0:raise ValueError('原图标注范围无效')
 # Match boxes in their original generation coordinates, not the padded canvas.
 schedule=scene.get('_generationStages') or {};scope=source_scope(scene,schedule.get('scope') or {})
 source=scope.get('image') or scene.get('comparisonSource') or scene.get('source')
 if not isinstance(source,str) or not source.startswith('data:image/'):raise ValueError('缺少原图')
 from asset_registration import annotation_estimate
 from semantic_registration import calibrate_semantic
 with _image(source) as raw, _image(node['src']) as generated:
  image=raw.convert('RGB');ox=oy=0;scale=1;crop_x=crop_y=0
  if scope.get('image'):
   ox=float(schedule.get('dx',0))+float(scope.get('sceneX',0));oy=float(schedule.get('dy',0))+float(scope.get('sceneY',0))
   parent=scope.get('node')
   if parent:
    if parent.get('rotation') or parent.get('displayMask'):raise ValueError('参考图层有旋转或蒙版，无法确定对象的画布坐标')
    scale=float(parent['width'])/(scope.get('width') or image.width)
    if abs(scale-float(parent['height'])/(scope.get('height') or image.height))>max(1e-6,scale*.01):raise ValueError('参考图层已非等比拉伸，无法确认素材的比例')
    ox+=parent['x'];oy+=parent['y']
  else:
   frame=scene.get('recognition',{}).get('sourceFrame') or {}
   if frame.get('width') and frame.get('height'):
    ox=float(frame.get('x',0));oy=float(frame.get('y',0));fw=float(frame['width']);fh=float(frame['height'])
    if abs(image.width-scene.get('width',0))<1 and abs(image.height-scene.get('height',0))<1:
     image=image.crop((round(ox),round(oy),round(ox+fw),round(oy+fh)));crop_x=ox;crop_y=oy
    else:
     scale=fw/image.width
     if abs(scale-fh/image.height)>1e-5:raise ValueError('原图坐标比例不一致，未修改图片')
  if targets[0].get('assetKind')=='background' or node.get('assetKind')=='background':
   from asset_registration import background_frame
   alpha=raw.convert('RGBA').getchannel('A');content=alpha.point(lambda v:255 if v>=128 else 0).getbbox()
   if content is None:raise ValueError('原图没有可识别的有效画幅，未修改背景')
   l,t,r,b=content;result=calibrate(image,node,{'x':l-crop_x,'y':t-crop_y,'width':r-l,'height':b-t})
   if result.get('registration',{}).get('status')!='aligned':result=background_frame(generated,(l-crop_x,t-crop_y,r-l,b-t),node)
  else:
   result=calibrate(image,node,target)
   if result.get('registration',{}).get('status')!='aligned':
    if targets[0].get('searchOnly'):raise ValueError('旧工程缺少该对象的定位框，原图中也没有足够的唯一对应细节，已保留大小和位置')
    try:result=calibrate_semantic(image,generated,{**targets[0],**target,'name':node.get('name')},node)
    except (ValueError,RuntimeError) as exc:
     result=annotation_estimate(generated,target,node);result['registration']['detail']=str(exc)[:240]
  result.update(x=result['x']*scale+ox,y=result['y']*scale+oy,width=result['width']*scale,height=result['height']*scale)
  result['registration']['sourceMapping']={'x':ox,'y':oy,'scale':scale}
 # Return only placement fields; never replace image bytes, styles, or other layers.
 return {'targetId':ident,'placement':{k:result[k] for k in ('x','y','width','height')},'registration':result['registration']}
