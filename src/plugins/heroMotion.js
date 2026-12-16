import { heroSlot, mediaBinding, mediaFile } from './workshopMedia.js'

export function workshopIdle(binding, portrait) {
  const {options:o,file}=binding
  const frames=portrait?36:24
  return {src:mediaFile(file), columns:6,rows:frames/6,frames,
    frameMs:(o.end-o.start)*1000/frames/o.speed,mirrorLoop:o.mirror}
}
// 仅播放视频原帧。v10 为原版待机；换装视频由 pack_video_idle.py 直接抽帧。
// 不使用由静态图变形生成的 v11，也不跨皮肤借用其他角色的图集。
export function getHeroMotionProfile(src) {
  const slot=/(?:\/heroes\/s1\/|[?&]heroArt=)([\w-]+)\/(\d+)-(arena|portrait)(?:\.webp|$)/.exec(src||'')
  if (slot) {
    const key=heroSlot(slot[1],slot[2],slot[3])
    const idle=mediaBinding(key+'-idle')
    if (idle) return workshopIdle(idle,slot[3]==='portrait')
    // A replacement still must not be covered by an unrelated built-in animation.
    if (mediaBinding(key)) return null
  }
  return builtInIdle(src)
}

export function builtInIdle(src) {
  const match = /^(.*\/heroes\/s1\/(?:shen-zhaoxue|zhu-hongling|wen-qingheng|pei-zhenyue|xie-guanxing)\/([123])-(arena|portrait))\.webp(?:\?.*)?$/.exec(src || '')
  if (!match) return null
  const portrait = match[3] === 'portrait'
  if (match[2] === '1') return { src: `${match[1]}-idle-v10.webp?matte=3`, columns: 6, rows: portrait ? 8 : 4,
    frames: portrait ? 48 : 24, frameMs: portrait ? 104 : 120 }
  return { src: `${match[1]}-video-v1.webp`, columns: 6, rows: portrait ? 6 : 4,
    frames: portrait ? 36 : 24, frameMs: portrait ? 70 : 105, mirrorLoop: true }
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
