/* Explicit raster replacement: generation is a disposable preview until Apply. */
(()=>{
 'use strict';
 const clone=value=>structuredClone(value);
 function equal(a,b){
  if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((value,index)=>equal(value,b[index]));
  const keys=Object.keys(a).filter(k=>!['_assistantChat','_assistantCandidates'].includes(k));return keys.length===Object.keys(b).filter(k=>!['_assistantChat','_assistantCandidates'].includes(k)).length&&keys.every(key=>Object.hasOwn(b,key)&&equal(a[key],b[key]));
 }
 function imported(doc,n){const active=doc.nodes.filter(v=>!v.versionArchived),prior=n.imageReplacement?.importedSource===true;return active.length===1&&!(doc.groups||[]).length&&!doc._partial&&!n.sourceAssetId&&!n.pendingGeneration&&(doc.provenance==='user-image'||n.provenance==='imported-source'||prior)&&n.x===0&&n.y===0&&n.width===doc.width&&n.height===doc.height&&(n.src===doc.source||prior)}
 function target(doc,ids){
  if(!Array.isArray(doc?.nodes))return null;ids=[...ids];let n=ids.length===1?doc.nodes.find(v=>v.id===ids[0]):ids.length===0?doc.nodes.find(v=>!v.versionArchived&&imported(doc,v)):null;
  if(!n||n.type!=='image'||!n.src||n.versionArchived||n.pendingGeneration||n.visible===false||n.hidden===true&&n.visible===undefined)return null;
  const groups=new Map((doc.groups||[]).map(g=>[g.id,g])),parents=new Map();for(const g of groups.values())for(const id of g.children||[])parents.set(id,g.id);
  let p=parents.get(n.id);const seen=new Set();while(p){if(seen.has(p))return null;seen.add(p);const g=groups.get(p);if(!g||g.locked||g.visible===false||g.hidden===true&&g.visible===undefined)return null;p=parents.get(p)}
  return n.locked&&!imported(doc,n)?null:n;
 }
 function targetError(doc,ids){
  if(target(doc,ids))return null;
  const chosen=[...ids],n=chosen.length===1?doc?.nodes?.find(v=>v.id===chosen[0]):null;
  if(chosen.length>1)return '当前选中了多个图层，请指定一个需要修改的图片层';
  if(chosen.length===1&&!n)return '生成前目标图层已不存在，未提交修改';
  if(n?.versionArchived)return '当前选中的是修正前历史版本，未覆盖历史；请选择当前版本后修改';
  if(n?.pendingGeneration)return '所选图片仍待生成，暂时没有可修改的图片内容';
  if(n&&n.type!=='image')return '当前选中的是非图片图层，不能执行图片替换';
  if(n&&!n.src)return '所选图片缺少图片数据，未提交修改';
  if(n)return '所选图片或父组已隐藏或锁定，未提交修改；请核对图层状态';
  return '请选择一个可替换的图片层';
 }
 function rectFromPoints(a,b,box,width,height){
  if(!(box.width>0&&box.height>0&&width>0&&height>0))return null;
  const point=v=>({x:Math.max(0,Math.min(width,(v.x-box.left)*width/box.width)),y:Math.max(0,Math.min(height,(v.y-box.top)*height/box.height))}),p=point(a),q=point(b);
  if(p.x===q.x||p.y===q.y)return null;const x=Math.floor(Math.min(p.x,q.x)),y=Math.floor(Math.min(p.y,q.y)),right=Math.ceil(Math.max(p.x,q.x)),bottom=Math.ceil(Math.max(p.y,q.y));return {x,y,width:right-x,height:bottom-y};
 }
 function previewBounds(region,width,height){
  if(!region)return {x:0,y:0,width,height};const x=Math.max(0,Math.floor(region.x-region.width*.3)),y=Math.max(0,Math.floor(region.y-region.height*.3)),right=Math.min(width,Math.ceil(region.x+region.width*1.3)),bottom=Math.min(height,Math.ceil(region.y+region.height*1.3));return {x,y,width:right-x,height:bottom-y};
 }
 function pointFromClient(point,box,width,height){
  if(!(box.width>0&&box.height>0&&width>0&&height>0)||![point.x,point.y,box.left,box.top].every(Number.isFinite))return null;
  return [Math.max(0,Math.min(width,Math.round((point.x-box.left)*width/box.width))),Math.max(0,Math.min(height,Math.round((point.y-box.top)*height/box.height)))];
 }
 function singlePolygonBounds(points,width,height){
  if(!Array.isArray(points)||points.length<3||points.length>2048)return null;
  if(points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isInteger)||p[0]<0||p[1]<0||p[0]>width||p[1]>height))return null;
  let area=0;for(let i=0;i<points.length;i++){const p=points[i],q=points[(i+1)%points.length];area+=p[0]*q[1]-q[0]*p[1]}
  if(Math.abs(area)<2)return null;
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);return {x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y};
 }
 function selectionPolygons(selection,region=null){if(selection?.type==='polygon')return [selection.points];if(selection?.type==='polygons')return selection.polygons;if(!selection&&region){const r=region;return [[[r.x,r.y],[r.x+r.width,r.y],[r.x+r.width,r.y+r.height],[r.x,r.y+r.height]]]}return [];}
 function polygonBounds(selection,width=Infinity,height=Infinity){
  if(!['polygon','polygons'].includes(selection?.type))return null;const polygons=selectionPolygons(selection);if(!Array.isArray(polygons)||!polygons.length||polygons.length>32)return null;let count=0;const bounds=[];for(const points of polygons){const b=singlePolygonBounds(points,width,height);if(!b||(count+=points.length)>2048)return null;bounds.push(b)}const x=Math.min(...bounds.map(b=>b.x)),y=Math.min(...bounds.map(b=>b.y));return {x,y,width:Math.max(...bounds.map(b=>b.x+b.width))-x,height:Math.max(...bounds.map(b=>b.y+b.height))-y};
 }
 function combineSelections(priorSelection,priorRegion,nextSelection,nextRegion,width=Infinity,height=Infinity){
  const prior=selectionPolygons(priorSelection,priorRegion),next=selectionPolygons(nextSelection,nextRegion);if(!next.length)throw Error('新选区无效，请重新圈选');const polygons=clone([...prior,...next]),selection=polygons.length===1?{type:'polygon',points:polygons[0]}:{type:'polygons',polygons},region=polygonBounds(selection,width,height);if(!region)throw Error('选区无效或超过上限：最多 32 个区域、合计 2048 个点');return {selection,region};
 }
 function cropSelectionReference(image,region,selection,makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c}){
  const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;if(!(width>0&&height>0))throw Error('参考原图尺寸无效');const box=selection?polygonBounds(selection,width,height):region||{x:0,y:0,width,height};if(!box||![box.x,box.y,box.width,box.height].every(Number.isInteger)||box.x<0||box.y<0||box.width<=0||box.height<=0||box.x+box.width>width||box.y+box.height>height)throw Error('参考选区无效，请重新圈选');
  const scale=Math.min(1,6000/box.width,6000/box.height,Math.sqrt(36000000/(box.width*box.height))),w=Math.max(1,Math.floor(box.width*scale)),h=Math.max(1,Math.floor(box.height*scale)),canvas=makeCanvas(w,h),ctx=canvas.getContext('2d');ctx.drawImage(image,box.x,box.y,box.width,box.height,0,0,w,h);
  if(selection){const mask=makeCanvas(w,h),mx=mask.getContext('2d');mx.fillStyle='#fff';for(const points of selectionPolygons(selection)){mx.beginPath();for(let i=0;i<points.length;i++){const x=(points[i][0]-box.x)*w/box.width,y=(points[i][1]-box.y)*h/box.height;if(i)mx.lineTo(x,y);else mx.moveTo(x,y)}mx.closePath();mx.fill('evenodd')}ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0);ctx.globalCompositeOperation='source-over'}
  return {src:canvas.toDataURL('image/png'),width:w,height:h,sourceRegion:clone(box)};
 }
 function restoreReplacementMetadata(before,result){
  const next=clone(result);let restored=false;
  function visit(a,b){if(!a||!b||typeof a!=='object'||typeof b!=='object')return;
   // assistantWire omits these UI-only records; absence is not a scene edit.
   // Restore only omitted values. A changed value must still fail validation.
   for(const key of ['_autoAnnotationIssues','_retiredJobs'])if(Object.hasOwn(a,key)&&!Object.hasOwn(b,key)){b[key]=clone(a[key]);restored=true;}
   if(!Array.isArray(a)&&!Array.isArray(b)&&Object.hasOwn(a,'strokeWidths')&&!Object.hasOwn(b,'strokeWidths')&&equal(a.strokes,b.strokes)&&a.color===b.color){b.strokeWidths=clone(a.strokeWidths);restored=true;}
   if(Array.isArray(a)&&Array.isArray(b)){for(let i=0;i<Math.min(a.length,b.length);i++)visit(a[i],b[i])}else for(const key of Object.keys(a))if(Object.hasOwn(b,key))visit(a[key],b[key]);
  }
  visit(before,next);return restored?next:result;
 }
 function validateCandidate(before,result,id,expansionAllowed=null){
  result=restoreReplacementMetadata(before,result);
  if(!Array.isArray(result?.nodes)||result.nodes.length!==before.nodes.length)throw Error('返回结果改变了图层数量');
  const original=before.nodes.find(n=>n.id===id),changed=result.nodes.find(n=>n.id===id),exp=changed?.imageReplacement?.expansion;let expanded=false;
  const extending=expansionAllowed?.task==='extend-background';
  if(extending){
   if(changed?.imageReplacement?.reviewOnlyReason)throw Error(String(changed.imageReplacement.reviewOnlyReason).slice(0,500));
   const extent=changed?.backgroundExtent,win=extent?.sourceWindow;
   if(!exp||changed?.imageReplacement?.task!=='extend-background'||changed.generationRecord?.actualImageGeneration!==true||changed.src===original.src||!win||extent.width!==exp.outputWidth||extent.height!==exp.outputHeight||win.x!==exp.left||win.y!==exp.top||win.width!==exp.inputWidth||win.height!==exp.inputHeight)throw Error('旧背景回执缺少本次画外续补和原图窗口，未应用');
  }
  if(exp){
   if(!expansionAllowed||exp.inputWidth!==expansionAllowed.width||exp.inputHeight!==expansionAllowed.height||!['left','top','inputWidth','inputHeight','outputWidth','outputHeight'].every(k=>Number.isSafeInteger(exp[k])&&exp[k]>=0)||exp.outputWidth*exp.outputHeight>36000000||Math.max(exp.outputWidth,exp.outputHeight)>6000)throw Error('返回扩展画布与授权尺寸不符');
   if(extending){
    if(Math.min(exp.left,exp.top)<1||exp.left!==Math.floor((exp.outputWidth-exp.inputWidth)/2)||exp.top!==Math.floor((exp.outputHeight-exp.inputHeight)/2))throw Error('背景画外续补未预留完整边距');
   }else if(exp.outputWidth!==exp.inputWidth+2*exp.left||exp.outputHeight!==exp.inputHeight+2*exp.top)throw Error('返回扩展画布与授权尺寸不符');
   const sx=original.width/exp.inputWidth,sy=original.height/exp.inputHeight,want={x:original.x-exp.left*sx,y:original.y-exp.top*sy,width:exp.outputWidth*sx,height:exp.outputHeight*sy};
   if(Object.keys(want).some(k=>!Number.isFinite(changed[k])||Math.abs(want[k]-changed[k])>1e-6))throw Error('扩展画布原位配准不符');
   expanded=true;
  }
  const mutable=new Set(['src','provenance','review','assetReviewStatus','pendingGeneration','reviewIssue','generationRecord','imageReplacement']);
  if(expanded)for(const k of ['x','y','width','height'])mutable.add(k);
  if(extending)for(const k of ['backgroundExtent','boundaryReviewRequired','positionReviewRequired'])mutable.add(k);
  for(let i=0;i<before.nodes.length;i++){const a=before.nodes[i],b=result.nodes[i];if(a.id!==b?.id)throw Error('返回结果改变了图层顺序');if(a.id!==id){if(!equal(a,b))throw Error('返回结果改变了未选图层')}else{for(const key of new Set([...Object.keys(a),...Object.keys(b)]))if(!mutable.has(key)&&!equal(a[key],b[key]))throw Error('返回结果改变了目标图层几何或属性');if(typeof b.src!=='string'||!b.src)throw Error('返回图片无效')}}
  const transient=new Set(['nodes','recognition','_projectId','_splitBaseline','_splitDraftCore','_sessionId','delivery']);for(const key of new Set([...Object.keys(before),...Object.keys(result)]))if(!transient.has(key)&&!equal(before[key],result[key]))throw Error('返回结果改变了工程结构（字段：'+key+'），未应用到工程');
  return result;
 }
 async function paddedImage(src,width,height,x,y){const image=new Image();image.src=src;await image.decode();const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d').drawImage(image,x,y);return canvas.toDataURL('image/png')}
 function visibleSceneBounds(doc,pending){
  const groups=new Map((doc.groups||[]).map(g=>[g.id,g])),parents=new Map();
  for(const group of groups.values())for(const child of group.children||[])parents.set(child,group.id);
  let left=0,top=0,right=doc.width,bottom=doc.height;
  for(const node of doc.nodes){
   const seen=new Set();let item=node,pad=0,visible=true;
   while(item){
    if(seen.has(item.id)||item.versionArchived||item.visible===false||item.visible===undefined&&item.hidden||(item.opacity??1)<=0){visible=false;break}
    seen.add(item.id);if(item.layerStyle)pad+=ShijieLayerStyle.stylePadding(item.layerStyle);
    item=groups.get(parents.get(item.id));
   }
   if(!visible)continue;
   let box=node;
   if(node.type==='text'&&window.ShijieScene?.textInkBounds)box=ShijieScene.textInkBounds(node);
   if(node.type==='image'&&!node.layerStyle&&!node.displayMask&&(node.x<0||node.y<0||node.x+node.width>doc.width||node.y+node.height>doc.height)&&window.studio?.adapter.imageExtent){
    box=window.studio.adapter.imageExtent(node,pending);if(!box)continue;
   }
   const halfW=box.width/2,halfH=box.height/2,cx=box.x+halfW,cy=box.y+halfH;
   if(node.stroke&&node.stroke!=='none')pad+=(node.strokeWidth||0)/2;
   left=Math.min(left,cx-halfW-pad);top=Math.min(top,cy-halfH-pad);
   right=Math.max(right,cx+halfW+pad);bottom=Math.max(bottom,cy+halfH+pad);
  }
  const x=Math.floor(left),y=Math.floor(top);
  return {x,y,width:Math.ceil(right)-x,height:Math.ceil(bottom)-y};
 }
 async function frameExport(doc){
  const pending=[];let frame=visibleSceneBounds(doc,pending);
  if(pending.length){await Promise.all(pending);frame=visibleSceneBounds(doc)}
  if(frame.width===doc.width&&frame.height===doc.height)return doc;
  if(Math.max(frame.width,frame.height)>6000||frame.width*frame.height>36000000)throw Error('可见图层超出整图导出的尺寸上限，可导出所选图层。');
  for(const n of [...doc.nodes,...(doc.groups||[])]){
   if(Number.isFinite(n.x)){n.x-=frame.x;n.y-=frame.y}
   if(n.displayMask)n.displayMask=ShijieLayerStyle.transformMask(n.displayMask,{dx:-frame.x,dy:-frame.y});
  }
  doc.width=frame.width;doc.height=frame.height;return doc;
 }
 async function growToFit(doc,{maxPixels=36000000,onlyIds=null}={}){
  const wanted=onlyIds?new Set(onlyIds):null,entries=new Map([...doc.nodes,...(doc.groups||[])].map(n=>[n.id,n])),parents=new Map();
  for(const g of doc.groups||[])for(const id of g.children||[])parents.set(id,g.id);
  const ns=doc.nodes.filter(n=>{if(wanted&&!wanted.has(n.id))return false;const seen=new Set();while(n){if(seen.has(n.id)||n.versionArchived||n.visible===false||n.hidden&&n.visible===undefined||(n.opacity??1)<=0)return false;seen.add(n.id);n=entries.get(parents.get(n.id))}return true}),boxes=[];
  // ponytail: inspect only out-of-canvas, plain rasters; styled layers retain
  // their full bounds. Scan sequentially, bounded to one bounded pixel buffer at a time.
  for(const n of ns){
   let box=n;
   if(n.type==='image'&&!n.rotation&&!n.layerStyle&&!n.displayMask&&(n.x<0||n.y<0||n.x+n.width>doc.width||n.y+n.height>doc.height)){
    const im=new Image();im.src=n.src;await im.decode();const w=im.naturalWidth||im.width,h=im.naturalHeight||im.height;
    if(!(w>0&&h>0)||Math.max(w,h)>6000||w*h>maxPixels)throw Error('素材像素尺寸无效或超过上限，未扩展画布');
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(im,0,0);
    const ink=ShijieLayerStyle.alphaBounds(canvas,{x:0,y:0,width:0,height:0});
    if(!ink.width||!ink.height)continue;
    box={x:n.x+ink.x*n.width/w,y:n.y+ink.y*n.height/h,width:ink.width*n.width/w,height:ink.height*n.height/h};
   }
   boxes.push(box);
  }
  const x=Math.min(0,...boxes.map(n=>n.x)),y=Math.min(0,...boxes.map(n=>n.y)),dx=Math.ceil(-x),dy=Math.ceil(-y),width=Math.ceil(Math.max(doc.width,...boxes.map(n=>n.x+n.width))+dx),height=Math.ceil(Math.max(doc.height,...boxes.map(n=>n.y+n.height))+dy);
  if(width===doc.width&&height===doc.height&&!dx&&!dy)return doc;
  if(width*height>maxPixels||Math.max(width,height)>6000)throw Error('完整部件需要更大的画布，超过当前尺寸上限；未裁切或应用');
  const src=doc.comparisonSource||doc.source;const padded=await paddedImage(src,width,height,dx,dy);for(const n of [...doc.nodes,...(doc.groups||[])]){if(n.x!==undefined){n.x+=dx;n.y+=dy}if(n.displayMask)n.displayMask=ShijieLayerStyle.transformMask(n.displayMask,{dx,dy})}const marks=doc._sourceAnnotations;if(marks?.version===1&&marks.width===doc.width&&marks.height===doc.height){const hash=async value=>Array.from(new Uint8Array(await (window.ShijieSession||crypto.subtle).digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('');if(marks.sourceHash===await hash(src)){const migrated=clone(marks);migrated.width=width;migrated.height=height;migrated.sourceHash=await hash(padded);for(const item of migrated.items)for(const stroke of item.strokes)for(const point of stroke){point[0]+=dx;point[1]+=dy}doc._sourceAnnotations=migrated}}if(doc.recognition?.sourceFrame){doc.recognition.sourceFrame.x+=dx;doc.recognition.sourceFrame.y+=dy}doc.width=width;doc.height=height;doc.source=doc.comparisonSource=padded;return doc}
 function placeBackground(scene,id){
  const versions=new Set(scene.nodes.filter(n=>n.id===id||n.versionOf===id).map(n=>n.id)),groups=scene.groups||[];
  const ancestry=new Map();for(const g of groups)for(const child of g.children||[])ancestry.set(child,g);
  let unit=id,parent=ancestry.get(id);
  while(parent&&parent.children.every(child=>child===unit||versions.has(child))){unit=parent.id;parent=ancestry.get(unit)}
  function within(node){let item=node.id;while(item){if(item===unit||versions.has(item))return true;item=ancestry.get(item)?.id}return false}
  const before=scene.nodes.find(n=>!within(n)&&!n.versionArchived&&n.visible!==false&&!n.hidden&&n.provenance!=='source-reference'&&n.assetKind!=='background'&&(!parent||parent.children.includes(n.id)));
  if(!before||scene.nodes.findIndex(n=>n.id===id)<scene.nodes.indexOf(before))return;
  const moving=scene.nodes.filter(within),rest=scene.nodes.filter(n=>!within(n));rest.splice(rest.indexOf(before),0,...moving);scene.nodes=rest;
  if(parent){const selected=parent.children.filter(child=>child===unit||versions.has(child));parent.children=parent.children.filter(child=>!selected.includes(child));parent.children.splice(parent.children.indexOf(before.id),0,...selected)}
 }
 function createFlow(env){
  let state=null,sequence=0;
  const sameProject=(a,b)=>a===b||!!a?._projectId&&a._projectId===b?._projectId;
  function release(result,s){if(result&&(result._sessionId||result.delivery?.sessionId)!==(s.before._sessionId||s.before.delivery?.sessionId))env.release(result)}
  function invalidate(){if(!state)return;sequence++;release(state.result,state);state.result=null}
  function assertCurrent(s){const live=env.get();if(!s||state!==s||!sameProject(live,s.owner)||target(live,[s.id])?.id!==s.id||!equal(live.nodes.find(n=>n.id===s.id),s.before.nodes.find(n=>n.id===s.id))||['width','height','source','comparisonSource','_projectId'].some(k=>!equal(live[k],s.before[k]))||!equal((live.groups||[]).filter(g=>g.children?.includes(s.id)),(s.before.groups||[]).filter(g=>g.children?.includes(s.id))))throw Error('工程或选择已改变，候选已失效，请重新打开替换图片')}
  function open(){if(state||env.busy())throw Error('请先完成当前操作');const owner=env.get(),n=target(owner,env.ids());if(!n)throw Error(targetError(owner,env.ids()));state={owner,before:clone(owner),ids:[...env.ids()],id:n.id,result:null,running:false};return clone(n)}
  async function generate(config,onProgress=()=>{}){
   const s=state;if(!s||s.running||env.busy())throw Error('请先完成当前操作');assertCurrent(s);
   const prompt=String(config.prompt||'').trim();if(!prompt&&!config.reference?.src)throw Error('请填写替换描述或上传参考图');const selection=config.selection==null?null:clone(config.selection),region=selection!==null?polygonBounds(selection):config.region?clone(config.region):null;if(selection!==null&&!region)throw Error('圈选区域无效，请重新圈选');invalidate();s.expansionAllowed=config.task==='remove'&&config.annotations?.allowExpand?{width:config.annotations.width,height:config.annotations.height}:null;const token=sequence;s.running=true;env.lock(true);
   try{if(config.task==='extend-background'){
    const original=s.before.nodes.find(n=>n.id===s.id),image=await ShijieScene.loadImage(original.src);assertCurrent(s);
    if(sequence!==token)return null;
    s.expansionAllowed={width:image.naturalWidth||image.width,height:image.naturalHeight||image.height,task:config.task};
   }
   const doc=clone(s.before);delete doc._splitBaseline;delete doc._splitDraftCore;let result=await env.request(doc,{targetId:s.id,region,selection,prompt,reference:config.reference?clone(config.reference):null,...(config.task?{task:config.task}:{}),...(config.annotations?{annotations:clone(config.annotations)}:{})},(v,m)=>{if(state===s&&sequence===token)onProgress(v,m)});if(state!==s||sequence!==token){release(result,s);return null}try{if(!sameProject(env.get(),s.owner))throw Error('已切换工程，候选不能应用到当前工程');result=validateCandidate(s.before,result,s.id,s.expansionAllowed);
    if(s.expansionAllowed?.task==='extend-background'){
     const output=result.nodes.find(n=>n.id===s.id),im=await ShijieScene.loadImage(output.src);
     if((im.naturalWidth||im.width)!==output.backgroundExtent.width||(im.naturalHeight||im.height)!==output.backgroundExtent.height)throw Error('背景续补回执与实际像素尺寸不符');
     if(state!==s||sequence!==token){release(result,s);return null}
    }}catch(e){const matches=result?.nodes?.filter(n=>n.id===s.id)||[],image=matches.length===1?matches[0]:null;if(sameProject(env.get(),s.owner)&&image?.type==='image'&&image.generationRecord?.actualImageGeneration===true&&typeof image.src==='string'&&image.src.length<=48000000&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(image.src)&&image.src!==s.before.nodes.find(n=>n.id===s.id)?.src)e.rejectedImage={src:image.src,name:image.name||'未应用候选',reason:e.message};release(result,s);throw e}s.result=result;return result}
   finally{if(state===s){s.running=false;env.lock(false)}}
  }
  async function previewScene(current){const s=state;if(!s?.result)throw Error('候选已失效，请先生成预览');if(s.running||env.busy())throw Error('请先完成当前操作');assertCurrent(s);validateCandidate(s.before,s.result,s.id,s.expansionAllowed);
   current??=clone(env.get());const next=clone(current),replacement=s.result.nodes.find(n=>n.id===s.id);next.nodes=next.nodes.map(n=>{if(n.id!==s.id)return n;const updated=clone(replacement);if(updated.src!==n.src)delete updated._sourceAnnotations;return updated});const wasImported=imported(s.before,s.before.nodes.find(n=>n.id===s.id)),exp=replacement.imageReplacement?.expansion;if(wasImported){next.source=replacement.src;next.comparisonSource=replacement.src;delete next._sourceAnnotations;if(exp){next.width=exp.outputWidth;next.height=exp.outputHeight;const targetNode=next.nodes.find(n=>n.id===s.id);Object.assign(targetNode,{x:0,y:0,width:next.width,height:next.height})}}if(s.result.recognition){next.recognition={...(next.recognition||{})};for(const key of new Set([...Object.keys(s.before.recognition||{}),...Object.keys(s.result.recognition)]))if(!equal(s.before.recognition?.[key],s.result.recognition[key])){if(Object.hasOwn(s.result.recognition,key))next.recognition[key]=clone(s.result.recognition[key]);else delete next.recognition[key]}}if(next.recognition?.imageReplacement)next.recognition.imageReplacement.candidate=false;delete next._sessionId;delete next.delivery;
   for(const key of ['_assistantChat','_assistantCandidates'])if(Object.hasOwn(env.get()||{},key))next[key]=clone(env.get()[key]);const archived=env.archive(current,next,[s.id]);if(exp){if(wasImported){for(const n of archived.scene.nodes.filter(n=>n.versionArchived&&n.versionOf===s.id)){n.x+=exp.left;n.y+=exp.top}}}
   if(s.expansionAllowed?.task==='extend-background')placeBackground(archived.scene,s.id);
   // The adaptive workspace and frameExport include negative bounds. Preserve the source frame and every other layer's coordinates.
   assertCurrent(s);return archived.scene;
  }
  async function apply(){
   const s=state,current=clone(env.get());const next=await previewScene(current);
   if(!equal(current,env.get()))throw Error('准备应用时工程已改变，请重新核对后应用');
   for(const key of ['_assistantChat','_assistantCandidates'])if(Object.hasOwn(env.get(),key))next[key]=clone(env.get()[key]);
   env.lock(true);try{await env.commit(current,next);release(s.result,s);env.release(s.before);s.result=null;state=null;sequence++;return true}finally{env.lock(false)}
  }
  async function close(){const s=state;if(!s)return;invalidate();state=null;if(s.running){try{await env.cancel()}finally{env.lock(false)}}}
  async function handoff(makeReference,openGeneration){const s=state;if(!s||s.running||env.busy())throw Error('请先完成当前操作');assertCurrent(s);const options=await makeReference();assertCurrent(s);await close();await openGeneration(options);return options;}
  return {open,generate,apply,previewScene,close,handoff,invalidate,base:()=>state?clone(state.before):null,candidate:()=>state?.result||null,running:()=>!!state?.running,current:()=>{try{assertCurrent(state);return !!state}catch{return false}}};
 }
 function pointFromMatrix(point,m,width,height){const det=m.a*m.d-m.b*m.c;if(!Number.isFinite(det)||Math.abs(det)<1e-12)return null;const x=point.x-m.e,y=point.y-m.f;return [Math.max(0,Math.min(width,Math.round((m.d*x-m.c*y)/det))),Math.max(0,Math.min(height,Math.round((m.a*y-m.b*x)/det)))];}
 function createSelectionHistory(initial){let items=[clone(initial)],index=0;return {push(value){if(equal(items[index],value))return;items=items.slice(0,index+1);items.push(clone(value));if(items.length>100)items.shift();index=items.length-1},undo(){if(index>0)index--;return clone(items[index])},redo(){if(index<items.length-1)index++;return clone(items[index])},current:()=>clone(items[index]),canUndo:()=>index>0,canRedo:()=>index<items.length-1};}
 const api=window.ShijieImageReplacement={placeBackground,visibleSceneBounds,frameExport,growToFit,paddedImage,target,targetError,rectFromPoints,pointFromClient,pointFromMatrix,createSelectionHistory,selectionPolygons,combineSelections,cropSelectionReference,polygonBounds,previewBounds,restoreReplacementMetadata,validateCandidate,createFlow};
 if(typeof document==='undefined'||window.studio?.adapter.kind!=='image')return;
 const studio=window.studio,button=document.getElementById('replace-image');if(!button)return;let dialog=null;
 function sync(){const chosen=target(studio.adapter.get(),studio.ids);button.hidden=!chosen;button.disabled=!chosen||studio.isBusy()||!!dialog||!!window.ShijieImageGeneration?.active?.()||typeof window.ShijieSmartSplit?.replaceImage!=='function';if(dialog&&!dialog.flow.current())dialog.stale()}
 const previous=updateButtons;updateButtons=function(...args){const value=previous.apply(this,args);sync();return value};
 function loadImage(src,signal){return new Promise((resolve,reject)=>{const im=new Image(),abort=()=>{im.src='';finish(Error('图片读取已取消'))},finish=(err)=>{im.onload=im.onerror=null;signal?.removeEventListener('abort',abort);err?reject(err):resolve(im)};im.onload=()=>finish();im.onerror=()=>finish(Error('无法读取图片，请使用 PNG、JPG 或 WebP'));signal?.addEventListener('abort',abort,{once:true});im.src=src;if(signal?.aborted)abort()})}
 function readFile(file,signal){return new Promise((resolve,reject)=>{const reader=new FileReader(),abort=()=>reader.abort();signal.addEventListener('abort',abort,{once:true});reader.onload=()=>{signal.removeEventListener('abort',abort);resolve(reader.result)};reader.onerror=reader.onabort=()=>{signal.removeEventListener('abort',abort);reject(Error('参考图读取未完成'))};reader.readAsDataURL(file)})}
 async function open(options={}){
  if(button.disabled||dialog||window.ShijieImageGeneration?.active?.())return;if(options.sourceSrc&&target(studio.adapter.get(),studio.ids)?.src!==options.sourceSrc)throw Error('标注来源已改变，请重新选择');
  const host=document.getElementById('inspector-edit'),board=document.getElementById('board');if(!host||!board)throw Error('主画布或属性栏不可用');
  document.getElementById('tab-edit')?.click();
  const d=document.createElement('section');d.id='image-replace-panel';d.className='image-replace-panel';d.setAttribute('aria-label','圈选编辑图片');
  d.innerHTML='<header><h3>圈选编辑</h3></header><label class="image-replace-intent">选区用途<select id="replace-intent"><option value="reference">选区参考生图（默认）</option><option value="replace">替换选区</option></select></label><p id="replace-intent-note" class="image-replace-help">选区只作为风格参考，按描述生成独立素材，原图保持不变。</p><p class="image-replace-help">直接在主画布圈选，松开闭合。按住 Shift 追加选区，空格拖动平移画布。</p><div class="image-replace-tools"><label>选区工具<select id="replace-selection-mode"><option value="lasso">自由圈选</option><option value="polygon">逐点圈选</option><option value="rectangle">矩形框选</option><option value="whole">整层替换</option></select></label><button type="button" data-clear-target>清除</button></div><div class="image-replace-history"><button type="button" data-selection-undo title="Ctrl+Z">撤销选区</button><button type="button" data-selection-redo title="Ctrl+Shift+Z">重做选区</button><button type="button" data-close-polygon hidden>闭合选区</button></div><p class="image-replace-range" data-target-range aria-live="polite">正在读取图片…</p><label class="image-replace-prompt"><span data-prompt-label>想生成什么独立素材</span><textarea id="replace-prompt" rows="4" maxlength="5600" placeholder="例如：参考圈中文字的字体、材质和光效，生成同风格的“小试牛刀”独立标题素材。"></textarea></label><section data-replacement-reference hidden><div class="image-replace-heading"><h3>替换参考图（可选）</h3><button type="button" data-upload-reference>上传参考图</button><input id="replace-reference-file" type="file" accept="image/png,image/jpeg,image/webp" hidden></div><div class="image-replace-stage image-replace-reference"><p data-reference-empty>上传参考图，也可框选其中一部分</p><canvas id="replace-reference-canvas" aria-label="框选参考图区域" hidden></canvas></div><p class="image-replace-range" data-reference-range>尚未上传</p><div class="image-replace-reference-tools"><button type="button" data-clear-reference-crop disabled>使用完整参考</button><button type="button" data-remove-reference disabled>移除参考图</button></div></section><p id="replace-status" role="status" aria-live="polite">圈选参考内容并填写描述，再点击“用选区生成”。</p><progress id="replace-progress" max="1" value="0" hidden></progress><section class="image-replace-preview" hidden><h3>候选预览 · 尚未应用</h3><figure><figcaption>替换前</figcaption><canvas id="replace-before-canvas"></canvas></figure><figure><figcaption>替换后</figcaption><canvas id="replace-after-canvas"></canvas></figure></section><footer><button type="button" data-cancel>退出</button><button type="button" id="replace-use-reference" class="primary" disabled>用选区生成</button><button type="button" id="replace-generate" class="primary" disabled>生成预览</button><button type="button" id="replace-apply" class="primary" disabled>应用替换</button></footer>';
  const q=s=>d.querySelector(s),controller=new AbortController(),signal=controller.signal;let targetImage=null,referenceImage=null,referenceSrc=null,referenceRegion=null,mode='lasso',intent=options.intent==='replace'?'replace':'reference',handoffBusy=false,targetRegion=null,targetSelection=null,draft=[],drag=null,draftRegion=null,gesturePrior=null,additive=false,closed=false,closing=false,stale=false,applying=false,space=false,referenceLoading=false,referenceRevision=0,previewRevision=0,frame=0;
  const snapshot=()=>({mode,region:targetRegion,selection:targetSelection}),history=createSelectionHistory(snapshot()),message=text=>q('#replace-status').textContent=text;
  const flow=createFlow({get:()=>studio.adapter.get(),ids:()=>[...studio.ids],busy:()=>studio.isBusy(),lock:value=>{setBusy(value);studio.sync(false);if(!closed)update()},request:(doc,replacement,progress)=>ShijieSmartSplit.replaceImage(doc,replacement,progress),cancel:()=>ShijieSmartSplit.cancel(),release:doc=>ShijieSmartSplit.releaseSession(doc),archive:(before,next,ids)=>ShijieRefinementVersions.archiveChanges(before,next,ids),commit:async(before,next)=>{try{await studio.adapter.restore(next);await studio.adapter.finish(before,'替换图片');studio.select([node.id],true)}catch(e){await studio.adapter.restore(before);throw e}}});
  q('#replace-intent').value=intent;q('#replace-prompt').value=options.prompt||'';const node=flow.open(),ns='http://www.w3.org/2000/svg',overlay=document.createElementNS(ns,'svg'),group=document.createElementNS(ns,'g'),hit=document.createElementNS(ns,'rect'),shade=document.createElementNS(ns,'rect'),line=document.createElementNS(ns,'path'),draftLine=document.createElementNS(ns,'path'),defs=document.createElementNS(ns,'defs'),mask=document.createElementNS(ns,'mask'),maskBase=document.createElementNS(ns,'rect'),maskHoles=document.createElementNS(ns,'g'),maskId='replace-mask-'+crypto.randomUUID();overlay.id='replace-target-overlay';overlay.setAttribute('aria-label','主画布圈选区域，按住 Shift 追加选区');overlay.setAttribute('tabindex','0');overlay.setAttribute('role','application');mask.id=maskId;mask.setAttribute('maskUnits','userSpaceOnUse');mask.setAttribute('maskContentUnits','userSpaceOnUse');mask.style.maskType='luminance';maskBase.setAttribute('fill','white');mask.append(maskBase,maskHoles);defs.append(mask);group.append(hit,shade,line,draftLine);overlay.append(group,defs);hit.setAttribute('data-selection-hit','');hit.setAttribute('fill','transparent');hit.style.pointerEvents='all';shade.setAttribute('fill','rgba(20,15,35,.48)');shade.setAttribute('mask','url(#'+maskId+')');for(const el of [shade,line,draftLine])el.style.pointerEvents='none';for(const el of [line,draftLine]){el.setAttribute('fill','none');el.setAttribute('stroke','#c8a8ff');el.setAttribute('stroke-width','2');el.setAttribute('vector-effect','non-scaling-stroke')}draftLine.setAttribute('stroke-dasharray','5 4');
  dialog={flow,close,stale(){if(stale||closed||closing||applying)return;stale=true;invalidate();message('工程或图层已改变，请退出后重新进入圈选替换。')}};
  function update(){if(closed)return;const running=flow.running()||handoffBusy||applying;for(const field of d.querySelectorAll('input,textarea,select,button'))field.disabled=running||stale||closing;q('[data-cancel]').disabled=closing||applying;q('[data-cancel]').textContent=running?'取消生成':'退出';q('#replace-selection-mode').value=mode;q('[data-close-polygon]').hidden=mode!=='polygon';q('[data-close-polygon]').disabled=running||stale||!polygonBounds({type:'polygon',points:draft});q('[data-selection-undo]').disabled=running||stale||!history.canUndo()&&!gesturePrior;q('[data-selection-redo]').disabled=running||stale||!!gesturePrior||!history.canRedo();q('[data-clear-reference-crop]').disabled=running||stale||!referenceImage;q('[data-remove-reference]').disabled=running||stale||!referenceSrc;q('#replace-generate').disabled=running||stale||!targetImage||referenceLoading||!!gesturePrior||!!drag||!!draft.length||(mode!=='whole'&&!targetRegion)||(!q('#replace-prompt').value.trim()&&!referenceSrc);q('#replace-generate').textContent=running?'正在生成…':flow.candidate()?'重新生成':'生成预览';q('#replace-apply').disabled=running||stale||!flow.candidate()||q('.image-replace-preview').hidden;q('#replace-progress').hidden=!flow.running();q('#replace-use-reference').hidden=intent!=='reference';q('#replace-generate').hidden=q('#replace-apply').hidden=intent!=='replace';q('[data-replacement-reference]').hidden=intent!=='replace';q('#replace-use-reference').disabled=running||stale||!targetImage||!!gesturePrior||(mode!=='whole'&&!targetRegion)||typeof window.ShijieImageGeneration?.open!=='function';q('[data-prompt-label]').textContent=intent==='reference'?'想生成什么独立素材':'替换选区描述';q('#replace-intent-note').textContent=intent==='reference'?'选区只作为风格参考，按描述生成独立素材，原图保持不变。':'生成替换预览，确认应用后会修改原图选区。';q('#replace-selection-mode option[value=whole]').textContent=intent==='reference'?'整层参考':'整层替换';hit.style.pointerEvents=running||stale||space?'none':'all';}
  function invalidate(){flow.invalidate();previewRevision++;q('.image-replace-preview').hidden=true;update()}
  let renderedImage=null;
  function alignOverlay(){if(closed||!targetImage)return;if(!overlay.isConnected)board.append(overlay);const doc=studio.adapter.get();if(!doc)return;overlay.setAttribute('viewBox','0 0 '+doc.width+' '+doc.height);overlay.setAttribute('width',doc.width);overlay.setAttribute('height',doc.height);Object.assign(overlay.style,{position:'absolute',left:'0',top:'0',width:doc.width+'px',height:doc.height+'px',overflow:'visible',pointerEvents:'none',zIndex:'5'});if(!renderedImage?.isConnected)renderedImage=[...board.querySelectorAll('image[data-id]')].find(el=>el.getAttribute('data-id')===node.id);const image=renderedImage,base=overlay.getScreenCTM();let matrix;
   if(image?.getScreenCTM()&&base){matrix=base.inverse().multiply(image.getScreenCTM()).translate(image.x.baseVal.value,image.y.baseVal.value).scale(image.width.baseVal.value/targetImage.naturalWidth,image.height.baseVal.value/targetImage.naturalHeight)}else matrix=new DOMMatrix().translate(node.x,node.y).translate(node.width/2,node.height/2).rotate(node.rotation||0).translate(-node.width/2,-node.height/2).scale(node.width/targetImage.naturalWidth,node.height/targetImage.naturalHeight);
   const value='matrix('+[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f].join(' ')+')';if(group.getAttribute('transform')!==value)group.setAttribute('transform',value);
  }
  function animate(){if(closed)return;alignOverlay();frame=requestAnimationFrame(animate)}
  const polygonPath=points=>points?.length?'M'+points.map(p=>p.join(' ')).join('L')+'Z':'';
  function drawTarget(){if(!targetImage)return;alignOverlay();const width=targetImage.naturalWidth,height=targetImage.naturalHeight;for(const el of [hit,shade,maskBase,mask]){el.setAttribute('x','0');el.setAttribute('y','0');el.setAttribute('width',width);el.setAttribute('height',height)}const polygons=selectionPolygons(targetSelection,targetRegion);maskHoles.replaceChildren();for(const points of polygons){const hole=document.createElementNS(ns,'path');hole.setAttribute('d',polygonPath(points));hole.setAttribute('fill','black');hole.setAttribute('fill-rule','evenodd');maskHoles.append(hole)}line.setAttribute('d',polygons.map(polygonPath).join(''));shade.style.display=polygons.length?'':'none';draftLine.setAttribute('d',draftRegion?polygonPath(selectionPolygons(null,draftRegion)[0]):draft.length?'M'+draft.map(p=>p.join(' ')).join('L'):'');const pending=!!gesturePrior;q('[data-target-range]').textContent=pending?(additive?'追加选区':'正在圈选')+' · 已选 '+polygons.length+' 个区域'+(mode==='polygon'?' · Enter 闭合':' · 松开闭合'):targetRegion?'已选 '+polygons.length+' 个区域 · '+targetRegion.width+' × '+targetRegion.height+' px':mode==='whole'?(intent==='reference'?'已选择整层作为参考':'已明确选择整层替换'):'尚未选择区域';}
  function restoreSelection(value){mode=value.mode;targetRegion=clone(value.region);targetSelection=clone(value.selection);drag=null;draft=[];draftRegion=null;gesturePrior=null;additive=false;drawTarget();invalidate()}
  function finishChange(){history.push(snapshot());drawTarget();invalidate()}
  function cancelDraft(){if(!gesturePrior)return;const prior=gesturePrior;restoreSelection(prior);message('已取消本次圈选，保留原选区。')}
  function undoSelection(redo=false){if(flow.running()||handoffBusy||applying||stale)return;if(gesturePrior){cancelDraft();return}restoreSelection(redo?history.redo():history.undo())}
  function localPoint(e){alignOverlay();const matrix=group.getScreenCTM();return matrix?pointFromMatrix({x:e.clientX,y:e.clientY},matrix,targetImage.naturalWidth,targetImage.naturalHeight):null}
  function appendPoint(e){const p=localPoint(e);if(!p)return;const last=draft.at(-1);if(last&&last[0]===p[0]&&last[1]===p[1])return;const priorCount=additive?selectionPolygons(gesturePrior?.selection,gesturePrior?.region).reduce((sum,p)=>sum+p.length,0):0,limit=2048-priorCount;if(draft.length>=limit)draft=draft.filter((_,i)=>i%2===0);draft.push(p)}
  function beginSelection(e){const polygons=selectionPolygons(targetSelection,targetRegion);if(e.shiftKey&&(polygons.length>=32||polygons.reduce((sum,p)=>sum+p.length,0)>2048-(mode==='rectangle'?4:3))){message('追加选区已达上限：最多 32 个区域、合计 2048 个点。请撤销或清除部分选区。');return false}gesturePrior=clone(snapshot());additive=!!e.shiftKey&&polygons.length>0;draft=[];draftRegion=null;if(!additive)targetRegion=targetSelection=null;invalidate();return true}
  function completeSelection(selection,region){const prior=gesturePrior;try{if(!region)throw Error('未形成有效选区');const next=additive?combineSelections(prior.selection,prior.region,selection,region,targetImage.naturalWidth,targetImage.naturalHeight):{selection,region};targetSelection=next.selection;targetRegion=next.region;draft=[];draftRegion=null;gesturePrior=null;additive=false;finishChange();message('选区已完成。按住 Shift 可追加区域，也可输入描述或上传参考图。')}catch(e){if(prior)restoreSelection(prior);message(e.message+'，已保留原选区。')}}
  function finishPolygon(){const selection={type:'polygon',points:draft.map(p=>p.slice())};completeSelection(selection,polygonBounds(selection,targetImage.naturalWidth,targetImage.naturalHeight))}
  function rectBetween(a,b){if(!a||!b||a[0]===b[0]||a[1]===b[1])return null;return {x:Math.min(a[0],b[0]),y:Math.min(a[1],b[1]),width:Math.abs(a[0]-b[0]),height:Math.abs(a[1]-b[1])}}
  hit.addEventListener('pointerdown',e=>{if(e.button!==0||flow.running()||stale||!targetImage||mode==='whole'||space||studio.adapter.panning?.()||drag)return;e.preventDefault();e.stopPropagation();overlay.focus({preventScroll:true});if(mode==='polygon'){if(!gesturePrior&&!beginSelection(e))return;appendPoint(e);drawTarget();update();return}if(!beginSelection(e))return;drag={point:localPoint(e),id:e.pointerId};if(mode==='lasso')appendPoint(e);drawTarget();update();hit.setPointerCapture(e.pointerId)},{signal});
  hit.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;e.stopPropagation();if(mode==='lasso'){const events=e.getCoalescedEvents?.();for(const p of events?.length?events:[e])appendPoint(p)}else draftRegion=rectBetween(drag.point,localPoint(e));drawTarget()},{signal});
  hit.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;e.stopPropagation();const origin=drag;drag=null;if(mode==='lasso'){appendPoint(e);finishPolygon()}else completeSelection(null,rectBetween(origin.point,localPoint(e)));if(hit.hasPointerCapture(e.pointerId))hit.releasePointerCapture(e.pointerId)},{signal});
  const cancelGesture=()=>{if(drag)cancelDraft()};hit.addEventListener('pointercancel',cancelGesture,{signal});hit.addEventListener('lostpointercapture',cancelGesture,{signal});
  function paint(canvas,im,region,view=null){if(!im)return;view=view||previewBounds(null,im.naturalWidth,im.naturalHeight);const ratio=Math.min(1,1000/view.width,700/view.height);canvas.width=Math.max(1,Math.round(view.width*ratio));canvas.height=Math.max(1,Math.round(view.height*ratio));const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,view.x,view.y,view.width,view.height,0,0,canvas.width,canvas.height);if(region){const sx=canvas.width/im.naturalWidth,sy=canvas.height/im.naturalHeight,x=region.x*sx,y=region.y*sy,w=region.width*sx,h=region.height*sy;ctx.fillStyle='rgba(22,18,38,.45)';ctx.beginPath();ctx.rect(0,0,canvas.width,canvas.height);ctx.rect(x,y,w,h);ctx.fill('evenodd');ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(x,y,w,h)}}
  function drawReference(){const has=!!referenceImage;q('#replace-reference-canvas').hidden=!has;q('[data-reference-empty]').hidden=has;if(has)paint(q('#replace-reference-canvas'),referenceImage,referenceRegion);q('[data-reference-range]').textContent=has?referenceRegion?'参考选区：'+referenceRegion.width+' × '+referenceRegion.height+' px':'整张：'+referenceImage.naturalWidth+' × '+referenceImage.naturalHeight+' px':'尚未上传';update()}
  const referenceCanvas=q('#replace-reference-canvas');let refDrag=null;referenceCanvas.addEventListener('pointerdown',e=>{if(e.button!==0||flow.running()||stale||!referenceImage)return;e.preventDefault();refDrag={x:e.clientX,y:e.clientY,prior:referenceRegion};invalidate();referenceCanvas.setPointerCapture(e.pointerId)},{signal});referenceCanvas.addEventListener('pointermove',e=>{if(!refDrag)return;referenceRegion=rectFromPoints(refDrag,{x:e.clientX,y:e.clientY},referenceCanvas.getBoundingClientRect(),referenceImage.naturalWidth,referenceImage.naturalHeight);drawReference()},{signal});referenceCanvas.addEventListener('pointerup',e=>{if(!refDrag)return;referenceRegion=rectFromPoints(refDrag,{x:e.clientX,y:e.clientY},referenceCanvas.getBoundingClientRect(),referenceImage.naturalWidth,referenceImage.naturalHeight)||refDrag.prior;refDrag=null;if(referenceCanvas.hasPointerCapture(e.pointerId))referenceCanvas.releasePointerCapture(e.pointerId);drawReference();invalidate()},{signal});referenceCanvas.addEventListener('pointercancel',()=>{if(refDrag){referenceRegion=refDrag.prior;refDrag=null;drawReference();invalidate()}},{signal});
  async function close(){if(closing||closed||applying)return;closing=true;update();controller.abort();cancelAnimationFrame(frame);try{await flow.close()}catch(e){status('已退出，取消请求未确认：'+e.message+'。晚到结果不会应用。')}finally{window.ShijieCanvasComparison?.close();closed=true;dialog=null;overlay.remove();d.remove();host.classList.remove('image-replace-active');document.body.classList.remove('image-replace-editing');studio.setImageEditing?.(false);studio.sync(false);sync();window.ShijieImageGeneration?.sync?.()}}
  q('[data-cancel]').onclick=()=>close().catch(e=>message(e.message));q('[data-selection-undo]').onclick=()=>undoSelection();q('[data-selection-redo]').onclick=()=>undoSelection(true);q('[data-clear-target]').onclick=()=>{mode=mode==='whole'?'lasso':mode;drag=null;draft=[];draftRegion=null;gesturePrior=null;additive=false;targetRegion=targetSelection=null;finishChange()};q('#replace-selection-mode').onchange=()=>{const nextMode=q('#replace-selection-mode').value;if(gesturePrior)cancelDraft();mode=nextMode;drag=null;draft=[];draftRegion=null;if(mode==='whole')targetRegion=targetSelection=null;finishChange();message(mode==='whole'?'已选择整层替换。':mode==='polygon'?'依次点击轮廓，Enter 闭合；首次点击时按住 Shift 可追加。':'在主画布拖动圈选，按住 Shift 可追加选区。')};q('[data-close-polygon]').onclick=()=>finishPolygon();q('#replace-prompt').addEventListener('input',invalidate,{signal});q('[data-upload-reference]').onclick=()=>q('#replace-reference-file').click();q('[data-clear-reference-crop]').onclick=()=>{referenceRegion=null;drawReference();invalidate()};q('[data-remove-reference]').onclick=()=>{referenceRevision++;referenceSrc=referenceImage=referenceRegion=null;referenceLoading=false;q('#replace-reference-file').value='';drawReference();invalidate()};
  q('#replace-reference-file').addEventListener('change',async()=>{const file=q('#replace-reference-file').files[0];if(!file)return;const revision=++referenceRevision;invalidate();referenceLoading=true;referenceSrc=referenceImage=referenceRegion=null;drawReference();try{if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请上传 PNG、JPG 或 WebP 图片');if(file.size>25*1024*1024)throw Error('参考图不能超过 25 MB');const src=await readFile(file,signal),im=await loadImage(src,signal);if(closed||signal.aborted||revision!==referenceRevision)return;if(im.naturalWidth*im.naturalHeight>36000000||Math.max(im.naturalWidth,im.naturalHeight)>6000)throw Error('参考图不能超过 3600 万像素，最长边不能超过 6000 px');referenceSrc=src;referenceImage=im;message('参考图已上传，可框选其中需要使用的部分。')}catch(e){if(!signal.aborted&&revision===referenceRevision)message(e.message)}finally{if(revision===referenceRevision){referenceLoading=false;drawReference()}}},{signal});
  q('#replace-intent').onchange=()=>{intent=q('#replace-intent').value;invalidate();drawTarget();q('#replace-prompt').placeholder=intent==='reference'?'例如：参考圈中文字的字体、材质和光效，生成同风格的“小试牛刀”独立标题素材。':'例如：把圈中的人物头部换成参考图里的头部，保留原有光照和视角。';message(intent==='reference'?'选区将作为参考图带入独立素材生成；点击后还需手动生成预览。':'已切换为替换选区，确认应用后才修改原图。')};
  q('#replace-use-reference').onclick=async()=>{if(q('#replace-use-reference').disabled||intent!=='reference')return;handoffBusy=true;update();try{await flow.handoff(()=>{const crop=cropSelectionReference(targetImage,targetRegion,targetSelection);return {referenceSrc:crop.src,prompt:q('#replace-prompt').value,transparent:true,sourceLabel:'主画布选区参考 · '+crop.width+' × '+crop.height+' px'}},async options=>{await close();await window.ShijieImageGeneration.open(options)})}catch(e){handoffBusy=false;if(!closed){update();message('参考图未准备好：'+e.message)}else status('参考生图未打开：'+e.message)}};
  const owner=studio.adapter.get();
  let savedCandidateId=null;
  async function discardPreview(){
   try{if(savedCandidateId)await window.ShijieCandidateStore?.remove(savedCandidateId,owner)}
   catch(error){status(error.message);return}
   await close();
  }
  q('#replace-generate').onclick=async()=>{if(intent!=='replace'||q('#replace-generate').disabled)return;invalidate();const revision=++previewRevision;message('正在生成替换候选…');try{const result=await flow.generate({prompt:q('#replace-prompt').value,region:targetRegion,selection:targetSelection,reference:referenceSrc?{src:referenceSrc,region:referenceRegion}:null},(value,text)=>{q('#replace-progress').value=value;message(text)});if(!result||signal.aborted)return;const image=await loadImage(result.nodes.find(n=>n.id===node.id).src,signal);if(signal.aborted||revision!==previewRevision||!flow.candidate())return;if(image.naturalWidth!==targetImage.naturalWidth||image.naturalHeight!==targetImage.naturalHeight)throw Error('候选图片尺寸不符，已拒绝应用');const view=previewBounds(targetRegion,targetImage.naturalWidth,targetImage.naturalHeight);paint(q('#replace-before-canvas'),targetImage,null,view);paint(q('#replace-after-canvas'),image,null,view);q('.image-replace-preview').hidden=false;let saveError='';try{const record=await window.ShijieCandidateStore?.retain({kind:'scene',candidate:result,before:studio.adapter.get(),base:flow.base()});savedCandidateId=record?.id}catch(e){savedCandidateId=e.record?.id;saveError='候选保存失败：'+e.message+'；请点击保存工程重试'}window.ShijieCanvasComparison?.show({before:node.src,after:result.nodes.find(n=>n.id===node.id).src,isCurrent:()=>flow.current(),apply:()=>q('#replace-apply').click(),discard:discardPreview});q('.image-replace-preview').scrollIntoView({block:'start',behavior:'auto'});message(saveError||'候选已保留在当前页面，尚未应用。保存工程后可重开查看。');update()}catch(e){invalidate();if(!signal.aborted)message('生成未完成：'+e.message)}finally{update()}};
  q('#replace-apply').onclick=async()=>{if(intent!=='replace'||q('#replace-apply').disabled)return;applying=true;try{await flow.apply();if(savedCandidateId&&studio.adapter.get())studio.adapter.get()._assistantCandidates=(studio.adapter.get()._assistantCandidates||[]).filter(r=>r.id!==savedCandidateId);let saveFailure='',saved;try{saved=await studio.saveGenerated()}catch(e){saveFailure=e.message}applying=false;await close();status(saveFailure?'替换已应用，但保存失败：'+saveFailure+'；请重试保存':'替换已应用，旧版本已隐藏，可撤销。'+(saved?'已自动保存。':'点击保存工程可保留修改。'))}catch(e){applying=false;invalidate();message('应用未完成：'+e.message)}};
  function handleKey(e){if(closed)return false;if(applying){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();return true}return false}if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(gesturePrior)cancelDraft();else close().catch(()=>{});return true}if(e.target.closest?.('input,textarea,select,[contenteditable=true]'))return false;if((e.key==='Enter'||e.code==='Space')&&e.target.closest?.('button,summary,a[href],[role=button]'))return false;if(e.code==='Space'){e.preventDefault();space=true;update();return false}const mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();if(mod&&(key==='z'||key==='y')){e.preventDefault();e.stopImmediatePropagation();undoSelection(key==='y'||e.shiftKey);return true}if(flow.running()||stale)return false;if(e.key==='Enter'&&mode==='polygon'&&draft.length){e.preventDefault();e.stopImmediatePropagation();finishPolygon();return true}if(e.key==='Backspace'&&mode==='polygon'&&draft.length){e.preventDefault();e.stopImmediatePropagation();draft.pop();drawTarget();invalidate();return true}return false}
  dialog.handleKey=handleKey;window.addEventListener('keydown',handleKey,{capture:true,signal});window.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;update()}},{capture:true,signal});window.addEventListener('blur',()=>{space=false;cancelGesture();update()},{signal});window.addEventListener('pagehide',()=>close().catch(()=>{}),{once:true,signal});d.addEventListener('paste',e=>e.stopPropagation(),{signal});
  host.classList.add('image-replace-active');document.body.classList.add('image-replace-editing');host.append(d);studio.setImageEditing?.(true);sync();try{targetImage=await loadImage(node.src,signal);if(signal.aborted)return;if(options.selection){const region=polygonBounds(options.selection,targetImage.naturalWidth,targetImage.naturalHeight);if(!region)throw Error('标注选区无效');targetSelection=clone(options.selection);targetRegion=region;mode='polygon';intent='replace';q('#replace-intent').value='replace';q('#replace-prompt').value=options.prompt||'';d.querySelector('header h3').textContent='原画标注 · 局部替换';history.push(snapshot())}drawTarget();update();animate();overlay.focus({preventScroll:true})}catch(e){if(!signal.aborted)message(e.message)}
 }
 button.addEventListener('click',()=>open().catch(e=>status('圈选替换未打开：'+e.message)));api.open=open;api.sync=sync;api.active=()=>!!dialog;api.close=()=>dialog?.close();api.handleKey=e=>dialog?.handleKey?.(e)||false;sync();
})();
