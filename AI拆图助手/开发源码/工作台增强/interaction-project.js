/* Declarative interaction authoring over an existing image project. No generated code. */
(()=>{
 const clone=v=>structuredClone(v),enums={role:['button','decoration','control'],enter:['none','fade','rise','pop'],idle:['none','float','breathe','pulse','sway','cloth','torso','hem','track'],hover:['none','glow','lift'],press:['none','scale'],action:['none','feedback','toggle']};
 const liveFields=new Set(['hover','press','action','message']);
 const motionFields={pivotX:[0,1,.5],pivotY:[0,1,0],swayDegrees:[0,30,4],idlePeriod:[400,12000,3200]};
 function visibleNodes(doc){return (doc?.nodes||[]).filter(n=>n.visible!==false&&!n.hidden&&!n.versionArchived&&!n.pendingGeneration&&n.provenance!=='source-reference'&&n.name!=='导入原图')}
 function rosterNodes(doc){return (doc?.nodes||[]).filter(n=>n.type==='image'&&n.rosterPortrait===true&&n.visible===false&&!n.versionArchived&&!n.pendingGeneration&&typeof n.src==='string'&&n.src.startsWith('data:image/'))}
 function bindableNodes(doc){return [...visibleNodes(doc),...rosterNodes(doc)]}
 function renderScene(doc,focusId){
  const visible=new Set(visibleNodes(doc).map(n=>n.id)),portraits=new Set(rosterNodes(doc).map(n=>n.id)),isolating=portraits.has(focusId);
  const nodes=(doc.nodes||[]).map(n=>{
   if(isolating)return {...n,visible:n.id===focusId,opacity:n.id===focusId?1:n.opacity};
   if(portraits.has(n.id))return {...n,visible:true,hidden:false,opacity:0};
   return visible.has(n.id)?n:{...n,visible:false};
  });
  return {...doc,background:null,nodes};
 }
 function sceneKey(doc){return JSON.stringify({width:doc?.width,height:doc?.height,nodes:bindableNodes(doc).map(n=>Object.fromEntries(Object.entries(n).filter(([k])=>!k.startsWith('_')&&!['review','reviewNote','annotationNumber'].includes(k))))})}
 async function signature(doc){const raw=new TextEncoder().encode(sceneKey(doc)),bytes=await crypto.subtle.digest('SHA-256',raw);return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')}
 function validateCharacterSelect(value,nodes,behaviors){
  const {seconds,columns,timerId,slots,players}=value||{};
  const isType=(id,type)=>typeof id==='string'&&nodes.get(id)?.type===type;
  const fail=()=>{throw Error('选人方案缺少有效的头像、立绘、倒计时或玩家图层')};
  if(!Number.isInteger(seconds)||seconds<5||seconds>180||!Array.isArray(slots)||slots.length<2||slots.length>24||
   !Number.isInteger(columns)||columns<2||columns>slots.length||!isType(timerId,'text')||!Array.isArray(players)||players.length!==2)fail();
  const portraits=new Set(),controls=new Map(behaviors.flatMap(b=>b.targetIds.map(id=>[id,b])));
  const cleanSlots=slots.map(slot=>{
   const {portraitId,label,heroId=null,heroSide}=slot||{},behavior=controls.get(portraitId);
   if(!isType(portraitId,'image')||portraits.has(portraitId)||!behavior||behavior.targetIds.length!==1||
    typeof label!=='string'||!label.trim()||label.length>40||heroId!==null&&!isType(heroId,'image')||heroSide!==undefined&&(!heroId||![0,1].includes(heroSide)))fail();
   portraits.add(portraitId);
   return {portraitId,label,heroId,...(heroSide===undefined?{}:{heroSide})};
  });
  const dedicated=new Set([timerId,...portraits]);
  const cleanPlayers=players.map(player=>{
   const {initial,heroId,nameId,markerId,ribbonIds=[]}=player||{};
   if(!Number.isInteger(initial)||!cleanSlots[initial]||cleanSlots[initial].heroId!==heroId||
    !isType(heroId,'image')||!isType(nameId,'text')||!isType(markerId,'text')||
    !Array.isArray(ribbonIds)||ribbonIds.length>24||ribbonIds.some(id=>!isType(id,'text')))fail();
   for(const id of [heroId,nameId,markerId,...ribbonIds]){
    if(dedicated.has(id))fail();
    dedicated.add(id);
   }
   return {initial,heroId,nameId,markerId,ribbonIds};
  });
  return {seconds,columns,timerId,slots:cleanSlots,players:cleanPlayers};
 }
 function characterPickMarks(state,slot){
  const owners=state.selected.flatMap((choice,player)=>choice===slot?[player]:[]);
  return {label:owners.map(player=>(player+1)+'P'+(state.confirmed[player]?' ✓':'')).join(' / '),
   owner:owners.length===2?'both':owners.length?String(owners[0]+1):'',
   locked:owners.length>0&&owners.every(player=>state.confirmed[player]),
   active:!state.done&&state.selected[state.active]===slot};
 }
 function characterSelectionState(spec){
  const selected=spec.players.map(p=>p.initial),confirmed=[false,false];let active=0;
  return {selected,confirmed,get active(){return active},get done(){return confirmed.every(Boolean)},
   setPlayer(player){if((player!==0&&player!==1)||confirmed[player])return false;active=player;return true},
   preview(slot){if(confirmed[active]||!Number.isInteger(slot)||slot<0||slot>=spec.slots.length)return false;selected[active]=slot;return true},
   confirm(){if(confirmed[active])return false;confirmed[active]=true;if(!confirmed[1-active])active=1-active;return true},
   expire(){if(confirmed.every(Boolean))return false;confirmed.fill(true);return true}
  };
 }
 const stepRanges={move:[-30000,30000],rotate:[-3600,3600],scale:[0,100],brightness:[0,100],blur:[0,256],glow:[0,256],shake:[0,3000],bounce:[0,3000],opacity:[0,1],wipe:[0,1]};
 function validateSteps(steps,nodes){
  if(steps===undefined)return;
  if(!Array.isArray(steps)||steps.length>64)throw Error('每个对象最多支持 64 个动效步骤');
  const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
  for(const step of steps){
   if(!step||!nodes.has(step.targetId)||!Object.hasOwn(stepRanges,step.effect))throw Error('动效步骤的目标或效果无效');
   if(!['start','click','hover','press'].includes(step.trigger)||!['x','y'].includes(step.axis)||
      !['linear','ease','ease-in','ease-out','ease-in-out'].includes(step.easing))throw Error('动效步骤的触发、方向或缓动无效');
   const [min,max]=stepRanges[step.effect];
   if(![step.from,step.to].every(v=>Number.isFinite(v)&&v>=min&&v<=max))throw Error('动效步骤的起止值超出范围');
   if(!integer(step.at,0,60000)||!integer(step.duration,1,60000)||!integer(step.repeat,1,100))throw Error('动效步骤的时间或次数超出范围');
  }
 }
 function validatePlan(value,doc){
  if(value?.version!==1||typeof value.summary!=='string'||value.summary.length>4000||!Array.isArray(value.behaviors)||value.behaviors.length>100)throw Error('交互方案格式无效');
  const nodes=new Map(bindableNodes(doc).map(n=>[n.id,n])),used=new Set(),keys=new Set();
  const rosterIds=new Set(rosterNodes(doc).map(n=>n.id)),referencedHeroes=new Set(Array.isArray(value.characterSelect?.slots)?value.characterSelect.slots.map(slot=>slot?.heroId):[]);
  for(const b of value.behaviors){
   if(!b||typeof b.id!=='string'||!b.id.trim()||b.id.length>100||keys.has(b.id)||typeof b.label!=='string'||!b.label.trim()||b.label.length>200||typeof b.message!=='string'||b.message.length>1200)throw Error('交互对象名称无效');keys.add(b.id);
   if(!Array.isArray(b.targetIds)||!b.targetIds.length||b.targetIds.length>12||b.targetIds.some(id=>!nodes.has(id)||used.has(id))||new Set(b.targetIds).size!==b.targetIds.length)throw Error('交互对象包含未知、隐藏或重复图层');b.targetIds.forEach(id=>used.add(id));
   if(Object.entries(enums).some(([key,options])=>!options.includes(b[key])))throw Error('交互方案包含不支持的动作');
   if(['torso','hem','track'].includes(b.idle)&&(b.targetIds.length!==1||nodes.get(b.targetIds[0]).type!=='image'))throw Error('角色网格动效需要绑定一张图片图层');
   if(b.targetIds.some(id=>rosterIds.has(id))&&(b.targetIds.length!==1||!referencedHeroes.has(b.targetIds[0])||b.role!=='decoration'))throw Error('备用立绘只用于已绑定的人物动效');
   validateSteps(b.steps,nodes);
   if(b.meshTrack!==undefined||b.idle==='track')validateMeshTrack(b.meshTrack);
   for(const [key,[min,max]] of Object.entries(motionFields)){
    if(Object.hasOwn(b,key)&&(!Number.isFinite(b[key])||b[key]<min||b[key]>max))throw Error('摆动参数超出范围');
   }
   if(!Number.isInteger(b.duration)||b.duration<100||b.duration>5000||!Number.isInteger(b.delay)||b.delay<0||b.delay>5000)throw Error('动效时长无效');
  }
  const selection=value.characterSelect===undefined?{}:{characterSelect:validateCharacterSelect(value.characterSelect,nodes,value.behaviors)};
  return clone({version:1,summary:value.summary,behaviors:value.behaviors,...selection});
 }
 function validateMeshTrack(track){
  if(track?.vertices!==undefined){
   validateContourRig(track);
   return;
  }
  const {columns,rows,frames}=track||{};
  if(!Number.isInteger(columns)||columns<2||columns>12||!Number.isInteger(rows)||rows<2||rows>12||
   !Array.isArray(frames)||frames.length<3||frames.length>41||
   frames.some(frame=>!Array.isArray(frame)||frame.length!==columns*rows*2||
    frame.some(offset=>!Number.isFinite(offset)||Math.abs(offset)>160))||
   frames[0].some((offset,index)=>offset!==frames.at(-1)[index])){
   throw Error('网格关键帧数据无效');
  }
 }
 function validateContourRig({vertices,indices,bones,weights,frames}){
  const invalid=()=>{throw Error('轮廓网格或骨骼关键帧数据无效')};
  const unit=value=>Number.isFinite(value)&&value>=0&&value<=1;
  if(!Array.isArray(vertices)||vertices.length<6||vertices.length%2||vertices.length>8192||!vertices.every(unit))invalid();
  const count=vertices.length/2;
  if(!Array.isArray(indices)||indices.length<3||indices.length%3||indices.length>count*6||
   !indices.every(i=>Number.isInteger(i)&&i>=0&&i<count))invalid();
  for(let i=0;i<indices.length;i+=3){
   const [a,b,c]=indices.slice(i,i+3).map(id=>id*2);
   const area=(vertices[b]-vertices[a])*(vertices[c+1]-vertices[a+1])-
    (vertices[b+1]-vertices[a+1])*(vertices[c]-vertices[a]);
   if(area<=1e-10)invalid();
  }
  if(!Array.isArray(bones)||!bones.length||bones.length>16||bones.some(bone=>
   typeof bone?.label!=='string'||!bone.label.trim()||bone.label.length>60||
   !Array.isArray(bone.pivot)||bone.pivot.length!==2||!bone.pivot.every(unit)))invalid();
  if(!Array.isArray(weights)||weights.length!==count)invalid();
  for(const influences of weights){
   if(!Array.isArray(influences)||influences.length>8||influences.length%2)invalid();
   const used=new Set();
   let sum=0;
   for(let i=0;i<influences.length;i+=2){
    const bone=influences[i],weight=influences[i+1];
    if(!Number.isInteger(bone)||bone<0||bone>=bones.length||used.has(bone)||!unit(weight))invalid();
    used.add(bone);
    sum+=weight;
   }
   if(sum>1.000001)invalid();
  }
  if(!Array.isArray(frames)||frames.length<3||frames.length>41||frames.some(frame=>
   !Array.isArray(frame)||frame.length!==bones.length*3||
   frame.some((value,i)=>!Number.isFinite(value)||Math.abs(value)>(i%3===2?90:160)))||
   frames[0].some((value,i)=>value!==frames.at(-1)[i]))invalid();
 }
 /* The standalone player receives this evaluator together with mountRuntime. */
 function createMeshRigRuntime(track,width,height){
  const {vertices,bones,weights,frames}=track;
  const transform=new Float64Array(bones.length*4);
  const coordinates=vertices.map((value,index)=>value*(index%2?height:width));
  const pivots=bones.map(({pivot})=>[pivot[0]*width,pivot[1]*height]);
  function offsets(phase,output){
   const last=frames.length-1,progress=(phase%1)*last,index=Math.floor(progress),t=progress-index;
   const before=frames[(index+last-1)%last],current=frames[index],next=frames[index+1],after=frames[(index+2)%last];
   const t2=t*t,t3=t2*t;
   const a=2*t3-3*t2+1,b=(t3-2*t2+t)*.5,c=-2*t3+3*t2,d=(t3-t2)*.5;
   const interpolate=i=>a*current[i]+b*(next[i]-before[i])+c*next[i]+d*(after[i]-current[i]);
   // Each joint has an original pivot. Unassigned weight belongs to the fixed root.
   for(let index=0;index<bones.length;index++){
    const [x,y]=pivots[index],angle=interpolate(index*3+2)*Math.PI/180;
    const cos=Math.cos(angle)-1,sin=Math.sin(angle),o=index*4;
    transform[o]=cos;
    transform[o+1]=sin;
    transform[o+2]=interpolate(index*3)-x*cos+y*sin;
    transform[o+3]=interpolate(index*3+1)-x*sin-y*cos;
   }
   for(let i=0;i<weights.length;i++){
    const influences=weights[i],x=coordinates[i*2],y=coordinates[i*2+1];
    let dx=0,dy=0;
    for(let j=0;j<influences.length;j+=2){
     const o=influences[j]*4,weight=influences[j+1],cos=transform[o],sin=transform[o+1];
     dx+=weight*(x*cos-y*sin+transform[o+2]);
     dy+=weight*(x*sin+y*cos+transform[o+3]);
    }
    output[i*2]=dx;
    output[i*2+1]=dy;
   }
   return output;
  }
  return {offsets};
 }
 function applyLayout(doc,layout=[]){
  if(!Array.isArray(layout)||layout.length>100)throw Error('排版结果无效');
  const available=new Map(visibleNodes(doc).map(n=>[n.id,n])),updates=new Map();
  for(const item of layout){
   if(!item||!available.has(item.id)||available.get(item.id).locked||updates.has(item.id))throw Error('排版包含未知、锁定或重复图层');
   const change={};
   for(const key of ['x','y','width','height']){
    const value=item[key];
    if(!Number.isFinite(value)||Math.abs(value)>12000||(['width','height'].includes(key)&&value<=0))throw Error('排版坐标无效');
    change[key]=value;
   }
   updates.set(item.id,change);
  }
  return doc.nodes.map(n=>updates.has(n.id)?{...n,...updates.get(n.id)}:n);
 }
 const interactionTitleSuffix=/\s*[·•]\s*交互制作$/;
 function defaultInteractionTitle(title){
  return !title||/^(?:未命名(?:工程)?|图片拆分|图片工程|导入图片|生成图片|新图片|图层|图片|查看图片|截图|屏幕截图|微信截图|untitled|image|screenshot|img|layer|dsc)(?:[ _()（）.\d-].*)?$/i.test(title);
 }
 async function applyAnalysisTitle(adapter,doc,suggestion,isCurrent){
  const title=typeof suggestion==='string'&&suggestion.length<=100?suggestion.trim().replace(interactionTitleSuffix,''):'';
  if(!title||/[\u0000-\u001f<>:"/\\|?*]/.test(suggestion)||defaultInteractionTitle(title))return null;
  const oldTitle=doc.title;
  const isEligible=()=>isCurrent()&&adapter.get()===doc&&doc.title===oldTitle&&doc._titleSource!=='manual'&&
   defaultInteractionTitle(String(doc.title||'').replace(interactionTitleSuffix,'').trim());
  if(!isEligible())return null;
  const name=window.ShijieFreeAssistant.semanticTitle('',title,doc._titleSource);
  if(!name)return null;
  const next=name+' · 交互制作';
  let renamed=false;
  await adapter.commit(()=>{
   if(!isEligible())return;
   doc.title=next;
   doc._titleSource='ai';
   renamed=true;
  },'AI 命名交互工程');
  return renamed?next:null;
 }
 function bounds(doc,b){const ns=bindableNodes(doc).filter(n=>b.targetIds.includes(n.id));if(!ns.length)return null;const x=Math.min(...ns.map(n=>n.x)),y=Math.min(...ns.map(n=>n.y));return {x,y,width:Math.max(...ns.map(n=>n.x+n.width))-x,height:Math.max(...ns.map(n=>n.y+n.height))-y}}
 /* This function is also serialized into exported HTML. Keep all dependencies local. */
 function sameTargets(a,b){return a.length===b.length&&a.every(id=>b.includes(id))}
 function prepareProposal(doc,current,result,scope){
  if(!result||result.version!==1||!Array.isArray(result.behaviors)||result.behaviors.length>100)throw Error('交互方案格式无效');
  const layout=result.layout??[];
  if(!Array.isArray(layout))throw Error('排版结果无效');
  if(scope&&(result.behaviors.length>1||result.behaviors.some(b=>!Array.isArray(b?.targetIds)||!sameTargets(scope.targetIds,b.targetIds))||
   layout.some(item=>!scope.targetIds.includes(item?.id))))throw Error('AI回复超出了本次选中的对象，请重新说明修改范围');
  const previous=current?.behaviors||[],byLayer=new Map(previous.flatMap(b=>b.targetIds.map(id=>[id,b])));
  const replaced=new Map(),added=[],skipped=[];
  for(const item of result.behaviors){
   if(!Array.isArray(item?.targetIds)||!item.targetIds.length)throw Error('交互对象缺少图层');
   const existing=item.targetIds.map(id=>byLayer.get(id)).filter(Boolean),old=existing[0];
   if(old&&!sameTargets(old.targetIds,item.targetIds)){skipped.push(old.label);continue}
   const next={...old,...item,...(old?{id:old.id,targetIds:old.targetIds}:{})};
   if(scope&&item.steps!==undefined){
    if(!Array.isArray(item.steps)||item.steps.some(s=>!scope.targetIds.includes(s?.targetId)))throw Error('动效步骤超出选中范围');
    const outside=(old?.steps||[]).filter(s=>!scope.targetIds.includes(s.targetId));
    next.steps=[...item.steps,...outside];
   }
   delete next.meshTrack;
   if(old?.meshTrack&&(next.idle==='track'||!scope)){
    next.idle='track';next.meshTrack=old.meshTrack;
   }
   if(old){
    if(replaced.has(old.id))throw Error('AI回复重复修改同一个对象');
    replaced.set(old.id,next);
   }else added.push(next);
  }
  const plan=validatePlan({...result,behaviors:[...previous.map(b=>replaced.get(b.id)||b),...added],characterSelect:current?.characterSelect},doc);
  const nextNodes=applyLayout(doc,layout);
  const effectiveLayout=layout.filter(item=>{
   const node=doc.nodes.find(n=>n.id===item.id);
   return ['x','y','width','height'].some(field=>node[field]!==item[field]);
  });
  const previousById=new Map(previous.map(b=>[b.id,b]));
  const changed=new Set(plan.behaviors.filter(b=>{
   const old=previousById.get(b.id);
   return !old||Object.keys(b).some(key=>JSON.stringify(b[key])!==JSON.stringify(old[key]))||
    Object.keys(old).some(key=>!Object.hasOwn(b,key));
  }).map(b=>b.id));
  return {plan,layout:effectiveLayout,nextNodes,changed,skipped:[...new Set(skipped)]};
 }
 const effectLabels={role:{button:'按钮',control:'控件',decoration:'装饰'},enter:{fade:'淡入',rise:'上浮淡入',pop:'缩放淡入'},idle:{float:'轻微浮动',breathe:'呼吸',pulse:'柔和明暗',sway:'转轴摆动',cloth:'披风柔摆',torso:'上身呼吸',hem:'袍摆跟随',track:'网格关键帧'},hover:{glow:'高亮',lift:'轻微抬起'},press:{scale:'缩小回弹'},action:{feedback:'点击反馈',toggle:'切换状态'}};
 const stepLabels={
  trigger:{start:'开始时',click:'点击',hover:'悬停',press:'按下'},
  effect:{move:'移动',scale:'缩放',rotate:'旋转',opacity:'透明度',blur:'模糊',brightness:'亮度',wipe:'擦显',shake:'抖动',bounce:'弹跳',glow:'发光'},
  axis:{x:'水平 X',y:'垂直 Y'},
  easing:{linear:'匀速',ease:'平滑','ease-in':'加速','ease-out':'减速','ease-in-out':'先加速后减速'}
 };
 const stepUnits={move:'px',scale:'倍',rotate:'°',opacity:'',blur:'px',brightness:'倍',wipe:'',shake:'px',bounce:'px',glow:'px'};
 const directionalSteps=new Set(['move','shake','bounce','wipe']);
 function describeStep(step,layerName){
  const unit=stepUnits[step.effect],direction=directionalSteps.has(step.effect)?' '+stepLabels.axis[step.axis]:'';
  return stepLabels.trigger[step.trigger]+' · '+layerName+' · '+stepLabels.effect[step.effect]+direction+
   ' '+step.from+unit+' → '+step.to+unit+'，'+step.at+' ms 开始，持续 '+step.duration+' ms，'+stepLabels.easing[step.easing]+'，'+step.repeat+' 次';
 }
 function summarizeBehavior(b){
  const parts=[effectLabels.role[b.role]];
  if(b.steps?.length)parts.push(b.steps.length+' 个动作步骤');
  if(b.enter!=='none')parts.push('入场 '+effectLabels.enter[b.enter]+' '+b.duration+' ms'+(b.delay?'，延迟 '+b.delay+' ms':''));
  if(b.idle!=='none')parts.push('待机 '+effectLabels.idle[b.idle]+'（'+(b.idlePeriod??3200)+' ms/轮）');
  if(b.hover!=='none')parts.push('悬停 '+effectLabels.hover[b.hover]);
  if(b.press!=='none')parts.push('按下 '+effectLabels.press[b.press]);
  if(b.action!=='none')parts.push(effectLabels.action[b.action]+(b.message?' · '+b.message:''));
  return parts.length>1?parts.join(' · '):parts[0]+' · 保持静态';
 }
 function createSelectionAudio(createContext=()=>{
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  return Audio?new Audio():null;
 }){
  // Start offset, frequency, duration, oscillator shape, and peak gain.
  const cues={
   select:[[0,640,.042,'sine',.15],[.016,860,.055,'sine',.085]],
   confirm:[[0,493.88,.12,'triangle',.14],[.05,659.25,.13,'sine',.13],[.105,987.77,.16,'sine',.085]],
   countdown:[[0,880,.085,'sine',.14]]
  };
  let context=null,output=null,enabled=true,volume=.75;
  const voices=new Set(),gainScale=4.4;
  async function unlock(){
   if(!enabled)return false;
   try{
    if(!context){
     context=createContext();
     if(!context)return false;
     output=context.createGain();
     output.gain.value=volume*gainScale;
     const limiter=context.createWaveShaper();
     limiter.curve=Float32Array.from({length:2049},(_,i)=>{
      const input=i/1024-1,amplitude=Math.abs(input);
      const threshold=.68;
      return amplitude<=threshold?input:Math.sign(input)*(threshold+.22*Math.tanh((amplitude-threshold)/.22));
     });
     limiter.oversample='2x';
     output.connect(limiter);limiter.connect(context.destination);
    }
    if(context.state==='suspended'||context.state==='interrupted')await context.resume();
    return context.state==='running';
   }catch{return false}
  }
  async function play(cue,activate=false){
   if(!enabled||!Object.hasOwn(cues,cue))return false;
   if(context?.state!=='running'&&(!activate||!await unlock()))return false;
   if(!enabled)return false;
   try{
    const now=context.currentTime;
    for(const [offset,frequency,duration,type,peak] of cues[cue]){
     const start=now+offset,finish=start+duration;
     const oscillator=context.createOscillator(),envelope=context.createGain();
     oscillator.type=type;oscillator.frequency.value=frequency;
     envelope.gain.setValueAtTime(.0001,start);
     envelope.gain.linearRampToValueAtTime(peak,start+.005);
     envelope.gain.setValueAtTime(peak,start+duration*.20);
     envelope.gain.exponentialRampToValueAtTime(peak*.045,start+duration*.80);
     envelope.gain.exponentialRampToValueAtTime(.0001,finish);
     oscillator.connect(envelope);envelope.connect(output);
     voices.add(oscillator);
     oscillator.onended=()=>{voices.delete(oscillator);oscillator.disconnect();envelope.disconnect()};
     oscillator.start(start);oscillator.stop(finish);
    }
    return true;
   }catch{return false}
  }
  function setEnabled(value){
   enabled=value===true;
   if(!enabled)for(const voice of voices)try{voice.stop()}catch{}
  }
  function setVolume(value){
   if(!Number.isFinite(value))return;
   volume=Math.max(0,Math.min(1,value));
   if(output)output.gain.setTargetAtTime(volume*gainScale,context.currentTime,.012);
  }
  return {unlock,play,setEnabled,setVolume};
 }
 function mountRuntime(host,plan,boxes,width,height,options={},selectionStateFactory=characterSelectionState,pickMarksFactory=characterPickMarks,meshRigFactory=createMeshRigRuntime){
  const svg=host.querySelector('svg');if(!svg)throw Error('预览画布不可用');svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.removeAttribute('width');svg.removeAttribute('height');svg.style.cssText='display:block;width:100%;height:100%;overflow:hidden';
  const ns='http://www.w3.org/2000/svg',animations=new Set(),timelineAnimations=[],listeners=[],groups=[],overlays=[],meshRenderers=new Set(),meshTracks=new Map(),feedbackSettings=new Map();
  const editing=Number.isFinite(options.previewTime);
  let running=options.running!==false,paused=editing||options.startPaused===true,motion=options.motion??!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,disposed=false;
  const layerMap=new Map();for(const el of svg.querySelectorAll('[data-id]')){const id=el.getAttribute('data-id');if(!layerMap.has(id))layerMap.set(id,[]);layerMap.get(id).push(el)}
  const feedback=document.createElement('div');feedback.className='ip-feedback';feedback.hidden=true;feedback.setAttribute('role','dialog');feedback.setAttribute('aria-modal','true');feedback.setAttribute('aria-label','点击反馈');const card=document.createElement('div'),heading=document.createElement('strong'),message=document.createElement('p'),hint=document.createElement('small'),close=document.createElement('button');close.type='button';close.textContent='返回当前页';hint.textContent='交互预览 · 不会打开外部网站或提交真实操作';card.append(heading,message,hint,close);feedback.append(card);host.append(feedback);let lastFocus=null;
  const listen=(el,name,fn)=>{el.addEventListener(name,fn);listeners.push(()=>el.removeEventListener(name,fn))};
  function hideFeedback(){feedback.hidden=true;lastFocus?.focus()}
  listen(close,'click',hideFeedback);listen(feedback,'keydown',e=>{if(e.key==='Escape'){e.stopPropagation();hideFeedback()}if(e.key==='Tab'){e.preventDefault();close.focus()}});
  function animate(el,frames,timing){
   if(!motion||disposed)return null;
   const a=el.animate(frames,timing);
   animations.add(a);a.finished.then(()=>animations.delete(a),()=>animations.delete(a));
   if(movingHotspots.size&&el.hasAttribute('data-ip-effect')&&frames.some(f=>f.transform))followAnimation(a);
   if(paused)a.pause();
   return a;
  }
  let meshFrame=0,previousTick=null,pendingMeshes=0,meshTime=options.previewTime??options.startTime??0;
  let duration=0,looping=false;
  function timing(b){
   const entrance=b.enter==='none'?0:b.duration;
   const usesMesh=['cloth','torso','hem','track'].includes(b.idle);
   const period=usesMesh?(b.idlePeriod??3500):
    b.idle==='sway'?(b.idlePeriod??3200):b.idle==='float'?3400:b.idle==='none'?0:2800;
   return {period,delay:b.delay+(usesMesh?entrance:b.duration),
    span:period?b.delay+(usesMesh?entrance:b.duration)+period:entrance?b.delay+entrance:0};
  }
  function animateTimeline(el,frames,timing){
   const animation=el.animate(frames,timing);
   animation.pause();
   animation.currentTime=meshTime;
   timelineAnimations.push(animation);
  }
  const stepChannels=new Map(),startSteps=[];
  const geometryEffects=new Set(['move','scale','rotate','shake','bounce']);
  const movedLayers=new Set(plan.behaviors.flatMap(b=>(b.steps||[]).filter(step=>geometryEffects.has(step.effect)).map(step=>step.targetId)));
  const movingHotspots=new Map(),geometryAnimations=new Set(),hoverHolds=new Map();
  let hotspotFrame=0;
  function alignHotspots(){
   if(!movingHotspots.size||disposed)return;
   const stage=svg.getBoundingClientRect(),updates=[];
   if(!stage.width||!stage.height)return;
   for(const [button,layers] of movingHotspots){
    if(button.parentNode!==host)continue;
    const rects=layers.map(el=>el.getBoundingClientRect());
    if(!rects.length)continue;
    const left=Math.min(...rects.map(r=>r.left)),top=Math.min(...rects.map(r=>r.top));
    const right=Math.max(...rects.map(r=>r.right)),bottom=Math.max(...rects.map(r=>r.bottom));
    updates.push([button,(left-stage.left)/stage.width,(top-stage.top)/stage.height,(right-left)/stage.width,(bottom-top)/stage.height]);
   }
   for(const [button,x,y,w,h] of updates){
    button.style.left=x*100+'%';button.style.top=y*100+'%';
    button.style.width=w*100+'%';button.style.height=h*100+'%';
   }
  }
  function queueHotspots(){
   if(hotspotFrame||disposed||!movingHotspots.size)return;
   hotspotFrame=requestAnimationFrame(()=>{
    hotspotFrame=0;alignHotspots();
    if(!paused&&geometryAnimations.size)queueHotspots();
   });
  }
  function followAnimation(animation){
   geometryAnimations.add(animation);queueHotspots();
   const settled=()=>{geometryAnimations.delete(animation);queueHotspots()};
   animation.finished.then(settled,settled);
  }
  function stepGroup(layer,step){
   let channels=stepChannels.get(layer);
   if(!channels){channels=new Map();stepChannels.set(layer,channels)}
   const key=['move','shake','bounce'].includes(step.effect)?step.effect+'-'+step.axis:step.effect;
   if(channels.has(key))return channels.get(key);
   // Wrap the legacy effect as well so that a mesh surface follows its source layer.
   const anchor=layer.parentElement?.hasAttribute('data-ip-effect')?layer.parentElement:layer;
   const g=document.createElementNS(ns,'g');
   g.setAttribute('data-ip-step',key);
   g.style.transformBox='fill-box';g.style.transformOrigin='center';
   anchor.parentNode.insertBefore(g,anchor);g.append(anchor);
   channels.set(key,g);groups.push(g);
   return g;
  }
  function stepFrames(step){
   const axis=step.axis==='y'?'Y':'X';
   function frame(value){
    switch(step.effect){
     case 'move':case 'shake':case 'bounce':return {transform:'translate'+axis+'('+value+'px)'};
     case 'scale':return {transform:'scale('+value+')'};
     case 'rotate':return {transform:'rotate('+value+'deg)'};
     case 'opacity':return {opacity:value};
     case 'blur':return {filter:'blur('+value+'px)'};
     case 'brightness':return {filter:'brightness('+value+')'};
     case 'glow':return {filter:'drop-shadow(0 0 '+value+'px white)'};
     case 'wipe':{
      const edge=(1-value)*100+'%';
      return {clipPath:'inset('+(axis==='X'?'0 '+edge+' 0 0':'0 0 '+edge+' 0')+') fill-box'};
     }
    }
   }
   if(step.effect==='shake'||step.effect==='bounce'){
    const profile=step.effect==='shake'?[0,1,-1,1,-1,1,-1,0]:[0,-1,0,-.65,0,-.3,0];
    return profile.map((factor,i)=>frame(factor*(step.from+(step.to-step.from)*i/(profile.length-1))));
   }
   return [frame(step.from),frame(step.to)];
  }
  function playStep(step,onTimeline){
   const result=[];
   const frames=stepFrames(step);
   const timing={duration:step.duration,delay:step.at,easing:step.easing,iterations:step.repeat,fill:'forwards'};
   for(const layer of layerMap.get(step.targetId)||[]){
    const group=stepGroup(layer,step);
    if(onTimeline)animateTimeline(group,frames,timing);
    else{
     const animation=animate(group,frames,timing);
     if(geometryEffects.has(step.effect))followAnimation(animation);
     result.push(animation);
    }
   }
   return result;
  }
  function seek(time){
   meshTime=time;
   if(!pendingMeshes)for(const render of meshRenderers)render(time);
   for(const animation of timelineAnimations)animation.currentTime=time;
   alignHotspots();
  }
  function queueMeshFrame(){
   if(disposed||paused||pendingMeshes||meshFrame||!(meshRenderers.size||timelineAnimations.length))return;
   if(!looping&&meshTime>=duration)return;
   meshFrame=requestAnimationFrame(now=>{
    meshFrame=0;
    const elapsed=previousTick===null?0:now-previousTick;
    previousTick=now;
    const time=meshTime+elapsed;
    seek(looping?time:Math.min(duration,time));
    options.onTime?.(meshTime);
    queueMeshFrame();
   });
  }
  function pauseMesh(value){
   previousTick=null;
   queueHotspots();
   if(value){cancelAnimationFrame(meshFrame);meshFrame=0}
   else queueMeshFrame();
  }
  function animateMesh(group,box,behavior,register=true){
   const cloth=behavior.idle==='cloth',torso=behavior.idle==='torso';
   let track=behavior.idle==='track'?behavior.meshTrack:null;
   const images=group.querySelectorAll('image');
   if(images.length!==1||(!track&&(behavior.swayDegrees??3)===0))return;
   const image=images[0],textureSource=image.href.baseVal;
   const x=image.x.baseVal.value,y=image.y.baseVal.value;
   const imageWidth=image.width.baseVal.value,imageHeight=image.height.baseVal.value;
   const anchor=(box.x+box.width*(behavior.pivotX??(cloth ? .8 : .5))-x)/imageWidth;
   if(!textureSource||imageWidth<=0||imageHeight<=0||(cloth&&(anchor<=0||anchor>1)))return;
   const radians=(behavior.swayDegrees??3)*Math.PI/180;
   const pivotY=box.y+box.height*(behavior.pivotY??(torso ? .85 : .1))-y;
   const pivotV=Math.min(1,Math.max(0,pivotY/imageHeight));
   let rig=track?.vertices?meshRigFactory(track,imageWidth,imageHeight):null;
   const trackExtent=track&&Math.max(...track.frames.map(frame=>{
    if(!rig)return Math.max(...frame.map(Math.abs));
    let extent=0;
    for(let i=0;i<frame.length;i+=3){
     const rotation=2*Math.sin(Math.abs(frame[i+2])*Math.PI/360);
     extent=Math.max(extent,Math.hypot(frame[i],frame[i+1])+Math.hypot(imageWidth,imageHeight)*rotation);
    }
    return extent;
   }));
   const padding=Math.ceil(track?(editing?Math.max(200,trackExtent*1.25):trackExtent*1.25):Math.hypot(imageWidth,imageHeight+Math.abs(pivotY))*radians)+2;
   const surfaceWidth=imageWidth+2*padding,surfaceHeight=imageHeight+2*padding;
   const surface=document.createElementNS(ns,'foreignObject');
   surface.setAttribute('data-character-mesh',rig?'contour':behavior.idle);
   surface.setAttribute('x',x-padding);surface.setAttribute('y',y-padding);
   surface.setAttribute('width',surfaceWidth);surface.setAttribute('height',surfaceHeight);
   for(const name of ['transform','opacity','clip-path','mask','filter']){
    if(image.hasAttribute(name))surface.setAttribute(name,image.getAttribute(name));
   }
   surface.style.cssText='pointer-events:none;visibility:hidden';
   const canvas=document.createElement('canvas');
   canvas.style.cssText='width:100%;height:100%;display:block';
   const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:false});
   if(!gl)return;
   const limit=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));
   const resolution=Math.min(1,limit/Math.max(surfaceWidth,surfaceHeight));
   canvas.width=Math.max(1,Math.ceil(surfaceWidth*resolution));
   canvas.height=Math.max(1,Math.ceil(surfaceHeight*resolution));
   surface.append(canvas);
   image.after(surface);
   const priorVisibility=image.style.visibility;
   const texture=new Image();
   const program=gl.createProgram(),vertices=gl.createBuffer(),indices=gl.createBuffer(),pixels=gl.createTexture();
   const trackBuffer=track?gl.createBuffer():null;
   let loading=true,destroyed=false;
   pendingMeshes++;
   function finishLoading(){
    if(!loading)return;
    loading=false;
    pendingMeshes--;
    if(!pendingMeshes)seek(meshTime);
    queueMeshFrame();
   }
   function destroy(){
    if(destroyed)return;
    destroyed=true;
    meshRenderers.delete(draw);
    meshTracks.delete(behavior.id);
    finishLoading();
    texture.onload=texture.onerror=null;
    surface.remove();
    image.style.visibility=priorVisibility;
    gl.deleteProgram(program);gl.deleteBuffer(vertices);gl.deleteBuffer(indices);gl.deleteTexture(pixels);
    if(trackBuffer)gl.deleteBuffer(trackBuffer);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
   }
   if(register)listeners.push(destroy);
   canvas.addEventListener('webglcontextlost',destroy,{once:true});
   function addShader(type,source){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    const compiled=gl.getShaderParameter(shader,gl.COMPILE_STATUS);
    if(compiled)gl.attachShader(program,shader);
    gl.deleteShader(shader);
    return compiled;
   }
   const vertexShader='attribute vec4 vertex;attribute vec2 trackOffset;uniform vec2 imageSize,surfaceSize,midPose,tipPose,bodyLift;'
    +'uniform float pad,rootX,tipX,rootY;varying vec2 uv;'
    +'vec2 displacement(vec2 v,vec2 pose){return vec2(pose.x*v.x-pose.y*v.y,pose.y*v.x+pose.x*v.y);}'
    +'void main(){uv=vertex.xy;vec2 p=uv*imageSize;'
    +'p+=vertex.z*(displacement(p-vec2(rootX,rootY),midPose)+bodyLift)'
    +'+vertex.w*displacement(p-vec2(tipX,rootY),tipPose);'
    +'gl_Position=vec4((p+trackOffset+pad)/surfaceSize*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}';
   const fragmentShader='precision mediump float;varying vec2 uv;uniform sampler2D artwork;'
    +'void main(){gl_FragColor=texture2D(artwork,uv);}';
   if(!addShader(gl.VERTEX_SHADER,vertexShader)||!addShader(gl.FRAGMENT_SHADER,fragmentShader)){
    destroy();return;
   }
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS)){destroy();return}
   gl.useProgram(program);
   const uniform=name=>gl.getUniformLocation(program,name);
   const midPose=uniform('midPose'),tipPose=uniform('tipPose'),bodyLift=uniform('bodyLift');
   gl.uniform2f(uniform('imageSize'),imageWidth,imageHeight);
   gl.uniform2f(uniform('surfaceSize'),surfaceWidth,surfaceHeight);
   gl.uniform1f(uniform('pad'),padding);gl.uniform1f(uniform('rootX'),anchor*imageWidth);
   gl.uniform1f(uniform('tipX'),anchor*imageWidth*.58);gl.uniform1f(uniform('rootY'),pivotY);
   const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
   const length=track&&!rig?track.columns-1:24,depth=track&&!rig?track.rows-1:16;
   const uGrid=Array.from({length:length+1},(_,index)=>index/length*(cloth?anchor:1));
   const vGrid=Array.from({length:depth+1},(_,index)=>index/depth);
   // Put a vertex at the attachment so the adjacent triangles share the fixed edge.
   if(cloth&&anchor<1)uGrid.push(1);
   if(!track&&!cloth&&pivotV>0&&pivotV<1&&!vGrid.includes(pivotV)){
    vGrid.push(pivotV);
    vGrid.sort((a,b)=>a-b);
   }
   const points=[],triangles=rig?track.indices:[];
   if(rig){
    for(let i=0;i<track.vertices.length;i+=2)points.push(track.vertices[i],track.vertices[i+1],0,0);
   }else for(const [row,v] of vGrid.entries()){
    for(const [col,u] of uGrid.entries()){
     if(track){
      points.push(u,v,0,0);
     }else if(cloth){
      const t=Math.max(0,1-u/anchor),influence=smooth(t);
      points.push(u,v,influence*(1-t),influence*t);
     }else if(torso){
      const rise=(pivotV-v)/Math.max(.01,pivotV);
      // Keep the arm-side join nearly static near shoulder height.
      const support=1-.75*(1-smooth((u-.02)/.55))*(1-smooth((rise-.4)/.35));
      points.push(u,v,smooth(rise)*support,0);
     }else{
      const drop=(v-pivotV)/Math.max(.01,1-pivotV);
      points.push(u,v,smooth(drop)*(.65+.35*(1-u)),0);
     }
     if(row<vGrid.length-1&&col<uGrid.length-1){
      const p=row*uGrid.length+col,q=p+uGrid.length;
      triangles.push(p,p+1,q,p+1,q+1,q);
     }
    }
   }
   gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
   const vertex=gl.getAttribLocation(program,'vertex');
   gl.enableVertexAttribArray(vertex);gl.vertexAttribPointer(vertex,4,gl.FLOAT,false,0,0);
   const trackOffsets=track?new Float32Array(points.length/2):null;
   if(trackBuffer){
    const position=gl.getAttribLocation(program,'trackOffset');
    gl.bindBuffer(gl.ARRAY_BUFFER,trackBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,trackOffsets.byteLength,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
   }
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(triangles),gl.STATIC_DRAW);
   gl.bindTexture(gl.TEXTURE_2D,pixels);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
   gl.viewport(0,0,canvas.width,canvas.height);
   const midKeys=cloth?[[0,0],[.24,1],[.53,-.55],[.76,-.35],[1,0]]:
    torso?[[0,0],[.36,1],[.60,.49],[.83,-.45],[1,0]]:
    [[0,0],[.16,0],[.48,.9],[.72,.18],[.90,-.45],[1,0]];
   const tipKeys=[[0,0],[.11,0],[.36,1],[.68,-.72],[.88,-.35],[1,0]];
   function pose(keys,phase){
    const next=keys.findIndex(([time])=>phase<time);
    const [start,from]=keys[next-1],[end,to]=keys[next];
    const t=(phase-start)/(end-start);
    return from+(to-from)*t*t*(3-2*t);
   }
   const {period,delay}=timing(behavior);
   function applyTrack(phase){
    if(rig){
     rig.offsets(phase,trackOffsets);
    }else{
     const last=track.frames.length-1;
     const progress=phase*last,index=Math.floor(progress),t=progress-index;
     const before=track.frames[(index+last-1)%last],current=track.frames[index];
     const next=track.frames[index+1],after=track.frames[(index+2)%last];
     const a=2*t*t*t-3*t*t+1,b=t*t*t-2*t*t+t,c=-2*t*t*t+3*t*t,d=t*t*t-t*t;
     for(let i=0;i<trackOffsets.length;i++){
      trackOffsets[i]=a*current[i]+b*(next[i]-before[i])*.5+c*next[i]+d*(after[i]-current[i])*.5;
     }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,trackBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,trackOffsets);
   }
   function draw(time){
    const elapsed=Math.max(0,time-delay);
    const phase=(elapsed%period)/period;
    const weight=pose(midKeys,phase);
    const middle=weight*radians*(cloth ? .55 : 1),tip=cloth?pose(tipKeys,phase)*radians:0;
    if(elapsed>0||track){
     if(track)applyTrack(phase);
     gl.uniform2f(midPose,Math.cos(middle)-1,Math.sin(middle));
     gl.uniform2f(tipPose,Math.cos(tip)-1,Math.sin(tip));
     gl.uniform2f(bodyLift,0,torso?-weight*Math.min(14,Math.abs(radians)*imageHeight*.48):0);
     gl.clear(gl.COLOR_BUFFER_BIT);
     gl.drawElements(gl.TRIANGLES,triangles.length,gl.UNSIGNED_SHORT,0);
     surface.style.visibility='visible';
     image.style.visibility='hidden';
    }
   }
   if(track)meshTracks.set(behavior.id,next=>{
    track=next;
    if(rig)rig=meshRigFactory(track,imageWidth,imageHeight);
   });
   texture.onerror=destroy;
   texture.onload=()=>{
    if(destroyed)return;
    try{
     const maxSize=gl.getParameter(gl.MAX_TEXTURE_SIZE);
     let bitmap=texture;
     if(Math.max(texture.naturalWidth,texture.naturalHeight)>maxSize){
      bitmap=document.createElement('canvas');
      const scale=maxSize/Math.max(texture.naturalWidth,texture.naturalHeight);
      bitmap.width=Math.max(1,Math.floor(texture.naturalWidth*scale));
      bitmap.height=Math.max(1,Math.floor(texture.naturalHeight*scale));
      bitmap.getContext('2d').drawImage(texture,0,0,bitmap.width,bitmap.height);
     }
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
     if(gl.getError()!==gl.NO_ERROR){destroy();return}
     meshRenderers.add(draw);
     finishLoading();
    }catch{destroy()}
   };
   texture.src=textureSource;
   return destroy;
  }
  const characterSelect=running&&!editing?plan.characterSelect:null;
  const selectState=characterSelect?(options.selectionSession?.state??selectionStateFactory(characterSelect)):null;
  const choiceButtons=new Map();
  let selectionSession=()=>null;
  let characterControls=null,updateCharacterClock=()=>{},clearCharacterClock=()=>{};
  const heroBindings=new Map((plan.characterSelect?.slots||[]).filter(slot=>slot.heroId).map(slot=>[slot.heroId,plan.behaviors.find(b=>b.targetIds.length===1&&b.targetIds[0]===slot.heroId)]));
  const startingHeroes=new Set((plan.characterSelect?.players||[]).map(player=>player.heroId));
  for(const behavior of plan.behaviors){
   if(heroBindings.has(behavior.targetIds[0])&&!startingHeroes.has(behavior.targetIds[0])&&options.focusBehaviorId!==behavior.id)continue;
   if(options.focusBehaviorId&&options.isolated&&options.focusBehaviorId!==behavior.id)continue;
   const b={...behavior};
   const box=boxes[b.id];if(!box)continue;const effectGroups=[];
   const heroIdle=characterSelect?.players.some(player=>b.targetIds.includes(player.heroId));
   const schedule=timing(b);
   duration=Math.max(duration,schedule.span);
   looping||=schedule.period>0;
   for(const id of b.targetIds)for(const el of layerMap.get(id)||[]){if(el.closest('[data-ip-effect]'))continue;const g=document.createElementNS(ns,'g');g.setAttribute('data-ip-effect',b.id);g.style.transformBox='view-box';g.style.transformOrigin=`${box.x+box.width*(b.idle==='sway'?(b.pivotX??.5):.5)}px ${box.y+box.height*(b.idle==='sway'?(b.pivotY??0):heroIdle ? .88 : .5)}px`;el.parentNode.insertBefore(g,el);g.append(el);effectGroups.push(g);groups.push(g)}
   const button=document.createElement('button');button.type='button';button.className='ip-hotspot';button.setAttribute('aria-label',b.label);button.dataset.behavior=b.id;button.style.cssText=`left:${box.x/width*100}%;top:${box.y/height*100}%;width:${box.width/width*100}%;height:${box.height/height*100}%`;overlays.push(button);
   const slot=characterSelect?.slots.findIndex(item=>b.targetIds[0]===item.portraitId)??-1;
   if(slot>=0){button.dataset.characterSlot=String(slot);choiceButtons.set(slot,button)}
   const steps=b.steps||[],eventRuns=new Map();
   if(running&&motion&&!editing&&b.targetIds.some(id=>movedLayers.has(id))){
    movingHotspots.set(button,b.targetIds.flatMap(id=>layerMap.get(id)||[]));
   }
   for(const step of steps)if(step.trigger==='start'){
    duration=Math.max(duration,step.at+step.duration*step.repeat);
    startSteps.push(step);
   }
   const hasTrigger=trigger=>steps.some(step=>step.trigger===trigger);
   function stopSteps(trigger){
    if(!eventRuns.has(trigger))return;
    for(const animation of eventRuns.get(trigger)||[])animation.cancel();
    eventRuns.delete(trigger);
    queueHotspots();
   }
   function triggerSteps(trigger){
    if(!running||!motion||paused||disposed)return;
    const sequence=steps.filter(step=>step.trigger===trigger).sort((a,b)=>a.at-b.at);
    if(!sequence.length)return;
    stopSteps(trigger);
    eventRuns.set(trigger,sequence.flatMap(step=>playStep(step,false)));
   }
   if(steps.length){
    listen(button,'click',()=>triggerSteps('click'));
    listen(button,'pointerdown',event=>{if(event.button===0)triggerSteps('press')});
    listen(button,'keydown',event=>{if(!event.repeat&&(event.key==='Enter'||event.key===' '))triggerSteps('press')});
    listeners.push(()=>{for(const trigger of eventRuns.keys())stopSteps(trigger)});
   }
   const press=()=>{if(b.press==='scale')for(const g of effectGroups)animate(g,[{transform:'scale(1)'},{transform:'scale(.96)'},{transform:'scale(1)'}],{duration:180,easing:'ease-out'})};
   const click=()=>{if(slot>=0){if(!paused&&!selectState.done){press();characterControls?.choose(slot)}return}if(!running){options.onSelect?.(b.id);return}if(paused||!isClickable())return;lastFocus=button;press();if(b.action==='toggle'){const selected=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',String(selected));for(const g of effectGroups)g.style.filter=selected?'brightness(1.13) drop-shadow(0 0 4px #b4ff78)':'';options.onAction?.(b.label+(selected?'：已选中':'：已取消'));}else if(b.action==='feedback'){heading.textContent=b.label;message.textContent=b.message||'已响应点击，下一页尚未接入。';feedback.hidden=false;close.focus();options.onAction?.(b.label+'：点击反馈')}else options.onAction?.(b.label+'：动效响应')};
   listen(button,'click',click);
   const enter=()=>{if(!running||paused||!motion)return;for(const g of effectGroups){if(b.hover==='glow')g.style.filter='brightness(1.12) drop-shadow(0 0 3px #ffe88a)';if(b.hover==='lift')animate(g,[{transform:'translateY(0)'},{transform:'translateY(-2px)'}],{duration:160,fill:'forwards'})}};
   const leave=()=>{
    if(slot>=0||button.getAttribute('aria-pressed')!=='true')for(const g of effectGroups)g.style.filter='';
    for(const g of effectGroups)for(const a of g.getAnimations())if(a.effect?.getTiming().fill==='forwards')a.cancel();
    if(movingHotspots.has(button)&&b.hover==='lift')queueHotspots();
   };
   let pointerOver=false,keyboardFocused=false;
   const enterHover=()=>{enter();triggerSteps('hover')};
   const leaveHover=()=>{leave();stopSteps('hover')};
   function releasePointer(){
    hoverHolds.delete(button);
    pointerOver=false;
    if(!keyboardFocused)leaveHover();
   }
   listen(button,'pointerenter',()=>{
    if(pointerOver)return;
    pointerOver=true;
    if(movingHotspots.has(button)&&(b.hover==='lift'||steps.some(step=>step.trigger==='hover'&&geometryEffects.has(step.effect)&&b.targetIds.includes(step.targetId)))){
     // Keep a self-moving hover active along its path, without enlarging the click target.
     const origin=button.getBoundingClientRect();
     hoverHolds.set(button,event=>{
      const current=button.getBoundingClientRect(),x=event.clientX,y=event.clientY;
      if(x<Math.min(origin.left,current.left)||x>=Math.max(origin.right,current.right)||
       y<Math.min(origin.top,current.top)||y>=Math.max(origin.bottom,current.bottom))releasePointer();
     });
    }
    if(!keyboardFocused)enterHover();
   });
   listen(button,'pointerleave',event=>{
    const hold=hoverHolds.get(button);
    if(hold)hold(event);else releasePointer();
   });
   listen(button,'focus',()=>{keyboardFocused=button.matches(':focus-visible');if(keyboardFocused&&!pointerOver)enterHover()});
   listen(button,'blur',()=>{keyboardFocused=false;if(!pointerOver)leaveHover()});
   function isClickable(){return slot>=0||b.role!=='decoration'||b.action!=='none'||b.press!=='none'||hasTrigger('click')||hasTrigger('press')}
   function syncHotspot(){
    const clickable=isClickable();
    if(!editing&&(!running||clickable||b.hover!=='none'||hasTrigger('hover'))){
     if(button.parentNode!==host){
      const next=overlays.slice(overlays.indexOf(button)+1).find(el=>el.parentNode===host);
      host.insertBefore(button,next??null);
     }
    }else button.remove();
    button.tabIndex=running&&!clickable&&!hasTrigger('hover')?-1:0;
    button.classList.toggle('ip-hover-only',running&&!clickable);
    if(slot>=0)return;
    if(b.action==='toggle'){
     if(!button.hasAttribute('aria-pressed'))button.setAttribute('aria-pressed','false');
    }else button.removeAttribute('aria-pressed');
   }
   syncHotspot();
   feedbackSettings.set(b.id,next=>{
    const changed=b.hover!==next.hover||b.action!==next.action;
    Object.assign(b,{hover:next.hover,press:next.press,action:next.action,message:next.message});
    syncHotspot();
    if(changed)leave();
    if(next.action!=='feedback'&&lastFocus===button&&!feedback.hidden)hideFeedback();
   });
   if(running&&motion)for(const g of effectGroups){if(['cloth','torso','hem','track'].includes(b.idle))animateMesh(g,box,b);const enterFrames={fade:[{opacity:0},{opacity:1}],rise:[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],pop:[{opacity:0,transform:'scale(.94)'},{opacity:1,transform:'scale(1)'}]}[b.enter];if(enterFrames&&!options.skipEntrance)animateTimeline(g,enterFrames,{duration:b.duration,delay:b.delay,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'});const sway=b.swayDegrees??4;const idleFrames={sway:[{transform:'rotate(0deg)'},{transform:'rotate('+sway+'deg)'},{transform:'rotate(0deg)'},{transform:'rotate('+(-sway)+'deg)'},{transform:'rotate(0deg)'}],float:[{transform:'translateY(0)'},{transform:'translateY(-2px)'},{transform:'translateY(0)'}],breathe:[{transform:'scale(1)'},{transform:heroIdle?'translateY(-3px) scale(1.013)':'scale(1.008)'},{transform:'scale(1)'}],pulse:[{filter:'brightness(1)'},{filter:'brightness(1.07)'},{filter:'brightness(1)'}]}[b.idle];if(idleFrames)animateTimeline(g,idleFrames,{duration:schedule.period,delay:schedule.delay,iterations:Infinity,easing:'ease-in-out'})}
  }
  if(movingHotspots.size){
   const updateHolds=event=>{for(const check of hoverHolds.values())check(event)};
   listen(host,'pointermove',updateHolds);listen(host,'pointerleave',updateHolds);
   const resizeObserver=new ResizeObserver(queueHotspots);resizeObserver.observe(host);
   listeners.push(()=>{resizeObserver.disconnect();cancelAnimationFrame(hotspotFrame);hoverHolds.clear()});
  }
  if(running&&motion&&!editing)for(const step of startSteps.sort((a,b)=>a.at-b.at))playStep(step,true);
  function mountFightPresentation(spec){
   const readLayer=id=>(layerMap.get(id)||[])[0],knownLengths=new Map(),textChanges=new Map(),originalStyles=new Map();
   const createSVG=(name,attrs={})=>{const el=document.createElementNS(ns,name);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);return el};
   const sceneUi=document.createElement('div');sceneUi.className='ip-fight-ui';sceneUi.dataset.fight='';
   const live=document.createElement('span');live.className='ip-fight-live';live.setAttribute('aria-live','polite');sceneUi.append(live);
   const ready=document.createElement('div');ready.className='ip-fight-ready';ready.textContent='对战就绪';ready.hidden=true;sceneUi.append(ready);
   const clock=readLayer(spec.timerId), priorTabIndex=host.getAttribute('tabindex');host.tabIndex=0;
   const visualDefs=createSVG('defs');svg.prepend(visualDefs);
   const clips='fight-'+Math.random().toString(36).slice(2);
   function hide(el){
    if(!el)return;
    if(!originalStyles.has(el))originalStyles.set(el,el.style.visibility);
    el.style.visibility='hidden';
   }
   function setText(id,text){
    const line=readLayer(id)?.querySelector('tspan');
    if(!line||line.textContent===text)return;
    if(!textChanges.has(line)){
     textChanges.set(line,{text:line.textContent,length:line.getAttribute('textLength'),adjust:line.getAttribute('lengthAdjust')});
     knownLengths.set(id,line.getComputedTextLength());
    }
    const initialLength=knownLengths.get(id);
    line.removeAttribute('textLength');line.textContent=text;
    if(initialLength>0&&line.getComputedTextLength()>initialLength*1.03){
     line.setAttribute('textLength',String(initialLength));line.setAttribute('lengthAdjust','spacingAndGlyphs');
    }
   }
   function makeStrip(player,index){
    for(const id of player.ribbonIds)for(const el of layerMap.get(id)||[])hide(el);
    const strip=document.createElement('div');strip.className='ip-fight-strip';strip.dataset.side=String(index+1);strip.setAttribute('aria-hidden','true');
    const track=document.createElement('div');track.className='ip-fight-strip-track';
    const labels=Array.from({length:2},()=>{const segment=document.createElement('div');for(let n=0;n<16;n++)segment.append(document.createElement('span'));track.append(segment);return [...segment.children]});
    strip.append(track);sceneUi.append(strip);
    if(motion){
     const frames=[{transform:'translateX(0)'},{transform:'translateX(-50%)'}];
     const period=index===0?8400:9000;
     animateTimeline(track,index===0?frames:frames.reverse(),{duration:period,easing:'linear',iterations:Infinity});
     duration=Math.max(duration,period);looping=true;
    }
    let previousLabel='';
    return label=>{if(label===previousLabel)return;previousLabel=label;for(const segment of labels)for(const cell of segment)cell.textContent=(index+1)+'P '+label};
   }
   function mask(label,orientation,reversed, stops){
    const gradient=createSVG('linearGradient',{id:clips+'-'+label+'-paint',x1:orientation==='x'&&reversed?'100%':'0%',y1:'0%',x2:orientation==='x'?(reversed?'0%':'100%'):'0%',y2:orientation==='y'?'100%':'0%'});
    for(const [offset,alpha] of stops)gradient.append(createSVG('stop',{offset,'stop-color':'white','stop-opacity':alpha}));
    const maskId=clips+'-'+label;
    const element=createSVG('mask',{id:maskId,maskUnits:'objectBoundingBox',maskContentUnits:'objectBoundingBox',x:0,y:0,width:1,height:1});
    element.append(createSVG('rect',{width:1,height:1,fill:'url(#'+gradient.id+')'}));visualDefs.append(gradient,element);
    return 'url(#'+maskId+')';
   }
   const verticalMask=mask('vertical','y',false,[[0,0],[.09,1],[.88,1],[1,0]]);
   function makeSide(player,index){
    const original=readLayer(player.heroId), anchor=original?.closest('[data-ip-effect]')||original;
    const prior=anchor?.style.display||'',side=createSVG('g',{'data-fight-side':index+1});
    anchor?.after(side);
    const fade=mask('side-'+index,'x',!!index,[[0,1],[.50,1],[.76,.72],[1,0]]);
    let previous=null,painted=null,originalFade=null,sideFade=null,idle=null,stopMesh=null;
    const direction=index===0?-1:1;
    return {paint(slot,slotIndex){
     if(previous===slotIndex)return;
     const initialized=previous!==null;previous=slotIndex;
     originalFade?.cancel();sideFade?.cancel();idle?.cancel();stopMesh?.();stopMesh=null;
     painted?.remove();painted=null;
     if(slot.heroId===player.heroId){
      if(anchor)anchor.style.display=prior;
      if(initialized&&anchor)originalFade=animate(anchor,[{opacity:.32},{opacity:1}],{duration:220,easing:'ease-out'});
      return;
     }
     if(anchor)anchor.style.display='none';
     const source=readLayer(slot.heroId||slot.portraitId),src=source?.getAttribute('href');
     if(!src)return;
     const nativeHero=!!slot.heroId,portraitWidth=width*.365,portraitHeight=height*.87;
     const imageAttrs=nativeHero?{
      x:source.getAttribute('x'),
      y:source.getAttribute('y'),width:source.getAttribute('width'),height:source.getAttribute('height'),preserveAspectRatio:'none'
     }:{
      x:index===0?0:width-portraitWidth,y:height*.048,width:portraitWidth,height:portraitHeight,preserveAspectRatio:'xMidYMid slice'
     };
     const image=createSVG('image',{...imageAttrs,href:src});
     const idleGroup=createSVG('g',{'data-fight-idle':index+1});
     painted=createSVG('g',{'data-fight-preview':nativeHero?'hero':'portrait'});
     if(nativeHero){
      const defaultSide=spec.players.findIndex(p=>p.heroId===slot.heroId);
      const authoredSide=slot.heroSide??(defaultSide===-1?0:defaultSide);
      const alignment=createSVG('g',authoredSide===index?{}:{transform:'translate('+width+' 0) scale(-1 1)'});
      alignment.append(image);idleGroup.append(alignment);
     }else{
      const clipped=createSVG('g',{mask:fade});const softened=createSVG('g',{mask:verticalMask});
      softened.append(image);clipped.append(softened);idleGroup.append(clipped);
     }
     painted.append(idleGroup);side.append(painted);
     sideFade=animate(painted,[{opacity:0,transform:'translateX('+(direction*27)+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:245,easing:'cubic-bezier(.15,.8,.24,1)'});
     const binding=heroBindings.get(slot.heroId),rigBox=binding&&boxes[binding.id];
     if(motion&&binding?.idle==='track'&&rigBox){
      const schedule=timing(binding);
      duration=Math.max(duration,schedule.span);looping=true;
      stopMesh=animateMesh(idleGroup,rigBox,{...binding,id:'roster-preview-'+index+'-'+binding.id},false);
     }
     if(!nativeHero){
      idleGroup.style.transformOrigin=(index===0?width*.17:width*.83)+'px '+height*.89+'px';
      idle=animate(idleGroup,[{transform:'translateY(0) scale(1)'},
       {transform:'translateY(-3px) scale(1.009)'},{transform:'translateY(0) scale(1)'}],
      {duration:index===0?3400:4100,iterations:Infinity,easing:'ease-in-out'});
     }
    },destroy(){
     originalFade?.cancel();sideFade?.cancel();idle?.cancel();stopMesh?.();side.remove();if(anchor)anchor.style.display=prior;
    }};
   }
   const sideViews=spec.players.map(makeSide),strips=spec.players.map(makeStrip);
   for(const player of spec.players)for(const el of layerMap.get(player.markerId)||[])hide(el);
   if(motion&&!options.skipEntrance){
    const sweep=document.createElement('div');sweep.className='ip-fight-sweep';sceneUi.append(sweep);
    animateTimeline(sweep,[{opacity:0,transform:'translateX(-86%) skewX(-24deg)'},
     {opacity:.82,offset:.30},{opacity:.64,offset:.67},{opacity:0,transform:'translateX(87%) skewX(-24deg)'}],
    {duration:720,easing:'cubic-bezier(.2,.42,.27,1)',fill:'both'});
    const edge=document.createElement('div');edge.className='ip-fight-edge';sceneUi.append(edge);
    animateTimeline(edge,[{opacity:0},{opacity:.9,offset:.24},{opacity:0}],{duration:565,delay:80,easing:'ease-out',fill:'both'});
   }
   host.append(sceneUi);
   return {setText,paint(state){
    spec.players.forEach((player,index)=>{
     const slotIndex=state.selected[index],slot=spec.slots[slotIndex];
     sideViews[index].paint(slot,slotIndex);strips[index](slot.label);setText(player.nameId,slot.label);
    });
    live.textContent=state.done?'双方已确认':(state.active+1)+'P 选择：'+spec.slots[state.selected[state.active]].label;
   },confirm(button,done){
    if(button)animate(button,[{filter:'brightness(1)'},{filter:'brightness(1.85)'},{filter:'brightness(1)'}],{duration:240,easing:'ease-out'});
    if(done){
     hide(clock);ready.hidden=false;
     animate(ready,[{opacity:0,transform:'translateY(4px) scale(.92)'},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:210,easing:'ease-out'});
    }
   },destroy(){
    sceneUi.remove();visualDefs.remove();sideViews.forEach(side=>side.destroy());
    if(priorTabIndex===null)host.removeAttribute('tabindex');else host.setAttribute('tabindex',priorTabIndex);
    for(const [el,visibility] of originalStyles)el.style.visibility=visibility;
    for(const [line,before] of textChanges){
     line.textContent=before.text;
     for(const [attr,value] of [['textLength',before.length],['lengthAdjust',before.adjust]])
      if(value===null)line.removeAttribute(attr);else line.setAttribute(attr,value);
    }
   }};
  }
  if(selectState){
   const presentation=mountFightPresentation(characterSelect);
   listeners.push(()=>presentation.destroy());
   function paintSelection(){
    presentation.paint(selectState);
    for(const [idx,button] of choiceButtons){
     const marks=pickMarksFactory(selectState,idx);
     button.dataset.players=marks.label;
     button.dataset.pickOwner=marks.owner;
     button.dataset.pickLocked=String(marks.locked);
     button.dataset.activePick=String(marks.active);
     button.setAttribute('aria-pressed',String(!!marks.owner));
     button.disabled=selectState.done;
    }
   }
   function showMatch(){
    const [left,right]=selectState.selected.map(idx=>characterSelect.slots[idx].label);
    options.onAction?.('对战就绪 · '+left+' VS '+right);
   }
   function confirmChoice(){
    const button=choiceButtons.get(selectState.selected[selectState.active]);
    if(paused||!selectState.confirm())return;
    options.onSound?.('confirm');
    paintSelection();presentation.confirm(button,selectState.done);
    if(selectState.done){host.focus({preventScroll:true});showMatch()}
    else choiceButtons.get(selectState.selected[selectState.active])?.focus({preventScroll:true});
   }
   characterControls={choose(index){
    if(paused||selectState.done)return;
    if(selectState.selected[selectState.active]===index){confirmChoice();return}
    if(selectState.preview(index)){options.onSound?.('select');paintSelection()}
   }};
   listen(host,'keydown',event=>{
    if(paused||selectState.done||event.altKey||event.ctrlKey||event.metaKey||
     (event.target!==host&&!event.target.matches('button[data-character-slot]')))return;
    const player=event.key==='1'?0:event.key==='2'?1:null;
    if(player!==null){
     event.preventDefault();
     if(selectState.setPlayer(player)){paintSelection();choiceButtons.get(selectState.selected[player])?.focus({preventScroll:true})}
     return;
    }
    if(event.key==='Enter'&&event.target===host){event.preventDefault();confirmChoice();return}
    const idx=selectState.selected[selectState.active],col=characterSelect.columns;
    const offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:-col,ArrowDown:col}[event.key];
    if(offset===undefined)return;
    event.preventDefault();
    const next=(idx+offset+characterSelect.slots.length)%characterSelect.slots.length;
    if(selectState.preview(next)){options.onSound?.('select');paintSelection();choiceButtons.get(next)?.focus({preventScroll:true})}
   });
   let remaining=options.selectionSession?.remaining??characterSelect.seconds*1000;
   let previous=performance.now(),lastSecond=Math.ceil(remaining/1000);
   selectionSession=()=>{updateCharacterClock();return {state:selectState,remaining}};
   updateCharacterClock=()=>{
    const now=performance.now();
    if(!paused&&!selectState.done)remaining=Math.max(0,remaining-(now-previous));
    previous=now;
    const seconds=Math.ceil(remaining/1000);
    presentation.setText(characterSelect.timerId,String(seconds).padStart(2,'0'));
    if(!paused&&!selectState.done&&seconds!==lastSecond&&seconds>0&&seconds<=3)options.onSound?.('countdown');
    lastSecond=seconds;
    if(!seconds&&selectState.expire()){paintSelection();presentation.confirm(null,true);showMatch()}
   };
   const interval=setInterval(updateCharacterClock,125);
   clearCharacterClock=()=>clearInterval(interval);
   paintSelection();
   if(selectState.done)presentation.confirm(null,true);
   updateCharacterClock();
  }
  host.classList.toggle('ip-editing',!running);
  seek(meshTime);
  queueMeshFrame();
  return {duration,looping,seek,selectionSession,updateTrack(id,track){meshTracks.get(id)?.(track);seek(meshTime)},updateFeedback(next){feedbackSettings.get(next.id)?.(next)},pause(value){if(value===paused)return;updateCharacterClock();paused=value;pauseMesh(value);for(const a of animations)try{value?a.pause():a.play()}catch{}host.classList.toggle('ip-paused',value)},select(id){for(const el of overlays)el.classList.toggle('ip-selected',el.dataset.behavior===id)},destroy(){disposed=true;clearCharacterClock();cancelAnimationFrame(meshFrame);animations.forEach(a=>a.cancel());timelineAnimations.forEach(a=>a.cancel());listeners.forEach(fn=>fn());feedback.remove();overlays.forEach(el=>el.remove());for(const g of groups){g.replaceWith(...g.childNodes)}}};
 }
 const runtimeCSS=`.ip-stage{position:relative;isolation:isolate;overflow:hidden}.ip-hotspot{position:absolute!important;display:block;background:transparent!important;border:0!important;border-radius:5px;padding:0!important;cursor:pointer;z-index:2;min-width:0!important;min-height:0!important}.ip-hotspot.ip-hover-only{cursor:default}.ip-hotspot:focus-visible{outline:2px solid #c3a5ff;outline-offset:2px}.ip-editing .ip-hotspot{outline:1px dashed #b996fc80;background:#b996fc08!important}.ip-editing .ip-hotspot.ip-selected{outline:2px solid #c5a0ff;background:#bc98ff1a!important}.ip-feedback{position:absolute;inset:0;z-index:5;display:grid;place-items:center;background:#12121e99;padding:18px;backdrop-filter:blur(5px)}.ip-feedback[hidden]{display:none}.ip-feedback>div{width:min(380px,100%);padding:24px;border:1px solid #a895c6;border-radius:14px;background:#242231;color:#f5f0ff;font:14px/1.7 system-ui,sans-serif;box-shadow:0 18px 60px #0008}.ip-feedback strong{font-size:19px}.ip-feedback p{white-space:pre-wrap}.ip-feedback small{display:block;color:#bdb2cb;font-size:11px}.ip-feedback button{margin-top:18px;background:#8b69bd;color:white;border:0;border-radius:7px;padding:9px 18px;cursor:pointer}.ip-paused .ip-hotspot{cursor:default}.ip-hotspot[data-character-slot]{border-radius:0;outline-offset:-2px;--pick-color:#f7cd85}
.ip-hotspot[data-pick-owner="1"]{--pick-color:#62e5ee}
.ip-hotspot[data-pick-owner="2"]{--pick-color:#ff77b3}
.ip-hotspot[data-pick-owner="both"]{--pick-color:#d4abff}
.ip-hotspot[data-pick-owner]:not([data-pick-owner=""]){box-shadow:inset 0 0 0 1.5px var(--pick-color),inset 0 16px 16px -15px var(--pick-color)}
.ip-hotspot[data-character-slot]:is(:hover,:focus-visible,[data-active-pick=true]){outline:2px solid var(--pick-color);z-index:3}
.ip-hotspot[data-pick-locked=true]{outline:1px solid var(--pick-color);outline-offset:-2px}
.ip-hotspot[data-players]:not([data-players=""])::before{content:attr(data-players);position:absolute;top:0;left:0;max-width:100%;overflow:hidden;padding:.12em .35em;background:#13131bd9;color:var(--pick-color);font:800 clamp(7px,.9vw,13px)/1.2 system-ui;white-space:nowrap}
.ip-fight-ui{position:absolute;inset:0;overflow:hidden;pointer-events:none;container-type:inline-size}
.ip-fight-strip{position:absolute;inset-inline:0;top:6.9%;overflow:hidden;color:#fff8eb;text-shadow:0 1px 3px #100917;font:800 clamp(5px,1.04cqw,16px)/1.35 Arial,sans-serif;letter-spacing:.016em}
.ip-fight-strip[data-side="2"]{top:92%}
.ip-fight-strip-track{display:flex;width:max-content;white-space:nowrap;will-change:transform}
.ip-fight-strip-track>div{display:flex}
.ip-fight-strip-track span{display:block;width:7.3cqw;overflow:hidden;text-overflow:ellipsis;text-align:center}
.ip-fight-strip[data-side="2"] span{width:8.9cqw}
.ip-fight-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.ip-fight-ready{position:absolute;top:22.6%;inset-inline:35%;text-align:center;color:#ffe091;font:900 clamp(9px,2.38cqw,30px)/1.15 system-ui;letter-spacing:.14em;text-shadow:0 2px 8px #5e1e3f}
.ip-fight-ready[hidden]{display:none}
.ip-fight-sweep,.ip-fight-edge{position:absolute;inset:0;opacity:0;mix-blend-mode:screen}
.ip-fight-sweep{background:linear-gradient(90deg,transparent 31%,#af5b833b 39%,#ffb57070 46%,#fff1c4aa 49%,#ff972f53 51%,transparent 65%)}
.ip-fight-edge{background:linear-gradient(115deg,#69dfff35,transparent 36%,transparent 64%,#ff496c40)}
.ip-stage[data-stage]:focus-visible{outline:2px solid #775ca3;outline-offset:3px}`;
 function exportHTML(doc,plan,svg,{soundVolume=.75,soundEnabled=true}={}){const volume=Number.isFinite(soundVolume)?Math.round(Math.max(0,Math.min(1,soundVolume))*100):75;const json=v=>JSON.stringify(v).replace(/</g,'\\u003c'),boxes=Object.fromEntries(plan.behaviors.map(b=>[b.id,bounds(doc,b)]));return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>交互预览</title><style>body{margin:0;background:#14151f;color:#eee;font:14px system-ui}header{height:54px;display:flex;align-items:center;gap:12px;padding:0 20px}header strong{margin-right:auto}header button{padding:6px 14px;background:#342942;color:white;border:1px solid #7d699a;border-radius:6px}header label{display:flex;align-items:center;gap:6px}header input{width:100px;accent-color:#ab8de5}main{height:calc(100dvh - 75px);display:grid;place-items:center;padding:10px;box-sizing:border-box}.ip-stage{width:min(100%,calc((100dvh - 95px)*'+doc.width/doc.height+'));aspect-ratio:'+doc.width+'/'+doc.height+'}'+runtimeCSS+'</style><header><strong>交互预览</strong><button id="replay">重播</button><button id="pause">暂停</button>'+(plan.characterSelect?'<button id="sound" aria-pressed="'+String(soundEnabled)+'">'+(soundEnabled?'静音':'开启声音')+'</button><label>音量 <input id="sound-volume" type="range" min="0" max="100" value="'+volume+'"><output id="sound-level">'+volume+'%</output></label>':'')+'</header><main><div class="ip-stage">'+svg+'</div></main><script>const plan='+json(plan)+',boxes='+json(boxes)+',mount='+mountRuntime.toString()+',makeMeshRig='+createMeshRigRuntime.toString()+',selectionState='+characterSelectionState.toString()+',pickMarks='+characterPickMarks.toString()+',makeAudio='+createSelectionAudio.toString()+',host=document.querySelector(".ip-stage"),markup=host.innerHTML,sound=document.getElementById("sound"),audio=makeAudio();let run,paused=false;function start(){run?.destroy();host.innerHTML=markup;run=mount(host,plan,boxes,'+doc.width+','+doc.height+',{onSound:name=>audio.play(name,name!=="countdown")},selectionState,pickMarks,makeMeshRig);paused=false;document.getElementById("pause").textContent="暂停"}if(sound){const volume=document.getElementById("sound-volume"),level=document.getElementById("sound-level");const updateVolume=()=>{audio.setVolume(Number(volume.value)/100);level.value=volume.value+"%"};audio.setEnabled(sound.getAttribute("aria-pressed")==="true");updateVolume();volume.oninput=updateVolume;sound.onclick=()=>{const enabled=sound.getAttribute("aria-pressed")!=="true";audio.setEnabled(enabled);sound.setAttribute("aria-pressed",String(enabled));sound.textContent=enabled?"静音":"开启声音";if(enabled)audio.unlock()}};document.getElementById("replay").onclick=()=>{if(sound)audio.unlock();start()};document.getElementById("pause").onclick=()=>{paused=!paused;run.pause(paused);document.getElementById("pause").textContent=paused?"继续":"暂停"};document.addEventListener("keydown",event=>{if(event.code!=="Space"||event.defaultPrevented||event.isComposing||event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.target.closest?.("button,input,select,textarea,a[href],[contenteditable],[role=button]")||document.querySelector(".ip-feedback:not([hidden])"))return;event.preventDefault();document.getElementById("pause").click()});start();<\/script></html>'.replace(/\r\n/g,'\n')}
 const api=window.ShijieInteraction={validatePlan,applyAnalysisTitle,validateMeshTrack,createMeshRigRuntime,prepareProposal,createSelectionAudio,characterSelectionState,characterPickMarks,applyLayout,bounds,sceneKey,signature,visibleNodes,renderScene,mountRuntime,exportHTML};
 if(typeof document==='undefined')return;
 if(!window.studio||!document.getElementById('image-file')){document.documentElement.classList.remove('interaction-restoring');return}
 const studio=window.studio,nav=document.querySelector('.workspace-switch');if(!nav)return;
 const link=document.createElement('a');link.href='image-editor.html?interaction=1';link.dataset.mode='interaction';link.title='让拆好的UI可以运行和点击';
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
 icon.setAttribute('viewBox','0 0 20 20');icon.setAttribute('width','15');icon.setAttribute('height','15');icon.setAttribute('aria-hidden','true');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');
 icon.setAttribute('stroke-width','1.4');icon.setAttribute('stroke-linecap','round');icon.setAttribute('stroke-linejoin','round');
 const mark=document.createElementNS(icon.namespaceURI,'path');
 mark.setAttribute('d','M4 6.5v6.8m3-8.8h4.5m4 3.5v4.3m-3.9 2.8H7M2.3 2.7h4.3V7H2.3zm10.1 0h4.3V7h-4.3zM2.3 13h4.3v4.3H2.3zm10.1 0h4.3v4.3h-4.3zM8.5 7.6l3.2 2.5-3.2 2.5z');
 icon.append(mark);link.append(icon,document.createTextNode('交互制作'));nav.append(link);
 const root=document.createElement('section');root.id='interaction-project';root.hidden=true;root.setAttribute('aria-label','交互制作');root.innerHTML=`<div class="ip-toolbar"><div><strong>交互制作</strong><span data-project-name>当前工程</span></div><div class="ip-controls"><button data-create-interaction>新建交互工程</button><button data-analyze class="primary">AI分析交互</button><button data-cancel-analysis hidden>取消分析</button><button data-run class="primary">▶ 运行</button><button data-pause title="播放或暂停（空格）" aria-keyshortcuts="Space" disabled>暂停</button><button data-replay disabled>重播</button><button data-keyframes hidden>关键帧</button><button data-export disabled>导出可运行网页</button></div></div><div class="ip-layout"><aside class="ip-objects"><div class="ip-section-title">交互对象 <span data-count>0</span></div><div data-objects></div><div class="ip-manual"><label>绑定图层<select data-bind-layers multiple size="4" aria-label="绑定图层"></select></label><button data-add-object>添加交互对象</button></div></aside><main class="ip-preview"><div class="ip-preview-toolbar"><span data-preview-state>编辑预览</span><label><input type="checkbox" data-motion checked> 动效</label><div class="ip-sound" data-sound-panel hidden>
 <button type="button" data-sound-toggle aria-pressed="true" aria-label="静音" title="静音"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5 5 9H2v6h3l5 4z"/><path data-audio-waves d="M14 9c2 1 2 5 0 6m3-9c4 3 4 9 0 12"/><path data-audio-muted d="m14 10 6 5m0-5-6 5"/></svg></button>
 <button type="button" data-sound-settings aria-expanded="false" aria-label="音效设置"><span data-sound-caption>75%</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
 <div class="ip-sound-menu" data-sound-menu hidden>
  <div class="ip-volume-row"><label for="ip-sound-volume">音量</label><output data-sound-level for="ip-sound-volume">75%</output></div>
  <input id="ip-sound-volume" type="range" min="0" max="100" value="75" data-sound-volume>
  <div class="ip-sound-samples"><button type="button" data-sound-cue="select">试听切换</button><button type="button" data-sound-cue="confirm">试听确认</button><button type="button" data-sound-cue="countdown">试听倒计时</button></div>
 </div>
 </div><label><input type="checkbox" data-reference> 对照原图</label></div><div class="ip-preview-space"><div class="ip-stage" data-stage></div><div class="ip-empty" data-empty><b>打开或新建交互工程</b><p>导入或粘贴图片即可制作动效。已有分层工程可从「打开工程」载入。</p></div></div><section class="ip-keyframe-panel" data-keyframe-panel aria-label="关键帧编辑" hidden><div class="ip-keyframe-header"><strong data-keyframe-object></strong><output data-keyframe-position></output><button data-keyframe-prev aria-label="上一帧">‹</button><button data-keyframe-next aria-label="下一帧">›</button></div><input data-keyframe-slider type="range" min="0" max="1" step="1" aria-label="关键帧位置"><label data-keyframe-bones hidden>骨骼 <select data-keyframe-bone aria-label="骨骼"></select></label><div class="ip-keyframe-point" data-keyframe-point hidden><span data-keyframe-vertex></span><label>X 偏移<input data-mesh-axis="0" type="number" min="-160" max="160" step=".1"></label><label>Y 偏移<input data-mesh-axis="1" type="number" min="-160" max="160" step=".1"></label><label data-mesh-angle hidden>旋转 °<input data-mesh-axis="2" type="number" min="-90" max="90" step=".1"></label></div></section><div class="ip-playback-bar" data-playback-bar hidden><input type="range" data-playback-position min="0" max="0" step="any" aria-label="动画进度"><output data-playback-time aria-hidden="true"></output></div><footer data-notice role="status">打开拆图工程后即可开始。</footer></main><aside class="ip-settings"><div class="ip-section-title">对象设置</div><div data-selection-empty class="ip-muted">选择交互对象以编辑。</div><div data-settings hidden><h3 data-label></h3><p data-layers class="ip-muted"></p><section class="ip-step-section" aria-label="动作步骤">
 <div class="ip-step-heading"><strong>动作步骤</strong><button type="button" data-add-step>添加步骤</button></div>
 <ol class="ip-step-list" data-step-list aria-label="动作步骤列表"></ol>
 <fieldset class="ip-step-editor" data-step-editor hidden><legend data-step-title>编辑步骤</legend>
 <label>目标图层<select data-step-field="targetId"></select></label>
 <div class="ip-step-pair"><label>触发<select data-step-field="trigger"></select></label><label>效果<select data-step-field="effect"></select></label></div>
 <label data-step-axis>方向<select data-step-field="axis"></select></label>
 <div class="ip-step-pair"><label><span data-step-from>起始值</span><input data-step-field="from" type="number" step="any"></label><label><span data-step-to>结束值</span><input data-step-field="to" type="number" step="any"></label></div>
 <div class="ip-step-pair"><label>开始 ms<input data-step-field="at" type="number" min="0" max="60000" step="1"></label><label>时长 ms<input data-step-field="duration" type="number" min="1" max="60000" step="1"></label></div>
 <div class="ip-step-pair"><label>缓动<select data-step-field="easing"></select></label><label>次数<input data-step-field="repeat" type="number" min="1" max="100" step="1"></label></div>
 <button type="button" data-remove-step>删除此步骤</button></fieldset></section>
 <details class="ip-classic-settings"><summary>高级设置与预设</summary><p data-live-settings class="ip-muted" hidden>播放时可改悬停、按下和点击反馈。停止后可改入场和循环动效。</p><label>对象类型<select data-field="role"><option value="decoration">装饰</option><option value="button">按钮</option><option value="control">控件</option></select></label><label>入场<select data-field="enter"><option value="none">无</option><option value="fade">淡入</option><option value="rise">上浮淡入</option><option value="pop">轻微缩放淡入</option></select></label><label>持续动效<select data-field="idle"><option value="none">无</option><option value="float">轻微浮动</option><option value="breathe">轻微呼吸</option><option value="pulse">柔和明暗</option><option value="sway">绕转轴摆动</option><option value="cloth">披风柔摆（固定连接侧）</option><option value="torso">上身呼吸（固定腰线）</option><option value="hem">袍摆跟随（固定上沿）</option><option value="track" disabled>网格关键帧</option></select></label><div data-sway-settings hidden><div class="ip-numbers"><label>转轴 X<input data-field="pivotX" type="number" min="0" max="1" step=".01"></label><label>转轴 Y<input data-field="pivotY" type="number" min="0" max="1" step=".01"></label></div><div class="ip-numbers"><label>摆幅 °<input data-field="swayDegrees" type="number" min="0" max="30" step=".5"></label><label>循环时长 ms<input data-field="idlePeriod" type="number" min="400" max="12000" step="100"></label></div></div><label>悬停<select data-field="hover"><option value="none">无</option><option value="glow">高亮</option><option value="lift">轻微抬起</option></select></label><label>按下<select data-field="press"><option value="none">无</option><option value="scale">缩小回弹</option></select></label><label>点击动作<select data-field="action"><option value="none">仅动效</option><option value="feedback">显示点击反馈</option><option value="toggle">切换选中状态</option></select></label><label>反馈文案<textarea data-field="message" rows="4" maxlength="1200"></textarea></label><div class="ip-numbers"><label>入场时长 ms<input data-field="duration" type="number" min="100" max="5000" step="50"></label><label>延迟 ms<input data-field="delay" type="number" min="0" max="5000" step="50"></label></div></details></div><p class="ip-muted ip-save-hint"></p></aside><aside class="ip-chat" aria-label="交互 AI 助手"><header><strong>✦ AI 助手</strong><button hidden data-new-chat>新对话</button></header><div class="ip-chat-progress" data-chat-progress></div><div class="ip-chat-body"><div data-ai-history role="log" aria-label="交互对话"></div><section data-ai-proposal aria-label="交互分析建议" hidden></section></div><div class="ip-chat-compose"><div data-ai-review-actions hidden><button data-ai-confirm class="primary">确认并制作</button><button data-ai-discard>放弃建议</button></div><label class="ip-ai-scope"><input type="checkbox" data-ai-scope><span data-ai-target>整页分析</span></label><label class="ip-ai-input-label" for="ip-ai-request">交互需求</label><textarea id="ip-ai-request" rows="3" maxlength="3000" placeholder="说说你想怎么调整排版、交互或动效…"></textarea><div><button data-chat-cancel hidden>停止</button><button data-ai-apply class="primary">发送</button></div></div></aside></div>`;document.querySelector('.workspace').after(root);
 const style=document.createElement('style');style.textContent=runtimeCSS;document.head.append(style);
 const exportButton=root.querySelector('[data-export]');
 exportButton.id='interaction-export';exportButton.type='button';exportButton.textContent='导出';exportButton.title='导出可运行网页';
 document.getElementById('save-project').after(exportButton);
 const q=s=>s==='[data-export]'?exportButton:root.querySelector(s),selectionAudio=createSelectionAudio();
 const audioToggle=q('[data-sound-toggle]'),audioSettings=q('[data-sound-settings]'),audioMenu=q('[data-sound-menu]'),audioVolume=q('[data-sound-volume]');
 let audioEnabled=true;
 try{
  audioEnabled=localStorage.getItem('shijie.interaction.sound')!=='off';
  const stored=localStorage.getItem('shijie.interaction.volume');
  if(stored!==null&&/^\d{1,3}$/.test(stored))audioVolume.value=Math.min(100,Number(stored));
 }catch{}
 function syncSound(){
  selectionAudio.setEnabled(audioEnabled);
  selectionAudio.setVolume(Number(audioVolume.value)/100);
  audioToggle.setAttribute('aria-pressed',String(audioEnabled));
  const label=audioEnabled?'静音':'开启声音';
  audioToggle.setAttribute('aria-label',label);audioToggle.title=label;
  const caption=audioVolume.value+'%';
  q('[data-sound-level]').value=caption;q('[data-sound-caption]').textContent=caption;
  for(const button of root.querySelectorAll('[data-sound-cue]'))button.disabled=!audioEnabled||Number(audioVolume.value)===0;
 }
 function openAudioMenu(open){
  audioMenu.hidden=!open;audioSettings.setAttribute('aria-expanded',String(open));
 }
 syncSound();
 audioToggle.onclick=()=>{
  audioEnabled=!audioEnabled;syncSound();
  if(audioEnabled)selectionAudio.unlock();
  try{localStorage.setItem('shijie.interaction.sound',audioEnabled?'on':'off')}catch{}
 };
 audioSettings.onclick=()=>openAudioMenu(audioMenu.hidden);
 audioVolume.oninput=()=>{
  syncSound();
  try{localStorage.setItem('shijie.interaction.volume',audioVolume.value)}catch{}
 };
 for(const button of root.querySelectorAll('[data-sound-cue]'))
  button.onclick=async()=>{if(!await selectionAudio.play(button.dataset.soundCue,true))notice('浏览器暂时无法播放音效。')};
 document.addEventListener('pointerdown',e=>{if(!root.hidden&&!audioMenu.hidden&&!e.target.closest('.ip-sound'))openAudioMenu(false)},true);
 q('[data-sound-panel]').addEventListener('keydown',e=>{if(e.key==='Escape'&&!audioMenu.hidden){e.stopPropagation();openAudioMenu(false);audioSettings.focus()}});
 let owner=null,plan=null,selectedId=null,runtime=null,running=false,paused=false,analyzing=false,revision=0,currentSignature='',stale=false,creating=false,editingSettings=false;
 let timelineOpen=false,frameIndex=0,meshVertex=-1,meshDrag=null,playbackTime=0;
 let stepOwner=null,stepObject=null,stepIndex=0;
 let proposal=null,renderedProposal=null,applyingProposal=false;
 const isInteraction=doc=>ShijieProjectCodec.isInteraction(doc);
 const startupMode=new URLSearchParams(location.search).get('workspace');
 const bootInteraction=document.documentElement.classList.contains('interaction-restoring');
 let splitSource=null,switchingMode=false,restoringMode=bootInteraction||startupMode==='image';
 function showInteractionWorkspace(){
  document.title='AI拆图助手 · 交互制作';
  document.body.classList.add('interaction-mode');root.hidden=false;document.documentElement.classList.remove('interaction-restoring');
  link.setAttribute('aria-current','page');nav.querySelector('[data-mode=image]')?.removeAttribute('aria-current');
 }
 function rememberMode(interaction){
  const url=new URL(location.href);
  if(interaction)url.searchParams.set('interaction','1');else url.searchParams.delete('interaction');
  history.replaceState(null,'',url.pathname+url.search+url.hash);
 }
 function notice(text){q('[data-notice]').textContent=text}
 let svgSerial=0;
 function svgFor(doc,focusId){const xml=new DOMParser().parseFromString(ShijieScene.svg(renderScene(doc,focusId)),'image/svg+xml'),prefix='interaction-'+(++svgSerial)+'-',ids=new Map();for(const el of xml.querySelectorAll('[id]')){ids.set(el.id,prefix+el.id);el.id=prefix+el.id}for(const el of xml.querySelectorAll('*'))for(const attr of [...el.attributes]){let value=attr.value.replace(/url\(#([^)]*)\)/g,(all,id)=>ids.has(id)?'url(#'+ids.get(id)+')':all);if(['href','xlink:href'].includes(attr.name)&&value.startsWith('#')&&ids.has(value.slice(1)))value='#'+ids.get(value.slice(1));if(value!==attr.value)el.setAttribute(attr.name,value)}return new XMLSerializer().serializeToString(xml.documentElement)}
 function paintPlayback(time){
  const duration=runtime?.duration??0;
  const position=Math.max(0,Math.min(duration,time));
  playbackTime=position;
  const progress=q('[data-playback-position]');
  progress.max=duration;progress.value=position;
  const timeLabel=(position/1000).toFixed(2)+' / '+(duration/1000).toFixed(2)+' 秒';
  progress.setAttribute('aria-valuetext',timeLabel);
  q('[data-playback-time]').value=timeLabel;
 }
 function syncPlayback(){
  const bar=q('[data-playback-bar]');
  bar.hidden=timelineOpen||stale||!runtime?.duration;
  bar.closest('.ip-preview').classList.toggle('ip-with-playback',!bar.hidden);
  q('[data-playback-position]').disabled=analyzing||!q('[data-motion]').checked;
 }
 function stopRuntime(){runtime?.destroy();runtime=null}
 function timelineBehavior(){return plan?.behaviors.find(b=>b.id===selectedId&&b.idle==='track')}
 function settingLocked(field){
  if(analyzing||stale||(running&&!liveFields.has(field)))return true;
  const behavior=plan?.behaviors.find(b=>b.id===selectedId);
  if(!behavior)return true;
  const slot=plan.characterSelect?.slots.some(s=>s.portraitId===behavior.targetIds[0]);
  if(field==='action'&&slot)return true;
  if(field==='message')return slot||behavior.action!=='feedback';
  if(field==='role')return behavior.targetIds.some(id=>rosterNodes(owner).some(node=>node.id===id));
  return false;
 }
 let pendingField=null;
 function flushField(){
  const edit=pendingField;
  if(!edit)return;
  pendingField=null;
  if(edit.owner===owner&&edit.object===selectedId&&owner===studio.adapter.get())return edit.commit(edit.value);
 }
 function bindEditableField(el,commit){
  const read=()=>el.type==='number'?el.valueAsNumber:el.value;
  const remember=()=>{pendingField={el,commit,owner,object:selectedId,value:read()}};
  const finish=()=>{
   if(pendingField?.el===el)return flushField();
   return commit(read());
  };
  el.addEventListener('input',remember);
  el.addEventListener('change',finish);
  el.addEventListener('blur',finish);
  el.addEventListener('keydown',event=>{
   if(event.isComposing)return;
   if(event.key==='Tab'){finish();return}
   if(event.key==='Enter'&&el.type==='number'){event.preventDefault();finish();el.blur()}
  });
 }
 document.addEventListener('pointerdown',event=>{
  if(!root.hidden&&pendingField&&event.target!==pendingField.el)flushField();
 },true);
 api.flushFields=()=>{if(!root.hidden)return flushField()};
 function syncControls(){q('[data-cancel-analysis]').hidden=!analyzing;const available=isInteraction(owner)&&visibleNodes(owner).length>0;
 const target=!stale&&plan?.behaviors.find(b=>b.id===selectedId),scope=q('[data-ai-scope]');
 const lockSteps=!target||settingLocked('steps')||applyingProposal||editingSettings;
 q('[data-add-step]').disabled=lockSteps||(target.steps?.length||0)>=64;
 q('[data-step-editor]').disabled=lockSteps;
 scope.disabled=analyzing||applyingProposal||!target;
 if(!target)scope.checked=false;
 q('[data-ai-target]').textContent=scope.checked?'只改 '+target.label:'整页分析';
 q('[data-ai-apply]').textContent=scope.checked?'发送并修改':'发送';
 q('[data-ai-confirm]').disabled=analyzing||applyingProposal||studio.isBusy();
 q('[data-create-interaction]').hidden=isInteraction(owner);
 const soundPanel=q('[data-sound-panel]');
 soundPanel.hidden=!plan?.characterSelect;
 if(soundPanel.hidden)openAudioMenu(false);
 q('[data-create-interaction]').disabled=creating||analyzing||!visibleNodes(owner).length||studio.isBusy();q('[data-analyze]').disabled=analyzing||!available||studio.isBusy();q('[data-ai-apply]').disabled=q('[data-analyze]').disabled;q('#ip-ai-request').disabled=analyzing;q('[data-new-chat]').disabled=analyzing||!isInteraction(owner);q('[data-chat-cancel]').hidden=!analyzing;q('[data-run]').disabled=analyzing||!plan?.behaviors.length||stale;q('[data-run]').textContent=running?'■ 停止':'▶ 运行';q('[data-pause]').disabled=!running;q('[data-pause]').textContent=paused?'继续':'暂停';q('[data-replay]').disabled=!running;q('[data-export]').disabled=analyzing||!plan?.behaviors.length||stale;q('[data-preview-state]').textContent=running?(paused?'运行已暂停':'运行中 · 点击画面体验'):'编辑预览 · 点击对象查看设置';for(const el of root.querySelectorAll('[data-field]'))el.disabled=settingLocked(el.dataset.field);q('[data-live-settings]').hidden=!running;
 const keys=q('[data-keyframes]');keys.hidden=!timelineBehavior();keys.disabled=analyzing||stale||editingSettings;keys.textContent=timelineOpen?'退出关键帧':'关键帧';keys.setAttribute('aria-pressed',String(timelineOpen));
 if(timelineOpen)q('[data-preview-state]').textContent='关键帧编辑';
 syncPlayback();
 const picker=q('[data-bind-layers]');picker.disabled=analyzing||running||stale||!available;
 q('[data-add-object]').disabled=picker.disabled||!picker.selectedOptions.length}
 function rememberView(){try{sessionStorage.setItem('shijie.interaction.view',JSON.stringify({projectId:owner?._projectId,selectedId}))}catch{}}
 function showSteps(b){
  const steps=b.steps||[],list=q('[data-step-list]'),editor=q('[data-step-editor]');
  if(stepOwner!==owner||stepObject!==b.id){stepOwner=owner;stepObject=b.id;stepIndex=0}
  stepIndex=Math.max(0,Math.min(steps.length-1,stepIndex));
  const names=new Map(bindableNodes(owner).map(node=>[node.id,node.name||node.id]));
  while(list.children.length>steps.length)list.lastElementChild.remove();
  steps.forEach((step,index)=>{
   let row=list.children[index];
   if(!row){
    row=document.createElement('li');const button=document.createElement('button');
    button.type='button';button.dataset.step=String(index);
    button.onclick=()=>{const current=plan?.behaviors.find(item=>item.id===selectedId);if(current){stepIndex=index;showSteps(current)}};
    row.append(button);list.append(row);
   }
   const button=row.firstElementChild;
   button.textContent=(index+1)+'. '+stepLabels.trigger[step.trigger]+' · '+stepLabels.effect[step.effect];
   button.title=describeStep(step,names.get(step.targetId));
   button.setAttribute('aria-label',button.textContent+' · '+names.get(step.targetId));
   button.setAttribute('aria-pressed',String(index===stepIndex));
  });
  editor.hidden=!steps.length;
  if(!steps.length)return;
  const step=steps[stepIndex],unit=stepUnits[step.effect];
  q('[data-step-title]').textContent='编辑步骤 '+(stepIndex+1);
  q('[data-step-axis]').hidden=!directionalSteps.has(step.effect);
  for(const field of editor.querySelectorAll('[data-step-field]')){
   const key=field.dataset.stepField;
   if(key==='targetId')field.replaceChildren(...Array.from(names,([id,name])=>new Option(name,id)));
   else if(field.tagName==='SELECT'&&!field.options.length)field.replaceChildren(...Object.entries(stepLabels[key]).map(([value,name])=>new Option(name,value)));
   if(key==='from'||key==='to'){
    [field.min,field.max]=stepRanges[step.effect];
    q('[data-step-'+key+']').textContent=(key==='from'?'起始值':'结束值')+(unit?' '+unit:'（0–1）');
   }
   field.value=step[key];
  }
 }
 function showSettings(){if(!root.hidden)rememberView();const b=plan?.behaviors.find(b=>b.id===selectedId);q('[data-settings]').hidden=!b;q('[data-selection-empty]').hidden=!!b;if(!b)return;q('[data-label]').textContent=b.label;q('[data-layers]').textContent=b.targetIds.map(id=>owner.nodes.find(n=>n.id===id)?.name||id).join('、');for(const el of root.querySelectorAll('[data-field]')){
   if(pendingField?.el!==el||pendingField.object!==b.id)el.value=b[el.dataset.field]??motionFields[el.dataset.field]?.[2]??'';
  }
  showSteps(b);
  const images=b.targetIds.filter(id=>owner.nodes.some(n=>n.id===id&&n.type==='image'));
  const singleImage=images.length===1&&b.targetIds.length===1;
  const idle=q('[data-field="idle"]');
  idle.querySelector('[value="cloth"]').disabled=!images.length;
  for(const name of ['torso','hem'])idle.querySelector('[value="'+name+'"]').disabled=!singleImage;
  idle.querySelector('[value="track"]').disabled=!singleImage||!b.meshTrack;q('[data-field="idle"] option[value="track"]').textContent=b.meshTrack?.vertices?'轮廓骨骼关键帧':'网格关键帧';q('[data-sway-settings]').hidden=!['sway','cloth','torso','hem','track'].includes(b.idle);for(const name of ['pivotX','pivotY','swayDegrees'])q('[data-field="'+name+'"]').closest('label').hidden=b.idle==='track';runtime?.select(b.id);for(const el of root.querySelectorAll('[data-object]'))el.setAttribute('aria-pressed',String(el.dataset.object===b.id));syncControls()}
 function renderPreview(time=0,selectionSession=null){stopRuntime();playbackTime=time;const stage=q('[data-stage]');stage.replaceChildren();if(!timelineBehavior()||stale)timelineOpen=false;const editing=timelineOpen;const panel=q('[data-keyframe-panel]');panel.hidden=!editing;panel.closest('.ip-preview').classList.toggle('ip-editing-keyframes',editing);if(!owner){stage.hidden=true;syncPlayback();return}stage.hidden=false;stage.style.aspectRatio=owner.width+'/'+owner.height;stage.style.setProperty('--ip-ratio',owner.width/owner.height);const focusId=editing?timelineBehavior().targetIds[0]:null;stage.innerHTML=svgFor(owner,focusId);if(q('[data-reference]').checked){const ref=document.createElement('img');ref.className='ip-reference';ref.src=owner.comparisonSource||owner.source||owner.originalSource;ref.alt='原图半透明对照';stage.append(ref)}if(plan&&!stale)runtime=mountRuntime(stage,plan,Object.fromEntries(plan.behaviors.map(b=>[b.id,bounds(owner,b)])),owner.width,owner.height,{running:running||editing,motion:editing||q('[data-motion]').checked,skipEntrance:editing,isolated:rosterNodes(owner).some(n=>n.id===focusId),focusBehaviorId:editing?timelineBehavior().id:null,previewTime:editing?frameTime(timelineBehavior()):undefined,startTime:time,startPaused:paused,selectionSession,onTime:elapsed=>{if(!paused&&!editing&&runtime?.duration)paintPlayback(runtime.looping?elapsed%runtime.duration:elapsed)},onSelect:selectObject,onAction:notice,onSound:cue=>selectionAudio.play(cue,cue!=='countdown')});runtime?.select(selectedId);if(editing)showFrame();else paintPlayback(time);syncControls()}
 function render(){
 const history=q('[data-ai-history]');
 history.replaceChildren(...(owner?._interactionDialogue||[]).map(m=>{
  const row=document.createElement('p');row.className='ip-chat-'+m.role;row.textContent=m.content;return row;
 }));
 if(!history.childElementCount){const empty=document.createElement('p');empty.textContent='例如，让披风轻摆，或者把两个按钮对齐。';history.append(empty)}
 q('[data-project-name]').textContent=owner?.title||'尚未打开工程';q('[data-empty]').hidden=!!owner;q('[data-count]').textContent=plan?.behaviors.length||0;q('[data-objects]').replaceChildren();const usedIds=new Set(plan?.behaviors.flatMap(b=>b.targetIds)||[]);
 const picker=q('[data-bind-layers]');picker.replaceChildren(...visibleNodes(owner).filter(n=>!usedIds.has(n.id)).map(n=>new Option(n.name||n.id,n.id)));
 for(const b of plan?.behaviors||[]){const button=document.createElement('button');button.type='button';button.dataset.object=b.id;button.setAttribute('aria-pressed',String(selectedId===b.id));const name=document.createElement('strong'),detail=document.createElement('small');name.textContent=b.label;detail.textContent=(b.role==='button'?'按钮':b.role==='control'?'控件':'装饰')+' · '+b.targetIds.length+'层'+(b.idle!=='none'?' · 循环动效':'');button.append(name,detail);button.onclick=()=>selectObject(b.id);q('[data-objects]').append(button)}showSettings();renderPreview();renderProposal();syncControls()}
 async function enter(){if(analyzing||applyingProposal||studio.isBusy()){notice('当前任务尚未结束，请稍后进入。');return}const id=++revision;const nextOwner=studio.adapter.get();if(owner!==nextOwner){proposal=null;q('[data-ai-scope]').checked=false;q('[data-chat-progress]').textContent='';}owner=nextOwner;if(owner&&!isInteraction(owner))splitSource=owner;showInteractionWorkspace();rememberMode(true);running=paused=timelineOpen=false;meshDrag=null;currentSignature=owner?await signature(owner):'';if(id!==revision)return;stale=false;plan=null;try{if(isInteraction(owner)&&owner._interactionProject){plan=validatePlan(owner._interactionProject,owner);stale=owner._interactionProject.sourceSignature!==currentSignature}}catch(e){notice('已有交互方案需重新分析：'+e.message)}let savedView;try{savedView=JSON.parse(sessionStorage.getItem('shijie.interaction.view')||'null')}catch{}selectedId=plan?.behaviors.find(b=>b.id===savedView?.selectedId)?.id||plan?.behaviors[0]?.id||null;rememberView();render();notice(!owner?'导入图片或打开交互工程。':stale?'图层内容已改变，请重新分析交互；已有方案保留。':plan?'已载入交互方案，点击运行即可体验。':isInteraction(owner)?'可以手动绑定图层，或让 AI 分析并制作。':'请先从当前拆图新建独立的交互工程。')}
 function leave(){if(analyzing||applyingProposal){notice('当前交互任务尚未完成，请稍后切换。');return false}++revision;proposal=null;q('[data-ai-scope]').checked=false;rememberMode(false);try{sessionStorage.removeItem('shijie.interaction.view')}catch{}stopRuntime();running=paused=timelineOpen=false;meshDrag=null;root.hidden=true;document.body.classList.remove('interaction-mode');document.title='AI拆图助手 · 图片拆分';link.removeAttribute('aria-current');nav.querySelector('[data-mode=image]')?.setAttribute('aria-current','page');return true}
 async function switchMode(toInteraction){
  if(switchingMode||creating||editingSettings||applyingProposal||restoringMode)return;
  const active=studio.adapter.get(),library=StudioBase.library;
  if(analyzing||studio.isBusy()||studio.isImageEditing()||meshDrag){
   (root.hidden?studio.adapter.status:notice)('当前操作尚未结束，请先完成后再切换。');return;
  }
  if(toInteraction&&(!active||isInteraction(active))){if(root.hidden)await enter();return}
  if(!toInteraction&&!isInteraction(active)){leave();return}
  switchingMode=true;
  nav.setAttribute('aria-busy','true');
  try{
   let next;
   const origin=library.snapshotOrigin(active);
   if(toInteraction){
    next=(await library.linkedInteraction(active))?.doc;
   }else{
    const sourceId=active._interactionSourceProject?.id;
    if(sourceId){
     const source=await library.get(sourceId,{refresh:true});
     if(source?.kind==='image')next=source.doc;
     else if(splitSource?._projectId===sourceId&&!library.hasSaved(sourceId)&&!library.snapshotOrigin(splitSource))next=splitSource;
    }
   }
   if(studio.adapter.get()!==active||studio.isBusy()||studio.isImageEditing())return;
   if(origin&&origin.directory!==library.directory())throw Error('工程目录已切换，请切回原目录后重试');
   if(toInteraction&&!next){await enter();return}
   // The outgoing project retains its own save version and edits.
   if(!await studio.confirmDiscard())return;
   if(studio.adapter.get()!==active||studio.isBusy()||studio.isImageEditing())return;
   if(!toInteraction&&!leave())return;
   if(toInteraction)splitSource=active;
   studio.select([]);
   if(next)await studio.adapter.load(next);
   else await studio.adapter.closeProject();
   studio.sync(false);
   if(toInteraction)await enter();
   else if(!next)studio.adapter.status('此交互工程未找到关联的拆分工程。');
  }finally{switchingMode=false;nav.removeAttribute('aria-busy')}
 }
 function reportSwitchError(error){(root.hidden?studio.adapter.status:notice)('切换未完成，当前工程已保留。'+error.message)}
 link.addEventListener('click',e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;
  e.preventDefault();e.stopImmediatePropagation();
  switchMode(true).catch(reportSwitchError);
 },true);
 for(const el of [nav.querySelector('[data-mode=image]'),document.querySelector('.app-header .brand')])el?.addEventListener('click',e=>{
  if(root.hidden||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;
  e.preventDefault();e.stopImmediatePropagation();
  switchMode(false).catch(reportSwitchError);
 },true);
 root.addEventListener('keydown',e=>{if(!root.hidden){if(e.key==='Escape'&&(running||timelineOpen)){if(meshDrag)endMeshDrag(true);running=paused=timelineOpen=false;renderPreview()}e.stopPropagation()}});
 function renderProposal(){
  const panel=q('[data-ai-proposal]'),candidate=proposal?.owner===owner?proposal:null;
  panel.hidden=!candidate;
  q('[data-ai-review-actions]').hidden=!candidate;
  q('[data-ai-confirm]').hidden=!candidate?.canApply;
  q('[data-ai-confirm]').disabled=analyzing||applyingProposal||studio.isBusy();
  q('[data-ai-discard]').disabled=analyzing||applyingProposal;
  if(renderedProposal===candidate)return;
  renderedProposal=candidate;panel.replaceChildren();
  if(!candidate)return;
  const names=new Map(bindableNodes(owner).map(n=>[n.id,n.name||n.id]));
  const append=(tag,text,parent=panel)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el};
  append('strong',candidate.canApply?'待确认方案':'分析建议');
  append('p',candidate.plan.summary||'已检查当前交互对象。');
  if(candidate.renamedTitle)append('p','工程已命名为「'+candidate.renamedTitle+'」。');
  const roster=candidate.plan.characterSelect;
  if(roster){
   append('p','选角规则 · 点击头像预选，再点确认；1P／2P 分别选角，'+roster.seconds+' 秒倒计时，到时确认当前选项。');
   const slots=append('details',''),list=append('ol','',slots);
   slots.prepend(Object.assign(document.createElement('summary'),{textContent:'选角绑定（'+roster.slots.length+' 个角色）'}));
   for(const s of roster.slots)append('li',s.label+' · '+names.get(s.portraitId)+' → '+(names.get(s.heroId)||'头像预览'),list);
  }
  if(candidate.plan.behaviors.length){
   const effects=append('details','');effects.open=true;
   append('summary','对象与动效（'+candidate.plan.behaviors.length+' 项）',effects);
   const list=append('ol','',effects);
   for(const b of candidate.plan.behaviors){
    const item=append('li','',list);
    append('strong',b.label+(candidate.changed.has(b.id)?' · 建议修改':' · 沿用'),item);
    append('span',b.targetIds.map(id=>names.get(id)).join('、'),item);
    append('span',summarizeBehavior(b),item);
    if(b.steps?.length){
     const ordered=append('ol','',item);
     for(const step of b.steps)append('li',describeStep(step,names.get(step.targetId)),ordered);
    }
   }
  }
  if(candidate.layout.length){
   append('strong','排版建议');
   const list=append('ul','');
   for(const x of candidate.layout)append('li',names.get(x.id)+' · X '+x.x+' / Y '+x.y+' · '+x.width+' × '+x.height,list);
  }
  if(candidate.skipped.length)append('p','保留现有绑定，未采用有冲突的分组建议：'+candidate.skipped.join('、'));
  const used=new Set(candidate.plan.behaviors.flatMap(b=>[...b.targetIds,...(b.steps||[]).map(step=>step.targetId)]));
  for(const id of [roster?.timerId,...(roster?.players||[]).flatMap(player=>[player.nameId,player.markerId,...player.ribbonIds])])used.add(id);
  const staticNames=[...names].filter(([id])=>!used.has(id)).map(([,name])=>name);
  if(staticNames.length){
   const rest=append('details','');
   append('summary','保持静态（'+staticNames.length+' 层）',rest);
   append('p',staticNames.join('、'),rest);
  }
 }
 function proposalCurrent(candidate){
  return candidate.owner===owner&&owner===studio.adapter.get()&&candidate.base===owner._interactionProject&&candidate.key===sceneKey(owner);
 }
 async function applyProposal(candidate){
  if(!proposalCurrent(candidate))throw Error('工程或对象设置已经变化，请重新分析');
  const captured=candidate.owner;
  const signatureAfter=candidate.layout.length?await signature({...captured,nodes:candidate.nextNodes}):await signature(captured);
  if(!proposalCurrent(candidate))throw Error('工程或对象设置已经变化，请重新分析');
  const label=candidate.scope?'AI 修改 '+candidate.scope.label:'应用 AI 交互方案';
  const applied=candidate.scope?'已修改 '+candidate.scope.label+'。'+candidate.plan.summary:'已制作。'+candidate.plan.summary;
  await studio.adapter.commit(()=>{
   if(candidate.layout.length)captured.nodes=candidate.nextNodes;
   captured._interactionProject={...candidate.plan,sourceSignature:signatureAfter,analyzedAt:new Date().toISOString()};
   captured._interactionDialogue=[...candidate.dialogue,{role:'assistant',content:applied.slice(0,4000)}].slice(-18);
  },label);
  currentSignature=signatureAfter;plan=candidate.plan;stale=false;
  selectedId=plan.behaviors.some(b=>b.id===selectedId)?selectedId:plan.behaviors[0]?.id;
  proposal=null;running=!!plan.behaviors.length;paused=false;
  q('[data-chat-progress]').textContent=candidate.scope?'已修改选中对象':'制作完成';
  notice((candidate.scope?'已修改「'+candidate.scope.label+'」':'交互方案已制作')+(running?'，正在运行预览。':'。')+'点击「保存工程」保留。');
  render();
 }
 const nodeFields=['id','name','type','x','y','width','height','text','locked'];
 const describePlan=p=>JSON.stringify(p.behaviors.map(({meshTrack,...b})=>b));
 async function analyze(fromChat=false){
  if(analyzing||applyingProposal||studio.isBusy()||!isInteraction(owner)||owner!==studio.adapter.get()||meshDrag)return;
  const captured=owner,key=sceneKey(owner),base=owner._interactionProject,requestId=++revision,typed=q('#ip-ai-request').value.trim();
  if(fromChat&&!typed)return;
  const scope=fromChat&&q('[data-ai-scope]').checked?plan?.behaviors.find(b=>b.id===selectedId):null;
  const current=stale?null:plan;
  const previousProposal=fromChat&&!scope&&proposal&&proposalCurrent(proposal)?proposal:null;
  const instruction=typed||'分析整页。列出每个可操作对象的用途、绑定和推荐动效，说明静态部分，并给出可确认的交互方案。';
  const userMessage={role:'user',content:instruction};
  const previousDialogue=previousProposal?.dialogue||captured._interactionDialogue||[];
  const dialogue=[...previousDialogue.slice(-15),userMessage];
  proposal=null;analyzing=true;running=timelineOpen=false;meshDrag=null;
  notice('正在分析交互…');q('[data-chat-progress]').textContent='正在理解需求…';
  renderPreview();renderProposal();
  try{
   let choice;try{choice=JSON.parse(localStorage.getItem('shijie.assistant.text-model')||'null')}catch{}
   if(!['codex','tygpt','auto'].includes(choice?.provider))choice={provider:'codex',model:''};
   const selectedIds=scope?.targetIds||[],allowedIds=new Set(selectedIds);
   const nodes=bindableNodes(captured).filter(n=>!scope||allowedIds.has(n.id));
   const messages=[];
   if(current){
    const context=scope?describePlan({behaviors:[{...scope,steps:scope.steps?.filter(step=>allowedIds.has(step.targetId))}]}):describePlan(current);
    const parts=context.match(/[\s\S]{1,3600}/g)||[];
    for(const [index,part] of parts.slice(0,6).entries())messages.push({role:'assistant',content:'当前交互配置 '+(index+1)+'/'+Math.min(parts.length,6)+'：'+part});
    if(current.characterSelect&&!scope){
     const c=current.characterSelect;
     messages.push({role:'assistant',content:'现有双人选角的槽位和倒计时均须保留。角色：'+c.slots.map(s=>s.label).join('、')+'。倒计时 '+c.seconds+' 秒。仅建议明确可执行的动效设置。'});
    }
   }
   if(previousProposal)messages.push({role:'assistant',content:'上轮待确认建议：'+previousProposal.plan.summary.slice(0,3600)});
   if(scope)messages.push({role:'assistant',content:'本轮只修改选中对象「'+scope.label+'」，保持完整目标图层绑定及未被要求修改的设置，只返回这一个对象的行为或它的排版。若只询问，返回说明和空数组。'});
   else messages.push({role:'assistant',content:'本轮先给建议。说明识别到的真实对象、图层用途、推荐效果及原因。返回要修改或新增的对象，保留已有对象绑定和网格关键帧；仅按用户明确要求排版。'});
   messages.push(...dialogue.slice(-(20-messages.length)));
   const body={interactionOnly:true,image:captured.comparisonSource||captured.source||captured.originalSource,
    scene:{width:captured.width,height:captured.height,nodes:nodes.map(n=>Object.fromEntries(nodeFields.filter(k=>n[k]!==undefined).map(k=>[k,n[k]])))},
    selectedIds,messages,provider:choice.provider,model:choice.model||''};
   const result=await ShijieSmartSplit.assistant(body,(_v,text)=>{
    if(requestId===revision){const progress=text||'AI 正在分析交互…';notice(progress);q('[data-chat-progress]').textContent=progress}
   });
   if(requestId!==revision)return;
   const draft=prepareProposal(captured,current,result,scope);
   const candidate={...draft,owner:captured,base,key,scope,dialogue,canApply:!!(draft.changed.size||draft.layout.length)};
   if(!proposalCurrent(candidate))throw Error('工程内容已变化，请重新分析');
   const newTitle=scope?null:await applyAnalysisTitle(studio.adapter,captured,result.projectTitle,
    ()=>requestId===revision&&proposalCurrent(candidate));
   if(!proposalCurrent(candidate))throw Error('工程内容已变化，请重新分析');
   if(newTitle){
    q('[data-project-name]').textContent=newTitle;
    candidate.renamedTitle=newTitle;
   }
   q('#ip-ai-request').value='';
   if(scope&&candidate.canApply)await applyProposal(candidate);
   else{
    proposal=candidate;
    q('[data-chat-progress]').textContent=candidate.canApply?'分析完成 · 等待确认':'分析完成';
    notice((candidate.canApply?'方案已准备，可先查看建议或继续补充要求。':'建议已回复。')+
     (newTitle?'已命名为「'+newTitle+'」，点击「保存工程」保留。':''));
    renderProposal();q('.ip-chat-body').scrollTop=q('[data-ai-proposal]').offsetTop-q('.ip-chat-body').offsetTop;
   }
  }catch(e){
   if(requestId===revision){q('[data-chat-progress]').textContent='未完成：'+e.message;notice('交互分析未完成：'+e.message)}
  }finally{
   analyzing=false;studio.sync(false);syncControls();renderProposal();
   if(owner!==studio.adapter.get())leave();
  }
 }
 const imagePicker=document.createElement('input');
 imagePicker.type='file';imagePicker.accept='image/png,image/jpeg,image/webp';imagePicker.hidden=true;
 const imageButton=document.createElement('button');
 imageButton.textContent='导入图片';imageButton.onclick=()=>imagePicker.click();
 q('[data-create-interaction]').before(imageButton,imagePicker);
 async function startFromImage(file){
  if(!file||creating||analyzing||applyingProposal||studio.isBusy())return;
  const original=studio.adapter.get();
  creating=true;imageButton.disabled=true;syncControls();
  try{
   if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>25*1024*1024)throw Error('请选择 25 MB 以内的 PNG、JPG 或 WebP 图片');
   const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('读取图片失败'));reader.readAsDataURL(file)});
   const img=new Image();img.src=src;await img.decode();
   const originalSize={width:img.naturalWidth,height:img.naturalHeight};
   const longest=Math.max(originalSize.width,originalSize.height);
   const ratio=longest>6000?Math.min(2048/longest,Math.sqrt(3000000/(originalSize.width*originalSize.height))):1;
   const width=Math.max(1,Math.round(originalSize.width*ratio)),height=Math.max(1,Math.round(originalSize.height*ratio));
   let source=src;
   if(ratio<1){
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    canvas.getContext('2d').drawImage(img,0,0,width,height);source=canvas.toDataURL('image/png');
   }
   const title=file.name.replace(/\.[^.]+$/,'')||'图片动效';
   const doc=StudioBase.prepareImportedProject({format:'shijie-scene',version:2,title,width,height,source,edges:[],
    ...(ratio<1?{originalSize,originalSource:src}:{}),
    nodes:[{id:crypto.randomUUID(),name:'整张图片',type:'image',x:0,y:0,width,height,src:source}]});
   doc._interactionWorkspace=true;
   if(original!==studio.adapter.get()||!await studio.confirmDiscard()||original!==studio.adapter.get())return;
   studio.select([]);await studio.adapter.load(doc);studio.sync(false);await enter();
   q('#ip-ai-request').focus();
  }catch(e){notice(e.message)}finally{creating=false;imageButton.disabled=false;syncControls()}
 }
 imagePicker.onchange=()=>{const file=imagePicker.files[0];imagePicker.value='';void startFromImage(file)};
 document.addEventListener('paste',event=>{
  if(root.hidden||document.querySelector('dialog[open]'))return;
  const item=Array.from(event.clipboardData?.items||[]).find(item=>item.kind==='file'&&item.type.startsWith('image/'));
  if(item){event.preventDefault();event.stopPropagation();void startFromImage(item.getAsFile())}
 },true);
 q('[data-create-interaction]').onclick=async()=>{
  const source=owner;
  if(creating||!source||source!==studio.adapter.get()||isInteraction(source)||studio.isBusy())return;
  creating=true;syncControls();
  try{
   const originalKey=sceneKey(source);
   const copy=StudioBase.prepareImportedProject(StudioBase.clone(source));
   copy.title=(source.title||'未命名工程')+' · 交互制作';
   copy._interactionWorkspace=true;
   const origin=StudioBase.library.snapshotOrigin(source);
   copy._interactionSourceProject={id:source._projectId,...(origin?.version?{version:origin.version}:{})};
   delete copy._interactionProject;
   delete copy._interactionDialogue;
   if(!await studio.confirmDiscard())return;
   if(source!==studio.adapter.get()||sceneKey(source)!==originalKey||studio.isBusy()){
    notice('当前工程有新的操作，请重新创建交互工程。');return;
   }
   studio.select([]);
   await studio.adapter.load(copy);
   studio.sync(false);
   await enter();
  }catch(e){notice(e.message)}
  finally{creating=false;syncControls()}
 };
 q('[data-bind-layers]').onchange=syncControls;
 q('[data-add-object]').onclick=async()=>{
  const captured=owner;
  if(!isInteraction(captured)||captured!==studio.adapter.get()||running||analyzing||stale)return;
  const options=Array.from(q('[data-bind-layers]').selectedOptions);
  if(!options.length)return;
  const behavior={id:crypto.randomUUID(),label:options[0].text.slice(0,200),role:'decoration',
   targetIds:options.map(o=>o.value),enter:'none',idle:'none',hover:'none',press:'none',
   action:'none',message:'',duration:500,delay:0};
  try{
   const next=validatePlan({version:1,summary:plan?.summary||'手动绑定图层',characterSelect:plan?.characterSelect,behaviors:[...(plan?.behaviors||[]),behavior]},captured);
   await studio.adapter.commit(()=>{captured._interactionProject={...next,sourceSignature:currentSignature}},'添加交互对象');
   if(owner!==captured)return;
   plan=next;selectedId=behavior.id;studio.sync(false);render();notice('已绑定图层，可编辑并运行预览。');
  }catch(e){notice(e.message)}
 };
 q('[data-cancel-analysis]').onclick=async()=>{
  if(!analyzing)return;++revision;notice('正在取消交互分析…');
  try{await ShijieSmartSplit.cancel();q('[data-chat-progress]').textContent='已取消';notice('已取消交互分析。')}
  catch(e){notice('取消未完成：'+e.message)}
 };
 q('[data-analyze]').onclick=()=>analyze();
 q('[data-ai-apply]').onclick=()=>analyze(true);
 q('[data-ai-scope]').onchange=syncControls;
 q('[data-ai-discard]').onclick=()=>{proposal=null;q('[data-chat-progress]').textContent='';renderProposal();notice('已放弃建议。')};
 q('[data-ai-confirm]').onclick=async()=>{
  const candidate=proposal;
  if(!candidate?.canApply||analyzing||applyingProposal||studio.isBusy())return;
  applyingProposal=true;q('[data-chat-progress]').textContent='正在制作…';syncControls();
  try{await applyProposal(candidate)}
  catch(e){q('[data-chat-progress]').textContent='制作未完成';notice(e.message)}
  finally{applyingProposal=false;renderProposal();syncControls()}
 };
 q('[data-chat-cancel]').onclick=()=>q('[data-cancel-analysis]').click();
 q('#ip-ai-request').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();q('[data-ai-apply]').click()}
 };
 q('[data-new-chat]').onclick=async()=>{
  const captured=owner;
  if(analyzing||!isInteraction(captured)||captured!==studio.adapter.get())return;
  try{
   await studio.adapter.commit(()=>{delete captured._interactionDialogue},'新建交互对话');
   if(owner!==captured)return;
   proposal=null;q('#ip-ai-request').value='';q('[data-chat-progress]').textContent='';studio.sync(false);render();
  }catch(e){notice(e.message)}
 };


 function frameTime(behavior){
  const total=behavior.meshTrack.frames.length-1;
  const frame=Math.min(total,frameIndex);
  const delay=behavior.delay+(behavior.enter==='none'?0:behavior.duration);
  // The last key repeats the first to close the cycle.
  return delay+frame/total*(behavior.idlePeriod??3500);
 }
 function selectObject(id){
  if(analyzing||applyingProposal)return;
  q('[data-ai-scope]').checked=true;
  if(selectedId===id){syncControls();return}
  if(meshDrag)endMeshDrag(true);
  selectedId=id;
  meshVertex=-1;
  if(timelineOpen){
   if(!timelineBehavior())timelineOpen=false;
   renderPreview();
  }
  showSettings();
 }
 function selectedImage(behavior,svg){
  const layer=Array.from(svg.querySelectorAll('[data-id]')).find(el=>el.getAttribute('data-id')===behavior.targetIds[0]);
  return layer?.localName==='image'?layer:layer?.querySelector('image');
 }
 function showFrame(){
  const behavior=timelineBehavior();
  if(!timelineOpen||!behavior)return;
  const {bones,frames}=behavior.meshTrack;
  const bonePicker=q('[data-keyframe-bone]');
  bonePicker.closest('label').hidden=!bones;
  if(bones&&bonePicker.dataset.behavior!==behavior.id){
   bonePicker.dataset.behavior=behavior.id;
   bonePicker.replaceChildren(new Option('选择骨骼','-1'),...bones.map((bone,i)=>new Option(bone.label,i)));
  }
  const count=frames.length;
  frameIndex=Math.max(0,Math.min(count-1,frameIndex));
  const slider=q('[data-keyframe-slider]');
  slider.max=count-1;
  slider.value=frameIndex;
  q('[data-keyframe-object]').textContent=behavior.label+(behavior.meshTrack.vertices?' · 骨骼关键帧':'');
  const time=frameIndex/(count-1)*(behavior.idlePeriod??3500);
  q('[data-keyframe-position]').value=(frameIndex+1)+' / '+count+' 帧 · '+(time/1000).toFixed(2)+' 秒';
  q('[data-keyframe-prev]').disabled=frameIndex===0;
  q('[data-keyframe-next]').disabled=frameIndex===count-1;
  runtime?.seek(frameTime(behavior));
  drawMeshEditor(behavior.meshTrack);
 }
 function drawMeshEditor(track){
  const behavior=timelineBehavior(),svg=q('[data-stage]').querySelector('svg');
  if(!behavior||!svg)return;
  const image=selectedImage(behavior,svg),imageTransform=image?.getScreenCTM(),rootTransform=svg.getScreenCTM();
  if(!imageTransform||!rootTransform)return;
  const matrix=rootTransform.inverse().multiply(imageTransform);
  const create=tag=>document.createElementNS(svg.namespaceURI,tag);
  let wire=svg.querySelector('[data-mesh-wire]');
  if(wire?.dataset.meshWire!==behavior.id){
   wire?.remove();
   wire=create('g');
   wire.dataset.meshWire=behavior.id;
   wire.setAttribute('aria-hidden','true');
   wire.classList.add('ip-mesh-wire');
   wire.append(create('path'));
   if(track.vertices){
    const weights=create('path');
    weights.dataset.meshWeights='';
    weights.style.cssText='opacity:.95;stroke:#ffc576;stroke-width:2;stroke-linecap:round';
    wire.append(weights);
   }
   const pinCount=track.bones?.length??track.columns*track.rows;
   for(let index=0;index<pinCount;index++){
    const pin=create('circle');
    pin.dataset.meshPin=index;
    wire.append(pin);
   }
   svg.append(wire);
  }
  wire.setAttribute('transform','matrix('+[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f].join(' ')+')');
  const x=image.x.baseVal.value,y=image.y.baseVal.value;
  const width=image.width.baseVal.value,height=image.height.baseVal.value;
  const frame=track.frames[frameIndex],points=[],commands=[];
  const edge=(from,to)=>commands.push('M'+points[from].join(' ')+'L'+points[to].join(' '));
  let pins=points;
  if(track.vertices){
   const phase=frameIndex/(track.frames.length-1);
   const offsets=createMeshRigRuntime(track,width,height).offsets(phase,new Float32Array(track.vertices.length));
   for(let i=0;i<track.vertices.length;i+=2){
    points.push([x+track.vertices[i]*width+offsets[i],y+track.vertices[i+1]*height+offsets[i+1]]);
   }
   const drawn=new Set();
   for(let i=0;i<track.indices.length;i+=3){
    for(let side=0;side<3;side++){
     const a=track.indices[i+side],b=track.indices[i+(side+1)%3],key=Math.min(a,b)+':'+Math.max(a,b);
     if(!drawn.has(key)){drawn.add(key);edge(a,b)}
    }
   }
   pins=track.bones.map(({pivot},i)=>[x+pivot[0]*width+frame[i*3],y+pivot[1]*height+frame[i*3+1]]);
   const dots=[];
   if(meshVertex>=0)track.weights.forEach((weights,i)=>{
    const influence=weights.findIndex((bone,j)=>j%2===0&&bone===meshVertex);
    if(influence!==-1&&weights[influence+1]>.15)dots.push('M'+points[i].join(' ')+'h'+(weights[influence+1]*2));
   });
   wire.querySelector('[data-mesh-weights]').setAttribute('d',dots.join(''));
  }else{
   const c=track.columns,r=track.rows;
   for(let row=0;row<r;row++)for(let col=0;col<c;col++){
    const i=row*c+col;
    points.push([x+col*width/(c-1)+frame[i*2],y+row*height/(r-1)+frame[i*2+1]]);
   }
   for(let row=0;row<r;row++)for(let col=0;col<c;col++){
    const i=row*c+col;
    if(col<c-1)edge(i,i+1);
    if(row<r-1)edge(i,i+c);
    if(row<r-1&&col<c-1)edge(i+1,i+c);
   }
  }
  wire.firstElementChild.setAttribute('d',commands.join(''));
  const pinRadius=4/Math.max(.05,Math.hypot(imageTransform.a,imageTransform.b));
  for(const [index,pin] of Array.from(wire.querySelectorAll('[data-mesh-pin]')).entries()){
   pin.setAttribute('cx',pins[index][0]);pin.setAttribute('cy',pins[index][1]);pin.setAttribute('r',pinRadius);
   pin.classList.toggle('ip-selected-pin',index===meshVertex);
  }
  if(track.bones)q('[data-keyframe-bone]').value=String(meshVertex);
  q('[data-keyframe-point]').hidden=meshVertex<0;
  if(meshVertex<0)return;
  q('[data-keyframe-vertex]').textContent=track.bones?.[meshVertex].label??'网格点 '+(meshVertex+1);
  q('[data-mesh-angle]').hidden=!track.bones;
  for(const field of root.querySelectorAll('[data-mesh-axis]')){
   const axis=Number(field.dataset.meshAxis);
   if(pendingField?.el!==field)field.value=!track.bones&&axis===2?'':frame[meshVertex*(track.bones?3:2)+axis];
  }
 }
 function pointTrack(track,x,y){
  const frames=track.frames.slice(),last=frames.length-1;
  const frame=frames[frameIndex].slice();
  const index=meshVertex*(track.bones?3:2);
  const round=(value,limit)=>Math.round(Math.min(limit,Math.max(-limit,value))*10)/10;
  frame[index]=round(x,160);
  frame[index+1]=round(y,160);

  frames[frameIndex]=frame;
  if(frameIndex===0)frames[last]=frame;
  if(frameIndex===last)frames[0]=frame;
  return {...track,frames};
 }
 async function commitMeshTrack(behavior,meshTrack){
  const captured=owner;
  if(!captured||editingSettings||!timelineOpen||captured!==studio.adapter.get())return;
  editingSettings=true;
  try{
   const next=validatePlan({...plan,behaviors:plan.behaviors.map(b=>b.id===behavior.id?{...b,meshTrack}:b)},captured);
   await studio.adapter.commit(()=>{captured._interactionProject={...captured._interactionProject,...next}},'编辑网格关键帧');
   if(owner!==captured||studio.adapter.get()!==captured)return;
   plan=next;
   studio.sync(false);
   runtime?.updateTrack(behavior.id,meshTrack);
   showFrame();
   notice('关键帧已修改。点击“保存工程”后保留。');
  }catch(e){
   runtime?.updateTrack(behavior.id,behavior.meshTrack);
   showFrame();
   notice(e.message);
  }finally{editingSettings=false;syncControls()}
 }
 function endMeshDrag(cancel){
  const drag=meshDrag;
  if(!drag)return;
  meshDrag=null;
  const stage=q('[data-stage]');
  if(stage.hasPointerCapture(drag.pointer))stage.releasePointerCapture(drag.pointer);
  if(!cancel&&drag.draft){
   commitMeshTrack(drag.behavior,drag.draft);
  }else{
   runtime?.updateTrack(drag.behavior.id,drag.behavior.meshTrack);
   showFrame();
  }
 }
 function moveToFrame(index){
  if(editingSettings||!timelineOpen)return;
  if(meshDrag)endMeshDrag(true);
  frameIndex=index;
  showFrame();
 }
 q('[data-keyframes]').onclick=()=>{
  if(!timelineBehavior()||analyzing||stale)return;
  if(meshDrag)endMeshDrag(true);
  timelineOpen=!timelineOpen;
  running=paused=false;
  renderPreview();
  if(timelineOpen)q('[data-keyframe-slider]').focus({preventScroll:true});
  notice(timelineOpen?(timelineBehavior().meshTrack.bones?'拖时间轴选帧。选中骨骼可看它影响的网格点，拖骨骼调位移。':'拖时间轴选帧，然后调整画布上的网格点。'):'已退出关键帧编辑。');
 };
 q('[data-keyframe-bone]').onchange=e=>{
  const behavior=timelineBehavior();
  if(!timelineOpen||!behavior?.meshTrack.bones||editingSettings)return;
  if(meshDrag)endMeshDrag(true);
  meshVertex=Number(e.target.value);
  drawMeshEditor(behavior.meshTrack);
 };
 q('[data-keyframe-slider]').oninput=e=>moveToFrame(e.target.valueAsNumber);
 q('[data-keyframe-prev]').onclick=()=>moveToFrame(frameIndex-1);
 q('[data-keyframe-next]').onclick=()=>moveToFrame(frameIndex+1);
 const stageForMesh=q('[data-stage]');
 stageForMesh.addEventListener('pointerdown',e=>{
  const pin=e.target.closest('[data-mesh-pin]'),behavior=timelineBehavior();
  if(!pin||!timelineOpen||!behavior||editingSettings||meshDrag||e.button!==0)return;
  const svg=stageForMesh.querySelector('svg'),image=selectedImage(behavior,svg);
  const matrix=image?.getScreenCTM();
  if(!matrix)return;
  e.preventDefault();
  meshVertex=Number(pin.dataset.meshPin);
  const transform=matrix.inverse();
  const start=new DOMPoint(e.clientX,e.clientY).matrixTransform(transform);
  const original=behavior.meshTrack.frames[frameIndex],index=meshVertex*(behavior.meshTrack.bones?3:2);
  meshDrag={behavior,pointer:e.pointerId,start,transform,index,x:original[index],y:original[index+1],draft:null};
  stageForMesh.setPointerCapture(e.pointerId);
  drawMeshEditor(behavior.meshTrack);
 });
 stageForMesh.addEventListener('pointermove',e=>{
  const drag=meshDrag;
  if(!drag||drag.pointer!==e.pointerId)return;
  const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(drag.transform);
  const x=drag.x+point.x-drag.start.x,y=drag.y+point.y-drag.start.y;
  const next=pointTrack(drag.behavior.meshTrack,x,y);
  const update=next.frames[frameIndex][drag.index]!==drag.x||next.frames[frameIndex][drag.index+1]!==drag.y;
  drag.draft=update?next:null;
  runtime?.updateTrack(drag.behavior.id,next);
  drawMeshEditor(next);
 });
 stageForMesh.addEventListener('pointerup',e=>{if(meshDrag?.pointer===e.pointerId)endMeshDrag(false)});
 stageForMesh.addEventListener('pointercancel',e=>{if(meshDrag?.pointer===e.pointerId)endMeshDrag(true)});
 stageForMesh.addEventListener('lostpointercapture',e=>{if(meshDrag?.pointer===e.pointerId)endMeshDrag(true)});
 for(const field of root.querySelectorAll('[data-mesh-axis]'))bindEditableField(field,value=>{
  const behavior=timelineBehavior();
  if(!behavior||meshVertex<0||!timelineOpen)return;
  if(!Number.isFinite(value)){drawMeshEditor(behavior.meshTrack);return}
  const {meshTrack}=behavior,axis=Number(field.dataset.meshAxis);
  const frame=meshTrack.frames[frameIndex],index=meshVertex*(meshTrack.bones?3:2);
  if(axis===2&&!meshTrack.bones)return;
  const limit=axis===2?90:160;
  const offset=Math.max(-limit,Math.min(limit,value));
  if(frame[index+axis]===offset)return;
  const frames=meshTrack.frames.slice(),updated=frame.slice();
  updated[index+axis]=offset;
  frames[frameIndex]=updated;
  if(frameIndex===0)frames[frames.length-1]=updated;
  if(frameIndex===frames.length-1)frames[0]=updated;
  return commitMeshTrack(behavior,{...meshTrack,frames});
 });
 new ResizeObserver(()=>{
  const behavior=timelineBehavior();
  if(timelineOpen&&behavior)drawMeshEditor(meshDrag?.draft??behavior.meshTrack);
 }).observe(stageForMesh);

 const playbackInput=q('[data-playback-position]');
 playbackInput.onpointerdown=()=>{
  if(!running||paused||playbackInput.disabled)return;
  paused=true;
  runtime?.pause(true);
  syncControls();
 };
 playbackInput.oninput=()=>{
  if(timelineOpen||stale||playbackInput.disabled)return;
  const time=playbackInput.valueAsNumber;
  if(!Number.isFinite(time))return;
  if(!running){
   running=paused=true;
   renderPreview(time);
  }else{
   paused=true;
   runtime?.pause(true);
   runtime?.seek(time);
   paintPlayback(time);
   syncControls();
  }
 };
 function startPreview(){
  if(plan?.characterSelect)selectionAudio.unlock();
  if(meshDrag)endMeshDrag(true);
  const time=timelineOpen?frameTime(timelineBehavior()):playbackTime;
  running=true;
  paused=timelineOpen=false;
  renderPreview(time);
  notice(plan.characterSelect?'点头像换人，再点同一格确认 · 1 / 2 切换玩家。':plan.behaviors.some(b=>b.role!=='decoration'||b.action!=='none')?
   '运行中，点击画面体验交互。':'正在播放动效。');
 }
 function playbackAvailable(){return !analyzing&&!stale&&!!plan?.behaviors.length}
 function togglePlayback(){
  if(!playbackAvailable())return;
  if(!running){startPreview();return}
  paused=!paused;
  runtime?.pause(paused);
  syncControls();
 }
 q('[data-run]').onclick=()=>{
  if(!playbackAvailable())return;
  if(!running){startPreview();return}
  running=paused=false;
  renderPreview();
  notice('已停止。');
 };
 q('[data-pause]').onclick=togglePlayback;
 q('[data-replay]').onclick=()=>{if(plan?.characterSelect)selectionAudio.unlock();paused=false;renderPreview();notice('已从头重播当前页动效。')};
 window.addEventListener('keydown',event=>{
  if(root.hidden||!playbackAvailable()||event.defaultPrevented||event.isComposing||
   event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||
   (event.code!=='Space'&&event.key!==' '))return;
  const target=event.target;
  if(!(target instanceof Element)||
   target.closest('.ip-sound,textarea,select,input:not([type="range"]),[contenteditable]:not([contenteditable="false"])')||
   document.querySelector('dialog[open]')||q('.ip-feedback:not([hidden])'))return;
  const control=target.closest('button,a,[role="button"]');
  if(control&&!control.matches('[data-run],[data-pause],[data-replay],button[data-character-slot]'))return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if(!event.repeat)togglePlayback();
 },true);
 q('[data-motion]').checked=!matchMedia('(prefers-reduced-motion: reduce)').matches;q('[data-motion]').onchange=()=>renderPreview(playbackTime,runtime?.selectionSession());q('[data-reference]').onchange=()=>{const stage=q('[data-stage]');stage.querySelector('.ip-reference')?.remove();if(q('[data-reference]').checked&&owner){const ref=document.createElement('img');ref.className='ip-reference';ref.src=owner.comparisonSource||owner.source||owner.originalSource;ref.alt='原图半透明对照';stage.append(ref)}};
 async function commitField(field,value,label='修改交互设置'){
  const captured=owner;
  if(settingLocked(field)||applyingProposal||editingSettings||!plan||!captured||captured!==studio.adapter.get())return;
  editingSettings=true;
  try{
   const next=clone(plan),b=next.behaviors.find(b=>b.id===selectedId);
   if(!b)return;
   if(value===(b[field]??motionFields[field]?.[2]??''))return;
   b[field]=value;
   const checked=validatePlan(next,captured);
   await studio.adapter.commit(()=>{captured._interactionProject={...captured._interactionProject,...checked}},label);
   if(owner!==captured||studio.adapter.get()!==captured)return;
   plan=checked;
   studio.sync(false);
   if(liveFields.has(field)){runtime?.updateFeedback(b);showSettings()}
   else render();
   notice('交互设置已更新。点击“保存工程”后保留。');
  }catch(e){notice(e.message);showSettings()}
  finally{editingSettings=false;syncControls()}
 }
 for(const el of root.querySelectorAll('[data-field]')){
  if(el.matches('input,textarea'))bindEditableField(el,value=>commitField(el.dataset.field,value));
  else el.addEventListener('change',()=>commitField(el.dataset.field,el.value));
 }
 const initialStepValues={move:[0,24],scale:[1,1.12],rotate:[0,15],opacity:[0,1],blur:[4,0],brightness:[1,1.2],wipe:[0,1],shake:[0,6],bounce:[0,12],glow:[0,8]};
 q('[data-add-step]').onclick=()=>{
  const b=plan?.behaviors.find(item=>item.id===selectedId);
  if(!b||q('[data-add-step]').disabled)return;
  const steps=b.steps||[];
  stepIndex=steps.length;
  const [from,to]=initialStepValues.move;
  const last=steps.at(-1);
  const at=last?Math.min(60000,last.at+last.duration*last.repeat):0;
  const step={targetId:last?.targetId??b.targetIds[0],trigger:last?.trigger??'start',effect:'move',from,to,axis:'x',at,duration:400,easing:'ease-out',repeat:1};
  return commitField('steps',[...steps,step],'添加动作步骤');
 };
 q('[data-remove-step]').onclick=()=>{
  const b=plan?.behaviors.find(item=>item.id===selectedId);
  if(!b?.steps?.[stepIndex]||q('[data-step-editor]').disabled)return;
  return commitField('steps',b.steps.filter((_,index)=>index!==stepIndex),'删除动作步骤');
 };
 for(const el of root.querySelectorAll('[data-step-field]')){
  const edit=value=>{
   const b=plan?.behaviors.find(item=>item.id===selectedId),key=el.dataset.stepField;
   const previous=b?.steps?.[stepIndex];
   if(!previous||previous[key]===value||q('[data-step-editor]').disabled)return;
   const step={...previous,[key]:value};
   if(key==='effect'){
    [step.from,step.to]=initialStepValues[value];
    if(value==='bounce')step.axis='y';
   }
   return commitField('steps',b.steps.map((item,index)=>index===stepIndex?step:item),'修改动作步骤');
  };
  if(el.type==='number')bindEditableField(el,edit);
  else el.addEventListener('change',()=>edit(el.value));
 }
 q('[data-export]').onclick=()=>{if(!plan||stale)return;const blob=new Blob([exportHTML(owner,plan,svgFor(owner),{soundVolume:Number(audioVolume.value)/100,soundEnabled:audioEnabled})],{type:'text/html;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(owner.title||'UI')+'_交互预览.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notice('已导出独立网页，可直接打开运行；原工程未改变。')};
 new MutationObserver(async()=>{if(analyzing||editingSettings||restoringMode)return;const current=studio.adapter.get();if(root.hidden){let view;try{view=JSON.parse(sessionStorage.getItem('shijie.interaction.view')||'null')}catch{}if(current&&view?.projectId===current._projectId)enter().catch(e=>notice(e.message));return}if(owner!==current){if(!current||isInteraction(current))enter().catch(e=>notice(e.message));else leave();return}const saved=owner?._interactionProject;if(saved&&plan&&JSON.stringify(saved.behaviors)!==JSON.stringify(plan.behaviors)){try{plan=validatePlan(saved,owner);render()}catch(e){stale=true;running=false;renderPreview();notice(e.message)}}if(owner&&plan&&!stale){const captured=owner;const sig=await signature(captured);if(owner===captured&&sig!==currentSignature){stale=true;running=false;renderPreview();notice('图层内容已改变，请重新分析交互；现有方案保留。')}}}).observe(document.getElementById('document-title'),{subtree:true,childList:true});
 api.enter=enter;api.leave=leave;api.isOpen=()=>!root.hidden;api.notify=notice;api.isAnalyzing=()=>analyzing||applyingProposal||restoringMode;
 const params=new URLSearchParams(location.search),targetMode=params.get('workspace'),explicitProject=params.has('project');
 const requested=targetMode==='interaction'||params.get('interaction')==='1';
 if(bootInteraction&&location.hash!=='#workflow'){showInteractionWorkspace();notice('正在恢复交互工程…');syncControls()}
 Promise.resolve(studio.ready).then(async()=>{
  const current=studio.adapter.get();
  restoringMode=false;
  if(location.hash==='#workflow'){document.documentElement.classList.remove('interaction-restoring');return}
  if(targetMode==='image'&&isInteraction(current))await switchMode(false);
  else if(targetMode==='interaction'&&!explicitProject&&current&&!isInteraction(current))await switchMode(true);
  else if(requested||bootInteraction||isInteraction(current))await enter();
 }).catch(error=>{restoringMode=false;notice(error.message)}).finally(()=>{
  if(!targetMode)return;
  const url=new URL(location.href);url.searchParams.delete('workspace');
  history.replaceState(null,'',url.pathname+url.search+url.hash);
 });
})();
