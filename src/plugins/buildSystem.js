// 装备Build系统：词条、套装、评分
import { getRuneStats } from './runes.js'
import { heroGear } from './heroGear.js'
import { tuneRows } from './balance.js'

const zoneDropOrder = ['forest_edge', 'misty_valley', 'phoenix_cave', 'dragon_abyss', 'ghost_wasteland', 'ice_palace', 'immortal_ruins', 'chaos_realm']

export function getEquipmentDropLevel(zoneId, difficulty) {
  const zoneRank = Math.max(1, zoneDropOrder.indexOf(zoneId) + 1)
  const difficultyBonus = Math.max(0, Math.min(8, Math.floor(Number(difficulty) || 1)) - 2)
  return Math.min(11, zoneRank + difficultyBonus)
}

const zoneEquipmentLevels = [1, 7, 13, 19, 25, 31, 43, 49]

export function getEquipmentRequiredLevel(zoneId, difficulty = 1, enhanceLevel = 0) {
  const source = zoneEquipmentLevels[zoneDropOrder.indexOf(zoneId)]
  if (source == null) return null
  const difficultyStep = Math.max(0, Math.min(7, Math.floor(Number(difficulty) || 1) - 1))
  const enhanceStep = Math.max(0, Math.floor(Number(enhanceLevel) || 0))
  return Math.min(55, source + Math.floor(difficultyStep / 2) + Math.floor(enhanceStep / 4))
}

const coreEquipmentStats = new Set(['attack', 'health', 'defense', 'speed'])

export function getItemRequiredLevel(item) {
  if (!item) return 1
  const fromDrop = getEquipmentRequiredLevel(item.dropZoneId, item.dropDifficulty, item.enhanceLevel)
  if (fromDrop) return fromDrop
  const base = Number(item.requiredLevel ?? item.requiredRealm)
  if (Number.isFinite(base) && base > 0) return Math.min(55, Math.floor(base))
  // 无来源旧件按已有物品档估算，保留原物品、词缀及强化；不改旧角色的装备判定。
  const inferred = [1, 1, 7, 13, 19, 25, 31, 37, 43, 49, 55][Math.max(1, Math.min(11, Math.floor(Number(item.ilvl) || 1))) - 1]
  return Math.min(55, inferred + Math.floor(Math.max(0, Number(item.enhanceLevel) || 0) / 4))
}

export function getEffectiveHeroEquipment(item, level) {
  if (!item) return item
  const required = getItemRequiredLevel(item)
  if (level >= required) return item
  const gap = required - Math.max(1, Number(level) || 1)
  const scale = 1.08 ** -gap * 1.20 ** -Math.max(0, gap - 6)
  return {
    ...item,
    stats: Object.fromEntries(Object.entries(item.stats || {}).map(([key, value]) => [key, coreEquipmentStats.has(key) ? Math.floor(value * scale) : value * scale])),
    affixes: (item.affixes || []).filter(Boolean).map(affix => ({ ...affix, value: affix.value * scale })),
    runes: (item.runes || []).map(rune => rune ? (typeof rune.value === 'number' ? { ...rune, value: rune.value * scale } : { ...rune }) : null),
    effectiveRuneScale: scale,
    setId: null,
    legendaryEffect: null,
    isExclusive: false,
    requiredLevel: required
  }
}

const rarityConfig = {
  common: { name: '凡品', color: '#808080', affixCount: [0, 0], scoreMultiplier: 1 },
  uncommon: { name: '良品', color: '#32CD32', affixCount: [0, 1], scoreMultiplier: 1.5 },
  rare: { name: '上品', color: '#1E90FF', affixCount: [1, 2], scoreMultiplier: 2 },
  epic: { name: '极品', color: '#9932CC', affixCount: [2, 3], scoreMultiplier: 3.5 },
  legendary: { name: '仙品', color: '#FFD700', affixCount: [3, 4], scoreMultiplier: 6 },
  mythic: { name: '神品', color: '#FF4500', affixCount: [4, 5], scoreMultiplier: 10 }
}

const affixPool = [
  // 基础属性词条统一为百分比加成（v2 平衡修复）
  // 原 flat 词条（利刃/铁壁/活力/迅捷）在角色属性量级提升后毫无作用（如 +14 防御 vs 7280 防御），
  // 已与同 stat 的 percent 词条合并，扩展 slots 覆盖范围，避免功能重复
  { id: 'sharp_blade', name: '利刃', stat: 'attack', valueType: 'percent', baseRange: [0.03, 0.08], tier: 1, slots: ['hands', 'wrist', 'ring1', 'artifact'] },
  { id: 'mighty_strike', name: '重击', stat: 'attack', valueType: 'percent', baseRange: [0.03, 0.08], tier: 2, slots: ['hands', 'ring1', 'artifact'] },
  { id: 'critical_eye', name: '鹰眼', stat: 'critRate', valueType: 'percent', baseRange: [0.02, 0.05], tier: 2, slots: ['hands', 'ring1', 'head', 'necklace', 'artifact'] },
  { id: 'fierce_crit', name: '暴击', stat: 'critDamageBoost', valueType: 'percent', baseRange: [0.05, 0.15], tier: 2, slots: ['ring1', 'hands', 'artifact'] },
  { id: 'rapid_strike', name: '连击', stat: 'comboRate', valueType: 'percent', baseRange: [0.02, 0.06], tier: 2, slots: ['hands', 'artifact'] },
  { id: 'vampiric', name: '吸血', stat: 'vampireRate', valueType: 'percent', baseRange: [0.02, 0.05], tier: 2, slots: ['wrist', 'ring1', 'artifact'] },
  { id: 'counter_stance', name: '反击', stat: 'counterRate', valueType: 'percent', baseRange: [0.02, 0.05], tier: 2, slots: ['shoulder', 'wrist', 'body'] },
  { id: 'stun_strike', name: '眩晕', stat: 'stunRate', valueType: 'percent', baseRange: [0.01, 0.04], tier: 2, slots: ['hands', 'head', 'artifact'] },
  { id: 'agile', name: '敏捷', stat: 'dodgeRate', valueType: 'percent', baseRange: [0.02, 0.06], tier: 2, slots: ['feet', 'legs', 'ring2'] },
  { id: 'iron_skin', name: '铁壁', stat: 'defense', valueType: 'percent', baseRange: [0.03, 0.08], tier: 1, slots: ['head', 'body', 'legs', 'feet', 'shoulder', 'ring2', 'belt'] },
  { id: 'tough_hide', name: '坚韧', stat: 'defense', valueType: 'percent', baseRange: [0.03, 0.08], tier: 2, slots: ['body', 'belt', 'shoulder'] },
  { id: 'vitality', name: '活力', stat: 'health', valueType: 'percent', baseRange: [0.03, 0.08], tier: 1, slots: ['head', 'body', 'necklace', 'belt', 'ring2'] },
  { id: 'life_force', name: '生命', stat: 'health', valueType: 'percent', baseRange: [0.03, 0.08], tier: 2, slots: ['body', 'belt', 'necklace'] },
  { id: 'swift_feet', name: '迅捷', stat: 'speed', valueType: 'percent', baseRange: [0.03, 0.08], tier: 1, slots: ['feet', 'legs'] },
  { id: 'haste', name: '急速', stat: 'speed', valueType: 'percent', baseRange: [0.03, 0.08], tier: 2, slots: ['feet', 'legs', 'hands'] },
  { id: 'healing_touch', name: '治疗', stat: 'healBoost', valueType: 'percent', baseRange: [0.03, 0.1], tier: 2, slots: ['necklace', 'ring2', 'wrist'] },
  { id: 'damage_amp', name: '增伤', stat: 'finalDamageBoost', valueType: 'percent', baseRange: [0.02, 0.06], tier: 3, slots: ['ring1', 'artifact'] },
  { id: 'damage_reduce', name: '减伤', stat: 'finalDamageReduce', valueType: 'percent', baseRange: [0.02, 0.06], tier: 3, slots: ['ring2', 'body', 'belt'] },
  { id: 'combat_boost', name: '战意', stat: 'combatBoost', valueType: 'percent', baseRange: [0.02, 0.05], tier: 3, slots: ['belt', 'shoulder', 'artifact'] },
  { id: 'resistance_boost', name: '抗性', stat: 'resistanceBoost', valueType: 'percent', baseRange: [0.02, 0.05], tier: 3, slots: ['belt', 'head', 'ring2'] },
  { id: 'spirit_channel', name: '灵力', stat: 'spiritRate', valueType: 'percent', baseRange: [0.05, 0.15], tier: 2, slots: ['necklace', 'ring2', 'head'] },
  { id: 'cultivation_focus', name: '悟道', stat: 'cultivationRate', valueType: 'percent', baseRange: [0.05, 0.15], tier: 2, slots: ['necklace', 'head', 'body'] },
  { id: 'crit_resist', name: '抗暴', stat: 'critResist', valueType: 'percent', baseRange: [0.02, 0.05], tier: 2, slots: ['head', 'body', 'ring2'] },
  { id: 'combo_resist', name: '抗连', stat: 'comboResist', valueType: 'percent', baseRange: [0.02, 0.05], tier: 2, slots: ['shoulder', 'body', 'belt'] },
  { id: 'dodge_resist', name: '命击', stat: 'dodgeResist', valueType: 'percent', baseRange: [0.02, 0.05], tier: 2, slots: ['hands', 'ring1', 'artifact'] },
  { id: 'stun_resist', name: '抗晕', stat: 'stunResist', valueType: 'percent', baseRange: [0.02, 0.05], tier: 2, slots: ['head', 'necklace', 'shoulder'] },
  { id: 'vampire_resist', name: '抗吸血', stat: 'vampireResist', valueType: 'percent', baseRange: [0.02, 0.05], tier: 2, slots: ['body', 'ring2', 'belt'] },
  { id: 'counter_resist', name: '抗反击', stat: 'counterResist', valueType: 'percent', baseRange: [0.02, 0.05], tier: 2, slots: ['wrist', 'body', 'legs'] }
]

const setBonuses = [
  ...heroGear,
  {
    id: 'flame_blade',
    name: '烈焰刃',
    description: '火系攻击套装，以灼烧之力焚尽敌人',
    pieces: ['artifact', 'hands', 'ring1'],
    color: '#FF4500',
    bonus2: { stat: 'attack', value: 0.1, valueType: 'percent', label: '2件套：攻击+10%' },
    bonus3: { stat: 'critDamageBoost', value: 0.2, valueType: 'percent', label: '3件套：暴击伤害+20%' }
  },
  {
    id: 'iron_guardian',
    name: '玄铁卫',
    description: '防御套装，铜墙铁壁坚不可摧',
    pieces: ['head', 'body', 'belt', 'ring2'],
    color: '#708090',
    bonus2: { stat: 'defense', value: 0.15, valueType: 'percent', label: '2件套：防御+15%' },
    bonus3: { stat: 'health', value: 0.1, valueType: 'percent', label: '3件套：生命+10%' },
    bonus4: { stat: 'finalDamageReduce', value: 0.1, valueType: 'percent', label: '4件套：最终减伤+10%' }
  },
  {
    id: 'swift_shadow',
    name: '疾风影',
    description: '速度与闪避套装，以快取胜',
    pieces: ['feet', 'legs', 'wrist'],
    color: '#00CED1',
    bonus2: { stat: 'speed', value: 0.15, valueType: 'percent', label: '2件套：速度+15%' },
    bonus3: { stat: 'dodgeRate', value: 0.1, valueType: 'percent', label: '3件套：闪避率+10%' }
  },
  {
    id: 'blood_fang',
    name: '血牙',
    description: '吸血连击套装，越战越勇',
    pieces: ['artifact', 'wrist', 'ring1', 'hands'],
    color: '#DC143C',
    bonus2: { stat: 'vampireRate', value: 0.08, valueType: 'percent', label: '2件套：吸血率+8%' },
    bonus3: { stat: 'comboRate', value: 0.1, valueType: 'percent', label: '3件套：连击率+10%' },
    bonus4: { stat: 'finalDamageBoost', value: 0.12, valueType: 'percent', label: '4件套：最终增伤+12%' }
  },
  {
    id: 'thunder_strike',
    name: '雷霆击',
    description: '眩晕暴击套装，一击制敌',
    pieces: ['head', 'hands', 'artifact'],
    color: '#FFD700',
    bonus2: { stat: 'stunRate', value: 0.06, valueType: 'percent', label: '2件套：眩晕率+6%' },
    bonus3: { stat: 'critRate', value: 0.08, valueType: 'percent', label: '3件套：暴击率+8%' },
    bonus4: { stat: 'critDamageBoost', value: 0.25, valueType: 'percent', label: '4件套：暴击伤害+25%' }
  },
  {
    id: 'immortal_body',
    name: '不灭体',
    description: '生命恢复套装，长生不死',
    pieces: ['body', 'necklace', 'belt', 'head'],
    color: '#32CD32',
    bonus2: { stat: 'health', value: 0.2, valueType: 'percent', label: '2件套：生命+20%' },
    bonus3: { stat: 'healBoost', value: 0.3, valueType: 'percent', label: '3件套：治疗效果+30%' },
    bonus4: { stat: 'finalDamageReduce', value: 0.15, valueType: 'percent', label: '4件套：最终减伤+15%' }
  },
  {
    id: 'counter_attack',
    name: '反击道',
    description: '反击防御套装，后发制人',
    pieces: ['shoulder', 'wrist', 'body', 'ring2'],
    color: '#8B4513',
    bonus2: { stat: 'counterRate', value: 0.1, valueType: 'percent', label: '2件套：反击率+10%' },
    bonus3: { stat: 'defense', value: 0.12, valueType: 'percent', label: '3件套：防御+12%' },
    bonus4: { stat: 'counterRate', value: 0.1, valueType: 'percent', label: '4件套：反击率再+10%' }
  },
  {
    id: 'spirit_essence',
    name: '灵气髓',
    description: '修炼加速套装，道法自然',
    pieces: ['necklace', 'head', 'ring2'],
    color: '#9370DB',
    bonus2: { stat: 'spiritRate', value: 0.2, valueType: 'percent', label: '2件套：灵力获取+20%' },
    bonus3: { stat: 'cultivationRate', value: 0.2, valueType: 'percent', label: '3件套：修炼效率+20%' }
  },
  {
    id: 'combat_king',
    name: '战斗王',
    description: '全能战斗套装，战无不胜',
    pieces: ['body', 'ring1', 'ring2', 'artifact'],
    color: '#FF69B4',
    bonus2: { stat: 'combatBoost', value: 0.05, valueType: 'percent', label: '2件套：战斗属性+5%' },
    bonus3: { stat: 'resistanceBoost', value: 0.05, valueType: 'percent', label: '3件套：战斗抗性+5%' },
    bonus4: { stat: 'finalDamageBoost', value: 0.15, valueType: 'percent', label: '4件套：最终增伤+15%' },
    bonus5: { stat: 'finalDamageReduce', value: 0.15, valueType: 'percent', label: '5件套：最终减伤+15%' }
  },
  {
    id: 'dao_immortal',
    name: '道仙尊',
    description: '传说级套装，道法通天',
    pieces: ['head', 'body', 'feet', 'artifact'],
    color: '#FFD700',
    bonus2: { stat: 'attack', value: 0.1, valueType: 'percent', label: '2件套：攻击+10%' },
    bonus3: { stat: 'health', value: 0.15, valueType: 'percent', label: '3件套：生命+15%' },
    bonus4: { stat: 'critRate', value: 0.1, valueType: 'percent', label: '4件套：暴击率+10%' },
    bonus5: { stat: 'finalDamageBoost', value: 0.2, valueType: 'percent', label: '5件套：最终增伤+20%' }
  }
]

tuneRows('affixes',affixPool,{name:{},'baseRange.0':{max:5},'baseRange.1':{max:5},tier:{min:1,max:3,integer:true}})
tuneRows('sets',setBonuses,{name:{},description:{},'legendary.name':{},'legendary.description':{},
  ...Object.fromEntries([2,3,4].flatMap(n=>[[`bonus${n}.value`,{max:10}],[`bonus${n}.label`,{}]]))})
const affixTierMultiplier = { 1: 1, 2: 1.5, 3: 2.5 }

// ===== 词缀品质档位系统（M0：流放之路式 T1~T6 roll 品质）=====
// 设计意图：同一条词缀按"roll 品质档"区分强弱，T1 最好、T6 最差——让"极品 roll"成为追逐目标。
// 工程取舍：词缀自带 `tier`（1/2/3）保留为"类别"（掉落权重 + UI 颜色 + 评分类别加成），
//          新增 `qualityTier`（1~6）表示"roll 品质"，两者正交、互不干扰，避免连锁改动 UI。
// 档位区间围绕该词缀 baseRange 的中点构造（单一事实源 = baseRange，无需为 27 条词缀手工维护 6 段区间）。
const QUALITY_TIER_CENTER = { 1: 2.0, 2: 1.6, 3: 1.3, 4: 1.0, 5: 0.8, 6: 0.6 } // × baseRange 中点
const QUALITY_TIER_BAND = 0.08      // 每档在中点附近 ±8% 窄带（带内仍有微随机）
const AFFIX_QUALITY_MULT = { 1: 1.35, 2: 1.2, 3: 1.05, 4: 1.0, 5: 0.9, 6: 0.85 } // 评分加成（T4 为基准 1.0）

// iLvl → 可 roll 的最好档（决策 1：iLvl = 图序 1~8 + 难度加成；仙墟/混沌境才出 T1）
const BEST_TIER_BY_ILVL = { 1: 4, 2: 4, 3: 3, 4: 3, 5: 2, 6: 2, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1 }
function rollQualityTier(ilvl = 4) {
  const best = BEST_TIER_BY_ILVL[ilvl] || 1
  return Math.floor(Math.random() * (7 - best)) + best   // [best, 6] 均匀取档
}

// 计算某词缀在指定品质档下的取值区间（围绕 baseRange 中点）
function getAffixQualityRange(baseRange, qualityTier) {
  const [lo, hi] = baseRange
  const mid = (lo + hi) / 2
  const center = mid * (QUALITY_TIER_CENTER[qualityTier] || 1)
  return [center * (1 - QUALITY_TIER_BAND), center * (1 + QUALITY_TIER_BAND)]
}

// 在指定品质档内 roll 一个值
function rollAffixQualityValue(affix, qualityTier) {
  const [lo, hi] = getAffixQualityRange(affix.baseRange, qualityTier)
  let value = lo + Math.random() * (hi - lo)
  if (affix.valueType === 'percent') {
    value = Math.max(0.001, Math.round(value * 1000) / 1000)
  } else {
    value = Math.max(1, Math.round(value))
  }
  return value
}

// 由已 roll 出的数值反推所属品质档（旧装迁移 / 无 ilvl 中性生成时用，保证 qualityTier 始终存在）
function inferAffixQualityTier(baseRange, value) {
  const [lo, hi] = baseRange
  const mid = (lo + hi) / 2
  let best = 4
  let bestDiff = Infinity
  for (let t = 1; t <= 6; t++) {
    const center = mid * QUALITY_TIER_CENTER[t]
    const d = Math.abs(value - center)
    if (d < bestDiff) { bestDiff = d; best = t }
  }
  return best
}

// ===== 存量存档迁移（M0）：为旧装备补齐 ilvl / qualityTier / 镶嵌与腐化字段 =====
// 幂等：可重复执行不破坏数据。旧装 ilvl 默认 3（中性、对应中档），qualityTier 按现有数值反推，
// 高 roll 旧装→高档、低 roll→低档，尊重旧 roll 品质；镶嵌(sockets/runes)/腐化(corrupted)为后续阶段预留默认值。
// v2 平衡修复：若旧装仍带 flat 基础属性词条（利刃/铁壁/活力/迅捷），将其转换为等价 percent 数值。
function migrateEquipmentFields(eq) {
  if (!eq || typeof eq !== 'object') return eq
  if (eq.ilvl === undefined) eq.ilvl = 3
  if (Array.isArray(eq.affixes)) {
    eq.affixes.forEach(a => {
      if (!a) return
      // 旧 flat 词条 → percent 迁移（幂等：valueType 已是 percent 则跳过）
      if (a.valueType === 'flat' && FLAT_TO_PERCENT_MAP[a.id]) {
        const conv = FLAT_TO_PERCENT_MAP[a.id]
        // 按角色满级属性量级估算等价百分比（旧 +14 防御 → 约 0.05 即 5% 防御）
        const equivalentPercent = a.value / conv.referenceStat
        a.valueType = 'percent'
        a.value = Math.max(0.01, Math.min(0.15, Math.round(equivalentPercent * 1000) / 1000))
        a.tier = conv.tier
      }
      if (a.qualityTier === undefined) {
        const pool = affixPool.find(p => p.id === a.id || p.stat === a.stat)
        a.qualityTier = pool ? inferAffixQualityTier(pool.baseRange, a.value) : 4
      }
    })
  }
  if (eq.sockets === undefined) eq.sockets = 0
  if (!Array.isArray(eq.runes)) eq.runes = []
  if (eq.corrupted === undefined) eq.corrupted = false
  // M2-P0：技能绑定位（辅助纹只作用于被绑定技能；缺省空＝未绑定，旧装行为不变）
  if (eq.boundSkillId === undefined) eq.boundSkillId = null
  return eq
}

// 旧 flat 词条 → percent 迁移映射表
// referenceStat：用于把旧 flat 数值换算为等价百分比的角色属性量级（按满级中等装备估算）
const FLAT_TO_PERCENT_MAP = {
  sharp_blade: { referenceStat: 300, tier: 1 },   // 旧 +5~15 攻击 → 约 0.017~0.05 攻击百分比
  iron_skin: { referenceStat: 200, tier: 1 },     // 旧 +3~10 防御 → 约 0.015~0.05 防御百分比
  vitality: { referenceStat: 1500, tier: 1 },      // 旧 +30~80 生命 → 约 0.02~0.053 生命百分比
  swift_feet: { referenceStat: 80, tier: 1 }       // 旧 +2~6 速度 → 约 0.025~0.075 速度百分比
}

function getAffixesForSlot(slot, rarity, ilvl = null) {
  const config = rarityConfig[rarity] || rarityConfig.common
  const [min, max] = config.affixCount
  const count = Math.floor(Math.random() * (max - min + 1)) + min
  if (count === 0) return []
  const available = affixPool.filter(a => a.slots.includes(slot))
  const result = []
  const used = new Set()
  for (let i = 0; i < count && available.length > 0; i++) {
    const filtered = available.filter(a => !used.has(a.id))
    if (filtered.length === 0) break
    const weighted = []
    filtered.forEach(a => {
      const weight = a.tier === 1 ? 5 : a.tier === 2 ? 3 : 1
      for (let w = 0; w < weight; w++) weighted.push(a)
    })
    const affix = weighted[Math.floor(Math.random() * weighted.length)]
    used.add(affix.id)
    // 品质档：传了 ilvl 则按档位 roll（流放之路式 T1~T6）；未传 ilvl 保持旧的全区间 roll 再反推档位（中性，兼容抽卡等旧路径）
    let qualityTier
    let value
    if (ilvl !== null && ilvl !== undefined) {
      qualityTier = rollQualityTier(ilvl)
      value = rollAffixQualityValue(affix, qualityTier)
    } else {
      const [minVal, maxVal] = affix.baseRange
      let v = minVal + Math.random() * (maxVal - minVal)
      if (affix.valueType === 'percent') {
        v = Math.max(minVal * 0.5, v)
        v = Math.round(v * 1000) / 1000
      } else {
        v = Math.max(1, v)
        v = Math.round(v)
      }
      value = v
      qualityTier = inferAffixQualityTier(affix.baseRange, v)
    }
    result.push({
      id: affix.id,
      name: affix.name,
      stat: affix.stat,
      value,
      valueType: affix.valueType,
      tier: affix.tier,      // 类别（权重/颜色/评分类别加成），保留原语义
      qualityTier            // roll 品质（T1~T6），M0 新增
    })
  }
  return result
}

function getAffixValue(affix, baseStatValue = 0) {
  if (affix.valueType === 'flat') return affix.value
  return baseStatValue * affix.value
}

function calculateEquipmentScore(equipment) {
  if (!equipment) return 0
  const rarity = equipment.rarity || 'common'
  const mult = rarityConfig[rarity]?.scoreMultiplier || 1
  let baseScore = 0
  if (equipment.stats) {
    Object.entries(equipment.stats).forEach(([stat, value]) => {
      const statScore = getStatScore(stat, value)
      baseScore += statScore
    })
  }
  let affixScore = 0
  if (equipment.affixes && equipment.affixes.length > 0) {
    equipment.affixes.forEach(affix => {
      const tierMult = affixTierMultiplier[affix.tier] || 1
      const qualityMult = AFFIX_QUALITY_MULT[affix.qualityTier] || 1   // roll 品质加成（无 qualityTier 默认 1.0，不影响旧装）
      const statScore = getStatScore(affix.stat, affix.value, affix.valueType === 'percent')
      affixScore += statScore * tierMult * qualityMult
    })
  }
  // M1：已镶嵌灵纹词缀 + 共鸣计入评分
  let runeScore = 0
  if (Array.isArray(equipment.runes)) {
    getRuneStats(equipment).forEach(rs => {
      runeScore += getStatScore(rs.stat, rs.value, rs.valueType === 'percent')
    })
  }
  const enhanceLevel = equipment.enhanceLevel || 0
  const enhanceMult = Math.pow(1.2, enhanceLevel)
  let setBonusScore = 0
  if (equipment.setId) {
    setBonusScore += 50
  }
  const totalScore = Math.round((baseScore + affixScore + runeScore + setBonusScore) * mult * enhanceMult)
  return totalScore
}

/**
 * 装备评分显示格式化：
 * - 1~9999：阿拉伯数字（如 1234）
 * - 1万~1亿：XXX万（整数万，如 12万、123万、1234万）
 * - 1亿以上：X.xxx亿（3位小数，如 1.234亿、12.345亿）
 */
function formatEquipmentScore(equipment) {
  const score = typeof equipment === 'number' ? equipment : calculateEquipmentScore(equipment)
  if (score >= 1e8) {
    return (score / 1e8).toFixed(3) + '亿'
  }
  if (score >= 10000) {
    return Math.round(score / 10000) + '万'
  }
  return String(score)
}

function getStatScore(stat, value, isPercent = false) {
  const highValueStats = ['health', 'spiritRate', 'cultivationRate']
  const attackStats = ['attack', 'critRate', 'critDamageBoost', 'comboRate', 'vampireRate', 'stunRate', 'finalDamageBoost', 'combatBoost']
  const defenseStats = ['defense', 'dodgeRate', 'counterRate', 'healBoost', 'finalDamageReduce', 'resistanceBoost', 'critResist', 'comboResist', 'dodgeResist', 'stunResist', 'vampireResist', 'counterResist']
  if (stat === 'health') return isPercent ? value * 200 : value * 0.5
  if (stat === 'attack') return isPercent ? value * 200 : value * 5
  if (stat === 'defense') return isPercent ? value * 180 : value * 3
  if (stat === 'speed') return isPercent ? value * 150 : value * 8
  if (attackStats.includes(stat)) return value * 300
  if (defenseStats.includes(stat)) return value * 250
  if (highValueStats.includes(stat)) return value * 100
  return value * 10
}

function calculateBuildStrength(equippedArtifacts) {
  let totalScore = 0
  let setCount = {}
  Object.values(equippedArtifacts).forEach(equip => {
    if (equip) {
      totalScore += calculateEquipmentScore(equip)
      if (equip.setId) {
        setCount[equip.setId] = (setCount[equip.setId] || 0) + 1
      }
    }
  })
  let setBonusScore = 0
  Object.entries(setCount).forEach(([setId, count]) => {
    const setData = setBonuses.find(s => s.id === setId)
    if (setData) {
      if (count >= 2) setBonusScore += 200
      if (count >= 3) setBonusScore += 300
      if (count >= 4) setBonusScore += 500
      if (count >= 5) setBonusScore += 800
    }
  })
  return Math.round(totalScore + setBonusScore)
}

// 修炼层级对 Build 的成长系数（每级 +2%，使层级真实影响 Build 与挂机难度匹配）
const LEVEL_BUILD_RATE = 0.02

// 角色裸战力（含已出战灵宠：deployPet 已将灵宠加成并入 baseAttributes）
// 不含装备（由 calculateBuildStrength 计算），也不含神器（避免与 equippedArtifacts 重复计入）
function calculateCharacterPower(player) {
  if (!player) return 0
  let score = 0
  const ba = player.baseAttributes || {}
  const ca = player.combatAttributes || {}
  const cr = player.combatResistance || {}
  const sa = player.specialAttributes || {}
  ;['attack', 'health', 'defense', 'speed'].forEach(s => { score += getStatScore(s, ba[s] || 0) })
  Object.keys(ca).forEach(s => { score += getStatScore(s, ca[s] || 0, true) })
  Object.keys(cr).forEach(s => { score += getStatScore(s, cr[s] || 0, true) })
  Object.keys(sa).forEach(s => { score += getStatScore(s, sa[s] || 0, true) })
  return Math.round(score)
}

// 综合 Build：装备分 + 角色裸战力，并按修炼层级施加成长系数。
// 这样人物修炼层级与出战灵宠都会真实体现在 Build 数值与挂机难度匹配上。
function calculateTotalBuild(player) {
  if (!player) return 0
  const equip = calculateBuildStrength(player.equippedArtifacts || {})
  const charPow = calculateCharacterPower(player)
  const level = Math.max(1, player.level || 1)
  const levelMult = 1 + (level - 1) * LEVEL_BUILD_RATE
  return Math.round((equip + charPow) * levelMult)
}

function getActiveSetBonuses(equippedArtifacts) {
  const setCount = {}
  const slotMap = {}
  Object.entries(equippedArtifacts).forEach(([slot, equip]) => {
    if (equip && equip.setId) {
      setCount[equip.setId] = (setCount[equip.setId] || 0) + 1
      if (!slotMap[equip.setId]) slotMap[equip.setId] = []
      slotMap[equip.setId].push(slot)
    }
  })
  const activeBonuses = []
  Object.entries(setCount).forEach(([setId, count]) => {
    const setData = setBonuses.find(s => s.id === setId)
    if (!setData) return
    const bonuses = []
    if (count >= 2 && setData.bonus2) bonuses.push(setData.bonus2)
    if (count >= 3 && setData.bonus3) bonuses.push(setData.bonus3)
    if (count >= 4 && setData.bonus4) bonuses.push(setData.bonus4)
    if (count >= 5 && setData.bonus5) bonuses.push(setData.bonus5)
    activeBonuses.push({
      setId,
      setName: setData.name,
      setColor: setData.color,
      count,
      totalPieces: setData.pieces.length,
      equippedSlots: slotMap[setId],
      bonuses
    })
  })
  return activeBonuses
}

function applySetBonusStats(equippedArtifacts, baseStats) {
  const activeSets = getActiveSetBonuses(equippedArtifacts)
  const bonusStats = { ...baseStats }
  activeSets.forEach(setInfo => {
    setInfo.bonuses.forEach(bonus => {
      if (!bonus.stat) return // 职业套装在回合引擎中触发。
      if (bonus.valueType === 'percent') {
        const previous = bonusStats[bonus.stat] || 0
        bonusStats[bonus.stat] = coreEquipmentStats.has(bonus.stat) ? previous * (1 + bonus.value) : previous + bonus.value
      } else {
        if (bonusStats[bonus.stat] !== undefined) {
          bonusStats[bonus.stat] = (bonusStats[bonus.stat] || 0) + bonus.value
        }
      }
    })
  })
  return bonusStats
}

export {
  rarityConfig,
  affixPool,
  setBonuses,
  getAffixesForSlot,
  getAffixValue,
  calculateEquipmentScore,
  formatEquipmentScore,
  calculateBuildStrength,
  calculateCharacterPower,
  calculateTotalBuild,
  LEVEL_BUILD_RATE,
  getActiveSetBonuses,
  applySetBonusStats,
  // M0 词缀品质档位系统
  QUALITY_TIER_CENTER,
  AFFIX_QUALITY_MULT,
  BEST_TIER_BY_ILVL,
  rollQualityTier,
  getAffixQualityRange,
  rollAffixQualityValue,
  inferAffixQualityTier,
  migrateEquipmentFields
}
