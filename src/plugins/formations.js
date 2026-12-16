// 阵势系统：全队站位姿态，收益+代价双向，非纯增益。
// 熟练度：每套独立计数，每 50 场升 1 级（上限 10），每级正向效果 +0.2pp，代价不变。

import { tuneRows } from './balance.js'
export const FORMATIONS = Object.freeze([
  {
    id: 'fengshi', name: '锋矢阵', unlockRealm: 1, attackMult:1.08, healTakenMult:.9,
    desc: '全队攻击+8%；全队受治疗-10%。速攻推图。',
    cost: '受治疗-10%'
  },
  {
    id: 'yanxing', name: '雁行阵', unlockRealm: 1, speedMult:1.1, defenseMult:.94,
    desc: '全队速度+10%；全队防御-6%。抢先手。',
    cost: '防御-6%'
  },
  {
    id: 'heyi', name: '鹤翼阵', unlockRealm: 2, assistBonus:.25, spiritMult:1.3,
    desc: '协击伤害+25%；落枢阵灵力消耗×1.3。阵师核心。',
    cost: '落枢阵灵力×1.3'
  },
  {
    id: 'guixuan', name: '龟旋阵', unlockRealm: 2, finalDamageReduce:.08, attackMult:.94,
    desc: '全队最终减伤+8%；全队攻击-6%。高压保命。',
    cost: '攻击-6%'
  },
  {
    id: 'qixing', name: '七星阵', unlockRealm: 3, openingShieldPct:.08,
    desc: '开战全队获最大生命8%护盾；首回合禁用主动技能。蓄爆反打。',
    cost: '首回合禁主动'
  }
])

tuneRows('formations', FORMATIONS, {unlockRealm:{min:0,max:9,integer:true},desc:{},cost:{},attackMult:{min:.01,max:5},
  healTakenMult:{max:3},speedMult:{min:.01,max:5},defenseMult:{max:5},assistBonus:{max:5},spiritMult:{min:.01,max:5},
  finalDamageReduce:{max:.9},openingShieldPct:{max:1}})
export const FORMATION_MAP = Object.freeze(Object.fromEntries(FORMATIONS.map(f => [f.id, f])))
export const FORMATION_MASTERY_MAX = 10
export const FORMATION_MASTERY_PER_LEVEL = 50

export function normalizeFormationState(raw) {
  const active = raw && FORMATION_MAP[raw.active] ? raw.active : 'none'
  const mastery = {}
  if (raw && raw.mastery && typeof raw.mastery === 'object') {
    for (const f of FORMATIONS) {
      const entry = raw.mastery[f.id]
      if (entry && typeof entry === 'object') {
        mastery[f.id] = {
          battles: Math.max(0, Math.floor(Number(entry.battles) || 0)),
          level: Math.max(0, Math.min(FORMATION_MASTERY_MAX, Math.floor(Number(entry.level) || 0)))
        }
      }
    }
  }
  return { active, mastery }
}

// 熟练度正向加成（小数）：每级 +0.2pp
export function formationMasteryBonus(state, formationId) {
  const level = state?.mastery?.[formationId]?.level || 0
  return level * 0.002
}

// 一场战斗结束后累计当前阵势熟练度；返回是否升级
export function addFormationBattle(state) {
  if (!state || state.active === 'none' || !FORMATION_MAP[state.active]) return false
  const entry = state.mastery[state.active] ||= { battles: 0, level: 0 }
  entry.battles += 1
  const targetLevel = Math.min(FORMATION_MASTERY_MAX, Math.floor(entry.battles / FORMATION_MASTERY_PER_LEVEL))
  if (targetLevel > entry.level) { entry.level = targetLevel; return true }
  return false
}

// 把阵势效果应用到战斗实体（创建遭遇时调用）。
// 直接修改基础属性 + 打标记，供战斗引擎读取特殊逻辑（鹤翼协击/七星首回合）。
export function applyFormationToEntity(entity, formationId, bonus = 0) {
  entity.formation = formationId || 'none'
  if (!formationId || formationId === 'none') return
  const b = bonus
  const config = FORMATION_MAP[formationId]
  switch (formationId) {
    case 'fengshi':
      entity.stats.damage = Math.floor(entity.stats.damage * (config.attackMult + b))
      entity.healTakenMult = config.healTakenMult
      break
    case 'yanxing':
      entity.stats.speed = Math.floor(entity.stats.speed * (config.speedMult + b))
      entity.stats.defense = Math.floor(entity.stats.defense * config.defenseMult)
      break
    case 'heyi':
      entity.assistBonus = config.assistBonus + b
      entity.formationSpiritMult = config.spiritMult
      break
    case 'guixuan':
      entity.stats.finalDamageReduce = Math.min(0.9, (entity.stats.finalDamageReduce || 0) + config.finalDamageReduce + b)
      entity.stats.damage = Math.floor(entity.stats.damage * config.attackMult)
      break
    case 'qixing':
      entity.qixingFirstRound = true
      entity.openingShieldPct = config.openingShieldPct + b
      break
  }
}
