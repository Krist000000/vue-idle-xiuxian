// 装备强化和洗练相关配置
import { getEnhanceBossMaterial, getReforgeBossMaterial } from './cultivationSystem'
import { tuneRows, tuneNumbers } from './balance.js'

// 强化等级配置
// 调整：降低成功率、提高灵石/强化石/BOSS 素材消耗，让强化系统更稀有
const enhanceConfig = {
  maxLevel: 12,
  baseSuccessRate: 0.7,          // 基础成功率 90% → 70%（保留作为兜底，实际使用 rarityBaseSuccessRate）
  // 按装备品质分档的强化基础成功率（+0→+1 起点）
  // 设计：低品级 > 高品级（凡品最容易强化，神品最难）；越高等级每级 −3% 衰减不变
  // 整体较旧版（不分品质 70%）抬高约 +20%~30%，+12 档抬高约 +20%
  rarityBaseSuccessRate: {
    common:    1.00,  // 凡品 +0→+1 = 95%(cap)，+11→+12 = 67%
    uncommon:  0.98,  // 良品 +0→+1 = 95%(cap)，+11→+12 = 65%
    rare:      0.96,  // 上品 +0→+1 = 95%(cap)，+11→+12 = 63%
    epic:      0.94,  // 极品 +0→+1 = 94%，    +11→+12 = 61%
    legendary: 0.92,  // 仙品 +0→+1 = 92%，    +11→+12 = 59%
    mythic:    0.90   // 神品 +0→+1 = 90%，    +11→+12 = 57%
  },
  perLevelDecay: 0.03,            // 每级衰减 3%（越往上越难，主曲线斜率）
  minSuccessRate: 0.05,           // 成功率下限 5%
  maxSuccessRate: 0.95,           // 成功率上限 95%
  lockLevels: [4, 8],
  spiritStoneBaseCost: 300,      // 灵石基础消耗 100 → 300
  spiritStoneGrowth: 1.8,        // 灵石成长率 1.5 → 1.8
  stoneCosts: {
    1: { type: 'common_enhance_stone', count: 10 },
    2: { type: 'common_enhance_stone', count: 20 },
    3: { type: 'common_enhance_stone', count: 40 },
    4: { type: 'common_enhance_stone', count: 80 },
    5: { type: 'advanced_enhance_stone', count: 10 },
    6: { type: 'advanced_enhance_stone', count: 20 },
    7: { type: 'advanced_enhance_stone', count: 40 },
    8: { type: 'advanced_enhance_stone', count: 80 },
    9: { type: 'supreme_enhance_stone', count: 2 },
    10: { type: 'supreme_enhance_stone', count: 4 },
    11: { type: 'supreme_enhance_stone', count: 8 },
    12: { type: 'supreme_enhance_stone', count: 16 },
    // 专属装备 +13~15：与 +12 同为至尊强化石，数量递增
    13: { type: 'supreme_enhance_stone', count: 20 },
    14: { type: 'supreme_enhance_stone', count: 24 },
    15: { type: 'supreme_enhance_stone', count: 28 }
  },
  // 12 阶强化每阶需对应难度 BOSS 素材 2 个（原 1 个）
  // bossMaterialCount = 每阶所需 BOSS 素材数量
  bossMaterialCount: 2,
  enhanceMult: 1.2,
  // 专属装备 +13~15 成功率冻结在 +12 的水平（currentLevel=11 → 37%）
  exclusiveSuccessRateFreezeLevel: 11,
  exclusiveMaxLevel: 15
}

// 大洗练配置（八卦炉，消耗「高级洗炼石」；效果较强，可改变词条种类并冲击高数值）
const reforgeConfig = {
  costPerAttempt: 5,
  minVariation: -0.3,
  maxVariation: 0.3,
  newStatChance: 0.4,
  affixMaxCount: {
    common: 1,
    uncommon: 2,
    rare: 3,
    epic: 4,
    legendary: 5,
    mythic: 6
  }
}

// 全局属性上限配置（单装备）
const statCaps = {
  critRate: 0.4,
  critDamageBoost: 0.5,
  comboRate: 0.3,
  counterRate: 0.3,
  stunRate: 0.2,
  dodgeRate: 0.35,
  vampireRate: 0.25,
  healBoost: 0.4,
  finalDamageBoost: 0.25,
  finalDamageReduce: 0.25,
  combatBoost: 0.2,
  resistanceBoost: 0.2,
  critResist: 0.4,
  comboResist: 0.4,
  counterResist: 0.4,
  stunResist: 0.4,
  dodgeResist: 0.4,
  vampireResist: 0.4,
  speed: 0.3,
  haste: 0.3,
  critDamageReduce: 0.5
}

// 装备基础数值范围（用于洗练时重置数值）
const statBaseRanges = {
  attack: { common: [5, 15], uncommon: [10, 25], rare: [18, 40], epic: [30, 60], legendary: [50, 90], mythic: [80, 130] },
  defense: { common: [3, 10], uncommon: [6, 18], rare: [10, 30], epic: [18, 45], legendary: [30, 70], mythic: [50, 100] },
  health: { common: [30, 80], uncommon: [50, 140], rare: [90, 240], epic: [150, 380], legendary: [250, 600], mythic: [400, 900] },
  speed: { common: [2, 6], uncommon: [4, 10], rare: [7, 16], epic: [12, 25], legendary: [20, 40], mythic: [32, 60] },
  critRate: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.35] },
  critDamageBoost: { common: [0.05, 0.1], uncommon: [0.08, 0.15], rare: [0.12, 0.22], epic: [0.18, 0.32], legendary: [0.25, 0.42], mythic: [0.35, 0.5] },
  comboRate: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.3] },
  counterRate: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.3] },
  stunRate: { common: [0.01, 0.03], uncommon: [0.02, 0.05], rare: [0.03, 0.08], epic: [0.05, 0.12], legendary: [0.08, 0.18], mythic: [0.12, 0.2] },
  dodgeRate: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.35] },
  vampireRate: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.2], mythic: [0.18, 0.25] },
  healBoost: { common: [0.03, 0.08], uncommon: [0.05, 0.12], rare: [0.08, 0.18], epic: [0.12, 0.25], legendary: [0.18, 0.35], mythic: [0.25, 0.4] },
  finalDamageBoost: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.22], mythic: [0.18, 0.25] },
  finalDamageReduce: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.22], mythic: [0.18, 0.25] },
  combatBoost: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.15], legendary: [0.12, 0.18], mythic: [0.15, 0.2] },
  resistanceBoost: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.15], legendary: [0.12, 0.18], mythic: [0.15, 0.2] },
  critResist: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.4] },
  comboResist: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.4] },
  counterResist: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.4] },
  stunResist: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.4] },
  dodgeResist: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.4] },
  vampireResist: { common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.4] },
  spiritRate: { common: [0.05, 0.1], uncommon: [0.08, 0.15], rare: [0.12, 0.22], epic: [0.18, 0.32], legendary: [0.25, 0.42], mythic: [0.35, 0.5] },
  cultivationRate: { common: [0.05, 0.1], uncommon: [0.08, 0.15], rare: [0.12, 0.22], epic: [0.18, 0.32], legendary: [0.25, 0.42], mythic: [0.35, 0.5] },
  haste: { common: [0.03, 0.05], uncommon: [0.04, 0.08], rare: [0.05, 0.12], epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.30] },
  critDamageReduce: { common: [0.03, 0.05], uncommon: [0.05, 0.08], rare: [0.08, 0.12], epic: [0.10, 0.18], legendary: [0.15, 0.30], mythic: [0.20, 0.45] }
}

// 可洗练词条池：仅保留战斗/特殊属性，排除 attack/health/defense/speed 等装备基础数据
tuneRows('forge',{enhance:enhanceConfig,reforge:reforgeConfig},{
  spiritStoneBaseCost:{integer:true},spiritStoneGrowth:{min:1,max:4},enhanceMult:{min:1,max:3},
  perLevelDecay:{max:1},minSuccessRate:{max:1},maxSuccessRate:{max:1},
  costPerAttempt:{integer:true},newStatChance:{max:1}
})
tuneNumbers('forge','rates',enhanceConfig.rarityBaseSuccessRate,Object.fromEntries(Object.keys(enhanceConfig.rarityBaseSuccessRate).map(k=>[k,{min:.001,max:1}])))
for (const [stat,ranges] of Object.entries(statBaseRanges)) tuneNumbers('reforge',stat,ranges)
const reforgeableStats = {
  head: ['stunResist', 'critResist', 'healBoost'],
  body: ['finalDamageReduce', 'counterResist', 'comboResist'],
  legs: ['dodgeRate', 'dodgeResist', 'counterRate'],
  feet: ['dodgeRate', 'dodgeResist', 'haste'],
  shoulder: ['counterRate', 'stunResist', 'resistanceBoost'],
  hands: ['critRate', 'comboRate', 'vampireRate'],
  wrist: ['counterRate', 'vampireRate', 'healBoost', 'critDamageReduce'],
  necklace: ['healBoost', 'critRate'],
  ring1: ['critDamageBoost', 'finalDamageBoost', 'comboRate', 'vampireRate'],
  ring2: ['critDamageReduce', 'resistanceBoost', 'dodgeRate', 'finalDamageReduce'],
  belt: ['combatBoost', 'healBoost', 'counterRate'],
  artifact: ['critRate', 'critDamageBoost', 'comboRate', 'vampireRate', 'stunRate', 'finalDamageBoost']
}

// 强化石类型配置
export const enhanceStoneTypes = {
  common_enhance_stone: { name: '普通强化石', color: '#808080', rarity: 'common', dropZoneMin: 1 },
  advanced_enhance_stone: { name: '高级强化石', color: '#1E90FF', rarity: 'rare', dropZoneMin: 5 },
  supreme_enhance_stone: { name: '至尊强化石', color: '#FFD700', rarity: 'legendary', dropZoneMin: null }
}

function getEnhanceSpiritStoneCost(currentLevel) {
  return Math.round(enhanceConfig.spiritStoneBaseCost * Math.pow(enhanceConfig.spiritStoneGrowth, currentLevel))
}

function getEnhanceStoneCost(currentLevel) {
  return enhanceConfig.stoneCosts[currentLevel + 1] || { type: 'common_enhance_stone', count: 0 }
}

// 取强化某阶（currentLevel+1）所需 BOSS 素材（id/name/count）
function getEnhanceBossMaterialCost(currentLevel) {
  const targetLevel = currentLevel + 1
  const def = getEnhanceBossMaterial(targetLevel)
  if (!def) return null
  return {
    id: def.id,
    name: def.name,
    count: enhanceConfig.bossMaterialCount || 1
  }
}

function getLockLevel(currentLevel) {
  if (currentLevel >= enhanceConfig.lockLevels[1]) return enhanceConfig.lockLevels[1]
  if (currentLevel >= enhanceConfig.lockLevels[0]) return enhanceConfig.lockLevels[0]
  return 0
}

// Save exact values at the last safe point. Reversing a multiplier loses capped
// or rounded values, and legacy items have no recoverable original roll.
export function advanceEnhancement(equipment) {
  const level = equipment.enhanceLevel || 0
  if (getLockLevel(level) === level || !equipment.enhanceAnchor) {
    equipment.enhanceAnchor = { level, stats:{...equipment.stats} }
  }
  for (const [stat,value] of Object.entries(equipment.stats)) {
    if (typeof value !== 'number') continue
    const next = value * enhanceConfig.enhanceMult
    equipment.stats[stat] = statCaps[stat] === undefined ? Math.round(next) : Math.min(next,statCaps[stat])
  }
  equipment.enhanceLevel = level + 1
  if (getLockLevel(level+1)===level+1) delete equipment.enhanceAnchor
}

function enhanceEquipment(equipment, playerGold, playerMaterials, enhanceBonus = 0) {
  if (!equipment || !equipment.stats) {
    return { success: false, message: '无效的装备' }
  }
  const currentLevel = equipment.enhanceLevel || 0
  // 专属装备上限 +15，普通装备上限 +12
  const maxLevel = equipment.isExclusive ? enhanceConfig.exclusiveMaxLevel : enhanceConfig.maxLevel
  if (currentLevel >= maxLevel) {
    return { success: false, message: '装备已达到最大强化等级' }
  }
  const goldCost = getEnhanceSpiritStoneCost(currentLevel)
  if (playerGold < goldCost) {
    return { success: false, message: '灵石不足' }
  }
  const stoneCost = getEnhanceStoneCost(currentLevel)
  const stoneCount = (playerMaterials || []).filter(m => m.kind === 'ore' && m.id === stoneCost.type).length
  if (stoneCount < stoneCost.count) {
    return { success: false, message: `${enhanceStoneTypes[stoneCost.type]?.name || '强化石'}不足` }
  }
  // 12 阶强化每阶需对应难度 BOSS 素材 1 个
  const bossCost = getEnhanceBossMaterialCost(currentLevel)
  if (bossCost) {
    const bossCount = (playerMaterials || []).filter(m => m.kind === 'boss_material' && m.id === bossCost.id).length
    if (bossCount < bossCost.count) {
      return { success: false, message: `BOSS素材【${bossCost.name}】不足` }
    }
  }
  // 专属装备 +13~15 成功率冻结在 +12 的水平（currentLevel=11）
  const effectiveLevel = (equipment.isExclusive && currentLevel >= enhanceConfig.exclusiveSuccessRateFreezeLevel)
    ? enhanceConfig.exclusiveSuccessRateFreezeLevel
    : currentLevel
  // 按品质分档的基础成功率：低品级 > 高品级，每级 −3% 衰减，clamp 5%~95%
  const rarity = equipment.rarity || equipment.quality || 'common'
  const rarityBase = (enhanceConfig.rarityBaseSuccessRate && enhanceConfig.rarityBaseSuccessRate[rarity]) || enhanceConfig.baseSuccessRate
  const successRate = Math.min(
    enhanceConfig.maxSuccessRate,
    Math.max(enhanceConfig.minSuccessRate, rarityBase - effectiveLevel * enhanceConfig.perLevelDecay + (enhanceBonus || 0))
  )
  const isSuccess = Math.random() < successRate
  if (!isSuccess) {
    const anchor = equipment.enhanceAnchor
    const lockLevel = anchor ? Math.max(getLockLevel(currentLevel),anchor.level) : currentLevel
    const oldLevel = currentLevel
    if (anchor && anchor.level === lockLevel) equipment.stats = {...anchor.stats}
    equipment.enhanceLevel = lockLevel
    return {
      success: false,
      message: `强化失败，强化等级从+${oldLevel}回退到+${lockLevel}`,
      goldCost,
      stoneCost,
      bossCost,
      oldLevel,
      newLevel: lockLevel,
      isFailure: true
    }
  }
  const oldStats = { ...equipment.stats }
  const oldLevel = currentLevel
  advanceEnhancement(equipment)
  return {
    success: true,
    message: `强化成功，强化等级+${equipment.enhanceLevel}`,
    goldCost,
    stoneCost,
    bossCost,
    oldStats,
    newStats: equipment.stats,
    oldLevel,
    newLevel: equipment.enhanceLevel,
    successRate: Math.round(successRate * 100)
  }
}

function getStatBaseRange(stat, rarity) {
  const range = statBaseRanges[stat]?.[rarity]
  if (range) return range
  // 如果没有定义，根据属性类型给出合理的默认范围
  const percentStats = ['critRate', 'critDamageBoost', 'critDamageReduce', 'dodgeRate', 'vampireRate',
    'finalDamageBoost', 'finalDamageReduce', 'comboRate', 'counterRate', 'stunRate', 'healBoost',
    'combatBoost', 'resistanceBoost', 'critResist', 'comboResist', 'counterResist', 'stunResist',
    'dodgeResist', 'vampireResist', 'haste']
  if (percentStats.includes(stat)) {
    const rarityRanges = {
      common: [0.02, 0.05], uncommon: [0.03, 0.08], rare: [0.05, 0.12],
      epic: [0.08, 0.18], legendary: [0.12, 0.25], mythic: [0.18, 0.35]
    }
    return rarityRanges[rarity] || [0.03, 0.08]
  }
  return [5, 15]
}

function getRandomValueInRange(range, minFloor = null, isPercent = false) {
  if (!range || !Array.isArray(range) || range.length < 2) {
    if (isPercent) return minFloor !== null ? minFloor * 0.5 : 0.01
    return 1
  }
  const value = range[0] + Math.random() * (range[1] - range[0])
  if (minFloor !== null) {
    return Math.max(minFloor, value)
  }
  return value
}

function clampToStatCap(stat, value) {
  if (statCaps[stat] !== undefined) {
    return Math.min(value, statCaps[stat])
  }
  return value
}

const BASE_STATS = ['attack', 'health', 'defense', 'speed']
const PERCENT_STATS = ['critRate', 'critDamageBoost', 'critDamageReduce', 'dodgeRate', 'vampireRate',
  'finalDamageBoost', 'finalDamageReduce', 'comboRate', 'counterRate', 'stunRate', 'healBoost',
  'combatBoost', 'resistanceBoost', 'critResist', 'comboResist', 'counterResist', 'stunResist',
  'dodgeResist', 'vampireResist', 'haste']

function reforgeEquipment(equipment, playerReforgeStones, confirmNewStats = true, reforgeSafe = false, targetStat = null, playerMaterials = null) {
  if (!equipment || !equipment.stats || !equipment.type) {
    return { success: false, message: '无效的装备' }
  }
  if (playerReforgeStones < reforgeConfig.costPerAttempt) {
    return { success: false, message: '高级洗炼石不足' }
  }
  const availableStats = reforgeableStats[equipment.type] || reforgeableStats.artifact
  const rarity = equipment.rarity || 'common'

  // 按装备品级消耗 1 个对应难度的 BOSS 素材（凡品对应青萝林狼王素材）
  const bossCost = (() => {
    const def = getReforgeBossMaterial(rarity)
    if (!def) return null
    return { id: def.id, name: def.name, count: 1 }
  })()
  if (bossCost) {
    const bossCount = (playerMaterials || []).filter(m => m.kind === 'boss_material' && m.id === bossCost.id).length
    if (bossCount < bossCost.count) {
      return { success: false, message: `BOSS素材【${bossCost.name}】不足` }
    }
  }
  // 预处理：直接删除非法值的可洗练词条
  Object.keys(equipment.stats).forEach(key => {
    if (BASE_STATS.includes(key)) return
    const v = equipment.stats[key]
    if (v === 0 || v === null || v === undefined || Number.isNaN(v)) {
      delete equipment.stats[key]
    }
  })

  // 清理非法/废弃属性：移除不在可洗练池中的属性，移除值为 0 的百分比词条
  const cleanedStats = {}
  Object.entries(equipment.stats).forEach(([stat, value]) => {
    if (BASE_STATS.includes(stat)) {
      cleanedStats[stat] = value
      return
    }
    if (!availableStats.includes(stat)) return
    if (!value || value === 0 || Number.isNaN(value)) return
    cleanedStats[stat] = value
  })
  equipment.stats = cleanedStats

  const oldStats = { ...equipment.stats }

  // 分离基础属性与可洗练词条；基础属性不得洗练
  const baseStats = {}
  const affixStats = {}
  Object.entries(equipment.stats).forEach(([stat, value]) => {
    if (BASE_STATS.includes(stat)) {
      baseStats[stat] = value
    } else {
      affixStats[stat] = value
    }
  })

  // 旧存档中可能存在非法词条（如 spiritRate/cultivationRate/不在可用池中的属性），先清理为可用池
  const cleanAffixStats = {}
  Object.entries(affixStats).forEach(([stat, value]) => {
    if (availableStats.includes(stat)) {
      cleanAffixStats[stat] = value
    }
  })

  // 如果指定了目标词条，仅修改该词条
  let modifyKeys = []
  if (targetStat !== null) {
    if (!availableStats.includes(targetStat) || cleanAffixStats[targetStat] === undefined) {
      return { success: false, message: '该属性不可洗练' }
    }
    modifyKeys = [targetStat]
  } else {
    const keys = Object.keys(cleanAffixStats)
    const count = Math.min(keys.length || 1, Math.floor(Math.random() * 3) + 1)
    modifyKeys = [...keys].sort(() => Math.random() - 0.5).slice(0, count)
    if (modifyKeys.length === 0) {
      modifyKeys = [availableStats[Math.floor(Math.random() * availableStats.length)]].filter(Boolean)
    }
  }

  const resultAffixes = { ...cleanAffixStats }

  modifyKeys.forEach(originStat => {
    let currentStat = originStat
    // 尝试替换成新词条（仅全洗练时）
    if (targetStat === null && Math.random() < reforgeConfig.newStatChance) {
      const availableNew = availableStats.filter(s => s !== originStat && resultAffixes[s] === undefined)
      if (availableNew.length > 0) {
        const newStat = availableNew[Math.floor(Math.random() * availableNew.length)]
        delete resultAffixes[originStat]
        currentStat = newStat
      }
    }

    if (!availableStats.includes(currentStat)) {
      delete resultAffixes[currentStat]
      return
    }

    const baseRange = getStatBaseRange(currentStat, rarity)
    const isPercent = PERCENT_STATS.includes(currentStat)
    const minFloor = isPercent ? baseRange[0] * 0.5 : 1
    let newValue = getRandomValueInRange(baseRange, minFloor, isPercent)

    // 大洗练：正向偏置更强（保底时 0~+40%，非保底 -20%~+60%），上限更高
    const delta = reforgeSafe ? Math.random() * 0.4 : Math.random() * 0.8 - 0.2
    newValue = newValue * (1 + delta)
    newValue = clampToStatCap(currentStat, newValue)

    const baseMin = baseRange[0] * 0.7
    const baseMax = baseRange[1] * 1.5
    newValue = Math.max(baseMin, Math.min(newValue, baseMax))

    // 百分比词条保证最小值 > 0，且不低于该品质基础下限的 50%
    if (isPercent) {
      newValue = Math.max(baseRange[0] * 0.5, newValue)
      resultAffixes[currentStat] = Number(newValue.toFixed(3))
    } else {
      resultAffixes[currentStat] = Math.max(1, Math.round(newValue))
    }
  })

  // 补充词条到当前品质上限
  const maxAffixes = reforgeConfig.affixMaxCount[rarity] || 1
  while (Object.keys(resultAffixes).length < maxAffixes) {
    const availableNew = availableStats.filter(s => resultAffixes[s] === undefined)
    if (availableNew.length === 0) break
    const newStat = availableNew[Math.floor(Math.random() * availableNew.length)]
    const baseRange = getStatBaseRange(newStat, rarity)
    const isPercent = PERCENT_STATS.includes(newStat)
    const minFloor = isPercent ? baseRange[0] * 0.5 : 1
    let value = getRandomValueInRange(baseRange, minFloor, isPercent)
    value = clampToStatCap(newStat, value)
    if (isPercent) {
      value = Math.max(baseRange[0] * 0.5, value)
      resultAffixes[newStat] = Number(value.toFixed(3))
    } else {
      resultAffixes[newStat] = Math.max(1, Math.round(value))
    }
  }

  // 最终合并：基础属性保留 + 新词条
  const finalStats = { ...baseStats, ...resultAffixes }

  // 最终过滤：移除所有值为0/NaN/null的词条
  Object.keys(finalStats).forEach(key => {
    if (BASE_STATS.includes(key)) return
    const v = finalStats[key]
    if (!v || v === 0 || Number.isNaN(v)) delete finalStats[key]
  })

  if (confirmNewStats) {
    equipment.stats = { ...finalStats }
  }
  return {
    success: true,
    message: confirmNewStats ? '洗练成功' : '保留原有属性',
    cost: reforgeConfig.costPerAttempt,
    bossCost,
    oldStats,
    newStats: finalStats,
    confirmed: confirmNewStats,
    targetStat
  }
}

function disassembleEquipment(equipment) {
  if (!equipment) return { success: false, message: '无效的装备' }
  const rarity = equipment.rarity || 'common'
  let commonStones = 0
  let advancedStones = 0
  let supremeStones = 0
  let reforgeStones = 0
  // 高级洗炼石（大洗练）返量低于高级强化石——介于高级强化石与至尊强化石之间
  // 调整：上品及以上装备分解给的强化石数量大幅减少，让强化石系统更稀有
  const rarityRewards = {
    common: { common: 1, reforge: 0 },
    uncommon: { common: 1, reforge: 0 },
    rare: { common: 2, advanced: 1, reforge: 1 },
    epic: { common: 3, advanced: 1, reforge: 1 },
    legendary: { common: 4, advanced: 2, reforge: 1 },
    mythic: { common: 6, advanced: 3, reforge: 2 }
  }
  const rewards = rarityRewards[rarity] || rarityRewards.common
  commonStones += rewards.common || 0
  advancedStones += rewards.advanced || 0
  reforgeStones += rewards.reforge || 0
  if (rarity === 'legendary') {
    if (Math.random() < 0.15) {
      supremeStones += 1   // 仙品 15% 概率额外 1 颗至尊强化石（原 30% 1~2 颗）
    }
  }
  if (rarity === 'mythic') {
    if (Math.random() < 0.4) {
      supremeStones += 1   // 神品 40% 概率 1 颗至尊强化石（原必出 1~3 颗）
    }
  }
  return {
    success: true,
    message: `分解成功`,
    rewards: {
      common_enhance_stone: commonStones,
      advanced_enhance_stone: advancedStones,
      supreme_enhance_stone: supremeStones,
      reforge_stone: reforgeStones
    }
  }
}

import { calculateEquipmentScore, formatEquipmentScore, calculateBuildStrength, getActiveSetBonuses, applySetBonusStats, rarityConfig, setBonuses } from './buildSystem'

export {
  enhanceConfig, reforgeConfig, reforgeableStats, statCaps, statBaseRanges,
  enhanceEquipment, reforgeEquipment, disassembleEquipment,
  getEnhanceSpiritStoneCost, getEnhanceStoneCost, getEnhanceBossMaterialCost, getLockLevel,
  calculateEquipmentScore, formatEquipmentScore, calculateBuildStrength, getActiveSetBonuses, applySetBonusStats, rarityConfig, setBonuses
}
