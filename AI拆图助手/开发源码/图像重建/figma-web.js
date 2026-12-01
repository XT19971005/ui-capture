import {createFigmaConverter} from '@figit/dom-to-figma';
const fallbackUrl=new URL('vendor/figma-font.js',location.href);
async function loadFont(){if(!fontBytes)fontBytes=import(fallbackUrl.href).then(({default:data})=>Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);return fontBytes}
let fontBytes;
const rgba=c=>c?`rgba(${Math.round(c.r*255)},${Math.round(c.g*255)},${Math.round(c.b*255)},${c.a??1})`:'transparent';
// Figma stores the mapping from normalized node coordinates to paint space.
// A vector's ink or a text line can occupy only part of its source layer.
function gradientFill(gradient,layer,rect){
 const cx=rect.x-layer.x-layer.width/2,cy=rect.y-layer.y-layer.height/2;
 let transform;
 if(gradient.kind==='radial'){
  const diameter=layer.width*gradient.scale;
  transform={m00:rect.width/diameter,m01:0,m02:.5+cx/diameter,m10:0,m11:rect.height/diameter,m12:.5+cy/diameter};
 }else{
  const angle=gradient.angle*Math.PI/180,dx=Math.cos(angle),dy=-Math.sin(angle);
  const span=(Math.abs(dx)*layer.width+Math.abs(dy)*layer.height)*gradient.scale;
  transform={m00:rect.width*dx/span,m01:rect.height*dy/span,m02:.5+(cx*dx+cy*dy)/span,
   m10:-rect.width*dy/span,m11:rect.height*dx/span,m12:.5+(-cx*dy+cy*dx)/span};
 }
 const stops=gradient.stops.map(([position,hex])=>({position,color:window.ShijieScene.color(hex)}));
 return {type:gradient.kind==='radial'?'GRADIENT_RADIAL':'GRADIENT_LINEAR',transform,stops,opacity:1,visible:true,blendMode:'NORMAL'};
}
export async function prepare(scene){
 const S=window.ShijieScene;S.validate(scene);
 const payload=S.figma(scene),host=document.createElement('div');
 Object.assign(host.style,{position:'fixed',left:'-100000px',top:'0',width:scene.width+'px',height:scene.height+'px',pointerEvents:'none',zIndex:'-1'});
 const hasText=n=>n.type==='text'||(n.children||[]).some(hasText);let fontFace;if(hasText(payload.root)){fontFace=new FontFace('AI拆图导出字体',await loadFont());await fontFace.load();document.fonts.add(fontFace);}
 const board=document.createElement('div');board.id='figma-export-board';board.dataset.figmaName=scene.title||'工程图层';Object.assign(board.style,{position:'relative',width:scene.width+'px',height:scene.height+'px',background:'transparent'});host.append(board);document.body.append(host);
 let textCount=0,imageCount=0;
 const gradients=new Map();
 function append(n,parent,origin={x:0,y:0}){
  const el=document.createElement(n.type==='image'?'img':'div');el.id=String(n.name||n.type);el.dataset.figmaName=el.id;
  Object.assign(el.style,{position:'absolute',left:(n.x-origin.x)+'px',top:(n.y-origin.y)+'px',width:n.width+'px',height:n.height+'px',opacity:String(n.opacity??1),boxSizing:'border-box'});
  if(n.type==='text'){
   textCount++;el.textContent=n.text||'';Object.assign(el.style,{fontFamily:'AI拆图导出字体',fontSize:(n.fontSize||14)+'px',fontWeight:String(n.fontWeight||400),fontStyle:n.fontStyle||'normal',lineHeight:(n.lineHeight||n.fontSize*1.2)+'px',color:rgba(n.color),whiteSpace:'pre-wrap',overflow:'visible',textAlign:n.align||'left',letterSpacing:(n.letterSpacing||0)+'px'});
   if(n.textStroke&&n.textStrokeWidth)el.style.webkitTextStroke=n.textStrokeWidth+'px '+rgba(n.textStroke);
  }else if(n.type==='image'){
   imageCount++;el.src=n.image;el.style.objectFit='fill';
  }else if(n.type==='svg'){
   const parsed=new DOMParser().parseFromString(n.svg,'image/svg+xml');if(parsed.querySelector('parsererror'))throw Error('矢量素材无效：'+n.name);
   el.append(document.importNode(parsed.documentElement,true));el.firstChild.setAttribute('width',n.width);el.firstChild.setAttribute('height',n.height);
  }else{el.style.background=rgba(n.background);el.style.borderRadius=(n.radii||[0]).map(x=>x+'px').join(' ');el.style.overflow=n.clip?'hidden':'visible';}
  if(n.gradient){
   const target=n.type==='svg'?el.querySelector('path'):el;
   if(!target)throw Error('未找到渐变图层的形状：'+n.name);
   if(n.type==='svg'){
    // The converter reads solid SVG fills. Replace its temporary paint below.
    el.querySelector('defs')?.remove();target.setAttribute('fill',n.gradient.stops[0][1]);
   }
   gradients.set(target,{gradient:n.gradient,layer:el,text:n.type==='text',applied:false});
  }
  parent.append(el);for(const child of n.children||[])append(child,el,{x:n.x,y:n.y});
 }
 try{
  for(const child of payload.root.children||[])append(child,board);
  await Promise.all([...host.querySelectorAll('img')].map(im=>im.decode()));
  const converter=createFigmaConverter({layout:'absolute',trace:true,fontLoader:async()=>({bytes:await loadFont(),resolvedFamily:'Noto Sans CJK SC',resolvedWeight:400,resolvedItalic:false}),imageLoader:async({src})=>{if(!src.startsWith('data:image/'))throw Error('图片必须嵌入工程');const response=await fetch(src);return {bytes:await response.arrayBuffer(),mimeType:response.headers.get('content-type')||'image/png'}}});
  const result=await converter.convert({element:board,width:scene.width,height:scene.height,name:scene.title||'AI拆图工程'});
  const nodes=result.document.nodeChanges||[],texts=nodes.filter(n=>n.type==='TEXT');
  const nodeById=new Map(nodes.map(n=>[n.guid.localID,n]));
  // The scene already includes its artboard color as an editable layer.
  // Remove the converter's default white fill only from its enclosing frame.
  const outerFrame=nodeById.get(result.trace.rootGuid.localID);
  outerFrame.fillPaints=[];
  for(const entry of result.trace?.entries||[]){
   const node=nodeById.get(entry.guid.localID),selector=entry.domPath.replace(/::text\[\d+\]$/,'');
   let source;try{source=selector===':scope'?board:board.querySelector(selector)}catch{}
   if(!node||!source)continue;
   if(source.dataset.figmaName){node.name=source.dataset.figmaName;node.autoRename=false;}
   const paint=gradients.get(source);
   if(paint&&paint.text===(node.type==='TEXT')){
    node.fillPaints=[gradientFill(paint.gradient,paint.layer.getBoundingClientRect(),entry.rect)];
    paint.applied=true;
   }
  }
  for(const paint of gradients.values())if(!paint.applied)throw Error('渐变未能复制：'+paint.layer.dataset.figmaName);
  for(const n of nodes)if(n.type==='FRAME')n.stackMode='NONE';
  const images=nodes.filter(n=>(n.fillPaints||[]).some(p=>p.type==='IMAGE'));if(images.length<imageCount)throw Error('部分图片未能建立素材层，未复制。');
  if(texts.length<textCount)throw Error('部分文字未能建立原生文字层，未复制。');
  for(const n of texts){n.fontName.family='Noto Sans SC';n.fontName.style='Regular';n.fontName.postscript='NotoSansSC-Regular';}
  // Conversion serializes before font-name normalization; re-encode the final document.
  const {encodeFigmaData,composeClipboardHtml}=await import('@figit/fig-kiwi');
  const html=composeClipboardHtml(encodeFigmaData(result.document).base64);
  if(new Blob([html]).size>64*1024*1024)throw Error('复制数据超过64MB，请选择部分图层分批复制。');
  return {html,textCount,imageCount,warnings:textCount?'普通文字使用思源黑体兼容字体，可在 Figma 中继续修改字体。':''};
 }finally{host.remove();if(fontFace)document.fonts.delete(fontFace)}
}
export async function copy(scene){
 if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw Error('当前浏览器不支持分层复制，请使用 HTTPS 或本机 localhost 入口。');
 const data=await prepare(scene);await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([data.html],{type:'text/html'})})]);return data;
}
