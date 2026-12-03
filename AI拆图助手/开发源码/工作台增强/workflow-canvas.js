/* Independent project canvas. Node links refer to immutable source IDs. */
(()=>{
 const nav=document.querySelector('.workspace-switch');
 if(!nav)return;
 const entry=document.createElement('a');
 const canvasUrl=new URL(location.href);canvasUrl.searchParams.delete('interaction');canvasUrl.searchParams.delete('workspace');canvasUrl.hash='workflow';entry.href=canvasUrl.href;entry.textContent='▦  画布';entry.title='工作流画布';nav.append(entry);
 const dialog=document.createElement('section');
 dialog.style.cssText='position:fixed;inset:0;margin:0;padding:0;border:0;border-radius:0;width:auto;height:auto;max-width:none;max-height:none;overflow:hidden;z-index:100;color:#eee;background:#141620';
 dialog.hidden=true;dialog.setAttribute("aria-label","工作流画布");document.body.append(dialog);
 const root=document.createElement('div');root.style.height='100%';
 dialog.append(root);
 const ui=root.attachShadow({mode:'open'});
 ui.innerHTML=`<style>
 *{box-sizing:border-box}main{height:100%;display:flex;flex-direction:column;font:14px "Microsoft YaHei",sans-serif;color:#eee}header,footer{display:flex;align-items:center;gap:9px;padding:10px 16px;background:#20222d}header strong{margin-right:auto}button,select,input,textarea{font:inherit;background:#303240;color:#eee;border:1px solid #515261;border-radius:7px;padding:6px 10px}button{cursor:pointer}button:hover,article.selected{border-color:#ae91ff}.primary{background:#6748a1}#view{flex:1;position:relative;overflow:hidden;background-image:radial-gradient(#444756 1px,transparent 1px);background-size:20px 20px}#world{position:absolute;transform-origin:0 0}svg{position:absolute;overflow:visible;pointer-events:none}article{position:absolute;width:250px;padding:10px;background:#242631;border:1px solid #494b59;border-radius:10px}article b{display:block;cursor:grab;margin-bottom:8px}img{display:block;width:100%;height:140px;object-fit:contain;background:#181a21}textarea,article select{width:100%;margin:5px 0}footer span:empty{display:none}small{color:#cbb5fb}aside{position:absolute;z-index:2;top:10px;left:10px;padding:12px;background:#252733;border-radius:10px}aside button{display:block;margin:6px 0} aside.library{inset:12px;display:flex;flex-direction:column;gap:14px;background:#20222c;border:1px solid #464858;padding:18px}.library[hidden]{display:none}.libbar,.filters{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.libbar input{flex:1;min-width:140px}.library button{margin:0}.library button.active{background:#654993}.gallery{min-height:0;overscroll-behavior:contain;touch-action:pan-y;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:12px;align-content:start}.tile{text-align:left;min-width:0;padding:7px;background:#282b37}.tile strong,.tile small{display:block;margin:6px}.cover{aspect-ratio:1.25;background-size:cover;background-position:center;background-color:#373443;border-radius:5px;display:grid;place-items:center}.tile:hover{background:#383345} .toolnode{width:285px}.preview{width:100%;height:155px;padding:0;background:#141620;display:grid;place-items:center}.preview span{height:100%;width:155px;background-size:contain;background-repeat:no-repeat;background-position:center}.settings{position:absolute;top:calc(100% + 7px);left:0;width:100%;padding:10px;background:#292a37;border:1px solid #595260;border-radius:9px}.toolnode.selected{z-index:1}.settings select{width:auto;max-width:140px}.settings textarea{min-height:66px}.generation-options{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}#view article{touch-action:none}
#view{background-color:#111315;background-image:radial-gradient(#303235 1px,transparent 1px)}
article,article.toolnode{width:260px;height:260px;padding:0;background:#242527;border-radius:1px;border:1px solid #454749}
.selected{outline:2px solid #c4ed42}article b{position:absolute;bottom:100%;margin:0 0 7px;white-space:nowrap}
.preview,.sourcebody{height:100%;width:100%;border:0;padding:0;border-radius:0;background:black}.preview{display:flex;align-items:center;justify-content:center;overflow:hidden}.preview img,.sourcebody img{min-height:0;min-width:0;width:100%;height:100%;object-fit:contain;background:#070808}
.preview span{width:100%;height:100%}.sourcebody{background:#242527;display:grid;place-items:center}.sourcebody button{position:absolute;bottom:14px;left:14px}.sourcebody button+button{left:auto;right:8px}.port{position:absolute;top:50%;transform:translateY(-50%);width:24px;height:24px;border-radius:50%;padding:0;background:#212324;border-color:#787b78;line-height:20px;z-index:2}.port.left{right:calc(100% + 5px)}.port.right{left:calc(100% + 5px)}.port:hover{background:#c4ed42;color:#171817}
.toolbox{position:absolute;bottom:8px;left:9px;border-radius:20px;background:#171819df}.settings{width:90%;left:5%;background:#232426}.portmenu{z-index:4;position:absolute;top:56%;left:100%;min-width:180px;max-height:220px;overflow:auto;padding:6px;background:#282a2c;border:1px solid #555;border-radius:8px}.portmenu button{display:block;width:100%;margin:3px 0;text-align:left}.portmenu.input{left:auto;right:100%}.sourcebody button:only-child{position:static}.gallery{flex:1}
main{position:relative}
 footer{position:absolute;inset:auto 12px 12px;z-index:1;justify-content:center;padding:0;background:transparent;pointer-events:none}
 footer nav{display:flex;align-items:center;gap:2px;padding:5px;background:#21212b;border:1px solid #413e50;border-radius:14px;box-shadow:0 3px 12px #0003;pointer-events:auto}
 footer button{background:transparent;border:0;border-radius:9px;font-size:13px;padding:9px 12px}
 footer button:hover,footer button:focus-visible{background:#393347;color:#eee5ff}
 footer span:not(:empty){position:absolute;left:0;bottom:42px;max-width:min(410px,90%);padding:5px 9px;background:#21212b;border-radius:6px}
 dialog{color:#eee;background:#242531;border:1px solid #545366;border-radius:12px;width:min(700px,90vw)}dialog::backdrop{background:#090910aa}.board-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;max-height:50vh;overflow:auto;margin:12px 0}aside.library{inset:auto auto 64px 50%;transform:translateX(-50%);width:min(510px,calc(100% - 20px));height:min(390px,calc(100% - 84px));gap:8px;padding:10px;box-shadow:0 10px 36px #0006}.library .gallery{grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:5px}.library .cover{aspect-ratio:2}.library .tile{padding:4px}.library .tile small{display:none}.library .tile strong{font-size:12px;margin:4px 0}.library .filters{flex-wrap:nowrap;overflow-x:auto}.filters button{flex:none;font-size:12px;padding:3px 6px}.library .libbar input{min-width:80px}
article:not(.selected) .sourcebody img ~ button,article:not(.selected) .toolbox,article:not(.selected) .workflow-layer-editor button,article:not(.selected) .settings{display:none}#rail,#browse,#navigator{position:absolute;z-index:3;background:#20212b;border:1px solid #444351;border-radius:12px;box-shadow:0 4px 18px #0004}
#rail{left:12px;top:50%;transform:translateY(-50%);display:grid;gap:3px;padding:5px}#rail button{width:34px;height:34px;padding:0;font-size:19px}#rail button,#navigator button{background:transparent;border-color:transparent}#rail button:hover,#navigator button:hover,#rail [aria-pressed=true],#navigator [aria-selected=true]{background:#423753;color:#eee3ff}#rail button:disabled{opacity:.32}
#browse,.canvas-library-actions{position:absolute;top:12px;z-index:3}.canvas-library-actions{left:50%;transform:translateX(-50%);display:flex;gap:4px;padding:4px;background:#22232e;border:1px solid #4b475d;border-radius:14px;box-shadow:0 4px 14px #0005}.canvas-library-actions button{min-width:58px;background:transparent;border-color:transparent;border-radius:9px;padding:7px 11px;font-weight:600}.canvas-library-actions button:hover,.canvas-library-actions button:focus-visible{background:#40364f;border-color:#605171}@media(max-width:340px){.canvas-library-actions{left:12px;transform:none}}#browse{right:12px}#navigator{inset:12px 12px 62px auto;width:min(305px,calc(100% - 74px));display:flex;flex-direction:column;padding:10px;gap:9px}#navigator[hidden]{display:none}#navigator nav,#navigator header,.assetrow{display:flex;align-items:center;gap:3px}#navigator header{padding:0;background:transparent}#navigator input[type=search]{width:100%;min-width:0}#assetrows{min-height:0;overflow:auto;overscroll-behavior:contain;flex:1}.assetrow{min-height:46px;border-bottom:1px solid #353540}.assetrow img,.assetrow i{width:32px;height:32px;object-fit:contain;border-radius:5px;display:grid;place-items:center;background:#30303d}.assetrow .name{flex:1;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#navigator small{padding:8px;color:#beb7cb}
#rail button{display:grid;place-items:center;border-radius:10px}#rail svg{position:static;width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}#rail .mirrored svg{transform:scaleX(-1)}
#view article{border-radius:14px}#view article>.preview,#view article>.sourcebody{border-radius:inherit;overflow:hidden}#view .sourcebody>img{border-radius:inherit}
.boxed{outline:2px solid #b69cff}.marquee{position:absolute;border:1px solid #b69cff;background:#aa83ff24;pointer-events:none;z-index:2}
 aside.library{width:min(530px,calc(100% - 20px));height:min(420px,calc(100% - 84px));padding:14px;gap:10px;border-radius:15px;background:#21222b}
 .library .libbar{gap:4px}.library .libbar button{border:0;background:transparent;color:#b7b5c4}.library .libbar button.active{background:#41384f;color:#efe7ff}.library .libclose{margin-left:auto;font-size:18px;border:0;background:transparent;padding:0 8px}
 .library .filters{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;overflow:visible}.library .filters input,.library .filters select{min-width:0;background:#191a22;border-color:#424350;font-size:12px;height:34px}
 .library .gallery{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;scrollbar-width:thin;scrollbar-color:#555663 transparent}
 .library .tile{display:grid;grid-template-columns:40px minmax(0,1fr);align-items:center;column-gap:10px;border:1px solid transparent;background:transparent;border-radius:9px;padding:6px;text-align:left}
 .library .tile:hover,.library .tile:focus-visible{background:#32323e;border-color:#54505f}
 .library .cover{width:40px;height:40px;aspect-ratio:1;border-radius:7px;font-size:10px;text-align:center;background-color:#34323e}
 .library .tile strong{margin:0;font-weight:500;font-size:13px;line-height:1.4;overflow-wrap:anywhere}
 @media(max-width:380px){.library .gallery{grid-template-columns:1fr}}
 .sourcebody button.replace-style:only-child{position:absolute;inset:10px 10px auto auto;width:34px;height:34px;padding:0;border-radius:9px;background:#25252de8;font-size:19px}
 .settings .generation-reference{width:44px;height:44px;border-radius:6px;object-fit:contain}
 .portmenu>strong{display:block;padding:5px 8px;font-size:12px;color:#bbb}
 .portmenu.output-menu{top:50%;left:calc(100% + 34px);min-width:158px;padding:6px;background:#222429;border-color:#3c3e48;border-radius:11px;box-shadow:0 8px 24px #0005}
 .portmenu.output-menu button{margin:0;border:0;background:transparent;border-radius:6px;padding:7px 9px}
 .portmenu.output-menu button:hover,.portmenu.output-menu button:focus-visible{background:#373340}
 .wire-preview{fill:none;stroke:#c4ed42;stroke-width:2;stroke-dasharray:6 4;vector-effect:non-scaling-stroke}
 .port.wire-target{background:#c4ed42;color:#151718;box-shadow:0 0 0 5px #c4ed4240}
 .wire-label rect{fill:#22252a;stroke:#687445}.wire-label text{fill:#e1edcb;text-anchor:middle;font-size:11px}
 .sourcebody .image-actions{position:absolute;left:50%;bottom:9px;transform:translateX(-50%);display:flex;gap:3px;padding:4px;background:#191b21f0;border:1px solid #444652;border-radius:10px;white-space:nowrap}
 article:not(.selected) .image-actions{display:none}
 .sourcebody .image-actions button,.sourcebody .image-actions button:only-child{position:static;background:transparent;border:0;padding:5px 9px;font-size:13px}
 .sourcebody .image-actions button:hover{background:#393443}
 .canvas-notices{position:absolute;top:56px;right:14px;z-index:5;display:grid;justify-items:end;gap:6px;max-width:min(360px,calc(100% - 28px));pointer-events:none}
 .canvas-notice{padding:5px 8px;background:#222430;border-radius:6px;color:#d1ccdc;font-size:12px;overflow-wrap:anywhere;pointer-events:none}
 .canvas-notice[data-kind="success"]{padding:3px 7px;background:#1c1e26;color:#c2bccc}
 .canvas-notice[data-kind="error"]{color:#f0c1bd;border:1px solid #695054}
 .canvas-notice:empty,#workflow-minimap[hidden]{display:none}
 #workflow-minimap{position:absolute;left:14px;bottom:68px;z-index:3;background:#1c1e27;border:1px solid #474557;border-radius:10px;cursor:crosshair}
 .settings .reference-link{padding:2px;vertical-align:middle;margin-left:5px}
 .run-workflow{position:absolute;top:calc(100% + 8px);left:0;background:#4b3a69;border-color:#756395}
 .sourcebody.workflow-output{background:#1c1e24;color:#a8a8b3;border:1px dashed #4a4c57;border-radius:inherit}
</style>
 <main><section id="view"><div id="world"></div><aside hidden></aside><nav class="canvas-library-actions" aria-label="画布管理"><button id="projects">项目</button><button id="assets">资产</button></nav></section><div class="canvas-notices"><span class="canvas-notice" role="status"></span><span class="canvas-notice" data-kind="error" role="alert"></span></div><footer><nav aria-label="画布工具"><button id="tools">AI 工具</button><button id="workflows">工作流</button><button id="styles">风格库</button></nav></footer></main>`;
 const q=s=>ui.querySelector(s),world=q('#world'),view=q('#view');
 let noticeTimer;
 function msg(text,kind='info'){
  if(kind==='error'){q('[role="alert"]').textContent=text;return}
  const notice=q('.canvas-notice[role="status"]');notice.dataset.kind=kind;notice.textContent=text;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{notice.textContent=''},kind==='success'?1500:3500)
 }

 const presets=['沿用原图','休闲卡通 · 圆润高光','手绘 · 柔和笔触','像素 · 清晰色块','金属 · 硬边浮雕'];
 let board={format:'workflow-1',nodes:[],styles:[],x:60,y:70,k:1},selected=null,dirty=false,running=false,gesture=null;
 const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e};
 const button=(p,label,fn)=>{const b=el('button',label);p.append(b);b.onclick=fn;return b};
 function transform(){const spacing=Math.max(8,20*board.k);view.style.backgroundSize=spacing+'px '+spacing+'px';view.style.backgroundPosition=board.x+'px '+board.y+'px';world.style.transform='translate('+board.x+'px,'+board.y+'px) scale('+board.k+')';drawMinimap()}
 function point(x,y){const r=view.getBoundingClientRect();return {x:(x-r.left-board.x)/board.k,y:(y-r.top-board.y)/board.k}}
 function append(kind,name,source,extra={}){const n={id:crypto.randomUUID(),kind,name,parent:source?.id,x:source?source.x+370:20,y:source?source.y:20,...extra};while(extra.x==null&&board.nodes.some(a=>n.x<a.x+260+50&&a.x<n.x+260+50&&Math.abs(a.y-n.y)<320))n.y+=490;board.nodes.push(n);selected=n.id;changed();render();return n}
 const boxed=new Set();
 const isTool=n=>!['image','input','result','style'].includes(n.kind);
 const lookup=id=>board.nodes.find(n=>n.id===id);
 function canLink(from,to){
  if(from&&to?.kind==='result'&&to.detachedFrom===from.id&&!to.parent)return true;
  if(!from||!isTool(to)||from.output&&from.output!=='image')return false;
  const seen=new Set([to.id]);let current=from;
  while(current){if(seen.has(current.id))return false;seen.add(current.id);current=lookup(current.parent)}
  return true
 }
 function deleteNodes(ids){
  if(running)return msg('请等待当前任务完成');
  if(!ids.size)return;
  board.nodes=board.nodes.filter(n=>!ids.has(n.id));
  for(const n of board.nodes){if(ids.has(n.parent))delete n.parent;if(ids.has(n.detachedFrom))delete n.detachedFrom}
  selected=null;boxed.clear();for(const id of ids)checked.delete(id);changed();render();view.focus({preventScroll:true})
 }
 function link(from,to){if(!canLink(from,to))return msg('这两个节点不能这样连接');to.parent=from.id;delete to.detachedFrom;boxed.clear();selected=to.id;changed();render()}
 function uploadInto(n){choose('image/png,image/jpeg,image/webp',f=>add(f,null,n))}
 function pickReference(target){
  const panel=q('aside');panel.className='library';panel.hidden=false;panel.replaceChildren();
  const bar=el('div','');bar.className='libbar';panel.append(bar);
  const grid=el('div','');grid.className='gallery';panel.append(grid);
  function show(recent){
   grid.replaceChildren();
   const candidates=board.nodes.filter(n=>n.src&&canLink(n,target)&&(!recent||n.kind==='result'));
   if(!candidates.length)grid.append(el('p','暂无可选参考图'));
   for(const n of recent?candidates.reverse():candidates){
    const card=button(grid,n.name,()=>{link(n,target);panel.hidden=true});card.className='tile';
    const image=new Image();image.src=n.src;image.alt='';image.className='cover';card.prepend(image);
   }
  }
  button(bar,'画布图片',()=>show(false));button(bar,'最近生成',()=>show(true));
  button(bar,'关闭',()=>panel.hidden=true);show(false)
 }
 function addImageGenerator(source,position){
  return append('image-generation','图片生成',source,{...position,output:'image'})
 }
 function showReferenceMenu(menu,source,position){
  menu.append(el('strong','引用该节点生成'));
  button(menu,'图片',()=>{if(menu!==context)menu.remove();context.hidden=true;addImageGenerator(source,position)});
 }
 function portCenter(port){
  const rect=port.getBoundingClientRect();
  return [rect.left+rect.width/2,rect.top+rect.height/2]
 }
 function openReferenceMenu(event,source){
  const rect=view.getBoundingClientRect(),position=point(event.clientX,event.clientY);
  context.replaceChildren();context.hidden=false;showReferenceMenu(context,source,position);
  context.style.left=Math.max(0,Math.min(event.clientX-rect.left,rect.width-context.offsetWidth))+'px';
  context.style.top=Math.max(0,Math.min(event.clientY-rect.top,rect.height-context.offsetHeight))+'px';
 }
 function ports(card,n){
  for(const side of n.kind==='style'?['right']:['left','right']){
   const left=side==='left', label=left?'输入连接':'输出连接';
   const b=button(card,'+',()=>{
    world.querySelectorAll('.portmenu').forEach(m=>m.remove());
    const m=el('div','');m.className='portmenu'+(left?' input':'');card.append(m);
    if(left&&isTool(n)){
     button(m,'新增图片输入',()=>{const ref=append('input','图片',null,{x:n.x-370,y:n.y});link(ref,n)});
     for(const ref of board.nodes.filter(ref=>canLink(ref,n)))button(m,'连接 '+ref.name,()=>link(ref,n));
     if(n.parent)button(m,'断开输入',()=>{n.parent=null;changed();render()})
    }else if(left&&n.kind==='result'){button(m,'查看来源',()=>{selected=n.parent;render()})}
    else if(left){button(m,'上传图片',()=>{m.remove();uploadInto(n)})}
    else{
     m.classList.add('output-menu');
     if(n.kind==='style')showReferenceMenu(m,n);
     button(m,'打开工具箱',()=>{m.remove();menu(n)});
     const targets=board.nodes.filter(to=>canLink(n,to));
     if(targets.length)button(m,'连接已有节点 ›',()=>{
      m.replaceChildren();
      button(m,'‹ 返回',()=>b.click());
      for(const to of targets)button(m,to.name,()=>link(n,to));
     });
    }
    if(left)button(m,'关闭',()=>m.remove())
   });b.className='port '+side;b.title=b.ariaLabel=n.name+' · '+label;
   b.onpointerdown=e=>{
    if(e.button!==0||hand||space)return;
    e.stopPropagation();
    const startX=e.clientX,startY=e.clientY;
    let path,target;
    const svg=world.querySelector('svg');
    const origin=point(...portCenter(b));
    function move(event){
     if(!path&&Math.hypot(event.clientX-startX,event.clientY-startY)<4)return;
     if(!path){
      path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('class','wire-preview');svg.append(path);
     }
     target?.classList.remove('wire-target');
     const hit=ui.elementFromPoint(event.clientX,event.clientY)?.closest('article');
     target=null;
     let nearest=25;
     for(const card of world.querySelectorAll('article')){
      const other=lookup(card.dataset.id),port=card.querySelector(left?'.port.right':'.port.left');
      if(!port||!(left?canLink(other,n):canLink(n,other)))continue;
      const [x,y]=portCenter(port),distance=Math.hypot(event.clientX-x,event.clientY-y);
      if(card===hit||distance<nearest){target=port;nearest=distance;if(card===hit)break}
     }
     target?.classList.add('wire-target');
     const end=point(...(target?portCenter(target):[event.clientX,event.clientY]));
     const from=left?end:origin,to=left?origin:end;
     const bend=Math.max(36,Math.abs(to.x-from.x)*.45);
     path.setAttribute('d',`M ${from.x} ${from.y} C ${from.x+bend} ${from.y} ${to.x-bend} ${to.y} ${to.x} ${to.y}`);
    }
    function finish(event){
     b.onpointermove=b.onpointerup=b.onlostpointercapture=null;
     if(!path)return;
     path.remove();target?.classList.remove('wire-target');
     if(event.type!=='pointerup')return;
     const suppress=click=>click.stopImmediatePropagation();b.addEventListener('click',suppress,{capture:true,once:true});setTimeout(()=>b.removeEventListener('click',suppress,true),0);
     const other=lookup(target?.closest('article')?.dataset.id);
     if(other){left?link(other,n):link(n,other);return}
     if(!left&&!ui.elementFromPoint(event.clientX,event.clientY)?.closest('article,aside,#rail,#navigator,.portmenu'))openReferenceMenu(event,n)
    }
    b.setPointerCapture(e.pointerId);
    b.onpointermove=move;b.onpointerup=b.onlostpointercapture=finish;
   };

  }
 }
 const inlinePsdEditors=new WeakMap();
 function render(){world.replaceChildren();const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('width','1');svg.setAttribute('height','1');world.append(svg);
 for(const n of board.nodes){const p=board.nodes.find(a=>a.id===n.parent);if(p){const line=document.createElementNS(svg.namespaceURI,'line');for(const [key,value] of Object.entries({x1:p.x+260,y1:p.y+130,x2:n.x,y2:n.y+130,stroke:'#c4ed42','stroke-width':2}))line.setAttribute(key,value);svg.append(line);
 const label=p.kind==='style'?'风格':p.psd?'PSD':p.kind==='result'&&lookup(p.parent)?.kind==='atlas'?'图集':isTool(p)?'生成结果':'参考图';
 const badge=document.createElementNS(svg.namespaceURI,'g');badge.setAttribute('class','wire-label');
 badge.setAttribute('transform',`translate(${(p.x+260+n.x)/2} ${(p.y+n.y)/2+130})`);
 const background=document.createElementNS(svg.namespaceURI,'rect');
 const width=label.length*13+14;
 for(const [key,value] of Object.entries({x:-width/2,y:-10,width,height:20,rx:7}))background.setAttribute(key,value);
 const text=document.createElementNS(svg.namespaceURI,'text');text.setAttribute('dy','.34em');text.textContent=label;
 badge.append(background,text);svg.append(badge)}
 const card=el('article','');card.dataset.id=n.id;card.style.left=n.x+'px';card.style.top=n.y+'px';card.classList.toggle('selected',selected===n.id);card.classList.toggle('boxed',!selected&&boxed.has(n.id));world.append(card);card.append(el('b',n.name));
 ports(card,n);
 if(n.workflowSteps?.length){
  const run=button(card,'运行整套',()=>runWorkflow(n));run.className='run-workflow';
  run.disabled=Boolean(activeWorkflow||running);
 }
 if(!isTool(n)){
  const body=el('div','');body.className='sourcebody';card.append(body);
  if(n.psd){
   const editor=inlinePsdEditors.get(n)||el('div','');
   if(!inlinePsdEditors.has(n)){
    inlinePsdEditors.set(n,editor);editor.textContent='正在读取 PSD 图层…';
    editWorkflowPsd(n,editor).catch(e=>{editor.textContent=e.message;inlinePsdEditors.delete(n)})
   }
   card.addEventListener('pointerdown',e=>{if(e.button===0&&!space&&!hand)selectCard(card)},true);
   body.replaceWith(editor)
  }else{
   if(n.src){const img=el('img','');img.src=n.src;img.draggable=false;body.append(img)}
   if(n.kind==='style'){
    const replace=button(body,'↔',()=>library('styles',n));replace.title='替换风格';replace.setAttribute('aria-label','替换风格');replace.className='replace-style';
   }else if(n.src){
    const tools=el('div','');tools.className='image-actions';tools.setAttribute('role','group');tools.setAttribute('aria-label','图片操作');body.append(tools);
    if(n.kind!=='result')button(tools,'更换',()=>uploadInto(n));
    button(tools,'下载',()=>download(n.src,n.name.replace(/\.(png|jpe?g|webp)$/i,'')+'.'+(n.src.match(/^data:image\/([a-z]+)/)?.[1]||'png')));
   }else if(n.workflowOutput){body.classList.add('workflow-output');body.append(el('span','等待上游结果'))}
   else button(body,'上传图片',()=>uploadInto(n))
  }

 }
 else{
  card.classList.add('toolnode');
  const item=n.presentation?.cover?n.presentation:catalog?.find(t=>t.name===n.name&&t.cover);
  if(!item&&!catalog&&!catalogLoading&&['atlas','template'].includes(n.kind))loadWorkflowCatalog().then(render).catch(()=>{});
  const preview=button(card,'',()=>{selected=n.id;render()});preview.className='preview';preview.title='打开节点设置';
  const styleImage=n.kind==='controls'?board.styles.find(style=>style.name===n.style)?.src:null;
  if(styleImage){const im=new Image();im.src=styleImage;im.alt=n.style+'参考图';im.draggable=false;preview.append(im)}
  else if(item?.cover&&item.cell==null){const im=el('img','');im.src='workflow-library/'+item.cover;im.alt=n.name+'模板封面';im.draggable=false;preview.append(im)}
  else if(item?.cover){const pic=el('span','');pic.style.backgroundImage='url("workflow-library/'+item.cover+'")';pic.style.backgroundSize='800% 800%';pic.style.backgroundPosition=(item.cell%8)*100/7+'% '+Math.floor(item.cell/8)*100/7+'%';preview.append(pic)}else preview.textContent=n.name;
  button(card,'工具箱',()=>menu(n)).className='toolbox';
  if(selected!==n.id)continue;
  const settings=el('div','');settings.className='settings';card.append(settings);
  if(n.kind==='psd'){
   button(settings,'按原图自动拼合',()=>autoAssemble(n).catch(e=>msg(e.message,'error')));
   button(settings,'校准棋盘',()=>calibrateBoard(n));
   button(settings,'手动调整与导出',()=>assemble(n).catch(e=>msg(e.message,'error')));
   continue
  }
  if(n.kind==='image-generation'||n.kind==='template'||n.kind==='atlas'||n.kind==='controls'){
   button(settings,'选参考图',()=>pickReference(n));
   const ref=lookup(n.parent);
   const image=ref?.src||(ref&&board.nodes.slice().reverse().find(node=>node.parent===ref.id&&node.kind==='result')?.src);
   if(image){const thumb=new Image();thumb.src=image;thumb.alt=(ref.name||'画布')+'参考图';thumb.className='generation-reference';const locateReference=button(settings,'',()=>locate(ref));locateReference.className='reference-link';locateReference.title='定位参考节点';locateReference.append(thumb)}
  }
  if(item?.promptMode!=='disabled'){const input=el('textarea','');input.placeholder=item?.hint||'补充生成要求';input.value=n.prompt||'';input.oninput=()=>{n.prompt=input.value;changed()};settings.append(input)}
  if(n.kind==='controls'){const select=el('select','');for(const style of [...presets,...board.styles.map(s=>s.name)])select.add(new Option(style,style));select.value=n.style||presets[0];select.onchange=()=>{n.style=select.value;changed();render()};settings.append(select)}
  const options=el('div','');options.className='generation-options';settings.append(options);
  const size=el('select','');size.title='输出尺寸';
  for(const dimensions of generationDimensions)size.add(new Option(dimensions,dimensions));
  size.value=generationSize(n);
  size.onchange=()=>{n.dimensions=size.value;changed()};options.append(size);
  button(settings,n.busy?'正在生成…':'确认生成',()=>generate(n)).disabled=running;settings.append(el('small',n.status||''))
 }
 }transform();drawRows()}
 function menu(n){library('tools',n)}
 function putWorkflowResult(tool,name,data){
  const output=board.nodes.find(n=>n.parent===tool.id&&n.workflowOutput);
  const workflowRun=lookup(activeWorkflow)?.workflowRun;
  if(!output)return append('result',name,tool,{...data,workflowRun});
  Object.assign(output,data,{workflowRun});selected=output.id;
  return output
 }
 const generationDimensions=['1024×1024','1536×1024','1024×1536','2048×1024'];
 function generationSize(node){
  if(generationDimensions.includes(node.dimensions))return node.dimensions;
  if((node.workflowPortrait||board.nodes.some(input=>input.workflowName===workflowPresets[0].name&&input.workflowSteps?.includes(node.id)))&&!node.ratio)return '1024×1536';
  const [width,height]=String(node.ratio||node.presentation?.ratio||'3:2').split(':').map(Number);
  if(width===height)return '1024×1024';
  if(width<height)return '1024×1536';
  return node.size==='2K'||width/height>=2?'2048×1024':'1536×1024'
 }
 const atlasSplitInstruction=[
  '将参考图中实际存在的游戏界面元素拆成可复用素材，输出一张透明 PNG 图集。先从上到下逐项核对界面，在排图前确认各区域的独立元素。',
  '按可独立编辑的视觉部件拆分。有覆盖关系的部件也要分开：面板底板、独立边框和装饰、图标、文字、数字、角标底和角标符号。按钮底、按钮图标和按钮文字各自独立；进度条的轨道、填充、标记和两端装饰单独排列。数量与计数标签保留成独立、清晰的短文本素材。',
  '遇到棋盘时，将棋子与格底、棋盘外框分开。同款同状态素材只排一次，颜色、方向或状态不同则保留对应版本。道具栏里的各个按钮分别拆底、图标与次数。完整角色或宠物各保留为一个独立素材。',
  '独立底板移除前景图标、数字和文字，按原材质补齐被遮住的部分。保留原图真实存在的轮廓、比例、颜色、描边和纹理。小符号和装饰需要完整清晰，禁止改字、替换图标、添加新部件或把原界面整块裁进图集。',
  '按底板、边框、图标道具、文字数字和装饰分区排版。素材之间留足透明间距，任何两件都不相碰。每件显示完整边缘，不裁边；图集不加标题、水印、标签或参考线。'
 ].join('\n');
 async function generate(n){if(running||window.studio?.isBusy())return msg('请等待当前任务完成');const upstream=lookup(n.parent);const source=upstream&&isTool(upstream)?board.nodes.slice().reverse().find(a=>a.kind==='result'&&a.parent===upstream.id):upstream;if(upstream&&!source?.src)return msg('请先上传图片或完成上游生成');if(n.output&&n.output!=='image')return msg('此模板需要'+(n.output==='video'?'视频':'音频')+'生成通道');if(n.refs>1)return msg('此模板需要多张参考图，当前通道支持一张');if((n.kind==='atlas'||n.refs)&&!source?.src)return msg('请先连接参考图');running=true;n.busy=true;n.status='已提交';render();let result;
 try{const c=document.createElement('canvas');const [width,height]=generationSize(n).split('×').map(Number);c.width=width;c.height=height;msg('生成画幅 '+c.width+'×'+c.height);const doc=ShijieImageGeneration.syntheticScene(c.toDataURL(),c.width,c.height);
 const style=board.styles.find(s=>s.name===n.style);
 const instruction=n.kind==='image-generation'?(upstream?.kind==='style'?'按参考图的画风与用户描述生成一张图片。':'按用户描述生成一张图片，有参考图时参照其内容。'):n.kind==='template'?n.recipe:n.kind==='atlas'?atlasSplitInstruction:'依照参考画风设计一套新控件。风格：'+(n.style||presets[0]);
 result=await ShijieSmartSplit.replaceImage(doc,{intent:'generate',targetId:'generated-image',region:null,selection:null,reference:(style?.src||source?.src)?{src:style?.src||source.src,region:null}:null,prompt:instruction+((n.kind==='template'||n.kind==='image-generation')?' 输出一张图片。':' 一次生成一张透明PNG合集，元素分开排列并留足间距。')+(n.prompt||'')},(_,t)=>msg(t||'正在生成'));
 const src=result?.nodes?.[0]?.src;if(!src?.startsWith('data:image/'))throw Error('未收到图片');putWorkflowResult(n,n.name+'结果',{src});n.status='已完成';msg('结果已加入画布','success')}
 catch(e){n.status=e.message;msg(e.message,'error')}finally{if(result)ShijieSmartSplit.releaseSession(result);running=false;n.busy=false;changed();render()}}
 async function editWorkflowPsd(result,host){
  if(!window.agPsd)await new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='workflow-psd-reader.js';
   script.onload=resolve;script.onerror=()=>reject(Error('PSD 图层读取器加载失败'));document.head.append(script)
  });
  const data=await (await fetch(result.psd)).arrayBuffer();
  const psd=window.agPsd.readPsd(data,{skipCompositeImageData:true,skipThumbnail:true});
  if(!window.openWorkflowLayerEditor)await new Promise((ok,no)=>{const script=document.createElement('script');script.src='workflow-layer-editor.js';script.onload=ok;script.onerror=()=>no(Error('图层编辑器加载失败'));document.head.append(script)});
  host.replaceChildren();openWorkflowLayerEditor({host,doc:psd,result,notify:msg,download:()=>download(result.psd,result.name+'.psd'),commit(preview,psd){result.src=preview;result.psd=psd;changed()}})

 }
 function assemblySources(node){
  const resolve=id=>{const p=lookup(id);return p&&isTool(p)?board.nodes.slice().reverse().find(v=>v.kind==='result'&&v.parent===id):p};
  const atlas=resolve(node.parent);
  return {atlas,original:resolve(lookup(atlas?.parent)?.parent)}
 }
 function calibrateBoard(node){
  const {original}=assemblySources(node);
  if(!original?.src)return msg('请先连接原界面和图集');
  const panel=el('dialog','');panel.className='studio-dialog workflow-switch-confirm';
  panel.setAttribute('aria-label','校准棋盘');document.body.append(panel);
  const header=el('header','');header.append(el('h2','校准棋盘'));panel.append(header);
  const body=el('div','');body.className='studio-dialog-body';panel.append(body);
  body.append(el('p','沿原图中棋格的外边缘拖出棋盘范围。'));
  const region=el('div','');region.style.cssText='position:relative;width:fit-content;margin:12px auto;touch-action:none;cursor:crosshair';
  const image=new Image();image.src=original.src;image.draggable=false;image.style.cssText='display:block;width:auto;height:auto;max-width:100%;max-height:48vh';
  const selection=el('div','');selection.style.cssText='position:absolute;pointer-events:none;border:2px solid #c4ed42';
  region.append(image,selection);body.append(region);
  let grid=node.gridCalibration,start=null;
  function draw(){
   selection.hidden=!grid;
   if(grid)Object.assign(selection.style,{left:grid.x*100+'%',top:grid.y*100+'%',width:grid.width*100+'%',height:grid.height*100+'%'});
  }
  function location(event){
   const r=image.getBoundingClientRect();
   return {x:Math.max(0,Math.min(1,(event.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(event.clientY-r.top)/r.height))}
  }
  region.onpointerdown=e=>{if(e.button!==0)return;start=location(e);region.setPointerCapture(e.pointerId)};
  region.onpointermove=e=>{if(!start)return;const end=location(e);grid={x:Math.min(start.x,end.x),y:Math.min(start.y,end.y),width:Math.abs(end.x-start.x),height:Math.abs(end.y-start.y)};draw()};
  region.onpointerup=region.onpointercancel=()=>{start=null};
  function count(label,value){
   const wrapper=el('label',label+' '),input=el('input','');input.type='number';input.min=3;input.max=20;input.value=value;input.style.width='70px';wrapper.append(input);body.append(wrapper);return input
  }
  const columns=count('列',grid?.columns||8),rows=count('行',grid?.rows||8);
  const footer=el('footer','');body.append(footer);
  button(footer,'取消',()=>panel.close());
  button(footer,'应用并拼合',()=>{
   if(!grid||grid.width<.05||grid.height<.05||!rows.checkValidity()||!columns.checkValidity())return;
   node.gridCalibration={...grid,rows:Number(rows.value),columns:Number(columns.value)};
   changed();panel.close();autoAssemble(node).catch(error=>msg(error.message,'error'))
  }).className='primary';
  panel.onclose=()=>panel.remove();draw();panel.showModal()
 }
 async function autoAssemble(node){
  if(running)return;
  const {atlas,original}=assemblySources(node);
  if(!atlas?.src||!original?.src)throw Error('请连接由原界面生成的图集结果');
  running=true;
  try{
   for(const [key,file] of [['ShijieBoardAssembly','workflow-board-assembly.js?v=source-placement-3'],['ShijiePSD','psd-exporter.js']])if(!window[key])await new Promise((ok,no)=>{const s=document.createElement('script');s.src=file;s.onload=ok;s.onerror=()=>no(Error('无法加载 '+file));document.head.append(s)});
   const assembly=await ShijieBoardAssembly(original.src,atlas.src,node.gridCalibration);
   const bytes=ShijiePSD.encodePSD(assembly),reader=new FileReader();
   const psd=await new Promise((ok,no)=>{reader.onload=()=>ok(reader.result);reader.onerror=no;reader.readAsDataURL(new Blob([bytes],{type:'application/octet-stream'}))});
   putWorkflowResult(node,'原位拼合结果',{src:assembly.preview,psd});
   msg('已按原位拼合 · '+assembly.types+' 种棋子 · '+assembly.count+' 个前景图层'+(assembly.sourceFallbacks?' · '+assembly.sourceFallbacks+' 格保留原图': ''),'success')
  }finally{running=false;changed();render()}
 }
 async function assemble(node){
  function resolveSource(id){
   const parent=lookup(id);
   return parent&&isTool(parent)?board.nodes.slice().reverse().find(v=>v.kind==='result'&&v.parent===id):parent
  }
  const atlas=resolveSource(node.parent);
  if(!atlas?.src)throw Error('请先连接图集结果');
  const origin=resolveSource(lookup(atlas.parent)?.parent);
  await openAssembly(node,atlas,origin)
 }
 async function openAssembly(node,atlas,origin){
  const load=async src=>{const image=new Image();image.src=src;await image.decode();return image};
  const sheet=await load(atlas.src),reference=origin?.src?await load(origin.src):sheet;
  const modal=document.createElement('dialog');modal.style.cssText='background:#20232e;color:white;width:94vw;max-width:1500px;border:1px solid #666;padding:16px';
  modal.className='workflow-assembly';document.body.append(modal);modal.onclose=()=>modal.remove();
  const top=el('header','');modal.append(top);top.append(el('strong','手动拼合 PSD'));const dismiss=button(top,'×',()=>modal.close());dismiss.setAttribute('aria-label','关闭');
  const note=el('p','左图框选素材，再在右图拖出原位和尺寸。同一素材可以放多次。');modal.append(note);
  const row=el('div','');row.style.cssText='display:flex;gap:12px;align-items:flex-start';modal.append(row);
  function surface(image){
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;c.style.cssText='width:auto;height:auto;max-width:48%;max-height:58vh;touch-action:none;cursor:crosshair';row.append(c);return c
  }
  const left=surface(sheet),right=surface(reference),layers=node.placements||(node.placements=[]);
  let crop,background=node.backgroundSrc?await load(node.backgroundSrc):null;
  const names=el('input','');names.placeholder='新素材名称';names.setAttribute('aria-label','新素材名称');
  const actions=el('footer',''),layerTools=el('div',''),files=el('div','');modal.append(actions);actions.append(names,layerTools,files);const list=el('select','');list.setAttribute('aria-label','当前图层');layerTools.append(list);
  function redraw(){
   layerTools.hidden=!layers.length;const selectedIndex=list.selectedIndex;
   list.replaceChildren(...layers.map(l=>new Option(l.name)));
   list.selectedIndex=selectedIndex<0?layers.length-1:Math.min(selectedIndex,layers.length-1);
   const a=left.getContext('2d'),b=right.getContext('2d');a.clearRect(0,0,left.width,left.height);a.drawImage(sheet,0,0);
   if(crop){a.strokeStyle='#b8ff20';a.lineWidth=3;a.strokeRect(...crop)}
   b.clearRect(0,0,right.width,right.height);b.globalAlpha=background?1:.45;b.drawImage(background||reference,0,0,right.width,right.height);b.globalAlpha=1;
   for(const layer of layers)b.drawImage(sheet,...layer.crop,...layer.dest)
  }
  function selectRect(c,done){
   let start;
   const point=e=>{const r=c.getBoundingClientRect();return [Math.max(0,Math.min(c.width,Math.round((e.clientX-r.left)*c.width/r.width))),Math.max(0,Math.min(c.height,Math.round((e.clientY-r.top)*c.height/r.height)))]};
   const rect=e=>{const [x,y]=point(e);return [Math.min(x,start[0]),Math.min(y,start[1]),Math.abs(x-start[0]),Math.abs(y-start[1])]};
   c.onpointerdown=e=>{start=point(e);c.setPointerCapture(e.pointerId)};
   c.onpointermove=e=>{if(!start)return;redraw();const ctx=c.getContext('2d');ctx.strokeStyle='#b8ff20';ctx.strokeRect(...rect(e))};
   c.onpointerup=e=>{if(!start)return;const r=rect(e);start=null;if(r[2]&&r[3])done(r);redraw()};c.onpointercancel=()=>{start=null;redraw()}
  }
  selectRect(left,r=>crop=r);selectRect(right,r=>{if(!crop)return;layers.push({name:names.value.trim()||'素材 '+(layers.length+1),crop:[...crop],dest:r});redraw();list.selectedIndex=layers.length-1;changed()});
  for(const [label,offset] of [['前移',1],['后移',-1],['移除',0]])button(layerTools,label,()=>{const i=list.selectedIndex,j=i+offset;if(i<0||j<0||j>=layers.length)return;if(offset)[layers[i],layers[j]]=[layers[j],layers[i]];else layers.splice(i,1);changed();redraw();list.selectedIndex=Math.min(j,layers.length-1)});
  button(files,'选择独立背景',()=>choose('image/*',async file=>{const reader=new FileReader();reader.onload=async()=>{const image=await load(reader.result);background=image;node.backgroundSrc=reader.result;changed();redraw()};reader.readAsDataURL(file)}));
  button(files,'下载分层 PSD',async()=>{try{
   if(!layers.length)throw Error('请先从图集中放置素材');
   if(!window.ShijiePSD)await new Promise((ok,no)=>{const js=document.createElement('script');js.src='psd-exporter.js';js.onload=ok;js.onerror=()=>no(Error('PSD 导出器加载失败'));document.head.append(js)});
   function bitmap(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
   const canvas=bitmap(right.width,right.height),ctx=canvas.getContext('2d'),children=[];
   function place(name,c,x,y,hidden=false){children.push({name,canvas:c,left:x,top:y,hidden});if(!hidden)ctx.drawImage(c,x,y)}
   const guide=bitmap(canvas.width,canvas.height);guide.getContext('2d').drawImage(reference,0,0);place('定位参考',guide,0,0,true);
   if(background){const bg=bitmap(canvas.width,canvas.height);bg.getContext('2d').drawImage(background,0,0,bg.width,bg.height);place('背景',bg,0,0)}
   for(const l of layers){const [x,y,w,h]=l.dest,c=bitmap(w,h);c.getContext('2d').drawImage(sheet,...l.crop,0,0,w,h);place(l.name,c,x,y)}
   const bytes=ShijiePSD.encodePSD({psd:{width:canvas.width,height:canvas.height,canvas,children}}),url=URL.createObjectURL(new Blob([bytes]));download(url,atlas.name+'.psd');setTimeout(()=>URL.revokeObjectURL(url),60000);note.textContent='已导出 '+layers.length+' 个素材图层'
  }catch(e){note.textContent=e.message}});
  redraw();modal.showModal()
 }
 async function download(url,name){
  let objectUrl;
  try{
   if(url.startsWith('data:')){const blob=await(await fetch(url)).blob();objectUrl=URL.createObjectURL(blob)}
   const a=el('a','');a.href=objectUrl||url;a.download=name;document.body.append(a);a.click();a.remove()
  }catch(error){msg('下载失败：'+error.message,'error')}finally{if(objectUrl)setTimeout(()=>URL.revokeObjectURL(objectUrl),60000)}
 }
 function choose(accept,fn){const f=el('input','');f.type='file';f.accept=accept;f.onchange=()=>{if(f.files[0])Promise.resolve(fn(f.files[0])).catch(e=>msg(e.message,'error'))};f.click()}
 async function add(file,pos,target){if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('请选择 PNG、JPG 或 WebP');const src=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(Error('图片读取失败'));r.readAsDataURL(file)});if(target){if(target.workflowSteps&&target.src!==src)delete target.workflowRun;Object.assign(target,{src,name:file.name,kind:'image'});changed();render();return target}return append('image',file.name,null,{...pos,src})}
 view.ondragover=e=>e.preventDefault();view.ondrop=async e=>{e.preventDefault();
  try{for(const f of e.dataTransfer.files)await add(f,point(e.clientX,e.clientY))}catch(err){msg(err.message,'error')}};
 const libraryPanel=q('aside');
 document.addEventListener('pointerdown',event=>{
  if(dialog.hidden||libraryPanel.hidden)return;
  const path=event.composedPath();
  if(!path.includes(libraryPanel)&&!path.includes(q('#tools'))&&!path.includes(q('#styles'))&&!path.includes(q('#workflows')))libraryPanel.hidden=true;
 },true);
 let catalog;
 let catalogLoading;
 const recentTools=[];
 const commonTools=['按原图拼合 PSD','界面元素拆分','UI界面控件','角色三视图制作','三消整套界面生成'];
 async function loadWorkflowCatalog(){
  if(catalog)return catalog;
  catalogLoading ||= new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='workflow-library/catalog.js';
   script.onload=()=>resolve(window.ShijieWorkflowCatalog);script.onerror=()=>reject(Error('工具目录读取失败'));
   document.head.append(script);
  });
  try{return catalog=await catalogLoading}finally{catalogLoading=null}
 }

 const workflowPresets=[
  {name:'角色 → 三消界面 → 分层 PSD',portrait:true,output:'三消界面、透明图集、分层 PSD',steps:[['消除游戏设计器',0],['界面元素拆分',1],['按原图拼合 PSD',2]]},
  {name:'角色 → 设定包',output:'三视图、表情图、角色部件图',steps:[['角色三视图制作',0],['一键表情图',0],['角色资源拆分',0]]},
  {name:'场景 → 等距地图素材',output:'等距场景、背景、场景元素图集',steps:[['将场景内容转化为等距视角',0],['背景提取器',1],['场景元素拆分',1]]},
  {name:'游戏界面 → 商店宣传图',output:'商店展示图、宣传海报',steps:[['商店截屏设计器',0],['运营海报设计',0]]},
  {name:'主题图 → 二合界面与图标',output:'二合界面、图标方案、界面图集',steps:[['二合界面生成器',0],['二合图标生成器',0],['界面元素拆分',1]]}
 ];
 let activeWorkflow=null;
 async function addWorkflow(preset){
  if(running||activeWorkflow)return msg('请等待当前工作流完成');
  const available=await loadWorkflowCatalog();
  const tools=preset.steps.map(([name])=>name==='按原图拼合 PSD'?{name,output:'psd'}:available.find(t=>t.name===name&&t.site==='SeaGames'&&t.output==='image'&&t.refs<=1));
  if(tools.some(t=>!t))throw Error('工作流缺少可用的工具');
  const source=lookup(selected);
  const input=source?.src&&!isTool(source)&&!source.workflowSteps?source:{
   id:crypto.randomUUID(),kind:'input',name:'工作流输入图',x:20,y:20
  };
  const top=board.nodes.length?Math.max(...board.nodes.map(n=>n.y))+420:20;
  if(input!==source){input.y=top;board.nodes.push(input)}
  const nodes=[input],steps=[],columns=[0],rows=new Map();
  const outputNames={'消除游戏设计器':'三消界面','界面元素拆分':'透明图集','按原图拼合 PSD':'原位拼合结果','角色三视图制作':'角色三视图','一键表情图':'表情图','角色资源拆分':'角色部件图','将场景内容转化为等距视角':'等距场景','背景提取器':'背景图','场景元素拆分':'场景元素图集','商店截屏设计器':'商店展示图','运营海报设计':'宣传海报','二合界面生成器':'二合界面','二合图标生成器':'二合图标'};
  for(const [index,item] of tools.entries()){
   const parentIndex=preset.steps[index][1],column=columns[parentIndex]+1,row=rows.get(column)||0;
   rows.set(column,row+1);columns.push(column);
   const tool={id:crypto.randomUUID(),parent:nodes[parentIndex].id,name:item.name,
    workflowPortrait:preset.portrait,kind:item.output==='psd'?'psd':item.name==='界面元素拆分'?'atlas':'template',
    x:input.x+column*730-365,y:top+row*420,recipe:item.prompt,refs:item.refs,output:item.output,site:item.site,
    presentation:{cover:item.cover,cell:item.cell,hint:item.hint||item.desc,ratio:item.ratio,fixed:item.fixed,promptMode:item.promptMode}};
   const output={id:crypto.randomUUID(),parent:tool.id,kind:'result',workflowOutput:true,name:outputNames[item.name],x:tool.x+365,y:tool.y};
   steps.push(tool);nodes.push(output);board.nodes.push(tool,output);
  }
  input.workflowSteps=steps.map(n=>n.id);input.workflowName=preset.name;
  selected=input.id;boxed.clear();changed();render();fitAll();q('aside').hidden=true
 }
 async function runWorkflow(input){
  if(activeWorkflow||running)return;
  if(!input.src)return msg('请先上传或粘贴输入图片');
  const ids=input.workflowSteps.slice();
  if(ids.some(id=>!lookup(id)))return msg('工作流缺少节点，请重新添加预设');
  input.workflowRun ||= crypto.randomUUID();
  activeWorkflow=input.id;render();
  try{
   for(const [index,id] of ids.entries()){
    const step=lookup(id);
    if(!step)throw Error('工作流节点已移除');
    if(board.nodes.some(n=>n.parent===id&&n.kind==='result'&&n.src&&n.workflowRun===input.workflowRun))continue;
    msg(`工作流 ${index+1}/${ids.length} · ${step.name}`);
    if(step.kind==='psd')await autoAssemble(step);else await generate(step);
    if(!board.nodes.some(n=>n.parent===id&&n.kind==='result'&&n.src&&n.workflowRun===input.workflowRun))throw Error(step.status||step.name+'未产出结果');
   }
   msg('工作流完成','success');fitAll()
  }catch(error){msg('工作流已停在当前步骤 · '+error.message,'error')}
  finally{activeWorkflow=null;render()}
 }
 q('#workflows').onclick=()=>library('workflows',null);
 async function library(mode,source){
  const panel=q('aside');panel.hidden=false;panel.className='library';panel.replaceChildren(el('p','正在读取素材库…'));
  try{await loadWorkflowCatalog()}
  catch(error){panel.textContent=error.message;button(panel,'关闭',()=>panel.hidden=true);return}
  const styleGroups={
   '二维插画':['日系二次元立绘','幻想手绘厚涂风','高对比漫画手绘风','日式动画电影','表现主义油画风'],
   '三维卡通':['美式三维动画电影','英雄射击风格化三维'],
   '像素':['十六位复古像素风'],
   '矢量平涂':['Flash矢量卡通'],
   '主题风格':['暗黑萌系','红黑潮流波普','二次元开放世界']
  };
  const styleNames={'十六位复古像素风':'16 位复古像素','Flash矢量卡通':'矢量平涂卡通'};
  const toolNames={'消除游戏设计器':'消除关卡界面生成','三消游戏界面生成':'三消整套界面生成'};
  const toolGroups={'角色':'角色','场景':'场景与地图','界面设计':'游戏界面','图标道具':'图标与道具','后期处理':'图片编辑','风格转化':'图片编辑','动画设计':'动画与特效','视觉特效':'动画与特效','音乐音效':'音频','概念设计':'概念设计','市场宣传':'市场宣传','通用':'通用','像素美术':'像素美术'};
  const styles=new Map();
  const tools=new Map();
  for(const item of catalog){
   if(item.style&&!styles.has(item.style)){
    const group=Object.keys(styleGroups).find(key=>styleGroups[key].includes(item.style));
    styles.set(item.style,{...item,name:styleNames[item.style]||item.style,originalName:item.style,tags:[group||'主题风格']});
   }
   if(item.style){
    const tags=styles.get(item.style).tags;
    const purposeTags={'角色':'角色用途','场景':'场景用途','界面设计':'界面用途','图标道具':'图标与道具用途'};
    for(const type of item.tags){const purpose=purposeTags[type];if(purpose&&!tags.includes(purpose))tags.push(purpose)}
   }
   const base=item.name.replace(/ · [0-9]+$/,'');
   const name=toolNames[base]||base;
   if(!tools.has(name))tools.set(name,[]);
   tools.get(name).push(item);
  }
  const items=mode==='workflows'?workflowPresets.map((preset,index)=>{
   const example=catalog.find(item=>item.site==='SeaGames'&&item.name===preset.steps[0][0]);
   return {...preset,preset,cover:example?.cover,cell:example?.cell,desc:preset.output,site:'',tags:[['界面设计','角色','场景','市场宣传','界面设计'][index]]};
  }):mode==='tools'?[{name:'按原图拼合 PSD',originalName:'拼成 PSD',tags:['导出'],site:'本地',refs:1,output:'psd',desc:'从图集取件，按原界面位置组装分层文件'},
   ...Array.from(tools,([name,versions])=>{
    const primary=versions.find(item=>item.prompt&&item.prompt!=='模板 · 全能编辑')||versions[0];
    const tags=[...new Set(versions.flatMap(item=>item.tags.map(tag=>toolGroups[tag]||tag)))];
    return {...primary,name,originalName:primary.name,tags,versions};
   })]:[...board.styles.map(s=>({...s,tags:['项目风格'],site:'我的'})),...styles.values()];
  panel.replaceChildren();const bar=el('div','');bar.className='libbar';panel.append(bar);
  const search=el('input','');search.type='search';search.placeholder='搜索名称、分类或用途';search.setAttribute('aria-label',search.placeholder);
  if(mode==='styles'&&source?.src)button(bar,'收藏当前图片',()=>{if(!board.styles.some(s=>s.src===source.src))board.styles.push({name:source.name+' · '+source.id.slice(0,4),src:source.src});changed();library(mode,source)});
  const dismiss=button(bar,'×',()=>panel.hidden=true);dismiss.className='libclose';dismiss.setAttribute('aria-label','关闭');
  const filters=el('div',''),grid=el('div','');filters.className='filters';grid.className='gallery';panel.append(filters,grid);
  let tag='全部';
  async function use(item){
   if(item.preset){await addWorkflow(item.preset);return}
   if(mode==='tools'){const name=item.nodeName||item.name;const previous=recentTools.indexOf(name);if(previous>=0)recentTools.splice(previous,1);recentTools.unshift(name);recentTools.length=Math.min(12,recentTools.length)}
   let ref=source;
   if(mode==='styles'){
    let style=item.src?item:board.styles.find(s=>s.name===item.name||s.name===item.originalName);
    if(!style){const im=new Image();im.src='workflow-library/'+item.cover;await im.decode();const c=document.createElement('canvas');c.width=c.height=192;const w=im.width/8,h=im.height/8;c.getContext('2d').drawImage(im,item.cell%8*w,Math.floor(item.cell/8)*h,w,h,0,0,192,192);style={name:item.name,src:c.toDataURL()};board.styles.push(style)}
    if(source?.kind==='style'){
     source.name=style.name;source.src=style.src;changed();render()
    }else if(source?.kind==='controls'){source.style=style.name;changed();render()}
    else append('style',style.name,null,{src:style.src});
   }else {append(item.output==='psd'?'psd':(item.originalName||item.name)==='界面元素拆分'?'atlas':'template',item.nodeName||item.name,ref,{recipe:item.prompt,refs:item.refs,output:item.output,site:item.site,presentation:{cover:item.cover,cell:item.cell,hint:item.hint||item.desc,ratio:item.ratio,fixed:item.fixed,promptMode:item.promptMode}})}
   panel.hidden=true;
  }
  let versionsOpen=null;
  function draw(){
   grid.replaceChildren();
   if(versionsOpen){button(grid,'返回工具列表',()=>{versionsOpen=null;draw()});}
   const needle=search.value.trim().toLowerCase();for(const item of versionsOpen||items){if(!versionsOpen&&((tag==='最近使用'?!recentTools.includes(item.name):tag==='常用'?!commonTools.includes(item.name):tag!=='全部'&&!item.tags.includes(tag))||needle&&![item.name,item.originalName,item.site,item.desc,...item.tags,...(item.versions||[]).map(v=>v.name)].join(' ').toLowerCase().includes(needle)))continue;
    const card=el('button','');card.className='tile';card.title=item.desc||item.name;const pic=el('div','');pic.className='cover';
    if(item.src||item.cover){pic.style.backgroundImage='url("'+(item.src||'workflow-library/'+item.cover)+'")';if(!item.src&&item.cell!=null){pic.style.backgroundSize='800% 800%';pic.style.backgroundPosition=(item.cell%8)*100/7+'% '+Math.floor(item.cell/8)*100/7+'%'}}else pic.textContent=item.tags[0];
    card.append(pic,el('strong',item.name),el('small',[item.site,...item.tags].join(' · ')));grid.append(card);card.onclick=()=>{if(item.versions?.length>1){versionsOpen=item.versions.map(version=>({...version,originalName:version.name,name:version.site+' · '+version.name,nodeName:item.name}));draw();grid.scrollTop=0}else use(item).catch(e=>msg(e.message,'error'))}
   }if(!grid.children.length)grid.append(el('p','没有匹配项'))
  }
  const category=el('select','');category.setAttribute('aria-label','工具分类');
  for(const name of ['全部',...(mode==='tools'?['常用','最近使用']:[]),...new Set(items.flatMap(i=>i.tags))])category.add(new Option(name==='全部'?'全部分类':name,name));
  filters.append(search,category,dismiss);if(!bar.childElementCount)bar.remove();category.onchange=()=>{versionsOpen=null;tag=category.value;draw()};
  search.oninput=()=>{versionsOpen=null;draw()};draw();search.focus()
 }
 q('#tools').onclick=()=>library('tools',null);
 q('#styles').onclick=()=>library('styles',board.nodes.find(n=>n.id===selected));
 const context=el('div','');context.className='portmenu';context.hidden=true;view.append(context);
 view.addEventListener('contextmenu',e=>{
  if(e.ctrlKey||cutting){e.preventDefault();return}if(e.target.closest('aside,input,textarea,select,.settings'))return;
  e.preventDefault();const n=lookup(e.target.closest('article')?.dataset.id),pos=point(e.clientX,e.clientY);
  context.replaceChildren();context.hidden=false;
  const action=(label,fn)=>button(context,label,()=>{context.hidden=true;fn()});
  if(n){
   action('删除节点',()=>deleteNodes(!selected&&boxed.has(n.id)?new Set(boxed):new Set([n.id])));
   action('接下游工具',()=>menu(n));
   if(isTool(n))action('编辑模板参数',()=>{selected=n.id;render()});
   action('复制为新节点',()=>pasteNodes(selectionNodes(n),{x:n.x+30,y:n.y+30}));
   if(n.src){action('收藏图片风格',()=>library('styles',n));action('下载图片',()=>download(n.src,n.name))}
  }else{
   action('添加图片',()=>choose('image/png,image/jpeg,image/webp',f=>add(f,pos)));
   action('添加工具',()=>library('tools',null));action('浏览风格库',()=>library('styles',null));action('适应全部',fitAll)
  }
  const r=view.getBoundingClientRect();context.style.left=Math.max(0,Math.min(e.clientX-r.left,r.width-context.offsetWidth))+'px';context.style.top=Math.max(0,Math.min(e.clientY-r.top,r.height-context.offsetHeight))+'px';
 });
 window.addEventListener('pointerdown',e=>{if(!e.composedPath().includes(context))context.hidden=true;if(!e.composedPath().some(node=>node.matches?.('.portmenu,.port')))world.querySelectorAll('.output-menu').forEach(menu=>menu.remove())},true);
 dialog.addEventListener('keydown',e=>{if(e.key==='Escape')context.hidden=true});
 let space=false, hand=false;
 const rail=el('nav','');rail.id='rail';view.append(rail);
 const icon=(label,path,fn)=>{const b=button(rail,'',fn);b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';b.title=label;b.setAttribute('aria-label',label);return b};
 const pointer=icon('选择 (V)','m5 3 14 9-7 1.5-3.1 6.8z',()=>{hand=false;refreshCursor()});
 const palm=icon('平移 (H)','M8 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v5c0 4-2 7-6 7h-1c-2 0-3.5-1-5-3l-4-5a1.5 1.5 0 0 1 2-2z',()=>{hand=true;refreshCursor()});
 const undoSteps=[],redoSteps=[];
 // Copy mutable metadata; image and PSD strings are immutable and shared across steps.
 function copyState(value){
  if(Array.isArray(value))return value.map(copyState);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,copyState(v)]));
  return value
 }
 function capture(){return copyState({nodes:board.nodes,styles:board.styles})}
 let latest=capture();
 function changed(){dirty=true;if(running)return;undoSteps.push(latest);if(undoSteps.length>80)undoSteps.shift();redoSteps.length=0;latest=capture()}
 function replay(backward){
  const from=backward?undoSteps:redoSteps,to=backward?redoSteps:undoSteps;
  if(running||!from.length)return;to.push(latest);latest=from.pop();Object.assign(board,copyState(latest));boxed.clear();if(!lookup(selected))selected=null;
  dirty=true;render()
 }
 icon('适应全部','M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',fitAll);
 const minimap=el('canvas','');minimap.id='workflow-minimap';minimap.width=192;minimap.height=114;minimap.hidden=true;view.append(minimap);
 let minimapView;
 icon('小地图','M3 5h18v14H3z M6 14l4-4 4 4 4-5',()=>{minimap.hidden=!minimap.hidden;drawMinimap()});
 function drawMinimap(){
  if(minimap.hidden)return;
  const context=minimap.getContext('2d'),nodes=board.nodes;
  context.clearRect(0,0,minimap.width,minimap.height);minimapView=null;
  if(!nodes.length)return;
  const visible={x:-board.x/board.k,y:-board.y/board.k,w:view.clientWidth/board.k,h:view.clientHeight/board.k};
  const left=Math.min(visible.x,...nodes.map(n=>n.x)),top=Math.min(visible.y,...nodes.map(n=>n.y));
  const right=Math.max(visible.x+visible.w,...nodes.map(n=>n.x+260)),bottom=Math.max(visible.y+visible.h,...nodes.map(n=>n.y+260));
  const scale=Math.min(176/(right-left),98/(bottom-top));
  minimapView={left,top,scale};
  context.fillStyle='#8e80aa';for(const n of nodes)context.fillRect(8+(n.x-left)*scale,8+(n.y-top)*scale,260*scale,260*scale);
  context.strokeStyle='#d6c5ff';context.strokeRect(8+(visible.x-left)*scale,8+(visible.y-top)*scale,visible.w*scale,visible.h*scale)
 }
 minimap.onpointerdown=e=>e.stopPropagation();
 minimap.onclick=e=>{
  if(!minimapView)return;
  const {left,top,scale}=minimapView;
  board.x=view.clientWidth/2-(left+(e.offsetX-8)/scale)*board.k;
  board.y=view.clientHeight/2-(top+(e.offsetY-8)/scale)*board.k;transform()
 };

 const drawer=el('section','');drawer.id='navigator';drawer.hidden=true;
 const browse=button(view,'☷  画布元素',()=>{drawer.hidden=false;drawRows();filterBox.focus()});browse.id='browse';view.append(drawer);
 const tabs=el('nav',''),filters=el('header',''),filterBox=el('input',''),type=el('select',''),rows=el('div',''),bulk=el('div','');
 rows.id='assetrows';filterBox.type='search';filterBox.placeholder='搜索名称';type.title='筛选类型';
 for(const text of ['全部','图片','工具','结果'])type.add(new Option(text,text));
 drawer.append(tabs,filters,rows,bulk);filters.append(type,filterBox);
 let page='画布元素';const checked=new Set();
 for(const name of ['画布元素','素材库','最近生成'])button(tabs,name,()=>{page=name;filterBox.value='';type.value='全部';checked.clear();drawRows()});
 button(tabs,'×',()=>drawer.hidden=true).title='收起面板';
 const batch=button(bulk,'下载所选',()=>{for(const n of board.nodes)if(checked.has(n.id)&&(n.psd||n.src))download(n.psd||n.src,n.name+(n.psd?'.psd':'.png'))});
 function locate(n){selected=n.id;render();const card=Array.from(world.querySelectorAll('article')).find(a=>a.dataset.id===n.id);if(!card)return;
 const available=view.clientWidth-drawer.offsetWidth-26;if(available<280)drawer.hidden=true;
 const width=drawer.hidden?view.clientWidth:available;board.k=Math.min(1,width/(card.offsetWidth+40),view.clientHeight/(card.offsetHeight+85));board.x=(width-card.offsetWidth*board.k)/2-n.x*board.k;board.y=(view.clientHeight-card.offsetHeight*board.k)/2-n.y*board.k;transform()}
 function drawRows(){if(drawer.hidden)return;rows.replaceChildren();
 for(const b of tabs.children)b.setAttribute('aria-selected',String(b.textContent===page));
 type.hidden=page!=='画布元素';bulk.hidden=page==='素材库';batch.disabled=!checked.size;
 const items=page==='素材库'?board.styles:page==='最近生成'?board.nodes.filter(n=>n.kind==='result').reverse():board.nodes;
 for(const n of items){const kind=n.kind==='result'?'结果':n.kind&&isTool(n)?'工具':'图片';
 if(!n.name.includes(filterBox.value)||!type.hidden&&type.value!=='全部'&&type.value!==kind)continue;
 const row=el('div','');row.className='assetrow';rows.append(row);
 if(!bulk.hidden){const box=el('input','');box.type='checkbox';box.disabled=!(n.src||n.psd);box.checked=checked.has(n.id);box.setAttribute('aria-label','选择 '+n.name);box.onchange=()=>{if(box.checked)checked.add(n.id);else checked.delete(n.id);batch.disabled=!checked.size};row.append(box)}
 const thumb=el(n.src?'img':'i',n.src?'':'◇');if(n.src)thumb.src=n.src;row.append(thumb);
 const use=()=>{if(page==='素材库'){const p=pastePosition();append('image',n.name,null,{...p,src:n.src});drawer.hidden=true}else locate(n)};
 button(row,n.name,use).className='name';button(row,page==='素材库'?'＋':'⌖',use).title=page==='素材库'?'添加到画布':'定位到节点';
 if(page==='最近生成'&&n.src)button(row,'＋',()=>{drawer.hidden=true;library('tools',n)}).title='连接下一个工具';
 }if(!rows.childElementCount)rows.append(el('small',filterBox.value?'没有匹配项':page==='素材库'?'收藏的项目风格显示在这里':'暂无节点'))}
 filterBox.oninput=type.onchange=drawRows;
 drawer.onpointerdown=rail.onpointerdown=browse.onpointerdown=e=>e.stopPropagation();
 document.addEventListener('pointerdown',e=>{if(!e.composedPath().includes(drawer)&&!e.composedPath().includes(browse))drawer.hidden=true},true);
 view.tabIndex=0;
 const inField=t=>t?.closest?.('textarea,input,select,[contenteditable=true]');
 const refreshCursor=()=>{view.style.cursor=space||hand?'grab':'';pointer.setAttribute('aria-pressed',String(!hand&&!space));palm.setAttribute('aria-pressed',String(hand||space))};refreshCursor();
 function resetPan(){space=false;gesture=null;refreshCursor()}
 window.addEventListener('blur',resetPan);
 function selectCard(card){boxed.clear();world.querySelectorAll('.boxed').forEach(a=>a.classList.remove('boxed'));selected=card.dataset.id;world.querySelectorAll('article').forEach(a=>a.classList.toggle('selected',a===card))}
 let cutting=false,stroke=null;
 function cross(a,b,c){return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)}
 function intersects(a,b,c,d){
  for(const axis of ['x','y'])if(Math.max(a[axis],b[axis])<Math.min(c[axis],d[axis])||Math.max(c[axis],d[axis])<Math.min(a[axis],b[axis]))return false;
  return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0;
 }
 function trackStroke(e){
  const g=stroke,p=point(e.clientX,e.clientY),a=g.start;
  if(g.cut){
   const prev=g.last;if(prev.x===p.x&&prev.y===p.y)return;
   g.path.setAttribute('d',g.path.getAttribute('d')+' L'+p.x+' '+p.y);
   for(const n of board.nodes){const from=lookup(n.parent);if(from&&intersects(prev,p,{x:from.x+260,y:from.y+130},{x:n.x,y:n.y+130}))g.hits.add(n)}
  }else{
   const left=Math.min(a.x,p.x),top=Math.min(a.y,p.y),right=Math.max(a.x,p.x),bottom=Math.max(a.y,p.y);
   Object.assign(g.overlay.style,{left:left+'px',top:top+'px',width:right-left+'px',height:bottom-top+'px'});
   boxed.clear();for(const card of world.querySelectorAll('article')){const n=lookup(card.dataset.id),hit=right>left&&bottom>top&&n.x<right&&n.x+card.offsetWidth>left&&n.y<bottom&&n.y+card.offsetHeight>top;card.classList.toggle('boxed',hit);if(hit)boxed.add(n.id)}
  }
  g.last=p
 }
 function finishStroke(e){if(!stroke||e.pointerId!==stroke.id)return;const g=stroke;
  if(e.type==='pointerup')trackStroke(e);
  if(g.cut&&e.type==='pointerup'&&g.hits.size){for(const n of g.hits){if(n.kind==='result')n.detachedFrom=n.parent;delete n.parent}changed();render()}
  g.overlay.remove();stroke=null;cutting=false;refreshCursor()
 }
 view.addEventListener('pointerup',finishStroke);view.addEventListener('pointercancel',finishStroke);
 view.onpointerdown=e=>{
  if(e.target.closest('aside,.settings,.portmenu,.canvas-library-actions'))return;
  const card=e.target.closest('article');
  const pan=e.button===1||e.button===0&&(space||hand);
  if(stroke)return;
  const cut=e.ctrlKey&&e.button===2;
  if(cut||!pan&&e.button===0&&!card){
   e.preventDefault();view.focus({preventScroll:true});context.hidden=true;
   selected=null;boxed.clear();render();const start=point(e.clientX,e.clientY);
   const overlay=cut?document.createElementNS('http://www.w3.org/2000/svg','svg'):el('div','');
   stroke={cut,id:e.pointerId,start,last:start,overlay,hits:new Set()};
   if(cut){cutting=true;overlay.setAttribute('width','1');overlay.setAttribute('height','1');const path=document.createElementNS(overlay.namespaceURI,'path');path.setAttribute('d','M'+start.x+' '+start.y);path.setAttribute('fill','none');path.setAttribute('stroke','#ff8c84');path.setAttribute('vector-effect','non-scaling-stroke');path.setAttribute('stroke-width','2');overlay.append(path);stroke.path=path}else overlay.className='marquee';
   world.append(overlay);view.setPointerCapture(e.pointerId);trackStroke(e);return
  }
  if(!pan){
   if(e.button!==0)return;
   if(card){selectCard(card)}
   else if(selected){selected=null;render()}
   if(!e.target.closest('.preview,.toolbox')&&(e.target.closest('button,select,input,textarea')||card&&e.target.tagName!=='B'&&!e.target.closest('.sourcebody')))return
  }
  e.preventDefault();view.focus({preventScroll:true});
  gesture={action:!pan&&e.target.closest('.preview,.toolbox'),moved:false,before:card?{x:lookup(card.dataset.id).x,y:lookup(card.dataset.id).y}:null,node:!pan&&card?lookup(card.dataset.id):null,x:e.clientX,y:e.clientY};
  view.setPointerCapture(e.pointerId);view.style.cursor='grabbing'
 };
 view.onauxclick=e=>{if(e.button===1)e.preventDefault()};
 view.onpointermove=e=>{if(stroke){if(e.pointerId===stroke.id)trackStroke(e);return}if(!gesture)return;if(gesture.action&&!gesture.moved&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)<4)return;gesture.moved=true;const obj=gesture.node||board,factor=gesture.node?board.k:1;obj.x+=(e.clientX-gesture.x)/factor;obj.y+=(e.clientY-gesture.y)/factor;gesture.x=e.clientX;gesture.y=e.clientY;if(gesture.node)render();else transform()};
 view.addEventListener('pointerup',()=>{if(gesture?.action&&!gesture.moved)gesture.action.click()});
 view.onlostpointercapture=e=>{if(stroke)finishStroke(e);const n=gesture?.node,before=gesture?.before;if(n&&before&&(before.x!==n.x||before.y!==n.y)){changed()}gesture=null;refreshCursor()};
 view.addEventListener('wheel',e=>{
  if(e.target.closest('#navigator,#rail,aside,.settings,.portmenu,textarea,select'))return;
  e.preventDefault();
  const unit=e.deltaMode===1?16:e.deltaMode===2?view.clientHeight:1;
  if(e.ctrlKey||e.metaKey){
   const p=point(e.clientX,e.clientY),old=board.k;
   board.k=Math.max(.002,Math.min(8,old*Math.exp(-e.deltaY*unit*.002)));
   board.x+=p.x*(old-board.k);board.y+=p.y*(old-board.k)
  }else if(e.shiftKey){board.x-=(e.deltaX||e.deltaY)*unit}
  else{board.x-=e.deltaX*unit;board.y-=e.deltaY*unit}
  transform()
 },{passive:false});
 function canvasActive(){return !dialog.hidden&&q('aside').hidden&&!document.querySelector('dialog[open]')}
 function pastePosition(){
  const r=view.getBoundingClientRect(),p=point(r.left+r.width/2,r.top+r.height/2);
  p.x-=130;p.y-=130;
  while(board.nodes.some(n=>Math.abs(n.x-p.x)<4&&Math.abs(n.y-p.y)<4)){p.x+=24;p.y+=24}
  return p
 }
 const nodeMime='application/x-shijie-nodes';
 let copiedNodes=null;
 function selectionNodes(node=lookup(selected)){
  return node&&!boxed.has(node.id)?[node]:board.nodes.filter(n=>boxed.has(n.id))
 }
 function pasteNodes(nodes,pos=pastePosition()){
  if(!Array.isArray(nodes)||!nodes.length||nodes.some(n=>!n||!n.id||!Number.isFinite(n.x)||!Number.isFinite(n.y)))return false;
  const copies=structuredClone(nodes),ids=new Map(copies.map(n=>[n.id,crypto.randomUUID()]));
  const left=Math.min(...copies.map(n=>n.x)),top=Math.min(...copies.map(n=>n.y));
  for(const n of copies){
   n.id=ids.get(n.id);if(n.workflowSteps)n.workflowSteps=n.workflowSteps.map(id=>ids.get(id)).filter(Boolean);n.parent=ids.get(n.parent);n.detachedFrom=ids.get(n.detachedFrom);n.x+=pos.x-left;n.y+=pos.y-top;
   if(n.busy){n.busy=false;n.status='待生成'}
  }
  board.nodes.push(...copies);boxed.clear();selected=copies.length===1?copies[0].id:null;
  if(!selected)for(const n of copies)boxed.add(n.id);
  changed();render();return true
 }
 window.addEventListener('paste',e=>{
  if(!canvasActive())return;
  const target=e.composedPath()[0];
  if(inField(target)){e.stopPropagation();return}
  e.stopPropagation();
  const data=e.clipboardData;
  const raw=data?.getData(nodeMime);
  if(raw){try{if(pasteNodes(JSON.parse(raw))){e.preventDefault();return}}catch{}}
  const html=data?.getData('text/html')||'';
  if(copiedNodes&&html.includes(copiedNodes.token)){e.preventDefault();pasteNodes(copiedNodes.nodes);return}
  const files=Array.from(data?.items||[]).filter(it=>it.kind==='file'&&it.type.startsWith('image/')).map(it=>it.getAsFile()).filter(Boolean);
  if(!files.length)files.push(...Array.from(data?.files||[]).filter(f=>f.type.startsWith('image/')));
  const dest=lookup(selected);
  if(files.length){
   e.preventDefault();
   (async()=>{for(const [i,file] of files.entries())await add(file,pastePosition(),i===0&&(dest?.kind==='input'||dest?.workflowSteps)?dest:null)})().catch(err=>msg(err.message,'error'));return
  }
  const payload=data?.getData('application/x-shijie-image');
  if(payload){try{const {src,name}=JSON.parse(payload);if(/^data:image\/(png|jpeg|webp);base64,/.test(src)){e.preventDefault();append('image',name,null,{src,...pastePosition()})}}catch{}}
 },true);
 window.addEventListener('copy',e=>{
  const nodes=selectionNodes();
  if(!canvasActive()||!nodes.length||inField(e.composedPath()[0]))return;
  e.stopPropagation();e.preventDefault();
  copiedNodes={token:crypto.randomUUID(),nodes:structuredClone(nodes)};
  e.clipboardData.setData(nodeMime,JSON.stringify(nodes));
  const n=nodes.length===1?nodes[0]:null,img=n?.src?new Image():null;
  const element=img||document.createElement('span');
  element.dataset.workflowCopy=copiedNodes.token;
  if(img)img.src=n.src;else element.textContent=nodes.map(n=>n.name).join('、');
  const html=element.outerHTML;e.clipboardData.setData('text/html',html);
  if(img&&navigator.clipboard?.write&&window.ClipboardItem){
   const png=(async()=>{await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('图片转换失败')),'image/png'))})();
   navigator.clipboard.write([new ClipboardItem({'image/png':png,'text/html':new Blob([html],{type:'text/html'})})]).catch(()=>msg('已复制画布图片，系统图片剪贴板不可用'))
  }
 },true);
 window.addEventListener('keydown',e=>{
  if(!canvasActive())return;
  const t=e.composedPath()[0];
  const editor=t.closest?.('.workflow-layer-editor');
  if(editor&&(e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.stopImmediatePropagation();editor.onkeydown(e);return}
  if(inField(t)){e.stopPropagation();return}
  const key=e.key.toLowerCase();
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(key)){e.preventDefault();e.stopImmediatePropagation();replay(key==='z'&&!e.shiftKey);return}
  if((e.ctrlKey||e.metaKey)&&['c','v'].includes(key)){e.stopPropagation();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(key==='delete'||key==='x'){const ids=selected?new Set([selected]):new Set(boxed);if(ids.size){e.preventDefault();e.stopImmediatePropagation();deleteNodes(ids)}return}
  if((key==='f'||key==='j')&&!selected&&boxed.size===2){e.preventDefault();e.stopImmediatePropagation();
   const [a,b]=board.nodes.filter(n=>boxed.has(n.id)).sort((a,b)=>a.x-b.x);
   if(canLink(a,b)&&(!b.parent||e.shiftKey))link(a,b);else if(canLink(b,a)&&(!a.parent||e.shiftKey))link(b,a);else msg('所选节点没有兼容的连接口');return
  }
  if(e.code==='Space'&&t.closest?.('button,summary,a'))return;
  if(e.code==='Space'||key==='h'||key==='v'){
   e.preventDefault();e.stopPropagation();
   if(e.code==='Space')space=true;else hand=key==='h';refreshCursor()
  }
 },true);
 window.addEventListener('keyup',e=>{if(space&&e.code==='Space'){space=false;refreshCursor();e.stopPropagation()}},true);
 function fitAll(){
  const elements=world.querySelectorAll('article,article *');
  const bounds=Array.from(elements,e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
  if(!bounds.length)return;
  const origin=world.getBoundingClientRect(),scale=board.k;
  const left=(Math.min(...bounds.map(r=>r.left))-origin.left)/scale;
  const top=(Math.min(...bounds.map(r=>r.top))-origin.top)/scale;
  const width=(Math.max(...bounds.map(r=>r.right))-origin.left)/scale-left;
  const height=(Math.max(...bounds.map(r=>r.bottom))-origin.top)/scale-top;
  board.k=Math.min(1,Math.max(1,view.clientWidth-Math.min(144,view.clientWidth*.18))/width,Math.max(1,view.clientHeight-72)/height);
  board.x=(view.clientWidth-width*board.k)/2-left*board.k;
  board.y=(view.clientHeight-height*board.k)/2-top*board.k;
  transform()
 }
 let projectFile=null, diskDocument=null, saving=false;
 const restoreKey='workflow-last-saved';
 async function rememberBoard(snapshot){
  try{
   const store=await caches.open('workflow-open-documents');
   const key=sessionStorage.getItem(restoreKey)||new URL('workflow-session/'+crypto.randomUUID(),location.href).href;
   await store.put(key,new Response(snapshot));sessionStorage.setItem(restoreKey,key);sessionStorage.removeItem(restoreKey+'-storage');
  }catch{try{const key=sessionStorage.getItem(restoreKey)||crypto.randomUUID();await directoryHandle(snapshot,'snapshot:'+key);sessionStorage.setItem(restoreKey,key);sessionStorage.setItem(restoreKey+'-storage','idb')}catch{msg('浏览器未能记录刷新恢复点，请保留画布文件','error')}}
 }
 const diskKey='workflow-open-disk-file';
 function rememberDisk(name){if(name){sessionStorage.setItem(diskKey,name);localStorage.setItem(diskKey,name)}else{sessionStorage.setItem(diskKey,'');localStorage.removeItem(diskKey)}}
 const handleStore=new Promise(resolve=>{
  const open=indexedDB.open('workflow-library-settings',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('handles');
  open.onerror=()=>resolve(null);open.onsuccess=()=>resolve(open.result)
 });
 async function directoryHandle(value,key='directory'){
  const db=await handleStore;if(!db)return null;
  return new Promise((resolve,reject)=>{const tx=db.transaction('handles',value?'readwrite':'readonly'),store=tx.objectStore('handles');
   const req=value?store.put(value,key):store.get(key);tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error)})
 }
 async function restoreBoard(){
  const file=sessionStorage.getItem(diskKey)??localStorage.getItem(diskKey);
  if(file){try{if(await loadBoard(await diskLibrary(file),null,true))return}catch{msg('暂时无法读取上次打开的磁盘画布，正在检查恢复点')}}
  const key=sessionStorage.getItem(restoreKey);if(!key)return;
  try{if(sessionStorage.getItem(restoreKey+'-storage')==='idb'){const snapshot=await directoryHandle(null,'snapshot:'+key);if(snapshot)await loadBoard(new Response(snapshot),null,true);return}const saved=await(await caches.open('workflow-open-documents')).match(key);
   if(saved&&!board.nodes.length&&!dirty)await loadBoard(saved,null,true)
  }catch{msg('请通过打开工程重新载入画布')}
 }

 async function saveBoard(){
  if(saving)return;saving=true;
  const fileName=(board.name||'工作流画布')+'.workflow.json';
  try{
   if(diskDocument?.version||(!diskDocument&&!projectFile)){
    const name=diskDocument?.name||((board.name||'工作流画布 '+new Date().toISOString().replace(/[:.]/g,'-'))+'.workflow.json');
    const snapshot=JSON.stringify(board);
    let saved;try{saved=await ShijieSmartSplit.workflowLibrary(name,{method:'PUT',body:'{"version":'+JSON.stringify(diskDocument?.version??null)+',"board":'+snapshot+'}'})}catch(error){if(error.status!==405)throw error}
    if(saved){
    diskDocument={name,version:saved.version};dirty=JSON.stringify(board)!==snapshot;rememberDisk(name);await rememberBoard(snapshot);msg('已保存','success');return}
   }
   const handle=projectFile||(window.showSaveFilePicker?await window.showSaveFilePicker({suggestedName:fileName,types:[{description:'工作流画布',accept:{'application/json':['.json']}}]}):null);
   const snapshot=JSON.stringify(board);
   if(handle){const writer=await handle.createWritable();await writer.write(snapshot);await writer.close();projectFile=handle;dirty=JSON.stringify(board)!==snapshot;diskDocument=null;rememberDisk(null);await rememberBoard(snapshot);msg('已保存','success')}
   else{const url=URL.createObjectURL(new Blob([snapshot],{type:'application/json'}));download(url,fileName);setTimeout(()=>URL.revokeObjectURL(url),60000);msg('已请求下载画布文件','success');await rememberBoard(snapshot)}
  }catch(error){if(error.name!=='AbortError')msg('保存画布失败：'+error.message,'error')}finally{saving=false}
 };
 async function confirmBoardSwitch(refresh=false){
  const prompt=el('dialog','');prompt.className='studio-dialog workflow-switch-confirm';prompt.setAttribute('aria-label','切换画布工程');
  prompt.innerHTML='<header><h2>切换画布工程</h2></header><div class="studio-dialog-body"><p>当前画布有未保存的修改。<br>切换前要保存吗？</p><footer><button value="stay" autofocus>继续编辑</button><button value="discard">放弃修改</button><button value="save" class="primary">保存工程并离开</button></footer></div>';
  if(refresh){prompt.setAttribute('aria-label','刷新画布');prompt.querySelector('h2').textContent='刷新画布';prompt.querySelector('p').textContent='当前画布有未保存的修改。刷新前要保存吗？';prompt.querySelector('.primary').textContent='保存并刷新'}
  document.body.append(prompt);
  const choice=await new Promise(resolve=>{
   prompt.onclose=()=>resolve(prompt.returnValue);
   prompt.onclick=e=>{const btn=e.target.closest('button');if(btn)prompt.close(btn.value);else if(e.target===prompt){const r=prompt.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)prompt.close('stay')}};
   prompt.showModal();
  });
  prompt.remove();
  if(choice==='discard')return true;
  if(choice==='save'){await saveBoard();if(!dirty)return true}
  if(!refresh&&boardLibrary.open)boardLibrary.close();
  return false;
 }
 async function loadBoard(f,handle=null,restoring=false){let snapshot=await f.text();if(restoring&&(dirty||board.nodes.length))return;let b=JSON.parse(snapshot);if(b.format!=='workflow-1'||!Array.isArray(b.nodes)||!Array.isArray(b.styles)||![b.x,b.y,b.k].every(Number.isFinite)||b.k<=0||b.nodes.some(n=>!n||!Number.isFinite(n.x)||!Number.isFinite(n.y)||!n.id||n.src&&!/^data:image\/(png|jpeg|webp);base64,/.test(n.src)))throw Error('画布文件格式无效');if(dirty&&!(await confirmBoardSwitch()))return;if(dirty===false&&handle&&projectFile&&(handle===projectFile||typeof handle.isSameEntry==='function'&&await handle.isSameEntry(projectFile))){snapshot=await (await handle.getFile()).text();b=JSON.parse(snapshot)}if(!dirty&&f.diskDocument&&diskDocument?.name===f.diskDocument.name&&diskDocument.version!==f.diskDocument.version){f=await diskLibrary(f.diskDocument.name);snapshot=await f.text();b=JSON.parse(snapshot)}diskDocument=f.diskDocument||null;projectFile=handle;undoSteps.length=redoSteps.length=0;checked.clear();drawer.hidden=true;boxed.clear();board=b;board.nodes.forEach(n=>{if(n.busy){n.busy=false;n.status='上次任务未结束'}});latest=capture();selected=null;dirty=false;render();if(!restoring)await rememberBoard(snapshot);return true};
 let refreshing=false;
 window.addEventListener('keydown',async e=>{
  if(dialog.hidden||!(e.key==='F5'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='r')))return;
  if(!dirty&&!running&&!saving)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(running||saving)return msg('请等待当前任务完成');
  if(refreshing||document.querySelector('.workflow-switch-confirm[open]'))return;
  refreshing=true;
  try{if(await confirmBoardSwitch(true)){dirty=false;location.reload()}}finally{refreshing=false}
 },true);
 window.addEventListener('beforeunload',e=>{if(dirty||running){e.preventDefault();e.returnValue=''}});
 const header=nav.closest('.app-header');
 const modeStyle=document.createElement('style');
 modeStyle.textContent='.app-header.workflow-active [aria-label="工程管理"],.app-header.workflow-active #open-project,.app-header.workflow-active #save-project,.app-header.workflow-active #clear-image,.app-header.workflow-active #tab-export{display:none}';document.head.append(modeStyle);
 modeStyle.textContent+=`
 dialog.workflow-assembly{box-sizing:border-box;border-radius:16px;max-height:94vh;overflow:auto}
 .workflow-assembly header,.workflow-assembly footer,.workflow-assembly footer div{display:flex;align-items:center;gap:8px}
 .workflow-assembly header{justify-content:space-between}.workflow-assembly header strong{font-size:18px}.workflow-assembly header button{font-size:18px}
 .workflow-assembly footer{border-top:1px solid #41424c;padding-top:12px;margin-top:14px;flex-wrap:wrap}
 .workflow-assembly footer input{width:150px;margin:0}.workflow-assembly footer select{max-width:170px}.workflow-assembly footer div[hidden]{display:none}
 .workflow-assembly footer div:last-child{margin-left:auto}.workflow-assembly footer button:last-child:not(:first-child){white-space:nowrap}
 .workflow-assembly footer div:last-child button:last-child{background:#654d90;border-color:#78639c}
 .studio-dialog.workflow-switch-confirm{box-sizing:border-box;width:min(420px,calc(100vw - 32px));min-width:0;overflow:auto}
 .workflow-switch-confirm>header{padding:24px 24px 20px}
 .workflow-switch-confirm h2{margin:0}
 .workflow-switch-confirm .studio-dialog-body{padding:22px 24px 24px;max-height:none}
 .workflow-switch-confirm p{margin:0;line-height:1.8}
 .studio-dialog.workflow-switch-confirm footer{justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-top:28px;padding-top:18px}
 @media(max-width:390px){.studio-dialog.workflow-switch-confirm footer{display:grid;grid-template-columns:1fr 1fr}.workflow-switch-confirm footer .primary{grid-column:1/-1}}
 `;
 const controls=document.createElement('div');controls.className='workflow-project-actions';
 const management=header.querySelector('[aria-label="工程管理"]')||header.querySelector('#open-project')?.parentElement;
 (management||nav).after(controls);
 modeStyle.textContent+='.workflow-project-actions{display:none}.workflow-active .workflow-project-actions{display:flex;gap:6px;align-items:center;margin-left:auto}';

 const boardLibrary=document.createElement('dialog');
 boardLibrary.className='studio-dialog studio-project-library-dialog';boardLibrary.setAttribute('aria-label','打开画布工程');boardLibrary.setAttribute('closedby','any');document.body.append(boardLibrary);
 boardLibrary.setAttribute('aria-label','画布项目');boardLibrary.classList.add('workflow-project-page');
 modeStyle.textContent+=`
 .workflow-project-page[open]{position:fixed;inset:var(--project-top) 0 0;box-sizing:border-box;width:100%;max-width:none;height:auto;max-height:none;margin:0;padding:32px max(5vw,24px);background:#181922;border:0;border-radius:0;box-shadow:none;overflow:auto;z-index:110}
 .workflow-project-page>header,.workflow-project-page .studio-dialog-body{max-width:1420px;margin:auto;padding:12px 0;background:transparent;max-height:none;overflow:visible}
 .workflow-project-page>header{display:flex;align-items:center;gap:12px;border:0}.workflow-project-page h2{margin:0;margin-right:auto}
 .workflow-project-page .studio-project-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(210px,100%),1fr));gap:18px}
 .workflow-project-page .studio-project-art{height:auto;aspect-ratio:16/9}.workflow-project-page details{margin:12px 0;color:#b6aec6}.workflow-project-page summary{cursor:pointer}.workflow-project-page .studio-project-location{margin-top:10px}
 `;
 modeStyle.textContent+=`
 .studio-dialog.workflow-project-page[open]{inset:0;margin:auto;width:min(900px,calc(100vw - 32px));height:min(620px,calc(100dvh - 32px));max-height:none;display:flex;flex-direction:column;overflow:hidden;background:#181a23;padding:24px;border:1px solid #454557;border-radius:16px;box-shadow:0 20px 80px #0008}
 .studio-dialog.workflow-project-page::backdrop{background:#0c0d1480}
 .studio-dialog.workflow-project-page>header{flex:none;width:100%}
 .studio-dialog.workflow-project-page>.studio-dialog-body{flex:1;min-height:0;width:100%;margin:0;overflow:auto}
 .workflow-project-page .asset-controls{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
 .workflow-project-page .asset-controls button[aria-pressed=true]{background:#4d3d68}
 .workflow-project-page .asset-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
 .workflow-project-page .asset-actions button{font-size:12px}
 .workflow-project-page .studio-project-art img{width:100%;height:100%;object-fit:contain}
 .workflow-project-page .studio-project-grid{grid-template-columns:repeat(auto-fill,minmax(min(205px,100%),1fr))}

 .studio-dialog.workflow-project-page>header{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:0 0 22px;border:0}
 .workflow-project-page>header h2{flex:none;white-space:nowrap;font-size:24px;letter-spacing:.02em}
 .workflow-project-page>header input[type=search]{flex:0 1 220px;width:min(220px,100%);min-width:0;margin:0}
 .workflow-project-page>header button{flex:none;white-space:nowrap}
 .workflow-project-page .studio-dialog-body{padding:0}
 .workflow-project-page .studio-project-grid{grid-template-columns:repeat(auto-fill,minmax(min(240px,100%),1fr));gap:22px}
 .workflow-project-page .studio-project-card{align-self:start;background:transparent;border:0;border-radius:0;overflow:visible}
 .workflow-project-page .studio-project-art{box-sizing:border-box;width:100%;height:auto;padding:6px;aspect-ratio:16/9;background:#24262e;border:1px solid #383a44;border-radius:12px;overflow:hidden}
 .workflow-project-page .studio-project-open>strong,.workflow-project-page .studio-project-open>small{display:block;padding:0;margin:9px 0 0}
 .workflow-project-page .studio-project-open>small{margin-top:4px;color:#989aa8}
 .workflow-project-page .studio-project-open:hover .studio-project-art{border-color:#9583bf}
 .workflow-project-page button.project-create{display:grid;place-content:center;justify-items:center;gap:9px;aspect-ratio:16/9;width:100%;background:#202128;border:1px dashed #4e505e;border-radius:12px}
 .workflow-project-page .project-create::before{content:'+';font:300 26px/1 sans-serif;color:#c6b5ea}
 .workflow-project-page .project-create:hover{background:#292730}
 .workflow-project-page [role=status]{color:#a4a5b2;margin:0 0 16px}
 .workflow-project-page details{margin:28px 0 0;font-size:12px}
 `;
 boardLibrary.innerHTML=`<header><h2>画布项目</h2><input type="search" placeholder="搜索项目"><button id="import-board">导入画布</button><button id="dismiss">返回画布</button></header>
 <div class="studio-dialog-body"><p role="status"></p><h3 hidden>项目 <small></small></h3><div class="studio-project-grid"></div></div>`;
 const list=boardLibrary.querySelector('.studio-project-grid'),search=boardLibrary.querySelector('[type=search]'),status=boardLibrary.querySelector('[role=status]');
 async function diskLibrary(name){
  const data=await ShijieSmartSplit.workflowLibrary(name);
  const response=new Response(JSON.stringify(name&&data.board?data.board:data));if(name)response.diskDocument={name,version:data.version};return response

 }
 let boardEntries=[],listRevision=0;
 let managingBoard=false;
 async function manageBoard(file,title,action){
  if(running||saving||managingBoard)return;
  const deleting=action==='删除';
  if(deleting&&diskDocument?.name===file.name&&dirty){status.textContent='当前画布有未保存修改，请先保存再删除。';return}
  managingBoard=true;
  const prompt=el('dialog','');
  try{
   const source=await file.read();
   prompt.className='studio-dialog workflow-switch-confirm';
   prompt.setAttribute('aria-label',action+'画布');
   prompt.innerHTML='<header><h2></h2></header><form method="dialog" class="studio-dialog-body"><p></p><label>项目名称 <input required></label><footer><button value="cancel" formnovalidate>取消</button><button class="primary" value="apply"></button></footer></form>';
   prompt.querySelector('h2').textContent=action+'画布';
   const input=prompt.querySelector('input');
   input.value=action==='创建副本'?title+' 副本':title;
   input.required=!deleting;
   input.closest('label').hidden=deleting;
   prompt.querySelector('p').textContent=deleting?'永久删除「'+title+'」？此操作无法撤销。':'';
   prompt.querySelector('.primary').textContent=action;
   (deleting?prompt.querySelector('[value=cancel]'):input).autofocus=true;
   document.body.append(prompt);
   const choice=await new Promise(resolve=>{prompt.onclose=()=>resolve(prompt.returnValue);prompt.showModal()});
   if(choice!=='apply')return;
   const name=input.value.trim()+'.workflow.json';
   if(!deleting&&!input.value.trim())throw Error('请输入项目名称');
   if(action==='重命名'&&name===file.name)return;
   if(action==='创建副本'){
    const board=await source.json();
    await ShijieSmartSplit.workflowLibrary(name,{method:'PUT',body:JSON.stringify({version:null,board})});
   }else{
    const result=await ShijieSmartSplit.workflowLibrary(file.name,{method:deleting?'DELETE':'PATCH',body:JSON.stringify({name,version:source.diskDocument.version})});
    if(diskDocument?.name===file.name){
     if(deleting){
      rememberDisk(null);
      await loadBoard(new Blob([JSON.stringify({format:'workflow-1',nodes:[],styles:[],x:60,y:70,k:1})]));
     }else{
      diskDocument={name,version:result.version};rememberDisk(name);
     }
    }else if((sessionStorage.getItem(diskKey)??localStorage.getItem(diskKey))===file.name)rememberDisk(deleting?null:name);
   }
   await showFiles();
   const listStatus=status.textContent;
   const success=action+'成功';
   status.textContent=success;
   setTimeout(()=>{if(status.textContent===success)status.textContent=listStatus},1500);
  }catch(e){status.textContent=action+'失败 · '+e.message}
  finally{prompt.remove();managingBoard=false}
 }
 const previewObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){previewObserver.unobserve(entry.target);entry.target.loadCover()}},{root:boardLibrary.querySelector('.studio-dialog-body')});
 function drawBoards(){
  previewObserver.disconnect();list.replaceChildren();
  const matches=boardEntries.filter(f=>f.name.toLowerCase().includes(search.value.trim().toLowerCase()));
  boardLibrary.querySelector('h3 small').textContent=matches.length;
  const create=button(list,'新建画布项目',async()=>{
   if(dirty&&!(await confirmBoardSwitch()))return;
   const fresh={format:'workflow-1',nodes:[],styles:[],x:60,y:70,k:1};
   board=fresh;diskDocument=null;projectFile=null;selected=null;boxed.clear();checked.clear();
   undoSteps.length=redoSteps.length=0;latest=capture();dirty=true;drawer.hidden=true;render();boardLibrary.close()
  });create.className='studio-project-card project-create';
  for(const f of matches){
   const title=f.name.slice(0,-'.workflow.json'.length),card=el('article','');card.className='studio-project-card';
   const open=button(card,'',async()=>{try{if(await loadBoard(await f.read(),f.handle)){rememberDisk(f.handle?null:f.name);msg('已打开画布','success');boardLibrary.close()}}catch(e){status.textContent=e.message}});
   open.className='studio-project-open';open.setAttribute('aria-label','打开画布 '+title);
   const art=el('span','');art.className='studio-project-art';const details=el('small','画布工程');open.append(art,el('strong',title),details);
   const actions=el('div','');actions.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin-top:8px';
   for(const action of ['重命名','创建副本','删除']){
    const control=button(actions,action,()=>manageBoard(f,title,action));
    control.setAttribute('aria-label',action+' '+title);
   }
   card.append(actions);list.append(card);
   card.loadCover=async()=>{try{const file=await f.read(),doc=JSON.parse(await file.text());if(!card.isConnected)return;
    const source=doc.nodes?.slice().reverse().find(n=>typeof n.src==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(n.src));
    if(source){const cover=new Image();cover.alt='';cover.style.cssText='width:100%;height:100%;object-fit:contain';cover.src=source.src;art.append(cover)}else art.textContent='暂无封面';
    details.textContent='画布工程 · '+doc.nodes.length+' 个节点';
   }catch{art.textContent='封面暂不可用'}};previewObserver.observe(card)
  }
  if(!matches.length)list.append(el('p',search.value?'没有匹配的画布':'此目录暂无画布工程'))
 }
 async function showFiles(){
  const rev=++listRevision;
  try{
   const data=await(await diskLibrary()).json();
   if(rev!==listRevision)return;
   const files=data.files.map(name=>({name,read:()=>diskLibrary(name)}));
   boardEntries=files.sort((a,b)=>a.name.localeCompare(b.name));
   status.textContent='已连接 · '+files.length+' 个本地画布工程';drawBoards()
  }catch(e){if(rev===listRevision){if(!boardEntries.length){list.replaceChildren();boardLibrary.querySelector('h3 small').textContent='—'}status.textContent='暂未能读取工程目录。'+e.message}}
 }
 search.oninput=drawBoards;
 boardLibrary.querySelector('#dismiss').onclick=()=>boardLibrary.close();
 boardLibrary.querySelector('#import-board').onclick=()=>choose('.json',async f=>{if(await loadBoard(f)){rememberDisk(null);boardLibrary.close()}});
 q('#projects').onclick=()=>{if(running||saving)return msg('请等待当前任务完成');if(!boardLibrary.open)boardLibrary.showModal();sessionStorage.setItem('workflow-project-page','open');showFiles()};
 function dismissOutside(event){
  if(event.target!==event.currentTarget)return;
  const rect=event.currentTarget.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)event.currentTarget.close()
 }
 boardLibrary.addEventListener('click',dismissOutside);
 const assetLibrary=el('dialog','');assetLibrary.className=boardLibrary.className;
 assetLibrary.setAttribute('aria-label','画布资产');document.body.append(assetLibrary);
 assetLibrary.addEventListener('click',dismissOutside);
 assetLibrary.innerHTML=`<header><h2>画布资产</h2><input type="search" placeholder="搜索资产" aria-label="搜索资产"><button type="button" aria-label="关闭资产">关闭</button></header><div class="studio-dialog-body"><div class="asset-controls"></div><div class="studio-project-grid"></div></div>`;
 const assetSearch=assetLibrary.querySelector('input'),assetTabs=assetLibrary.querySelector('.asset-controls'),assetGrid=assetLibrary.querySelector('.studio-project-grid');
 let assetMode='全部资产';
 const assetKinds={'全部资产':()=>true,'最近生成':n=>n.kind==='result','图片':n=>n.src&&!n.psd,'PSD':n=>n.psd};
 for(const name of Object.keys(assetKinds))button(assetTabs,name,()=>{assetMode=name;drawAssets()});
 function drawAssets(){
  const query=assetSearch.value.trim().toLowerCase();
  for(const control of assetTabs.children)control.setAttribute('aria-pressed',String(control.textContent===assetMode));
  assetGrid.replaceChildren();
  const assets=board.nodes.filter(n=>(n.src||n.psd)&&assetKinds[assetMode](n)&&n.name.toLowerCase().includes(query));
  if(assetMode==='最近生成')assets.reverse();
  if(!assets.length)assetGrid.append(el('p',query?'没有匹配的资产':'当前画布暂无这类资产'));
  for(const n of assets){
   const card=el('article','');card.className='studio-project-card';assetGrid.append(card);
   const open=button(card,'',()=>{assetLibrary.close();locate(n)});open.className='studio-project-open';open.setAttribute('aria-label','定位 '+n.name);
   const art=el('span','');art.className='studio-project-art';open.append(art,el('strong',n.name));
   if(n.src){const image=new Image();image.src=n.src;image.alt='';image.loading='lazy';art.append(image)}
   else art.textContent='PSD';
   const actions=el('div','');actions.className='asset-actions';card.append(actions);
   button(actions,'添加到画布',()=>{assetLibrary.close();pasteNodes([n])});
   button(actions,'下载',()=>{const ext=n.psd?'psd':n.src.match(/^data:image\/([a-z]+)/)?.[1]||'png';download(n.psd||n.src,n.name.replace(/\.(png|jpe?g|webp|psd)$/i,'')+'.'+ext)});
  }
 }
 assetSearch.oninput=drawAssets;
 assetLibrary.querySelector('header button').onclick=()=>assetLibrary.close();
 q('#assets').onclick=()=>{assetSearch.value='';drawAssets();assetLibrary.showModal()};
 boardLibrary.addEventListener('close',()=>{if(!boardLibrary.open)sessionStorage.removeItem('workflow-project-page')});
 button(controls,'保存工程',saveBoard);
 function align(){dialog.style.top=header.getBoundingClientRect().bottom+'px'}
 new ResizeObserver(align).observe(header);
 let previous=null;
 entry.onclick=e=>{e.preventDefault();if(boardLibrary.open)boardLibrary.close();if(!dialog.hidden)return;history.replaceState(history.state,'',entry.href);align();previous=nav.querySelector('[aria-current="page"]');previous?.removeAttribute('aria-current');entry.setAttribute('aria-current','page');dialog.hidden=false;header.classList.add('workflow-active');render()};
 function leave(){boardLibrary.close();assetLibrary.close();const url=new URL(location.href);if(url.hash==='#workflow'){url.hash='';history.replaceState(history.state,'',url)}resetPan();hand=false;refreshCursor();dialog.hidden=true;header.classList.remove('workflow-active');entry.removeAttribute('aria-current');previous?.setAttribute('aria-current','page')}
 nav.addEventListener('click',e=>{if(!dialog.hidden&&e.target.closest('a')!==entry)leave()},true);dialog.addEventListener('keydown',e=>e.stopPropagation());
 const params=new URLSearchParams(location.search);
 if((!location.search&&!location.hash)||location.hash==='#workflow'||params.get('workspace')==='workflow')entry.click();
 if(!dialog.hidden&&sessionStorage.getItem('workflow-project-page')==='open')q('#projects').click();
 restoreBoard();
})();
