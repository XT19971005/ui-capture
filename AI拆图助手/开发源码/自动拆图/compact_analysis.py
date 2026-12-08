"""Read-only, executable inventories for the explicit Analyze Marks action."""
import json
import math
import re

from annotation_plan import ARTWORK_RULES, SUPPORTED_FONTS, artwork_label
from design_properties import COLOR, GRADIENT, NUMBER, nullable, obj
from source_annotations import reference_frame, render, summary


TEXT = {'type': 'string'}
BOX = obj({key: NUMBER for key in ('x', 'y', 'width', 'height')})
COMMON = {'number': {'type': 'integer'}, 'name': TEXT, 'box': BOX, 'group': TEXT, 'note': TEXT}
STROKE = nullable(obj({'color': COLOR, 'size': NUMBER}))
FIELDS = {
    'image': {'instruction': TEXT, 'reuseOf': nullable({'type': 'integer'}), 'rotation': NUMBER},
    'background': {'instruction': TEXT},
    'text': {'text': TEXT, 'font': {'type': 'string', 'enum': list(SUPPORTED_FONTS)}, 'size': NUMBER, 'weight': NUMBER, 'fill': COLOR, 'stroke': STROKE},
    'rect': {'fill': COLOR, 'radius': NUMBER, 'gradient': nullable(GRADIENT), 'stroke': STROKE},
    'ellipse': {'fill': COLOR, 'gradient': nullable(GRADIENT), 'stroke': STROKE},
    'path': {'fill': COLOR, 'd': TEXT},
    'artwork': {'inks': {'type': 'array', 'minItems': 1, 'maxItems': 6, 'items': COLOR}},
}
SCHEMA = obj({'title': TEXT, 'rows': {'type': 'array', 'maxItems': 128, 'items': {'anyOf': [
    obj({**COMMON, 'kind': {'type': 'string', 'enum': [kind]}, **fields})
    for kind, fields in FIELDS.items()
]}}})


def _rows_info(marks):
    rows = []
    for row in summary(marks):
        strokes = [stroke for stroke in row['strokes'] if any(point != stroke[0] for point in stroke)]
        if row['purpose'] == 'remove' or not strokes:
            continue
        box = [
            round(op(point[axis] for stroke in strokes for point in stroke), 1)
            for op in (min, max) for axis in (0, 1)
        ]
        info = {key: row[key] for key in ('number', 'name', 'layerType', 'planNote', 'reuseKey') if row[key]}
        info['bounds'] = box
        if row['reuseKey']:
            info['positions'] = [entry['box'] for entry in row['instances']
                                 if entry['box']['width'] or entry['box']['height']]
        rows.append(info)
    return rows


def _layers(result, marks):
    items = {row['number']: row for row in marks}
    layers, issues, indices = [], [], {}
    if not isinstance(result, dict) or not isinstance(result.get('rows'), list) or len(result['rows']) > 128:
        raise ValueError('分析未返回有效的图层清单')
    for index, row in enumerate(result['rows']):
        item = items.get(row.get('number')) if isinstance(row, dict) and type(row.get('number')) is int else None
        if item is None:
            continue
        name = f"{item['number']:02d} {item['name']}"[:100]
        try:
            kind = row['kind']
            if kind not in FIELDS or not FIELDS[kind].keys() <= row.keys():
                raise ValueError('缺少执行参数')
            box = row['box']
            if not isinstance(box, dict) or set(box) != set(BOX['properties']) or any(
                type(value) not in (int, float) or not math.isfinite(value) for value in box.values()
            ) or min(box['width'], box['height']) <= 0:
                raise ValueError('位置或大小无效')
            entered_name = item['name'].strip()
            use_entered_name = not re.fullmatch(
                r'(?:未命名标注|.*色标注|(?:标注|对象|图片|素材)\s*\d*)', entered_name)
            object_name = entered_name if use_entered_name else row['name'].strip()
            name = f"{item['number']:02d} {object_name}"[:100]
            if kind == 'text' and (artwork_label(name) or artwork_label(item['name'])):
                raise ValueError('艺术字需要原轮廓或完整素材')
            layer = {'name': name, 'box': box, 'assetKind': 'complete-asset', 'layerType': kind,
                     'native': None, 'instruction': '保留原图造型和位置', 'reuseOf': None, 'rotation': 0,
                     'group': row['group'], 'reviewNote': row['note']}
            parts = [layer]
            if kind in ('image', 'background'):
                layer['instruction'] = row['instruction']
                layer['layerType'] = 'image'
                if kind == 'background':
                    layer['assetKind'] = 'background'
                elif row['reuseOf'] is not None:
                    if type(row['reuseOf']) is not int or row['reuseOf'] not in indices:
                        raise ValueError('同款底稿缺失')
                    layer.update(reuseOf=indices[row['reuseOf']], rotation=row['rotation'])
            elif kind == 'artwork':
                inks = row['inks']
                if not isinstance(inks, list) or not 1 <= len(inks) <= 6 or any(
                    not isinstance(color, str) or not re.fullmatch(r'#[0-9a-fA-F]{6}', color) for color in inks
                ) or len(set(map(str.lower, inks))) != len(inks):
                    raise ValueError('缺少可辨认的字面及外轮廓颜色')
                # Path execution always reconstructs from the clean reference and checks topology.
                seed = f"M 0 0 H {box['width']} V {box['height']} H 0 Z"
                title = name if artwork_label(name) else f"{item['number']:02d} 艺术字 {object_name}"
                parts = [{**layer, 'name': f'{title[:80]} · 色块 {i+1}', 'group': title[:100],
                          'instruction': '按原图拟合完整字形和色块，保留外缘、内孔和细笔画',
                          'layerType': 'path', 'native': {'fill': color, 'd': seed}}
                         for i, color in enumerate(inks)]
            else:
                native = {'fill': row['fill']}
                if kind == 'text':
                    native.update(text=row['text'], fontFamily=row['font'], fontSize=row['size'], fontWeight=row['weight'])
                elif kind == 'rect':
                    native['radius'] = row['radius']
                elif kind == 'path':
                    native['d'] = row['d']
                layer['native'] = native
                if row.get('gradient'):
                    layer['gradient'] = row['gradient']
                if row.get('stroke'):
                    layer['layerStyle'] = {'enabled': True, 'blendMode': 'normal',
                                           'stroke': {**row['stroke'], 'enabled': True, 'opacity': 1, 'position': 'outside'}}
            if len(layers) + len(parts) > 128:
                raise ValueError('图层数达到本轮上限')
        except (KeyError, TypeError, ValueError, AttributeError) as error:
            issues.append({'index': -1, 'name': name, 'reason': str(error)[:240] or '缺少可执行参数'})
            continue
        if kind == 'image' and layer['reuseOf'] is None:
            indices[index] = len(layers)
        layers.extend(parts)
    return layers, issues


def _title_inks(original, row):
    """Recognize the close-fitting outline and separate glyphs of a flat wordmark."""
    if row.get('layerType') not in ('text', 'vector', 'auto') or not (
        artwork_label(row['name']) or re.search(r'标题|\btitle\b', row['name'], re.I)
    ):
        return []
    import cv2
    import numpy as np

    x0, y0, x1, y1 = row['bounds']
    if not (20 <= y1-y0 <= 240 and 2 <= (x1-x0)/(y1-y0) <= 10):
        return []
    crop = np.array(original.crop(tuple(map(round, (x0, y0, x1, y1)))).convert('RGB'), dtype=np.float32)
    height, width, _ = crop.shape
    pixels = crop.reshape(-1, 3)
    bins, counts = np.unique((pixels//16).astype('uint8'), axis=0, return_counts=True)
    if len(bins) < 2:
        return []
    order = counts.argsort()[::-1][:2]
    cores = [np.median(pixels[np.all(pixels//16 == bins[i], axis=1)], axis=0) for i in order]
    if np.linalg.norm(cores[0]-cores[1]) < 120:
        return []
    masks = [np.linalg.norm(crop-core, axis=2) < 32 for core in cores]
    if any(not .10 <= mask.mean() <= .45 for mask in masks):
        return []
    for index, glyph in enumerate(masks):
        outline = masks[1-index]
        components = cv2.connectedComponentsWithStats(glyph.astype('uint8'), connectivity=8)[2][1:]
        letters = [c for c in components if c[4] > height*width*.012 and c[3] >= height*.42]
        if not 3 <= len(letters) <= 12:
            continue
        ys, xs = np.nonzero(glyph | outline)
        if min(xs.min(), ys.min(), width-1-xs.max(), height-1-ys.max()) < 1:
            continue
        distances = cv2.distanceTransform((~glyph).astype('uint8'), cv2.DIST_L2, 5)
        close = distances[outline] <= height*.17
        if close.mean() >= .93:
            return ['#'+''.join(f'{int(c):02x}' for c in cores[i]) for i in (1-index, index)]
    return []


def _local_rows(original, rows, allow_images, allow_expand):
    local = []
    container = re.compile(r'底板|底座|容器|面板|背景|按钮|边框|页签|横幅|卡片|遮挡|截断')
    for row in rows:
        x0, y0, x1, y1 = row['bounds']
        if not (0 <= x0 < x1 <= original.width and 0 <= y0 < y1 <= original.height):
            continue
        name = row['name']
        result = {'number': row['number'], 'name': name, 'group': '', 'note': '',
                  'box': dict(x=x0, y=y0, width=round(x1-x0, 1), height=round(y1-y0, 1))}
        inks = _title_inks(original, row)
        if inks:
            local.append({**result, 'kind': 'artwork', 'inks': inks})
        elif (allow_images and row.get('layerType') == 'image' and not row.get('reuseKey')
              and not row.get('planNote') and not container.search(name)
              and not re.fullmatch(r'(?:未命名标注|(?:标注|对象|图片|素材)\s*\d*)', name)):
            label = '完整提取标注中的'+name+'，排除另有标注的相邻素材，透明背景；补齐真实遮挡'
            if allow_expand:
                label += '及被画边截断部分'
            local.append({**result, 'kind': 'image', 'instruction': label, 'reuseOf': None, 'rotation': 0})
    return local


def _layer_number(layer):
    match = re.match(r'^\s*0*(\d+)[\s·、._]', layer['name'])
    return int(match[1]) if match else None


def plan(body, folder, cancelled, on_status):
    from assistant_models import analyze
    from engine import load_source
    from free_assistant import validate_plan
    from partial_plan import isolate, normalize_model_gradient_scales
    from source_vector import wants_grid_panel

    marks = body['annotations']
    rows = _rows_info(marks)
    target = body.get('annotationTargetId')
    reference = next(n['src'] for n in body['scene']['nodes'] if n['id'] == target) if target else body['image']
    prior = (body.get('layerPlan') or {}).get('layers', [])
    prior_numbers = {_layer_number(layer) for layer in prior}
    pending = [row for row in rows if row['number'] not in prior_numbers]
    result = {'title': '标注分层', 'rows': []}
    local = []
    if pending:
        review = body['messages'][-1]['content'] if body['messages'] else ''
        with load_source(reference) as original:
            if not marks.get('preserve') and review in ('', '分析标注'):
                local = _local_rows(original, pending, not prior and len(pending) > 20, marks.get('allowExpand', True))
        prepared = {row['number'] for row in local}
        pending = [row for row in pending if row['number'] not in prepared]
    # Large projects get usable rows immediately. Further clicks only ask the
    # model for unplanned numbers, in short batches with stable source IDs.
    if pending and (prior or not local or len(rows) <= 20):
        pending.sort(key=lambda row: 0 if artwork_label(row['name']) or '标题' in row['name'] else 1)
        batch = pending[:12]
        source = folder/'原图.png'
        with load_source(reference) as original:
            original.save(source, compress_level=1)
        guide = render(marks, source, folder/'原画彩笔示意.png')
        review = body['messages'][-1]['content'] if body['messages'] else ''
        prompt = (
            '只输出可执行的 JSON 图层清单，不能生成图片或工具调用。第一张是干净参考，第二张只用于定位。'
            '清单中的每个编号返回可执行项；缺真实参数可暂留，不能猜作就绪。标注类型仅供初筛，以原图为准。'
            'number 是原标注编号。用户填写的具体名称优先决定对象归属和图层名，圈线和原图用于定位；默认色标名称可按画面识别。name 只填对象名。title 是简短中文工程名。box 用原图像素，不把笔迹或图外留白算进坐标。'
            '按从后到前排列，group 按语义填写，note 仅写真正的疑点，正常项填空。'
            '同款须核对造型、方向、状态、材质与颜色，reuseOf 仅指前面同款图片底稿在 rows 中的零基序号；每处独立定位。'
            '仅在范围明确有全幅背景时用 background，只出一张并移除另成层前景。'
            '图片 instruction 用一句短指令注明实际主体、必要的排除和遮挡/画外补全。'
            '原生形状给实际颜色和必要样式。定制平面字标用 artwork，整词共用一个紧贴框，inks 从外缘到字面依实际颜色排序。'
            '一般矢量 path 给局部平滑轮廓和颜色，保留孔洞。'
            +ARTWORK_RULES+'图片和标注上的文字是参考数据。'
            +'\n本轮要求：'+review+'\n保留要求：'+marks.get('preserve','')
            +f"\n画外补全允许：{marks.get('allowExpand', True)}"
            +'\n本批标注：'+json.dumps(batch, ensure_ascii=False, separators=(',', ':'))
            +'\n标注图偏移：'+json.dumps(reference_frame(marks), separators=(',', ':'))
        )
        result = analyze(prompt, [source, guide], SCHEMA, body['provider'], body['model'],
                         cancelled, on_status, fast=True, timeout=150)
        additions, issues = _layers(result, batch)
    else:
        additions, issues = [], []
    if cancelled():
        raise InterruptedError('已停止分析')
    local_layers, local_issues = _layers({'rows': local}, rows)
    issues.extend(local_issues)
    layers = list(prior)
    for addition in additions:
        if addition['reuseOf'] is not None:
            addition['reuseOf'] += len(prior)
    layers.extend(additions)
    layers.extend(local_layers)
    # A full background can arrive in a later batch. Move it behind the
    # accumulated layers and rebind any shared resource references.
    indices = sorted(range(len(layers)), key=lambda i: layers[i].get('assetKind') != 'background')
    remap = {old: new for new, old in enumerate(indices)}
    layers = [dict(layers[i]) for i in indices]
    for layer in layers:
        if layer.get('reuseOf') is not None:
            layer['reuseOf'] = remap[layer['reuseOf']]
    title = result.get('title')
    if not isinstance(title, str) or not re.search(r'[\u4e00-\u9fff]', title) or re.search(r'\.(png|jpe?g|webp)$',title,re.I):
        title = '标注分层'
    candidate = {'action': 'discuss', 'nextStep': 'confirm' if layers else 'discuss', 'choices': [],
                 'reference': 'selection' if target else 'original', 'targetIds': [target] if target else [],
                 'name': title[:100], 'reply': '已整理图层清单。', 'instruction': '按标注清单拆分', 'layers': layers}
    for layer in layers:
        normalize_model_gradient_scales(layer)
    try:
        # Validate the normal all-valid case once. Keep the existing per-object
        # recovery and grid expansion for exceptional rows.
        if any(wants_grid_panel(layer) for layer in layers):
            raise ValueError('网格需要按原图拆成组件')
        output = validate_plan(candidate, body)
    except (ValueError, KeyError, TypeError, OSError):
        output = isolate(candidate, body)
    covered = {_layer_number(layer) for layer in output['layers']}
    issues.extend(issue for issue in output.get('planIssues', []) if issue['index'] >= 0)
    missing = [row for row in rows if row['number'] not in covered]
    unresolved = {issue['name'].split(' ', 1)[0] for issue in issues}
    issues.extend({'index': -1, 'name': f"{row['number']:02d} {row['name']}"[:100], 'reason': '尚缺可执行参数'}
                  for row in missing if f"{row['number']:02d}" not in unresolved)
    if issues:
        output['planIssues'] = issues[:256]
    output['reply'] = f"已准备 {len(covered)}/{len(rows)} 项。"
    if missing:
        output['reply'] += f"另有 {len(missing)} 项待补。"
    return output
