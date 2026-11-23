/* Shared geometry, local project library and selected-layer exports. */
window.StudioBase=(()=>{
 const clone=v=>structuredClone(v),id=()=>crypto.randomUUID();
 const projectKind=(kind,doc)=>kind==='image'&&window.ShijieProjectCodec?.isInteraction(doc)?'interaction':kind;
 function rebindProjectId(doc,next){
  const previous=doc._projectId,seen=new Set();
  function walk(value){if(!value||typeof value!=='object'||seen.has(value))return;seen.add(value);for(const key of Object.keys(value)){if((key==='projectId'||key==='_projectId')&&value[key]===previous)value[key]=next;else walk(value[key])}}
  walk(doc);doc._projectId=next;return doc;
 }
 function prepareImportedProject(doc){
  const copy=clone(doc);if(!copy||typeof copy!=='object'||Array.isArray(copy))throw Error('导入工程文档无效');return rebindEditableProject(copy,id());
 }
 function rebindEditableProject(copy,next){
  const previous=copy._projectId;copy._projectId=next;
  for(const state of [copy._generationStages,...Object.values(copy._generationStagesByType||{}),...Object.values(copy._annotationScopeCaches||{}).flatMap(cache=>[cache?.stage,...Object.values(cache?.stages||{})])])if(previous&&state?.projectId===previous)rebindProjectId({_projectId:previous,state},copy._projectId);
  if(previous&&copy._assistantPreparedAnalysis?.before?._projectId===previous)rebindProjectId(copy._assistantPreparedAnalysis.before,next);
  for(const record of copy._assistantCandidates||[]){if(record?.version!==1||!previous||record.projectId!==previous||!record.base||record.base._projectId!==previous)continue;record.projectId=copy._projectId;record.base._projectId=copy._projectId;if(record.candidate?._projectId===previous)record.candidate._projectId=copy._projectId;}
  return copy;
 }
 const recoveryTime=entry=>{for(const key of ['persistedAt','updated','savedAt']){const value=entry?.[key];if(typeof value!=='number'&&typeof value!=='string')continue;if(value==='')continue;const time=typeof value==='number'?value:Date.parse(value);if(Number.isFinite(time)&&time>0&&Number.isFinite(new Date(time).getTime()))return time}return null};
 const bounds=items=>{if(!items.length)return null;const x=Math.min(...items.map(b=>b.x)),y=Math.min(...items.map(b=>b.y));return {x,y,width:Math.max(.01,Math.max(...items.map(b=>b.x+b.width))-x),height:Math.max(.01,Math.max(...items.map(b=>b.y+b.height))-y)}};
 const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
 const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const memory=ShijieSession.library,hidden=new Set(),persisted=new Map(),retired=new Map();let writeQueue=Promise.resolve(),sequence=0;
 const localWeb=typeof location!=='undefined'&&(location.protocol==='http:'&&['127.0.0.1:19217','localhost:19217'].includes(location.host)||/^(?:chrome-|moz-)?extension:$/.test(location.protocol));
 let legacyLoaded=false,localLoaded=false,activeDirectory=null,directoryEpoch=0;
 function clearLocalEntries(){for(const [key,value] of memory)if(value.source==='local-disk')memory.delete(key);for(const [key,value] of persisted)if(value.source==='local-disk')persisted.delete(key)}
 const localError=e=>{const conflict=e?.code==='PROJECT_VERSION_CONFLICT'||e?.status===409||/工程已在另一个页面更新或删除|缺少原保存版本/.test(e?.message||'');if(conflict)return Object.assign(Error('工程已在另一个页面更新或删除；当前编辑仍在页面中，请另存副本或重新打开工程。'),{code:'PROJECT_VERSION_CONFLICT',status:409});return Object.assign(Error('本地工程库不可用：'+(e?.message||'请连接本机引擎后重试')+'。当前编辑仍在页面中，可导出工程文件。'),{code:/^工程已在另一个页面更新或删除/.test(e?.message||'')?'PROJECT_VERSION_CONFLICT':e?.code})};
 function sameDoc(a,b){if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;if(Array.isArray(a)!==Array.isArray(b))return false;const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&sameDoc(a[k],b[k]))}
 async function restoreSaved(){if(localWeb&&legacyLoaded)return;try{for(const p of await ShijieSession.legacySaved()){if(!persisted.has(p.id)&&!retired.has(p.id))persisted.set(p.id,clone(p));if(!hidden.has(p.id)&&!memory.has(p.id)){const entry=clone(p);if(localWeb)entry.source='browser-legacy';if(entry.doc)entry.doc._projectId=entry.id;memory.set(entry.id,entry)}}legacyLoaded=true;ShijieSession.legacyLibraryError=null}catch(e){if(!localWeb)throw e;ShijieSession.legacyLibraryError=e.message}}
 async function localProjects(refresh=false){
  if(!localWeb||localLoaded&&!refresh)return;
  try{
   if(!window.ShijieSmartSplit?.savedProjects)throw Error('本机引擎需要更新');
   const epoch=directoryEpoch,observed=new Map(memory),data=await ShijieSmartSplit.savedProjects();
   if(epoch!==directoryEpoch)return;
   if(!Array.isArray(data.projects))throw Error('本地工程列表响应无效');
   if(typeof data.directory==='string'){if(activeDirectory&&activeDirectory!==data.directory){clearLocalEntries();for(const p of data.projects)hidden.delete(p.id)}activeDirectory=data.directory}
   const found=new Set(data.projects.map(p=>p.id));
   // A late list must not retire or replace a save completed while it was in flight.
   for(const [key,entry] of memory)if(entry.source==='local-disk'&&!found.has(key)&&entry===observed.get(key)){
    memory.delete(key);if(persisted.get(key)?.source==='local-disk')persisted.delete(key);
   }
   for(const p of data.projects){
    if(hidden.has(p.id))continue;const old=memory.get(p.id);
    if(old?.source==='local-disk'&&old!==observed.get(p.id))continue;
    if(old?.source!=='local-disk'||old.persistedVersion!==p.persistedVersion)memory.set(p.id,{...p,source:'local-disk'});
    if(!persisted.has(p.id)||persisted.get(p.id)?.source!=='local-disk')persisted.set(p.id,{...p,source:'local-disk'});
   }
   localLoaded=true;ShijieSession.localLibraryError=null;
  }catch(e){ShijieSession.localLibraryError=e.message;throw localError(e)}
 }
 async function deliveries(){if(!window.ShijieSmartSplit?.projects)return;try{const data=await ShijieSmartSplit.projects();ShijieSession.libraryError=null;for(const p of data.items||[])if(!hidden.has(p.id)&&!memory.has(p.id))memory.set(p.id,{...p,kind:p.kind||'image',saveMode:'saved',source:'delivery',revision:p.revision||String(p.updated||0)})}catch(e){ShijieSession.libraryError=e.message}}
 function expectedVersion(key){const old=retired.get(key);return old?{version:old.version,allowMissing:old.version===old.removedVersion}:persisted.get(key)?.persistedVersion||persisted.get(key)?.revision||null}
 function retire(removed){if(!removed)return;const known=persisted.get(removed.id),old=retired.get(removed.id),version=known?.persistedVersion||known?.revision||old?.version||null;retired.set(removed.id,{version,removedVersion:removed.version});persisted.delete(removed.id)}
 const projectOrigins=new Map(),unknownOrigins=new Set();
 async function saveCurrentSnapshot(entry,directory,version){
  // A stale snapshot must never adopt another writer's version and overwrite it.
  return ShijieSmartSplit.saveProject({...entry,_expectedDirectory:directory,_expectedVersion:version});
 }

 async function prepareSaveCover(entry,kind,options,previous){
  if(options.checkpoint===true&&options.manual!==true){if(previous?.thumbnail){entry.thumbnail=previous.thumbnail;entry.thumbnailRevision=previous.thumbnailRevision;}return;}
  if(!window.ProjectThumbnail?.render)return;
  const controller=new AbortController();let timer;
  try{entry.thumbnail=await Promise.race([ProjectThumbnail.render({kind,doc:entry.doc},controller.signal),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('封面生成超时，工程正文继续保存'))},2000)})]);entry.thumbnailRevision=entry.revision;}
  catch(error){if(previous?.thumbnail){entry.thumbnail=previous.thumbnail;entry.thumbnailRevision=previous.thumbnailRevision;}entry.coverWarning='封面未更新：'+String(error.message||error).slice(0,160);}
  finally{clearTimeout(timer);controller.abort();}
 }
 const library={
  snapshotOrigin(doc){return projectOrigins.get(doc?._projectId)||null},
  restoreOrigin(doc,origin){const key=doc?._projectId;if(!key)return null;if(origin?.projectId===key&&origin.directory&&origin.version){projectOrigins.set(key,clone(origin));unknownOrigins.delete(key);return clone(origin)}unknownOrigins.add(key);return null},
  unknownOrigin(doc){return unknownOrigins.has(doc?._projectId)},

  canConnectDirectory:localWeb,
  directory:()=>activeDirectory,
  async resolveDirectory(){await localProjects();return activeDirectory},
  async restoreSavedState(doc,origin){
   const key=doc?._projectId;if(!key||!origin||origin.projectId!==key)return false;
   try{
    const latest=await library.readLatest(doc),known=projectOrigins.get(key);
    if(latest.directory!==origin.directory||latest.version!==origin.version||known?.directory!==origin.directory||known?.version!==origin.version)return false;
    persisted.set(key,{id:key,kind:projectKind(doc.format==='shijie-scene'?'image':'web',doc),source:'local-disk',persistedVersion:latest.version,doc:clone(latest.doc)});return true;
   }catch{return false}
  },
  async readLatest(doc){
   const key=doc?._projectId,directory=await library.resolveDirectory(),epoch=directoryEpoch;
   if(!key||!localWeb)throw Error('当前工程无法读取磁盘版本');
   const result=await ShijieSmartSplit.savedProject(key,directory),entry=result.project;
   if(epoch!==directoryEpoch||directory!==activeDirectory||result.directory&&result.directory!==directory)throw Error('工程目录已切换，未处理保存冲突');
   if(entry?.id!==key||entry.doc?._projectId!==key||!entry.persistedVersion)throw Error('工程版本无效，当前内容保留');
   return {projectId:key,directory,version:entry.persistedVersion,doc:clone(entry.doc)};
  },
  async saveRecoveredCopy(doc,kind){return library.put(rebindProjectId(clone(doc),id()),kind,{manual:true})},
  setDirectory(directory){
   const task=writeQueue.catch(()=>{}).then(async()=>{if(!localWeb)throw Error('请在本机网页版连接目录');const result=await ShijieSmartSplit.setProjectDirectory(directory);if(typeof result.directory!=='string')throw Error('工程目录响应无效');if(activeDirectory!==result.directory){++directoryEpoch;clearLocalEntries();localLoaded=false;hidden.clear()}activeDirectory=result.directory;return result});writeQueue=task;return task;
  },
  canClearBrowser:localWeb,
  clearMigratedBrowser(){
   const task=writeQueue.catch(()=>{}).then(async()=>{
    if(!localWeb)throw Error('请在本机网页版清理');
    const originals=await ShijieSession.legacySaved(),disk=await ShijieSmartSplit.savedProjects(),localIds=new Set(disk.projects.map(p=>p.id));
    for(const original of originals)if(!localIds.has(original.id))throw Error('还有未迁入本地的工程：'+original.title+'，未清理任何记录');
    // Archive exact original bytes/metadata, then read them back before any deletion.
    for(const original of originals){const result=await ShijieSmartSplit.archiveBrowserProject(original,disk.directory);if(result.verified!==true||result.id!==original.id)throw Error('旧工程备份未确认，浏览器记录保留')}
    let removed=0;
    for(const original of originals){await ShijieSession.removeManual(original.id,original.persistedVersion||original.revision||null);if(memory.get(original.id)?.source==='browser-legacy')memory.delete(original.id);if(persisted.get(original.id)?.source==='browser-legacy')persisted.delete(original.id);removed++}
    legacyLoaded=true;return {removed};
   });writeQueue=task;return task;
  },
  async list(){await restoreSaved();await Promise.all([localProjects(true).catch(()=>{}),deliveries()]);return [...memory.values()].map(p=>{if(!localWeb)return clone(p);const {doc,...meta}=p;return clone(meta)})},
  async linkedInteraction(source){
   const canonical=(source.title||'未命名工程')+' · 交互制作';
   await restoreSaved();await localProjects(true);
   const candidates=[...memory.values()].filter(entry=>entry.kind==='interaction');
   candidates.sort((a,b)=>Number(b.title===canonical)-Number(a.title===canonical)||(b.updated||0)-(a.updated||0));
   for(const candidate of candidates){
    const match=await library.get(candidate.id,{interactionSourceId:source._projectId});
    if(match?.doc)return match;
   }
  },
  async get(key,{interactionSourceId,refresh=false}={}){
   await restoreSaved();
   try{await localProjects(refresh)}catch(e){if(refresh||!memory.has(key))throw e}
   let entry=memory.get(key);
   if(!entry&&!hidden.has(key)){await deliveries();entry=memory.get(key)}
   const matches=project=>!interactionSourceId||project?.doc?._interactionSourceProject?.id===interactionSourceId;
   if(entry?.source==='local-disk'&&!entry.doc){
    if(interactionSourceId&&entry.interactionSourceId!==undefined&&entry.interactionSourceId!==interactionSourceId)return;
    try{
     const epoch=directoryEpoch,directory=activeDirectory,metadata=entry,result=await ShijieSmartSplit.savedProject(key,directory);
     if(epoch!==directoryEpoch||directory!==activeDirectory||result.directory&&result.directory!==directory)throw Error('工程目录已切换，请刷新列表后重试');
     entry={...result.project,source:'local-disk'};
     if(!entry.doc)throw Error('工程正文无效');
     if(!matches(entry)){
      if(memory.get(key)===metadata&&metadata.persistedVersion===entry.persistedVersion)
       memory.set(key,{...metadata,interactionSourceId:entry.doc._interactionSourceProject?.id||null});
      return;
     }
     memory.set(key,entry);persisted.set(key,entry);
    }catch(e){throw localError(e)}
   }
   if(!matches(entry))return;
   if(localWeb&&entry?.source==='local-disk'){
    projectOrigins.set(key,{projectId:key,directory:activeDirectory,version:entry.persistedVersion});
    unknownOrigins.delete(key);
   }
   if(entry?.source==='delivery'&&!entry.doc){
    const doc=await ShijieSmartSplit.project(key);
    entry={...entry,doc:clone(doc)};memory.set(key,entry);
   }
   return entry?clone(entry):undefined;
  },
  async update(key,change){const previous=await library.get(key),value=change(previous);if(value)return library.put(value.doc,value.kind,{manual:true})},
  hasSaved(key){return persisted.has(key)||memory.get(key)?.source==='delivery'||memory.get(key)?.source==='local-disk'},
  isDirty(doc){const saved=persisted.get(doc?._projectId);return !!doc&&(!saved||!sameDoc(doc,saved.doc))},
  put(doc,kind,options={}){
   // Only explicit saves and named checkpoint events may allocate covers and write files.
   if(options.manual!==true&&options.checkpoint!==true)return Promise.resolve(undefined);
   const writeAuthorization=options.manual===true&&window.SHIJIE?.sharedCodex&&window.ShijieBrowserProjects?.authorizeWrite?window.ShijieBrowserProjects.authorizeWrite():Promise.resolve();writeAuthorization.catch(()=>{});
   if(!doc._projectId)doc._projectId=id();const requestedDirectory=activeDirectory,snapshot=clone(doc),key=doc._projectId,entry={id:key,kind:projectKind(kind,snapshot),title:snapshot.title||'未命名工程',updated:Date.now(),sequence:++sequence,revision:id(),doc:snapshot,saveMode:'saved',savedAt:Date.now()};
   const task=writeQueue.catch(()=>{}).then(async()=>{
    await writeAuthorization;
    const alreadySaved=persisted.get(key);if(options.checkpoint===true&&options.manual!==true&&alreadySaved?.doc&&sameDoc(snapshot,alreadySaved.doc))return clone(alreadySaved);
    await prepareSaveCover(entry,entry.kind,options,alreadySaved);
    await restoreSaved();let saved;if(localWeb){try{await localProjects();if(requestedDirectory&&requestedDirectory!==activeDirectory)throw Error('工程目录已切换，请确认保存目录后重试');const confirmed=options.confirmedOrigin;if(!confirmed&&unknownOrigins.has(key))throw Error('缺少原保存版本，请另存副本或重新打开工程');if(confirmed&&(confirmed.projectId!==key||confirmed.directory!==activeDirectory||typeof confirmed.version!=='string'||!confirmed.version))throw Error('确认的工程或目录版本无效，请重新打开工程核对');const previous=persisted.get(key),origin=projectOrigins.get(key);if(!confirmed&&origin&&origin.directory!==activeDirectory)throw Error('工程目录已切换');const version=confirmed?confirmed.version:origin?.directory===activeDirectory?origin.version:(previous?.source==='local-disk'?previous.persistedVersion:null),result=await saveCurrentSnapshot(entry,requestedDirectory||activeDirectory,version,previous);if(!result.project?.persistedVersion)throw Error('磁盘未返回保存确认');saved={...entry,...result.project,source:'local-disk'}}catch(e){throw localError(e)}}else saved=await ShijieSession.saveManual(entry,expectedVersion(key));
    if(localWeb&&saved.source==='local-disk'){projectOrigins.set(key,{projectId:key,directory:activeDirectory,version:saved.persistedVersion});unknownOrigins.delete(key)}retired.delete(key);persisted.set(key,saved);hidden.delete(key);memory.set(key,saved);return clone(saved);
   });writeQueue=task;return task;
  },
  remove(key){
   const entry=memory.get(key),requestedDirectory=activeDirectory,seq=++sequence;const task=writeQueue.catch(()=>{}).then(async()=>{
    await restoreSaved();if(entry?.source==='local-disk'){try{if(requestedDirectory!==activeDirectory)throw Error('工程目录已切换，请刷新后重试');const legacy=(await ShijieSession.legacySaved()).find(p=>p.id===key);if(legacy){const backup=await ShijieSmartSplit.archiveBrowserProject(legacy,requestedDirectory);if(backup.verified!==true||backup.id!==key)throw Error('旧记录未能备份核对，暂不删除');await ShijieSession.removeManual(key,legacy.persistedVersion||legacy.revision||null)}await ShijieSmartSplit.deleteSavedProject(key,entry.persistedVersion,requestedDirectory);persisted.delete(key)}catch(e){throw localError(e)}}else if(entry?.source!=='delivery'){const removed=await ShijieSession.removeManual(key,expectedVersion(key));retire(removed)}
    const current=memory.get(key);if(!current||!Number.isFinite(current.sequence)||current.sequence<=seq){hidden.add(key);memory.delete(key)}
   });writeQueue=task;return task;
  },
  async retain(key){const entry=await library.get(key);if(!entry)throw Error('本次工程已关闭');return library.put(entry.doc,entry.kind,{manual:true})},
  async cacheThumbnail(key,revision,thumbnail){const p=memory.get(key);if(p?.revision===revision){p.thumbnail=thumbnail;p.thumbnailRevision=revision}}
 };
 // The baseline is embedded once so project codec/image deduplication also covers it.
 function completedSplit(doc){const r=doc?.recognition;return !!doc&&doc.format==='shijie-scene'&&Array.isArray(doc.nodes)&&doc.nodes.length>0&&!doc._partial&&!!r&&(r.extractionStatus==='COMPLETED'||r.automatic===true)&&r.extractionStatus!=='INCOMPLETE'&&!r.pendingGenerationIds?.length&&!r.resumePendingNodes?.length&&!doc.nodes.some(n=>!n.versionArchived&&(n.pendingGeneration||['pending-image-generation','source-crop-fallback'].includes(n.provenance)||n.type==='image'&&n.generationRecord?.actualImageGeneration===false))}
 function generatedResults(doc){return !!doc&&doc.format==='shijie-scene'&&Array.isArray(doc.nodes)&&doc.nodes.some(n=>!n.versionArchived&&!n.pendingGeneration&&(n.generationRecord?.actualImageGeneration===true||['codex-image-generation','aimake-image-generation'].includes(n.provenance)))}
 const splitBaseline={
  capture(doc,options={}){
   const userDefined=options.userDefined===true,partial=options.generatedResults===true;
   if(!userDefined&&doc?._splitBaseline?.kind==='user-defined')return false;
   if(userDefined){if(doc?.format!=='shijie-scene'||!Array.isArray(doc.nodes)||!doc.nodes.length)return false;window.ShijieScene?.validate(doc)}
   else if(!(partial?generatedResults(doc):completedSplit(doc)))return false;
   const snapshot=clone(doc);delete snapshot._splitBaseline;delete snapshot._sessionId;delete snapshot.delivery;delete snapshot._studioStep;
   doc._splitBaseline={version:1,kind:userDefined?'user-defined':partial?'generated-results':'completed-split',createdAt:new Date().toISOString(),scene:snapshot};return true;
  },
  read(doc){const baseline=doc?._splitBaseline;if(baseline?.version!==1||!['completed-split','generated-results','user-defined'].includes(baseline.kind)||!baseline.scene||Object.hasOwn(baseline.scene,'_splitBaseline'))return null;
   if(baseline.kind!=='user-defined'&&!(baseline.kind==='generated-results'?generatedResults(baseline.scene):completedSplit(baseline.scene)))return null;
   try{const snapshot=clone(baseline.scene);if(snapshot.format!=='shijie-scene'||!snapshot.nodes?.length)return null;window.ShijieScene?.validate(snapshot);rebindEditableProject(snapshot,doc._projectId);snapshot._splitBaseline=clone(baseline);return snapshot}catch{return null}
  }
 };
 function snap(box,targets,threshold){let dx=0,dy=0,bestX=threshold,bestY=threshold,gx=null,gy=null;const xs=[box.x,box.x+box.width/2,box.x+box.width],ys=[box.y,box.y+box.height/2,box.y+box.height];for(const t of targets){for(const tx of [t.x,t.x+t.width/2,t.x+t.width])for(const x of xs){const d=tx-x;if(Math.abs(d)<bestX){bestX=Math.abs(d);dx=d;gx=tx}}for(const ty of [t.y,t.y+t.height/2,t.y+t.height])for(const y of ys){const d=ty-y;if(Math.abs(d)<bestY){bestY=Math.abs(d);dy=d;gy=ty}}}return {dx,dy,gx,gy}}
 function path(p){const k=p.knots;if(!k?.length)return '';let d=`M${k[0].points[2]} ${k[0].points[3]}`;for(let i=1;i<k.length+(p.open?0:1);i++){const a=k[(i-1)%k.length].points,b=k[i%k.length].points;d+=`C${a[4]} ${a[5]} ${b[0]} ${b[1]} ${b[2]} ${b[3]}`}return d+(p.open?'':'Z')}
 function renderedSVG(render){let seq=0,defs=[];const w=render.psd.width,h=render.psd.height,rgb=c=>`rgb(${c?.r||0},${c?.g||0},${c?.b||0})`;
  function clips(body,paths){for(const p of paths){const key='clip-'+(++seq);defs.push(`<clipPath id="${key}" clipPathUnits="userSpaceOnUse"><path d="${path(p)}" clip-rule="${p.fillRule==='even-odd'?'evenodd':'nonzero'}"/></clipPath>`);body=`<g clip-path="url(#${key})">${body}</g>`}return body}
  function layer(n){let body;if(n.children)body=n.children.map(layer).join('');else if(n.text){const t=n.text,st=t.style||{};function attributes(style){const font=style.font?.name||'Arial',family=/MicrosoftYaHei/.test(font)?'Microsoft YaHei':/ArialNarrow/i.test(font)?'Arial Narrow':/Impact/i.test(font)?'Impact':/Haettenschweiler/i.test(font)?'Haettenschweiler':/Arial/.test(font)?'Arial':/TimesNewRoman/.test(font)?'Times New Roman':/SegoeUIEmoji/.test(font)?'Segoe UI Emoji':/SegoeUISymbol/.test(font)?'Segoe UI Symbol':/SegoeUI/.test(font)?'Segoe UI':font;return 'font-family="'+escape(family)+'" font-size="'+(style.fontSize||14)+'" font-weight="'+(/Bold/.test(font)||style.fauxBold?700:400)+'" font-style="'+(/Italic/.test(font)||style.fauxItalic?'italic':'normal')+'" letter-spacing="'+(style.tracking||0)*(style.fontSize||14)/1000+'"';}let content=escape(t.text);if(t.styleRuns?.length){let offset=0;content=t.styleRuns.map(r=>{const text=t.text.slice(offset,offset+r.length);offset+=r.length;return '<tspan '+attributes({...st,...r.style})+'>'+escape(text)+'</tspan>'}).join('');}body='<text transform="matrix('+(t.transform||[1,0,0,1,n.left,n.top]).join(' ')+')" '+attributes(st)+' text-decoration="'+[st.underline?'underline':'',st.strikethrough?'line-through':''].filter(Boolean).join(' ')+'" fill="'+rgb(st.fillColor)+'" xml:space="preserve">'+content+'</text>';body=clips(body,n.vectorMask?.paths||[])} else if(n.vectorFill||n.vectorStroke){const paths=n.vectorMask?.paths||[],base=paths.filter(p=>p.operation!=='intersect'),inter=paths.filter(p=>p.operation==='intersect');if(n.vectorStroke?.strokeEnabled){const s=n.vectorStroke;body=`<path d="${base.map(path).join(' ')}" fill="none" stroke="${rgb(s.content?.color)}" stroke-width="${s.lineWidth?.value||1}" stroke-linecap="${s.lineCapType||'butt'}" stroke-linejoin="${s.lineJoinType||'miter'}"/>`}else{const key='mask-'+(++seq);defs.push(`<mask id="${key}" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="black"/>${base.map(p=>`<path d="${path(p)}" fill="${p.operation==='subtract'?'black':'white'}" fill-rule="${p.fillRule==='even-odd'?'evenodd':'nonzero'}"/>`).join('')}</mask>`);body=`<rect width="${w}" height="${h}" fill="${rgb(n.vectorFill?.color)}" mask="url(#${key})"/>`}body=clips(body,inter)}else if(n.canvas)body=`<image x="${n.left||0}" y="${n.top||0}" width="${n.canvas.width}" height="${n.canvas.height}" href="${n.canvas.toDataURL('image/png')}"/>`;else body='';return `<g opacity="${n.opacity??1}" data-name="${escape(n.name)}">${body}</g>`}
  const body=render.psd.children.map(layer).join('');return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs.join('')}</defs>${body}</svg>`;
 }
 return {clone,id,projectKind,prepareSaveCover,saveCurrentSnapshot,rebindProjectId,prepareImportedProject,bounds,overlap,escape,library,snap,renderedSVG,recoveryTime,splitBaseline};
})();
