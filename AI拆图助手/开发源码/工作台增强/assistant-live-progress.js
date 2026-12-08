/* Live progress and the last completed generation timing. */
(()=>{
 'use strict';
 const labels={review:'校对',annotations:'AI标注',understanding:'AI理解',revision:'更新方案',queued:'等待处理',split:'生成图层',generation:'生成图片',delivery:'接收图层',saving:'整理结果'};
 const clean=value=>String(value??'').replace(/\s*·\s*已用时.*$/,'').slice(0,500);
 function createState(currentProject){
  const tasks=new Map();let value=null,project=null;
  function sync(){
   if(project!==currentProject()){project=currentProject();tasks.clear();value=null}
   return value;
  }
  function select(fallback){
   const running=[...tasks.values()].filter(task=>task.running);
   value=running.find(task=>task.source==='review')||running.filter(task=>!task.source.endsWith('-recovery')).at(-1)||running.at(-1)||fallback;
   return value;
  }
  return {
   update(event){
    sync();if(!event?.projectId||event.projectId!==project)return value;
    const previous=tasks.get(event.source),taskId=event.taskId??null;
    const same=previous&&previous.taskId===taskId&&previous.running;
    const record={projectId:project,source:event.source,taskId,phase:event.phase||(same&&previous.phase)||'understanding',
     startedAt:same?previous.startedAt:(event.startedAt??Date.now()),scope:event.scope??null,
     message:clean(event.message||(same&&previous.message)||''),focus:event.focus||'',running:event.running!==false,
     objects:event.source==='annotations'?[]:(event.objects||(same&&previous.objects)||[]).slice(0,128).map(o=>({number:Number.isInteger(o.number)&&o.number>0?o.number:null,name:clean(o.name).slice(0,100),done:o.done===true})).filter(o=>o.name)};
    if(!same)tasks.delete(event.source);
    tasks.set(event.source,record);return select(record);
   },
   finish(source,message,taskId,projectId){
    sync();const record=tasks.get(source);
    if(projectId&&projectId!==project||!record?.running||taskId!=null&&record.taskId!==taskId)return value;
    tasks.delete(source);
    const finished={...record,running:false,endedAt:Date.now(),message:clean(message||record.message)};
    return select(finished);
   },
   sync,read:sync
  };
 }
 function annotationItems(doc,scopeIds=[]){
  const api=window.ShijieOriginalAnnotations;if(!doc||!api)return [];const targetId=scopeIds.length?(api.scopeNode?.(doc,scopeIds)?.id||null):doc._annotationActiveScope||null;const state=api.marksFor?.(doc,scopeIds.length?scopeIds:targetId?[targetId]:[]);if(!state)return [];
  const nodes=doc.nodes||[];return (api.analyzedDisplay?.(doc,state,doc._annotationActiveScope||null)?.items||state.items||[]).filter(i=>i.strokes?.length&&i.purpose!=='remove').map(i=>{const number=api.colorNumber(i.color,state);return {number,name:i.label||'未命名对象',done:nodes.some(n=>n.annotationNumber===number&&n._generationScope===(targetId||'$original')&&!n.pendingGeneration&&!n.versionArchived)}});
 }
 function duration(ms){const n=Math.max(0,Math.floor((Number(ms)||0)/1000));return n>=60?Math.floor(n/60)+'分'+n%60+'秒':n+'秒';}
 const timingKey='shijie.last-generation-timing';
 const generationKinds=new Set(['split','refine','selected','generation']);
 const milliseconds=value=>Number.isFinite(value)&&value>=0?value:null;
 function generationTiming(record){
  if(!generationKinds.has(record?.kind)||!['completed','ended'].includes(record.status))return null;
  const totalMs=milliseconds(record.totalMs);
  const endedAt=milliseconds(record.endedAt??(record.startedAt+record.totalMs));
  if(!totalMs||endedAt===null)return null;
  return {endedAt,totalMs,understandingMs:milliseconds(record.understandingMs),splitMs:milliseconds(record.splitMs)};
 }
 function storedTiming(key){
  try{
   const value=JSON.parse(window.localStorage.getItem(key));
   if(value&&milliseconds(value.endedAt)!==null&&milliseconds(value.totalMs)>0)return value;
  }catch{}
  return null;
 }
 function saveGenerationTiming(doc,record){
  const value=generationTiming(record);
  if(!value)return;
  const keys=doc._projectId?[timingKey+'.'+doc._projectId,timingKey]:[timingKey];
  for(const key of keys){
   if((storedTiming(key)?.endedAt??-1)>value.endedAt)continue;
   try{window.localStorage.setItem(key,JSON.stringify(value));}catch{}
  }
 }
 function footerTiming(doc){
  if(!doc)return storedTiming(timingKey);
  const sourceId=doc._generationRecovery?.sourceProjectId||doc._projectId;
  const saved=sourceId?storedTiming(timingKey+'.'+sourceId):null;
  const records=new Map(),history=Array.isArray(doc._aiTimingHistory)?doc._aiTimingHistory:[];
  const covered=history.filter(r=>generationKinds.has(r.kind)&&Number.isFinite(r.startedAt));
  // Older automatic splits recorded analysis and generation as adjacent timers.
  // Only join an immediate handoff with a matching backend split receipt.
  let previous=null;
  for(const r of history){
   const value=generationTiming(r);
   if(value){
    const gap=r.startedAt-previous?.endedAt;
    if(r.kind==='split'&&value.understandingMs===0&&previous?.kind==='understanding'&&previous.status==='completed'&&
       milliseconds(previous.understandingMs)!==null&&gap>=0&&gap<=250&&
       doc.recognition?.splitTimings?.some?.(t=>Math.abs(Date.parse(t.completedAt)-value.endedAt)<=250&&Math.abs(t.splitMs-value.splitMs)<=250)){
     value.understandingMs=previous.understandingMs;
     value.totalMs+=previous.understandingMs;
    }
    records.set(r.id??value.endedAt,value);
   }
   previous=r;
  }
  const ends=new Set([...records.values()].map(v=>v.endedAt));
  if(saved&&!ends.has(saved.endedAt)){records.set('saved',saved);ends.add(saved.endedAt)}
  function consider(value){
   if(ends.has(value.endedAt))return;
   ends.add(value.endedAt);records.set('legacy-'+value.endedAt,value);
  }
  const recognition=doc.recognition;
  for(const entry of [...(Array.isArray(recognition?.splitTimings)?recognition.splitTimings:[]),recognition?.timing,recognition?.refineTiming]){
   const elapsedMs=milliseconds(entry?.elapsedMs),endedAt=Date.parse(entry?.completedAt);
   if(elapsedMs===null||!Number.isFinite(endedAt)||!(milliseconds(entry.totalMs)??elapsedMs))continue;
   // A partial backend receipt can arrive before its enclosing generation is cancelled.
   if(covered.some(r=>Number.isFinite(r.startedAt)&&endedAt>=r.startedAt&&endedAt<=(r.endedAt??(r.status==='running'?Infinity:r.startedAt+r.totalMs))))continue;
   const backendDuration=recognition.assistantDirected===true&&entry===recognition.timing;
   consider({endedAt,totalMs:milliseconds(entry.totalMs)??(backendDuration?null:elapsedMs),understandingMs:milliseconds(entry.understandingMs),splitMs:milliseconds(entry.splitMs)??(backendDuration?elapsedMs:null)});
  }
  if(!records.size)return null;
  const sum={endedAt:0,totalMs:null,understandingMs:null,splitMs:null};
  for(const value of records.values()){
   sum.endedAt=Math.max(sum.endedAt,value.endedAt);
   for(const key of ['totalMs','understandingMs','splitMs']){
    if(Number.isFinite(value[key]))sum[key]=(sum[key]??0)+value[key];
   }
  }
  return sum;
 }
 function recordTiming(doc,record){if(!doc||!record?.id||!Number.isFinite(record.totalMs)||record.totalMs<0)return false;doc._aiTimingHistory||=[];const old=doc._aiTimingHistory.find(item=>item.id===record.id);if(old&&old.status!=='running')return false;const next={id:String(record.id),kind:record.kind,startedAt:record.startedAt,endedAt:record.endedAt??null,totalMs:record.totalMs,understandingMs:record.understandingMs??null,splitMs:record.splitMs??null,status:record.status||'ended'};if(old)Object.assign(old,next);else doc._aiTimingHistory.push(next);
  saveGenerationTiming(doc,next);
  return true;}
 function preserveHistory(current,next){if(!current?._projectId||current._projectId!==next?._projectId)return next;const records=new Map((next._aiTimingHistory||[]).map(r=>[r.id,{...r}]));for(const record of current._aiTimingHistory||[]){const old=records.get(record.id);if(!old||old.status==='running'||record.status!=='running')records.set(record.id,{...record});}if(records.size)next._aiTimingHistory=[...records.values()].sort((a,b)=>a.startedAt-b.startedAt);return next;}
 function mount(panel,getDoc){
  const state=createState(()=>getDoc()?._projectId||'@blank'),card=document.createElement('section'),heading=document.createElement('strong'),detail=document.createElement('p');
  card.className='assistant-live-progress';card.hidden=true;card.setAttribute('aria-label','AI当前进度');
  detail.setAttribute('role','status');card.append(heading,detail);
  panel.querySelector('.free-assistant-log').before(card);

  const banner=document.createElement('section'), activity=document.createElement('div');
  const action=document.createElement('strong'), stage=document.createElement('span'), elapsed=document.createElement('time');
  banner.className='canvas-task-progress';banner.hidden=true;
  banner.setAttribute('aria-label','当前任务');activity.setAttribute('role','status');
  activity.append(action,stage);banner.append(activity,elapsed);
  const viewTools=document.querySelector('.toolbar .view-tools');
  if(viewTools)viewTools.before(banner);else document.getElementById('viewport')?.before(banner);
  function paintBanner(value){
   banner.hidden=!value?.running;
   const job=document.getElementById('image-job'),cancel=document.getElementById('cancel');
   if(job&&cancel){
    if(!banner.hidden&&!job.hidden&&job.contains(cancel))banner.append(cancel);
    else if((banner.hidden||job.hidden)&&cancel.parentNode===banner)job.querySelector('div').append(cancel);
   }
   if(banner.hidden)return;
   let message=value.message;
   const prefix=/^(?:标注|对象)\s*(\d+)\s*[·：:]\s*([^：:]+)[：:]\s*/.exec(message);
   const focus=prefix?prefix[1].padStart(2,'0')+' '+prefix[2].replace(/^\d+\s*[·.、-]?\s*/,'').trim():value.focus;
   if(prefix)message=message.slice(prefix[0].length);
   if(prefix&&message.endsWith(prefix[2]))message=message.slice(0,-prefix[2].length).replace(/[：:\s]+$/,'');
   const title=(labels[value.phase]||'AI处理')+(focus?' · '+focus:'');
   if(action.textContent!==title)action.textContent=title;
   if(stage.textContent!==message)stage.textContent=message;
   elapsed.textContent='已用时 '+duration(Date.now()-value.startedAt);
  }

  let rendered='';
  function paint(){
   const value=state.sync();window.syncSplitTiming?.();paintBanner(value);card.hidden=!value||value.source==='review';
   if(card.hidden){rendered='';return}
   const signature=JSON.stringify([value.source,value.phase,value.message,value.running,value.running?Math.floor((Date.now()-value.startedAt)/1000):null]);
   if(signature===rendered)return;
   rendered=signature;card.dataset.running=String(value.running);
   const isAnnotation=value.source==='annotations';
   heading.textContent=value.running?(labels[value.phase]||'AI处理'):'本次进度';
   const finished=isAnnotation&&!value.running&&value.message.match(/^已(?:新增|识别|标注)\s*(\d+)\s*个对象/);
   const pending=finished&&value.message.match(/另有(\d+)项待补标/);
   const notes=finished?[(/复核未通过/.test(value.message)?'部分待核对':''),pending?pending[1]+' 项待补标':'',value.message.includes('容量不足')?'部分未加入':''].filter(Boolean):[];
   detail.textContent=finished?['已标注 '+finished[1]+' 个对象',...notes].join(' · '):(value.message||'等待任务回传…')+(value.running?' · '+duration(Date.now()-value.startedAt):'');
  }
  setInterval(paint,1000);
  return {update(event){state.update({...event,scope:event.owner?._annotationActiveScope||getDoc()?._annotationActiveScope||null});paint();},finish(source,message,taskId,projectId){
   state.finish(source,message,taskId,projectId);
   paint();
  },sync:paint,read:state.read};
 }
 window.ShijieLiveProgress={createState,annotationItems,mount,duration,recordTiming,preserveHistory,footerTiming};
})();
