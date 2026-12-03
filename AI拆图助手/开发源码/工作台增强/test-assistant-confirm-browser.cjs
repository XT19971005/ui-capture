const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const {chromium}=require(path.join(root,'依赖/构建工具/node_modules/playwright'));
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
 try{
 const p=await b.newPage({viewport:{width:1700,height:950}});
 await p.route('**/*',route=>route.request().method()==='POST'?route.abort():route.continue());
 await p.goto('http://127.0.0.1:19217/image-editor.html');
 await p.waitForFunction(()=>window.studio&&window.ShijieFreeAssistant);
 await p.evaluate(async()=>{
  await studio.ready;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=100;
  const src=canvas.toDataURL();
  const doc={format:'shijie-scene',version:2,_projectId:'qa-confirm-only',title:'测试奖励栏',width:100,height:100,source:src,nodes:[],edges:[]};
  window.plan=['ellipse','image'].map((layerType,index)=>({name:['进度圆点','蓝色缎带'][index],layerType,box:{x:index*20,y:0,width:20,height:20}}));
  StudioBase.library.put=async()=>({});
  studio.saveCheckpoint=async()=>({});
  await studio.adapter.load(doc);studio.select([],false,false);
  window.requests=[];window.submitted=[];
  ShijieSmartSplit.assistant=async body=>{requests.push(body);return {action:'split',layers:plan,instruction:'按已分析的标注提取素材',name:doc.title,reply:'已分析奖励栏。',reference:'original',targetIds:[]}};
  ShijieSmartSplit.assistantSplit=async body=>{submitted.push(body);throw Error('隔离检查，到提交边界结束')};
 });
 if(!await p.locator('#free-assistant').isVisible())await p.locator('#assistant-toggle').click();
 const button=p.locator('#assistant-confirm-generate');assert(!await button.isVisible());
 await p.getByRole('textbox',{name:'与AI助手自由对话'}).fill('分析标注1的蓝色缎带、金币堆、白色底板和四个圆点');
 await p.getByRole('button',{name:'发送',exact:true}).click();
 try{await button.waitFor({state:'visible',timeout:10000})}catch(e){console.log((await p.locator('#free-assistant').innerText()).slice(-1500));throw e}
 assert.equal(await button.innerText(),'确认生成');
 assert.equal(await p.evaluate(()=>submitted.length),0);
 assert(await button.evaluate(b=>b.nextElementSibling.matches('[role=separator]')&&b.getBoundingClientRect().bottom<=document.querySelector('.free-assistant-compose').getBoundingClientRect().top));
 await button.dblclick({delay:15});
 await p.waitForFunction(()=>submitted.length>0,null,{timeout:6000});
 assert.deepEqual(await p.evaluate(()=>[requests.length,submitted.length,submitted[0].stage,submitted[0].layers.length]),[1,1,'all',2]);
 console.log('PASS one analysis, zero early submissions, one mixed batch on confirmation');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
