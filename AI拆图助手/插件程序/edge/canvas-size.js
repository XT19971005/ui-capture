/* Resize the transparent canvas, never scale or crop existing pixels. */
(()=>{'use strict';
 function dragRect(start,handle,dx,dy,doc,proportional=false,centered=false){
  const cx=start.x+start.width/2,cy=start.y+start.height/2,horizontal=/[we]/.test(handle),vertical=/[ns]/.test(handle);
  let width=Math.max(16,Math.round(start.width+(handle.includes('w')?-dx:handle.includes('e')?dx:0)*(centered?2:1))),height=Math.max(16,Math.round(start.height+(handle.includes('n')?-dy:handle.includes('s')?dy:0)*(centered?2:1)));
  if(proportional){const sx=width/start.width,sy=height/start.height;const scale=Math.max(horizontal&&vertical?(Math.abs(sx-1)>=Math.abs(sy-1)?sx:sy):horizontal?sx:sy,16/start.width,16/start.height);width=Math.round(start.width*scale);height=Math.round(start.height*scale)}
  // Preserve integer pixel translation when resizing around the center.
  if(centered){width=Math.max(start.width%2?17:16,start.width+2*Math.round((width-start.width)/2));height=Math.max(start.height%2?17:16,start.height+2*Math.round((height-start.height)/2))}
  const x=centered?cx-width/2:handle.includes('w')?start.x+start.width-width:horizontal?start.x:Math.round(cx-width/2),y=centered?cy-height/2:handle.includes('n')?start.y+start.height-height:vertical?start.y:Math.round(cy-height/2);
  return {x,y,width,height};
 }

 function validateRect(r,doc){if(![r.x,r.y,r.width,r.height].every(Number.isFinite)||!Number.isInteger(r.width)||!Number.isInteger(r.height)||r.width<1||r.height<1)throw Error('画布宽高必须为正整数');if(r.width*r.height>36000000||Math.max(r.width,r.height)>6000)throw Error('画布超过当前3600万像素或6000边长上限，请缩小调整范围')}
 async function cropCanvas(doc,r){const next=structuredClone(doc),dx=-r.x,dy=-r.y,src=doc.comparisonSource||doc.source;for(const n of [...next.nodes,...(next.groups||[])]){if(n.x!==undefined){n.x+=dx;n.y+=dy}if(n.displayMask)n.displayMask=ShijieLayerStyle.transformMask(n.displayMask,{dx,dy})}if(next._sourceAnnotations){let owner=next.nodes.find(n=>n.type==='image'&&n.src===src&&n.width===doc.width&&n.height===doc.height);if(!owner){owner={id:'canvas-reference-'+crypto.randomUUID(),type:'image',name:'原图 · 画布调整前对照',src,x:dx,y:dy,width:doc.width,height:doc.height,locked:true,hidden:true,visible:false,provenance:'source-reference'};next.nodes.unshift(owner)}owner._sourceAnnotations=structuredClone(next._sourceAnnotations);delete next._sourceAnnotations}if(next.recognition?.sourceFrame){next.recognition.sourceFrame.x+=dx;next.recognition.sourceFrame.y+=dy}next.width=r.width;next.height=r.height;next.source=next.comparisonSource=await ShijieImageReplacement.paddedImage(src,r.width,r.height,dx,dy);return next}
 async function expand(doc,r){validateRect(r,doc);return cropCanvas(doc,r)}
 window.ShijieCanvasSize={dragRect,validateRect,expand};
})();
