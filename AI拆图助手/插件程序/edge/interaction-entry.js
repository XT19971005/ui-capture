/* Pick the interaction workspace before the image editor can paint. */
(()=>{
 const params=new URLSearchParams(location.search),mode=params.get('workspace');
 let restoring=mode==='interaction'||params.get('interaction')==='1';
 if(!mode&&!restoring&&performance.getEntriesByType('navigation')[0]?.type==='reload'){
  try{restoring=sessionStorage.getItem('shijie.interaction.view')!==null}catch{}
 }
 if(restoring){document.documentElement.classList.add('interaction-restoring');document.title='AI拆图助手 · 交互制作'}
})();
