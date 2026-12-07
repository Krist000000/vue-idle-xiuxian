// 战意系统：把「战前决策」交给玩家。
// 每人一套战意配置（释放顺序 + 附加触发条件），战斗内按优先级逐条校验。
// 技能固有条件（灵力/冷却/剑痕≥2/岩势≥2/血量窗口）永远强制保留，玩家只能收紧不能放宽。

// 条件词表：param 为可选数值参数；group 用于 UI 分组
export const INTENT_CONDITIONS = Object.freeze([
  { id: 'always', label: '无条件（轮到即放）', group: 'basic' },
  { id: 'ally_below', label: '队友血量低于', group: 'team', param: { key: 'pct', label: '%', min: 10, max: 90, step: 5, def: 70 } },
  { id: 'self_below', label: '自身血量低于', group: 'self', param: { key: 'pct', label: '%', min: 10, max: 90, step: 5, def: 50 } },
  { id: 'enemy_burns_ge', label: '目标灼烧层数≥', group: 'enemy', param: { key: 'n', label: '层', min: 1, max: 6, step: 1, def: 2 } },
  { id: 'self_marks_ge', label: '自身剑痕≥', group: 'self', param: { key: 'n', label: '痕', min: 1, max: 4, step: 1, def: 2 } },
  { id: 'self_resolve_ge', label: '自身岩势≥', group: 'self', param: { key: 'n', label: '层', min: 1, max: 4, step: 1, def: 2 } },
  { id: 'enemy_shielded', label: '目标有护盾', group: 'enemy' },
  { id: 'enemy_broken', label: '目标处于破盾易伤', group: 'enemy' },
  { id: 'formation_active', label: '落枢阵生效中', group: 'team' },
  { id: 'enemy_weakened', label: '目标被削弱', group: 'enemy' },
  { id: 'round_ge', label: '回合数≥', group: 'basic', param: { key: 'n', label: '回合', min: 1, max: 20, step: 1, def: 3 } },
  { id: 'enemy_below', label: '目标血量低于', group: 'enemy', param: { key: 'pct', label: '%', min: 10, max: 90, step: 5, def: 40 } },
  { id: 'ally_shielded_count_lt', label: '全队有盾人数<', group: 'team', param: { key: 'n', label: '人', min: 1, max: 5, step: 1, def: 3 } },
  { id: 'enemy_is_boss', label: '目标是首领', group: 'enemy' },
  { id: 'self_no_shield', label: '自身无护盾', group: 'self' },
  { id: 'enemy_count_ge', label: '敌方存活数量≥', group: 'enemy', param: { key: 'n', label: '个', min: 1, max: 5, step: 1, def: 2 } }
])

export const INTENT_CONDITION_MAP = Object.freeze(Object.fromEntries(INTENT_CONDITIONS.map(c => [c.id, c])))

export const DEFAULT_INTENT = Object.freeze({ mode: 'rotate', order: [], rules: [] })

// 预设套数按大境界解锁：出窍(realm1)=1 / 化神(realm2)=2 / 返虚(realm3)=3
export function getIntentPresetLimit(unlockedRealm = 0) {
  if (unlockedRealm >= 3) return 3
  if (unlockedRealm >= 2) return 2
  if (unlockedRealm >= 1) return 1
  return 0
}

function clampParam(cond, value) {
  const def = cond?.param
  if (!def) return undefined
  const n = Number(value)
  if (!Number.isFinite(n)) return def.def
  return Math.max(def.min, Math.min(def.max, Math.round(n / def.step) * def.step))
}

// 校验并规范化一套战意配置；非法条件/参数回退默认
export function normalizeIntent(raw) {
  if (!raw || typeof raw !== 'object') return { mode: 'rotate', order: [], rules: [] }
  const mode = raw.mode === 'priority' ? 'priority' : 'rotate'
  const order = Array.isArray(raw.order) ? raw.order.filter(id => typeof id === 'string') : []
  const rules = Array.isArray(raw.rules) ? raw.rules.map(rule => {
    if (!rule || typeof rule !== 'object') return null
    const cond = INTENT_CONDITION_MAP[rule.cond] ? rule.cond : 'always'
    const def = INTENT_CONDITION_MAP[cond]
    const out = { skillId: String(rule.skillId || ''), cond }
    if (def.param) out.param = clampParam(def, rule.param)
    return out.skillId ? out : null
  }).filter(Boolean) : []
  return { mode, order, rules }
}

// 评估单条附加条件。snapshot 由战斗引擎构建（见 heroCombat.buildIntentSnapshot）
export function evaluateIntentCondition(cond, param, snap) {
  switch (cond) {
    case 'always': return true
    case 'ally_below': return snap.allies.some(a => a.hpPct * 100 < (param ?? 70))
    case 'self_below': return snap.selfHpPct * 100 < (param ?? 50)
    case 'enemy_burns_ge': return snap.enemyBurns >= (param ?? 2)
    case 'self_marks_ge': return snap.selfMarks >= (param ?? 2)
    case 'self_resolve_ge': return snap.selfResolve >= (param ?? 2)
    case 'enemy_shielded': return snap.enemyShielded
    case 'enemy_broken': return snap.enemyBroken
    case 'formation_active': return snap.formationActive
    case 'enemy_weakened': return snap.enemyWeakened
    case 'round_ge': return snap.round >= (param ?? 3)
    case 'enemy_below': return snap.enemyHpPct * 100 < (param ?? 40)
    case 'ally_shielded_count_lt': return snap.allyShieldedCount < (param ?? 3)
    case 'enemy_is_boss': return snap.enemyIsBoss
    case 'self_no_shield': return !snap.selfShielded
    case 'enemy_count_ge': return snap.enemyCount >= (param ?? 2)
    default: return true
  }
}

// 分享码：base64(JSON)，仅含配置不含账号信息
export function encodeIntent(intent) {
  try {
    return btoa(unescape(encodeURIComponent(JSON.stringify(normalizeIntent(intent)))))
  } catch { return '' }
}
export function decodeIntent(code) {
  try {
    return normalizeIntent(JSON.parse(decodeURIComponent(escape(atob(String(code).trim())))))
  } catch { return null }
}