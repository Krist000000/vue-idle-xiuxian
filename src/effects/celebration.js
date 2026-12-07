/**
 * tsParticles 庆祝特效（MIT）
 * 适用：突破成功、稀有掉落、抽卡出货、节日活动
 * 文档：https://particles.js.org/
 * 独立小包按需加载：confetti / fireworks 各自带引擎，互不牵连
 */

/** 五彩纸屑爆发。origin 为归一化坐标（0~1），返回 Container 可 .stop()/.destroy() */
export async function confetti(options = {}) {
  const { confetti } = await import('@tsparticles/confetti')
  return confetti({
    particleCount: 80,
    spread: 70,
    origin: { x: 0.5, y: 0.6 },
    colors: ['#ffd700', '#ff9d00', '#fff6d5', '#7ec8ff'],
    ticks: 180,
    disableForReducedMotion: true,
    ...options,
  })
}

/** 全屏烟花（持续发射），返回句柄可停止 */
export async function fireworks(options = {}) {
  const { fireworks } = await import('@tsparticles/fireworks')
  return fireworks(options)
}