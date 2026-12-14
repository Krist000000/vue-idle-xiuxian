"""Bake transparent sprite atlases from the shipped art (Pillow + numpy)."""
from pathlib import Path

import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[1] / 'public/heroes/s1'
SWORD_ART = Path(__file__).resolve().parent / 'hero-art/huifeng'
IDLE_ROWS = 4
IDLE_COLS = 6


def smooth(a, b, value):
    t = np.clip((value - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def sample(image, x, y):
    """Bilinear sample in premultiplied alpha so moving edges stay clean."""
    source = np.asarray(image.convert('RGBa'), dtype=np.float32)
    height, width = source.shape[:2]
    x = np.clip(x, 0, width - 1)
    y = np.clip(y, 0, height - 1)
    x0, y0 = x.astype(int), y.astype(int)
    x1, y1 = np.minimum(x0 + 1, width - 1), np.minimum(y0 + 1, height - 1)
    dx, dy = (x - x0)[..., None], (y - y0)[..., None]
    row0 = (1 - dx) * source[y0, x0] + dx * source[y0, x1]
    row1 = (1 - dx) * source[y1, x0] + dx * source[y1, x1]
    return Image.fromarray(np.round((1 - dy) * row0 + dy * row1).astype('uint8'), 'RGBa').convert('RGBA')


def zero_transparent(image):
    """Drop residual colour under fully transparent pixels.

    Keeps the atlas from leaking a grey/white fringe when the decoder
    unpremultiplies or composites the semi-transparent silhouette edge.
    """
    arr = np.asarray(image.convert('RGBA')).copy()
    arr[arr[..., 3] == 0, :3] = 0
    return Image.fromarray(arr, 'RGBA')


def atlas(frames, path, columns, *, lossless=False):
    width, height = frames[0].size
    rows = (len(frames) + columns - 1) // columns
    sheet = Image.new('RGBA', (width * columns, height * rows))
    for i, frame in enumerate(frames):
        sheet.paste(frame, (i % columns * width, i // columns * height))
    sheet = zero_transparent(sheet)
    sheet.save(path, quality=83, method=5, lossless=lossless)


# (centre x, centre y, radius x, radius y, peak horizontal travel, delay).
# These are hand-placed over loose fabric only, separately for each crop.
# In particular Shen's grip, sword, and the inner dark outfit stay outside.
LOOSE_FABRIC = {
    'shen-zhaoxue': {
        'arena': ((.380, .691, .072, .119, .027, .18), (.643, .686, .069, .102, .022, .32)),
        'portrait': ((.382, .657, .086, .137, .028, .18), (.693, .655, .095, .118, .024, .32)),
    },
    'zhu-hongling': {
        'arena': ((.504, .512, .068, .088, .022, .20), (.687, .548, .076, .083, .026, .33)),
        'portrait': ((.432, .464, .105, .092, .022, .20), (.699, .490, .102, .095, .029, .31)),
    },
    'wen-qingheng': {
        'arena': ((.388, .605, .050, .100, .024, .22), (.688, .587, .046, .089, .020, .34)),
        'portrait': ((.374, .499, .071, .113, .026, .22), (.656, .542, .063, .109, .024, .34)),
    },
    'pei-zhenyue': {
        'arena': ((.157, .698, .058, .099, .013, .26),),
        'portrait': ((.269, .744, .094, .153, .017, .27),),
    },
    'xie-guanxing': {
        'arena': ((.347, .733, .065, .088, .022, .21), (.695, .734, .069, .085, .021, .32)),
        'portrait': ((.217, .715, .121, .104, .024, .22), (.808, .697, .103, .112, .025, .34)),
    },
}

# Free strands only: keep the hairline, face, and tied roots out of the masks.
HAIR_TIPS = {
    'shen-zhaoxue': {
        'arena': ((.385, .277, .064, .073, .031, .11),),
        'portrait': ((.655, .235, .084, .101, .036, .12),),
    },
    'zhu-hongling': {
        'arena': ((.640, .282, .066, .089, .027, .12),),
        'portrait': ((.659, .245, .077, .088, .031, .12),),
    },
    'wen-qingheng': {
        'arena': ((.426, .403, .056, .105, .028, .11),),
        'portrait': ((.378, .289, .061, .106, .027, .13),),
    },
    'pei-zhenyue': {'arena': (), 'portrait': ()},
    'xie-guanxing': {
        'arena': ((.420, .285, .054, .077, .025, .12),),
        'portrait': ((.414, .281, .066, .084, .028, .12),),
    },
}


# Centre-line masks cover the sword/scabbard and the adjoining hand. Widths
# include the edge pixels so no part of the object follows a cloth patch.
SHEN_RIGID = {
    'arena': (((.27, .36), (.32, .58), .053), ((.58, .40), (.78, .53), .080)),
    'portrait': (((.038, .76), (.345, .45), .060), ((.59, .42), (.94, .59), .070)),
}


def bake_idle(source, *, revision='v7', rows=IDLE_ROWS):
    art = zero_transparent(Image.open(source).convert('RGBA'))
    art.thumbnail((340, 510) if 'portrait' in source.name else (256, 256), Image.Resampling.LANCZOS)
    art = zero_transparent(art)
    width, height = art.size
    y, x = np.indices((height, width), dtype=float)
    u, v = x / width, y / height
    hero = source.parent.name
    crop = source.stem.split('-')[1]
    center = .34 if hero == 'pei-zhenyue' and crop == 'arena' else .51
    # Keep the slight breath around the chest only, clear of hands and gear.
    chest_y = .31 if crop == 'arena' else .24
    chest = soft_region(u, v, center, chest_y, .095, .086)
    fabric = [(soft_region(u, v, cx, cy, rx * 1.12, ry), travel * 1.55, delay)
              for cx, cy, rx, ry, travel, delay in LOOSE_FABRIC[hero][crop]]
    hair = [(soft_region(u, v, cx, cy, rx, ry), travel, delay)
            for cx, cy, rx, ry, travel, delay in HAIR_TIPS[hero][crop]]
    flexible = np.ones_like(u)
    if hero == 'shen-zhaoxue':
        for start, end, radius in SHEN_RIGID[crop]:
            flexible *= 1 - rigid_region(u, v, start, end, radius)
    frames = []
    for i in range(rows * IDLE_COLS):
        t = i / (rows * IDLE_COLS)
        breath = smooth(.03, .53, t) * (1 - smooth(.62, .91, t))
        move_x = .035 * breath * (u - center) * chest
        lift = .015 * breath * chest
        for region, travel, delay in fabric:
            phase = (t - delay) * 2 * np.pi
            move_x += travel * np.sin(phase) * region
            lift += travel * .22 * np.sin(phase - .65) * region
        for region, travel, delay in hair:
            phase = (t - delay) * 2 * np.pi
            move_x += travel * np.sin(phase) * region
            lift += travel * .18 * np.sin(phase - .45) * region
        frames.append(sample(art, x - width * move_x * flexible, y + height * lift * flexible))
    # Lossless frames keep even compression from making fixed details shimmer.
    atlas(frames, source.with_name(f'{source.stem}-idle-{revision}.webp'), IDLE_COLS, lossless=True)


def soft_region(u, v, cx, cy, rx, ry):
    distance = np.hypot((u - cx) / rx, (v - cy) / ry)
    return 1 - smooth(.22, 1, distance)


def rigid_region(u, v, start, end, radius):
    x, y = u - start[0], v - start[1]
    dx, dy = end[0] - start[0], end[1] - start[1]
    along = np.clip((x * dx + y * dy) / (dx * dx + dy * dy), 0, 1)
    distance = np.hypot(x - dx * along, y - dy * along)
    return 1 - smooth(radius, radius + .025, distance)


# Source landmarks: crown, face, collar, belt, knees, soles, and grip.
LANDMARKS = {
    'idle': [(270, 35), (282, 83), (264, 112), (257, 232), (233, 339), (274, 345), (255, 508), (250, 472), (294, 210)],
    'sheathed': [(160, 49), (194, 112), (184, 148), (183, 294), (102, 451), (280, 446), (36, 604), (344, 613), (225, 282)],
    'slash': [(212, 38), (249, 103), (235, 139), (221, 308), (143, 457), (266, 432), (104, 577), (333, 613), (294, 177)],
    'sheathe': [(177, 39), (208, 107), (199, 144), (188, 301), (168, 473), (193, 473), (163, 581), (221, 630), (241, 266)],
}

# Uniform scale, belt x, and planted baseline in a 512-pixel reference cell.
REGISTRATION = {'idle': (1, 257, 508), 'sheathed': (.77, 247, 508),
                'slash': (.80, 280, 508), 'sheathe': (.78, 259, 508)}


def bake_sword(root):
    size = 384
    y, x = np.indices((size, size), dtype=float)
    scale = size / 512
    poses = {}
    points = {}
    for name, (factor, core_x, ground_y) in REGISTRATION.items():
        source = Image.open(root / '1-arena.webp' if name == 'idle' else SWORD_ART / f'{name}.webp')
        landmarks = np.asarray(LANDMARKS[name], dtype=float)
        offset = np.asarray([core_x - factor * landmarks[3, 0], ground_y - factor * max(landmarks[6:8, 1])])
        points[name] = (landmarks * factor + offset) * scale
        # Padding keeps sampling outside the original image transparent.
        padded = Image.new('RGBA', (source.width + 4, source.height + 4))
        padded.paste(source, (2, 2))
        poses[name] = sample(padded, (x / scale - offset[0]) / factor + 2, (y / scale - offset[1]) / factor + 2)

    def warp(name, anchors, weights, total):
        offsets = (points[name] - anchors)[:, None, None, :]
        dx, dy = np.sum(weights[..., None] * offsets, axis=0).transpose(2, 0, 1) / total
        return np.asarray(sample(poses[name], x + dx, y + dy).convert('RGBa'), dtype=float)

    def tween(a, b, t):
        if t == 0:
            return poses[a]
        if t == 1:
            return poses[b]
        anchors = points[a] * (1 - t) + points[b] * t
        distance = (x - anchors[:, 0, None, None]) ** 2 + (y - anchors[:, 1, None, None]) ** 2
        weights = 1 / (distance + 60) ** 1.7
        total = np.sum(weights, axis=0)
        first = warp(a, anchors, weights, total)
        second = warp(b, anchors, weights, total)
        mixed = first * (1 - t) + second * t
        # Tighten partially overlapping silhouettes before unpremultiplying.
        # This avoids the large semi-transparent double body of a crossfade.
        coverage = mixed[..., 3:4] / 255
        edge = .29 * 4 * t * (1 - t)
        solid = np.clip((coverage - edge) / (1 - edge * 2), 0, 1)
        mixed *= solid / np.maximum(coverage, 1 / 255)
        return Image.fromarray(np.clip(np.round(mixed), 0, 255).astype('uint8'), 'RGBa').convert('RGBA')

    sequence = [tween('idle', 'sheathed', t) for t in (0, .18, .43, .69, .88, 1)]
    sequence += [tween('sheathed', 'slash', t) for t in (.27, .74, 1)]
    sequence += [tween('slash', 'sheathe', t) for t in (.19, .40, .63, .84, 1)]
    sequence += [tween('sheathe', 'idle', t) for t in (.24, .52, .78, 1)]
    atlas(sequence, root / '1-huifeng-v5.webp', 6)


if __name__ == '__main__':
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('kind', choices=('sword',), default='sword', nargs='?')
    args = parser.parse_args()
    bake_sword(ROOT / 'shen-zhaoxue')
