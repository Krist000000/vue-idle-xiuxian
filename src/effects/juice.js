/**
 * GSAP 打击感 / 演出编排（3.13 起全套免费可商用）
 * 适用：屏幕震动、伤害数字、突破成功多段演出
 * 文档：https://gsap.com/docs/v3/
 */

let _gsap = null
/** 拿到 gsap 本体做自定义编排（timeline 等） */
export async function getGsap() {
  if (!_gsap) _gsap = (await import('gsap')).gsap
  return _gsap
}

/** 屏幕/元素震动，幅度随时间衰减。el 建议传战斗区容器 */
export async function shake(el, { intensity = 6, duration = 0.4 } = {}) {
  const gsap = await getGsap()
  const steps = Math.max(4, Math.round(duration * 30))
  const keyframes = []
  for (let i = 0; i < steps; i++) {
    const decay = 1 - i / steps
    keyframes.push({
      x: (Math.random() * 2 - 1) * intensity * decay,
      y: (Math.random() * 2 - 1) * intensity * decay,
      duration: duration / steps,
    })
  }
  keyframes.push({ x: 0, y: 0, duration: duration / steps })
  return gsap.to(el, { keyframes })
}

/**
 * 伤害/收益数字弹出：放大入场 → 上飘淡出 → 自动移除 DOM
 * container 需 position:relative/absolute；x/y 支持 '50%' 或像素值
 */
export async function popNumber(container, text, {
  x = '50%', y = '40%', color = '#fff', crit = false, duration = 0.9,
} = {}) {
  const gsap = await getGsap()
  const el = document.createElement('div')
  el.textContent = text
  el.style.cssText = [
    `position:absolute;left:${x};top:${y}`,
    'transform:translate(-50%,-50%)',
    'pointer-events:none',
    'font-weight:700',
    `color:${color}`,
    `font-size:${crit ? 28 : 18}px`,
    'text-shadow:0 1px 3px rgba(0,0,0,.6)',
    'z-index:99',
    'will-change:transform,opacity',
  ].join(';')
  container.appendChild(el)
  const tl = gsap.timeline({ onComplete: () => el.remove() })
  tl.fromTo(el,
    { scale: crit ? 0.4 : 0.7, opacity: 0 },
    { scale: crit ? 1.4 : 1, opacity: 1, duration: 0.12, ease: 'back.out(3)' })
  tl.to(el, { y: -46, opacity: 0, duration, ease: 'power1.out' }, 0.12)
  return tl
}

/** 突破成功演出：金光脉冲 + 缩放回弹。el 传角色卡/境界面板 */
export async function breakthrough(el, { color = 'rgba(255,215,0,.85)' } = {}) {
  const gsap = await getGsap()
  const tl = gsap.timeline()
  tl.to(el, { scale: 1.06, duration: 0.18, ease: 'power2.out' })
    .to(el, {
      boxShadow: `0 0 42px 10px ${color}`,
      filter: 'brightness(1.35)',
      duration: 0.22,
    }, 0)
    .to(el, { scale: 1, duration: 0.5, ease: 'elastic.out(1,0.45)' }, 0.18)
    .to(el, { boxShadow: '0 0 0px 0px rgba(255,215,0,0)', filter: 'brightness(1)', duration: 0.8 }, 0.5)
  return tl
}