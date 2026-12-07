import { MOTION_SPEED } from './motionSpeed.js'

// 战斗与立绘用的是两套不同裁剪的图集，文件不同名，不能共用同一个后缀。
const IDLE_ATLAS = { arena: '-idle-v7.webp', portrait: '-idle-v8.webp' }

export function getHeroMotionProfile(src) {
  const match = /^(.*\/heroes\/s1\/([a-z-]+)\/1-(arena|portrait))\.webp(?:\?.*)?$/.exec(src || '')
  if (!match) return null
  const [, base, heroId, variant] = match
  if (variant === 'portrait') {
    // 立绘 = AI 视频烘焙 48 帧（6×8），约 104ms/帧 ≈5s 舒缓循环；真实飘动已含在帧内，不再叠加程序化风场。
    return { src: `${base}-idle-v8.webp`, mode: 'sheet', columns: 6, rows: 8, frames: 48, frameMs: 104, baked: true }
  }
  // arena = 战斗准备待机：小尺寸 24 帧（6×4）AI 视频烘焙，约 120ms/帧；真实微动已含在帧内，不叠加程序化风场。
  return { src: `${base}-idle-v7.webp`, mode: 'sheet', columns: 6, rows: 4, frames: 24, frameMs: 120, baked: true }
}

// Attachment points in the original art. Angles are in radians; no layer scales.
// swing 决定分层摆幅，数值越大发/袖/摆的位移越明显。
const shenLayers = {
  arena: [
    { anchor: [.439, .222], swing: .165, period: 4.1, delay: 0 },
    { anchor: [.392, .601], swing: .125, period: 5.2, delay: .53 },
    { anchor: [.650, .601], swing: .112, period: 5.7, delay: 1.41 }
  ],
  portrait: [
    { anchor: [.722, .137], swing: .125, period: 4.1, delay: 0 },
    { anchor: [.413, .549], swing: .100, period: 5.2, delay: .53 },
    { anchor: [.690, .582], swing: .105, period: 5.7, delay: 1.41 }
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
  const sourceX = index % columns * cellWidth
  const sourceY = Math.floor(index / columns) * cellHeight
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
  if (pose?.wind) {
    drawWindSlices(context, atlas, sourceX, sourceY, cellWidth, cellHeight, x, y, w, h, pose.wind)
  } else {
    context.drawImage(atlas, sourceX, sourceY, cellWidth, cellHeight, x, y, w, h)
  }
  context.restore()
}

// 把整张立绘横向切成若干条带，按条带高度分配“风场”权重。
// 顶部（头顶、发根）钉住不动，越往摆幅越大，衣摆再额外加一档：
// 这样读起来是长发与布料被风带起，而不是整张图或头顶在滑。
const ROOT = .06          // 该高度以上完全不位移
const FREE = .52          // 该高度以下达到满幅
const HEM = .62           // 衣摆额外增幅起点

function windEnvelope(yn) {
  let k = (yn - ROOT) / (FREE - ROOT)
  k = k < 0 ? 0 : k > 1 ? 1 : k
  const base = k * k * (3 - 2 * k)
  let h = (yn - HEM) / (1 - HEM)
  h = h < 0 ? 0 : h > 1 ? 1 : h
  return base * (1 + .55 * h * h * (3 - 2 * h))
}

function drawWindSlices(context, atlas, sx, sy, sw, sh, dx, dy, dw, dh, wind) {
  const slices = wind.slices || 18
  const t = wind.time || 0
  const amp = wind.amp || 0
  const sliceH = sh / slices
  for (let i = 0; i < slices; i++) {
    const yn = (i + .5) / slices
    // 两股不同周期的波叠加并沿身高方向错相，形成自下而上扫过的连续波纹
    const wave = Math.sin(t * 2 * Math.PI / 3.6 + yn * 2.1) * .58
      + Math.sin(t * 2 * Math.PI / 5.9 + yn * 1.15 + 1.7) * .42
    const offset = windEnvelope(yn) * amp * wave * dw
    const top = Math.round(dh * i / slices)
    const bottom = Math.round(dh * (i + 1) / slices)
    context.drawImage(atlas, sx, sy + sliceH * i, sw, sliceH,
      dx + offset, dy + top, dw, bottom - top)
  }
}
