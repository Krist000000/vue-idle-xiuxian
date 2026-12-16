// 抽奖系统配置

import { getAffixesForSlot, setBonuses, rarityConfig, affixPool, inferAffixQualityTier } from '../plugins/buildSystem'
import { generateRandomCharacter } from '../plugins/characters'
import { tuneRows } from './balance.js'

// 装备品质配置
export const equipmentQualities = {
  mythic: { name: '仙品', color: '#FF0000', weight: 1 },
  legendary: { name: '极品', color: '#FFD700', weight: 3 },
  epic: { name: '上品', color: '#9932CC', weight: 8 },
  rare: { name: '中品', color: '#1E90FF', weight: 18 },
  uncommon: { name: '下品', color: '#228B22', weight: 30 },
  common: { name: '凡品', color: '#8B8B8B', weight: 40 }
}

tuneRows('quality',equipmentQualities,{weight:{min:1,integer:true},name:{}})
// 灵宠品质配置
export const petRarities = {
  divine: { name: '神品', color: '#FF0000', weight: 1 },
  celestial: { name: '仙品', color: '#FFD700', weight: 4 },
  mystic: { name: '玄品', color: '#9932CC', weight: 10 },
  spiritual: { name: '灵品', color: '#1E90FF', weight: 25 },
  mortal: { name: '凡品', color: '#32CD32', weight: 60 }
}

tuneRows('pets',petRarities,{weight:{min:1,integer:true},name:{}})
// 装备类型配置
export const equipmentTypes = [
  'head', 'body', 'legs', 'feet',
  'shoulder', 'hands', 'wrist', 'necklace',
  'ring1', 'ring2', 'belt', 'artifact'
]

export const equipmentTypeNames = {
  head: '头部', body: '衣服', legs: '裤子', feet: '鞋子',
  shoulder: '肩甲', hands: '手套', wrist: '护腕', necklace: '项链',
  ring1: '戒指', ring2: '戒指', belt: '腰带', artifact: '法宝'
}

// 装备名称素材
export const equipmentNameParts = {
  head: ['玄铁盔', '灵玉冠', '紫金环', '天仙帽', '云雾巾', '龙角盔'],
  body: ['天蚕甲', '玄龟铠', '灵蚕衣', '金丝袍', '星辰衫', '龙鳞铠'],
  legs: ['青云裤', '玄铁裙', '灵丝裤', '紫金裳', '星辉裙', '龙鳞护腿'],
  feet: ['踏云靴', '凌波鞋', '风行靴', '星履', '紫电靴', '龙踏'],
  shoulder: ['玄铁肩甲', '灵玉护肩', '紫金肩', '云纹护肩', '龙纹肩'],
  hands: '玄铁手套 灵丝掌 紫金护手 龙爪手套 星辰手 天机手'.split(' '),
  wrist: '玄铁护腕 灵玉镯 紫金腕 甲木腕 星辰环 天机腕'.split(' '),
  necklace: ['灵珠项链', '天珠串', '玄铁链', '灵玉坠', '星辰链', '龙珠链'],
  ring1: ['灵玉戒', '紫金环', '星辰戒', '天机戒', '龙纹戒', '幽冥环'],
  ring2: ['灵玉戒', '紫金环', '星辰戒', '天机戒', '龙纹戒', '幽冥环'],
  belt: ['玄铁带', '灵丝带', '紫金腰', '星辰带', '龙纹带', '天机带'],
  artifact: ['乾坤鼎', '混元钟', '太极图', '造化莲', '盘古幡', '混沌珠', '青锋', '紫电', '玄霜', '赤焰', '天罡', '碧落', '幽冥', '星辰']
}

// 灵宠名称素材
export const petNameParts = [
  '火灵', '水灵', '雷灵', '风灵', '土灵', '冰灵',
  '龙崽', '凤雏', '麒麟', '玄武', '白虎', '朱雀',
  '灵狐', '仙鹤', '灵猴', '天狼', '玄蛇', '灵龟'
]

// 灵宠描述
export const petDescriptions = [
  '拥有强大潜力的灵兽，可随主人征战四方。',
  '通灵之兽，与主人心意相通，忠心不二。',
  '天生异种，蕴含洪荒血脉，前途不可限量。',
  '灵智初开的幼兽，假以时日必成大器。',
  '身怀异禀的灵宠，能为修士提供属性加持。'
]

// 装备属性池
export const equipmentStatPool = {
  attack: { min: [3, 8], max: [15, 40], growth: 5 },
  defense: { min: [2, 6], max: [12, 30], growth: 4 },
  health: { min: [20, 50], max: [100, 300], growth: 30 },
  speed: { min: [1, 3], max: [5, 15], growth: 2 },
  critRate: { min: [0.01, 0.02], max: [0.05, 0.15], growth: 0.02, cap: 0.4 },
  comboRate: { min: [0.01, 0.02], max: [0.05, 0.12], growth: 0.02, cap: 0.3 },
  dodgeRate: { min: [0.01, 0.02], max: [0.04, 0.10], growth: 0.02, cap: 0.35 },
  vampireRate: { min: [0.01, 0.02], max: [0.04, 0.10], growth: 0.02, cap: 0.25 }
}

tuneRows('equipment',equipmentStatPool,{'min.0':{},'min.1':{},'max.0':{},'max.1':{},cap:{max:1}})
for (const [slot,names] of Object.entries(equipmentNameParts)) tuneRows('gearNames',{[slot]:names},Object.fromEntries(names.map((_,i)=>[String(i),{}])))
// 抽奖池配置
export const gachaPools = {
  all: {
    name: '综合池',
    cost: 100,
    characterRate: 0.15,
    artifactRate: 0.45,
    petRate: 0.15,
    resourceRate: 0.25
  },
  character: {
    name: '人物池',
    cost: 150,
    characterRate: 0.25,
    artifactRate: 0.45,
    petRate: 0.10,
    resourceRate: 0.20
  },
  equipment: {
    name: '装备池',
    cost: 120,
    characterRate: 0,
    artifactRate: 0.95,
    petRate: 0,
    resourceRate: 0.05
  },
  artifact: {
    name: '法宝池',
    cost: 180,
    characterRate: 0,
    artifactRate: 0.95,
    petRate: 0,
    resourceRate: 0.05
  },
  pet: {
    name: '灵宠池',
    cost: 200,
    characterRate: 0,
    artifactRate: 0,
    petRate: 0.95,
    resourceRate: 0.05
  }
}

// 资源奖励配置
const resourceRewards = [
  { type: 'spirit_stone', amount: [20, 80] },
  { type: 'reinforce_stone', amount: [1, 5] },
  { type: 'refinement_stone', amount: [1, 3] },
  { type: 'pet_essence', amount: [5, 20] }
]

// 灵宠池专用资源奖励（用于灵宠池十连「剩余格子」填充）
// 单格上限：碎片/精华/结晶 ≤ 50，灵石 ≤ 1000
const petPoolResourceRewards = [
  { type: 'pet_fragment', amount: [10, 50] },
  { type: 'pet_essence', amount: [10, 50] },
  { type: 'phantom_crystal', amount: [10, 50] },
  { type: 'spirit_stone', amount: [200, 1000] }
]

// 灵宠池专用资源奖励生成（供 doPetPoolMultiGacha 填充剩余格子使用）
const generatePetPoolResource = () => {
  const reward = petPoolResourceRewards[Math.floor(Math.random() * petPoolResourceRewards.length)]
  const amount = Math.floor(Math.random() * (reward.amount[1] - reward.amount[0] + 1)) + reward.amount[0]
  return { type: reward.type, amount }
}

// 灵宠池保底间隔：连续 5 次十连抽未获得仙品灵宠，第 5 次必出
export const PET_POOL_PITY_INTERVAL = 5
// 灵宠池每轮十连最多获得的灵宠数
export const PET_POOL_MAX_PETS = 2
// 灵宠池仙品（celestial + divine）基础概率
export const PET_POOL_CELESTIAL_RATE = 0.10

// 根据权重随机选择品质
const pickByWeight = (qualityMap) => {
  const entries = Object.entries(qualityMap)
  const totalWeight = entries.reduce((sum, [, v]) => sum + v.weight, 0)
  let rand = Math.random() * totalWeight
  for (const [key, val] of entries) {
    rand -= val.weight
    if (rand <= 0) return { key, ...val }
  }
  const last = entries[entries.length - 1]
  return { key: last[0], ...last[1] }
}

// 生成随机装备
tuneRows('gacha',gachaPools,{cost:{min:1,integer:true},characterRate:{max:1},artifactRate:{max:1},petRate:{max:1},resourceRate:{max:1}})
export const generateEquipment = (playerLevel = 1, specificType = null) => {
  const type = specificType || equipmentTypes[Math.floor(Math.random() * equipmentTypes.length)]
  const qualityInfo = pickByWeight(equipmentQualities)
  const rarity = qualityInfo.key // 与 buildSystem.rarityConfig 的 key 完全一致
  const nameParts = equipmentNameParts[type] || ['未知']
  const nameBase = nameParts[Math.floor(Math.random() * nameParts.length)]
  const name = `${nameBase}·${rarityConfig[rarity].name}`

  // 词条（接入 buildSystem，使抽奖装备也能吃 build 加成）
  let affixes = getAffixesForSlot(type, rarity)
  // 保底：非凡品装备至少带 1 条词条（凡品本就无词条，符合设定）
  if (affixes.length === 0 && rarity !== 'common') {
    const available = affixPool.filter(a => a.slots.includes(type))
    if (available.length > 0) {
      const affix = available[Math.floor(Math.random() * available.length)]
      const [minVal, maxVal] = affix.baseRange
      const value = minVal + Math.random() * (maxVal - minVal)
      const roundedValue = affix.valueType === 'percent' ? Math.round(value * 1000) / 1000 : Math.round(value)
      affixes = [{
        id: affix.id, name: affix.name, stat: affix.stat,
        value: roundedValue, valueType: affix.valueType, tier: affix.tier,
        qualityTier: inferAffixQualityTier(affix.baseRange, roundedValue)   // M0：补 roll 品质字段，保持词缀字段一致
      }]
    }
  }

  // 套装（epic+ 30% 概率，且与当前部位匹配）
  let setId = null
  if (['epic', 'legendary', 'mythic'].includes(rarity) && Math.random() < 0.3) {
    const candidateSets = setBonuses.filter(s => !s.hero && s.pieces.includes(type))
    if (candidateSets.length > 0) {
      setId = candidateSets[Math.floor(Math.random() * candidateSets.length)].id
    }
  }

  // 根据品质决定属性条数
  const statCountMap = { common: 2, uncommon: 2, rare: 3, epic: 3, legendary: 4, mythic: 5 }
  const statCount = statCountMap[rarity] || 2

  // 随机选取属性
  const allStats = Object.keys(equipmentStatPool)
  const selectedStats = []
  while (selectedStats.length < statCount && allStats.length > 0) {
    const idx = Math.floor(Math.random() * allStats.length)
    selectedStats.push(allStats.splice(idx, 1)[0])
  }

  // 品质倍率
  const qualityMultiplier = { common: 1, uncommon: 1.2, rare: 1.5, epic: 2, legendary: 3, mythic: 5 }
  const multiplier = qualityMultiplier[rarity] || 1

  // 生成属性值
  const stats = {}
  selectedStats.forEach(stat => {
    const config = equipmentStatPool[stat]
    const minVal = config.min[0] + (config.min[1] - config.min[0]) * (playerLevel / 100)
    const maxVal = config.max[0] + (config.max[1] - config.max[0]) * (playerLevel / 100)
    let value = minVal + Math.random() * (maxVal - minVal)
    value *= multiplier
    
    const cap = config.cap
    if (cap !== undefined) {
      value = Math.min(value, cap)
    }
    
    if (['critRate', 'comboRate', 'dodgeRate', 'vampireRate'].includes(stat)) {
      stats[stat] = Math.round(value * 1000) / 1000
    } else {
      stats[stat] = Math.round(value)
    }
  })

  return {
    id: `eq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    type,
    slot: type,
    rarity,
    quality: rarity,
    qualityInfo: { name: rarityConfig[rarity].name, color: rarityConfig[rarity].color },
    stats,
    affixes,
    setId,
    enhanceLevel: 0,
    requiredRealm: Math.max(1, playerLevel - Math.floor(Math.random() * 5))
  }
}

// 生成随机灵宠
export const generatePet = (playerLevel = 1) => {
  const rarityInfo = pickByWeight(petRarities)
  const nameBaseIdx = Math.floor(Math.random() * petNameParts.length)
  const nameBase = petNameParts[nameBaseIdx]
  const name = `${nameBase}·${rarityInfo.name}`
  const description = petDescriptions[Math.floor(Math.random() * petDescriptions.length)]

  // 立绘 templateId：按 nameBase 在 petNameParts 中的索引分配
  // 形如 'pet_kind_01'..'pet_kind_18'，对应 public/pets/ 下的立绘资源
  const templateId = `pet_kind_${String(nameBaseIdx + 1).padStart(2, '0')}`

  // 品质倍率
  const rarityMultiplier = { mortal: 1, spiritual: 1.5, mystic: 2, celestial: 3, divine: 5 }
  const multiplier = rarityMultiplier[rarityInfo.key] || 1
  const levelBonus = 1 + (playerLevel - 1) * 0.05

  // 生成基础战斗属性
  const combatAttributes = {
    attack: Math.round((5 + Math.random() * 10) * multiplier * levelBonus),
    health: Math.round((30 + Math.random() * 50) * multiplier * levelBonus),
    defense: Math.round((3 + Math.random() * 8) * multiplier * levelBonus),
    speed: Math.round((2 + Math.random() * 5) * multiplier * levelBonus),
    critRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    comboRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    counterRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    stunRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    dodgeRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    vampireRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    critResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    comboResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    counterResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    stunResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    dodgeResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    vampireResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    healBoost: 0,
    critDamageBoost: 0,
    critDamageReduce: 0,
    finalDamageBoost: 0,
    finalDamageReduce: 0,
    combatBoost: 0,
    resistanceBoost: 0
  }

  return {
    id: `pet_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    type: 'pet',
    description,
    rarity: rarityInfo.key,
    level: 1,
    star: 0,
    templateId,
    currentSkin: 0,
    combatAttributes
  }
}

// 生成资源奖励
export const generateResource = () => {
  const reward = resourceRewards[Math.floor(Math.random() * resourceRewards.length)]
  const amount = Math.floor(Math.random() * (reward.amount[1] - reward.amount[0] + 1)) + reward.amount[0]
  return { type: reward.type, amount }
}

// 执行一次抽奖
// pityState: 可选，{ fiveStarPity: number, fourStarPity: number } 用于跨调用累计
// 若提供 pityState，会原地累加保底计数；返回结果后调用方需自行保存 pityState
export const doGacha = (poolType, playerLevel = 1, pityState = null) => {
  const pool = gachaPools[poolType]
  if (!pool) return null

  const isCharacterPool = poolType === 'character' || poolType === 'all'
  const PITY_INTERVAL_5STAR = 50
  const PITY_INTERVAL_4STAR = 5

  const rand = Math.random()
  let category

  // 人物池/综合池：单抽也按概率正常出
  if (rand < pool.characterRate) {
    category = 'character'
  } else if (rand < pool.characterRate + pool.artifactRate) {
    category = 'artifact'
  } else if (rand < pool.characterRate + pool.artifactRate + pool.petRate) {
    category = 'pet'
  } else {
    category = 'resource'
  }

  let result = null
  switch (category) {
    case 'character':
      result = { category, item: generateRandomCharacter() }
      break
    case 'artifact':
      result = { category, item: generateEquipment(playerLevel, 'artifact') }
      break
    case 'pet':
      result = { category, item: generatePet(playerLevel) }
      break
    case 'resource':
      result = { category, item: generateResource() }
      break
  }

  // 单抽保底：人物池/综合池 5 抽内无 4 星以上，第 5 抽替换为 4 星
  // 50 抽内无 5 星，第 50 抽替换为 5 星
  if (result && pityState && isCharacterPool) {
    if (pityState.fiveStarPity === undefined) pityState.fiveStarPity = 0
    if (pityState.fourStarPity === undefined) pityState.fourStarPity = 0

    if (result.category === 'character') {
      if (result.item.star === 5) {
        pityState.fiveStarPity = 0
        pityState.fourStarPity = 0
      } else if (result.item.star === 4) {
        pityState.fiveStarPity++
        pityState.fourStarPity = 0
      } else {
        pityState.fiveStarPity++
        pityState.fourStarPity++
      }
    } else {
      pityState.fiveStarPity++
      pityState.fourStarPity++
    }

    // 五星保底
    if (pityState.fiveStarPity >= PITY_INTERVAL_5STAR) {
      result = { category: 'character', item: generateRandomCharacter(5) }
      pityState.fiveStarPity = 0
      pityState.fourStarPity = 0
    }
    // 四星保底
    else if (pityState.fourStarPity >= PITY_INTERVAL_4STAR) {
      result = { category: 'character', item: generateRandomCharacter(4) }
      pityState.fourStarPity = 0
    }
  }

  return result
}

// 批量抽奖（保底规则：人物池/综合池每 5 次保底一次 4 星或以上；每 50 抽保底一次 5 星）
// 5星基础概率1%、4星基础概率19%。若 5 次内未出现 4 星或以上人物，则把第 5 次替换为 4 星人物
// 若 50 次内未出现 5 星人物，则把第 50 次替换为 5 星人物
// 每轮最多获得 2 个人物
// pityState: 可选，{ fiveStarPity: number, fourStarPity: number } 跨调用累计
export const doMultiGacha = (poolType, count, playerLevel = 1, pityState = null) => {
  const results = []
  const isCharacterPool = poolType === 'character' || poolType === 'all'
  const PITY_INTERVAL_4STAR = 5
  const PITY_INTERVAL_5STAR = 50
  const MAX_CHARACTERS = 2
  let characterCount = 0

  // 初始化保底状态
  const localPity = pityState || { fiveStarPity: 0, fourStarPity: 0 }

  for (let i = 0; i < count; i++) {
    // 在循环内部单独使用一份临时 pity 副本，doGacha 会修改它
    const tempPity = { fiveStarPity: localPity.fiveStarPity, fourStarPity: localPity.fourStarPity }
    const result = doGacha(poolType, playerLevel, isCharacterPool ? tempPity : null)
    // 同步回 localPity
    if (isCharacterPool) {
      localPity.fiveStarPity = tempPity.fiveStarPity
      localPity.fourStarPity = tempPity.fourStarPity
    }

    // 限制每轮最多获得 2 个人物
    if (result && result.category === 'character' && characterCount >= MAX_CHARACTERS) {
      // 超出限制，替换为资源（不计入保底——保底只针对人物抽取次数）
      results.push({ category: 'resource', item: generateResource() })
    } else {
      if (result) results.push(result)
      if (result && result.category === 'character') {
        characterCount++
      }
    }
  }

  // 同步回传入的 pityState
  if (pityState) {
    pityState.fiveStarPity = localPity.fiveStarPity
    pityState.fourStarPity = localPity.fourStarPity
  }

  return results
}

// 生成指定稀有度的灵宠（celestial 或 divine），仅用于灵宠池保底
const generatePetWithRarity = (playerLevel, rarityKey) => {
  const rarityInfo = petRarities[rarityKey] || petRarities.celestial
  const nameBaseIdx = Math.floor(Math.random() * petNameParts.length)
  const nameBase = petNameParts[nameBaseIdx]
  const name = `${nameBase}·${rarityInfo.name}`
  const description = petDescriptions[Math.floor(Math.random() * petDescriptions.length)]
  const templateId = `pet_kind_${String(nameBaseIdx + 1).padStart(2, '0')}`
  const rarityMultiplier = { mortal: 1, spiritual: 1.5, mystic: 2, celestial: 3, divine: 5 }
  const multiplier = rarityMultiplier[rarityKey] || 3
  const levelBonus = 1 + (playerLevel - 1) * 0.05
  const combatAttributes = {
    attack: Math.round((5 + Math.random() * 10) * multiplier * levelBonus),
    health: Math.round((30 + Math.random() * 50) * multiplier * levelBonus),
    defense: Math.round((3 + Math.random() * 8) * multiplier * levelBonus),
    speed: Math.round((2 + Math.random() * 5) * multiplier * levelBonus),
    critRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    comboRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    counterRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    stunRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    dodgeRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    vampireRate: Math.min(0.5, Math.round((0.01 + Math.random() * 0.03) * multiplier * 100) / 100),
    critResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    comboResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    counterResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    stunResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    dodgeResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    vampireResist: Math.min(0.5, Math.round((0.01 + Math.random() * 0.02) * multiplier * 100) / 100),
    healBoost: 0,
    critDamageBoost: 0,
    critDamageReduce: 0,
    finalDamageBoost: 0,
    finalDamageReduce: 0,
    combatBoost: 0,
    resistanceBoost: 0
  }
  return {
    id: `pet_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name, type: 'pet', description,
    rarity: rarityKey, level: 1, star: 0,
    templateId, currentSkin: 0, combatAttributes
  }
}

// 灵宠池十连抽（专用于 pet 池）
// 规则：
//  1. 每轮最多 2 只灵宠，剩余格子填充资源（碎片/精华/结晶/灵石，有上限）
//  2. 仙品（celestial + divine）基础概率 10%（其中 divine 占 1/5）
//  3. 连续 5 次十连抽未获得仙品灵宠，第 5 次必出一只仙品
//  4. pityState.petPity 跨调用累计；抽出仙品时归零
//  5. 单抽走 doGacha（保持原行为）；此函数仅用于灵宠池九连
export const doPetPoolMultiGacha = (count, playerLevel = 1, pityState = null) => {
  const results = []
  const localPity = pityState && typeof pityState.petPity === 'number' ? pityState.petPity : 0
  let petPity = localPity
  let petCount = 0
  let celestialDroppedThisRound = false

  // 第一阶段：决定本轮要不要出仙品保底
  let forceCelestialAt = -1
  if (petPity + 1 >= PET_POOL_PITY_INTERVAL) {
    // 本轮必出一只仙品（在某个灵宠格子强制出）
    forceCelestialAt = Math.floor(Math.random() * count)
  }

  for (let i = 0; i < count; i++) {
    // 已达到灵宠上限，剩余格子填充资源
    if (petCount >= PET_POOL_MAX_PETS) {
      results.push({ category: 'resource', item: generatePetPoolResource() })
      continue
    }

    // 强制保底格子：必出仙品
    if (i === forceCelestialAt) {
      const rarityKey = Math.random() < 0.2 ? 'divine' : 'celestial'
      results.push({ category: 'pet', item: generatePetWithRarity(playerLevel, rarityKey) })
      petCount++
      celestialDroppedThisRound = true
      petPity = 0
      continue
    }

    // 普通格子：10% 概率出仙品灵宠
    if (Math.random() < PET_POOL_CELESTIAL_RATE) {
      const rarityKey = Math.random() < 0.2 ? 'divine' : 'celestial'
      results.push({ category: 'pet', item: generatePetWithRarity(playerLevel, rarityKey) })
      petCount++
      celestialDroppedThisRound = true
      petPity = 0
      continue
    }

    // 70% 概率出普通灵宠（mystic / spiritual / mortal）
    if (Math.random() < 0.7) {
      const normalRarities = {
        mystic: petRarities.mystic,
        spiritual: petRarities.spiritual,
        mortal: petRarities.mortal
      }
      const rarityInfo = pickByWeight(normalRarities)
      const pet = generatePet(playerLevel)
      pet.rarity = rarityInfo.key
      const nameBaseIdx = Math.floor(Math.random() * petNameParts.length)
      pet.name = `${petNameParts[nameBaseIdx]}·${rarityInfo.name}`
      pet.templateId = `pet_kind_${String(nameBaseIdx + 1).padStart(2, '0')}`
      results.push({ category: 'pet', item: pet })
      petCount++
      continue
    }

    // 剩余：填充资源
    results.push({ category: 'resource', item: generatePetPoolResource() })
  }

  // 若本轮本应保底但循环中未触发（例如所有灵宠格子已被 MAX_PETS 占满而错过 forceCelestialAt）
  // 则把已出灵宠中的第一只替换为仙品，确保保底必生效
  if (forceCelestialAt >= 0 && !celestialDroppedThisRound) {
    const petIndices = results
      .map((r, idx) => (r && r.category === 'pet') ? idx : -1)
      .filter(idx => idx >= 0)
    if (petIndices.length > 0) {
      const replaceIdx = petIndices[0]
      const rarityKey = Math.random() < 0.2 ? 'divine' : 'celestial'
      results[replaceIdx] = { category: 'pet', item: generatePetWithRarity(playerLevel, rarityKey) }
      celestialDroppedThisRound = true
      petPity = 0
    } else {
      // 极端情况：本轮连 1 只灵宠都没出，强制补一只仙品（突破 MAX_PETS 限制）
      results.push({ category: 'pet', item: generatePetWithRarity(playerLevel, 'celestial') })
      celestialDroppedThisRound = true
      petPity = 0
    }
  }

  // 若本轮未出仙品，保底计数 +1
  if (!celestialDroppedThisRound) {
    petPity += 1
  }

  // 同步回 pityState
  if (pityState) {
    pityState.petPity = petPity
  }

  return results
}

// 角色上限放宽的批量抽奖（保底版本）
// 五星保底不受 MAX_CHARACTERS=2 限制（保底必出）
// 四星保底也强制突破 2 人限制
export const doMultiGachaWithPity = (poolType, count, playerLevel = 1, pityState = null) => {
  const results = []
  const isCharacterPool = poolType === 'character' || poolType === 'all'
  const PITY_INTERVAL_4STAR = 5
  const PITY_INTERVAL_5STAR = 50
  const MAX_CHARACTERS = 2
  let characterCount = 0

  const localPity = pityState || { fiveStarPity: 0, fourStarPity: 0 }

  for (let i = 0; i < count; i++) {
    const tempPity = { fiveStarPity: localPity.fiveStarPity, fourStarPity: localPity.fourStarPity }
    const result = doGacha(poolType, playerLevel, isCharacterPool ? tempPity : null)
    if (isCharacterPool) {
      localPity.fiveStarPity = tempPity.fiveStarPity
      localPity.fourStarPity = tempPity.fourStarPity
    }

    // 五星/四星保底时不受人物上限限制（保底必出）
    const isGuaranteedHighStar = result && result.category === 'character' && result.item.star >= 4
      && (localPity.fiveStarPity === 0 || localPity.fourStarPity === 0)

    if (result && result.category === 'character' && characterCount >= MAX_CHARACTERS && !isGuaranteedHighStar) {
      // 超出限制，替换为资源
      results.push({ category: 'resource', item: generateResource() })
    } else {
      if (result) results.push(result)
      if (result && result.category === 'character') {
        characterCount++
      }
    }
  }

  if (pityState) {
    pityState.fiveStarPity = localPity.fiveStarPity
    pityState.fourStarPity = localPity.fourStarPity
  }

  return results
}
