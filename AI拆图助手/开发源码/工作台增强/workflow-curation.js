const localEdits = new Map([
 ['改颜色',''],['换材质',''],['去元素','移除选区中的物体，按周围纹理补齐背景。']
]);
const wholeEdits = ['换背景','扩画面','去AI生图噪点','精致手绘','二次元','立体质感','童话绘本','复古胶片','游戏原画','自然日光','暖色夕阳','清冷月光'];
const retired = new Set(['文本消除器 V2','文本消除器','文本翻译器','光源修改器','UI氛围重塑','直出透明背景图','噪点去除器','手部修复','手修复','角色拆分PSD','全能拆分PSD','雪碧图拆分','一键生成四向行走换角动画','乱码修复器']);
export function hiddenTemplate(name){
 return retired.has(name)||/精确像素图/.test(name)||localEdits.has(name)||wholeEdits.includes(name)
}
export function exampleGroup(item){
 if(item.refs)return '';
 if(item.site==='Meowa'){
  if(item.tags.includes('动画与特效')||/帧动画|攻击帧/.test(item.name))return '动作与特效帧图';
  if(item.tags.includes('场景与地图'))return /六角|六边形/.test(item.name)?'六边形地图案例':/等距/.test(item.name)?'等距地图案例':'地图与地形案例';
  if(item.tags.includes('游戏界面'))return '游戏界面生成';
  if(item.tags.includes('像素美术'))return '像素素材案例';
  return '概念美术案例'
 }
 if(item.site==='魔触'){
  if(item.tags.includes('游戏界面'))return '游戏界面生成';
  if(item.tags.includes('动画与特效'))return '动作与特效帧图';
  return (item.tags[0]||'游戏素材')+'案例'
 }
 return ''
}
export function groupExamples(items){
 const groups=new Map(),result=[];
 for(const item of items){
  const name=exampleGroup(item);
  if(!name){result.push(item);continue}
  if(!groups.has(name)){
   const group={...item,name,cases:[],tags:[]};groups.set(name,group);result.push(group)
  }
  const group=groups.get(name);group.cases.push(item);
  group.tags=[...new Set([...group.tags,...item.tags])]
 }
 return result
}
export async function openEditor({host,node,catalog,generate,apply}){
 const picture=new Image();picture.src=node.src;await picture.decode();
 const width=picture.naturalWidth,height=picture.naturalHeight;
 host.querySelector('.quick-editor')?.remove();
 const panel=document.createElement('section');panel.className='quick-editor';panel.setAttribute('aria-label','图片编辑');host.append(panel);
 function add(tag,text,parent=panel){const e=document.createElement(tag);e.textContent=text;parent.append(e);return e}
 function btn(parent,label,fn){const b=add('button',label,parent);b.onclick=fn;return b}
 const head=add('header','');add('strong','图片编辑',head);btn(head,'关闭',()=>panel.remove());
 const sections=add('div','');sections.className='edit-modes';
 const modes=add('div','');modes.className='edit-modes';
 const stage=add('div','');stage.className='edit-stage';stage.append(picture);picture.draggable=false;
 const mark=add('i','',stage);mark.hidden=true;
 const prompt=add('textarea','');prompt.ariaLabel='编辑要求';
 const note=add('small','');const actions=add('div','');
 let mode,region,start,revision=0,working=false,preview=null;
 const submit=btn(actions,'生成预览',async()=>{
  if(working)return;
  const ticket=revision;working=true;submit.disabled=true;commit.hidden=true;preview=null;
  try{
   const candidate=await generate({mode,prompt:prompt.value.trim(),region,width,height});
   if(!panel.isConnected||revision!==ticket)return;
   preview=candidate;picture.src=candidate;mark.hidden=true;commit.hidden=false;note.textContent='预览结果'
  }catch(error){if(panel.isConnected&&ticket===revision)note.textContent=error.message}
  finally{working=false;ready()}
 });
 const commit=btn(actions,'添加为新图片',()=>{if(preview){apply(preview,mode);panel.remove()}});commit.hidden=true;
 function ready(){submit.disabled=working||!prompt.value.trim()||(localEdits.has(mode)&&!region)}
 function reset(){revision++;preview=null;commit.hidden=true;picture.src=node.src;mark.hidden=!region;ready()}
 function choose(name){
  mode=name;region=null;start=null;
  for(const b of modes.children)b.setAttribute('aria-pressed',String(b.textContent===mode));
  prompt.value=localEdits.has(mode)?localEdits.get(mode):(mode==='扩画面'?'向四周延展画面，自然补全新增边缘。':mode==='换背景'?'':catalog.find(t=>t.name===mode)?.prompt||'');
  prompt.placeholder=mode==='改颜色'?'想改成什么颜色？':mode==='换材质'?'想换成什么材质？':'描述目标背景或补充要求';
  note.textContent=localEdits.has(mode)?'在图片上拖出要修改的范围。':'编辑整张图片。';reset()
 }
 const choices={'局部修图':[...localEdits.keys()],'整图精修':wholeEdits.slice(0,3),'风格光照':wholeEdits.slice(3)};
 function section(label){
  for(const b of sections.children)b.setAttribute('aria-pressed',String(b.textContent===label));
  modes.replaceChildren();for(const name of choices[label])btn(modes,name,()=>choose(name));choose(choices[label][0])
 }
 for(const label of Object.keys(choices))btn(sections,label,()=>section(label));
 prompt.oninput=reset;
 stage.onpointerdown=e=>{
  if(!localEdits.has(mode)||e.button!==0)return;
  region=null;reset();start={x:e.clientX,y:e.clientY};stage.setPointerCapture(e.pointerId);e.preventDefault()
 };
 function track(e){
  if(!start)return;
  region=ShijieImageReplacement.rectFromPoints(start,{x:e.clientX,y:e.clientY},picture.getBoundingClientRect(),width,height);
  mark.hidden=!region;if(region)Object.assign(mark.style,{left:100*region.x/width+'%',top:100*region.y/height+'%',width:100*region.width/width+'%',height:100*region.height/height+'%'});ready()
 }
 stage.onpointermove=track;stage.onpointerup=e=>{track(e);start=null};stage.onpointercancel=()=>{start=null;region=null;reset()};
 section('局部修图')
}

const additionalCategories = new Map([
 ['角色部件拆分',['图片编辑','动画与特效']],
 ['角色八方向站姿',['角色','动画与特效']],
 ['角色动作姿势集',['角色','动画与特效']],
 ['角色特效设计',['角色','动画与特效']],
 ['角色技能图标组',['角色','图标与道具']],
 ['界面元素拆分',['游戏界面','图片编辑','导出']],
 ['场景元素拆分',['场景与地图','图片编辑']],
 ['游戏标志设计',['图标与道具','市场宣传']],
 ['游戏宣传海报',['市场宣传']],
 ['运营海报设计',['市场宣传']],
 ['游戏官网首页设计稿',['游戏界面','市场宣传']]
]);
export function extraTemplateCategories(title){
 return additionalCategories.get(title)||[]
}
