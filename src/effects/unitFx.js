/**
 * 单位（人物/怪物）特效映射层（pixelfx 代码特效，MIT）
 * 死亡 / 入场 / 召唤 / 拾取等"单位级"一次性演出；调用处直连本模块并动态 import。
 * 与 impactFx（打击瞬间）、BattleStatusFx（持续状态）分工互补。
 */
import { playPixelFx } from './pixelfx.js'
import { buildPalette } from './skillFx.js'

/** 怪物死亡特效：按阶级升级（杂兵魂魄升天 → 精英爆裂 → 首领大爆裂） */
export function pickDeathFx(tier) {
  if (tier === 'boss') return 'explosions/big-explosion'
  if (tier === 'elite') return 'explosions/small-explosion'
  return 'spawn/soul-rise'
}

/** 死亡特效主色：首领赤金、精英紫、杂兵青灰魂魄 */
export function deathColor(tier) {
  if (tier === 'boss') return '#FF6A3D'
  if (tier === 'elite') return '#B06AE0'
  return '#8FB8C9'
}

/** 入场特效：野兽砸地落定、精英/首领震裂地面——不用召唤阵（召唤阵仅留给抽卡） */
export function pickEntranceFx(tier) {
  if (tier === 'boss' || tier === 'elite') return 'nature/quake'
  return 'impacts/ground-slam'
}
/** 入场主色：杂兵用特效自带的土石原色，精英/首领染敌方主色 */
export function entranceColor(tier) {
  if (tier === 'boss') return '#FF6A3D'
  if (tier === 'elite') return '#B06AE0'
  return null
}
/** 抽卡召唤：高星人物/灵宠降临 */
export const SUMMON_FX = 'spawn/summon-rise'
/** 掉落拾取：光柱 + 收束爆闪 */
export const LOOT_FX = 'pickups/loot-beam'
export const COLLECT_FX = 'pickups/collect-burst'

/**
 * 在 fieldEl 内、targetEl（立绘盒 .unit-art 或任意元素）中心播放一次性单位特效，
 * 播完自动移除 canvas。支持 fitHeight 按目标尺寸自适应放大。
 * @param {Element} fieldEl  战场/舞台容器（position:relative）
 * @param {Element} targetEl 目标单位立绘盒
 * @param {string} name      pixelfx 模块名
 * @param {object} opts      { color, fitHeight, scale, yFrac(0顶~1底,默认0.5), once }
 */
export async function playUnitFx(fieldEl, targetEl, name, {
  color, fitHeight, scale = 2, yFrac = 0.5, once = true,
} = {}) {
  if (!fieldEl || !targetEl || !name) return null
  const fr = fieldEl.getBoundingClientRect()
  const tr = targetEl.getBoundingClientRect()
  if (!tr.width || !tr.height) return null
  const canvas = document.createElement('canvas')
  fieldEl.appendChild(canvas)
  const opts = {
    x: `${tr.left - fr.left + tr.width / 2}px`,
    y: `${tr.top - fr.top + tr.height * yFrac}px`,
    once,
  }
  if (fitHeight > 0) opts.fitHeight = fitHeight
  else opts.scale = scale
  try {
    // 不能传 palette:undefined（pixelfx resolveOptions 会崩溃）
    if (color) opts.palette = buildPalette(color)
    const handle = await playPixelFx(canvas, name, opts)
    handle.done.finally(() => canvas.remove())
    return handle
  } catch (e) {
    canvas.remove()
    return null
  }
}