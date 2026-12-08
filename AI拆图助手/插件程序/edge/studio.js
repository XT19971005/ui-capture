/* One interaction model for webpage layers and reconstructed image scenes. */
window.ShijieStudio={
 nativeTextTarget(target,selection){return !!(target?.closest?.('#free-assistant,input,textarea,select,[contenteditable=true]')||selection&&!selection.isCollapsed&&(selection.anchorNode?.parentElement||selection.anchorNode)?.closest?.('#free-assistant'))},
 panelSelection(order,current,id,anchor,event={}){if(event.shiftKey){const at=order.indexOf(order.includes(anchor)?anchor:[...current].reverse().find(key=>order.includes(key))),to=order.indexOf(id);if(at>=0&&to>=0){const range=order.slice(Math.min(at,to),Math.max(at,to)+1);return event.ctrlKey||event.metaKey?[...new Set([...current,...range])]:range}}if(event.ctrlKey||event.metaKey)return current.includes(id)?current.filter(v=>v!==id):[...current,id];return [id]},
 soloIds(map,id){const keep=new Set([id]);let parent=map.get(id)?.parent;while(parent&&!keep.has(parent)){keep.add(parent);parent=map.get(parent)?.parent}for(const [key,item] of map){if(item.node?.versionArchived&&key!==id)continue;let p=item.parent,seen=new Set();while(p&&!seen.has(p)){seen.add(p);if(p===id){keep.add(key);break}p=map.get(p)?.parent}}return [...keep]},
 panelIds(map){return [...map.keys()].filter(id=>{let key=id,seen=new Set();while(key&&!seen.has(key)){seen.add(key);const item=map.get(key);if(item?.node?.versionArchived)return false;key=item?.parent}return true})},
 controlChanges(map,selected,id,key){const value=n=>key==='locked'?!!n.locked:n.visible!==false&&(n.visible!==undefined||n.hidden!==true),desired=!value(map.get(id).node);const depth=id=>{let n=map.get(id),count=0,seen=new Set();while(n?.parent&&!seen.has(n.parent)){seen.add(n.parent);count++;n=map.get(n.parent)}return count};return selected.filter(keyId=>map.has(keyId)&&value(map.get(keyId).node)!==desired).sort((a,b)=>(key==='locked'&&desired?-1:1)*(depth(a)-depth(b)))},
 start(a){
 const B=StudioBase,ids=new Set(),viewport=a.viewport;let clipboard=null,gesture=null,processing=false,menu=null,snapEnabled=true,initialDoc=null,initialKey=null,initialBaseline=null,regionMode=false,imageEditing=false,pointerFrame=0,pendingPointer=null;
 const workspaceKind=()=>a.kind==='image'&&window.ShijieInteraction?.isOpen?.()?'interaction':a.kind;
 const currentKind=()=>B.projectKind(a.kind,a.get());
 const entryKind=entry=>B.projectKind(entry.kind,entry.doc);
 const kindLabel={image:'拆分工程',interaction:'交互工程',web:'网页工程'};
 let layerAnchor=null,soloState=null,interactionOwner=null;
 const tabProjectKey='shijie-current-project:'+a.kind;let restoringProject=true,tabProjectRevision=0,tabProjectOwner=null,lastTabProjectValue=null;
 function readTabProject(){try{const raw=sessionStorage.getItem(tabProjectKey);if(raw===null)return null;lastTabProjectValue=raw;const value=JSON.parse(raw);return value&&Object.keys(value).sort().join(',')==='id,kind'&&value.kind===a.kind&&(value.id===null||typeof value.id==='string'&&value.id.length>0)?value:{invalid:true}}catch(e){return {invalid:true}}}
 function rememberTabProject(doc=a.get(),force=false){if(!doc&&restoringProject&&tabProjectOwner===null&&!force)return;if(doc&&!doc._projectId)doc._projectId=B.id();if(doc!==tabProjectOwner){tabProjectOwner=doc;++tabProjectRevision}const value=JSON.stringify({id:B.library.hasSaved(doc?._projectId)?doc._projectId:null,kind:a.kind});if(value===lastTabProjectValue)return;try{sessionStorage.setItem(tabProjectKey,value);lastTabProjectValue=value}catch(e){a.status('本标签恢复记录保存失败，刷新后可能无法回到当前工程；请确认工程库保存或下载备份。')}}
 async function restoreTabProject(requested){
  const args=new URLSearchParams(location.search),targetMode=args.get('workspace');
  const changingMode=a.kind==='web'?targetMode==='web':targetMode==='image'||targetMode==='interaction'||args.get('interaction')==='1';
  const refreshing=window.performance?.getEntriesByType?.('navigation')?.[0]?.type==='reload';
  if(!requested&&!refreshing&&!changingMode){restoringProject=false;rememberTabProject(a.get(),true);return}
  const owner=a.get(),revision=tabProjectRevision;let keepPointer=false;
  try{
   if(refreshing&&!requested&&!owner&&a.kind==='image'&&window.ShijieSplitReload&&(!targetMode||targetMode==='image'||targetMode==='workflow')&&!args.has('interaction')){
    const pending=await ShijieSplitReload.restore();
    if(pending&&a.get()===owner&&tabProjectRevision===revision){
     if(pending.origin){
      B.library.restoreOrigin(pending.doc,pending.origin);
      await B.library.restoreSavedState(pending.doc,pending.origin);
      if(a.get()!==owner||tabProjectRevision!==revision)return;
     }
     await a.load(pending.doc,{takeOwnership:true});sync(false);
     a.status(pending.task.message||'正在接回原拆图任务…');return;
    }
   }
   if(!requested&&readTabProject()?.id===null)return;
   if(owner&&!requested)return;const remembered=requested?null:readTabProject();if(remembered?.invalid){a.status('本标签工程记录无效，请打开工程或导入工程文件。');return}if(remembered&&remembered.id===null)return;
   const target=requested||remembered?.id;if(!target)return;const project=await B.library.get(target);
   if(a.get()!==owner||tabProjectRevision!==revision)return;
   if(!project||!project.doc||(!requested&&(project.source==='delivery'||project.saveMode==='auto'))||(entryKind(project)!==a.kind&&!(a.kind==='image'&&entryKind(project)==='interaction'))){if(target)a.status('本标签工程已不在当前类型的工程库，请打开工程或导入工程文件。');return}
   const doc=project.doc;doc._projectId=project.id;await a.load(doc,{takeOwnership:true});if(a.get()?._projectId!==project.id)return;
   if(requested){args.delete('project');window.history.replaceState(null,'',location.pathname+(args.size?'?'+args:'')+(location.hash||''))}sync(!!requested);a.status(requested?'工程已打开':remembered?(doc._partial?'已恢复本标签未完成工程，可继续拆分。':'已恢复本标签上次保存的工程。'):(doc._partial?'已恢复未完成工程，可继续拆分。':'已恢复最近保存的工程。'));
  }catch(e){if(a.get()===owner&&tabProjectRevision===revision){keepPointer=true;a.status('本标签工程恢复未完成：'+e.message+'。标签记录已保留，可刷新重试或打开工程。')}}finally{restoringProject=false;if(!keepPointer||a.get())rememberTabProject(a.get(),true)}
 }
 function setInitial(doc=a.get(),options={}){rememberTabProject(a.get());if(!doc){initialDoc=null;initialKey=null;initialBaseline=null;return}if(!doc._projectId)doc._projectId=B.id();if(a.kind==='image'){if(options.completedSplit===true||options.generatedResults===true)B.splitBaseline.capture(doc,options);if(initialKey===doc._projectId&&initialBaseline===doc._splitBaseline)return;initialKey=doc._projectId;initialBaseline=doc._splitBaseline;initialDoc=B.splitBaseline.read(doc)}else{initialKey=doc._projectId;initialBaseline=null;initialDoc=B.clone(doc)}}

 let leaveDialog=null,navigatingFrom=null;
 const automaticSaveErrors=new Map(),pendingSaves=new Map();
 async function confirmDiscard(){
  const owner=a.get();
  if(!owner||!B.library.isDirty(owner))return true;
  if(leaveDialog)return false;
  const d=modal('离开当前工程','<p>当前工程有未保存修改。</p><footer><button data-stay>继续编辑</button><button data-discard>放弃修改</button><button data-save class="primary">保存工程并离开</button></footer>');
  d.classList.add('studio-small-dialog');leaveDialog=d;
  return new Promise(resolve=>{
   let approved=false;
   d.addEventListener('close',()=>{leaveDialog=null;resolve(approved&&a.get()===owner)},{once:true});
   d.querySelector('[data-stay]').onclick=()=>d.close();
   d.querySelector('[data-discard]').onclick=()=>{approved=true;d.close()};
   d.querySelector('[data-save]').onclick=async()=>{
    if(a.get()!==owner){d.close();return}
    const buttons=d.querySelectorAll('button');
    buttons.forEach(button=>button.disabled=true);
    try{
     await saveProject();
     approved=a.get()===owner&&!B.library.isDirty(owner);
     if(approved)d.close();
     else d.querySelector('p').textContent='工程尚有未保存修改，可再次保存或继续编辑。';
    }catch(error){d.querySelector('p').textContent='保存失败：'+error.message+'。当前工程仍在页面中。'}
    finally{buttons.forEach(button=>button.disabled=false)}
   };
   d.querySelector('[data-stay]').focus();
  });
 }

 const resetButton=document.createElement('button');resetButton.id='reset-initial';resetButton.textContent='↺ 回到初始';resetButton.title='恢复已生成结果的初始状态，可撤销';resetButton.disabled=true;document.getElementById('undo').after(resetButton);
 resetButton.onclick=async()=>{if(busy()||!initialDoc||!a.get())return;const before=B.clone(a.get());processing=true;try{ids.clear();a.select(null);await a.restore(B.clone(initialDoc));await a.finish(before,'回到初始')}catch(e){await a.restore(before);a.status(e.message)}finally{processing=false;sync();a.refreshControls?.()}};
 const saveInitialButton=a.kind==='image'?document.createElement('button'):null;
 if(saveInitialButton){saveInitialButton.id='save-initial';saveInitialButton.type='button';saveInitialButton.textContent='保存为初始';saveInitialButton.title='将当前图层和布局设为返回基准；保存工程后随工程保留';resetButton.after(saveInitialButton);
  saveInitialButton.onclick=async()=>{if(busy()||!a.get())return;const owner=a.get();try{await a.commit(()=>{if(a.get()!==owner)throw Error('工程已切换，未设置初始');if(!B.splitBaseline.capture(owner,{userDefined:true}))throw Error('请先打开包含图层的工程')},'保存为初始');setInitial(a.get());sync(false);a.status('已将当前图层和布局设为初始；请保存工程以便下次打开继续使用。')}catch(e){a.status('保存初始未完成：'+e.message)}};
 }
 const saveProjectButton=document.getElementById('save-project');
 async function saveProject(){
  if(window.ShijieInteraction?.isOpen?.())await window.ShijieInteraction.flushFields?.();
  const owner=a.get();if(!owner)return;
  if(B.library.requiresManualExport)return downloadProjectFile();
  return persistRecovery(owner);
 }
 async function saveCheckpoint(){save()}
 const localAutomaticSave=a.kind==='image'&&B.library.canConnectDirectory&&!window.SHIJIE?.sharedCodex;
 async function saveGenerated(owner=a.get()){
  if(!localAutomaticSave||!owner||a.get()!==owner||currentKind()!=='image')return;
  return persistRecovery(owner,'generated');
 }
 function saveOnInterval(){
  const owner=a.get();
  if(!owner||currentKind()!=='image'||leaveDialog||busy()||imageEditing||window.ShijieFreeAssistant?.isBusy?.()||pendingSaves.has(owner._projectId))return;
  if(B.library.isDirty(owner))void persistRecovery(owner,'periodic').catch(()=>{});
 }
 async function downloadProjectFile(){if(busy()||!a.get())return;let url;try{const doc=a.get(),filename=(String(doc.title||'').trim()||'未命名工程').replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,120)+(currentKind()==='interaction'?'.aiinteraction-project':a.kind==='web'?'.ai-split.json':'.scene.json');const contents=currentKind()==='interaction'?ShijieProjectCodec.stringifyInteraction(doc):ShijieProjectCodec.stringify(doc);url=URL.createObjectURL(new Blob([contents],{type:'application/json'}));if(globalThis.chrome?.downloads)await chrome.downloads.download({url,filename,saveAs:true});else{const link=document.createElement('a');link.href=url;link.download=filename;link.click()}a.status('工程文件下载已发起')}catch(e){a.status('下载失败：'+e.message)}finally{if(url)setTimeout(()=>URL.revokeObjectURL(url),60000)}}
 if(saveProjectButton){saveProjectButton.onclick=()=>{saveProject().catch(e=>{recoveryError(e)})};saveProjectButton.title='将当前修改写入工程；导出 PNG 或 PSD 只生成交付文件'}
 document.body.classList.add('studio-enabled');
 const bar=document.createElement('div');bar.className='studio-bar';bar.innerHTML=`<span class="studio-count">未选择图层</span><button data-action="group" title="Ctrl+G">分组</button><button data-action="ungroup" title="Ctrl+Shift+G">解组</button><button data-action="align-menu">对齐 ▾</button><label class="studio-check"><input id="studio-snap" type="checkbox" checked>吸附</label><span class="studio-spacer"></span><button data-action="history">历史</button>`;
 document.querySelector('.toolbar').before(bar);
 const selectMode=document.createElement('select');selectMode.id='studio-select-mode';selectMode.setAttribute('aria-label','选择对象');selectMode.title='点击选择子层或整个父组';selectMode.innerHTML='<option value="child">子层</option><option value="group">整组</option>';Object.assign(selectMode.style,{fontSize:'10px',padding:'4px 6px',width:'70px',flex:'none'});bar.querySelector('.studio-count').after(selectMode);selectMode.onchange=()=>select([]);
 const projectControls=document.createElement('div');projectControls.className='project-controls';projectControls.setAttribute('role','group');projectControls.setAttribute('aria-label','工程管理');
 const importInput=document.getElementById('project-file')||document.getElementById('file'),importLabel=importInput?.closest('label.filebutton');if(importInput)importInput.accept='.json,.aisplit-project,.shijie-project';if(importLabel){importInput.hidden=true;document.body.append(importInput);importLabel.remove()}
 const libraryButton=document.getElementById('open-project')||document.createElement('button');libraryButton.id='open-project';libraryButton.type='button';libraryButton.dataset.action='projects';libraryButton.textContent='打开工程';libraryButton.title='打开已保存工程或最近记录';libraryButton.onclick=()=>run('projects');
 if(saveProjectButton)projectControls.append(saveProjectButton);
 projectControls.append(libraryButton);
 document.querySelector('.header-actions').append(projectControls);
 const historyButton=bar.querySelector('[data-action=history]');historyButton.onclick=()=>run('history');(document.querySelector('.history-tools')||document.querySelector('.view-tools')).append(historyButton);

 const frame=document.createElement('div');frame.className='studio-selection';frame.hidden=true;frame.innerHTML='<span class="studio-selection-label"></span>'+['nw','ne','sw','se'].map(h=>`<i data-studio-handle="${h}"></i>`).join('');document.body.append(frame);const moveLabel=frame.querySelector('.studio-selection-label');moveLabel.dataset.studioMove='true';moveLabel.title='拖动所选图层或父组';Object.assign(moveLabel.style,{pointerEvents:'auto',cursor:'move'});
 const marquee=document.createElement('div');marquee.className='studio-marquee';marquee.hidden=true;document.body.append(marquee);
 const gx=document.createElement('div'),gy=document.createElement('div');gx.className='studio-guide vertical';gy.className='studio-guide horizontal';gx.hidden=gy.hidden=true;document.body.append(gx,gy);
 const entries=()=>a.entries(),selectedEntries=()=>{const map=entries();return [...ids].map(id=>map.get(id)).filter(Boolean)},busy=()=>processing||a.busy();
 const regionButton=a.kind==='image'?document.createElement('button'):null;
 function setRegionMode(value){regionMode=!!value;viewport.classList.toggle('studio-region-mode',regionMode);if(regionButton){regionButton.textContent=regionMode?'取消检查选框':'区域检查图层';regionButton.setAttribute('aria-pressed',String(regionMode))}}
 if(regionButton){regionButton.id='review-region';regionButton.type='button';regionButton.title='检查框内已拆出的完整图层；修改图片内容请使用圈选替换';regionButton.onclick=()=>{if(busy()||!a.get())return;const doc=a.get();if(doc.nodes?.filter(n=>!n.versionArchived).length===1&&window.ShijieImageReplacement?.target(doc,[])){a.status('此图尚未拆分，请在图片编辑中圈选要修改的位置。');window.ShijieImageReplacement.open();return}setRegionMode(!regionMode);if(regionMode)a.status('拖框选择已拆出的完整图层；修改图片内容请使用圈选替换。Esc 取消。')};selectMode.after(regionButton);const replaceButton=document.getElementById('replace-image');if(replaceButton)regionButton.before(replaceButton)}
 function hitStack(point){if(a.hitStack)return a.hitStack(point);return [...entries().values()].reverse().filter(v=>v.paint&&v.visible&&!v.locked&&point.x>=v.bounds.x&&point.y>=v.bounds.y&&point.x<=v.bounds.x+v.bounds.width&&point.y<=v.bounds.y+v.bounds.height).map(v=>v.id)}
 function regionDialog(region){
  const owner=a.get(),map=entries(),scope=ShijieRegionSelection.candidates([...map.values()],region),chosen=new Set(scope.ids);
  const d=modal('检查框选区域','<p class="studio-note">仅处理框内完整图层；跨边界、背景、隐藏和锁定图层保持。</p><div class="studio-region-layers"></div><p class="studio-note" id="studio-region-count"></p><footer><button id="studio-region-redraw">重新框选</button><button class="primary" id="studio-region-run">检查区域</button></footer>');
  const list=d.querySelector('.studio-region-layers'),go=d.querySelector('#studio-region-run');
  const update=()=>{go.disabled=!chosen.size||busy();go.textContent='检查区域（'+chosen.size+' 层）';d.querySelector('#studio-region-count').textContent=region.width+' × '+region.height+' px'+(scope.crossingIds.length?' · '+scope.crossingIds.length+' 层跨出选框，请扩大范围后检查。':'')};
  for(const id of scope.ids){const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span');input.type='checkbox';input.checked=true;name.textContent=map.get(id).node.name||id;input.onchange=()=>{input.checked?chosen.add(id):chosen.delete(id);update()};label.append(input,name);list.append(label)}
  if(!scope.ids.length)list.textContent='此范围没有完整图层。若要修改图片局部，请关闭窗口并点击“圈选替换”；检查图层请扩大范围。';
  d.querySelector('#studio-region-redraw').onclick=()=>{d.close();setRegionMode(true)};
  go.onclick=async()=>{if(a.get()!==owner){d.close();a.status('工程已切换，请重新框选。');return}if(!chosen.size||busy())return;const ids=[...chosen];d.close();select(ids,false,false);try{await window.ShijieSelectedRefine.runRegion(region,ids)}catch(e){a.status('区域检查未完成：'+e.message)}};update();
 }
 function pick(id,alt=false){if(alt?selectMode.value==='group':selectMode.value==='child')return id;const grouped=a.pick(id,false);if(grouped!==id)return grouped;const map=entries();let parent=map.get(id)?.parent;while(parent){const item=map.get(parent);if(!item||a.kind==='web'&&item.node===a.get()?.root)break;if(item.node.type==='group'||item.node.children?.length)return parent;parent=item.parent}return id}
 function roots(values=[...ids]){const set=new Set(values),map=entries();return values.filter(id=>{let p=map.get(id)?.parent;while(p){if(a.independent?.())break;if(set.has(p))return false;p=map.get(p)?.parent}return map.has(id)})}
 function box(){const map=entries();return B.bounds(roots().map(id=>map.get(id).bounds))}
 function layerScroll(){let el=a.layerRoot;while(el&&el!==document.body){if(/auto|scroll/.test(getComputedStyle(el).overflowY))return el;el=el.parentElement}return a.layerRoot}
 function revealLayer(id){if(!id)return;const row=[...a.layerRoot.querySelectorAll('[data-layer],[data-id],[data-studio-group]')].find(el=>(el.dataset.layer||el.dataset.studioGroup||el.dataset.id)===id);if(!row||row.hidden)return;const scroller=layerScroll(),r=row.getBoundingClientRect(),v=scroller.getBoundingClientRect(),top=v.top+scroller.clientTop+8,bottom=v.top+scroller.clientTop+scroller.clientHeight-8;if(r.top<top)scroller.scrollTop-=top-r.top;else if(r.bottom>bottom)scroller.scrollTop+=r.bottom-bottom}
 function select(values,focusCanvas=false,reveal=true){const scroller=layerScroll(),top=scroller.scrollTop,left=scroller.scrollLeft,map=entries(),next=values.filter(id=>map.has(id));if(next.length===ids.size&&next.every((id,i)=>id===[...ids][i])&&a.primary()===(next.at(-1)||null))return;ids.clear();for(const id of next)ids.add(id);const primary=[...ids].at(-1)||null;if(reveal&&primary)a.prepareReveal?.(primary);a.select(primary,focusCanvas);sync(false);scroller.scrollTop=top;scroller.scrollLeft=left;if(reveal)revealLayer(primary)}
 const rowSelector='[data-layer],[data-id],[data-studio-group]',rowId=el=>el?.dataset.layer||el?.dataset.studioGroup||el?.dataset.id;
 const layerThumbs=new Map();
 function layerThumbnail(src){if(layerThumbs.has(src))return layerThumbs.get(src);const pending=new Promise(resolve=>{const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas');c.width=c.height=96;const ctx=c.getContext('2d',{willReadFrequently:true}),scale=Math.min(96/im.naturalWidth,96/im.naturalHeight),w=Math.max(1,Math.round(im.naturalWidth*scale)),h=Math.max(1,Math.round(im.naturalHeight*scale));ctx.drawImage(im,0,0,w,h);const data=ctx.getImageData(0,0,w,h).data;let l=w,t=h,r=-1,b=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}const out=document.createElement('canvas');out.width=out.height=64;if(r>=l){const sx=l/scale,sy=t/scale,sw=(r-l+1)/scale,sh=(b-t+1)/scale,k=Math.min(58/sw,58/sh);out.getContext('2d').drawImage(im,sx,sy,sw,sh,(64-sw*k)/2,(64-sh*k)/2,sw*k,sh*k)}resolve(out.toDataURL())}catch{resolve(src)}};im.onerror=()=>resolve(null);im.src=src});layerThumbs.set(src,pending);while(layerThumbs.size>32)layerThumbs.delete(layerThumbs.keys().next().value);return pending}
 if(a.kind==='image'){
  const panel=a.layerRoot.closest('.layers'),workspace=panel?.closest('.workspace');
  if(workspace){
   const handle=document.createElement('div'),key='shijie.layer-panel-width';
   handle.className='studio-layer-resizer';handle.tabIndex=0;
   handle.setAttribute('role','separator');handle.setAttribute('aria-label','调整图层栏宽度');
   handle.setAttribute('aria-orientation','vertical');handle.setAttribute('aria-controls',a.layerRoot.id);
   handle.title='拖动调整图层栏宽度';workspace.append(handle);
   let preferred=0,pointer=null;
   try{preferred=Number(localStorage.getItem(key))||0}catch{}
   function limits(){
    const right=workspace.querySelector('.properties')?.offsetWidth||0;
    const max=Math.max(160,Math.min(760,Math.floor(workspace.clientWidth-right-260)));
    return {min:Math.min(180,max),max};
   }
   function place(){
    const w=panel.offsetWidth,{min,max}=limits();
    handle.style.left=(panel.offsetLeft+w)+'px';
    handle.setAttribute('aria-valuenow',String(w));handle.setAttribute('aria-valuemin',String(min));handle.setAttribute('aria-valuemax',String(max));
   }
   function applyWidth(value){
    const {min,max}=limits(),w=Math.round(Math.min(max,Math.max(min,value)));
    document.body.style.setProperty('--layer-panel-width',w+'px');place();return w;
   }
   function remember(value){preferred=value;try{localStorage.setItem(key,String(value))}catch{}}
   new ResizeObserver(()=>{if(preferred>0&&pointer===null&&workspace.clientWidth&&innerWidth>780)applyWidth(preferred);else place()}).observe(workspace);
   new ResizeObserver(place).observe(panel);
   handle.onpointerdown=e=>{
    if(e.button!==0||pointer!==null)return;
    e.preventDefault();handle.setPointerCapture(e.pointerId);
    pointer={id:e.pointerId,x:e.clientX,width:panel.offsetWidth};handle.classList.add('is-dragging');
   };
   handle.onpointermove=e=>{if(pointer?.id===e.pointerId)applyWidth(pointer.width+e.clientX-pointer.x)};
   handle.onlostpointercapture=()=>{if(pointer){remember(panel.offsetWidth);pointer=null;handle.classList.remove('is-dragging')}};
   handle.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();remember(applyWidth(panel.offsetWidth+(e.key==='ArrowRight'?16:-16)))}};
   if(preferred>0&&innerWidth>780)applyWidth(preferred);place();
  }
 }
 function decorate(){a.decorate?.();const map=entries();for(let el of a.layerRoot.querySelectorAll(rowSelector)){const id=rowId(el),item=map.get(id);if(!item)continue;if(el.tagName==='BUTTON'){const replacement=document.createElement('div');for(const attr of el.attributes)replacement.setAttribute(attr.name,attr.value);replacement.tabIndex=0;replacement.append(...el.childNodes);el.replaceWith(replacement);el=replacement}el.classList.add('studio-layer-row');if(a.kind==='image'&&item.node.type==='image'&&item.node.src){const tag=el.querySelector('.tag');if(tag&&tag.dataset.thumbnailSource!==item.node.src){tag.dataset.thumbnailSource=item.node.src;const image=document.createElement('img');image.className='studio-layer-thumbnail';image.alt='';image.draggable=false;tag.replaceChildren(image);const src=item.node.src;layerThumbnail(src).then(value=>{if(value&&tag.isConnected&&tag.dataset.thumbnailSource===src)image.src=value})}}el.classList.toggle('studio-selected',ids.has(id));el.classList.toggle('studio-layer-hidden',!item.visible);el.classList.toggle('studio-layer-locked',item.locked);if(el.matches('[role=treeitem],[role=option]'))el.setAttribute('aria-selected',String(ids.has(id)));el.draggable=!busy()&&!item.locked&&!(a.kind==='web'&&item.node===a.get()?.root);el.querySelectorAll('.layer-toggle').forEach(b=>b.remove());let controls=el.querySelector('.studio-layer-controls');if(!controls){controls=document.createElement('span');controls.className='studio-layer-controls';el.append(controls)}controls.replaceChildren();for(const key of ['visible','locked']){const own=key==='visible'?item.node.visible!==false:!!item.node.locked;let inherited=false,parent=item.parent;while(parent){if(a.independent?.())break;const ancestor=map.get(parent);if(!ancestor)break;if(key==='locked'?ancestor.node.locked:ancestor.node.visible===false)inherited=true;parent=ancestor.parent}const active=key==='visible'?item.visible:item.locked,b=document.createElement('button');b.type='button';b.dataset.layerControl=key;b.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(key==='visible'?'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'+(active?'':'<path d="M3 3 21 21"/>'):'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="'+(active?'M8 10V7a4 4 0 0 1 8 0v3':'M8 10V7a4 4 0 0 1 8 0')+'"/>')+'</svg>';if(key==='locked'){const icon=b.querySelector('svg');icon.dataset.lockState=active?'locked':'unlocked';icon.innerHTML=(active?'<rect x="5" y="10" width="14" height="11" rx="2" fill="currentColor" fill-opacity=".22"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v3"/>':'<rect x="4" y="10" width="14" height="11" rx="2"/><path d="M9 10V6a4 4 0 0 1 8 0"/>')}b.setAttribute('aria-label',(key==='visible'?(own?'隐藏':'显示'):(own?'解锁':'锁定'))+' '+(item.node.name||id));b.setAttribute('aria-pressed',String(key==='visible'?!active:active));b.title=inherited?'继承父组'+(key==='visible'?'隐藏':'锁定')+'，请先调整父组':b.getAttribute('aria-label');b.classList.toggle('inherited',inherited);b.disabled=busy()||(inherited&&key==='locked');b.draggable=false;controls.append(b)}} }
 let layerDrag=null;
 function clearLayerDrop(){a.layerRoot.querySelectorAll('.studio-drop-above,.studio-drop-below').forEach(el=>el.classList.remove('studio-drop-above','studio-drop-below'))}
 a.layerRoot.addEventListener('pointerdown',e=>{if(e.target.closest('.studio-layer-controls')){e.preventDefault();e.stopImmediatePropagation()}},true);
 a.layerRoot.addEventListener('click',e=>{const control=e.target.closest('[data-layer-control]');if(!control)return;e.preventDefault();e.stopImmediatePropagation();if(busy()||control.disabled)return;if(!e.altKey&&control.dataset.layerControl==='visible'&&control.classList.contains('inherited')){a.status('此图层继承父组隐藏；请显示父组，或 Alt 点击独显');return}const id=rowId(control.closest(rowSelector));if(e.altKey&&control.dataset.layerControl==='visible'){const doc=a.get(),map=entries(),keep=new Set(window.ShijieStudio.soloIds(map,id)),actual=key=>a.kind==='image'?(doc.nodes.find(n=>n.id===key)||(doc.groups||[]).find(n=>n.id===key)):map.get(key)?.node;commit('独显图层 / 恢复显示',()=>{if(soloState?.owner===doc&&soloState.id===id){for(const [key,state] of soloState.values){const n=actual(key);if(!n)continue;for(const prop of ['visible','hidden'])if(state[prop]===undefined)delete n[prop];else n[prop]=state[prop]}soloState=null}else{if(soloState?.owner!==doc)soloState=null;const values=soloState?.values||new Map([...map.keys()].map(key=>{const n=actual(key);return [key,{visible:n?.visible,hidden:n?.hidden}]}));soloState={owner:doc,id,values};for(const key of map.keys()){const n=actual(key);if(n){n.visible=keep.has(key);if(keep.has(key))n.hidden=false}}}});return}soloState=null;const chosen=window.ShijieStudio.controlChanges(entries(),ids.has(id)?[...ids]:[id],id,control.dataset.layerControl);commit(control.dataset.layerControl==='locked'?'切换锁定':'切换显示',()=>{for(const key of chosen)a.mutate(control.dataset.layerControl==='locked'?'lock':'hide',[key])})},true);
 a.layerRoot.addEventListener('dragstart',e=>{const row=e.target.closest(rowSelector),id=rowId(row),item=entries().get(id);if(busy()||!item||item.locked||e.target.closest('.studio-layer-controls')||!a.reorder){e.preventDefault();return}layerDrag=ids.has(id)?roots():[id];if(layerDrag.some(id=>entries().get(id)?.locked)){layerDrag=null;e.preventDefault();return}e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',id)});
 a.layerRoot.addEventListener('dragover',e=>{if(busy()||!layerDrag)return;const row=e.target.closest(rowSelector);if(!row)return;e.preventDefault();clearLayerDrop();const r=row.getBoundingClientRect();row.classList.add(e.clientY<r.y+r.height/2?'studio-drop-above':'studio-drop-below');e.dataTransfer.dropEffect='move'});
 a.layerRoot.addEventListener('drop',e=>{if(!layerDrag)return;e.preventDefault();const moving=layerDrag;layerDrag=null;clearLayerDrop();if(busy())return;const row=e.target.closest(rowSelector),target=rowId(row);if(!target||moving.includes(target))return;const r=row.getBoundingClientRect(),above=e.clientY<r.y+r.height/2;commit('调整图层顺序',()=>{a.reorder(moving,target,above);select(moving,false,false)})});
 a.layerRoot.addEventListener('dragend',()=>{layerDrag=null;clearLayerDrop()});

 function overlay(){const b=box();frame.hidden=imageEditing||!b||!a.canSelect();if(!b)return;const r=a.rect(b);Object.assign(frame.style,{left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px'});frame.classList.toggle('is-locked',selectedEntries().some(e=>e.locked));frame.querySelector('span').textContent=(ids.size>1?ids.size+' 个图层 · ':'')+Math.round(b.width)+' × '+Math.round(b.height);const v=viewport.getBoundingClientRect();frame.style.clipPath=`inset(${Math.max(-22,v.top-r.y)}px ${Math.max(0,r.x+r.width-v.right)}px ${Math.max(0,r.y+r.height-v.bottom)}px ${Math.max(0,v.left-r.x)}px)`}
 const recoveryState=document.createElement('span');recoveryState.id='studio-recovery-state';Object.assign(recoveryState.style,{fontSize:'10px',whiteSpace:'nowrap'});recoveryState.setAttribute('role','status');projectControls.append(recoveryState);function recoveryError(e){if(e?.name==='AbortError'){recoveryState.textContent='未完成文件夹选择 · 未保存';recoveryState.style.color='#ffb39f';recoveryState.title='浏览器未完成文件夹选择，尚未写入；当前修改仍在页面中';a.status('文件夹选择未完成，尚未保存；当前内容保留，请重新选择保存文件夹。');return}recoveryState.textContent='保存失败 · 未保存';recoveryState.style.color='#ffb39f';recoveryState.title=e.message;a.status('保存失败：'+e.message+'。当前修改仍在页面中，请重试保存或下载工程文件。')}function recoverySaved(entry){saveProjectButton?.classList.remove('has-unsaved-changes');const t=B.recoveryTime?.(entry);recoveryState.textContent='已保存';recoveryState.style.color='';recoveryState.title=t?'保存于 '+new Date(t).toLocaleTimeString('zh-CN',{hour12:false}):'已保存工程'}

 async function persistRecovery(doc,source='manual'){
  if(!doc)return;
  if(!doc._projectId)doc._projectId=B.id();
  const key=doc._projectId,automatic=source!=='manual';
  pendingSaves.set(key,(pendingSaves.get(key)||0)+1);
  if(a.get()===doc){
   rememberTabProject(doc);
   recoveryState.textContent='正在保存';recoveryState.style.color='';
   recoveryState.title=automatic?'正在自动保存工程':'正在手动保存工程';
  }
  try{
   const entry=await B.library.put(doc,a.kind,{[source]:true});
   automaticSaveErrors.delete(key);
   if(a.get()===doc&&doc._projectId===key&&!B.library.isDirty(doc)){
    recoverySaved(entry);
    a.status((source==='generated'?'生成结果已自动保存到本地':automatic?'工程已自动保存到本地':'工程已保存到本地')+(entry?.coverWarning?'；'+entry.coverWarning:''));
    rememberTabProject(doc);
   }else if(a.get()===doc)save();
   return entry;
  }catch(error){
   if(automatic)automaticSaveErrors.set(key,error);
   if(a.get()===doc&&doc._projectId===key){
    recoveryError(error);
    if(automatic)save();
   }
   throw error;
  }finally{
   const remaining=pendingSaves.get(key)-1;
   if(remaining)pendingSaves.set(key,remaining);
   else pendingSaves.delete(key);
  }
 }
 function save(){
  const doc=a.get();rememberTabProject(doc);
  if(!doc){saveProjectButton?.classList.remove('has-unsaved-changes');recoveryState.textContent='';recoveryState.title='';return}
  const dirty=B.library.isDirty(doc),failure=dirty&&automaticSaveErrors.get(doc._projectId);saveProjectButton?.classList.toggle('has-unsaved-changes',dirty);recoveryState.textContent=failure?'自动保存失败':dirty?'未保存修改':'已保存';recoveryState.style.color=failure?'#ffb39f':dirty?'#ffce84':'';recoveryState.title=failure?failure.message+'。点击「保存工程」重试。':dirty?'当前修改尚未写入工程。点击「保存工程」保存；导出 PNG 或 PSD 只生成交付文件':'当前修改已保存';
 }

 let lastStatusDoc=null;
 function sync(persist=true){if(!a.get()){recoveryState.textContent='';recoveryState.title=''}const listScroll=layerScroll(),listTop=listScroll.scrollTop,listLeft=listScroll.scrollLeft;const doc=a.get();if(interactionOwner!==doc){interactionOwner=doc;layerAnchor=null;soloState=null}rememberTabProject(doc);if(a.kind==='web'){const board=document.getElementById('artboard'),bg=doc?.background;board?.classList.toggle('is-transparent-board',!!doc&&(!bg||typeof bg==='object'&&(bg.a??1)===0))}if(!doc){initialDoc=null;initialKey=null;initialBaseline=null}else if(!busy()){if(!doc._projectId)doc._projectId=B.id();if(initialKey!==doc._projectId)setInitial(doc)}if(a.kind==='image'&&doc)setInitial(doc);resetButton.disabled=busy()||!initialDoc||!doc;if(saveInitialButton)saveInitialButton.disabled=busy()||!doc?.nodes?.length;resetButton.title=a.kind==='image'&&!initialDoc?'尚未设置初始，请先点击“保存为初始”':'恢复保存的初始图层和布局，可撤销';selectMode.disabled=busy()||!doc;const map=entries();for(const id of ids)if(!map.has(id))ids.delete(id);const primary=a.primary();if(!primary)ids.clear();if(primary&&map.has(primary)&&!ids.has(primary)){ids.clear();ids.add(primary)}bar.querySelector('.studio-count').textContent=ids.size?'已选 '+ids.size+' 层':'Shift 连选 · Ctrl 增减选择';for(const b of bar.querySelectorAll('button'))b.disabled=busy()||(!doc&&!['projects'].includes(b.dataset.action))||(!ids.size&&['group','ungroup','align-menu','export'].includes(b.dataset.action));if(regionButton){regionButton.disabled=busy()||!doc||!a.canSelect()||!(doc.comparisonSource||doc.source);if(regionButton.disabled)setRegionMode(false)}libraryButton.disabled=busy();historyButton.disabled=busy()||!doc;decorate();listScroll.scrollTop=listTop;listScroll.scrollLeft=listLeft;overlay();stylePanel?.sync();window.syncWebUI?.();if(persist||doc!==lastStatusDoc){lastStatusDoc=doc;save()}}
 async function commit(label,change){if(busy()||!a.get())return;try{processing=true;await a.commit(change,label)}catch(e){a.status(e.message)}finally{processing=false;sync();a.refreshControls?.()}}
 const stylePanel=window.ShijieLayerStylePanel?.mount({host:document.getElementById(a.kind==='image'?'inspector-edit':'design-panel'),adapter:a,selection:()=>[...ids],busy,commit});
 function clearGuides(){gx.hidden=gy.hidden=true}
 function guides(v){const vr=viewport.getBoundingClientRect();gx.hidden=v.gx==null;gy.hidden=v.gy==null;if(v.gx!=null){const r=a.rect({x:v.gx,y:0,width:0,height:0});Object.assign(gx.style,{left:r.x+'px',top:vr.top+'px',height:vr.height+'px'})}if(v.gy!=null){const r=a.rect({x:0,y:v.gy,width:0,height:0});Object.assign(gy.style,{top:r.y+'px',left:vr.left+'px',width:vr.width+'px'})}}
 function beginPointer(e){if(e.target.closest('.web-live-preview'))return;if(e.target.closest('#original-annotations,#original-annotation-overlay,#canvas-comparison-root,#interaction-project'))return;if(imageEditing){if(!e.target.closest('#replace-target-overlay')&&!a.panning?.()){e.preventDefault();e.stopImmediatePropagation()}return}if(e.button!==0||busy()||!a.get()||!a.canSelect()||e.target.closest('input,textarea,[contenteditable=true]'))return;if(a.panning?.())return;const handle=e.target.dataset.studioHandle,raw=a.hit(e),movingFrame=e.target.closest('[data-studio-move]')&&(a.kind!=='image'||ids.has(raw)),id=raw?pick(raw,a.kind==='image'?false:e.altKey):null,start=a.point(e);e.preventDefault();e.stopImmediatePropagation();viewport.focus({preventScroll:true});closeMenu();
  if(regionMode){gesture={type:'region',start,region:null,moved:false};return}
  if(a.kind==='image'&&window.ShijieRegionSelection&&e.altKey&&!handle&&!movingFrame){const next=window.ShijieRegionSelection.cycle(hitStack(start),a.primary());if(next){select([next]);a.status('已选择下方图层；Alt 单击继续切换，右键可按名称选择。')}return}
  if(handle||movingFrame){if(!ids.size||selectedEntries().some(x=>x.locked))return}
  else if(id){if(e.shiftKey){const next=new Set(ids);next.has(id)?next.delete(id):next.add(id);select([...next]);if(!ids.has(id))return}else if(!ids.has(id))select([id]);else select([...ids].filter(v=>v!==id).concat(id));if(selectedEntries().some(x=>x.locked))return}
  else {gesture={type:'marquee',start,client:{x:e.clientX,y:e.clientY},base:e.shiftKey?[...ids]:[],moved:false};if(!e.shiftKey)select([]);return}
  const selected=roots(),map=entries(),skip=new Set(selected);for(const [key,item] of map){let p=item.parent;while(p){if(skip.has(p)){skip.add(key);break}p=map.get(p)?.parent}}
  const targets=[{x:0,y:0,width:a.get().width,height:a.get().height},...[...map.values()].filter(x=>!skip.has(x.id)&&x.visible&&x.paint&&x.bounds.width>0).map(x=>x.bounds)].slice(0,2500);
  gesture={type:handle?'resize':'move',wholeGroup:selectMode.value==='group'||!!movingFrame,handle,start,box:box(),before:null,owner:a.get(),ids:selected,targets,moved:false};
 }
 viewport.addEventListener('pointerdown',beginPointer,true);frame.addEventListener('pointerdown',beginPointer,true);
 function updatePointer(e){if(!gesture)return;const g=gesture,p=a.point(e);if(g.type==='region'){const b=ShijieRegionSelection.rectangle(g.start,p,a.get());g.region=b;g.moved=!!b&&b.width+b.height>3;marquee.hidden=!g.moved;if(b){const r=a.rect(b);Object.assign(marquee.style,{left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px'})}return}if(g.type==='marquee'){const b={x:Math.min(g.start.x,p.x),y:Math.min(g.start.y,p.y),width:Math.abs(p.x-g.start.x),height:Math.abs(p.y-g.start.y)},r=a.rect(b);g.moved=b.width+b.height>3;marquee.hidden=!g.moved;Object.assign(marquee.style,{left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px'});if(g.moved){const candidates=[...entries().values()].filter(x=>x.paint&&x.visible&&!x.locked&&B.overlap(b,x.bounds)).map(x=>pick(x.id,false));select([...new Set([...g.base,...candidates])],false,false)}return}
  let dx=p.x-g.start.x,dy=p.y-g.start.y;if(Math.abs(dx)+Math.abs(dy)<.3&&!g.moved)return;if(a.get()!==g.owner){gesture=null;return}if(!g.before)g.before=B.clone(a.get());g.moved=true;let target={...g.box,x:g.box.x+dx,y:g.box.y+dy};if(g.type==='move'&&snapEnabled&&!e.altKey){const delta=B.snap(target,g.targets,6/a.scale());target.x+=delta.dx;target.y+=delta.dy;guides(delta)}else clearGuides();if(g.type==='resize'){const west=g.handle.includes('w'),north=g.handle.includes('n');let w=Math.max(1,g.box.width+(west?-dx:dx)),h=Math.max(1,g.box.height+(north?-dy:dy));if(e.ctrlKey||e.metaKey||!e.shiftKey)h=w*g.box.height/g.box.width;target={x:west?g.box.x+g.box.width-w:g.box.x,y:north?g.box.y+g.box.height-h:g.box.y,width:w,height:h};if(w>30000||h>30000)return}a.preview(g.ids,g.before,g.box,target,{wholeGroup:g.wholeGroup});a.previewRender();overlay();}
 document.addEventListener('pointermove',e=>{if(!gesture)return;e.preventDefault();pendingPointer={clientX:e.clientX,clientY:e.clientY,altKey:e.altKey,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey,metaKey:e.metaKey};if(!pointerFrame)pointerFrame=requestAnimationFrame(()=>{pointerFrame=0;const next=pendingPointer;pendingPointer=null;if(next)updatePointer(next)})},true);
 async function endGesture(cancel=false){if(pointerFrame)cancelAnimationFrame(pointerFrame);pointerFrame=0;const next=pendingPointer;pendingPointer=null;if(next&&!cancel)updatePointer(next);const g=gesture;if(!g)return;gesture=null;marquee.hidden=true;clearGuides();if(g.type==='region'){setRegionMode(false);if(!cancel&&g.moved&&g.region)regionDialog(g.region);return}if(g.type==='marquee'){if(!g.moved)select(g.base,false,false);return}if(cancel){if(g.before)await a.restore(g.before);sync(false)}else if(g.moved){processing=true;try{await a.finish(g.before,g.type==='move'?'移动 '+g.ids.length+' 个图层':'缩放 '+g.ids.length+' 个图层')}catch(e){await a.restore(g.before);a.status(e.message)}finally{processing=false;sync();a.refreshControls?.()}}}
 document.addEventListener('pointerup',()=>endGesture(),true);document.addEventListener('pointercancel',()=>endGesture(true),true);window.addEventListener('blur',()=>endGesture(true));
 a.layerRoot.addEventListener('click',e=>{if(busy()||e.target.closest('.disclosure,.layer-toggle,[data-collapse]'))return;const row=e.target.closest('[data-layer],[data-id],[data-studio-group]');if(!row)return;const id=row.dataset.layer||row.dataset.studioGroup||row.dataset.id;if(!entries().has(id))return;e.stopImmediatePropagation();if((e.ctrlKey||e.metaKey)&&e.target.closest('.studio-layer-thumbnail,.tag')){a.status('当前尚无像素选区工具，暂不支持从缩略图载入透明度选区');return}const order=[...a.layerRoot.querySelectorAll(rowSelector)].filter(el=>!el.hidden&&el.getClientRects().length).map(rowId).filter((v,i,all)=>entries().has(v)&&all.indexOf(v)===i);const next=window.ShijieStudio.panelSelection(order,[...ids],id,layerAnchor||a.primary(),e);if(!e.shiftKey)layerAnchor=id;select(next.filter(v=>v!==id).concat(next.includes(id)?[id]:[]),true)},true);
 function closeMenu(){menu?.remove();menu=null}
 function menuAt(x,y,items){closeMenu();menu=document.createElement('div');menu.className='studio-menu';menu.setAttribute('role','menu');for(const [key,label] of items){const b=document.createElement('button');b.textContent=label;b.setAttribute('role','menuitem');b.onclick=()=>{closeMenu();typeof key==='function'?key():run(key)};menu.append(b)}document.body.append(menu);const r=menu.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-r.width-8,x))+'px';menu.style.top=Math.max(8,Math.min(innerHeight-r.height-8,y))+'px'}
 const contextItems=[['copy','复制图层  Ctrl+C'],['paste','粘贴图层'],['duplicate','创建副本  Ctrl+J'],['select-all-layers','选择全部图层  Ctrl+Alt+A'],['invert-layers','反选图层'],['deselect-layers','取消图层选择'],['rename','重命名'],['group','分组  Ctrl+G'],['ungroup','解除分组'],['front','置于顶层'],['back','置于底层'],['lock','锁定 / 解锁'],['hide','隐藏 / 显示'],['export','导出所选…'],['delete','删除所选  Delete']];
 for(const host of [viewport,a.layerRoot,frame])host.addEventListener('contextmenu',e=>{if(busy())return;const row=e.target.closest('[data-layer],[data-id],[data-studio-group]'),hit=host===a.layerRoot?(row?.dataset.layer||row?.dataset.studioGroup||row?.dataset.id):a.hit(e),id=hit?(host===a.layerRoot?hit:pick(hit,e.altKey)):null;const contextSelection=new Set(ids);if(id&&!ids.has(id))select([id],host===a.layerRoot);e.preventDefault();e.stopPropagation();const stack=host===a.layerRoot?[]:hitStack(a.point(e)),map=entries(),items=stack.map(key=>[()=>select([key],true),'选择图层：'+(map.get(key)?.node.name||key)]);if(a.kind==='image'&&id&&ids.size===1&&a.styleTarget?.(id))items.push([()=>document.dispatchEvent(new Event('shijie-layer-style')),'图层样式']);menuAt(e.clientX,e.clientY,[...items,...contextItems.map(item=>item[0]==='invert-layers'?[()=>select(window.ShijieStudio.panelIds(entries()).filter(key=>!contextSelection.has(key))),item[1]]:item)])});
 document.addEventListener('pointerdown',e=>{if(menu&&!menu.contains(e.target)&&!bar.contains(e.target))closeMenu()},true);
 function modal(title,body){const d=document.createElement('dialog');d.className='studio-dialog';d.setAttribute('aria-label',title);d.innerHTML=`<header><div><small>工程管理 · DESIGNED BY XT</small><h2>${B.escape(title)}</h2></div><button data-close aria-label="关闭">×</button></header><div class="studio-dialog-body">${body}</div>`;document.body.append(d);d.querySelector('[data-close]').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());if(title==='打开工程'||title==='离开当前工程'||title==='处理保存冲突'||document.querySelector('.studio-project-library-dialog[open]')){d.classList.add('studio-project-library-dialog');if(title==='打开工程')d.setAttribute('closedby','any');window.ShijieInlinePanels?.close();d.showModal()}else window.ShijieInlinePanels.open(d);return d}
 function rename(){if(!ids.size)return;const d=modal('重命名图层','<label>名称<input id="studio-rename" maxlength="120"></label><footer><button class="primary" id="studio-rename-ok">保存名称</button></footer>'),input=d.querySelector('input');input.value=selectedEntries()[0]?.node.name||'';input.focus();input.select();const apply=()=>{const value=input.value.trim();if(!value)return;d.close();commit('重命名',()=>a.mutate('rename',roots(),value))};d.querySelector('#studio-rename-ok').onclick=apply;input.onkeydown=e=>{if(e.key==='Enter')apply()}}
 async function exportSelection(){if(!ids.size)return;if(a.openExport){a.openExport();return;}const b=box(),d=modal('导出所选图层',`<p class="studio-note">${ids.size} 个图层 · 按所选范围裁切 · 画布底色不包含在内</p><div class="studio-export-options"><label>格式<select id="studio-export-format"><option value="png">透明 PNG</option><option value="svg">SVG · 文字与矢量</option><option value="psd">分层 PSD</option></select></label><label>四周留白（像素）<input id="studio-export-padding" type="number" min="0" max="256" value="0"></label></div><p class="studio-note">${Math.ceil(b.width)} × ${Math.ceil(b.height)} px。图层自身的不透明背景会保留。</p><footer><span id="studio-export-status"></span><button class="primary" id="studio-export-go">导出所选</button></footer>`);d.querySelector('#studio-export-go').onclick=async e=>{e.target.disabled=true;processing=true;try{await a.export(roots(),d.querySelector('#studio-export-format').value,Math.max(0,Math.min(256,+d.querySelector('#studio-export-padding').value||0)));a.status('所选图层已导出');d.close()}catch(err){d.querySelector('#studio-export-status').textContent=err.message;e.target.disabled=false}finally{processing=false;sync(false);a.refreshControls?.()}}}
 async function projects(){
  const listStarted=performance.now(),scope=workspaceKind();
  const currentInScope=()=>!!a.get()&&currentKind()===scope;
  const d=modal('打开工程','<section class="studio-project-location" hidden><label for="studio-project-directory">本地工程目录</label><div class="studio-project-directory-row"><input id="studio-project-directory" aria-label="本地工程目录" placeholder="填写本地工程文件夹的完整路径" disabled><button id="studio-project-connect" disabled>连接目录</button><button id="studio-project-refresh" disabled>刷新列表</button></div><p id="studio-project-directory-status" role="status">正在读取本地工程目录…</p></section><div class="studio-project-tools"><input id="studio-project-search" aria-label="搜索工程名称" placeholder="搜索工程名称"><button id="studio-project-import">导入外部工程</button><button id="studio-project-download">导出当前工程</button><button id="studio-project-copy">创建当前工程副本</button><button id="studio-project-rename">修改当前工程名</button><button id="studio-project-clear-browser">清理已迁移缓存</button></div><div class="studio-project-sections"></div>'),container=d.querySelector('.studio-project-sections'),controller=new AbortController(),cards=new Map();d.addEventListener('close',()=>controller.abort(),{once:true});
  d.querySelector('h2').textContent='打开'+kindLabel[scope];
  d.querySelector('#studio-project-import').disabled=!importInput;
  d.querySelector('#studio-project-import').onclick=()=>{
   if(!importInput)return;
   importInput.dataset.projectLibraryKind=scope;
   importInput.accept=scope==='interaction'?'.aiinteraction-project,.aisplit-project,.shijie-project,.json':'.json,.aisplit-project,.shijie-project';
   d.close();importInput.click();
  };
  for(const key of ['copy','rename'])d.querySelector('#studio-project-'+key).disabled=true;
  d.querySelector('#studio-project-download').disabled=!currentInScope();d.querySelector('#studio-project-download').onclick=downloadProjectFile;
  const directoryPanel=d.querySelector('.studio-project-location'),directoryInput=d.querySelector('#studio-project-directory'),connectDirectory=d.querySelector('#studio-project-connect'),refreshDirectory=d.querySelector('#studio-project-refresh'),directoryStatus=d.querySelector('#studio-project-directory-status');directoryPanel.hidden=false;
  let list=[],directoryAttempt=0; // Bind handlers before loading; a newer request invalidates the initial list.
  function directoryInfo(){if(!B.library.canConnectDirectory){directoryStatus.textContent='此入口尚未连接本地工程库，请使用本机网页版或AI拆图助手扩展。';directoryInput.disabled=connectDirectory.disabled=refreshDirectory.disabled=true;return}const directory=B.library.directory?.();if(directory)directoryInput.value=directory;directoryInput.disabled=false;connectDirectory.disabled=false;refreshDirectory.disabled=false;directoryStatus.textContent=ShijieSession.localLibraryError||('已连接 · '+list.filter(p=>p.source==='local-disk'&&entryKind(p)===scope).length+' 个本地'+kindLabel[scope]+'。读取 '+(scope==='interaction'?'.aiinteraction-project（兼容旧交互工程）':'.aisplit-project（兼容旧版工程）')+'。');directoryStatus.classList.toggle('error',!!ShijieSession.localLibraryError)}
  directoryInfo();
  async function reloadDirectory(change=false){const attempt=++directoryAttempt;connectDirectory.disabled=refreshDirectory.disabled=true;directoryStatus.textContent=change?'正在连接目录…':'正在刷新本地工程列表…';try{if(change){await B.library.setDirectory(directoryInput.value.trim());save()}const refreshed=await B.library.list();if(controller.signal.aborted||attempt!==directoryAttempt)return;list=refreshed.sort((x,y)=>(y.updated||0)-(x.updated||0));directoryInfo();show()}catch(e){directoryStatus.textContent=e.message;directoryStatus.classList.add('error');connectDirectory.disabled=refreshDirectory.disabled=false}}
  connectDirectory.onclick=()=>reloadDirectory(true);refreshDirectory.onclick=()=>reloadDirectory();directoryInput.onkeydown=e=>{if(e.key==='Enter'&&!connectDirectory.disabled){e.preventDefault();reloadDirectory(true)}};
  if(ShijieSession.libraryError){const note=document.createElement('p');note.className='studio-note';note.textContent='正式交付暂无法读取：'+ShijieSession.libraryError;container.before(note)}
  for(const key of ['localLibraryError','legacyLibraryError'])if(ShijieSession[key]){const note=document.createElement('p');note.className='studio-note';note.textContent=ShijieSession[key];container.before(note)}
  function preview(p,b){if(!b)return;const art=b.querySelector('.studio-project-art');art.replaceChildren();if(/^data:image\/(png|jpeg|webp);base64,/.test(p.thumbnail||'')){const im=document.createElement('img');im.src=p.thumbnail;im.alt=p.title+'的缩略图';im.draggable=false;art.append(im)}else{const placeholder=document.createElement('span');placeholder.className='studio-preview-placeholder';placeholder.textContent=p.source==='local-disk'?'尚无封面，打开后保存即可':p.previewFailed?'暂无法预览':'工程';art.append(placeholder)}const size=document.createElement('small');size.textContent=p.doc?p.doc.width+' × '+p.doc.height:p.width&&p.height?p.width+' × '+p.height:p.source==='local-disk'?'本地磁盘':'工程';art.append(size)}
  let openingProject=false;
  const interactionOpenLink=document.createElement('a');
  interactionOpenLink.hidden=true;interactionOpenLink.target='_blank';interactionOpenLink.rel='noopener';
  interactionOpenLink.textContent='在新标签打开所选交互工程';
  directoryStatus.after(interactionOpenLink);
  function offerInteractionTab(p,message){
   const url=new URL('image-editor.html',location.href);
   url.searchParams.set('project',p.id);url.searchParams.set('interaction','1');
   interactionOpenLink.href=url.href;interactionOpenLink.hidden=false;
   d.querySelector('#studio-project-download').disabled=false;
   directoryStatus.textContent=message;
  }
  async function openProject(p){
   if(openingProject)return;
   const owned=a.get();
   interactionOpenLink.hidden=true;directoryStatus.classList.remove('error');
   if(scope==='interaction'&&owned&&currentKind()==='image'&&B.library.isDirty(owned)){
    offerInteractionTab(p,'当前拆分稿有未保存修改。所选交互工程将在新标签打开。');
    interactionOpenLink.click();
    return;
   }
   openingProject=true;const button=cards.get(p.id)?.querySelector('.studio-project-open');if(button)button.disabled=true;directoryStatus.textContent='正在打开「'+p.title+'」…';
   try{await a.flush?.();if(!await confirmDiscard()){directoryStatus.textContent='已保留当前工程';return}if(a.get()!==owned||controller.signal.aborted)return;
    await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
    const latest=await B.library.get(p.id);if(a.get()!==owned||controller.signal.aborted)return;
    if(!latest?.doc)throw Error('工程不存在，请刷新目录列表');
    if(entryKind(latest)!==scope)throw Error('该工程类型已变化，请刷新列表。');
    select([]);await a.load(latest.doc,{takeOwnership:true});sync(false);d.close();
    if(scope==='interaction')await window.ShijieInteraction.enter();
   }catch(e){
    a.status(e.message);directoryStatus.textContent=e.message;directoryStatus.classList.add('error');
    if(scope==='interaction'&&e.code==='PROJECT_VERSION_CONFLICT'&&a.get()===owned)
     offerInteractionTab(p,'磁盘版本已更新。当前编辑保留在此标签，可在新标签打开所选工程。');
   }finally{openingProject=false;if(button)button.disabled=false}
  }
  async function editProject(p,action){
   try{
    if(action==='delete'){
     const owned=a.get(),active=owned?._projectId===p.id,confirm=modal(p.source==='delivery'?'暂时移出列表':'删除工程','<p class="studio-note">'+(p.source==='delivery'?'暂时从列表移出「':'确定删除「')+B.escape(p.title)+'」？'+(active?'当前画布也会关闭。':'')+(p.source==='delivery'?' 刷新页面后重新显示，磁盘上的工程、PSD和原图都保留。':' 已下载的工程文件不受影响。')+'</p><footer><button id="project-cancel">取消</button><button id="project-delete-confirm" class="studio-danger">删除工程</button></footer>');
     if(p.source==='delivery')confirm.querySelector('#project-delete-confirm').textContent='暂时移出列表';confirm.classList.add('studio-small-dialog');confirm.querySelector('#project-cancel').onclick=()=>confirm.close();
     confirm.querySelector('#project-delete-confirm').onclick=async e=>{e.target.disabled=true;try{await B.library.remove(p.id,p.kind);if(active&&a.get()===owned&&a.get()?._projectId===p.id){await a.closeProject();ids.clear();sync(false)}list=list.filter(x=>x.id!==p.id);confirm.close();show();a.status(p.source==='delivery'?'已暂时移出列表，刷新后恢复；磁盘文件保留':'工程已删除')}catch(err){e.target.disabled=false;a.status('删除失败：'+err.message)}};return;
    }
    if(busy()||openingProject)return;
    const owner=a.get(),isCurrent=owner?._projectId===p.id;
    const original=isCurrent?owner:(await B.library.get(p.id))?.doc;
    if(!original||a.get()!==owner||controller.signal.aborted)return;
    if(action==='rename'){
     const edit=modal('重命名工程','<label>工程名称<input id="project-name" maxlength="120"></label><footer><button id="project-name-cancel">取消</button><button id="project-name-save" class="primary">应用名称</button></footer>');
     edit.classList.add('studio-small-dialog');
     const input=edit.querySelector('input'),button=edit.querySelector('#project-name-save');
     input.value=original.title;input.focus();input.select();
     edit.querySelector('#project-name-cancel').onclick=()=>edit.close();
     button.onclick=async()=>{
      const name=input.value.trim();if(!name||busy()||openingProject)return;
      openingProject=true;button.disabled=true;
      try{
       if(a.get()!==owner||(!isCurrent&&!await confirmDiscard())||controller.signal.aborted||!edit.open)return;
       if(!isCurrent){select([]);await a.load(original)}
       const target=a.get();if(target?._projectId!==p.id)throw Error('工程已切换，请重新改名');
       await a.commit(()=>{target.title=name;target._titleSource='manual'},'重命名工程');
       edit.close();d.close();sync();if(scope==='interaction')await window.ShijieInteraction.enter();
       a.status('已修改工程名称。点击保存工程可保留修改。');
      }catch(error){a.status(error.message)}finally{openingProject=false;button.disabled=false}
     };
     input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();button.click()}};
     return;
    }
    if(action==='copy'){
     openingProject=true;
     try{
      if(!await confirmDiscard()||a.get()!==owner||busy()||controller.signal.aborted)return;
      const copy=B.prepareImportedProject(original);copy.title=(copy.title||'未命名工程')+' · 副本';
      select([]);await a.load(copy);sync();d.close();
      if(scope==='interaction')await window.ShijieInteraction.enter();
      a.status('已打开未保存的工程副本。点击保存工程可将副本存入工程库。');
     }finally{openingProject=false}
    }
   }catch(e){a.status(e.message)}
  }
  function show(){
   directoryInfo();
   const q=d.querySelector('#studio-project-search').value.toLowerCase();container.replaceChildren();cards.clear();for(const key of ['copy','rename','download'])d.querySelector('#studio-project-'+key).disabled=!currentInScope();
   for(const saved of [true,false]){const matches=list.filter(p=>entryKind(p)===scope&&(p.saveMode!=='auto')===saved&&p.title.toLowerCase().includes(q)),section=document.createElement('section');section.className='studio-project-section';section.dataset.saveMode=saved?'saved':'auto';const heading=document.createElement('h3');heading.innerHTML=(saved?(B.library.canClearBrowser?'工程列表':'已保存工程'):'旧版自动记录')+' <small>'+matches.length+'</small>';section.append(heading);const grid=document.createElement('div');grid.className='studio-project-grid';section.append(grid);container.append(section);
    if(!matches.length){const empty=document.createElement('p');empty.className='studio-project-empty';empty.textContent=q?'没有匹配的工程':saved?'暂无已保存工程':'暂无本次记录';grid.append(empty)}
    for(const p of matches){const card=document.createElement('article');card.className='studio-project-card';card.dataset.project=p.id;const b=document.createElement('button');b.className='studio-project-open';b.setAttribute('aria-label','打开工程 '+p.title);b.innerHTML='<span class="studio-project-art"></span><strong>'+B.escape(p.title)+'</strong><small>'+kindLabel[entryKind(p)]+' · '+new Date(p.updated).toLocaleString()+'</small>';b.onclick=()=>openProject(p);card.append(b);const footer=document.createElement('div');footer.className='studio-project-card-actions';if(saved){const badge=document.createElement('span');badge.textContent=p.source==='delivery'?'正式交付':p.source==='local-disk'?'本地磁盘':p.source==='browser-legacy'?'浏览器旧工程':p.legacySaved?'旧保存工程':'已保存工程';footer.append(badge)}else{const button=document.createElement('button');button.className='studio-project-retain';button.textContent='保存工程';button.setAttribute('aria-label','保存工程 '+p.title);button.onclick=async()=>{button.disabled=true;try{await B.library.retain(p.id);p.saveMode='saved';show();a.status('工程已保存到工程库')}catch(e){button.disabled=false;a.status(e.message)}};footer.append(button)}for(const [action,label] of [['rename','改名'],['copy','副本'],['delete','删除']]){const button=document.createElement('button');button.className='studio-project-'+action;const text=action==='delete'&&p.source==='delivery'?'暂时移出列表':label;button.textContent=text;if(action==='delete'&&p.source==='delivery')button.title='仅从本次列表移出，刷新后恢复；磁盘文件保留';button.setAttribute('aria-label',text+'工程 '+p.title);button.onclick=()=>editProject(p,action);footer.append(button)}card.append(footer);grid.append(card);cards.set(p.id,card);preview(p,card)}
   }
  }
  const cleanup=d.querySelector('#studio-project-clear-browser');cleanup.hidden=!B.library.canClearBrowser||scope==='interaction';cleanup.onclick=async()=>{cleanup.disabled=true;try{a.status('正在备份并核对旧工程，请稍候…');const result=await B.library.clearMigratedBrowser();a.status('已清理 '+result.removed+' 份浏览器工程缓存，本地工程和旧版备份保留');list=await B.library.list();show();cleanup.textContent='缓存已清理'}catch(e){a.status(e.message);cleanup.disabled=false}};
  show();d.dataset.listReadyMs=(performance.now()-listStarted).toFixed(1);d.querySelector('.studio-project-tools input').oninput=show;
  try{const initialList=await B.library.list();if(!controller.signal.aborted&&!directoryAttempt){list=initialList.sort((x,y)=>(y.updated||0)-(x.updated||0));directoryInfo();show()}}catch(error){if(!controller.signal.aborted&&!directoryAttempt){directoryStatus.textContent='读取工程列表未完成：'+error.message+'；仍可点击选择文件夹';directoryStatus.classList.add('error')}}
  (async()=>{for(const p of list){if(controller.signal.aborted)return;if(p.source==='local-disk'||p.source==='delivery'||!p.doc)continue;if(p.thumbnail&&p.thumbnailRevision===p.revision)continue;try{if(!p.doc){const latest=await B.library.get(p.id);if(!latest?.doc)throw Error('工程内容暂不可用');p.doc=latest.doc}const thumbnail=await ProjectThumbnail.render(p,controller.signal);if(controller.signal.aborted)return;await B.library.cacheThumbnail(p.id,p.revision,thumbnail);p.thumbnail=thumbnail;p.thumbnailRevision=p.revision;preview(p,cards.get(p.id))}catch(e){if(controller.signal.aborted)return;p.previewFailed=true;preview(p,cards.get(p.id))}}})();
  for(const key of ['copy','rename','download'])d.querySelector('#studio-project-'+key).disabled=!currentInScope();
  for(const action of ['copy','rename']){
   d.querySelector('#studio-project-'+action).onclick=()=>{const doc=a.get();if(doc)editProject({id:doc._projectId},action)};
  }
 }
 function history(){const h=a.history(),d=modal('操作历史','<div class="studio-history-list"></div>'),list=d.querySelector('.studio-history-list');
  {
   const tools=document.createElement('div');tools.className='history-baseline-actions';
   for(const original of [resetButton,saveInitialButton].filter(Boolean)){
    const button=document.createElement('button');button.type='button';
    button.textContent=original.textContent;button.title=original.title;button.disabled=original.disabled;
    button.onclick=()=>{d.close();original.click()};tools.append(button);
   }
   list.before(tools);
  }
  h.docs.forEach((doc,i)=>{const b=document.createElement('button');b.className=i===h.index?'current':'';b.innerHTML=`<span>${i===h.index?'●':'○'}</span><div>${B.escape(doc._studioStep?.label||'打开工程')}<small>${doc._studioStep?.time?new Date(doc._studioStep.time).toLocaleTimeString():'初始状态'}${i===h.index?' · 当前':''}</small></div>`;b.onclick=async()=>{if(busy())return;d.close();select([]);await a.jump(i);sync()};list.append(b)})}
 async function align(action){if(selectedEntries().some(x=>x.locked)){a.status('请先解锁所选图层');return}const chosen=roots(),map=entries();if(chosen.length<2){a.status('请先选择至少两个图层');return}const items=chosen.map(id=>({id,b:{...map.get(id).bounds}})),total=B.bounds(items.map(x=>x.b));let targets=[];if(action==='distribute-x'||action==='distribute-y'){if(items.length<3){a.status('等距排列需要至少三个图层');return}const axis=action.endsWith('x')?'x':'y',size=axis==='x'?'width':'height';items.sort((x,y)=>x.b[axis]-y.b[axis]);const first=items[0].b[axis],last=items.at(-1).b[axis]+items.at(-1).b[size],gap=(last-first-items.reduce((s,x)=>s+x.b[size],0))/(items.length-1);let pos=first;for(const item of items){targets.push({...item,to:{...item.b,[axis]:pos}});pos+=item.b[size]+gap}}else for(const item of items){const t={...item.b};if(action==='align-left')t.x=total.x;if(action==='align-center')t.x=total.x+(total.width-t.width)/2;if(action==='align-right')t.x=total.x+total.width-t.width;if(action==='align-top')t.y=total.y;if(action==='align-middle')t.y=total.y+(total.height-t.height)/2;if(action==='align-bottom')t.y=total.y+total.height-t.height;targets.push({...item,to:t})}const before=B.clone(a.get());await commit('对齐 / 等距排列',()=>targets.forEach(t=>a.preview([t.id],before,t.b,t.to)))}
 async function run(action){try{if(imageEditing)return;if(action==='projects')return await projects();if(action==='history')return history();if(busy()||!a.get())return;if(action==='select-all-layers'){select(window.ShijieStudio.panelIds(entries()));return}if(action==='invert-layers'){select(window.ShijieStudio.panelIds(entries()).filter(id=>!ids.has(id)));return}if(action==='deselect-layers'){select([]);return}if(action==='paste'){if(!clipboard){a.status('请先复制图层');return}return await commit('粘贴图层',()=>select(a.paste(B.clone(clipboard))))}if(!ids.size)return;if(action==='copy'){clipboard=a.copy(roots());a.status('已复制 '+ids.size+' 个图层');return}if(action==='export')return await exportSelection();if(action==='align-menu'){const r=bar.querySelector('[data-action=align-menu]').getBoundingClientRect();menuAt(r.left,r.bottom+5,[['align-left','左对齐'],['align-center','水平居中'],['align-right','右对齐'],['align-top','顶端对齐'],['align-middle','垂直居中'],['align-bottom','底端对齐'],['distribute-x','水平等间距'],['distribute-y','垂直等间距']]);return}if(action.startsWith('align-')||action.startsWith('distribute-'))return await align(action);if(action==='rename')return rename();if(action==='lock'||action==='hide'){const map=entries(),key=action==='lock'?'locked':'visible',current=[...ids],reference=current.find(id=>{const n=map.get(id)?.node;return n&&(key==='locked'?!n.locked:n.visible!==false&&(n.visible!==undefined||n.hidden!==true))})||current[0],changes=window.ShijieStudio.controlChanges(map,current,reference,key);return await commit(action==='lock'?'批量锁定 / 解锁':'批量隐藏 / 显示',()=>{for(const id of changes)a.mutate(action,[id])})}const chosen=roots();if(a.orderTarget&&['front','back','raise','lower'].includes(action)&&!a.orderTarget(action,chosen))return;if(!['lock','hide'].includes(action)&&selectedEntries().some(x=>x.locked)){a.status('所选包含锁定图层，请先解锁');return}await commit({group:'分组',ungroup:'解除分组',duplicate:'复制图层',delete:'删除图层',front:'置于顶层',back:'置于底层',lock:'切换锁定',hide:'切换显示',raise:'上移一层',lower:'下移一层'}[action]||action,()=>{const next=a.mutate(action,chosen);if(next)select(next)});}catch(e){a.status(e.message)}}
 bar.addEventListener('click',e=>{const action=e.target.closest('[data-action]')?.dataset.action;if(action)run(action)});const snapInput=bar.querySelector('#studio-snap'),snapControl=document.createElement('button');snapControl.type='button';snapControl.id='studio-snap-toggle';snapControl.className='toolbar-snap workspace-icon-button';snapControl.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 3v9a7 7 0 0 0 14 0V3h-5v9a2 2 0 0 1-4 0V3zM5 7h5m4 0h5"/></svg><span>吸附</span>';snapInput.closest('label').remove();try{snapEnabled=localStorage.getItem('shijie.snap-enabled')!=='false'}catch{}function syncSnap(){snapControl.setAttribute('aria-pressed',String(snapEnabled));snapControl.title=(snapEnabled?'吸附已开启，点击关闭':'吸附已关闭，点击开启')+'；Alt 临时关闭'}syncSnap();snapControl.onclick=()=>{snapEnabled=!snapEnabled;if(!snapEnabled)clearGuides();syncSnap();try{localStorage.setItem('shijie.snap-enabled',String(snapEnabled))}catch{}};const hand=document.querySelector('[data-tool="hand"],#hand-tool');if(hand)hand.after(snapControl);
 for(const [key,action] of Object.entries(a.buttons||{})){const b=document.getElementById(key);b?.addEventListener('click',e=>{if(ids.size){e.preventDefault();e.stopImmediatePropagation();run(action)}},true)}
 document.addEventListener('keydown',e=>{if(document.querySelector('.app-header.workflow-active'))return;if(window.ShijieStudio.nativeTextTarget(e.target,window.getSelection?.()))return;if(e.target.closest('.web-live-preview'))return;if(e.target.closest('[role=separator]'))return;if(e.target.closest('#original-annotations,#original-annotation-overlay,#canvas-comparison-root,#interaction-project'))return;if(imageEditing){if(!e.target.closest('input,textarea,select,[contenteditable=true],button,summary,a[href],[role=button]')&&e.key!=='Tab'&&e.code!=='Space'){e.stopImmediatePropagation();e.preventDefault()}return}if(document.querySelector('dialog[open]')||(e.target.closest('input,textarea,select')||e.target.isContentEditable))return;const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();let action;if(e.key==='Escape'){setRegionMode(false);closeMenu();if(gesture)endGesture(true);else select([]);return}if(busy())return;if(mod&&e.altKey&&k==='a'){e.preventDefault();e.stopImmediatePropagation();select(window.ShijieStudio.panelIds(entries()));return}if(mod&&k==='g')action=e.shiftKey?'ungroup':'group';else if(mod&&k==='c')action='copy';else if(mod&&!e.altKey&&k==='j')action='duplicate';else if(e.key==='Delete'||e.key==='Backspace')action='delete';if(action&&ids.size){e.preventDefault();e.stopImmediatePropagation();run(action)}else if(e.key.startsWith('Arrow')&&ids.size){e.preventDefault();e.stopImmediatePropagation();if(selectedEntries().some(x=>x.locked))return;const b=box(),step=e.shiftKey?10:1,target={...b,x:b.x+(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0),y:b.y+(e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0)},before=B.clone(a.get());commit('键盘移动',()=>a.preview(roots(),before,b,target))}},true);
 document.addEventListener('paste',e=>{if(e.target.closest('#free-assistant'))return;if(e.target.closest('#original-annotation-overlay')){e.preventDefault();e.stopImmediatePropagation();return}if(imageEditing&&!e.target.closest('input,textarea,[contenteditable=true]')){e.preventDefault();e.stopImmediatePropagation();return}if(e.target.closest('input,textarea,[contenteditable=true]')||[...(e.clipboardData?.files||[])].some(f=>f.type.startsWith('image/'))||document.querySelector('dialog[open]'))return;if(clipboard){e.preventDefault();e.stopImmediatePropagation();run('paste')}},true);
 window.addEventListener('resize',overlay);document.addEventListener('scroll',overlay,true);new ResizeObserver(overlay).observe(viewport);
 function setImageEditing(value){imageEditing=!!value;setRegionMode(false);closeMenu();for(const el of document.querySelectorAll('.app-header,.layer-bottom,#layer-list,.studio-bar,.document-actions,.history-tools'))el.inert=imageEditing;if(imageEditing&&a.kind==='image'&&typeof setTool==='function')setTool('select');overlay()}
 const api={setImageEditing,isImageEditing:()=>imageEditing,sync,scheduleRecovery:save,confirmDiscard,setInitial,select,ids,roots,run,overlay,saveProject,saveCheckpoint,saveGenerated,isBusy:busy,flush:async(options={})=>{
  if(!options.leaving){save();return}
  if(!await confirmDiscard())throw Error('已保留当前工程');
  if(options.navigating){navigatingFrom=a.get();setTimeout(()=>{navigatingFrom=null},1500)}
 },adapter:a};
 const requested=new URLSearchParams(location.search).get('project');api.ready=restoreTabProject(requested);
 window.addEventListener('beforeunload',e=>{const doc=a.get();if(doc&&doc!==navigatingFrom&&(B.library.isDirty(doc)||(window.ShijieSplitReload?.current()&&!window.ShijieSplitReload.current().jobId))){e.preventDefault();e.returnValue=true}});
 if(B.library.canConnectDirectory&&!window.SHIJIE?.sharedCodex)window.addEventListener('keydown',async e=>{
  if(document.querySelector('.app-header.workflow-active'))return;
  const refresh=e.key==='F5'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='r');
  if(!refresh)return;
  const handoff=a.kind==='image'&&window.ShijieSplitReload?.current();
  if(handoff&&!handoff.jobId&&!handoff.resuming){
   e.preventDefault();e.stopImmediatePropagation();a.status('正在等待本机引擎返回任务编号，任务继续运行。');return;
  }
  if(handoff?.jobId&&handoff.projectId===a.get()?._projectId){
   e.preventDefault();e.stopImmediatePropagation();
   const owner=a.get();
   try{
    if(B.library.isDirty(owner)&&!await confirmDiscard())return;
    if(a.get()!==owner)return;
    if(handoff.kind!=='split'&&!B.library.isDirty(owner))await ShijieSplitReload.snapshot(handoff,owner);
    if(a.get()===owner&&ShijieSplitReload.current()===handoff){navigatingFrom=owner;location.reload()}
   }catch(error){a.status('刷新暂缓，任务继续运行：'+error.message)}
   return;
  }
  if(!B.library.isDirty(a.get()))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(await confirmDiscard()){navigatingFrom=a.get();location.reload()}
 },true);
 if(localAutomaticSave)setInterval(saveOnInterval,3*60*1000);
 sync(false);return api;
}};
