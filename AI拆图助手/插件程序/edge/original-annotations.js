/* Vector marks are document metadata, separate from the source and exported layers. */
(()=>{
 'use strict';
 const palette=[['#ffdf24','黄色'],['#ff5c87','粉色'],['#39d8ff','蓝色'],['#a78bfa','紫色'],['#ff9838','橙色'],['#6bf08c','绿色'],['#ff4545','红色'],['#ff80c0','玫红'],['#d060ff','亮紫'],['#705cff','靛紫'],['#4080ff','深蓝'],['#00a6b8','青色'],['#00c882','翠绿'],['#8ac926','草绿'],['#c5e84c','黄绿'],['#ffa800','金色'],['#dc793d','棕橙'],['#a86d53','棕色'],['#e8b6a5','肤粉'],['#ffffff','白色'],['#b8c0cc','银灰'],['#687789','灰蓝'],['#343a46','深灰'],['#111111','黑色']],clone=v=>structuredClone(v),hashes=new Map();
 function colorNumber(c,state){const n=palette.findIndex(p=>p[0]===c);if(n>=0)return n+1;const customs=(state?.items||[]).filter(i=>!palette.some(p=>p[0]===i.color)).map(i=>i.color);const at=customs.indexOf(c);return palette.length+(at<0?customs.length:at)+1}
 function scopeNode(doc,ids=[]){const n=ids.length===1?doc?.nodes?.find(n=>n.id===ids[0]&&n.type==='image'&&!n.versionArchived):null;return n&&n.provenance!=='source-reference'&&(n._sourceAnnotations?.version===1||n.name!=='导入原图'||n.src!==(doc.comparisonSource||doc.source||doc.originalSource))?n:null}
 const source=(doc,ids=[])=>scopeNode(doc,ids)?.src||doc?.comparisonSource||doc?.source||doc?.originalSource;
 const marksFor=(doc,ids=[])=>scopeNode(doc,ids)?scopeNode(doc,ids)._sourceAnnotations:doc?._sourceAnnotations;
 function analyzedDisplay(doc,state,targetId=null){
  if(!state)return state;
  const plans=[doc?._annotationLayerPlan,...Object.values(doc?._annotationStagePlans||{})].filter(p=>p&&(p.targetId||null)===targetId&&!!state.sourceHash&&p.annotations?.sourceHash===state.sourceHash&&p.annotations.width===state.width&&p.annotations.height===state.height&&(p.annotations.preserve||'')===(state.preserve||'')&&(p.annotations.allowExpand??true)===(state.allowExpand??true));
  return {...state,items:state.items.map(item=>{
   const number=colorNumber(item.color,state);
   for(const plan of plans){const bound=plan.annotations.items?.find(i=>i.color===item.color);const semantic=value=>JSON.stringify(Object.fromEntries(Object.entries(value||{}).filter(([key])=>key!=='strokeWidths').sort(([a],[b])=>a.localeCompare(b))));if(!bound||semantic(bound)!==semantic(item))continue;
    const layers=(plan.layers||[]).filter(l=>Number(String(l.name||'').match(/^\s*0*(\d+)[\s·、._-]/)?.[1])===number);if(!layers.length)continue;
    const kinds=[...new Set(layers.map(l=>['rect','ellipse','path','vector'].includes(l.layerType)?'vector':l.layerType||'image'))];
    const unnamed=!item.label||palette.some(p=>item.label===p[1]+'标注');
    return {...item,_analyzed:true,...(unnamed?{label:layers.map(l=>String(l.name).replace(/^\s*\d+[\s·、._-]*/,'' )).join(' / ')}:{}),...((item.layerType||'auto')==='auto'&&kinds.length===1?{layerType:kinds[0]}:{})};
   }return item;
  })};
 }
 function explanationReport(state){return (state?.items||[]).filter(item=>item.strokes?.length).map(item=>({number:colorNumber(item.color,state),name:item.label||'未命名对象',kind:item.layerType||'auto',purpose:item.purpose||'keep',planNote:item.planNote||'此记录未记录拆分、整体保留、另拆对象与待确认依据；不能据分类推断原因。',reuseEvidence:item.reuseEvidence||''}))}
 function panelPosition(box,size,placement){const minX=box.left+12,minY=box.top+12,maxX=Math.max(minX,box.right-size.width-12),maxY=Math.max(minY,box.bottom-size.height-12);return {left:placement?minX+(maxX-minX)*Math.max(0,Math.min(1,placement.x)):maxX,top:placement?minY+(maxY-minY)*Math.max(0,Math.min(1,placement.y)):minY}}
 function movePlacement(box,size,x,y){const minX=box.left+12,minY=box.top+12,rangeX=Math.max(1,box.right-size.width-12-minX),rangeY=Math.max(1,box.bottom-size.height-12-minY);return {x:Math.max(0,Math.min(1,(x-minX)/rangeX)),y:Math.max(0,Math.min(1,(y-minY)/rangeY))}}
 function empty(doc,sourceHash){return {version:1,width:doc.width,height:doc.height,sourceHash,items:[],order:[],allowExpand:true}}
 function markMargin(w,h){return {x:Math.max(0,Math.min(Math.max(16,Math.ceil(w*.25)),Math.floor((6000-w)/2))),y:Math.max(0,Math.min(Math.max(16,Math.ceil(h*.25)),Math.floor((6000-h)/2)))}}
 function point(rect,x,y,w,h,expand=false){const m=expand?markMargin(w,h):{x:0,y:0};return [Math.max(-m.x,Math.min(w+m.x,(x-rect.left)*(w+2*m.x)/rect.width-m.x)),Math.max(-m.y,Math.min(h+m.y,(y-rect.top)*(h+2*m.y)/rect.height-m.y))].map(v=>Math.round(v*10)/10)}
 function addStroke(state,color,label,points,purpose='keep',details={}){
  if(!/^#[0-9a-f]{6}$/i.test(color))throw Error('请选择有效笔色');if(!Array.isArray(points)||points.length<2)throw Error('请画出一段轮廓');
  if(state.items.reduce((n,i)=>n+i.strokes.length,0)>=256)throw Error('最多保留256笔，请撤销或清除部分笔迹');
  const n=clone(state),m=n.allowExpand!==false?markMargin(n.width,n.height):{x:0,y:0},stroke=points.filter((_,i)=>i===0||i===points.length-1||i%Math.ceil(points.length/510)===0).map(p=>[Math.max(-m.x,Math.min(n.width+m.x,p[0])),Math.max(-m.y,Math.min(n.height+m.y,p[1]))]);
  if(n.items.reduce((sum,i)=>sum+i.strokes.reduce((v,st)=>v+st.length,0),0)+stroke.length>12000)throw Error('标注点过多，请简化轮廓或清除部分笔迹');
  if(stroke.some(p=>p.some(v=>!Number.isFinite(v))))throw Error('笔迹坐标无效');
  let item=n.items.find(i=>i.color===color);if(!item&&n.items.length>=128)throw Error('最多128个标注对象');if(!item){item={color,label:String(label||'').slice(0,100),purpose,strokes:[]};n.items.push(item)}if(details.layerType)item.layerType=details.layerType;if(details.reuseKey!==undefined)item.reuseKey=details.reuseKey;if(details.reuseEvidence!==undefined)item.reuseEvidence=details.reuseEvidence;if(details.planNote!==undefined)item.planNote=String(details.planNote).slice(0,1000);if(item.reuseKey){if(stroke.length<3)throw Error('同款每个位置请画一个闭合圈，不要仅画一段线');if(stroke[0][0]!==stroke.at(-1)[0]||stroke[0][1]!==stroke.at(-1)[1]){if(stroke.length>=512)stroke.splice(511);stroke.push(stroke[0].slice())}}item.strokeWidths=item.strokes.map((_,i)=>strokeWeight(item.strokeWidths?.[i]??details.previousStrokeWidth));item.strokeWidths.push(strokeWeight(details.strokeWidth));item.strokes.push(stroke);n.order||=state.items.flatMap(i=>i.strokes.map(()=>i.color));n.order.push(color);return n;
 }
 function undoStroke(state){const n=clone(state),color=n.order?.pop()||n.items.filter(i=>i.strokes.length).at(-1)?.color;if(color){const item=n.items.find(i=>i.color===color);item.strokes.pop();item.strokeWidths?.pop();n.items=n.items.filter(i=>i.strokes.length)}return n}
 function payload(doc,ids=[]){const state=marksFor(doc,ids),src=source(doc,ids),known=hashes.get(src),node=scopeNode(doc,ids);return state?.version===1&&(node||state.width>0&&state.height>0)&&(!known||known===state.sourceHash)&&state.items?.some(i=>i.strokes?.length)?semanticMarks(state):null}
 function semanticMarks(state){const next=clone(state);delete next.dismissedDefaultMark;next.allowExpand=state.allowExpand!==false;for(const item of next.items||[]){const kept=[];item.strokes=(item.strokes||[]).filter((s,i)=>{const keep=s.some(p=>p[0]!==s[0]?.[0]||p[1]!==s[0]?.[1]);if(keep)kept.push(i);return keep});if(item.strokeWidths)item.strokeWidths=kept.map(i=>item.strokeWidths[i]);}next.items=next.items.filter(i=>i.strokes.length);next.order=(next.items||[]).flatMap(i=>i.strokes.map(()=>i.color));return next}
 async function annotationHash(src){return [...new Uint8Array(await (window.ShijieSession?.digest?window.ShijieSession:crypto.subtle).digest('SHA-256',new TextEncoder().encode(src)))].map(v=>v.toString(16).padStart(2,'0')).join('')}
 async function verifiedPayload(doc,ids=[]){const state=payload(doc,ids);if(!state)return null;const src=source(doc,ids),hash=await annotationHash(src);hashes.set(src,hash);while(hashes.size>4)hashes.delete(hashes.keys().next().value);return state.sourceHash===hash?state:null}
 function restoreState(prior,hash,width,height){return prior?.version===1&&prior.sourceHash===hash&&prior.width===width&&prior.height===height?normalized(prior):empty({width,height},hash)}
 function normalized(state){const n=clone(state);n.allowExpand??=true;n.order||=n.items.flatMap(i=>i.strokes.map(()=>i.color));return n}
 function recolorStroke(state,selected,toColor){
  if(!/^#[0-9a-f]{6}$/i.test(toColor))throw Error('请选择有效笔色');const next=normalized(state),old=next.items.find(i=>i.color===selected.color);if(!old?.strokes[selected.index])throw Error('标注已改变，请重新选择');if(selected.color===toColor)return {state:next,selected};let target=next.items.find(i=>i.color===toColor);if(!target){if(next.items.length>=128)throw Error('最多128个标注对象');next.items.push(target={color:toColor,label:old.label,purpose:old.purpose||'keep',layerType:old.layerType||'auto',planNote:old.planNote||'',reuseKey:old.reuseKey?'mark-'+toColor.slice(1):'',reuseEvidence:old.reuseEvidence||'',strokes:[]})}if(target.reuseKey){if(old.layerType&&old.layerType!=='auto'&&old.layerType!==target.layerType)throw Error('图层类型不同，不能并入此同款组');const st=old.strokes[selected.index];if(st.length<3)throw Error('请为同款位置选一个完整圈线');if(st[0][0]!==st.at(-1)[0]||st[0][1]!==st.at(-1)[1]){if(st.length>=512)st.splice(511);st.push(st[0].slice())}}else if((target.layerType||'auto')!==(old.layerType||'auto')||(target.planNote||'')!==(old.planNote||''))throw Error('此颜色已有不同分类或样式要求，请换一种颜色');if((target.purpose||'keep')!==(old.purpose||'keep'))throw Error('此颜色已有不同用途，请换一种颜色');const at=next.order.map((c,i)=>c===selected.color?i:-1).filter(i=>i>=0)[selected.index],index=next.order.slice(0,at).filter(c=>c===toColor).length;next.order[at]=toColor;old.strokeWidths=old.strokes.map((_,i)=>strokeWeight(old.strokeWidths?.[i]));target.strokeWidths=target.strokes.map((_,i)=>strokeWeight(target.strokeWidths?.[i]));const [weight]=old.strokeWidths.splice(selected.index,1);const [stroke]=old.strokes.splice(selected.index,1);target.strokes.splice(index,0,stroke);target.strokeWidths.splice(index,0,weight);next.items=next.items.filter(i=>i.strokes.length);return {state:next,selected:{color:toColor,index}};
 }
 function shapeStroke(tool,points){
  if(tool!=='rect')return points;
  const [a,b]=[points[0],points.at(-1)],x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]),r=Math.max(a[0],b[0]),d=Math.max(a[1],b[1]);
  return [[x,y],[r,y],[r,d],[x,d],[x,y]];
 }
 function strokeBounds(stroke){const xs=stroke.map(p=>p[0]),ys=stroke.map(p=>p[1]);return {x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)}}
 function transformStroke(stroke,from,to,w,h,expand=false){const m=expand?markMargin(w,h):{x:0,y:0};return stroke.map(([x,y])=>[Math.max(-m.x,Math.min(w+m.x,to.x+(x-from.x)*to.width/Math.max(.001,from.width))),Math.max(-m.y,Math.min(h+m.y,to.y+(y-from.y)*to.height/Math.max(.001,from.height)))])}
 function removalPlan(doc,ids){
  const marks=payload(doc,ids);if(!marks?.items.some(i=>i.purpose==='remove'&&i.strokes.length))throw Error('请把要去掉的对象标为“删除”并画出轮廓');
  const active=(doc.nodes||[]).filter(n=>!n.versionArchived),node=ids.length===1?active.find(n=>n.id===ids[0]):active.length===1?active[0]:null;
  if(!node||node.type!=='image'||node.src!==source(doc,ids))throw Error('请将要编辑的独立素材作为原图打开；标注必须对应当前图片，不能改到其他图层');
  if(marks.items.some(i=>i.purpose==='remove'&&i.strokes.length&&!i.label.trim()))throw Error('请为删除对象填写名称');
  return {targetId:node.id,task:'remove',region:null,selection:null,reference:null,annotations:marks,prompt:'按用户独立标注删除对象并补全保留对象。删除：'+marks.items.filter(i=>i.purpose==='remove'&&i.strokes.length).map(i=>i.label+'（'+i.color+'）').join('、')+'。明确保留：'+marks.items.filter(i=>(i.purpose||'keep')==='keep'&&i.strokes.length).map(i=>(i.label||'未命名对象')+'（'+i.color+'）').join('、')+'。保留要求：'+(marks.preserve||'其他全部对象保留完整，补齐被删除对象遮住的部分。')+'。标线只是对象提示，不是硬裁剪蒙版；识别完整对象和前后遮挡，不能删掉交叠的另一只手或胳膊。仅删除对象与补全必要遮挡，保留原色、材质、比例、位置和画风，删除后的空白透明，不新增背景。'+(marks.allowExpand?'允许完整形体超出旧图片边界，向外扩展透明画布，不能压缩塞回旧框，不能裁掉新补全内容。':'保持当前画布。')};
 }
 function exactSelection(state,color,chosen){
  const item=state?.items.find(i=>i.color===(chosen?.color||color)),stroke=chosen?item?.strokes[chosen.index]:item?.strokes.at(-1);
  if(!stroke||stroke.length<4||Math.hypot(stroke[0][0]-stroke.at(-1)[0],stroke[0][1]-stroke.at(-1)[1])>.1)throw Error('请用矩形画出闭合选区，或选择已有闭合轮廓');
  return {type:'polygon',points:stroke.map(p=>p.map(Math.round))};
 }
 // Screen-space UI only: never paint numbers into the image/guide canvas.
 // Edge hit-testing uses viewport pixels at every zoom level, not filled bounds.
 function hoverStroke(state,p,sx,sy,radius=6){if(!state||!p||!(sx>0&&sy>0))return null;let best=radius*radius,hit=null;for(const item of [...state.items].reverse())for(let index=item.strokes.length-1;index>=0;index--){const points=item.strokes[index];for(let j=1;j<points.length;j++){const a=points[j-1],b=points[j],ax=(a[0]-p[0])*sx,ay=(a[1]-p[1])*sy,dx=(b[0]-a[0])*sx,dy=(b[1]-a[1])*sy,len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/len)):0,d=(ax+t*dx)**2+(ay+t*dy)**2;if(d<=best&&(!hit||d<best)){best=d;hit={color:item.color,index}}}}return hit;}
 function hoverState(state,hit){return hit?{...state,items:state.items.map(item=>({...item,strokeWidths:item.color===hit.color?[item.strokeWidths?.[hit.index]]:[],strokes:item.color===hit.color&&item.strokes[hit.index]?[item.strokes[hit.index]]:[]}))}:state;}
 function strokeBadges(state,rect,viewport,focus=null,draftStroke=null,draftColor=null,compact=null){
  const result=[],minWidth=24,height=18,pad=3,overlaps=(a,b)=>a.x<b.x+b.width+2&&a.x+a.width+2>b.x&&a.y<b.y+b.height+2&&a.y+a.height+2>b.y;
  if(viewport.right-viewport.left<minWidth+pad*2||viewport.bottom-viewport.top<height+pad*2)return result;
  const strokes=[];
  for(const item of state.items){
   if(focus&&item.color!==focus||compact&&item.color!==compact.color&&item.color!==compact.hover?.color&&!compact.selection?.some(p=>p.color===item.color))continue;
   const preferred=item.color===compact?.color&&compact.index>=0?compact.index:item.color===compact?.hover?.color?compact.hover.index:-1;
   const entries=item.strokes.map((stroke,index)=>({stroke,index,color:item.color,name:String(item.label||'').trim(),kind:(item.layerType||'auto')==='auto'&&item._analyzed?'analyzed':item.layerType||'auto'}));
   if(entries[preferred])entries.unshift(...entries.splice(preferred,1));
   strokes.push(...entries);
  }
  if(draftStroke?.length)strokes.unshift({color:draftColor,name:String(state.items.find(i=>i.color===draftColor)?.label||'').trim(),kind:state.items.find(i=>i.color===draftColor)?.layerType||'auto',stroke:draftStroke});
  const screen=p=>[rect.left+p[0]/state.width*rect.width,rect.top+p[1]/state.height*rect.height];
  function firstVisible(stroke){for(let i=0;i<stroke.length;i++){const a=screen(stroke[i]);if(a[0]>=viewport.left&&a[0]<=viewport.right&&a[1]>=viewport.top&&a[1]<=viewport.bottom)return a;if(i+1>=stroke.length)continue;const b=screen(stroke[i+1]),dx=b[0]-a[0],dy=b[1]-a[1];let lo=0,hi=1,visible=true;for(const [p,q] of [[-dx,a[0]-viewport.left],[dx,viewport.right-a[0]],[-dy,a[1]-viewport.top],[dy,viewport.bottom-a[1]]]){if(p===0){if(q<0){visible=false;break}}else{const t=q/p;if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi){visible=false;break}}}if(visible)return [a[0]+lo*dx,a[1]+lo*dy]}return null}
  const seen=new Set();
  for(const entry of strokes){if(compact&&seen.has(entry.color))continue;const anchor=firstVisible(entry.stroke);if(!anchor)continue;seen.add(entry.color);
   const [ax,ay]=anchor,name=entry.name||'',kind=({image:'生图',vector:'矢量',text:'文字',auto:'待分析',analyzed:'已分析'}[entry.kind||'auto']),nameWidth=Array.from(kind+' '+name).reduce((n,c)=>n+(/[^\x00-\x7f]/.test(c)?11:7),0),width=Math.min(viewport.right-viewport.left-pad*2,Math.min(200,minWidth+7+nameWidth));
   const offsets=[[7,-height-5],[7,6],[-width-7,-height-5],[-width-7,6],[7,-2*height-9],[7,height+10],[-width-7,-2*height-9],[-width-7,height+10]];
   const candidates=offsets.map(([dx,dy])=>({x:Math.max(viewport.left+pad,Math.min(viewport.right-width-pad,ax+dx)),y:Math.max(viewport.top+pad,Math.min(viewport.bottom-height-pad,ay+dy)),width,height}));
   candidates.sort((a,b)=>result.filter(r=>overlaps(a,r)).length-result.filter(r=>overlaps(b,r)).length);
   result.push({...candidates[0],text:String(colorNumber(entry.color,state)).padStart(2,'0'),name,kind,color:entry.color,index:entry.index});
  }return result;
 }

 function reviewIssueRecord(result){
  const items=result.annotationIssues??[];
  if(!/^[a-f0-9]{64}$/.test(result.sourceHash)||![result.width,result.height].every(v=>Number.isInteger(v)&&v>0&&v<=6000)||!Array.isArray(items)||items.length>256)throw Error('自动标注待补项记录无效');
  const checked=items.map(item=>{if(!item||!Number.isInteger(item.index)||item.index<0||item.index>=128||typeof item.name!=='string'||!item.name||item.name.length>100||typeof item.reason!=='string'||item.reason.length>240||!['initial','review'].includes(item.phase))throw Error('自动标注待补项记录无效');return {index:item.index,name:item.name,reason:item.reason,phase:item.phase}});
  return {version:1,sourceHash:result.sourceHash,width:result.width,height:result.height,items:checked};
 }
 function mergeAutoAnnotations(state,objects){
  let next=normalized(state),added=0,skipped=0,capacity=false;const reuseGroups=new Map();
  for(const object of (Array.isArray(objects)?objects:[]).slice(0,128)){
   const points=object?.points,name=typeof object?.name==='string'?object.name.trim().slice(0,100):'';
   if(!name||!Array.isArray(points)||points.length<3||points.length>12000||points.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v))||p[0]<-(state.allowExpand!==false?markMargin(state.width,state.height).x:0)||p[0]>state.width+(state.allowExpand!==false?markMargin(state.width,state.height).x:0)||p[1]<-(state.allowExpand!==false?markMargin(state.width,state.height).y:0)||p[1]>state.height+(state.allowExpand!==false?markMargin(state.width,state.height).y:0))){skipped++;continue}
   const pts=points.filter((p,i)=>!i||p[0]!==points[i-1][0]||p[1]!==points[i-1][1]).map(p=>p.slice());
   let area=0;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];area+=a[0]*b[1]-b[0]*a[1]}
   if(pts.length<3||Math.abs(area)<2){skipped++;continue}if(pts[0][0]!==pts.at(-1)[0]||pts[0][1]!==pts.at(-1)[1])pts.push(pts[0].slice());
   const kind=object.layerType||'auto',reuseKey=object.reuseKey||'',evidence=object.reuseEvidence||'',note=object.planNote||'';
   if(!['auto','image','text','vector'].includes(kind)||typeof reuseKey!=='string'||reuseKey.length>80||typeof evidence!=='string'||evidence.length>300||typeof note!=='string'||note.length>1000||reuseKey&&(!evidence.trim()||kind==='auto')){skipped++;continue}
   const identity=reuseKey?JSON.stringify([reuseKey,kind,name,note]):null,existing=identity&&reuseGroups.get(identity);
   // Palette colors retain stable sidebar numbers; extra colors receive 25+.

   const used=new Set(next.items.map(i=>i.color.toLowerCase()));let color=existing||palette.find(p=>!used.has(p[0]))?.[0];
   if(!color)for(let i=0;i<128;i++){const c='#'+((0x914be0+i*0x030511)%0x1000000).toString(16).padStart(6,'0');if(!used.has(c)){color=c;break}}
   try{next=addStroke(next,color,name,pts,'keep',{layerType:kind,planNote:note,reuseKey:reuseKey?'mark-'+color.slice(1):'',reuseEvidence:evidence});if(identity)reuseGroups.set(identity,color);added++}catch{capacity=true;break}
  }
  return {state:next,added,skipped,capacity};
 }
 function annotationStats(state){const items=(state?.items||[]).filter(i=>i.strokes?.length),counts={image:0,vector:0,text:0,auto:0},roots=items.map((_,i)=>i),keys=new Map(),clean=v=>String(v||'').replace(/\s+/g,'').toLowerCase(),find=i=>{while(roots[i]!==i)i=roots[i];return i};let positions=0;items.forEach((item,i)=>{counts[item.layerType||'auto']++;positions+=item.reuseKey?item.strokes.length:1;if(item.layerType!=='image')return;const proof=clean(item.reuseEvidence),signatures=[];if(item.reuseKey&&proof)signatures.push('key:'+item.reuseKey);if(proof.length>=10)signatures.push('proof:'+clean(item.label)+':'+proof);for(const key of signatures){if(keys.has(key))roots[find(i)]=find(keys.get(key));else keys.set(key,i)}});const imageCount=new Set(items.map((v,i)=>v.layerType==='image'?find(i):null).filter(i=>i!==null)).size,dedup=counts.image-imageCount;counts.image=imageCount;return {...counts,resources:items.length-dedup,positions,reused:positions-items.length+dedup}}
 function autoBindingMatches(binding,current){return !!binding&&!binding.cancelled&&current.open&&!!current.owner&&(binding.projectId?current.owner._projectId===binding.projectId:current.owner===binding.owner)&&current.source===binding.source&&current.sourceHash===binding.sourceHash&&current.layerId===binding.layerId&&current.state?.width===binding.width&&current.state?.height===binding.height&&JSON.stringify(current.state)===binding.signature}
 function autoAnnotationRequest(image,state,preference={}){return {image,scene:{width:state.width,height:state.height,nodes:[]},selectedIds:[],messages:[{role:'user',content:'标出图中可独立编辑的对象。'}],provider:['codex','tygpt'].includes(preference.provider)?preference.provider:'auto',model:String(preference.model||''),annotationOnly:true,annotationLimit:128,annotationAllowExpand:state.allowExpand!==false}}

 function panPosition(start,point){return {left:start.left+start.x-point.x,top:start.top+start.y-point.y}}
 const defaultStrokeWidth=2;
 function strokeWeight(value){const n=Number(value);return Number.isFinite(n)&&n>=.5&&n<=12?n:defaultStrokeWidth}
 function currentStrokeWeight(weights,color,scope=null){return strokeWeight(weights?.[(scope||'$original')+':'+color])}
 function colorInk(hex){const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4),l=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;return l>.179?'#000000':'#ffffff'}
 function annotationUiState(value,projectId){
  if(value?.version!==1||value.projectId!==projectId)return null;
  const saved=clone(value);
  if(!['pen','select','rect','pan'].includes(saved.mode))saved.mode='pen';
  return saved;
 }
 function nextUnusedColor(state){
  const used=new Set((state?.items||[]).map(i=>i.color.toLowerCase()));if(used.size>=128)throw Error('最多128个标注对象，请先清除不需要的标注');
  const preset=palette.find(([c])=>!used.has(c));if(preset)return preset[0];
  for(let i=0;i<4096;i++){const c='#'+((0x427ad1+i*0x9e3779)&0xffffff).toString(16).padStart(6,'0');if(!used.has(c))return c}
  throw Error('暂无可用颜色，请使用自选颜色');
 }
 function createAutoTiming({write,now=()=>Date.now(),schedule=fn=>setInterval(fn,1000),cancel=id=>clearInterval(id),started=now()}){
  let phase='正在识别可编辑对象…',finished=false,timer;
  const render=()=>{if(finished)return;const seconds=Math.floor(Math.max(0,now()-started)/1000);write('AI标注 · '+String(phase).slice(0,70)+' · 已用时 '+(seconds>=60?Math.floor(seconds/60)+'分 ':'')+seconds%60+'秒')};
  render();timer=schedule(render);
  return {progress(message){if(!finished&&message){phase=String(message);render()}},finish(message,publish=true){if(finished)return;cancel(timer);const elapsedMs=Math.max(0,now()-started);if(publish){phase=message;render()}finished=true;return elapsedMs}};
 }
 function clearCurrent(state,color){
  const next=clone(state);next.items=next.items.filter(i=>i.color!==color);next.order=(next.order||[]).filter(c=>c!==color);return next;
 }
 function annotationShortcut(e){if(e.altKey)return null;const key=String(e.key||'').toLowerCase();if((e.ctrlKey||e.metaKey)&&['z','y'].includes(key))return key==='y'||e.shiftKey?'redo':'undo';if(!e.ctrlKey&&!e.metaKey&&['delete','backspace'].includes(key))return 'delete';return null}
 function gestureChanged(before,after){return JSON.stringify(before)!==JSON.stringify(after)}
 function deleteTarget(state,chosen,color){
  if(chosen&&state?.items?.find(i=>i.color===chosen.color)?.strokes?.[chosen.index])return {color:chosen.color,index:chosen.index};
  const item=state?.items?.find(i=>i.color===color);return item?.strokes?.length?{color,index:item.strokes.length-1}:null;
 }
 const api=window.ShijieOriginalAnnotations={explanationReport,analyzedDisplay,annotationShortcut,gestureChanged,reviewIssueRecord,currentStrokeWeight,panPosition,strokeWeight,annotationUiState,colorInk,nextUnusedColor,createAutoTiming,clearCurrent,deleteTarget,hoverStroke,hoverState,mergeAutoAnnotations,annotationStats,autoBindingMatches,autoAnnotationRequest,strokeBadges,restoreState,colorNumber,exactSelection,scopeNode,marksFor,removalPlan,normalized,recolorStroke,shapeStroke,strokeBounds,transformStroke,palette,panelPosition,movePlacement,empty,point,addStroke,undoStroke,payload,verifiedPayload,source};

 if(typeof document==='undefined'||window.studio?.adapter.kind!=='image')return;
 const studio=window.studio,viewport=document.getElementById('viewport'),board=document.getElementById('board'),tools=document.querySelector('.view-tools'),view=document.getElementById('view');
 if(!viewport||!board||!tools)return;
 const button=document.createElement('button');button.id='original-annotations-toggle';button.type='button';button.textContent='原画标注';button.setAttribute('aria-expanded','false');document.querySelector('.document-actions').append(button);
 const autoButton=document.createElement('button');autoButton.id='auto-annotate-primary';autoButton.hidden=true;autoButton.type='button';autoButton.className='primary';autoButton.textContent='自动标注';autoButton.title='分析原图，识别对象、文字与矢量；标注后可检查、改名或补画';button.before(autoButton);
 let openingAuto=false;
 function syncAutoButton(){autoButton.disabled=openingAuto||!!autoRun||committing||studio.isBusy()||!source(studio.adapter.get(),[...studio.ids]);autoButton.textContent=autoRun?'标记中…':'自动标注';button.textContent=autoRun?'标记中…':'原画标注';button.classList.toggle('is-marking',!!autoRun);if(typeof q==='function'){q('[data-auto-annotate]').textContent=autoRun?'标记中…':'自动标注'}}
 const panel=document.createElement('section');panel.id='original-annotations';panel.hidden=true;panel.setAttribute('aria-label','原画标注工具');panel.innerHTML='<header><strong>原图 · 标注层</strong></header><p class="annotation-resource-summary" aria-label="标注分类统计"></p><div class="original-auto-actions"><button type="button" data-auto-annotate>自动标注</button><button type="button" data-auto-stop hidden>停止</button></div><div class="original-mark-tools" role="group" aria-label="标注工具"></div><div class="original-mark-colors" role="group" aria-label="标注笔色"></div><button type="button" data-add-color>＋ 新增颜色标注</button><label class="original-custom-color">自选颜色 <input type="color" aria-label="自选标注颜色" value="#ffdf24"></label><label>对象名称<input type="text" aria-label="标注对象名称" maxlength="100" placeholder="这个颜色表示什么？"></label><label>当前颜色用途<select aria-label="标注用途"><option value="keep">保留</option><option value="remove">删除</option></select></label><label>图层类型<select aria-label="标注图层类型"><option value="auto">待确认 / AI分析</option><option value="image">生图 / 图片</option><option value="text">原生文字</option><option value="vector">矢量图形</option></select></label><label class="annotation-reuse"><input type="checkbox" aria-label="同款多处复用">同款多处：同色每个圈为独立位置</label><label>样式与分层要求<textarea aria-label="标注样式要求" maxlength="1000" rows="2" placeholder="描边、阴影、渐变、所属分组、另拆子项；不确定交AI分析"></textarea></label><label>保留要求<textarea aria-label="保留要求" maxlength="2000" rows="3" placeholder="例如：右胳膊和手指完整保留，补齐遮挡处"></textarea></label><label class="annotation-expand"><input type="checkbox" aria-label="允许向外补全">默认补全遮挡与画外部分（不裁断主体）</label><label>选区操作<select aria-label="选区操作"><option value="reference">作为生图参考</option><option value="extract">提取独立素材</option><option value="replace">局部替换</option></select></label><label>处理要求<textarea aria-label="选区处理要求" maxlength="2000" rows="3" placeholder="描述要提取的对象，或要替换成什么"></textarea></label><button type="button" data-use-selection>使用当前选区</button><div class="original-mark-legend" aria-label="标注对象列表"></div><footer><button type="button" data-undo>撤销一笔</button><button type="button" data-delete>移除标注线</button><button type="button" data-clear-current>清除当前标注</button><button type="button" data-clear>清空标注</button></footer><p role="status">直接在主画布原图上标注；不会修改原图或导出图层。</p>';
 const inspector=document.getElementById('inspector-edit');document.querySelector('.workspace main').append(panel);panel.setAttribute('role','dialog');button.setAttribute('aria-controls',panel.id);button.setAttribute('aria-haspopup','dialog');const q=s=>panel.querySelector(s),label=q('[type=text]'),purpose=q('[aria-label=标注用途]'),layerType=q('[aria-label=标注图层类型]'),planNote=q('[aria-label=标注样式要求]'),preserve=q('[aria-label=保留要求]'),notice=q('[role=status]'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');canvas.id='original-annotation-overlay';canvas.tabIndex=0;canvas.setAttribute('aria-label','原图上的独立标注层');
 // Move existing controls without replacing their state or event handlers.
 const at=selector=>q(selector),field=selector=>at(selector)?.closest('label');
 const legend=at('.original-mark-legend'),footer=at('footer');
 const colors=document.createElement('div');colors.className='annotation-color-picker';colors.setAttribute('aria-label','标注对象颜色');colors.append(at('[data-add-color]'),at('.original-custom-color'));at('.original-mark-colors').hidden=true;at('.original-mark-colors').setAttribute('aria-hidden','true');
 const compatibility=document.createElement('div');compatibility.hidden=true;compatibility.className='annotation-legacy-settings';compatibility.setAttribute('aria-hidden','true');
 [field('[aria-label=标注用途]'),at('.annotation-reuse'),field('[aria-label=标注样式要求]'),field('[aria-label=保留要求]'),at('.annotation-expand'),field('[aria-label=标注图层类型]'),field('[aria-label=标注对象名称]'),field('[aria-label=选区操作]'),field('[aria-label=选区处理要求]'),at('[data-use-selection]')].filter(Boolean).forEach(node=>compatibility.append(node));panel.append(compatibility);
 const objectSearch=document.createElement('input');
 objectSearch.type='search';objectSearch.placeholder='搜索名称、编号或类型';objectSearch.setAttribute('aria-label','搜索标注对象');
 const emptySearch=document.createElement('p');emptySearch.hidden=true;emptySearch.className='annotation-search-empty';emptySearch.textContent='没有匹配的标注';
 function filterLegend(){
  const rows=[...legend.children].filter(row=>row.tagName==='BUTTON'),term=objectSearch.value.trim().toLowerCase();
  for(const row of rows)row.hidden=!!term&&!row.textContent.toLowerCase().includes(term);
  objectSearch.hidden=!rows.length;
  emptySearch.hidden=!rows.length||rows.some(row=>!row.hidden);
 }
 objectSearch.addEventListener('input',filterLegend);
 const objectsSection=document.createElement('div');objectsSection.className='annotation-object-list';
 const issueSummary=document.createElement('p');issueSummary.hidden=true;issueSummary.className='annotation-review-issues';
 const allLabelsField=document.createElement('label'),allLabels=document.createElement('input');
 allLabelsField.className='annotation-label-visibility';
 allLabels.type='checkbox';allLabels.setAttribute('aria-label','显示全部标签');
 allLabelsField.textContent='标签';allLabelsField.title='在画布上显示全部标注名称';allLabelsField.append(allLabels);
 objectsSection.append(objectSearch,legend,emptySearch,colors,issueSummary);
 panel.insertBefore(objectsSection,footer);
 const displayOptions=document.createElement('div');
 displayOptions.style.cssText='display:flex;gap:12px;align-items:center';
 const marksField=document.createElement('label'),allMarks=document.createElement('input');
 marksField.className=allLabelsField.className;
 marksField.textContent='标注';marksField.title='显示所有标注轮廓';
 allMarks.type='checkbox';allMarks.setAttribute('aria-label','显示所有标注轮廓');
 marksField.append(allMarks);displayOptions.append(marksField,allLabelsField);
 function visibleMarks(){return allMarks.checked?state:{...state,items:state.items.filter(item=>item.color===color||pickedColor(item.color))}}
 allMarks.onchange=()=>{hovered=null;drawOverlay();saveUi()};
 allLabels.onchange=()=>{drawOverlay();saveUi()};

 function showReviewIssues(){const record=(layerId?owner?.nodes?.find(n=>n.id===layerId):owner)?._autoAnnotationIssues,items=record?.sourceHash===loadedHash&&record.width===state?.width&&record.height===state?.height&&Array.isArray(record.items)?record.items:[];issueSummary.hidden=!items.length;issueSummary.textContent=items.length?items.length+' 项待补标 · '+items.slice(0,3).map(item=>item.name||'未命名对象').join('、'):'';}
 footer.append(at('[data-clear]'));footer.classList.add('annotation-edit-actions');footer.setAttribute('aria-label','标注编辑操作');panel.insertBefore(footer,q('.annotation-resource-summary'));at('[data-undo]').title='撤销上一步操作（Ctrl+Z），删除和清除也可以撤销';at('[data-delete]').title='先选中标注线，再删除（Delete）';
 at('[data-add-color]').classList.add('primary');at('[data-add-color]').textContent='＋ 新增标注';at('[data-undo]').textContent='撤销';at('[data-use-selection]').textContent='使用选区';
 const renameField=(selector,text)=>{const node=field(selector);if(node?.firstChild?.nodeType===3)node.firstChild.textContent=text};
 renameField('[aria-label=标注对象名称]','名称');renameField('[aria-label=标注图层类型]','类型');renameField('[aria-label=标注用途]','图中内容');at('[aria-label=标注用途] option[value=keep]').textContent='保留图中内容';at('[aria-label=标注用途] option[value=remove]').textContent='移除图中内容';renameField('[aria-label=允许向外补全]','');
 if(at('.annotation-expand').lastChild)at('.annotation-expand').lastChild.textContent='自动补全';at('.annotation-expand').title='补全遮挡和出画部分，保持主体比例';
 at('[aria-label=标注对象名称]').placeholder='对象名称';at('[aria-label=标注图层类型] option[value=auto]').textContent='AI识别';
 at('[aria-label=标注样式要求]').placeholder='样式、分组等要求';at('[aria-label=保留要求]').placeholder='需要保留的内容';

 autoButton.onclick=async()=>{if(autoButton.disabled)return;openingAuto=true;syncAutoButton();try{if(panel.hidden)await open();openingAuto=false;syncAutoButton();if(!panel.hidden)await q('[data-auto-annotate]').onclick();}catch(e){status(e.message)}finally{openingAuto=false;syncAutoButton()}};
 const directImage=document.createElement('button');directImage.type='button';directImage.dataset.directMarkedImage='';directImage.className='primary';
 const matchingButton=document.createElement('button');matchingButton.type='button';matchingButton.dataset.matchingMarked='';matchingButton.textContent='提取全部同款';
 const placePicker=document.createElement('span');placePicker.className='annotation-positions';placePicker.hidden=true;placePicker.setAttribute('role','group');placePicker.setAttribute('aria-label','同款位置');
 const previousPlace=document.createElement('button'),nextPlace=document.createElement('button'),placeCount=document.createElement('span');
 previousPlace.type=nextPlace.type='button';previousPlace.textContent='‹';nextPlace.textContent='›';
 previousPlace.setAttribute('aria-label','上一处同款');nextPlace.setAttribute('aria-label','下一处同款');
 placePicker.append(previousPlace,placeCount,nextPlace);
 const actions=document.createElement('div');actions.className='annotation-direct-actions';actions.append(directImage,placePicker,matchingButton);
 const dock=document.createElement('div');
 dock.className='mark-tool-dock';dock.setAttribute('role','toolbar');dock.setAttribute('aria-label','原画标注操作');
 dock.append(at('.original-mark-tools'),at('.original-auto-actions'));
 const heading=panel.querySelector('header');
 const options=document.createElement('div');options.className='mark-inline-options';
 heading.append(at('[data-clear]'));compatibility.append(footer);heading.after(displayOptions,objectsSection,options,actions,dock);
 const clearButton=q('[data-clear]'),clearPrompt=document.createElement('div');
 clearPrompt.id='annotation-clear-confirm';clearPrompt.hidden=true;clearPrompt.setAttribute('role','group');clearPrompt.setAttribute('aria-labelledby','annotation-clear-question');
 clearPrompt.innerHTML='<span id="annotation-clear-question">清空全部标注？</span><button type="button" data-cancel-clear>取消</button><button type="button" data-confirm-clear>确认清空</button>';
 heading.after(clearPrompt);clearButton.setAttribute('aria-controls',clearPrompt.id);clearButton.setAttribute('aria-expanded','false');
 let clearState=null;
 function dismissClear(restoreFocus=false){
  clearState=null;clearPrompt.hidden=true;clearButton.setAttribute('aria-expanded','false');
  if(restoreFocus)clearButton.focus({preventScroll:true});
 }
 clearButton.onclick=()=>{
  if(committing||studio.isBusy()||!sameOwner()||!state?.items.length)return;
  clearState=state;clearPrompt.hidden=false;clearButton.setAttribute('aria-expanded','true');
  q('[data-cancel-clear]').focus({preventScroll:true});
 };
 q('[data-cancel-clear]').onclick=()=>dismissClear(true);
 q('[data-confirm-clear]').onclick=()=>{
  const valid=clearState===state&&sameOwner()&&!panel.hidden&&!committing&&!studio.isBusy()&&state?.items.length;
  dismissClear(true);if(!valid)return;
  chosen=null;hovered=null;draft=null;gesture=null;attempt(empty(state,state.sourceHash),'清除全部原画标注');
 };
 clearPrompt.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismissClear(true)}});
 clearPrompt.addEventListener('focusout',e=>{if(!clearPrompt.contains(e.relatedTarget))dismissClear()});
 let extracting=false;
 let otherPicks=[];
 function picks(){return chosen?[...otherPicks,chosen]:[]}
 let rangeAnchor=null,markClipboard=null;
 function selectRows(row,event){
  const rows=[...legend.querySelectorAll('button[data-mark-color]')].filter(b=>!b.hidden);
  const anchor=rows.findIndex(b=>b.dataset.markColor===rangeAnchor),end=rows.indexOf(row);
  if(event.shiftKey&&anchor>=0){
   const range=rows.slice(Math.min(anchor,end),Math.max(anchor,end)+1);
   if(end<anchor)range.reverse();
   const selected=range.map(b=>({color:b.dataset.markColor,index:0,whole:true}));
   chosen=selected.pop();otherPicks=selected;color=chosen.color;
  }else{
   selectMark({color:row.dataset.markColor,index:0,whole:true},event.ctrlKey||event.metaKey);
   rangeAnchor=row.dataset.markColor;
  }
 }
 function copyMarks(){
  const selected=picks(),items=[];
  for(const item of state.items){
   const hits=selected.filter(p=>p.color===item.color);
   if(!hits.length)continue;
   const indices=item.strokes.map((_,i)=>i).filter(i=>hits.some(p=>p.whole||p.index===i));
   if(!indices.length)continue;
   const copy=clone(item);copy.strokes=indices.map(i=>copy.strokes[i]);
   if(copy.strokeWidths)copy.strokeWidths=indices.map(i=>copy.strokeWidths[i]);
   items.push(copy);
  }
  if(items.length){markClipboard={items,width:state.width,height:state.height};notice.textContent='已复制 '+items.length+' 项标注'}
 }
 async function pasteMarks(){
  const next=normalized(state),added=[];
  for(const item of markClipboard.items){
   if(next.items.length>=128)throw Error('粘贴后超过128个标注对象');
   const copy=clone(item);
   if(next.items.some(i=>i.color===copy.color))copy.color=nextUnusedColor(next);
   if(copy.reuseKey)copy.reuseKey='mark-'+copy.color.slice(1);
   const margin=next.allowExpand?markMargin(next.width,next.height):{x:0,y:0};
   copy.strokes=copy.strokes.map(st=>st.map(([x,y])=>{
    const px=x*next.width/markClipboard.width,py=y*next.height/markClipboard.height;
    if(px < -margin.x||px>next.width+margin.x||py < -margin.y||py>next.height+margin.y)throw Error('目标图层的可标注范围容不下所选笔迹');
    return [px,py];
   }));
   next.items.push(copy);next.order.push(...copy.strokes.map(()=>copy.color));
   added.push({color:copy.color,index:0,whole:true});
  }
  const strokes=next.items.flatMap(i=>i.strokes);
  if(strokes.length>256||strokes.reduce((sum,stroke)=>sum+stroke.length,0)>12000)throw Error('粘贴后超出标注容量，请减少选中项');
  await commit(next,'粘贴标注');chosen=added.pop();otherPicks=added;color=chosen.color;rangeAnchor=color;mode='select';colorUI();paint();
 }
 function selectMark(hit,extend=false){
  rangeAnchor=null;
  if(!hit&&extend)return;
  const previous=extend?picks():[];
  if(hit){
   const byPosition=state.items.find(i=>i.color===hit.color)?.reuseKey;
   const at=previous.findIndex(p=>p.color===hit.color&&(!byPosition||p.index===hit.index));
   if(at<0)previous.push(hit);else previous.splice(at,1);
  }
  chosen=previous.pop()||null;otherPicks=previous;
  if(chosen)color=chosen.color;
 }
 function pickedColor(c){return !!chosen&&(chosen.color===c||otherPicks.some(p=>p.color===c))}
 function distinctStrokeIndices(item){
  return (item?.strokes||[]).flatMap((stroke,i)=>stroke.some(([x,y])=>x!==stroke[0][0]||y!==stroke[0][1])?[i]:[]);
 }
 function actionContext(){
  const doc=studio.adapter.get();
  if(!doc||!owner||doc._projectId!==owner._projectId)return null;
  if(!panel.hidden)return sameOwner()&&state?{doc,marks:state}:null;
  const ids=[...studio.ids],node=scopeNode(doc,ids);
  if(layerId?(node?.id!==layerId):!!node)return null;
  const marks=marksFor(doc,ids);
  return source(doc,ids)===loadedSource&&marks?.sourceHash===loadedHash?{doc,marks}:null;
 }
 function currentAction(){
  const context=actionContext();if(!context||!chosen||mode!=='select')return null;
  const {doc,marks}=context,item=marks.items.find(i=>i.color===color&&i.strokes?.length);
  if(!item)return null;
  const indices=distinctStrokeIndices(item);
  const places=!!item.reuseKey&&indices.length>1;
  const canExtract=item.purpose!=='remove'&&indices.length>0;
  const matching=canExtract&&(places||!!(window.ShijieFreeAssistant?.matchingMarkedColors?.(doc,layerId?[layerId]:[],color)?.length>1));
  const selected=chosen?.color===color?indices.indexOf(chosen.index):-1;
  const index=selected<0?indices.length-1:selected;
  const disabled=extracting||!!autoRun||committing||!!draft||!!gesture||studio.isBusy()||!!window.ShijieFreeAssistant?.isBusy?.();
  const displayItem=analyzedDisplay(doc,marks,layerId).items.find(i=>i.color===color);
  const selection=picks().map(p=>({...p,number:colorNumber(p.color,marks)}));
  const eligible=selection.every(p=>marks.items.some(i=>i.color===p.color&&i.purpose!=='remove'&&distinctStrokeIndices(i).includes(p.index)));
  return {selection,projectId:doc._projectId,targetId:layerId||null,color,number:colorNumber(color,marks),label:displayItem.label||'',objectCount:marks.items.reduce((sum,i)=>{if(i.purpose==='remove')return sum;const n=distinctStrokeIndices(i).length;return sum+(i.reuseKey?n:Number(n>0))},0),canExtract:canExtract&&eligible,matching:matching&&selection.length===1,disabled,positions:places?indices.length:1,position:places?index+1:1,strokeIndex:indices[index]};
 }
 function stepPlace(delta){
  const context=actionContext(),action=currentAction();if(!context||!action||action.disabled)return;
  const item=context.marks.items.find(i=>i.color===color);
  const indices=distinctStrokeIndices(item);
  const index=indices[action.position-1+delta];if(index===undefined)return;
  otherPicks=[];chosen={color,index};mode='select';if(!panel.hidden){colorUI();paint()}else firstStageUI();
 }
 previousPlace.onclick=()=>stepPlace(-1);nextPlace.onclick=()=>stepPlace(1);
 async function focusCurrent(){
  const target=currentAction();if(!target)return false;
  if(panel.hidden)await open();
  if(panel.hidden||!sameOwner()||owner._projectId!==target.projectId||layerId!==target.targetId||!state.items.some(i=>i.color===target.color))return false;
  otherPicks=[];color=target.color;chosen={color,index:target.strokeIndex??0};mode='select';
  colorUI();paint();canvas.focus({preventScroll:true});return true;
 }
 async function extractCurrent(allMatching=false){
  const action=currentAction();if(!action?.canExtract||action.disabled||allMatching&&!action.matching)return;
  const doc=studio.adapter.get(),options=action.selection.length>1?{selection:action.selection}:allMatching?{allMatching:true}:action.positions>1?{strokeIndex:action.strokeIndex}:{};
  extracting=true;firstStageUI();
  try{await window.ShijieFreeAssistant.extractMarked(doc,action.targetId?[action.targetId]:[],action.color,options);if(!panel.hidden&&sameOwner()&&owner._projectId===action.projectId)close()}
  catch(e){if(panel.hidden)status(e.message);else notice.textContent=e.message}
  finally{extracting=false;firstStageUI()}
 }
 directImage.onclick=()=>extractCurrent(false);matchingButton.onclick=()=>extractCurrent(true);
 function syncExtractionControls(action){
  directImage.hidden=!action?.canExtract;matchingButton.hidden=!action?.matching;placePicker.hidden=!(action?.positions>1&&action.selection.length===1);
  directImage.disabled=matchingButton.disabled=!action||action.disabled;
  if(!action)return;
  directImage.textContent=action.selection.length>1?'提取所选（'+action.selection.length+'）':'提取所选';
  if(action.positions>1){
   placeCount.textContent=action.position+' / '+action.positions;
   previousPlace.disabled=action.disabled||action.position<=1;
   nextPlace.disabled=action.disabled||action.position>=action.positions;
  }
 }
 function firstStageUI(){syncExtractionControls(currentAction());window.ShijieFreeAssistant?.refreshTarget?.()}
 function mountExtractionControls(container){
  if(!container)return;
  if(directImage.parentElement!==container)container.append(directImage,placePicker,matchingButton);
  syncExtractionControls(currentAction());
 }
 const badgeLayer=document.createElement('div');badgeLayer.id='original-annotation-badges';badgeLayer.setAttribute('aria-hidden','true');badgeLayer.hidden=true;document.body.append(badgeLayer);let badgeFrame=0,badgeStamp='';
 const workspaceHeader=document.querySelector('.app-header'),splitWorkspace=document.querySelector('.workspace');
 const splitSurfaceVisible=()=>!workspaceHeader?.classList.contains?.('workflow-active')&&!document.body.classList.contains?.('interaction-mode');
 function renderBadges(){if(!splitSurfaceVisible()||panel.hidden||!state){badgeLayer.hidden=true;return}const r=canvas.getBoundingClientRect(),v=viewport.getBoundingClientRect(),m=state.allowExpand!==false?markMargin(state.width,state.height):{x:0,y:0},sx=r.width/canvas.width,sy=r.height/canvas.height;
  const displayState=analyzedDisplay(owner,{...state,items:visibleMarks().items.map(i=>i.color===color?{...i,label:label.value}:i)},layerId||null);
  const badges=strokeBadges(displayState,{left:r.left+m.x*sx,top:r.top+m.y*sy,width:state.width*sx,height:state.height*sy},{left:Math.max(0,v.left),top:Math.max(0,v.top),right:Math.min(window.innerWidth,v.right),bottom:Math.min(window.innerHeight,v.bottom)},null,draft?shapeStroke(mode,draft):null,color,allLabels.checked?null:{color,index:chosen?.color===color?chosen.index:-1,selection:otherPicks}),stamp=JSON.stringify(badges);
  badgeLayer.hidden=false;if(stamp===badgeStamp)return;badgeStamp=stamp;badgeLayer.replaceChildren();for(const b of badges){const badge=document.createElement('span');badge.className='original-stroke-number';badge.textContent=b.text+' '+b.kind+(b.name?' '+b.name:'');badge.setAttribute('aria-label',badge.textContent);Object.assign(badge.style,{left:b.x+'px',top:b.y+'px',width:b.width+'px',borderColor:b.color});badgeLayer.append(badge)}
 }
 function trackBadges(){badgeFrame=0;if(!splitSurfaceVisible()||panel.hidden)return;renderBadges();badgeFrame=requestAnimationFrame(trackBadges)}
 let color=palette[0][0],strokeWeights={},panDrag=null,state=null,owner=null,loadedSource='',loadedHash='',mode='select',draft=null,gesture=null,chosen=null,committing=false,opening=0,previousView='design',space=false,layerId=null,nativeImage=null,hovered=null;
 let pendingScope;
 const sameOwner=()=>studio.adapter.get()===owner&&pendingScope===undefined;
 const penName=c=>palette.find(p=>p[0]===c)?.[1]||'自选颜色';
 let floatingPosition=null,drag=null;
 function positionPanel(){
  if(!splitSurfaceVisible()||panel.hidden)return;
  const r=viewport.getBoundingClientRect(),pad=8;
  const toolsBottom=document.querySelector('.split-canvas-tools')?.getBoundingClientRect().bottom||0;
  const left=Math.max(pad,r.left+pad),top=Math.max(pad,r.top+pad,toolsBottom+pad);
  const right=Math.min(innerWidth,r.right)-pad,bottom=Math.min(innerHeight,r.bottom)-pad;
  dock.style.maxWidth=Math.max(0,right-left)+'px';
  const primary=viewport.parentElement?.querySelector('.split-workflow')?.getBoundingClientRect();
  const beside=primary?.width>0&&primary.right+6+dock.offsetWidth<=right;
  const dockLeft=beside?primary.right+6:left;
  dock.style.left=dockLeft+'px';
  dock.style.top=(beside?primary.top:top)+'px';
  panel.style.width=Math.max(160,Math.min(278,right-left))+'px';
  const x=Math.max(left,Math.min(right-panel.offsetWidth,floatingPosition?.x??right-panel.offsetWidth));
  const panelTop=x<dockLeft+dock.offsetWidth+pad?Math.max(top,dock.getBoundingClientRect().bottom+pad):top;
  panel.style.maxHeight=Math.max(96,bottom-panelTop)+'px';
  panel.style.left=x+'px';
  panel.style.top=Math.max(panelTop,Math.min(bottom-panel.offsetHeight,floatingPosition?.y??panelTop))+'px';
 }
 const grip=q('header');
 grip.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.target.closest('button,input,label'))return;
  const r=panel.getBoundingClientRect();
  drag={id:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top};
  grip.setPointerCapture(e.pointerId);e.preventDefault();
 });
 grip.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  floatingPosition={x:e.clientX-drag.dx,y:e.clientY-drag.dy};positionPanel();
 });
 grip.addEventListener('lostpointercapture',()=>{drag=null});
 const boundsObserver=new ResizeObserver(positionPanel);
 boundsObserver.observe(viewport);boundsObserver.observe(panel);boundsObserver.observe(dock);
 window.addEventListener('resize',positionPanel);

 function attach(){if(!panel.hidden&&canvas.parentElement!==board)board.append(canvas);if(state){const m=state.allowExpand!==false?markMargin(state.width,state.height):{x:0,y:0},cw=state.width+2*m.x,ch=state.height+2*m.y;if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}const n=layerId&&owner?.nodes.find(n=>n.id===layerId),base=n||{x:0,y:0,width:owner.width,height:owner.height},sx=base.width/state.width,sy=base.height/state.height;Object.assign(canvas.style,{left:(base.x-m.x*sx)/owner.width*100+'%',top:(base.y-m.y*sy)/owner.height*100+'%',width:cw*sx/owner.width*100+'%',height:ch*sy/owner.height*100+'%',right:'auto',bottom:'auto'})}positionPanel()}
 new ResizeObserver(positionPanel).observe(viewport);window.addEventListener('resize',positionPanel);window.addEventListener('shijie-assistant-layout',positionPanel);document.addEventListener('scroll',positionPanel,true);
 new MutationObserver(attach).observe(board,{childList:true});
 function colorUI(){window.ShijieFreeAssistant?.refreshTarget?.();showReviewIssues();canvas.dataset.markTool=mode;q('[aria-label=同款多处复用]').checked=!!state?.items.find(i=>i.color===color)?.reuseKey;syncExtraColors();layerType.value=state?.items.find(i=>i.color===color)?.layerType||'auto';if(document.activeElement!==planNote)planNote.value=state?.items.find(i=>i.color===color)?.planNote||'';q('[aria-label=允许向外补全]').checked=state?.allowExpand!==false;purpose.value=state?.items.find(i=>i.color===color)?.purpose||'keep';if(document.activeElement!==preserve)preserve.value=state?.preserve||'';label.value=state?.items.find(i=>i.color===color)?.label||'';q('[type=color]').value=color;for(const b of q('.original-mark-colors').children)b.setAttribute('aria-pressed',String(b.dataset.color===color));for(const b of q('.original-mark-tools').children)b.setAttribute('aria-pressed',String(b.dataset.tool===mode))}
 function activeHover(){return !draft&&!gesture&&!space&&mode!=='pan'&&!committing&&!studio.isBusy()&&hovered&&state?.items.find(i=>i.color===hovered.color)?.strokes[hovered.index]?hovered:null;}
 function setHover(next){if(hovered?.color===next?.color&&hovered?.index===next?.index)return;hovered=next;if(!panel.hidden&&state)drawOverlay();}
 function drawOverlay(){if(!splitSurfaceVisible()||!state||panel.hidden)return;attach();renderBadges();if(!badgeFrame)badgeFrame=requestAnimationFrame(trackBadges);ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);const margin=state.allowExpand!==false?markMargin(state.width,state.height):{x:0,y:0};ctx.translate(margin.x,margin.y);if(layerId&&nativeImage)ctx.drawImage(nativeImage,0,0,state.width,state.height);const screenPixel=canvas.width/Math.max(1,canvas.getBoundingClientRect().width);
  const draw=(stroke,ink,width,inactive=false)=>{
   const lineWidth=inactive?1.5:Math.max(2,strokeWeight(width));
   ctx.lineJoin=ctx.lineCap='round';
   ctx.beginPath();stroke.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
   ctx.globalAlpha=inactive?.75:.95;ctx.strokeStyle='#10121a';ctx.lineWidth=(lineWidth+2)*screenPixel;ctx.stroke();
   ctx.globalAlpha=inactive?.9:1;ctx.strokeStyle=ink;ctx.lineWidth=lineWidth*screenPixel;ctx.stroke();
  };
  const hover=activeHover();
  const visibleItems=visibleMarks().items;for(const foreground of [false,true]){
   for(const item of visibleItems){
    const focused=pickedColor(item.color)||item.color===hover?.color;
    if(focused!==foreground)continue;
    item.strokes.forEach((stroke,i)=>draw(stroke,item.color,item.strokeWidths?.[i]??currentStrokeWeight(strokeWeights,item.color,layerId),!focused));
   }
  }
  ctx.globalAlpha=1;
  for(const pick of otherPicks){
   const stroke=state.items.find(i=>i.color===pick.color)?.strokes[pick.index];if(!stroke)continue;
   const b=strokeBounds(stroke);ctx.strokeStyle='white';ctx.lineWidth=screenPixel;
   ctx.setLineDash([5*screenPixel,3*screenPixel]);ctx.strokeRect(b.x,b.y,b.width,b.height);ctx.setLineDash([]);
  }
  if(draft)draw(shapeStroke(mode,draft),color,defaultStrokeWidth);
  if(chosen&&!chosen.whole&&!state.items.find(i=>i.color===chosen.color)?.strokes[chosen.index])chosen=null;const selected=chosen&&state.items.find(i=>i.color===chosen.color)?.strokes[chosen.index];if(selected){const b=strokeBounds(selected),size=9/studio.adapter.scale();ctx.strokeStyle='#ffffff';ctx.lineWidth=1/studio.adapter.scale();ctx.setLineDash([5/studio.adapter.scale(),3/studio.adapter.scale()]);ctx.strokeRect(b.x,b.y,b.width,b.height);ctx.setLineDash([]);ctx.fillStyle='#ffffff';ctx.fillRect(b.x+b.width-size/2,b.y+b.height-size/2,size,size)}
 }
 function defaultMark(){return {color:palette[0][0],label:'',purpose:'keep',strokes:[]}}
 function paint(){if(clearState&&(clearState!==state||committing||studio.isBusy()||!sameOwner()))dismissClear();syncAutoButton();if(!state||panel.hidden)return;if(!gesture&&!draft)firstStageUI();const stats=annotationStats(analyzedDisplay(owner,state,layerId||null));q('[aria-label=标注分类统计]').textContent=stats.resources+' 个对象 · 图片 '+stats.image+' · 矢量 '+stats.vector+' · 文字 '+stats.text+(stats.auto?' · 待识别 '+stats.auto:'');drawOverlay();

  const rows=analyzedDisplay(owner,state,layerId||null).items;const displayed=rows.length||state.dismissedDefaultMark?rows:[defaultMark()];
  q('header strong').textContent=layerId?'图层 · '+(owner.nodes.find(n=>n.id===layerId)?.name||'')+'（'+displayed.length+' 项标注）':'原图 · 标注层';
  if(legend.querySelector('.annotation-inline-name:focus'))return;
  q('.original-mark-legend').replaceChildren();for(const item of displayed){const b=document.createElement('button');b.type='button';b.style.borderLeft='5px solid '+item.color;const swatch=document.createElement('span');swatch.className='annotation-object-swatch';swatch.style.order='-1';swatch.style.background=item.color;swatch.style.color=colorInk(item.color);swatch.textContent=String(colorNumber(item.color,state)).padStart(2,'0');b.textContent=(item.label||penName(item.color)+'标注')+(item.purpose==='remove'?' · 移除内容':'')+(item.reuseKey?' ×'+item.strokes.length:'');const title=document.createElement('span');title.className='annotation-object-title';title.textContent=b.textContent;const type=document.createElement('span');type.className='annotation-object-type';type.textContent=({image:'图片',text:'文字',vector:'矢量',auto:'待确认'})[item.layerType]||'待确认';if(!item.strokes.length)type.textContent='待绘制';b.replaceChildren(swatch,title,type);b.dataset.markColor=item.color;b.setAttribute('aria-pressed',String(pickedColor(item.color)));b.title='Shift 连选，Ctrl 加选，Ctrl+C 复制，Ctrl+V 粘贴，双击改名';b.onclick=e=>{selectRows(b,e);if(item.strokes.length)mode='select';else if(mode!=='rect')mode='pen';colorUI();drawOverlay();firstStageUI();for(const row of q('.original-mark-legend').children)row.setAttribute('aria-pressed',String(pickedColor(row.dataset.markColor)));q('[data-clear-current]').textContent='清除 '+String(colorNumber(color,state)).padStart(2,'0');q('[data-delete]').disabled=committing||studio.isBusy()};b.ondblclick=()=>editObjectName(item,b);q('.original-mark-legend').append(b)}filterLegend();q('[data-add-color]').disabled=!!autoRun||committing||studio.isBusy()||!!draft||!!gesture||state.items.length>=128;q('[data-undo]').disabled=!!document.getElementById('undo')?.disabled||committing||studio.isBusy();q('[data-delete]').disabled=!chosen||committing||studio.isBusy();q('[data-delete]').textContent='删除选中';q('[data-delete]').title='删除选中的标注线（Delete）';q('[data-clear-current]').disabled=!state.items.some(i=>i.color===color&&i.strokes.length)||committing||studio.isBusy();q('[data-clear-current]').textContent='清除 '+String(colorNumber(color,state)).padStart(2,'0');q('[data-clear]').disabled=!state.items.length||committing||studio.isBusy();q('[data-auto-annotate]').disabled=!!autoRun||committing||studio.isBusy();
 }
 async function commit(next,text,review){if(committing||!sameOwner()||studio.isBusy())throw Error('工程或任务状态已改变');const current=owner;committing=true;try{await studio.adapter.commit(()=>{if(studio.adapter.get()!==current)throw Error('工程已切换');const target=layerId?current.nodes.find(n=>n.id===layerId):current;target._sourceAnnotations=clone(next);if(review?.items.length)target._autoAnnotationIssues=clone(review);else if(review&&target._autoAnnotationIssues?.sourceHash===review.sourceHash)delete target._autoAnnotationIssues},text);owner=studio.adapter.get();state=clone(next);notice.textContent=''}finally{committing=false;studio.sync(false);colorUI();showReviewIssues();paint()}}
 function attempt(next,text){otherPicks=[];if(autoRun)stopAuto();commit(next,text).catch(e=>notice.textContent=e.message)}

 let autoRun=null;
 api.activeAnnotationStartedAt=doc=>autoRun&&!autoRun.cancelled&&doc?._projectId===autoRun.projectId?autoRun.startedAt:null;
 function autoContext(){return {owner:studio.adapter.get(),state,source:source(studio.adapter.get(),layerId?[layerId]:[]),sourceHash:loadedHash,layerId,open:!panel.hidden&&!draft&&!gesture&&!committing}}
 function stopAuto(){if(autoRun?.stopRequested)return;if(autoRun){autoRun.cancelled=true;if(autoRun.receipt)window.ShijieSplitReload?.finish(autoRun.receipt);const elapsed=autoRun.timing?.finish('已停止，已有标注保留',studio.adapter.get()?._projectId===autoRun.projectId);window.ShijieFreeAssistant?.recordTiming?.(autoRun.owner,{id:autoRun.timingId,kind:'annotations',startedAt:autoRun.startedAt,endedAt:Date.now(),totalMs:elapsed||0,status:'cancelled'})}window.ShijieFreeAssistant?.finishProgress?.('annotations','已停止，已有标注保留');autoRun=null;window.syncSplitTiming?.();syncAutoButton();firstStageUI();q('[data-auto-stop]').hidden=true;q('[data-auto-annotate]').disabled=committing||studio.isBusy();}
 label.oninput=preserve.oninput=planNote.oninput=()=>{if(autoRun){stopAuto();notice.textContent='检测到标注编辑，本次自动标注结果将不再应用。'}};
 const stopEditedAnalysis=label.oninput;label.oninput=()=>{stopEditedAnalysis();renderBadges()};
 q('[data-auto-stop]').onclick=async()=>{
  const run=autoRun,stop=q('[data-auto-stop]');
  if(!run||run.stopRequested)return;
  if(run.receipt&&window.ShijieSmartSplit?.cancelReloadTask){
   run.stopAttempted=true;run.stopRequested=true;stop.disabled=true;notice.textContent='正在停止原标注任务…';
   try{await ShijieSmartSplit.cancelReloadTask(run.receipt)}
   catch(error){notice.textContent='原标注任务的停止请求未确认，可以再次点击停止。'+(error?.message||'');return}
   finally{run.stopRequested=false;stop.disabled=false}
  }
  if(autoRun===run){stopAuto();notice.textContent='已停止自动标注；原有笔迹保持不变。'}
 };
 q('[data-auto-annotate]').onclick=()=>{
  const pending=window.ShijieSplitReload?.current();
  return runAuto(pending?.kind==='annotations'&&pending.projectId===owner?._projectId?pending:null);
 };
 async function runAuto(receipt){
  if(autoRun||committing||draft||gesture||!sameOwner()||studio.isBusy()||!state)return;if(!receipt&&window.ShijieFreeAssistant?.canStart&&!await ShijieFreeAssistant.canStart(owner))return;if(autoRun||!sameOwner())return;
  if(source(owner,layerId?[layerId]:[])!==loadedSource){notice.textContent='图片已改变，请重新打开原画标注。';return}
  if(state.items.length>=128||state.order.length>=256){notice.textContent='标注容量已满，请先移除部分标注；不会覆盖已有笔迹。';return}
  if(!window.ShijieSmartSplit?.assistant){notice.textContent='自动标注暂不可用，请稍后重试。';return}
  const run={receipt,timingId:receipt?.details?.timingId||crypto.randomUUID(),startedAt:receipt?.details?.startedAt||receipt?.startedAt||Date.now(),owner,projectId:owner._projectId,source:loadedSource,sourceHash:loadedHash,layerId,width:state.width,height:state.height,signature:JSON.stringify(state),cancelled:false};autoRun=run;window.ShijieFreeAssistant?.recordTiming?.(owner,{id:run.timingId,kind:'annotations',startedAt:run.startedAt,totalMs:0,status:'running'});run.timing=createAutoTiming({started:run.startedAt,write:message=>{if(autoRun===run&&studio.adapter.get()?._projectId===run.projectId){status(message);window.syncSplitTiming?.();window.ShijieFreeAssistant?.reportProgress?.({owner:run.owner,source:'annotations',phase:'annotations',message,running:true});}}});syncAutoButton();
  q('[data-auto-annotate]').disabled=true;q('[data-auto-stop]').hidden=false;notice.textContent='正在识别可编辑对象…';
  let keepReceipt=false;
  try{
   const reload=window.ShijieSplitReload;
   if(reload){
    const signatureHash=await annotationHash(run.signature);
    if(autoRun!==run||!autoBindingMatches(run,autoContext()))return;
    if(receipt){
     const details=receipt.details||{};
     if(details.layerId!==layerId||details.sourceHash!==run.sourceHash||details.signatureHash!==signatureHash||details.width!==run.width||details.height!==run.height)throw Error('标注目标或笔迹已改变，未接收原任务结果');
     if(!receipt.jobId)throw Error('未收到原任务编号，无法查询进度，本次没有重新提交');
     receipt.resuming=true;
     run.timing.progress(receipt.message||'正在接回原标注任务…');
    }else{
     run.receipt=await reload.begin(owner,'annotations',{layerId,sourceHash:run.sourceHash,signatureHash,width:run.width,height:run.height,timingId:run.timingId,startedAt:run.startedAt});
     if(autoRun!==run||!autoBindingMatches(run,autoContext()))return;
    }
   }
   const provider=document.querySelector('[aria-label="助手模型来源"]')?.value,model=document.querySelector('[aria-label="助手模型"]')?.value||'';
   const result=await ShijieSmartSplit.assistant(autoAnnotationRequest(run.source,state,{provider,model}),(value,message)=>{
    if(autoRun!==run||run.cancelled||run.stopAttempted)return;
    if(run.receipt)reload.progress(run.receipt,value,message);
    run.timing.progress(message);
   },false,{reloadTask:run.receipt});
   if(run.stopAttempted)return;
   if(autoRun!==run||!autoBindingMatches(run,autoContext())){if(autoRun===run)notice.textContent='图片或标注已改变，本次结果未应用；可重新自动标注。';return}
   if(result?.action!=='discuss'||result.sourceHash!==run.sourceHash||result.width!==run.width||result.height!==run.height){notice.textContent='自动标注结果与当前图片不匹配，请重新尝试。';return}
   run.timing.progress('正在整理识别轮廓…');const merged=mergeAutoAnnotations(state,result.annotationObjects),review=reviewIssueRecord(result);
   if(!merged.added){if(review.items.length){await commit(state,'记录自动标注待补项',review);notice.textContent=result.reply||'本次对象均待补标，原有笔迹保留。';return}notice.textContent=merged.capacity?'标注容量不足，未覆盖任何已有笔迹；请先移除部分标注。':'本次没有识别到有效轮廓，请手动标注或重试。';return}
   await commit(merged.state,'自动标注',review);
   notice.textContent='已新增'+merged.added+'处标注。'+(merged.capacity?'部分对象因容量不足未加入。':'')+(result.annotationObjects?.length>=128?'已达到本次数量上限，可能仍有遗漏。':'')+(result.annotationReviewWarnings?.length?'部分对象复核未通过，已保留已有定位；请核对范围、名称和分类。':'')+(review.items.length?'另有'+review.items.length+'项待补标：'+review.items.slice(0,4).map(i=>i.name).join('、')+'。':'')+'刷新前请点击「保存工程」。';
  }catch(error){
   keepReceipt=!!run.receipt&&(error?.reloadPending||error?.deliveryPending);
   if(autoRun===run&&!run.cancelled&&!run.stopAttempted&&!panel.hidden)notice.textContent=keepReceipt?'原标注任务连接中断，点击「自动标注」可重新查询原任务。':'自动标注未完成：'+(error?.message||'服务器未返回有效结果')+'；原图和原有笔迹保持不变。';
  }
  finally{if(run.stopAttempted)return;if(run.receipt&&!keepReceipt)window.ShijieSplitReload?.finish(run.receipt);const current=autoRun===run;const elapsed=run.timing.finish(notice.textContent,current&&studio.adapter.get()?._projectId===run.projectId);if(current&&!keepReceipt)window.ShijieFreeAssistant?.recordTiming?.(run.owner,{id:run.timingId,kind:'annotations',startedAt:run.startedAt,endedAt:Date.now(),totalMs:elapsed||0,status:/未完成|未识别|没有识别|失败/.test(notice.textContent)?'failed':'completed'});if(current){window.ShijieFreeAssistant?.finishProgress?.('annotations',notice.textContent);autoRun=null;window.syncSplitTiming?.();q('[data-auto-stop]').hidden=true;paint()}}

 };

 for(const [id,name,title] of [['select','选择','选择/调整'],['pen','画笔','画笔'],['rect','矩形','矩形框选']]){const b=document.createElement('button');b.type='button';b.dataset.tool=id;b.setAttribute('aria-label',name);b.title=title;
  const glyph={select:'<path d="m5 3.7 13.7 8.8-6.7 1.3-3.1 6.4z"/>',pen:'<path d="m13.2 6.5 4.3 4.3M5 19l4.4-1 10-10a2.9 2.9 0 0 0-4.1-4.1l-10 10z"/>',rect:'<rect x="3.5" y="5" width="17" height="14" rx="3"/>'};
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+glyph[id]+'</svg>';b.onclick=()=>{otherPicks=[];mode=id;draft=null;gesture=null;canvas.classList.remove('is-pan');colorUI();paint()};q('.original-mark-tools').append(b)}
 q('[data-add-color]').onclick=()=>{
  if(autoRun||committing||draft||gesture||!sameOwner()||studio.isBusy())return;
  try{const next=clone(state);if(!next.items.length&&!next.dismissedDefaultMark)next.items.push(defaultMark());color=nextUnusedColor(next);next.items.push({...defaultMark(),color});otherPicks=[];chosen=null;hovered=null;mode='pen';canvas.classList.remove('is-pan');attempt(next,'新增标注');notice.textContent='已选择新颜色 '+String(colorNumber(color,state)).padStart(2,'0')+'，直接圈出新对象；原有标注保持不变。'}catch(e){notice.textContent=e.message}
 };
 function editObjectName(item,row){
  if(committing||autoRun||studio.isBusy()||!sameOwner())return;
  const title=row.querySelector('.annotation-object-title'),shown=title.textContent;
  const line=document.createElement('div');line.className='annotation-edit-row';line.style.borderLeft=row.style.borderLeft;
  const editor=document.createElement('input');editor.type='text';editor.maxLength=100;editor.className='annotation-inline-name';editor.setAttribute('aria-label','修改标注名称');editor.value=shown;
  line.append(row.firstElementChild.cloneNode(true),editor,row.lastElementChild.cloneNode(true));row.replaceWith(line);
  let finished=false;
  const finish=cancel=>{if(finished)return;finished=true;const value=editor.value.trim();line.replaceWith(row);if(cancel||value===shown)return;if(!sameOwner()||committing||studio.isBusy()){notice.textContent='工程或任务已改变，名称未修改';return}const next=clone(state);let target=next.items.find(i=>i.color===item.color);if(!target){target=clone(item);next.items.push(target)}target.label=value;attempt(next,'重命名标注对象')};
  editor.oninput=()=>{if(color===item.color){label.value=editor.value;renderBadges()}};
  editor.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();finish(false)}else if(e.key==='Escape'){e.preventDefault();label.value=item.label||'';finish(true);renderBadges()}};editor.onblur=()=>finish(false);editor.focus();editor.select();
 }
 function chooseColor(nextColor){
  if(committing||gesture||draft)return;otherPicks=[];if(chosen&&mode==='select'&&chosen.color!==nextColor){try{const result=recolorStroke(state,chosen,nextColor);chosen=result.selected;color=nextColor;attempt(result.state,'更改标注颜色')}catch(e){notice.textContent=e.message}return}color=nextColor;chosen=null;colorUI();paint();
 }
 function syncExtraColors(){const container=q('.original-mark-colors');for(const b of [...container.children])if(b.dataset.extra==='1'&&!state?.items.some(i=>i.color===b.dataset.color)&&b.dataset.color!==color)b.remove();for(const item of state?.items||[]){if([...container.children].some(b=>b.dataset.color===item.color))continue;const b=document.createElement('button');b.type='button';b.dataset.color=item.color;b.dataset.extra='1';b.style.setProperty('--pen-color',item.color);b.style.setProperty('color',colorInk(item.color),'important');b.textContent=String(colorNumber(item.color,state)).padStart(2,'0');b.setAttribute('aria-label',b.textContent+' · '+(item.label||'自选颜色'));b.title=b.getAttribute('aria-label');b.onclick=()=>chooseColor(item.color);container.append(b)}}
 for(const [c,name] of palette){const b=document.createElement('button');b.type='button';b.dataset.color=c;b.style.setProperty('--pen-color',c);b.style.setProperty('color',colorInk(c),'important');b.setAttribute('aria-label',name+'笔');b.textContent=String(colorNumber(c,state)).padStart(2,'0');b.title=b.textContent+' · '+name+'笔';b.onclick=()=>chooseColor(c);q('.original-mark-colors').append(b)}
 q('[type=color]').onchange=e=>chooseColor(e.target.value);
 label.onchange=()=>{if(!state||!sameOwner())return;const next=clone(state);let item=next.items.find(i=>i.color===color);if(!item){if(next.items.length>=128){notice.textContent='最多128个标注对象';return}next.items.push(item={color,label:'',purpose:purpose.value,strokes:[]})}item.label=label.value.trim();attempt(next,'命名原画标注')};
 async function open(scopeIds){const nextMode=panel.hidden?'select':mode;objectSearch.value='';document.body.classList.remove('inspector-collapsed');window.dispatchEvent(new Event('shijie-inspector-open'));const doc=studio.adapter.get(),ids=scopeIds??[...studio.ids],node=scopeNode(doc,ids),src=source(doc,ids);if(!doc||!src)throw Error('请先打开图片');if(!panel.hidden&&sameOwner()&&src===loadedSource&&(node?.id||null)===layerId)return;const ticket=++opening,hash=await annotationHash(src),image=new Image();image.src=src;await image.decode();if(ticket!==opening||studio.adapter.get()!==doc)return;if(owner?._projectId!==doc._projectId)strokeWeights={};owner=doc;layerId=node?.id||null;nativeImage=image;loadedSource=src;loadedHash=hash;hashes.set(src,hash);const w=image.naturalWidth,h=image.naturalHeight,prior=(node||doc)._sourceAnnotations;state=restoreState(prior,hash,w,h);color=state.items.find(i=>i.strokes.length)?.color||palette[0][0];if(panel.hidden)previousView=view.value;document.getElementById('tab-edit')?.click();inspector.classList.add('original-mark-inspector');canvas.classList.remove('is-pan');if(typeof setTool==='function')setTool('select');view.value='source';view.dispatchEvent(new Event('change'));view.disabled=true;canvas.width=w;canvas.height=h;panel.hidden=false;document.body.classList.add('original-mark-active');document.body.classList.toggle('original-mark-layer',!!layerId);q('header strong').title=q('header strong').textContent=node?'图层 · '+node.name:'原图 · 标注层';button.setAttribute('aria-expanded','true');rangeAnchor=null;otherPicks=[];mode=nextMode;canvas.classList.toggle('is-pan',mode==='pan');chosen=null;hovered=null;notice.textContent=state.items.some(i=>i.strokes.length)?'':prior&&(prior.sourceHash!==hash||prior.width!==w||prior.height!==h)?'已有标注与当前原图不匹配，旧记录保留；请切回对应原图或重新标注。':'';attach();colorUI();paint();studio.overlay()}
 function close(){dismissClear();endMarkPan();hovered=null;stopAuto();cancelAnimationFrame(badgeFrame);badgeFrame=0;badgeStamp="";badgeLayer.hidden=true;badgeLayer.replaceChildren();opening++;draft=null;gesture=null;space=false;panel.hidden=true;canvas.remove();inspector.classList.remove('original-mark-inspector');document.body.classList.remove('original-mark-active','original-mark-layer');button.setAttribute('aria-expanded','false');view.disabled=false;if(studio.adapter.get()){view.value=previousView;view.dispatchEvent(new Event('change'))}studio.sync(false);window.ShijieFreeAssistant?.refreshTarget?.()}
 document.getElementById('tab-export')?.addEventListener('click',()=>{if(!panel.hidden)close()});
 for(const [tool,markMode] of [['select','select'],['hand','pan']]){
  const control=document.querySelector('.toolbar .tools [data-tool="'+tool+'"]');
  control?.addEventListener('click',()=>{if(panel.hidden)return;mode=markMode;draft=null;gesture=null;canvas.classList.toggle('is-pan',mode==='pan');colorUI();paint()});
 }
 button.onclick=()=>{
  const target=scopeNode(studio.adapter.get(),[...studio.ids])?.id||null;
  if(panel.hidden||target!==layerId)open().catch(e=>status(e.message));else close();
 };
 function outsideOriginal([x,y]){return x<0||y<0||x>state.width||y>state.height}
 function position(e){return point(canvas.getBoundingClientRect(),e.clientX,e.clientY,state.width,state.height,state.allowExpand!==false)}
 canvas.onpointerdown=e=>{setHover(null);if(e.button!==0||committing||studio.isBusy()||!sameOwner())return;if(space||mode==='pan')return;e.preventDefault();e.stopPropagation();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);const p=position(e);if(mode==='select'){const r=canvas.getBoundingClientRect(),m=state.allowExpand!==false?markMargin(state.width,state.height):{x:0,y:0},sx=r.width/(state.width+2*m.x),sy=r.height/(state.height+2*m.y);const hit=hoverStroke(visibleMarks(),p,sx,sy,10);if(!hit&&outsideOriginal(p))return;selectMark(hit,e.shiftKey);if(chosen&&!e.shiftKey){const item=state.items.find(i=>i.color===chosen.color),b=strokeBounds(item.strokes[chosen.index]);color=item.color;gesture={start:p,before:clone(state),box:b,resize:Math.hypot((p[0]-b.x-b.width)*sx,(p[1]-b.y-b.height)*sy)<10};}colorUI();paint()}else{draft=[p];paint()}};
 // The viewport also receives pointer starts outside the overlay's hit box.
 viewport.addEventListener('pointerdown',e=>{
  if(panel.hidden||!splitSurfaceVisible()||e.target===canvas||e.button!==0||space||!['rect','pen'].includes(mode)||!state?.allowExpand||gesture||draft||committing||studio.isBusy()||!sameOwner())return;
  if(e.target.closest('button,input,select,textarea,[role=button],#original-annotations,.document-actions,.view-tools,#canvas-comparison-root'))return;
  if(!outsideOriginal(position(e)))return;
  e.stopImmediatePropagation();canvas.onpointerdown(e);
 },true);
 function endMarkPan(){if(panDrag&&viewport.hasPointerCapture?.(panDrag.id))viewport.releasePointerCapture(panDrag.id);panDrag=null;viewport.classList.remove('panning')}
 viewport.addEventListener('pointerdown',e=>{if(panel.hidden||!sameOwner()||committing||studio.isBusy()||draft||gesture||!([0,1].includes(e.button))||!(mode==='pan'||space||e.button===1)||e.target.closest('#free-assistant,#original-annotations,#canvas-comparison-root'))return;e.preventDefault();e.stopImmediatePropagation();setHover(null);panDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);viewport.classList.add('panning')},true);
 viewport.addEventListener('pointermove',e=>{if(!panDrag||panDrag.id!==e.pointerId)return;e.preventDefault();e.stopPropagation();const p=panPosition(panDrag,{x:e.clientX,y:e.clientY});viewport.scrollLeft=p.left;viewport.scrollTop=p.top});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(event,e=>{if(panDrag&&panDrag.id===e.pointerId){endMarkPan();saveUi()}});
 window.addEventListener('blur',endMarkPan);
 canvas.onpointermove=e=>{if(!draft&&!gesture){if(panel.hidden||!state||e.pointerType==='touch'||e.buttons||space||mode==='pan'||committing||!sameOwner()){setHover(null);return}const r=canvas.getBoundingClientRect(),m=state.allowExpand!==false?markMargin(state.width,state.height):{x:0,y:0};setHover(hoverStroke(visibleMarks(),position(e),r.width/(state.width+2*m.x),r.height/(state.height+2*m.y)));return;}e.preventDefault();e.stopPropagation();const p=position(e);if(gesture){const g=gesture,dx=p[0]-g.start[0],dy=p[1]-g.start[1],b=g.box,m=state.allowExpand!==false?markMargin(state.width,state.height):{x:0,y:0};state=clone(g.before);const to=g.resize?{...b,width:Math.max(1,Math.min(state.width+m.x-b.x,b.width+dx)),height:Math.max(1,Math.min(state.height+m.y-b.y,b.height+dy))}:{...b,x:Math.max(-m.x,Math.min(state.width+m.x-b.width,b.x+dx)),y:Math.max(-m.y,Math.min(state.height+m.y-b.height,b.y+dy))};const item=state.items.find(i=>i.color===chosen.color);item.strokes[chosen.index]=transformStroke(item.strokes[chosen.index],b,to,state.width,state.height,state.allowExpand!==false);paint();return}if(mode==='rect')draft=[draft[0],p];else if(draft.length<4000)draft.push(p);paint()};
 canvas.onpointerup=e=>{if(!draft&&!gesture)return;e.preventDefault();e.stopPropagation();if(gesture){const before=gesture.before;gesture=null;if(gestureChanged(before,state))attempt(state,'调整原画标注');else paint();return}const pts=draft;draft=null;if(pts.length<2||Math.hypot(pts.at(-1)[0]-pts[0][0],pts.at(-1)[1]-pts[0][1])<.5&&pts.length<3){const r=canvas.getBoundingClientRect(),m=state.allowExpand!==false?markMargin(state.width,state.height):{x:0,y:0};const hit=hoverStroke(visibleMarks(),pts[0],r.width/(state.width+2*m.x),r.height/(state.height+2*m.y),10);if(!hit&&outsideOriginal(pts[0])){paint();return}chosen=hit;if(chosen){color=chosen.color;mode='select';colorUI()}paint();return}try{
   const next=addStroke(state,color,label.value,shapeStroke(mode,pts),purpose.value,{layerType:layerType.value,planNote:planNote.value,strokeWidth:defaultStrokeWidth,previousStrokeWidth:currentStrokeWeight(strokeWeights,color,layerId)});
   const pick={color,index:next.items.find(i=>i.color===color).strokes.length-1};
   commit(next,'绘制原画标注').then(()=>{if(panel.hidden||!sameOwner())return;selectMark(pick);colorUI();paint()}).catch(error=>{notice.textContent=error.message;paint()});
  }catch(error){notice.textContent=error.message;paint()}};
 canvas.onpointerleave=()=>setHover(null);viewport.addEventListener('scroll',()=>setHover(null),{passive:true});viewport.addEventListener('wheel',()=>setHover(null),{passive:true});window.addEventListener('resize',()=>setHover(null));
 canvas.onpointercancel=()=>{hovered=null;if(gesture)state=gesture.before;draft=null;gesture=null;paint()};
 // Annotation mode owns edit shortcuts even after toolbar clicks or legend rerenders move focus.
 window.addEventListener('keydown',e=>{
  if(!splitSurfaceVisible()||panel.hidden||e.target.closest?.('#free-assistant,input,textarea,select,[contenteditable=true],[contenteditable=""],[role=textbox]')||e.target.isContentEditable||document.querySelector('dialog[open]'))return;
  const key=e.key.toLowerCase();
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&((key==='c'&&chosen)||(key==='v'&&markClipboard))){
   e.preventDefault();e.stopImmediatePropagation();
   if(!sameOwner()||draft||gesture||committing||key==='v'&&studio.isBusy())return;
   if(key==='c')copyMarks();else pasteMarks().catch(error=>notice.textContent=error.message);
   return;
  }
  const action=annotationShortcut(e);if(!action)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(committing||studio.isBusy()||!sameOwner())return;
  if(action==='delete'){if(chosen)q('[data-delete]').click();return}
  if(draft||gesture){if(gesture)state=gesture.before;draft=null;gesture=null;paint();return}
  otherPicks=[];chosen=null;document.getElementById(action).click();
 },true);
 canvas.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();e.stopPropagation();if(draft||gesture){if(gesture)state=gesture.before;draft=null;gesture=null;paint();return}document.getElementById(e.key.toLowerCase()==='y'||e.shiftKey?'redo':'undo').click();return}if(e.code==='Space'){space=true;setHover(null);e.preventDefault()}if(e.key==='Escape'){if(gesture)state=gesture.before;gesture=null;draft=null;otherPicks=[];chosen=null;paint();e.stopPropagation()}if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();e.stopPropagation();if(chosen)q('[data-delete]').click()}});window.addEventListener('keyup',e=>{if(e.code==='Space')space=false});window.addEventListener('blur',()=>{hovered=null;space=false;if(gesture)state=gesture.before;gesture=null;draft=null;paint()});
 let panGesture=null;viewport.addEventListener('pointerdown',e=>{if(panel.hidden||!(space||mode==='pan'||e.button===1)||!canvas.contains(e.target))return;e.preventDefault();e.stopPropagation();canvas.focus({preventScroll:true});panGesture={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};canvas.setPointerCapture(e.pointerId)},true);canvas.addEventListener('pointermove',e=>{if(!panGesture)return;e.preventDefault();viewport.scrollLeft=panGesture.left+panGesture.x-e.clientX;viewport.scrollTop=panGesture.top+panGesture.y-e.clientY});const stopPan=()=>panGesture=null;canvas.addEventListener('pointerup',stopPan);canvas.addEventListener('pointercancel',stopPan);
 panel.addEventListener('keydown',e=>{if(e.target.closest('input,textarea,select,[contenteditable=true]'))return;if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();e.stopPropagation();if(!committing&&!studio.isBusy()&&sameOwner())document.getElementById(e.key.toLowerCase()==='y'||e.shiftKey?'redo':'undo').click();return}if(!['Delete','Backspace'].includes(e.key)||!chosen)return;e.preventDefault();e.stopPropagation();q('[data-delete]').click()});
 q('[data-undo]').onclick=()=>{if(committing||studio.isBusy()||!sameOwner())return;chosen=null;document.getElementById('undo').click()};q('[data-clear-current]').onclick=()=>{if(!state.items.some(i=>i.color===color&&i.strokes.length))return;chosen=null;hovered=null;draft=null;gesture=null;attempt(clearCurrent(state,color),'清除当前编号标注')};q('[data-delete]').onclick=()=>{if(!chosen||committing||studio.isBusy()||!sameOwner())return;const selected=picks(),next=normalized(state);
   for(const pick of selected.filter(p=>p.whole)){
    next.items=next.items.filter(i=>i.color!==pick.color);next.order=next.order.filter(c=>c!==pick.color);
   }
   for(const pick of selected.filter(p=>!p.whole).sort((a,b)=>b.index-a.index)){
    const item=next.items.find(i=>i.color===pick.color);if(!item?.strokes[pick.index])continue;
    const orderIndex=next.order.map((c,i)=>c===pick.color?i:-1).filter(i=>i>=0)[pick.index];
    if(orderIndex!==undefined)next.order.splice(orderIndex,1);
    item.strokes.splice(pick.index,1);item.strokeWidths?.splice(pick.index,1);
    if(!item.strokes.length)next.items=next.items.filter(i=>i!==item);
   }
   if(!next.items.length)next.dismissedDefaultMark=true;
   chosen=null;rangeAnchor=null;color=next.items[0]?.color||palette[0][0];attempt(next,'删除原画标注')};
 q('[aria-label=同款多处复用]').onchange=()=>{if(!state||!sameOwner())return;const checked=q('[aria-label=同款多处复用]').checked;if(checked&&layerType.value==='auto'){q('[aria-label=同款多处复用]').checked=false;notice.textContent='请先确定生图、矢量或文字分类，再指定同款复用。';return}const next=clone(state);let item=next.items.find(i=>i.color===color);if(!item){if(next.items.length>=128)return;next.items.push(item={color,label:label.value.trim(),purpose:purpose.value,layerType:layerType.value,strokes:[]})}item.reuseKey=checked?'mark-'+color.slice(1):'';item.reuseEvidence=checked?'用户指定同款，每个闭合圈对应独立位置；须核对姿态、造型及材质一致。':'';attempt(next,'设置同款位置复用')};
 layerType.onchange=planNote.onchange=()=>{if(!state||!sameOwner())return;stopAuto();const next=clone(state);let item=next.items.find(i=>i.color===color);if(!item){if(next.items.length>=128)return;next.items.push(item={color,label:label.value.trim(),purpose:purpose.value,strokes:[]})}item.layerType=layerType.value;if(item.layerType==='auto'){item.reuseKey='';item.reuseEvidence=''}item.planNote=planNote.value.trim();attempt(next,'设置标注分类与样式')};
 purpose.onchange=()=>{const next=clone(state);let item=next.items.find(i=>i.color===color);if(!item){if(next.items.length>=128){notice.textContent='最多128个标注对象';return}next.items.push(item={color,label:label.value.trim(),strokes:[]})}item.purpose=purpose.value;attempt(next,'设置标注用途')};
 q('[aria-label=允许向外补全]').onchange=e=>{const next=clone(state);if(!e.target.checked&&next.items.some(i=>i.strokes.some(st=>st.some(([x,y])=>x<0||y<0||x>next.width||y>next.height)))){e.target.checked=true;notice.textContent='已有框外标注，请先调整或删除后再关闭向外补全';return}next.allowExpand=e.target.checked;attempt(next,'设置向外补全')};
 preserve.onchange=()=>{const next=clone(state);next.preserve=preserve.value.trim();attempt(next,'填写保留要求')};
 q('[data-use-selection]').onclick=async()=>{
  if(committing||draft||gesture||!sameOwner()||studio.isBusy())return;
  try{
   if(source(owner,layerId?[layerId]:[])!==loadedSource)throw Error('原图已改变，请重新标注');
   const selection=exactSelection(state,color,chosen),region=window.ShijieImageReplacement.polygonBounds(selection,canvas.width,canvas.height);if(!region)throw Error('选区无效，请重新框选');
   const action=q('[aria-label=选区操作]').value,prompt=q('[aria-label=选区处理要求]').value.trim(),src=loadedSource;
   if(action==='replace'){
    const node=layerId?owner.nodes.find(n=>n.id===layerId):owner.nodes.find(n=>!n.versionArchived&&n.visible!==false&&!n.hidden&&n.type==='image'&&n.src===src&&n.x===0&&n.y===0&&n.width===owner.width&&n.height===owner.height);
    if(!node)throw Error('局部替换请先选择对应图片图层，再打开原画标注');if(node.locked||studio.adapter.entries().get(node.id)?.locked)throw Error('请先解锁要替换的图片图层');
    close();studio.select([node.id],true);await window.ShijieImageReplacement.open({selection,region,prompt,intent:'replace',sourceSrc:src});
   }else{
    const crop=window.ShijieImageReplacement.cropSelectionReference(nativeImage,region,selection),name=state.items.find(i=>i.color===(chosen?.color||color))?.label||'提取素材';
    close();await window.ShijieImageGeneration.open({referenceSrc:crop.src,prompt:action==='extract'?'只提取参考图中的'+name+'，完整补齐遮挡，透明背景。'+prompt:prompt,transparent:action==='extract',...(action==='extract'?{task:'extract',name}:{}),sourceLabel:'原画标注选区 · '+crop.width+' × '+crop.height+' px'});
   }
  }catch(e){if(panel.hidden)status('选区操作未完成：'+e.message);else notice.textContent=e.message}
 };
 const previous=updateButtons;updateButtons=function(...args){const result=previous.apply(this,args);syncAutoButton();button.textContent=scopeNode(studio.adapter.get(),[...studio.ids])?'图层标注':'原画标注';button.disabled=!source(studio.adapter.get(),[...studio.ids]);if(!panel.hidden&&!committing){const current=studio.adapter.get(),ids=layerId?[layerId]:[],node=scopeNode(current,ids);if(!current||current._projectId!==owner?._projectId){close();return result}
   const selection=[...studio.ids],target=scopeNode(current,selection)?.id||null;
   if(selection.length===1&&current.nodes.some(n=>n.id===selection[0]&&n.type==='image')&&(target!==layerId||source(current,selection)!==loadedSource)){
    if(pendingScope!==selection[0]){
     const id=selection[0];pendingScope=id;draft=null;gesture=null;stopAuto();
     open(selection).catch(error=>status(error.message)).finally(()=>{if(pendingScope===id)pendingScope=undefined;window.ShijieFreeAssistant?.refreshTarget?.()});
    }
    return result;
   }
   if(pendingScope!==undefined){pendingScope=undefined;opening++}
   if(source(current,ids)!==loadedSource||layerId&&!selection.includes(layerId)){close();return result}owner=current;const prior=(node||current)._sourceAnnotations;state=restoreState(prior,loadedHash,nativeImage.naturalWidth,nativeImage.naturalHeight);if(gesture)gesture=null;paint();colorUI();view.disabled=true}return result};
 // Keep the annotation session alive while another workspace owns the screen.
 let splitWasVisible=splitSurfaceVisible();
 function syncSplitSurface(){
  const visible=splitSurfaceVisible();
  if(splitWorkspace)splitWorkspace.inert=!!workspaceHeader?.classList.contains?.('workflow-active');
  if(splitWasVisible===visible)return;
  splitWasVisible=visible;
  if(!visible){cancelAnimationFrame(badgeFrame);badgeFrame=0;badgeLayer.hidden=true;return}
  if(!panel.hidden&&state){positionPanel();drawOverlay()}
 }
 if(workspaceHeader)new MutationObserver(syncSplitSurface).observe(workspaceHeader,{attributes:true,attributeFilter:['class']});
 new MutationObserver(syncSplitSurface).observe(document.body,{attributes:true,attributeFilter:['class']});
 syncSplitSurface();
 const uiKey='shijie.annotation-ui:image';let restoringUi=false;
 function saveUi(){
  if(restoringUi||typeof sessionStorage==='undefined')return;
  const doc=studio.adapter.get();try{if(!doc){sessionStorage.removeItem(uiKey);return}const inspector=document.querySelector('.properties');sessionStorage.setItem(uiKey,JSON.stringify({version:1,projectId:doc._projectId,open:!panel.hidden,layerId:panel.hidden?null:layerId,color,mode,strokeWeights,chosen,otherPicks,floatingPosition,search:objectSearch.value,previousView,allMarks:allMarks.checked,allLabels:allLabels.checked,panelScroll:panel.scrollTop,inspectorScroll:inspector?.scrollTop||0,view:view.value,zoom:studio.adapter.scale(),left:viewport.scrollLeft,top:viewport.scrollTop,ids:[...studio.ids],assistant:document.body.classList.contains('free-assistant-open'),inspector:!document.body.classList.contains('inspector-collapsed')}))}catch(e){status('视图恢复缓存失败，请先保存工程')}
 }
 async function restoreUi(){
  if(typeof sessionStorage==='undefined'||window.performance?.getEntriesByType?.('navigation')?.[0]?.type!=='reload')return;
  const doc=studio.adapter.get();if(!doc)return;let saved;try{saved=annotationUiState(JSON.parse(sessionStorage.getItem(uiKey)||'null'),doc._projectId)}catch{return}if(!saved)return;
  restoringUi=true;try{
   const assistant=document.getElementById('assistant-toggle');const restoreAssistant=saved.assistant&&innerWidth>960;if(assistant&&document.body.classList.contains('free-assistant-open')!==restoreAssistant)assistant.click();
   document.body.classList.remove('inspector-collapsed');
   const ids=(saved.ids||[]).filter(id=>doc.nodes.some(n=>n.id===id)||(doc.groups||[]).some(g=>g.id===id));studio.select(ids,false,false);
   if(saved.open){if(saved.layerId&&doc.nodes.some(n=>n.id===saved.layerId))studio.select([saved.layerId],false,false);await open(saved.layerId?[saved.layerId]:[]);if(studio.adapter.get()?._projectId!==saved.projectId)return;color=/^#[a-f0-9]{6}$/i.test(saved.color)?saved.color:color;mode=saved.mode;strokeWeights=saved.strokeWeights&&typeof saved.strokeWeights==='object'&&!Array.isArray(saved.strokeWeights)?clone(saved.strokeWeights):{};if(!saved.strokeWeights&&saved.lineWeight)strokeWeights[(layerId||'$original')+':'+color]=strokeWeight(saved.lineWeight);const validPick=p=>!!state.items.find(item=>item.color===p?.color)?.strokes?.[p?.index];
    chosen=validPick(saved.chosen)?saved.chosen:null;otherPicks=chosen&&Array.isArray(saved.otherPicks)?saved.otherPicks.filter(validPick):[];
    if(Number.isFinite(saved.floatingPosition?.x)&&Number.isFinite(saved.floatingPosition?.y))floatingPosition=saved.floatingPosition;
    if(['design','source','overlay'].includes(saved.previousView))previousView=saved.previousView;
    objectSearch.value=typeof saved.search==='string'?saved.search:'';allMarks.checked=saved.allMarks===true;allLabels.checked=saved.allMarks!==undefined&&saved.allLabels===true;canvas.classList.toggle('is-pan',mode==='pan');colorUI();paint()}else if(['design','source','overlay'].includes(saved.view)){view.value=saved.view;view.dispatchEvent(new Event('change'))}
   if(Number.isFinite(saved.zoom)&&saved.zoom>=.002&&saved.zoom<=8){const zoom=document.getElementById('zoom');if(zoom){const value=String(saved.zoom);if(![...zoom.options].some(o=>o.value===value)){const option=document.createElement('option');option.value=value;option.textContent=Math.round(saved.zoom*100)+'%';zoom.append(option)}zoom.value=value;zoom.dispatchEvent(new Event('change'))}}
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));viewport.scrollLeft=saved.left||0;viewport.scrollTop=saved.top||0;panel.scrollTop=saved.panelScroll||0;const inspector=document.querySelector('.properties');if(inspector)inspector.scrollTop=saved.inspectorScroll||0;
  }finally{restoringUi=false}
 }
 async function resumeAnnotation(){
  const receipt=window.ShijieSplitReload?.current(),doc=studio.adapter.get();
  if(receipt?.kind!=='annotations'||receipt.projectId!==doc?._projectId)return;
  const target=receipt.details?.layerId,ids=target?[target]:[];
  if(target&&!scopeNode(doc,ids)){status('原标注图层已改变，未应用任务结果');window.ShijieSplitReload.finish(receipt);return}
  if(panel.hidden||layerId!==(target||null)){studio.select(ids,false,false);await open(ids)}
  if(studio.adapter.get()===doc)await runAuto(receipt);
 }
 window.addEventListener('beforeunload',saveUi);window.addEventListener('pagehide',saveUi);Promise.resolve(studio.ready).then(restoreUi).then(resumeAnnotation).catch(e=>status('标注视图恢复未完成：'+e.message));
 api.analysisContext=()=>{
  if(panel.hidden||!sameOwner())return null;
  const doc=studio.adapter.get(),targetId=layerId||null;
  return {doc,targetId,marks:payload(doc,targetId?[targetId]:[]),blocked:!!(extracting||autoRun||committing||draft||gesture)};
 };
 api.chatTarget=()=>panel.hidden?null:currentAction();Object.assign(api,{currentAction,focusCurrent,extractCurrent,mountExtractionControls,open,close});syncAutoButton();button.disabled=!source(studio.adapter.get())||studio.isBusy();
})();
