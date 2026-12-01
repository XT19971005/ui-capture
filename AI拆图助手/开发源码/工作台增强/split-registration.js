/* Placement preview reuses generated pixels; no image generation or cropping. */
(()=>{'use strict';
 const clone=v=>structuredClone(v);
 function placement(target,alpha,image){const scale=Math.min(target.width/alpha.width,target.height/alpha.height);if(!Number.isFinite(scale)||scale<=0)throw Error('素材范围无效');return {x:target.x+(target.width-alpha.width*scale)/2-alpha.x*scale,y:target.y+(target.height-alpha.height*scale)/2-alpha.y*scale,width:image.width*scale,height:image.height*scale}}
 function retainOriginal(doc){if(!doc?.source)return;const old=doc.nodes.find(n=>n.provenance==='source-reference'&&!n.versionArchived);if(old){old.locked=true;doc.nodes=doc.nodes.filter(n=>n!==old);doc.nodes.unshift(old);return}doc.nodes.unshift({id:'source-reference-'+crypto.randomUUID(),name:'原图 · 对照（锁定）',type:'image',src:doc.comparisonSource||doc.source,x:0,y:0,width:doc.width,height:doc.height,locked:true,hidden:true,visible:false,provenance:'source-reference',review:false})}
 async function bounds(src){const im=new Image();im.src=src;await im.decode();const canvas=document.createElement('canvas');canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0);const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;let l=canvas.width,t=canvas.height,r=-1,b=-1;for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(data[(y*canvas.width+x)*4+3]>=16){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}if(r<l)throw Error('素材为空');return {x:l,y:t,width:r-l+1,height:b-t+1,imageWidth:canvas.width,imageHeight:canvas.height}}
 function selectedTarget(doc,ids){if(ids.length!==1)throw Error('请先选中一张要校对的图片');const node=doc.nodes.find(n=>n.id===ids[0]);if(!node||node.type!=='image'||!node.src||node.pendingGeneration||node.locked||node.versionArchived||node.provenance==='source-reference')throw Error('请选择未锁定的素材图片');let id=node.id;const seen=new Set();while(id){if(seen.has(id))throw Error('分组结构无效');seen.add(id);const parent=(doc.groups||[]).find(g=>(g.children||[]).includes(id));if(parent?.locked)throw Error('当前图片所在分组已锁定');id=parent?.id}return node}
 function calibrationSelection(doc,ids,mark){
  if(!mark||mark.projectId!==doc._projectId)return ids;
  const selected=ids.length===1&&doc.nodes.find(n=>n.id===ids[0]);
  if(selected?.type==='image'&&!selected.locked&&!selected.versionArchived&&!selected.pendingGeneration&&selected.provenance!=='source-reference'&&(selected._generationTask||selected._generationPlanToken||selected.sourceAssetId||selected._objectLocation))return ids;
  const matches=doc.nodes.filter(n=>n.type==='image'&&n.src&&!n.locked&&!n.versionArchived&&!n.pendingGeneration&&n.provenance!=='source-reference'&&(n._generationScope||'$original')===(mark.targetId||'$original')&&numberOf(n)===mark.number);
  if(ids.length===1&&matches.some(n=>n.id===ids[0]))return ids;
  if(matches.length===1)return [matches[0].id];
  throw Error(matches.length?'此编号有多张素材，请在图层列表选中要校对的那一张。':'当前标注还没有对应素材，请先生成后再校对大小。');
 }
 function numberOf(node){return node.annotationNumber||Number(String(node.name||'').match(/^\s*0*(\d+)[\s·、._]/)?.[1])}
 function recognizedObject(doc,node){
  const assets=doc.recognition?.resumePlan?.assets,ids=node.sourceEntityParts?.length?node.sourceEntityParts:[node.sourceAssetId];
  if(!Array.isArray(assets)||!ids.length||ids.some(id=>!id))return null;
  const parts=[];
  for(const id of new Set(ids)){
   const found=assets.filter(asset=>asset.id===id);
   if(found.length!==1)return null;
   const b=found[0].box,rect=Array.isArray(b)?b:[b?.left,b?.top,b?.right,b?.bottom];
   if(rect.length!==4||!rect.every(Number.isFinite)||rect[2]<=rect[0]||rect[3]<=rect[1])return null;
   parts.push(rect);
  }
  const x=Math.min(...parts.map(b=>b[0])),y=Math.min(...parts.map(b=>b[1]));
  return {name:node.name,assetKind:node.assetKind,extractionBrief:node.extractionBrief,box:{x,y,width:Math.max(...parts.map(b=>b[2]))-x,height:Math.max(...parts.map(b=>b[3]))-y}};
 }
 function calibrationScene(doc,node,marks=null){
  const next=clone(doc),all=[doc._generationStages,...Object.values(doc._generationStagesByType||{}),...Object.values(doc._markedGenerationStages||{}),...Object.values(doc._annotationScopeCaches||{}).flatMap(c=>[c?.stage,...Object.values(c?.stages||{})]),...(doc._assistantTaskHistory||[])].filter(Boolean),schedule=node._generationTask&&all.find(v=>v.id===node._generationTask&&v.plan?.layers?.[node._generationPlanIndex]);
  let target=null;
  if(schedule){target=clone(schedule.plan.layers[node._generationPlanIndex]);next._generationStages=clone(schedule)}
  else{
   delete next._generationStages;
   const palette=window.ShijieOriginalAnnotations?.palette?.map(p=>p[0])||'#ffdf24 #ff5c87 #39d8ff #a78bfa #ff9838 #6bf08c #ff4545 #ff80c0 #d060ff #705cff #4080ff #00a6b8 #00c882 #8ac926 #c5e84c #ffa800 #dc793d #a86d53 #e8b6a5 #ffffff #b8c0cc #687789 #343a46 #111111'.split(' '),customs=(marks?.items||[]).filter(i=>!palette.includes(i.color));
   const original=!node._generationScope||node._generationScope==='$original',registered=doc.recognition?.requestedLayers||[];
   const exact=registered.filter(layer=>layer.id===node.id||layer.id&&layer.id===node.sourceAssetId&&!doc.nodes.some(n=>n.id!==node.id&&!n.versionArchived&&n.sourceAssetId===layer.id));
   const markNumber=numberOf(node),candidates=original&&markNumber?(marks?.items||[]).filter(i=>i.purpose!=='remove'&&i.strokes?.length&&(palette.includes(i.color)?palette.indexOf(i.color)+1:25+customs.indexOf(i))===markNumber):[];
   const index=node._generationPlanIndex,receipt=node._objectLocation,plan=doc._annotationLayerPlan,recognized=original&&recognizedObject(doc,node);
   const sameName=original&&doc.nodes.filter(n=>n.name===node.name&&!n.versionArchived).length===1;
   const bound=original&&node._generationPlanToken&&node._generationPlanToken===doc._generationStage?.token&&registered[index]?.name===node.name;
   if(receipt?.sourceHash&&receipt.box){
    target={box:clone(receipt.box),assetKind:node.assetKind};
    next._generationStages={scope:{sourceHash:receipt.sourceHash,width:receipt.width,height:receipt.height,targetId:original?null:node._generationScope}};
   }else if(original&&exact.length===1&&exact[0].box)target=clone(exact[0]);
   else if(bound){
    target=clone(registered[index]);
    if(!doc.recognition?.sourceFrame&&doc.originalSource&&doc.originalSource!==doc.comparisonSource&&node.generationRecord?.sourceOriginalSHA256)
     next._generationStages={scope:{sourcePngHash:node.generationRecord.sourceOriginalSHA256}};
   }else if(sameName&&!plan?.targetId&&plan?.layers?.[index]?.name===node.name&&plan.layers.filter(l=>l.name===node.name).length===1&&plan.annotations?.sourceHash){
    target=clone(plan.layers[index]);next._generationStages={scope:{sourceHash:plan.annotations.sourceHash,width:plan.annotations.width,height:plan.annotations.height}};
   }else if(recognized)target=recognized;
   else if(sameName&&registered.filter(l=>!l.id&&l.name===node.name&&l.box).length===1)target=clone(registered.find(l=>!l.id&&l.name===node.name&&l.box));
   else if(candidates.length===1){const points=candidates[0].strokes.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);target={name:node.name,assetKind:node.assetKind||'complete-asset',box:{x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)}};delete next.recognition?.sourceFrame;}
   else if(original&&node.generationRecord?.actualImageGeneration&&(doc.comparisonSource||doc.source)){
    target={assetKind:node.assetKind,name:node.name,searchOnly:true,box:{x:0,y:0,width:doc.width,height:doc.height}};
    delete next.recognition?.sourceFrame;
   }else if(node._generationTask)throw Error('这张素材的原轮次参考已缺失，无法确认它在原图中的独立位置和尺寸。');
  }
  if(target){next.recognition={...next.recognition,requestedLayers:[{...target,id:node.id,name:node.name}]};next.nodes.find(n=>n.id===node.id).sourceAssetId=node.id;}
  return next;
 }
 async function prepare(doc,ids,calibrate=window.ShijieSmartSplit.calibrateImage){const node=selectedTarget(doc,ids),next=clone(doc),marks=window.ShijieOriginalAnnotations?.verifiedPayload?await window.ShijieOriginalAnnotations.verifiedPayload(doc,[]):null,reference=calibrationScene(doc,node,marks),result=await calibrate(reference,node.id);if(result?.targetId!==node.id||!['aligned','estimated'].includes(result?.registration?.status))throw Error('未取得可靠对位结果，图片保持不变');if(result.registration.status==='estimated')throw Error('未能可靠校对，图片未修改：'+(result.registration.detail||result.registration.reason||'当前仅能估算，无法确认对应部位'));const b=result.placement;if(!b||!['x','y','width','height'].every(k=>Number.isFinite(b[k]))||b.width<=0||b.height<=0)throw Error('对位结果无效');const item=next.nodes.find(n=>n.id===node.id);if(Math.abs(b.width/b.height-node.width/node.height)>1e-4)throw Error('对位改变了图片比例，未应用');const changed=['x','y','width','height'].some(k=>Math.abs((node[k]||0)-b[k])>.05);Object.assign(item,b,{registration:result.registration,positionReviewRequired:result.registration.status!=='aligned'});if(result.registration.status==='aligned')item.reviewIssue=(item.reviewIssue||'').split('；').filter(t=>t&&!/自动校对大小未通过|自动对位未通过|保留原落位|临时登记|大小位置已按原对象范围|大小仍待对照/.test(t)).join('；');return {candidate:next,count:1,targetId:node.id,changed,oldBox:{x:node.x,y:node.y,width:node.width,height:node.height},newBox:b}}
 window.ShijieSplitRegistration={calibrationSelection,calibrationScene,placement,retainOriginal,prepare,selectedTarget};
 if(typeof document==='undefined'||window.studio?.adapter.kind!=='image')return;
 const host=document.querySelector('.document-actions'),button=document.getElementById('repair-order');
 if(host&&button){host.append(button);button.hidden=false;window.ShijieLayerOrder?.sync()}
})();
