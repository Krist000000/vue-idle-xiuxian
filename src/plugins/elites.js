// 精英词缀：小怪从纯数值检定变成机制检定。
// 生成普通敌人时按难度概率 roll 一条词缀；词缀=属性修正+特殊机制标记(entity.elite)。
// 机制类效果（反噬/回春/狂暴/护体/封灵/坚韧）在 heroCombat 的 beginRound/afterHit 中结算。

export const ELITE_AFFIXES = Object.freeze([
  { id: 'stoneskin', name: '石肤', counter: 'sword', desc: '防御+50%，受暴击伤害-20%',
    mods: { defense: 1.5, critDamageReduceAdd: 0.2 } },
  { id: 'swift', name: '迅捷', counter: 'tactician', desc: '速度+40%，闪避+15%',
    mods: { speed: 1.4, dodgeRateAdd: 0.15 } },
  { id: 'regen', name: '回春', counter: 'blade', desc: '每回合回复 3% 最大生命',
    mods: {}, perRound: 'regen' },
  { id: 'reflect', name: '反噬', counter: 'shield', desc: '受直击时反弹 12% 伤害给攻击者',
    mods: {}, onHit: 'reflect' },
  { id: 'healdown', name: '蚀疗', counter: 'herb', desc: '开战全队受治疗-25%（光环）',
    mods: {}, aura: 'healdown' },
  { id: 'berserk', name: '狂暴', counter: 'herb', desc: '生命<40%时攻击+35%；每回合攻击+3%（上限30%）',
    mods: {}, perRound: 'berserk' },
  { id: 'shieldguard', name: '护体', counter: 'sword', desc: '开战获 20% 最大生命护盾，破盾后 3 回合重获',
    mods: {}, perRound: 'shieldguard' },
  { id: 'spiritseal', name: '封灵', counter: 'tactician', desc: '开战全队灵力回复-4（光环）',
    mods: {}, aura: 'spiritseal' },
  { id: 'lifesteal', name: '汲血', counter: 'shield', desc: '攻击附带 20% 吸血',
    mods: { vampireRateAdd: 0.2 } },
  { id: 'tenacity', name: '坚韧', counter: 'blade', desc: '免疫削弱与眩晕，受持续伤害-30%',
    mods: {}, immune: 'tenacity' }
])

export const ELITE_MAP = Object.freeze(Object.fromEntries(ELITE_AFFIXES.map(e => [e.id, e])))

// 各难度精英出现概率（按 zones.js 数字难度：3凶险/4绝境/5灭世/6轮回/7天劫/8天道）
const ELITE_CHANCE = { 1: 0, 2: 0, 3: 0.10, 4: 0.25, 5: 0.40, 6: 0.50, 7: 0.65, 8: 1 }

export function rollEliteAffix(difficulty, rng = Math.random) {
  const chance = ELITE_CHANCE[difficulty] ?? 0
  if (rng() >= chance) return null
  const idx = Math.floor(rng() * ELITE_AFFIXES.length)
  return ELITE_AFFIXES[idx].id
}

// 把词缀应用到敌人实体：属性修正 + 标记 + 开战护盾/光环
export function applyEliteToEntity(entity, affixId) {
  if (!affixId || !ELITE_MAP[affixId]) return
  const affix = ELITE_MAP[affixId]
  entity.elite = affixId
  entity.eliteName = affix.name
  const m = affix.mods || {}
  if (m.defense) entity.stats.defense = Math.floor(entity.stats.defense * m.defense)
  if (m.speed) entity.stats.speed = Math.floor(entity.stats.speed * m.speed)
  if (m.critDamageReduceAdd) entity.stats.critDamageReduce = Math.min(0.9, (entity.stats.critDamageReduce || 0) + m.critDamageReduceAdd)
  if (m.dodgeRateAdd) entity.stats.dodgeRate = Math.min(0.9, (entity.stats.dodgeRate || 0) + m.dodgeRateAdd)
  if (m.vampireRateAdd) entity.stats.vampireRate = Math.min(0.9, (entity.stats.vampireRate || 0) + m.vampireRateAdd)
  // 开战护盾（护体）
  if (affix.perRound === 'shieldguard') {
    entity.addBuff({ type: 'shield', value: Math.max(1, Math.floor(entity.stats.maxHealth * 0.2)), duration: 99, source: entity.name, sourceId: 'elite' })
    entity.eliteShieldCooldown = 0
  }
  // 狂暴累计层数
  if (affix.perRound === 'berserk') entity.eliteBerserkStacks = 0
}

// 精英词缀掉落加成倍率（装备掉率×1.8 在结算处乘）
export const ELITE_DROP_MULT = 1.8