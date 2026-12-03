"""Prepare transparent stage sprites from local PNG/WebP art or portrait JPEGs.

Opaque sources require an explicit IS-Net (isnet-general-use.onnx) or U2NetP
(u2netp.onnx) model. Inference is offline; no colour-key fallback is used.
The JSON index is consumed at build time so missing art is never requested.
"""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'public/battle/cutouts'
INDEX = ROOT / 'src/data/battle-cutouts.json'


def load_model(path):
    import onnxruntime as ort

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 4
    session = ort.InferenceSession(str(path), sess_options=opts, providers=['CPUExecutionProvider'])
    model_input = session.get_inputs()[0]
    height, width = model_input.shape[-2:]
    is_isnet = path.name == 'isnet-general-use.onnx'
    size = (width, height) if isinstance(width, int) and isinstance(height, int) else ((1024, 1024) if is_isnet else (320, 320))
    mean = np.array([0.5] * 3 if is_isnet else [0.485, 0.456, 0.406], dtype=np.float32)
    std = np.ones(3, dtype=np.float32) if is_isnet else np.array([0.229, 0.224, 0.225], dtype=np.float32)

    def mask(image):
        rgb = np.asarray(image.convert('RGB').resize(size, Image.Resampling.LANCZOS), dtype=np.float32)
        rgb = (rgb / max(float(rgb.max()), 1) - mean) / std
        out = session.run([session.get_outputs()[0].name], {model_input.name: rgb.transpose(2, 0, 1)[None]})[0][0, 0]
        lo, hi = float(out.min()), float(out.max())
        if hi - lo < 1e-5:
            raise ValueError('segmentation returned a flat mask')
        # Suppress residual haze without discarding soft hair and fabric edges.
        matte = np.clip(((out - lo) / (hi - lo) - 0.12) / 0.76, 0, 1)
        return Image.fromarray(np.uint8(matte * 255)).resize(image.size, Image.Resampling.LANCZOS)

    return mask


def resolve_source(source):
    path = Path(source)
    if path.is_file():
        stem = path.stem
        return (f'monsters/{stem}' if path.parent.name == 'monsters' else stem), path
    directory = 'monsters' if source.startswith('monsters/') else 'portraits'
    return source, ROOT / 'public' / directory / f'{path.name}.jpg'


def prepare(source, mask):
    sprite = ImageOps.exif_transpose(Image.open(source)).convert('RGBA')
    existing_alpha = sprite.getchannel('A')
    if existing_alpha.getextrema() == (255, 255):
        if not mask:
            raise ValueError('opaque art requires --model')
        sprite.putalpha(mask(sprite))

    alpha = sprite.getchannel('A')
    bbox = alpha.point(lambda pixel: 255 if pixel >= 28 else 0).getbbox()
    if not bbox:
        raise ValueError('no foreground found')
    solid = np.asarray(alpha) >= 128
    if not 0.04 <= solid.mean() <= 0.89:
        raise ValueError('unexpected foreground coverage; review source manually')
    x0, y0, x1, y1 = bbox
    fringe = 3
    crop = (max(0, x0 - fringe), max(0, y0 - fringe), min(sprite.width, x1 + fringe), min(sprite.height, y1 + fringe))
    sprite = sprite.crop(crop)
    sprite.thumbnail((352, 352), Image.Resampling.LANCZOS)
    return sprite


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sources', nargs='*', help='portrait IDs, monsters/<full-image stem>, or local image paths')
    parser.add_argument('--all', action='store_true', help='also process every base character and monster portrait')
    parser.add_argument('--model', type=Path, help='path to isnet-general-use.onnx or u2netp.onnx')
    args = parser.parse_args()
    sources = [resolve_source(source) for source in args.sources]
    if args.all:
        sources += [(path.stem, path) for path in sorted((ROOT / 'public/portraits').glob('char_[0-9][0-9][0-9].jpg'))]
        monsters = json.loads((ROOT / 'public/monsters/manifest.json').read_text(encoding='utf-8-sig'))
        files = sorted({entry['full'] for entry in monsters.values() if entry.get('full')})
        sources += [(f'monsters/{Path(name).stem}', ROOT / 'public/monsters' / name) for name in files]
    if not sources:
        parser.error('provide image sources or use --all')

    mask = load_model(args.model) if args.model else None
    index = json.loads(INDEX.read_text(encoding='utf-8')) if INDEX.exists() else {}
    failures = 0
    for key, source in sources:
        try:
            sprite = prepare(source, mask)
            target = OUTPUT / f'{key}.webp'
            target.parent.mkdir(parents=True, exist_ok=True)
            sprite.save(target, 'WEBP', quality=86, method=6)
            index[key] = f'{key}.webp'
            print(f'[ok] {key}: {sprite.width}x{sprite.height}', flush=True)
        except (ValueError, OSError) as error:
            print(f'[review] {key}: {error}', flush=True)
            failures += 1
    INDEX.write_text(json.dumps(index, indent=2, sort_keys=True) + '\n', encoding='utf-8')
    return int(failures > 0)


if __name__ == '__main__':
    raise SystemExit(main())
