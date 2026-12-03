/* A workflow result contains the raster layers and groups written by board assembly. */
window.openWorkflowLayerEditor = function ({host,doc,result,commit,notify,download}) {
 const panel=document.createElement('section');panel.className='workflow-layer-editor';
 panel.style.cssText='position:relative;width:260px;height:260px;display:grid;place-items:center;background:transparent;border-radius:inherit';
 panel.innerHTML='<canvas tabindex="0" aria-label="直接编辑 PSD 图层" style="max-width:100%;max-height:100%;width:auto;height:auto;touch-action:none;cursor:crosshair"></canvas>';
 host.append(panel);const q=s=>panel.querySelector(s),c=q('canvas');
 c.width=doc.width;c.height=doc.height;const fit=Math.min(260/doc.width,260/doc.height);c.style.width=(doc.width*fit)+'px';c.style.height=(doc.height*fit)+'px';
 const ctx=c.getContext('2d'),composite=document.createElement('canvas');composite.width=c.width;composite.height=c.height;
 let active=null,drag=null,modified=false;
 const undo=[],redo=[];
 function button(parent,label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;parent.append(b);return b}
 function paint(items,target,hit){
  for(const item of items){if(item.hidden)continue;target.save();target.globalAlpha*=item.opacity??1;
   if(item.children)paint(item.children,target,hit);else if(item.canvas){target.drawImage(item.canvas,item.left,item.top);hit?.push(item)}target.restore()}
 }
 function draw(){const target=composite.getContext('2d');target.clearRect(0,0,c.width,c.height);paint(doc.children,target);ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(composite,0,0);
  drawOverflow();if(active){ctx.strokeStyle='#9b83ff';ctx.lineWidth=Math.max(1,c.width/500);ctx.strokeRect(active.left,active.top,active.right-active.left,active.bottom-active.top)}
 }
 const spill=document.createElement('canvas');spill.setAttribute('aria-hidden','true');
 spill.style.cssText='position:absolute;pointer-events:none';panel.append(spill);
 function drawOverflow(){
  const layers=[];function collect(items){for(const item of items){if(item.hidden)continue;if(item.children)collect(item.children);else if(item.canvas)layers.push(item)}}
  collect(doc.children);
  const left=Math.min(0,...layers.map(i=>i.left)),top=Math.min(0,...layers.map(i=>i.top));
  const right=Math.max(c.width,...layers.map(i=>i.right)),bottom=Math.max(c.height,...layers.map(i=>i.bottom));
  spill.hidden=left===0&&top===0&&right===c.width&&bottom===c.height;
  if(spill.hidden)return;
  const w=Math.ceil((right-left)*fit),h=Math.ceil((bottom-top)*fit);
  if(spill.width!==w)spill.width=w;if(spill.height!==h)spill.height=h;
  spill.style.left=((260-c.width*fit)/2+left*fit)+'px';spill.style.top=((260-c.height*fit)/2+top*fit)+'px';
  const out=spill.getContext('2d');out.setTransform(1,0,0,1,0,0);out.clearRect(0,0,w,h);out.setTransform(fit,0,0,fit,-left*fit,-top*fit);
  paint(doc.children,out);out.clearRect(0,0,c.width,c.height)
 }
 function move(item,dx,dy){item.left+=dx;item.right+=dx;item.top+=dy;item.bottom+=dy;draw()}
 function record(item,dx,dy){if(!dx&&!dy)return;undo.push({item,dx,dy});redo.length=0;changed()}
 function changed(){modified=true;undoButton.disabled=!undo.length;redoButton.disabled=!redo.length;flush()}
 function replay(from,to,sign){if(drag||!from.length)return;const step=from.pop();active=step.item;move(active,sign*step.dx,sign*step.dy);to.push(step);changed()}
 function pos(e){const r=c.getBoundingClientRect();return [Math.floor((e.clientX-r.left)*c.width/r.width),Math.floor((e.clientY-r.top)*c.height/r.height)]}
 c.onpointerdown=e=>{const [x,y]=pos(e);function find(items){for(const item of [...items].reverse()){if(item.hidden||item.protected?.position||item.opacity===0)continue;if(item.children){const found=find(item.children);if(found)return found}else if(item.canvas&&x>=item.left&&x<item.right&&y>=item.top&&y<item.bottom&&item.canvas.getContext('2d').getImageData(x-item.left,y-item.top,1,1).data[3]>8)return item}}
  if(e.button!==0||drag)return;active=find(doc.children);draw();c.focus();if(!active)return;
  drag={id:e.pointerId,x,y,left:active.left,top:active.top};c.setPointerCapture(e.pointerId)};
 c.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const [x,y]=pos(e);move(active,drag.left+x-drag.x-active.left,drag.top+y-drag.y-active.top)};
 c.onpointerup=e=>{if(drag?.id!==e.pointerId)return;const start=drag;drag=null;record(active,active.left-start.left,active.top-start.top)};
 c.onpointercancel=e=>{if(drag?.id!==e.pointerId)return;move(active,drag.left-active.left,drag.top-active.top);drag=null};
 panel.onkeydown=e=>{const key=e.key.toLowerCase();if((e.ctrlKey||e.metaKey)&&['z','y'].includes(key)){
  e.preventDefault();if(key==='y'||e.shiftKey)replay(redo,undo,1);else replay(undo,redo,-1);return}
  const dir={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(dir&&active&&!drag){e.preventDefault();move(active,...dir);record(active,...dir)}};
 function flush(){
  if(!modified)return;
  doc.canvas=composite;
  const bytes=new Uint8Array(agPsd.writePsd(doc,{noBackground:true})),parts=[];
  for(let i=0;i<bytes.length;i+=24576)parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
  commit(composite.toDataURL(),'data:application/octet-stream;base64,'+parts.join(''));modified=false
 }
 const actions=document.createElement('div');actions.style.cssText='position:absolute;top:100%;left:0;display:flex;gap:4px';panel.append(actions);
 const undoButton=button(actions,'撤回',()=>replay(undo,redo,-1)),redoButton=button(actions,'重做',()=>replay(redo,undo,1));
 undoButton.disabled=redoButton.disabled=true;
 button(actions,'下载 PSD',()=>{flush();download()});
 for(const event of ['pointerdown','pointerup','click','keydown','dblclick','contextmenu'])panel.addEventListener(event,e=>e.stopPropagation());
 draw()
}
