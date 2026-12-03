/* Durable previews: stored with their base project, never applied during load. */
(()=>{
 'use strict';
 const clone=v=>structuredClone(v),blankDrafts=new Map();let applyingRecord=false;
 function content(doc){return JSON.stringify(doc,(key,value)=>['_assistantChat','_assistantCandidates','_sessionId','delivery','_studioStep'].includes(key)?undefined:value)}
 async function signature(doc){const bytes=new TextEncoder().encode(content(doc)),hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')}
 function records(doc){return Array.isArray(doc?._assistantCandidates)?doc._assistantCandidates.filter(r=>r?.version===1&&typeof r.id==='string'&&['scene','image'].includes(r.kind)):[]}
 const omitted=new Set(['_assistantChat','_assistantCandidates','_sessionId','delivery','_studioStep','_splitBaseline','_splitDraftCore']);
 function snapshot(doc){if(!doc)return doc;return JSON.parse(JSON.stringify(doc,(key,value)=>omitted.has(key)?undefined:value))}
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 // Apply only candidate changes; current-only edits survive, overlapping edits conflict.
 function mergeValue(base,generated,current,path='工程'){
  if(same(base,generated))return clone(current);
  if(same(base,current)||same(generated,current))return clone(generated);
  if([base,generated,current].every(v=>Array.isArray(v)&&v.every(n=>n&&typeof n==='object'&&typeof n.id==='string'))){
   const maps=[base,generated,current].map(items=>new Map(items.map(n=>[n.id,n])));
   if([base,generated,current].some((items,i)=>maps[i].size!==items.length))throw Error(path+'存在重复标识，候选已保留');
   const ids=[...current.map(n=>n.id),...generated.filter(n=>!maps[2].has(n.id)).map(n=>n.id)],out=[];
   for(const id of ids){const value=mergeValue(maps[0].get(id),maps[1].get(id),maps[2].get(id),path+'/'+id);if(value!==undefined)out.push(value)}return out;
  }
  if([base,generated,current].every(v=>v&&typeof v==='object'&&!Array.isArray(v))){
   const out={};for(const key of new Set([...Object.keys(base),...Object.keys(generated),...Object.keys(current)])){const value=mergeValue(base[key],generated[key],current[key],path+'/'+key);if(value!==undefined)Object.defineProperty(out,key,{value,enumerable:true,writable:true,configurable:true})}return out;
  }
  throw Error(path+'与生成时内容冲突，候选已保留，未覆盖当前编辑');
 }
 function expandedBackground(record){
  return record.kind==='scene'&&record.candidate.nodes?.find(n=>n.imageReplacement?.task==='extend-background'&&!n.versionArchived&&record.base?.nodes?.some(old=>old.id===n.id&&old.src!==n.src));
 }
 async function prepare(record,current){
  if(record.projectId&&current?._projectId!==record.projectId)throw Error('已切换工程，候选未应用');
  if(!record.base&&await signature(current)!==record.baseHash)throw Error('工程内容已改变，此候选仍保留；请先撤销到生成时的状态再应用');
  if(record.kind==='image')return ShijieImageGeneration.createDocument(current.nodes.length?current:null,record.candidate,crypto.randomUUID());
  if(!record.base)return clone(record.candidate);
  const expanded=expandedBackground(record);
  if(expanded){
   const base=record.base.nodes.find(n=>n.id===expanded.id),live=current.nodes.find(n=>n.id===expanded.id);
   if(expanded.imageReplacement.reviewOnlyReason||!expanded.imageReplacement.expansion)throw Error('画外候选未通过配准，仅可查看');
   if(!same(base,live)||!ShijieImageReplacement.target(current,[expanded.id]))throw Error('背景图层已改变，旧候选未应用');
  }
  const next=mergeValue(record.base,snapshot(record.candidate),snapshot(current));
  if(expanded)ShijieImageReplacement.placeBackground(next,expanded.id);
  // Private baselines and live session metadata belong to the open project.
  for(const key of omitted)if(Object.hasOwn(current,key))next[key]=clone(current[key]);
  return next;
 }
 async function retain({kind,candidate,before,base,completeSplit=false,autoSave=true}){
  const studio=window.studio,owner=studio.adapter.get();
  if(owner!==before)throw Error('工程已改变，候选未写入其他工程');
  if(owner&&!owner._projectId)owner._projectId=StudioBase.id();
  if(base&&base._projectId!==owner?._projectId)throw Error('候选发起工程不一致，未写入当前工程');
  const ownerHash=await signature(owner),baseHash=await signature(base||owner),record={version:1,id:crypto.randomUUID(),kind,completeSplit,createdAt:new Date().toISOString(),baseHash,candidate:base?snapshot(candidate):clone(candidate),...(base?{base:snapshot(base)}:{})};delete record.candidate._assistantCandidates;delete record.candidate._assistantChat;
  if(owner!==studio.adapter.get()||await signature(owner)!==ownerHash)throw Error('工程内容已改变，候选尚未保存');
  if(!owner){
   const blank=document.createElement('canvas');blank.width=blank.height=1;
   const doc={format:'shijie-scene',version:2,_projectId:crypto.randomUUID(),title:(candidate.name||'新图片')+' · 待确认候选',width:candidate.width,height:candidate.height,source:blank.toDataURL('image/png'),nodes:[],groups:[],edges:[],_assistantChat:{version:1,messages:window.ShijieFreeAssistant?.conversation?.()||[],outcomes:[],earlier:[]},_assistantCandidates:[record]};
   record.projectId=doc._projectId;record.baseHash=await signature(doc);blankDrafts.set(record.id,doc);return record;
  }
  record.projectId=owner._projectId;owner._assistantCandidates=[...records(owner),record];
  try{if(autoSave)await studio.saveGenerated(owner);await studio.saveCheckpoint('生成候选完成')}catch(e){e.record=record;render();throw e}render();return record;
 }
 function sameProject(live,owner){return !!live&&!!owner&&(live===owner||!!owner._projectId&&live._projectId===owner._projectId)}
 async function remove(id,owner=window.studio.adapter.get()){
  const studio=window.studio,live=studio.adapter.get();
  if(!sameProject(live,owner)||!records(live).some(record=>record.id===id))return;
  if(applyingRecord)throw Error('请等待候选应用完成');
  live._assistantCandidates=live._assistantCandidates.filter(record=>record?.id!==id);
  render();
  ShijieCanvasComparison.closeIfStale?.();
  await studio.saveCheckpoint('放弃候选');
 }
 function render(){
  if(typeof document==='undefined')return;const host=document.getElementById('free-assistant');if(!host)return;
  let shelf=host.querySelector('[data-saved-candidates]');if(!shelf){shelf=document.createElement('section');shelf.dataset.savedCandidates='';shelf.className='saved-candidates';host.querySelector('textarea').before(shelf)}
  const doc=window.studio.adapter.get(),items=records(doc);shelf.hidden=!items.length;
  const key=items.map(r=>r.id).join(',');if(shelf.dataset.key===key)return;shelf.dataset.key=key;shelf.replaceChildren();
  for(const record of items){const row=document.createElement('div'),label=document.createElement('span');label.textContent=(record.candidate.name||record.candidate.title||'生成结果')+' · 待确认';const view=document.createElement('button');view.type='button';view.textContent='查看候选';view.onclick=()=>preview(record).catch(e=>window.studio.adapter.status(e.message));row.append(label,view);shelf.append(row)}
 }
 async function preview(record){
  const studio=window.studio,owner=studio.adapter.get();if(studio.isBusy())throw Error('请等待当前任务结束');
  if(record.projectId&&owner?._projectId!==record.projectId)throw Error('已切换工程，候选未应用');
  let prepared;try{prepared=await prepare(record,owner)}catch(e){if(!record.base)throw e;prepared=clone(record.candidate);studio.adapter.status(e.message+'；仍可查看生成候选，应用时会重新核对')}
  const candidate=prepared;
  ShijieScene.validate(candidate);
  let original,after;
  const expanded=expandedBackground(record);
  if(expanded?.imageReplacement.expansion){
   const exp=expanded.imageReplacement.expansion,source=record.base.nodes.find(n=>n.id===expanded.id);
   original=await ShijieImageReplacement.paddedImage(source.src,exp.outputWidth,exp.outputHeight,exp.left,exp.top);
   after=expanded.src;
  }else{
   original='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(ShijieScene.svg(owner));
   after=record.kind==='image'?record.candidate.src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(ShijieScene.svg(candidate));
  }
  let applying=false,applied=false;
  const current=()=>{const live=studio.adapter.get();return sameProject(live,owner)&&records(live).some(item=>item.id===record.id)};
  ShijieCanvasComparison.show({before:original,after,isCurrent:current,apply:async()=>{
   if(applying||applied||applyingRecord||studio.isBusy())throw Error(applied?'候选已应用':'候选正在应用中');if(!current())throw Error('候选已不在当前工程中');applying=applyingRecord=true;setBusy(true);studio.sync(false);try{
   const live=studio.adapter.get(),liveHash=await signature(live),candidate=await prepare(record,live);
   if(studio.adapter.get()!==live||await signature(live)!==liveHash)throw Error('工程正在改变，候选仍已保留，请重试应用');
   candidate._projectId=live._projectId;candidate._assistantChat=clone(live._assistantChat);candidate._assistantCandidates=records(live).filter(r=>r.id!==record.id);
   ShijieScene.validate(candidate);
   const rollback=clone(live);try{await studio.adapter.restore(candidate);await studio.adapter.finish(rollback,'应用已保存候选')}catch(error){try{await studio.adapter.restore(rollback)}catch(rollbackError){throw Error(error.message+'；恢复当前工程失败：'+rollbackError.message+'；候选仍保留在保存工程中')}throw error}applied=true;if(record.completeSplit)studio.setInitial(studio.adapter.get(),{completedSplit:true});
   try{const saved=await studio.saveGenerated();studio.adapter.status('候选已应用，可撤销。'+(saved?'已自动保存。':'点击保存工程可保留修改。'))}catch(e){studio.adapter.status('候选已应用但保存失败：'+e.message+'；请重试保存')}
   ShijieCanvasComparison.close();render();
   }finally{applying=applyingRecord=false;setBusy(false);studio.sync(false)}
  },discard:()=>remove(record.id,owner).catch(e=>studio.adapter.status(e.message))});
 }
 // Generated rasters always become new root layers; the existing artwork is immutable.
 function appendImages(current,generated,ids,uuid=()=>crypto.randomUUID()){
  if(!current?.nodes||!generated?.nodes)throw Error('生成结果缺少完整图片工程');
  const next=clone(current),chosen=new Set(ids),used=new Set([...current.nodes,...(current.groups||[])].map(n=>n.id)),added=[];
  for(const n of generated.nodes){if(n.type!=='image'||!n.src||!chosen.has(n.id)||n.versionArchived)continue;const item=clone(n);let id=uuid();if(used.has(id))throw Error('新图片图层标识重复，未添加');used.add(id);Object.assign(item,{id,name:String(n.name||'图片')+' · 生成',provenance:'generated-image',locked:false,visible:true,hidden:false,review:true,assetReviewStatus:'NOT_REVIEWED'});for(const key of ['versionArchived','versionArchivedAt','versionOf','imageReplacement','_sourceAnnotations','pendingGeneration'])delete item[key];next.nodes.push(item);added.push(id)}
  if(!added.length)throw Error('没有可添加的新图片');delete next._sessionId;delete next.delivery;return {scene:next,ids:added};
 }
 // Only the result of the current user-started task enters this path. Restored candidates remain passive.
 async function applyFresh({isCurrent,apply,save,retain}){
  try{if(!isCurrent())throw Error('操作已停止，或工程/选择已改变，生成结果未自动应用');await apply()}
  catch(error){try{await retain?.()}catch(saveError){error.message+='；候选保存失败：'+saveError.message+'；结果仍在本页，请重试保存'}throw error}
  try{await save();return {applied:true,saveError:''}}catch(error){return {applied:true,saveError:error.message}}
 }
 async function retry(id){const blank=blankDrafts.get(id);if(blank){return records(blank).find(r=>r.id===id)}await window.studio.saveGenerated();await window.studio.saveCheckpoint('重试保存候选');return records(window.studio.adapter.get()).find(r=>r.id===id)}
 window.ShijieCandidateStore={appendImages,applyFresh,retain,records,signature,render,preview,remove,retry,savedBase:id=>clone(blankDrafts.get(id))};
 if(typeof document==='undefined')return;
 document.addEventListener('DOMContentLoaded',()=>{const old=updateButtons;updateButtons=function(...args){const result=old.apply(this,args);render();return result};render()},{once:true});
})();
