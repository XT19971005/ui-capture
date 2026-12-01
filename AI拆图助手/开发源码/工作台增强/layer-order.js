/* Explicit full-scene order repair: one durable, undoable transaction. */
(()=>{
 const button=document.getElementById('repair-order');if(!button||window.studio?.adapter.kind!=='image')return;
 const clone=v=>structuredClone(v),stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v,equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
 const note=document.getElementById('order-repair-note');let active=null,noticeOwner=null,noticeText='';
 const omitted=(value,keys)=>Object.fromEntries(Object.entries(value||{}).filter(([k])=>!keys.includes(k)));
 function isReference(doc,node){return node.provenance==='source-reference'||node.type==='image'&&!node._generationTask&&!node.sourceAssetId&&!node.assetKind&&[doc.source,doc.comparisonSource,doc.originalSource].includes(node.src)}
 function eligible(doc=scene){return !!((doc?.comparisonSource||doc?.source||doc?.originalSource)&&doc.nodes?.filter(n=>!n.versionArchived&&!n.pendingGeneration&&!isReference(doc,n)).length>=2)}
 function scope(){
  const registration=window.ShijieSplitRegistration,studio=window.studio,order=eligible()&&typeof ShijieSmartSplit.repairOrder==='function';
  if(!scene||!registration)return {order};
  try{
   const roots=studio.roots(),ids=registration.calibrationSelection(scene,studio.adapter.leafIds?studio.adapter.leafIds(roots):roots,window.ShijieOriginalAnnotations?.chatTarget?.());
   const image=registration.selectedTarget(scene,ids);
   if(isReference(scene,image))return {order,reason:'当前选中的是参考原图'};
   return {order,image};
  }catch(error){return {order,reason:error.message}}
 }
 function sync(){const choice=scope();button.disabled=busy||!!active||!!window.ShijieFreeAssistant?.isBusy?.()||!choice.image&&!choice.order;button.textContent=active?'校对中…':'校对';
  button.title=!scene?'请先打开工程':choice.image?'校对「'+choice.image.name+'」的大小和位置'+(choice.order?'，再检查全图层序':''):choice.order?'只检查全图层序。'+(choice.reason||''):'选择一张已拆出的图片，或打开含多个图层的工程';if(!note)return;
  const record=scene?.recognition?.orderRepair;
  const details=record?[...(record.notes||[]),...(record.uncertain?.length?['有遮挡关系待校对，已保留未确定部分的顺序。']:[])].join(' ').slice(0,500):'';
  note.textContent=active?(window.ShijieFreeAssistant?.reportProgress?'':active.message):noticeOwner===scene&&noticeText?noticeText:details;
 }
 function inCanvasOrder(doc){
  S.validate(doc);
  if(!doc.groups?.length)return doc;
  // The canvas paints group children in tree order, even in older project files.
  const nodes=S.grouped(doc,doc.nodes,doc.nodes.map(n=>[n]),(_group,children)=>children.flat()).flat();
  if(nodes.length!==doc.nodes.length||new Set(nodes).size!==nodes.length)throw Error('无法完整读取画布层序');
  return {...doc,nodes};
 }
 function validate(before,result){
  if(!result||!Array.isArray(result.nodes))throw Error('没有返回完整工程');S.validate(result);
  if(result.nodes.length!==before.nodes.length||new Set(result.nodes.map(n=>n.id)).size!==before.nodes.length)throw Error('返回结果改变了图层数量或身份');
  const byId=new Map(result.nodes.map(n=>[n.id,n])),oldGroups=before.groups||[],nextGroups=result.groups||[];
  for(const old of before.nodes)if(!equal(old,byId.get(old.id)))throw Error('返回结果改变了图层内容，已拒绝本次结果');
  if(oldGroups.length!==nextGroups.length)throw Error('返回结果改变了分组');
  for(let i=0;i<oldGroups.length;i++){
   const old=oldGroups[i],next=nextGroups[i];if(!equal(omitted(old,['children']),omitted(next,['children']))||!Array.isArray(next.children)||next.children.length!==old.children.length||!equal([...next.children].sort(),[...old.children].sort()))throw Error('返回结果改变了分组内容或归属');

  }
  const nextMap=new Map(nextGroups.map(g=>[g.id,g])),owner=new Map();for(const g of nextGroups)for(const id of g.children)owner.set(id,g.id);const flatten=id=>nextMap.has(id)?nextMap.get(id).children.flatMap(flatten):[id],roots=[];for(const n of result.nodes){let id=n.id;while(owner.has(id))id=owner.get(id);if(!roots.includes(id))roots.push(id)}if(!equal(roots.flatMap(flatten),result.nodes.map(n=>n.id)))throw Error('返回结果拆散了分组或成员顺序不一致');
  const entries=new Map([...before.nodes,...oldGroups].map(n=>[n.id,n])),locked=new Set(),pending=[...entries.values()].filter(n=>n.locked).map(n=>n.id);while(pending.length){const id=pending.pop();if(locked.has(id))continue;locked.add(id);pending.push(...(entries.get(id)?.children||[]))}const oldIds=before.nodes.map(n=>n.id),nextIds=result.nodes.map(n=>n.id),oldPosition=new Map(oldIds.map((id,i)=>[id,i])),nextPosition=new Map(nextIds.map((id,i)=>[id,i]));for(const id of oldIds)if(locked.has(id))for(const other of oldIds)if((oldPosition.get(id)<oldPosition.get(other))!==(nextPosition.get(id)<nextPosition.get(other)))throw Error('返回结果移动了锁定图层或分组');
  for(const key of new Set([...Object.keys(before),...Object.keys(result)]))if(!['nodes','groups','recognition','_sessionId','delivery'].includes(key)&&!(key==='_projectId'&&!Object.hasOwn(result,key))&&!equal(before[key],result[key]))throw Error('返回结果改变了工程 '+key);
  const expectedRecognition=clone(before.recognition||{});for(const key of ['status','reviewStatus'])if(['PASS','MANUAL_CONFIRMED'].includes(expectedRecognition[key])&&['NOT_REVIEWED','NEEDS_REVIEW'].includes(result.recognition?.[key]))expectedRecognition[key]=result.recognition[key];if(!equal(omitted(expectedRecognition,['orderRepair']),omitted(result.recognition,['orderRepair'])))throw Error('返回结果改变了其他校对结论');
  const record=result.recognition?.orderRepair;if(!['COMPLETED','NEEDS_REVIEW'].includes(record?.status)||!Array.isArray(record.notes)||!Array.isArray(record.changedIds)||!Array.isArray(record.changedGroupIds)||!Array.isArray(record.relations)||!Array.isArray(record.uncertain)||typeof record.applied!=='boolean')throw Error('层级检查结论无效');
 }
 function feedback(kind,message){noticeOwner=scene;noticeText=message;splitFeedback('order-'+kind,message);$('split-feedback-text').textContent=message.split(/。|\r?\n/)[0].slice(0,150);status(message);sync()}
 async function durable(){await window.studio.flush()}
 function releaseReturned(tx){const kept=new Set([tx.before?._sessionId,tx.before?.delivery?.sessionId]);for(const id of new Set([tx.returned?._sessionId,tx.returned?.delivery?.sessionId]))if(typeof id==='string'&&id&&!kept.has(id))try{ShijieSmartSplit.releaseSession({_sessionId:id})}catch(_){}}
 async function restore(tx){scene=clone(tx.before);undo=tx.past;redo=tx.future;selected=null;refresh();window.studio.select(tx.roots,true);try{await durable();return true}catch(_){return false}}
 function unchanged(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&unchanged(a[k],b[k]));
 }
 function stage(tx,message){
  tx.message=message;
  window.ShijieFreeAssistant?.reportProgress?.({owner:tx.owner,source:'review',taskId:tx.id,phase:'review',message,startedAt:tx.startedAt,objects:[]});
  status(message);splitFeedback('order-running',message);sync()
 }
 function orderCandidate(previous,input,result){
  validate(input,result);
  const next={...previous,nodes:result.nodes,recognition:{...previous.recognition,orderRepair:clone(result.recognition.orderRepair)}},record=next.recognition.orderRepair;
  if(Object.hasOwn(result,'groups'))next.groups=result.groups;
  const moved=!equal(input.nodes.map(n=>n.id),next.nodes.map(n=>n.id))||!equal(input.groups,next.groups);
  for(const key of ['status','reviewStatus'])if(['PASS','MANUAL_CONFIRMED'].includes(next.recognition[key])&&(moved||record.status==='NEEDS_REVIEW'))next.recognition[key]=record.status==='NEEDS_REVIEW'?'NEEDS_REVIEW':'NOT_REVIEWED';
  return {next,review:record.status==='NEEDS_REVIEW',message:record.status==='NEEDS_REVIEW'?'部分遮挡关系仍待核对':moved?'已调整图层顺序':'图层顺序无需调整'};
 }
 async function run(){
  if(busy||active||window.ShijieFreeAssistant?.isBusy?.())return;
  const {image,order,reason}=scope();if(!image&&!order){status(reason||'请先选择要校对的素材图片');return}
  const tx={id:++task,startedAt:Date.now(),owner:scene,before:clone(scene),past:undo.slice(),future:redo.slice(),roots:window.studio.roots(),returned:null,committed:null,phase:'size',message:''};
  const current=()=>active===tx&&task===tx.id;
  active=tx;refineBefore=tx.before;setBusy(true);startSplitClock('review');
  let candidate=tx.before,apply=false,sizeMessage='',orderMessage='',partial=false,review=false;
  try{
   if(image){
    stage(tx,'正在校对「'+image.name+'」的大小和位置'+(order?'，随后检查全图层序':'')+'…');
    try{
     const result=await window.ShijieSplitRegistration.prepare(tx.before,[image.id]);if(!current())return;
     if(result.changed){candidate=result.candidate;apply=true}
     const box=result.newBox;sizeMessage='「'+image.name+'」'+(result.changed?'已对位至 '+Math.round(box.width)+'×'+Math.round(box.height):'大小和位置无需调整');
    }catch(error){
     if(!current())return;
     if(!order||error.name==='AbortError')throw error;
     partial=true;sizeMessage='大小未校准：'+error.message;
    }
   }
   if(order){
    if(!current())return;
    tx.phase='order';stage(tx,(sizeMessage?sizeMessage+'。':reason?'仅校对层序（'+reason.replace(/[。；]$/,'')+'）。':'')+'正在对照原图检查全图层序…');
    const input=inCanvasOrder(clone(candidate));
    const returned=tx.returned=await ShijieSmartSplit.repairOrder(input,(value,message)=>{if(current()){$('progress').value=value;if(message)stage(tx,message)}});
    if(!current())return;
    const out=orderCandidate(candidate,input,returned);candidate=out.next;orderMessage=out.message;review=out.review;apply=true;
   }
   if(!current())return;
   if(scene!==tx.owner||!unchanged(scene,tx.before))throw Error('工程内容已改变，未应用本次校对');
   if(apply){
    candidate=clone(candidate);delete candidate._sessionId;delete candidate.delivery;
    checkpoint('校对');scene=tx.committed={...candidate,_studioStep:{label:'校对',time:Date.now()}};refresh();window.studio.select(tx.roots,true);changed();await durable();
    if(!current())return;ShijieSmartSplit.releaseSession(tx.before);
   }
   const message=[sizeMessage,orderMessage].filter(Boolean).join('；');
   stopSplitClock('completed');feedback(partial||review?'review':'success',message+(apply?'。可撤销，点击保存工程可保留修改。':'。'));
  }catch(error){
   if(current()){
    if(tx.committed&&scene===tx.committed)await restore(tx);
    stopSplitClock(error.name==='AbortError'?'cancelled':'failed');feedback(error.name==='AbortError'?'cancelled':'failure','校对'+(error.name==='AbortError'?'已取消':'未完成：'+error.message)+'。本次校对未应用。');
   }
  }finally{releaseReturned(tx);if(current()){window.ShijieFreeAssistant?.finishProgress?.('review',noticeText,tx.id,tx.owner);active=null;refineBefore=null;stopSplitClock();setBusy(false);window.studio.sync(false);sync()}}
 }
 async function cancel(){
  const tx=active;if(!tx||task!==tx.id)return;
  const id=++task;$('cancel').disabled=true;status('正在取消校对…');
  try{if(tx.phase==='order')await ShijieSmartSplit.cancel()}catch(_){}
  if(active!==tx||task!==id)return;
  if(tx.committed&&scene===tx.committed)await restore(tx);
  stopSplitClock('cancelled');window.ShijieFreeAssistant?.finishProgress?.('review','校对已取消',tx.id,tx.owner);active=null;refineBefore=null;setBusy(false);window.studio.sync(false);feedback('cancelled','校对已取消，本次校对未应用。');
 }
 button.addEventListener('click',()=>run().catch(e=>status('层级修复未完成：'+e.message)));
 $('cancel').addEventListener('click',event=>{if(!active||task!==active.id)return;event.preventDefault();event.stopImmediatePropagation();cancel().catch(e=>status('取消未完成：'+e.message))},true);
 const previous=updateButtons;updateButtons=function(...args){const result=previous.apply(this,args);sync();return result};window.ShijieLayerOrder={sync,run,isActive:()=>!!active};sync();
})();
