/* Temporary, tab-scoped handoff for a split job that is already running. */
(()=>{
 'use strict';
 const pointerKey='shijie.split.active-job.v1';
 const storeName='tasks';
 let active=null, database;
 function openDatabase(){
  if(!database)database=new Promise((resolve,reject)=>{
   const open=indexedDB.open('shijie-split-job-handoff',1);
   open.onupgradeneeded=()=>open.result.createObjectStore(storeName,{keyPath:'key'}).createIndex('updated','updated');
   open.onsuccess=()=>resolve(open.result);
   open.onerror=()=>reject(open.error);
  }).catch(error=>{database=null;throw error});
  return database;
 }
 async function transaction(mode,operation){
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(storeName,mode);
   const request=operation(tx.objectStore(storeName));
   tx.oncomplete=()=>resolve(request?.result);
   tx.onabort=tx.onerror=()=>reject(tx.error||Error('任务恢复缓存读写失败'));
  });
 }
 function remember(task){
  const {key,projectId,kind,startedAt,jobId,progress,message}=task;
  sessionStorage.setItem(pointerKey,JSON.stringify({key,projectId,kind,startedAt,jobId,progress,message}));
 }
 async function snapshot(task,doc){
  if(!task||task!==active||doc?._projectId!==task.projectId)return;
  const {key,kind,projectId,details}=task;
  const origin=window.StudioBase?.library?.snapshotOrigin(doc)||null;
  await transaction('readwrite',store=>store.put({key,kind,projectId,details,doc,origin,updated:Date.now()}));
 }
 async function begin(doc,kind,details={}){
  if(!doc?._projectId)throw Error('缺少拆图工程标识');
  if(active)throw Error('当前标签还有待接收的拆图任务，请先接回或停止原任务');
  const task={key:crypto.randomUUID(),projectId:doc._projectId,kind,details,startedAt:Date.now(),jobId:null,progress:0,message:'正在连接任务…'};
  active=task;
  try{
   await snapshot(task,doc);
   remember(task);
  }catch(error){
   active=null;
   throw Error('任务恢复缓存无法写入，尚未提交任务：'+error.message);
  }
  // Closed tabs no longer have a pointer to their temporary snapshots.
  transaction('readwrite',store=>{
   const cursor=store.index('updated').openKeyCursor(IDBKeyRange.upperBound(Date.now()-7*86400000));
   cursor.onsuccess=()=>{const row=cursor.result;if(row){store.delete(row.primaryKey);row.continue()}};
  }).catch(()=>{});
  return task;
 }
 function submitted(task,id){
  if(!id||task!==active)throw Error('原任务编号无法绑定到当前工程');
  task.jobId=id;remember(task);
 }
 function progress(task,value,message){
  if(task!==active||!task)return;
  const next=Number.isFinite(value)?value:task.progress,label=String(message||task.message).slice(0,500);
  if(next===task.progress&&label===task.message)return;
  task.progress=next;task.message=label;remember(task);
 }
 async function restore(){
  const raw=sessionStorage.getItem(pointerKey);
  if(!raw)return null;
  const task=JSON.parse(raw);
  const row=await transaction('readonly',store=>store.get(task.key));
  if(!row||row.projectId!==task.projectId||row.kind!==task.kind||row.doc?._projectId!==task.projectId)throw Error('找不到原任务对应的工程快照，未重新提交任务');
  active={...task,details:row.details,resuming:true};
  return {task:active,doc:row.doc,origin:row.origin};
 }
 async function finish(task){
  if(!task||task.key!==active?.key)return;
  sessionStorage.removeItem(pointerKey);active=null;
  await transaction('readwrite',store=>store.delete(task.key));
 }
 window.ShijieSplitReload={begin,snapshot,submitted,progress,restore,finish,current:()=>active};
})();
