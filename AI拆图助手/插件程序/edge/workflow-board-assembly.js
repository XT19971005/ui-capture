/* Detect repeated board cells in source pixels. Keep all coordinates in the source space. */
window.ShijieBoardAssembly = async function assembleBoard(original, atlas, grid=null) {
 const load=async url=>{const im=new Image();im.src=url;await im.decode();return im};
 function surface(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
 function raster(im){const c=surface(im.width,im.height);c.getContext('2d').drawImage(im,0,0);return c}
 const source=raster(await load(original)),sheet=raster(await load(atlas));
 const W=source.width,H=source.height,scale=Math.min(1,450/W),w=Math.round(W*scale),h=Math.round(H*scale);
 const small=surface(w,h),sc=small.getContext('2d');sc.drawImage(source,0,0,w,h);
 const pixels=sc.getImageData(0,0,w,h).data;
 function components(mask,width,height){
  const queue=new Int32Array(mask.length),items=[];
  for(let i=0;i<mask.length;i++){if(!mask[i])continue;let head=0,tail=1;queue[0]=i;mask[i]=0;
   let x1=width,x2=0,y1=height,y2=0;
   while(head<tail){const j=queue[head++],x=j%width,y=Math.floor(j/width);x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);
    for(const k of [x?j-1:-1,x+1<width?j+1:-1,j-width,j+width])if(mask[k]){mask[k]=0;queue[tail++]=k}}
   if(tail>12)items.push({x:x1,y:y1,w:x2-x1+1,h:y2-y1+1,n:tail})
  }return items
 }
 const histogram=new Map();for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]<180)continue;const key=(pixels[i]>>4)*256+(pixels[i+1]>>4)*16+(pixels[i+2]>>4);histogram.set(key,(histogram.get(key)||0)+1)}
 let boxes=[];
 for(const [key] of [...histogram].sort((a,b)=>b[1]-a[1]).slice(0,18)){
  const color=[(key>>8)*16+8,((key>>4)&15)*16+8,(key&15)*16+8];
  const mask=Uint8Array.from({length:w*h},(_,j)=>pixels[j*4+3]>180&&color.every((v,k)=>Math.abs(v-pixels[j*4+k])<16));
  const hits=components(mask,w,h).filter(b=>b.w>w*.035&&b.w<w*.23&&b.h/b.w>.74&&b.h/b.w<1.3&&b.n>b.w*b.h*.22);
  for(const b of hits)if(!boxes.some(a=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)<8))boxes.push(b)
 }
 const compatible=(a,b)=>Math.abs(a.w-b.w)<a.w*.15&&Math.abs(a.h-b.h)<a.h*.15;
 const typical=boxes.slice().sort((a,b)=>boxes.filter(c=>compatible(b,c)).length-boxes.filter(c=>compatible(a,c)).length)[0];
 if(!typical&&!grid)throw Error('未识别到重复棋格，无法自动确定位置');
 if(typical)boxes=boxes.filter(b=>compatible(typical,b));
 function axes(key,size){const groups=[];for(const b of boxes){const v=b[key]+b[size]/2;let g=groups.find(g=>Math.abs(g[0]-v)<typical[size]*.22);if(!g)groups.push(g=[]);g.push(v)}return groups.filter(g=>g.length>=3).map(g=>g.sort((a,b)=>a-b)[g.length>>1]/scale).sort((a,b)=>a-b)}
 function contiguousAxis(values,cellSize){
  const runs=[];
  for(const value of values){
   const run=runs.at(-1),gap=run?value-run.at(-1):Infinity;
   if(gap>=cellSize*.75&&gap<=cellSize*1.5)run.push(value);else runs.push([value]);
  }
  return runs.sort((a,b)=>b.length-a.length)[0]||[]
 }
 const allX=grid?[]:axes('x','w'),allY=grid?[]:axes('y','h');
 const gridX=contiguousAxis(allX,(typical?.w||0)/scale),gridY=contiguousAxis(allY,(typical?.h||0)/scale);
 const gridReliable=Boolean(grid)||gridX.length>=3&&gridY.length>=3;
 const xs=grid?Array.from({length:grid.columns},(_,i)=>(grid.x+(i+.5)*grid.width/grid.columns)*W):gridReliable?gridX:allX;
 const ys=grid?Array.from({length:grid.rows},(_,i)=>(grid.y+(i+.5)*grid.height/grid.rows)*H):gridReliable?gridY:allY;
 if(xs.length<3||ys.length<3)throw Error('原图的棋盘行列无法可靠定位');
 const median=a=>a.sort((x,y)=>x-y)[a.length>>1];
 const dx=median(xs.slice(1).map((x,i)=>x-xs[i])),dy=median(ys.slice(1).map((y,i)=>y-ys[i]));
 const background=raster(source),bg=background.getContext('2d'),layers=[],masters=[];let sourceFallbacks=0;
 function signature(c){const t=surface(16,16),ctx=t.getContext('2d');ctx.drawImage(c,0,0,16,16);return ctx.getImageData(0,0,16,16).data}
 function distance(a,b){let sum=0;for(let i=0;i<a.length;i+=4){for(let j=0;j<3;j++)sum+=Math.abs(a[i+j]*a[i+3]-b[i+j]*b[i+3])/255;sum+=Math.abs(a[i+3]-b[i+3])}return sum/a.length}
 const atlasData=sheet.getContext('2d').getImageData(0,0,sheet.width,sheet.height).data;
 // Join small disconnected marks (such as paw pads) when detecting the atlas bounds.
 const maskCanvas=surface(sheet.width,sheet.height),maskCtx=maskCanvas.getContext('2d');
 const radius=Math.max(2,Math.round(sheet.width/370));
 for(let oy=-radius;oy<=radius;oy+=radius)for(let ox=-radius;ox<=radius;ox+=radius)maskCtx.drawImage(sheet,ox,oy);
 const expanded=maskCtx.getImageData(0,0,sheet.width,sheet.height).data;
 const catalog=components(Uint8Array.from({length:sheet.width*sheet.height},(_,i)=>expanded[i*4+3]>128),sheet.width,sheet.height)
 .filter(b=>b.w>14&&b.h>14).map(b=>{
  const x=Math.max(0,b.x+radius-1),y=Math.max(0,b.y+radius-1);
  const c=surface(Math.max(1,b.w-2*radius+2),Math.max(1,b.h-2*radius+2));
  c.getContext('2d').drawImage(sheet,-x,-y);
  return {c,sig:signature(c),x,y}
 });
 if(!catalog.length)throw Error('图集缺少可分离的透明素材');
 for(const [row,cy] of ys.entries())for(const [col,cx] of xs.entries()){
  const x=Math.round(cx-dx*.434),y=Math.round(cy-dy*.435),cw=Math.round(dx*.868),ch=Math.round(dy*.87);
  const cell=source.getContext('2d').getImageData(x,y,cw,ch),raw=cell.data,base=[0,1,2].map(k=>median([2,cw-3,(ch-2)*cw+2,(ch-2)*cw+cw-3].map(p=>raw[p*4+k])));
  const piece=surface(cw,ch),ctx=piece.getContext('2d'),sprite=ctx.createImageData(cw,ch);let l=cw,r=-1,t=ch,b=-1;
  for(let p=0;p<cw*ch;p++){const i=p*4,delta=Math.max(...base.map((v,k)=>Math.abs(raw[i+k]-v)));if(delta<23)continue;
   const px=p%cw,py=Math.floor(p/cw);l=Math.min(l,px);r=Math.max(r,px);t=Math.min(t,py);b=Math.max(b,py);sprite.data.set(raw.subarray(i,i+4),i);for(let k=0;k<3;k++)raw[i+k]=base[k]}
  if(r-l<4||b-t<4)continue;ctx.putImageData(sprite,0,0);bg.putImageData(cell,x,y);
  const width=r-l+1,height=b-t+1,c=surface(width,height);c.getContext('2d').drawImage(piece,-l,-t);
  // Compare each complete sprite over the cell colour. Pale interior pixels must
  // remain opaque when the layer is moved to a transparent or dark background.
  const target=surface(24,24),targetCtx=target.getContext('2d');
  targetCtx.drawImage(source,x+l,y+t,width,height,0,0,24,24);
  const observed=targetCtx.getImageData(0,0,24,24).data;
  let best=Infinity,match=null;
  for(const asset of catalog){
   const ratioError=Math.abs(Math.log((asset.c.width/asset.c.height)/(width/height)));
   if(ratioError>.26)continue;
   targetCtx.fillStyle='rgb('+base.join(',')+')';targetCtx.fillRect(0,0,24,24);
   targetCtx.drawImage(asset.c,0,0,24,24);
   const score=distance(observed,targetCtx.getImageData(0,0,24,24).data)+ratioError*10;
   if(score<best){best=score;match=asset}
  }
  const reliable=gridReliable&&match&&best<=9&&width<cw*.96&&height<ch*.96;
  let label;
  let placed=c;
  if(reliable){
   let master=masters.find(m=>m.asset===match);
   if(!master){master={asset:match,id:masters.length+1};masters.push(master)}
   placed=surface(width,height);const paint=placed.getContext('2d');
   const fit=Math.min(width/match.c.width,height/match.c.height);
   const drawWidth=match.c.width*fit,drawHeight=match.c.height*fit;
   paint.drawImage(match.c,(width-drawWidth)/2,(height-drawHeight)/2,drawWidth,drawHeight);
   label='棋子 '+master.id;
  }else{
   // Restore the exact source pixels below this layer and clear only its mask.
   const originalCell=source.getContext('2d').getImageData(x,y,cw,ch);
   for(let i=0;i<sprite.data.length;i+=4)if(sprite.data[i+3])originalCell.data[i+3]=0;
   bg.putImageData(originalCell,x,y);
   layers.push({name:'原图棋格 · '+(row+1)+'行'+(col+1)+'列',canvas:placed,left:x+l,top:y+t});
   sourceFallbacks++;continue
  }
  // Restore the entire occupied interior, including colours close to the tile.
  bg.fillStyle='rgb('+base.join(',')+')';bg.fillRect(x+Math.max(0,l-1),y+Math.max(0,t-1),Math.min(cw-l,width+2),Math.min(ch-t,height+2));
  layers.push({name:label+' · '+(row+1)+'行'+(col+1)+'列',canvas:placed,left:x+l,top:y+t})
 }
 if(!layers.length)throw Error('棋盘中未找到可提取素材');
 // Keep the top HUD and bottom toolbar independent of the board surround.
 const pieces=layers.slice();
 const gridTop=Math.max(0,Math.floor(ys[0]-dy*.68)),gridBottom=Math.min(H,Math.ceil(ys.at(-1)+dy*.7));
 for(const [name,top,end] of [['角色与关卡信息',0,gridTop],['底部道具栏',gridBottom,H]])if(end>top){
  const c=surface(W,end-top);c.getContext('2d').drawImage(background,0,-top);bg.clearRect(0,top,W,end-top);layers.push({name,canvas:c,left:0,top})
 }
 const composite=raster(background),ctx=composite.getContext('2d');for(const l of layers)ctx.drawImage(l.canvas,l.left,l.top);
 const boardGroup={name:'棋盘（底板与棋子）',opened:false,children:[
  {name:'棋盘底板',canvas:background,left:0,top:0},
  {name:'棋子',opened:false,children:pieces}
 ]};
 const children=[boardGroup,...layers.slice(pieces.length)];
 return {psd:{width:W,height:H,canvas:composite,children},preview:composite.toDataURL(),count:layers.length,types:masters.length,sourceFallbacks}
}
