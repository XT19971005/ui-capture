/* Independent project canvas. Node links refer to immutable source IDs. */
(()=>{
 const nav=document.querySelector('.workspace-switch');
 if(!nav)return;
 const entry=document.createElement('a');
 const canvasUrl=new URL(location.href);canvasUrl.searchParams.delete('interaction');canvasUrl.searchParams.delete('workspace');canvasUrl.hash='workflow';entry.href=canvasUrl.href;entry.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2v20M18 2v20M2 6h20M2 18h20"/></svg>无限画布';entry.title='工作流画布';nav.append(entry);
 const dialog=document.createElement('section');
 dialog.style.cssText='position:fixed;inset:0;margin:0;padding:0;border:0;border-radius:0;width:auto;height:auto;max-width:none;max-height:none;overflow:hidden;z-index:100;color:#eee;background:#141620';
 dialog.hidden=true;dialog.setAttribute("aria-label","工作流画布");document.body.append(dialog);
 const root=document.createElement('div');root.style.height='100%';
 dialog.append(root);
 const ui=root.attachShadow({mode:'open'});
 ui.innerHTML=`<style>
 .template-star{position:absolute;z-index:3;top:8px;left:8px;width:24px;height:24px;display:grid;place-items:center;padding:0;background:#292a34;border:1px solid #53545e;color:#eee;font-size:13px;line-height:1}
 .favorite-icon{position:static;display:block;flex:none;width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
 [aria-pressed=true]>.favorite-icon{fill:#ffd35c;stroke:#ffd35c}
 .template-star[aria-pressed=true]{background:#574268;border-color:#d8a84c;color:#ffd35c}
 article:not(.selected) .template-star,.library .category-chips[hidden],.library .category-chips button[hidden]{display:none}
 .library-card{position:relative;min-width:0}.library-card>.tile{width:100%}
 .library-card>.template-star{opacity:0;color:#e4e4ec}
 .library-card:hover>.template-star,.library-card:focus-within>.template-star,.library-card>.template-star[aria-pressed=true]{opacity:1}
 .library-card>.template-star[aria-pressed=true]{color:#ffd35c}
 .favorite-image{position:relative}.favorite-image .tile{width:100%}.favorite-image img.cover{width:100%;object-fit:contain}
 .library .libbar .library-favorites{margin-left:auto;display:flex;align-items:center;gap:4px;flex:none}
 .library .libbar .library-favorites[aria-pressed=true]{background:#574268;color:#ffd35c}
 .category-icon{position:static;width:42%;height:42%;margin:auto;fill:none;stroke:#ace3d6;stroke-width:1.45;stroke-linejoin:round;stroke-linecap:round}.case-back{grid-column:1/-1;text-align:left}
 .quick-editor{position:absolute;z-index:9;right:12px;top:64px;max-height:calc(100% - 78px);overflow:auto;width:min(398px,90%);background:#242530;border:1px solid #565669;padding:12px;border-radius:8px}.quick-editor header,.quick-editor>div:last-child{display:flex;justify-content:space-between;align-items:center}.edit-modes{display:flex;gap:4px;flex-wrap:wrap;margin:8px 0}.edit-modes button{font-size:12px}.edit-modes [aria-pressed=true]{background:#574268}.edit-stage{position:relative;width:fit-content;max-width:100%;margin:auto;touch-action:none}.edit-stage img{width:auto;height:auto;max-width:100%;max-height:34vh}.edit-stage i{position:absolute;border:2px solid #b595fa;background:#b595fa33;pointer-events:none}.quick-editor textarea{width:100%;min-height:52px}.quick-editor small{display:block;margin:6px 0}.quick-editor [hidden]{display:none}
 .case-count{display:block;font-size:12px;color:#b8b6c6;margin-top:3px}
 .generation-options details{position:static}.generation-options summary{cursor:pointer;padding:5px 9px;border:1px solid #515261;border-radius:6px;white-space:nowrap}.generation-options summary:focus-visible{outline:2px solid #aa8bc7}
 .generation-options .size-menu{display:block;position:absolute;z-index:3;top:calc(100% + 6px);left:0;right:0;width:auto;box-sizing:border-box;padding:10px;background:#24252d;border:1px solid #515261;border-radius:8px}.size-menu .size-presets{grid-template-columns:repeat(3,1fr)}.size-menu small{display:block}
 .size-presets{display:grid;grid-template-columns:repeat(auto-fit,minmax(46px,1fr));gap:4px;margin:4px 0 8px}.size-presets button{min-width:0;text-align:center;padding:5px 2px;font-size:12px;line-height:16px}.size-presets button[aria-pressed=true]{background:#49385c;border-color:#aa8bc7}.size-pixels{align-self:center;font-variant-numeric:tabular-nums;white-space:nowrap}
 .tool-progress{position:absolute;top:calc(100% + 2px);left:0;width:100%;height:7px;overflow:hidden;border-radius:4px;background:#363240;pointer-events:none}
 .tool-progress::after{content:"";display:block;width:35%;height:100%;border-radius:inherit;background:#ba9bff;animation:workflow-generation-sweep 1.45s ease-in-out infinite alternate}
 @keyframes workflow-generation-sweep{from{transform:translateX(0)}to{transform:translateX(185%)}}
 @media(prefers-reduced-motion:reduce){.tool-progress::after{width:100%;animation:none;background:repeating-linear-gradient(120deg,#75638e 0 5px,#363240 5px 10px)}}
 *{box-sizing:border-box}main{height:100%;display:flex;flex-direction:column;font-family:inherit;font-size:14px;color:#eee}header,footer{display:flex;align-items:center;gap:9px;padding:10px 16px;background:#20222d}header strong{margin-right:auto}button,select,input,textarea{font:inherit;background:#303240;color:#eee;border:1px solid #515261;border-radius:var(--workflow-control-radius);padding:6px 10px}button{cursor:pointer}button:hover,article.selected{border-color:#ae91ff}.primary{background:#6748a1}#view{flex:1;position:relative;overflow:hidden;background-image:radial-gradient(#444756 1px,transparent 1px);background-size:20px 20px}#world{position:absolute;transform-origin:0 0}svg{position:absolute;overflow:visible;pointer-events:none}article{position:absolute;width:250px;padding:10px;background:#242631;border:1px solid #494b59;border-radius:var(--workflow-panel-radius)}article b{display:block;cursor:grab;margin-bottom:8px}img{display:block;width:100%;height:140px;object-fit:contain;background:#181a21}textarea,article select{width:100%;margin:5px 0}footer span:empty{display:none}small{color:#cbb5fb}aside{position:absolute;z-index:2;top:10px;left:10px;padding:12px;background:#252733;border-radius:var(--workflow-panel-radius)}aside button{display:block;margin:6px 0} aside.library{inset:12px;display:flex;flex-direction:column;gap:14px;background:#20222c;border:1px solid #464858;padding:18px}.library[hidden]{display:none}.libbar,.filters{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.libbar input{flex:1;min-width:140px}.library button{margin:0}.library button.active{background:#654993}.gallery{min-height:0;overscroll-behavior:contain;touch-action:pan-y;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:12px;align-content:start}.tile{text-align:left;min-width:0;padding:7px;background:#282b37}.tile strong,.tile small{display:block;margin:6px}.cover{aspect-ratio:1.25;background-size:cover;background-position:center;background-color:#373443;border-radius:var(--workflow-control-radius);display:grid;place-items:center}.tile:hover{background:#383345} .toolnode{width:285px}.preview{width:100%;height:155px;padding:0;background:#141620;display:grid;place-items:center}.preview span{height:100%;width:155px;background-size:contain;background-repeat:no-repeat;background-position:center}.settings{position:absolute;top:calc(100% + 7px);left:0;width:100%;padding:10px;background:#292a37;border:1px solid #595260;border-radius:var(--workflow-panel-radius)}.toolnode.selected{z-index:1}.settings select{width:auto;max-width:140px}.settings textarea{min-height:66px}.generation-options{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}#view article{touch-action:none}
#view{background-color:#111315;background-image:radial-gradient(#303235 1px,transparent 1px)}
article,article.toolnode{width:260px;height:260px;padding:0;background:#242527;border-radius:var(--workflow-panel-radius);border:1px solid #454749}
.selected{outline:2px solid #c4ed42}article b{position:absolute;bottom:100%;margin:0 0 16px;white-space:nowrap}
.preview,.sourcebody{height:100%;width:100%;border:0;padding:0;border-radius:var(--workflow-control-radius);background:black}.preview{display:flex;align-items:center;justify-content:center;overflow:hidden}.preview img,.sourcebody img{min-height:0;min-width:0;width:100%;height:100%;object-fit:contain;background:#28292d repeating-conic-gradient(#343539 0 25%,#28292d 0 50%) 0 0 / 20px 20px}
.preview span{width:100%;height:100%}.sourcebody{background:#242527;display:grid;place-items:center}.sourcebody button{position:absolute;bottom:14px;left:14px}.sourcebody button+button{left:auto;right:8px}.port{position:absolute;top:50%;transform:translateY(-50%);width:24px;height:24px;border-radius:50%;padding:0;background:#212324;border-color:#787b78;line-height:20px;z-index:2}.port.left{right:calc(100% + 13px)}.port.right{left:calc(100% + 13px)}.port:hover{background:#c4ed42;color:#171817}
.settings{width:90%;left:5%;background:#232426}.portmenu{z-index:4;position:absolute;top:56%;left:100%;min-width:180px;max-height:220px;overflow:auto;padding:6px;background:#282a2c;border:1px solid #555;border-radius:var(--workflow-panel-radius)}.portmenu button{display:block;width:100%;margin:3px 0;text-align:left}.portmenu.input{left:auto;right:100%}.sourcebody button:only-child{position:static}.gallery{flex:1}
main{position:relative;flex-direction:row;--library-rail:76px}
 #view{min-width:0}
 .canvas-creation-actions{border-radius:var(--workflow-panel-radius);flex:0 0 var(--library-rail);display:flex;flex-direction:column;align-items:stretch;gap:5px;padding:10px 5px;background:#1d1e26;border-right:1px solid #413e50}
 .canvas-creation-actions button{display:grid;justify-items:center;align-content:center;gap:5px;min-height:68px;padding:5px 0;font-size:16px;font-weight:600;background:transparent;border:1px solid transparent;border-radius:var(--workflow-control-radius)}
 .canvas-creation-actions svg{position:static;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
 .canvas-creation-actions button:is(:hover,:focus-visible){background:#34313f}
 .canvas-creation-actions button[aria-expanded=true]{background:#413550;border-color:#77628f;color:#f3ebff}
 dialog{color:#eee;background:#242531;border:1px solid #545366;border-radius:var(--workflow-panel-radius);width:min(700px,90vw)}dialog::backdrop{background:#090910aa}.board-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;max-height:50vh;overflow:auto;margin:12px 0}.library .gallery{grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:5px}.library .cover{aspect-ratio:2}.library .tile{padding:4px}.library .tile small{display:none}.library .tile strong{font-size:12px;margin:4px 0}.library .filters{flex-wrap:nowrap;overflow-x:auto}.filters button{flex:none;font-size:12px;padding:3px 6px}.library .libbar input{min-width:80px}
article:not(.selected) .sourcebody img ~ button,article:not(.selected) .workflow-layer-editor button,article:not(.selected) .settings{display:none}#rail,#browse,#navigator{position:absolute;z-index:3;background:#20212b;border:1px solid #444351;border-radius:var(--workflow-panel-radius);box-shadow:0 4px 18px #0004}
#rail{left:12px;top:12px;display:flex;gap:3px;padding:5px}#rail button{width:40px;height:40px;padding:0;font-size:19px}#rail button,#navigator button{background:transparent;border-color:transparent}#rail button:hover,#navigator button:hover,#rail [aria-pressed=true],#navigator [aria-selected=true]{background:#423753;color:#eee3ff}#rail button:disabled{opacity:.32}
#browse{position:absolute;top:12px;z-index:3}#browse{right:12px;min-height:44px;font-size:16px;padding:8px 14px}#navigator{inset:12px 12px 62px auto;width:min(305px,calc(100% - 74px));display:flex;flex-direction:column;padding:10px;gap:9px}#navigator[hidden]{display:none}#navigator nav,#navigator header,.assetrow{display:flex;align-items:center;gap:3px}#navigator header{padding:0;background:transparent;flex-wrap:wrap}#navigator .category-chips[hidden]{display:none}#navigator .category-chips button[aria-pressed=true]{background:#443652;border-color:#88739f}#navigator input[type=search]{width:100%;min-width:0}#assetrows{min-height:0;overflow:auto;overscroll-behavior:contain;flex:1}.assetrow{min-height:46px;border-bottom:1px solid #353540}.assetrow img,.assetrow i{width:32px;height:32px;object-fit:contain;border-radius:var(--workflow-control-radius);display:grid;place-items:center;background:#30303d}.assetrow .name{flex:1;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#navigator small{padding:8px;color:#beb7cb}
#rail button{display:grid;place-items:center;border-radius:var(--workflow-control-radius)}#rail svg{position:static;width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}#rail .mirrored svg{transform:scaleX(-1)}
#view article{border-radius:var(--workflow-panel-radius)}#view article>.preview,#view article>.sourcebody{border-radius:inherit;overflow:hidden}#view .sourcebody>img{border-radius:inherit}
#view article.selected,#view article.boxed{outline:4px solid #c4ed42;outline-offset:2px;box-shadow:0 0 0 8px #10121d,0 0 0 10px #c4ed4277}#view article.boxed{outline-color:#c4acff;box-shadow:0 0 0 8px #10121d,0 0 0 10px #ba93ff88}.marquee{position:absolute;border:1px solid #b69cff;background:#aa83ff24;pointer-events:none;z-index:2}
 aside.library{position:relative;inset:auto;z-index:4;flex:0 0 var(--library-width,300px);container:workflow-library / inline-size;height:100%;min-height:0;min-width:0;padding:14px;gap:10px;border:0;border-right:1px solid #45434f;border-radius:var(--workflow-panel-radius);background:#21222b}
 aside.library[hidden]{display:none}
 #library-divider{position:relative;flex:0 0 8px;background:#262631;cursor:col-resize;touch-action:none;user-select:none}
 #library-divider::after{content:"";position:absolute;top:calc(50% - 19px);left:2px;width:3px;height:38px;border-radius:3px;background:#72707f}
 #library-divider:is(:hover,:focus-visible,[data-resizing]){background:#675981}
 #library-divider[hidden]{display:none}
 .library .tile[draggable=true]{cursor:grab;user-select:none}
 #view{container:workflow-view / inline-size}
 @container workflow-library (max-width:210px){aside.library .gallery{grid-template-columns:1fr}}
 @container workflow-view (max-width:460px){#rail{max-width:calc(100% - 16px);overflow-x:auto}#rail button{flex:none}#browse{top:67px}}
 @media(max-width:430px){main{--library-rail:62px}#rail{left:4px;gap:0;padding:3px}#rail button{width:33px}#browse{right:4px;padding-inline:5px}}
 .library .libbar{gap:4px}.library .libbar button{border:0;background:transparent;color:#b7b5c4}.library .libbar button.active{background:#41384f;color:#efe7ff}.library .libclose{margin-left:auto;font-size:18px;border:0;background:transparent;padding:0 8px}
 .library .filters{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;overflow:visible}
 .library .filters input{width:100%;min-width:0;background:#191a22;border-color:#424350;font-size:12px;height:34px}
 .library .category-chips{display:flex;flex-wrap:wrap;align-content:flex-start;gap:5px;max-height:min(24vh,168px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
 .library .category-chips button{margin:0;padding:4px 9px;color:#cbc8d4;background:#292a34;border:1px solid #42414f;font-size:13px;line-height:1.35;white-space:nowrap}
 .library .category-chips button:is(:hover,:focus-visible){border-color:#9a88af}
 .library .category-chips button[aria-pressed=true]{background:#443652;border-color:#88739f;color:#f3e9ff}
 .library .gallery{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;scrollbar-width:thin;scrollbar-color:#555663 transparent}
 .library .tile{display:grid;grid-template-columns:64px minmax(0,1fr);align-items:center;column-gap:10px;border:1px solid transparent;background:transparent;border-radius:var(--workflow-panel-radius);padding:6px;text-align:left}
 .library .tile:hover,.library .tile:focus-visible{background:#32323e;border-color:#54505f}
 .library .cover{width:64px;height:64px;aspect-ratio:1;border-radius:var(--workflow-control-radius);font-size:10px;text-align:center;background-color:#34323e}
 .library .tile strong{margin:0;font-weight:500;font-size:15px;line-height:1.4;overflow-wrap:anywhere}
 .node-context button{background:transparent;border:0;text-align:left;padding:7px 12px}.node-context button:hover{background:#353541}.node-context button:last-child:not(:first-child){border-top:1px solid #43434a}
 .library .catalog-gallery{grid-template-columns:repeat(auto-fill,minmax(min(145px,100%),1fr));gap:12px;align-items:start}
 .library .catalog-gallery .tile{display:flex;flex-direction:column;align-items:stretch;padding:6px;gap:7px}
 .library .catalog-gallery .cover{width:100%;height:auto;aspect-ratio:1;display:grid;place-items:center;font-size:18px}
 .library .catalog-gallery strong{font-size:16px;text-align:left}
 .settings.generation-panel{top:calc(100% + 12px);left:50%;transform:translateX(-50%);width:min(530px,80vw);padding:14px 16px;background:#232426;border:1px solid #414348;border-radius:var(--workflow-panel-radius);box-shadow:0 6px 20px #0003}
 .settings.generation-panel textarea{display:block;width:100%;min-height:76px;margin:0 0 8px;padding:6px;border:0;background:transparent;color:#ececef;line-height:1.5;resize:vertical}
 .generation-panel .generation-options{display:flex;align-items:center;margin:0;gap:10px}
 .generation-panel select{background:#303135;border-color:#44464b}
 .generate-submit{margin-left:auto;min-width:64px;height:34px;border:0;border-radius:var(--workflow-control-radius);background:#e5e3e9;color:#242424;font-size:14px;padding:0 14px}
 .node-failure{position:absolute;bottom:calc(100% + 30px);left:0;max-width:100%;padding:4px 8px;border-radius:var(--workflow-control-radius);background:#342829;color:#f0c1bd;font-size:13px;overflow-wrap:anywhere;pointer-events:none}
 @media(max-width:520px){.library .gallery{grid-template-columns:1fr}}

 .settings .generation-reference{width:44px;height:44px;border-radius:var(--workflow-control-radius);object-fit:contain}
 .portmenu.node-context{z-index:12;width:min(194px,calc(100% - 16px));min-width:0;max-height:calc(100% - 16px);max-height:min(420px,calc(100% - 16px));padding:5px;background:#22242d;border-color:#414452;box-shadow:0 8px 24px #0007;overscroll-behavior:contain}
 .portmenu.node-context button{margin:0;padding:8px 10px;min-height:32px;border:0;background:transparent;border-radius:6px;color:#e8eaf2;font-size:13px;line-height:16px}
 .portmenu.node-context button:hover,.portmenu.node-context button:focus-visible{background:#3b344b}
 .portmenu.node-context .context-danger{color:#ffaaaa}
 .portmenu.node-context hr{margin:4px;border:0;border-top:1px solid #414452}
 .portmenu>strong{display:block;padding:5px 8px;font-size:12px;color:#bbb}
 .portmenu.output-menu{top:50%;left:calc(100% + 34px);min-width:158px;padding:6px;background:#222429;border-color:#3c3e48;border-radius:var(--workflow-panel-radius);box-shadow:0 8px 24px #0005}
 .portmenu.output-menu button{margin:0;border:0;background:transparent;border-radius:var(--workflow-control-radius);padding:7px 9px}
 .portmenu.output-menu button:hover,.portmenu.output-menu button:focus-visible{background:#373340}
 .wire-preview{fill:none;stroke:#c4ed42;stroke-width:2;stroke-dasharray:6 4;vector-effect:non-scaling-stroke}
 article:not(.selected)>.port:not(.wire-target){visibility:hidden}
 .port{display:grid;place-items:center}.port::before{content:'';width:10px;height:10px;background:linear-gradient(currentColor,currentColor) center/10px 1.5px no-repeat,linear-gradient(currentColor,currentColor) center/1.5px 10px no-repeat}
 .port.wire-target{background:#c4ed42;color:#151718;box-shadow:0 0 0 5px #c4ed4240}
 #view #navigator{top:64px}@container workflow-view (max-width:460px){#view #navigator{top:119px}}
 .wire .wire-hit{stroke:transparent;stroke-width:14;vector-effect:non-scaling-stroke;pointer-events:stroke;cursor:pointer}.wire .wire-label{pointer-events:all;cursor:pointer}.wire-selected line:first-child{stroke:#c59aff;stroke-width:3}.wire-selected .wire-label rect{stroke:#c59aff;fill:#463650}
 .wire-label rect{fill:#22252a;stroke:#687445}.wire-label text{fill:#e1edcb;text-anchor:middle;font-size:11px}
 article .node-action{position:absolute;z-index:3;display:grid;place-items:center;width:24px;height:24px;padding:0;background:#202128e8;border:1px solid #53545e;border-radius:var(--workflow-control-radius);color:#eee}
 article .node-action:hover,article .node-action:focus-visible{background:#393944;border-color:#ac99cd}
 .node-action svg{position:static;width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
 article>.template-star{color:#e4e4ec;top:5px;left:5px;width:24px;height:24px;border-radius:6px;font-size:14px;line-height:1}
 article>.template-star[aria-pressed=true]{color:#ffd35c}
 article .node-delete{top:5px;right:5px}
 article .node-replace{bottom:5px;left:5px}
 article .node-download{bottom:5px;right:5px}
 article:not(.selected) .node-action{display:none}
 article{user-select:none}article input,article textarea{user-select:text}
 #view.hide-result-references .result-reference{display:none}
 #view article.generated-result{border-color:#ae91ff}
 article>.result-reference{position:absolute;right:6px;bottom:calc(100% + 18px);width:62px;height:62px;object-fit:contain;border-radius:8px;background:#21242c;pointer-events:none}
 article .node-title{max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;user-select:none}
 article .node-name-input{width:250px;max-width:100%;padding:3px 6px;color:inherit}
 .canvas-notices{position:absolute;top:56px;right:14px;z-index:5;display:grid;justify-items:end;gap:6px;max-width:min(360px,calc(100% - 28px));pointer-events:none}
 .canvas-notice{padding:5px 8px;background:#222430;border-radius:var(--workflow-control-radius);color:#d1ccdc;font-size:12px;overflow-wrap:anywhere;pointer-events:none}
 .canvas-notice[data-kind="success"]{padding:3px 7px;background:#1c1e26;color:#c2bccc}
 .canvas-notice[data-kind="error"]{color:#f0c1bd;border:1px solid #695054}
 .canvas-notice:empty,#workflow-minimap[hidden]{display:none}
 #workflow-minimap{position:absolute;right:12px;bottom:12px;width:min(194px,calc(100% - 24px));height:auto;z-index:3;background:#1c1e27;border:1px solid #474557;border-radius:var(--workflow-panel-radius);cursor:crosshair}
 #browse{border-radius:var(--workflow-control-radius)}
 #view:has(#workflow-minimap:not([hidden])) #navigator{bottom:min(140px,calc(60cqw + 18px))}
 .settings .reference-link{padding:2px;vertical-align:middle;margin-left:5px}
 .run-workflow{position:absolute;top:calc(100% + 8px);left:0;background:#4b3a69;border-color:#756395}
 .sourcebody.workflow-output{background:#1c1e24;color:#a8a8b3;border:1px dashed #4a4c57;border-radius:inherit}
.image-instruction .quick-editor{position:static;inset:auto;transform:none;width:100%;max-height:320px;overflow:auto;box-sizing:border-box}.image-instruction .generate-submit{margin-left:auto}.settings.generation-panel textarea:focus{outline:none;box-shadow:none}.settings.generation-panel:focus-within{border-color:#756982} /* Shared canvas typography and control shapes. */
 main{--canvas-label-size:13px;--canvas-title-size:14px;--canvas-caption-size:12px;--canvas-icon-stroke:1.7}
 .canvas-creation-actions button,.library .libbar button,.library .category-chips button,#navigator button,#browse,.settings button,.settings textarea,.library input[type=search],#navigator input[type=search]{font-size:var(--canvas-label-size);line-height:1.4}
 .library .libbar strong,.library .tile strong,article .node-title,article .node-name-input{font-size:var(--canvas-title-size);font-weight:600;line-height:1.4}
 .library .case-count,#navigator small,.settings small,.size-pixels{font-size:var(--canvas-caption-size);line-height:1.4}
 #rail button{width:36px;height:36px;border-radius:9px}
 :is(#rail,.canvas-creation-actions,.node-action,.template-star,.library-favorites,.port)>svg{stroke-width:var(--canvas-icon-stroke);stroke-linecap:round;stroke-linejoin:round}
 .port::before{content:none}
 .port>svg{position:static;display:block;width:14px;height:14px;fill:none;stroke:currentColor}
 article>.node-action,article>.template-star{border-radius:8px}
 @media(max-width:430px){#rail button{width:32px;height:32px}}
</style>
 <main><nav class="canvas-creation-actions" aria-label="画布资源">
  <button id="tools" aria-controls="canvas-library" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M10 9v12"/></svg>模板</button>
  <button id="workflows" aria-controls="canvas-library" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="6" rx="2"/><rect x="14" y="15" width="7" height="6" rx="2"/><path d="M6.5 9v6a3 3 0 0 0 3 3H14"/></svg>工作流</button>
  <button id="styles" aria-controls="canvas-library" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg>风格库</button>
 </nav><aside id="canvas-library" hidden></aside><div id="library-divider" role="separator" aria-orientation="vertical" aria-controls="canvas-library" aria-label="调整资源栏宽度" tabindex="0" hidden></div><section id="view"><div id="world"></div></section><div class="canvas-notices"><span class="canvas-notice" role="status"></span><span class="canvas-notice" data-kind="error" role="alert"></span></div></main>`;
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
 function positionGenerationPanel(){
  const panel=world.querySelector('.generation-panel');
  if(!panel||!view.clientWidth)return;
  const card=panel.parentElement.getBoundingClientRect(),bounds=view.getBoundingClientRect(),k=board.k;
  panel.style.maxWidth=Math.max(1,(bounds.width-24)/k)+'px';
  const width=panel.offsetWidth*k;
  const left=Math.max(bounds.left+12,Math.min(card.left+(card.width-width)/2,bounds.right-12-width));
  panel.style.left=(left-card.left+width/2)/k-panel.parentElement.clientLeft+'px';
  const above=card.bottom+(12+panel.offsetHeight)*k>bounds.bottom-12&&card.top-(12+panel.offsetHeight)*k>=bounds.top+12;
  panel.style.top=above?'auto':'calc(100% + 12px)';
  panel.style.bottom=above?'calc(100% + 12px)':'auto'
 }
 function transform(refreshOverlays=true){const spacing=Math.max(8,20*board.k);view.style.backgroundSize=spacing+'px '+spacing+'px';view.style.backgroundPosition=board.x+'px '+board.y+'px';world.style.transform='translate('+board.x+'px,'+board.y+'px) scale('+board.k+')';if(refreshOverlays){positionGenerationPanel();drawMinimap()}}
 function point(x,y){const r=view.getBoundingClientRect();return {x:(x-r.left-board.x)/board.k,y:(y-r.top-board.y)/board.k}}
 function append(kind,name,source,extra={},delivery=false){const n={id:crypto.randomUUID(),kind,name,parent:source?.id,x:source?source.x+370:20,y:source?source.y:20,...extra};while(extra.x==null&&board.nodes.some(a=>n.x<a.x+260+50&&a.x<n.x+260+50&&Math.abs(a.y-n.y)<320))n.y+=490;if(source?.kind==='style'&&kind!=='result'){n.styleParent=n.parent;delete n.parent}board.nodes.push(n);if(!delivery){selected=n.id;changed();render()}return n}
 const boxed=new Set();
 const isTool=n=>!['image','input','result','style'].includes(n.kind);
 const lookup=id=>board.nodes.find(n=>n.id===id);
 function canLink(from,to){
  if(locked(to))return false;
  if(from&&to?.kind==='result'&&to.detachedFrom===from.id&&!to.parent)return true;
  if(!from||!to||!isTool(to)||from.kind==='style'&&to.kind==='psd'||from.output&&from.output!=='image')return false;
  const seen=new Set([to.id]);let current=from;
  while(current){if(seen.has(current.id))return false;seen.add(current.id);current=lookup(current.parent)}
  return true
 }
 let activeStep=null;
 const generationSteps=new Map();
 function protectedNodes(){
  const ids=new Set();
  function include(n){
   if(!n||ids.has(n.id))return;
   ids.add(n.id);include(lookup(n.parent));include(lookup(n.styleParent));include(lookup(n.originalParent));
   if(isTool(n)){
    const results=board.nodes.filter(child=>child.kind==='result'&&child.parent===n.id);
    for(const result of results.filter(child=>child.workflowOutput))include(result);
   }
  }
  if(activeWorkflow){
   const input=lookup(activeWorkflow);include(input);
   for(const id of input?.workflowSteps||[])include(lookup(id))
  }
  if(activeStep)for(const node of activeStep.nodes)include(node);
  for(const step of generationSteps.values())for(const node of step.nodes)include(node);
  return ids
 }
 function locked(n){return n&&(activeStep||activeWorkflow||generationSteps.size)&&protectedNodes().has(n.id)}
 function deleteNodes(ids){
  const protectedIds=protectedNodes();
  const removable=new Set([...ids].filter(id=>!protectedIds.has(id)));
  if(removable.size!==ids.size)msg('运行中的节点及其输入、输出已保留');
  ids=removable;
  if(!ids.size)return;
  board.nodes=board.nodes.filter(n=>!ids.has(n.id));
  for(const n of board.nodes){if(ids.has(n.parent))delete n.parent;if(ids.has(n.originalParent))delete n.originalParent;if(ids.has(n.styleParent))delete n.styleParent;if(ids.has(n.detachedFrom))delete n.detachedFrom}
  selected=null;boxed.clear();for(const id of ids)checked.delete(id);changed();render();view.focus({preventScroll:true})
 }
 function link(from,to,slot='parent'){if(!canLink(from,to))return msg('这两个节点不能这样连接');if(lookup(to.parent)?.kind==='style'){to.styleParent=to.parent;delete to.parent}
  if(to.kind==='psd'&&slot==='originalParent')to.originalParent=from.id;else if(from.kind==='style'){to.styleParent=from.id;delete to.style}else to.parent=from.id;
  delete to.detachedFrom;boxed.clear();selected=to.id;changed();render()}
 function uploadInto(n){choose('image/png,image/jpeg,image/webp',f=>add(f,null,n))}
 function pickReference(target,slot='parent'){
  const panel=libraryPanel;showLibraryPanel('reference');panel.replaceChildren();
  const bar=el('div','');bar.className='libbar';panel.append(bar);
  const grid=el('div','');grid.className='gallery';panel.append(grid);
  function show(recent){
   grid.replaceChildren();
   const candidates=board.nodes.filter(n=>n.src&&n.kind!=='style'&&canLink(n,target)&&(!recent||n.kind==='result'));
   if(!candidates.length)grid.append(el('p','暂无可选参考图'));
   for(const n of recent?candidates.reverse():candidates){
    const card=button(grid,n.name,()=>{link(n,target,slot);restoreLibrary()});card.className='tile';
    const image=new Image();image.src=n.src;image.alt='';image.className='cover';card.prepend(image);
   }
  }
  button(bar,'上传图片',()=>choose('image/png,image/jpeg,image/webp',async file=>{
   const ref=await add(file,{x:target.x-370,y:target.y});link(ref,target,slot);restoreLibrary()
  }));
  button(bar,'画布图片',()=>show(false));button(bar,'最近生成',()=>show(true));
  button(bar,'关闭',()=>restoreLibrary());show(false)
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
 function ports(card,n){
  for(const side of n.kind==='style'?['right']:['left','right']){
   const left=side==='left', label=left?'输入连接':'输出连接';
   const b=button(card,'+',()=>{
    world.querySelectorAll('.portmenu').forEach(m=>m.remove());
    const m=el('div','');m.className='portmenu'+(left?' input':'');card.append(m);
    if(left&&locked(n)){m.remove();return msg('运行中的连接暂时锁定')}
    if(left&&isTool(n)){
     button(m,'从画布选择参考图',()=>{m.remove();pickReference(n)});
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
   });b.className='port '+side;b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';b.title=b.ariaLabel=n.name+' · '+label;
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
     if(!left&&!ui.elementFromPoint(event.clientX,event.clientY)?.closest('article,aside,#rail,#navigator,.portmenu'))library('tools',n,point(event.clientX,event.clientY))
    }
    b.setPointerCapture(e.pointerId);
    b.onpointermove=move;b.onpointerup=b.onlostpointercapture=finish;
   };

  }
 }
 const nodeIcons={remove:'M7 7l10 10M17 7 7 17',replace:'M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4',download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4'};
 function setNodeIcon(control,action,label){
  control.className='node-action node-'+(action==='remove'?'delete':action);control.title=control.ariaLabel=label;
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
  const path=document.createElementNS(icon.namespaceURI,'path');path.setAttribute('d',nodeIcons[action]);icon.append(path);control.replaceChildren(icon)
 }
 const templateTitles={
  "按原图拼合 PSD": "原位拼合 PSD",
  "NPC生成器": "成组 NPC 设计",
  "角色三视图制作": "角色三视图",
  "角色性别转换器": "角色性别转换",
  "角色概念展示": "角色设定展示板",
  "批量动作设计": "角色动作姿势集",
  "怪物生成器": "怪物设计",
  "Q版转正常": "Q 版角色转常规比例",
  "植物生长器": "植物生长阶段图",
  "俯视地图生成器": "俯视游戏地图",
  "将场景内容转化为等距视角": "场景转等距视图",
  "横板地图生成器": "横版关卡地图",
  "万物建筑化": "物件改造建筑",
  "背景提取器": "背景提取",
  "角色Q版化": "角色转 Q 版",
  "角色体型修改器": "角色体型变体",
  "角色年龄变化": "角色年龄阶段图",
  "一键表情图": "角色表情集",
  "时光气象修改器": "场景季节与天气",
  "风格泛化探索器": "同画风素材设计",
  "万物Q版化": "物件转 Q 版",
  "升级进化展示": "角色进化阶段图",
  "概念探索器": "概念设计变体",
  "角色资源拆分": "角色部件拆分",
  "细节强化器": "概念草稿细化",
  "Slots图标生成器": "老虎机符号设计",
  "三消图标生成器": "三消棋子图标",
  "二合图标生成器": "合成升级图标",
  "角色胸像三视图制作": "角色胸像与全身三视图",
  "文本消除器 V2": "清除画面文字",
  "UI界面控件": "成套 UI 控件",
  "游戏LOGO设计": "游戏标志设计",
  "室内场景拆分器": "室内场景与家具拆分",
  "二合界面生成器": "合成玩法界面",
  "活动弹窗设计器 V2": "活动弹窗设计",
  "设计APP ICON": "应用图标设计",
  "商店截屏设计器": "应用商店宣传截图",
  "三消整套界面生成": "三消游戏界面套图",
  "消除关卡界面生成": "消除关卡界面",
  "消除游戏设计器": "消除关卡界面",
  "三消游戏界面生成": "三消游戏界面套图",
  "游戏官网设计": "游戏官网首页设计稿",
  "设计游戏海报": "游戏宣传海报",
  "建筑衍生器": "同系列建筑设计",
  "界面转交互图": "界面转线框图",
  "界面概念探索器": "界面风格方案",
  "UI界面拓展器": "同风格界面扩展",
  "角色界面设计器": "游戏角色选择界面",
  "瓦片地图生成器": "瓦片地图设计",
  "一键生成IP展示图": "IP 形象展示板",
  "角色特效设计器": "角色特效设计",
  "T-pose三视图": "角色 T 姿势三视图",
  "low-poly 化": "低多边形风格转换",
  "剪影生成器": "剪影图标",
  "游戏技能探索器": "角色技能图标组",
  "去AI生图噪点": "画面去噪与细节简化",
  "界面裂变器": "同布局界面换主题",
  "捕鱼游戏鱼类设计": "捕鱼游戏鱼群设计",
  "特效设计稿生成器": "技能特效设计稿",
  "捕鱼炮台设计器": "捕鱼炮台设计",
  "线稿转换器": "图片转线稿",
  "光影去除器": "去除强光与投影",
  "像素风格转换器": "图片转像素风",
  "超休闲游戏裂变器": "休闲游戏场景换主题",
  "Slots设计器": "老虎机游戏界面",
  "八方图生成器": "角色八方向站姿",
  "图标通用生成器": "同风格道具图标组",
  "场景重组器": "场景素材重组",
  "菜品图标生成器": "菜品图标组",
  "动作帧生成器": "跑步循环关键帧",
  "光源修改器": "画面光源调整",
  "文本翻译器": "画面文字中译英",
  "UI氛围重塑": "界面材质与光照",
  "像素背景转换器": "场景转像素背景",
  "动作序列生成器": "角色动作关键帧",
  "线稿设计美化": "草稿整理为线稿",
  "草图转成稿": "草图细化上色",
  "游戏界面生成": "游戏界面设计",
  "六边形地图案例": "六边形地块",
  "等距地图案例": "等距地图",
  "地图与地形案例": "地图与地形",
  "图标与道具案例": "游戏图标与道具",
  "场景与地图案例": "游戏场景与地图",
  "概念美术案例": "概念美术",
  "像素素材案例": "像素素材设计",
  "角色案例": "角色设计"
};
 function templateTitle(name){return Object.hasOwn(templateTitles,name)?templateTitles[name]:name}
 function nodeTitle(n){
  const renamed=n.src&&board.nodes.find(item=>item.src===n.src&&item.originalName);
  if(renamed)return renamed.name;
  if(n.originalName)return n.name;
  if(n.kind&&isTool(n))return templateTitle(n.name);
  const parent=n.kind==='result'&&lookup(n.parent);
  return parent&&isTool(parent)&&n.name===parent.name+'结果'?nodeTitle(parent)+'结果':n.name
 }
 function addNodeTitle(card,n){
  const title=el('b',nodeTitle(n));title.className='node-title';title.tabIndex=0;title.setAttribute('role','button');title.title='双击或按 Enter 重命名';card.append(title);
  function edit(){
   if(title.firstElementChild)return;
   selectCard(card);const input=el('input','');input.defaultValue=nodeTitle(n);input.className='node-name-input';input.ariaLabel='节点名称';
   title.replaceChildren(input);input.focus({preventScroll:true});input.select();
   input.onblur=()=>{
    const name=input.value.trim();
    if(name&&name!==input.defaultValue&&lookup(n.id)===n){
     for(const item of n.src?board.nodes.filter(item=>item.src===n.src):[n]){item.originalName??=item.name;item.name=name;if(name===item.originalName)delete item.originalName;}changed();drawRows()
    }
    title.textContent=nodeTitle(n)
   }
  }
  title.ondblclick=e=>{e.stopPropagation();edit()};
  title.onkeydown=e=>{if(e.target===title&&['Enter',' '].includes(e.key)){e.preventDefault();edit()}};
  setNodeIcon(button(card,'',()=>deleteNodes(new Set([n.id]))),'remove','删除节点')
 }
 const inlinePsdEditors=new WeakMap();
 const fixedEggCovers=new Map([
  ['设计游戏海报','egg-game-poster.png'],['游戏宣传海报','egg-game-poster.png'],
  ['Q版转正常','egg-normal-proportion.png'],['Q 版角色转常规比例','egg-normal-proportion.png'],
  ['游戏官网设计','egg-homepage.png'],['游戏官网制作','egg-homepage.png'],['游戏官网首页设计稿','egg-homepage.png'],
  ['角色特效设计器','egg-fx.png'],
  ['角色体型修改器','egg-body.png'],
  ['线稿转换器','egg-lineart.png'],
  ['角色换装','egg-outfit.png'],
  ['运营海报设计','egg-poster.png'],
  ['三消整套界面生成','egg-match3.png'],
  ['角色资源拆分','egg-parts.png'],
  ['八方图生成器','egg-directions.png'],
  ['小怪兵团','egg-monsters.png'],
  ['角色年龄变化','egg-ages.png'],
  ['三消游戏界面生成','egg-match3.png'],
  ['三消游戏界面套图','egg-match3.png'],
  ['剪影生成器','egg-silhouette.png'],
  ['角色界面设计器','61.png'],['角色性别转换器','2.png'],['T-pose三视图','66.png'],['批量动作设计','6.png'],['批量动作图','6.png'],['一键表情图','22.png'],['升级进化展示','28.png'],
  ['角色胸像三视图制作','38.png'],['一键生成IP展示图','64.png']
 ]);
 function fixedEggCover(name){return fixedEggCovers.get((name||'').replace(/ · [0-9]+$/,''))}
 function showGenerationProgress(card,n){
  const bar=el('div','');bar.className='tool-progress';bar.setAttribute('role','progressbar');
  bar.setAttribute('aria-label','正在生成');bar.setAttribute('aria-valuetext',n.status||'等待生成结果');card.append(bar)
 }
 function updateGenerationProgress(n,message){
  n.status=message||'正在生成';
  const card=nodeCards.get(n.id);
  card?.querySelector('.tool-progress')?.setAttribute('aria-valuetext',n.status);
  for(const label of card?.querySelectorAll('.settings small')||[])label.textContent=n.status
 }
 const nodeCards=new Map(),nodeWires=new Map();
 function positionWire({from,to,line,hit,badge}){
  const x1=from.x+260,y1=from.y+130,x2=to.x,y2=to.y+130;
  for(const edge of [line,hit]){
   edge.setAttribute('x1',x1);edge.setAttribute('y1',y1);
   edge.setAttribute('x2',x2);edge.setAttribute('y2',y2)
  }
  badge.setAttribute('transform',`translate(${(x1+x2)/2} ${(y1+y2)/2})`)
 }
 let motionFrame=0,viewportMoved=false,overlayTimer=0,lastMotionAt=0;
 const movedCards=new Set();
 function queueMotion(){
  lastMotionAt=performance.now();
  if(!motionFrame)motionFrame=requestAnimationFrame(paintMotion)
 }
 function paintMotion(){
  motionFrame=0;
  const wires=new Set();
  for(const node of movedCards){
   const card=nodeCards.get(node.id);if(!card||lookup(node.id)!==node)continue;
   card.style.left=node.x+'px';card.style.top=node.y+'px';
   for(const wire of nodeWires.get(node.id)||[])wires.add(wire)
  }
  for(const wire of wires)positionWire(wire);
  if(viewportMoved)transform(false);
  if(viewportMoved||movedCards.size){
   clearTimeout(overlayTimer);
   overlayTimer=setTimeout(()=>{positionGenerationPanel();drawMinimap()},100)
  }
  viewportMoved=false;movedCards.clear()
 }
 const displayPreferencesKey='workflow.display-preferences';
 let displayPreferences={};
 try{displayPreferences=JSON.parse(localStorage.getItem(displayPreferencesKey))||{}}catch{}
 function rememberDisplayPreference(key,value){
  displayPreferences[key]=value;
  try{localStorage.setItem(displayPreferencesKey,JSON.stringify(displayPreferences))}catch{}
 }
 let wireSelection=null,wirelessMode=displayPreferences.wireless===true;
 function refreshWireVisibility(force=false){
  if(!wirelessMode&&!force)return;
  const groups=Array.from(world.querySelectorAll('.wire'));
  const visible=new Set();
  if(wirelessMode&&selected){
   for(const [from,to] of [['from','to'],['to','from']]){
    const links=new Map(),visited=new Set(),pending=[selected];
    for(const group of groups){
     const id=group.dataset[from];
     if(!links.has(id))links.set(id,[]);
     links.get(id).push(group)
    }
    while(pending.length){
     const id=pending.pop();
     if(visited.has(id))continue;
     visited.add(id);
     for(const group of links.get(id)||[]){
      visible.add(group);pending.push(group.dataset[to])
     }
    }
   }
  }
  for(const group of groups)group.style.display=!wirelessMode||visible.has(group)||group.classList.contains('wire-selected')?'':'none'
 }
 const displayedImages=new WeakMap();
 const referencePreviews=new WeakMap();
 function resultReference(result){
  if(result.kind!=='result'||!result.src)return null;
  if(Object.hasOwn(result,'generationReferenceId'))return lookup(result.generationReferenceId);
  const tool=lookup(result.parent),parent=lookup(tool?.parent);
  return parent&&isTool(parent)?board.nodes.findLast(n=>n.parent===parent.id&&n.kind==='result'&&n.src):parent;
 }
 function showResultReference(card,result){
  const reference=resultReference(result);
  if(!reference?.src)return;
  let preview=referencePreviews.get(result);
  if(!preview||preview.src!==reference.src){
   const img=el('img','');img.className='result-reference';img.alt='生成参考图';
   img.loading='lazy';img.decoding='async';img.draggable=false;img.src=reference.src;
   preview={img,src:reference.src};referencePreviews.set(result,preview)
  }
  card.append(preview.img)
 }
 function render(){
  if(selected||wireSelection&&(wireSelection.board!==board||lookup(wireSelection.node.id)!==wireSelection.node||wireSelection.node[wireSelection.field]!==wireSelection.from))wireSelection=null;
  const editor=ui.activeElement,editing=editor?.closest('article')?.dataset.id;
  const resume=editing===selected&&(editor.matches('textarea,.node-name-input'))?{id:editing,title:editor.matches('.node-name-input'),value:editor.value,start:editor.selectionStart,end:editor.selectionEnd}:null;
  nodeCards.clear();nodeWires.clear();
  world.replaceChildren();const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('width','1');svg.setAttribute('height','1');world.append(svg);
 for(const n of board.nodes){for(const field of ['parent','styleParent','originalParent']){const p=lookup(n[field]);if(!p)continue;const line=document.createElementNS(svg.namespaceURI,'line');line.setAttribute('stroke','#c4ed42');line.setAttribute('stroke-width',2);
 const label=n.kind==='psd'?(field==='originalParent'?'原图参考':'元素图集'):p.kind==='style'?'风格':p.psd?'PSD':p.kind==='result'&&lookup(p.parent)?.kind==='atlas'?'图集':isTool(p)?'生成结果':'参考图';
 const badge=document.createElementNS(svg.namespaceURI,'g');badge.setAttribute('class','wire-label');
 const background=document.createElementNS(svg.namespaceURI,'rect');
 const width=label.length*13+14;
 for(const [key,value] of Object.entries({x:-width/2,y:-10,width,height:20,rx:7}))background.setAttribute(key,value);
 const text=document.createElementNS(svg.namespaceURI,'text');text.setAttribute('dy','.34em');text.textContent=label;
 badge.append(background,text);
 const group=document.createElementNS(svg.namespaceURI,'g');group.classList.add('wire');group.dataset.from=p.id;group.dataset.to=n.id;
 group.classList.toggle('wire-selected',wireSelection?.board===board&&wireSelection.node===n&&wireSelection.field===field&&wireSelection.from===p.id&&!selected);
 const hit=line.cloneNode(false);hit.setAttribute('class','wire-hit');
 const wire={from:p,to:n,line,hit,badge};positionWire(wire);
 for(const id of [p.id,n.id]){
  if(!nodeWires.has(id))nodeWires.set(id,[]);
  nodeWires.get(id).push(wire)
 }
 group.append(line,hit,badge);svg.append(group);
 group.onpointerdown=event=>{
  if(event.button!==0||hand||space)return;
  event.preventDefault();event.stopPropagation();selectCard(null);
  wireSelection={board,node:n,field,from:p.id};group.classList.add('wire-selected');refreshWireVisibility();view.focus({preventScroll:true})
 }
 }
 const card=el('article','');nodeCards.set(n.id,card);card.classList.toggle('generated-result',n.kind==='result'&&Boolean(n.src));card.dataset.id=n.id;card.style.left=n.x+'px';card.style.top=n.y+'px';card.classList.toggle('selected',selected===n.id);card.classList.toggle('boxed',!selected&&boxed.has(n.id));world.append(card);addNodeTitle(card,n);
 ports(card,n);
 showResultReference(card,n);
 if(n.workflowSteps?.length){
  const run=button(card,activeWorkflow===n.id?'正在运行整套':'运行整套',()=>runWorkflow(n));run.className='run-workflow';
  run.disabled=Boolean(activeWorkflow||running);
 }
 if(!isTool(n)){
  if(n.src)addFavoriteStar(card,n,true);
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
   if(n.src){
    let display=displayedImages.get(n);
    if(!display||display.src!==n.src){
     const img=el('img','');img.decoding='async';img.draggable=false;img.src=n.src;
     display={img,src:n.src};displayedImages.set(n,display)
    }
    body.append(display.img)
   }
   if(n.src||n.kind==='style'){
    if(n.kind==='style'){
     const replace=button(card,'',()=>library('styles',n));setNodeIcon(replace,'replace','替换风格');replace.classList.add('replace-style')
    }else if(n.kind!=='result')setNodeIcon(button(card,'',()=>uploadInto(n)),'replace','替换图片');
    if(n.src&&selected===n.id&&editingImage===n)drawImageEdit(card,n);
    if(n.src)setNodeIcon(button(card,'',()=>download(n.src,n.name.replace(/\.(png|jpe?g|webp)$/i,'')+'.'+(n.src.match(/^data:image\/([a-z]+)/)?.[1]||'png'))),'download','下载图片');
   }else if(n.workflowOutput){body.classList.add('workflow-output');body.append(el('span','等待上游结果'))}
   else {button(body,'上传图片',()=>uploadInto(n));if(n.workflowSteps?.length)body.append(el('small','或选中此框，按 Ctrl+V 粘贴图片'))}
  }

 }
 else{
  card.classList.add('toolnode');
  if(['template','atlas','psd','controls'].includes(n.kind))addFavoriteStar(card,n);
  const presentation=n.presentation?.cover?n.presentation:catalog?.find(t=>t.name===(n.originalName||n.name)&&t.cover);
  const fixed=fixedEggCover(n.originalName||n.name);
  const item=fixed?{...presentation,cover:fixed,cell:null}:presentation;
  if(!item&&!catalog&&!catalogLoading&&['atlas','template'].includes(n.kind))loadWorkflowCatalog().then(render).catch(()=>{});
  const preview=button(card,'',()=>{selected=n.id;render()});preview.className='preview';preview.title='打开节点设置';
  const styleImage=n.kind==='controls'?board.styles.find(style=>style.name===n.style)?.src:null;
  if(n.kind==='psd'&&!styleImage){const im=new Image();im.src='workflow-library/egg-psd.png';im.alt='原位拼合案例';preview.append(im)}
  else if(styleImage){const im=new Image();im.src=styleImage;im.alt=n.style+'参考图';im.draggable=false;preview.append(im)}
  else if(item?.cover&&item.cell==null){const im=el('img','');im.src='workflow-library/'+item.cover;im.alt=n.name+'模板封面';im.draggable=false;preview.append(im)}
  else if(item?.cover){const pic=el('span','');pic.style.backgroundImage='url("workflow-library/'+item.cover+'")';pic.style.backgroundSize='800% 800%';pic.style.backgroundPosition=(item.cell%8)*100/7+'% '+Math.floor(item.cell/8)*100/7+'%';preview.append(pic)}else categoryIcon(preview,item||{name:n.originalName||n.name,tags:n.presentation?.tags});

  const failure=(n.validationFailed&&generationIssue(n,generationSource(n)))||n.generationError;
  if(failure&&!n.busy){const note=el('div',failure);note.className='node-failure';note.setAttribute('role','alert');card.append(note)}
  if(n.busy)showGenerationProgress(card,n);
  if(selected!==n.id)continue;
  const settings=el('div','');settings.className='settings';settings.inert=Boolean(locked(n));card.append(settings);
  if(n.kind==='psd'){
   const inputs=assemblySources(n);
   for(const [label,slot,image] of [['原图参考','originalParent',inputs.original],['元素图集','parent',inputs.atlas]]){
    button(settings,label+' · '+(image?.name||'选择图片'),()=>pickReference(n,slot))
   }
   button(settings,'按原图自动拼合',()=>autoAssemble(n).catch(e=>msg(e.message,'error')));
   button(settings,'校准棋盘',()=>calibrateBoard(n));
   button(settings,'手动调整与导出',()=>assemble(n).catch(e=>msg(e.message,'error')));
   continue
  }
  settings.classList.add('generation-panel');
  {const input=el('textarea','');input.setAttribute('aria-label','补充生成要求');input.placeholder=requiredPrompt(n)||'补充生成要求…';input.title=item?.hint||'';input.value=n.prompt||'';input.oninput=()=>{n.prompt=input.value;changed()};settings.append(input)}
  if(n.kind==='controls'){const select=el('select','');for(const style of [...presets,...board.styles.map(s=>s.name)])select.add(new Option(style,style));select.value=n.style||presets[0];select.onchange=()=>{delete n.styleParent;if(lookup(n.parent)?.kind==='style')delete n.parent;n.style=select.value;changed();render()};settings.append(select)}
  const options=el('div','');options.className='generation-options';settings.append(options);
  const picker=el('details','');options.append(picker);
  const summary=el('summary','');picker.append(summary);
  const menu=el('section','');menu.className='size-menu';picker.append(menu);menu.append(el('small','输出画幅'));
  const sizes=el('div','');sizes.className='size-presets';sizes.setAttribute('role','group');sizes.setAttribute('aria-label','输出画幅');menu.append(sizes);
  picker.onkeydown=e=>{if(e.key==='Escape'&&picker.open){e.stopPropagation();picker.open=false;summary.focus()}};
  const current=generationSize(n);
  for(const [ratio,dimensions] of generationDimensions){
   const chip=button(sizes,ratio,()=>{n.dimensions=dimensions;changed();for(const b of sizes.children)b.setAttribute('aria-pressed',String(b===chip));pixels.textContent=formatPixels(dimensions);summary.textContent=ratio+' · '+generationCount(n)+'张';picker.open=false;summary.focus()});
   chip.title=formatPixels(dimensions);chip.setAttribute('aria-pressed',String(dimensions===current))
  }
  const pixels=el('span',formatPixels(current));pixels.className='size-pixels';menu.append(pixels);summary.textContent=[...generationDimensions].find(([,size])=>size===current)?.[0]+' · '+generationCount(n)+'张';summary.title='生成参数';
  if(!n.portraitCrop){
   menu.append(el('div','生成张数'));
   const counts=el('div','');counts.className=sizes.className;menu.append(counts);
   for(const count of [1,2,3,4]){
    const choice=button(counts,count+'张',()=>{n.generationCount=count;changed();for(const control of counts.children)control.setAttribute('aria-pressed',String(control===choice));summary.textContent=[...generationDimensions].find(([,size])=>size===generationSize(n))?.[0]+' · '+count+'张'});
    choice.setAttribute('aria-pressed',String(count===generationCount(n)));
   }
  }
  if(pendingWorkflow?.step===n&&lookup(pendingWorkflow.input.id)===pendingWorkflow.input){
   const parent=pendingWorkflow.input;
   button(settings,'填写后运行整套',()=>runWorkflow(parent)).disabled=running
  }
  const submit=button(options,'生成',()=>generate(n));submit.className='generate-submit';submit.title=submit.ariaLabel='生成';submit.disabled=Boolean(n.busy||activeStep||activeWorkflow)
 }
 }transform();drawRows();
 refreshWireVisibility();
 if(resume){
  const card=Array.from(world.querySelectorAll('article')).find(item=>item.dataset.id===resume.id);
  if(resume.title)card?.querySelector('.node-title')?.dispatchEvent(new MouseEvent('dblclick'));
  const field=card?.querySelector(resume.title?'.node-name-input':'textarea');
  if(field&&!field.closest('[inert]')){field.focus({preventScroll:true});field.value=resume.value;field.setSelectionRange(resume.start,resume.end)}
 }
 }
 function categoryIcon(host,item){
  const text=[item.name,...item.tags||[]].join(' ');
  const paths=/六角|六边/.test(text)?'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10':
   /等距|地形|地图|场景|街景/.test(text)?'M2 7l6-3 8 3 6-3v14l-6 3-8-3-6 3z M8 4v14 M16 7v14':
   /帧|动作|动画|特效/.test(text)?'M3 5h18v14H3z M7 5v14 M17 5v14 M10 9l4 3-4 3z':
   /角色|人物|骑士|萌宠|剑士/.test(text)?'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21c0-9 16-9 16 0':
   /界面|页面|弹窗/.test(text)?'M2 4h20v16H2z M2 9h20 M8 9v11':
   /像素/.test(text)?'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z':'M12 2l9 6-9 6-9-6z M3 13l9 6 9-6';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-label','类别图标');svg.classList.add('category-icon');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths);svg.append(path);host.append(svg)
 }
 const editDrafts=new WeakMap();
 let editingImage=null;
 async function openCanvasEdit(n){
  selected=n.id;boxed.clear();editingImage=n;render();
  nodeCards.get(n.id)?.querySelector('.image-instruction textarea')?.focus({preventScroll:true})
 }
 function drawImageEdit(card,n){
  const panel=el('div','');panel.className='settings generation-panel image-instruction';card.append(panel);
  const input=el('textarea','');input.placeholder='描述你想怎么改这张图…';input.ariaLabel='图片修改要求';
  input.value=editDrafts.get(n)||'';panel.append(input);
  const actions=el('div','');actions.className='generation-options';panel.append(actions);
  const details=el('details',''),summary=el('summary','原图 · 1张'),size=el('section','沿用原图尺寸');
  size.className='size-menu';details.append(summary,size);actions.append(details);
  const picture=card.querySelector('.sourcebody img');
  function showSize(){
   const w=picture?.naturalWidth,h=picture?.naturalHeight;if(!w||!h)return;
   let a=w,b=h;while(b){const remainder=a%b;a=b;b=remainder}
   summary.textContent=w/a>99||h/a>99?'原图 · 1张':(w/a)+':'+(h/a)+' · 1张';
   size.textContent='沿用原图尺寸 '+w+' × '+h+' px'
  }
  if(picture?.complete)showSize();else picture?.addEventListener('load',showSize,{once:true});
  const status=el('small','');status.setAttribute('role','status');actions.append(status);
  const owner=board,source=n.src;
  function current(){if(owner!==board||lookup(n.id)!==n||n.src!==source)throw Error('来源图片已更换，请重新编辑')}
  async function generate({mode,prompt,region,width,height}){
   current();if(running||activeWorkflow||window.studio?.isBusy())throw Error('请等待当前任务完成');
   activeStep={nodes:[n]};running=true;let result;
   try{
    let src=source;
    if(mode==='扩画面'){
     const canvas=document.createElement('canvas'),image=new Image();image.src=src;await image.decode();
     const dx=Math.ceil(width/8),dy=Math.ceil(height/8);
     if(Math.max(width+dx*2,height+dy*2)>6000)throw Error('扩展后超过 6000 像素');
     canvas.width=width+dx*2;canvas.height=height+dy*2;canvas.getContext('2d').drawImage(image,dx,dy);
     width=canvas.width;height=canvas.height;src=canvas.toDataURL()
    }
    const doc=ShijieImageGeneration.syntheticScene(src,width,height);
    result=await ShijieSmartSplit.replaceImage(doc,{targetId:'generated-image',region,selection:null,prompt:mode+'。'+prompt});
    const candidate=result?.nodes?.find(v=>v.id==='generated-image');
    if(!candidate?.src||candidate.imageReplacement?.reviewOnlyReason)throw Error(candidate?.reviewIssue||'未取得可用候选');
    current();return candidate.src
   }finally{if(result)ShijieSmartSplit.releaseSession(result);activeStep=null;running=false}
  }
  const submit=button(actions,'生成',async()=>{
   const prompt=input.value.trim();if(!prompt||submit.disabled)return;
   submit.disabled=true;status.textContent='正在修改图片…';
   try{
    const img=new Image();img.src=source;await img.decode();
    const src=await generate({mode:'按描述编辑原图',prompt,region:null,width:img.naturalWidth,height:img.naturalHeight});
    current();editDrafts.delete(n);editingImage=null;append('result',n.name+' · 编辑结果',n,{src});msg('编辑结果已加入画布','success')
   }catch(error){status.textContent=error.message;msg(error.message,'error')}
   finally{submit.disabled=!input.value.trim()}
  });
  submit.className='generate-submit';submit.disabled=!input.value.trim();
  input.oninput=()=>{editDrafts.set(n,input.value);submit.disabled=!input.value.trim()||running};
  input.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();submit.click()}};

 }
 function menu(n){library('tools',n)}
 function nearbyResultPosition(tool){
  const stepX=370,stepY=350;
  for(let distance=1;;distance++){
   for(let row=0;row<distance;row++){
    const x=tool.x+(distance-row)*stepX;
    const offsets=row===0?[0]:[row,-row];
    for(const offset of offsets){
     const y=tool.y+offset*stepY;
     if(!board.nodes.some(node=>Math.abs(node.x-x)<310&&Math.abs(node.y-y)<320))return {x,y}
    }
   }
  }
 }
 function generationCount(node){return [1,2,3,4].includes(node.generationCount)&&!node.portraitCrop?node.generationCount:1}
 function putWorkflowResult(tool,name,data,useWorkflowOutput=true){
  const output=useWorkflowOutput&&board.nodes.find(n=>n.parent===tool.id&&n.workflowOutput);
  const workflowRun=lookup(activeWorkflow)?.workflowRun;
  const result=output||append('result',name,tool,{...data,...nearbyResultPosition(tool),workflowRun},true);
  if(output)Object.assign(output,data,{workflowRun});
  if(selected===tool.id&&!ui.activeElement?.matches('input,textarea'))selected=result.id;
  return result
 }
 const generationDimensions=new Map([['1:1','1024×1024'],['4:3','1536×1152'],['3:2','1536×1024'],['16:9','1792×1008'],['2:1','2048×1024'],['21:9','2016×864'],['3:4','1152×1536'],['2:3','1024×1536'],['9:16','1008×1792']]);
 function formatPixels(size){return size.replace('×',' × ')+' px'}
 function generationSize(node){
  if([...generationDimensions.values()].includes(node.dimensions))return node.dimensions;
  if((node.workflowPortrait||board.nodes.some(input=>input.workflowName===workflowPresets[0].name&&input.workflowSteps?.includes(node.id)))&&!node.ratio)return '1024×1536';
  const ratio=node.ratio||node.presentation?.ratio;
  if(generationDimensions.has(ratio))return generationDimensions.get(ratio);
  const [width,height]=String(ratio||'3:2').split(':').map(Number);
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
 function styleSource(n){const parent=lookup(n.parent);return lookup(n.styleParent)||(parent?.kind==='style'?parent:board.styles.find(s=>s.name===n.style))}
 function generationSource(n){
  const parent=lookup(n.parent);
  if(parent?.kind==='style')return null;return parent&&isTool(parent)?board.nodes.findLast(node=>node.parent===parent.id&&node.kind==='result'&&node.src):parent
 }
 function requiredPrompt(n){return n?.promptHint==='填写界面用途和内容'?'':n?.promptHint}
 function generationIssue(n,source){
  const upstream=lookup(n.parent);
  if(upstream?.busy||lookup(upstream?.parent)?.busy)return "请等待上游生成完成";
  if(requiredPrompt(n)&&!n.prompt?.trim())return requiredPrompt(n);
  if(n.output&&n.output!=='image')return '此模板需要'+(n.output==='video'?'视频':'音频')+'生成通道';
  if(n.refs>1)return '此模板需要多张参考图，当前通道支持一张';
  if(n.parent&&lookup(n.parent)?.kind!=='style'&&!source?.src)return '请先上传图片或完成上游生成';
  if((n.kind==='atlas'||n.refs)&&!source?.src&&!allowsTextOnly(n))return '请先连接参考图';
  return ''
 }
 function allowsTextOnly(node){
  const name=String(node.originalName||node.name).replace(/ · [0-9]+$/,'');
  return node.kind==='template'&&/^(游戏标志设计|游戏LOGO设计|运营海报设计(?:器)?|游戏宣传海报|活动弹窗设计)$/.test(name)&&Boolean(node.prompt?.trim());
 }
 function buildCanvasPrompt(node,instruction){
  const user=(node.prompt||'').trim();
  const output=['template','image-generation'].includes(node.kind)?'输出一张图片。':'一次生成一张透明PNG合集，元素分开排列并留足间距。';
  if(!user)return [instruction,output].join('\n');
  return ['本次用户要求（优先执行）',user,'模板任务',instruction,output,'若模板或参考图中的细节与本次用户要求冲突，以用户明确指定的修改为准；其余特征及模板布局继续保留。'].join('\n\n')
 }
 async function generate(n,workflowId=null){
  if(n.busy||activeStep||(activeWorkflow&&activeWorkflow!==workflowId)||window.studio?.isBusy())return msg('请等待当前任务完成');
  const upstream=lookup(n.parent),source=generationSource(n),issue=generationIssue(n,source);
  delete n.validationFailed;
  if(issue){n.validationFailed=true;n.status=issue;changed();render();return}
  generationSteps.set(n.id,{nodes:[n,source,upstream,styleSource(n)],previousStatus:n.status});running=true;n.busy=true;n.status='已提交';render();let result;
 try{if(n.portraitCrop){
   const src=await makePortraitCrop(source.src,n.portraitCrop);
   delete n.generationError;putWorkflowResult(n,n.name,{src});n.status='已完成';return
  }
  const c=document.createElement('canvas');const [width,height]=generationSize(n).split('×').map(Number);c.width=width;c.height=height;const layoutName=String(n.originalName||n.name).replace(/ · [0-9]+$/,'');
 const poster=/^(运营海报设计(?:器)?|宣传海报)$/.test(layoutName);
 const homepage=/^游戏官网(?:设计|制作|首页设计稿)$/.test(layoutName);
 const composition=poster
  ? '直接交付一张完整横版运营海报。以角色为主视觉，在同一版面写上清晰的活动主标题与简短活动信息。标题、角色和装饰通过统一的构图与视觉层级组织，保留真实可读文案。'
  : homepage
   ? '直接交付一张完整横版游戏官网首屏设计稿。顶部导航、主视觉、游戏名、简介、主要行动按钮和下方内容入口使用同一页面网格、对齐关系与连续构图，呈现实际可用的成品页面。'
   : '';
 const normalProportion=/^(Q版转正常|Q 版角色转常规比例)$/.test(layoutName);
 const proportionRule=normalProportion?'\n将原角色彻底重绘为六到七头身的全身常规比例。明显缩小头部相对身高，拉长躯干与腿部，重建肩宽和真实关节位置。保留五官辨识度、服装配饰和配色，参考图只用于角色身份和画风。禁止保留原来的大头短腿比例或仅改变姿势。':'';
 const doc=ShijieImageGeneration.syntheticScene(c.toDataURL(),c.width,c.height);
 const style=styleSource(n);
 const instruction=!source?.src&&allowsTextOnly(n)&&/^(游戏标志设计|游戏LOGO设计)$/.test(layoutName)
  ? '根据本次用户提供的名称和主题设计一张独立游戏标志。逐字保留指定名称，按主题设计字体和图形元素。'
  :n.kind==='image-generation'?(upstream?.kind==='style'?'按参考图的画风与用户描述生成一张图片。':'按用户描述生成一张图片，有参考图时参照其内容。'):n.kind==='template'?n.recipe:n.kind==='atlas'?atlasSplitInstruction:'依照参考画风设计一套新控件。风格：'+(n.style||presets[0]);
 const count=generationCount(n);
  const outcomes=await Promise.allSettled(Array.from({length:count},async (_,offset)=>{
   const index=offset+1;
   const response=await ShijieSmartSplit.replaceImage(doc,{intent:'generate',targetId:'generated-image',region:null,selection:null,reference:source?.src?{src:source.src,region:null}:null,styleReference:style?.src,fullComposition:Boolean(composition),prompt:buildCanvasPrompt(n,composition?instruction+'\n'+composition+' 外围可以透明。画幅内必须是完整成品版面，禁止拆成素材图集、空白标题底板或独立悬浮的组件。参考图用于角色和画风。':normalProportion?proportionRule:layoutName==='角色体型修改器'?instruction.replace('proportions of the design, ',''):instruction)},(_,message)=>updateGenerationProgress(n,(count>1?index+'/'+count+' · ':'')+message),{parallel:true});
   try{
    const src=response?.nodes?.[0]?.src;
    if(!src?.startsWith('data:image/'))throw Error('未收到图片');
    return src;
   }finally{if(response)ShijieSmartSplit.releaseSession(response)}
  }));
  const failures=[];
  let completed=0;
  for(const [offset,outcome] of outcomes.entries()){
   if(outcome.status==='rejected'){
    failures.push('第 '+(offset+1)+' 张：'+(outcome.reason?.message||String(outcome.reason)));
    continue;
   }
   const name=n.name+'结果'+(count>1?' '+(offset+1):'');
   putWorkflowResult(n,name,{src:outcome.value,generationReferenceId:source?.src?source.id:null},completed===0);
   completed++;
  }
  if(failures.length)throw Error((count>1?'已完成 '+completed+'/'+count+' 张。':'')+failures[0]);
  delete n.generationError;n.status='已完成';msg(completed+' 张结果已加入画布','success')}
 catch(e){n.generationError=n.status=e.message||String(e)}finally{if(result)ShijieSmartSplit.releaseSession(result);generationSteps.delete(n.id);running=generationSteps.size>0;n.busy=false;changed();render()}}
 async function editWorkflowPsd(result,host){
  if(!window.agPsd)await new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='workflow-psd-reader.js';
   script.onload=resolve;script.onerror=()=>reject(Error('PSD 图层读取器加载失败'));document.head.append(script)
  });
  const data=await (await fetch(result.psd)).arrayBuffer();
  const psd=window.agPsd.readPsd(data,{skipCompositeImageData:true,skipThumbnail:true});
  if(!window.openWorkflowLayerEditor)await new Promise((ok,no)=>{const script=document.createElement('script');script.src='workflow-layer-editor.js';script.onload=ok;script.onerror=()=>no(Error('图层编辑器加载失败'));document.head.append(script)});
  host.replaceChildren();openWorkflowLayerEditor({host,doc:psd,result,notify:msg,download:()=>download(result.psd,result.name+'.psd'),commit(preview,psd){result.src=preview;result.psd=psd;changed()}});
  const panel=host.querySelector('.workflow-layer-editor'),save=Array.from(panel?.querySelectorAll('button')||[]).find(b=>b.textContent==='下载 PSD');
  if(save){setNodeIcon(save,'download','下载 PSD');panel.append(save)}

 }
 function assemblySources(node){
  const resolve=id=>{const p=lookup(id);return p&&isTool(p)?board.nodes.slice().reverse().find(v=>v.kind==='result'&&v.parent===id):p};
  const atlas=resolve(node.parent);
  return {atlas,original:resolve(node.originalParent)||((lookup(atlas?.parent)?.kind==='atlas')?resolve(lookup(atlas.parent).parent):null)}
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
  activeStep={nodes:[node,atlas,original]};running=true;
  try{
   for(const [key,file] of [['ShijieBoardAssembly','workflow-board-assembly.js?v=source-placement-3'],['ShijiePSD','psd-exporter.js']])if(!window[key])await new Promise((ok,no)=>{const s=document.createElement('script');s.src=file;s.onload=ok;s.onerror=()=>no(Error('无法加载 '+file));document.head.append(s)});
   const assembly=await ShijieBoardAssembly(original.src,atlas.src,node.gridCalibration);
   const bytes=ShijiePSD.encodePSD(assembly),reader=new FileReader();
   const psd=await new Promise((ok,no)=>{reader.onload=()=>ok(reader.result);reader.onerror=no;reader.readAsDataURL(new Blob([bytes],{type:'application/octet-stream'}))});
   putWorkflowResult(node,'原位拼合结果',{src:assembly.preview,psd});
   msg('已按原位拼合 · '+assembly.types+' 种棋子 · '+assembly.count+' 个前景图层'+(assembly.sourceFallbacks?' · '+assembly.sourceFallbacks+' 格保留原图': ''),'success')
  }finally{activeStep=null;running=false;changed();render()}
 }
 async function assemble(node){
  const {atlas,original:origin}=assemblySources(node);
  if(!atlas?.src||!origin?.src)throw Error('请分别选择原图参考和元素图集');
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
 async function add(file,pos,target,preserveNode=false){if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('请选择 PNG、JPG 或 WebP');const src=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(Error('图片读取失败'));r.readAsDataURL(file)});if(target){if(lookup(target.id)!==target||locked(target))return msg('该节点已移除或正在使用');if(target.workflowSteps&&target.src!==src)delete target.workflowRun;if(preserveNode)target.src=src;else{if(target.originalName)target.originalName=file.name;else target.name=file.name;Object.assign(target,{src,kind:'image'})}changed();render();return target}return append('image',file.name,null,{...pos,src})}
 const libraryMime='application/x-shijie-workflow-card';
 let draggedCard=null;
 view.ondragover=e=>{
  if(draggedCard||e.dataTransfer.types.includes('Files')){
   e.preventDefault();e.dataTransfer.dropEffect='copy'
  }
 };
 view.ondrop=async e=>{
  e.preventDefault();
  const position=point(e.clientX,e.clientY);
  try{
   if(draggedCard&&e.dataTransfer.getData(libraryMime)===draggedCard.id){
    const {place}=draggedCard;draggedCard=null;
    await place(position);view.focus({preventScroll:true});return
   }
   for(const file of e.dataTransfer.files)await add(file,position)
  }catch(error){msg(error.message,'error')}
 };
 const main=q('main'),libraryPanel=q('#canvas-library'),divider=q('#library-divider');
 const libraryRail=q('.canvas-creation-actions'),libraryButtons=libraryRail.querySelectorAll('button');
 const libraryKey='workflow-canvas-library-layout';
 let layout={mode:'tools',open:true,width:null};
 try{
  const saved=JSON.parse(localStorage.getItem(libraryKey));
  if(saved&&Array.from(libraryButtons).some(tab=>tab.id===saved.mode)){
   layout={mode:saved.mode,open:saved.open!==false,width:Number.isFinite(saved.width)?saved.width:null}
  }
 }catch{}
 function rememberLayout(){try{localStorage.setItem(libraryKey,JSON.stringify(layout))}catch{}}
 function sizeLibrary(value=layout.width){
  if(!main.clientWidth)return;
  const space=main.clientWidth-libraryRail.offsetWidth-8;
  const max=Math.max(1,Math.floor(space-Math.min(280,space*.48))),min=Math.min(190,max);
  const width=Math.round(Math.max(min,Math.min(max,value??Math.min(440,Math.max(300,main.clientWidth*.30)))));
  main.style.setProperty('--library-width',width+'px');
  divider.setAttribute('aria-valuemin',min);divider.setAttribute('aria-valuemax',max);divider.setAttribute('aria-valuenow',width);
  return width
 }
 new ResizeObserver(()=>sizeLibrary()).observe(main);
 let resizing=null;
 divider.onpointerdown=e=>{
  if(e.button!==0||resizing)return;
  e.preventDefault();divider.focus();resizing={id:e.pointerId,x:e.clientX,width:libraryPanel.offsetWidth};
  divider.setPointerCapture(e.pointerId);divider.dataset.resizing=''
 };
 divider.onpointermove=e=>{
  if(resizing?.id===e.pointerId)sizeLibrary(resizing.width+e.clientX-resizing.x)
 };
 divider.onpointerup=e=>{
  if(resizing?.id!==e.pointerId)return;
  layout.width=sizeLibrary(resizing.width+e.clientX-resizing.x);rememberLayout();divider.releasePointerCapture(e.pointerId)
 };
 divider.onlostpointercapture=()=>{resizing=null;delete divider.dataset.resizing;sizeLibrary()};
 divider.onkeydown=e=>{
  const steps={ArrowLeft:-16,ArrowRight:16,Home:-Infinity,End:Infinity};
  if(!Object.hasOwn(steps,e.key))return;
  e.preventDefault();layout.width=sizeLibrary(libraryPanel.offsetWidth+steps[e.key]);rememberLayout()
 };
 function showLibraryPanel(mode){
  libraryPanel.hidden=false;divider.hidden=false;libraryPanel.className='library';libraryPanel.dataset.mode=mode;
  for(const tab of libraryButtons)tab.setAttribute('aria-expanded',String(tab.id===mode));
  if(mode!=='reference'){layout.mode=mode;layout.open=true;rememberLayout()}
  sizeLibrary()
 }
 function closeLibraryPanel(){
  layout.open=false;rememberLayout();libraryPanel.hidden=true;divider.hidden=true;delete libraryPanel.dataset.mode;
  for(const tab of libraryButtons)tab.setAttribute('aria-expanded','false');
  q('#'+layout.mode).focus({preventScroll:true})
 }
 function restoreLibrary(){
  if(layout.open)library(layout.mode,null,null,false);
  else if(!libraryPanel.hidden)closeLibraryPanel()
 }
 for(const tab of libraryButtons)tab.onclick=()=>{
  if(libraryPanel.dataset.mode===tab.id){closeLibraryPanel();return}
  library(tab.id,tab.id==='styles'?lookup(selected):null)
 };
 document.addEventListener('pointerdown',event=>{
  if(dialog.hidden||libraryPanel.dataset.mode!=='reference')return;
  const path=event.composedPath();
  if(![libraryPanel,libraryRail,divider].some(element=>path.includes(element)))restoreLibrary()
 },true);
 let catalog;
 let catalogLoading,styleCatalog;
 let libraryRequest=0;
 const recentTools=[];
 const favoriteIcon='<svg class="favorite-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M11.26 2.95Q12.00 1.70 12.74 2.95L14.81 6.48Q15.35 7.39 16.38 7.62L20.38 8.50Q21.80 8.82 20.83 9.90L18.12 12.97Q17.42 13.76 17.52 14.81L17.91 18.89Q18.05 20.33 16.72 19.75L12.97 18.12Q12.00 17.70 11.03 18.12L7.28 19.75Q5.95 20.33 6.09 18.89L6.48 14.81Q6.58 13.76 5.88 12.97L3.17 9.90Q2.20 8.82 3.62 8.50L7.62 7.62Q8.65 7.39 9.19 6.48Z"/></svg>';
 function setFavoriteAppearance(control,saved){
  if(!control.querySelector('.favorite-icon'))control.insertAdjacentHTML('afterbegin',favoriteIcon);
  control.setAttribute('aria-pressed',String(saved))
 }
 const favoriteStore='workflow.favoriteTemplates.v1';
 let redrawFavorites=null;
 function readFavorites(){
  try{const saved=JSON.parse(localStorage.getItem(favoriteStore));return new Set(Array.isArray(saved)?saved:[])}catch{return new Set()}
 }
 let favoriteTemplates=readFavorites();
 function refreshStars(){
  for(const star of world.querySelectorAll('.template-star')){
   if(star.dataset.image){
    const n=lookup(star.dataset.image);if(n)paintStar(star,favoriteImages.has(n.src),n.name);
    continue
   }
   const saved=favoriteTemplates.has(star.dataset.template);
   setFavoriteAppearance(star,saved);
   star.title=star.ariaLabel=(saved?'取消收藏':'收藏模板')+' · '+star.dataset.template
  }
  redrawFavorites?.()
 }
 window.addEventListener('storage',event=>{if(event.key===favoriteStore||event.key===null){favoriteTemplates=readFavorites();refreshStars()}});
 const favoriteImages=new Map();
 let imageRevision=0;
 async function reloadFavoriteImages(){
  const revision=++imageRevision,db=await handleStore;if(!db)return;
  const rows=await new Promise((resolve,reject)=>{
   const req=db.transaction('handles').objectStore('handles').getAll(IDBKeyRange.bound('fav-image:','fav-image;'));
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
  });
  if(revision!==imageRevision)return;
  favoriteImages.clear();for(const row of rows)favoriteImages.set(row.src,row);
  refreshStars()
  if(!drawer.hidden&&page==='画布元素'&&typeFilter==='★ 收藏')drawRows()
 }
 async function toggleFavoriteImage(n){
  const {name,src}=n,previous=favoriteImages.get(src),db=await handleStore;
  if(!db)throw Error('无法打开图片收藏库');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(src));
  const key='fav-image:'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('handles','readwrite'),store=tx.objectStore('handles');
   if(previous)store.delete(key);else store.put({name,src},key);
   tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error)
  });
  await reloadFavoriteImages();
  localStorage.setItem('workflow.favoriteImages.changed',crypto.randomUUID())
 }
 window.addEventListener('storage',event=>{if(event.key==='workflow.favoriteImages.changed')reloadFavoriteImages().catch(error=>msg(error.message,'error'))});
 function paintStar(star,saved,label){
  setFavoriteAppearance(star,saved);
  star.title=star.ariaLabel=(saved?'取消收藏':'收藏')+' · '+label
 }
 function addFavoriteStar(card,n,image=false){
  const key=n.originalName||n.name;
  const star=button(card,'',event=>{
   event.stopPropagation();
   if(image){star.disabled=true;toggleFavoriteImage(n).catch(e=>msg('图片收藏失败：'+e.message,'error')).finally(()=>{star.disabled=false});return}
   const next=readFavorites();
   if(next.has(key))next.delete(key);else next.add(key);
   try{localStorage.setItem(favoriteStore,JSON.stringify([...next]))}catch{return msg('收藏保存失败，请重试','error')}
   favoriteTemplates=next;refreshStars()
  });
  star.className='template-star';if(image)star.dataset.image=n.id;else star.dataset.template=key;
  const saved=favoriteTemplates.has(key);
  setFavoriteAppearance(star,saved);
  star.title=star.ariaLabel=(saved?'取消收藏':'收藏模板')+' · '+key;
  if(image)paintStar(star,favoriteImages.has(n.src),n.name);
  star.onpointerdown=event=>event.stopPropagation()
 }
 async function loadWorkflowCatalog(){
  if(catalog)return catalog;
  catalogLoading ||= new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='workflow-library/catalog.js';
   script.onload=()=>resolve(window.ShijieWorkflowCatalog);script.onerror=()=>reject(Error('工具目录读取失败'));
   document.head.append(script);
  });
  try{return catalog=(await catalogLoading).map(item=>{const cover=fixedEggCover(item.name);return cover?{...item,cover,cell:null}:item})}finally{catalogLoading=null}
 }

 function roleFlow(name,steps){
  return {name,category:'角色',output:steps.map(step=>step[2]).join('、'),steps}
 }
 const bust=['角色概念展示',0,'标准胸像','绘制一张正面胸像，头顶留少量安全边距，肩部入画，头脸居中，透明背景。','1:1'];
 const portrait=['角色概念展示',0,'标准对话立绘','单人正面半身立绘，平视镜头，自然表情，透明背景，人物水平居中。','3:4'];
 const roleWorkflows=[
  roleFlow('角色设定图',[['角色三视图制作',0,'角色三视图'],['角色概念展示',1,'完整设定页','根据参考三视图排版一张完整角色设定页，包含正侧背视图、服装局部特写及配色色块。'],['角色资源拆分',1,'服饰细节与配色','从此三视图提取帽饰、上衣、鞋子、标志性细节与配色，分区排列，忠于原造型。']]),
  roleFlow('游戏头像组',[bust,...['方形头像','圆形头像','对话框头像'].map((name,i)=>['角色概念展示',1,name,'','1:1',['square','circle','small'][i]])]),
  roleFlow('聊天表情包',[['一键表情图', 0, '表情贴纸', '按用户指定的表情绘制角色贴纸，保留角色特征，透明背景。', '1:1', null, '填写想要的表情和动作']]),
  roleFlow('剧情对话立绘',[portrait,['一键表情图', 1, '对话表情', '根据用户描述改变表情，保持立绘的构图和眼线。', '3:4', null, '填写对话时的表情'],['角色概念展示',1,'对话头像','','1:1','face']]),
  roleFlow('角色换装套组',[['角色换装', 0, '角色换装', '按用户描述更换服装，保留角色身份、比例和姿势。', '2:3', null, '填写服装或造型要求']]),
  roleFlow('角色动作设定',[['批量动作设计', 0, '角色动作', '依照用户指定的动作绘制关键姿势，保留角色造型。', '2:3', null, '填写角色动作']]),
  roleFlow('同世界观 NPC',[['NPC生成器', 0, 'NPC 设计', '按用户要求设计 NPC，沿用参考的头身比、材质和画风。', '2:3', null, '填写 NPC 身份或设计要求']]),
  roleFlow('角色主题游戏界面',[['角色界面设计器', 0, '主题界面', '根据输入角色的形象和画风设计完整的角色主题游戏界面；如有补充要求，按要求调整。', '9:16'],['界面元素拆分',1,'界面元素图集']]),
 ];
 async function makePortraitCrop(source,mode){
  const img=new Image();img.src=source;await img.decode();
  const face=mode==='face',size=mode==='small'?128:512;
  const side=Math.min(img.width,img.height)*(face?0.76:1);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  if(mode==='circle'){ctx.beginPath();ctx.arc(size/2,size/2,size/2,0,2*Math.PI);ctx.clip()}
  ctx.drawImage(img,(img.width-side)/2,face?0:(img.height-side)/2,side,side,0,0,size,size);
  return canvas.toDataURL('image/png')
 }
 const workflowPresets=[
  {name:'角色 → 三消界面 → 分层 PSD',portrait:true,output:'三消界面、透明图集、分层 PSD',steps:[['消除游戏设计器',0],['界面元素拆分',1],['按原图拼合 PSD',2]]},
  {name:'角色 → 设定包',output:'三视图、表情图、角色部件图',steps:[['角色三视图制作',0],['一键表情图',0],['角色资源拆分',0]]},
  {name:'场景 → 等距地图素材',output:'等距场景、背景、场景元素图集',steps:[['将场景内容转化为等距视角',0],['背景提取器',1],['场景元素拆分',1]]},
  {name:'游戏界面 → 商店宣传图',output:'商店展示图、宣传海报',steps:[['商店截屏设计器',0],['运营海报设计',0]]},
  {name:'主题图 → 二合界面与图标',output:'二合界面、图标方案、界面图集',steps:[['二合界面生成器',0],['二合图标生成器',0],['界面元素拆分',1]]}
 ,...roleWorkflows];
 let activeWorkflow=null,pendingWorkflow=null;
 async function addWorkflow(preset,position){
  
  const available=await loadWorkflowCatalog();
  const tools=preset.steps.map(([name])=>name==='按原图拼合 PSD'?{name,output:'psd'}:available.find(t=>t.name===name&&t.site==='SeaGames'&&t.output==='image'&&t.refs<=1));
  if(tools.some(t=>!t))throw Error('工作流缺少可用的工具');
  const source=position?null:lookup(selected);
  const input=source?.src&&!locked(source)&&!isTool(source)&&!source.workflowSteps?source:{
   id:crypto.randomUUID(),kind:'input',name:'工作流输入图',x:position?.x??20,y:20
  };
  const top=position?.y??(board.nodes.length?Math.max(...board.nodes.map(n=>n.y))+420:20);
  if(input!==source){input.y=top;board.nodes.push(input)}
  const nodes=[input],steps=[],columns=[0],rows=new Map();
  const outputNames={'消除游戏设计器':'三消界面','界面元素拆分':'透明图集','按原图拼合 PSD':'原位拼合结果','角色三视图制作':'角色三视图','一键表情图':'表情图','角色资源拆分':'角色部件图','将场景内容转化为等距视角':'等距场景','背景提取器':'背景图','场景元素拆分':'场景元素图集','商店截屏设计器':'商店展示图','运营海报设计':'宣传海报','二合界面生成器':'二合界面','二合图标生成器':'二合图标'};
  for(const [index,item] of tools.entries()){
   const parentIndex=preset.steps[index][1],column=columns[parentIndex]+1,row=rows.get(column)||0;
   rows.set(column,row+1);columns.push(column);
   const tool={id:crypto.randomUUID(),parent:nodes[parentIndex].id,name:preset.steps[index][2]||item.name,ratio:preset.steps[index][4],portraitCrop:preset.steps[index][5],promptHint:preset.steps[index][6],
    workflowPortrait:preset.portrait,kind:item.output==='psd'?'psd':item.name==='界面元素拆分'?'atlas':'template',
    x:input.x+column*730-365,y:top+row*420,recipe:preset.steps[index][3]||item.prompt,refs:item.refs,output:item.output,site:item.site,
    presentation:{cover:item.cover,cell:item.cell,tags:item.tags,hint:item.hint||item.desc,ratio:item.ratio,fixed:item.fixed,promptMode:item.promptMode}};
   const output={id:crypto.randomUUID(),parent:tool.id,kind:'result',workflowOutput:true,name:preset.steps[index][2]||outputNames[item.name],x:tool.x+365,y:tool.y};
   if(tool.kind==='psd'&&steps[parentIndex-1]?.kind==='atlas')tool.originalParent=steps[parentIndex-1].parent;
   steps.push(tool);nodes.push(output);board.nodes.push(tool,output);
  }
  input.workflowSteps=steps.map(n=>n.id);input.workflowName=preset.name;
  selected=input.id;boxed.clear();changed();render();if(!position)fitAll()
 }
 async function runWorkflow(input){
  if(activeWorkflow||running)return;
  if(!input.src)return msg('请先上传或粘贴输入图片');
  const ids=input.workflowSteps.slice();
  const missing=ids.map(lookup).find(n=>requiredPrompt(n)&&!n.prompt?.trim()&&!board.nodes.some(r=>input.workflowRun&&r.parent===n.id&&r.src&&r.workflowRun===input.workflowRun));
  if(missing){
   pendingWorkflow={input,step:missing};selected=missing.id;render();
   const field=nodeCards.get(missing.id)?.querySelector('textarea');
   field?.focus({preventScroll:true});
   return msg('整套尚未开始：'+missing.promptHint)
  }
  pendingWorkflow=null;
  if(ids.some(id=>!lookup(id)))return msg('工作流缺少节点，请重新添加预设');
  input.workflowRun ||= crypto.randomUUID();
  activeWorkflow=input.id;render();
  try{
   for(const [index,id] of ids.entries()){
    const step=lookup(id);
    if(!step)throw Error('工作流节点已移除');
    if(board.nodes.some(n=>n.parent===id&&n.kind==='result'&&n.src&&n.workflowRun===input.workflowRun))continue;
    step.status=`第 ${index+1}/${ids.length} 步`;
    if(step.kind==='psd')await autoAssemble(step);else await generate(step,input.id);
    if(step.validationFailed||step.generationError)return;
    if(!board.nodes.some(n=>n.parent===id&&n.kind==='result'&&n.src&&n.workflowRun===input.workflowRun))throw Error(step.status||step.name+'未产出结果');
   }
   msg('工作流完成','success')
  }catch(error){msg('工作流已停在当前步骤 · '+error.message,'error')}
  finally{activeWorkflow=null;render()}
 }
 async function library(mode,source,position,focusSearch=true){
  const panel=libraryPanel;showLibraryPanel(mode);panel.replaceChildren(el('p','正在读取素材库…'));
  const request=++libraryRequest;let curation;
  try{
   [curation]=await Promise.all([import('./workflow-curation.js'),loadWorkflowCatalog()]);
   if(mode==='styles'&&!styleCatalog){
    styleCatalog=await new Promise((resolve,reject)=>{
     const script=document.createElement('script');script.src='workflow-library/styles.js';
     script.onload=()=>resolve(window.ShijieWorkflowStyles);script.onerror=()=>reject(Error('风格目录读取失败'));
     document.head.append(script)
    })
   }
   if(request!==libraryRequest||panel.dataset.mode!==mode)return
  }
  catch(error){if(request!==libraryRequest||panel.dataset.mode!==mode)return;panel.textContent=error.message;button(panel,'关闭',()=>closeLibraryPanel());return}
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
  // Each family starts with the reviewed recipe used by new nodes.
  const families=[
   ['NPC生成器','NPC批量生成器'],['批量动作设计','批量动作图'],['T-pose三视图','角色T-POSE图'],
   ['设计APP ICON','设计APP Icon'],['文本消除器 V2','文本消除器'],['活动弹窗设计器 V2','活动弹窗设计器'],
   ['游戏官网设计','游戏官网制作'],['将场景内容转化为等距视角','转化为等距场景'],
   ['三消游戏界面生成','通用生图 · 三消游戏界面'],
   ['横板地图生成器','高清横版地图'],['像素风格转换器','高清转像素'],['像素横版地图','通用生图 · 横版像素地图'],
   ['角色Q版化','一键生成正面Q版人物'],['一键表情图','通用生图 · 大肥鱼表情包'],
   ['分页商店','国风商店'],['背包弹窗','国风背包'],['邮件','卡通邮件'],
   ['竖屏七日签到','庆典七日签到'],['章节暂停','弧形暂停菜单'],['角色信息页','写实角色信息'],
   ['派对游戏登录页','竖屏国风登录页'],['双人立绘对话','写实剧情对话','视觉小说对话'],
   ['折扇胜利结算','卷轴式胜利','小游戏挑战成功']
  ];
  const familyNames=new Map(families.flatMap(([first,...others])=>[first,...others].map(alias=>[alias,first])));
  const styles=new Map((mode==='styles'?styleCatalog:[]).map(item=>[item.name,item]));
  const tools=new Map();
  const recipes=new Set();
  for(const item of catalog){
   if(item.style&&!styles.has(item.style)){
    const group=Object.keys(styleGroups).find(key=>styleGroups[key].includes(item.style));
    styles.set(item.style,{...item,name:styleNames[item.style]||item.style,originalName:item.style,tags:[group||'主题风格']});
   }
   if(item.style&&!styles.get(item.style).cover?.startsWith('styles/')){
    const tags=styles.get(item.style).tags;
    const purposeTags={'角色':'角色用途','场景':'场景用途','界面设计':'界面用途','图标道具':'图标与道具用途'};
    for(const type of item.tags){const purpose=purposeTags[type];if(purpose&&!tags.includes(purpose))tags.push(purpose)}
   }
   const base=item.name.replace(/ · [0-9]+$/,'');
   const family=familyNames.get(base)||base;
   if(curation.hiddenTemplate(base)||curation.hiddenTemplate(family))continue;
   const prompt=(item.prompt||'').trim();
   if(item.output!=='image'||item.refs>1||!prompt||/^(?:模板 · 全能编辑|工具 · 全能编辑|工具 · 一键抠图|pixel|hd|ui|animation)$/i.test(prompt))continue;
   const recipe=JSON.stringify([prompt.replace(/\s+/g,' '),item.refs,item.ratio||'3:2']);
   if(recipes.has(recipe))continue;
   recipes.add(recipe);
   const name=toolNames[family]||family;
   if(!tools.has(name))tools.set(name,[]);
   tools.get(name).push(item);
  }
  const items=mode==='workflows'?workflowPresets.map((preset,index)=>{
   const example=catalog.find(item=>item.site==='SeaGames'&&item.name===preset.steps[0][0]);
   return {...preset,preset,cover:example?.cover,cell:example?.cell,desc:preset.output,site:'',tags:[preset.category||['界面设计','角色','场景','市场宣传','界面设计'][index]]};
  }):mode==='tools'?[{name:'按原图拼合 PSD',originalName:'拼成 PSD',cover:'egg-psd.png',tags:['导出'],site:'本地',refs:1,output:'psd',desc:'从图集取件，按原界面位置组装分层文件'},
   ...Array.from(tools,([name,versions])=>{
    const primary=versions.find(item=>(toolNames[item.name]||item.name)===name)||versions[0];
    const tags=[...new Set([...versions.flatMap(item=>item.tags.map(tag=>toolGroups[tag]||tag)),...curation.extraTemplateCategories(templateTitle(name))])];
    return {...primary,name,originalName:primary.name,tags,aliases:versions.map(item=>item.name)};
   })]:[...styles.values(),...board.styles.filter(s=>!s.catalogCover&&!styles.has(s.name)).map(s=>({...s,tags:['项目风格'],site:'我的'}))];
  panel.replaceChildren();const bar=el('div','');bar.className='libbar';bar.append(el('strong',q('#'+mode).textContent));panel.append(bar);
  const search=el('input','');search.type='search';search.placeholder='搜索名称、分类或用途';search.setAttribute('aria-label',search.placeholder);
  if(mode==='styles'&&source?.src)button(bar,'收藏当前图片',()=>{if(!board.styles.some(s=>s.src===source.src))board.styles.push({name:source.name+' · '+source.id.slice(0,4),src:source.src});changed();library(mode,source)});
  const filters=el('div',''),grid=el('div','');filters.className='filters';grid.className='gallery catalog-gallery';panel.append(filters,grid);
  let tag='全部',openGroup=null;
  const groups=mode==='tools'?curation.groupExamples(items):items;
  let onlyFavorites=false,favoriteType='模板';
  const favoriteKey=item=>mode==='tools'?(item.originalName||item.name):mode+':'+item.name;
  const isLibraryFavorite=item=>mode==='tools'
   ?[item.name,item.originalName,...(item.aliases||[])].some(key=>favoriteTemplates.has(key))
   :favoriteTemplates.has(favoriteKey(item));
  function toggleLibraryFavorite(item){
   const next=readFavorites();
   if(isLibraryFavorite(item)){
    for(const key of mode==='tools'?[item.name,item.originalName,...(item.aliases||[])]:[favoriteKey(item)])next.delete(key)
   }else next.add(favoriteKey(item));
   try{localStorage.setItem(favoriteStore,JSON.stringify([...next]))}catch{return msg('收藏保存失败，请重试','error')}
   favoriteTemplates=next;refreshStars()
  }
  async function use(item,dropPosition){
   if(item.preset){await addWorkflow(item.preset,dropPosition);return}
   if(mode==='tools'){const name=item.nodeName||item.name;const previous=recentTools.indexOf(name);if(previous>=0)recentTools.splice(previous,1);recentTools.unshift(name);recentTools.length=Math.min(12,recentTools.length)}
   const activeBoard=board;
   const ref=dropPosition?null:lookup(source?.id);
   const place=dropPosition||position||pastePosition();
   if(mode==='styles'){
    let style=item.src?item:board.styles.find(s=>s.catalogCover===item.cover&&s.name===item.name);
    if(!style){
     const im=new Image();im.src='workflow-library/'+item.cover;await im.decode();if(board!==activeBoard)return;
     const canvas=document.createElement('canvas');
     if(item.cell==null){
      canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;canvas.getContext('2d').drawImage(im,0,0)
     }else{
      canvas.width=canvas.height=192;const w=im.width/8,h=im.height/8;
      canvas.getContext('2d').drawImage(im,item.cell%8*w,Math.floor(item.cell/8)*h,w,h,0,0,192,192)
     }
     style={name:item.name,src:canvas.toDataURL(),catalogCover:item.cover};board.styles.push(style)
    }
    if(locked(ref)&&(ref.kind==='style'||isTool(ref)))return msg('运行中的参考设置暂时锁定');
    if(ref?.kind==='style'){
     if(ref.originalName)ref.originalName=style.name;else ref.name=style.name;ref.src=style.src;changed();render()
    }else if(ref&&(ref.src||isTool(ref))&&ref.kind!=='psd'){
     const target=isTool(ref)?ref:addImageGenerator(ref);
     const existing=board.nodes.find(node=>node.kind==='style'&&node.src===style.src);
     const node=existing||append('style',style.name,null,{src:style.src,x:target.x-370,y:target.y-340});
     link(node,target)
    }
    else append('style',style.name,null,{...place,src:style.src});
   }else {append(item.output==='psd'?'psd':(item.originalName||item.name)==='界面元素拆分'?'atlas':'template',item.nodeName||item.name,ref,{...place,recipe:item.prompt,refs:item.refs,output:item.output,site:item.site,presentation:{cover:item.cover,cell:item.cell,tags:item.tags,hint:item.hint||item.desc,ratio:item.ratio,fixed:item.fixed,promptMode:item.promptMode}})}
   if(!dropPosition)position=null;
  }
  const coverObserver=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries)if(isIntersecting){
    target.style.backgroundImage=target.dataset.cover;delete target.dataset.cover;coverObserver.unobserve(target)
   }
  },{root:grid,rootMargin:'120px'});
  function draw(){
   coverObserver.disconnect();grid.replaceChildren();
   if(onlyFavorites&&favoriteType==='图片'){
    const needle=search.value.trim().toLowerCase();
    for(const image of favoriteImages.values()){
     if(!image.name.toLowerCase().includes(needle))continue;
     const wrapper=el('div','');wrapper.className='favorite-image';grid.append(wrapper);
     const tile=button(wrapper,'',()=>append('image',image.name,null,{...pastePosition(),src:image.src}));tile.className='tile';
     const picture=new Image();picture.src=image.src;picture.className='cover';tile.append(picture,el('strong',image.name));
     const remove=button(wrapper,'',()=>toggleFavoriteImage(image).catch(e=>msg(e.message,'error')));
     remove.className='template-star';paintStar(remove,true,image.name)
    }
    if(!grid.children.length)grid.append(el('p',needle?'没有匹配的图片':'暂无收藏图片'));
    return
   }
   const needle=search.value.replace(/\s+/g,'').toLowerCase();
   if(openGroup){
    const back=button(grid,'‹ '+templateTitle(openGroup.name),()=>{openGroup=null;draw()});back.className='case-back';back.title='返回模板'
   }
   const visibleItems=openGroup?.cases||(onlyFavorites||needle||tag!=='全部'?items:groups);
   for(const item of visibleItems){if(onlyFavorites&&!isLibraryFavorite(item))continue;
    if((tag==='最近使用'?!recentTools.includes(item.name):tag!=='全部'&&!item.tags.includes(tag))||needle&&![mode==='tools'?templateTitle(item.name):item.name,mode==='tools'?[curation.exampleGroup(item),templateTitle(curation.exampleGroup(item))].join(' '):'',item.name,item.originalName,item.site,item.desc,...item.tags,...(item.aliases||[])].join(' ').replace(/\s+/g,'').toLowerCase().includes(needle))continue;
    const card=el('button','');card.className='tile';card.title=item.desc||item.name;const pic=el('div','');pic.className='cover';
    if(item.src||item.cover){pic.dataset.cover='url("'+(item.src||'workflow-library/'+item.cover)+'")';coverObserver.observe(pic);if(!item.src&&item.cell!=null){pic.style.backgroundSize='800% 800%';pic.style.backgroundPosition=(item.cell%8)*100/7+'% '+Math.floor(item.cell/8)*100/7+'%'}}else categoryIcon(pic,item);
    card.append(pic,el('strong',mode==='tools'?templateTitle(item.name):item.name),el('small',[item.site,...item.tags].join(' · ')));grid.append(card);
    if(item.cases){
     card.querySelector('strong').textContent=templateTitle(item.name);
     const count=el('span',item.cases.length+' 个模板');count.className='case-count';card.append(count);
     card.title='查看'+templateTitle(item.name)+'中的全部模板';
     card.onclick=()=>{openGroup=item;grid.scrollTop=0;draw()};continue
    }
    const wrapper=el('div','');wrapper.className='library-card';
    card.replaceWith(wrapper);wrapper.append(card);
    const star=button(wrapper,'',()=>toggleLibraryFavorite(item));star.className='template-star';
    paintStar(star,isLibraryFavorite(item),mode==='tools'?templateTitle(item.name):item.name);
    card.draggable=true;
    card.ondragstart=e=>{
     const id=crypto.randomUUID();
     draggedCard={id,place:position=>use(item,position)};
     e.dataTransfer.setData(libraryMime,id);e.dataTransfer.effectAllowed='copy'
    };
    card.ondragend=()=>{draggedCard=null};
    card.onclick=event=>use(item).then(()=>{if(event.detail)view.focus({preventScroll:true})}).catch(e=>msg(e.message,'error'));
   }if(!grid.children.length)grid.append(el('p','没有匹配项'))
  }
  const categories=el('div','');categories.className='category-chips';categories.setAttribute('role','group');
  categories.setAttribute('aria-label',q('#'+mode).textContent+'分类');
  const names=new Set(['全部',...(mode==='tools'?['最近使用']:[]),...items.flatMap(item=>item.tags)]);
  for(const name of names){
   const chip=button(categories,name,()=>{
    openGroup=null;
    tag=name;
    for(const sibling of categories.children)sibling.setAttribute('aria-pressed',String(sibling===chip));
    grid.scrollTop=0;draw()
   });
   chip.setAttribute('aria-pressed',String(name===tag))
  }
  redrawFavorites=draw;
  {
   const chips=Array.from(categories.children);
   const types=el('div','');types.className='category-chips';types.hidden=true;
   for(const name of ['模板','图片']){
    const type=button(types,name,()=>{favoriteType=name;for(const b of types.children)b.setAttribute('aria-pressed',String(b===type));grid.scrollTop=0;draw()});
    type.setAttribute('aria-pressed',String(name===favoriteType))
   }
   const favorites=button(bar,'收藏',()=>{
    openGroup=null;onlyFavorites=!onlyFavorites;categories.hidden=onlyFavorites;types.hidden=mode!=='tools'||!onlyFavorites;
    if(onlyFavorites){tag='全部';for(const chip of chips)chip.setAttribute('aria-pressed',String(chip.textContent===tag))}
    setFavoriteAppearance(favorites,onlyFavorites);
     grid.scrollTop=0;draw()
   });
   favorites.className='library-favorites';setFavoriteAppearance(favorites,false);filters.append(search,categories,types)
  }
  search.addEventListener('input',()=>{openGroup=null});
  search.oninput=draw;draw();if(focusSearch)search.focus()
 }
 const context=el('div','');context.className='portmenu node-context';context.hidden=true;view.append(context);
 view.addEventListener('contextmenu',e=>{
  if(e.ctrlKey||cutting){e.preventDefault();return}if(e.target.closest('aside,input,textarea,select,.settings'))return;
  e.preventDefault();const n=lookup(e.target.closest('article')?.dataset.id),pos=point(e.clientX,e.clientY);
  context.replaceChildren();context.hidden=false;
  const action=(label,fn)=>button(context,label,()=>{context.hidden=true;fn()});
  if(n){
   if(n.src&&!n.psd){
    action('编辑',()=>openCanvasEdit(n).catch(e=>msg(e.message,'error')));
    if(n.kind!=='style')action('替换图片',()=>choose('image/png,image/jpeg,image/webp',f=>add(f,null,n,true))).disabled=Boolean(locked(n))
   }
   if(isTool(n))action('编辑参数',()=>{selected=n.id;render()});
   if(n.src){
    action('复制图片',async()=>{try{
     const image=new Image();image.src=n.src;
     await navigator.clipboard.write([new ClipboardItem({'image/png':clipboardPng(image)})]);
     msg('已复制图片','success')
    }catch(error){msg('复制图片失败：'+error.message,'error')}});
    action('下载图片',()=>download(n.src,n.name));
    if(n.kind==='style')action('替换风格',()=>library('styles',n));
    else action('用作风格参考',()=>append('style',n.name,null,{src:n.src,x:n.x,y:n.y+340}))
   }
   action('创建副本',()=>pasteNodes(selectionNodes(n),{x:n.x+30,y:n.y+30}));
   context.append(el('hr',''));
   action('删除节点',()=>deleteNodes(!selected&&boxed.has(n.id)?new Set(boxed):new Set([n.id]))).classList.add('context-danger');
  }else{
   action('添加图片',()=>choose('image/png,image/jpeg,image/webp',f=>add(f,pos)));
   action('添加模板',()=>library('tools',null));action('浏览风格库',()=>library('styles',null));action('适应全部',fitAll)
  }
  const r=view.getBoundingClientRect();
  context.style.left=Math.max(8,Math.min(e.clientX-r.left+4,r.width-context.offsetWidth-8))+'px';
  context.style.top=Math.max(8,Math.min(e.clientY-r.top+4,r.height-context.offsetHeight-8))+'px';
 });
 window.addEventListener('pointerdown',e=>{if(!e.composedPath().includes(context))context.hidden=true;if(!e.composedPath().some(node=>node.matches?.('.portmenu,.port')))world.querySelectorAll('.output-menu').forEach(menu=>menu.remove())},true);
 dialog.addEventListener('keydown',e=>{if(e.key==='Escape')context.hidden=true});
 let space=false, hand=false;
 const rail=el('nav','');rail.id='rail';rail.setAttribute('aria-label','画布工具');view.append(rail);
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
 function capture(){
  const state=copyState({nodes:board.nodes,styles:board.styles});
  for(const n of state.nodes)if(n.busy){delete n.busy;n.status=generationSteps.get(n.id)?.previousStatus||''}
  return state
 }
 const positionOnlySnapshots=new WeakSet();
 let latest=capture();
 function changed(positionOnly=false){for(const node of board.nodes){if(node.validationFailed&&!generationIssue(node,generationSource(node)))delete node.validationFailed}markBoardDirty();undoSteps.push(latest);if(undoSteps.length>80)undoSteps.shift();redoSteps.length=0;latest=capture();if(positionOnly)positionOnlySnapshots.add(latest)}
 function replay(backward){
  const from=backward?undoSteps:redoSteps,to=backward?redoSteps:undoSteps;
  if(running||activeWorkflow)return msg('任务结束后可撤销或重做');if(!from.length)return;const previous=latest,next=from.pop();
  to.push(previous);latest=next;
  if(positionOnlySnapshots.has(backward?previous:next)&&board.nodes.length===next.nodes.length&&board.nodes.every((node,index)=>node.id===next.nodes[index].id)){
   for(const [index,node] of board.nodes.entries()){
    const target=next.nodes[index];
    if(node.x===target.x&&node.y===target.y)continue;
    node.x=target.x;node.y=target.y;movedCards.add(node)
   }
   for(const id of boxed)nodeCards.get(id)?.classList.remove('boxed');
   boxed.clear();
   markBoardDirty();
   queueMotion();return
  }
  Object.assign(board,copyState(latest));boxed.clear();if(!lookup(selected))selected=null;
  markBoardDirty();render()
 }
 icon('适应全部','M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',fitAll);
 const minimap=el('canvas','');minimap.id='workflow-minimap';minimap.width=192;minimap.height=114;minimap.hidden=displayPreferences.minimap===false;view.append(minimap);
 let minimapView;
 const minimapToggle=icon('小地图','M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm3 4h3v3H8zm6 0h2m-8 6h2m3-1h3v3h-3z',()=>{
  minimap.hidden=!minimap.hidden;
  minimapToggle.setAttribute('aria-pressed',String(!minimap.hidden));
  rememberDisplayPreference('minimap',!minimap.hidden);drawMinimap()
 });
 minimapToggle.setAttribute('aria-pressed',String(!minimap.hidden));
 const wireless=icon('无线模式','M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0m-9 4a5 5 0 0 1 6 0m-3 4h.01',()=>{
  wirelessMode=!wirelessMode;rememberDisplayPreference('wireless',wirelessMode);
  wireless.setAttribute('aria-pressed',String(wirelessMode));
  wireSelection=null;world.querySelector('.wire-selected')?.classList.remove('wire-selected');
  refreshWireVisibility(true)
 });
 wireless.setAttribute('aria-pressed',String(wirelessMode));
 const referenceToggle=icon('参考图预览','M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm-2 13 5-5 4 4 3-3 6 6M15 8h.01',()=>{
  const hidden=view.classList.toggle('hide-result-references');
  referenceToggle.setAttribute('aria-pressed',String(!hidden));rememberDisplayPreference('references',!hidden)
 });
 view.classList.toggle('hide-result-references',displayPreferences.references===false);
 referenceToggle.setAttribute('aria-pressed',String(displayPreferences.references!==false));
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
  const x=e.offsetX*minimap.width/minimap.clientWidth,y=e.offsetY*minimap.height/minimap.clientHeight;
  board.x=view.clientWidth/2-(left+(x-8)/scale)*board.k;
  board.y=view.clientHeight/2-(top+(y-8)/scale)*board.k;transform()
 };

 const drawer=el('section','');drawer.id='navigator';drawer.hidden=true;
 const browse=button(view,'☷  画布元素',()=>{drawer.hidden=!drawer.hidden;if(!drawer.hidden){drawRows();filterBox.focus()}});browse.id='browse';view.append(drawer);
 const tabs=el('nav',''),filters=el('header',''),filterBox=el('input',''),type=el('div',''),rows=el('div',''),bulk=el('div','');
 rows.id='assetrows';filterBox.type='search';filterBox.placeholder='搜索名称';let typeFilter='全部';type.className='category-chips';type.setAttribute('role','group');type.ariaLabel='筛选类型';
 for(const label of ['全部','图片','工具','结果','★ 收藏'])button(type,label,()=>{typeFilter=label;drawRows()});
 drawer.append(tabs,filters,rows,bulk);filters.append(filterBox,type);
 let page='画布元素';const checked=new Set();
 for(const name of ['画布元素','素材库','最近生成'])button(tabs,name,()=>{page=name;filterBox.value='';typeFilter='全部';checked.clear();drawRows()});
 
 const batch=button(bulk,'下载所选',()=>{for(const n of board.nodes)if(checked.has(n.id)&&(n.psd||n.src))download(n.psd||n.src,n.name+(n.psd?'.psd':'.png'))});
 function locate(n){selected=n.id;render();const card=Array.from(world.querySelectorAll('article')).find(a=>a.dataset.id===n.id);if(!card)return;
 const available=Math.max(1,view.clientWidth-drawer.offsetWidth-26);
 const width=drawer.hidden?view.clientWidth:available;board.k=Math.min(1,width/(card.offsetWidth+40),view.clientHeight/(card.offsetHeight+85));board.x=(width-card.offsetWidth*board.k)/2-n.x*board.k;board.y=(view.clientHeight-card.offsetHeight*board.k)/2-n.y*board.k;transform()}
 function drawRows(){if(drawer.hidden)return;rows.replaceChildren();
 for(const b of tabs.children)b.setAttribute('aria-selected',String(b.textContent===page));
 for(const chip of type.children)chip.setAttribute('aria-pressed',String(chip.textContent===typeFilter));
 type.hidden=page!=='画布元素';bulk.hidden=page==='素材库';batch.disabled=!checked.size;
 const items=page==='素材库'?board.styles:page==='最近生成'?board.nodes.filter(n=>n.kind==='result').reverse():board.nodes;
 const listedFavorites=new Set();
 for(const n of items){const kind=n.kind==='result'?'结果':n.kind&&isTool(n)?'工具':'图片';
 if(![n.name,nodeTitle(n)].some(name=>name.includes(filterBox.value))||!type.hidden&&typeFilter!=='全部'&&(typeFilter==='★ 收藏'?!favoriteImages.has(n.src):typeFilter!==kind))continue;
 if(!type.hidden&&typeFilter==='★ 收藏'){
  if(listedFavorites.has(n.src))continue;
  listedFavorites.add(n.src);
 }
 const row=el('div','');row.className='assetrow';rows.append(row);
 if(!bulk.hidden){const box=el('input','');box.type='checkbox';box.disabled=!(n.src||n.psd);box.checked=checked.has(n.id);box.setAttribute('aria-label','选择 '+n.name);box.onchange=()=>{if(box.checked)checked.add(n.id);else checked.delete(n.id);batch.disabled=!checked.size};row.append(box)}
 const thumb=el(n.src?'img':'i',n.src?'':'◇');if(n.src){thumb.loading='lazy';thumb.decoding='async';thumb.src=n.src}
 const use=()=>{if(page==='素材库'){const p=pastePosition();append('image',n.name,null,{...p,src:n.src})}else locate(n)};
 const thumbButton=button(row,'',use);thumbButton.setAttribute('aria-label',(page==='素材库'?'添加 ':'定位 ')+nodeTitle(n));thumbButton.style.padding='0';thumbButton.append(thumb);
 button(row,nodeTitle(n),use).className='name';if(page==='素材库')button(row,'＋',use).title='添加到画布';
 if(page==='最近生成'&&n.src)button(row,'＋',()=>library('tools',n)).title='连接下一个工具';
 }if(!rows.childElementCount)rows.append(el('small',filterBox.value?'没有匹配项':page==='素材库'?'收藏的项目风格显示在这里':!type.hidden&&typeFilter==='★ 收藏'?'当前画布暂无收藏图片':'暂无节点'))}
 filterBox.oninput=drawRows;
 drawer.onpointerdown=rail.onpointerdown=browse.onpointerdown=e=>e.stopPropagation();
 view.tabIndex=0;
 const inField=t=>t?.closest?.('textarea,input,select,[contenteditable=true]');
 const refreshCursor=()=>{view.style.cursor=space||hand?'grab':'';pointer.setAttribute('aria-pressed',String(!hand&&!space));palm.setAttribute('aria-pressed',String(hand||space))};refreshCursor();
 function resetPan(){space=false;finishDrag()}
 window.addEventListener('blur',resetPan);
 function selectCard(card){
  wireSelection=null;world.querySelector('.wire-selected')?.classList.remove('wire-selected');
  for(const id of boxed)nodeCards.get(id)?.classList.remove('boxed');
  boxed.clear();
  const old=nodeCards.get(selected);
  if(old!==card){old?.classList.remove('selected');old?.querySelector(':scope > .settings')?.remove()}
  selected=card?.dataset.id??null;card?.classList.add('selected');refreshWireVisibility()
 }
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
   for(const n of board.nodes)for(const key of ['parent','styleParent','originalParent']){const from=lookup(n[key]);if(from&&!locked(n)&&intersects(prev,p,{x:from.x+260,y:from.y+130},{x:n.x,y:n.y+130}))g.hits.set(n.id+key,[n,key])}
  }else{
   const left=Math.min(a.x,p.x),top=Math.min(a.y,p.y),right=Math.max(a.x,p.x),bottom=Math.max(a.y,p.y);
   Object.assign(g.overlay.style,{left:left+'px',top:top+'px',width:right-left+'px',height:bottom-top+'px'});
   for(const {node:n,width,height} of g.bounds){
    const hit=Boolean(g.base?.has(n.id))||right>left&&bottom>top&&n.x<right&&n.x+width>left&&n.y<bottom&&n.y+height>top;
    if(hit===boxed.has(n.id))continue;
    nodeCards.get(n.id)?.classList.toggle('boxed',hit);
    if(hit)boxed.add(n.id);else boxed.delete(n.id)
   }
  }
  g.last=p
 }
 function finishStroke(e){if(!stroke||e.pointerId!==stroke.id)return;const g=stroke;
  if(e.type==='pointerup')trackStroke(e);
  if(g.cut&&e.type==='pointerup'&&g.hits.size){for(const [n,key] of g.hits.values()){if(n.kind==='result')n.detachedFrom=n.parent;delete n[key]}changed();render()}
  g.overlay.remove();stroke=null;cutting=false;refreshCursor()
 }
 view.addEventListener('pointerup',finishStroke);view.addEventListener('pointercancel',finishStroke);
 view.onpointerdown=e=>{
  if(e.button===0&&!e.target.closest("input,textarea,[contenteditable=true]"))window.getSelection()?.removeAllRanges();
  if(e.target.closest('aside,.settings,.portmenu'))return;
  const card=e.target.closest('article');
  const pan=e.button===1||e.button===0&&(space||hand);
  if(stroke)return;
  if(!pan&&e.button===0&&e.shiftKey&&card&&!e.target.closest('input,textarea,select,.port,button:not(.preview)')){
   e.preventDefault();view.focus({preventScroll:true});
   if(selected)boxed.add(selected);
   const id=card.dataset.id;
   if(boxed.has(id))boxed.delete(id);else boxed.add(id);
   selected=null;wireSelection=null;
   if(boxed.size===1){selected=boxed.values().next().value;boxed.clear()}
   render();return
  }
  const cut=e.ctrlKey&&e.button===2;
  if(cut||!pan&&e.button===0&&!card){
   e.preventDefault();view.focus({preventScroll:true});context.hidden=true;
   const base=!cut&&e.shiftKey?new Set([...boxed,...(selected?[selected]:[])]):null;
   selectCard(null);if(base)for(const id of base){boxed.add(id);nodeCards.get(id)?.classList.add("boxed")}
   const start=point(e.clientX,e.clientY);
   const overlay=cut?document.createElementNS('http://www.w3.org/2000/svg','svg'):el('div','');
   stroke={cut,base,id:e.pointerId,start,last:start,overlay,hits:new Map()};
   if(!cut)stroke.bounds=board.nodes.map(node=>{
    const card=nodeCards.get(node.id);return {node,width:card.offsetWidth,height:card.offsetHeight}
   });
   if(cut){cutting=true;overlay.setAttribute('width','1');overlay.setAttribute('height','1');const path=document.createElementNS(overlay.namespaceURI,'path');path.setAttribute('d','M'+start.x+' '+start.y);path.setAttribute('fill','none');path.setAttribute('stroke','#ff8c84');path.setAttribute('vector-effect','non-scaling-stroke');path.setAttribute('stroke-width','2');overlay.append(path);stroke.path=path}else overlay.className='marquee';
   world.append(overlay);view.setPointerCapture(e.pointerId);trackStroke(e);return
  }
  if(!pan){
   if(e.button!==0)return;
   if(e.target.closest('.node-name-input'))return;
   if(card&&!(boxed.size>1&&boxed.has(card.dataset.id)&&e.target.closest('.preview,.sourcebody,.node-title'))){selectCard(card)}
   else if(selected){selected=null;render()}
   if(!e.target.closest('.preview')&&(e.target.closest('button,select,input,textarea')||card&&e.target.tagName!=='B'&&!e.target.closest('.sourcebody')))return
  }
  e.preventDefault();view.focus({preventScroll:true});
  gesture={members:!pan&&card&&boxed.has(card.dataset.id)?board.nodes.filter(n=>boxed.has(n.id)):null,title:!pan&&e.target.closest('.node-title'),action:!pan&&e.target.closest('.preview'),moved:false,before:card?{x:lookup(card.dataset.id).x,y:lookup(card.dataset.id).y}:null,node:!pan&&card?lookup(card.dataset.id):null,x:e.clientX,y:e.clientY};
  if(!gesture.title)view.setPointerCapture(e.pointerId);view.style.cursor='grabbing'
 };
 view.onauxclick=e=>{if(e.button===1)e.preventDefault()};
 view.onpointermove=e=>{if(stroke){if(e.pointerId===stroke.id)trackStroke(e);return}if(!gesture)return;if(!gesture.moved&&(gesture.action||gesture.title)){
  if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)<4)return;
  if(gesture.title)view.setPointerCapture(e.pointerId)
 }gesture.moved=true;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  gesture.x=e.clientX;gesture.y=e.clientY;
  if(gesture.node){
   for(const n of gesture.members||[gesture.node]){n.x+=dx/board.k;n.y+=dy/board.k;movedCards.add(n)}
   queueMotion()
  }else{board.x+=dx;board.y+=dy;viewportMoved=true;queueMotion()}
 };
 view.addEventListener('pointerup',()=>{if(gesture?.title&&!gesture.moved){gesture=null;refreshCursor()}else if(gesture?.action&&!gesture.moved){selectCard(gesture.action.closest('article'));gesture.action.click()}});
 function finishDrag(){const n=gesture?.node,before=gesture?.before;if(n&&before&&(before.x!==n.x||before.y!==n.y)){changed(true);
  const panel=world.querySelector('.settings');
  if(!gesture.members&&(isTool(n)?panel&&panel.parentElement!==nodeCards.get(n.id):panel))render()
 }gesture=null;refreshCursor()}
 view.onlostpointercapture=e=>{if(stroke)finishStroke(e);finishDrag()};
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
  viewportMoved=true;queueMotion()
 },{passive:false});
 function canvasActive(){return !dialog.hidden&&!libraryPanel.contains(ui.activeElement)&&ui.activeElement!==divider&&!document.querySelector('dialog[open]')}
 function pastePosition(width=260,height=260){
  const rect=view.getBoundingClientRect();
  const right=drawer.hidden?rect.right:Math.max(rect.left,Math.min(rect.right,drawer.getBoundingClientRect().left));
  const center=point((rect.left+right)/2,rect.top+rect.height/2);
  return {x:center.x-width/2,y:center.y-height/2}
 }
 const nodeMime='application/x-shijie-nodes';
 let copiedNodes=null;
 function selectionNodes(node=lookup(selected)){
  return node&&!boxed.has(node.id)?[node]:board.nodes.filter(n=>boxed.has(n.id))
 }
 function pasteNodes(nodes,pos,detached=false){
  if(!Array.isArray(nodes)||!nodes.length||nodes.some(n=>!n||!n.id||!Number.isFinite(n.x)||!Number.isFinite(n.y)))return false;
  const copies=structuredClone(nodes),ids=new Map(copies.map(n=>[n.id,crypto.randomUUID()]));
  const left=Math.min(...copies.map(n=>n.x)),top=Math.min(...copies.map(n=>n.y));
  pos??=pastePosition(Math.max(...copies.map(n=>n.x))+260-left,Math.max(...copies.map(n=>n.y))+260-top);
  for(const n of copies){
   n.id=ids.get(n.id);
   if(detached){
    for(const key of ['parent','styleParent','originalParent','detachedFrom','workflowSteps','workflowRun','workflowOutput','generationReferenceId'])delete n[key];
   }else{
    if(n.workflowSteps)n.workflowSteps=n.workflowSteps.map(id=>ids.get(id)).filter(Boolean);n.parent=ids.get(n.parent);n.styleParent=ids.get(n.styleParent);n.originalParent=ids.get(n.originalParent);n.detachedFrom=ids.get(n.detachedFrom);
   }
   n.x+=pos.x-left;n.y+=pos.y-top;
   if(n.busy){n.busy=false;n.status='待生成'}
  }
  board.nodes.push(...copies);boxed.clear();selected=copies.length===1?copies[0].id:null;
  if(!selected)for(const n of copies)boxed.add(n.id);
  changed();render();return true
 }
 let clipboardPointer=null;
 view.addEventListener('pointermove',event=>{clipboardPointer={x:event.clientX,y:event.clientY}});
 view.addEventListener('pointerleave',()=>{clipboardPointer=null});
 function clipboardDestination(){
  if(!clipboardPointer)return null;
  const hit=ui.elementFromPoint(clipboardPointer.x,clipboardPointer.y);
  const node=hit?.closest('.sourcebody')&&lookup(hit.closest('article')?.dataset.id);
  return node?.src&&!node.psd&&!isTool(node)?node:null
 }
 function clipboardPosition(){
  return clipboardPointer?point(clipboardPointer.x,clipboardPointer.y):undefined
 }
 function replaceWithClipboard(dest,src){
  if(locked(dest)){msg('该图片正在使用，暂时无法替换');return}
  if(dest.src===src)return;
  delete dest.workflowRun;
  dest.src=src;changed();render()
 }
 function pasteCanvasSelection(nodes){
  const dest=clipboardDestination(),image=Array.isArray(nodes)&&nodes.length===1&&nodes[0];
  if(dest&&image?.src&&!isTool(image)&&!image.psd){replaceWithClipboard(dest,image.src);return true}
  return pasteNodes(nodes,clipboardPosition(),true)
 }
 window.addEventListener('paste',e=>{
  if(!canvasActive())return;
  const target=e.composedPath()[0];
  if(inField(target)){e.stopPropagation();return}
  e.stopPropagation();
  const data=e.clipboardData;
  const raw=data?.getData(nodeMime);
  if(raw){try{if(pasteCanvasSelection(JSON.parse(raw))){e.preventDefault();return}}catch{}}
  const html=data?.getData('text/html')||'';
  if(copiedNodes&&html.includes(copiedNodes.token)){e.preventDefault();pasteCanvasSelection(copiedNodes.nodes);return}
  const files=Array.from(data?.items||[]).filter(it=>it.kind==='file'&&it.type.startsWith('image/')).map(it=>it.getAsFile()).filter(Boolean);
  if(!files.length)files.push(...Array.from(data?.files||[]).filter(f=>f.type.startsWith('image/')));
  const dest=clipboardDestination(),pos=clipboardPosition()||pastePosition();
  if(files.length){
   e.preventDefault();
   (async()=>{for(const [i,file] of files.entries())await add(file,{x:pos.x+i*310,y:pos.y},i===0?dest:null,true)})().catch(err=>msg(err.message,'error'));return
  }
  const payload=data?.getData('application/x-shijie-image');
  if(payload){try{const {src,name}=JSON.parse(payload);if(/^data:image\/(png|jpeg|webp);base64,/.test(src)){e.preventDefault();if(dest)replaceWithClipboard(dest,src);else append('image',name,null,{src,...pos})}}catch{}}
 },true);
 async function clipboardPng(img){await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('图片转换失败')),'image/png'))}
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
   const png=clipboardPng(img);
   navigator.clipboard.write([new ClipboardItem({'image/png':png,'text/html':new Blob([html],{type:'text/html'})})]).catch(()=>msg('已复制画布图片，系统图片剪贴板不可用'))
  }
 },true);
 window.addEventListener('keydown',e=>{
  if(!canvasActive())return;
  const t=e.composedPath()[0];
  const editor=t.closest?.('.workflow-layer-editor');
  if(editor&&(e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.stopImmediatePropagation();editor.onkeydown(e);return}
  if(t.matches?.('.node-name-input')&&!e.isComposing&&e.keyCode!==229&&['Enter','Escape'].includes(e.key)){
   e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape')t.value=t.defaultValue;t.blur();view.focus({preventScroll:true});return
  }
  if(inField(t)){e.stopPropagation();return}
  const key=e.key.toLowerCase();
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(key)){e.preventDefault();e.stopImmediatePropagation();replay(key==='z'&&!e.shiftKey);return}
  if((e.ctrlKey||e.metaKey)&&['c','v'].includes(key)){e.stopPropagation();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(wireSelection&&['delete','backspace','x'].includes(key)){
   e.preventDefault();e.stopImmediatePropagation();const {node,field,from}=wireSelection;
   if(locked(node))return msg('运行中的连接暂时锁定');
   if(lookup(node.id)===node&&node[field]===from){if(node.kind==='result'&&field==='parent')node.detachedFrom=from;delete node[field];wireSelection=null;changed();render()}return
  }
  if(key==='delete'||key==='x'){const ids=selected?new Set([selected]):new Set(boxed);if(ids.size){e.preventDefault();e.stopImmediatePropagation();deleteNodes(ids)}return}
  if((key==='f'||key==='j')&&!selected&&boxed.size===2){e.preventDefault();e.stopImmediatePropagation();
   const [a,b]=board.nodes.filter(n=>boxed.has(n.id)).sort((a,b)=>a.x-b.x);
   if(canLink(a,b)&&(!b.parent||e.shiftKey))link(a,b);else if(canLink(b,a)&&(!a.parent||e.shiftKey))link(b,a);else msg('所选节点没有兼容的连接口');return
  }
  if(e.code==='Space'&&t.closest?.('button,summary,a,[role="button"]'))return;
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
 reloadFavoriteImages().catch(error=>msg(error.message,'error'));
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

 let autoSaveTimer;
 function markBoardDirty(){
  dirty=true;
  clearTimeout(autoSaveTimer);
  autoSaveTimer=setTimeout(autoSaveBoard,2000)
 }
 function autoSaveBoard(){
  if(!dirty||running||saving||activeWorkflow||document.querySelector('.workflow-switch-confirm[open]'))return;
  if(gesture||stroke||motionFrame||performance.now()-lastMotionAt<350){autoSaveTimer=setTimeout(autoSaveBoard,2000);return}
  return saveBoard(true)
 }
 setInterval(autoSaveBoard,180000);
 async function saveBoard(automatic=false){
  automatic=automatic===true;
  const savingBoard=board;
  if(saving)return;saving=true;
  const fileName=(board.name||'工作流画布')+'.workflow.json';
  try{
   if(diskDocument?.version||(!diskDocument&&!projectFile)){
    const name=diskDocument?.name||((board.name||'工作流画布 '+new Date().toISOString().replace(/[:.]/g,'-'))+'.workflow.json');
    const snapshot=JSON.stringify(board);
    let saved;try{saved=await ShijieSmartSplit.workflowLibrary(name,{method:'PUT',body:'{"version":'+JSON.stringify(diskDocument?.version??null)+',"board":'+snapshot+'}'})}catch(error){if(error.status!==405)throw error}
    if(saved){
    if(board!==savingBoard)return;
    diskDocument={name,version:saved.version};dirty=JSON.stringify(board)!==snapshot;rememberDisk(name);await rememberBoard(snapshot);if(!automatic)msg('已保存','success');return}
   }
   if(automatic&&!projectFile)throw Error("当前目录无法自动写入，请手动保存画布");
   const handle=projectFile||(window.showSaveFilePicker?await window.showSaveFilePicker({suggestedName:fileName,types:[{description:'工作流画布',accept:{'application/json':['.json']}}]}):null);
   const snapshot=JSON.stringify(board);
   if(handle){const writer=await handle.createWritable();await writer.write(snapshot);await writer.close();if(board!==savingBoard)return;projectFile=handle;dirty=JSON.stringify(board)!==snapshot;diskDocument=null;rememberDisk(null);await rememberBoard(snapshot);if(!automatic)msg('已保存','success')}
   else{const url=URL.createObjectURL(new Blob([snapshot],{type:'application/json'}));download(url,fileName);setTimeout(()=>URL.revokeObjectURL(url),60000);msg('已请求下载画布文件','success');await rememberBoard(snapshot)}
  }catch(error){if(error.name!=='AbortError')msg('保存画布失败：'+error.message,'error')}finally{saving=false}
 };
 async function confirmBoardSwitch(refresh=false){
  const prompt=el('dialog','');prompt.className='studio-dialog workflow-switch-confirm';prompt.setAttribute('aria-label','切换画布工程');
  prompt.innerHTML='<header><h2>切换画布工程</h2></header><div class="studio-dialog-body"><p>当前画布有未保存的修改。<br>切换前要保存吗？</p><footer><button value="stay" autofocus>继续编辑</button><button value="discard">放弃修改</button><button value="save" class="primary">保存画布并离开</button></footer></div>';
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
 async function loadBoard(f,handle=null,restoring=false){let snapshot=await f.text();if(restoring&&(dirty||board.nodes.length))return;let b=JSON.parse(snapshot);if(b.format!=='workflow-1'||!Array.isArray(b.nodes)||!Array.isArray(b.styles)||![b.x,b.y,b.k].every(Number.isFinite)||b.k<=0||b.nodes.some(n=>!n||!Number.isFinite(n.x)||!Number.isFinite(n.y)||!n.id||n.src&&!/^data:image\/(png|jpeg|webp);base64,/.test(n.src)))throw Error('画布文件格式无效');if(dirty&&!(await confirmBoardSwitch()))return;if(dirty===false&&handle&&projectFile&&(handle===projectFile||typeof handle.isSameEntry==='function'&&await handle.isSameEntry(projectFile))){snapshot=await (await handle.getFile()).text();b=JSON.parse(snapshot)}if(!dirty&&f.diskDocument&&diskDocument?.name===f.diskDocument.name&&diskDocument.version!==f.diskDocument.version){f=await diskLibrary(f.diskDocument.name);snapshot=await f.text();b=JSON.parse(snapshot)}diskDocument=f.diskDocument||null;projectFile=handle;undoSteps.length=redoSteps.length=0;checked.clear();boxed.clear();board=b;if(!dialog.hidden&&!libraryPanel.dataset.mode&&layout.open)restoreLibrary();board.nodes.forEach(n=>{if(n.busy){n.busy=false;n.status='上次任务未结束'}});latest=capture();selected=null;dirty=false;render();if(!restoring)await rememberBoard(snapshot);return true};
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
 modeStyle.textContent=':root{--workflow-panel-radius:14px;--workflow-control-radius:9px}.app-header.workflow-active [aria-label="工程管理"],.app-header.workflow-active #open-project,.app-header.workflow-active #save-project,.app-header.workflow-active #clear-image,.app-header.workflow-active #tab-export{display:none}';document.head.append(modeStyle);
 modeStyle.textContent+=`
 dialog.workflow-assembly{box-sizing:border-box;border-radius:var(--workflow-panel-radius);max-height:94vh;overflow:auto}
 .workflow-assembly header,.workflow-assembly footer,.workflow-assembly footer div{display:flex;align-items:center;gap:8px}
 .workflow-assembly header{justify-content:space-between}.workflow-assembly header strong{font-size:18px}.workflow-assembly header button{font-size:18px}
 .workflow-assembly footer{border-top:1px solid #41424c;padding-top:12px;margin-top:14px;flex-wrap:wrap}
 .workflow-assembly footer input{width:150px;margin:0}.workflow-assembly footer select{max-width:170px}.workflow-assembly footer div[hidden]{display:none}
 .workflow-assembly footer div:last-child{margin-left:auto}.workflow-assembly footer button:last-child:not(:first-child){white-space:nowrap}
 .workflow-assembly footer div:last-child button:last-child{background:#654d90;border-color:#78639c}
 .workflow-project-actions button,.workflow-assembly :is(button,input,select),.workflow-switch-confirm :is(button,input),.workflow-project-page :is(button,input,select){border-radius:var(--workflow-control-radius)}
 .studio-dialog.workflow-switch-confirm{box-sizing:border-box;border-radius:var(--workflow-panel-radius);width:min(420px,calc(100vw - 32px));min-width:0;overflow:auto}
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
 modeStyle.textContent+='.workflow-project-actions{display:none}.workflow-active .workflow-project-actions{display:flex;gap:6px;align-items:center;margin-left:auto}.workflow-project-actions button{min-height:44px;font-size:16px;white-space:nowrap;padding-inline:12px}@media(max-width:1000px){.app-header.workflow-active{flex-wrap:wrap;height:auto}.workflow-active .workflow-project-actions{margin-left:0}}';
 
 const boardLibrary=document.createElement('dialog');
 boardLibrary.className='studio-dialog studio-project-library-dialog';boardLibrary.setAttribute('aria-label','打开画布工程');boardLibrary.setAttribute('closedby','any');document.body.append(boardLibrary);
 boardLibrary.setAttribute('aria-label','我的画布');boardLibrary.classList.add('workflow-project-page');
 modeStyle.textContent+=`
 .workflow-project-page[open]{position:fixed;inset:var(--project-top) 0 0;box-sizing:border-box;width:100%;max-width:none;height:auto;max-height:none;margin:0;padding:32px max(5vw,24px);background:#181922;border:0;border-radius:0;box-shadow:none;overflow:auto;z-index:110}
 .workflow-project-page>header,.workflow-project-page .studio-dialog-body{max-width:1420px;margin:auto;padding:12px 0;background:transparent;max-height:none;overflow:visible}
 .workflow-project-page>header{display:flex;align-items:center;gap:12px;border:0}.workflow-project-page h2{margin:0;margin-right:auto}
 .workflow-project-page .studio-project-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(210px,100%),1fr));gap:18px}
 .workflow-project-page .studio-project-art{height:auto;aspect-ratio:16/9}.workflow-project-page details{margin:12px 0;color:#b6aec6}.workflow-project-page summary{cursor:pointer}.workflow-project-page .studio-project-location{margin-top:10px}
 `;
 modeStyle.textContent+=`
 .studio-dialog.workflow-project-page[open]{inset:0;margin:auto;width:min(900px,calc(100vw - 32px));height:min(620px,calc(100dvh - 32px));max-height:none;display:flex;flex-direction:column;overflow:hidden;background:#181a23;padding:24px;border:1px solid #454557;border-radius:var(--workflow-panel-radius);box-shadow:0 20px 80px #0008}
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
 .workflow-project-page .studio-project-art{box-sizing:border-box;width:100%;height:auto;padding:6px;aspect-ratio:16/9;background:#24262e;border:1px solid #383a44;border-radius:var(--workflow-panel-radius);overflow:hidden}
 .workflow-project-page .studio-project-open>strong,.workflow-project-page .studio-project-open>small{display:block;padding:0;margin:9px 0 0}
 .workflow-project-page .studio-project-open>small{margin-top:4px;color:#989aa8}
 .workflow-project-page .studio-project-open:hover .studio-project-art{border-color:#9583bf}
 .workflow-project-page button.project-create{display:grid;place-content:center;justify-items:center;gap:9px;aspect-ratio:16/9;width:100%;background:#202128;border:1px dashed #4e505e;border-radius:var(--workflow-panel-radius)}
 .workflow-project-page .project-create::before{content:'+';font-family:inherit;font-size:26px;font-weight:300;line-height:1;color:#c6b5ea}
 .workflow-project-page .project-create:hover{background:#292730}
 .workflow-project-page [role=status]{color:#a4a5b2;margin:0 0 16px}
 .workflow-project-page details{margin:28px 0 0;font-size:12px}
 `;
 boardLibrary.innerHTML=`<header><h2>我的画布</h2><input type="search" placeholder="搜索画布"><button id="import-board">导入画布</button><button id="dismiss">返回画布</button></header>
 <div class="studio-dialog-body"><p role="status"></p><h3 hidden>项目 <small></small></h3><div class="studio-project-grid"></div></div>`;
 const list=boardLibrary.querySelector('.studio-project-grid'),search=boardLibrary.querySelector('[type=search]'),status=boardLibrary.querySelector('[role=status]');
 async function diskLibrary(name){
  if(name){
   const raw=await ShijieSmartSplit.workflowDocument(name),version=raw.headers.get('X-Workflow-Version');
   if(version){raw.diskDocument={name,version};return raw}
  }
  const data=await ShijieSmartSplit.workflowLibrary(name);
  const response=new Response(JSON.stringify(name&&data.board?data.board:data));if(name)response.diskDocument={name,version:data.version};return response

 }
 let boardEntries=[],listRevision=0,listSignature=null;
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
  const create=button(list,'新建画布',async()=>{
   if(dirty&&!(await confirmBoardSwitch()))return;
   const fresh={format:'workflow-1',nodes:[],styles:[],x:60,y:70,k:1};
   board=fresh;restoreLibrary();diskDocument=null;projectFile=null;selected=null;boxed.clear();checked.clear();
   undoSteps.length=redoSteps.length=0;latest=capture();markBoardDirty();render();boardLibrary.close()
  });create.className='studio-project-card project-create';
  for(const f of matches){
   const title=f.name.slice(0,-'.workflow.json'.length),card=el('article','');card.className='studio-project-card';
   const open=button(card,'',async()=>{try{if(diskDocument?.name===f.name&&(dirty||f.version===diskDocument.version)){boardLibrary.close();return}if(await loadBoard(await f.read(),f.handle)){rememberDisk(f.handle?null:f.name);msg('已打开画布','success');boardLibrary.close()}}catch(e){status.textContent=e.message}});
   open.className='studio-project-open';open.setAttribute('aria-label','打开画布 '+title);
   const art=el('span','');art.className='studio-project-art';const details=el('small','画布工程');open.append(art,el('strong',title),details);
   const actions=el('div','');actions.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin-top:8px';
   for(const action of ['重命名','创建副本','删除']){
    const control=button(actions,action,()=>manageBoard(f,title,action));
    control.setAttribute('aria-label',action+' '+title);
   }
   card.append(actions);list.append(card);
   card.loadCover=async()=>{try{const preview=await ShijieSmartSplit.workflowPreview(f.name);if(!card.isConnected)return;
    if(preview.cover){const cover=new Image();cover.alt='';cover.style.cssText='width:100%;height:100%;object-fit:contain';cover.src=preview.cover;art.append(cover)}else art.textContent='暂无封面';
    details.textContent='画布工程 · '+preview.count+' 个节点';
   }catch{art.textContent='封面暂不可用'}};previewObserver.observe(card)
  }
  if(!matches.length)list.append(el('p',search.value?'没有匹配的画布':'此目录暂无画布工程'))
 }
 async function showFiles(){
  const rev=++listRevision;
  try{
   const data=await(await diskLibrary()).json();
   if(rev!==listRevision)return;
   const files=data.files.map(name=>({name,version:data.versions?.[name],read:()=>diskLibrary(name)}));
   status.textContent='已连接 · '+files.length+' 个本地画布工程';
   const signature=JSON.stringify([data.directory,files.map(f=>[f.name,f.version])]);
   if(data.versions&&signature===listSignature&&list.childElementCount)return;
   listSignature=signature;boardEntries=files.sort((a,b)=>a.name.localeCompare(b.name));drawBoards()

  }catch(e){if(rev===listRevision){if(!boardEntries.length){list.replaceChildren();boardLibrary.querySelector('h3 small').textContent='—'}status.textContent='暂未能读取工程目录。'+e.message}}
 }
 search.oninput=drawBoards;
 boardLibrary.querySelector('#dismiss').onclick=()=>boardLibrary.close();
 boardLibrary.querySelector('#import-board').onclick=()=>choose('.json',async f=>{if(await loadBoard(f)){rememberDisk(null);boardLibrary.close()}});
 const projectsButton=button(controls,'我的画布',()=>{if(running||saving)return msg('请等待当前任务完成');if(!boardLibrary.open)boardLibrary.showModal();sessionStorage.setItem('workflow-project-page','open');showFiles()});
 function dismissOutside(event){
  if(event.target!==event.currentTarget)return;
  const rect=event.currentTarget.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)event.currentTarget.close()
 }
 boardLibrary.addEventListener('click',dismissOutside);
 const assetLibrary=el('dialog','');assetLibrary.className=boardLibrary.className;
 assetLibrary.setAttribute('aria-label','资产库');document.body.append(assetLibrary);
 assetLibrary.addEventListener('click',dismissOutside);
 assetLibrary.innerHTML=`<header><h2>资产库</h2><input type="search" placeholder="搜索资产" aria-label="搜索资产"><button type="button" aria-label="关闭资产">关闭</button></header><div class="studio-dialog-body"><div class="asset-controls"></div><div class="studio-project-grid"></div></div>`;
 const assetSearch=assetLibrary.querySelector('input'),assetTabs=assetLibrary.querySelector('.asset-controls'),assetGrid=assetLibrary.querySelector('.studio-project-grid');
 let assetMode='全部资产';
 const assetKinds={'全部资产':()=>true,'最近生成':n=>n.kind==='result','图片':n=>n.src&&!n.psd,'PSD':n=>n.psd};
 for(const name of Object.keys(assetKinds))button(assetTabs,name,()=>{assetMode=name;drawAssets()});
 function drawAssets(){
  const query=assetSearch.value.trim().toLowerCase();
  for(const control of assetTabs.children)control.setAttribute('aria-pressed',String(control.textContent===assetMode));
  assetGrid.replaceChildren();
  const assets=board.nodes.filter(n=>(n.src||n.psd)&&assetKinds[assetMode](n)&&[n.name,nodeTitle(n)].some(name=>name.toLowerCase().includes(query)));
  if(assetMode==='最近生成')assets.reverse();
  if(!assets.length)assetGrid.append(el('p',query?'没有匹配的资产':'当前画布暂无这类资产'));
  for(const n of assets){
   const card=el('article','');card.className='studio-project-card';assetGrid.append(card);
   const open=button(card,'',()=>{assetLibrary.close();locate(n)});open.className='studio-project-open';open.setAttribute('aria-label','定位 '+n.name);
   const art=el('span','');art.className='studio-project-art';open.append(art,el('strong',nodeTitle(n)));
   if(n.src){const image=new Image();image.src=n.src;image.alt='';image.loading='lazy';art.append(image)}
   else art.textContent='PSD';
   const actions=el('div','');actions.className='asset-actions';card.append(actions);
   button(actions,'添加到画布',()=>{assetLibrary.close();pasteNodes([n])});
   button(actions,'下载',()=>{const ext=n.psd?'psd':n.src.match(/^data:image\/([a-z]+)/)?.[1]||'png';download(n.psd||n.src,n.name.replace(/\.(png|jpe?g|webp|psd)$/i,'')+'.'+ext)});
  }
 }
 assetSearch.oninput=drawAssets;
 assetLibrary.querySelector('header button').onclick=()=>assetLibrary.close();
 button(controls,'资产库',()=>{assetSearch.value='';drawAssets();assetLibrary.showModal()});
 boardLibrary.addEventListener('close',()=>{if(!boardLibrary.open)sessionStorage.removeItem('workflow-project-page')});
 button(controls,'保存画布',saveBoard);
 button(controls,'快捷键',()=>{
  const help=document.createElement('dialog');help.setAttribute('aria-label','画布快捷键');
  help.innerHTML='<header><h2>画布快捷键</h2></header><div class="studio-dialog-body"><dl><dt>V / H / 空格</dt><dd>选择 / 平移 / 临时平移</dd><dt>Ctrl / ⌘ + C / V</dt><dd>复制 / 粘贴</dd><dt>Ctrl / ⌘ + Z / Y</dt><dd>撤销 / 重做</dd><dt>Delete</dt><dd>删除选中的节点或连线</dd><dt>F / J</dt><dd>连接选中的两个节点</dd></dl><form method="dialog"><button autofocus>关闭</button></form></div>';
  help.addEventListener('close',()=>help.remove(),{once:true});
  document.body.append(help);help.showModal()
 });
 function align(){dialog.style.top=header.getBoundingClientRect().bottom+'px'}
 new ResizeObserver(align).observe(header);
 new ResizeObserver(()=>{positionGenerationPanel();drawMinimap()}).observe(view);
 let previous=null;
 entry.onclick=e=>{if(e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();if(boardLibrary.open)boardLibrary.close();if(!dialog.hidden)return;history.replaceState(history.state,'',entry.href);align();previous=nav.querySelector('[aria-current="page"]');previous?.removeAttribute('aria-current');entry.setAttribute('aria-current','page');dialog.hidden=false;header.classList.add('workflow-active');if(!libraryPanel.dataset.mode&&layout.open)restoreLibrary();render()};
 function leave(){boardLibrary.close();assetLibrary.close();const url=new URL(location.href);if(url.hash==='#workflow'){url.hash='';history.replaceState(history.state,'',url)}resetPan();hand=false;refreshCursor();dialog.hidden=true;header.classList.remove('workflow-active');entry.removeAttribute('aria-current');previous?.setAttribute('aria-current','page')}
 header.addEventListener('click',e=>{
  if(dialog.hidden||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const link=e.target.closest('a');
  if(!link||link===entry||(!nav.contains(link)&&!link.matches('.brand')))return;
  leave();
  if((link.dataset.mode==='image'||link.matches('.brand'))&&!document.body.classList.contains('interaction-mode')){
   // The split editor is already mounted beneath the canvas.
   e.preventDefault();e.stopPropagation();nav.querySelector('[data-mode=image]')?.setAttribute('aria-current','page')
  }
 },true);
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 const params=new URLSearchParams(location.search);
 if(location.hash==='#workflow'||params.get('workspace')==='workflow')entry.click();
 if(!dialog.hidden&&sessionStorage.getItem('workflow-project-page')==='open')projectsButton.click();
 const restoringNotice=location.hash==='#workflow'&&(sessionStorage.getItem(diskKey)??localStorage.getItem(diskKey))?el('small','正在恢复上次保存的画布…'):null;
 if(restoringNotice){restoringNotice.setAttribute('role','status');restoringNotice.style.cssText='position:absolute;top:68px;left:16px;pointer-events:none';view.append(restoringNotice)}
 restoreBoard().finally(()=>restoringNotice?.remove());
})();
