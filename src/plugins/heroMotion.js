export function getHeroMotionProfile(src) {
  const match = /^(.*\/heroes\/s1\/[a-z-]+\/1-(arena|portrait))\.webp(?:\?.*)?$/.exec(src || '')
  return match ? `${match[1]}-idle-v6.webp` : null
}

export function drawHeroSprite(context, atlas, index, columns, rows, bottom) {
  const { width, height } = context.canvas
  const cellWidth = atlas.naturalWidth / columns
  const cellHeight = atlas.naturalHeight / rows
  const fit = Math.min(width / cellWidth, height / cellHeight)
  const w = cellWidth * fit
  const h = cellHeight * fit
  context.clearRect(0, 0, width, height)
  context.drawImage(atlas, index % columns * cellWidth, Math.floor(index / columns) * cellHeight, cellWidth, cellHeight,
    (width - w) / 2, (height - h) * (bottom ? 1 : .5), w, h)
}
