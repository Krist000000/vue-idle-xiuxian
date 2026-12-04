"""Cut movable paint from Shen's original pose into a base and aligned layers."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1] / 'public/heroes/s1/shen-zhaoxue'

# The root of each cut is under a still part of the artwork. The rest follows
# the free edge of the original paint and stays clear of the hand and sword.
CUTS = {
    'arena': (
        ((.460, .206), (.420, .210), (.378, .238), (.343, .276), (.311, .309),
         (.275, .355), (.253, .426), (.322, .427), (.338, .365), (.369, .316),
         (.405, .271), (.451, .237)),
        ((.401, .579), (.364, .585), (.325, .637), (.305, .721), (.320, .811),
         (.345, .881), (.413, .866), (.438, .797), (.425, .739), (.424, .667)),
        ((.656, .581), (.626, .599), (.623, .665), (.637, .727), (.660, .818),
         (.781, .838), (.792, .727), (.755, .667), (.702, .633)),
    ),
    'portrait': (
        ((.710, .103), (.722, .126), (.746, .148), (.776, .190), (.806, .246),
         (.850, .303), (.903, .373), (.943, .445), (.906, .458), (.839, .383),
         (.792, .316), (.748, .272), (.728, .207), (.706, .139)),
        ((.439, .527), (.382, .535), (.350, .589), (.341, .674), (.345, .759),
         (.392, .824), (.441, .828), (.468, .772), (.459, .690), (.443, .613)),
        ((.699, .561), (.652, .569), (.648, .642), (.679, .718), (.728, .824),
         (.850, .844), (.879, .766), (.850, .705), (.777, .642), (.731, .605)),
    ),
}


def export_layers(crop, cuts):
    art = Image.open(ROOT / f'1-{crop}.webp').convert('RGBA')
    art.thumbnail((512, 720), Image.Resampling.LANCZOS)
    colour = np.asarray(art)
    original_alpha = colour[..., 3].astype(float) / 255
    height, width = original_alpha.shape
    base_alpha = original_alpha.copy()
    # Same coordinate space for all layers. This keeps the foot and crop origin
    # identical between the live idle, accessibility fallback, and skill atlas.
    sheet = Image.new('RGBA', (width * 2, height * 2))
    for index, polygon in enumerate(cuts, start=1):
        mask = Image.new('L', art.size)
        ImageDraw.Draw(mask).polygon([(round(x * width), round(y * height)) for x, y in polygon], fill=255)
        coverage = np.asarray(mask.filter(ImageFilter.GaussianBlur(max(1, width * .003)))) / 255
        coverage = np.clip((coverage - .10) / .80, 0, 1)
        layer_alpha = original_alpha * coverage
        # Compensate for compositing the stationary underlap. At zero rotation
        # the layer and base reconstruct the original alpha, including edges.
        base_alpha = (base_alpha - layer_alpha) / np.maximum(1 - layer_alpha, 1e-8)
        # Leave paint underneath the interior seam. Keep this away from the
        # outer silhouette so the still layer cannot show as a second hem.
        seam_radius = max(3, round(width * .019))
        inner = np.asarray(art.getchannel('A').filter(ImageFilter.MinFilter(seam_radius * 2 + 1))) / 255
        seam = np.asarray(mask.filter(ImageFilter.MinFilter(seam_radius * 2 + 1))) / 255
        underlap = inner * (1 - seam) * coverage
        base_alpha = np.maximum(base_alpha, underlap)
        layer = colour.copy()
        layer[..., 3] = np.round(layer_alpha * 255).astype(np.uint8)
        sheet.paste(Image.fromarray(layer), (index % 2 * width, index // 2 * height))

    base = colour.copy()
    base[..., 3] = np.round(np.clip(base_alpha, 0, 1) * 255).astype(np.uint8)
    sheet.paste(Image.fromarray(base), (0, 0))
    sheet.save(ROOT / f'1-{crop}-layers.webp', lossless=True, method=5)


if __name__ == '__main__':
    for crop, cuts in CUTS.items():
        export_layers(crop, cuts)
