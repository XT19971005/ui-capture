'use strict';
const $=id=>document.getElementById(id),S=ShijieScene;let scene=null,selected=null,tool='select',scale=1,busy=false,undo=[],redo=[],task=0,segment=null,saveTimer,layerFilter='all',splitBefore=null,refineBefore=null,cancelPending=false,exporting=false;
let splitClock=null,splitStarted=0,wholeRefineHistory=null,splitReloadTask=null;
const uid=()=>crypto.randomUUID(),status=(message)=>{const text=String(message??'');$('status').textContent=text.length>120?text.split(/\r?\n/)[0].slice(0,100)+'…':text;$('status').title=text;$('status').dataset.actionRequired=String(/失败|错误|未能|未完成|无法|不支持|不能|请先|请重试|请重新/.test(text)&&!window.ShijieLayerOrder?.isActive?.())};
function splitDuration(ms){const seconds=Math.max(0,Math.floor(ms/1000));return seconds<60?seconds+' 秒':Math.floor(seconds/60)+' 分 '+seconds%60+' 秒'}
function splitTimingHistory(previous,timing){const history=structuredClone(Array.isArray(previous?.recognition?.splitTimings)?previous.recognition.splitTimings.filter(t=>t&&Number.isFinite(t.elapsedMs)&&t.elapsedMs>=0):[]),old=previous?.recognition?.timing;for(const entry of [old,timing])if(entry&&Number.isFinite(entry.elapsedMs)&&entry.elapsedMs>=0&&!history.some(t=>t.completedAt===entry.completedAt&&t.elapsedMs===entry.elapsedMs))history.push(structuredClone(entry));return history}
function syncSplitTiming(){
 const timer=$('split-time-summary'),reading=window.ShijieLiveProgress?.footerTiming(scene);
 const value=ms=>Number.isFinite(ms)?(ms>0&&ms<1000?'不足 1 秒':splitDuration(ms)):'—';
 const started=window.ShijieOriginalAnnotations?.activeAnnotationStartedAt?.(scene);
 const annotation=scene?._aiTimingHistory?.findLast(record=>record.kind==='annotations'&&record.status==='completed'&&Number.isFinite(record.totalMs));
 const marking=Number.isFinite(started)?' · 自动标注中 '+value(Math.max(0,Date.now()-started)):annotation?' · 自动标注 '+value(annotation.totalMs):'';
 const text=(scene?'累计分析 ':'分析 ')+value(reading?.understandingMs)+' · 生成 '+value(reading?.splitMs)+' · 总耗时 '+value(reading?.totalMs)+marking;
 timer.title='打开工程时累计各轮已完成的生成；自动标注单独计时。';
 if(timer.textContent!==text)timer.textContent=text;
}
function completionNote(doc=scene){const refine=doc?.recognition?.refineTiming,timing=refine||doc?.recognition?.timing;return timing?' · '+(refine?'精修结束 ':'拆分结束 ')+new Date(timing.completedAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})+' · '+(refine?'本遍耗时 ':'总耗时 ')+splitDuration(timing.elapsedMs):''}
function stopSplitClock(outcome,owner=scene){
 const clock=splitClock;splitClock=null;
 if(clock&&outcome&&owner&&(clock.owner===owner||clock.projectId&&clock.projectId===owner._projectId)){
  const endedAt=Date.now();
  const recorded=window.ShijieLiveProgress?.recordTiming(owner,{id:clock.id,kind:clock.kind,startedAt:splitStarted,endedAt,totalMs:Math.max(0,endedAt-splitStarted),status:outcome});
  if(recorded&&owner===scene)changed();
 }
 syncSplitTiming();
}
function startSplitClock(mode='split',receipt=null){
 splitStarted=receipt?.details?.startedAt||receipt?.startedAt||Date.now();splitClock={owner:scene,projectId:scene?._projectId,id:receipt?.details?.timingId||uid(),kind:mode};
 syncSplitTiming();status('正在连接 Codex…');
 splitFeedback(mode==='selected'?'selected-running':mode==='refine'?'refine-running':'running',mode==='selected'?'正在精修所选图层…':mode==='refine'?'正在精修…':'正在拆分…');
}
function needsReview(doc=scene){return [doc?.recognition?.status,doc?.recognition?.reviewStatus,doc?.recognition?.selectedRefine?.status].includes('NEEDS_REVIEW')||!!doc?.nodes?.some(n=>!n.versionArchived&&n.reviewIssue)}
function viewSource(doc=scene){return doc?.comparisonSource||doc?.source||doc?.originalSource||null}
function replacedImportSource(doc=scene){if(!doc||doc.provenance!=='user-image'||doc._partial||doc._splitBaseline)return null;const active=doc.nodes.filter(n=>!n.versionArchived),n=active.find(n=>n.imageReplacement?.importedSource===true&&n.src===doc.source),r=doc.recognition||{};if(!n||n.type!=='image'||n.imageReplacement?.version!==1||n.imageReplacement.importedSource!==true||n.sourceAssetId||n.assetKind||n.pendingGeneration||n.x!==0||n.y!==0||n.width!==doc.width||n.height!==doc.height||n.src!==doc.source||viewSource(doc)!==n.src||r.extractionStatus||r.automatic||r.timing||r.refineTiming||r.resumePlan||r.pendingGenerationIds?.length||r.resumePendingNodes?.length)return null;return n.src}
function hasSplitScene(doc=scene){if(!doc)return false;const r=doc.recognition||{},b=doc._splitBaseline,saved=b?.scene;return !!(doc._partial||['COMPLETED','INCOMPLETE'].includes(r.extractionStatus)||r.automatic===true||b?.version===1&&b.kind==='completed-split'&&saved&&!splitIncomplete(saved)&&(saved.recognition?.extractionStatus==='COMPLETED'||saved.recognition?.automatic===true))}
// First-time splitting replaces only the imported full image; existing user layers stay above the split result.
function preserveSplitAdditions(before,result){
 const core=before?.recognition?.planningDraft&&before._splitDraftCore;
 if(!before||hasSplitScene(before)&&!core)return result;
 const original=before.nodes.find(n=>!n.versionArchived&&n.type==='image'&&!n.sourceAssetId&&!n.assetKind&&n.provenance!=='generated-image'&&[before.source,viewSource(before)].includes(n.src));
 const replaced=core?new Set(core.nodes.map(n=>n.id)):new Set(original?[original.id]:[]),kept=before.nodes.filter(n=>!replaced.has(n.id));
 if(!kept.length){if(!result.recognition?.planningDraft)return result;const draft=structuredClone(result);draft._splitDraftCore={version:1,nodes:structuredClone(result.nodes),groups:structuredClone(result.groups||[]),edges:structuredClone(result.edges||[])};return draft;}
 const keptIds=new Set(kept.map(n=>n.id)),groups=structuredClone(before.groups||[]),nonempty=new Set(keptIds);let changed=true;
 while(changed){changed=false;for(const g of groups)if(!nonempty.has(g.id)&&g.children.some(id=>nonempty.has(id))){nonempty.add(g.id);changed=true}}
 const retainedGroups=groups.filter(g=>nonempty.has(g.id)).map(g=>({...g,children:g.children.filter(id=>nonempty.has(id))}));
 const occupied=new Set([...result.nodes,...(result.groups||[])].map(n=>n.id));if([...kept,...retainedGroups].some(n=>occupied.has(n.id)))throw Error('拆分结果与已有图层 ID 冲突，原工程已保留');
 const next=structuredClone(result);next.nodes.push(...structuredClone(kept));next.groups=[...(next.groups||[]),...retainedGroups];next.edges=[...(next.edges||[]),...structuredClone((before.edges||[]).filter(e=>keptIds.has(e.from)&&keptIds.has(e.to)))];delete next.delivery;delete next._sessionId;
 if(result.recognition?.planningDraft)next._splitDraftCore={version:1,nodes:structuredClone(result.nodes),groups:structuredClone(result.groups||[]),edges:structuredClone(result.edges||[])};else delete next._splitDraftCore;
 return next;
}
function mergeSplitResult(before,result,fields={}){const retained=preserveSplitAdditions(before,result),next={...before,...retained,...fields};if(retained!==result){delete next.delivery;delete next._sessionId}if(!retained.recognition?.planningDraft)delete next._splitDraftCore;return next}
function splitResumeScene(doc){
 if(!splitIncomplete(doc))return null;
 const next=structuredClone(doc),core=doc._splitDraftCore;
 if(doc.recognition?.planningDraft&&core){
  if(core.version!==1||!Array.isArray(core.nodes)||!Array.isArray(core.groups)||!Array.isArray(core.edges))throw Error('规划草稿保留记录无效，当前工程已保留，请先保存工程');
  const ids=new Set([...core.nodes,...core.groups].map(n=>n.id)),stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v,same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b)),nodeMap=new Map(doc.nodes.map(n=>[n.id,n])),groupMap=new Map((doc.groups||[]).map(g=>[g.id,g]));
  if(core.nodes.some(n=>!same(n,nodeMap.get(n.id)))||core.groups.some(g=>!same(g,groupMap.get(g.id)))||(doc.groups||[]).some(g=>!ids.has(g.id)&&g.children.some(id=>ids.has(id)))||!same(core.edges,(doc.edges||[]).filter(e=>ids.has(e.from)||ids.has(e.to))))throw Error('规划草稿的原图或分组已有编辑，不能用重建覆盖；当前工程和新增图层已保留，请先保存工程');
  next.nodes=structuredClone(core.nodes);next.groups=structuredClone(core.groups);next.edges=structuredClone(core.edges);
 }
 delete next._splitDraftCore;return next;
}

function splitIncomplete(doc=scene){if(!doc)return false;const r=doc.recognition||{},missing=doc.nodes.some(n=>!n.versionArchived&&(n.pendingGeneration||['pending-image-generation','source-crop-fallback'].includes(n.provenance)||n.type==='image'&&n.generationRecord?.actualImageGeneration===false));if(missing||r.pendingGenerationIds?.length||r.resumePendingNodes?.length||r.extractionStatus==='INCOMPLETE')return true;if(r.extractionStatus==='COMPLETED')return false;return !!doc._partial||[r.status,r.reviewStatus].some(v=>['PROCESSING','RUNNING','QUEUED'].includes(v))}
function notReviewed(doc=scene){return [doc?.recognition?.reviewStatus,doc?.recognition?.status].includes('NOT_REVIEWED')}
function syncExportControls(){syncOriginalAssetDownload();exportInfo();const feedback=document.getElementById('split-feedback');if(feedback&&!['running','refine-running'].includes(feedback.dataset.state))feedback.hidden=true;for(const id of ['tab-edit','tab-export'])$(id).disabled=!scene;for(const id of ['image-export-format','image-export-scope'])$(id).disabled=!scene||exporting;$('image-export-run').disabled=!scene?.nodes?.length||exporting||($('image-export-scope').value==='selected'&&!(window.studio?.ids?.size||selected));const view=$('view'),source=viewSource();view.disabled=!scene;for(const option of view.options)option.disabled=option.value!=='design'&&!source}
function exportNotice(message){let el=$('image-export-status');if(!el){el=document.createElement('p');el.id='image-export-status';el.className='tip';el.setAttribute('role','status');$('image-export-run').after(el)}el.textContent=message}
function splitFeedback(kind,message){
 let panel=$('split-feedback');if(!panel){panel=document.createElement('div');panel.id='split-feedback';panel.setAttribute('role','status');panel.setAttribute('aria-live','polite');const text=document.createElement('span');text.id='split-feedback-text';panel.append(text);document.querySelector('.document-bar').after(panel)}
 panel.querySelector('#split-export-psd')?.remove();panel.hidden=false;panel.dataset.state=kind;const failure=/failure/.test(kind),full=String(message??'');$('split-feedback-details')?.remove();$('split-feedback-text').textContent=failure?(kind.startsWith('selected')?'所选图层精修未完成，工程仍在当前页面，可重试。':kind.startsWith('refine')?'精修未完成，完整工程仍在当前页面，可重试。':'拆分未完成 · 已保留 '+(scene?.nodes?.length||0)+' 层 · '+(scene?.nodes?.filter(n=>n.review||n.reviewIssue||n.replacementPending).length||0)+' 层待校对'):full.split(/。|\r?\n/)[0].slice(0,150);syncExportControls();
}
function clearProjectFeedback(){
 setImportError();
 stopSplitClock();status('');const panel=$('split-feedback');if(panel){panel.hidden=true;delete panel.dataset.state}const text=$('split-feedback-text');if(text)text.textContent='';const details=$('split-feedback-details');if(details){details.hidden=true;details.open=false;const full=details.querySelector('pre');if(full)full.textContent=''}const exported=$('image-export-status');if(exported){exported.textContent='';exported.title=''}
}

function legacyBackground(){return scene?.nodes.find(n=>n.type==='rect'&&n.name==='画布底色'&&n.locked&&n.x===0&&n.y===0&&n.width===scene.width&&n.height===scene.height)}
const backgroundUI=ShijieEditorUI.background($('background-settings'),{workspace:$('viewport'),get:()=>scene?{color:scene.background??(legacyBackground()?.visible!==false?legacyBackground()?.fill:null)}:null,busy:()=>busy,set:value=>{if(!scene||busy)return;checkpoint();const legacy=legacyBackground();if(legacy)scene.nodes=scene.nodes.filter(n=>n!==legacy);scene.background=value;refresh();changed();status('画布背景已更新，可按 Ctrl+Z 撤销。')}});
ShijieEditorUI.bindHistory({undo:()=>$('undo').click(),redo:()=>$('redo').click(),busy:()=>busy});
async function persist(){if(scene)window.studio?.scheduleRecovery();return true}
function changed(){clearTimeout(saveTimer);if(window.studio?.scheduleRecovery)window.studio.scheduleRecovery();else saveTimer=setTimeout(persist,600)}
function checkpoint(label='修改图层'){if(scene){undo.push(ShijieProjectCodec.snapshot(scene));if(undo.length>25)undo.shift();redo=[];scene._studioStep={label,time:Date.now()};}updateButtons();}
function updateButtons(){syncSplitTiming();backgroundUI.sync();const eligible=ShijieSmartSplit.canRefine(scene),incomplete=splitIncomplete(),complete=hasSplitScene()&&!incomplete;$('refine-ui').hidden=!eligible;$('refine-ui').disabled=busy||!eligible;for(const id of ['recognize','add-text'])$(id).disabled=!scene||busy;$('save-project').disabled=!scene;$('recognize').hidden=!!scene?._generationStages||!incomplete;$('recognize').disabled=!viewSource()||busy||complete;$('recognize').textContent=scene?._generationStages&&incomplete?'分阶段生成':incomplete?'继续拆分':complete?'拆分完成':'自动拆分';for(const id of ['up','down','delete'])$(id).disabled=!selected||busy;$('undo').disabled=!undo.length||busy;$('redo').disabled=!redo.length||busy;for(const key of ['add-box','clear-image']){const el=$(key);if(el)el.disabled=!scene||busy;}syncExportControls();}
function setBusy(v){
 busy=v;document.querySelectorAll('button,input,textarea,select').forEach(e=>{if(!e.matches('#free-assistant textarea,#free-assistant [data-send]'))e.disabled=v});
 if(v&&scene){for(const id of ['view','zoom','fit','fit-width','zoomin','zoomout','view-settings','layer-search']){const e=$(id);if(e)e.disabled=false;}const hand=document.querySelector('[data-tool="hand"]');if(hand)hand.disabled=false;document.querySelectorAll('[data-filter]').forEach(e=>e.disabled=false);}
 $('cancel').hidden=!v;$('cancel').disabled=false;$('progress').hidden=!v;$('image-job').hidden=!v;
 if(!v){$('progress').value=0;updateButtons();}syncExportControls();
}
function node(){return scene?.nodes.find(n=>n.id===selected);}
let imageOrigin={x:32,y:32},imageDisplayScale=1,imageViewSource=null;
function fit(preserve=true,anchor){if(!scene)return;const v=$('viewport'),world=$('image-world'),w=v.clientWidth,h=v.clientHeight,center=anchor||{x:w/2,y:h/2},point={x:(v.scrollLeft+center.x-imageOrigin.x)/imageDisplayScale,y:(v.scrollTop+center.y-imageOrigin.y)/imageDisplayScale},mode=$('zoom').value,key=scene.source||scene._projectId;if(key!==imageViewSource){preserve=false;imageViewSource=key}const bounds=$('view').value==='source'?{x:0,y:0,width:scene.width,height:scene.height}:ShijieImageReplacement.visibleSceneBounds(scene),left=bounds.x,top=bounds.y,right=left+bounds.width,bottom=top+bounds.height;scale=mode==='fit'?Math.min(1,Math.min((w-64)/bounds.width,(h-64)/bounds.height)):mode==='width'?Math.min(2,(w-64)/bounds.width):+$('zoom').value;scale=Math.max(.002,Math.min(8,scale));const padX=Math.max(160,w/2),padY=Math.max(160,h/2);imageOrigin={x:padX-left*scale,y:padY-top*scale};world.hidden=false;Object.assign(world.style,{width:Math.max(w,(right-left)*scale+padX*2)+'px',height:Math.max(h,(bottom-top)*scale+padY*2)+'px'});Object.assign($('board').style,{left:imageOrigin.x+'px',top:imageOrigin.y+'px',width:scene.width+'px',height:scene.height+'px',transform:'scale('+scale+')'});if(preserve&&(anchor||!['fit','width'].includes(mode))){v.scrollLeft=imageOrigin.x+point.x*scale-center.x;v.scrollTop=imageOrigin.y+point.y*scale-center.y}else{v.scrollLeft=Math.max(0,imageOrigin.x+(left+right)*scale/2-w/2);v.scrollTop=Math.max(0,imageOrigin.y+(top+bottom)*scale/2-h/2)}imageDisplayScale=scale;const label=(scale<.1?(scale*100).toFixed(1):Math.round(scale*100))+'%';if($('zoomlabel'))$('zoomlabel').textContent=label;selection();window.studio?.overlay();}
function selection(){document.getElementById('selection')?.remove();if(window.studio)return;const n=node();if(!n||n.visible===false||$('view').value==='source')return;const box=document.createElement('div');box.id='selection';Object.assign(box.style,{left:n.x+'px',top:n.y+'px',width:n.width+'px',height:n.height+'px'});$('board').append(box);}
// Preview URLs and DOM are disposable. The scene always retains original image
// bytes, native text/path geometry, masks and styles for history/export/recovery.
function createImagePreview(){
 const urls=new Map(),slots=new Map(),parser=new DOMParser();let host=null,documentScene=null,used=null;
 const hidden=n=>n.visible===false||n.visible===undefined&&n.hidden===true;
 function imageURL(src){if(!/^data:image\/(?:png|jpeg|webp);base64,/.test(src||''))return src;used?.add(src);let url=urls.get(src);if(!url){const comma=src.indexOf(','),raw=atob(src.slice(comma+1)),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);url=URL.createObjectURL(new Blob([bytes],{type:src.slice(5,src.indexOf(';'))}));urls.set(src,url)}return url;}
 function maps(doc){const nodes=new Map(S.allNodes(doc).map(n=>[n.id,n])),groups=new Map((doc.groups||[]).map(g=>[g.id,g])),owner=new Map(),edgeIds=new Set();for(const g of groups.values())for(const id of g.children)owner.set(id,g.id);for(let i=0;i<(doc.edges||[]).length;i++){const id='edge-'+i,n=nodes.get(id)||null;edgeIds.add(id);nodes.delete(id);nodes.set(id,n)}return {nodes,groups,owner,edgeIds};}
 function item(id,doc,map){const g=map.groups.get(id),n=map.nodes.get(id),wrapper='<g data-preview-id="'+S.esc(id)+'">';if(!g&&!n||hidden(g||n))return map.edgeIds.has(id)?wrapper+'</g>':'';const content=g?ShijieLayerStyle.styleSvg('<g data-group="'+S.esc(g.id)+'" data-name="'+S.esc(g.name)+'" opacity="'+(g.opacity??1)+'">'+g.children.map(id=>item(id,doc,map)).join('')+'</g>',g,S.groupBounds(doc,g)):S.nodeSvg(n.type==='image'?{...n,src:imageURL(n.src)}:n);return wrapper+content+'</g>';}
 function root(id,map){while(map.owner.has(id))id=map.owner.get(id);return id;}
 function patch(current,next){
  if(current.nodeType!==next.nodeType||current.nodeName!==next.nodeName){current.parentNode.replaceChild(document.importNode(next,true),current);return;}
  if(current.nodeType!==1){if(current.nodeValue!==next.nodeValue)current.nodeValue=next.nodeValue;return;}
  for(const attr of [...current.attributes])if(next.getAttribute(attr.name)===null)current.removeAttribute(attr.name);
  for(const attr of next.attributes)if(current.getAttribute(attr.name)!==attr.value)current.setAttribute(attr.name,attr.value);
  const old=[...current.childNodes],fresh=[...next.childNodes];for(let i=0;i<fresh.length;i++){if(old[i])patch(old[i],fresh[i]);else current.appendChild(document.importNode(fresh[i],true));}for(let i=fresh.length;i<old.length;i++)current.removeChild(old[i]);
 }
 function clear(){for(const url of urls.values())URL.revokeObjectURL(url);urls.clear();slots.clear();host=null;documentScene=null;}
 function render(doc,board,view='design',source=null){
  if(view!=='source')S.assertRenderCapacity(doc);used=new Set();host=board;documentScene=doc;slots.clear();
  if(view==='source')board.replaceChildren();else{const map=maps(doc),roots=[...new Set([...map.nodes.keys()].map(id=>root(id,map)))];board.innerHTML='<svg style="overflow:visible" xmlns="http://www.w3.org/2000/svg" width="'+doc.width+'" height="'+doc.height+'" viewBox="0 0 '+doc.width+' '+doc.height+'">'+roots.map(id=>item(id,doc,map)).join('')+'</svg>';for(const el of board.querySelectorAll('[data-preview-id]'))slots.set(el.getAttribute('data-preview-id'),el);}
  if(source&&view!=='design'){const img=new Image();img.src=imageURL(source);img.className='source';if(view==='overlay')img.style.opacity='.5';board.append(img);}
  for(const [src,url] of urls)if(!used.has(src)){URL.revokeObjectURL(url);urls.delete(src);}used=null;
 }
 function update(doc,ids){
  if(doc!==documentScene||!host)return;const map=maps(doc),targets=new Set(ids);
  // A child movement changes any styled ancestor's effect bounds. Reconcile
  // that small subtree too; unchanged bitmap elements and hrefs stay intact.
  for(const id of ids){let parent=map.owner.get(id);while(parent){const g=map.groups.get(parent);if(g?.layerStyle||g?.displayMask)targets.add(parent);parent=map.owner.get(parent);}}
  for(const [i,e] of (doc.edges||[]).entries())if(targets.has(e.from)||targets.has(e.to))targets.add('edge-'+i);
  for(const id of targets){let parent=map.owner.get(id),covered=false;while(parent){if(targets.has(parent)){covered=true;break;}parent=map.owner.get(parent);}if(covered)continue;const el=slots.get(id);if(!el)continue;const markup=item(id,doc,map);if(!markup)continue;const next=parser.parseFromString('<svg xmlns="http://www.w3.org/2000/svg">'+markup+'</svg>','image/svg+xml').documentElement.firstElementChild;if(next)patch(el,next);}
 }
 return {render,update,clear};
}
const imagePreview=createImagePreview();
function paint(){if(!scene)return;const source=viewSource();if(!source&&$('view').value!=='design')$('view').value='design';imagePreview.render(scene,$('board'),$('view').value,source);fit();}
function annotationLayerName(n){const plans=scene?._generationStages?.plan?.layers||scene?.recognition?.requestedLayers||[],indexed=Number.isInteger(n._generationPlanIndex)?plans[n._generationPlanIndex]:null,plan=(indexed?.name===n.name?indexed:plans.find(p=>p.name===n.name))||Object.values(scene?._annotationStagePlans||{}).flatMap(p=>p.layers||[]).find(p=>p.name===n.name),note=String(plan?.reviewNote||n.reviewIssue||''),match=note.match(/标注\s*[：:]?\s*0*(\d+)/),number=n.annotationNumber||(match?Number(match[1]):null),name=n.name||n.text||n.id;if(!number)return name;const prefix=/^0*(\d+)[\s·、._-]+/.exec(name);return String(number).padStart(2,'0')+' · '+(prefix&&Number(prefix[1])===number?name.slice(prefix[0].length):name)}
function renderList(){const l=$('layer-list');l.replaceChildren();for(const n of [...scene.nodes].reverse().filter(n=>(layerFilter==='all'||(layerFilter==='vector'?['rect','ellipse','path'].includes(n.type):n.type===layerFilter))&&String(n.name||n.text||'').toLowerCase().includes($('layer-search').value.toLowerCase()))){const b=document.createElement('button');b.className='layer'+(n.id===selected?' active':'')+(n.visible===false?' muted':'');b.setAttribute('role','option');b.setAttribute('aria-selected',n.id===selected);b.dataset.id=n.id;const tag=document.createElement('span');tag.className='tag';tag.textContent={text:'T',path:'◇',rect:'□',ellipse:'○',image:'▧'}[n.type];if(n.type==='image'&&n.sourceResourceId){tag.title=n.resourceMaster===false?'同款复制的位置实例，不重复生图':'共享素材底稿';tag.dataset.resourceRole=n.resourceMaster===false?'instance':'master';}const label=document.createElement('span');label.className='label';label.textContent=annotationLayerName(n);b.title=label.textContent; b.append(tag,label);if(n.replacementPending){const warn=document.createElement('small');warn.textContent='待替换';b.append(warn);}b.onclick=()=>{if(!busy){selected=n.id;renderList();props();selection();}};l.append(b);}$('layer-count').textContent=scene.nodes.length;window.studio?.sync(false);}
function props(){const n=node();showTextReference(n);$('no-selection').hidden=!!n;$('properties').hidden=!n;updateButtons();if(!n)return;
 for(const k of ['name','text','x','y','width','height','fontSize','fontWeight','fontFamily','fill','radius','stroke','strokeWidth'])$(k).value=(typeof n[k]==='number'?Math.round(n[k]*100)/100:n[k])??(k==='stroke'?'#161919':k==='strokeWidth'?0:k==='fill'?'#5dceb0':k==='fontWeight'?400:'');$('fontFamily').value=n.fontFamily||'Microsoft YaHei';$('opacity').value=Math.round((n.opacity??1)*100);$('font-label').hidden=n.type!=='text';$('visible').checked=n.visible!==false;$('locked').checked=!!n.locked;$('text-label').hidden=$('type-props').hidden=$('stroke-props').hidden=n.type!=='text';$('fill-label').hidden=n.type==='image';$('radius-label').hidden=n.type!=='rect';}
function phaseWaiting(){const st=scene?._generationStages;return !!(st&&scene._partial&&!st.error&&!st.blocked&&st.completed?.length&&st.completed.length<st.plan.layers.length)}
function refresh(){if(!scene)return;if(phaseWaiting()&&!splitClock)clearProjectFeedback();const feedback=document.getElementById('split-feedback');if(splitIncomplete()&&!phaseWaiting()&&!busy&&feedback&&!feedback.hidden&&['failure','partial'].includes(feedback.dataset.state))document.getElementById('split-feedback-text').textContent='拆分未完成 · 已保留 '+scene.nodes.length+' 层 · '+scene.nodes.filter(n=>n.review||n.reviewIssue||n.replacementPending).length+' 层待校对';if(splitIncomplete()&&!phaseWaiting()&&!busy&&(!document.getElementById('split-feedback')||document.getElementById('split-feedback').hidden))splitFeedback('failure','拆分尚未完成，当前页面保留 '+scene.nodes.length+' 个图层，可继续拆分。');if(!splitIncomplete()&&scene.recognition?.refineTiming&&!busy&&(!document.getElementById('split-feedback')||document.getElementById('split-feedback').hidden))splitFeedback(needsReview(scene)?'review':'success','精修完成'+(needsReview(scene)?' · 需校对':'')+completionNote(scene)+'。可下载 PSD。');$('document-title').textContent=scene.title||'图片重建';const badge=document.querySelector('.document-bar .doc-tag');if(badge)badge.textContent=splitIncomplete()?'可继续拆分':needsReview(scene)?'需校对':'编辑';$('empty').hidden=true;$('board').hidden=false;paint();renderList();props();recognitionSummary();window.studio?.sync();}
function report(){if(scene.recognition?.automatic||scene.recognition?.assistantDirected||scene.recognition?.refineTiming){const review=needsReview(scene),timing=scene.recognition.refineTiming||scene.recognition.timing,when=timing?' · '+new Date(timing.completedAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})+' · 总耗时 '+splitDuration(timing.elapsedMs):'',current=scene.nodes.filter(n=>!n.versionArchived);status(`${scene.recognition.refineTiming?(review?'精修完成，需校对':'精修完成'):(notReviewed()?'首遍拆分结束，未检查':review?'拆分结束，待校对':'智能拆图完成')}${when}：${current.filter(n=>n.type==='text').length} 个文字，${current.filter(n=>['path','rect','ellipse'].includes(n.type)).length} 个形状，${current.filter(n=>n.type==='image'&&n.assetKind&&n.assetKind!=='background').length} 个图片素材。`);return}const texts=scene.nodes.filter(n=>n.type==='text'),pending=texts.filter(n=>n.replacementPending).length;status(`识别出 ${texts.length} 个文字、${scene.nodes.filter(n=>['path','rect','ellipse'].includes(n.type)).length} 个纯色形状。${pending} 个文字待确认替换；人物与复杂纹理仍保留图片。`);}
async function download(data,type,name){const url=URL.createObjectURL(new Blob([data],{type}));const filename=name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,160);try{if(globalThis.chrome?.downloads)await chrome.downloads.download({url,filename,saveAs:true});else{const a=document.createElement('a');a.href=url;a.download=filename;a.click();}}finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}}
function fileData(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('无法读取文件，请重新选择图片。'));r.readAsDataURL(file);});}
function setImportError(message=''){
 const notice=$('image-import-error');
 notice.hidden=!message;
 notice.textContent=message;
}
async function importImage(file){
 if(!file||busy)return;
 if(!/^image\/(png|jpeg|webp)$/.test(file.type)){
  setImportError('无法导入此格式，请选择 PNG、JPG 或 WebP 图片。');
  return;
 }
 if(file.size>25*1024*1024){
  setImportError('图片超过 25 MB，请压缩后再导入。');
  return;
 }
 if(window.studio&&!await window.studio.confirmDiscard())return;
 if(busy)return;
 clearProjectFeedback();const id=++task;setBusy(true);status('正在读取图片…');
 let importedScene=null;
 try{
  const src=await fileData(file),im=await S.loadImage(src);if(task!==id)return;
  const ratio=Math.min(1,2048/im.width,2048/im.height,Math.sqrt(3000000/(im.width*im.height))),w=Math.round(im.width*ratio),h=Math.round(im.height*ratio),c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);const source=c.toDataURL('image/png');
  ShijieSmartSplit.releaseSession(scene);checkpoint('导入图片');scene={format:'shijie-scene',version:2,title:importedImageTitle(file.name.replace(/\.[^.]+$/,'')),_titleSource:'import',width:w,height:h,source,originalSource:src,originalSize:{width:im.width,height:im.height},provenance:'user-image',nodes:[{id:uid(),name:'导入原图',type:'image',x:0,y:0,width:w,height:h,src:source,locked:true}],edges:[]};selected=null;$('view').value='design';refresh();await persist();importedScene=scene;status('已导入图片'+(ratio<1?'，工作图已缩小。':'。'));
 }catch(e){
  if(task===id){
   const message=e?.name==='EncodingError'||!e?.message?'无法读取图片内容，请确认文件完好后重试。':e.message;
   setImportError('导入失败：'+message);
  }
 }finally{if(task===id)setBusy(false)}
 if(!importedScene)return;
 if(!window.ShijieOriginalAnnotations?.open&&document.readyState==='loading'){
  await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
 }
 if(scene!==importedScene||task!==id)return;
 try{await window.ShijieOriginalAnnotations.open()}catch(e){if(scene===importedScene)status('图片已导入，原画标注打开失败：'+e.message)}
}

function workerJob(image,mode='segment',colors=8,exclude=[]){return new Promise((resolve,reject)=>{segment=new Worker('image-segment-worker.js');segment.onmessage=({data})=>{if(data.progress!==undefined){$('progress').value=.75+data.progress*.2;return;}segment?.terminate();segment=null;if(data.error)reject(Error(data.error));else resolve(data);};segment.onerror=e=>{segment?.terminate();segment=null;reject(Error(e.message||'矢量处理失败'));};segment.postMessage({image:{width:image.width,height:image.height,data:image.data.buffer},mode,colors,exclude},[image.data.buffer]);});}
function validateSplitScene(value,stage){try{return S.validate(value)}catch(cause){let detail='';if(Array.isArray(value?.nodes))for(const [index,n] of value.nodes.entries()){try{S.validate({format:'shijie-scene',version:2,width:1,height:1,nodes:[n],edges:[]})}catch(nodeError){if(nodeError.message!==cause.message)continue;const label=String(n?.id||'#'+(index+1)).slice(0,100),name=String(n?.name||'').slice(0,100);detail='；节点 '+label+(name?'「'+name+'」':'')+'（'+(n?.type||'未知类型')+'）';if(n?.type==='path')detail+=typeof n.d!=='string'?'，路径数据不是字符串':n.d.length?'，路径数据长度 '+n.d.length:'，路径数据为空';break}}const error=Error(stage+'校验失败：'+cause.message+detail);error.name='SceneValidationError';error.schemaDiagnostic=true;throw error}}
async function recognize(){
 const reload=window.ShijieSplitReload,pending=reload?.current();
 let receipt=pending?.kind==='split'&&pending.projectId===scene?._projectId?pending:null,keepReceipt=false;
 if(!splitIncomplete()){window.ShijieOriginalAnnotations?.open?.();return;}
 if(scene?._generationStages&&scene._partial){window.ShijieFreeAssistant?.openGenerationStages?.();return}
 if(window.ShijieFreeAssistant?.isBusy?.())return;
 if(!viewSource()||busy||hasSplitScene()&&!splitIncomplete())return;
 const id=++task,before=scene,splitOriginal=replacedImportSource(before)||before.originalSource||viewSource(before);let lastValid=before,returned=null;splitBefore=before;setBusy(true);startSplitClock('split',receipt);
 const acceptPartial=partial=>{validateSplitScene(partial,'阶段结果');const candidate=mergeSplitResult(before,partial,{_projectId:before._projectId,originalSource:splitOriginal,_partial:true,comparisonSource:before.comparisonSource||before.source});validateSplitScene(candidate,'阶段工程');lastValid=candidate;scene=candidate;selected=null;refresh()};
 try{
  const annotations=await window.ShijieOriginalAnnotations?.verifiedPayload(before,[]);if(before._sourceAnnotations?.items?.some(i=>i.strokes?.length)&&!annotations)throw Error('原画标注与当前原图不匹配，本次未提交');
  if(reload){
   const src=viewSource(before),bytes=new TextEncoder().encode(src),digest=await (window.ShijieSession?.digest?window.ShijieSession:crypto.subtle).digest('SHA-256',bytes);
   const sourceHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   if(task!==id)return;
   if(receipt){
    if(receipt.details?.sourceHash!==sourceHash||receipt.details.width!==before.width||receipt.details.height!==before.height)throw Error('原图已改变，未应用拆分结果');
    if(!receipt.jobId)throw Error('未收到原任务编号，无法查询进度，本次没有重新提交');
    receipt.resuming=true;
    $('progress').value=receipt.progress||0;status(receipt.message||'正在接回原拆分任务…');
   }else{
    receipt=await reload.begin(before,'split',{sourceHash,width:before.width,height:before.height,timingId:splitClock.id,startedAt:splitStarted});
    if(task!==id){if(receipt)reload.finish(receipt);return}
   }
   splitReloadTask=receipt;
  }
  if(task!==id)return;
  const result=returned=await ShijieSmartSplit.run(viewSource(before),before.title,(value,message,partial)=>{if(task===id){
   if(partial){acceptPartial(partial);setBusy(true);changed();}
   if(receipt)reload.progress(receipt,value,message);
   $('progress').value=value;status(message);
  }},splitOriginal,splitResumeScene(before),{...(annotations?{annotations}:{}),reloadTask:receipt});
  if(task!==id){ShijieSmartSplit.releaseSession(result);return;}
  validateSplitScene(result,'最终结果');const incomplete=splitIncomplete(result),candidate=mergeSplitResult(before,result,{_projectId:before._projectId,originalSource:splitOriginal,comparisonSource:before.comparisonSource||before.source});validateSplitScene(candidate,'最终工程');const completedAt=new Date().toISOString(),elapsedMs=Date.now()-splitStarted;stopSplitClock('completed',candidate);ShijieSmartSplit.releaseSession(before);scene=before;checkpoint('智能拆图');
  scene={...candidate,recognition:{...result.recognition,timing:{completedAt,elapsedMs},splitTimings:splitTimingHistory(before,{completedAt,elapsedMs})}};if(incomplete)scene._partial=true;else delete scene._partial;selected=null;refresh();window.studio?.setInitial(scene,incomplete?{generatedResults:true}:{completedSplit:true});await persist();try{await window.studio?.saveGenerated(scene)}catch{}if((result._sessionId||result.delivery?.sessionId)&&!(scene._sessionId||scene.delivery?.sessionId))ShijieSmartSplit.releaseSession(result);
  if(incomplete){const message='本次拆分尚未完成，现有图层仍在当前页面；继续拆分只补齐缺少项。';status(message);splitFeedback('partial',message)}else{report();const review=needsReview(scene);splitFeedback(notReviewed()?'unreviewed':review?'review':'success',`${notReviewed()?'首遍拆分结束 · 未检查':review?'拆分结束 · 待校对':'拆分完成'} · ${new Date(completedAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})} · 总耗时 ${splitDuration(elapsedMs)}`)}
 }catch(e){if(task===id){
  keepReceipt=!!receipt&&(e.reloadPending||e.deliveryPending);
  if(keepReceipt){stopSplitClock();status('原拆分任务连接中断，点击「继续拆分」可重新查询原任务。');return}
  let failure=e;if(e.partial){try{acceptPartial(e.partial)}catch(invalid){if(!e.schemaDiagnostic)failure=invalid}}scene=lastValid;stopSplitClock(e.name==='AbortError'?'cancelled':'failed');const resultId=returned?._sessionId||returned?.delivery?.sessionId,retainedId=lastValid?._sessionId||lastValid?.delivery?.sessionId;if(resultId&&resultId!==retainedId)ShijieSmartSplit.releaseSession(returned);selected=null;refresh();await persist();const kept=(splitIncomplete()?'现有图层仍在当前页面，可继续补齐缺少项。':'工程仍在当前页面，可重试。')+'需保留请点击保存工程。';status((e.name==='AbortError'?'已取消。':'拆分暂停。')+kept);splitFeedback(e.name==='AbortError'?'cancelled':'failure',(e.name==='AbortError'?'已取消。':'拆分未完成：'+failure.message+'。')+kept)}}
 finally{if(receipt&&!keepReceipt)reload.finish(receipt);if(task===id){splitReloadTask=null;stopSplitClock();splitBefore=null;setBusy(false);window.studio?.sync(false);await window.studio?.saveCheckpoint('拆分任务结束').catch(e=>status('保存失败：'+e.message+'；当前结果仍在页面，请重试保存。'))}}
}
function assertRefineResult(before,result){if(!result||result._partial)throw Error('精修结果尚未完成');const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v,eq=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));if(!eq(before.nodes.filter(n=>n.type==='image'||n.assetKind==='background'),result.nodes?.filter(n=>n.type==='image'||n.assetKind==='background'))||!eq(before.groups||[],result.groups||[])||!eq(before.background,result.background)||!eq(before.edges||[],result.edges||[])||['source','originalSource','comparisonSource'].some(k=>!eq(before[k]??null,result[k]??null))||before.width!==result.width||before.height!==result.height)throw Error('精修结果更改了图片、父组或画板，完整工程已保留')}
async function refineUI(){
 if(busy||!ShijieSmartSplit.canRefine(scene))return;const id=++task,before=structuredClone(scene),past=undo.slice(),future=redo.slice();let returned=null;wholeRefineHistory={id,past,future};refineBefore=before;setBusy(true);startSplitClock('refine');
 const releaseReturned=()=>{const kept=new Set([before._sessionId,before.delivery?.sessionId]);for(const sessionId of new Set([returned?._sessionId,returned?.delivery?.sessionId]))if(typeof sessionId==='string'&&sessionId&&!kept.has(sessionId))try{ShijieSmartSplit.releaseSession({_sessionId:sessionId})}catch(_){}};
 try{await window.studio.flush();if(task!==id)return;const result=returned=await ShijieSmartSplit.refine(before,(value,message)=>{if(task===id){$('progress').value=value;status(message)}});if(task!==id)return;assertRefineResult(before,result);S.validate(result);const versioned=ShijieRefinementVersions.archiveChanges(before,result).scene;S.validate(versioned);const completedAt=new Date().toISOString(),elapsedMs=Date.now()-splitStarted;scene=structuredClone(before);checkpoint('精修 UI');scene={...before,...versioned,_projectId:before._projectId,_studioStep:{label:'精修 UI',time:Date.now()},recognition:{...before.recognition,...versioned.recognition,refineTiming:{completedAt,elapsedMs}}};stopSplitClock('completed');delete scene._sessionId;delete scene.delivery;if(splitIncomplete(scene))scene._partial=true;else delete scene._partial;selected=null;refresh();await window.studio.flush();if(task!==id)return;ShijieSmartSplit.releaseSession(before);report();splitFeedback(needsReview(scene)?'review':'success','精修完成'+(needsReview(scene)?' · 需校对':'')+' · '+new Date(completedAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})+' · 本遍耗时 '+splitDuration(elapsedMs)+'。可下载 PSD。');
 }catch(e){if(task===id){scene=before;stopSplitClock(e.name==='AbortError'?'cancelled':'failed');undo=past;redo=future;selected=null;refresh();await persist();status(e.name==='AbortError'?'精修已取消，完整工程仍在当前页面。':'精修未完成，完整工程仍在当前页面，可重试。');splitFeedback(e.name==='AbortError'?'refine-cancelled':'refine-failure',(e.name==='AbortError'?'精修已取消。':'精修未完成：'+e.message+'。')+'完整工程仍在当前页面，需保留请点击保存工程。')}}finally{releaseReturned();if(task===id){wholeRefineHistory=null;refineBefore=null;stopSplitClock();setBusy(false);window.studio?.sync(false);await window.studio?.saveCheckpoint('生成任务结束').catch(e=>status('保存失败：'+e.message+'；当前结果仍在页面，请重试保存。'))}}
}
$('refine-ui').onclick=refineUI;
function recognitionSummary(){const warning=$('pending-export-note'),pending=scene?.nodes.filter(n=>n.replacementPending)||[];warning.hidden=!pending.length;warning.textContent=`${pending.length} 个文字待替换。`;const el=$('recognition-summary');el.replaceChildren();el.hidden=!scene?.recognition;if(el.hidden)return;const counts=document.createElement('b');counts.textContent=`${scene.nodes.filter(n=>n.type==='text').length} 文字 · ${scene.nodes.filter(n=>['path','rect','ellipse'].includes(n.type)).length} 形状 · ${scene.nodes.filter(n=>n.type==='image').length} 图片`;el.append(counts);const reviewState=needsReview()?'NEEDS_REVIEW':notReviewed()?'NOT_REVIEWED':scene.recognition.reviewStatus||scene.recognition.status;if(reviewState&&reviewState!=='MANUAL_CONFIRMED'){const badge=document.createElement('span');badge.className='quality-state'+(reviewState==='PASS'?' pass':'');badge.textContent=splitIncomplete()?(busy?'拆分中':'可继续拆分'):reviewState==='NOT_REVIEWED'?'未检查':reviewState==='PASS'?'已复核':'待校对';el.append(badge)}if(scene.recognition.timing&&!scene.recognition.refineTiming){const timing=document.createElement('p');timing.textContent='拆分耗时 '+splitDuration(scene.recognition.timing.elapsedMs)+(Number.isFinite(scene.recognition.timing.totalMs)?' · 含AI理解共 '+splitDuration(scene.recognition.timing.totalMs):'');el.append(timing)}if(scene.recognition.refineTiming){const timing=document.createElement('p');timing.textContent='本遍精修完成 '+new Date(scene.recognition.refineTiming.completedAt).toLocaleString('zh-CN')+' · 耗时 '+splitDuration(scene.recognition.refineTiming.elapsedMs);el.append(timing)}if(scene.recognition.reviewSummary&&!/手动校对|逐层确认/.test(scene.recognition.reviewSummary)){const details=document.createElement('details');details.className='recognition-details';const head=document.createElement('summary');head.textContent='复核详情';const note=document.createElement('p');note.textContent=scene.recognition.reviewSummary;details.append(head,note);el.append(details)}const issues=[...new Set([...(scene.recognition.warnings||[]),...(scene.recognition.refinementWarnings||[]),...[...new Set((scene.recognition.selectedRefine?.notes||[]).filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()))].slice(0,3).map(v=>(scene.recognition.selectedRefine?.region?'框选区域：':'选中项：')+v.slice(0,220)),...scene.nodes.filter(n=>n.reviewIssue).map(n=>(n.name||n.id)+'：'+n.reviewIssue)].filter(v=>typeof v==='string'&&v.trim()))];if(issues.length){const details=document.createElement('details');details.className='recognition-details';const head=document.createElement('summary');head.textContent='待校对 '+issues.length+' 项';const list=document.createElement('ul');for(const issue of issues){const li=document.createElement('li'),text=document.createElement('span');text.textContent=issue;li.append(text);const n=scene.nodes.find(n=>issue.startsWith(n.id+'：')||issue.startsWith(n.id+':')||issue.startsWith((n.name||n.id)+'：'));if(n){const locate=document.createElement('button');locate.type='button';locate.textContent='查看图层';locate.onclick=()=>{el.closest('dialog')?.close();window.studio?.select([n.id],true);$('tab-edit').click()};li.append(locate)}list.append(li)}details.append(head,list);el.append(details)}if(scene.delivery?.project){const open=document.createElement('button');open.textContent='打开输出';open.title=scene.delivery.project;open.onclick=()=>ShijieSmartSplit.openOutput(scene.delivery.project).catch(e=>status(e.message));el.append(open)}if(pending.length){const next=document.createElement('button');next.textContent='下一个待替换文字';next.onclick=()=>{el.closest('dialog')?.close();const i=pending.findIndex(n=>n.id===selected);window.studio.select([pending[(i+1)%pending.length].id],true);$('tab-edit').click();$('text').focus()};el.append(next)}}
function recognizedBox(n){const b=n?.sourceBox;if(!b||!scene||!['x0','y0','x1','y1'].every(k=>Number.isFinite(b[k]))||b.x0<0||b.y0<0||b.x1<=b.x0||b.y1<=b.y0||b.x1>scene.width||b.y1>scene.height)return null;return b}
async function showTextReference(n){const panel=$('recognition-review');panel.hidden=!(recognizedBox(n)&&scene?.source);if(panel.hidden)return;const b=n.sourceBox,canvas=$('text-reference'),source=scene.source;const im=await S.loadImage(source);if(selected!==n.id||scene.source!==source)return;const padding=6;canvas.width=b.x1-b.x0+padding*2;canvas.height=b.y1-b.y0+padding*2;canvas.getContext('2d').drawImage(im,b.x0-padding,b.y0-padding,canvas.width,canvas.height,0,0,canvas.width,canvas.height);$('apply-recognized').hidden=!n.replacementPending;$('replacement-hint').textContent=n.replacementPending?'请先校对下方文字。使用文字层会局部补色，复杂背景可能留下痕迹，可撤销。':'文字已独立'}
$('apply-recognized').onclick=()=>{const n=node();if(!n?.replacementPending||busy||!recognizedBox(n))return;checkpoint('替换识别文字');const b=recognizedBox(n);scene.nodes.splice(scene.nodes.indexOf(n),0,{id:uid(),name:'文字背景补色',type:'rect',x:b.x0,y:b.y0,width:b.x1-b.x0+1,height:b.y1-b.y0+1,fill:/^#[0-9a-f]{6}$/i.test(n.backgroundSample||'')?n.backgroundSample:'#ffffff',locked:true,provenance:'text-background-estimate'});n.visible=true;n.replacementPending=false;refresh();changed();status('已使用可编辑文字；背景为估计补色，可按 Ctrl+Z 撤销。')};

function point(e){const r=$('board').getBoundingClientRect();return {x:(e.clientX-r.left)/scale,y:(e.clientY-r.top)/scale};}
function setTool(t){tool=t;document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===tool));$('board').style.cursor=t==='select'?'default':'crosshair';$('viewport').classList.toggle('hand',t==='hand');if(!['select','hand'].includes(t))status('在画布拖动框选区域。'+(t==='trace'?'艺术字与图标会被描摹为可编辑路径。':''));window.studio?.sync(false);}
async function cropRegion(b,trace){if(!scene.source)return;const id=++task;setBusy(true);try{const im=await S.loadImage(scene.source),c=document.createElement('canvas');c.width=b.width;c.height=b.height;const cx=c.getContext('2d');cx.drawImage(im,b.x,b.y,b.width,b.height,0,0,b.width,b.height);let nodes;if(trace){status('正在描摹选区…');const data=await workerJob(cx.getImageData(0,0,c.width,c.height),'trace',+$('trace-colors').value);if(task!==id)return;nodes=data.paths.map((p,i)=>({id:uid(),type:'path',name:'局部矢量 '+(i+1),...b,...p,review:true,provenance:'local-trace'}));}else nodes=[{id:uid(),type:'image',name:'提取图片',...b,src:c.toDataURL(),provenance:'manual'}];if(scene.nodes.length+nodes.length>700)throw Error('图层数量超限，请缩小选区');const nextScene=structuredClone(scene); // Clear underlying raster pixels so moved crops do not leave duplicate images.
 for(const n of nextScene.nodes.filter(n=>n.type==='image')){const image=await S.loadImage(n.src),r=document.createElement('canvas');r.width=Math.round(n.width);r.height=Math.round(n.height);const rc=r.getContext('2d');rc.drawImage(image,0,0,r.width,r.height);rc.clearRect(b.x-n.x,b.y-n.y,b.width,b.height);n.src=r.toDataURL();}
 if(task!==id)return;checkpoint();scene=nextScene;scene.nodes.push(...nodes);selected=nodes.at(-1)?.id;refresh();changed();status(trace?'已生成 '+nodes.length+' 个真实矢量路径层。请对照原图检查轮廓。':'图片已提取为独立图层，可移动与导出。');}catch(e){if(task===id)status(e.message);}finally{if(task===id)setBusy(false);setTool('select');}}
$('board').ondblclick=e=>{if(busy||$('view').value==='source')return;const id=e.target.closest('[data-id]')?.dataset.id,n=scene?.nodes.find(n=>n.id===id);if(n?.type==='text'){selected=id;props();$('tab-edit').click();$('text').focus();$('text').select();}};
$('board').onpointerdown=e=>{if(!scene||busy||e.button!==0||$('view').value==='source')return;const start=point(e);if(tool==='hand')return;if(tool==='select'){const target=e.target.closest('[data-id]'),n=scene.nodes.find(n=>n.id===target?.dataset.id);if(n)selected=n.id;else selected=null;renderList();props();selection();if(!n||n.locked)return;const before=ShijieProjectCodec.snapshot(scene);let moved=false;const nx=n.x,ny=n.y;$('board').setPointerCapture(e.pointerId);$('board').onpointermove=ev=>{const p=point(ev);n.x=Math.round(nx+p.x-start.x);n.y=Math.round(ny+p.y-start.y);moved=n.x!==nx||n.y!==ny;paint();};$('board').onpointerup=()=>{$('board').onpointermove=null;$('board').onpointerup=null;if(moved){undo.push(before);if(undo.length>12)undo.shift();redo=[];changed();}props();};return;}
 const box=document.createElement('div');box.id='draw-box';$('board').append(box);let b;const update=ev=>{const p=point(ev),x=Math.max(0,Math.min(scene.width,Math.min(start.x,p.x))),y=Math.max(0,Math.min(scene.height,Math.min(start.y,p.y))),x1=Math.min(scene.width,Math.max(start.x,p.x)),y1=Math.min(scene.height,Math.max(start.y,p.y));b={x:Math.round(x),y:Math.round(y),width:Math.max(1,Math.round(x1-x)),height:Math.max(1,Math.round(y1-y))};Object.assign(box.style,{left:b.x+'px',top:b.y+'px',width:b.width+'px',height:b.height+'px'});};$('board').setPointerCapture(e.pointerId);$('board').onpointermove=update;$('board').onpointerup=async ev=>{update(ev);$('board').onpointermove=null;$('board').onpointerup=null;box.remove();if(b.width<4||b.height<4)return;if(tool==='crop'||tool==='trace')return cropRegion(b,tool==='trace');checkpoint();const n={id:uid(),type:tool,name:tool==='rect'?'矩形':'圆形',...b,fill:'#55bca1',radius:0,provenance:'manual'};scene.nodes.push(n);selected=n.id;refresh();changed();setTool('select');};};
let nameEditSession=null;
$('name').addEventListener('blur',()=>{nameEditSession=null});
$('name').addEventListener('input',()=>{const n=node();if(!n||busy)return;if(n.locked){status('请先解锁图层');$('name').value=n.name||'';return}const value=$('name').value;if(n.name===value)return;if(!nameEditSession||nameEditSession.scene!==scene||nameEditSession.node!==n){checkpoint('重命名图层');nameEditSession={scene,node:n}}n.name=value;renderList();changed();});
for(const k of ['text','x','y','width','height','fontSize','fontWeight','fontFamily','fill','radius','stroke','strokeWidth','opacity','visible','locked'])$(k).addEventListener('change',()=>{const n=node();if(!n||busy)return;if(n.locked&&!['locked','visible'].includes(k)){status('请先解锁图层');props();return;}const raw=$(k).type==='checkbox'?$(k).checked:$(k).value;if(k==='opacity'?(n.opacity??1)===Math.max(0,Math.min(1,+raw/100)):String(n[k]??'')===String(raw))return;checkpoint();if(k==='fontFamily'){n.sourceFontFamily=n.sourceFontFamily||n.fontFamily||'Microsoft YaHei';n.resolvedFont=String(raw)}if(k==='visible'||k==='locked')n[k]=$(k).checked;else if(k==='opacity')n.opacity=Math.max(0,Math.min(1,+$(k).value/100));else if(['x','y','width','height','fontSize','fontWeight','radius','strokeWidth'].includes(k)){const v=+$(k).value;if(!Number.isFinite(v))return;if(n.type==='path'&&(k==='width'||k==='height')){S.resizePath(n,k==='width'?Math.max(1,Math.min(6000,v)):n.width,k==='height'?Math.max(1,Math.min(6000,v)):n.height);refresh();changed();return;}n[k]=Math.max(['x','y'].includes(k)?-scene.width:['strokeWidth','radius'].includes(k)?0:1,Math.min(k==='fontSize'?1000:k==='strokeWidth'?30:6000,v));}else n[k]=$(k).value;if(n.type==='text'&&['text','fontSize','fontWeight','fontFamily'].includes(k)){const m=S.metrics(n);if(!n.fitWidth)n.width=Math.max(5,m.width+4);n.height=Math.max(5,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent+4);if(k==='text')n.name=n.text;}refresh();changed();});
$('add-text').onclick=()=>{checkpoint();const n={id:uid(),type:'text',name:'新文字',text:'双击或在右侧修改文字',x:Math.round(scene.width*.3),y:Math.round(scene.height*.3),width:320,height:32,fontSize:24,fontWeight:400,fill:'#243342',provenance:'manual'};scene.nodes.push(n);selected=n.id;refresh();changed();$('text').focus();};
$('delete').onclick=()=>{if(!node())return;checkpoint();window.studio?.adapter.forgetDeletedGeneration?.([selected]);scene.nodes=scene.nodes.filter(n=>n.id!==selected);scene.edges=scene.edges.filter(e=>e.from!==selected&&e.to!==selected);selected=null;refresh();changed();};for(const [id,delta] of [['up',1],['down',-1]])$(id).onclick=()=>{const i=scene.nodes.findIndex(n=>n.id===selected),j=i+delta;if(i<0||j<0||j>=scene.nodes.length)return;checkpoint();[scene.nodes[i],scene.nodes[j]]=[scene.nodes[j],scene.nodes[i]];refresh();changed();};
$('undo').onclick=()=>{if(!undo.length||busy)return;const ids=[...(window.studio?.ids||[])],project=scene?._projectId;redo.push(ShijieProjectCodec.snapshot(scene));const previousScene=scene;scene=ShijieProjectCodec.restoreSnapshot(undo.pop());window.ShijieLiveProgress?.preserveHistory(previousScene,scene);const retained=project===scene?._projectId?ids.filter(id=>[...(scene.nodes||[]),...(scene.groups||[])].some(n=>n.id===id)):[];selected=retained.at(-1)||null;refresh();window.studio?.select(retained,false,false);changed();status('');};$('redo').onclick=()=>{if(!redo.length||busy)return;const ids=[...(window.studio?.ids||[])],project=scene?._projectId;undo.push(ShijieProjectCodec.snapshot(scene));const previousScene=scene;scene=ShijieProjectCodec.restoreSnapshot(redo.pop());window.ShijieLiveProgress?.preserveHistory(previousScene,scene);const retained=project===scene?._projectId?ids.filter(id=>[...(scene.nodes||[]),...(scene.groups||[])].some(n=>n.id===id)):[];selected=retained.at(-1)||null;refresh();window.studio?.select(retained,false,false);changed();status('');};
$('cancel').onclick=async()=>{if(window.ShijieFreeAssistant?.isBusy?.())return await ShijieFreeAssistant.stop();for(const flow of [window.ShijieImageReplacement,window.ShijieImageGeneration])if(flow?.active?.())return await flow.close();if(cancelPending)return;cancelPending=true;if(splitReloadTask)window.ShijieSplitReload?.finish(splitReloadTask);splitReloadTask=null;const id=++task,refining=!!refineBefore,splitOwner=splitBefore||scene;stopSplitClock('cancelled',refineBefore||scene);if(refining){scene=refineBefore;if(wholeRefineHistory){undo=wholeRefineHistory.past;redo=wholeRefineHistory.future;wholeRefineHistory=null}refineBefore=null}const cleanup=ShijieSmartSplit.cancel();segment?.terminate();segment=null;splitBefore=null;selected=null;refresh();$('cancel').disabled=true;status('正在取消操作…');splitFeedback(refining?'refine-running':'running','正在取消操作，请稍候…');const snapshot=JSON.stringify(scene);try{const partial=await cleanup;if(task!==id)return;if(!refining&&partial&&JSON.stringify(scene)===snapshot){S.validate(partial);scene=mergeSplitResult(splitOwner,partial,{_projectId:scene._projectId,originalSource:replacedImportSource(scene)||scene.originalSource||viewSource(scene),_partial:true,comparisonSource:scene.comparisonSource||scene.source});selected=null;refresh()}status('正在保留当前页面内容…');await persist();if(task!==id)return;setBusy(false);window.studio?.sync(false);const message=(refining?'精修已取消，完整工程仍在当前页面。':scene?._partial?'已取消，已完成图层仍在当前页面，可继续拆分。':'已取消，工程仍在当前页面。')+'需保留请点击保存工程。';status(message);splitFeedback(refining?'refine-cancelled':'cancelled',message)}catch(e){if(task===id){await persist();setBusy(false);window.studio?.sync(false);status('取消处理未完成：'+e.message+'。当前内容仍在页面中，需保留请点击保存工程。');splitFeedback(refining?'refine-failure':'failure','取消处理未完成，当前工程仍在页面中。')}}finally{cancelPending=false;if(task===id&&!busy)await window.studio?.saveCheckpoint('任务取消结束').catch(e=>status('保存失败：'+e.message+'；当前结果仍在页面'))}};
for(const id of ['upload','upload-empty'])$(id).onclick=()=>$('image-file').click();$('image-file').onchange=e=>{importImage(e.target.files[0]);e.target.value='';};$('open-project').onclick=()=>$('project-file').click();$('project-file').onchange=async e=>{
 const input=e.target,interaction=window.ShijieInteraction;
 const scope=input.dataset.projectLibraryKind||(interaction?.isOpen?.()?'interaction':'image');
 delete input.dataset.projectLibraryKind;
 try{
  const file=input.files[0];if(!file)return;
  const decoded=S.validate(await ShijieProjectCodec.readFile(file));
  const kind=StudioBase.projectKind('image',decoded);
  if(kind!==scope)throw Error(kind==='interaction'?'这是交互工程，请在交互制作中导入。':'这是拆分工程，请在图片拆分中导入。');
  if(window.studio&&!await window.studio.confirmDiscard())return;
  const value=StudioBase.prepareImportedProject(decoded);
  ++task;ShijieSmartSplit.releaseSession(scene);checkpoint();clearProjectFeedback();
  scene=value;selected=null;refresh();changed();window.studio?.setInitial(scene);
  if(kind==='interaction')await interaction.enter();
  else if(scene.recognition?.refineTiming)report();
  else status('工程已打开');
 }catch(err){
  status(err.message);
  if(interaction?.isOpen?.())interaction.notify(err.message);
 }finally{input.value=''}
};$('save-project').onclick=async()=>{try{await download(ShijieProjectCodec.stringify(scene),'application/json',(String(scene.title||'').trim()||'未命名工程')+'.scene.json');status('工程已准备保存。');}catch(e){status('保存失败：'+e.message);}};$('recognize').onclick=recognize;
$('view').onchange=paint;$('zoom').onchange=()=>fit();$('fit').onclick=()=>{$('zoom').value='fit';fit(false);};document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));window.addEventListener('resize',()=>fit(!['fit','width'].includes($('zoom').value)));
document.addEventListener('paste',e=>{if(e.target.closest('#free-assistant,#original-annotations,#original-annotation-overlay,#canvas-comparison-root,#interaction-project'))return;if(['INPUT','TEXTAREA'].includes(e.target.tagName))return;const f=[...(e.clipboardData?.files||[])].find(f=>f.type.startsWith('image/'));if(f){e.preventDefault();importImage(f);}});
for(const event of ['dragenter','dragover'])$('viewport').addEventListener(event,e=>{e.preventDefault();$('viewport').classList.add('dragover');});$('viewport').ondragleave=()=>$('viewport').classList.remove('dragover');$('viewport').ondrop=e=>{e.preventDefault();$('viewport').classList.remove('dragover');importImage(e.dataTransfer.files[0]);};document.addEventListener('keydown',e=>{if(document.querySelector('.app-header.workflow-active'))return;if(e.target.closest('#free-assistant,#original-annotations,#original-annotation-overlay,#canvas-comparison-root,#interaction-project'))return;if(window.studio?.isImageEditing?.()||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)||busy)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();$('redo').click();}if(e.key==='Delete')$('delete').click();});
(async()=>{try{const args=new URLSearchParams(location.search);if(args.has('project'))return;if(args.has('import')){status('选择、拖入或粘贴图片即可开始标注。');return;}if(args.has('capture')){const entry=await CaptureStore.getRegion(args.get('capture'));if(!entry||Date.now()-entry.created>600000)throw Error('框选截图已过期，请重新抓取');const response=await fetch(entry.src),blob=await response.blob();await importImage(new File([blob],entry.title+'.png',{type:'image/png'}));await CaptureStore.clearRegion();window.history.replaceState(null,'',location.pathname);return;}}catch(e){status('读取工程未完成：'+e.message);}})();

for(const name of ['edit','export'])$('tab-'+name).onclick=()=>{for(const other of ['edit','export']){$('tab-'+other).setAttribute('aria-pressed',name===other);$('inspector-'+other).hidden=name!==other;}};
$('layer-search').oninput=()=>{if(scene)renderList();};document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{layerFilter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',el===b));if(scene)renderList();});

new MutationObserver(()=>{$('image-percent').textContent=Math.round($('progress').value*100)+'%'}).observe($('progress'),{attributes:true,attributeFilter:['value']});

// Image mode shares view controls and export workflow with the webpage editor.
let imageSpace=false,imagePan=null;
window.ShijieImageView={panning:()=>imageSpace||tool==='hand'||!!imagePan};
document.addEventListener('keydown',e=>{if(document.querySelector('.app-header.workflow-active'))return;if(e.target.closest('#free-assistant,#original-annotations,#original-annotation-overlay,#canvas-comparison-root,#interaction-project'))return;if(e.target.closest('input,textarea,select,[contenteditable=true],button,summary,a[href],[role=button]')||document.querySelector('dialog[open]'))return;if(window.studio?.isImageEditing?.()&&e.code!=='Space')return;if(busy&&!['Space','KeyH'].includes(e.code))return;if(e.code==='Space'){e.preventDefault();imageSpace=true;$('viewport').classList.add('hand')}if(!e.ctrlKey&&!e.metaKey&&!e.altKey){if(e.key.toLowerCase()==='v')setTool('select');if(e.key.toLowerCase()==='h')setTool('hand')}},true);
document.addEventListener('keyup',e=>{if(e.code==='Space'){imageSpace=false;$('viewport').classList.toggle('hand',tool==='hand')}},true);
window.addEventListener('blur',()=>{imageSpace=false;imagePan=null;$('viewport').classList.remove('panning');$('viewport').classList.toggle('hand',tool==='hand')});
$('viewport').addEventListener('pointerdown',e=>{if(e.target.closest('#free-assistant,#original-annotations,#original-annotation-overlay,#canvas-comparison-root,#interaction-project'))return;if(!(imageSpace||tool==='hand'||e.button===1))return;e.preventDefault();e.stopImmediatePropagation();imagePan={x:e.clientX,y:e.clientY,left:$('viewport').scrollLeft,top:$('viewport').scrollTop};$('viewport').setPointerCapture(e.pointerId);$('viewport').classList.add('panning')},true);
$('viewport').addEventListener('pointermove',e=>{if(imagePan){$('viewport').scrollLeft=imagePan.left+imagePan.x-e.clientX;$('viewport').scrollTop=imagePan.top+imagePan.y-e.clientY}});
for(const name of ['pointerup','pointercancel'])$('viewport').addEventListener(name,()=>{imagePan=null;$('viewport').classList.remove('panning')});
$('viewport').addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey)||!scene)return;e.preventDefault();const next=Math.max(.002,Math.min(8,scale*Math.exp(-e.deltaY*.002))),z=$('zoom');let custom=z.querySelector('[data-custom]');if(!custom){custom=new Option();custom.dataset.custom='true';z.add(custom)}custom.value=String(next);custom.textContent=Math.round(next*100)+'%';z.value=String(next);const r=$('viewport').getBoundingClientRect();fit(true,{x:e.clientX-r.left,y:e.clientY-r.top})},{passive:false});
let figmaRuntimeLoading;
function loadFigmaRuntime(){
 if(window.ShijieFigmaWeb)return Promise.resolve(window.ShijieFigmaWeb);
 if(!figmaRuntimeLoading)figmaRuntimeLoading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='figma-web-runtime.js';
  const fail=()=>{script.remove();figmaRuntimeLoading=null;reject(Error('Figma 导出组件加载失败，请重试'))};
  script.onload=()=>window.ShijieFigmaWeb?resolve(window.ShijieFigmaWeb):fail();
  script.onerror=fail;
  document.head.append(script);
 });
 return figmaRuntimeLoading;
}
function importedImageTitle(title){return title.replace(/^\d{8,}_\d{8,}_(?:\d{1,4}_)?(?=\S)/u,'')||title}
$('image-export-run').onclick=async()=>{if(!scene||exporting)return;const owner=scene,format=$('image-export-format').value,selection=$('image-export-scope').value==='selected';const notify=message=>{if(scene===owner)exportNotice(message)};exporting=true;syncExportControls();try{const ids=window.studio?.roots()||[];if(selection&&!ids.length)throw Error('请先选择要导出的图层');const doc=structuredClone(selection?window.studio.adapter.selectionData(ids,0,format==='psd'):scene);if(!selection)await ShijieImageReplacement.frameExport(doc);ShijieSmartSplit.assertExportable(doc,format);S.validate(doc);const pixelsChanged=await S.prepareSolidExportPixels(doc);if(format==='figma'){notify('正在准备 Figma 原生图层…');const result=await (await loadFigmaRuntime()).copy(doc);notify('已复制分层工程，请到 Figma 网页画布按 Ctrl+V。'+result.warnings);return;}notify('正在准备 '+format.toUpperCase()+' 快照…');let data,type;if(format==='png'){const im=await S.loadImage('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(S.svg(doc))),c=document.createElement('canvas');c.width=doc.width;c.height=doc.height;c.getContext('2d').drawImage(im,0,0);data=await new Promise(r=>c.toBlob(r,'image/png'));type='image/png'}else{data=format==='psd'?(!pixelsChanged&&await ShijieSmartSplit.downloadPsd(doc)||await S.psd(doc,{preparedPixels:true})):format==='svg'?await S.figmaSvg(doc):await S[format](doc);if(format==='figma'){data=JSON.stringify(data,null,2);if(new Blob([data]).size>35*1024*1024)throw Error('Figma分层数据超过35MB，请选择部分图层分批导出。');}type={psd:'image/vnd.adobe.photoshop',figma:'application/json',svg:'image/svg+xml',html:'text/html'}[format]}await download(data,type,((owner._titleSource==='import'?importedImageTitle(String(doc.title||'')):String(doc.title||'')).trim()||'未命名工程')+(format==='figma'?'.figma.json':'.'+format));const message=format.toUpperCase()+' 快照下载已发起。';notify(message)}catch(e){notify('导出未完成：'+e.message)}finally{exporting=false;syncExportControls()}};
function exportInfo(){
 const format=$('image-export-format').value;
 $('image-export-run').textContent=format==='figma'?'复制到 Figma':'导出';
 let nodes=scene?.nodes||[];
 if(scene){
  const selectedOnly=$('image-export-scope').value==='selected';
  const ids=selectedOnly?new Set(window.studio?.adapter.leafIds?.(window.studio.roots())||[]):null;
  if(ids)nodes=nodes.filter(n=>ids.has(n.id));
  if(format==='figma'){
   const scope=ids?{...scene,nodes,background:null,edges:(scene.edges||[]).filter(e=>ids.has(e.from)&&ids.has(e.to))}:scene;
   nodes=S.figmaVisibleNodes(scope);
  }
 }
 const counts={text:0,vector:0,image:0};
 for(const n of nodes){
  if(n.type==='text')counts.text++;
  else if(n.type==='image')counts.image++;
  else if(['rect','ellipse','path'].includes(n.type))counts.vector++;
 }
 const hint={
  png:'保留透明区域。',
  psd:'文字层可改字，形状层可编辑；图片层保留位图。',
  figma:'复制后到 Figma 画布按 Ctrl+V。文字可编辑，使用兼容字体。',
  svg:'整份导入 Figma 桌面或网页版；文字保留为高清图片，其它矢量和图片独立分层。',
  html:'保留文字与图层结构，不包含原网站后台功能。'
 }[format];
 $('image-export-info').textContent=hint+(scene?' 当前范围：'+counts.text+' 文字 · '+counts.vector+' 形状 · '+counts.image+' 图片。':'');
}
function originalAssetDownload(doc,ids){
 if(ids.length!==1)return null;
 const node=doc?.nodes?.find(n=>n.id===ids[0]);if(node?.type!=='image')return null;
 const match=/^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(node.src||'');if(!match)return null;
 const extension=match[2]==='jpeg'?'jpg':match[2],name=(String(node.name||'原始素材').replace(/\.(png|jpe?g|webp)$/i,'').slice(0,120)||'原始素材')+'.'+extension;
 return {type:match[1],base64:match[3],name};
}
function selectedOriginalAsset(){return originalAssetDownload(scene,window.studio?.ids?[...window.studio.ids]:selected?[selected]:[])}
function syncOriginalAssetDownload(){const button=$('image-download-original');if(!button)return;const available=!!selectedOriginalAsset();button.textContent='下载原始素材';button.hidden=!available;button.disabled=!available||exporting;}
$('image-download-original').onclick=async()=>{const asset=selectedOriginalAsset();if(!asset||exporting)return;exporting=true;syncExportControls();try{const raw=atob(asset.base64),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));await download(bytes,asset.type,asset.name);exportNotice('原始素材下载已发起。')}catch(error){exportNotice('原始素材下载失败：'+error.message)}finally{exporting=false;syncExportControls()}};
// End original asset download.
$('image-export-format').onchange=exportInfo;$('image-export-scope').onchange=()=>{syncExportControls();exportInfo()};exportInfo();

window.addEventListener('DOMContentLoaded',async()=>{
 await window.studio?.ready;
 const receipt=window.ShijieSplitReload?.current();
 if(receipt?.kind==='split'&&receipt.projectId===scene?._projectId)await recognize();
});
window.addEventListener('pagehide',()=>{imagePreview.clear();stopSplitClock();clearTimeout(saveTimer);const receipt=window.ShijieSplitReload?.current();if(!(receipt?.kind==='split'&&receipt.projectId===scene?._projectId))ShijieSmartSplit.releaseSession(scene);ShijieSession.drafts.image=null;segment?.terminate();});
