/* Annotation occlusion graph. Pure data only: no image access or network requests. */
(function(root){
 'use strict';
 const palette='#ffdf24 #ff5c87 #39d8ff #a78bfa #ff9838 #6bf08c #ff4545 #ff80c0 #d060ff #705cff #4080ff #00a6b8 #00c882 #8ac926 #c5e84c #ffa800 #dc793d #a86d53 #e8b6a5 #ffffff #b8c0cc #687789 #343a46 #111111'.split(' ');
 const id=n=>Number.isSafeInteger(n)&&n>0;
 function objects(marks){const items=marks?.items||[],custom=items.filter(i=>!palette.includes(i.color));return items.filter(i=>i.purpose!=='remove'&&Array.isArray(i.strokes)&&i.strokes.length&&i.strokes.every(s=>Array.isArray(s)&&s.length&&s.every(p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])))).map(item=>({item:{...item,strokes:item.strokes.filter(s=>s.some(p=>p[0]!==s[0][0]||p[1]!==s[0][1]))},number:palette.includes(item.color)?palette.indexOf(item.color)+1:25+custom.indexOf(item)})).filter(({item})=>item.strokes.length)}
 function signature(marks,scopeId=null){return JSON.stringify({scopeId:scopeId??null,sourceHash:marks?.sourceHash??null,width:marks?.width??null,height:marks?.height??null,items:objects(marks).map(({item})=>({color:item.color,purpose:item.purpose||'keep',strokes:item.strokes.map(s=>s.map(p=>[p[0],p[1]]))}))})}
 function manifest(marks){return objects(marks).map(({item,number})=>{const points=item.strokes.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);return {number,color:item.color,name:String(item.label||item.name||''),bounds:{x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y}}})}
 function reaches(relations,a,b){const seen=new Set(),todo=[a];while(todo.length){const n=todo.pop();if(seen.has(n))continue;seen.add(n);for(const e of relations){if(e.above!==n)continue;if(e.below===b)return true;todo.push(e.below)}}return false}
 function parseReply(reply,marks){let value=reply;if(typeof value==='string'){let text=value.trim();const fence=text.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);if(fence)text=fence[1];try{value=JSON.parse(text)}catch{throw Error('遮挡关系必须为有效JSON')}}if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['relations','uncertain'].includes(k))||!Array.isArray(value.relations)||!Array.isArray(value.uncertain))throw Error('遮挡关系格式无效');const known=new Set(manifest(marks).map(i=>i.number)),relations=[],seen=new Set();for(const e of value.relations){if(!e||typeof e!=='object'||Array.isArray(e)||Object.keys(e).some(k=>!['above','below'].includes(k))||!id(e.above)||!id(e.below)||!known.has(e.above)||!known.has(e.below)||e.above===e.below)throw Error('遮挡关系编号无效');const key=e.above+':'+e.below;if(seen.has(key))continue;if(reaches(relations,e.below,e.above))throw Error('遮挡关系存在循环');seen.add(key);relations.push({above:e.above,below:e.below})}const uncertain=[];for(const n of value.uncertain){if(!id(n)||!known.has(n))throw Error('不确定对象编号无效');if(!uncertain.includes(n))uncertain.push(n)}return {version:1,signature:signature(marks),relations,uncertain}}
 function compare(order,a,b){if(!id(a)||!id(b))return null;if(a===b)return 0;const rel=order?.relations;if(!Array.isArray(rel))return null;const above=reaches(rel,a,b),below=reaches(rel,b,a);return above===below?null:above?1:-1}
 function valid(order,marks,scopeId=null){return order?.version===1&&order.signature===signature(marks,scopeId)}
 function textNumber(layer){if(id(layer?.annotationNumber))return layer.annotationNumber;const m=String(layer?.reviewNote||'').match(/(?:标注\s*[：:]?\s*0*(\d+)|0*(\d+)号)/)||String(layer?.name||'').match(/^\s*0*(\d+)[\s·、._-]/);return m&&id(Number(m[1]||m[2]))?Number(m[1]||m[2]):null}
 function numberForNode(node,task){if(id(node?.annotationNumber))return node.annotationNumber;if(!node)return null;const states=[];for(const owner of [task,task?.base]){if(!owner)continue;states.push(owner._generationStages,...Object.values(owner._generationStagesByType||{}),...Object.values(owner.generationStates||{}));}const state=states.filter(Boolean).find(s=>node._generationTask!=null&&(s.id===node._generationTask||s.groupId===node._generationTask));const layer=state?.plan?.layers?.[node._generationPlanIndex]||((node._generationTask===task?.groupId||node._generationTask===task?.id)?task?.plan?.layers?.[node._generationPlanIndex]:null);return textNumber(layer)??textNumber(node)}
 // Only unwrap untouched automatic one-object folders. Custom groups and group references keep their meaning.
 function unwrapGeneratedSingles(doc){
  if(!doc.groups?.length)return;
  const nested=new Set(doc.groups.flatMap(g=>g.children||[]));
  const nodes=new Map(doc.nodes.map(n=>[n.id,n]));
  doc.groups=doc.groups.filter(g=>{
   if(g.children?.length!==1||nested.has(g.id)||Object.keys(g).some(k=>!['id','name','children'].includes(k)))return true;
   const n=nodes.get(g.children[0]);
   if(!n?._generationTask||!g.id.startsWith(n._generationTask+'-annotation-group-'))return true;
   if((doc.edges||[]).some(e=>Object.values(e).includes(g.id)))return true;
   const stem=name=>String(name||'').replace(/底稿$/,'').trim();
   return stem(g.name)!==stem(n.name);
  });
 }
 const api={unwrapGeneratedSingles,signature,manifest,parseReply,compare,valid,numberForNode};root.ShijieAnnotationOrder=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
