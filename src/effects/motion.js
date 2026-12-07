/**
 * Motion One 轻量 UI 动效（MIT，核心 gzip ~4KB）
 * 适用：面板入场、列表项渐入、按钮脉冲等轻量动效（比 GSAP 更省体积）
 * 文档：https://motion.dev/
 */

/** 渐入上移入场 */
export async function fadeInUp(el, options = {}) {
  const { animate } = await import('motion')
  return animate(el,
    { opacity: [0, 1], transform: ['translateY(10px)', 'translateY(0px)'] },
    { duration: 0.35, ...options })
}

/** 缩放脉冲（可点击提示 / 收益到账） */
export async function pulse(el, options = {}) {
  const { animate } = await import('motion')
  return animate(el,
    { transform: ['scale(1)', 'scale(1.06)', 'scale(1)'] },
    { duration: 0.5, ...options })
}