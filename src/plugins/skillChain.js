// 连招编排：玩家为每名出战角色编排一条有序技能序列（可不编排）。
// 遭遇强敌（首领 / 精英）时，战斗首回合自动注入：
//   - 旧版成员：序列写入 AI 技能轮询队列，按序逐回合施放，放完回归常规轮询；
//   - 五主角：序列转为「优先序」战意（复用 heroCombat 既有 intent 机制），
//     每回合按连招顺序尝试施放（仍受冷却 / 灵力 / 技能条件约束）。
// 连招只收录该角色已装备的主动技能，允许重复收录，上限 SKILL_CHAIN_MAX。
import { SKILL_CHAIN_MAX } from './skillSlots.js'

// 规范化一条连招：剔除非字符串与不在 validIds 内的技能 ID，截断到上限。
// validIds 缺省时不做归属校验（仅做结构清洗）。
export function normalizeSkillChain(raw, validIds = null) {
  if (!Array.isArray(raw)) return []
  const valid = validIds ? new Set(validIds) : null
  const out = []
  for (const id of raw) {
    if (typeof id !== 'string' || !id) continue
    if (valid && !valid.has(id)) continue
    out.push(id)
    if (out.length >= SKILL_CHAIN_MAX) break
  }
  return out
}

// 强敌判定：首领 / 精英词缀 / enemyData 标记，任一命中即视为强敌遭遇。
export function isStrongEnemyEncounter(encounter) {
  if (!encounter) return false
  const enemies = Array.isArray(encounter.enemies) && encounter.enemies.length
    ? encounter.enemies
    : (encounter.enemy ? [encounter.enemy] : [])
  if (enemies.some(e => e && (e.tier === 'boss' || e.tier === 'elite' || e.elite))) return true
  return Boolean(encounter.enemyData?.hasBoss || encounter.enemyData?.isElite)
}

// 主角连招 → 战意优先序（不带条件规则，冷却/灵力/技能条件由 heroCombat 自行约束）
export function chainToIntent(chain) {
  return { mode: 'priority', order: [...chain], rules: [] }
}