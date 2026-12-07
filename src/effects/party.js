/**
 * party.js 元素级粒子（MIT，gzip < 12KB，零依赖）
 * 适用：按钮点击金色闪光、解锁提示、小范围庆祝
 * 文档：https://party.js.org/
 * 特点：直接传 DOM 元素，粒子从元素位置爆出，自动建 canvas 自动清理
 */

/** 金色闪光（解锁/拾取反馈）。el 为 DOM 元素 */
export async function sparkles(el, options = {}) {
  const { sparkles } = await import('party-js')
  return sparkles(el, options)
}

/** 元素位置纸屑。el 为 DOM 元素 */
export async function partyConfetti(el, options = {}) {
  const { confetti } = await import('party-js')
  return confetti(el, options)
}