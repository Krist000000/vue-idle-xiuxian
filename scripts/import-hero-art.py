"""Import the five-hero delivery ZIP. Usage: python scripts/import-hero-art.py <zip>."""

import argparse
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from PIL import Image


HEROES = ('shen-zhaoxue', 'zhu-hongling', 'wen-qingheng', 'pei-zhenyue', 'xie-guanxing')
OUTPUT = Path(__file__).resolve().parents[1] / 'public' / 'heroes' / 's1'


def arena_image(source):
    # Align the lower opaque silhouette, rather than the unused original canvas.
    mask = source.getchannel('A').point(lambda alpha: 255 if alpha >= 160 else 0)
    left, top, right, bottom = mask.getbbox()
    foot_band = mask.crop((0, bottom - max(1, round((bottom - top) * .045)), source.width, bottom))
    foot_left, _, foot_right, _ = foot_band.getbbox()
    foot_x = (foot_left + foot_right) / 2
    ratio = min(490 / (bottom - top),
                249 / max(1, foot_x - left, right - foot_x))
    art = source.crop((left, top, right, bottom))
    art = art.resize((round(art.width * ratio), round(art.height * ratio)), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (512, 512))
    canvas.paste(art, (256 - round((foot_x - left) * ratio), 510 - art.height))
    return canvas


def read_art(archive, entries, folder, name, dimensions):
    with archive.open(entries[folder, name]) as entry:
        image = Image.open(BytesIO(entry.read()))
        if image.size != dimensions or image.mode != 'RGBA' or image.getchannel('A').getextrema() != (0, 255):
            raise ValueError(f'Invalid art: {folder}/{name}, {image.size}, {image.mode}')
    return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zip')
    args = parser.parse_args()
    with ZipFile(args.zip) as archive:
        entries = {tuple(n.split('/')[-2:]): n for n in archive.namelist() if n.endswith('.png')}
        for hero in HEROES:
            for realm in range(1, 4):
                source_name = f"{hero.replace('-', '')}_{realm}.png"
                portrait = read_art(archive, entries, '立绘', source_name, (1254, 1881))
                arena = read_art(archive, entries, '演武场_1024', source_name, (1024, 1024))
                destination = OUTPUT / hero
                destination.mkdir(parents=True, exist_ok=True)
                for variant, image, quality in (
                    ('portrait', portrait.resize((900, 1350), Image.Resampling.LANCZOS), 88),
                    ('card', portrait.resize((360, 540), Image.Resampling.LANCZOS), 85),
                    ('arena', arena_image(arena), 88),
                ):
                    image.save(destination / f'{realm}-{variant}.webp', quality=quality, method=3)


if __name__ == '__main__':
    main()
