"""Restore clean master portraits, then trim background spill without whitening the art.

Run from the project root with the original WebPs in .tools/matte-source.
Motion sheets are processed separately by clean-motion-mattes.py.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


ROOT = Path('public/heroes/s1')
SOURCE = Path('.tools/matte-source')


def clean(image, protect_silver=False):
    rgba = np.array(image.convert('RGBA'))
    rgb = rgba[:, :, :3].astype(np.float32)
    opacity = rgba[:, :, 3]
    low = rgb.min(axis=2)
    chroma = rgb.max(axis=2) - low
    # Restrict the edge pass to pixels already identified as translucent in the
    # source. Opaque pale fabric, face and silver hair are not colour-keyed.
    edge = np.asarray(Image.fromarray(opacity).filter(ImageFilter.MinFilter(3))) < 32
    pale = np.clip((low - 169) / 73, 0, 1) * np.clip((28 - chroma) / 18, 0, 1)
    strength = pale * edge * (opacity < 205)
    if protect_silver:
        strength[:round(image.height * .25)] *= .20
    rgba[:, :, 3] = np.rint(opacity * (1 - strength * .72))
    rgba[rgba[:, :, 3] <= 3] = 0
    return Image.fromarray(rgba)


def main():
    for original in sorted(SOURCE.glob('*/*.webp')):
        hero = original.parent.name
        target = ROOT / hero / original.name
        if not target.is_file():
            raise FileNotFoundError(target)
        if '-idle-' in original.name or '-huifeng-' in original.name:
            continue
        with Image.open(original) as image:
            cleaned = clean(image, protect_silver=(hero == 'shen-zhaoxue'))
        cleaned.save(target, quality=93, method=4, exact=True)
        print(hero, original.name, flush=True)


if __name__ == '__main__':
    if not SOURCE.is_dir():
        raise SystemExit(f'Missing original assets: {SOURCE}')
    main()
