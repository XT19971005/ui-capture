"""Explicit raster replacement candidates, bounded to natural image pixels."""
import base64,copy,hashlib,io,json,math,re,time
from pathlib import Path
from PIL import Image,UnidentifiedImageError


def _image(value):
 if not isinstance(value,str) or len(value)>36000000 or not re.fullmatch(r'data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+',value):raise ValueError('替换图片必须是有效内嵌图片')
 try:
  with Image.open(io.BytesIO(base64.b64decode(value.split(',',1)[1],validate=True))) as image:
   if image.width*image.height>36000000 or max(image.size)>6000:raise ValueError('替换图片尺寸超限')
   return image.convert('RGBA')
 except (OSError,UnidentifiedImageError,Image.DecompressionBombError) as error:raise ValueError('替换图片数据无法读取') from error


def _background_frame(image):
 # A fully opaque rectangular frame can sit inside user-added transparent
 # canvas. Its outside alpha is canvas margin, not object transparency.
 alpha=image.getchannel('A');bbox=alpha.getbbox()
 return bbox if bbox and alpha.crop(bbox).getextrema()==(255,255) else None


def _region(value,size):
 if value is None:return None
 if not isinstance(value,dict) or set(value)!={'x','y','width','height'} or any(type(v) is not int for v in value.values()):raise ValueError('替换区域必须是原图片像素整数矩形')
 x,y,w,h=(value[k] for k in ('x','y','width','height'))
 if x<0 or y<0 or w<=0 or h<=0 or x+w>size[0] or y+h>size[1]:raise ValueError('替换区域超出原图片尺寸')
 return dict(value)


def _box(region,size):
 if region is None:return (0,0,*size)
 return (region['x'],region['y'],region['x']+region['width'],region['y']+region['height'])


def _selection(value,region,size):
 if value is None:return None,None
 if not isinstance(value,dict):raise ValueError('替换套索必须是有效多边形')
 if value.get('type')=='polygon' and set(value)=={'type','points'}:polygons=[value['points']]
 elif value.get('type')=='polygons' and set(value)=={'type','polygons'}:polygons=value['polygons']
 else:raise ValueError('替换套索必须是有效多边形')
 if not isinstance(polygons,list) or not 1<=len(polygons)<=32:raise ValueError('替换套索需要 1 至 32 个选区')
 if any(not isinstance(p,list) or not 3<=len(p)<=2048 for p in polygons) or sum(len(p) for p in polygons)>2048:raise ValueError('每个替换套索至少需要 3 个点，全部选区合计最多 2048 个点')
 points=[point for polygon in polygons for point in polygon]
 for point in points:
  if not isinstance(point,list) or len(point)!=2 or any(type(v) is not int for v in point):raise ValueError('替换套索坐标必须是原图片像素整数')
  if not 0<=point[0]<=size[0] or not 0<=point[1]<=size[1]:raise ValueError('替换套索超出原图片尺寸')
 x0=min(p[0] for p in points);y0=min(p[1] for p in points);x1=max(p[0] for p in points);y1=max(p[1] for p in points)
 bounds={'x':x0,'y':y0,'width':x1-x0,'height':y1-y0}
 if x1<=x0 or y1<=y0 or region!=bounds:raise ValueError('替换区域必须与套索包围框一致且非空')
 mask=Image.new('L',(x1-x0,y1-y0),0)
 for polygon in polygons:_fill_polygon(mask,polygon,(x0,y0))
 return copy.deepcopy(value),mask


def _fill_polygon(mask,points,origin):
 # Binary pixel-center even-odd fill, matching Canvas fill('evenodd') topology.
 # Horizontal edges are ignored; each nonhorizontal edge is active on [y0,y1).
 # Do not use signed shoelace area: a useful figure-eight can sum to zero.
 # Fill each polygon separately into the same binary mask: overlap is union,
 # never XOR. No extra full-size mask is allocated per additive selection.
 x0,y0=origin;x1=x0+mask.width;filled=False
 edges=[]
 for a,b in zip(points,points[1:]+points[:1]):
  if a[1]==b[1]:continue
  if a[1]>b[1]:a,b=b,a
  edges.append((a[0],a[1],b[0]-a[0],b[1]-a[1]))
 for y in range(min(p[1] for p in points),max(p[1] for p in points)):
  intersections=[]
  for x,ey,dx,dy in edges:
   if ey<=y<ey+dy:
    numerator=2*x*dy+(2*y+1-2*ey)*dx;denominator=2*dy
    # Sort true intersections, then ceil(x_intersection - 0.5) using exact
    # integer arithmetic so a boundary through a pixel center cannot drift.
    intersections.append((numerator/denominator,-(-(numerator-dy)//denominator)))
  intersections.sort()
  for index in range(0,len(intersections)-1,2):
   left=max(x0,intersections[index][1]);right=min(x1,intersections[index+1][1])
   if right>left:mask.paste(255,(left-x0,y-y0,right-x0,y-y0+1));filled=True
 if not filled:raise ValueError('替换套索没有可替换像素，请重新圈选有效区域')


def validate_replacement(scene,replacement):
 from incremental_assets import effective_locked_ids
 if not isinstance(scene,dict) or not isinstance(scene.get('nodes'),list) or not isinstance(replacement,dict) or set(replacement)-{'targetId','region','selection','prompt','reference','styleReference','intent','task','annotations','fullComposition'}:raise ValueError('替换参数无效')
 if 'intent' in replacement and replacement['intent']!='generate':raise ValueError('不支持的图片生成意图')
 intent=replacement.get('intent')
 full_composition=replacement.get('fullComposition',False)
 if not isinstance(full_composition,bool) or (full_composition and (intent!='generate' or replacement.get('task'))):raise ValueError('完整版面仅适用于独立生图')
 style=None
 if 'styleReference' in replacement:
  if intent!='generate' or replacement.get('task') or replacement.get('annotations'):raise ValueError('风格模板仅适用于独立生图')
  style=_image(replacement['styleReference'])
 if 'task' in replacement and replacement['task'] not in ('remove','extend-background') and (replacement['task']!='extract' or intent!='generate' or not replacement.get('reference')):raise ValueError('提取独立素材需要专用空白画布和参考图')
 ident=replacement.get('targetId');prompt=replacement.get('prompt','');reference=replacement.get('reference')
 if not isinstance(ident,str) or not ident or len(ident)>160:raise ValueError('请选择一个图片图层')
 matches=[n for n in scene['nodes'] if isinstance(n,dict) and n.get('id')==ident]
 if len(matches)!=1 or matches[0].get('type')!='image' or matches[0].get('versionArchived'):raise ValueError('只能替换一个当前图片图层')
 node=matches[0]
 groups=scene.get('groups',[]);entries={n['id']:n for n in [*scene['nodes'],*groups]};parents={child:g['id'] for g in groups for child in g.get('children',[])}
 current=ident;visited=set()
 while current is not None:
  if current in visited:raise ValueError('图层分组存在循环')
  visited.add(current);entry=entries[current]
  if entry.get('visible') is False or entry.get('hidden') or entry.get('versionArchived'):raise ValueError('图片图层或父组已隐藏，请先显示当前图层')
  current=parents.get(current)
 # Imported source images are locked by the importer. This exception does not
 # extend to split assets, other layers, or any inherited group lock.
 prior=node.get('imageReplacement');replaced_import=isinstance(prior,dict) and prior.get('importedSource') is True
 active=[n for n in scene['nodes'] if not n.get('versionArchived')]
 original_import=((scene.get('provenance')=='user-image' or node.get('provenance')=='imported-source' or replaced_import) and len(active)==1 and not scene.get('groups') and not scene.get('_partial') and not node.get('sourceAssetId') and not node.get('pendingGeneration') and node.get('x')==0 and node.get('y')==0 and node.get('width')==scene.get('width') and node.get('height')==scene.get('height') and (node.get('src')==scene.get('source') or replaced_import))
 if ident in effective_locked_ids(scene) and not original_import:raise ValueError('图片图层或父组已锁定，请先解锁')
 if not isinstance(prompt,str) or len(prompt)>6000:raise ValueError('替换描述无效或超过 6000 字')
 if reference is not None and (not isinstance(reference,dict) or set(reference)-{'src','region'} or not reference.get('src')):raise ValueError('替换参考图参数无效')
 if not prompt.strip() and reference is None:raise ValueError('请输入替换描述或上传参考图')
 target=_image(node.get('src'));region=_region(replacement.get('region'),target.size)
 if replacement.get('task')=='extend-background':
  if node.get('assetKind')!='background' or intent or region is not None or replacement.get('selection') is not None or reference is not None or replacement.get('annotations') is not None:raise ValueError('背景续补需要单一、完整的已拆背景图层')
  if node.get('rotation') or node.get('displayMask') or node.get('layerStyle') or target.getchannel('A').getextrema()!=(255,255):raise ValueError('背景续补需要无旋转、蒙版及样式的完整不透明底稿')
  sx,sy=node['width']/target.width,node['height']/target.height
  if min(sx,sy)<=0 or abs(sx-sy)>.01*max(sx,sy):raise ValueError('背景图层比例已改变，请先恢复等比尺寸')
 if intent=='generate':
  # Fresh assets use only the dedicated blank canvas; never reinterpret an
  # existing source layer or partial selection as permission to generate anew.
  synthetic=(scene.get('format')=='shijie-scene' and type(scene.get('version')) is int and scene['version']==2 and scene.get('provenance')=='user-image' and original_import and len(scene['nodes'])==1 and ident=='generated-image' and scene.get('groups')==[] and scene.get('edges')==[] and node.get('provenance')=='imported-source' and not any(k in node for k in ('mask','imageReplacement','generationRecord')) and all(scene.get(k)==node['src'] for k in ('source','originalSource','comparisonSource')) and target.size==(scene.get('width'),scene.get('height')))
  if not synthetic or region is not None or replacement.get('selection') is not None:raise ValueError('独立图片生成只能使用专用空白画布，不能直接改写原图或局部选区')
  if target.size not in ((1024,1024),(1536,1024),(1024,1536),(2048,1024),(1536,1152),(1152,1536),(1792,1008),(1008,1792),(2016,864)):raise ValueError('该尺寸不在独立图片生成的画幅预设中')
  extrema=target.getextrema()
  if not (extrema[3]==(0,0) or extrema[3]==(255,255) and all(lo==hi for lo,hi in extrema[:3])):raise ValueError('独立图片生成需要完全透明或纯色不透明的空白画布')
 selection,selection_mask=_selection(replacement.get('selection'),region,target.size)
 ref=None
 if reference is not None:
  ref=_image(reference['src']);ref_region=_region(reference.get('region'),ref.size);ref=ref.crop(_box(ref_region,ref.size))
 annotations=replacement.get('annotations')
 if annotations is not None:
  from source_annotations import validate as validate_annotations
  if replacement.get('task')=='remove':
   if intent is not None or reference is not None or region is not None or replacement.get('selection') is not None:raise ValueError('标注删除使用当前完整原图与语义轮廓，不允许硬裁剪区域或其他参考')
   validate_annotations(annotations,node['src'],target.width,target.height)
   if not any(i.get('purpose')=='remove' and i['strokes'] for i in annotations['items']):raise ValueError('缺少明确标为删除的对象')
  else:
   if replacement.get('task')!='extract' or reference is None or reference.get('region') is not None:raise ValueError('原画标注仅用于完整参考图的独立提取')
   validate_annotations(annotations,reference['src'],ref.width,ref.height)
 if replacement.get('task')=='remove' and annotations is None:raise ValueError('标注删除必须提供绑定原图的独立标注')
 return {'fullComposition':full_composition,'annotations':annotations,'node':node,'image':target,'region':region,'selection':selection,'selectionMask':selection_mask,'intent':intent,'task':replacement.get('task'),'prompt':prompt.strip(),'reference':ref,'styleReference':style,'importedSource':original_import}


def process(source,title,progress,cancelled,original_source=None,on_scene=lambda scene:None,resume_scene=None,replacement=None):
 from session_outputs import run_temporary
 from codex_client import CLIENT
 def generate(home):
  try:return _process(source,title,progress,cancelled,original_source or source,home,resume_scene,replacement)
  finally:
   # Another concurrent task may own the shared worker. Not idle is not failure.
   CLIENT.close()
 return run_temporary(generate)


def _process(source,title,progress,cancelled,original_source,home,resume_scene,replacement,*,preserve_identity=False):
 from codex_client import CLIENT
 from engine import png
 if cancelled():raise InterruptedError('已取消')
 spec=validate_replacement(resume_scene,replacement)
 if source!=(resume_scene.get('comparisonSource') or resume_scene.get('source')):raise ValueError('替换工程原图来源不一致')
 if _image(source).size!=(resume_scene.get('width'),resume_scene.get('height')):raise ValueError('替换工程原图尺寸不一致')
 # Original uploads may exceed the downsampled working image dimensions. They
 # are provenance bytes only, never sent to this selected-layer generation.
 stored=resume_scene.get('originalSource') or source
 if original_source!=stored:raise ValueError('替换工程原文件来源不一致')
 if not isinstance(original_source,str) or len(original_source)>36000000 or not re.fullmatch(r'data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+',original_source):raise ValueError('替换工程原文件无效')
 original_bytes=base64.b64decode(original_source.split(',',1)[1],validate=True)
 try:
  with Image.open(io.BytesIO(original_bytes)) as original:original.verify()
 except (OSError,UnidentifiedImageError,Image.DecompressionBombError) as error:raise ValueError('替换工程原文件无法读取') from error
 original_sha=hashlib.sha256(original_bytes).hexdigest()
 recorded=resume_scene.get('recognition',{}).get('sourceOriginalSHA256')
 if recorded and recorded!=original_sha:raise ValueError('替换工程原文件校验不一致')
 if cancelled():raise InterruptedError('已取消')
 before=spec['image'];region=spec['region'];selection=spec['selection'];home=Path(home)
 model_image=before;model_region=region;left=top=0;right,bottom=before.size
 if region is not None:
  # A close context view keeps small edits legible to the model. The padding
  # is context only; only the requested selection is pasted back.
  px=max(8,math.ceil(region['width']*.3));py=max(8,math.ceil(region['height']*.3))
  left=max(0,region['x']-px);top=max(0,region['y']-py)
  right=min(before.width,region['x']+region['width']+px);bottom=min(before.height,region['y']+region['height']+py)
  model_image=before.crop((left,top,right,bottom))
  model_region={**region,'x':region['x']-left,'y':region['y']-top}
 # Model output uses canonical aspect ratios. Preserve native context geometry
 # by centering it in a square, never stretching or cropping the selected area.
 # Whole layers already at 1:1, 3:2 or 2:3 need no padding.
 expand_left=expand_top=0
 background_frame=_background_frame(before) if spec.get('task')=='remove' and _image(original_source).getchannel('A').getextrema()==(255,255) else None
 transparent_removal=spec.get('task')=='remove' and background_frame is None
 expanding=transparent_removal and spec.get('task')=='remove' and spec.get('annotations',{}).get('allowExpand') is True
 if expanding:
  if spec['node'].get('rotation') or spec['node'].get('displayMask') or spec['node'].get('layerStyle'):raise ValueError('带旋转、蒙版或样式的图层需先生成独立底稿后向外补全')
  from expansion_geometry import margins
  expand_left,expand_top=margins(before.width,before.height,max_pixels=36000000)
  ew=before.width+2*expand_left;eh=before.height+2*expand_top
  if ew*eh>36000000 or max(ew,eh)>6000:raise ValueError('向外补全的目标尺寸超过当前画布上限，请明确较小扩展尺寸')
  expanded=Image.new('RGBA',(ew,eh));expanded.paste(before,(expand_left,expand_top));model_image=expanded
 extending_background=spec.get('task')=='extend-background'
 if extending_background:
  # Use a native landscape/portrait/square frame so the model sees the actual
  # final border. Keep the existing bitmap at 1:1 in its registered window.
  a,b=min(((3,2),(1,1),(2,3)),key=lambda shape:abs(math.log(before.width/before.height*shape[1]/shape[0])))
  unit=min(6000//max(a,b),math.ceil(max(before.width/a,before.height/b)*1.5))
  ew,eh=unit*a,unit*b
  expand_left,expand_top=(ew-before.width)//2,(eh-before.height)//2
  if min(expand_left,expand_top)<1:raise ValueError('已到画布上限，无法按原比例向外补全')
  model_image=Image.new('RGBA',(ew,eh),(127,127,127,255))
  model_image.paste(before,(expand_left,expand_top))
 context_size=model_image.size;pad_x=pad_y=0
 transparent=transparent_removal or (spec.get('task')!='remove' and model_image.getchannel('A').getextrema()[0]<255)
 canonical_whole=region is None and (model_image.width==model_image.height or model_image.width*2==model_image.height*3 or model_image.width*3==model_image.height*2)
 # Preserve the existing 2:1 compatibility path for models without a 2:1 preset.
 fresh_canvas=spec['intent']=='generate' and model_image.size!=(2048,1024)
 if not canonical_whole and not fresh_canvas:
  side=max(context_size);pad_x=(side-context_size[0])//2;pad_y=(side-context_size[1])//2
  canvas=Image.new('RGBA',(side,side),(0,0,0,0) if transparent else (127,127,127,255))
  canvas.paste(model_image,(pad_x,pad_y));model_image=canvas
  if model_region is not None:model_region={**model_region,'x':model_region['x']+pad_x,'y':model_region['y']+pad_y}
 content_box=(pad_x,pad_y,pad_x+context_size[0],pad_y+context_size[1])
 requested_size=model_image.size if fresh_canvas else (1024,1024) if model_image.width==model_image.height else (1536,1024) if model_image.width>model_image.height else (1024,1536)
 if preserve_identity and spec['reference'] is not None and model_region is not None:
  # The original is stronger evidence than a damaged generated patch. Transparent
  # off-canvas reference pixels retain the existing inferred continuation.
  reference=spec['reference'].resize((model_region['width'],model_region['height']),Image.Resampling.LANCZOS)
  model_image=model_image.copy();model_image.alpha_composite(reference,(model_region['x'],model_region['y']))
 source_path=home/'target.png';model_image.save(source_path);images=[source_path]
 if spec['reference'] is not None:
  ref_path=home/'reference.png';spec['reference'].save(ref_path);images.append(ref_path)
 if spec.get('styleReference') is not None:
  style_path=home/'style-reference.png';spec['styleReference'].save(style_path);images.append(style_path)
 full_context_index=None
 if preserve_identity and region is not None:
  context_path=home/'complete-context.png';before.save(context_path);images.append(context_path)
  full_context_index=len(images)
 if spec.get('annotations'):
  from source_annotations import render
  if spec.get('task')=='remove':
   raw=home/'annotation-original.png';before.save(raw);guide=render(spec['annotations'],raw,home/'source-guide.png')
   with Image.open(guide) as im:
    aligned=Image.new('RGBA',model_image.size,(0,0,0,0));aligned.paste(im.convert('RGBA'),(pad_x+expand_left,pad_y+expand_top));aligned.save(guide)
  else:guide=render(spec['annotations'],ref_path,home/'source-guide.png')
  images.append(guide)
 target=home/'candidate.png'
 scope=('第一张附件是原图局部及周围衔接上下文。仅替换附件内的矩形区域（坐标相对于第一张附件左上角，单位为附件像素）：'+json.dumps(model_region,ensure_ascii=False)+'。替换主体必须完整落在此矩形原范围内，头发、额头等轮廓不能上移或越过矩形边界；沿用原对象位置、大小和朝向。矩形外仅用于理解周围衔接，保持不变。') if region else '第一张附件是当前图层完整图片。替换第一张图的整层图片内容。'
 if selection is not None:
  polygons=[selection['points']] if selection['type']=='polygon' else selection['polygons']
  model_polygons=[[[x-left+pad_x,y-top+pad_y] for x,y in points] for points in polygons]
  mask=Image.new('L',model_image.size,0);mask.paste(spec['selectionMask'],(model_region['x'],model_region['y']))
  mask_path=home/'selection-mask.png';mask.save(mask_path);images.append(mask_path)
  scope='第一张附件是原图局部及周围衔接上下文。仅替换以下闭合多边形选区的并集，每个多边形内部按奇偶规则填充，各选区重叠部分仍须替换（坐标相对于第一张附件左上角，单位为附件像素）：'+json.dumps(model_polygons,ensure_ascii=False)+'。最后一张附件是与第一张完全对齐的黑白选区蒙版，白色可替换，黑色必须保留；蒙版仅作范围参考，不能画进输出图。包围框不是替换范围，黑色凹口、自交空洞及套索外全部保持不变。替换主体必须完整落在白色选区内，沿用原对象位置、大小和朝向。'
 layout=f'第一张附件画布为 {model_image.width}×{model_image.height}。原图内容区域为 '+json.dumps({'x':pad_x,'y':pad_y,'width':context_size[0],'height':context_size[1]},ensure_ascii=False)+'；内容区域外是适配画幅的补边，不属于原图内容，不要在补边内生成对象。完整保留附件构图和补边位置，不能把内容放大铺满画布，也不能重排或裁切主体。'
 fresh=spec['intent']=='generate'
 if spec.get('task')=='remove':
  from reference_fidelity import COLOR_PRESERVATION
  from source_annotations import REMOVAL_RULES
  removal_rules=REMOVAL_RULES if transparent_removal else REMOVAL_RULES.replace('空白处透明，禁止涂背景、残留删除对象或标线；','删除处按原有天空、山云及周围背景自然补全，保留完整不透明背景及原有透明画布边距，背景可接触原图片边缘；禁止残留删除对象或标线；')
  prompt=COLOR_PRESERVATION+'第一张是干净目标原图，第二张是同画布的独立彩笔标注。'+removal_rules+layout+'用户要求：'+spec['prompt']+'；保留补充：'+spec['annotations'].get('preserve','')
  if expanding:prompt+='允许完整形体向外补全，旧矩形不是边界。原图位于第一张参考x='+str(pad_x+expand_left)+',y='+str(pad_y+expand_top)+'，原尺寸'+str(before.width)+'×'+str(before.height)+'；保持原内容原位原比例，只补真正缺失/遮挡并按要求去件。新内容可延伸到周围透明新增区域，完整外缘不得贴边截断，禁止缩小主体塞回旧框。'
 elif extending_background:
  from background_extent import object_brief
  prompt=(f'第一张是需要完成的整幅画布 {model_image.width}×{model_image.height}。中间位于 ({expand_left},{expand_top}) 的 {before.width}×{before.height} 原画是已拆出的干净背景。'
          '固定原画内所有物体的位置、比例、方向和造型；原画内的像素将原位保留。在四周灰色区域接续相同材质、光照与笔触，'
          '把每个被原边缘截断的保留物件补画到轮廓完整，留出外侧余量。不要缩小或重排物体，不用单色、镜像、重复或拉伸边缘充数。'
          '请输出整幅连续的不透明场景，不能留灰色边框，不得加回已经去掉的前景或UI。用户要求：'+object_brief(spec['prompt']))
 elif fresh and spec.get('task')=='extract':
  from reference_fidelity import COLOR_PRESERVATION
  prompt=COLOR_PRESERVATION+'用户明确要求从第二张参考图片中提取指定物体或部件为独立透明素材。第一张是输出空白画布。严格保持参考中的主体身份、造型、朝向、表情、配色、材质和画风，补全被遮挡的目标部分，去掉其余物体及背景，不创作新角色。完整保留边缘、字形、描边和自带阴影。输出透明PNG，居中放置但不拉伸，尺寸 '+str(requested_size[0])+'×'+str(requested_size[1])+'。用户提取要求：'+spec['prompt']
 elif fresh:
  prompt='用户明确请求从零创作一张全新独立图片。第一张附件是空白画布，仅用于指定输出尺寸和透明背景选项。请按创作描述自由安排主体和构图，充分使用完整画布。'
  if spec.get('styleReference') is not None:
   if spec['reference'] is not None:prompt+='第二张附件是用户图片参考，保留其中主体身份、造型与特征。'
   prompt+=f'第{len(images)}张附件是风格模板，只取画风、材质与光影，不使用其人物或场景内容。'
  elif spec['reference'] is not None:prompt+='第二张附件是用户提供的参考素材；仅参考其主体、风格与细节，创作新的独立素材。'
  prompt+=f'输出尺寸 {requested_size[0]}×{requested_size[1]}，交付单张完整图片。'
  if spec.get('fullComposition'):prompt+='完整设计内部保留连续构图，设计外围允许透明。'
  else:prompt+=('输出透明背景 PNG，主体之外保持透明通道。' if transparent else '根据创作描述设计完整背景；未指定时使用协调的背景。')
  prompt+='用户创作描述：'+(spec['prompt'] or '参照参考素材创作新图片。')
 else:
  prompt=('按原图证据修复已有素材，主体身份和原有姿态不得改写。' if preserve_identity else '用户明确请求图片替换，可以依描述和参考图更换指定对象的主体身份；保持其他内容。')+scope+layout+f'输出第一张附件的完整画幅，输出尺寸 {requested_size[0]}×{requested_size[1]}，全部内容与坐标统一等比缩放，不要额外裁切、添加边框或生成对比图。保持原透明背景。'
  if spec['reference'] is not None:prompt+=('第二张附件是该区域的原图证据，必须恢复其中已露出的轮廓、姿态、纹理和明暗，不只是风格参考；第一张中的错误部分必须改正。遮挡物须移除，遮挡后的部分自然补全。' if preserve_identity else '第二张附件是用户参考图已裁选的部分；仅参考该部分的对象与细节，按目标图风格、视角、光照融入指定范围。')
  if preserve_identity and spec['reference'] is not None and model_region is not None:prompt+='第一张附件的修复矩形内已放入原图证据：保留目标对象的真实边线和材质，移除其中的背景及其他遮挡对象；原图画幅之外已有的补全部分保持连续。矩形外保持不变。'
  if full_context_index is not None:prompt+=f'第{full_context_index}张附件是同一物体的完整素材参照，尺寸{before.width}×{before.height}，本次修复在该整图的像素范围为'+json.dumps(region,ensure_ascii=False)+'。仅用于理解整体弧度、透视及连续边线；修复处必须与完整形体自然相接。仍然只输出第一张附件的局部画幅，不能输出或重新设计整件素材。'
  prompt+='用户替换描述：'+(spec['prompt'] or '按参考图替换指定对象。')
 if spec['reference'] is not None and spec.get('styleReference') is None and spec.get('task')!='extract':
  from reference_fidelity import REFERENCE_STYLE_PRESERVATION
  prompt+='\n'+REFERENCE_STYLE_PRESERVATION
 if spec.get('annotations'):
  from source_annotations import RULES,summary
  entries=summary(spec['annotations'])
  if spec.get('task')=='remove':
   legend='；'.join(f"{i['color']} {i['name']}（{'移除' if i['purpose']=='remove' else '保留'}）" for i in entries)
   prompt+='\n按第二张图的颜色定位，直接对第一张原图执行去件与补绘，交付一张完成编辑的 PNG。颜色对应：'+legend+'。现在调用图像编辑工具生成结果，不输出方案或表格。'
  else:
   prompt+='\n第三张附件是用户原画彩笔示意。'+RULES+'\n颜色对应：'+json.dumps(entries,ensure_ascii=False)
 progress(.1,'正在移除所选对象并补全底图…' if spec.get('task')=='remove' else '正在生成独立图片候选…' if fresh else '正在生成图片替换候选…')
 from image_provider import CLIENT as IMAGE_CLIENT
 for attempt in range(2):
  try:
   record=IMAGE_CLIENT.generate(prompt,images,target,transparent=transparent and not spec.get('fullComposition'),**({'accept_either_alpha':True} if fresh else {}),cancelled=cancelled,on_status=lambda message:progress(.2,message),allow_identity_change=not preserve_identity and spec.get('task') not in ('extract','remove','extend-background'))
   break
  except RuntimeError as error:
   if attempt or spec.get('task')!='remove' or not str(error).startswith('Codex 未实际调用内置图像生成：') or cancelled():raise
   progress(.2,'未收到图片，正在重新请求生成底图…')
   prompt='直接调用图像生成工具，输出完成去件的整张底图。附件一是原图，附件二是标注。'+legend+'。'+layout+'。'+spec['prompt']

 if cancelled():raise InterruptedError('已取消')
 if not isinstance(record,dict) or record.get('actualImageGeneration') is not True:raise ValueError('替换未完成实际图像生成，原工程已保留')
 with Image.open(target) as generated:
  if generated.width*generated.height>36000000 or max(generated.size)>12000:raise ValueError('生成图片尺寸超限')
  if transparent_removal and (generated.mode!='RGBA' or generated.getchannel('A').getextrema()[0]!=0 or not generated.getchannel('A').getbbox()):raise ValueError('删除候选必须有真实透明通道且保留有效对象，原图未修改')
  candidate=generated.convert('RGBA')
 generated_size=candidate.size
 def unregistered_background(reason):
  # Return a view-only receipt before the temporary generation workspace closes.
  # Both the transaction and persisted-candidate path exclude it from Apply.
  with Image.open(target) as raw:preview=png(raw.convert('RGBA'))
  scene=copy.deepcopy(resume_scene)
  layer=next(n for n in scene['nodes'] if n['id']==spec['node']['id'])
  layer.update(src=preview,assetReviewStatus='NEEDS_REVIEW',reviewIssue=str(reason),
              imageReplacement={'task':'extend-background','reviewOnlyReason':str(reason)},
              generationRecord={k:record[k] for k in ('actualImageGeneration','provider','genId','model') if k in record})
  for key in ('delivery','_sessionId'):scene.pop(key,None)
  if cancelled():raise InterruptedError('已取消')
  progress(1,'已保留生成的原图供查看；配准未通过，无法应用')
  return scene
 canvas_fit=None
 if fresh and region is None and selection is None and not preserve_identity and (candidate.size!=model_image.size or context_size!=model_image.size):
  # Fresh assets have no source registration to preserve. Fit the entire
  # generated frame into the final content area, including for 2:1 canvases
  # whose model input was padded square; the later crop must remove padding only.
  scale=min(context_size[0]/candidate.width,context_size[1]/candidate.height)
  fitted_size=(max(1,round(candidate.width*scale)),max(1,round(candidate.height*scale)))
  offset=((context_size[0]-fitted_size[0])//2,(context_size[1]-fitted_size[1])//2)
  fitted=candidate.resize(fitted_size,Image.Resampling.LANCZOS) if candidate.size!=fitted_size else candidate
  canvas=Image.new('RGBA',model_image.size,(0,0,0,0) if transparent else before.getpixel((0,0)))
  canvas.paste(fitted,(pad_x+offset[0],pad_y+offset[1]));candidate=canvas
  canvas_fit={'mode':'contain','scale':scale,'contentSize':list(fitted_size),'offset':list(offset),'canvasSize':list(context_size)}
 elif candidate.size!=model_image.size:
  # Require the requested aspect ratio. At most one generated pixel (and
  # 0.1% relative ratio error) is permitted for integer-size rounding. Even
  # there, use one shared scale and trim only the fractional outer margin.
  # A normal resize with independent X/Y scales would stretch the subject.
  # Compare integer cross-products first. A shared scale rounded up by a
  # fraction of a pixel would otherwise give Pillow a negative crop offset.
  cross=candidate.width*model_image.height-candidate.height*model_image.width
  dx=max(0,cross)/model_image.height
  dy=max(0,-cross)/model_image.width
  ratio_error=abs(cross)/max(candidate.width*model_image.height,candidate.height*model_image.width)
  if extending_background and (ratio_error>.001 or max(dx,dy)>1.000001):return unregistered_background(f'生成图片比例不符：实际 {candidate.width}×{candidate.height}，目标 {model_image.width}×{model_image.height}；未采用为画外续补')
  if ratio_error>.001 or max(dx,dy)>1.000001:raise ValueError(f'生成图片比例不符合请求：实际 {candidate.width}×{candidate.height}，要求 {requested_size[0]}×{requested_size[1]}（输入画布 {model_image.width}×{model_image.height}，原图内容 {context_size[0]}×{context_size[1]}）。原图已保留；请重试并要求保留完整画布及补边。')
  candidate=candidate.resize(model_image.size,Image.Resampling.LANCZOS,box=(dx/2,dy/2,candidate.width-dx/2,candidate.height-dy/2))
 patch_alignment=None
 if preserve_identity and region is not None and candidate.width*candidate.height<=6000000:
  from asset_geometry import align_to_source
  aligned=align_to_source(source_path,dict(type='image',x=0,y=0,width=candidate.width,height=candidate.height,src=png(candidate)))
  if aligned is not None:
   ax,ay,aw,ah=(aligned[k] for k in ('x','y','width','height'))
   # ponytail: reuse the full-asset feature matcher for small patch drift only.
   # Actual edits can shear by ~3 degrees. Bound corner movement to 8%;
   # larger redesigns cannot be registered safely and remain subject to QA.
   limit=max(4,min(candidate.size)*.08)
   if max(abs(ax),abs(ay),abs(ax+aw-candidate.width),abs(ay+ah-candidate.height))<=limit:
    im=_image(aligned['src']);sx,sy=aw/im.width,ah/im.height
    candidate=im.transform(model_image.size,Image.Transform.AFFINE,(1/sx,0,-ax/sx,0,1/sy,-ay/sy),Image.Resampling.BICUBIC)
    patch_alignment=aligned['sourceAlignment']
 # The optional binary selection mask copies all four generated channels;
 # never use generated alpha as a paste mask. All exterior RGBA bytes survive.
 if region is not None:
  result=before.copy();box=_box(model_region,model_image.size);patch_image=candidate.crop(box)
  if preserve_identity:
   import numpy as np
   old=np.asarray(before.crop(_box(region,before.size)));new=np.array(patch_image)
   h,w=new.shape[:2];yy,xx=np.indices((h,w));band=min(16,max(1,min(w,h)//8))
   weight=np.minimum.reduce([xx,yy,w-1-xx,h-1-yy])/band;weight=np.clip(weight,0,1)
   # Blend colour only where both surfaces are opaque. Keep generated alpha
   # intact so repaired holes/contours cannot acquire a ghost of the old edge.
   weight[(old[:,:,3]<250)|(new[:,:,3]<250)]=1
   new[:,:,:3]=np.rint(old[:,:,:3]*(1-weight[:,:,None])+new[:,:,:3]*weight[:,:,None]).astype('uint8')
   patch_image=Image.fromarray(new)
  result.paste(patch_image,(region['x'],region['y']),spec['selectionMask']);candidate=result
 else:
  if expanding:
   outside=candidate.getchannel('A');outside.paste(0,content_box)
   if outside.getbbox():
    # Register the complete model canvas instead of deleting valid pixels.
    expand_left+=pad_x;expand_top+=pad_y
    content_box=(0,0,*candidate.size)
  candidate=candidate.crop(content_box)
 if transparent_removal and (candidate.getchannel('A').getextrema()[0]!=0 or not candidate.getchannel('A').getbbox()):raise ValueError('删除候选实际内容区未保留真实透明区域或有效对象，原图未修改')
 if background_frame is not None:
  alpha=candidate.getchannel('A')
  if alpha.crop(background_frame).getextrema()!=(255,255):raise ValueError('背景去件候选未保留完整不透明背景，原图未修改')
  # Only the original photographic frame is editable. Copy all four
  # generated channels there; preserve exterior RGBA bytes from the source.
  preserved=before.copy();preserved.paste(candidate.crop(background_frame),background_frame[:2]);candidate=preserved
 if extending_background:
  from background_extent import inspect_margins,align_continuation,preserve_window
  extent={'width':candidate.width,'height':candidate.height,'sourceWindow':{'x':expand_left,'y':expand_top,'width':before.width,'height':before.height}}
  try:
   if candidate.getchannel('A').getextrema()!=(255,255):raise ValueError('背景续补不完整，新增区域含透明像素')
   inspect_margins(candidate,extent)
   candidate=align_continuation(before,candidate,extent)
  except ValueError as error:return unregistered_background(error)
  candidate=preserve_window(before,candidate,extent)
 boundary_risk=False
 if expanding:
  bbox=candidate.getchannel('A').getbbox()
  boundary_risk=bool(bbox and (bbox[0]==0 or bbox[1]==0 or bbox[2]==candidate.width or bbox[3]==candidate.height))
 if region is None and not extending_background and (transparent_removal or spec.get('task')=='extract' or spec['prompt'].startswith('将此图拆为以下透明部件')):
  from image_provider import expects_opaque_material,repair_opaque_interior
  if expects_opaque_material({'instruction':spec['prompt']}):
   candidate,_=repair_opaque_interior(candidate,expected_opaque=True)
 encoded=png(candidate);digest=hashlib.sha256(base64.b64decode(encoded.split(',',1)[1])).hexdigest()
 scene=copy.deepcopy(resume_scene);node=next(n for n in scene['nodes'] if n['id']==spec['node']['id'])
 for key in ('completionBase','completionPlan','sourceFidelity','sourceAlignment','assetReviewChecks','assetReviewAttempts','targetedRepair','colorCorrectionReview','colorCorrectionAttempt','automaticLocalRepair'):node.pop(key,None)
 node.update(src=encoded,provenance=record.get('provider','codex')+'-image-generation',review=True,assetReviewStatus='NOT_REVIEWED',pendingGeneration=False)
 node.pop('reviewIssue',None)
 if boundary_risk:node['reviewIssue']='候选外缘触及扩展画布边缘，可能存在截断；已保留完整结果，请预览核对后决定应用或返修'
 node['generationRecord']={'actualImageGeneration':True,'provider':record.get('provider','codex'),'transparent':candidate.getchannel('A').getextrema()[0]<255,'sourceOriginalSHA256':original_sha,'generatedAssetSHA256':digest}
 node['generationRecord'].update({k:record[k] for k in ('model','genId') if k in record})
 node['generationRecord']['replacementGeometry']={'contextBox':[left,top,right,bottom],'modelCanvasSize':list(model_image.size),'modelContentBox':list(content_box),'requestedSize':list(requested_size),'generatedSize':list(generated_size)}
 if canvas_fit:node['generationRecord']['replacementGeometry']['canvasFit']=canvas_fit
 if patch_alignment:node['generationRecord']['replacementGeometry']['alignment']=patch_alignment
 if full_context_index is not None:node['generationRecord']['replacementGeometry']['fullAssetContextSize']=list(before.size)
 node['imageReplacement']={'version':1,'region':copy.deepcopy(region),'selection':copy.deepcopy(selection),'inputAssetSHA256':hashlib.sha256(base64.b64decode(spec['node']['src'].split(',',1)[1])).hexdigest(),'importedSource':spec['importedSource']}
 if boundary_risk:node['imageReplacement']['boundaryRisk']=True
 if extending_background:
  node.update(backgroundExtent=extent,boundaryReviewRequired=True,positionReviewRequired=False,assetReviewStatus='NEEDS_REVIEW',reviewIssue='原窗口已按原比例保留，请预览核对每个画外物件的完整轮廓和接缝。')
  node['imageReplacement']['task']='extend-background'
 if expanding or extending_background:
  n=spec['node'];sx=n['width']/before.width;sy=n['height']/before.height
  node.update(x=n['x']-expand_left*sx,y=n['y']-expand_top*sy,width=candidate.width*sx,height=candidate.height*sy)
  node['imageReplacement']['expansion']={'left':expand_left,'top':expand_top,'inputWidth':before.width,'inputHeight':before.height,'outputWidth':candidate.width,'outputHeight':candidate.height}
 for key in ('delivery','_sessionId','_projectId'):scene.pop(key,None)
 recognition=scene.setdefault('recognition',{})
 recognition['imageReplacement']={'targetId':node['id'],'region':copy.deepcopy(region),'selection':copy.deepcopy(selection),'status':'NOT_REVIEWED','candidate':True}
 if fresh:
  node['imageReplacement']['intent']='generate';recognition['imageReplacement']['intent']='generate'
 for key in ('reviewStatus','status'):
  if recognition.get(key) in ('PASS','MANUAL_CONFIRMED'):recognition[key]='NOT_REVIEWED'
 if cancelled():raise InterruptedError('已取消')
 progress(1,'独立图片候选已生成，请预览后应用' if fresh else '替换候选已生成，请预览后应用')
 return scene
