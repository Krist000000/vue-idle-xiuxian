export const SWORD_RELEASE = .405
export const SWORD_IMPACT = .47
export const isSwordMotionArt = src => /\/shen-zhaoxue\/1-arena\.webp(?:\?.*)?$/.test(src || '')
export const swordAtlas = src => isSwordMotionArt(src) ? src.replace(/1-arena\.webp(?:\?.*)?$/, '1-huifeng-v5.webp') : undefined

// Frames start and end on the original stance. Anticipation and settling
// get more screen time than the swing itself.
const swordFrameTimes = [0, .035, .08, .125, .17, .22, .38, SWORD_RELEASE, .435,
  .54, .59, .64, .695, .75, .81, .865, .915, .97]

export function swordFrameAt(progress) {
  const next = swordFrameTimes.findIndex(time => time > progress)
  return next < 0 ? swordFrameTimes.length - 1 : Math.max(0, next - 1)
}

export const clampProgress = value => Math.max(0, Math.min(1, value))
export const swordProgress = (frame, now) => clampProgress((now - frame.startedAt) / frame.step)
