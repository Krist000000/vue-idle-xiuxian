// ===== 辅助灵纹系统（M2-P0）：PoE 辅助宝石的修仙化 =====
// 设计：装备绑定穿戴者的一个主动技能（boundSkillId），装备灵纹槽中的辅助纹只作用于被绑定技能。
// 每技能跨装备合计至多三枚生效（化神一枚／返虚两枚／合体三枚）；同 id 只取一枚；
// 五行亲和（与穿戴者本命同系）数值类代价按七成计，冷却类代价不减免。
// 本模块为叶子模块（不依赖 buildSystem／player／heroCombat），供 heroProgression 装配、heroCombat 读取。

// 五主角本命五行（沈冰属水、祝火、闻木、裴土、谢金）
export const HERO_ELEMENTS = {
  'shen-zhaoxue': 'water',
  'zhu-hongling': 'fire',
  'wen-qingheng': 'wood',
  'pei-zhenyue': 'earth',
  'xie-guanxing': 'metal'
}

// 每技能辅助纹生效上限：随境界解锁（化神 2／返虚 3／合体 4 档索引）
export function getSupportCap(unlockedRealm) {
  if (unlockedRealm >= 4) return 3
  if (unlockedRealm >= 3) return 2
  if (unlockedRealm >= 2) return 1
  return 0
}

// P0 十二枚辅助纹。effect 为收益，cost 为代价（每枚必有代价）。
// applies 为适用标签，由 getSkillTags 从技能 category 与 effect.mode 判定，只读取不新增状态。
export const SUPPORT_RUNES = {
  ningli: {
    id: 'ningli', name: '凝力纹', element: 'metal', applies: ['attack'],
    effect: { damageBoost: .32 }, cost: { cdAdd: 1 },
    desc: '该技能直击伤害加32%；冷却加一轮'
  },
  fenying: {
    id: 'fenying', name: '分影纹', element: 'wood', applies: ['attack'],
    effect: { splash: .30 }, cost: { damageDown: .10 },
    desc: '命中对另一随机敌人追加该次伤害30%；主目标伤害降10%'
  },
  tougu: {
    id: 'tougu', name: '透骨纹', element: 'metal', applies: ['attack'],
    effect: { damageBoost: .12, defensePierce: .20 }, cost: { spiritUp: .30 },
    desc: '该技能伤害加12%，并无视目标20%防御；灵力消耗加30%'
  },
  jiyong: {
    id: 'jiyong', name: '疾咏纹', element: 'wood', applies: ['longCd'],
    effect: { cdReduce: 1 }, cost: { powerDown: .15 },
    desc: '冷却减一轮（最少一轮）；伤害、疗量或盾量降15%（仅冷却三轮及以上的技能可用）'
  },
  wenhuo: {
    id: 'wenhuo', name: '文火纹', element: 'fire', applies: ['burn'],
    effect: { burnRatioBoost: .25 }, cost: { damageDown: .10 },
    desc: '施加的灼烧每跳伤害加25%；该技能直击伤害降10%'
  },
  wuhuo: {
    id: 'wuhuo', name: '武火纹', element: 'fire', applies: ['burn'],
    effect: { burnFirstNow: true, burnFirstMult: 1.5 }, cost: { burnTicksSub: 1, spiritUp: .15 },
    desc: '灼烧首跳提前至施放当轮并按1.5倍结算；总跳数减一、灵力消耗加15%'
  },
  lianyan: {
    id: 'lianyan', name: '敛焰纹', element: 'fire', applies: ['ignite'],
    effect: { igniteBonus: .18 }, cost: { spiritUp: .30 },
    desc: '引燃结算比例加18个百分点；灵力消耗加30%'
  },
  yilu: {
    id: 'yilu', name: '溢露纹', element: 'water', applies: ['heal'],
    effect: { overflowToShield: .30 }, cost: { healDown: .10 },
    desc: '溢出治疗的30%转为目标护盾；疗量降10%'
  },
  lianquan: {
    id: 'lianquan', name: '链泉纹', element: 'wood', applies: ['heal'],
    effect: { healSplash: .40 }, cost: { healDown: .15 },
    desc: '治疗弹射另一名气血最低队友40%疗量；主目标疗量降15%'
  },
  gulei: {
    id: 'gulei', name: '固垒纹', element: 'earth', applies: ['shield'],
    effect: { shieldBoost: .20 }, cost: { shieldDurationSub: 1 },
    desc: '该技能盾量加20%；护盾持续减一轮'
  },
  guiren: {
    id: 'guiren', name: '归刃纹', element: 'metal', applies: ['markSpend'],
    effect: { markRefund: 1, damageBoost: .15 }, cost: { damageDown: .06 },
    desc: '耗痕结算后保留一痕，该技能伤害加15%；伤害降6%'
  },
  jufeng: {
    id: 'jufeng', name: '聚锋纹', element: 'water', applies: ['markBuild'],
    effect: { markAdd: 1, damageBoost: .15 }, cost: { damageDown: .06 },
    desc: '叠痕加一，该技能伤害加15%；伤害降6%'
  }
}

// 技能适用标签：category（attack/heal/shield）＋ effect.mode ／ 技能名补充。
// 只读引擎已有字段，不新增状态。
export function getSkillTags(skill) {
  if (!skill || skill.type !== 'active') return []
  const tags = ['any']
  const mode = skill.effect?.mode
  const name = skill.name
  // 冷却三轮及以上才吃"减冷却"类辅助纹：短冷却技能在灵力经济下减冷却只换来空转，
  // 实测会把疾咏纹变成纯亏损项，故从源头限定适用范围。
  if ((skill.cooldown ?? 0) >= 3) tags.push('longCd')
  if (skill.category === 'attack') tags.push('attack')
  if (skill.category === 'heal') tags.push('heal')
  if (skill.category === 'shield' || skill.effect?.shieldHealth) tags.push('shield')
  if (['fireLay', 'fireSeal'].includes(mode) || ['朱签', '封炉'].includes(name)) tags.push('burn')
  if (mode === 'fireConsume' || name === '百灯焚') tags.push('ignite')
  if (['swordSpend', 'swordCap'].includes(mode) || name === '回锋') tags.push('markSpend')
  if (mode === 'swordBuild' || ['点寒', '截锋'].includes(name)) tags.push('markBuild')
  if (['medicine', 'rescue', 'cleanse', 'remedy', 'teamRemedy'].includes(mode)) tags.push('heal')
  if (['guardShield', 'guardTeam'].includes(mode)) tags.push('shield')
  return tags
}

export function supportApplies(def, skill) {
  const tags = getSkillTags(skill)
  return def.applies.some(tag => tags.includes(tag))
}

// 五行亲和：同系时数值类代价按七成计（向下取整到整百分点），冷却类代价不减免。
function resolveCost(cost, affinity) {
  if (!affinity) return { ...cost }
  const out = {}
  for (const [key, value] of Object.entries(cost)) {
    out[key] = (key === 'cdAdd' || key === 'burnTicksSub' || key === 'shieldDurationSub')
      ? value
      : Math.floor(value * .7 * 100 + 1e-6) / 100
  }
  return out
}

// 按技能聚合成员全身装备的辅助纹。
// pieces：槽位 → 有效装备（getEffectiveHeroEquipment 处理后）；skillMap：成员全部技能 id → 技能对象。
// 规则：未绑定／绑定技能不在该成员技能表 → 整件辅助纹失效；适用性不符 → 单枚失效；
// 每技能超上限 → 后镶者失效；同 id → 只取第一枚（同类取高，数值相同）。
export function aggregateSupports(member, pieces) {
  const cap = getSupportCap(member.heroProgression?.unlockedRealm ?? 0)
  const bySkill = {}
  if (!cap) return bySkill
  const skillMap = new Map((member.skills || []).map(skill => [skill.id, skill]))
  const heroElement = HERO_ELEMENTS[member.templateId]
  for (const item of Object.values(pieces || {})) {
    if (!item?.boundSkillId) continue
    const skill = skillMap.get(item.boundSkillId)
    if (!skill || skill.type !== 'active') continue
    for (const rune of item.runes || []) {
      if (!rune || rune.kind !== 'support') continue
      const def = SUPPORT_RUNES[rune.id]
      if (!def || !supportApplies(def, skill)) continue
      const list = bySkill[skill.id] || (bySkill[skill.id] = [])
      if (list.length >= cap || list.some(entry => entry.id === def.id)) continue
      const affinity = def.element === heroElement
      list.push({ id: def.id, name: def.name, element: def.element, affinity, effect: { ...def.effect }, cost: resolveCost(def.cost, affinity) })
    }
  }
  return bySkill
}

// 汇总某技能的全部辅助纹为战斗修正量（heroCombat 消费）。
// 不同键正常叠乘；同键只可能来自同 id（聚合已去重），天然取高。
export function getSupportMods(supports, skillId) {
  const mods = { damageMult: 1, healMult: 1, shieldMult: 1, spiritMult: 1, cdDelta: 0, burnRatioMult: 1, burnTicksDelta: 0, igniteBonus: 0, shieldDurationDelta: 0, flags: {} }
  const list = supports?.[skillId]
  if (!list?.length) return mods
  for (const entry of list) {
    const { effect, cost } = entry
    if (effect.damageBoost) mods.damageMult *= 1 + effect.damageBoost
    if (effect.shieldBoost) mods.shieldMult *= 1 + effect.shieldBoost
    if (effect.igniteBonus) mods.igniteBonus += effect.igniteBonus
    if (effect.burnRatioBoost) mods.burnRatioMult *= 1 + effect.burnRatioBoost
    if (effect.cdReduce) mods.cdDelta -= effect.cdReduce
    if (effect.burnTicksAdd) mods.burnTicksDelta += effect.burnTicksAdd
    for (const key of ['splash', 'defensePierce', 'burnFirstNow', 'burnFirstMult', 'overflowToShield', 'healSplash', 'markRefund', 'markAdd']) {
      if (effect[key]) mods.flags[key] = effect[key]
    }
    if (cost.cdAdd) mods.cdDelta += cost.cdAdd
    if (cost.damageDown) mods.damageMult *= 1 - cost.damageDown
    if (cost.healDown) mods.healMult *= 1 - cost.healDown
    if (cost.powerDown) {
      mods.damageMult *= 1 - cost.powerDown
      mods.healMult *= 1 - cost.powerDown
      mods.shieldMult *= 1 - cost.powerDown
    }
    if (cost.spiritUp) mods.spiritMult *= 1 + cost.spiritUp
    if (cost.burnRatioDown) mods.burnRatioMult *= 1 - cost.burnRatioDown
    if (cost.burnTicksSub) mods.burnTicksDelta -= cost.burnTicksSub
    if (cost.shieldDurationSub) mods.shieldDurationDelta -= cost.shieldDurationSub
  }
  return mods
}

// 生成一枚随机辅助纹实例（掉落用）；高图序倾向更稀有的节奏／资源类。
export function getRandomSupportRune(zoneIdx = 1) {
  const pool = Object.values(SUPPORT_RUNES)
  const def = pool[Math.floor(Math.random() * pool.length)]
  return { ...def, kind: 'support', rarity: 'epic', uid: `${def.id}_${Date.now()}_${Math.floor(Math.random() * 1e6)}` }
}