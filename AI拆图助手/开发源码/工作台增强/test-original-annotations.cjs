const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function api(){const scope={window:{},structuredClone,crypto:require('node:crypto').webcrypto,TextEncoder};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'original-annotations.js'),'utf8'),scope);return scope.window.ShijieOriginalAnnotations}
test('pending annotation issues keep source binding through the real project codec',()=>{
 const a=api(),result={sourceHash:'a'.repeat(64),width:80,height:100,annotationIssues:[{index:12,name:'错误类型对象',reason:'自动标注图层类型无效',phase:'initial'}]},record=a.reviewIssueRecord(result);
 const scope={window:{},TextEncoder,TextDecoder};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'project-codec.js'),'utf8'),scope);
 const doc={width:80,height:100,nodes:[],_autoAnnotationIssues:record},codec=scope.window.ShijieProjectCodec,restored=codec.parse(codec.stringify(doc));
 assert.equal(JSON.stringify(restored._autoAnnotationIssues),JSON.stringify(record));assert.equal(record.items[0].index,12);assert.equal(record.sourceHash,'a'.repeat(64));
 assert.throws(()=>a.reviewIssueRecord({...result,annotationIssues:[{...result.annotationIssues[0],index:9999}]}));
});
test('source changes invalidate model references without mutating stored history',async()=>{const a=api(),doc={source:'old',width:80,height:100};doc._sourceAnnotations=a.addStroke(a.empty(doc,require('node:crypto').createHash('sha256').update('old').digest('hex')),'#ffdf24','勋章',[[1,1],[2,2]]);const before=structuredClone(doc._sourceAnnotations);assert.ok(await a.verifiedPayload(doc));doc.source='new';assert.equal(await a.verifiedPayload(doc),null);assert.equal(a.payload(doc),null);assert.equal(JSON.stringify(doc._sourceAnnotations),JSON.stringify(before))});
test('points map to original coordinates and clamp only at image boundary',()=>{const a=api();assert.deepEqual(JSON.parse(JSON.stringify(a.point({left:10,top:20,width:200,height:250},110,145,80,100))),[40,50]);assert.deepEqual(JSON.parse(JSON.stringify(a.point({left:10,top:20,width:200,height:250},-20,900,80,100))),[0,100])});
test('original panel defaults to upper right and a dragged position stays in bounds',()=>{const a=api(),box={left:100,top:80,right:1000,bottom:700},size={width:340,height:400};assert.deepEqual(JSON.parse(JSON.stringify(a.panelPosition(box,size,null))),{left:648,top:92});const placement=a.movePlacement(box,size,150,200);assert.deepEqual(JSON.parse(JSON.stringify(a.panelPosition(box,size,placement))),{left:150,top:200});const moved=a.panelPosition({left:0,top:0,right:300,bottom:300},size,placement);assert.ok(moved.left>=0&&moved.top>=0)});
test('adding a stroke and label changes metadata only, never source or nodes',()=>{const a=api(),source='original',doc={width:80,height:100,source,nodes:[{id:'raw',src:source}]},before=structuredClone(doc);const state=a.empty(doc,'a'.repeat(64));const next=a.addStroke(state,'#ffdf24','后方勋章',[[10,10],[40,80],[70,10]]);assert.equal(next.items[0].label,'后方勋章');assert.equal(next.items[0].strokes.length,1);assert.equal(state.items.length,0);assert.deepEqual(doc,before)});
test('different colors keep distinct objects and undo removes only the last stroke',()=>{const a=api(),state=a.empty({width:80,height:100},'a'.repeat(64));const one=a.addStroke(state,'#ffdf24','勋章',[[1,1],[2,2]]),two=a.addStroke(one,'#ff5c87','鱼',[[3,3],[4,4]]);assert.equal(two.items.length,2);assert.equal(a.undoStroke(two).items.length,1);assert.equal(a.undoStroke(two).items[0].label,'勋章')});
test('repeated points are bounded and invalid colors cannot become drawing commands',()=>{const a=api(),state=a.empty({width:80,height:100},'a'.repeat(64));assert.throws(()=>a.addStroke(state,'url(x)','x',[[1,1],[2,2]]));const stroke=Array.from({length:5000},(_,i)=>[i%80,i%100]);assert.ok(a.addStroke(state,'#ffdf24','x',stroke).items[0].strokes[0].length<=512)});

test('rectangle closes in source coordinates and freehand retains actual points',()=>{
 const a=api(),points=[[60,70],[10,20]];
 assert.equal(JSON.stringify(a.shapeStroke('rect',points)),JSON.stringify([[10,20],[60,20],[60,70],[10,70],[10,20]]));
 assert.equal(a.shapeStroke('pen',points),points);
});

test('extended and custom colors retain independent names without changing source data',()=>{const a=api();assert.ok(a.palette.length>=24);const s=a.addStroke(a.empty({width:80,height:100},'a'.repeat(64)),'#123abc','自选部件',[[1,2],[4,5]]);assert.equal(s.items[0].color,'#123abc');assert.throws(()=>a.addStroke(s,'url(x)','x',[[1,2],[4,5]]));assert.equal(JSON.stringify(a.transformStroke([[10,20],[40,60]],{x:10,y:20,width:30,height:40},{x:20,y:30,width:60,height:80},100,120)),JSON.stringify([[20,30],[80,110]]))});

test('recoloring an early stroke inserts it into the chronological target position',()=>{const a=api();let s=a.empty({width:100,height:100},'a'.repeat(64));s=a.addStroke(s,'#ffdf24','A',[[1,1],[2,2]]);s=a.addStroke(s,'#39d8ff','B',[[3,3],[4,4]]);s=a.addStroke(s,'#ffdf24','C',[[5,5],[6,6]]);const r=a.recolorStroke(s,{color:'#ffdf24',index:0},'#39d8ff');assert.equal(r.selected.index,0);assert.equal(JSON.stringify(r.state.items.find(i=>i.color==='#39d8ff').strokes[0]),JSON.stringify([[1,1],[2,2]]));const undone=a.undoStroke(a.undoStroke(r.state));assert.equal(JSON.stringify(undone.items[0].strokes[0]),JSON.stringify([[1,1],[2,2]]));delete s.order;const legacy=a.normalized(s);assert.equal(legacy.order.length,3);assert.equal(s.order,undefined)});

test('removal plan requires explicit remove marks and retains keep marks and clean source',()=>{const a=api(),d={width:80,height:100,source:'clean',nodes:[{id:'raw',type:'image',src:'clean',x:0,y:0,width:80,height:100}]};let state=a.empty(d,'a'.repeat(64));state=a.addStroke(state,'#ffdf24','左胳膊',[[10,10],[30,40],[10,50]],'remove');state=a.addStroke(state,'#39d8ff','右胳膊',[[40,10],[70,40],[40,50]],'keep');state.preserve='右手和袖口完整，补齐遮挡';d._sourceAnnotations=state;const plan=a.removalPlan(d,[]);assert.equal(plan.task,'remove');assert.equal(plan.region,null);assert.equal(plan.selection,null);assert.match(plan.prompt,/左胳膊/);assert.match(plan.prompt,/右手和袖口/);assert.equal(plan.annotations.items[0].purpose,'remove');assert.equal(plan.annotations.items[1].purpose,'keep');assert.equal(d.source,'clean');state.items[0].purpose='keep';assert.throws(()=>a.removalPlan(d,[]),/删除/)});

test('closed annotation contour becomes exact native-pixel selection without mutating marks',()=>{const a=api(),state=a.addStroke(a.empty({width:100,height:80},'hash'),'#ffdf24','手',a.shapeStroke('rect',[[10.2,12.3],[40.7,55.1]]));const before=JSON.stringify(state),s=a.exactSelection(state,'#ffdf24',null);assert.equal(s.type,'polygon');assert.deepEqual(Array.from(s.points[0]),[10,12]);assert.equal(JSON.stringify(state),before);const pen=a.addStroke(a.empty({width:100,height:80},'hash'),'#ffdf24','',[[1,1],[20,20],[30,2]]);assert.throws(()=>a.exactSelection(pen,'#ffdf24',null),/闭合/)});

test('stroke number badges share palette numbers, avoid overlap and stay in viewport without mutating marks',()=>{const a=api(),state=a.empty({width:100,height:100},'hash');state.items=[{color:'#ffdf24',strokes:[[[0,0],[10,10]],[[0,0],[20,20]]]},{color:'#123abc',strokes:[[[100,100],[90,90]]]}];const before=JSON.stringify(state),boxes=a.strokeBadges(state,{left:0,top:0,width:100,height:100},{left:0,top:0,right:110,bottom:110});assert.equal(boxes.length,3);assert.equal(boxes[0].text,'01');assert.equal(boxes[1].text,'01');assert.equal(boxes[2].text,'25');for(const b of boxes){assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=110&&b.y+b.height<=110);assert.ok(b.width>24);assert.equal(b.kind,'待分析');assert.equal(b.height,18)}assert.notEqual(boxes[0].x+','+boxes[0].y,boxes[1].x+','+boxes[1].y);assert.equal(JSON.stringify(state),before);const zoom=a.strokeBadges(state,{left:0,top:0,width:1000,height:1000},{left:0,top:0,right:1100,bottom:1100});assert.equal(zoom[0].width,boxes[0].width);assert.equal(zoom[0].height,18)});

test('badge draft and focus keep sidebar numbering and never enter pointer hit testing',()=>{const a=api(),state=a.empty({width:100,height:100},'hash');state.items=[{color:'#123abc',strokes:[[[20,20],[30,30]]]},{color:'#456def',strokes:[[[40,40],[50,50]]]}];const rect={left:0,top:0,width:100,height:100},view={left:0,top:0,right:100,bottom:100};const badges=a.strokeBadges(state,rect,view,'#456def',[[60,60],[70,70]],'#456def');assert.deepEqual(Array.from(badges,b=>b.text),['26','26']);assert.equal(a.strokeBadges(state,{left:1000,top:1000,width:100,height:100},view).length,0);const css=fs.readFileSync(path.join(__dirname,'original-annotations.css'),'utf8');assert.match(css,/#original-annotation-badges[^}]*pointer-events:none!important/);const code=fs.readFileSync(path.join(__dirname,'original-annotations.js'),'utf8');assert.match(code,/badgeLayer\.setAttribute\('aria-hidden','true'\)/);assert.doesNotMatch(code,/ctx\.fillText/)});

test('number stays visible when a stroke crosses viewport but neither endpoint is visible',()=>{const a=api(),state={width:100,height:100,items:[{color:'#ffdf24',strokes:[[[-50,50],[150,50]]]}]},before=structuredClone(state),rect={left:0,top:0,width:100,height:100},view={left:20,top:20,right:80,bottom:80};const badges=a.strokeBadges(state,rect,view);assert.equal(badges.length,1);assert.equal(badges[0].text,'01');assert.ok(badges[0].x>=23&&badges[0].x+24<=77);assert.deepEqual(state,before)});
test('offscreen contours do not show floating badges just because their bounds contain viewport',()=>{const a=api(),state={width:100,height:100,items:[{color:'#ffdf24',strokes:[[[-20,-20],[120,-20],[120,120],[-20,120],[-20,-20]]]}]};assert.equal(a.strokeBadges(state,{left:0,top:0,width:100,height:100},{left:20,top:20,right:80,bottom:80}).length,0)});


test('AI annotation merge preserves old marks and assigns independent unused numbered colors',()=>{const a=api(),s=a.addStroke(a.empty({width:100,height:80},'hash'),'#ffdf24','原笔迹',[[1,2],[3,4]]),before=JSON.stringify(s),r=a.mergeAutoAnnotations(s,[{name:'鱼',points:[[10,10],[40,10],[30,30]]},{name:'杯',points:[[50,20],[70,20],[60,40]]}]);assert.equal(r.added,2);assert.equal(JSON.stringify(r.state.items[0]),JSON.stringify(s.items[0]));assert.equal(r.state.items[1].label,'鱼');assert.equal(r.state.items[1].color,'#ff5c87');assert.notEqual(r.state.items[1].color,r.state.items[2].color);assert.equal(JSON.stringify(r.state.items[1].strokes[0][0]),JSON.stringify(r.state.items[1].strokes[0].at(-1)));assert.equal(JSON.stringify(s),before)});
test('AI annotation merge rejects degenerate and out of image contours and reports full capacity',()=>{const a=api(),s=a.empty({width:100,height:80},'hash');const r=a.mergeAutoAnnotations(s,[{name:'线',points:[[1,1],[2,2],[3,3]]},{name:'坏',points:[[0,0],[200,0],[10,30]]},{name:'坏',points:[[0,0],[NaN,0],[10,30]]}]);assert.equal(r.added,0);for(let i=0;i<128;i++)s.items.push({color:'#'+(0x100000+i).toString(16),label:'旧',strokes:[]});const full=a.mergeAutoAnnotations(s,[{name:'鱼',points:[[10,10],[30,10],[20,40]]}]);assert.equal(full.added,0);assert.equal(full.capacity,true);assert.equal(full.state.items.length,128)});
test('AI annotation binding rejects late cancelled edited or switched scope but permits unrelated layers',()=>{const a=api(),owner={_projectId:'p',width:100,height:80,source:'clean',nodes:[]},s=a.empty(owner,'hash'),b={owner,projectId:'p',source:'clean',sourceHash:'hash',layerId:null,signature:JSON.stringify(s),width:100,height:80,cancelled:false};const ctx={owner,state:s,source:'clean',sourceHash:'hash',layerId:null,open:true};assert.equal(a.autoBindingMatches(b,ctx),true);assert.equal(a.autoBindingMatches(b,{...ctx,owner:{...owner,nodes:[{id:'unrelated'}]}}),true);for(const c of [{...ctx,open:false},{...ctx,source:'other'},{...ctx,layerId:'other'},{...ctx,state:{...s,preserve:'改过'}},{...ctx,owner:{...owner,_projectId:'other'}}])assert.equal(a.autoBindingMatches(b,c),false);b.cancelled=true;assert.equal(a.autoBindingMatches(b,ctx),false)});
test('AI auto annotation request is analysis only and never uses image generation execution',()=>{const a=api(),body=a.autoAnnotationRequest('clean',a.empty({width:100,height:80},'hash'),{});assert.equal(body.annotationOnly,true);assert.equal(body.image,'clean');assert.equal(body.provider,'auto');assert.equal(body.model,'');assert.equal(body.scene.nodes.length,0);assert.equal(body.selectedIds.length,0);assert.equal(body.messages.length,1);assert.equal(body.messages[0].role,'user');const code=fs.readFileSync(path.join(__dirname,'original-annotations.js'),'utf8');assert.equal((code.match(/data-auto-annotate>自动标注/g)||[]).length,1);assert.match(code,/ShijieSmartSplit\.assistant\(autoAnnotationRequest/)});


test('AI merge enforces global stroke and point limits without dropping old objects',()=>{const a=api(),polygon={name:'对象',points:[[1,1],[20,1],[20,20],[1,20]]};for(const state of [{...a.empty({width:100,height:80},'hash'),items:[{color:'#ffdf24',label:'旧',strokes:Array.from({length:256},()=>[[1,1],[2,2]])}],order:Array(256).fill('#ffdf24')},{...a.empty({width:100,height:80},'hash'),items:[{color:'#ffdf24',label:'旧',strokes:[Array.from({length:12000},()=>[1,1])]}],order:['#ffdf24']}]){const before=JSON.stringify(state),r=a.mergeAutoAnnotations(state,[polygon]);assert.equal(r.added,0);assert.equal(r.capacity,true);assert.equal(JSON.stringify(state),before);assert.equal(JSON.stringify(r.state),before)}});
test('AI merge uses separate extra colors after palette exhaustion with stable 25+ numbering',()=>{const a=api(),state=a.empty({width:100,height:80},'hash');state.items=a.palette.map(([color])=>({color,label:'保留旧名字',strokes:[]}));const r=a.mergeAutoAnnotations(state,[{name:'新A',points:[[1,1],[10,1],[5,10]]},{name:'新B',points:[[20,20],[30,20],[25,30]]}]);assert.equal(r.added,2);assert.equal(a.colorNumber(r.state.items[24].color,r.state),25);assert.equal(a.colorNumber(r.state.items[25].color,r.state),26);assert.equal(new Set(r.state.items.map(i=>i.color)).size,26)});


async function annotationUI(){
 const elements=new Map(),created=[];
 class Element {
  constructor(){
   this.children=[];this.fields=new Map();this.attributes=new Map();
   this.style={setProperty(){}};this.classList={add(){},remove(){},toggle(){}};
   this.value='';this.width=100;this.height=80;this.hidden=false;this.dataset={};
  }
  set id(value){this._id=value;elements.set(value,this)}
  get id(){return this._id}
  append(...nodes){for(const node of nodes)this.insertBefore(node,null)}
  before(node){this.parentElement?.insertBefore(node,this)}
  after(...nodes){
   const parent=this.parentElement;
   if(!parent)return;
   const following=parent.children.slice(parent.children.indexOf(this)+1).find(node=>!nodes.includes(node));
   for(const node of nodes)parent.insertBefore(node,following);
  }
  insertBefore(node,anchor){
   if(node===anchor)return;
   node.remove();
   const index=anchor?this.children.indexOf(anchor):-1;
   this.children.splice(index<0?this.children.length:index,0,node);node.parentElement=this;
  }
  remove(){
   if(!this.parentElement)return;
   const siblings=this.parentElement.children;
   siblings.splice(siblings.indexOf(this),1);this.parentElement=null;
  }
  replaceChildren(...nodes){for(const node of [...this.children])node.remove();this.append(...nodes)}
  querySelector(selector){
   if(!this.fields.has(selector)){const node=new Element();this.append(node);this.fields.set(selector,node)}
   return this.fields.get(selector);
  }
  closest(){return this}
  setAttribute(name,value){this.attributes.set(name,String(value))}
  hasAttribute(name){return this.attributes.has(name)}
  getAttribute(name){return this.attributes.get(name)??null}
  addEventListener(){}
  getBoundingClientRect(){return {left:0,top:0,right:100,bottom:80,width:100,height:80}}
  getContext(){return new Proxy({},{get:()=>()=>{}})}
  click(){this.onclick?.()}
  dispatchEvent(){}
  focus(){}
 }
 const el=id=>{if(!elements.has(id)){const e=new Element();e.id=id}return elements.get(id)},body=new Element();
 const document={body,createElement(){const e=new Element();created.push(e);return e},getElementById:el,querySelector(s){if(s.includes('助手模型'))return null;return el(s)},addEventListener(){},activeElement:null};
 let current={_projectId:'p',source:'data:image/png;base64,clean',width:100,height:80,nodes:[]},commits=0,calls=0,resolve;const bodies=[];
 const smart={assistant(body){calls++;bodies.push(body);return new Promise(r=>resolve=r)},cancel(){throw Error('must never cancel another request')}};
 const studio={adapter:{kind:'image',get:()=>current,scale:()=>1,entries:()=>new Map(),commit:async(fn)=>{fn();commits++}},ids:new Set(),isBusy:()=>false,sync(){},overlay(){}};
 const window={studio,ShijieSmartSplit:smart,innerWidth:1200,innerHeight:900,addEventListener(){},dispatchEvent(){}};
 const scope={window,document,innerWidth:window.innerWidth,innerHeight:window.innerHeight,structuredClone,setInterval,clearInterval,crypto:require('node:crypto').webcrypto,TextEncoder,ShijieSmartSplit:smart,ResizeObserver:class{observe(){}},MutationObserver:class{observe(){}},Image:class{naturalWidth=100;naturalHeight=80;decode(){return Promise.resolve()}},Event:class{},requestAnimationFrame:()=>1,cancelAnimationFrame(){},updateButtons(){},status(){}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'original-annotations.js'),'utf8'),scope);await window.ShijieOriginalAnnotations.open();
 const panel=el('original-annotations'),q=s=>panel.querySelector(s),result=()=>({action:'discuss',sourceHash:require('node:crypto').createHash('sha256').update(current.source).digest('hex'),width:100,height:80,annotationObjects:[{name:'鱼',points:[[10,10],[40,10],[20,30]]}]});
 return {window,scope,q,element:el,bodies,result,resolve:value=>resolve(value),get current(){return current},set current(value){current=value},get calls(){return calls},get commits(){return commits}};
}
test('AI auto annotation UI submits once and commits one metadata history entry only',async()=>{const h=await annotationUI(),before=structuredClone(h.current),pending=h.q('[data-auto-annotate]').onclick();await h.q('[data-auto-annotate]').onclick();assert.equal(h.calls,1);assert.equal(h.bodies[0].image,before.source);assert.equal(h.bodies[0].annotationOnly,true);assert.equal(h.bodies[0].scene.nodes.length,0);h.resolve(h.result());await pending;assert.equal(h.commits,1);assert.equal(h.current._sourceAnnotations.items[0].label,'鱼');delete h.current._sourceAnnotations;assert.deepEqual(h.current,before)});
test('auto annotation keeps valid marks and pending object issues in the same undo transaction',async()=>{for(const empty of [false,true]){const h=await annotationUI(),src=h.current.source,pending=h.q('[data-auto-annotate]').onclick(),result=h.result();result.annotationIssues=[{index:12,name:'待补对象',reason:'自动标注图层类型无效',phase:'initial'}];if(empty)result.annotationObjects=[];h.resolve(result);await pending;assert.equal(h.commits,1);assert.equal(h.current.source,src);assert.equal(h.current._autoAnnotationIssues.items[0].name,'待补对象');assert.equal(h.current._sourceAnnotations.items.length,empty?0:1);assert.equal(h.calls,1)}});
test('late UI results cannot apply after stop close manual marks or switched image',async()=>{for(const action of ['stop','close','manual','typing','source']){const h=await annotationUI(),result=h.result(),pending=h.q('[data-auto-annotate]').onclick();if(action==='stop')h.q('[data-auto-stop]').onclick();if(action==='close')h.window.ShijieOriginalAnnotations.close();if(action==='manual'){h.q('[type=text]').value='手动名称';h.q('[type=text]').onchange();await Promise.resolve()}if(action==='typing'){h.q('[type=text]').value='正在输入';h.q('[type=text]').oninput()}if(action==='source'){h.current.source='new-source';h.scope.updateButtons()}const count=h.commits;h.resolve(result);await pending;assert.equal(h.commits,count,action);assert.equal(h.current._sourceAnnotations?.items.some(i=>i.label==='鱼')||false,false,action)}});
test('unrelated layer changes while analysis is pending retain a valid result',async()=>{const h=await annotationUI(),pending=h.q('[data-auto-annotate]').onclick(),result=h.result();h.current={...h.current,nodes:[{id:'new-unrelated',type:'image',src:'different'}]};h.scope.updateButtons();h.resolve(result);await pending;assert.equal(h.commits,1);assert.equal(h.current.nodes.length,1);assert.equal(h.current._sourceAnnotations.items[0].label,'鱼')});

test('AI marks retain loose outside-image outline only when expansion enabled',()=>{const a=api(),s=a.empty({width:100,height:80},'hash'),polygon={name:'完整车',points:[[-5,-8],[110,-8],[110,90],[-5,90]]},r=a.mergeAutoAnnotations(s,[polygon]);assert.equal(r.added,1);assert.deepEqual(Array.from(r.state.items[0].strokes[0][0]),[-5,-8]);assert.equal(a.mergeAutoAnnotations({...s,allowExpand:false},[polygon]).added,0);assert.equal(a.mergeAutoAnnotations(s,[{...polygon,points:[[-26,0],[110,0],[110,90]]}]).added,0);assert.equal(a.autoAnnotationRequest('clean',s,{}).annotationAllowExpand,true);assert.equal(a.autoAnnotationRequest('clean',{...s,allowExpand:false},{}).annotationAllowExpand,false)});

test('detailed UI inventory keeps 128 individually editable numbered objects',()=>{const a=api(),s=a.empty({width:100,height:80},'hash'),objects=Array.from({length:128},(_,i)=>({name:'控件'+i,points:[[1,1],[10,1],[10,10],[1,10]]})),r=a.mergeAutoAnnotations(s,objects);assert.equal(r.added,128);assert.equal(r.state.items.length,128);assert.equal(new Set(r.state.items.map(x=>x.color)).size,128);assert.equal(a.colorNumber(r.state.items[79].color,r.state),80);assert.equal(a.autoAnnotationRequest('clean',s,{}).annotationLimit,128);assert.equal(a.undoStroke(r.state).items.length,127);const scope={window:{},TextEncoder,TextDecoder};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'project-codec.js'),'utf8'),scope);const codec=scope.window.ShijieProjectCodec,doc={width:100,height:80,_sourceAnnotations:r.state},restored=codec.parse(codec.stringify(doc));assert.equal(restored._sourceAnnotations.items.length,128);assert.equal(restored._sourceAnnotations.items[127].label,'控件127');assert.equal(codec.restoreSnapshot(codec.snapshot(doc))._sourceAnnotations.items.length,128)});

test('top annotation action unlocks immediately after stopping an analysis',async()=>{for(const top of [true,false]){const h=await annotationUI(),button=h.element('auto-annotate-primary');const pending=top?button.onclick():h.q('[data-auto-annotate]').onclick();await Promise.resolve();assert.equal(h.calls,1);assert.equal(button.disabled,true);h.q('[data-auto-stop]').onclick();assert.equal(button.disabled,false);assert.equal(button.textContent,'自动标注');h.resolve(h.result());await pending;assert.equal(h.commits,0)}});

test('hover targets nearest actual line within screen pixels, never polygon interiors',()=>{const a=api(),s={width:300,height:200,items:[{color:'#ffdf24',strokes:[[[0,0],[100,0],[100,100],[0,100],[0,0]],[[150,0],[200,0]]]}, {color:'#ff5c87',strokes:[[[0,10],[100,10]]]}]};assert.equal(a.hoverStroke(s,[50,50],1,1),null);assert.deepEqual(JSON.parse(JSON.stringify(a.hoverStroke(s,[50,2],1,1))),{color:'#ffdf24',index:0});assert.deepEqual(JSON.parse(JSON.stringify(a.hoverStroke(s,[175,1],1,1))),{color:'#ffdf24',index:1});assert.deepEqual(JSON.parse(JSON.stringify(a.hoverStroke(s,[50,9],1,1))),{color:'#ff5c87',index:0});assert.equal(a.hoverStroke(s,[50,-4],2,2),null);assert.ok(a.hoverStroke(s,[50,-10],.5,.5));assert.equal(a.hoverStroke(s,[50,-20],1,.5),null)});
test('hover preview isolates one same-color instance and preserves numbering and metadata',()=>{const a=api(),s={items:[{color:'#aa1122',label:'同款',strokes:[[[1,1],[2,2]],[[4,4],[5,5]]]},{color:'#bb2233',label:'其它',strokes:[[[9,9],[10,10]]]}]},before=JSON.stringify(s),v=a.hoverState(s,{color:'#aa1122',index:1});assert.equal(v.items[0].strokes.length,1);assert.equal(v.items[0].strokes[0],s.items[0].strokes[1]);assert.equal(v.items[1].strokes.length,0);assert.equal(a.colorNumber('#aa1122',v),a.colorNumber('#aa1122',s));assert.equal(JSON.stringify(s),before);assert.equal(a.hoverState(s,null),s)});

 test('annotation view state restores only its matching project and stays independent',()=>{const a=api(),state={version:1,projectId:'p',open:true,color:'#ff5c87',mode:'lasso',sections:[true,false]};assert.equal(a.annotationUiState(state,'other'),null);const restored=a.annotationUiState(state,'p');assert.equal(restored.mode,'pen');assert.equal(a.annotationUiState({...state,mode:'ellipse'},'p').mode,'pen');assert.equal(a.annotationUiState({...state,mode:'rect'},'p').mode,'rect');restored.sections[0]=false;assert.equal(state.sections[0],true)});
 test('all preset annotation numbers have readable black or white text',()=>{const a=api(),luminance=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722};for(const [color] of a.palette){const x=luminance(color),y=luminance(a.colorInk(color));assert.ok((Math.max(x,y)+.05)/(Math.min(x,y)+.05)>=4.5,color)}});

 test('auto marking identifies its running state in the primary and inspector buttons',async()=>{const h=await annotationUI(),pending=h.q('[data-auto-annotate]').onclick();assert.equal(h.q('[data-auto-annotate]').textContent,'标记中…');assert.equal(h.element('original-annotations-toggle').textContent,'标记中…');h.q('[data-auto-stop]').onclick();h.resolve(h.result());await pending;assert.equal(h.element('original-annotations-toggle').textContent,'原画标注');assert.equal(h.q('[data-auto-annotate]').textContent,'自动标注')});

 test('annotation pan follows pointer distance without changing its starting geometry',()=>{const a=api(),start={x:500,y:460,left:279,top:125},before=JSON.stringify(start),p=a.panPosition(start,{x:600,y:410});assert.equal(p.left,179);assert.equal(p.top,175);assert.equal(JSON.stringify(start),before)});
 test('annotation weights are thin medium thick with a safe default',()=>{const a=api();assert.equal(a.strokeWeight('1'),1);assert.equal(a.strokeWeight('2'),2);assert.equal(a.strokeWeight('4'),4);assert.equal(a.strokeWeight('bad'),2);assert.equal(a.strokeWeight(-1),2)});

test('selecting a stroke without changing coordinates must not consume undo history',()=>{const a=api(),before={items:[{color:'#ffdf24',strokes:[[[1,2],[3,4]]]}]};assert.equal(a.gestureChanged(before,structuredClone(before)),false);const moved=structuredClone(before);moved.items[0].strokes[0][0][0]=2;assert.equal(a.gestureChanged(before,moved),true)});

test('annotation shortcuts route undo redo and explicit deletion consistently',()=>{const a=api();assert.equal(a.annotationShortcut({key:'Delete'}),'delete');assert.equal(a.annotationShortcut({key:'Backspace'}),'delete');assert.equal(a.annotationShortcut({key:'z',ctrlKey:true}),'undo');assert.equal(a.annotationShortcut({key:'Z',metaKey:true,shiftKey:true}),'redo');assert.equal(a.annotationShortcut({key:'y',ctrlKey:true}),'redo');assert.equal(a.annotationShortcut({key:'z'}),null);assert.equal(a.annotationShortcut({key:'Delete',altKey:true}),null)});

test('bound analysis displays identified annotation names and types without changing marks or claiming visual approval',()=>{const a=api(),state={sourceHash:'source',items:[{color:'#ffdf24',label:'',layerType:'auto',strokes:[[[1,1],[4,4]]]}]},before=structuredClone(state),doc={_annotationLayerPlan:{annotations:structuredClone(state),layers:[{name:'01 右侧垂臂与手',layerType:'image'}]}};const display=a.analyzedDisplay(doc,state);assert.equal(display.items[0].label,'右侧垂臂与手');assert.equal(display.items[0].layerType,'image');assert.equal(JSON.stringify(state),JSON.stringify(before));state.items[0].strokes=[[[2,2],[5,5]]];assert.equal(a.analyzedDisplay(doc,state).items[0].layerType,'auto');});

test('split explanations retain all 128 objects through project codec and track current scope',()=>{
 const a=api(),s=a.empty({width:80,height:100},'a'.repeat(64));s.items=Array.from({length:128},(_,i)=>({color:'#'+(i+256).toString(16).padStart(6,'0'),label:'对象'+i,layerType:'image',purpose:'keep',strokes:[[[1,1],[2,2]]],planNote:'拆分原因：可独立编辑\n保留整体：主体纹样\n另拆对象：文字\n待确认：遮挡'+i,reuseEvidence:'同款证据'+i}));
 const scope={window:{},TextEncoder,TextDecoder};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'project-codec.js'),'utf8'),scope);const c=scope.window.ShijieProjectCodec,d=c.parse(c.stringify({width:80,height:100,nodes:[{id:'n',type:'image',src:'other',_sourceAnnotations:s}],_sourceAnnotations:s}));
 const report=a.explanationReport(d._sourceAnnotations);assert.equal(report.length,128);assert.equal(report[127].planNote,s.items[127].planNote);assert.equal(report[127].reuseEvidence,'同款证据127');assert.equal(a.explanationReport({...s,items:s.items.slice(1)}).length,127);assert.match(a.explanationReport({items:[{color:'#ffdf24',strokes:[[[1,1],[2,2]]]}]})[0].planNote,/未记录/);
});

test('manual drawing appends 2 px strokes to saved contours and keeps their coordinates and widths',async()=>{
 const h=await annotationUI(),a=h.window.ShijieOriginalAnnotations,doc=h.current;
 const marks=a.empty(doc,h.result().sourceHash),ellipse=Array.from({length:64},(_,i)=>[50+20*Math.cos(i*Math.PI/32),40+12*Math.sin(i*Math.PI/32)]);
 ellipse.push(ellipse[0].slice());
 const lasso=[[5,8],[8,15],[14,8],[5,8]];
 marks.items=[{color:'#ffdf24',label:'旧对象',purpose:'keep',strokes:[ellipse,lasso],strokeWidths:[7,4]}];
 marks.order=['#ffdf24','#ffdf24'];doc._sourceAnnotations=structuredClone(marks);h.scope.updateButtons();
 assert.deepEqual(Array.from(h.q('.original-mark-tools').children,b=>b.dataset.tool),['select','pen','rect']);
 h.q('.original-mark-tools').children.find(b=>b.dataset.tool==='pen').onclick();
 const canvas=h.element('original-annotation-overlay');canvas.setPointerCapture=()=>{};
 const pointer=(x,y)=>({button:0,clientX:x,clientY:y,pointerId:1,preventDefault(){},stopPropagation(){}});
 canvas.onpointerdown(pointer(30,20));canvas.onpointermove(pointer(40,30));canvas.onpointerup(pointer(40,30));await Promise.resolve();
 const codecScope={window:{},TextEncoder,TextDecoder};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'project-codec.js'),'utf8'),codecScope);
 const codec=codecScope.window.ShijieProjectCodec,item=codec.parse(codec.stringify(doc))._sourceAnnotations.items[0];
 assert.deepEqual(JSON.parse(JSON.stringify(item.strokes.slice(0,2))),[ellipse,lasso]);assert.deepEqual(Array.from(item.strokeWidths),[7,4,2]);
 const moved=a.transformStroke(item.strokes[1],a.strokeBounds(lasso),{x:10,y:13,width:9,height:7},100,80);
 assert.deepEqual(JSON.parse(JSON.stringify(moved)),lasso.map(([x,y])=>[x+5,y+5]));
});
