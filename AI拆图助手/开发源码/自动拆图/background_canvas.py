"""Use generated background pixels inside known removal regions."""

from PIL import Image, ImageDraw, ImageFilter, ImageOps


def registered_fill(original, filled, boxes):
    """Blend only around known removal boxes, preserving distant visible source pixels exactly."""
    if not boxes or original.getchannel("A").getextrema() != (255, 255):
        return filled, False
    mask = Image.new("L", original.size)
    draw = ImageDraw.Draw(mask)
    for b in boxes:
        x, y, w, h = (b[k] for k in ("x", "y", "width", "height"))
        # The planner gives approximate visible extents. Include close shadows and antialiasing.
        pad = max(8, round(min(w, h) * 0.10))
        draw.rectangle((x - pad, y - pad, x + w + pad, y + h + pad), fill=255)
    if mask.histogram()[0] < original.width * original.height * 0.12:
        return filled, False
    # A square company output can supply hole pixels without squeezing the
    # original scene. Only the patch is uniformly scaled and centre cropped.
    patch = ImageOps.fit(filled, original.size, method=Image.Resampling.LANCZOS)
    return Image.composite(
        patch, original, mask.filter(ImageFilter.GaussianBlur(3))
    ), True


def _repeat_period(texture, known, axis):
    """Accept a translation only at a sharp correlation peak on observed detail."""
    import numpy as np

    if axis == 0:
        texture, known = texture.T, known.T
    y, x = np.nonzero(texture & known)
    stride = max(1, len(x) // 9000)
    y, x = y[::stride], x[::stride]
    scores = []
    for shift in range(3, min(132, texture.shape[1] // 3)):
        nx = (x + shift) % texture.shape[1]
        usable = (nx > x) & known[y, nx]
        score = texture[y[usable], nx[usable]].mean() if usable.sum() > 150 else 0.0
        scores.append(score)
    if len(scores) < 3:
        return None
    for i in range(1, len(scores) - 1):
        if (
            scores[i] >= max(0.65, max(scores) - 0.04)
            and scores[i] - max(scores[i - 1], scores[i + 1]) > 0.20
        ):
            return i + 3
    return None


def match_background_material(original, filled, known):
    """Match lighting on a proven smooth backdrop and restore any measured periodic strokes."""
    import cv2
    import numpy as np

    if known.mean() < 0.20 or known.all() or min(known.shape) < 64:
        return filled
    smooth = cv2.medianBlur(original, 5)
    texture = np.max(np.abs(original.astype(np.int16) - smooth), axis=2) > 6
    if texture[known].mean() > 0.15:
        return filled
    y, x = np.nonzero(known & ~texture)
    step = max(1, len(x) // 6000)
    x, y = x[::step], y[::step]
    if len(x) < 300:
        return filled
    height, width = known.shape

    def terms(px, py):
        xx, yy = (2 * px / (width - 1) - 1), (2 * py / (height - 1) - 1)
        return np.stack(
            [xx**i * yy ** (d - i) for d in range(5) for i in range(d + 1)], axis=-1
        )

    inputs = terms(x, y)
    colors = smooth[y, x].astype(float)
    # Reserve spatial blocks to reject extrapolation from locally unrelated material.
    train = (x // 32 + y // 32) % 5 != 0
    if train.sum() < 150 or (~train).sum() < 30:
        return filled
    valid = train.copy()
    for _ in range(3):
        model, _, rank, _ = np.linalg.lstsq(inputs[valid], colors[valid], rcond=None)
        if rank < inputs.shape[1]:
            return filled
        residual = np.abs(inputs @ model - colors).max(axis=1)
        valid = train & (residual <= max(4.0, np.quantile(residual[train], 0.88)))
    if (residual[~train] <= 5.0).mean() < 0.95:
        return filled
    # Evaluate the smooth field on a coarse grid; retain the generated texture.
    gx = np.linspace(0, width - 1, min(100, width))
    gy = np.linspace(0, height - 1, min(100, height))
    field = cv2.resize(
        (terms(*np.meshgrid(gx, gy)) @ model).astype(np.float32), (width, height)
    )
    rgb = np.array(filled)
    low = cv2.GaussianBlur(rgb, (0, 0), 4)
    diff = field - low
    if np.quantile(np.abs(diff[~known]), 0.9) > 32:
        return filled
    result = np.clip(rgb + diff, 0, 255).astype(np.uint8)
    if texture[known].sum() < 300:
        return Image.fromarray(result)
    periods = [_repeat_period(texture, known, a) for a in (0, 1)]
    if None not in periods:
        py, px = periods
        yy, xx = np.indices(known.shape)
        phase = (yy % py) * px + xx % px
        evidence = np.bincount(phase[known], minlength=py * px)
        strokes = np.bincount(phase[texture & known], minlength=py * px)
        accepted = (evidence >= 5) & (strokes > evidence * 0.8)
        # Isolated details such as lettering cannot create repeated strokes.
        if 0 < accepted.mean() < 0.15:
            samples = known & accepted[phase]
            idx = phase[samples]
            values = original[samples]
            order = np.argsort(idx)
            keys, starts = np.unique(idx[order], return_index=True)
            palette = np.zeros((py * px, 3), np.uint8)
            for key, group in zip(keys, np.split(values[order], starts[1:])):
                colour = np.median(group, axis=0)
                if (np.max(np.abs(group - colour), axis=1) < 8).mean() > 0.85:
                    palette[key] = colour
                else:
                    accepted[key] = False
            replace = ~known & accepted[phase]
            result[replace] = palette[phase[replace]]
    return Image.fromarray(result)


def repeat_vertical_panels(rgb, surface, planned, removal, visible=None):
    """Recover repeating architecture from at least two same-phase source samples."""
    import numpy as np

    h, w = planned.shape
    edge = np.zeros((h, w), bool)
    edge[:, 1:] = np.max(abs(rgb[:, 1:].astype(np.int16) - rgb[:, :-1]), axis=2) > 18
    known = (~planned).copy()
    known[:, 1:] &= ~planned[:, :-1]
    out = surface.copy()
    for top in range(0, h, 20):
        sl = slice(top, min(h, top + 20))
        edges = edge[sl]
        vis = known[sl]
        if (edges & vis).sum() < 45 or not planned[sl].any():
            continue
        best = None
        highest = 0.80
        for shift in range(7, min(164, w // 3)):
            shared = vis[:, :-shift] & vis[:, shift:]
            l = edges[:, :-shift] & shared
            r = edges[:, shift:] & shared
            active = l | r
            if active.sum() < 40 or np.unique(np.nonzero(l & r)[1]).size < 3:
                continue
            score = (l & r).sum() / active.sum()
            if score > highest + 0.012:
                best = shift
                highest = score
        if best is None:
            continue
        orig = rgb[sl]
        missing = planned[sl]
        candidates = []
        for k in range(1, min(8, w // best)):
            for offset in (-best * k, best * k):
                possible = np.roll(~missing, offset, axis=1)
                if offset > 0:
                    possible[:, :offset] = False
                else:
                    possible[:, offset:] = False
                candidates.append((np.roll(orig, offset, axis=1), possible))
        remaining = missing & removal[sl]
        for n, (data, ok) in enumerate(candidates):
            check = remaining & ok
            if not check.any():
                continue
            votes = np.zeros_like(check)
            for other, ok2 in candidates[n + 1 :]:
                votes |= ok2 & np.all(data == other, axis=2)
            take = check & votes
            out[sl][take] = data[take]
            remaining[take] = False
    changed = np.any(out != surface, axis=2)
    if changed.any():
        import cv2

        evidence = ~planned if visible is None else (visible | ~planned)
        # A repeating window on either side does not prove one exists behind
        # the figure. Test the proposed and existing materials in the target
        # column; with no local evidence, keep the original two-donor rule.
        kernel = np.ones((max(9, min(181, (h // 3) | 1)), 5), np.uint8)
        anchored = np.zeros_like(changed)
        preferred = np.zeros_like(changed)
        colours, counts = np.unique(
            rgb[::3, ::3][evidence[::3, ::3]], axis=0, return_counts=True
        )
        for index in np.argsort(counts)[-24:]:
            c = colours[index]
            pixels = evidence & (rgb == c).all(2)
            near = cv2.dilate(pixels.astype(np.uint8), kernel).astype(bool)
            anchored |= near & (out == c).all(2)
            preferred |= near & (surface == c).all(2)
        reject = changed & preferred & ~anchored
        out[reject] = surface[reject]
    return out


def protect_measured_material(
    source, lower, initial, surface, visible, removal, opaque
):
    """Resolve illumination and uniform paint using visible samples of the same material."""
    import cv2
    import numpy as np

    active = removal & ~visible
    if not active.any():
        return surface
    samples = source[::4, ::4][visible[::4, ::4]]
    if len(samples) < 100:
        return surface
    colors, counts = np.unique(samples, axis=0, return_counts=True)
    if np.sort(counts)[-16:].sum() < len(samples) * 0.72:
        return surface
    visible_density = [
        cv2.boxFilter(visible.astype(np.float32), -1, (side, side))
        for side in (49, 137)
    ]
    result = surface.copy()
    # A translucent effect leaves the substrate measurable. Opaque objects
    # instead require agreement between the inpainted base and exposed material.
    y, x = np.nonzero(active & ~opaque)
    target = lower[y, x].astype(np.int16)
    closest = np.full(len(y), np.inf, np.float32)
    plate = initial.astype(np.int16)
    for index in np.argsort(counts)[-24:]:
        if counts[index] < max(12, len(samples) * 0.0007):
            continue
        ink = colors[index]
        native = visible & np.all(source == ink, axis=2)
        if counts[index] >= len(samples) * 0.007:
            agrees = np.max(abs(plate - ink), axis=2) <= 6
            uniform = cv2.boxFilter(agrees.astype(np.float32), -1, (17, 17)) > 0.89
            for side, density in zip((49, 137), visible_density):
                observed = cv2.boxFilter(native.astype(np.float32), -1, (side, side))
                same = (density > 0.08) & (observed > density * 0.91)
                result[active & opaque & agrees & uniform & same] = ink
        error = np.max(abs(target - ink), axis=1)
        if not np.any(error <= 6):
            continue
        dist = cv2.distanceTransform((~native).astype(np.uint8), cv2.DIST_L2, 5)[y, x]
        cost = error + dist * 0.055
        take = (error <= 6) & (dist <= 27) & (cost < closest)
        result[y[take], x[take]] = ink
        closest[take] = cost[take]
    return result
