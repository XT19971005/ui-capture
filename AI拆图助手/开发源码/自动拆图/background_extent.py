"""Plan and register a background whose clipped scenery must continue outside the source."""
import re

from PIL import Image, ImageChops, ImageOps, ImageStat


class ExtentError(ValueError):
    """A fixed, user-visible geometry error that contains no model or connection data."""


def intent(text):
    """Recognize an explicit request without treating the editor's stock guidance as one."""
    text = re.sub(r'默认补全遮挡[和与及]画外(?:缺失)?(?:部分)?', '', text or '')
    if re.search(r'(?:不(?:要|用|需|允许)?|禁止|关闭)[向往]?(?:外扩|画外扩展|扩图|扩画布|向外补全)|仅(?:在)?原(?:图|画布)内', text):
        return False
    if re.search(r'(?:画外|图外|画布外|出画|被(?:画面|原图|边缘)裁[切断]?|被截断).{0,18}(?:补[全齐足]|续画|画完)|(?:补[全齐足]|续画).{0,18}(?:画外|图外|画布外|裁掉|截断)|(?:缺少|缺失|缺了)的\s*(?:部分)?\s*(?:都|也|给我|帮我|请|要|需要)*\s*补[全齐足]|[向往]画?外(?:续画|扩图|扩画|补[全齐])', text):
        return True
    return None


def bind_plan(result, body):
    """Carry user intent into the executable layer list across analysis and confirmation."""
    if result.get('action') not in ('background', 'split', 'discuss') or not result.get('layers'):
        return
    requests = [m['content'] for m in body.get('messages', []) if m.get('role') == 'user']
    state = body.get('annotations') or {}
    requests = list((body.get('workspace') or {}).get('earlierUserRequests', [])) + requests
    decision = intent(state.get('preserve'))
    for text in requests:
        latest = intent(text)
        if latest is not None:
            decision = latest
        elif re.search(r'(?:只要|仅需|只保留|只提取)(?:一张)?背景|(?:去[掉除]|移除|取出).{0,12}UI|(?:只(?:需|用)?|仅)补[全齐]遮挡|保[持留]原(?:画布|图)尺寸', text, re.I):
            decision = False
    if decision is None:
        return
    for layer in result['layers']:
        if not isinstance(layer, dict) or layer.get('layerType','image') != 'image' or layer.get('reuseOf') is not None:
            continue
        box = layer.get('box') or {}
        full_scene = (box.get('x'), box.get('y'), box.get('width'), box.get('height')) == (0,0,body['scene']['width'],body['scene']['height'])
        if result.get('action') != 'background' and layer.get('assetKind') != 'background' and not (full_scene and re.search(r'(?:背景(?:底稿)?|场景底图)$',layer.get('name',''))):
            continue
        if decision:
            layer.update(assetKind='background', completeOutsideSource=True)
        else:
            layer['completeOutsideSource'] = False


def required(layer, background_only=False):
    if not (background_only or layer.get('assetKind') == 'background'):
        return False
    return layer.get('completeOutsideSource', intent(layer.get('instruction')) is True)


def object_brief(instruction):
    """Retain object and removal instructions while superseding a stale canvas limit."""
    text = re.sub(r'(?:原图|输出|目标|画布)?(?:尺寸|大小|宽高)[为是：:\s]*\d+\s*[×xX*]\s*\d+(?:像素)?', '', instruction)
    text = re.sub(r'(?:框外笔迹不作为扩画要求|不(?:扩图|扩画布|做画外补全)|(?:输出|画布)(?:维持|保持|固定)(?:原图|原画布)尺寸)', '', text)
    return text.strip('，,。；; ')


def source_box(source, box):
    """Accept an older reference box when only transparent workspace padding changed."""
    visible = source.getchannel('A').getbbox()
    if not visible:
        return False
    l,t,r,b = visible
    return ((box['width'],box['height']) == (r-l,b-t)
            and (box['x'],box['y']) in ((0,0),(l,t)))


def frame(source, box):
    """Measure margins around actual content even when the workspace already has transparent padding."""
    sw, sh = source.size
    visible = source.getchannel('A').getbbox()
    if not visible:
        raise ExtentError('背景参考没有可见像素')
    l,t,r,b = visible
    w,h = r-l,b-t
    if (box['width'],box['height']) == source.size or source_box(source, box):
        factor = min(1.5, 6000/w, 6000/h)
        width,height = round(w*factor),round(h*factor)
        if width <= sw or height <= sh:
            raise ExtentError('背景画外补全空间不足，请提供可容纳原画和补全部分的目标尺寸')
        x = max(0, min(width-sw, (width-w)//2-l))
        y = max(0, min(height-sh, (height-h)//2-t))
    else:
        width,height = int(box['width']),int(box['height'])
        if width<sw or height<sh:
            raise ExtentError('画外背景目标无法容纳完整原图窗口')
        x,y = (width-sw)//2,(height-sh)//2
    return {'width':width,'height':height,'sourceWindow':{'x':x,'y':y,'width':sw,'height':sh}}


def inspect_margins(image, extent):
    """Reject blank or mechanically duplicated borders. Semantic completeness still needs visual review."""
    win = extent['sourceWindow']
    x,y,w,h = (win[k] for k in ('x','y','width','height'))
    right,bottom = x+w,y+h
    rgb = image.convert('RGB')
    strips = [
        ((0,y,x,bottom), (x,y,2*x,bottom), Image.Transpose.FLIP_LEFT_RIGHT),
        ((right,y,image.width,bottom), (2*right-image.width,y,right,bottom), Image.Transpose.FLIP_LEFT_RIGHT),
        ((x,0,right,y), (x,y,right,2*y), Image.Transpose.FLIP_TOP_BOTTOM),
        ((x,bottom,right,image.height), (x,2*bottom-image.height,right,bottom), Image.Transpose.FLIP_TOP_BOTTOM)
    ]
    for outer,inner,flip in strips:
        if outer[0]>=outer[2] or outer[1]>=outer[3]:
            continue
        strip = rgb.crop(outer)
        if max(ImageStat.Stat(strip).stddev) < 1.5:
            raise ValueError('画外区域仍为单色填充，不能确认边缘物件已补全；原结果保留，未自动重试')
        if min(inner)<0 or inner[2]>rgb.width or inner[3]>rgb.height:
            continue
        segment = rgb.crop(inner)
        def same(other):
            return max(ImageStat.Stat(ImageChops.difference(strip,other)).mean) < 1.5
        if same(segment.transpose(flip)):
            raise ValueError('画外区域与原边缘镜像重复，未作为续画底稿，未自动重试')
        if flip == Image.Transpose.FLIP_LEFT_RIGHT:
            edge = 0 if outer[0]==0 else segment.width-1
            line = segment.crop((edge,0,edge+1,segment.height))
        else:
            edge = 0 if outer[1]==0 else segment.height-1
            line = segment.crop((0,edge,segment.width,edge+1))
        if same(segment) or same(line.resize(strip.size,Image.Resampling.NEAREST)):
            raise ValueError('新增区域重复或拉伸了原图边缘，未作为画外补全，未自动重试')


def _registration(source, output):
    """Test the center window against surviving detail at a common scale."""
    import cv2
    import numpy as np
    factor = min(1., 1300/max(output.size))
    def gray(image):
        size = tuple(max(1,round(v*factor)) for v in image.size)
        return np.asarray(ImageOps.grayscale(image).resize(size,Image.Resampling.LANCZOS))
    detector = cv2.SIFT_create(nfeatures=1800)
    k1,d1 = detector.detectAndCompute(gray(source),None)
    k2,d2 = detector.detectAndCompute(gray(output),None)
    if d1 is None or d2 is None or min(len(d1),len(d2)) < 8:
        return None
    pairs = cv2.BFMatcher().knnMatch(d1,d2,k=2)
    good = [a for a,b in pairs if a.distance < .72*b.distance]
    if len(good)<8:
        return None
    src = np.float32([k1[m.queryIdx].pt for m in good])
    dst = np.float32([k2[m.trainIdx].pt for m in good])
    mat, mask = cv2.estimateAffinePartial2D(src,dst,method=cv2.RANSAC,ransacReprojThreshold=3)
    if mat is None or int(mask.sum()) < 8:
        return None
    anchors = src[mask.ravel().astype(bool)]/factor
    if np.any(np.ptp(anchors,axis=0)<np.array(source.size)*.18):
        return None
    mat[:,2] /= factor
    return mat


def _corner_errors(source, extent, mat):
    import numpy as np
    win = extent['sourceWindow']
    corners = np.float64([[0,0],[source.width,0],[0,source.height],[source.width,source.height]])
    actual = corners @ mat[:,:2].T + mat[:,2]
    expected = corners + [win['x'],win['y']]
    return np.linalg.norm(actual-expected,axis=1)


def register(source, output, extent):
    mat = _registration(source, output)
    if mat is None:
        return False
    if max(_corner_errors(source,extent,mat)) > max(8, min(source.size)*.035):
        raise ValueError('背景保留物件与原图窗口的位置或缩放不符；旧画幅放大或重排不能作为画外补全，未自动重试')
    return True


def _local_continuation_field(source, output, extent):
    """Find corresponding patches on redrawn textures that lack stable SIFT points."""
    import cv2
    import numpy as np
    win=extent['sourceWindow']
    factor=min(1.,620/max(source.size))
    w,h=[max(1,round(v*factor)) for v in source.size]
    if min(w,h)<48:
        raise ExtentError('背景细节过少，不能验证画外续补')
    ow,oh=[round(v*factor) for v in output.size]
    x,y=round(win['x']*factor),round(win['y']*factor)
    reference=np.asarray(source.convert('RGB').resize((w,h),Image.Resampling.LANCZOS))
    image=np.asarray(output.convert('RGB').resize((ow,oh),Image.Resampling.LANCZOS))
    # Large, high-pass patches match the surviving parts of edge objects even
    # when the generator changes local highlights. Searching scale prevents a
    # partial book or leaf from being treated as a mere global translation.
    def detail(im):
        im=im.astype(np.float32)
        return im-cv2.GaussianBlur(im,(0,0),5)
    target=detail(image)
    pw,ph=round(w*.32),round(h*.46)
    radius=round(min(w,h)*.27)
    corners=[]
    for py in (0,h-ph):
        for px in (0,w-pw):
            patch=reference[py:py+ph,px:px+pw]
            best=None
            for scale in np.linspace(.78,1.30,27):
                tpl=detail(cv2.resize(patch,None,fx=scale,fy=scale))
                th,tw=tpl.shape[:2]
                ax,ay=max(0,x+px-radius),max(0,y+py-radius)
                search=target[ay:min(oh,y+py+th+radius),ax:min(ow,x+px+tw+radius)]
                if search.shape[0]<th or search.shape[1]<tw:continue
                _,score,_,(mx,my)=cv2.minMaxLoc(cv2.matchTemplate(search,tpl,cv2.TM_CCOEFF_NORMED))
                dx,dy=ax+mx-x-px*scale,ay+my-y-py*scale
                if best is None or score>best[0]:best=(score,scale,dx/factor,dy/factor)
            corners.append(best)
    if any(c is None or c[0]<.43 for c in corners) or sum(c[0]>.55 for c in corners)<3:
        raise ExtentError('未找到足够分散的原窗口对应细节，无法确认画外续补')
    return corners



def align_continuation(source, output, extent):
    # Register the center window while leaving the generated outer border in place.
    import cv2
    import numpy as np
    mat = _registration(source,output)
    local=None
    if mat is None:
        local=_local_continuation_field(source,output,extent)
    else:
        error=max(_corner_errors(source,extent,mat))
        if error>max(12,min(source.size)*.12):
            raise ExtentError('背景返回的窗口位置或缩放偏差过大，未应用旧画幅或重排结果')
        if error<=.65:return output
    win = extent['sourceWindow']
    x,y = win['x'],win['y']
    w,h = output.size
    xs = np.arange(w,dtype=np.float32)[None,:]
    wx = np.clip(np.minimum(xs/max(1,x),(w-1-xs)/max(1,w-x-source.width)),0,1)
    pixels = np.asarray(output)
    aligned = np.empty_like(pixels)
    for row in range(0,h,128):
        ys = np.arange(row,min(row+128,h),dtype=np.float32)[:,None]
        wy = np.clip(np.minimum(ys/max(1,y),(h-1-ys)/max(1,h-y-source.height)),0,1)
        weight = wx*wy
        if local is None:
            dx=(mat[0,0]-1)*(xs-x)+mat[0,1]*(ys-y)+mat[0,2]-x
            dy=mat[1,0]*(xs-x)+(mat[1,1]-1)*(ys-y)+mat[1,2]-y
        else:
            ux=np.clip(((xs-x)/source.width-.26)/.48,0,1)
            uy=np.clip(((ys-y)/source.height-.29)/.42,0,1)
            ux=ux*ux*(3-2*ux);uy=uy*uy*(3-2*uy)
            dx=0.;dy=0.
            for (_,scale,tx,ty),share in zip(local,((1-ux)*(1-uy),ux*(1-uy),(1-ux)*uy,ux*uy)):
                dx=dx+share*((scale-1)*(xs-x)+tx)
                dy=dy+share*((scale-1)*(ys-y)+ty)
            # Keep the object's local similarity transform across the source
            # boundary; taper only towards the very outside of the final canvas.
            weight=np.minimum(1,wx*2.7)*np.minimum(1,wy*2.7)
        aligned[row:row+len(ys)] = cv2.remap(pixels,(xs+weight*dx).astype(np.float32),(ys+weight*dy).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
    return Image.fromarray(aligned)


def preserve_window(source, output, extent):
    # Match boundary colors over frequency-dependent distances on the NEW side
    # of the seam. Every original pixel remains identical; generated detail away
    # from the seam is retained, including the ends of originally clipped objects.
    import cv2
    import numpy as np
    x,y=extent['sourceWindow']['x'],extent['sourceWindow']['y']
    w,h=source.size
    arr=np.array(output.convert('RGB'))
    src=np.asarray(source.convert('RGB'))
    diff=src.astype(np.float32)-arr[y:y+h,x:x+w].astype(np.float32)
    edges=[diff[0],diff[-1],diff[:,0],diff[:,-1]]
    bands=[]
    for edge in edges:
        previous=edge
        values=[]
        for radius in (3,12,48):
            smoothed=cv2.GaussianBlur(edge[None,:,:],(0,1),radius)[0]
            values.append((previous-smoothed,radius*1.7));previous=smoothed
        values.append((previous,max(48,min(w,h)*.48)));bands.append(values)
    xx=np.arange(output.width)[None,:];ix=np.clip(xx-x,0,w-1)
    for row in range(0,output.height,96):
        yy=np.arange(row,min(row+96,output.height))[:,None];iy=np.clip(yy-y,0,h-1)
        dy=np.maximum.reduce([np.zeros_like(yy),y-yy,yy-y-h+1])
        dx=np.maximum.reduce([np.zeros_like(xx),x-xx,xx-x-w+1])
        side=np.maximum(dx+dy,1)
        distance=np.hypot(dx,dy)
        patch=arr[row:row+len(yy)].astype(np.float32)
        for k,(mask,indices) in enumerate((((yy<y)*dy/side,ix),((yy>=y+h)*dy/side,ix),((xx<x)*dx/side,iy),((xx>=x+w)*dx/side,iy))):
            for residual,length in bands[k]:
                patch+=residual[indices]*(mask*np.exp(-distance/length))[:,:,None]
        arr[row:row+len(yy)]=np.clip(np.rint(patch),0,255).astype(np.uint8)
    arr[y:y+h,x:x+w]=src
    return Image.fromarray(arr).convert('RGBA')
