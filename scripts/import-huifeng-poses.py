"""Key the green pose sheet for the 回锋 draw-slash sprite bake."""
from pathlib import Path
import argparse

import numpy as np
from PIL import Image


def import_poses(sheet):
    source = np.asarray(Image.open(sheet).convert('RGB'), dtype=np.float32)
    red, green, blue = source.transpose(2, 0, 1)
    excess = np.maximum(0, green - np.maximum(red, blue))
    alpha = 1 - np.clip((excess - 14) / 58, 0, 1)
    source[..., 1] -= excess
    # The painted robe and boots reach into the gutters at different heights.
    # Trace the two dividers down the sheet so adjacent poses stay separate.
    x = np.arange(source.shape[1])[None, :]
    y = np.arange(source.shape[0])
    dividers = [
        [(0, 331), (350, 334), (398, 331), (425, 336), (499, 344), (531, 355),
         (560, 345), (615, 346), (645, 350), (680, 362), (735, 372), (835, 373)],
        [(0, 715), (347, 752), (373, 753), (410, 709), (478, 709), (529, 701),
         (610, 697), (722, 708), (799, 711), (835, 711)]
    ]
    boundaries = [np.interp(y, *np.asarray(divider).T)[:, None] for divider in dividers]
    root = Path(__file__).resolve().parent / 'hero-art/huifeng'
    root.mkdir(parents=True, exist_ok=True)
    masks = [x < boundaries[0], (x >= boundaries[0]) & (x < boundaries[1]), x >= boundaries[1]]
    crops = [(0, 376), (324, 758), (695, 1024)]
    for name, mask, (left, right) in zip(('sheathed', 'slash', 'sheathe'), masks, crops):
        rgba = Image.fromarray(np.dstack((source, alpha * mask * 255)).astype('uint8'), 'RGBA')
        rgba.crop((left, 190, right, 835)).save(root / f'{name}.webp', lossless=True, method=5)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sheet', type=Path)
    import_poses(parser.parse_args().sheet)
