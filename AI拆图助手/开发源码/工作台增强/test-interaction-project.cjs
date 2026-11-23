const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
function api(){const c={window:{},structuredClone};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'interaction-project.js'),'utf8'),c);return c.window.ShijieInteraction;}
const doc={width:640,height:304,nodes:[{id:'plate',name:'愿望单按钮底板',type:'rect',x:180,y:150,width:130,height:45},{id:'text',name:'STEAM愿望单',type:'text',text:'STEAM愿望单',x:200,y:160,width:90,height:22},{id:'hidden',type:'image',visible:false}]};
const behavior={id:'steam',label:'Steam愿望单',role:'button',targetIds:['plate','text'],enter:'rise',idle:'pulse',hover:'lift',press:'scale',action:'feedback',message:'Steam愿望单页面点击反馈',duration:600,delay:100};
test('interaction plans bind visible real layers and preserve editable scene content',()=>{const a=api(),before=JSON.stringify(doc),p=a.validatePlan({version:1,summary:'预约页',behaviors:[behavior]},doc);assert.equal(p.behaviors.length,1);assert.equal(JSON.stringify(doc),before);assert.deepEqual(JSON.parse(JSON.stringify(a.bounds(doc,p.behaviors[0]))),{x:180,y:150,width:130,height:45});});
test('AI cannot inject script, unknown layer targets, duplicate ownership or unsafe actions',()=>{const a=api();for(const b of [{...behavior,action:'javascript'},{...behavior,targetIds:['missing']},{...behavior,targetIds:['hidden']},{...behavior,duration:Infinity},{...behavior,delay:-1}])assert.throws(()=>a.validatePlan({version:1,summary:'',behaviors:[b]},doc));assert.throws(()=>a.validatePlan({version:1,summary:'',behaviors:[behavior,{...behavior,id:'duplicate'}]},doc));});
test('scene binding detects text, image, geometry and visibility changes but not chat metadata',()=>{const a=api(),before=a.sceneKey(doc);assert.equal(before,a.sceneKey({...doc,_assistantChat:{messages:['new']}}));for(const change of [{text:'new'},{x:3},{visible:false},{src:'new-pixels'}]){const next=structuredClone(doc);Object.assign(next.nodes[0],change);assert.notEqual(before,a.sceneKey(next));}});
test('runtime export is standalone, uses existing layers and never embeds arbitrary AI code',()=>{const a=api(),p=a.validatePlan({version:1,summary:'<script>unsafe</script>',behaviors:[{...behavior,message:'</script><script>alert(1)</script>'}]},doc),out=a.exportHTML(doc,p,'<svg viewBox="0 0 640 304"></svg>');assert.match(out,/<!doctype html>/i);assert(!out.includes('<script>alert(1)</script>'));assert(!out.includes('https://'));assert.match(out,/Steam/);});
test('rendering preserves valid group references while hiding archived and invisible content',()=>{const a=api(),d={...doc,groups:[{id:'g',children:['plate','hidden']}],edges:[]},next=a.renderScene(d);assert.deepEqual(JSON.parse(JSON.stringify(next.groups)),d.groups);assert.equal(next.nodes.length,d.nodes.length);assert.equal(next.nodes.find(n=>n.id==='hidden').visible,false);assert.equal(d.nodes.find(n=>n.id==='hidden').visible,false);});
test('character sway accepts normalized pivots and rejects invalid motion parameters',()=>{
 const a=api(), b={...behavior,idle:'sway',pivotX:0,pivotY:0.25,swayDegrees:4,idlePeriod:3200};
 const make=motion=>a.validatePlan({version:1,summary:'',behaviors:[motion]},doc);
 assert.equal(make(b).behaviors[0].pivotX,0);
 for(const change of [{pivotX:-0.1},{pivotY:2},{swayDegrees:31},{idlePeriod:0}]) assert.throws(()=>make({...b,...change}));
});
test('layout changes only specified unlocked layers and preserves their original data',()=>{
 const a=api(), next=a.applyLayout(doc,[{id:'plate',x:220,y:150,width:130,height:45}]);
 assert.equal(next[0].x,220);assert.equal(doc.nodes[0].x,180);assert.equal(next[1],doc.nodes[1]);
 const move={id:'plate',x:220,y:150,width:130,height:45};
 assert.throws(()=>a.applyLayout({...doc,nodes:[{...doc.nodes[0],locked:true}]},[move]));
 assert.throws(()=>a.applyLayout(doc,[move,move]));
});
