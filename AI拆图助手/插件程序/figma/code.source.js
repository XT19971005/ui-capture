figma.showUI(__html__,{width:380,height:460});
let busy=false;
figma.ui.onmessage=async message=>{
  if(message.type!=='import'||busy)return;busy=true;let root;
  try{
    const data=JSON.parse(JSON.stringify(message.data));
    if(!['gugu-page-to-figma','shijie-ui-capture'].includes(data?.format)||data.version!==1||!data.root)throw Error('文件格式不正确');
    if(!Number.isFinite(data.width)||!Number.isFinite(data.height)||data.width<=0||data.height<=0||data.width>30000||data.height>30000)throw Error('画布尺寸无效');
    let validated=0;
    function validate(item,depth){if(!item||depth>100||++validated>6000)throw Error('图层数量或嵌套深度超限');if(!['box','image','text','svg','group'].includes(item.type))throw Error('未知图层类型');if(item.type!=='group'){for(const key of ['x','y','width','height'])if(!Number.isFinite(item[key])||Math.abs(item[key])>100000)throw Error('图层坐标无效');if(item.width<=0||item.height<=0)throw Error('图层尺寸无效');}if(item.text?.length>100000||item.svg?.length>2000000||item.image?.length>24000000)throw Error('单个图层数据过大');if(item.children){if(!Array.isArray(item.children))throw Error('子图层无效');item.children.forEach(c=>validate(c,depth+1));}}
    validate(data.root,0);
    if(data._linkChildren===false){const flat=[];function each(n){const own=['text','image','svg'].includes(n.type)||n.gradient||n.background?.a>0||(n.borders||[]).some(b=>b.width>0&&b.color?.a>0)||(n.rasterStyle&&['background-image','box-shadow'].some(k=>n.rasterStyle[k]&&n.rasterStyle[k]!=='none'));if(own)flat.push({...n,children:[],clip:false});(n.children||[]).forEach(each)}each(data.root);data.root={type:'box',name:'画板',x:0,y:0,width:data.width,height:data.height,children:flat}}
    const fonts=await figma.listAvailableFontsAsync(),loaded=new Map(),fallback={family:'Inter',style:'Regular'};
    await figma.loadFontAsync(fallback);
    const paint=c=>c&&c.a>0?[{type:'SOLID',color:{r:Math.max(0,Math.min(1,c.r)),g:Math.max(0,Math.min(1,c.g)),b:Math.max(0,Math.min(1,c.b))},opacity:Math.max(0,Math.min(1,c.a))}]:[];
    function rgba(hex,alpha=1){
      if(!/^#[0-9a-f]{6}$/i.test(hex))throw Error('样式颜色无效');
      return {r:parseInt(hex.slice(1,3),16)/255,g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255,a:alpha};
    }
    function gradientPaint(item,kind,degrees,scale,stops){
      const angle=degrees*Math.PI/180;
      const w=item.width,h=item.height,dx=Math.cos(angle),dy=-Math.sin(angle);
      const span=(Math.abs(dx)*w+Math.abs(dy)*h)*scale;
      // Figma maps normalized frame coordinates into the gradient's unit square.
      const u=w*dx/span,v=h*dy/span,sy=h/(w*scale);
      const radial=kind==='radial';
      return {type:radial?'GRADIENT_RADIAL':'GRADIENT_LINEAR',
        gradientTransform:radial?[[1/scale,0,.5-.5/scale],[0,sy,.5-.5*sy]]:[[u,v,.5-(u+v)/2],[-v,u,.5+(v-u)/2]],
        gradientStops:stops};
    }
    // Captured webpages retain the browser's computed CSS. Hand-authored gradients
    // arrive separately in item.gradient and already use the editor's angle convention.
    function capturedGradient(item,css){
      const match=/^linear-gradient\((.*)\)$/i.exec(css);
      if(!match)return null;
      const parts=match[1].split(/,(?![^()]*\))/).map(part=>part.trim());
      let degrees=-90;
      const angle=/^([+-]?[\d.]+)deg$/.exec(parts[0]);
      if(angle){degrees=90-Number(angle[1]);parts.shift()}
      else if(parts[0].startsWith('to ')){
        const directions=parts.shift().slice(3).split(/\s+/);
        if(directions.some(side=>!['left','right','top','bottom'].includes(side)))return null;
        const x=Number(directions.includes('right'))-Number(directions.includes('left'));
        const y=Number(directions.includes('top'))-Number(directions.includes('bottom'));
        degrees=Math.atan2(y*item.width,x*item.height)*180/Math.PI;
      }
      if(parts.length<2||!Number.isFinite(degrees))return null;
      const stops=[];
      for(const part of parts){
        const m=/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)(?:\s+([+-]?[\d.]+)%)?$/i.exec(part);
        if(!m)return null;
        const position=m[5]===undefined?null:Number(m[5])/100;
        if(position!==null&&(!Number.isFinite(position)||position<0||position>1))return null;
        const color={r:Number(m[1])/255,g:Number(m[2])/255,b:Number(m[3])/255,a:m[4]===undefined?1:Number(m[4])};
        if(Object.values(color).some(value=>!Number.isFinite(value)||value<0||value>1))return null;
        stops.push({position,color});
      }
      stops[0].position??=0;
      stops[stops.length-1].position??=1;
      let previous=0;
      for(let i=1;i<stops.length;i++){
        if(stops[i].position===null)continue;
        const start=stops[previous].position,end=Math.max(start,stops[i].position);
        for(let j=previous+1;j<=i;j++)stops[j].position=start+(end-start)*(j-previous)/(i-previous);
        previous=i;
      }
      return gradientPaint(item,'linear',degrees,1,stops);
    }
    function cssShadows(value){
      if(!value||value==='none')return [];
      return value.split(/,(?![^()]*\))/).flatMap(part=>{
        const color=part.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
        if(!color)return [];
        const lengths=part.replace(color[0],'').replace(/\binset\b/i,'').trim().split(/\s+/);
        if(lengths.length<2||lengths.length>4||!lengths.every(s=>/^(?:0|-?[\d.]+px)$/.test(s)))return [];
        const [x,y,blur=0,spread=0]=lengths.map(parseFloat);
        return [{type:/\binset\b/i.test(part)?'INNER_SHADOW':'DROP_SHADOW',color:{r:+color[1]/255,g:+color[2]/255,b:+color[3]/255,a:color[4]===undefined?1:+color[4]},offset:{x,y},radius:Math.max(0,blur),spread,visible:true,blendMode:'NORMAL'}];
      });
    }
    function applyEffects(node,item){
      const effects=cssShadows(item.rasterStyle?.['box-shadow']),style=item.layerStyle;
      if(style&&style.enabled!==false){
        for(const [key,type] of [['dropShadow','DROP_SHADOW'],['innerShadow','INNER_SHADOW']]){
          const s=style[key];if(!s||s.enabled===false)continue;
          const angle=(s.angle??120)*Math.PI/180,distance=s.distance??8;
          effects.push({type,color:rgba(s.color||'#000000',s.opacity??1),radius:s.size??8,offset:{x:-distance*Math.cos(angle),y:distance*Math.sin(angle)},visible:true,blendMode:'NORMAL'});
        }
        const stroke=style.stroke;
        if(stroke&&stroke.enabled!==false&&'strokes' in node){
          node.strokes=paint(rgba(stroke.color||'#000000',stroke.opacity??1));node.strokeWeight=stroke.size??2;
          node.strokeAlign=({outside:'OUTSIDE',inside:'INSIDE',center:'CENTER'})[stroke.position||'outside'];
        }
      }
      if(effects.length)node.effects=effects;
    }
    async function fontFor(item){const families=[item.fontResolved,...String(item.fontFamily||'').split(',').map(v=>v.trim().replace(/^["']|["']$/g,''))].filter(Boolean),aliases={'serif':'Times New Roman','sans-serif':'Arial','system-ui':'Segoe UI','monospace':'Consolas'};let candidates=[];for(let family of families){family=aliases[family]||family;candidates=fonts.filter(f=>f.fontName.family.toLowerCase()===family.toLowerCase());if(candidates.length)break}const desired=item.fontWeight>=600?(item.fontStyle==='italic'?/bold.*italic/i:/bold|semibold|semi bold/i):(item.fontStyle==='italic'?/italic/i:/regular|normal|book/i),chosen=(candidates.find(f=>desired.test(f.fontName.style))||candidates[0])?.fontName||fallback,key=chosen.family+'/'+chosen.style;if(!loaded.has(key))loaded.set(key,figma.loadFontAsync(chosen));try{await loaded.get(key);return chosen}catch{return fallback}}

    function bounds(node,item,parent,origin){parent.appendChild(node);node.name=String(item.name||item.type).slice(0,120);node.x=item.x-origin.x;node.y=item.y-origin.y;node.resize(Math.max(.01,item.width),Math.max(.01,item.height));node.visible=item.visible!==false;node.locked=!!item.locked;if(Number.isFinite(item.opacity))node.opacity=Math.max(0,Math.min(1,item.opacity));}
    root=figma.createFrame();root.name=String(data.title||'网页导入');root.resize(data.width,data.height);root.fills=paint(data.background);root.clipsContent=data.clipFrame===true;root.x=figma.viewport.center.x-data.width/2;root.y=figma.viewport.center.y-data.height/2;
    let created=0,failedImages=0,failedSVG=0,unsupportedGradients=0;
    function decode(uri){const encoded=uri.split(',')[1],alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';if(!encoded||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))throw Error('图片编码无效');let buffer=0,bits=0;const bytes=[];for(const char of encoded.replace(/=+$/,'')){buffer=(buffer<<6)|alphabet.indexOf(char);bits+=6;if(bits>=8){bits-=8;bytes.push((buffer>>bits)&255)}}return new Uint8Array(bytes)}
    async function build(item,parent,origin){
      if(item.type==='group'){const previous=new Set(parent.children);for(const child of item.children||[])await build(child,parent,origin);const members=parent.children.filter(child=>!previous.has(child));if(members.length){const group=figma.group(members,parent);group.name=String(item.name||'分组').slice(0,120);group.visible=item.visible!==false;group.locked=!!item.locked;if(Number.isFinite(item.opacity))group.opacity=Math.max(0,Math.min(1,item.opacity));applyEffects(group,item);created++;}return}
      let node;
      if(item.type==='text'){
        async function line(part,host,offset,auto){const text=figma.createText();host.appendChild(text);text.fontName=await fontFor(item);text.fontSize=Math.max(1,Math.min(1000,item.fontSize||14));text.characters=String(part.text||'');text.fills=paint(item.color);if(item.textStroke&&Number.isFinite(item.textStrokeWidth)&&item.textStrokeWidth>0){text.strokes=paint(item.textStroke);text.strokeWeight=Math.min(30,item.textStrokeWidth);text.strokeAlign='OUTSIDE';}text.lineHeight={unit:'PIXELS',value:Math.max(1,auto?part.height:item.lineHeight||text.fontSize*1.2)};text.letterSpacing={unit:'PIXELS',value:item.letterSpacing||0};if(item.wordSpacing)for(const match of text.characters.matchAll(/[ \u00a0]/g))text.setRangeLetterSpacing(match.index,match.index+1,{unit:'PIXELS',value:(item.letterSpacing||0)+item.wordSpacing});text.textAlignHorizontal=auto?'LEFT':item.align==='center'?'CENTER':['right','end'].includes(item.align)?'RIGHT':'LEFT';text.textDecoration=(item.textDecoration||'').includes('underline')?'UNDERLINE':(item.textDecoration||'').includes('line-through')?'STRIKETHROUGH':'NONE';bounds(text,{...item,...part},host,offset);text.textAutoResize=auto?'WIDTH_AND_HEIGHT':'HEIGHT';return text}
        if(item.runs?.length>1){node=figma.createFrame();bounds(node,item,parent,origin);node.fills=[];node.clipsContent=false;for(const run of item.runs)await line({...run,name:run.text.slice(0,40),opacity:1,visible:true,locked:false},node,{x:item.x,y:item.y},true)}else if(item.runs?.length){node=await line(item.runs[0],parent,origin,true)}else{node=await line(item,parent,origin,item.whiteSpace==='nowrap'||item.whiteSpace==='pre'||item.height<=(item.fontSize||14)*1.55)}
      }else if(item.type==='svg'){
        try{node=figma.createNodeFromSvg(item.svg);bounds(node,item,parent,origin)}catch{failedSVG++;node=figma.createRectangle();bounds(node,item,parent,origin);node.fills=paint({r:.9,g:.93,b:.95,a:1});}
      }else{
        node=figma.createFrame();bounds(node,item,parent,origin);node.fills=paint(item.background);node.clipsContent=!!item.clip;const radii=item.radii||[0,0,0,0];['topLeftRadius','topRightRadius','bottomRightRadius','bottomLeftRadius'].forEach((key,i)=>node[key]=Math.max(0,Math.min(radii[i]||0,item.width/2,item.height/2)));
        const border=(item.borders||[]).find(b=>b.width>0&&b.color&&b.style!=='none');if(border){node.strokes=paint(border.color);node.strokeAlign='INSIDE';const keys=['strokeTopWeight','strokeRightWeight','strokeBottomWeight','strokeLeftWeight'];keys.forEach((key,i)=>node[key]=Math.max(0,item.borders[i]?.width||0));}
        if(item.type==='image'){if(item.image){try{const image=figma.createImage(decode(item.image));node.fills=[{type:'IMAGE',imageHash:image.hash,scaleMode:item.fit==='FIT'?'FIT':'FILL'}]}catch{failedImages++;node.fills=paint({r:.9,g:.93,b:.95,a:1})}}else{failedImages++;node.fills=paint({r:.9,g:.93,b:.95,a:1})}}
        for(const child of item.children||[])await build(child,node,{x:item.x,y:item.y});
      }
      if(item.gradient&&['box','text'].includes(item.type)){
        const g=item.gradient,stops=g.stops.map(([position,color])=>({position,color:rgba(color)}));
        const paintFor=bounds=>gradientPaint(bounds,g.kind,g.angle??0,g.scale??1,stops);
        if(item.type==='text'&&item.runs?.length>1){for(const line of node.children)line.fills=[paintFor(line)]}
        else node.fills=[paintFor(item)];
      }else if(item.type==='box'&&/gradient\(/i.test(item.rasterStyle?.['background-image']||'')){
        const css=item.rasterStyle,fullSize=!css['background-size']||['auto','auto auto','100% 100%','cover','contain'].includes(css['background-size']);
        const fill=fullSize&&capturedGradient(item,css['background-image']);
        if(fill)node.fills=[...node.fills,fill];
        else unsupportedGradients++;
      }
      applyEffects(node,item);
      created++;if(created%100===0)figma.ui.postMessage({type:'progress',text:'已建立 '+created+' 个图层…'});
    }
    await build(data.root,root,{x:0,y:0});figma.currentPage.selection=[root];figma.viewport.scrollAndZoomIntoView([root]);figma.ui.postMessage({type:'done',text:'✓ 已导入 '+created+' 个可编辑图层。'+(failedImages?'\n'+failedImages+' 张图片使用占位框。':'')+(failedSVG?'\n'+failedSVG+' 个 SVG 使用占位框。':'')+(unsupportedGradients?'\n'+unsupportedGradients+' 个网页渐变需手动还原。':'')+'\n复杂样式及字体可能需要手动调整。'});figma.notify('网页导入完成');
  }catch(error){if(root)root.remove();figma.ui.postMessage({type:'error',text:'导入失败：'+error.message});}finally{busy=false;}
};
