"""Repair the alpha of the original video frames. Requires Pillow and numpy."""
from io import BytesIO
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1] / 'public/heroes/s1'
# Seed windows for gaps between moving locks, sleeves and trailing cloth. Only
# connected matte islands with a neutral core in these windows may be opened.
WINDOWS = {
    'zhu-hongling': ([(94,73,205,165),(222,68,302,164),(24,160,184,335),(228,162,372,334),
                      (191,292,214,383),(262,370,287,410)],
                     [(10,37,97,117),(121,15,192,85),(90,134,108,184)]),
    'pei-zhenyue': ([(80,102,123,167)], [(72,80,97,122)]),
    'wen-qingheng': ([(0,184,157,266),(86,256,157,380),(251,153,285,220),
                      (195,81,220,101),(277,276,305,360),(149,135,175,177)],
                    [(48,94,78,143),(117,60,141,147)]),
    'xie-guanxing': ([(102,280,139,346),(275,131,301,169),(248,250,276,313),
                      (256,313,315,440),(139,251,151,286)],
                     [(50,94,94,137),(126,98,145,132),(69,159,89,177),(65,49,80,63)]),
    # Do not key the head or silver hair.
    'shen-zhaoxue': ([(65,214,99,268),(292,193,329,235)], [(48,106,76,139)])
}


def expand(mask):
    return np.asarray(Image.fromarray(mask.astype('uint8')).filter(ImageFilter.MaxFilter(3))) > 0


def clean(frame, hero, portrait):
    a = frame[:,:,3]
    rgb = frame[:,:,:3].astype(np.int16)
    low = rgb.min(2)
    chroma = rgb.max(2) - low
    zone = np.zeros_like(a, dtype=bool)
    for x,y,r,b in WINDOWS[hero][0 if portrait else 1]:
        zone[y:b,x:r] = True
    core = zone & (low >= 243) & (chroma <= 11) & (a > 80)
    # The arena frames are half resolution: thinner gaps often have no 3x3
    # interior. Keep the silver highlights protected even on the smaller sheet.
    if hero == 'shen-zhaoxue' or (portrait and hero == 'pei-zhenyue'):
        core = ~expand(~core)
    elif not portrait and hero != 'zhu-hongling':
        core = zone & (low >= 236) & (chroma <= 15) & (a > 80)
    if portrait and hero == 'wen-qingheng':
        # The flat grey background entering from the left is darker than the
        # enclosed gaps. Follow the diagonal of the arm to preserve its edge.
        y,x = np.ogrid[:a.shape[0],:a.shape[1]]
        strip = (y >= 179) & (y < 270) & (x < np.minimum(148, 354-y))
        core |= strip & (low >= 222) & (chroma <= 10) & (a > 0)
        # The swinging sleeve never enters this strip, even at full extension.
        a[172:277,:64] = 0
        # Preserve the outer satin fold. The inner opening only appears when
        # the sleeve swings away from the waist, in two short runs per loop.
        sleeve = (y >= 265) & (y < 381) & (x >= 86) & (x < 158)
        gap = sleeve & (x >= 136) & (low > 239) & (chroma <= 11)
        core[sleeve] = False
        if np.count_nonzero(gap[300:340,148:158] & (a[300:340,148:158] > 90)) >= 15:
            core |= gap & (a > 80)
    if not portrait and hero == 'zhu-hongling':
        # Only open the intermittent gap between the boots on frames where
        # it has a solid white interior, not the trim that runs down each leg.
        gap = zone & (low >= 231) & (chroma <= 17) & (a > 90)
        gap[:134] = False
        core[128:] = (~expand(~gap))[128:]
    if portrait and hero == 'zhu-hongling':
        # The narrow vertical slit is just 1-3 pixels wide on some frames.
        core[292:383,191:214] |= (low[292:383,191:214] > 230) & (chroma[292:383,191:214] <= 16)
    if hero == 'shen-zhaoxue':
        # Confine secondary removal to the two mapped openings below the hair.
        # Blue-tinted strands and the broad white robe remain outside this key.
        core |= zone & (low >= 245) & (chroma <= 6) & (a > 100)
    possible = (low > 222) & (chroma <= 23) & (a > 0)
    if hero == 'shen-zhaoxue':
        possible &= zone & (chroma <= 10) & (low > 231)
    if hero == 'wen-qingheng' and portrait:
        possible[sleeve] &= gap[sleeve]
    for _ in range(10):
        grown = expand(core) & possible
        if np.array_equal(grown,core):
            break
        core = grown
    edge = expand(core) | ((a < 210) & expand(a < 25))
    spill = np.clip((low-154)/79,0,1)*np.clip((48-chroma)/28,0,1)
    strength = np.where(core,1,np.where(edge,spill,0))
    if hero == 'shen-zhaoxue':
        strength[:185 if portrait else 72] = 0
    a[:] = np.rint(a*(1-strength))


def chunks(data):
    i = 12
    while i < len(data):
        n = int.from_bytes(data[i+4:i+8], 'little')
        end = i+8+n+n%2
        yield data[i:i+4],data[i:end]
        i = end


def repair(src, portrait):
    w,h,rows = (400,576,8) if portrait else (200,200,4)
    original = np.asarray(Image.open(src))
    assert original.shape == (rows*h,6*w,4)
    result = original.copy()
    for y in range(0,h*rows,h):
        for x in range(0,w*6,w):
            clean(result[y:y+h,x:x+w],src.parent.name,portrait)
    # Keep the original compressed colour plane byte-for-byte (no re-encoding).
    tmp = BytesIO()
    alpha = Image.fromarray(result[:,:,3])
    blank = Image.new('RGBA',alpha.size)
    blank.putalpha(alpha)
    blank.save(tmp, 'WEBP', method=4)
    new_alpha = dict(chunks(tmp.getvalue()))[b'ALPH']
    body = b'WEBP'+b''.join(new_alpha if tag==b'ALPH' else chunk for tag,chunk in chunks(src.read_bytes()))
    data = b'RIFF'+len(body).to_bytes(4,'little')+body
    check = np.asarray(Image.open(BytesIO(data)))
    assert np.array_equal(result,check)
    assert np.all(check[:,:,3] <= original[:,:,3])
    if src.parent.name == 'shen-zhaoxue':
        head = np.arange(h*rows) % h < (185 if portrait else 72)
        assert np.array_equal(original[head],check[head])
    target = src.with_name(src.stem[:-1]+'10.webp')
    target.write_bytes(data)
    print(src.parent.name,target.name,rows*6,'frames, alpha edits:',np.sum(result[:,:,3]!=original[:,:,3]),flush=True)


if __name__=='__main__':
    for hero in WINDOWS:
        repair(ROOT/hero/'1-portrait-idle-v8.webp',True)
        repair(ROOT/hero/'1-arena-idle-v7.webp',False)
