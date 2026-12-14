// Real frame sequences only. Skins without a matching sequence use their own art.
export function getHeroMotionProfile(src) {
  const match = /^(.*\/heroes\/s1\/[a-z-]+\/1-(arena|portrait))\.webp(?:\?.*)?$/.exec(src || '')
  if (!match) return null
  const portrait = match[2] === 'portrait'
  return { src: `${match[1]}-idle-v10.webp?matte=2`, columns: 6, rows: portrait ? 8 : 4,
    frames: portrait ? 48 : 24, frameMs: portrait ? 104 : 120 }
}

export function drawHeroSprite(context, atlas, index, columns, rows, bottom) {
  const { width, height } = context.canvas
  const sw = atlas.naturalWidth / columns
  const sh = atlas.naturalHeight / rows
  const fit = Math.min(width / sw, height / sh)
  const w = sw * fit, h = sh * fit
  context.clearRect(0, 0, width, height)
  context.drawImage(atlas, index % columns * sw, Math.floor(index / columns) * sh, sw, sh,
    (width - w) / 2, (height - h) * (bottom ? 1 : .5), w, h)
}
