/**
 * 打击层特效映射（pixelfx 代码特效，MIT）
 * beat 特征 → impacts 分类特效；调用处直连本模块并动态 import，不走 effects 门面
 */
import { playPixelFx } from './pixelfx.js'
import { buildPalette } from './skillFx.js'

/** beat → pixelfx 模块名；返回 null 表示该 beat 不播命中特效 */
export function pickImpactFx(beat) {
  if (!beat) return null
  if (beat.isDodged) return 'impacts/ricochet'
  if (beat.kind === 'heal') return 'holy/heal'
  if (beat.kind === 'shield') return 'impacts/shield-block'
  if (beat.kind === 'dot') return null // 持续伤害不播命中特效，避免刷屏
  if (beat.kind === 'followup') return 'impacts/hit-flash'
  if (beat.isCrit) return 'impacts/crit-hit'
  if (beat.emphasis === 'heavy') return 'impacts/ground-slam'
  if (beat.kind === 'cast') return 'impacts/impact-frame'
  if (beat.isCombo) return 'impacts/blunt-hit'
  if (beat.shieldAbsorbed > 0) return 'impacts/shield-block'
  return 'impacts/hit-spark'
}

// 普攻 1.1s / 暴击 2s 节流（沿用原战斗节奏，避免连续出手叠满屏）
let lastNormalTs = 0
let lastCritTs = 0
export function impactFxAllowed(beat, now = performance.now()) {
  if (!beat) return false
  if (beat.isCrit) {
    if (now - lastCritTs < 2000) return false
    lastCritTs = now
    return true
  }
  if (beat.kind === 'hit' && !beat.skillName) {
    if (now - lastNormalTs < 1100) return false
    lastNormalTs = now
    return true
  }
  return true
}

/** 震屏分级：暴击 > 重击 > 普攻（轻） */
export function impactShakeLevel(beat) {
  if (!beat || beat.isDodged) return null
  if (beat.isCrit) return { intensity: 7, duration: 0.4 }
  if (beat.emphasis === 'heavy') return { intensity: 4.5, duration: 0.3 }
  if (beat.kind === 'hit' && beat.damage > 0) return { intensity: 1.6, duration: 0.16 }
  return null
}

/** 顿帧时长（毫秒）：暴击 70 / 重击 45，其余不顿 */
export function impactHitStop(beat) {
  if (!beat || beat.isDodged) return 0
  if (beat.isCrit) return 70
  if (beat.emphasis === 'heavy') return 45
  return 0
}

/**
 * 在 fieldEl 内、targetEl 中心播放一次性打击特效，播完自动移除 canvas
 * @param fieldEl 战场容器
 * @param targetEl 受击单位
 * @param beat     当前 beat
 * @param color    属性主色（缺省金色）
 */
export async function playImpactFx(fieldEl, targetEl, beat, { color = '#DAA520' } = {}) {
  const name = pickImpactFx(beat)
  if (!fieldEl || !targetEl || !name) return null
  const fr = fieldEl.getBoundingClientRect()
  const tr = targetEl.getBoundingClientRect()
  if (!tr.width || !tr.height) return null
  const canvas = document.createElement('canvas')
  fieldEl.appendChild(canvas)
  const opts = {
    x: `${tr.left - fr.left + tr.width / 2}px`,
    y: `${tr.top - fr.top + tr.height / 2}px`,
    scale: beat?.isCrit ? 3 : beat?.emphasis === 'heavy' ? 2.6 : 2,
    once: true,
  }
  try {
    // 注意：不能传 palette:undefined，pixelfx resolveOptions 会对 undefined 调 .map 崩溃
    const palette = buildPalette(beat?.isCrit ? '#FFD700' : color)
    if (palette) opts.palette = palette
    const handle = await playPixelFx(canvas, name, opts)
    handle.done.finally(() => canvas.remove())
    return handle
  } catch (e) {
    canvas.remove()
    return null
  }
}
