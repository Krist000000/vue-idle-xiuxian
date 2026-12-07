// 天命词缀系统（策划案第三章一/附录A）：每张卡同时给敌方强化与我方奖励，按难度分档投放。
// enemy/team 为战斗内修饰，reward 为整场挂机结算倍率。同类敌方词条取高值（聚合时 max）。
export const OMENS = [
  { id: 'miasma', name: '瘴疠', tier: 3, enemy: { burnImmuneTicks: 2 }, reward: { classEquipDrop: 0.25 } },
  { id: 'stoneskin', name: '石肤', tier: 3, enemy: { defenseMult: 1.3 }, reward: { enhanceMat: 0.5 } },
  { id: 'swiftshadow', name: '迅影', tier: 3, enemy: { speedMult: 1.25 }, reward: { stone: 0.3 } },
  { id: 'bloodline', name: '血裔', tier: 3, enemy: { lifesteal: 0.15 }, reward: { exp: 0.25 } },
  { id: 'ironwall', name: '铁壁', tier: 3, enemy: { openingShieldPct: 0.2 }, reward: { equipDrop: 0.2 } },
  { id: 'frenzy', name: '狂性', tier: 3, enemy: { lowHpAtkMult: 1.4 }, reward: { crystal: 0.4 } },
  { id: 'armorbreak', name: '蚀甲', tier: 3, enemy: { armorShred: 0.2 }, reward: { washStone: 0.5 } },
  { id: 'colddot', name: '寒毒', tier: 3, enemy: { dotOnHit: 0.03 }, reward: { herb: 0.4 } },
  { id: 'rebirth', name: '回生', tier: 4, enemy: { regenPct: 0.02 }, reward: { petShard: 0.3 } },
  { id: 'resolve', name: '坚志', tier: 4, enemy: { immuneFirstCC: 2 }, reward: { craftCurrency: 0.35 } },
  { id: 'mirror', name: '镜像', tier: 4, enemy: { reflectPct: 0.15 }, reward: { daoShadowTicket: 0.25 } },
  { id: 'thickbreath', name: '厚息', tier: 4, enemy: { skillDmgTakenMult: 0.9 }, reward: { insightPage: 0.2 } },
  { id: 'wildfire', name: '燎原', tier: 4, enemy: { splashPct: 0.25 }, reward: { comboPage: 0.15 } },
  { id: 'spiritlock', name: '锢灵', tier: 4, team: { spiritRegenDelta: -4 }, reward: { exp: 0.4 } },
  { id: 'healbane', name: '蚀愈', tier: 4, team: { healTakenMult: 0.8 }, reward: { stone: 0.45 } },
  { id: 'pressure', name: '重压', tier: 4, team: { speedMult: 0.85 }, reward: { equipDrop: 0.3 } },
  { id: 'thinshield', name: '薄盾', tier: 5, team: { shieldCapMult: 0.25 }, reward: { crystal: 0.5 } },
  { id: 'delay', name: '迟滞', tier: 5, team: { firstCdAdd: 1 }, reward: { enhanceSuccess: 0.05 } },
  { id: 'skyjealous', name: '天妒', tier: 5, enemy: { critBonus: 0.15 }, reward: { immortalDrop: 0.15 } },
  { id: 'spiriteater', name: '噬灵', tier: 5, enemy: { spiritDrain: 8 }, reward: { doubleInsight: 0.1 } },
  { id: 'twins', name: '双生', tier: 5, enemy: { extraCount: 1, statMult: 0.8 }, reward: { allMat: 0.25 } },
  { id: 'throne', name: '王座', tier: 5, enemy: { bossHpMult: 1.5, bossAtkMult: 1.2 }, reward: { bossGuaranteeEquip: true } },
  { id: 'tribcloud', name: '劫云', tier: 5, enemy: { eliteEvery: 5 }, reward: { omenMark: 2 } },
  { id: 'allin', name: '孤注', tier: 5, team: { noHeal: true, atkMult: 1.15 }, reward: { godDrop: 0.1 } }
]
export const OMEN_MAP = Object.fromEntries(OMENS.map(o => [o.id, o]))
export const OMEN_TIER_NAMES = { 3: '凶险', 4: '绝境', 5: '灭世' }

// 按难度抽取 count 张不重复天命（仅投放档位≤难度的卡）
export function rollOmens(difficulty, count, rng = Math.random) {
  const pool = OMENS.filter(o => o.tier <= difficulty)
  const result = []
  const copy = [...pool]
  for (let i = 0; i < count && copy.length; i++) {
    const idx = Math.floor(rng() * copy.length)
    result.push(copy.splice(idx, 1)[0].id)
  }
  return result
}

// 聚合敌方战斗修饰（同类取高），供 heroCombat 读取
export function aggregateOmenEnemy(ids = []) {
  const agg = {}
  const maxKeys = ['defenseMult', 'speedMult', 'lifesteal', 'openingShieldPct', 'lowHpAtkMult', 'armorShred', 'dotOnHit', 'regenPct', 'reflectPct', 'splashPct', 'critBonus', 'spiritDrain', 'bossHpMult', 'bossAtkMult', 'statMult']
  const minKeys = ['skillDmgTakenMult']
  for (const id of ids) {
    const e = OMEN_MAP[id]?.enemy || {}
    for (const k of maxKeys) if (e[k] != null) agg[k] = Math.max(agg[k] ?? 0, e[k])
    for (const k of minKeys) if (e[k] != null) agg[k] = Math.min(agg[k] ?? 1, e[k])
    if (e.burnImmuneTicks) agg.burnImmuneTicks = Math.max(agg.burnImmuneTicks || 0, e.burnImmuneTicks)
    if (e.immuneFirstCC) agg.immuneFirstCC = Math.max(agg.immuneFirstCC || 0, e.immuneFirstCC)
    if (e.extraCount) agg.extraCount = (agg.extraCount || 0) + e.extraCount
    if (e.eliteEvery) agg.eliteEvery = Math.min(agg.eliteEvery || 99, e.eliteEvery)
  }
  return agg
}
// 聚合我方战斗修饰
export function aggregateOmenTeam(ids = []) {
  const agg = {}
  for (const id of ids) {
    const t = OMEN_MAP[id]?.team || {}
    if (t.spiritRegenDelta) agg.spiritRegenDelta = (agg.spiritRegenDelta || 0) + t.spiritRegenDelta
    if (t.healTakenMult != null) agg.healTakenMult = Math.min(agg.healTakenMult ?? 1, t.healTakenMult)
    if (t.speedMult != null) agg.speedMult = Math.min(agg.speedMult ?? 1, t.speedMult)
    if (t.shieldCapMult != null) agg.shieldCapMult = Math.min(agg.shieldCapMult ?? 1, t.shieldCapMult)
    if (t.firstCdAdd) agg.firstCdAdd = (agg.firstCdAdd || 0) + t.firstCdAdd
    if (t.noHeal) agg.noHeal = true
    if (t.atkMult != null) agg.atkMult = Math.max(agg.atkMult ?? 1, t.atkMult)
  }
  return agg
}
// 聚合奖励倍率（加法叠加，最终由调用方 cap）
export function aggregateOmenReward(ids = []) {
  const agg = {}
  for (const id of ids) {
    const r = OMEN_MAP[id]?.reward || {}
    for (const [k, v] of Object.entries(r)) {
      if (typeof v === 'boolean') agg[k] = agg[k] || v
      else agg[k] = (agg[k] || 0) + v
    }
  }
  return agg
}
export function normalizeOmenState(raw = {}) {
  return {
    active: Array.isArray(raw.active) ? raw.active.filter(id => OMEN_MAP[id]).slice(0, 3) : [],
    marks: Math.max(0, Math.floor(Number(raw.marks) || 0)),
    weeklyMarks: Math.max(0, Math.floor(Number(raw.weeklyMarks) || 0))
  }
}