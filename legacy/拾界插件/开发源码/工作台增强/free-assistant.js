/* Project-wide conversation, with bounded actions and stale-result protection. */
(()=>{
 'use strict';
 const equal=(a,b)=>JSON.stringify(a,(key,value)=>['_assistantChat','_assistantCandidates'].includes(key)?undefined:value)===JSON.stringify(b,(key,value)=>['_assistantChat','_assistantCandidates'].includes(key)?undefined:value),clone=v=>structuredClone(v);
 function annotationEqual(a,b){const normal=v=>{if(!v)return null;const n=clone(v);for(const item of n.items||[]){delete item.strokeWidths;item.strokes=(item.strokes||[]).filter(s=>s.some(p=>p[0]!==s[0]?.[0]||p[1]!==s[0]?.[1]));}n.allowExpand??=true;n.order=(n.items||[]).flatMap(i=>i.strokes.map(()=>i.color));return n},stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;return JSON.stringify(stable(normal(a)))===JSON.stringify(stable(normal(b)))}
 function annotationStageEqual(a,b,kind){if(!kind)return annotationEqual(a,b);const palette='#ffdf24 #ff5c87 #39d8ff #a78bfa #ff9838 #6bf08c #ff4545 #ff80c0 #d060ff #705cff #4080ff #00a6b8 #00c882 #8ac926 #c5e84c #ffa800 #dc793d #a86d53 #e8b6a5 #ffffff #b8c0cc #687789 #343a46 #111111'.split(' '),scoped=v=>{if(!v)return null;const out=clone(v),customs=v.items.filter(i=>!palette.includes(i.color)).map(i=>i.color);out.items=out.items.filter(i=>i.layerType===kind).map(i=>({...i,_originalMarkNumber:palette.includes(i.color)?palette.indexOf(i.color)+1:25+customs.indexOf(i.color)}));const colors=new Set(out.items.map(i=>i.color));if(out.order)out.order=out.order.filter(c=>colors.has(c));return out};return annotationEqual(scoped(a),scoped(b))}
 // Bind input pixels and annotations, while allowing scene transforms and selection changes.
 function targetCurrent(current,before,ids){
  if(!current||!before)return current===before;
  if(current._projectId!==before._projectId)return false;
  if((current.comparisonSource||current.source||current.originalSource)!==(before.comparisonSource||before.source||before.originalSource))return false;
  if(!equal(current._sourceAnnotations,before._sourceAnnotations))return false;
  return ids.every(id=>{const a=before.nodes?.find(n=>n.id===id),b=current.nodes?.find(n=>n.id===id);return a&&b&&['type','src','text','_sourceAnnotations'].every(k=>equal(a[k],b[k]))});
 }
 function semanticTitle(current,suggested,titleSource){const old=String(current||'').replace(/ · 副本(?:\s*\d+)?$/,'').trim(),name=String(suggested||'').trim().slice(0,100);if(titleSource==='manual'||!name||!/[\u3400-\u9fff]/.test(name)||/\.(png|jpe?g|webp)$/i.test(name))return null;return !old||/^(?:图层|layer)\s*\d*(?:\s*(?:拷贝|copy)\s*\d*)*$/i.test(old)||/^[\x20-\x7e]+$/.test(old)||/^(未命名|导入图片|图片工程|生成图片|新图片|屏幕截图|微信截图)(?:$|[\s_（(.\d-])/.test(old)?name:null}
 async function applySemanticTitle(env,before,suggested,isCurrent=()=>true){
  const current=env.get();if(!current||!before||!isCurrent()||current._projectId!==before._projectId)return null;const name=semanticTitle(current.title,suggested,current._titleSource);if(!name)return null;let named=false;
  await env.commit(()=>{if(env.get()===current&&isCurrent()&&semanticTitle(current.title,suggested,current._titleSource)===name){current.title=name;current._titleSource='ai';named=true}},'AI命名工程');
  if(!named||env.get()!==current||!isCurrent())return null;before.title=name;before._titleSource='ai';return name;
 }

 function effectiveSelection(doc,ids){
  if(ids.length)return ids.slice();
  const entries=new Map([...(doc?.nodes||[]),...(doc?.groups||[])].map(n=>[n.id,n])),parents=new Map();
  for(const g of doc?.groups||[])for(const id of g.children||[])parents.set(id,g.id);
  const candidates=(doc?.nodes||[]).filter(n=>{const seen=new Set();let current=n;while(current){if(seen.has(current.id)||current.hidden||current.visible===false||current.versionArchived)return false;seen.add(current.id);current=entries.get(parents.get(current.id))}return !n.pendingGeneration&&n.provenance!=='pending-image-generation'});
  return candidates.length===1?[candidates[0].id]:[];
 }
 function annotationChatSelection(doc,ids,mark){
  if(!mark||mark.projectId!==doc?._projectId)return ids;
  if(mark.targetId){const target=doc.nodes.find(n=>n.id===mark.targetId&&n.type==='image'&&n.src&&!n.versionArchived);if(target)return [target.id];throw Error('当前标注所属图片已不可用，请重新选择图片。')}
  const matches=(doc.nodes||[]).filter(n=>n.type==='image'&&n.src&&n._generationTask&&!n.versionArchived&&textNumber(n)===mark.number);
  if(matches.length!==1)throw Error('标注'+String(mark.number).padStart(2,'0')+'没有唯一对应的已生成图片；请在图层列表选择要修改的图片，或使用只拆当前编号。');
  return [matches[0].id];
 }
 function context(doc,ids,messages,provider,model,runtime={}){
  if(!doc)doc={title:'空白工程（尚无原图；允许直接创作，不将空白占位当参考素材）',width:1024,height:1024,nodes:[],source:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg=='};
  if(!doc?.nodes||!(doc.comparisonSource||doc.source||doc.originalSource))throw Error('请先导入图片或打开工程');
  let scoped=window.ShijieOriginalAnnotations?.scopeNode(doc,ids),annotations=window.ShijieOriginalAnnotations?ShijieOriginalAnnotations.payload(doc,ids):doc._sourceAnnotations;if(!annotations?.items?.some(i=>i.strokes?.length)&&doc._sourceAnnotations?.items?.some(i=>i.strokes?.length)){scoped=null;annotations=window.ShijieOriginalAnnotations?ShijieOriginalAnnotations.payload(doc,[]):doc._sourceAnnotations}const selected=new Set(ids),fields=['id','name','type','x','y','width','height','text','locked'];let images=0;
  const nodes=doc.nodes.filter(n=>selected.has(n.id)||!n.versionArchived&&!n.hidden&&n.visible!==false).map(n=>{const item=Object.fromEntries(fields.filter(k=>n[k]!==undefined).map(k=>[k,n[k]]));if(selected.has(n.id)&&n.type==='image'&&n.src&&images++<8)item.src=n.src;return item});
  const chatMark=window.ShijieOriginalAnnotations?.chatTarget?.();
  if(chatMark&&chatMark.projectId===doc._projectId){
   // Keep the full annotation registry: the latest user request can select several numbers.
   const markContext='本次当前选中的是标注'+String(chatMark.number).padStart(2,'0')+'“'+(chatMark.label||'当前对象')+'”。未另行指定范围时以此编号为目标；用户本次明确指定其他编号或全部时，以用户最新范围为准。'+(ids.length?'参考当前明确对应的选中图片。':'当前没有唯一对应的已生成图片；可以讨论、分析或按标注提取独立素材，不能声称已修改某个现有图片层。');
   messages=clone(messages);const latest=messages.findLastIndex(m=>m.role==='user');if(latest>=0)messages[latest].content+='\n'+markContext;else messages=[{role:'user',content:markContext}];
  }
  const retired=generationStates(doc).some(s=>s._retiredJobs?.length),obsolete=/原任务.*(?:待取回|须先核对|先取回)|待取回的原任务|上一任务回传状态尚未核对|等待回传[：:]/;let recentOutcomes=(runtime.outcomes||[]).slice(-8),requestMessages=messages;
  if(retired){requestMessages=messages.filter(m=>m.role!=='assistant'||!obsolete.test(m.content));recentOutcomes=recentOutcomes.filter(v=>!obsolete.test(v));const s=doc._generationStages,done=new Set((s?.completed||[]).map(n=>n._generationPlanIndex));recentOutcomes.push(('当前状态：旧任务等待已结束，不阻止新的明确操作。已有图层：'+doc.nodes.map(n=>n.name).join('、')+'；本方案已完成：'+(s?.plan?.layers||[]).filter((_,i)=>done.has(i)).map(n=>n.name).join('、')+'；未完成：'+(s?.plan?.layers||[]).filter((_,i)=>!done.has(i)).map(n=>n.name).join('、')+'。仅处理本次选择的未完成项，不重做已有结果。').slice(0,500));recentOutcomes=recentOutcomes.slice(-8)}
  return {image:(scoped&&annotations?scoped.src:null)||doc.comparisonSource||doc.source||doc.originalSource,scene:{width:doc.width,height:doc.height,nodes},workspace:{title:String(doc.title||'').slice(0,200),hiddenLayers:doc.nodes.filter(n=>n.hidden||n.visible===false||n.versionArchived).slice(0,100).map(n=>({id:String(n.id).slice(0,160),name:String(n.name||'').slice(0,200)})),recentOutcomes,earlierUserRequests:(runtime.earlier||[]).slice(-8)},selectedIds:ids.filter(id=>nodes.some(n=>n.id===id)),messages:clone(requestMessages),provider,model,...(annotations?.items?.some(i=>i.strokes?.length)?{annotations:clone(annotations),...(doc._annotationLayerPlan&&doc._annotationLayerPlan.ready!==false&&(doc._annotationLayerPlan.targetId??doc._generationStages?.scope?.node?.id??null)===(scoped?.id||null)&&annotationStageEqual(doc._annotationLayerPlan.annotations,annotations,doc._annotationLayerPlan.analysisStage)?{layerPlan:{annotations:clone(annotations),layers:clone(doc._annotationLayerPlan.layers)}}:{}),...(scoped?{annotationTargetId:scoped.id}:{})}:{})};
 }
 function confirmationAttachment(confirmation,current=null){const bound=confirmation?.attachment||null;if(current&&!equal(bound,current))throw Error('参考图片已改变，请重新分析后再确认生成');return clone(bound)}
 function correctionOptions(plan,attachment=null){
  if(!plan.instruction?.trim())throw Error('图片修改要求尚未明确');
  return {prompt:plan.instruction+'\n执行附件以本次实际输入为准：第一张是待修改的选中图片层。'+(attachment?.src?'第二张是用户在聊天中粘贴的替换参考图。':'本次没有其他参考图片。')+'分析阶段的原图、标注示意和附件编号不属于此次生图附件，不要要求第三或第四张图。只编辑指定图片层，保持未要求改变的姿势、构图和透明背景。其他工程图层不变。',region:null,selection:null,reference:attachment?.src?clone(attachment):null};
 }
 function extractionOptions(doc,ids,plan,attachment=null){
  if(!['extract','generate'].includes(plan.action)||!plan.instruction?.trim())throw Error('提取要求尚未明确');
  let reference=doc?.comparisonSource||doc?.source||doc?.originalSource;
  if(plan.reference==='selection'){const node=plan.targetIds?.length===1&&ids.includes(plan.targetIds[0])&&doc.nodes.find(n=>n.id===plan.targetIds[0]&&n.type==='image');if(!node?.src)throw Error('所选参考已改变，请重新说明目标');reference=node.src}
  if(plan.reference==='attachment'){if(!attachment?.src)throw Error('粘贴参考图片已移除，请重新粘贴');reference=attachment.src}
  if(!reference&&plan.action!=='generate')throw Error('当前没有可供提取的参考图');
  if(plan.action==='generate'){const prompt=plan.instruction,ratio=/(?:2\s*[:：比]\s*1|二比一|经纬展开|equirectangular)/i.test(prompt)?'equirectangular':/(?:长方形|横版|横向)/.test(prompt)?'landscape':'square';return {referenceSrc:reference,prompt,ratio,transparent:/(?:透明底|透明背景)/.test(prompt)&&!/(?:不透明|不要透明|非透明)/.test(prompt),name:plan.name||'生成素材',sourceLabel:'AI助手 · 参考创作'}}
  if(plan.reference==='attachment')return {task:'extract',referenceSrc:reference,transparent:true,name:plan.name||'提取素材',sourceLabel:'AI助手 · 聊天参考图',prompt:plan.instruction};
  return {...((window.ShijieOriginalAnnotations?ShijieOriginalAnnotations.payload(doc,plan.reference==='selection'?plan.targetIds:[]):doc._sourceAnnotations)?.items?.some(i=>i.strokes?.length)?{annotations:clone(window.ShijieOriginalAnnotations?ShijieOriginalAnnotations.payload(doc,plan.reference==='selection'?plan.targetIds:[]):doc._sourceAnnotations)}:{}),task:'extract',referenceSrc:reference,transparent:true,name:plan.name||'提取素材',sourceLabel:plan.reference==='selection'?'AI助手 · 所选图片':'AI助手 · 工程原图',prompt:plan.instruction};
 }
 function splitSource(doc,ids,plan){if(plan.action==='outpaint'){const node=ids.length===1&&doc.nodes.find(n=>n.id===ids[0]&&n.type==='image'&&n.src&&!n.pendingGeneration&&!n.versionArchived);if(plan.reference!=='selection'||plan.targetIds?.length!==1||plan.targetIds[0]!==ids[0]||!node)throw Error('请先在图层列表明确选择一个干净背景，再发送扩图要求；不会使用旧UI原图');if(node.rotation||node.displayMask||node.layerStyle)throw Error('所选背景带有旋转、蒙版或样式，请先生成独立干净底稿再扩图');return {image:node.src,width:plan.outpaintSource?.width,height:plan.outpaintSource?.height,annotations:null,node}}const node=plan.reference==='selection'&&ids.length===1?doc.nodes.find(n=>n.id===ids[0]&&n.type==='image'):null;if(!node)return {image:doc.comparisonSource||doc.source,width:doc.width,height:doc.height,annotations:window.ShijieOriginalAnnotations?.payload(doc),node:null};const marks=window.ShijieOriginalAnnotations?.payload(doc,ids);if(!marks)throw Error('请先为当前图层标注并发给助手');if(Math.abs(node.width/marks.width-node.height/marks.height)>Math.max(node.width/marks.width,node.height/marks.height)*.01)throw Error('当前图层已非等比拉伸，无法安全继续拆分');if(node.rotation||node.displayMask||node.layerStyle)throw Error('该图层带有旋转或样式，请先生成独立底稿再继续拆分');return {image:node.src,width:marks.width,height:marks.height,annotations:marks,node}}
 async function verifiedSplitSource(doc,ids,plan,inspect=src=>ShijieScene.loadImage(src)){
  const scope=splitSource(doc,ids,plan);if(plan.action!=='outpaint')return scope;
  const binding=plan.outpaintSource;if(!binding||binding.id!==scope.node.id||!Number.isSafeInteger(binding.width)||!Number.isSafeInteger(binding.height)||binding.width<=0||binding.height<=0||Math.max(binding.width,binding.height)>6000||binding.width*binding.height>36000000||!/^[a-f0-9]{64}$/.test(binding.sourceHash||''))throw Error('背景来源校验缺失，请重新选择干净背景并发送扩图要求');
  const hash=Array.from(new Uint8Array(await (window.ShijieSession||crypto.subtle).digest('SHA-256',new TextEncoder().encode(scope.image))),v=>v.toString(16).padStart(2,'0')).join('');if(hash!==binding.sourceHash)throw Error('所选背景内容已改变，未提交扩图；请重新发送要求');
  const image=await inspect(scope.image),width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;if(width!==binding.width||height!==binding.height)throw Error('背景实际像素尺寸与分析时不符，未提交扩图；请重新选择背景');
  if(Math.abs(scope.node.width/width-scope.node.height/height)*100>Math.max(scope.node.width/width,scope.node.height/height))throw Error('背景图层已非等比拉伸，请先恢复比例再扩图');
  const box=plan.layers?.[0]?.box;if(!box||![box.width,box.height].every(Number.isSafeInteger)||box.width<width||box.height<height||Math.max(box.width,box.height)>6000||box.width*box.height>36000000)throw Error('扩图目标尺寸无效，须容纳所选背景实际像素');
  return {...scope,width,height,offsetX:Math.floor((box.width-width)/2),offsetY:Math.floor((box.height-height)/2)};
 }
 function mergeLayerSplit(doc,node,result,w,h){const next=clone(doc),at=next.nodes.findIndex(n=>n.id===node.id),gid='split-group-'+crypto.randomUUID(),sx=node.width/w,sy=node.height/h,children=result.nodes.map(n=>({...clone(n),x:node.x+n.x*sx,y:node.y+n.y*sy,width:n.width*sx,height:n.height*sy}));if(Math.abs(sx-sy)>Math.max(sx,sy)*.01)throw Error('原图层已非等比拉伸，无法安全回贴新部件');const archived={...clone(node),visible:false,hidden:true,versionArchived:true,versionOf:gid,name:node.name+' · 拆分前版本'};next.nodes.splice(at,1,archived,...children);next.groups=(next.groups||[]).map(g=>({...g,children:g.children.flatMap(id=>id===node.id?[node.id,gid]:[id])}));next.groups.push({id:gid,name:node.name+' · 继续拆分',children:children.map(n=>n.id),opacity:node.opacity??1,visible:true});next.edges=(next.edges||[]).filter(e=>e.from!==node.id&&e.to!==node.id);return next}
 function progressScene(doc,scope,partial){if(!partial?.nodes?.length)return null;const result=clone(partial);let next=scope.node?mergeLayerSplit(doc,scope.node,result,scope.width,scope.height):{...clone(doc),nodes:result.nodes,groups:result.groups||[],edges:result.edges||[],background:result.background??null};next._partial=true;next.recognition={...result.recognition,extractionStatus:'INCOMPLETE',requestedLayers:(result.recognition?.requestedLayers||[]).slice(0,result.nodes.length),sourceFrame:{x:0,y:0,width:scope.width,height:scope.height}};return next}
 // Only append newly completed assets. Existing generated layers may already
 // have been moved, resized or deleted by the user while the task was running.
 function generationKind(layer){return ['rect','ellipse','path'].includes(layer.layerType)?'vector':layer.layerType==='text'?'text':'image'}
 function deliveredPlanComplete(layers,completed=[]){const ready=completed.filter(n=>!n.pendingGeneration&&!n.versionArchived&&(n.type!=='image'||typeof n.src==='string'&&n.src.length>0)),indices=new Set(ready.map(n=>n._generationPlanIndex));return layers.length>0&&layers.every((_,i)=>indices.has(i))}
 function missingDeliveredLayers(doc,schedule){const live=new Set((doc.nodes||[]).map(n=>n.id));return (schedule.completed||[]).filter(n=>!live.has(n.id))}
 function restoreDeliveredLayers(doc,schedule){if(!stageCurrent(doc,schedule))throw Error('原图或标注已改变，旧结果保留，请从任务记录取回');if(!schedule.completed?.length||schedule.completed.some(n=>n.pendingGeneration||n.versionArchived||n.type==='image'&&!(typeof n.src==='string'&&n.src)))throw Error('完成记录缺少可用素材，请先核对原任务，不会重复生图');const task={base:clone(doc),scope:clone(schedule.scope),seen:new Set((doc.nodes||[]).map(n=>n.id)),groupId:schedule.id,phased:true,appendOnly:true,started:true,dx:schedule.dx||0,dy:schedule.dy||0};return mergeGeneratedLayers(doc,task,{nodes:clone(schedule.completed),groups:[]})}
 function generationCounts(layers,completed=[]){const done=new Set(completed.map(n=>n._generationPlanIndex)),counts={vector:0,text:0,image:0};layers.forEach((layer,i)=>{if(!done.has(i))counts[generationKind(layer)]++});return counts}
 function needsVectorRebuild(n){return n.type==='path'&&((n.provenance==='annotation-native-plan'&&!n.sourceFidelity)||(n.sourceFidelity?.method==='observed-ink-bezier'&&n.sourceFidelity.version!==2))}
 function generationReview(layers,completed=[],warnings=[]){const done=new Set(completed.map(n=>n._generationPlanIndex));return new Set(warnings.map(w=>Number.isInteger(w.index)?w.index:layers.findIndex(l=>l.name===w.name)).filter(i=>i>=0&&i<layers.length&&!done.has(i)))}
 function liveCompleted(doc,completed=[]){const live=new Set((doc?.nodes||[]).filter(n=>!n.versionArchived).map(n=>n.id));return (completed||[]).filter(n=>live.has(n.id)&&!n.versionArchived)}
 function generationStageHistory(doc,state){return state&&stageFrameCurrent(doc,state)&&(stageCurrent(doc,state)||liveCompleted(doc,state.completed).length)?state:null}
 function generationFailureMessage(message,newCount){return String(message)+(newCount?'。已有新图层不会回滚；其余已有结果可回到原工程接收':'')}
 function generationNewDeliveryCount(task){return task.regeneration?(task.regenerationDeliveredIds?.length||0):Math.max(0,task.seen.size-(task.initialSeen?.size||0))}
 function generationSummary(layers,completed=[],warnings=[]){const review=generationReview(layers,completed,warnings),done={vector:0,text:0,image:0},todo={vector:0,text:0,image:0},blockedReview={vector:0,text:0,image:0};const finished=new Set(completed.map(n=>n._generationPlanIndex));layers.forEach((l,i)=>{const k=generationKind(l);if(finished.has(i))done[k]++;else if(review.has(i))blockedReview[k]++;else todo[k]++});const labels={vector:'矢量',text:'文字',image:'图片'};return {done,todo,blockedReview,text:Object.keys(labels).filter(k=>done[k]||todo[k]||blockedReview[k]).map(k=>labels[k]+(done[k]?'已生成'+done[k]+'层':'')+(blockedReview[k]?(done[k]?'，':'')+blockedReview[k]+'层未生成':'')+(todo[k]?((done[k]||blockedReview[k])?'，':'')+todo[k]+'层未生成':'')).join('；')}}

 function materialIcon(name,note=''){const text=String(name)+'；'+String(note);return !/底板|数量|文字|纯色|扁平|剪影|线性/.test(name)&&/代币|金币|货币|晶体|宝石|徽章|勋章|图标/.test(name)&&(/金属|折射|浮雕|复杂立体|立体材质|镶嵌/.test(text)||/金[色边]/.test(text)&&/紫蓝|晶体|宝石/.test(text))}
 function annotationNumber(marks,item){const colors='#ffdf24 #ff5c87 #39d8ff #a78bfa #ff9838 #6bf08c #ff4545 #ff80c0 #d060ff #705cff #4080ff #00a6b8 #00c882 #8ac926 #c5e84c #ffa800 #dc793d #a86d53 #e8b6a5 #ffffff #b8c0cc #687789 #343a46 #111111'.split(' '),i=colors.indexOf(item.color);return i>=0?i+1:25+(marks.items||[]).filter(n=>!colors.includes(n.color)).indexOf(item)}
 function misclassifiedIcons(marks){return (marks?.items||[]).filter(i=>i.purpose!=='remove'&&i.layerType==='vector'&&materialIcon(i.label,i.planNote))}
 function textNumber(layer){const m=String(layer?.name||'').match(/^\s*0*(\d+)[\s·、._]/)||String(layer?.reviewNote||'').match(/(?:标注\s*[：:]?\s*0*(\d+)|0*(\d+)号)/);return m?Number(m[1]||m[2]):null}
 function stageCoverage(marks,layers,kind,completed=null){const palette='#ffdf24 #ff5c87 #39d8ff #a78bfa #ff9838 #6bf08c #ff4545 #ff80c0 #d060ff #705cff #4080ff #00a6b8 #00c882 #8ac926 #c5e84c #ffa800 #dc793d #a86d53 #e8b6a5 #ffffff #b8c0cc #687789 #343a46 #111111'.split(' '),items=marks?.items||[],customs=items.filter(i=>!palette.includes(i.color)).map(i=>i.color),done=completed&&new Set(completed.map(n=>n._generationPlanIndex)),missing=[],claimed=new Map();let total=0,covered=0;for(const item of items){if(item.layerType!==kind||item.purpose==='remove'||!item.strokes?.length)continue;total++;const number=palette.includes(item.color)?palette.indexOf(item.color)+1:25+customs.indexOf(item.color),used=new Set();let full=true;for(const stroke of item.strokes.filter(s=>s.some(p=>p[0]!==s[0]?.[0]||p[1]!==s[0]?.[1]))){const xs=stroke.map(p=>p[0]),ys=stroke.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;let best=-1,score=.1;layers.forEach((l,i)=>{if(claimed.has(i)&&claimed.get(i)!==number||used.has(i)&&item.reuseKey||generationKind(l)!==kind||done&&!done.has(i)||textNumber(l)!==null&&textNumber(l)!==number&&!(kind==='text'&&item.label&&String(l.name||'').replace(/\s+/g,'')===String(item.label).replace(/\s+/g,'')))return;const b=l.box,horizontal=Math.max(0,Math.min(x+w,b.x+b.width)-Math.max(x,b.x)),overlap=horizontal*Math.max(0,Math.min(y+h,b.y+b.height)-Math.max(y,b.y));
   let v=overlap/Math.max(1,w*h+b.width*b.height-overlap);
   const gap=Math.max(y-b.y-b.height,b.y-y-h);
   if(kind==='text'&&textNumber(l)===number&&Math.min(w,b.width)>0&&horizontal>=.6*Math.min(w,b.width)&&gap>=0&&gap<=Math.min(4,h*.2))v=Math.max(v,.101);
   if(v>score){best=i;score=v}});if(best<0){full=false;break}used.add(best);claimed.set(best,number)}if(full)covered++;else missing.push(number)}return {total,covered,missing}}
 function requireImagePlanCoverage(marks,layers){const coverage=stageCoverage(marks,layers,'image');if(coverage.missing.length)throw Error('图片方案尚缺标注'+coverage.missing.map(n=>String(n).padStart(2,'0')).join('、')+'，本次未提交生图；请先补齐方案，已有图片保留。');return coverage}
 function textCoverage(marks,layers,completed=null){return stageCoverage(marks,layers,'text',completed)}
 function retainCategoryLayers(doc,result,marks,kind,image,targetId=Object.prototype.hasOwnProperty.call(doc||{},'_annotationActiveScope')?doc._annotationActiveScope:doc?._annotationLayerPlan?.targetId||null){const old=doc?._generationStagesByType?.[kind]||doc?._generationStages;if(!liveCompleted(doc,old?.completed).length)return null;if((old?.scope?.node?.id||null)!==targetId||old?.analysisStage!==kind||!stageFrameCurrent(doc,old)||stageCurrent(doc,old)&&!stageCoverage(marks,old.plan.layers,kind).missing.length)return null;const original=old.bindingAnnotations||old.scope.annotations,clean=item=>Object.fromEntries(Object.entries(item).filter(([k])=>k!=='strokes'));if((original?.preserve||'')!==(marks?.preserve||'')||(original?.allowExpand??true)!==(marks?.allowExpand??true)||(original?.items||[]).filter(i=>i.layerType===kind).some(i=>{const current=marks?.items?.find(n=>n.color===i.color);return !current||current.layerType===kind&&!equal(clean(i),clean(current))}))throw Error('已有对象的处理要求已改变，结果保留；请先核对这些对象，未重复生成');const reframed=old.scope.image!==image,dx=reframed?(old.dx||0):0,dy=reframed?(old.dy||0):0;if(reframed&&old.scope.node)throw Error('参考图层已改变，已有结果保留，未重复生成');const removed=new Set((original?.items||[]).filter(i=>i.layerType===kind&&marks?.items?.some(n=>n.color===i.color&&n.layerType!==kind)).map(i=>annotationNumber(original,i))),allLayers=old.plan.layers,indices=allLayers.map((l,i)=>i).filter(i=>!removed.has(textNumber(allLayers[i]))),oldLayers=indices.map(i=>{const l=clone(allLayers[i]);l.box.x+=dx;l.box.y+=dy;if(l.reuseOf!=null)l.reuseOf=indices.indexOf(l.reuseOf);return l}),matched=new Set(),mapping=new Map();for(let i=0;i<oldLayers.length;i++){const previous=oldLayers[i],number=textNumber(previous),a=previous.box;let best=-1,score=.1;result.layers.forEach((l,j)=>{if(matched.has(j)||generationKind(l)!==generationKind(previous)||number!==null&&textNumber(l)!==number)return;const b=l.box,overlap=Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)),v=overlap/Math.max(1,a.width*a.height+b.width*b.height-overlap)+(l.layerType===previous.layerType&&l.native?.fill===previous.native?.fill?0.00001:0);if(v>score){best=j;score=v}});if(best<0){if(liveCompleted(doc,old.completed).some(n=>n._generationPlanIndex===indices[i]))continue;throw Error('补齐方案无法对应已有对象，已有图层保留，未重复生成')}matched.add(best);mapping.set(best,i)}const extra=[];result.layers.forEach((l,j)=>{if(!matched.has(j)){mapping.set(j,oldLayers.length+extra.length);extra.push({l:clone(l),j})}});for(const {l} of extra)if(l.reuseOf!=null)l.reuseOf=mapping.get(l.reuseOf);result.layers=[...clone(oldLayers),...extra.map(v=>v.l)];result._previousScope={...clone(old.scope),image,width:marks.width,height:marks.height,annotations:clone(marks)};const metadataChanged=!annotationEqual(old.scope.annotations,marks);result._previousOffset={dx:reframed?0:old.dx||0,dy:reframed?0:old.dy||0};return {layers:clone(allLayers),completed:clone(liveCompleted(doc,old.completed)),...(indices.length!==allLayers.length||reframed?{mapping:indices}:{}),...(metadataChanged||reframed?{annotations:clone(old.scope.annotations)}:{}),...(reframed?{source:{image:old.scope.image,width:old.scope.width,height:old.scope.height,dx,dy}}:{})}}
 function retainTextLayers(doc,result,marks){const previous=retainCategoryLayers(doc,result,marks,'text',(doc?._generationStagesByType?.text||doc?._generationStages)?.scope.image);return (previous?.completed||[]).map(node=>({index:node._generationPlanIndex,node}))}
 function createAnalysisTaskTracker(env){
  function binding(owner,ids){return clone(Object.fromEntries(['_projectId','title','source','comparisonSource','originalSource','width','height','_sourceAnnotations'].filter(k=>owner?.[k]!==undefined).map(k=>[k,owner[k]]).concat([['nodes',(owner?.nodes||[]).filter(n=>ids.includes(n.id))]])))}
  async function save(owner,label){if(env.get()===owner)await env.save(label,owner)}
  function keepUnsavedReceipt(owner,record,status='completed'){owner._assistantTaskHistory||=[];let saved=owner._assistantTaskHistory.find(r=>r.pendingJobId===record.pendingJobId);if(!saved){saved={kind:'analysis',pendingJobId:record.pendingJobId,projectId:owner._projectId};owner._assistantTaskHistory.push(saved)}Object.assign(saved,{terminalStatus:status,resultReceived:true,needsSave:true,detached:true,blocked:false});if(owner._assistantPendingTask?.pendingJobId===record.pendingJobId)delete owner._assistantPendingTask;}
  function accept(owner,record,result,recovered){
   const stale=!targetCurrent(owner,record.before,record.ids||[]),prepared={...clone(result),action:'discuss',...(result.action==='split'&&result.layers?.length?{nextStep:'confirm',choices:[]}: {})};
   owner._assistantPreparedAnalysis={result:prepared,before:clone(record.before),ids:clone(record.ids||[]),provider:record.body.provider,model:record.body.model,attachment:clone(record.body.attachment||null),stale};
   if(!stale&&record.body.annotations&&(prepared.layers?.length||prepared.planIssues?.length)){
    selectAnnotationScope(owner,record.body.annotationTargetId||null);
    let previousPlan=equal(owner._annotationLayerPlan?.layers,prepared.layers)?clone(owner._annotationLayerPlan?.previousPlan||null):null;if(record.body.analysisStage&&prepared.layers?.length)previousPlan=retainCategoryLayers(owner,prepared,record.body.annotations,record.body.analysisStage,record.body.image,record.body.annotationTargetId||null)||previousPlan;const plan={annotations:clone(record.body.annotations),layers:clone(prepared.layers||[]),issues:clone(prepared.planIssues||[]),...(previousPlan?{previousPlan,previousScope:clone(prepared._previousScope||owner._annotationLayerPlan?.previousScope||null),previousOffset:clone(prepared._previousOffset||owner._annotationLayerPlan?.previousOffset||null)}:{}),targetId:record.body.annotationTargetId||null,...(record.body.analysisStage?{analysisStage:record.body.analysisStage}:{}),ready:!!prepared.layers?.length&&discussionControls(prepared).canConfirm};
    owner._annotationLayerPlan=plan;if(plan.analysisStage){owner._annotationStagePlans||={};owner._annotationStagePlans[plan.analysisStage]=clone(plan)}
   }
   if(recovered&&!record.replyRecorded){record.replyRecorded=true;const chat=owner._assistantChat?.version===1?owner._assistantChat:{version:1,messages:[],outcomes:[],earlier:[]};chat.messages||=[];chat.messages.push({role:'assistant',content:String(result.reply||'原分析任务已结束，未自动生成图片。').slice(0,4000)});chat.messages=chat.messages.slice(-500);owner._assistantChat=chat;}
   record.resultReceived=true;record.terminalStatus='completed';if(owner._assistantPendingTask?.pendingJobId===record.pendingJobId)delete owner._assistantPendingTask;env.accept?.(prepared,record,{stale,recovered});
  }
  async function request(body,progress=()=>{}){
   const owner=env.get(),ids=clone(body.selectedIds||[]),record={kind:'analysis',projectId:owner?._projectId,before:binding(owner,ids),ids,body:clone(Object.fromEntries(['image','provider','model','annotations','analysisStage','annotationTargetId','attachment'].filter(k=>body[k]!==undefined).map(k=>[k,body[k]]))),pendingJobId:null,blocked:false};let saved=false;
   async function remember(id,status){if(!owner)return;if(id)record.pendingJobId=id;record.pendingStatus=status||record.pendingStatus;owner._assistantPendingTask=record;if(!saved){delete owner._assistantPreparedAnalysis;saved=true;await save(owner,'记录分析任务，刷新只接收原回复')}}
   try{const result=await env.request(body,async(v,message,text,partial,meta)=>{if(meta?.jobId)await remember(meta.jobId,meta.status);await progress(v,message,text,partial,meta)});if(owner&&env.get()===owner){accept(owner,record,result,false);await save(owner,'分析结果已准备，等待确认生成')}return result}
   catch(error){if(owner&&record.resultReceived){keepUnsavedReceipt(owner,record);error.saveFailed=true;throw error}if(owner&&(record.pendingJobId||error.jobId||error.submissionUnknown)){owner._assistantPendingTask=record;record.blocked=true;if(!saved)await remember(error.jobId,error.submissionUnknown?'unknown':null);if(record.pendingJobId){error.jobId=record.pendingJobId;error.deliveryPending=true;}}throw error}
  }
  async function resume(){const revision=env.revision?.(),owner=env.get(),record=owner?._assistantPendingTask;if(!record)return {done:true};if(!record.pendingJobId)throw Error('原分析提交状态待核对，未重新分析，请先核对任务记录');let value;try{value=await env.inspect(record.pendingJobId)}catch(error){if(error.status!==404)throw error;value={status:'expired',message:'原分析任务已失效，已结束等待；现有图片和标注保留，可重新发送要求。'}}if(env.get()!==owner||owner._assistantPendingTask!==record)return {done:true,switched:true};if(value.deliveryPending)value={...value,status:'delivery-pending'};record.pendingStatus=value.status;env.progress?.(value);
   if(['queued','running','delivery-pending'].includes(value.status))return {done:false,status:value.status};
   if(!['completed','failed','cancelled','expired'].includes(value.status))throw Error('原分析任务状态未确认，未重新提交');
   if(value.status==='completed'&&value.result){accept(owner,record,value.result,true)}else{const chat=owner._assistantChat?.version===1?owner._assistantChat:{version:1,messages:[]};chat.messages||=[];chat.messages.push({role:'assistant',content:value.message||'原分析任务已结束，未生成图片。'});owner._assistantChat=chat;delete owner._assistantPendingTask;}
   try{await save(owner,'原分析结果已接收，未重新生成')}catch(error){if(env.get()===owner&&env.revision?.()===revision)keepUnsavedReceipt(owner,record,value.status);error.saveFailed=true;throw error}return {done:true,status:value.status};
  }
  return {request,resume,acceptRecord:(record,result)=>accept(env.get(),record,result,true)};
 }
 const generationJobPending=status=>['queued','running','delivery-pending'].includes(status);
 const generationJobTerminal=status=>['completed','failed','cancelled','expired'].includes(status);
 function recordTerminalTask(doc,id,status){
  for(const state of generationStates(doc)){
   if(state.pendingJobId===id){state.pendingJobId=null;state.blocked=false;delete state.pendingStatus}
   for(const old of state._retiredJobs||[])if(old.jobId===id)old.terminalStatus=status;
  }
  for(const receipt of doc._assistantTaskHistory||[])if(receipt.pendingJobId===id){receipt.pendingStatus=status;receipt.terminalStatus=status}
 }
 function recoverableDiskScene(doc,record,backup){
  const layers=record.plan?.layers,stamp=backup?._generationStage?.token||backup?.nodes?.find(n=>n._generationPlanToken)?._generationPlanToken;
  if(record._imageRegeneration&&!record._imageRegeneration.normalMode)return null;
  if(!layers||!stamp||backup?._generationRecovery?.sourceProjectId!==doc._projectId||backup.source!==record.scope?.image)return null;
  const priorStamp=record.completed?.find(n=>n._generationPlanToken)?._generationPlanToken;
  const sameJob=!!record.pendingJobId&&backup._generationRecovery.jobId===record.pendingJobId;
  if(priorStamp?priorStamp!==stamp:!sameJob&&!equal(backup.recognition?.requestedLayers,layers))return null;
  const current=doc._generationStages?.id===record.id?doc._generationStages:record;
  const done=new Set(liveCompleted(doc,current.completed).map(n=>n._generationPlanIndex)),present=new Set(doc.nodes.map(n=>n.id)),discarded=new Set(doc._discardedGenerationIds||[]);
  const nodes=new Map();
  for(const n of backup.nodes||[]){
   const i=n._generationPlanIndex,layer=layers[i];
   if(!Number.isInteger(i)||!layer||done.has(i)||present.has(n.id)||discarded.has(n.id)||n._generationPlanToken!==stamp||n.name!==layer.name)continue;
   const expected=layer.layerType||'image';
   if(n.type!==expected&&!(layer.reuseOf!=null&&generationKind(layer)==='vector'&&n.type==='path'))continue;
   if(n.type==='image'&&!n.src||!n.id||n.versionArchived||n.pendingGeneration)continue;
   nodes.set(i,n);
  }
  return nodes.size?{...backup,nodes:[...nodes.values()]}:null;
 }
 async function opportunisticTaskRecovery(doc,env){
  const report={received:0,failed:0,analysis:false,waiting:[],uncertain:[],restored:0};
  for(const job of env.jobs||pendingGenerationJobs(doc)){
   if(!env.current())break;
   const receivedBefore=report.received;
   try{
    const value=await env.inspect(job.id,job.state);
    if(!env.current())break;
    const status=value.deliveryPending?'delivery-pending':value.status,output=value.result||value.partial;
    if(generationJobPending(status)&&job.state.kind!=='analysis')report.waiting.push(job);
    if(job.state.kind==='analysis'){
     if(status==='completed'&&value.result){await env.analysis?.(job.state,value.result);report.analysis=true;report.received++}
    }else if(output?.nodes?.length){
     const before=new Set(doc.nodes.map(n=>n.id));
     await env.receive(job.state,output,status==='completed',job.id);
     report.received++;
     report.restored+=doc.nodes.filter(n=>!before.has(n.id)).length;
    }
    if(!env.current())break;
    job.state.pendingStatus=status;
    if(generationJobTerminal(status)){
     job.state.terminalStatus=status;
     if(job.state.kind==='analysis'){
      for(const receipt of doc._assistantTaskHistory||[])if(receipt.pendingJobId===job.id){receipt.pendingStatus=status;receipt.terminalStatus=status}
     }else recordTerminalTask(doc,job.id,status);
    }
    if(report.received>receivedBefore)await env.save();
   }catch(error){
    report.failed++;
    if(job.state.kind!=='analysis')report.uncertain.push(job);
    env.warn?.(error);
   }
  }
  return report;
 }
 function unresolvedGeneration(doc){return generationStates(doc).some(s=>!s.detached&&(s.pendingJobId||s.blocked))}
 function continuationStage(doc,text,binding=null,attachment=null){if(binding||attachment||!/^(?:继续(?:(?:生成|拆分|拆)(?:其他的|剩下的|剩余的|其它的|其他|剩余)?)?|全部生成|全部一起生成|所有一起生成)[啊吧！!。\s]*$/.test(text.trim()))return null;const s=doc?._generationStages;if(!stageCurrent(doc,s))return null;const r=generationCounts(s.plan.layers,s.completed);const marks=s.scope.node?doc.nodes.find(n=>n.id===s.scope.node.id)?._sourceAnnotations:doc._sourceAnnotations;return (r.image||stageCoverage(marks,s.plan.layers,'image').missing.length)&&!r.vector&&!r.text?s:null}
 function generationStates(doc){return [doc?._assistantPendingTask,doc?._generationStages,...Object.values(doc?._generationStagesByType||{}),...Object.values(doc?._annotationScopeCaches||{}).flatMap(c=>[c?.stage,...Object.values(c?.stages||{})])].filter(Boolean)}
 function pendingGenerationJobs(doc){const jobs=new Map();for(const state of [...generationStates(doc),...(doc?._assistantTaskHistory||[])]){if(state.pendingJobId&&!state.terminalStatus&&!jobs.has(state.pendingJobId))jobs.set(state.pendingJobId,{id:state.pendingJobId,state});for(const job of state._retiredJobs||[])if(job.jobId&&!job.terminalStatus&&!jobs.has(job.jobId))jobs.set(job.jobId,{id:job.jobId,state});}return [...jobs.values()]}
 function assertNoPendingGeneration(doc){retirePendingGeneration(doc);return true}
 function retirePendingGeneration(doc){if(!doc)return 0;let count=0;doc._assistantTaskHistory||=[];for(const state of new Set(generationStates(doc))){if(state.detached||!state.blocked&&!state.pendingJobId&&!state._retiredJobs?.some(j=>!j.terminalStatus))continue;const copy=clone(state);copy.detached=true;copy.blocked=false;copy.detachedAt=new Date().toISOString();if(!copy.pendingJobId||!doc._assistantTaskHistory.some(s=>s.pendingJobId===copy.pendingJobId))doc._assistantTaskHistory.push(copy);if(state===doc._assistantPendingTask)delete doc._assistantPendingTask;else{state.pendingJobId=null;state.blocked=false;state._retiredJobs=[];delete state.pendingStatus;delete state.terminalStatus;}count++}return count}
 function storeGenerationStage(doc,schedule){doc._generationStages=clone(schedule);if(schedule.analysisStage){doc._generationStagesByType||={};doc._generationStagesByType[schedule.analysisStage]=clone(schedule)}}
 function selectAnnotationScope(doc,targetId){if(!doc)return;const current=Object.prototype.hasOwnProperty.call(doc,'_annotationActiveScope')?doc._annotationActiveScope:doc._generationStages?.scope?.node?.id||doc._annotationLayerPlan?.targetId||null;if(current===targetId)return;doc._annotationActiveScope=targetId;doc._annotationScopeCaches||={};const key=current||'$original';doc._annotationScopeCaches[key]={plans:clone(doc._annotationStagePlans||{}),stages:clone(doc._generationStagesByType||{}),plan:clone(doc._annotationLayerPlan||null),stage:clone(doc._generationStages||null)};const saved=doc._annotationScopeCaches[targetId||'$original'];doc._annotationStagePlans=clone(saved?.plans||{});doc._generationStagesByType=clone(saved?.stages||{});if(saved?.plan)doc._annotationLayerPlan=clone(saved.plan);else delete doc._annotationLayerPlan;if(saved?.stage)doc._generationStages=clone(saved.stage);else delete doc._generationStages;}
 function reconcileRetainedText(raw,kept=[]){const result=clone(raw),ids=new Map();result.nodes=result.nodes.map(n=>{const previous=kept.find(k=>k.index===n._generationPlanIndex);if(!previous)return n;ids.set(n.id,previous.node.id);return {...clone(previous.node),name:n.name,_generationPlanIndex:n._generationPlanIndex,_generationPlanToken:n._generationPlanToken}});for(const g of result.groups||[])g.children=g.children.map(id=>ids.get(id)||id);return result}

 function imageBatchMaximum(schedule,completed=[]){
  if(Array.isArray(schedule))schedule={plan:{layers:schedule},completed};const layers=schedule?.plan?.layers||[],images=layers.map((l,i)=>generationKind(l)==='image'?i:-1).filter(i=>i>=0),parents=new Map(images.map(i=>[i,i])),done=new Set((schedule?.completed||[]).map(n=>n._generationPlanIndex));
  const root=i=>{while(parents.get(i)!==i)i=parents.get(i);return i},join=(a,b)=>{if(parents.has(a)&&parents.has(b))parents.set(root(b),root(a))};
  // Ordinary generation uses only registered plan links. Annotation prose is
  // not a resource identity and must never disable otherwise available images.
  if(Array.isArray(schedule?.resourceStats?.groups)){for(const group of schedule.resourceStats.groups){const positions=(group.positions||[]).filter(i=>parents.has(i));for(const i of positions.slice(1))join(positions[0],i)}}
  else for(const i of images)if(Number.isInteger(layers[i].reuseOf))join(i,layers[i].reuseOf);
  return new Set(images.filter(i=>!done.has(i)).map(root)).size;
 }
 function imageBatchDisplay(view,marks,completed=[]){
  const plan=view?.plan;
  if(!plan?.layers?.length){const items=(marks?.items||[]).filter(i=>i.layerType==='image'&&i.purpose!=='remove'&&i.strokes?.length),keys=new Set(items.map((i,index)=>i.reuseKey&&i.reuseEvidence?'reuse:'+i.reuseKey:'item:'+index));return {maximum:keys.size,emptyLabel:'待分析'}}
  const schedule=view.bound||view.history||{plan,completed:[]},maximum=imageBatchMaximum({...schedule,plan,completed}),total=imageBatchMaximum({plan,completed:[]});
  return {maximum,emptyLabel:view.needsReview?'待重新核对':view.missing?'待补齐方案':total>0&&!maximum?'图片已生成':'暂无图片方案'};
 }
 function batchOptions(maximum,value='4'){const max=Math.max(0,Math.min(128,Math.trunc(Number(maximum))||0)),n=Number(value),selected=!max?'':String(value)==='0'?'0':String(Math.max(1,Math.min(max,Number.isInteger(n)&&n>0?n:4)));return {maximum:max,selected,disabled:!max,options:max?[...Array.from({length:max},(_,i)=>i+1),0]:[]}}
 // Keep the explicit preference separate from a select temporarily clamped by a partial plan.
 function createImageBatchChoice(){const choices=new Map();return {select(key,value){const n=Number(value);if(Number.isInteger(n)&&n>=0&&n<=128)choices.set(key,String(n))},freeze:key=>choices.get(key)||'4',view(key,maximum){return batchOptions(maximum,choices.get(key)||'4')}}}
 function imageBatchRequestLimit(schedule,requested){const indices=regenerationImageIndices(schedule);if(indices?.length){const active=new Set(indices),excluded=(schedule.plan?.layers||[]).flatMap((_,i)=>active.has(i)?[]:[{_generationPlanIndex:i}]),maximum=imageBatchMaximum({...schedule,completed:[...(schedule.completed||[]),...excluded]});return imageBatchLimit(maximum,schedule._imageRegeneration?.normalMode?requested:schedule._imageRegeneration?.batchSize||requested)}return imageBatchLimit(imageBatchMaximum(schedule),requested)}
 function imageBatchLimit(remaining,value){const maximum=batchOptions(remaining).maximum,n=Number(value);return n===0?maximum:Number.isInteger(n)&&n>0?Math.min(maximum,n):Math.min(4,maximum)}
 function restoreGenerationArrangement(doc){
  if(!doc?._annotationActiveScope)return false;
  const hasPlan=value=>!!value?.plan?.layers?.length,hasCurrent=hasPlan(doc._generationStages)||Object.values(doc._generationStagesByType||{}).some(hasPlan)||doc._annotationLayerPlan?.layers?.length;
  const marks=doc.nodes?.find(n=>n.id===doc._annotationActiveScope)?._sourceAnnotations;
  if(hasCurrent||(marks?.items||[]).some(i=>i.strokes?.length))return false;
  const original=doc._annotationScopeCaches?.$original;
  if(!hasPlan(original?.stage)&&!Object.values(original?.stages||{}).some(hasPlan)&&!original?.plan?.layers?.length)return false;
  selectAnnotationScope(doc,null);return true;
 }
 function unclassifiedMarks(doc,marks,scopeId){
  const display=window.ShijieOriginalAnnotations?.analyzedDisplay(doc,marks,scopeId);
  return (display?.items||marks?.items||[]).filter(item=>item.purpose!=='remove'&&item.strokes?.length&&!item._analyzed&&!['vector','text','image'].includes(item.layerType));
 }
 function backedUpPartial(scene,savedJobId,shared){
  if(!savedJobId||scene?._assistantJobId!==savedJobId)return false;
  return !!(scene._generationRecoveryId&&scene._generationRecoveryVersion)||(shared&&scene._sessionId===savedJobId);
 }
 function stageForKind(doc,kind,active){return active&&(!active.analysisStage||active.analysisStage===kind)&&active.plan?.layers?.some(l=>generationKind(l)===kind)?active:doc?._generationStagesByType?.[kind]}
 function imageRegenerationGroups(schedule){
  const layers=schedule.plan.layers,images=layers.map((l,i)=>generationKind(l)==='image'?i:-1).filter(i=>i>=0),allowed=new Set(images),groups=[],claimed=new Set();
  if(schedule.resourceStats?.groups){for(const group of schedule.resourceStats.groups){if(!Array.isArray(group.positions)||!group.positions.length||new Set(group.positions).size!==group.positions.length||!group.positions.includes(group.masterIndex)||group.positions.some(i=>!Number.isInteger(i)||!allowed.has(i)||claimed.has(i)))throw Error('同款对应关系不完整，请先准备图片方案');for(const i of group.positions)claimed.add(i);groups.push([...group.positions])}if(claimed.size!==images.length)throw Error('同款对应关系不完整，请先准备图片方案')}
  else{const parents=new Map(images.map(i=>[i,i]));function root(i,seen=new Set()){if(seen.has(i)||!parents.has(i))throw Error('旧同款方案无法对应，请先准备图片方案');seen.add(i);const ref=layers[i].reuseOf;return ref==null?i:root(ref,seen)}for(const i of images){const r=root(i);let group=groups.find(g=>g.root===r);if(!group){group=[];group.root=r;groups.push(group)}group.push(i)}}
  return groups;
 }
 function prepareImageRegeneration(doc,schedule,selectionIds=[],limit){
  if(!stageCurrent(doc,schedule))throw Error('原图、标注或方案已改变，请先准备图片方案');
  const done=new Map(),live=new Map((doc.nodes||[]).map(n=>[n.id,n]));for(const node of schedule.completed||[]){const i=node._generationPlanIndex;if(!Number.isInteger(i)||!schedule.plan.layers[i]||done.has(i))throw Error('旧结果无法唯一对应方案，请先准备图片方案');done.set(i,node)}
  if(schedule.previousPlan?.completed?.some(n=>![...done.values()].some(current=>current.id===n.id)))throw Error('旧结果尚未映射当前方案，请先准备图片方案');
  const oldFor=i=>{const completed=done.get(i),entry=schedule._imageRegeneration?.entries?.find(e=>e.index===i),ids=completed?[completed.id]:entry?.oldIds||[];return ids.filter(id=>{const n=live.get(id);return n?.type==='image'&&!n.versionArchived})};
  const groups=imageRegenerationGroups(schedule),images=groups.flat(),wanted=new Set();
  if(selectionIds.length){for(const id of selectionIds){const matches=images.filter(i=>oldFor(i).includes(id));if(matches.length!==1)throw Error('所选图片无法唯一对应旧方案，请先准备图片方案');wanted.add(matches[0])}}
  else for(const i of images)if(oldFor(i).length)wanted.add(i);
  if(!wanted.size)throw Error('没有可重新生成的已有图片，请先准备图片方案');
  let queue=groups.filter(group=>group.some(i=>wanted.has(i))).map(group=>[...group]),queueEntries=queue.flat().map(index=>{const oldIds=oldFor(index);return {index,oldIds}});
  const previous=schedule._imageRegeneration,pending=previous?.version===2?regenerationImageIndices({...schedule,_imageRegeneration:{...previous,normalMode:false}})||[]:[];
  const selectedResources=queue.length;
  if(previous?.version===2&&(pending.length||previous.remainingGroups?.length)){
   const pendingSet=new Set(pending),completedNew=i=>{const entry=previous.entries.find(e=>e.index===i),node=done.get(i);return !!node&&!!entry?.oldIds.length&&!entry.oldIds.includes(node.id)};
   const waiting=[...groups.map(group=>group.filter(i=>pendingSet.has(i))).filter(group=>group.length),...(previous.remainingGroups||[]).map(group=>group.filter(i=>!completedNew(i))).filter(group=>group.length)];
   if(selectionIds.length){const chosen=queue.map(group=>group.some(i=>wanted.has(i)&&done.has(i))?group:group.filter(i=>!completedNew(i))).filter(group=>group.length),chosenIndices=new Set(chosen.flat()),records=new Map(previous.entries.map(e=>[e.index,clone(e)]));for(const entry of queueEntries)if(chosenIndices.has(entry.index))records.set(entry.index,entry);queue=[...chosen,...waiting.filter(group=>!group.some(i=>chosenIndices.has(i)))];queueEntries=[...records.values()]}else{queue=waiting;queueEntries=clone(previous.entries)}
   if(new Set(queue.flat()).size!==queue.flat().length||queue.flat().some(i=>!images.includes(i)))throw Error('待重新生成队列无法对应方案，请重新选择图片');
  }
  else if(queueEntries.some(e=>done.has(e.index)&&e.oldIds.length!==1))throw Error('旧图片缺失或无法唯一对应，请先准备图片方案');
  if(!queue.length)throw Error('本轮重新生成已经完成，可重新选择图片开始新一轮');
  const totalResources=queue.length,batchSize=Math.max(1,Math.min(totalResources,limit==='all'?totalResources:Number.isFinite(Number(limit))?Math.trunc(Number(limit)):Math.min(selectionIds.length?selectedResources:previous?.batchSize||4,totalResources))),picked=queue.slice(0,batchSize),indices=picked.flat().sort((a,b)=>a-b),entries=indices.map(index=>clone(queueEntries.find(e=>e.index===index)||{index,oldIds:oldFor(index)}));
  return {projectId:doc._projectId,stageId:schedule.id,selectionIds:[...selectionIds],indices,entries,queueEntries,remainingGroups:queue.slice(batchSize),batchSize,totalResources,resources:picked.length,positions:indices.length};
 }
 function selectedImageRegeneration(doc,ids){const node=ids.length===1&&doc?.nodes?.find(n=>n.id===ids[0]);if(!node||node.type!=='image'||!node._generationTask||node.provenance==='source-reference'||node.versionArchived)throw Error('请只选择一张已生成的图片，不包含导入原图');const schedule=stageForKind(doc,'image',doc._generationStages);return prepareImageRegeneration(doc,schedule,ids)}
 function applyImageRegeneration(doc,proposal){
  const schedule=stageForKind(doc,'image',doc._generationStages);if(!schedule||schedule.id!==proposal.stageId||doc._projectId!==proposal.projectId||!equal(prepareImageRegeneration(doc,schedule,proposal.selectionIds,proposal.batchSize),proposal))throw Error('工程或重生范围已改变，请重新选择图片');
  const next=clone(schedule),indices=new Set(proposal.indices),prior=next._imageRegeneration?.entries||[];next.completed=next.completed.filter(n=>!indices.has(n._generationPlanIndex));const entries=new Map(prior.map(e=>[e.index,e]));for(const entry of proposal.queueEntries||proposal.entries)entries.set(entry.index,clone(entry));next._imageRegeneration={version:2,indices:[...proposal.indices],remainingGroups:clone(proposal.remainingGroups||[]),batchSize:proposal.batchSize||proposal.resources,entries:[...entries.values()]};delete next.previousPlan;next.reviewWarnings=(next.reviewWarnings||[]).filter(w=>!indices.has(w.index));next.error=null;
  storeGenerationStage(doc,next);for(const saved of [doc._annotationLayerPlan,doc._annotationStagePlans?.[next.analysisStage]])if(saved&&equal(saved.layers,next.plan.layers))delete saved.previousPlan;doc._partial=true;return next;
 }
 function regenerationImageIndices(schedule){if(!schedule?._imageRegeneration)return null;const done=new Set((schedule.completed||[]).map(n=>n._generationPlanIndex));return (schedule._imageRegeneration.normalMode?schedule._imageRegeneration.normalIndices||[]:schedule._imageRegeneration.indices).filter(i=>!done.has(i))}
 function originalImagePendingIndices(schedule){const done=new Set((schedule?.completed||[]).map(n=>n._generationPlanIndex)),regenerated=new Set((schedule?._imageRegeneration?.entries||[]).map(e=>e.index));return (schedule?.plan?.layers||[]).map((l,i)=>generationKind(l)==='image'&&!done.has(i)&&!regenerated.has(i)?i:-1).filter(i=>i>=0)}
 function regenerationResourcesLeft(schedule){const record=schedule?._imageRegeneration;if(!record)return 0;const pending=regenerationImageIndices({...schedule,_imageRegeneration:{...record,normalMode:false}})||[],set=new Set(pending);return imageRegenerationGroups(schedule).filter(g=>g.some(i=>set.has(i))).length+(record.remainingGroups||[]).length}
 function allAnnotatedStagesComplete(doc){if(!doc?._annotationLayerPlan?.analysisStage)return !doc?._partial;const marks=doc._annotationLayerPlan.annotations||doc._sourceAnnotations;return ['vector','text','image'].every(k=>{if(!(marks?.items||[]).some(i=>i.layerType===k&&i.purpose!=='remove'&&i.strokes?.length))return true;const state=doc._generationStages?.analysisStage===k?doc._generationStages:doc._generationStagesByType?.[k];return state&&stageCurrent(doc,state)&&!stageCoverage(marks,state.plan.layers,k).missing.length&&state.completed.length===state.plan.layers.length&&!state.reviewWarnings?.length})}
 function stageFrameCurrent(doc,state){return !!doc&&!!state&&state.version===1&&doc._projectId===state.projectId&&(doc.comparisonSource||doc.source||doc.originalSource)===state.bindingSource&&doc.width===state.bindingWidth&&doc.height===state.bindingHeight&&(!state.scope.node||doc.nodes.find(n=>n.id===state.scope.node.id)?.src===state.scope.image)}
 function stageCurrent(doc,state){if(!stageFrameCurrent(doc,state))return false;const annotations=state.scope.node?doc.nodes.find(n=>n.id===state.scope.node.id)?._sourceAnnotations:doc._sourceAnnotations;if(!annotationStageEqual(annotations||null,state.bindingAnnotations,state.analysisStage))return false;const boundPlan=state.analysisStage?doc._annotationStagePlans?.[state.analysisStage]:doc._annotationLayerPlan;if(state.annotated&&(!boundPlan||!equal(boundPlan.layers,state.plan.layers)))return false;return true}
 function recoverStageState(current,next,schedule,snapshot,task){
  if(!current||current._projectId!==schedule.projectId)throw Error('工程已切换，原任务结果仍保留');
  const bound=stageCurrent(current,schedule),anchor=current.nodes[0],moved=anchor&&next.nodes.find(n=>n.id===anchor.id);
  schedule.completed=clone(snapshot.nodes).filter(n=>!current._discardedGenerationIds?.includes(n.id));
  schedule.dx=(task.dx||0)+(moved?moved.x-anchor.x:0);schedule.dy=(task.dy||0)+(moved?moved.y-anchor.y:0);
  if(bound){schedule.bindingSource=next.comparisonSource||next.source||next.originalSource;schedule.bindingWidth=next.width;schedule.bindingHeight=next.height;schedule.bindingAnnotations=clone((schedule.scope.node?next.nodes.find(n=>n.id===schedule.scope.node.id)?._sourceAnnotations:next._sourceAnnotations)||null)}
  else{
   // Explicit recovery is append-only. Never discard paid output merely because
   // source annotations changed, and never rebind an old plan to new marks.
   schedule.detached=true;next._partial=true;
   const existing=new Set(current.nodes.map(n=>n.id));
   for(const n of next.nodes)if(!existing.has(n.id)){n.review=true;n.reviewIssue='基于生成时原图及标注的已完成素材；当前参考已变化，请校对';}
   next._generationRecoveryNotice='原图或标注已变化，旧任务素材已独立加入，未覆盖当前图层；需要校对。';
  }
  next._generationStages=clone(schedule);return next;
 }
 function createGenerationTypeFilter(root,onSelect){
  const buttons=()=>Array.from(root.querySelectorAll('.layer-filters [data-filter]'));
  return {value:()=>buttons().find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.filter||'all',select(kind){if(!['all','vector','text','image'].includes(kind))return false;const button=buttons().find(b=>b.dataset.filter===kind);if(!button||button.disabled)return false;button.click();if(kind!=='all')onSelect(kind);return true}};
 }
 function annotationOrderFor(doc,scopeId=null){const A=window.ShijieAnnotationOrder,marks=scopeId?doc?.nodes?.find(n=>n.id===scopeId)?._sourceAnnotations:doc?._sourceAnnotations,order=doc?._annotationOrders?.[scopeId||'$original'];return A?.valid(order,marks,scopeId)?order:null}
 function layoutReview(node){const r=node.registration,status=r?.status,issues=[];if(node.type==='image'){if(status==='estimated')issues.push('位置为估算');else if(status!=='aligned'&&node.provenance!=='manual')issues.push('位置待校对');if(node.positionReviewRequired&&!issues.length)issues.push('位置待校对');if(node.boundaryReviewRequired)issues.push('完整边缘待校对')}if(node._layoutReview?.order==='conflict')issues.push('层序与现有图层冲突');else if(node._layoutReview?.order!=='confirmed')issues.push('层序待确认');return {position:node.type==='image'?(status==='aligned'?'aligned':status==='estimated'?'estimated':'pending'):'native',order:node._layoutReview?.order||'pending',issues}}
 function rejectedImageDownload(value){return value&&/^data:image\/png;base64,[a-z0-9+/=\s]+$/i.test(value.src||'')?{src:value.src,name:String(value.name||'未应用图片').replace(/[\\/:*?"<>|]/g,'_').replace(/\.png$/i,'')+'.png',reason:String(value.reason||'结构校验失败')}:null}
 function createChatViewport(log){
  let lastOwner=null,lastSignature=null,initialized=false;
  return {update(owner,signature,draw){
   if(initialized&&owner===lastOwner&&signature===lastSignature)return false;
   const top=log.scrollTop,follow=!initialized||owner!==lastOwner||log.scrollHeight-log.clientHeight-top<=48;
   draw();log.scrollTop=follow?log.scrollHeight:top;
   initialized=true;lastOwner=owner;lastSignature=signature;return true;
  }};
 }
 function annotationObjectReport(doc){
  const A=window.ShijieOriginalAnnotations,targetId=doc?._annotationActiveScope||null,marks=A?.marksFor(doc,targetId?[targetId]:[]);
  if(!marks)return {items:[],issues:[],targetId};
  const candidate=doc?._annotationLayerPlan,valid=!!candidate&&(candidate.targetId||null)===targetId&&!!marks.sourceHash&&candidate.annotations?.sourceHash===marks.sourceHash&&annotationStageEqual(candidate.annotations,marks,candidate.analysisStage),plan=valid?candidate:null;
  const display=A.analyzedDisplay(doc,marks,targetId),issues=(plan?.issues||[]).map(issue=>[issue.name,issue.reason||issue.message].filter(Boolean).join('：'));
  return {targetId,valid,issues,items:(marks.items||[]).filter(item=>item.strokes?.length).map(item=>{
   const number=A.colorNumber(item.color,marks),shown=display.items.find(i=>i.color===item.color)||item,layers=(plan?.layers||[]).filter(layer=>textNumber(layer)===number),nodes=(doc.nodes||[]).filter(node=>node.annotationNumber===number&&node._generationScope===(targetId||'$original')&&!node.pendingGeneration&&!node.versionArchived),status=[];
   if(item.purpose==='remove')status.push('移除图中内容');
   status.push('自动标注分类');status.push(layers.length?'已准备执行方案':'未准备执行方案');
   if(nodes.length){status.push('有结果未验收，不代表已落实当前要求');status.push(...new Set(nodes.flatMap(node=>[...layoutReview(node).issues,...(node.reviewIssue?[node.reviewIssue]:[])])));}else if(item.purpose!=='remove')status.push('尚无当前作用域结果');
   if(candidate&&!valid)status.push('原方案已失效或来源不匹配');
   const details=[{name:'自动标注依据（分类说明，不代表已生成）',instruction:'',reviewNote:shown.planNote||item.planNote||'此记录未记录拆分、整体保留、另拆对象与待确认依据；不能据分类推断原因。',reuseEvidence:shown.reuseEvidence||item.reuseEvidence||''},...layers.map(layer=>({name:'当前执行方案：'+(layer.name||''),instruction:layer.instruction||'',reviewNote:layer.reviewNote||''}))];
   for(const node of nodes){const instruction=node.extractionBrief||node.registration?.targetBox?.extractionBrief||node._repairNotes?.join('；');if(instruction)details.push({name:'已有图片当时执行要求（仅供对照，不是当前方案）：'+(node.name||''),instruction,reviewNote:node.reviewIssue||'尚未视觉验收'});}
   return {number,name:shown.label||item.label||'未命名对象',kind:layers.length?[...new Set(layers.map(generationKind))].join('/'):(shown.layerType||'auto'),status:status.join(' · '),details};
  })};
 }
 function layoutSummary(doc){const nodes=(doc?.nodes||[]).filter(n=>n._generationTask&&!n.versionArchived),pending=nodes.filter(n=>layoutReview(n).issues.length);return {total:nodes.length,pending:pending.length,text:pending.length?'已放入'+nodes.length+'层，'+pending.length+'层位置或层序待校对':nodes.length?'已放入'+nodes.length+'层，位置与层序检查通过':''}}
 async function ensureAnnotationOrder(owner,scopeIds=[],onProgress=()=>{},isCurrent=()=>true,env){
  if(!env?.get)throw Error('层级分析缺少当前工程上下文');
  const A=window.ShijieAnnotationOrder;if(!A)throw Error('层级模块未加载，当前结果保留，请在任务结束后刷新');
  const scope=ShijieOriginalAnnotations.scopeNode(owner,scopeIds),scopeId=scope?.id||null,marks=await ShijieOriginalAnnotations.verifiedPayload(owner,scopeIds);if(!marks)return null;
  const cached=annotationOrderFor(owner,scopeId);if(cached)return cached;
  const signature=A.signature(marks,scopeId),manifest=A.manifest(marks);if(!manifest.length)return null;
  let record;if(manifest.length===1)record=A.parseReply({relations:[],uncertain:[]},marks);else{
   onProgress('正在确定标注对象的前后遮挡关系…');const body=context(clone(owner),scopeIds,[{role:'user',content:'本次只记录现有标注对象的前后遮挡关系，不分类、不生成、不修改图片或图层。返回action=discuss，layers=[]，nextStep=none，choices=[]。reply必须只包含JSON字符串：{"relations":[{"above":上层原编号,"below":下层原编号}],"uncertain":[无法确定前后的对象原编号]}。按原图实际遮挡确定前后，不按编号、生成顺序或图片文字矢量类型排序。不相交对象无需强加关系；重叠但无法确认时写uncertain，不编造。使用随请求提供的sourceAnnotations清单及原标注编号，不重编号。'}],env.provider,env.model);delete body.layerPlan;
   const result=await (env.request||ShijieSmartSplit.assistant)(body,(_v,message)=>onProgress(message||'正在确定前后遮挡关系…'));if(result.action!=='discuss'||result.layers?.length)throw Error('层级分析未返回独立遮挡关系，尚未开始生成');record=A.parseReply(result.reply,marks);
  }
  const live=env.get(),current=ShijieOriginalAnnotations.payload(live,scopeIds);if(!isCurrent()||live!==owner||A.signature(current,scopeId)!==signature)throw Error('原图或标注已改变，层级结果未应用；未开始生成');
  // Unresolved overlapping pairs remain explicit warnings rather than invented type order.
  for(let i=0;i<manifest.length;i++)for(let j=i+1;j<manifest.length;j++){const a=manifest[i],b=manifest[j],x=a.bounds,y=b.bounds;if(Math.min(x.x+x.width,y.x+y.width)>Math.max(x.x,y.x)&&Math.min(x.y+x.height,y.y+y.height)>Math.max(x.y,y.y)&&A.compare(record,a.number,b.number)===null)for(const n of [a.number,b.number])if(!record.uncertain.includes(n))record.uncertain.push(n)}
  record.signature=signature;record.sourceHash=marks.sourceHash;owner._annotationOrders||={};owner._annotationOrders[scopeId||'$original']=clone(record);env.changed?.();return record;
 }
 function generationOrder(node,task){
  const states=[task.base?._generationStages,...Object.values(task.base?._generationStagesByType||{})].filter(Boolean),state=states.find(s=>s.id===node._generationTask),layer=state?.plan?.layers?.[node._generationPlanIndex]||node;
  const scope=node._generationScope??state?.scope?.node?.id??(node._generationTask===task.groupId?task.scope.node?.id:null)??'$original',name=String(layer.name||node.name||''),type=layer.layerType||node.type;
  const role=layer.assetKind==='background'||node.assetKind==='background'?0:/底板|底框|底色|面板|轨道|容器|圆底|胶囊底|按钮底/.test(name)?1:type==='text'?3:2;
  return {scope,role};
 }
 function insertGenerationNode(nodes,item,task,groups=[],incoming=[]){
  if(!task.phased){nodes.push(item);return}
  item._generationScope=task.scope.node?.id||'$original';const order=generationOrder(item,task),A=window.ShijieAnnotationOrder,confirmed=annotationOrderFor(task.base,task.scope.node?.id||null),number=A?.numberForNode(item,task);if(number)item.annotationNumber=number;item._layoutReview={order:confirmed&&number&&!confirmed.uncertain.includes(number)?'confirmed':'pending'};let lower=-1,upper=nodes.length;
  nodes.forEach((n,i)=>{if(!n._generationTask||n.versionArchived||n.hidden||n.visible===false)return;const other=generationOrder(n,task);if(other.scope!==order.scope)return;
   if(confirmed&&A){const otherNumber=A.numberForNode(n,task),relative=A.compare(confirmed,number,otherNumber);if(relative===1){lower=Math.max(lower,i);return}if(relative===-1){upper=Math.min(upper,i);return}if(number!==otherNumber){item._layoutReview.order='pending';return;}}
   if(!confirmed){const otherNumber=A?.numberForNode(n,task);if(!number||number!==otherNumber)return;}
   if(n._generationTask===task.groupId){if(n._generationPlanIndex<item._generationPlanIndex)lower=Math.max(lower,i);else if(n._generationPlanIndex>item._generationPlanIndex)upper=Math.min(upper,i);return}
   return;
  });
  // Insert only the new layer: never sort/reposition a user's existing layers.
  if(upper<=lower)item._layoutReview.order='conflict';let at=upper<nodes.length&&upper>lower?upper:lower>=0?lower+1:nodes.length;
  const incomingMap=new Map(incoming.map(g=>[g.id,g])),groupMap=new Map(groups.map(g=>[g.id,g])),descendants=(g,map,seen=new Set())=>{if(seen.has(g.id))return [];seen.add(g.id);return (g.children||[]).flatMap(id=>map.has(id)?descendants(map.get(id),map,seen):[id])},targetGroups=new Set(incoming.filter(g=>descendants(g,incomingMap).includes(item.id)).map(g=>task.groupId+'-'+g.id));
  for(let pass=0;pass<=groups.length;pass++){let moved=false;for(const group of groups){if(targetGroups.has(group.id))continue;const members=new Set(descendants(group,groupMap)),indices=nodes.map((n,i)=>members.has(n.id)?i:-1).filter(i=>i>=0);if(!indices.length)continue;const first=Math.min(...indices),last=Math.max(...indices);if(at>first&&at<=last){const candidates=[first,last+1].filter(i=>i>lower&&i<=upper);if(!candidates.length){at=nodes.length;item._layoutReview.order='conflict';break}at=candidates.sort((a,b)=>Math.abs(a-at)-Math.abs(b-at))[0];moved=true}}if(!moved)break;if(pass===groups.length){at=nodes.length;item._layoutReview.order='conflict'}}
  nodes.splice(at,0,item);item._layoutReview={...item._layoutReview,...layoutReview(item)};
 }
 function repairedGenerationOrder(doc){
  const nodes=doc.nodes.filter(n=>n._generationTask&&!n.versionArchived&&!n.hidden&&n.visible!==false),task={base:doc,scope:{node:null}},edges=nodes.map(()=>new Set()),degree=nodes.map(()=>0);
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
   const a=nodes[i],b=nodes[j],x=generationOrder(a,task),y=generationOrder(b,task);if(x.scope!==y.scope)continue;
   let first=-1,last=-1;const A=window.ShijieAnnotationOrder,confirmed=annotationOrderFor(doc,x.scope==='$original'?null:x.scope),relative=confirmed&&A?A.compare(confirmed,A.numberForNode(a,task),A.numberForNode(b,task)):null;
   if(relative===1){first=j;last=i}else if(relative===-1){first=i;last=j}else continue;
   if(first>=0&&!edges[first].has(last)){edges[first].add(last);degree[last]++}
  }
  const ordered=[],used=new Set();while(ordered.length<nodes.length){const next=degree.findIndex((n,i)=>n===0&&!used.has(i));if(next<0)throw Error('原方案层序存在冲突，已保留当前层序，请先核对分组和遮挡关系');used.add(next);ordered.push(nodes[next]);for(const index of edges[next])degree[index]--}
  const ids=new Set(nodes.map(n=>n.id));let index=0;const result=doc.nodes.map(n=>ids.has(n.id)?ordered[index++]:n),groups=new Map((doc.groups||[]).map(g=>[g.id,g])),leaves=(id,seen=new Set())=>{if(seen.has(id))throw Error('分组存在循环');const g=groups.get(id);if(!g)return [id];return g.children.flatMap(child=>leaves(child,new Set([...seen,id])))};for(const g of groups.values()){const positions=leaves(g.id).map(id=>result.findIndex(n=>n.id===id)).filter(i=>i>=0);if(positions.length&&Math.max(...positions)-Math.min(...positions)+1!==positions.length)throw Error('遮挡关系与已有分组冲突，层序保持不变，请先调整分组')}return result;
 }
 function mergeGeneratedLayers(current,task,result){
  if(!current||current._projectId!==task.base._projectId)throw Error('已切换工程，生成结果保留在原批次记录');
  if(task.regeneration&&!stageCurrent(current,task.regenerationStage||task.base._generationStages))throw Error('原图、标注或方案已改变，重生结果未覆盖旧图片');
  const next=clone(current),scope=task.scope,source=scope.node;
  if(task.action==='outpaint'&&source){const live=current.nodes.find(n=>n.id===source.id);if(!live||['src','width','height','rotation','displayMask','layerStyle'].some(key=>!equal(live[key],source[key]))||live.x!==source.x+(task.dx||0)||live.y!==source.y+(task.dy||0))throw Error('所选背景内容或尺寸已改变，生成结果未叠加；请从任务记录查看已完成结果')}
  const fresh=result.nodes.filter(n=>!task.seen.has(n.id)).map(n=>{const item=clone(n);if(source){const sx=source.width/scope.width,sy=source.height/scope.height;item.x=source.x+(item.x-(scope.offsetX||0))*sx;item.y=source.y+(item.y-(scope.offsetY||0))*sy;if(item.type==='path'){if(!window.ShijieScene?.resizePath)throw Error('矢量缩放模块尚未就绪');ShijieScene.resizePath(item,item.width*sx,item.height*sy)}else{item.width*=sx;item.height*=sy}if(item.type==='text'){item.fontSize*=sy;if(item.lineHeight)item.lineHeight*=sy;if(item.fitWidth)item.fitWidth*=sx}if(item.radius)item.radius*=sx;for(const fx of Object.values(item.layerStyle||{}))if(fx&&typeof fx==='object'){if(typeof fx.size==='number')fx.size*=sx;if(typeof fx.distance==='number')fx.distance*=sx}}item.x+=(task.dx||0);item.y+=(task.dy||0);item._generationTask=task.groupId;return item});
  if(!task.appendOnly&&!task.started&&fresh.length){
   const originals=new Set(source?[source.id]:task.base.nodes.filter(n=>n.provenance==='source-reference'||n.src&&!n._generationTask&&(n.src===scope.image||n.src===task.base.originalSource)).map(n=>n.id));
   for(const n of next.nodes)if(originals.has(n.id)){n.visible=false;n.hidden=true;n.locked=true;}
   // Keep all original pixels in the bottom layers for comparison and recovery.
   next.nodes=[...next.nodes.filter(n=>originals.has(n.id)),...next.nodes.filter(n=>!originals.has(n.id))];
   task.started=true;
  }
  const incomingGroups=(result.groups||[]).filter(group=>!/^annotation-group-\d+$/.test(group.id));
  for(const item of fresh){insertGenerationNode(next.nodes,item,task,next.groups||[],incomingGroups);const entry=task.regeneration?.indices?.includes(item._generationPlanIndex)&&task.regeneration.entries?.find(e=>e.index===item._generationPlanIndex),planned=task.plan?.layers?.[item._generationPlanIndex];if(entry&&item.type==='image'&&item.src&&item.generationRecord?.actualImageGeneration===true&&item.provenance!=='source-crop-fallback'&&planned?.name===item.name){task.regenerationDelivered=true;task.regenerationDeliveredIds=[...new Set([...(task.regenerationDeliveredIds||[]),item.id])];for(const old of next.nodes)if(entry.oldIds.includes(old.id)&&old.id!==item.id){old.versionArchived=true;old.visible=false;old.hidden=true;}}}
  for(const n of result.nodes)task.seen.add(n.id);
  next.groups||=[];const freshIds=new Set(fresh.map(n=>n.id));for(const group of incomingGroups){const id=task.groupId+'-'+group.id,children=group.children.filter(id=>freshIds.has(id));if(!children.length)continue;const existing=next.groups.find(g=>g.id===id);if(existing){for(const child of children.filter(id=>!existing.children.includes(id))){const order=next.nodes.findIndex(n=>n.id===child),at=existing.children.findIndex(id=>next.nodes.findIndex(n=>n.id===id)>order);existing.children.splice(at<0?existing.children.length:at,0,child)}}else next.groups.push({...clone(group),id,children});}
  if(!task.appendOnly){next.recognition={...(next.recognition||{}),...clone(result.recognition||{}),assistantDirected:true};next._partial=true;}
  return next;
 }
 // Grow for this delivery only. Old objects outside a manually cropped canvas
 // must not cause an unrelated generation to undo that crop.
 async function growGeneratedScene(next,freshIds,grow){
  if(!freshIds.length)return next;
  const fresh=new Set(freshIds),bounded=clone(next),visibility=new Map(next.nodes.map(n=>[n.id,{hidden:n.hidden,visible:n.visible,versionArchived:n.versionArchived}]));
  for(const n of bounded.nodes)if(!fresh.has(n.id))n.hidden=true;
  await grow(bounded);
  for(const n of bounded.nodes){const saved=visibility.get(n.id);for(const key of ['hidden','visible','versionArchived']){if(saved[key]===undefined)delete n[key];else n[key]=saved[key]}}
  Object.assign(next,bounded);return next;
 }
 function createLayerReceiver(env,task){
  return async function receive(result,complete=false){
   if(!result?.nodes?.length)return;
   if(!complete&&result.nodes.every(n=>task.seen.has(n.id)))return;
   if(env.prepare)result=await env.prepare(result,task.seen);
   for(let attempt=0;attempt<4;attempt++){
    const current=env.get(),before=clone(current),draft={...task,seen:new Set(task.seen)};
    const next=mergeGeneratedLayers(current,draft,result);
    let dx=0,dy=0;
    if(env.grow){const anchor=next.nodes[0],x=anchor?.x,y=anchor?.y;await env.grow(next,result.nodes.filter(n=>!task.seen.has(n.id)).map(n=>n.id));if(anchor){const moved=next.nodes.find(n=>n.id===anchor.id);dx=moved.x-x;dy=moved.y-y}}
    // Async image padding may overlap a user's drag. Rebase on the newest scene,
    // never overwrite the drag and never use the current selection as task identity.
    if(env.get()!==current||!equal(current,before))continue;
    if(complete&&!result._partial&&!task.appendOnly)next._partial=false;
    if(window.ShijieAnnotationOrder){const scopeId=task.scope.node?.id||null,oldOrder=annotationOrderFor(current,scopeId),nextMarks=scopeId?next.nodes.find(n=>n.id===scopeId)?._sourceAnnotations:next._sourceAnnotations;if(oldOrder&&nextMarks){next._annotationOrders||={};next._annotationOrders[scopeId||'$original']={...clone(oldOrder),signature:window.ShijieAnnotationOrder.signature(nextMarks,scopeId)}}}
    await env.commit(current,next);
    Object.assign(task,draft,{dx:(task.dx||0)+dx,dy:(task.dy||0)+dy});
    if(complete&&!task.appendOnly&&!task.scope.node&&(!task.regeneration||task.regenerationDelivered))env.completed?.();
    await env.save(complete);
    return;
   }
   throw Error('正在连续编辑，结果已保留，回到原工程可以继续接收');
  };
 }
 function generatedAlphaBounds(data,width,height){
  let left=width,top=height,right=0,bottom=0;
  let edgeLeft=width,edgeTop=height,edgeRight=0,edgeBottom=0;
  let coreLeft=width,coreTop=height,coreRight=0,coreBottom=0,opaque=0,nonzero=0,edgeCount=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const alpha=data[(y*width+x)*4+3];
   if(!alpha)continue;
   nonzero++;left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=Math.max(bottom,y+1);
   if(alpha<8)continue;
   edgeCount++;edgeLeft=Math.min(edgeLeft,x);edgeTop=Math.min(edgeTop,y);edgeRight=Math.max(edgeRight,x+1);edgeBottom=Math.max(edgeBottom,y+1);
   if(alpha<200)continue;
   opaque++;coreLeft=Math.min(coreLeft,x);coreTop=Math.min(coreTop,y);coreRight=Math.max(coreRight,x+1);coreBottom=Math.max(coreBottom,y+1);
  }
  if(!nonzero)return null;
  const coreWidth=coreRight-coreLeft,coreHeight=coreBottom-coreTop;
  if(coreWidth>=16&&coreHeight>=16&&opaque>=coreWidth*coreHeight*.975){
   const margin=Math.max(2,Math.ceil(Math.min(coreWidth,coreHeight)*.012));
   const nearby=coreLeft-edgeLeft<=margin&&coreTop-edgeTop<=margin&&edgeRight-coreRight<=margin&&edgeBottom-coreBottom<=margin;
   const outside=(right-left)*(bottom-top)-(edgeRight-edgeLeft)*(edgeBottom-edgeTop);
   // Only opaque rectangular tiles with a few very faint outlier pixels qualify.
   if(nearby&&outside>0&&nonzero-edgeCount<=outside*.15)return [edgeLeft,edgeTop,edgeRight,edgeBottom];
  }
  return [left,top,right,bottom];
 }
 async function compactGenerated(result,seen){
  const next=clone(result);
  for(const n of next.nodes){
   if(seen.has(n.id)||n.type!=='image'||!n.src)continue;
   const image=await ShijieScene.loadImage(n.src),c=document.createElement('canvas');c.width=image.naturalWidth||image.width;c.height=image.naturalHeight||image.height;
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
   const data=ctx.getImageData(0,0,c.width,c.height),removed=ShijieScene.cleanPixelcutResidue?.(data.data,c.width,c.height)||0;
   if(removed)ctx.putImageData(data,0,0);
   const bounds=generatedAlphaBounds(data.data,c.width,c.height);
   if(!bounds)throw Error('生成素材完全透明，原批次结果仍保留');
   const [l,t,r,b]=bounds;
   if(l===0&&t===0&&r===c.width&&b===c.height){if(removed)n.src=c.toDataURL('image/png');continue;}
   const w=r-l,h=b-t,sx=n.width/c.width,sy=n.height/c.height,out=document.createElement('canvas');
   out.width=w;out.height=h;out.getContext('2d').putImageData(ctx.getImageData(l,t,w,h),0,0);
   n.src=out.toDataURL('image/png');n.x+=l*sx;n.y+=t*sy;n.width=w*sx;n.height=h*sy;
  }
  return next;
 }
 function targetName(name){return /^(?:导入原图|导入图片)(?:[（(]尚未拆分[）)])?$/.test(String(name||''))?'参考图片':String(name||'未命名图片')}
 function discussionControls(result){
  if(result?.action!=='discuss')return {canConfirm:false,choices:[]};
  const choices=Array.isArray(result.choices)?result.choices.filter(c=>c&&typeof c.label==='string'&&c.label.trim()&&c.label.length<=100&&typeof c.message==='string'&&c.message.trim()&&c.message.length<=600).slice(0,8):[];
  if(choices.length)return {canConfirm:false,choices:choices.length>=2?choices:[]};
  const hasLayers=Array.isArray(result.layers)&&result.layers.length>0,hasCorrection=result.reference==='selection'&&result.targetIds?.length===1&&!!result.instruction?.trim();return {canConfirm:hasLayers&&result.nextStep!=='choose'||hasCorrection&&result.nextStep==='confirm',choices:[]};
 }
 function preparedGenerationPlan(confirmation,owner){
  const source=confirmation?.plan;if(source?.layers?.length)return {...clone(source),action:'split'};
  const ids=confirmation?.ids||[],targetId=source?.targetIds?.[0],node=owner?.nodes?.find(n=>n.id===targetId);
  if(source?.nextStep==='confirm'&&source.reference==='selection'&&source.targetIds?.length===1&&ids.length===1&&ids[0]===targetId&&node?.type==='image'&&node.src&&!node.versionArchived&&!node.pendingGeneration&&source.instruction?.trim())return {...clone(source),action:'correct',nextStep:'none',choices:[],layers:[]};
  throw Error('助手尚未提供可执行的分层或图片修改方案，本次未提交生成；请补充当前对象的具体要求');
 }
 function choiceMessage(choice,index){return '我选择第'+(index+1)+'种「'+choice.label+'」：'+choice.message+'。请结合此前全部要求、原图与角色参考细化这个方案，先不生成。'}
 function annotationRequest(marks,scoped,options={}){
  const prefix=(scoped?'只处理当前选中图层“'+scoped.name+'”，不是整张原图。':'')+'默认核对同款复用：造型、颜色、材质、方向与状态一致且有明确同款依据时只制作一份，按原编号各位置独立摆放，数量文字单独处理；不同款不合并，不需要用户勾选复用。默认补全遮挡与画外部分；用户对话中的明确特殊要求优先。';
  if(['vector','text','image'].includes(options.preferredStage))return prefix+'范围为本次全部'+marks.items.filter(i=>i.layerType===options.preferredStage&&i.purpose!=='remove'&&i.strokes?.length).length+'个同类标注，不限于当前选中编号；逐一返回全部原编号的可执行参数，缺失编号明确说明，不以一个对象代替全部。'+'仅分析并准备'+({vector:'矢量图',text:'文字',image:'图片'}[options.preferredStage])+'标注的参数与原生样式，只返回这一类的拆层方案，不重新分析或规划其它类型。原图只作对应位置和遮挡参考。参数齐全后准备执行本类，已有图层保留；'+String(options.prompt||'');
  const extra=String(options.prompt||'').trim()+(['vector','text','image'].includes(options.preferredStage)?'；用户选择先生成'+({vector:'矢量图',text:'文字',image:'图片'}[options.preferredStage])+'，本次仅讨论完整分类方案，确认后仅执行所选阶段，不要自动执行其它类型。':'');
  if(marks.items.some(i=>i.purpose==='remove'))return prefix+'请根据保留/删除标注分析完整对象与遮挡补全，先讨论，不生成、修改或保存工程。保留要求：'+(marks.preserve||'其他对象完整保留')+(extra?'；'+extra:'');
  if(options.operation==='extract')return prefix+'仅提取已圈选的完整对象，未圈选对象不生成。结合干净原图与独立标注说明对象归属、补全范围和层序，先讨论，等我确认后再生成；不要现在生成、修改或保存工程。'+extra;
  if(options.operation==='replace')return prefix+'仅讨论当前圈选区域的局部替换方案，范围外不修改，先讨论，等我确认生成并预览后再应用；不要现在生成、修改或保存工程。'+extra;
  const count=marks.items.filter(i=>i.purpose!=='remove'&&i.strokes?.length).length;return prefix+'只处理本次标注的'+count+'个对象，不增加未标注对象。默认补全遮挡与画外缺失部分，圈线只定位，不裁断主体。'+(marks.allowExpand===false?'本次已明确关闭画外扩展；':'')+'先准备这些对象的分层方案，保留原编号；最新用户指定的部件归属和补全要求优先于历史标签或旧方案；逐项写入instruction，冲突明确指出，不把仅改名当成已重新生成。逐一列出本次全部圈选，按原编号说明圈线实际指向的完整主体、图片/文字/矢量类型、保留包含内容、排除内容、遮挡或出画补全部分及具体疑点；无法识别或缺少参数的编号也明确说明，不能省略。不增加未圈选对象，不重复生成已有结果。现在不生成图片、不修改或保存工程。'+extra;
 }
 function singleMarkedAnnotations(marks,color){
  const out=clone(marks),target=out.items.find(i=>i.color===color&&i.strokes?.length&&i.purpose!=='remove');if(!target)throw Error('请先选择一个标注对象');
  const palette=window.ShijieOriginalAnnotations?.palette?.map(p=>p[0])||'#ffdf24 #ff5c87 #39d8ff #a78bfa #ff9838 #6bf08c #ff4545 #ff80c0 #d060ff #705cff #4080ff #00a6b8 #00c882 #8ac926 #c5e84c #ffa800 #dc793d #a86d53 #e8b6a5 #ffffff #b8c0cc #687789 #343a46 #111111'.split(' ');
  const custom=!palette.includes(color),at=out.items.indexOf(target);out.items=out.items.flatMap((i,index)=>i===target?[i]:custom&&index<at&&!palette.includes(i.color)?[{color:i.color,label:'',strokes:[]}]:[]);out.order=(out.order||[]).filter(c=>c===color);return out;
 }
 function directMarkedPlan(marks,scoped,color=null){
  const items=(marks?.items||[]).filter(i=>i.strokes?.length&&i.purpose!=='remove'&&(!color||i.color===color));
  if(items.length!==1||(!color&&(marks?.items||[]).some(i=>i.purpose==='remove'))||!['auto','image'].includes(items[0].layerType||'auto')||items[0].reuseKey&&items[0].strokes.length>1)throw Error('直接拆图仅用于一个已圈选的完整图片对象；文字、矢量或多对象请按对应类型处理');
  const item=items[0],points=item.strokes.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),width=Math.max(...xs)-x,height=Math.max(...ys)-y;
  if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)throw Error('标注没有有效范围，请圈出完整目标');
  const number=annotationNumber(marks,item),name=String(number).padStart(2,'0')+' '+(item.label?.trim()||'圈选对象'),instruction='仅提取标注'+number+'圈线所指的同一个完整主体'+(item.label?'“'+item.label+'”':'')+'，其它实体及背景透明。圈内叠加遮挡物不是新增目标，不提取一整块截图。默认补全被遮挡与超出原图边缘的缺失形体，不裁断、不拉伸、不缩小塞回旧框。保持原造型、朝向、颜色、内在纹样和材质。'+(item.planNote||'')+'；'+(marks.preserve||'');
  return {action:'split',directMarked:true,...(color?{directColor:color}:{}),name:item.label?.trim()||'圈选素材',reference:scoped?'selection':'original',targetIds:scoped?[scoped.id]:[],instruction,layers:[{name,instruction,assetKind:'complete-asset',layerType:'image',native:null,box:{x,y,width,height},reviewNote:'标注'+number+'；直接按圈选提取，隐藏及画外形体仍需核对'}]};
 }
 function createFlow(env){let messages=[],transcript=[],outcomes=[],earlier=[],running=false,revision=0,project=null;
  function persistHistory(){const owner=env.get();if(owner&&project===owner._projectId)env.onHistory?.({version:1,messages:clone(transcript),outcomes:clone(outcomes),earlier:clone(earlier)},owner)}
  function append(message){messages.push(message);transcript.push(clone(message));transcript=transcript.slice(-500)}
  function reset(restore=false){revision++;messages=[];transcript=[];outcomes=[];earlier=[];project=env.get()?._projectId;const saved=restore&&env.get()?._assistantChat;if(saved?.version===1){transcript=Array.isArray(saved.messages)?saved.messages.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string'&&m.content.length<=4000).slice(-500).map(m=>({role:m.role,content:m.content})):[];messages=clone(transcript.slice(-20));outcomes=Array.isArray(saved.outcomes)?saved.outcomes.filter(v=>typeof v==='string').slice(-8).map(v=>v.slice(0,500)):[];earlier=Array.isArray(saved.earlier)?saved.earlier.filter(v=>typeof v==='string').slice(-8).map(v=>v.slice(0,2000)):[]}if(!restore)persistHistory();}
  function recordOutcome(text,display=false){if(project!==env.get()?._projectId)return;outcomes.push(String(text).slice(0,500));outcomes=outcomes.slice(-8);if(display){append({role:'assistant',content:String(text).slice(0,4000)});trimHistory()}if(!running)persistHistory()}
  function trimHistory(){if(messages.length>20){earlier.push(...messages.slice(0,-20).filter(m=>m.role==='user').map(m=>m.content));earlier=earlier.slice(-8);messages=messages.slice(-20)}}
  async function send(text,provider,model,binding=null){
   if(running)throw Error('请等待当前对话结束');const owner=env.get(),ids=(binding?.ids||env.ids()).slice();if(project!==owner?._projectId)reset(true);
   if(!text.trim()||text.length>2000)throw Error('请输入2000字以内的要求');
   append({role:'user',content:text.trim()});trimHistory();persistHistory();const before=clone(binding?.before||owner),token=++revision;selectAnnotationScope(before,window.ShijieOriginalAnnotations?.scopeNode(before,ids)?.id||null);let actualAction=false,pendingFailure=null;running=true;
   try{const body=context(before,ids,messages,provider,model,{outcomes,earlier});if(binding?.analysisStage){body.analysisStage=binding.analysisStage;if(before?._annotationLayerPlan?.analysisStage!==body.analysisStage||!text.trim().startsWith('确认按上一条助手分析方案执行生成候选，'))delete body.layerPlan;}const attachment=env.attachment?.();if(attachment)body.attachment=clone(attachment);if(body.annotations&&window.ShijieOriginalAnnotations?.verifiedPayload){const marks=await ShijieOriginalAnnotations.verifiedPayload(before,body.annotationTargetId?[body.annotationTargetId]:[]);if(marks)body.annotations=marks;else throw Error('标注与当前参考图片不匹配，本次未提交；请核对标注，不会去掉标注后继续分析')}if(token!==revision||env.get()?._projectId!==owner?._projectId||!targetCurrent(env.get(),before,ids))throw Error('工程或选区已改变，本次结果未执行');let result=await env.request(body);
    if(!binding?.annotationScope&&body.annotations?.items?.some(i=>i.strokes?.length)&&!body.attachment&&result.action==='extract'){
     const requested=result,planning=clone(body);planning.analysisStage='image';delete planning.layerPlan;
     const last=planning.messages.findLastIndex(m=>m.role==='user');planning.messages[last].content=('本次已明确要求生成标注图片。请将下面已确认的提取要求转成带原图box坐标的split图层方案，保留用户指定编号和范围，不能生成独立创作图。执行要求：'+requested.instruction+'\n'+planning.messages[last].content).slice(0,4000);
     const planned=await env.request(planning);if(!['split','discuss'].includes(planned.action)||!planned.layers?.length||planned.choices?.length)throw Error('标注拆分尚未返回可落位图层方案，本次未生图；已有图层保留');
     body.analysisStage='image';result={...planned,action:'split',reference:body.annotationTargetId?'selection':'original',targetIds:body.annotationTargetId?[body.annotationTargetId]:[],reply:requested.reply};
    }
    let stale=!targetCurrent(env.get(),before,ids);if(token!==revision||env.get()?._projectId!==owner?._projectId||context(before,ids,[],provider,model).image!==body.image||result.action!=='discuss'&&stale)throw Error('工程或选区已改变，本次结果未执行');
    if(binding?.annotationScope&&result.action!=='discuss'){if(result.action==='split'&&result.layers?.length)result={...result,action:'discuss',nextStep:'confirm',choices:[]};else throw Error('标注方案准备阶段返回了其它操作，尚未生成；不会改做未选择的类型');}
    let previousPlan=equal(before?._annotationLayerPlan?.layers,result.layers)?clone(before?._annotationLayerPlan?.previousPlan||null):null;let previousScope=equal(before?._annotationLayerPlan?.layers,result.layers)?clone(before?._annotationLayerPlan?.previousScope||null):null,previousOffset=clone(before?._annotationLayerPlan?.previousOffset||null);const retainedText=[];if(!stale&&body.analysisStage&&result.layers?.length){const coverage=stageCoverage(body.annotations,result.layers,body.analysisStage);if(coverage.missing.length&&!result.planIssues?.length)result.planIssues=coverage.missing.map(name=>({index:-1,name,reason:'尚未提供可执行参数'}));previousPlan=retainCategoryLayers(before,result,body.annotations,body.analysisStage,body.image,body.annotationTargetId||null)||previousPlan;previousScope=result._previousScope||previousScope;previousOffset=result._previousOffset||previousOffset;}
    if(!stale&&body.annotations&&result.action==='discuss'&&!result.layers?.length){selectAnnotationScope(env.get(),body.annotationTargetId||null);delete before._annotationLayerPlan;delete env.get()._annotationLayerPlan;}
    if(!stale&&body.annotations&&(result.layers?.length||result.planIssues?.length)&&['discuss','split'].includes(result.action)){selectAnnotationScope(env.get(),body.annotationTargetId||null);before._annotationLayerPlan={annotations:clone(body.annotations),layers:clone(result.layers),issues:clone(result.planIssues||[]),...(previousPlan?{previousPlan,previousScope,previousOffset}:{}),targetId:body.annotationTargetId||null,...(body.analysisStage?{analysisStage:body.analysisStage}:{}),ready:!!result.layers?.length&&(result.action==='split'||discussionControls(result).canConfirm)};env.get()._annotationLayerPlan=clone(before._annotationLayerPlan);if(body.analysisStage){before._annotationStagePlans||={};before._annotationStagePlans[body.analysisStage]=clone(before._annotationLayerPlan);env.get()._annotationStagePlans=clone(before._annotationStagePlans);}}
    append({role:'assistant',content:result.reply});trimHistory();if(!stale&&!['generate','extract'].includes(result.action))await env.onName?.(result.name,before,()=>token===revision&&env.get()?._projectId===owner?._projectId&&targetCurrent(env.get(),before,ids));stale=!targetCurrent(env.get(),before,ids);if(token!==revision||env.get()?._projectId!==owner?._projectId||result.action!=='discuss'&&stale)throw Error('工程或目标内容已改变，分析结果未应用');env.onReply?.(result,{stale,before,ids:ids.slice(),attachment:clone(body.attachment||null)});persistHistory();if(env.onAnalysisCheckpoint)await env.onAnalysisCheckpoint();
    if(result.action!=='discuss'){actualAction=true;persistHistory();
     try{await env.execute(result,before,ids,messages.slice(),()=>token===revision&&env.get()?._projectId===owner?._projectId,body.attachment);}
     catch(error){if(error.deliveryPending||error.submissionUnknown)throw error;recordOutcome('执行失败：'+error.message+'，本次未完成');append({role:'assistant',content:'执行失败：'+error.message+'。本次未完成，请根据此状态继续处理。'});trimHistory();env.onReply?.();throw error}
    }return result;
   }catch(error){if(error.deliveryPending||error.submissionUnknown){pendingFailure=error;window.ShijieService?.holdPendingDelivery?.(owner);recordOutcome((error.submissionUnknown?'提交状态待核对：':'等待回传：')+error.message);append({role:'assistant',content:error.message});trimHistory();env.onReply?.()}else if(!actualAction&&token===revision&&env.get()?._projectId===owner?._projectId&&targetCurrent(env.get(),before,ids)){append({role:'assistant',content:'本次未完成：'+String(error.message||'方案未准备好')+'。原图、标注和已有结果保留；请返回原画标注调整或重新准备方案。'});trimHistory();persistHistory();env.onReply?.();}throw error
   }finally{running=false;persistHistory();if(actualAction&&project===env.get()?._projectId)try{await env.onCheckpoint?.()}catch(saveError){if(!pendingFailure)throw saveError;pendingFailure.message+='；工程保存未确认，当前编辑仍保留，请手动保存或导出工程';recordOutcome('工程保存未确认，当前编辑保留');append({role:'assistant',content:'工程保存未确认，当前编辑保留，请手动保存或导出工程。原任务状态仍待核对，不要重复生成。'});trimHistory();persistHistory()}}
  }
  function recordInstruction(text){if(running)throw Error('当前任务尚未结束');if(project!==env.get()?._projectId)reset(true);append({role:'user',content:String(text).slice(0,4000)});trimHistory();persistHistory()}
  return {send,reset,recordOutcome,recordInstruction,synchronize:()=>{if(!running&&project!==env.get()?._projectId)reset(true)},messages:()=>clone(transcript),running:()=>running,invalidate:()=>revision++};
 }
 function createConnection(env){
  let running=false;
  async function run(save){
   if(running)return null;running=true;let secret='';
   env.state({busy:true,message:save?'正在保存并检查 TYGPT 连接…':'正在检查已有 TYGPT 连接…'});
   try{
    if(save){secret=String(env.key()||'').trim();if(!secret)throw Error('请填写 TYGPT Key');try{await env.save(secret)}finally{env.clear()}}
    const result=await env.read();
    env.state({busy:false,ok:!!result.ready,message:result.ready?'TYGPT 连接成功，模型已就绪':result.configured?'TYGPT 已配置，但检查未通过；请检查网络、Key权限或重试':'尚未配置 TYGPT，请填写本人 Key 后保存并检查'});
    return result;
   }catch(error){const message=String(error.message||'连接不可用');env.state({busy:false,ok:false,message:'TYGPT 检查失败：'+(secret?message.split(secret).join('[已隐藏]'):message)});return null}
   finally{running=false}
  }
  return {save:()=>run(true),check:()=>run(false),running:()=>running};
 }
 function createTiming(now=()=>performance.now()){
  let started=null,splitAt=null,ended=null;
  return {start(generating=false){started=now();ended=null;splitAt=generating?started:null},split(){if(started!==null&&splitAt===null)splitAt=now()},stop(){if(started!==null&&ended===null)ended=now();return this.read()},read(){if(started===null)return null;const end=ended??now();return {totalMs:Math.max(0,end-started),understandingMs:Math.max(0,(splitAt??end)-started),elapsedMs:splitAt===null?null:Math.max(0,end-splitAt),running:ended===null}}};
 }
 function duration(ms){const s=Math.max(0,Math.floor(ms/1000));return s<60?s+' 秒':Math.floor(s/60)+' 分 '+s%60+' 秒'}
 function pickerPosition(rect,vw,vh,desired,kind){const width=Math.min(kind==='text'?350:360,Math.max(1,vw-32)),below=Math.max(0,vh-rect.bottom-24),above=Math.max(0,rect.top-24),down=below>=Math.min(desired,380)||below>=above,maxHeight=Math.max(1,down?below:above),height=Math.min(desired,maxHeight);return {left:Math.max(16,Math.min(kind==='text'?rect.right-width:rect.left,vw-width-16)),top:down?rect.bottom+(kind==='text'?8:9):Math.max(16,rect.top-height-8),width,maxHeight}}
 function targetCaption(name,phase){if(name==='请先导入图片')return name;return ({understanding:'正在分析：',split:'正在拆分：',generation:'正在生成：'}[phase]||'当前对象：')+name}
 const api=window.ShijieFreeAssistant={requireImagePlanCoverage,imageBatchDisplay,createChatViewport,confirmationAttachment,createImageBatchChoice,imageBatchRequestLimit,preparedGenerationPlan,rejectedImageDownload,annotationObjectReport,annotationChatSelection,opportunisticTaskRecovery,recoverableDiskScene,createAnalysisTaskTracker,pendingGenerationJobs,assertNoPendingGeneration,generationStageHistory,generationFailureMessage,generationNewDeliveryCount,liveCompleted,originalImagePendingIndices,selectedImageRegeneration,prepareImageRegeneration,applyImageRegeneration,regenerationImageIndices,continuationStage,createGenerationTypeFilter,annotationOrderFor,layoutReview,layoutSummary,retirePendingGeneration,unresolvedGeneration,storeGenerationStage,singleMarkedAnnotations,deliveredPlanComplete,missingDeliveredLayers,restoreDeliveredLayers,restoreGenerationArrangement,stageForKind,imageBatchMaximum,batchOptions,imageBatchLimit,correctionOptions,recoverStageState,directMarkedPlan,repairedGenerationOrder,materialIcon,misclassifiedIcons,generationOrder,stageFrameCurrent,allAnnotatedStagesComplete,annotationStageEqual,annotationEqual,stageCoverage,textCoverage,retainCategoryLayers,selectAnnotationScope,retainTextLayers,reconcileRetainedText,needsVectorRebuild,generationKind,generationCounts,generationReview,generationSummary,stageCurrent,annotationRequest,discussionControls,choiceMessage,targetName,createConnection,growGeneratedScene,targetCurrent,compactGenerated,createLayerReceiver,mergeGeneratedLayers,progressScene,semanticTitle,applySemanticTitle,effectiveSelection,splitSource,verifiedSplitSource,mergeLayerSplit,generatedAlphaBounds,context,extractionOptions,createFlow,createTiming,duration,pickerPosition,targetCaption};
 if(typeof document==='undefined'||window.studio?.adapter.kind!=='image')return;
 const studio=window.studio,host=document.getElementById('inspector-edit');if(!host)return;
 const panel=document.createElement('section');panel.id='free-assistant';panel.setAttribute('aria-label','AI助手');panel.innerHTML='<header><h3>AI 助手</h3><button type="button" data-clear>新对话</button></header><div class="assistant-models"><select aria-label="助手模型来源"><option value="auto">跟随 AI 连接</option><option value="codex">Codex 订阅</option><option value="tygpt">TYGPT</option></select><select aria-label="助手模型"><option value="">使用当前模型</option></select><button type="button" data-connect>连接</button></div><div class="free-assistant-log" role="log" aria-live="polite"><p class="assistant-empty">直接告诉我想怎么处理，例如：把这个角色的头单独拆出来。</p></div><textarea aria-label="与AI助手自由对话" maxlength="2000" rows="3" placeholder="说说你想怎么改…"></textarea><div class="assistant-send-row"><span data-scope></span><button type="button" data-stop hidden>停止</button><button type="button" data-send class="primary">发送</button></div><p data-notice role="status" aria-live="polite"></p><div class="assistant-media-tools"></div><div data-preview hidden><div class="assistant-candidate-images"></div><button type="button" data-apply>确认应用</button><button type="button" data-discard>放弃候选</button></div>';
 document.body.append(panel);const modelBar=panel.querySelector('.assistant-models');const q=s=>panel.querySelector(s)||modelBar.querySelector(s),provider=q('[aria-label="助手模型来源"]'),model=q('[aria-label="助手模型"]'),input=q('textarea'),log=q('[role=log]'),notice=q('[data-notice]');let busy=false,pending=null,modelRequest=0,streamingText='',removeFlow=null;
 const liveProgress=window.ShijieLiveProgress?.mount(panel,()=>studio.adapter.get());api.reportProgress=event=>liveProgress?.update({...event,projectId:event.owner?._projectId||event.projectId||studio.adapter.get()?._projectId||'@blank',objects:event.objects||window.ShijieLiveProgress.annotationItems(event.owner||studio.adapter.get())});api.finishProgress=(source,message)=>liveProgress?.finish(source,message);api.recordTiming=(owner,record)=>{const current=studio.adapter.get();if(!owner||current?._projectId!==owner._projectId)return;if(window.ShijieLiveProgress?.recordTiming(current,record)){changed();liveProgress?.sync();if(record.status!=='running')Promise.resolve(studio.saveCheckpoint('记录AI任务耗时')).catch(e=>status('耗时记录仍在页面，保存失败：'+e.message));}};
 const prepareAnnotationOrder=async(owner,ids=[],progress=()=>{},current=()=>true)=>{const acquired=!busy;if(acquired){busy=true;render()}try{return await ensureAnnotationOrder(owner,ids,progress,current,{get:()=>studio.adapter.get(),provider:provider.value,model:model.value,request:requestAssistant,changed:()=>changed()})}finally{if(acquired){busy=false;updateButtons();render()}}};
 if(!window.SHIJIE){provider.querySelector('option[value=auto]')?.remove();}
 let taskWatchRevision=0,preparingRequest=false,lastActionRecovery=null;
 async function receiveExistingTask(owner,record,output,complete,id,watch){if(!stageCurrent(owner,record))return;const live=owner._generationStages?.id===record.id?owner._generationStages:stageForKind(owner,record.analysisStage,owner._generationStages),schedule=clone(live?.id===record.id?live:record);const priorCompleted=clone(liveCompleted(owner,schedule.completed||[])),doneIndices=new Set(priorCompleted.map(n=>n._generationPlanIndex)),mergeCompleted=nodes=>[...new Map([...priorCompleted,...clone(nodes)].filter(n=>!owner._discardedGenerationIds?.includes(n.id)).map(n=>[n._generationPlanIndex??n.id,n])).values()];schedule.resourceStats=clone(output._generationStage?.reuseStats||schedule.resourceStats||null);output={...output,nodes:output.nodes.filter(n=>n._generationPlanIndex==null||!doneIndices.has(n._generationPlanIndex)||priorCompleted.some(old=>old.id===n.id))};const task={base:clone(owner),scope:clone(record.scope),plan:clone(record.plan),phased:true,appendOnly:true,started:true,seen:new Set([...owner.nodes.map(n=>n.id),...(owner._discardedGenerationIds||[])]),groupId:record.id,dx:schedule.dx||0,dy:schedule.dy||0,regeneration:clone(schedule._imageRegeneration||null),regenerationStage:schedule};let snapshot=null;const receive=createLayerReceiver({get:()=>studio.adapter.get(),prepare:raw=>{snapshot=raw;return compactGenerated(raw,task.seen)},grow:next=>next,commit:async(current,next)=>{if(watch!==taskWatchRevision||studio.adapter.get()!==owner||!stageCurrent(owner,record))throw Error('参考或当前请求已改变，旧结果继续保留');recoverStageState(current,next,schedule,snapshot,task);schedule.completed=mergeCompleted(snapshot.nodes);schedule.pendingJobId=id;schedule.blocked=false;storeGenerationStage(next,schedule);await studio.adapter.commit(()=>{if(watch!==taskWatchRevision||studio.adapter.get()!==owner)throw Error('请求已改变');Object.assign(current,next)},'生成前自动接收已有图层');studio.sync(false)},save:async()=>{}},task);await receive(output,complete);if(watch===taskWatchRevision&&studio.adapter.get()===owner){schedule.completed=mergeCompleted(output.nodes);schedule.pendingJobId=id;schedule.blocked=false;storeGenerationStage(owner,schedule);}}
 function readTaskOnce(id){let timer;return Promise.race([ShijieSmartSplit.assistantTask(id),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('原任务查询超时，原记录继续保留')),20000)})]).finally(()=>clearTimeout(timer));}
 async function inspectGenerationTask(owner,id,record){
  try{return await readTaskOnce(id)}
  catch(error){
   if(error.status!==404)throw error;
   if(record.kind==='analysis'||window.SHIJIE?.sharedCodex||!StudioBase.library.canConnectDirectory)return {status:'expired'};
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(owner._projectId));
   const key='generation-source-'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   try{
    const directory=await StudioBase.library.resolveDirectory();
    const {project}=await ShijieSmartSplit.savedProject(key,directory);
    const result=recoverableDiskScene(owner,record,project?.doc);
    return result?{status:'expired',partial:result,message:'原批次已生成的图层已从本机记录中找到。'}:{status:'expired'};
   }catch(recoveryError){
    if(recoveryError.status===404)return {status:'expired'};
    throw recoveryError;
   }
  }
 }
 async function canStart(owner){
  if(preparingRequest||busy||studio.isBusy()||studio.adapter.get()!==owner)return false;
  preparingRequest=true;autoRecoveryPaused.delete(owner?._projectId);
  const watch=++taskWatchRevision,stillHere=()=>watch===taskWatchRevision&&studio.adapter.get()===owner;
  lastActionRecovery=null;
  try{
   const rows=pendingGenerationJobs(owner),seen=new Set(),selected=stageForKind(owner,stageSelect.value,owner?._generationStages);
   const jobs=[...rows.filter(j=>!j.state.detached),...rows.filter(j=>j.state.detached).reverse()].filter(job=>{
    const state=job.state,key=state.kind==='analysis'?'analysis':state.id;
    if(seen.has(key))return false;
    const matches=state.kind==='analysis'?targetCurrent(owner,state.before,state.ids||[]):state.plan?.layers?.length&&stageCurrent(owner,state)&&(!selected||selected.id===state.id);
    if(matches)seen.add(key);
    return matches;
   });
   if(jobs.length){notice.textContent='正在检查原批次的生成和回传进度…';status(notice.textContent)}
   lastActionRecovery=await opportunisticTaskRecovery(owner,{
    jobs,current:stillHere,inspect:(id,record)=>inspectGenerationTask(owner,id,record),
    receive:(record,output,complete,id)=>receiveExistingTask(owner,record,output,complete,id,watch),
    analysis:async(record,result)=>{
     owner._assistantTaskHistory||=[];
     if(!owner._assistantTaskHistory.some(s=>s.pendingJobId===record.pendingJobId))owner._assistantTaskHistory.push({...clone(record),detached:true});
     analysisTracker.acceptRecord(record,result);flow.reset(true);preparedHydrated=null;restorePreparedAnalysis();
    },
    save:()=>studio.saveCheckpoint('接回原批次生成结果'),
    warn:error=>{notice.textContent='原批次回传待确认：'+error.message;}
   });
   if(!stillHere())return false;
   const waiting=lastActionRecovery.waiting[0]||lastActionRecovery.uncertain[0];
   if(waiting){
    const state=generationStates(owner).find(s=>s.id===waiting.state.id&&stageCurrent(owner,s))||waiting.state;
    const active={...state,pendingJobId:waiting.id,blocked:false,detached:false};
    delete active.terminalStatus;
    storeGenerationStage(owner,active);changed();
    notice.textContent='原批次仍在处理或等待回传，正在继续接收已有结果。';
    return false;
   }
   if(lastActionRecovery.restored){
    notice.textContent='已接回原批次的 '+lastActionRecovery.restored+' 层并保存到当前工程。';
    return false;
   }
   if(retirePendingGeneration(owner))changed();
   return true;
  }finally{
   preparingRequest=false;
   if(stillHere()&&(lastActionRecovery?.waiting.length||lastActionRecovery?.uncertain.length)){render();resumeTrackedTask()}
  }
 }
 async function checkpointBeforeRequest(label){try{await studio.saveCheckpoint(label)}catch(error){changed();notice.textContent='已有编辑保留在页面，保存未确认：'+error.message+'；继续本次明确要求。';}}
 let confirmation=null;
 let attachment=null,attachmentOwner=null,attachmentRevision=0;
 const rejectedPreview=document.createElement('div');rejectedPreview.hidden=true;rejectedPreview.className='assistant-rejected-image';input.before(rejectedPreview);let rejectedOwner=null;
 async function showRejectedImage(value,owner){const image=rejectedImageDownload(value);if(!image)return false;const probe=new Image();try{probe.src=image.src;await probe.decode();if(!probe.naturalWidth||!probe.naturalHeight||studio.adapter.get()!==owner)return false}catch{return false}rejectedOwner=owner;rejectedPreview.replaceChildren();const text=document.createElement('p'),preview=document.createElement('img'),download=document.createElement('a'),close=document.createElement('button');text.textContent='结构校验失败，图片单独保留在本页，未应用到工程：'+image.reason;preview.src=image.src;preview.alt='结构校验失败的未应用图片';preview.style.maxWidth='100%';preview.style.maxHeight='240px';download.href=image.src;download.download=image.name;download.textContent='下载未应用图片';close.type='button';close.textContent='关闭预览';close.onclick=()=>{rejectedPreview.replaceChildren();rejectedPreview.hidden=true;rejectedOwner=null};rejectedPreview.append(text,preview,download,close);rejectedPreview.hidden=false;return true;}
 const attachmentPreview=document.createElement('div');attachmentPreview.className='assistant-pasted-image';attachmentPreview.hidden=true;attachmentPreview.innerHTML='<img alt="聊天参考图片"><span>参考图片 · 仅用于本次对话</span><button type="button" aria-label="移除参考图片">移除</button>';input.before(attachmentPreview);
 function clearAttachment(){attachmentRevision++;attachment=null;attachmentOwner=null;attachmentPreview.hidden=true;attachmentPreview.querySelector('img').removeAttribute('src');confirmation=null}
 attachmentPreview.querySelector('button').onclick=()=>{if(busy||studio.isBusy())return;clearAttachment();render()};
 input.placeholder='说说你想怎么改…可直接粘贴图片';
 input.addEventListener('paste',async e=>{const file=[...(e.clipboardData?.items||[])].find(i=>i.kind==='file'&&i.type.startsWith('image/'))?.getAsFile();if(!file)return;e.preventDefault();e.stopPropagation();if(busy||studio.isBusy()){notice.textContent='请等待当前任务结束后粘贴图片';return}if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024*1024){notice.textContent='请粘贴20MB以内的 PNG、JPG 或 WebP 图片';return}const revision=++attachmentRevision,owner=studio.adapter.get();try{const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('图片读取失败，请重新复制'));reader.readAsDataURL(file)});const image=new Image();image.src=src;await image.decode();if(revision!==attachmentRevision||owner!==studio.adapter.get()||busy||studio.isBusy())return;if(image.naturalWidth*image.naturalHeight>36000000)throw Error('图片超过3600万像素，请缩小后粘贴');attachment={src};attachmentOwner=owner;confirmation=null;attachmentPreview.querySelector('img').src=src;attachmentPreview.hidden=false;notice.textContent='参考图片已粘贴，填写要求后发送；不会自动替换画布。';render()}catch(error){if(revision===attachmentRevision)notice.textContent=error.message}});

 async function recoverPendingJob(owner){
  const job=generationStates(owner).filter(s=>s.kind!=='analysis'&&s.pendingJobId).map(state=>({id:state.pendingJobId,state})).find(j=>j.state.plan?.layers?.length);
  if(!job)return false;
  const watch=taskWatchRevision,stillHere=()=>watch===taskWatchRevision&&studio.adapter.get()===owner;
  const initial=new Set(owner.nodes.map(n=>n.id));
  opened(true);render();
  let attempts=0;
  try{
   while(stillHere()){
    let value;
    try{value=await inspectGenerationTask(owner,job.id,job.state);attempts=0}
    catch(error){
     if(!stillHere())break;
     if(++attempts>=3)throw error;
     activeProgress='回传连接中断，正在重新读取原任务…';
     api.reportProgress({owner,source:'assistant',phase:'split',message:activeProgress});
     await new Promise(resolve=>setTimeout(resolve,1500*attempts));continue;
    }
    if(!stillHere())break;
    const state=value.deliveryPending?'delivery-pending':value.status,output=value.result||value.partial;
    activePhase=state==='queued'?'queued':'split';
    activeProgress=value.message||'正在接回原批次生成结果';
    api.reportProgress({owner,source:'assistant',phase:activePhase,message:activeProgress});
    const live=generationStates(owner).find(s=>s.pendingJobId===job.id&&s.id===job.state.id)||job.state;
    if(stageCurrent(owner,live)&&output?.nodes?.length){
     await receiveExistingTask(owner,live,output,state==='completed',job.id,watch);
     if(!stillHere())break;
     await studio.saveCheckpoint('接回原批次生成结果');
    }
    if(generationJobTerminal(state)){
     recordTerminalTask(owner,job.id,state);
     await studio.saveCheckpoint('原批次回传记录');
     const added=owner.nodes.filter(n=>!initial.has(n.id)).length;
     const count=added?'已接回 '+added+' 层并保存到原工程。':'';
     const failures=output?.recognition?.vectorReviewWarnings||[];
     notice.textContent=count+(state==='failed'||state==='cancelled'?(value.message||'原批次未全部完成。'):state==='expired'?(added?'':'原任务记录已过期，现有图层已保留。'):failures.length?failures.length+' 项未完成，包括 '+failures.slice(0,3).map(w=>w.name).join('、')+'。':added?'':'原批次已结束，已有图层仍在原工程。');
     break;
    }
    if(!generationJobPending(state))throw Error('无法确认原批次状态');
    await new Promise(resolve=>setTimeout(resolve,1500));
   }
  }catch(error){
   if(stillHere()){
    autoRecoveryPaused.add(owner._projectId);
    for(const state of generationStates(owner))if(state.pendingJobId===job.id)state.blocked=true;
    changed();notice.textContent='原批次回传待确认：'+error.message;
   }
  }finally{
   if(stillHere()){api.finishProgress('assistant',notice.textContent);updateButtons();render();status(notice.textContent)}
  }
  return true;
 }
 const choiceButtons=document.createElement('div');choiceButtons.className='assistant-choice-buttons';choiceButtons.setAttribute('aria-label','选择方案');choiceButtons.hidden=true;input.before(choiceButtons);
 const confirmGeneration=document.createElement('button');confirmGeneration.type='button';confirmGeneration.id='assistant-confirm-generate';confirmGeneration.className='primary';confirmGeneration.textContent='确认并生成';confirmGeneration.hidden=true;input.before(confirmGeneration);
 const generationPanel=document.createElement('section');generationPanel.className='assistant-generation-stages';generationPanel.hidden=true;generationPanel.innerHTML='<strong>生成安排</strong><label>本次生成<select aria-label="生成阶段"><option value="vector">矢量</option><option value="text">文字</option><option value="image">图片</option></select></label><label class="stage-image-batch" title="按独立素材款数计，同款关联位置一起处理；只影响下一次点击生成。">每次生成<select aria-label="每次生图数量"><option value="4" selected>4</option></select></label><p aria-label="阶段待办统计"></p><button type="button" data-run-stage>生成所选阶段</button><button type="button" data-rebuild-vectors hidden>重新按原图生成矢量</button><button type="button" data-regenerate-images hidden>重新生成图片</button><button type="button" data-normal-image-generation hidden>生成原未生成图片</button><div data-image-regeneration-confirm hidden><label data-regeneration-quantity>本次重新生成款数 <input data-image-regeneration-count type="number" min="1" step="1" value="4"><button type="button" data-image-regeneration-all>全部</button></label><p data-image-regeneration-summary></p><button type="button" class="primary" data-confirm-image-regeneration>确认重新生成</button><button type="button" data-cancel-image-regeneration>取消</button></div>';input.before(generationPanel);const stageSelect=generationPanel.querySelector('[aria-label="生成阶段"]'),imageBatch=generationPanel.querySelector('[aria-label="每次生图数量"]'),stageRun=generationPanel.querySelector('[data-run-stage]');const batchChoice=createImageBatchChoice();
 let regenerationPreview=null;
 const regenerateImages=generationPanel.querySelector('[data-regenerate-images]'),regenerationConfirm=generationPanel.querySelector('[data-image-regeneration-confirm]');
 const regenerationCount=generationPanel.querySelector('[data-image-regeneration-count]'),regenerationQuantity=generationPanel.querySelector('[data-regeneration-quantity]'),regenerationAll=generationPanel.querySelector('[data-image-regeneration-all]'),normalImageGeneration=generationPanel.querySelector('[data-normal-image-generation]');
 const stageFilter=createGenerationTypeFilter(document,kind=>{if(!busy&&!studio.isBusy())stageSelect.value=kind});
 let pendingFirstStage=null,stageStateStamp='',stageOwnerKey=null;
 function announceStageState(){const running=busy||studio.isBusy(),stamp=stageSelect.value+':'+running;if(stamp!==stageStateStamp){stageStateStamp=stamp;window.dispatchEvent(new CustomEvent('shijie-generation-type-state',{detail:{stage:stageSelect.value,running}}))}}
 window.addEventListener('shijie-generation-type-select',event=>{if(['vector','text','image'].includes(event.detail?.stage)&&!busy&&!studio.isBusy()){stageSelect.value=event.detail.stage;stageUI()}});
 function stageSelectionKey(doc){return (doc?._projectId||'$blank')+':'+(doc?._annotationActiveScope??doc?._generationStages?.scope?.node?.id??'$original')}
 function syncStageOwner(){const doc=studio.adapter.get(),key=stageSelectionKey(doc);if(key===stageOwnerKey)return;stageOwnerKey=key;const preferred=doc?._generationStages?.analysisStage||doc?._annotationLayerPlan?.analysisStage;if(['vector','text','image'].includes(preferred))stageSelect.value=preferred}
 function stageUI(){
  restoreGenerationArrangement(studio.adapter.get());syncStageOwner();announceStageState();confirmGeneration.textContent='确认并生成';
  const doc=studio.adapter.get(),state=doc?._generationStages,candidate=confirmation?.canConfirm?(confirmation.plan?.layers?.length?confirmation.plan:doc?._annotationLayerPlan?{action:'split',layers:doc._annotationLayerPlan.layers}:null):null,active=stageCurrent(doc,state)&&(!candidate?.layers?.length||equal(candidate.layers,state.plan.layers))?state:null,plan=candidate||active?.plan;
  const marks=(doc?._annotationActiveScope?doc.nodes.find(n=>n.id===doc._annotationActiveScope)?._sourceAnnotations:doc?._sourceAnnotations)||doc?._annotationLayerPlan?.annotations,labels={vector:'矢量',text:'文字',image:'图片'},isolated=doc?._annotationLayerPlan?.analysisStage,counts={vector:0,text:0,image:0},review={vector:0,text:0,image:0},views={};
  generationPanel.hidden=!plan?.layers?.length&&!Object.values(doc?._generationStagesByType||{}).some(s=>s?.plan?.layers?.length)&&!(marks?.items||[]).some(i=>i.purpose!=='remove'&&i.strokes?.length);if(generationPanel.hidden)return;
  for(const kind of ['vector','text','image']){
   const cached=stageForKind(doc,kind,active),history=generationStageHistory(doc,cached),bound=kind===isolated?active:cached&&stageCurrent(doc,cached)?cached:null,categoryPlan=(kind===isolated?plan:bound?.plan)||history?.plan||(!isolated?plan:null),layers=categoryPlan?.layers||[],summary=generationSummary(layers,liveCompleted(doc,(bound||history)?.completed||[]),(bound||history)?.reviewWarnings||[]),coverage=stageCoverage(marks,layers,kind),done=stageCoverage(marks,layers,kind,liveCompleted(doc,(bound||history)?.completed||[])),missing=categoryPlan?coverage.missing.length:0,needsReview=!!history&&!bound;
   counts[kind]=summary.todo[kind];review[kind]=summary.blockedReview[kind];
   if(!categoryPlan)counts[kind]=coverage.total;else counts[kind]=Math.max(counts[kind],missing,needsReview?1:0);
   views[kind]={bound,history,plan:categoryPlan,summary,coverage,done,missing,needsReview};
   const button=stageChoices.querySelector('[data-generation-type="'+kind+'"]'),option=stageSelect.querySelector('[value="'+kind+'"]');
   button.textContent=coverage.total?labels[kind]+' '+done.covered+'/'+coverage.total+'项':labels[kind]+' '+summary.done[kind]+'/'+(summary.done[kind]+counts[kind]+review[kind]);
   if(needsReview&&kind!=='image')button.textContent+=' · 待核对';button.title=needsReview?(summary.done[kind]?(kind==='image'?'已有图片保留，继续生成剩余图片':'标注已变，已有'+summary.done[kind]+'层保留；继续前重新核对方案'):'标注已变，请重新准备本类方案'):missing?'方案缺'+missing+'项，点击补齐；已有结果保留':!categoryPlan&&coverage.total?'仅分析并生成此类别':'已生成'+summary.done[kind]+'层，本轮未生成'+review[kind]+'层，其余未生成'+summary.todo[kind]+'层';
   button.hidden=!counts[kind]&&!review[kind]&&!summary.done[kind];button.disabled=false;button.setAttribute('aria-pressed',String(stageFilter.value()===kind));
   option.textContent=button.textContent+(missing?' · 方案缺'+missing+'项':!categoryPlan&&coverage.total?' · 待分析':'');option.disabled=!counts[kind]&&!review[kind]&&!(kind==='image'&&summary.done.image);option.hidden=button.hidden;
  }
  if(!counts[stageSelect.value]&&!review[stageSelect.value]&&!(stageSelect.value==='image'&&views.image.summary.done.image)){const available=['vector','text','image'].find(k=>counts[k]||review[k]);if(available)stageSelect.value=available}const visibleKinds=['vector','text','image'].filter(k=>counts[k]||review[k]||views[k].summary.done[k]);stageChoices.hidden=false;stageChoices.querySelector('[data-generation-type=all]').setAttribute('aria-pressed',String(stageFilter.value()==='all'));stageSelect.closest('label').hidden=visibleKinds.length<=1;
  const selected=views[stageSelect.value],kind=stageSelect.value,hasReadySubset=!!doc?._annotationStagePlans?.[kind]?.issues?.length&&selected.summary.todo[kind]>0;
  const wrong=misclassifiedIcons(marks);classificationFix.hidden=!wrong.length;classificationFix.disabled=busy||studio.isBusy();classificationFix.textContent='修正'+wrong.length+'项材质图标分类';try{orderFix.hidden=repairedGenerationOrder(doc).every((n,i)=>n.id===doc.nodes[i].id)}catch{orderFix.hidden=false}orderFix.disabled=busy||studio.isBusy();
  stageSelect.disabled=busy||studio.isBusy();generationPanel.querySelector('.stage-image-batch').hidden=stageSelect.value!=='image';
  const imageSchedule=selected.bound||selected.history||{plan:selected.plan||{layers:[]},completed:[],scope:{annotations:marks}},batchDisplay=imageBatchDisplay(selected,marks,liveCompleted(doc,imageSchedule.completed)),batchMaximum=regenerationPreview?.proposal.totalResources??(imageSchedule._imageRegeneration&&!imageSchedule._imageRegeneration.normalMode?regenerationResourcesLeft(imageSchedule):batchDisplay.maximum),batch=regenerationPreview?batchOptions(batchMaximum,batchChoice.freeze(stageSelectionKey(doc))==='0'&&regenerationPreview.proposal.batchSize===batchMaximum?'0':String(regenerationPreview.proposal.batchSize)):batchChoice.view(stageSelectionKey(doc),batchMaximum);
  if(imageBatch.dataset.batchMaximum!==String(batch.maximum)+':'+batchDisplay.emptyLabel){imageBatch.innerHTML=batch.options.length?batch.options.map(n=>'<option value="'+n+'">'+(n===0?'全部':n)+'</option>').join(''):'<option value="" disabled>'+batchDisplay.emptyLabel+'</option>';imageBatch.dataset.batchMaximum=String(batch.maximum)+':'+batchDisplay.emptyLabel}imageBatch.value=batch.selected;imageBatch.disabled=busy||studio.isBusy()||batch.disabled;
  const description=generationPanel.querySelector('[aria-label="阶段待办统计"]');
  description.textContent=selected.needsReview?(selected.summary.done[kind]?(kind==='image'?'已有图片保留，继续生成剩余图片。':'本类标注已变；已有结果保留，继续前重新核对方案。'):'本类标注已变，请重新准备方案。'):hasReadySubset?'可继续生成已有方案中的对象；已有图层保留。':selected.missing?'方案尚缺'+selected.missing+'项标注，已有图层保留。':selected.bound?selected.summary.text+(kind==='image'?'':'；质量提示不阻止其他未完成对象生成。'):'请选择本次生成类别，只准备和生成这一类。';
  const stats=selected.bound?.resourceStats;
  if(kind==='image'&&stats?.positions>0)description.textContent+='；素材'+stats.resources+'款，已放置'+stats.placed+'/'+stats.positions+'处；同款只制作一次。';

  const rebuild=generationPanel.querySelector('[data-rebuild-vectors]');rebuild.hidden=!active?.completed?.some(needsVectorRebuild);rebuild.disabled=busy||studio.isBusy();
  const waitingForDelivery=selected.bound?.pendingJobId&&!selected.bound.blocked;
  stageRun.hidden=!active&&!selected.bound&&!selected.history&&!selected.missing&&!!candidate;stageRun.disabled=busy||studio.isBusy()||waitingForDelivery||(!counts[kind]&&!review[kind]);
  stageRun.textContent=busy&&activePhase==='delivery'?'接收结果中…':busy&&activePhase!=='saving'?(activePhase==='split'||activePhase==='generation'?'生成中…':'准备参数…'):waitingForDelivery?'正在接回原批次…':selected.needsReview?(kind==='image'?'继续生成图片':'核对方案并继续'+labels[kind]):hasReadySubset?'先生成合格'+labels[kind]:selected.missing?'补齐并生成'+labels[kind]:!selected.plan||isolated&&kind!==isolated?'分析并生成'+labels[kind]:review[kind]?'重试未生成'+labels[kind]:'生成'+labels[kind];
  generationPanel.querySelector('[data-object-issues]')?.remove();
  const placement=layoutSummary(doc);if(placement.text)description.textContent+='；'+placement.text;
  syncImageRegenerationUI(doc,kind);
  generationPanel.querySelector('strong').textContent='生成安排';generationPanel.classList.remove('is-recovering');const unclassified=unclassifiedMarks(doc,marks,doc?._annotationActiveScope||null);if(unclassified.length){description.textContent+='；'+unclassified.length+'个标注待分析：'+unclassified.map(i=>i.label||'标注'+annotationNumber(marks,i)).join('、');if(!plan?.layers?.length&&!visibleKinds.length){stageRun.hidden=false;stageRun.disabled=busy||studio.isBusy();stageRun.textContent='分析标注方案';}}
  if(!active&&confirmation?.canConfirm)confirmGeneration.textContent=plan?.layers?.length===1?'生成这1层'+labels[kind]:'确认并生成'+labels[kind];
 }
 const orderFix=document.createElement('button');orderFix.type='button';orderFix.hidden=true;orderFix.dataset.fixGenerationOrder='';orderFix.textContent='修复生成层序';orderFix.title='按背景、容器和前景遮挡关系修复，可撤销；不改图片和位置';generationPanel.append(orderFix);orderFix.onclick=async()=>{if(busy||studio.isBusy())return;const owner=studio.adapter.get();try{const nodes=repairedGenerationOrder(owner);if(nodes.every((n,i)=>n.id===owner.nodes[i].id))return;await studio.adapter.commit(()=>{owner.nodes=nodes;for(const g of owner.groups||[])g.children.sort((a,b)=>nodes.findIndex(n=>n.id===a)-nodes.findIndex(n=>n.id===b))},'修复生成层序');studio.sync(false);await studio.saveCheckpoint('修复生成层序');notice.textContent='已修复生成层序并保存；图片、文字、尺寸和位置未改，可撤销。';render()}catch(e){notice.textContent='层序未保存或存在冲突：'+e.message;render()}};
 const classificationFix=document.createElement('button');classificationFix.type='button';classificationFix.hidden=true;classificationFix.dataset.fixMaterialIcons='';classificationFix.title='改为完整图片，保留原素材与历史；不自动生图';generationPanel.append(classificationFix);
 classificationFix.onclick=async()=>{if(busy||studio.isBusy())return;const owner=studio.adapter.get(),target=owner?._annotationActiveScope?owner.nodes.find(n=>n.id===owner._annotationActiveScope):owner,marks=target?._sourceAnnotations,wrong=misclassifiedIcons(marks);if(!wrong.length)return;try{await studio.adapter.commit(()=>{for(const item of wrong){item.layerType='image';item.planNote='完整材质图标，按原图提取透明图片，金属边、内部星形纹样和立体光照整体保留；禁止拆成圆环和碎色块。'}const numbers=new Set(wrong.map(i=>annotationNumber(marks,i))),states=[owner._generationStages,...Object.values(owner._generationStagesByType||{})].filter(Boolean),ids=new Set();for(const state of states){if((state.scope.node?.id||null)!==(owner._annotationActiveScope||null))continue;for(const node of state.completed||[]){const l=state.plan.layers[node._generationPlanIndex];if(l&&numbers.has(textNumber(l))&&['path','rect','ellipse'].includes(node.type))ids.add(node.id)}}for(const n of owner.nodes)if(ids.has(n.id)){n.versionArchived=true;n.visible=false;n.hidden=true;}owner._partial=true;},'修正材质图标分类');confirmation=null;stageSelect.value='image';studio.sync(false);await studio.saveCheckpoint('修正图标分类');notice.textContent='已改为图片；旧近似矢量保留在可撤销历史中。点击分析并生成图片后才制作，已有其他素材不重复生成。';render()}catch(e){notice.textContent='分类修正或保存未完成：'+e.message;render()}};
 const stageChoices=document.createElement('div');stageChoices.className='generation-type-choices';stageChoices.setAttribute('role','group');stageChoices.setAttribute('aria-label','选择生成类型');for(const kind of ['all','vector','text','image']){const b=document.createElement('button');b.type='button';b.dataset.generationType=kind;if(kind==='all'){b.textContent='全部';b.title='显示全部图层，不自动生成'}b.onclick=()=>{if(b.disabled)return;stageFilter.select(kind);stageUI()};stageChoices.append(b)}generationPanel.insertBefore(stageChoices,generationPanel.querySelector('label'));
 document.querySelectorAll('.layer-filters [data-filter]').forEach(b=>b.addEventListener('click',()=>stageUI()));
 stageSelect.onchange=()=>{stageFilter.select(stageSelect.value);stageUI()};imageBatch.onchange=()=>{batchChoice.select(stageSelectionKey(studio.adapter.get()),imageBatch.value);if(regenerationPreview){regenerationCount.value=imageBatch.value==='0'?String(regenerationPreview.proposal.totalResources):imageBatch.value;regenerationCount.oninput()}stageUI()};let executePlan;
 function confirmationCurrent(){return confirmation&&studio.adapter.get()?._projectId===confirmation.owner?._projectId&&targetCurrent(studio.adapter.get(),confirmation.before,confirmation.ids)&&provider.value===confirmation.provider&&model.value===confirmation.model}
 function sceneImage(doc){return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(S.svg(doc))}
 function selected(){const roots=studio.roots(),doc=studio.adapter.get(),ids=effectiveSelection(doc,studio.adapter.leafIds?studio.adapter.leafIds(roots):roots),mark=window.ShijieOriginalAnnotations?.chatTarget?.();if(!mark)return ids;try{return annotationChatSelection(doc,ids,mark)}catch{return []}}
 function targetLabel(){const doc=studio.adapter.get(),mark=window.ShijieOriginalAnnotations?.chatTarget?.();if(mark)return '当前对象：标注'+String(mark.number).padStart(2,'0')+' '+(mark.label||'当前对象');const ids=selected();return !doc?'当前对象：新图片':ids.length===1?'当前对象：'+targetName(studio.adapter.entries().get(ids[0])?.node.name):ids.length?'当前对象：'+ids.length+' 个图层':'当前对象：'+(doc.title||'当前整图')+' · 整图'}
 const autoRecoveryPaused=new Set();let resumingTask=false;
 function resumeTrackedTask(){const owner=studio.adapter.get();if(resumingTask||preparingRequest||busy||studio.isBusy()||!owner||autoRecoveryPaused.has(owner._projectId)||!generationStates(owner).some(s=>s.pendingJobId))return;resumingTask=true;Promise.resolve().then(()=>{if(studio.adapter.get()===owner&&!busy&&!studio.isBusy())return owner._assistantPendingTask?resumeAnalysisTask(owner):recoverPendingJob(owner)}).catch(e=>{autoRecoveryPaused.add(owner._projectId);notice.textContent=e.message}).finally(()=>{resumingTask=false;if(!autoRecoveryPaused.has(owner._projectId)&&studio.adapter.get()===owner&&generationStates(owner).some(s=>s.pendingJobId))setTimeout(()=>{if(studio.adapter.get()===owner&&!busy&&!studio.isBusy())resumeTrackedTask()},1500)})}
 const chatViewport=createChatViewport(log);
 function render(){if(rejectedOwner&&rejectedOwner!==studio.adapter.get()){rejectedPreview.replaceChildren();rejectedPreview.hidden=true;rejectedOwner=null}liveProgress?.sync();restorePreparedAnalysis();resumeTrackedTask();if(attachment&&attachmentOwner!==studio.adapter.get())clearAttachment();attachmentPreview.querySelector('button').disabled=busy||studio.isBusy();flow.synchronize();renderTiming();if(confirmation&&!confirmationCurrent())confirmation=null;confirmGeneration.hidden=!confirmation?.canConfirm||busy;confirmGeneration.disabled=busy||studio.isBusy();stageUI();choiceButtons.replaceChildren();choiceButtons.hidden=!confirmation?.choices?.length||busy;for(const [index,choice] of (confirmation?.choices||[]).entries()){const button=document.createElement('button');button.type='button';button.textContent=(index+1)+'. '+choice.label;button.title=choice.message;button.disabled=busy||studio.isBusy();button.onclick=()=>{if(!confirmationCurrent()){confirmation=null;notice.textContent='参考内容已改变，请重新说明方案。';render();return}return sendMessage(choiceMessage(choice,index),confirmation)};choiceButtons.append(button)}if(pending&&studio.adapter.get()?._projectId!==pending.owner?._projectId){window.ShijieCanvasComparison?.close();pending=null;notice.textContent='已切换工程，候选保留在原工程的候选记录中。'}else if(pending&&!targetCurrent(studio.adapter.get(),pending.before,pending.selectionIds)){notice.textContent='目标内容已修改，候选已保留；请先恢复生成时目标内容再应用，或下载候选另作素材。';}const messages=flow.messages();chatViewport.update(studio.adapter.get()?._projectId||'$blank',JSON.stringify([messages,streamingText&&busy?streamingText:'',generationStates(studio.adapter.get()).some(s=>s._retiredJobs?.length)]),()=>{if(messages.length){log.replaceChildren();for(const m of messages){const p=document.createElement('p');p.className=m.role;const label=m.role==='user'?'你：':generationStates(studio.adapter.get()).some(s=>s._retiredJobs?.length)&&/原任务.*(?:待取回|须先核对)|待取回的原任务|等待回传[：:]/.test(m.content)?'助手（历史记录，旧等待已解除）：':'助手：';p.textContent=label+m.content;log.append(p)}}else{log.replaceChildren();const empty=document.createElement('p');empty.className='assistant-empty';empty.textContent='直接告诉我想怎么处理，例如：把这个角色的头单独拆出来。';log.append(empty)}if(streamingText&&busy){const p=document.createElement('p');p.className='assistant assistant-stream';p.textContent=streamingText;log.append(p);}});q('[data-send]').disabled=busy||studio.isBusy()||(!input.value.trim()&&!attachment);q('[data-stop]').hidden=!busy&&!generationStates(studio.adapter.get()).some(s=>s.pendingJobId);input.disabled=busy;provider.disabled=model.disabled=busy;q('[data-connect]').disabled=busy;q('[data-clear]').disabled=busy;const settingsButton=document.getElementById('assistant-model-settings');if(settingsButton)settingsButton.disabled=busy||studio.isBusy();q('[data-scope]').textContent=targetCaption(targetLabel().replace(/^当前对象：/,''),busy?activePhase:'');q('[data-scope]').title=q('[data-scope]').textContent;q('[data-preview]').hidden=true;q('[data-apply]').disabled=busy||!pending?.hasChanges;q('[data-apply]').textContent=pending?.incomplete?'确认应用已完成部分':'确认应用';}
 const timing=createTiming(),timingLabel=document.createElement('p');timingLabel.className='assistant-timing';timingLabel.hidden=true;/* Footer status and the assistant task card share actual progress. */notice.hidden=true;new MutationObserver(()=>{if(timing.read()?.running)renderTiming();else if(notice.textContent)status(notice.textContent+(studio.adapter.get()===timingOwner&&timingLabel.textContent?' · '+timingLabel.textContent:''))}).observe(notice,{childList:true,characterData:true,subtree:true});let timingOwner=null,activePhase='',activeProgress='',splitLocked=false;
 let timingRecord=null;const startTiming=timing.start.bind(timing),stopTiming=timing.stop.bind(timing);timing.start=(generating=false)=>{startTiming(generating);timingRecord={id:crypto.randomUUID(),owner:timingOwner,startedAt:Date.now(),finished:false};};timing.stop=()=>{const result=stopTiming();if(result&&timingRecord&&!timingRecord.finished){timingRecord.finished=true;const message=notice.textContent||activeProgress;api.finishProgress('assistant',message);api.recordTiming(timingRecord.owner,{id:timingRecord.id,startedAt:timingRecord.startedAt,endedAt:Date.now(),kind:result.elapsedMs===null?'understanding':'split',totalMs:result.totalMs,understandingMs:result.understandingMs,splitMs:result.elapsedMs,status:/已停止|取消/.test(message)?'cancelled':/失败|未完成|未生成/.test(message)?'failed':'completed'});}return result;};

 function renderTiming(){const t=timing.read(),same=studio.adapter.get()===timingOwner;timingLabel.hidden=true;if(!t)return;if(!t.running&&same&&!busy){const button=document.getElementById('recognize');if(button&&/^(拆分中|生成中|接收结果中|保存中|AI理解中)/.test(button.textContent)){button.textContent=studio.adapter.get()?._generationStages?'分阶段生成':'任务已结束';button.disabled=studio.isBusy();}}const running=t.running&&same;if(running&&activePhase==='saving')return;if(running&&activePhase==='delivery'){api.finishProgress('assistant',activeProgress);q('[data-scope]').textContent=targetLabel();status(activeProgress);const stage=generationPanel.querySelector('[data-run-stage]');stage.textContent='接收结果中…';stage.disabled=true;const main=document.getElementById('recognize');main.textContent='接收结果中…';main.disabled=true;return;}if(running)api.reportProgress({owner:timingOwner,source:'assistant',taskId:timingRecord?.id,phase:activePhase,message:activeProgress,running:true});else if(same&&!busy)api.finishProgress('assistant',notice.textContent||activeProgress);if(running){q('[data-scope]').textContent=targetLabel();status((activePhase==='queued'?'排队中 · ':activePhase==='split'?'生成中 · ':activePhase==='generation'?'生成中 · ':'AI理解中 · ')+(activeProgress||'正在连接助手…')+' · 已用时 '+duration(['understanding','queued'].includes(activePhase)?t.totalMs:(t.elapsedMs??0)));const phaseButton=generationPanel.querySelector('[data-run-stage]');if(!generationPanel.hidden&&!phaseButton.hidden){phaseButton.textContent=activePhase==='queued'?'排队中…':activePhase==='split'||activePhase==='generation'?'生成中…':'准备参数…';phaseButton.disabled=true;}const mainButton=document.getElementById('recognize');if(studio.adapter.get()?._generationStages)mainButton.hidden=true;mainButton.textContent=activePhase==='queued'?'排队中…':activePhase==='split'?'生成中…':activePhase==='generation'?'生成中…':'AI理解中…';mainButton.disabled=true;}timingLabel.textContent=t.elapsedMs===null?'AI理解'+(t.running?'已用时 ':'耗时 ')+duration(t.understandingMs):'拆分'+(t.running?'已用时 ':'耗时 ')+duration(t.elapsedMs)+' · AI理解 '+duration(t.understandingMs)+' · 总计 '+duration(t.totalMs)}

 function restorePreparedAnalysis(){const owner=studio.adapter.get(),saved=owner?._assistantPreparedAnalysis;if(!saved||saved===preparedHydrated||busy)return;preparedHydrated=saved;const controls=discussionControls(saved.result);if(!saved.stale&&targetCurrent(owner,saved.before,saved.ids||[])&&(controls.canConfirm||controls.choices.length)){confirmation={owner,before:clone(saved.before),ids:clone(saved.ids||[]),analysisStage:owner._annotationLayerPlan?.analysisStage,plan:clone(saved.result),attachment:clone(saved.attachment||null),provider:saved.provider??provider.value,model:saved.model??model.value,...controls};}}
 const analysisTracker=createAnalysisTaskTracker({get:()=>studio.adapter.get(),revision:()=>taskWatchRevision,save:label=>{changed();return studio.saveCheckpoint(label)},request:(body,progress)=>ShijieSmartSplit.assistant(body,progress),inspect:id=>ShijieSmartSplit.assistantTask(id),progress:value=>{activePhase=value.status==='queued'?'queued':'understanding';activeProgress=value.message||'正在接收原分析回复';api.reportProgress({owner:studio.adapter.get(),source:'assistant',phase:activePhase,message:activeProgress});notice.textContent=activeProgress;renderTiming();}});
 const requestAssistant=(body,progress)=>analysisTracker.request(body,progress);let preparedHydrated=null;
 async function resumeAnalysisTask(owner){const watch=taskWatchRevision;activePhase='understanding';activeProgress='继续接收原分析任务，不重复分析…';render();try{while(watch===taskWatchRevision&&studio.adapter.get()===owner&&owner._assistantPendingTask){const value=await analysisTracker.resume();if(watch!==taskWatchRevision)break;if(value.done){if(studio.adapter.get()===owner){flow.reset(true);preparedHydrated=null;notice.textContent=owner._assistantPreparedAnalysis?.stale?'已保留修改前的分析回复，未绑定当前标注。':'原分析回复已接收并保存，等待确认；未自动生成图片。';}break}await new Promise(r=>setTimeout(r,1500));}}catch(e){autoRecoveryPaused.add(owner._projectId);notice.textContent=(e.saveFailed?'分析结果已接收，尚未保存；自动重试已暂停，请手动保存工程：':'原分析任务保留，自动接回已暂停：')+e.message;}finally{if(watch===taskWatchRevision){updateButtons();render();status(notice.textContent)}}}
 async function retainPending(value){try{const record=await window.ShijieCandidateStore?.retain({kind:'scene',candidate:value.candidate,before:value.owner,base:value.before,completeSplit:value.kind==='split'&&!value.layerSplit&&!value.incomplete});if(record)value.savedCandidateId=record.id}catch(e){notice.textContent='候选已生成但保存失败：'+e.message+'；请点击保存工程重试';status(notice.textContent)}}
 const flow=createFlow({onAnalysisCheckpoint:()=>studio.saveCheckpoint('分析回复与方案已保存'),onCheckpoint:async()=>{try{await studio.saveCheckpoint('AI任务完成')}catch(e){notice.textContent='结果仍在页面，但保存失败：'+e.message+'；请重试保存';status(notice.textContent)}},onHistory:(state,owner)=>{owner._assistantChat=state;changed()},get:()=>studio.adapter.get(),ids:selected,attachment:()=>attachment,request:body=>requestAssistant(body,(_,message,text,_partial,meta)=>{activePhase=meta?.status==='queued'?'queued':'understanding';activeProgress=message||activeProgress;notice.textContent=message;renderTiming();if(text){streamingText=text;render()}}),onName:(name,before,isCurrent)=>applySemanticTitle({get:()=>studio.adapter.get(),commit:(fn,label)=>studio.adapter.commit(fn,label)},before,name,isCurrent),onReply:(result,meta)=>{streamingText='';const controls=discussionControls(result);confirmation=result?.action==='discuss'&&!meta?.stale&&(controls.canConfirm||controls.choices.length)?{owner:studio.adapter.get(),before:clone(meta.before),ids:meta.ids.slice(),analysisStage:studio.adapter.get()?._annotationLayerPlan?.analysisStage,plan:clone(result),attachment:clone(meta.attachment||null),provider:provider.value,model:model.value,...controls}:null;if(pendingFirstStage){if(confirmation&&!meta?.stale&&confirmation.owner?._projectId===pendingFirstStage.projectId)stageSelect.value=pendingFirstStage.stage;pendingFirstStage=null;}notice.textContent=meta?.stale?'已保留基于修改前标注的讨论回复；请重新分析当前标注后再确认生成。':controls.choices.length?'点击选择想细化的方案，也可以直接补充要求。':controls.canConfirm?'方案已回复，可点击“确认并生成”，或继续补充要求。':'助手已回复，可继续交流。';render()},execute:executePlan=async(plan,doc,ids,messages,isCurrent,attachment,continueStage=false)=>{
 // Freeze before any rendering, async source preparation, or stage switch can change the control.
 const requestedImageBatch=batchChoice.freeze(stageSelectionKey(doc));
  if(studio.adapter.get()){delete studio.adapter.get()._assistantPreparedAnalysis;preparedHydrated=null;}
  if(['extract','generate'].includes(plan.action)){
   timing.split();activePhase='generation';activeProgress='准备生成独立素材…';renderTiming();notice.textContent=plan.action==='generate'?'正在参考创作独立素材，原图保持…':'正在提取独立素材，原图保持…';
   const generated=await ShijieImageGeneration.generateFromAssistant({...extractionOptions(doc,ids,plan,attachment),isCurrent,onProgress:(_v,message)=>{activeProgress=message;notice.textContent=message;renderTiming()},onOutcome:text=>{if(studio.adapter.get()?._projectId===doc?._projectId)flow.recordOutcome(text)},container:q('.assistant-media-tools')});flow.recordOutcome('独立素材已自动添加为图层，可撤销，尚未验收：'+plan.name);notice.textContent=generated.saveError?'独立素材已自动添加，可撤销；保存失败：'+generated.saveError+'；请重试保存。':'独立素材已自动添加为新图层，可撤销。';return;
  }
  if(plan.action==='remove'){
   if(!isCurrent())throw Error('工程或选区已改变');const config=ShijieOriginalAnnotations.removalPlan(doc,ids);config.prompt=plan.instruction+'\n'+config.prompt;
   if(removeFlow)await removeFlow.close();const rf=ShijieImageReplacement.createFlow({get:()=>studio.adapter.get(),ids:()=>ids.slice(),busy:()=>studio.isBusy(),lock:v=>{setBusy(v);studio.sync(false);q('[data-stop]').disabled=false},request:(scene,request,progress)=>ShijieSmartSplit.replaceImage(scene,request,progress),cancel:()=>ShijieSmartSplit.cancel(),release:scene=>ShijieSmartSplit.releaseSession(scene),archive:(before,next,targets)=>ShijieRefinementVersions.archiveChanges(before,next,targets),commit:async(before,next)=>{try{await studio.adapter.restore(next);await studio.adapter.finish(before,'AI助手按标注删除')}catch(e){await studio.adapter.restore(before);throw e}}});removeFlow=rf;const node=rf.open();try{const result=await rf.generate(config,(_v,m)=>notice.textContent=m);if(!result||!isCurrent())return;const replacement=result.nodes.find(n=>n.id===node.id),exp=replacement.imageReplacement?.expansion,beforeImage=exp?await ShijieImageReplacement.paddedImage(node.src,exp.outputWidth,exp.outputHeight,exp.left,exp.top):node.src;if(!isCurrent())return;pending={kind:'remove',removalFlow:rf,owner:studio.adapter.get(),before:rf.base(),candidate:result,selectionIds:ids.slice(),hasChanges:true};await retainPending(pending);ShijieCanvasComparison.show({before:beforeImage,after:result.nodes.find(n=>n.id===node.id).src,isCurrent,apply:()=>q('[data-apply]').click(),discard:()=>q('[data-discard]').click()});notice.textContent='删除候选已显示在主画布，左右对比后确认。'}catch(e){if(e.rejectedImage&&await showRejectedImage(e.rejectedImage,studio.adapter.get()))flow.recordOutcome('结构校验失败：'+String(e.rejectedImage.reason||e.message)+'；图片单独保留在本页，可点击“下载未应用图片”，未应用到工程。',true);await rf.close();removeFlow=null;throw e}return;
  }
  if(plan.action==='split'||plan.action==='background'||plan.action==='outpaint'){
   if(plan.action==='split'&&window.ShijieOriginalAnnotations?.verifiedPayload&&ShijieOriginalAnnotations.payload(studio.adapter.get(),ids)){const live=studio.adapter.get(),scopeId=ShijieOriginalAnnotations.scopeNode(live,ids)?.id||null,order=annotationOrderFor(live,scopeId);if(order){doc=clone(doc);doc._annotationOrders=clone(live._annotationOrders)}}
   if(!isCurrent())throw Error('操作已停止或工程已改变');
   timing.split();activePhase='split';activeProgress='准备生成参数…';renderTiming();
   const base=clone(doc),phased=plan.action==='split',oldSchedule=base._generationStages,previous=stageCurrent(base,oldSchedule)&&equal(oldSchedule.plan.layers,plan.layers)&&(oldSchedule.scope.node?.id||null)===(plan.reference==='selection'&&ids.length===1?ids[0]:null)?oldSchedule:null;
   if(phased&&continueStage&&!previous)throw Error('原图、标注或分层方案已改变，请重新分析生成安排；已有结果保留。');
   const scope=phased&&previous?clone(previous.scope):phased&&base._annotationLayerPlan?.previousScope?clone(base._annotationLayerPlan.previousScope):await verifiedSplitSource(base,plan.action==='outpaint'?[...studio.ids]:ids,plan);if(plan.directColor&&scope.annotations){scope.annotations=singleMarkedAnnotations(scope.annotations,plan.directColor)}if(!isCurrent()||!targetCurrent(studio.adapter.get(),base,ids)||plan.action==='outpaint'&&!equal(studio.adapter.get()?.nodes.find(n=>n.id===scope.node.id),scope.node))throw Error('工程或所选背景内容或尺寸已改变，未提交生成；请重新发送要求');
   const schedule=phased?(previous||{version:1,analysisStage:base._annotationLayerPlan?.analysisStage,id:StudioBase.id(),projectId:base._projectId,plan:clone(plan),scope:clone(scope),selectionIds:ids.slice(),completed:[],previousPlan:clone(base._annotationLayerPlan?.previousPlan||null),retainedText:clone(base._annotationLayerPlan?.retainedText||[]),dx:base._annotationLayerPlan?.previousOffset?.dx||0,dy:base._annotationLayerPlan?.previousOffset?.dy||0,bindingSource:base.comparisonSource||base.source||base.originalSource,bindingWidth:base.width,bindingHeight:base.height,bindingAnnotations:clone((scope.node?scope.node._sourceAnnotations:base._sourceAnnotations)||null),annotated:!!base._annotationLayerPlan}):null;

   if(schedule){storeGenerationStage(studio.adapter.get(),schedule);storeGenerationStage(base,schedule);if(schedule.analysisStage){studio.adapter.get()._generationStagesByType||={};studio.adapter.get()._generationStagesByType[schedule.analysisStage]=clone(schedule)}stageUI()}
   if(schedule&&!schedule._imageRegeneration&&deliveredPlanComplete(plan.layers,schedule.completed)){notice.textContent='已有结果已自动接回，方案已完成，没有重新生成。';await checkpointBeforeRequest('原任务已接回并结束');return}
   const remainingCounts=schedule?generationCounts(plan.layers,schedule.completed):null,selectedStage=schedule?((remainingCounts[stageSelect.value]||generationSummary(plan.layers,schedule.completed,schedule.reviewWarnings||[]).blockedReview[stageSelect.value])?stageSelect.value:['vector','text','image'].find(k=>remainingCounts[k])||'vector'):'all';
   if(phased&&selectedStage==='image')requireImagePlanCoverage(scope.annotations,plan.layers);
   if(selectedStage==='image'&&schedule?._imageRegeneration&&!regenerationImageIndices(schedule)?.length)throw Error('本批已结束，请先选择下一批重新生成或明确生成原未生成图片');
   const taskState={base,scope,plan:clone(plan),appendOnly:!phased||!!plan.directMarked,action:plan.action,seen:new Set([...(schedule?.completed.map(n=>n.id)||[]),...(schedule?.retainedText||[]).map(k=>k.node.id),...(schedule?.previousPlan?.completed||[]).map(n=>n.id)]),groupId:schedule?.id||StudioBase.id(),phased,regeneration:clone(schedule?._imageRegeneration?.normalMode?null:schedule?._imageRegeneration||null),regenerationStage:schedule,started:!!schedule?._imageRegeneration||!!schedule?.completed.length||!!schedule?.retainedText?.length||!!schedule?.previousPlan?.completed?.length,dx:schedule?.dx||0,dy:schedule?.dy||0};let phaseSnapshot=null;taskState.initialSeen=new Set(taskState.seen);activeProgress='正在生成'+({vector:'矢量',text:'文字',image:'图片'}[selectedStage]||'素材')+'…';renderTiming();

   const receive=createLayerReceiver({get:()=>studio.adapter.get(),prepare:async(raw,seen)=>{phaseSnapshot=reconcileRetainedText(raw,schedule?.retainedText||[]);return compactGenerated(phaseSnapshot,seen)},grow:(next,freshIds)=>growGeneratedScene(next,freshIds,bounded=>ShijieImageReplacement.growToFit(bounded,{maxPixels:36000000})),commit:async(current,next)=>{
    if(schedule){if(!stageCurrent(current,schedule))throw Error('原图或标注已改变，阶段结果已保留，未覆盖当前内容');const anchor=current.nodes[0],moved=anchor&&next.nodes.find(n=>n.id===anchor.id),dx=moved?moved.x-anchor.x:0,dy=moved?moved.y-anchor.y:0;Object.assign(schedule,{resourceStats:clone(phaseSnapshot._generationStage?.reuseStats||schedule.resourceStats||null),completed:clone(phaseSnapshot.nodes).filter(n=>!current._discardedGenerationIds?.includes(n.id)),dx:(taskState.dx||0)+dx,dy:(taskState.dy||0)+dy,bindingSource:next.comparisonSource||next.source||next.originalSource,bindingWidth:next.width,bindingHeight:next.height,bindingAnnotations:clone((scope.node?next.nodes.find(n=>n.id===scope.node.id)?._sourceAnnotations:next._sourceAnnotations)||null),error:null});next._generationStages=clone(schedule);if(schedule.analysisStage){next._generationStagesByType||={};for(const [k,v] of Object.entries(next._generationStagesByType)){if(k===schedule.analysisStage||v.bindingSource!==(current.comparisonSource||current.source||current.originalSource))continue;v.dx=(v.dx||0)+dx;v.dy=(v.dy||0)+dy;v.bindingSource=next.comparisonSource||next.source||next.originalSource;v.bindingWidth=next.width;v.bindingHeight=next.height;v.bindingAnnotations=clone(schedule.bindingAnnotations)}next._generationStagesByType[schedule.analysisStage]=clone(schedule);for(const value of Object.values(next._annotationStagePlans||{}))if(annotationEqual(value.annotations,schedule.scope.node?current.nodes.find(n=>n.id===schedule.scope.node.id)?._sourceAnnotations:current._sourceAnnotations))value.annotations=clone(schedule.bindingAnnotations);if(next._annotationLayerPlan?.analysisStage===schedule.analysisStage)next._annotationLayerPlan=clone(next._annotationStagePlans[schedule.analysisStage]);next._partial=!allAnnotatedStagesComplete(next)}}
    await studio.adapter.commit(()=>Object.assign(current,next),'加入已生成图层');studio.sync(false);
   },save:async complete=>{
    if(!complete&&backedUpPartial(phaseSnapshot,savedJobId,!!window.SHIJIE?.sharedCodex)){
     deferredLayers=true;
     return;
    }
    await studio.saveCheckpoint(complete?'生成结果回传完成':'生成一层完成');
    deferredLayers=false;
    if(phaseSnapshot?._generationRecoveryId)try{await ShijieSmartSplit.ackGenerationRecovery(phaseSnapshot,studio.adapter.get()._projectId)}catch{flow.recordOutcome('主工程已保存，兜底恢复记录暂保留，未重发生成')}},completed:()=>{studio.setInitial(studio.adapter.get(),{generatedResults:true})}},taskState);
   let result,vectorWarnings=[],deliveredCount=0,submittedJobId=null,savedJobId=null,deferredLayers=false;
   try{
    result=await ShijieSmartSplit.assistantSplit({image:scope.image,width:scope.width,height:scope.height,title:plan.name||base.title||'指定拆层',layers:plan.layers,projectId:base._projectId,...(schedule?{stage:selectedStage,imageLimit:imageBatchRequestLimit(schedule,requestedImageBatch),completed:clone(schedule.completed),...(selectedStage==='image'&&regenerationImageIndices(schedule)?.length?{imageIndices:regenerationImageIndices(schedule)}:{}),...(schedule.previousPlan?{previousPlan:clone(schedule.previousPlan)}:{})}:{}),...(['background','outpaint'].includes(plan.action)?{backgroundOnly:true,...(plan.action==='outpaint'?{outpaint:true}:{})}:{}),...(scope.annotations?{annotations:clone(scope.annotations)}:{})},async(value,message,_text,partial,meta)=>{
     activePhase=meta?.status==='completed'?'delivery':meta?.status==='queued'?'queued':'split';if(activePhase==='delivery'){activeProgress='正在接收结果…';notice.textContent=activeProgress;renderTiming()}if(schedule&&meta?.jobId&&studio.adapter.get()?._projectId===schedule.projectId){schedule.pendingJobId=meta.jobId;delete schedule.terminalStatus;schedule.pendingStatus=meta.status;storeGenerationStage(studio.adapter.get(),schedule);if(submittedJobId!==meta.jobId){submittedJobId=meta.jobId;changed();const saved=await studio.saveCheckpoint('记录已提交任务，刷新只取回不重发');if(saved?.persistedVersion)savedJobId=meta.jobId}}activeProgress=activePhase==='delivery'?'正在接收结果…':message;notice.textContent=activeProgress;renderTiming();
     if(partial?.nodes?.length){if(studio.adapter.get()?._projectId===base._projectId){await receive(partial);notice.textContent=taskState.regeneration?'本批已新放置 '+generationNewDeliveryCount(taskState)+' 层图片，旧版本保留；未成功位置仍显示旧图。':selectedStage==='image'&&partial._generationStage?.reuseStats?.positions>0?'本批生图'+(partial._generationStage.imageRequests||0)+'款，已放置'+partial._generationStage.reuseStats.placed+'/'+partial._generationStage.reuseStats.positions+'处；同款自动复制。':'已完成 '+taskState.seen.size+'/'+plan.layers.length+' 层，已加入画布；可以继续编辑。';}else notice.textContent='已完成 '+partial.nodes.length+'/'+plan.layers.length+' 层，已保留在原批次记录。';}
    });
    if((!result?.nodes?.length&&!result?.recognition?.vectorReviewWarnings?.length)||result.nodes.length>plan.layers.length||result.nodes.some((n,at)=>{const i=n._generationPlanIndex??at;return !plan.layers[i]||(n.type!==(plan.layers[i].layerType||'image')&&!(plan.layers[i].reuseOf!=null&&n.type==='path'&&['path','rect','ellipse'].includes(plan.layers[i].layerType)))||n.name!==plan.layers[i].name||(n.type==='image'&&!n.src)||n.provenance==='source-crop-fallback'}))throw Error('拆层结果与指定清单不符，已有结果已保留');
    vectorWarnings=result.recognition?.vectorReviewWarnings||[];
    if(schedule&&studio.adapter.get()?._projectId===base._projectId){schedule.reviewWarnings=[...(schedule.reviewWarnings||[]).filter(w=>!schedule.completed.some(n=>n._generationPlanIndex===w.index)&&!vectorWarnings.some(v=>v.index===w.index)),...clone(vectorWarnings)];storeGenerationStage(studio.adapter.get(),schedule);}
    if(studio.adapter.get()?._projectId===base._projectId)await receive(result,true);deliveredCount=taskState.regeneration?generationNewDeliveryCount(taskState):result.nodes.length;
    activePhase='saving';stageUI();const current=studio.adapter.get(),measured=timing.read();
    if(!taskState.appendOnly&&current?._projectId===base._projectId){if(vectorWarnings.length){current._partial=true;current.recognition={...current.recognition,vectorReviewWarnings:clone(vectorWarnings),reviewStatus:'NEEDS_REVIEW',extractionStatus:'INCOMPLETE'};}current.recognition??={};current.recognition.timing={completedAt:new Date().toISOString(),elapsedMs:measured.elapsedMs,understandingMs:measured.understandingMs,totalMs:measured.totalMs};current.recognition.splitTimings=splitTimingHistory(base,current.recognition.timing);await studio.saveCheckpoint(result._partial?'所选阶段完成':'拆分全部完成');if(result._generationRecoveryId)try{await ShijieSmartSplit.ackGenerationRecovery(result,current._projectId)}catch{}}
    if(vectorWarnings.length){const failed=generationReview(plan.layers,[],vectorWarnings),counts={vector:0,text:0,image:0},labels={vector:'矢量',text:'文字',image:'图片'};for(const i of failed)counts[generationKind(plan.layers[i])]++;const summary=Object.keys(labels).filter(k=>counts[k]).map(k=>counts[k]+'个'+labels[k]).join('、'),reasons=[...new Set(vectorWarnings.map(w=>String(w.reason||'未返回生成结果')))];flow.recordOutcome(summary+'未生成：'+reasons.join('；')+'。原图和已有图层保留。',true);}
    if(deliveredCount)flow.recordOutcome((taskState.regeneration?'本批已新放置 ':'已完成 ')+deliveredCount+'/'+plan.layers.length+' 层，主工程已保存；'+(result._partial?'其余对象未完成。':'尚需人工验收。'));
    notice.textContent=deliveredCount?(taskState.regeneration?'本批已新放置 ':'已生成 ')+deliveredCount+' 层，'+(current?._projectId===base._projectId?'已加入画布并保存，可撤销。':'已保留在原批次记录。'):taskState.regeneration?'本批未生成新图片；旧图保留。':'本轮未生成图层；原图和已有图层保留。';
   }catch(error){
    if(error.partial?.nodes?.length&&studio.adapter.get()?._projectId===base._projectId)try{await receive(error.partial)}catch(saveError){error.message+='；'+saveError.message}
    if(deferredLayers&&studio.adapter.get()?._projectId===base._projectId){
     try{await studio.saveCheckpoint('保留本批已回传图层')}catch(saveError){error.message+='；部分图层写入工程失败：'+saveError.message}
    }
    if(error.deliveryPending||error.submissionUnknown){if(schedule&&studio.adapter.get()?._projectId===schedule.projectId){schedule.blocked=true;schedule.pendingJobId=error.jobId||result?._assistantJobId||phaseSnapshot?._assistantJobId||null;storeGenerationStage(studio.adapter.get(),schedule)}throw error;}
    if(schedule&&studio.adapter.get()?._projectId===schedule.projectId){schedule.error=String(error.message||'阶段未完成');storeGenerationStage(studio.adapter.get(),schedule)}
    const delivered=generationNewDeliveryCount(taskState);if(delivered)flow.recordOutcome('任务未全部完成；本轮已新加入 '+delivered+' 层，其余已生成素材可在原工程继续接收');
    if(delivered)throw Error(generationFailureMessage(error.message,delivered));throw error;
   }
   if(schedule&&studio.adapter.get()?._projectId===schedule.projectId){schedule.pendingJobId=null;schedule.blocked=false;delete schedule.pendingStatus;storeGenerationStage(studio.adapter.get(),schedule);await studio.saveCheckpoint('本批任务已完成回传')}
   if(schedule?.analysisStage&&studio.adapter.get()?._projectId===schedule.projectId){studio.adapter.get()._generationStagesByType||={};studio.adapter.get()._generationStagesByType[schedule.analysisStage]=clone(schedule)}
   if(schedule){notice.textContent=taskState.regeneration?(deliveredCount?'本批已新放置'+deliveredCount+'层图片':'本批未生成新图片，旧图保留')+'；'+(regenerationImageIndices(schedule)?.length?'本批仍有'+regenerationImageIndices(schedule).length+'个位置未完成，可重试':'本批处理已结束')+(schedule._imageRegeneration.remainingGroups?.length?'；还待重新生成'+regenerationResourcesLeft(schedule)+'款，请选择下一批':''):(vectorWarnings.length?'本轮未全部完成 · ':'阶段完成 · ')+generationSummary(plan.layers,schedule.completed,schedule.reviewWarnings||[]).text+'；已有结果已保存，未完成项可继续生成。';timing.stop();status(notice.textContent);}
   return;
  }
  if(plan.action==='correct'){
   if(!isCurrent())throw Error('操作已停止或工程已改变');if(!equal([...plan.targetIds].sort(),[...ids].sort()))throw Error('修正目标与当前选择不一致，请重新选择');
   const imageTarget=ids.length===1&&doc.nodes.find(n=>n.id===ids[0]&&n.type==='image'&&n.src);
   if(imageTarget){
    if(removeFlow)await removeFlow.close();
    timing.split();activePhase='generation';activeProgress='正在生成所选图片修改候选…';renderTiming();
    const rf=ShijieImageReplacement.createFlow({get:()=>studio.adapter.get(),ids:()=>ids.slice(),busy:()=>studio.isBusy(),lock:v=>{setBusy(v);studio.sync(false);q('[data-stop]').disabled=false},request:(scene,request,progress)=>ShijieSmartSplit.replaceImage(scene,request,progress),cancel:()=>ShijieSmartSplit.cancel(),release:scene=>ShijieSmartSplit.releaseSession(scene),archive:(before,next,targets)=>ShijieRefinementVersions.archiveChanges(before,next,targets),commit:async(before,next)=>{try{await studio.adapter.restore(next);await studio.adapter.finish(before,'AI助手修改所选图片')}catch(e){await studio.adapter.restore(before);throw e}}});
    removeFlow=rf;const node=rf.open();try{const result=await rf.generate(correctionOptions(plan,attachment),(_v,message)=>{activeProgress=message;notice.textContent=message;renderTiming()});if(!result||!isCurrent()){await rf.close();removeFlow=null;return}const after=result.nodes.find(n=>n.id===node.id).src;pending={kind:'replace',removalFlow:rf,owner:studio.adapter.get(),before:rf.base(),candidate:result,selectionIds:ids.slice(),hasChanges:after!==node.src};await retainPending(pending);ShijieCanvasComparison.show({before:node.src,after,isCurrent,apply:()=>q('[data-apply]').click(),discard:()=>q('[data-discard]').click()});notice.textContent='图片修改候选已生成，请对比后确认应用。';return}catch(e){if(e.rejectedImage&&await showRejectedImage(e.rejectedImage,studio.adapter.get()))flow.recordOutcome('结构校验失败：'+String(e.rejectedImage.reason||e.message)+'；图片单独保留在本页，可点击“下载未应用图片”，未应用到工程。',true);await rf.close();removeFlow=null;throw e}
   }
   const result=await ShijieSelectedRefine.requestPreview({action:'correct',messages:[...messages.slice(-18),{role:'user',content:plan.instruction}]},ids);if(!isCurrent())throw Error('操作已停止或工程已改变');if(!result)throw Error('未得到修正候选，请查看任务提示');
   const images=await Promise.all([ProjectThumbnail.render({kind:'image',doc:result.before}),ProjectThumbnail.render({kind:'image',doc:result.candidate})]);if(!isCurrent())throw Error('目标内容已改变，候选未应用');
   flow.recordOutcome(result.hasChanges?'修正候选已生成，尚未应用或验收':'执行返回无可应用修改');pending={...result,selectionIds:ids.slice(),owner:studio.adapter.get()};await retainPending(pending);q('.assistant-candidate-images').replaceChildren();images.forEach((src,i)=>{const figure=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption');img.src=src;img.alt=i?'候选预览':'修改前';caption.textContent=img.alt;figure.append(caption,img);q('.assistant-candidate-images').append(figure)});ShijieCanvasComparison.show({before:sceneImage(result.before),after:sceneImage(result.candidate),isCurrent,apply:()=>q('[data-apply]').click(),discard:()=>q('[data-discard]').click()});notice.textContent=result.hasChanges?'候选已生成，请在主画布对比后应用。':'本次没有可应用修改，工程保持。';return;
  }
  throw Error('当前操作尚未接入，工程没有修改');
 }});
 api.conversation=()=>flow.messages();
 async function models(){const id=++modelRequest,source=provider.value;notice.textContent='正在读取模型连接…';try{const result=await ShijieSmartSplit.assistantModels(source);if(id!==modelRequest)return;model.replaceChildren();for(const m of result.models||[]){const option=document.createElement('option');option.value=m.id;option.textContent=m.name||m.id;option.selected=m.id===result.model;model.append(option)}notice.textContent=result.ready?'已连接 · '+(source==='auto'?'当前 AI 连接':source==='tygpt'?'本人TYGPT':'本机Codex'):(source==='auto'?'当前 AI 连接尚未就绪，请检查连接设置':source==='tygpt'?'TYGPT 尚未连接，请在连接设置填写 Key 并检查':'Codex 尚未登录，请打开连接设置完成登录');return result;}catch(e){if(id===modelRequest){model.replaceChildren(new Option('连接不可用',''));notice.textContent=e.message}}finally{if(id===modelRequest){const feedback=document.querySelector('[data-assistant-connection]');if(feedback)feedback.textContent=notice.textContent}}}
 provider.onchange=()=>{model.replaceChildren(new Option('使用当前模型',''));models()};
 async function sendMessage(text,binding=null){if(busy||studio.isBusy()||!text.trim())return;const existing=studio.adapter.get();if(!await canStart(existing))return;const schedule=existing?._generationStages;if(lastActionRecovery?.analysis&&confirmation?.canConfirm&&/^(?:继续|继续生成|确认|确认生成|开始生成|生成|全部生成)[啊吧！!。\s]*$/.test(text.trim())){flow.recordInstruction(text);input.value='';return runPreparedGeneration()}if(continuationStage(existing,text,binding,attachment)){flow.recordInstruction(text);input.value='';stageSelect.value='image';return stageRun.onclick()}confirmation=null;busy=true;streamingText='';input.value='';timingOwner=studio.adapter.get();activePhase='understanding';activeProgress='';timing.start();renderTiming();const timer=setInterval(renderTiming,500);notice.textContent='正在理解画面与要求…';const promise=flow.send(text,provider.value,model.value,binding);render();let reply=null;try{reply=await promise;}catch(e){notice.textContent=e.deliveryPending||e.submissionUnknown?e.message:e.name==='AbortError'?'已停止，已完成图层保留在原工程或原批次记录中。':'未完成：'+e.message}finally{clearInterval(timer);if(window.ShijieCanvasComparison?.isProgress?.())ShijieCanvasComparison.close();if(splitLocked){splitLocked=false;setBusy(false);studio.sync(false)}const finished=timing.stop();renderTiming();if(studio.adapter.get()===timingOwner)status(notice.textContent+(finished.elapsedMs===null?' · AI理解耗时 '+duration(finished.understandingMs):' · 拆分耗时 '+duration(finished.elapsedMs)+' · 总计 '+duration(finished.totalMs)));busy=false;updateButtons();render();}}
 stageRun.onclick=async()=>{if(busy||studio.isBusy())return;const owner=studio.adapter.get();if(!await canStart(owner))return;const schedule=owner?._generationStages;const scopeId=owner?._annotationActiveScope||null,scopeIds=scopeId?[scopeId]:[],currentMarks=window.ShijieOriginalAnnotations?.payload(owner,scopeIds);if(!schedule?.plan?.layers?.length&&unclassifiedMarks(owner,currentMarks,scopeId).length)return api.sendAnnotations(owner,scopeIds,{operation:'reference'});{const kind=stageSelect.value,cached=stageForKind(owner,kind,schedule);if(kind==='image'&&cached&&stageCoverage(currentMarks,cached.plan.layers,kind).missing.length)return api.sendAnnotations(owner,cached.selectionIds||[],{preferredStage:kind,startGeneration:true,forcePrepare:true});if(!cached||!stageCurrent(owner,cached))return api.sendAnnotations(owner,cached?.selectionIds||scopeIds,{preferredStage:kind,startGeneration:true})}if(owner?._annotationLayerPlan?.analysisStage&&stageSelect.value!==owner._annotationLayerPlan.analysisStage){return api.sendAnnotations(owner,schedule?.selectionIds||[],{preferredStage:stageSelect.value,startGeneration:true})}if(!stageCurrent(owner,schedule)){notice.textContent='原图、标注或方案已改变，请重新分析生成安排。';return}const remainder=generationSummary(schedule.plan.layers,schedule.completed,schedule.reviewWarnings||[]);if(!remainder.todo[stageSelect.value]&&!remainder.blockedReview[stageSelect.value]&&!regenerationImageIndices(schedule)?.length&&!(!schedule._imageRegeneration?.normalMode&&schedule._imageRegeneration?.remainingGroups?.length)){notice.textContent='已有结果已自动接回，本类已完成，没有重新生成。';await checkpointBeforeRequest('原任务已接回并结束');render();return}if(stageSelect.value==='image'&&schedule._imageRegeneration&&!regenerationImageIndices(schedule)?.length){if(!schedule._imageRegeneration.normalMode&&schedule._imageRegeneration.remainingGroups?.length)return api.previewImageRegeneration([]);notice.textContent='本批已结束；请选择下一批重新生成，或明确生成原未生成图片。';return}busy=true;timingOwner=owner;timing.start(true);activePhase='saving';activeProgress='保存已有结果，准备生成参数…';render();try{await checkpointBeforeRequest('继续生成前保存已有结果');await executePlan(clone(schedule.plan),clone(owner),schedule.selectionIds||[],[],()=>studio.adapter.get()?._projectId===owner._projectId,undefined,true);if(studio.adapter.get()?._projectId===owner._projectId){await studio.saveCheckpoint('阶段完成记录')}}catch(e){notice.textContent=e.message}finally{if(splitLocked){splitLocked=false;setBusy(false)}timing.stop();busy=false;updateButtons();render();if(notice.textContent)status(notice.textContent)}};
 function syncImageRegenerationUI(doc,kind){
  const schedule=stageForKind(doc,'image',doc?._generationStages);let proposal=null,error='';try{if(kind==='image'&&schedule)proposal=prepareImageRegeneration(doc,schedule,[])}catch(e){error=e.message}
  regenerateImages.hidden=kind!=='image'||!schedule?.completed?.some(n=>n.type==='image')&&!schedule?._imageRegeneration;
  regenerateImages.disabled=busy||studio.isBusy()||!proposal;const queued=schedule?._imageRegeneration&&regenerationResourcesLeft(schedule);regenerateImages.textContent=queued?'下一批重新生成':'重新生成图片';if(kind==='image'&&queued)generationPanel.querySelector('[aria-label="阶段待办统计"]').textContent+='；还待重新生成'+queued+'款';normalImageGeneration.hidden=kind!=='image'||!schedule?._imageRegeneration||!originalImagePendingIndices(schedule).length;normalImageGeneration.disabled=busy||studio.isBusy();regenerateImages.title=error||'先查看本次款数与同款范围，确认后才重新生成；旧图片保留到新结果成功。';
  if(regenerationPreview){try{if(kind!=='image'||regenerationPreview.owner!==doc||!equal(prepareImageRegeneration(doc,schedule,regenerationPreview.proposal.selectionIds,regenerationPreview.proposal.batchSize),regenerationPreview.proposal))regenerationPreview=null}catch{regenerationPreview=null}}
  regenerationConfirm.hidden=!regenerationPreview;regenerationCount.disabled=busy||studio.isBusy();for(const button of regenerationConfirm.querySelectorAll('button'))button.disabled=busy||studio.isBusy();
 }
 function paintRegenerationPreview(){if(!regenerationPreview)return;const {owner,proposal}=regenerationPreview,schedule=stageForKind(owner,'image',owner._generationStages),summary=generationPanel.querySelector('[data-image-regeneration-summary]'),names=proposal.indices.map(i=>schedule.plan.layers[i].name);const batch=batchOptions(proposal.totalResources,imageBatch.value==='0'&&proposal.batchSize===proposal.totalResources?'0':String(proposal.batchSize));imageBatch.innerHTML=batch.options.map(n=>'<option value="'+n+'">'+(n===0?'全部':n)+'</option>').join('');imageBatch.dataset.batchMaximum=String(batch.maximum);imageBatch.value=batch.selected;imageBatch.disabled=busy||studio.isBusy()||batch.disabled;regenerationQuantity.hidden=true;regenerationCount.max=String(proposal.totalResources);regenerationCount.value=String(proposal.batchSize);summary.title=names.join('、');summary.textContent='本次重新生成 '+proposal.resources+' 款，覆盖 '+proposal.positions+' 个位置'+(proposal.selectionIds.length?'（已包含同款关联位置）':'')+'；另有'+proposal.remainingGroups.length+'款等待下一批。范围：'+names.slice(0,6).join('、')+(names.length>6?'等'+names.length+'处':'')+'。新图按原标注落位，旧版本保留；成功加入后才隐藏对应旧版，失败或取消仍显示旧图。';}
 api.previewImageRegeneration=(ids=[])=>{if(busy||studio.isBusy())return;const owner=studio.adapter.get(),schedule=stageForKind(owner,'image',owner?._generationStages);try{const proposal=prepareImageRegeneration(owner,schedule,ids,batchChoice.freeze(stageSelectionKey(owner))==='0'?'all':batchChoice.freeze(stageSelectionKey(owner)));confirmation=null;regenerationPreview={owner,proposal};opened(true);syncStageOwner();stageSelect.value='image';paintRegenerationPreview();render();regenerationConfirm.scrollIntoView({block:'nearest'});generationPanel.querySelector('[data-confirm-image-regeneration]').focus()}catch(e){notice.textContent=e.message}};
 regenerationCount.oninput=()=>{if(!regenerationPreview||busy||studio.isBusy())return;try{const {owner,proposal}=regenerationPreview;if(studio.adapter.get()!==owner)throw Error('工程已切换');regenerationPreview.proposal=prepareImageRegeneration(owner,stageForKind(owner,'image',owner._generationStages),proposal.selectionIds,regenerationCount.value);paintRegenerationPreview()}catch(e){notice.textContent=e.message}};
 regenerationAll.onclick=()=>{if(!regenerationPreview||busy||studio.isBusy())return;regenerationCount.value=String(regenerationPreview.proposal.totalResources);regenerationCount.oninput()};
 normalImageGeneration.onclick=async()=>{if(busy||studio.isBusy())return;const owner=studio.adapter.get(),schedule=stageForKind(owner,'image',owner?._generationStages),indices=originalImagePendingIndices(schedule);if(!stageCurrent(owner,schedule)||!indices.length)return;busy=true;try{await studio.adapter.commit(()=>{if(studio.adapter.get()!==owner)throw Error('工程已切换');const next=clone(schedule);next._imageRegeneration.normalMode=true;next._imageRegeneration.normalIndices=indices;storeGenerationStage(owner,next)},'准备生成原未生成图片');await studio.saveCheckpoint('原未生成图片范围已保存');stageSelect.value='image';busy=false;await stageRun.onclick()}catch(e){notice.textContent=e.message}finally{busy=false;render()}};

 regenerateImages.onclick=()=>api.previewImageRegeneration([]);
 generationPanel.querySelector('[data-cancel-image-regeneration]').onclick=()=>{regenerationPreview=null;render()};
 generationPanel.querySelector('[data-confirm-image-regeneration]').onclick=async()=>{if(busy||studio.isBusy()||!regenerationPreview)return;const preview=regenerationPreview,owner=studio.adapter.get();if(!await canStart(owner))return;if(preview.owner!==owner){regenerationPreview=null;render();return}try{const schedule=stageForKind(owner,'image',owner._generationStages),ids=preview.proposal.selectionIds.map(id=>{const old=owner.nodes.find(n=>n.id===id);if(old&&!old.versionArchived)return id;const index=old?._generationPlanIndex??preview.proposal.entries?.find(e=>e.oldIds?.includes(id))?.index;return owner.nodes.find(n=>!n.versionArchived&&n._generationTask===schedule.id&&n._generationPlanIndex===index)?.id}).filter(Boolean);preview.proposal=prepareImageRegeneration(owner,schedule,ids,preview.proposal.batchSize)}catch(error){notice.textContent='已接回已有结果，请重新选择本次重生范围：'+error.message;render();return}busy=true;render();try{await studio.adapter.commit(()=>{if(studio.adapter.get()!==owner)throw Error('工程已切换');applyImageRegeneration(owner,preview.proposal)},'准备重新生成图片，保留旧结果');await checkpointBeforeRequest('重新生成范围已保存');regenerationPreview=null;stageSelect.value='image';busy=false;await stageRun.onclick()}catch(e){notice.textContent='重新生成未发起：'+e.message}finally{busy=false;updateButtons();render()}};
 generationPanel.querySelector('[data-rebuild-vectors]').onclick=async()=>{if(busy||studio.isBusy())return;const owner=studio.adapter.get(),schedule=owner?._generationStages;if(!stageCurrent(owner,schedule))return;const ids=new Set(schedule.completed.filter(needsVectorRebuild).map(n=>n.id));if(!ids.size)return;try{await studio.adapter.commit(()=>{for(const n of owner.nodes)if(ids.has(n.id)){n.versionArchived=true;n.visible=false;n.hidden=true;n.name+=' · 原图重建前';}schedule.completed=schedule.completed.filter(n=>!ids.has(n.id));schedule.reviewWarnings=[];schedule.error=null;storeGenerationStage(owner,schedule);owner._partial=true;},'重新按原图生成矢量');stageSelect.value='vector';await stageRun.onclick();}catch(e){notice.textContent=e.message;render()}};
 q('[data-send]').onclick=()=>sendMessage(input.value.trim()||(attachment?'请分析这张粘贴的参考图片，先讨论，不生成。':''));
 async function runPreparedGeneration(){const owner=studio.adapter.get();if(busy||studio.isBusy()||!await canStart(owner))return;if(!confirmation?.canConfirm||!confirmationCurrent()){notice.textContent='方案或原图已改变，请重新准备变化的对象';render();return}const selectedConfirmation=confirmation;let ready,boundAttachment;try{ready=preparedGenerationPlan(selectedConfirmation,owner);boundAttachment=confirmationAttachment(selectedConfirmation,attachment)}catch(error){notice.textContent=error.message;confirmation=null;render();status(notice.textContent);return}ready.name||=owner.title||'标注分层';ready.reference||=selectedConfirmation.ids.length===1?'selection':'original';busy=true;timingOwner=owner;timing.start(true);activePhase='saving';activeProgress='沿用已确认方案，保存后直接提交生成…';render();try{await checkpointBeforeRequest('按已确认方案生成前保存');flow.recordOutcome('沿用已确认方案直接生成，未重新进行整图理解');await executePlan(ready,clone(owner),selectedConfirmation.ids.slice(),[],()=>studio.adapter.get()?._projectId===owner._projectId,boundAttachment);confirmation=null;}catch(e){notice.textContent=e.message}finally{if(splitLocked){splitLocked=false;setBusy(false)}timing.stop();busy=false;updateButtons();render();status(notice.textContent)}}
 confirmGeneration.onclick=()=>{const owner=studio.adapter.get();if(owner?._annotationLayerPlan?.analysisStage&&stageSelect.value!==owner._annotationLayerPlan.analysisStage)return api.sendAnnotations(owner,confirmation?.ids||[],{preferredStage:stageSelect.value,startGeneration:true});if(!confirmation?.canConfirm||!confirmationCurrent()){confirmation=null;notice.textContent='工程或选区已改变，请重新分析方案。';render();return}return runPreparedGeneration()};
 q('[data-stop]').onclick=async()=>{flow.invalidate();q('[data-stop]').disabled=true;notice.textContent='正在停止…';try{const jobs=pendingGenerationJobs(studio.adapter.get()).filter(j=>!j.state.detached);if(jobs.length){for(const job of jobs){const value=await ShijieSmartSplit.assistantTask(job.id);if(value.deliveryPending||['queued','running','delivery-pending'].includes(value.status))await ShijieSmartSplit.cancelAssistantTask(job.id)}await ShijieSmartSplit.cancel();notice.textContent='已请求停止原任务；已有结果保留，等待后台确认。';status(notice.textContent);return}const previousRemove=removeFlow;removeFlow=null;try{if(previousRemove)await previousRemove.close();if(window.ShijieImageGeneration?.active())await ShijieImageGeneration.close()}finally{await ShijieSmartSplit.cancel()}}finally{q('[data-stop]').disabled=false}};
 q('[data-clear]').onclick=()=>{if(busy)return;clearAttachment();confirmation=null;if(removeFlow){removeFlow.close().catch(e=>notice.textContent=e.message);removeFlow=null}ShijieCanvasComparison.close();flow.reset();streamingText='';pending=null;log.replaceChildren();notice.textContent='已开始新对话';render()};
 q('[data-apply]').onclick=async()=>{let applyingRemoval=null;const appliedCandidateId=pending?.savedCandidateId;try{if(!pending||studio.adapter.get()?._projectId!==pending.owner?._projectId)throw Error('已切换工程，请回到生成候选的工程');if(!targetCurrent(studio.adapter.get(),pending.before,pending.selectionIds))throw Error('目标内容已修改，候选仍已保留，未覆盖当前内容');if(pending.kind==='split'){
    const transaction=pending;pending=null;busy=true;setBusy(true);const next=clone(transaction.candidate);next._assistantChat=clone(transaction.owner._assistantChat);next._assistantCandidates=(transaction.owner._assistantCandidates||[]).filter(r=>r.id!==transaction.savedCandidateId);try{await studio.adapter.restore(next);await studio.adapter.finish(transaction.before,'应用指定拆层');if(!transaction.layerSplit)studio.setInitial(studio.adapter.get(),{completedSplit:true});timingOwner=studio.adapter.get();studio.select([],false,false)}catch(e){await studio.adapter.restore(transaction.before);throw e}finally{busy=false;setBusy(false);studio.sync(false)}
   }else if(['remove','replace'].includes(pending.kind)){const tx=pending;pending=null;removeFlow=null;applyingRemoval=tx.removalFlow;await tx.removalFlow.apply();applyingRemoval=null}else ShijieSelectedRefine.applyPreview(pending);ShijieCanvasComparison.close();pending=null;flow.recordOutcome('已确认应用候选，可撤销；应用不代表已验收合格');if(appliedCandidateId&&studio.adapter.get())studio.adapter.get()._assistantCandidates=(studio.adapter.get()._assistantCandidates||[]).filter(r=>r.id!==appliedCandidateId);try{await studio.saveCheckpoint('确认应用');notice.textContent='已应用并保存，可撤销。'}catch(e){notice.textContent='已应用，但保存失败：'+e.message+'；请重试保存'};if(studio.adapter.get()?.recognition?.assistantDirected)status('拆分完成，未检查')}catch(e){if(applyingRemoval)await applyingRemoval.close().catch(()=>{});notice.textContent=e.message}render()};q('[data-discard]').onclick=async()=>{const savedCandidateId=pending?.savedCandidateId;if(pending&&['remove','replace'].includes(pending.kind)){pending.removalFlow.close().catch(e=>notice.textContent=e.message);removeFlow=null}ShijieCanvasComparison.close();pending=null;flow.recordOutcome('已放弃候选，未应用');notice.textContent='已放弃候选';if(savedCandidateId)try{await ShijieCandidateStore.remove(savedCandidateId)}catch(e){notice.textContent='候选已放弃，但保存失败：'+e.message}render()};
 input.addEventListener('input',()=>{q('[data-send]').disabled=busy||studio.isBusy()||(!input.value.trim()&&!attachment)});input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();q('[data-send]').click()}});
 const toggle=document.createElement('button');toggle.id='assistant-toggle';toggle.type='button';toggle.textContent='✦ AI助手';toggle.setAttribute('aria-controls','free-assistant');
 const top=document.querySelector('.app-header .header-actions');document.querySelector('.workspace-switch').after(toggle);const settingsButton=document.createElement('button');settingsButton.type='button';settingsButton.id='assistant-model-settings';settingsButton.textContent='模型设置';settingsButton.setAttribute('aria-haspopup','dialog');top.prepend(settingsButton);const modelSettingsDialog=document.createElement('dialog');modelSettingsDialog.className='codex-dialog unified-model-settings';modelSettingsDialog.innerHTML='<form method="dialog"><strong>连接设置</strong><button aria-label="关闭模型设置">×</button></form><section data-text-settings><h4>AI助手 · 理解与规划</h4><p data-assistant-connection role="status"></p><div class="tygpt-connection"><h4>TYGPT 连接</h4><p class="model-settings-help">填写本人 TYGPT Key，仅交给本机服务保存；不会存入浏览器。</p><label>TYGPT Key<span class="assistant-key-row"><input data-tygpt-key type="password" aria-label="TYGPT Key" autocomplete="new-password" placeholder="已有配置无需重复填写；更新时输入新 Key"><button type="button" data-tygpt-reveal aria-pressed="false">显示</button></span></label><div class="assistant-connection-actions"><button type="button" data-tygpt-save>保存并检查</button><button type="button" data-tygpt-check>检查已有连接</button></div><p data-tygpt-status role="status" aria-live="polite"></p></div><div class="codex-connection"><h4>Codex 连接</h4><p class="model-settings-help">使用本机 Codex 账号，登录后返回即可选择模型。</p><button type="button" data-codex-connect>打开 Codex 登录与状态</button></div></section><section><h4>图片拆分与生成</h4><label>图片来源<select aria-label="图片来源"><option value="codex">Codex · 内置生图</option><option value="aimake">亿创 · 本人账号</option></select></label><label>图片模型<select aria-label="图片生成模型"><option value="gpt-image-2">GPT Image 2</option></select></label><label data-aimake-key>本人亿创 Key<input type="password" aria-label="本人亿创Key" autocomplete="new-password" placeholder="可沿用本机短剧工程连接；填写可更新"></label><button type="button" data-image-save>应用图片设置</button><p data-image-status role="status"></p><p class="model-settings-help">AI助手负责理解要求，图片来源负责实际提取与补全；只影响之后的任务。</p></section>';document.body.append(modelSettingsDialog);modelSettingsDialog.querySelector('[data-text-settings]').append(modelBar);modelBar.classList.add('assistant-top-models');const imageSource=modelSettingsDialog.querySelector('[aria-label="图片来源"]'),imageModel=modelSettingsDialog.querySelector('[aria-label="图片生成模型"]'),imageKey=modelSettingsDialog.querySelector('[aria-label="本人亿创Key"]'),imageStatus=modelSettingsDialog.querySelector('[data-image-status]');const imageVisibility=()=>{modelSettingsDialog.querySelector('[data-aimake-key]').hidden=imageSource.value!=='aimake';imageModel.disabled=imageSource.value!=='aimake';imageModel.closest('label').hidden=true;imageModel.options[0].textContent=imageSource.value==='aimake'?'GPT Image 2':'Codex 内置生图'};imageSource.onchange=imageVisibility;settingsButton.onclick=async()=>{
  if(busy||studio.isBusy()||imageSaving||imageLoading)return;imageKey.value='';imageStatus.textContent='正在读取图片连接…';imageVisibility();window.ShijieInlinePanels.open(modelSettingsDialog);void models();imageLoading=true;
  const saveButton=modelSettingsDialog.querySelector('[data-image-save]');for(const control of [saveButton,imageSource,imageModel,imageKey])control.disabled=true;
  try{const value=await ShijieSmartSplit.imageProvider();imageSource.value=value.provider;imageModel.value=value.model;imageStatus.textContent=value.configured?'已检测到本人图片连接配置':'Codex 订阅可直接使用；亿创需配置本人 Key'}catch(error){imageStatus.textContent='图片连接读取失败：'+error.message}finally{imageLoading=false;saveButton.disabled=imageSource.disabled=imageKey.disabled=false;imageVisibility()}
 };modelSettingsDialog.addEventListener('close',()=>{imageKey.value=''});q('[data-connect]').textContent='连接设置';document.getElementById('codex-settings').hidden=true;

 let imageSaving=false;let imageLoading=false;
 modelSettingsDialog.querySelector('[data-image-save]').onclick=async e=>{
  if(imageSaving||imageLoading)return;const button=e.currentTarget,requested={provider:imageSource.value,model:imageSource.value==='aimake'?imageModel.value:'gpt-image-2',key:imageKey.value.trim()};
  imageSaving=true;for(const control of [button,imageSource,imageModel,imageKey])control.disabled=true;imageStatus.textContent='正在保存并检查图片设置…';
  try{const result=await ShijieSmartSplit.imageProvider({provider:requested.provider,model:requested.model,...(requested.key?{key:requested.key}:{})});
   if(result.provider!==requested.provider||result.model!==requested.model)throw Error('图片设置保存未确认，请检查连接后重试');
   imageSource.value=result.provider;imageModel.value=result.model;imageStatus.textContent='图片设置已保存 · '+(result.provider==='aimake'?'亿创 · '+result.model:'Codex 内置生图');return result;
  }catch(error){const message=String(error.message||'图片连接不可用');imageStatus.textContent='图片设置保存失败或未确认：'+(requested.key?message.split(requested.key).join('[已隐藏]'):message);return null}
  finally{imageKey.value='';imageSaving=false;button.disabled=imageSource.disabled=imageKey.disabled=false;imageVisibility()}
 };
 const tygptKey=modelSettingsDialog.querySelector('[data-tygpt-key]'),tygptStatus=modelSettingsDialog.querySelector('[data-tygpt-status]'),tygptSave=modelSettingsDialog.querySelector('[data-tygpt-save]'),tygptCheck=modelSettingsDialog.querySelector('[data-tygpt-check]'),tygptReveal=modelSettingsDialog.querySelector('[data-tygpt-reveal]');
 const tygptConnection=createConnection({key:()=>tygptKey.value,clear:()=>{tygptKey.value=''},save:key=>ShijieSmartSplit.assistantKey(key),read:()=>ShijieSmartSplit.assistantModels('tygpt'),state:value=>{for(const control of [tygptKey,tygptSave,tygptCheck,tygptReveal])control.disabled=value.busy;tygptStatus.textContent=value.message;tygptStatus.dataset.state=value.busy?'checking':value.ok?'ready':'unavailable'}});
 tygptReveal.onclick=()=>{const shown=tygptKey.type==='password';tygptKey.type=shown?'text':'password';tygptReveal.textContent=shown?'隐藏':'显示';tygptReveal.setAttribute('aria-pressed',String(shown))};
 tygptSave.onclick=async()=>{const result=await tygptConnection.save();if(result?.ready){provider.value='tygpt';textPreference=null;const current=await models();if(current?.ready&&model.value)rememberText();else tygptStatus.textContent='TYGPT Key 已保存，但模型检查未通过；当前文字模型偏好未更改'}};
 tygptCheck.onclick=()=>tygptConnection.check();
 const openSettings=settingsButton.onclick;settingsButton.onclick=async()=>{if(busy||studio.isBusy())return;tygptKey.value='';tygptKey.type='password';tygptReveal.textContent='显示';tygptReveal.setAttribute('aria-pressed','false');const opening=openSettings();void tygptConnection.check();await opening};
 modelSettingsDialog.addEventListener('close',()=>{tygptKey.value='';tygptKey.type='password';tygptReveal.textContent='显示';tygptReveal.setAttribute('aria-pressed','false')});
 modelSettingsDialog.querySelector('[data-codex-connect]').onclick=()=>{modelSettingsDialog.close();const entry=document.getElementById('codex-settings');if(!entry){notice.textContent='Codex 连接入口暂不可用，请检查本机服务连接';return}entry.click();document.querySelector('.codex-dialog:not(.unified-model-settings)')?.addEventListener('close',()=>void models(),{once:true})};
 q('[data-connect]').hidden=true;q('[data-connect]').onclick=()=>settingsButton.click();

 // Compact model entries mirror the short-drama workbench; connection UI stays separate.
 const textChip=document.createElement('button'),imageChip=document.createElement('button');
 textChip.id='assistant-text-chip';imageChip.id='assistant-image-chip';
 for(const el of [textChip,imageChip]){el.type='button';el.className='assistant-model-chip';el.setAttribute('aria-haspopup','dialog');top.insertBefore(el,settingsButton)}
 settingsButton.textContent='连接设置';
 let textPreference=null,imageChoice={provider:'codex',model:'gpt-image-2'};
 try{textPreference=JSON.parse((window.SHIJIE?localStorage.getItem('shijie.assistant.text-model:'+window.SHIJIE.user):null)||localStorage.getItem('shijie.assistant.text-model')||'null');if(textPreference?.provider==='taishi')textPreference={...textPreference,provider:'tygpt'};if(['auto','codex','tygpt'].includes(textPreference?.provider))provider.value=textPreference.provider}catch{}
 function chips(){textChip.textContent=(provider.value==='auto'?'跟随 AI 连接':provider.value==='tygpt'?'TYGPT':'Codex')+' · '+(model.selectedOptions[0]?.textContent||'当前模型');imageChip.textContent=(imageChoice.provider==='aimake'?'亿创 · '+({'nano-banana-2':'Nano Banana 2','gpt-image-2':'GPT Image 2','nano-banana-pro':'Nano Banana Pro'}[imageChoice.model]||imageChoice.model):'Codex · 内置生图');for(const el of [textChip,imageChip])el.disabled=busy||studio.isBusy()}
 function rememberText(){textPreference={provider:provider.value,model:model.value};try{localStorage.setItem('shijie.assistant.text-model',JSON.stringify(textPreference))}catch{}chips()}
 model.addEventListener('change',rememberText);provider.addEventListener('change',()=>{textPreference=null;chips()});
 const picker=document.createElement('dialog');picker.className='assistant-model-picker';document.body.append(picker);let pickerRevision=0,pickerAnchor=null,pickerKind='text';
 function closePicker(){++pickerRevision;picker.close();}
 function placePicker(){if(!picker.open||!pickerAnchor?.isConnected)return;const position=pickerPosition(pickerAnchor.getBoundingClientRect(),innerWidth,innerHeight,picker.scrollHeight||500,pickerKind);Object.assign(picker.style,Object.fromEntries(Object.entries(position).map(([k,v])=>[k,v+'px'])))}
 window.addEventListener('resize',placePicker);window.addEventListener('scroll',e=>{if(!picker.contains(e.target))placePicker()},true);window.addEventListener('shijie-assistant-layout',placePicker);
 new MutationObserver(()=>{if(picker.open)requestAnimationFrame(placePicker)}).observe(picker,{childList:true,subtree:true,characterData:true});
 document.addEventListener('pointerdown',e=>{if(picker.open&&!picker.contains(e.target)&&!pickerAnchor?.contains(e.target)&&e.target!==textChip&&e.target!==imageChip)closePicker()});
 picker.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closePicker();pickerAnchor?.focus()}});
 picker.addEventListener('close',()=>{textChip.setAttribute('aria-expanded','false');imageChip.setAttribute('aria-expanded','false')});
 function pickerShell(title,anchor,kind){if(picker.open)closePicker();pickerAnchor=anchor;pickerKind=kind;picker.replaceChildren();const head=document.createElement('header'),strong=document.createElement('strong');strong.textContent=title;head.append(strong);picker.append(head);picker.show();anchor.setAttribute('aria-expanded','true');placePicker();return ++pickerRevision}
 function pickButton(label,detail,checked,fn){const button=document.createElement('button');button.type='button';button.className='model-pick-item';button.setAttribute('aria-pressed',String(checked));const name=document.createElement('span');name.textContent=label;button.append(name);if(detail){const desc=document.createElement('small');desc.textContent=detail;button.append(desc)}if(checked){const check=document.createElement('b');check.textContent='✓';button.append(check)}button.onclick=fn;return button}
 function connections(){closePicker();settingsButton.click()}
 textChip.onclick=async()=>{if(busy||studio.isBusy())return;if(picker.open&&pickerAnchor===textChip){closePicker();return}const revision=pickerShell('本人智能模型',textChip,'text'),sections=[];for(const source of ['codex','tygpt']){const section=document.createElement('section'),heading=document.createElement('h4'),grid=document.createElement('div');heading.textContent=source==='codex'?'Codex 订阅':'TYGPT';grid.className='model-pick-grid';grid.textContent='正在读取可用模型…';section.append(heading,grid);picker.append(section);sections.push({source,grid})}const footer=pickButton('连接设置','账号与连接',false,connections);picker.append(footer);
  await Promise.allSettled(sections.map(async({source,grid})=>{try{const result=await ShijieSmartSplit.assistantModels(source);if(revision!==pickerRevision||!picker.open)return;grid.replaceChildren();if(!result.ready||!result.models?.length){grid.textContent='连接不可用，请检查连接设置';return}for(const item of result.models){grid.append(pickButton(item.name||item.id,'',source===provider.value&&item.id===model.value,()=>{if(busy||studio.isBusy())return;++modelRequest;provider.value=source;model.replaceChildren(...result.models.map(m=>new Option(m.name||m.id,m.id,false,m.id===item.id)));rememberText();closePicker()}))}}catch{if(revision===pickerRevision&&picker.open)grid.textContent='未连接，请检查连接设置'}}));};
 imageChip.onclick=async()=>{if(busy||studio.isBusy())return;if(picker.open&&pickerAnchor===imageChip){closePicker();return}const revision=pickerShell('生图模型',imageChip,'image'),state=document.createElement('p');state.textContent='正在读取图片连接…';picker.append(state);try{const value=await ShijieSmartSplit.imageProvider();if(revision!==pickerRevision||!picker.open)return;imageChoice=value;chips();state.remove();const choices=[{provider:'codex',id:'gpt-image-2',name:'Codex · 内置生图'},...['nano-banana-2','gpt-image-2','nano-banana-pro'].map(id=>(value.models||[]).find(m=>m.id===id)).filter(Boolean).map(m=>({...m,provider:'aimake',name:'亿创 · '+m.name}))];for(const choice of choices)picker.append(pickButton(choice.name,'',value.provider===choice.provider&&value.model===choice.id,async()=>{if(busy||studio.isBusy())return;const buttons=[...picker.querySelectorAll('.model-pick-item')];buttons.forEach(b=>b.disabled=true);try{imageChoice=await ShijieSmartSplit.imageProvider({provider:choice.provider,model:choice.id});imageSource.value=choice.provider;imageVisibility();chips();if(revision===pickerRevision&&picker.open)closePicker()}catch(e){state.textContent='切换失败：'+e.message;picker.append(state)}finally{buttons.forEach(b=>b.disabled=false)}}));picker.append(pickButton('连接设置','配置本人图片账号',false,connections))}catch(e){state.textContent=e.message;picker.append(pickButton('连接设置','检查图片连接',false,connections))}};
 picker.addEventListener('click',e=>{if(e.target===picker){const r=picker.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePicker()}});
 window.addEventListener('shijie-image-provider-changed',e=>{if(['codex','aimake'].includes(e.detail?.provider)){imageChoice=e.detail;chips()}});
 window.addEventListener('shijie-ai-settings-changed',e=>{textPreference={...e.detail,provider:e.detail.provider==='taishi'?'tygpt':e.detail.provider};provider.value=textPreference.provider;void models()});
 const oldModels=models;models=async()=>{await oldModels();if(textPreference?.provider===provider.value&&[...model.options].some(o=>o.value===textPreference.model))model.value=textPreference.model;chips()};
 const applyImage=modelSettingsDialog.querySelector('[data-image-save]'),oldApply=applyImage.onclick;applyImage.onclick=async e=>{await oldApply(e);try{imageChoice=await ShijieSmartSplit.imageProvider();chips()}catch{}};
 const previousRender=render;render=function(){previousRender();chips()};chips();void models();void ShijieSmartSplit.imageProvider().then(v=>{imageChoice=v;chips()}).catch(()=>{});
 const composer=document.createElement('div');composer.className='free-assistant-compose';q('[data-scope]').classList.add('assistant-current-target');for(const child of [choiceButtons,confirmGeneration,q('[data-scope]'),attachmentPreview,input,q('.assistant-send-row'),notice,timingLabel,q('.assistant-media-tools'),q('[data-preview]')])composer.append(child);panel.append(composer);
 const more = document.createElement('details');
 more.className = 'review-header-more';
 more.innerHTML = '<summary>更多</summary><div><button type="button" data-target="feedback-toggle">反馈问题</button><button type="button" data-target="assistant-model-settings">AI 设置</button></div>';
 document.querySelector('.app-header .header-actions').append(more);
 more.addEventListener('click', event => {
  const action = event.target.closest('[data-target]');
  if (!action) return;
  more.open = false;
  document.getElementById(action.dataset.target)?.click();
 });
 document.addEventListener('pointerdown', event => {
  if (more.open && !more.contains(event.target)) more.open = false;
 });
 more.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
   more.open = false;
   more.querySelector('summary').focus();
  }
 });
 const header = toggle.closest('.app-header');
 const syncHeaderHeight = () => document.body.style.setProperty('--assistant-header-height', header.offsetHeight + 'px');
 new ResizeObserver(syncHeaderHeight).observe(header);
 syncHeaderHeight();
 const fitButton = document.getElementById('fit');
 const reviewButton = document.createElement('button');
 reviewButton.type = 'button';
 reviewButton.id = 'focus-layer-review';
 reviewButton.textContent = '专注校对';
 reviewButton.title = '收起 AI 助手并适应画布；可随时重新打开助手';
 fitButton.after(reviewButton);
 reviewButton.onclick = () => {
  opened(false);
  requestAnimationFrame(() => fitButton.click());
 };
 function opened(value){if(value&&innerWidth<=1180){if(document.body.classList.contains('original-mark-active'))window.ShijieOriginalAnnotations?.close();document.body.classList.remove('inspector-collapsed');}panel.hidden=!value;document.body.classList.toggle('free-assistant-open',value);toggle.setAttribute('aria-expanded',String(value));window.dispatchEvent(new Event('shijie-assistant-layout'));try{localStorage.setItem('shijie.assistant.open',String(value))}catch{}}
 // On compact windows the assistant shares the inspector's reserved column.
 function dock(){const compact=innerWidth<=1180;if(compact&&!panel.hidden&&document.body.classList.contains('original-mark-active')){opened(false);return}document.body.classList.toggle('assistant-docked',compact);const aside=document.querySelector('.properties');if(aside&&aside.getBoundingClientRect().width>0){const r=aside.getBoundingClientRect();document.body.style.setProperty('--assistant-dock-width',r.width+'px');document.body.style.setProperty('--assistant-dock-top',r.top+'px')}}
 window.addEventListener('resize',dock);window.addEventListener('shijie-assistant-layout',dock);window.addEventListener('shijie-inspector-open',()=>{if(innerWidth<=1180&&!panel.hidden)opened(false)});
 document.addEventListener('click',e=>{if(innerWidth<=1180&&!panel.hidden&&e.target.closest('#original-annotations-toggle,#inspector-toggle,#assistant-model-settings,#tab-edit,#tab-export'))opened(false)},true);
 new ResizeObserver(dock).observe(document.querySelector('.properties'));dock();
 opened(true);toggle.onclick=()=>opened(panel.hidden);
 const resize=document.createElement('div');resize.className='free-assistant-resizer';resize.setAttribute('role','separator');resize.setAttribute('aria-label','调整AI助手宽度');resize.setAttribute('aria-orientation','vertical');resize.tabIndex=0;panel.prepend(resize);
 function width(value){const w=Math.max(280,Math.min(Math.min(560,innerWidth*.5),value));document.body.style.setProperty('--free-assistant-width',w+'px');resize.setAttribute('aria-valuenow',Math.round(w));try{localStorage.setItem('shijie.assistant.width',String(w))}catch{}}
 try{const saved=Number(localStorage.getItem('shijie.assistant.width'));if(saved)width(saved)}catch{}
 resize.onpointerdown=e=>{if(e.button!==0)return;resize.setPointerCapture(e.pointerId);const start=e.clientX,w=panel.getBoundingClientRect().width;resize.onpointermove=event=>width(w+start-event.clientX);resize.onpointerup=resize.onpointercancel=()=>{resize.onpointermove=null}};resize.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();width(panel.getBoundingClientRect().width+(e.key==='ArrowLeft'?20:-20))}};
 const previous=updateButtons;updateButtons=function(...args){const result=previous.apply(this,args);render();return result};
 api.prepareAnnotationOrder=prepareAnnotationOrder;api.canStart=canStart;
 api.extractMarked=async(owner,scopeIds=[],color=null)=>{if(!await canStart(owner))return;
  if(busy||studio.isBusy())throw Error('请等待当前任务结束');if(studio.adapter.get()!==owner)throw Error('工程已切换');
  const marks=await ShijieOriginalAnnotations.verifiedPayload(owner,scopeIds);if(!marks)throw Error('请先圈出目标对象');if(busy||studio.isBusy()||studio.adapter.get()!==owner)throw Error('任务或工程状态已改变');
  const scoped=ShijieOriginalAnnotations.scopeNode(owner,scopeIds),item=marks.items.find(i=>i.color===color)||marks.items.find(i=>i.strokes?.length),kind=['text','vector'].includes(item?.layerType)?item.layerType:'image';
  selectAnnotationScope(owner,scoped?.id||null);
  {
   const previous=owner._generationStagesByType?.[kind]||owner._generationStages;if(previous?.plan?.directColor===item.color&&stageFrameCurrent(owner,previous)&&annotationEqual(singleMarkedAnnotations(previous.bindingAnnotations||previous.scope.annotations,item.color),singleMarkedAnnotations(marks,item.color))&&deliveredPlanComplete(previous.plan.layers,previous.completed)){const missing=missingDeliveredLayers(owner,previous);if(missing.length){const restored=restoreDeliveredLayers(owner,previous);await studio.adapter.commit(()=>Object.assign(owner,restored),'取回当前编号图层');studio.sync(false);await studio.saveCheckpoint('取回当前编号图层')}notice.textContent='当前编号已完成，已有图层保留，没有重复生成。';opened(true);render();return;}
   const before=clone(owner),targetMarks=singleMarkedAnnotations(marks,item.color),number=annotationNumber(marks,item),instruction='只拆标注'+number+'的'+(kind==='image'?'图片':kind==='text'?'文字':'矢量')+'“'+(item.label||'当前对象')+'”。先理解此编号指向的完整对象、可见轮廓、原图尺寸比例、遮挡关系及需补全部分，再准备准确拆分方案。只处理当前编号，保留原编号，不分析其它编号；此步骤不生成图片。';
   const body=context(before,scopeIds,[{role:'user',content:instruction}],provider.value,model.value);body.annotations=targetMarks;if(kind==='image')for(const mark of body.annotations.items)if(mark.strokes?.length&&(mark.layerType||'auto')==='auto')mark.layerType='image';body.analysisStage=kind;delete body.layerPlan;busy=true;timingOwner=owner;timing.start();activePhase='understanding';activeProgress='准备当前'+(kind==='image'?'图片':kind==='text'?'文字':'矢量')+'参数…';opened(true);render();const nativeTimer=setInterval(renderTiming,500);
   try{const result=await requestAssistant(body,(_v,message)=>{activeProgress=message||activeProgress;notice.textContent=message;renderTiming()});if(studio.adapter.get()!==owner||!targetCurrent(owner,before,scopeIds))throw Error('工程或标注已改变，本次未生成');if(result.choices?.length)throw Error('当前对象存在需选择的方案，请在助手里明确要求后继续');if(!['discuss','split'].includes(result.action)||!result.layers?.length||result.layers.some(l=>generationKind(l)!==kind))throw Error('未返回当前编号的有效图层，本次未生成');const layers=result.layers.map(l=>({...l,name:String(number).padStart(2,'0')+' '+String(l.name||item.label||'当前对象').replace(/^\d+\s*[·. -]?\s*/,''),reviewNote:'标注'+number+'；'+(l.reviewNote||'')}));if(stageCoverage(targetMarks,layers,kind).missing.length)throw Error('当前编号范围未完整覆盖，本次未生成');const plan={...result,action:'split',directMarked:true,directColor:item.color,reference:scoped?'selection':'original',targetIds:scoped?[scoped.id]:[],layers};const saved={annotations:clone(marks),layers:clone(layers),targetId:scoped?.id||null,analysisStage:kind,ready:true};owner._annotationLayerPlan=saved;owner._annotationStagePlans||={};owner._annotationStagePlans[kind]=clone(saved);stageSelect.value=kind;await executePlan(plan,clone(owner),scoped?[scoped.id]:[],[],()=>studio.adapter.get()?._projectId===owner._projectId);}
   catch(e){notice.textContent='只拆当前'+(kind==='image'?'图片':kind==='text'?'文字':'矢量')+'未完成：'+e.message;throw e}finally{if(splitLocked){splitLocked=false;setBusy(false)}clearInterval(nativeTimer);timing.stop();busy=false;updateButtons();render()}return;
  }
 };
 api.refreshTarget=()=>{q('[data-scope]').textContent=targetLabel()};api.openGenerationStages=()=>{opened(true);render();if(generationPanel.hidden)notice.textContent='请先分析分层方案，再分阶段生成。';else{generationPanel.scrollIntoView({block:'nearest'});stageSelect.focus()}};api.isBusy=()=>busy;api.stop=()=>q('[data-stop]').onclick();api.sendAnnotations=async(owner,scopeIds=selected(),options={})=>{
 if(busy||studio.isBusy())throw Error('请等待当前AI任务结束');if(!await canStart(owner))return;
 if(studio.adapter.get()!==owner)throw Error('工程已切换，请重新提交');
 if(!window.ShijieOriginalAnnotations||!await ShijieOriginalAnnotations.verifiedPayload(owner,scopeIds))throw Error('请先完成原画标注');
 if(busy||studio.isBusy()||studio.adapter.get()!==owner)throw Error('任务或工程状态已改变，请重新提交');
 const marks=ShijieOriginalAnnotations.payload(owner,scopeIds),scoped=ShijieOriginalAnnotations.scopeNode(owner,scopeIds),kind=options.preferredStage;
 selectAnnotationScope(owner,scoped?.id||null);if(['vector','text','image'].includes(kind)){stageOwnerKey=stageSelectionKey(owner);stageSelect.value=kind;}
 opened(true);
 if(options.startGeneration&&kind){const old=owner._generationStages;if(old?.analysisStage){owner._generationStagesByType||={};owner._generationStagesByType[old.analysisStage]=clone(old)}const cached=owner._generationStagesByType?.[kind];const stored=owner._annotationStagePlans?.[kind];if(stored&&annotationStageEqual(stored.annotations,marks,kind)){owner._annotationLayerPlan=clone(stored);if(cached)owner._generationStages=clone(cached)}}
 const savedPlan=owner._annotationLayerPlan,reusable=!options.forcePrepare&&(kind!=='image'||!stageCoverage(marks,savedPlan?.layers||[],kind).missing.length)&&options.startGeneration&&savedPlan?.ready===true&&savedPlan.layers?.length&&(!savedPlan.analysisStage||savedPlan.analysisStage===kind)&&annotationStageEqual(savedPlan.annotations,marks,kind);
 if(reusable){
  confirmation={owner,before:clone(owner),ids:scopeIds.slice(),provider:provider.value,model:model.value,analysisStage:savedPlan.analysisStage,canConfirm:true,choices:[],plan:{action:'discuss',name:owner.title||'标注分层',reply:'沿用当前原图与标注的完整方案',instruction:'按绑定方案执行所选类型',reference:scoped?'selection':'original',targetIds:scoped?[scoped.id]:[],layers:clone(savedPlan.layers)}};
  pendingFirstStage=null;render();
 }else{
  pendingFirstStage=['vector','text','image'].includes(kind)?{projectId:owner._projectId,stage:kind}:null;
  confirmation=null;input.value=annotationRequest(marks,scoped,options);render();
  await sendMessage(input.value,{owner,before:clone(owner),ids:scopeIds.slice(),annotationScope:true,...(kind?{analysisStage:kind}:{})});
 }
 if(!options.startGeneration)return;
 if(!confirmation?.canConfirm||!confirmationCurrent()){
  notice.textContent=confirmation?.choices?.length?'方案仍需选择，请点击助手里的选项按钮；尚未生成。':'尚未得到可执行方案，未开始生成；请查看助手给出的具体原因，不需要输入“确认”。';render();return;
 }
 const plan=confirmation.plan?.layers?.length?confirmation.plan:studio.adapter.get()?._annotationLayerPlan,current=studio.adapter.get(),prior=current?._generationStages;
 if(!['vector','text','image'].includes(kind)||!generationCounts(plan?.layers||[])[kind]){
  notice.textContent='本次方案没有可生成的'+({vector:'矢量图',text:'文字',image:'图片'}[kind]||'所选类型')+'，尚未生成；请核对分类后重试。';render();return;
 }
 if(stageCurrent(current,prior)&&equal(prior.plan.layers,plan.layers)){
  if(kind==='vector'&&prior.completed.some(needsVectorRebuild)){await generationPanel.querySelector('[data-rebuild-vectors]').onclick();return;}
  if(!generationCounts(plan.layers,prior.completed)[kind]){notice.textContent='所选'+({vector:'矢量图',text:'文字',image:'图片'}[kind])+'已完成，不会重复生成，也不会自动改做其它类型。';render();return;}
 }
 stageSelect.value=kind;stageUI();await confirmGeneration.onclick();
};api.flow=flow;api.refreshModels=models;render();
})();
