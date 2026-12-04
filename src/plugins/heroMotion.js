import { MOTION_SPEED } from './motionSpeed.js'

export function getHeroMotionProfile(src) {
  const match = /^(.*\/heroes\/s1\/shen-zhaoxue\/1-(arena|portrait))\.webp(?:\?.*)?$/.exec(src || '')
  return match ? { src: `${match[1]}-layers.webp`, layers: shenLayers[match[2]] } : null
}

// Attachment points in the original art. Angles are in radians; no layer scales.
const shenLayers = {
  arena: [
    { anchor: [.439, .222], swing: .115, period: 4.1, delay: 0 },
    { anchor: [.392, .601], swing: .082, period: 5.2, delay: .53 },
    { anchor: [.650, .601], swing: .072, period: 5.7, delay: 1.41 }
  ],
  portrait: [
    { anchor: [.722, .137], swing: .083, period: 4.1, delay: 0 },
    { anchor: [.413, .549], swing: .068, period: 5.2, delay: .53 },
    { anchor: [.690, .582], swing: .073, period: 5.7, delay: 1.41 }
  ]
}

export function drawHeroIdle(context, atlas, layers, seconds, bottom) {
  const { width, height } = context.canvas
  const cellWidth = atlas.naturalWidth / 2
  const cellHeight = atlas.naturalHeight / 2
  const fit = Math.min(width / cellWidth, height / cellHeight)
  const w = cellWidth * fit
  const h = cellHeight * fit
  const x = (width - w) / 2
  const y = (height - h) * (bottom ? 1 : .5)
  context.clearRect(0, 0, width, height)
  context.drawImage(atlas, 0, 0, cellWidth, cellHeight, x, y, w, h)
  for (const [index, { anchor, swing, period, delay }] of layers.entries()) {
    const phase = (seconds * MOTION_SPEED - delay) * 2 * Math.PI / period
    const angle = swing * Math.sin(phase)
    const pivotX = x + anchor[0] * w
    const pivotY = y + anchor[1] * h
    const cell = index + 1
    context.save()
    context.translate(pivotX, pivotY)
    context.rotate(angle)
    context.drawImage(atlas, cell % 2 * cellWidth, Math.floor(cell / 2) * cellHeight, cellWidth, cellHeight,
      x - pivotX, y - pivotY, w, h)
    context.restore()
  }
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
