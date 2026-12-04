/* Shared workbench hierarchy; mode differences stay in the import controls. */
(()=>{
 const imageMode=!!document.getElementById('image-file'),header=document.querySelector('.app-header');if(!header)return;
 document.body.classList.add('unified-workbench');
 document.querySelector('.local-badge')?.setAttribute('hidden','');
 document.getElementById('demo')?.setAttribute('hidden','');
 const noSelection=document.getElementById('no-selection');
 if(noSelection){noSelection.querySelector('.section-title').textContent='未选择图层';noSelection.querySelector('.tip').textContent='';noSelection.querySelector('.tip').hidden=true;noSelection.querySelector('.stats').hidden=true;noSelection.querySelector('.shortcut-list')?.remove()}
 const relation=document.querySelector('.relation-settings');if(relation)document.getElementById('design-panel').append(relation);
 const webOpen=document.querySelector('.header-actions .filebutton');webOpen?.classList.add('project-open');
 function viewSettings(){
  const target=document.getElementById('inspector-edit')||document.getElementById('design-panel'),settings=document.createElement('section');settings.className='inline-view-settings';settings.setAttribute('aria-label','背景设置');const title=document.createElement('h3');title.textContent=imageMode?'画布':'背景设置';settings.setAttribute('aria-label',title.textContent);settings.append(title,document.getElementById('background-settings'));target?.append(settings);

 }
 document.querySelector('[data-action=projects]').hidden=false;
 if(!imageMode){const parent=document.querySelector('.relation-settings');if(parent){const advanced=document.createElement('details');advanced.className='parent-settings';advanced.innerHTML='<summary>分组行为</summary>';advanced.append(parent);document.getElementById('properties').append(advanced);const oldProps=props;props=function(){oldProps();advanced.hidden=!nodes.get(selected)?.node?.children?.length};advanced.hidden=true;}viewSettings();return;}

 const $=id=>document.getElementById(id);
 const intake=document.createElement('div');intake.className='image-intake';intake.hidden=true;intake.setAttribute('role','group');intake.setAttribute('aria-label','图片导入');
 intake.append($('upload'),$('codex-settings'));header.querySelector('.header-actions').before(intake);
 const summary=$('recognition-summary');const splitDetails=document.createElement('dialog');splitDetails.className='studio-dialog studio-small-dialog split-status-dialog';splitDetails.innerHTML='<header><strong>复核详情</strong><form method="dialog"><button aria-label="关闭">×</button></form></header><section class="review-details-content"></section>';splitDetails.querySelector('section').append(summary);document.body.append(splitDetails);const reviewButton=document.createElement('button');reviewButton.id='review-info';reviewButton.textContent='复核详情';reviewButton.hidden=true;reviewButton.onclick=()=>window.ShijieInlinePanels.open(splitDetails);document.querySelector('.document-bar>div:first-child').append(reviewButton);
 $('cancel').textContent='取消';$('image-job').querySelector('div').append($('cancel'));
 document.querySelector('.import-formats')?.remove();
 const source=document.createElement('div');source.className='source-info';source.innerHTML='<strong id="image-source-title">尚未导入图片</strong><span id="image-source-size">PNG / JPG / WebP</span>';document.querySelector('.panel-title').after(source);
 const title=document.querySelector('.layers .section-title');title.hidden=true;
 const bottom=document.createElement('div');bottom.className='layer-bottom';const box=document.createElement('button');box.id='add-box';box.textContent='＋ 矩形';box.onclick=()=>{if(!scene||busy)return;checkpoint('添加矩形');const n={id:uid(),name:'矩形',type:'rect',x:Math.max(0,(scene.width-220)/2),y:Math.max(0,(scene.height-120)/2),width:Math.min(220,scene.width),height:Math.min(120,scene.height),radius:8,fill:'#ad9aff',provenance:'manual'};scene.nodes.push(n);selected=n.id;refresh();changed();window.studio?.select([n.id],true)};
 const clear=document.createElement('button');clear.id='clear-image';clear.textContent='关闭工程';clear.title='关闭当前工程，已保存工程保留';clear.onclick=async()=>{if(!scene||busy)return;const owned=scene,ownerTask=task,snapshot=JSON.stringify(owned);clear.disabled=true;try{await window.studio.flush({leaving:true});if(scene!==owned||task!==ownerTask)return;if(JSON.stringify(scene)!==snapshot){status('工程已有新修改，未清空。');return}await window.studio.adapter.closeProject();if(scene)return;window.studio.setInitial(null);$('layer-count').textContent='0';$('image-source-title').textContent='尚未导入图片';$('image-source-size').textContent='PNG / JPG / WebP';for(const key of ['text','vector','raster'])$('stat-'+key).textContent='—';window.studio.sync(false)}catch(e){status('关闭工程未完成：'+e.message+'。当前工程保留。')}finally{clear.disabled=!scene||busy}};
 box.disabled=clear.disabled=!scene||busy;bottom.append($('add-text'),box);bottom.hidden=true;document.querySelector('.layers').append(bottom);$('save-project').after(clear);
 const propertyHead=document.createElement('div');propertyHead.className='property-heading';propertyHead.innerHTML='<span>图层</span>';$('properties').prepend(propertyHead);
 const positionGrid=$('properties').querySelector('.grid');positionGrid.after($('text-label'));$('text').rows=4;
 const order=document.querySelector('.layer-actions');order.classList.add('order-buttons');$('properties').append(order);$('up').textContent='上移一层';$('down').textContent='下移一层';
 const secondOrder=document.createElement('div');secondOrder.className='order-buttons';const duplicate=document.createElement('button');duplicate.textContent='复制';duplicate.onclick=()=>window.studio.run('duplicate');secondOrder.append(duplicate,$('delete'));order.after(secondOrder);
 function syncLayerActions(){
  const studio=window.studio,ids=studio?.roots()||[],n=node();
  const imageSelected=n?.type==='image',entries=ids.length?studio.adapter.entries():null;
  const locked=ids.some(id=>entries.get(id)?.locked);
  $('properties').classList.toggle('image-layer-selected',imageSelected);
  duplicate.disabled=!n||busy||locked;
  for(const [id,action,verb] of [['up','raise','上移'],['down','lower','下移']]){
   const target=studio?.adapter.orderTarget(action,ids),button=$(id);
   button.hidden=!target;button.disabled=!target||busy||locked;
   button.textContent=target?.group?verb+'分组':verb+'一层';
   button.title=target?.group?'连同所在分组'+verb:button.textContent;
  }
  order.hidden=$('up').hidden&&$('down').hidden;
 }
 const originalUpdateButtons=updateButtons;
 updateButtons=function(){originalUpdateButtons();syncLayerActions()};
 const originalStudioSync=window.studio.sync;
 window.studio.sync=function(...args){const result=originalStudioSync.apply(this,args);syncLayerActions();syncViewModes();return result};
 const strokeDetails=document.createElement('details');strokeDetails.className='text-stroke-details';strokeDetails.innerHTML='<summary>文字描边</summary>';strokeDetails.append($('stroke-props'));secondOrder.after(strokeDetails);
 const refineControls=document.querySelector('.selected-refine-controls');if(refineControls)$('properties').after(refineControls);
 const originalProps=props;props=function(){originalProps();const n=node();propertyHead.querySelector('span').textContent=n?.type==='text'?'文字图层':n?.type==='image'?'图片图层':'形状图层';strokeDetails.hidden=n?.type!=='text';};
 const tools=document.querySelector('.toolbar .tools'),extras=[...tools.querySelectorAll('[data-tool]')].filter(b=>!['select','hand'].includes(b.dataset.tool));
 const more=document.createElement('details');more.className='image-tools-menu';more.innerHTML='<summary>工具 ▾</summary><div></div>';more.querySelector('div').append(...extras);extras.forEach(b=>b.addEventListener('click',()=>more.open=false));tools.append(more);const traceSettings=$('trace-colors').closest('details');traceSettings.querySelector('.tip')?.remove();more.querySelector('div').append(traceSettings);
 const zoom=$('zoom');zoom.hidden=true;const widthOption=new Option('适宽','width');zoom.add(widthOption);
 const view=$('view'),viewModes=document.createElement('div');
 viewModes.className='image-view-modes';viewModes.setAttribute('role','group');viewModes.setAttribute('aria-label','查看方式');
 view.hidden=true;
 for(const option of view.options){
  const button=document.createElement('button');button.type='button';button.dataset.mode=option.value;
  button.textContent={design:'结果',source:'原图',overlay:'叠加 50%'}[option.value];
  button.onclick=async()=>{
   if(document.body.classList.contains('original-mark-active')&&option.value!=='source')window.ShijieOriginalAnnotations?.close();
   if(option.value==='design'&&scene){
    const refs=scene.nodes.filter(n=>n.type==='image'&&n.visible!==false&&
     (n.provenance==='source-reference'||(!n._generationTask&&!n.assetKind&&(n.locked||n.name==='导入原图')&&[scene.source,scene.originalSource,scene.comparisonSource].includes(n.src))));
    if(refs.length){
     if(window.studio.isBusy()){status('任务完成后可切换至拆分结果');return}
     try{await window.studio.adapter.commit(()=>{for(const n of refs){n.visible=false;n.hidden=true}},'隐藏参考原图')}
     catch(e){status(e.message);return}
    }
   }
   view.value=option.value;view.dispatchEvent(new Event('change'));
  };
  viewModes.append(button);
 }
 function syncViewModes(){
  const marking=document.body.classList.contains('original-mark-active');
  for(const button of viewModes.children){
   const option=view.querySelector('option[value="'+button.dataset.mode+'"]');
   button.disabled=!scene||option.disabled||(view.disabled&&!marking)||(marking&&window.studio?.isBusy());
   button.setAttribute('aria-pressed',String(view.value===option.value));
  }
 }
 view.addEventListener('change',syncViewModes);
 new MutationObserver(syncViewModes).observe(view,{attributes:true,subtree:true,attributeFilter:['disabled']});
 document.querySelector('.view-tools').replaceChildren(view,viewModes,$('fit'),zoom);
 syncViewModes();
 $('viewport').setAttribute('tabindex','0');$('viewport').setAttribute('aria-label','设计画布');
 const inline=$('image-inline-text');let editing=null;
 function closeInline(apply=true){if(!editing)return;const previous=editing;editing=null;inline.hidden=true;const n=scene?.nodes.find(n=>n.id===previous.id);if(apply&&n&&inline.value!==previous.value){checkpoint('编辑文字');n.text=inline.value;n.name=n.text;refresh();changed()}}
 $('viewport').addEventListener('dblclick',e=>{if(busy||tool!=='select')return;const id=e.target.closest('[data-id]')?.dataset.id,n=scene?.nodes.find(n=>n.id===id);if(!n||n.type!=='text'||n.locked)return;closeInline();window.studio.select([id]);editing={id,value:n.text};inline.value=n.text;inline.hidden=false;Object.assign(inline.style,{left:imageOrigin.x+n.x*scale+'px',top:imageOrigin.y+n.y*scale+'px',width:Math.max(100,n.width*scale)+'px',height:Math.max(42,n.height*scale+8)+'px',fontFamily:n.fontFamily||'Microsoft YaHei',fontSize:Math.max(10,n.fontSize*scale)+'px',fontWeight:n.fontWeight||400,fontStyle:n.fontStyle||'normal'});inline.focus();inline.select()});
 inline.onblur=()=>closeInline();inline.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();closeInline(false)}if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();closeInline()}};
 $('reset-initial').addEventListener('pointerdown',()=>closeInline(false));
 const originalRefresh=refresh;refresh=function(){originalRefresh();$('recognize').hidden=!!scene?._generationStages||!splitIncomplete();reviewButton.hidden=!scene?.recognition;if(scene){$('image-source-title').textContent=scene.title||'图片工程';$('image-source-size').textContent=scene.width+' × '+scene.height+' px';$('stat-text').textContent=scene.nodes.filter(n=>n.type==='text').length;$('stat-vector').textContent=scene.nodes.filter(n=>['rect','ellipse','path'].includes(n.type)).length;$('stat-raster').textContent=scene.nodes.filter(n=>n.type==='image').length}box.disabled=clear.disabled=!scene||busy};
 viewSettings();if(scene)refresh();
})();

/* Web editor shares the compact image workspace shell. */
(()=>{
 if(window.studio?.adapter.kind!=='web')return;
 const byId=id=>document.getElementById(id),studio=window.studio;
 document.body.classList.add('web-workbench');
 byId('empty').querySelector('h1').textContent='从浏览器抓取网页';byId('empty').querySelector('small').textContent='在顶部粘贴网页链接，点击「抓取」';
 const bar=document.querySelector('.studio-bar'),history=document.querySelector('[data-action=history]');
 if(history)document.querySelector('.history-tools').append(history);
 if(bar)bar.hidden=true;
 document.querySelector('.doc-tag')?.remove();
 byId('actual').textContent='原尺寸';
 byId('clear').textContent='关闭工程';byId('clear').title='关闭当前工程，已保存工程保留';
 const close=byId('clear').onclick;
 byId('clear').onclick=async()=>{if(!current||busy)return;const owned=current;try{await studio.flush({leaving:true});if(current!==owned||busy)return;await close();studio.setInitial(null);studio.sync(false);status('已关闭工程，已保存工程保留')}catch(e){status('关闭工程未完成：'+e.message)}};
 const help=document.createElement('p');help.className='workspace-inspector-help';help.textContent='在顶部粘贴网址并抓取，或打开已保存工程。选择图层后可编辑文字、位置和样式。';byId('no-selection').append(help);
 const view=document.querySelector('.view-tools'),fit=document.createElement('button');fit.id='fit-selected';fit.textContent='适应所选';fit.title='缩放查看所选图层，不修改设计尺寸';byId('fit-width').after(fit);
 fit.onclick=()=>{if(!current||studio.isBusy())return;const entries=studio.adapter.entries(),box=StudioBase.bounds(studio.roots().map(id=>entries.get(id)).filter(e=>e&&e.visible).map(e=>e.bounds));if(!box)return;const v=byId('preview');zoomMode='custom';scale=Math.min(8,Math.max(.002,Math.min((v.clientWidth-64)/Math.max(1,box.width),(v.clientHeight-64)/Math.max(1,box.height))));applyZoom();v.scrollLeft=origin.x+(box.x+box.width/2)*scale-v.clientWidth/2;v.scrollTop=origin.y+(box.y+box.height/2)*scale-v.clientHeight/2;studio.overlay();status('已适应所选图层；设计尺寸保持')};
 const toggle=document.createElement('button');toggle.id='inspector-toggle';toggle.textContent='设计栏';toggle.setAttribute('aria-controls','design-panel');view.append(toggle);
 toggle.onclick=()=>{document.body.classList.toggle('inspector-collapsed');sync();applyZoom(undefined,true)};
 function sync(){fit.disabled=!current||studio.isBusy()||!studio.ids.size;toggle.setAttribute('aria-expanded',String(!document.body.classList.contains('inspector-collapsed')))}
 const previous=studio.sync;studio.sync=function(...args){const result=previous.apply(this,args);sync();return result};sync();
 const oldExport=window.syncWebUI;
 window.syncWebUI=function(...args){const result=oldExport.apply(this,args),format=byId('output-format').value;const hints={png:'PNG 为合并图片，文字和图层不可单独编辑。',svg:'SVG 保留可支持的文字与矢量；图片和复杂网页效果仍可能为位图。',psd:'PSD 为分层文件；网页复杂效果可能栅格化，请检查字体与层级。',figma:'导出插件数据，需要通过 AI拆图助手的 Figma 导入插件打开。'};byId('output-hint').textContent=hints[format]+(byId('output-range').value==='selected'?' 所选范围不包含画板底色。':'');return result};syncWebUI();
})();

/* One visible entry per action; the empty canvas owns first import/open. */
(()=>{
 const studio=window.studio;if(!studio)return;
 const emptyOpen=document.getElementById('import-empty');
 if(studio.adapter.kind==='web'&&emptyOpen)emptyOpen.onclick=()=>studio.run('projects');
 function syncEntryVisibility(){document.body.classList.toggle('workspace-has-document',!!studio.adapter.get())}
 const previous=studio.sync;studio.sync=function(...args){const result=previous.apply(this,args);syncEntryVisibility();return result};syncEntryVisibility();
})();

/* Both editing modes share the same empty-state structure and panel geometry. */
(()=>{
 const empty=document.getElementById('empty'),oldLogo=empty?.querySelector('.empty-logo');
 if(oldLogo){const art=document.createElement('div');art.className='empty-art';art.innerHTML='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="m4 15 5-5 4 4 3-3 4 4"/><circle cx="15" cy="7" r="1"/></svg>';oldLogo.replaceWith(art)}
 if(window.studio?.adapter.kind==='web'){const width=()=>{try{const saved=Number(localStorage.getItem('shijie.layer-panel-width'));if(saved)document.body.style.setProperty('--layer-panel-width',Math.round(Math.max(200,Math.min(420,innerWidth*.3,saved)))+'px')}catch{}};width();window.addEventListener('resize',width)}
})();

/* A single AI settings entry, shared by both editors. */
document.addEventListener('DOMContentLoaded',()=>{
 const header=document.querySelector('.header-actions');if(!header||!window.ShijieSmartSplit)return;
 document.getElementById('assistant-text-chip')?.remove();document.getElementById('assistant-image-chip')?.remove();
 const button=document.getElementById('assistant-model-settings')||document.createElement('button');button.id='assistant-model-settings';button.type='button';button.textContent='AI 设置';button.setAttribute('aria-haspopup','dialog');header.append(button);
 const controls=header.querySelector('.project-controls'),save=document.getElementById('save-project'),open=document.getElementById('open-project'),state=document.getElementById('save-state')||header.querySelector('.local-badge');
 if(controls){if(open)controls.append(open);if(save)controls.append(save);const closeProject=document.getElementById('clear-image');if(closeProject)controls.append(closeProject);if(state)controls.append(state);header.prepend(controls)}
 const panel=document.createElement('dialog');panel.className='codex-dialog shared-ai-settings';panel.setAttribute('aria-label','AI 设置');panel.innerHTML='<form method="dialog"><strong>AI 设置</strong><button aria-label="关闭AI设置">×</button></form><section><h3>理解与分析</h3><label>模型来源<select data-provider><option value="codex">Codex 订阅</option><option value="tygpt">TYGPT</option></select></label><label>分析模型<select data-model></select></label><label data-text-key-label hidden>TYGPT Key<span class="assistant-key-row"><input data-text-key type="password" aria-label="TYGPT Key" autocomplete="new-password" placeholder="已有配置无需重复填写；更新时输入新 Key"><button type="button" data-text-key-reveal aria-pressed="false">显示</button></span></label><div class="ai-connection-actions"><button type="button" data-key-save hidden>保存并检查</button><button type="button" data-check>检查已有连接</button><button type="button" data-login>登录 Codex</button><button type="button" data-login-cancel hidden>取消本次登录</button><a data-login-link target="_blank" rel="noopener noreferrer">打开登录页</a></div><p data-text-status role="status"></p></section><section><h3>图片生成与补全</h3><label>图片来源<select data-image-provider><option value="codex">Codex · 内置生图</option><option value="tygpt">TYGPT · Sunburst</option><option value="aimake">亿创</option></select></label><label data-image-model-label hidden>生图模型<select data-image-model><option value="">正在读取可用模型…</option></select></label><label data-image-key-label hidden>本人亿创 Key<input data-image-key type="password" autocomplete="new-password" placeholder="留空保留现有连接"></label><button type="button" data-image-refresh>刷新模型</button><p data-image-status></p></section><footer><span data-result role="status"></span><button type="button" class="primary" data-apply>应用设置</button></footer>';document.body.append(panel);
 const q=s=>panel.querySelector(s),provider=q('[data-provider]'),model=q('[data-model]'),image=q('[data-image-provider]');let revision=0;
 let operationBusy=false,checking=false,modelReady=false,readyProvider=null;
 function imageModels(value){const select=q('[data-image-model]'),chosen=value.model||select.value;const items=value.models||[];select.replaceChildren(...(items.length?items.map(m=>new Option((m.name||m.id)+(m.reference===false?' · 仅文生图':''),m.id)):[new Option('填写亿创 Key 后自动读取可用模型','')]));if([...select.options].some(o=>o.value===chosen))select.value=chosen;}
 const safeError=(error,...secrets)=>secrets.filter(Boolean).reduce((message,key)=>message.split(key).join('[已隐藏]'),String(error.message||'连接不可用'));
 function connectionControls(){for(const selector of ['[data-provider]','[data-text-key]','[data-text-key-reveal]','[data-key-save]','[data-login]','[data-image-provider]','[data-image-model]','[data-image-key]'])q(selector).disabled=operationBusy;q('[data-model]').disabled=operationBusy||checking||!modelReady;q('[data-check]').disabled=operationBusy||checking;q('[data-apply]').disabled=operationBusy;q('[data-image-refresh]').disabled=operationBusy;q('[data-login-cancel]').disabled=operationBusy;q('[data-image-refresh]').hidden=image.value!=='aimake'}
 const visibility=()=>{q('[data-text-key-label]').hidden=provider.value!=='tygpt';q('[data-key-save]').hidden=provider.value!=='tygpt';q('[data-login]').hidden=provider.value!=='codex';q('[data-image-key-label]').hidden=image.value!=='aimake';q('[data-image-model-label]').hidden=image.value!=='aimake';q('[data-login-link]').hidden=provider.value!=='codex'||!q('[data-login-link]').href;q('[data-login-cancel]').hidden=provider.value!=='codex'||!loginPending;q('[data-image-refresh]').hidden=image.value!=='aimake'};
 async function models(redact=''){
  const rev=++revision,source=provider.value;checking=true;modelReady=false;readyProvider=null;connectionControls();q('[data-text-status]').textContent='正在检查连接…';
  try{const value=await ShijieSmartSplit.assistantModels(source);if(rev!==revision||source!==provider.value)return;
   let pref=null;try{pref=JSON.parse(localStorage.getItem('shijie.assistant.text-model')||'null');if(pref?.provider==='taishi')pref={...pref,provider:'tygpt'}}catch{}
   model.replaceChildren(...(value.models||[]).map(m=>new Option(m.name||m.id,m.id)));const chosen=pref?.provider===source?pref.model:value.model;if([...model.options].some(o=>o.value===chosen))model.value=chosen;
   modelReady=!!value.ready&&!!model.options.length;readyProvider=modelReady?source:null;q('[data-text-status]').textContent=modelReady?(source==='tygpt'?'TYGPT 连接成功，模型已就绪':'Codex 已连接'):(source==='tygpt'?(value.configured?'TYGPT 已配置，但连接检查未通过；请检查网络与 Key 权限':'尚未配置 TYGPT，请填写 Key 后保存并检查'):(value.loginPending?'正在等待官方登录授权':value.loginResult?.success===false?'本次登录未成功，请重新登录':'Codex 尚未登录，请点击登录 Codex'));return value;
  }catch(error){if(rev===revision)q('[data-text-status]').textContent='连接检查失败：'+safeError(error,redact)}finally{if(rev===revision){checking=false;connectionControls()}}
 }
 provider.onchange=()=>{visibility();void models()};image.onchange=()=>{visibility();q('[data-image-status]').textContent=image.value==='aimake'?'亿创 · '+(q('[data-image-model]').selectedOptions[0]?.textContent||'请选择模型')+'；点击应用设置验证并保存':image.value==='tygpt'?'TYGPT · Sunburst；点击应用设置保存':'Codex · 内置生图；点击应用设置保存'};q('[data-check]').onclick=()=>{if(!operationBusy)return loginPending?checkLocalLogin(revision):models()};
 let savingKey=false;
 const textKey=q('[data-text-key]'),reveal=q('[data-text-key-reveal]');
 reveal.onclick=()=>{const shown=textKey.type==='password';textKey.type=shown?'text':'password';reveal.textContent=shown?'隐藏':'显示';reveal.setAttribute('aria-pressed',String(shown))};
 q('[data-key-save]').onclick=async()=>{
  if(operationBusy||savingKey||provider.value!=='tygpt')return;const secret=textKey.value.trim();if(!secret){q('[data-text-status]').textContent='请先填写 TYGPT Key';return}
  operationBusy=savingKey=true;connectionControls();q('[data-text-status]').textContent='正在保存并检查 TYGPT 连接…';let saved=false;
  try{try{await ShijieSmartSplit.assistantKey(secret);saved=true}finally{textKey.value=''}const value=await models(secret);if(!value?.ready||!modelReady)q('[data-text-status]').textContent='TYGPT Key 已保存；连接检查未通过，请检查网络与权限后重试检查，无需重复保存 Key';}
  catch(error){q('[data-text-status]').textContent=(saved?'TYGPT Key 已保存；检查失败：':'TYGPT Key 保存失败：')+safeError(error,secret)}
  finally{textKey.value='';operationBusy=savingKey=false;connectionControls()}
 };
 let loginTimer=null,loginPending=false;
 const cancelLogin=q('[data-login-cancel]');
 cancelLogin.onclick=async()=>{if(operationBusy)return;++revision;clearTimeout(loginTimer);operationBusy=true;connectionControls();try{await ShijieSmartSplit.cancelLogin();loginPending=false;cancelLogin.hidden=true;q('[data-login-link]').hidden=true;q('[data-login-link]').removeAttribute('href');await models();q('[data-text-status]').textContent+='；本次登录已取消'}catch(error){q('[data-text-status]').textContent=safeError(error)}finally{operationBusy=false;connectionControls()}};
 async function checkLocalLogin(rev){
  if(rev!==revision||provider.value!=='codex')return;
  try{const state=await ShijieSmartSplit.account();if(rev!==revision)return;
   if(state.loginResult?.success===false){q('[data-text-status]').textContent='本次登录未成功，请重新点击登录 Codex；原有连接保留';return}
   if(state.ready&&!state.loginPending){loginPending=false;cancelLogin.hidden=true;await models();return}
   loginTimer=setTimeout(()=>checkLocalLogin(rev),3000);
  }catch(error){if(rev===revision){q('[data-text-status]').textContent='登录状态检查失败：'+safeError(error);loginTimer=setTimeout(()=>checkLocalLogin(rev),5000)}}
 }
 q('[data-login]').onclick=async()=>{
  if(operationBusy)return;const rev=++revision;checking=false;modelReady=false;readyProvider=null;operationBusy=true;connectionControls();clearTimeout(loginTimer);
  let popup=null;try{popup=window.open('about:blank','_blank');if(popup)popup.opener=null}catch{}
  q('[data-text-status]').textContent='正在准备登录…';
  try{const result=await ShijieSmartSplit.login();if(rev!==revision){popup?.close();return}if(result.ok===false)throw Error(result.error||'登录未成功');
   const url=new URL(result.url);if(url.protocol!=='https:'||url.hostname!=='auth.openai.com')throw Error('登录地址无效');
   q('[data-login-link]').href=url.href;q('[data-login-link]').hidden=false;loginPending=true;cancelLogin.hidden=false;
   if(popup&&!popup.closed){popup.location.replace(url.href);q('[data-text-status]').textContent='登录页已打开，完成授权后将自动检查连接';}
   else q('[data-text-status]').textContent='浏览器未打开新页，请点击“打开登录页”完成授权';
   loginTimer=setTimeout(()=>checkLocalLogin(rev),3000);
  }catch(error){popup?.close();if(rev===revision)q('[data-text-status]').textContent='登录未完成：'+safeError(error)}
  finally{operationBusy=false;connectionControls()}
 };
 panel.addEventListener('close',()=>clearTimeout(loginTimer));

 button.onclick=async()=>{
  if(operationBusy||window.studio?.isBusy()||window.ShijieFreeAssistant?.isBusy?.())return;q('[data-result]').textContent='';textKey.type='password';reveal.textContent='显示';reveal.setAttribute('aria-pressed','false');textKey.value=q('[data-image-key]').value='';
  try{const pref=JSON.parse(localStorage.getItem('shijie.assistant.text-model')||'null');provider.value=['taishi','tygpt'].includes(pref?.provider)?'tygpt':'codex'}catch{provider.value='codex'}
  visibility();
  if(document.body.classList.contains('interaction-mode')){
   document.body.append(panel);panel.classList.remove('inline-inspector-dialog');panel.setAttribute('closedby','any');
   q('[aria-label="关闭AI设置"]').textContent='关闭';panel.showModal();
  }else window.ShijieInlinePanels.open(panel);
  operationBusy=true;connectionControls();void models();const openedRevision=revision;q('[data-image-status]').textContent='正在读取已有图片连接…';
  try{const value=await ShijieSmartSplit.imageProvider();if(openedRevision!==revision)return;image.value=value.provider;imageModels(value);visibility();q('[data-image-status]').textContent=value.provider==='tygpt'?'使用本机 TYGPT 连接 · Sunburst':value.provider==='codex'?'使用当前电脑的 Codex 账号':value.configured?'亿创 · '+q('[data-image-model]').value+' 已配置'+(value.catalogIncomplete?'；部分模型目录暂未读全，可点击刷新模型重试':''):'请填写本人亿创 Key；填写后自动读取可用模型'}catch(error){if(openedRevision===revision)q('[data-image-status]').textContent='图片连接读取失败：'+safeError(error)}finally{operationBusy=false;connectionControls()}
 };
 q('[data-image-refresh]').onclick=async()=>{
  if(operationBusy)return;const openedRevision=revision,secret=q('[data-image-key]').value.trim();operationBusy=true;connectionControls();q('[data-image-status]').textContent='正在读取亿创生图模型，不提交生成…';
  try{const value=await ShijieSmartSplit.imageCatalog(secret?{key:secret}:{});if(openedRevision!==revision)return;imageModels(value);q('[data-image-status]').textContent='已读取 '+value.models.length+' 个生图模型'+(value.catalogIncomplete?'，部分模型参数暂未读到，可稍后刷新':'')+'；选择后点击应用设置保存'}
  catch(error){q('[data-image-status]').textContent='读取失败：'+safeError(error,secret)}
  finally{operationBusy=false;connectionControls()}
 };
 q('[data-image-key]').onchange=()=>{if(image.value==='aimake'&&q('[data-image-key]').value.trim()&&!operationBusy)void q('[data-image-refresh]').onclick()};
 q('[data-apply]').onclick=async e=>{
  if(operationBusy)return;
  const applyText=!checking&&modelReady&&readyProvider===provider.value&&!!model.value&&!q('[data-text-key]').value.trim();
  if(!applyText){q('[data-result]').textContent='文字模型尚未就绪或有未保存的 Key，请先连接文字模型后再整体应用。';return}
  const requested={provider:provider.value,model:model.value,image:image.value,imageModel:image.value==='aimake'?q('[data-image-model]').value:image.value==='tygpt'?'gpt-image-2.5-sunburst':'gpt-image-2',key:image.value==='aimake'?q('[data-image-key]').value.trim():''};
  operationBusy=true;connectionControls();let imageSaved=false,imageSubmitted=false,textSaved=false,textBackendSaved=false;q('[data-result]').textContent='正在验证并保存图片设置…';
  try{
   imageSubmitted=true;const savedImage=await ShijieSmartSplit.imageProvider({provider:requested.image,model:requested.imageModel,...(requested.key?{key:requested.key}:{})});
   if(savedImage.provider!==requested.image||savedImage.model!==requested.imageModel)throw Error('图片设置保存未确认，请重新检查');imageSaved=true;imageModels(savedImage);
   q('[data-image-status]').textContent='图片设置已保存：'+(requested.image==='tygpt'?'TYGPT · Sunburst':requested.image==='aimake'?'亿创 · '+requested.imageModel:'Codex 内置生图');window.dispatchEvent(new CustomEvent('shijie-image-provider-changed',{detail:savedImage}));
   if(!applyText){q('[data-result]').textContent='图片设置已保存；文字模型尚未就绪或有未保存的 Key，可单独连接后再应用';return}
   const check=await ShijieSmartSplit.assistantModels(requested.provider);if(!check.ready||!(check.models||[]).some(m=>m.id===requested.model)){modelReady=false;readyProvider=null;throw Error('文字模型连接检查未通过，请检查所选账号与模型')}
   const pref={provider:requested.provider,model:requested.model};if(pref.provider==='codex'){await ShijieSmartSplit.setModel(pref.model);textBackendSaved=true;}
   localStorage.setItem('shijie.assistant.text-model',JSON.stringify(pref));textSaved=true;window.dispatchEvent(new CustomEvent('shijie-ai-settings-changed',{detail:pref}));
   provider.value=requested.provider;model.value=requested.model;image.value=requested.image;q('[data-image-model]').value=requested.imageModel;visibility();q('[data-result]').textContent='文字模型与图片设置均已应用，之后的任务使用新设置';
  }catch(error){q('[data-result]').textContent=(imageSaved?'图片设置已保存；':'图片设置未保存或保存未确认；')+(textSaved?'文字模型已应用，但界面更新失败：':textBackendSaved?'Codex 模型已保存，但本页模型偏好未保存：':'文字模型未应用：')+safeError(error,requested.key,q('[data-image-key]').value.trim())}
  finally{if(imageSubmitted)q('[data-image-key]').value='';operationBusy=false;connectionControls()}
 };
 panel.addEventListener('close',()=>{q('[data-text-key]').value=q('[data-image-key]').value='';textKey.type='password';reveal.textContent='显示';reveal.setAttribute('aria-pressed','false');++revision;checking=false;modelReady=false;readyProvider=null;connectionControls()});
});

/* View commands remain direct buttons; their targets are different. */
document.addEventListener('DOMContentLoaded',()=>{
 const labels={fit:['适应画布','完整显示整个画布'], 'fit-width':['适应宽度','按工作区宽度缩放，长画布可上下滚动'], 'fit-selected':['适应所选','按选中图层的可见范围缩放'], actual:['100%','按原始像素比例显示']};
 for(const [id,[text,title]] of Object.entries(labels)){const button=document.getElementById(id);if(button){button.hidden=false;button.textContent=text;button.title=title+'；只调整显示，不改变设计尺寸'}}
});

document.addEventListener('DOMContentLoaded',()=>{
 const byId=id=>document.getElementById(id);
 if(!byId('assistant-model-settings'))return;
 const shortcuts=document.createElement('button'),guide=document.createElement('section');
 guide.id='split-shortcut-guide';guide.popover='auto';guide.setAttribute('aria-label','图片拆分快捷键');
 shortcuts.type='button';shortcuts.id='split-shortcuts';shortcuts.textContent='快捷键';
 shortcuts.popoverTargetElement=guide;
 byId('assistant-model-settings').before(shortcuts);document.body.append(guide);
 const heading=document.createElement('h3');heading.textContent='图片拆分快捷键';guide.append(heading);
 const imageGroups=[
  ['画布',[['V / H','选择 / 平移'],['空格 + 拖动','临时平移'],['Ctrl + 滚轮','以指针为中心缩放'],['方向键 / Shift + 方向键','移动 1 / 10 像素'],['Alt + 拖动','临时关闭吸附'],['Shift + 拖动缩放手柄','自由调整宽高'],['Shift + 旋转','按 15° 吸附'],['Esc','取消拖动或清除选择']]],
  ['图层',[['Ctrl + Z','撤销'],['Ctrl + Y / Ctrl + Shift + Z','重做'],['Ctrl + C / V','复制 / 粘贴图层'],['Ctrl + J','创建副本'],['Ctrl + G / Ctrl + Shift + G','分组 / 解组'],['Ctrl + Alt + A','选中全部图层'],['Delete / Backspace','删除所选'],['Ctrl + 单击图层名','增减选择'],['Shift + 单击图层名','连续选择'],['Shift + 单击画布对象','增减选择'],['Alt + 单击重叠对象','选择下方图层'],['Alt + 单击眼睛','独显 / 恢复显示']]],
  ['标注与文字',[['Delete / Backspace','删除选中笔迹'],['Esc','取消当前笔迹或退出文字编辑'],['Ctrl + Enter','确认画布上的文字'],['Enter / Esc','确认 / 取消标注改名'],['Enter','确认已修改的数值或图层名称'],['Enter / Backspace','局部替换时闭合多边形 / 撤回上一点']]],
  ['AI 助手与面板',[['Enter / Shift + Enter','发送消息 / 换行'],['Ctrl + V','粘贴参考图'],['← / →','聚焦分隔线时调整侧栏宽度'],['Esc','关闭设置或快捷键表']]]
 ];
 const webGroups=[
  ['画布',[['V / H','选择 / 平移'],['空格 + 拖动','临时平移'],['Ctrl + 滚轮','缩放画布'],['方向键 / Shift + 方向键','移动 1 / 10 像素'],['Alt + 拖动','临时关闭吸附']]],
  ['图层',[['Ctrl + Z','撤销'],['Ctrl + Y / Ctrl + Shift + Z','重做'],['Ctrl + C / V','复制 / 粘贴图层'],['Ctrl + D / Ctrl + J','创建副本'],['Ctrl + G / Ctrl + Shift + G','分组 / 解组'],['Ctrl + Alt + A','选中全部图层'],['Delete / Backspace','删除所选'],['Esc','取消操作或清除选择']]],
  ['文字与面板',[['Ctrl + Enter / Esc','确认 / 取消画布文字编辑'],['Esc','关闭设置或快捷键表']]]
 ];
 const interactionGroups=[
  ['交互预览',[['空格','运行 / 暂停 / 继续'],['Esc','退出运行或关闭关键帧']]],
  ['角色选择预览',[['1 / 2','切换玩家'],['方向键','移动头像选择'],['Enter','确认角色']]],
  ['交互助手与面板',[['Enter / Shift + Enter','发送需求 / 换行'],['Esc','收起音效设置或快捷键表']]]
 ];
 function renderGuide(){
  const interaction=document.body.classList.contains('interaction-mode'),web=!!byId('design-panel');
  const mode=interaction?'交互制作':web?'网页编辑':'图片拆分';
  heading.textContent=mode+'快捷键';guide.setAttribute('aria-label',heading.textContent);
  guide.replaceChildren(heading);
  const groups=interaction?interactionGroups:web?webGroups:imageGroups;
 for(const [name,rows] of groups){
  const section=document.createElement('section'),title=document.createElement('h4'),list=document.createElement('dl');
  title.textContent=name;section.append(title,list);guide.append(section);
  for(const [keys,action] of rows){const k=document.createElement('dt'),v=document.createElement('dd');k.textContent=keys;v.textContent=action;list.append(k,v)}
 }
 }
 guide.addEventListener('beforetoggle',e=>{if(e.newState==='open')renderGuide()});
 function placeGuide(){
  if(!guide.matches(':popover-open'))return;
  const r=shortcuts.getBoundingClientRect(),pad=8;
  guide.style.top=(r.bottom+6)+'px';guide.style.maxHeight=Math.max(96,innerHeight-r.bottom-14)+'px';
  guide.style.left=Math.max(pad,Math.min(innerWidth-guide.offsetWidth-pad,r.right-guide.offsetWidth))+'px';
 }
 guide.tabIndex=-1;
 guide.addEventListener('toggle',()=>{
  placeGuide();
  if(guide.matches(':popover-open'))guide.focus({preventScroll:true});
 });
 window.addEventListener('resize',placeGuide);
 window.addEventListener('keydown',e=>{
  if(!guide.matches(':popover-open'))return;
  if(e.key==='Escape'){e.preventDefault();guide.hidePopover();shortcuts.focus()}
  e.stopImmediatePropagation();
 },true);
});

/* Contextual panels for the image editor. All controls still edit the active project. */
document.addEventListener('DOMContentLoaded',()=>{
 const byId=id=>document.getElementById(id);
 const marks=byId('original-annotations'),edit=byId('inspector-edit');
 if(!marks||!edit)return;
 document.body.classList.add('split-canvas-layout');
 const aside=edit.closest('.properties'),exportTab=byId('tab-export'),designTab=byId('tab-edit');
 const exportPanel=byId('inspector-export'),settings=edit.querySelector('.inline-view-settings');
 byId('save-project').after(exportTab);
 const interactionExport=byId('interaction-export');if(interactionExport)exportTab.after(interactionExport);
 exportTab.setAttribute('aria-haspopup','dialog');
 const projectActions=document.querySelector('.header-actions');
 const header=document.querySelector('.app-header'),controls=projectActions.querySelector('.project-controls');
 const historyButton=document.querySelector('[data-action=history]');
 controls.append(exportTab,byId('open-project'),byId('save-project'),byId('clear-image'));
 projectActions.append(historyButton,byId('split-shortcuts'),byId('assistant-model-settings'));
 historyButton.textContent='历史';historyButton.classList.remove('workspace-icon-button');
 const saved=byId('studio-recovery-state');if(saved)controls.append(saved);
 const workflow=document.createElement('div');workflow.className='split-workflow';
 workflow.setAttribute('role','group');workflow.setAttribute('aria-label','画布操作');
 workflow.append(byId('original-annotations-toggle'),byId('repair-order'));
 const toolPanel=document.querySelector('main>.toolbar');toolPanel.classList.add('split-canvas-tools');
 byId('viewport').after(toolPanel);
 toolPanel.querySelector('.view-tools').before(byId('order-repair-note'));
 const viewport=byId('viewport'),navigation=document.createElement('div');
 navigation.className='split-header-navigation';header.prepend(navigation);
 const navItems=[header.querySelector('.brand'),header.querySelector('.workspace-switch'),byId('assistant-toggle')].filter(Boolean);
 toolPanel.append(workflow);
 function arrangeNavigation(){
  if(document.body.classList.contains('interaction-mode'))navigation.after(...navItems);
  else navigation.append(...navItems);
 }
 arrangeNavigation();
 let interactionMode=document.body.classList.contains('interaction-mode');
 new MutationObserver(()=>{const next=document.body.classList.contains('interaction-mode');if(next!==interactionMode){interactionMode=next;arrangeNavigation()}})
  .observe(document.body,{attributes:true,attributeFilter:['class']});
 new ResizeObserver(()=>toolPanel.classList.toggle('compact-progress',viewport.clientWidth<860)).observe(viewport);
 toolPanel.querySelector('.tools').append(document.querySelector('.document-actions'));
 exportTab.setAttribute('aria-expanded','false');
 new MutationObserver(()=>exportTab.setAttribute('aria-expanded',String(!exportPanel.hidden)))
  .observe(exportPanel,{attributes:true,attributeFilter:['hidden']});
 const background=settings.querySelector('#background-settings');
 byId('fit-selected').after(background);settings.remove();
 background.classList.add('view-background');
 const icons=[
  ['[data-tool=select]','选择','m5 3 14 9-7 1.5-3.1 6.8z'],
  ['[data-tool=hand]','平移','M8 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v5c0 4-2 7-6 7h-1c-2 0-3.5-1-5-3l-4-5a1.5 1.5 0 0 1 2-2z'],
  ['[data-tool=rotate]','旋转','M4 10a8 8 0 1 1 1 7M4 4v6h6'],
  ['#studio-snap-toggle','吸附','M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4zM5 8h4m6 0h4']
 ];
 for(const [selector,text,path] of icons){
  const button=toolPanel.querySelector(selector);
  if(button)button.innerHTML='<svg class="canvas-tool-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg><span>'+text+'</span>';
 }

 const dismiss=document.createElement('button');
 dismiss.type='button';dismiss.className='split-dismiss';dismiss.textContent='关闭';
 dismiss.setAttribute('aria-label','关闭设置');aside.prepend(dismiss);
 let opener=null;
 function dismissSettings(restoreFocus=true){
  const target=opener;opener=null;
  delete aside.dataset.styleTarget;designTab.click();if(restoreFocus)target?.focus();
 }
 dismiss.onclick=()=>dismissSettings();
 document.addEventListener('pointerdown',e=>{
  if(e.button!==0||!(e.target instanceof Element)||aside.contains(e.target)||e.target.closest('dialog[open],#split-shortcut-guide'))return;
  if(aside.classList.contains('has-inline-panel'))window.ShijieInlinePanels?.close();
  if((!exportPanel.hidden||aside.dataset.styleTarget)&&!exportTab.contains(e.target))dismissSettings(false);
 },true);
 exportTab.addEventListener('click',()=>{delete aside.dataset.styleTarget;opener=exportTab});
 designTab.addEventListener('click',()=>{delete aside.dataset.styleTarget});
 document.addEventListener('shijie-layer-style',()=>{
  if(!window.studio?.roots().length)return;
  if(!marks.hidden)window.ShijieOriginalAnnotations.close();
  designTab.click();aside.dataset.styleTarget=window.studio.roots()[0];
  const effects=byId('layer-style-effects');effects.open=true;
  opener=byId('viewport');dismiss.focus();
 });
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&(!exportPanel.hidden||aside.dataset.styleTarget)&&!document.querySelector('dialog[open]')){
   e.preventDefault();dismissSettings();
  }
 });
 // Keep the actual font controls and their undo/validation handlers.
 const toolbar=document.querySelector('.toolbar'),textTools=document.createElement('div');
 textTools.className='split-text-tools';textTools.hidden=true;toolbar.querySelector('.tools').after(textTools);
 const size=byId('fontSize').closest('label'),fill=byId('fill-label');
 const sizeHome=document.createComment('字号'),fillHome=document.createComment('填色');
 size.before(sizeHome);fill.before(fillHome);
 function syncSelection(){
  const ids=window.studio.roots(),n=window.studio.adapter.get()?.nodes?.find(item=>item.id===ids[0]);
  const text=ids.length===1&&n?.type==='text';
  if(text&&textTools.hidden)textTools.append(size,fill);
  if(!text&&!textTools.hidden){sizeHome.after(size);fillHome.after(fill)}
  textTools.hidden=!text;
  if(aside.dataset.styleTarget&&(ids.length!==1||ids[0]!==aside.dataset.styleTarget))delete aside.dataset.styleTarget;
  if(!window.studio.adapter.get()&&!exportPanel.hidden)designTab.click();
 }
 const previousSync=window.studio.sync;
 window.studio.sync=function(...args){const result=previousSync.apply(this,args);syncSelection();return result};
 syncSelection();
});

document.addEventListener('DOMContentLoaded',()=>{
 const byId=id=>document.getElementById(id),design=byId('design-panel');
 if(!design)return;
 const trigger=byId('tab-export'),panel=byId('export-panel'),save=byId('save-project');
 save.after(trigger,byId('clear'));
 trigger.setAttribute('aria-haspopup','dialog');
 panel.popover='auto';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','导出设置');
 const close=document.createElement('button');
 close.type='button';close.className='web-export-close';close.textContent='关闭';
 close.addEventListener('click',()=>panel.hidePopover());panel.prepend(close);
 const settings=design.querySelector('.inline-view-settings'),canvas=settings.querySelector('.canvas-background-settings');
 canvas.querySelector('summary').remove();canvas.replaceWith(...canvas.children);
 settings.querySelector('.workspace-background-settings').hidden=true;
 settings.querySelector('h3').textContent='背景';settings.setAttribute('aria-label','导出背景');
 panel.querySelector('.export-form').before(settings);
 const oldTab=tab;
 function placeExport(){
  if(!panel.matches(':popover-open'))return;
  const r=trigger.getBoundingClientRect();
  panel.style.top=(r.bottom+7)+'px';
  panel.style.left=Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,r.right-panel.offsetWidth))+'px';
  panel.style.maxHeight=Math.max(80,innerHeight-r.bottom-16)+'px';
 }
 document.body.append(panel);
 tab=function(name){
  oldTab(name);
  if(name==='export'){panel.showPopover();design.hidden=false;placeExport()}
  else if(panel.matches(':popover-open'))panel.hidePopover();
 };
 panel.addEventListener('toggle',()=>{if(!panel.matches(':popover-open')&&!panel.hidden)oldTab('design')});
 window.addEventListener('resize',placeExport);
 document.addEventListener('pointerdown',e=>{
  if(e.button===0&&document.querySelector('.inspector.has-inline-panel')&&!e.target.closest('.inline-panel-host,dialog'))window.ShijieInlinePanels.close();
 },true);
 const sync=window.syncWebUI;
 window.syncWebUI=function(...args){const result=sync.apply(this,args);trigger.disabled=save.disabled;return result};
 window.syncWebUI();
});
