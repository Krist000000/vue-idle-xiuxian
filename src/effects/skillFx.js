/**
 * 技能/普攻开源特效映射层（pixelfx 代码特效，MIT）
 * 13 属性系 → pixelfx 特效模块，属性色自动生成调色板（暗部→主色→亮部→白）
 * pixelfx 的 resolveOptions 会把任意长度色带重采样到特效默认长度，通用 5 段即可
 */
import { playPixelFx } from './pixelfx.js'

// 属性系 fx 类型（SkillCinematic 的 SKILL_COLOR_MAP.fx）→ pixelfx 模块名
export const SKILL_PIXEL_MAP = {
  vortex: 'shadow/void-orb',        // 暗系：虚空魔球
  flames: 'fire/flame-pillar',      // 火系：火柱
  lightning: 'lightning/lightning-strike', // 雷系：落雷
  crystal: 'ice/frost-nova',        // 冰系：霜冻新星
  cloud: 'nature/poison-cloud',     // 毒系：毒云
  vines: 'nature/healing-bloom',    // 木系：治愈绽放
  slash: 'melee/sword-slash',       // 剑系：斩击
  spikes: 'nature/earth-spike',     // 土系：岩刺
  tornado: 'nature/tornado',        // 风系：龙卷
  waves: 'water/wave-crash',        // 水系：浪击
  star: 'holy/sunburst',            // 光系：圣光爆发
  impact: 'impacts/crit-hit',       // 战系：重击
  hexagram: 'arcane/magic-circle-cast', // 阵法：施法法阵
  // 高阶技能专用演出。保留与属性系不同的动作轮廓，让后期技能有明确辨识度。
  slashHeavy: 'melee/spin-slash',
  thrust: 'melee/sword-slash',
  skyRend: 'weather/god-rays',
  frostShatter: 'ice/ice-spikes',
  sheath: 'arcane/portal',
  dashWind: 'nature/tornado',
  swordMark: 'arcane/rune-circle',
  guardClang: 'impacts/parry',
  heavySlam: 'impacts/ground-slam',
  groundCrack: 'nature/quake',
  meteor: 'fire/meteor',
  thunderclap: 'lightning/thunderclap',
  starFall: 'arcane/star-fall',
  bigExplosion: 'explosions/big-explosion',
  blackHole: 'shadow/black-hole',
  leafStorm: 'nature/leaf-storm',
  whirlpool: 'water/whirlpool',
  holyPillar: 'holy/holy-pillar',
}

function hexToRgb(hex) {
  const m = String(hex).replace('#', '')
  const n = parseInt(m.length === 3 ? m.split('').map(c => c + c).join('') : m, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b)
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t))
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')
}

/** 由属性主色生成 5 段色带：深暗部 → 暗部 → 主色 → 亮部 → 近白 */
export function buildPalette(color) {
  const c = /^#[0-9a-f]{6}$/i.test(color) ? color : '#DAA520'
  return [mix(c, '#000000', 0.78), mix(c, '#000000', 0.4), c, mix(c, '#ffffff', 0.45), mix(c, '#ffffff', 0.82)]
}

/**
 * 播放技能特效（pixelfx 核心视觉）
 * @param canvas 目标 canvas（绝对定位到 x/y）
 * @param fxType 属性系 fx 类型（vortex/flames/...）
 * @param color  属性主色
 * @param fitHeight 目标显示高度，按舞台自适应
 */
export async function playSkillPixelFx(canvas, fxType, color, { fitHeight = 220, x = '50%', y = '50%', once = true, timeScale = 1 } = {}) {
  const name = SKILL_PIXEL_MAP[fxType] || 'arcane/mana-burst'
  return playPixelFx(canvas, name, { fitHeight, x, y, once, timeScale, palette: buildPalette(color) })
}

/**
 * 普攻命中特效：在 fieldEl 内、targetEl 中心叠加一次性 pixelfx 打击火花
 * 播完自动移除 canvas。crit 用重击特效 + 金色调色板
 */
export async function playHitPixelFx(fieldEl, targetEl, crit = false) {
  if (!fieldEl || !targetEl) return null
  const fr = fieldEl.getBoundingClientRect()
  const tr = targetEl.getBoundingClientRect()
  const canvas = document.createElement('canvas')
  fieldEl.appendChild(canvas)
  const x = `${tr.left - fr.left + tr.width / 2}px`
  const y = `${tr.top - fr.top + tr.height / 2}px`
  try {
    const opts = { x, y, scale: crit ? 3 : 2, once: true }
    // 注意：不能传 palette:undefined，pixelfx resolveOptions 会对 undefined 调 .map 崩溃
    if (crit) opts.palette = buildPalette('#FFD700')
    const handle = await playPixelFx(canvas, crit ? 'impacts/crit-hit' : 'impacts/hit-spark', opts)
    handle.done.finally(() => canvas.remove())
    return handle
  } catch (e) {
    canvas.remove()
    return null
  }
}
