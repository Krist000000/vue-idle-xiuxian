import { MOTION_SPEED } from './motionSpeed.js'

export function getHeroMotionProfile(src) {
  const match = /^(.*\/heroes\/s1\/([a-z-]+)\/1-(arena|portrait))\.webp(?:\?.*)?$/.exec(src || '')
  if (!match) return null
  const [, base, heroId, variant] = match
  // 申昭雪用分层旋转待机；其余四位主角沿用 6×4 呼吸序列帧，保证五人都有动态待机。
  if (heroId === 'shen-zhaoxue') return { src: `${base}-layers.webp`, layers: shenLayers[variant], mode: 'layers' }
  return { src: `${base}-idle-v8.webp`, mode: 'sheet', columns: 6, rows: 4, frames: 24 }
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

export function drawHeroSprite(context, atlas, index, columns, rows, bottom, pose) {
  const { width, height } = context.canvas
  const cellWidth = atlas.naturalWidth / columns
  const cellHeight = atlas.naturalHeight / rows
  const fit = Math.min(width / cellWidth, height / cellHeight)
  const w = cellWidth * fit
  const h = cellHeight * fit
  const x = (width - w) / 2
  const y = (height - h) * (bottom ? 1 : .5)
  context.clearRect(0, 0, width, height)
  context.save()
  if (pose) {
    // 以脚底中心为轴做轻微摆动 + 呼吸缩放 + 上身风摆，让序列帧待机的布料/头发读起来更“活”
    const ox = width / 2
    const oy = y + h
    context.translate(ox, oy)
    context.rotate(pose.rotate || 0)
    if (pose.shear) context.transform(1, 0, pose.shear, 1, 0, 0)
    const scale = pose.scale || 1
    context.scale(scale, scale)
    context.translate(-ox, -oy)
  }
  context.drawImage(atlas, index % columns * cellWidth, Math.floor(index / columns) * cellHeight, cellWidth, cellHeight, x, y, w, h)
  context.restore()
}
