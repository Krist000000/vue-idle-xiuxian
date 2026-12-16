import { defineStore } from 'pinia'
import { GameDB } from './db'
import { useAuthStore } from './auth'
import { pillRecipes, tryCreatePill, calculatePillEffect, pillGrades } from '../plugins/pills'
import { encryptData, decryptData, validateData, recompressBlob, toLocalBlob } from '../plugins/crypto'
import { encryptSaveAsync, compressEncryptSaveAsync, decryptToStringAsync, decryptSaveMetaAsync } from '../utils/saveCrypto'
import { getRealmName, getRealmLength } from '../plugins/realm'
import { getAffixesForSlot, getActiveSetBonuses, applySetBonusStats, calculateEquipmentScore, calculateBuildStrength, calculateTotalBuild, migrateEquipmentFields } from '../plugins/buildSystem'
import { craftCurrencies, applyCraftCurrency, disassembleCurrencyRewards, getCraftCost } from '../plugins/craftCurrency'
import { getRuneStats, getRandomRune, RUNE_ELEMENTS, runes } from '../plugins/runes'
import { petNameParts } from '../plugins/gacha'
import { getSkillsForBreakthrough, deduplicateSkills, getInitialSkills } from '../plugins/skills'
import { calculateLevelExp, calculateStatIncrease, calculateBreakthroughCost, getRealmByLevel, getReforgeBossMaterial, BOSS_MATERIALS, getBossMaterialForLevel, BOSS_TICKETS, getBossMaterialBaseValue, CHARACTER_BOSS_TICKETS } from '../plugins/cultivationSystem'
import { getEffortCap, rebirthCharacter, getEffectiveBaseStats, recalculateMemberBaseStats, isMemberBaseStatsAbnormal, GROWTH_RATE, starConfig as characterStarConfig, characterList } from '../plugins/characters'
import { characterInnerPillList } from '../plugins/materials'
import { enhanceEquipment, reforgeEquipment, disassembleEquipment, enhanceConfig, reforgeConfig, getEnhanceBossMaterialCost } from '../plugins/equipment'
import { generateExclusiveEquipment, EXCLUSIVE_EQUIP_CONFIG, EXCLUSIVE_EQUIP_SLOTS, getExclusiveMultiplier } from '../plugins/exclusiveEquipment'
import { getResonanceBuildMultiplier } from '../plugins/schoolResonance'
import { getPetSkinCount, getPetTemplateId, PET_MAX_STAR } from '../plugins/pets'
import {
  BLACK_MARKET_CONFIG,
  PHASE_PRICE_MULT,
  ZONE_UNLOCK_LEVEL,
  SEEK_BASE_PRICE,
  SEEK_CONFIG,
  CRAFT_ZONE_PROGRESS,
  CRAFT_EXCHANGE_CONFIG,
  RUNE_EXCHANGE_CONFIG,
  getCraftCurrencyPrice,
  getRunePrice,
  rollBlackMarketItems,
  getManualRefreshCost,
  getSeekMaterialPrice
, BOUNTY_CONFIG, rollBountyBoard, getBountyRerollCost, BARTER_CONFIG, getBarterTargets,
  SKIN_SHOP_CONFIG, rollSkinShopItems, getSkinShopRefreshCost,
  BOSS_TICKET_SHOP_CONFIG, rollBossTicketShopItems } from '../plugins/shopConfig'
import { getPhaseByLevel } from '../plugins/cultivationSystem'
import { HEROES, ascendGoldenImmortal, breakthroughHero, createHeroRoster, gainHeroExperience, getHeroRealm, getHeroSigilSlots, heroSigils, normalizeHeroProgression, starterTeam, syncHeroSkills, syncHeroStats } from '../plugins/heroProgression'
import { normalizeIntent, getIntentPresetLimit } from '../plugins/combatIntent'
import { SKILL_SLOT_COUNT } from '../plugins/skillSlots'
import { normalizeSkillChain } from '../plugins/skillChain'
import { normalizeFormationState, FORMATION_MAP, addFormationBattle } from '../plugins/formations'
import { normalizeComboState, getComboSlotCount, addComboPages, COMBO_MAP } from '../plugins/combos'
import { normalizeOmenState, rollOmens, aggregateOmenReward, OMEN_MAP } from '../plugins/omens'
import { normalizeEncounterState, ENCOUNTERS, ENCOUNTER_MAP, resolveEncounter, autoChooseOption } from '../plugins/encounters'
import { normalizeTowerState, rollBlessingChoices, generateTowerFloor, towerFirstClearReward, TOWER_MAX_FLOOR, BLESSING_MAP } from '../plugins/tower'
import { INSIGHT_MAP } from '../plugins/buildDepth.js'
import { normalizeShadowDifficulty, SHADOW_DIFFICULTIES } from '../plugins/daoShadow.js'
import { normalizeDaoFruitState, allocateDaoFruit, DAO_FRUIT_MAP } from '../plugins/daoFruit.js'
import { canReincarnate, reincarnate, CYCLE_MAX } from '../plugins/reincarnation.js'
import { normalizeSeasonState, addSeasonProgress, claimWeeklyTask, buySeasonShop, advanceSeasonWeek, claimTowerMilestones } from '../plugins/season.js'
import { getHeroSkinLimit } from '../plugins/heroArt'
import { getHeroBoss, heroBosses } from '../plugins/heroBosses'
import { defaultFxQuality } from '../utils/device.js'
import { scoreHeroGear } from '../plugins/heroEquipment'
import { migrateGearBook, presetGearIds, gearSlotNames } from '../plugins/gearCollection.js'
import { planGear } from '../plugins/gearPlan.js'
const equipmentSlots = { head:'头部', body:'衣服', legs:'裤子', feet:'鞋子', shoulder:'肩甲', hands:'手套', wrist:'护腕', necklace:'项链', ring1:'戒指1', ring2:'戒指2', belt:'腰带', artifact:'法宝' }

function bagEquipment(store, slot) {
  if (!Object.hasOwn(equipmentSlots, slot)) return []
  const used = new Set()
  for (const owner of [store, ...store.sectMembers]) {
    for (const item of Object.values(owner?.equippedArtifacts || {})) {
      if (item) used.add(item.id ?? item)
    }
  }
  return store.items.filter(item => item && !['pet','material'].includes(item.type) &&
    (item.slot || item.type) === slot && !used.has(item.id ?? item))
}

// 装备出售/分解相关常量
// 出售折价率：出售价 = max(1, round(装备评分 * SELL_DISCOUNT_RATE)) 灵石
const SELL_DISCOUNT_RATE = 0.1

// 通胀治理：月度累计出售折价阶梯
// 每月重置一次累计计数，当月累计出售量超过阈值后折价率阶梯下降
// 阈值：前 50 件原价 0.1，50-150 件降至 0.06，150-300 件降至 0.03，300+ 件降至 0.015
// 目的：斩断"挂机产装备→出售变现灵石"的无限乘数，重度玩家月度回收后变现效率衰减
const SELL_TIER_THRESHOLDS = [
  { upTo: 50, rate: 0.1 },      // 原价
  { upTo: 150, rate: 0.06 },    // 降 40%
  { upTo: 300, rate: 0.03 },    // 降 70%
  { upTo: Infinity, rate: 0.015 } // 降 85%，重度变现玩家的地板价
]
function getSellDiscountRate(soldCount) {
  for (const tier of SELL_TIER_THRESHOLDS) {
    if (soldCount <= tier.upTo) return tier.rate
  }
  return SELL_TIER_THRESHOLDS[SELL_TIER_THRESHOLDS.length - 1].rate
}
// 获取当月 monthKey（YYYY-MM），用于跨月重置计数器
function getCurrentMonthKey() {
  const d = new Date()
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
}
// 分解产出映射（基于品质）：强化石数量 + 洗练石数量（凡品不产洗练石）
const EQUIPMENT_SLOTS = ['head', 'body', 'legs', 'feet', 'shoulder', 'hands', 'wrist', 'necklace', 'ring1', 'ring2', 'belt', 'artifact']
const QUALITY_STONE_MAP = {
  mythic: 6,
  legendary: 5,
  epic: 4,
  rare: 3,
  uncommon: 2,
  common: 1
}
// 是否装备类物品（兼容 gacha 生成 type=槽位 与 挂机生成 type='equipment' 两种形态）
// 严格排除 pet/material 等非装备类型
const isEquipmentItem = item => !!item && item.type !== 'pet' && item.type !== 'material' && (item.type === 'equipment' || (item.slot && EQUIPMENT_SLOTS.includes(item.slot)))

// ===== 灵宠加成倍率计算（单一真相源，供 store + 两个视图共用） =====
// 公式：petMult = 1 + qualityBaseBonus + compoundGrowth
//   qualityBaseBonus  品质基础加成（即使 level=1 star=0 也生效，保底不为 0）
//   compoundGrowth     复利成长（starMult * levelMult - 1，随升星/升级增长）
//   starGrowth  = 0.01 * qualityMultiplier（神品 2%/星）
//   levelGrowth = 0.02 * qualityMultiplier（神品 4%/级，= 2 × 升星）
// 示例（divine）：
//   lvl1  star0 → 1 + 0.15 + 0    = 1.15  (+15%)
//   lvl30 star5 → 1 + 0.15 + 2.45 = 3.60  (+260%)
const PET_QUALITY_BASE_BONUS = {
  divine: 0.15, celestial: 0.12, mystic: 0.09, spiritual: 0.06, mortal: 0.03
}
const PET_QUALITY_MULTIPLIER = {
  divine: 2.0, celestial: 1.8, mystic: 1.6, spiritual: 1.4, mortal: 1.2
}
// 计算出战灵宠的属性倍率（attack/health/defense/speed 通用）
export function computePetMultiplier(pet) {
  if (!pet) return 1
  const qualityMultiplier = PET_QUALITY_MULTIPLIER[pet.rarity] || 1.2
  const baseBonus = PET_QUALITY_BASE_BONUS[pet.rarity] || 0.03
  const starGrowth = 0.01 * qualityMultiplier
  const levelGrowth = 0.02 * qualityMultiplier
  const starMult = Math.pow(1 + starGrowth, pet.star || 0)
  const levelMult = Math.pow(1 + levelGrowth, Math.max(0, (pet.level || 1) - 1))
  const compoundGrowth = starMult * levelMult - 1
  return 1 + baseBonus + compoundGrowth
}

// 云同步节流计时器（模块级，不进入存档）
let cloudSyncTimer = null
// 上次自动云同步的墙钟时间：自动同步最小间隔（默认 60s）
let lastAutoCloudSyncAt = 0
const AUTO_CLOUD_SYNC_MIN_INTERVAL = 60000

// 多字段保护：判断本地存档是否在关键进度上显著领先云端，从而拒绝云端覆盖。
// 修复历史缺陷：旧版 migrate 只看 cultivationPool 一个字段，玩家下午炼丹/打装备/升灵宠
// 但修为池没怎么涨时保护不触发，下午进度被上午云端静默覆盖。
// 现扩展为多字段综合判定：任一关键字段显著领先即触发保护。
function _shouldProtectLocal(local, cloud) {
  if (!local || !cloud) return { shouldProtect: false }
  const num = v => (typeof v === 'number' && isFinite(v) ? v : 0)

  // 关键进度字段（数值越大越领先）
  const fields = [
    { key: 'level',          label: '等级',     ratio: 1.2 },   // 本地 > 云端 1.2 倍触发保护
    { key: 'spiritStones',   label: '灵石',     ratio: 2.0 },
    { key: 'cultivationPool',label: '修为池',   ratio: 1.5 },
    { key: 'gold',           label: '金币',     ratio: 2.0 },
  ]
  for (const f of fields) {
    const lv = num(local[f.key])
    const cv = num(cloud[f.key])
    if (lv > 0 && lv > cv * f.ratio) {
      return { shouldProtect: true, reason: `${f.label} 本地=${lv} 云端=${cv}（本地 > 云端×${f.ratio}）` }
    }
  }
  // 装备数量：本地明显比云端多 → 保护
  const localEquipCount = Array.isArray(local.equipments) ? local.equipments.length : 0
  const cloudEquipCount = Array.isArray(cloud.equipments) ? cloud.equipments.length : 0
  if (localEquipCount > cloudEquipCount + 3) {
    return { shouldProtect: true, reason: `装备数量 本地=${localEquipCount} 云端=${cloudEquipCount}` }
  }
  // 灵宠等级总和：本地比云端高 50% 以上 → 保护
  const petLevelSum = pets => Array.isArray(pets) ? pets.reduce((s, p) => s + num(p?.level), 0) : 0
  const localPetLevel = petLevelSum(local.pets)
  const cloudPetLevel = petLevelSum(cloud.pets)
  if (localPetLevel > 0 && localPetLevel > cloudPetLevel * 1.5) {
    return { shouldProtect: true, reason: `灵宠等级总和 本地=${localPetLevel} 云端=${cloudPetLevel}` }
  }
  return { shouldProtect: false }
}

export const usePlayerStore = defineStore('player', {
  state: () => ({
    // 保存防抖计时器（不持久化）
    saveTimer: null,
    pendingSave: false,
    lastSaveTime: 0,
    // 云存档：登录后保存自动同步；cloudConflicts 为分支③待用户抉择的冲突列表
    cloudConflicts: [],
    cloudSyncStatus: '',
    // GM 礼包收件箱（全局）：登录/启动自动拉取，供顶部铃铛红点与设置页共用
    gifts: [],
    // 当前存档所在槽位（null 表示尚未指定，自动存档时默认写入槽位 1）
    currentSlot: null,
    // 是否新玩家
    isNewPlayer: true,
    // GM模式开关
    isGMMode: false,
    // 主题设置：默认日间模式（需用户主动开启才为夜间）
    isDarkMode: localStorage.getItem('darkMode') === 'true',
    // 立绘动态效果开关（点击立绘时加载并播放视频），默认开启
    dynamicPortrait: localStorage.getItem('dynamicPortrait') !== 'false',
    autoPerformance: localStorage.getItem('autoPerformance') !== 'false',
    // 移动端下拉刷新开关：默认锁定（true=禁用下拉刷新，避免误触刷新页面丢存档）
    // 用户可在设置中关闭以恢复原生下拉刷新行为
    disablePullToRefresh: localStorage.getItem('disablePullToRefresh') !== 'false',
    // 击杀BOSS立绘突入动画开关，默认开启
    bossKillAnimation: localStorage.getItem('bossKillAnimation') !== 'false',
    // 特效档位：'ultra'(极致) | 'high'(全特效) | 'medium'(降频平衡) | 'low'(关闭装饰动画)
    // 未设置时按屏幕宽度智能默认：移动端(<=768px)默认 medium，桌面默认 high
    // 极致档不做自动默认，需用户在设置中手动开启
    fxQuality: (() => {
      const saved = localStorage.getItem('fxQuality')
      if (saved === 'ultra' || saved === 'high' || saved === 'medium' || saved === 'low') return saved
      return typeof window !== 'undefined' ? defaultFxQuality(window) : 'high'
    })(),
    // 每个角色的击杀立绘设置：{ [memberId]: skinIndex }
    // skinIndex: 0=原立绘 1=skin1 2=skin2 3=skin3 ...
    // 击杀BOSS时按实际斩杀者(memberId)取其对应立绘索引；该角色未设置则用原立绘(0)；
    // 斩杀者无法确定时从存活队伍成员中随机选一个，并使用其设置。
    // 三人出战时每个角色都可独立设置自己的击杀立绘，避免全局只设一个的 bug。
    characterKillSkins: JSON.parse(localStorage.getItem('characterKillSkins') || '{}'),
    // 每个灵宠的击杀立绘设置：{ [petTemplateId]: skinIndex }
    // 击杀BOSS时若玩家有出战灵宠(activePet)，1s 后从另一侧弹出该灵宠立绘
    // 灵宠未设置则用原立绘(0)；键使用 pet.templateId（与 getPetTemplateId 一致）
    petKillSkins: JSON.parse(localStorage.getItem('petKillSkins') || '{}'),
    // 存档时间戳 / 战力快照：必须在 state 中声明，否则 Pinia 的 $state 不包含它们，
    // 导致写盘与云同步的 payload 缺少 _saveTime（历史上表现为云同步一直跳过上传）。
    _saveTime: 0,
    _teamPower: 0,
    // 灵宠系统
    activePet: null, // 当前出战的灵宠
    _petNaturalSnapshot: null, // 出战灵宠前的自然属性快照（用于精确还原，避免重复叠加）
    petEssence: 0, // 灵宠精华
    petConfig: {
      rarityMap: {
        divine: { name: '神品', color: '#FF0000', probability: 0.02, essenceBonus: 50 },
        celestial: { name: '仙品', color: '#FFD700', probability: 0.08, essenceBonus: 30 },
        mystic: { name: '玄品', color: '#9932CC', probability: 0.15, essenceBonus: 20 },
        spiritual: { name: '灵品', color: '#1E90FF', probability: 0.25, essenceBonus: 10 },
        mortal: { name: '凡品', color: '#32CD32', probability: 0.5, essenceBonus: 5 }
      }
    },
    // 基础属性
    name: '无名修士',
    nameChangeCount: 0, // 洞天字号修改次数
    level: 1, // 境界等级
    realm: '练气期一层', // 当前境界名称
    cultivation: 0, // 当前修为值（兼容旧存档）
    maxCultivation: 100, // 当前境界最大修为值（兼容旧存档）
    cultivationPool: 0, // 公共修为池
    spirit: 1000, // 灵力值
    maxSpirit: 1000, // 灵力上限
    spiritRate: 1, // 灵力获取倍率
    currentSlot: null, // 当前手动选择的存档槽位
    autoSaveSlot: null, // 自动保存槽位（null表示使用临时自动保存位置）
    luck: 1, // 幸运值
    cultivationRate: 1, // 修炼速率
    herbRate: 1, // 灵草获取倍率
    alchemyRate: 1, // 炼丹成功率加成
    // 丹药系统
    pills: [], // 丹药库存
    pillFragments: {}, // 丹方残页（key为丹方ID，value为数量）
    pillRecipes: [], // 已获得的完整丹方
    activeEffects: [], // 当前生效的丹药效果列表
    pillsCrafted: 0, // 炼制丹药次数
    pillsConsumed: 0, // 服用丹药次数
    ownedPills: {}, // 丹药持有（pillId -> { count, craftedAt }）
    activePillBuffs: [], // 生效中的丹药 buff（全局）
    // 基础战斗属性
    baseAttributes: {
      attack: 10, // 攻击
      health: 100, // 生命
      defense: 5, // 防御
      speed: 10 // 速度
    },
    // 战斗属性
    combatAttributes: {
      critRate: 0, // 暴击率
      comboRate: 0, // 连击率
      counterRate: 0, // 反击率
      stunRate: 0, // 眩晕率
      dodgeRate: 0, // 闪避率
      vampireRate: 0 // 吸血率
    },
    // 战斗抗性
    combatResistance: {
      critResist: 0, // 抗暴击
      comboResist: 0, // 抗连击
      counterResist: 0, // 抗反击
      stunResist: 0, // 抗眩晕
      dodgeResist: 0, // 抗闪避
      vampireResist: 0 // 抗吸血
    },
    // 特殊属性
    specialAttributes: {
      healBoost: 0, // 强化治疗
      critDamageBoost: 0, // 强化爆伤
      critDamageReduce: 0, // 弱化爆伤
      finalDamageBoost: 0, // 最终增伤
      finalDamageReduce: 0, // 最终减伤
      combatBoost: 0, // 战斗属性提升
      resistanceBoost: 0 // 战斗抗性提升
    },
    // 裸身基线（无装备·无套装·含出战灵宠）——用于人物面板展示「基础值 vs 装备后最终值」对比
    nakedBaseAttributes: {
      attack: 10,
      health: 100,
      defense: 5,
      speed: 10
    },
    nakedCombatAttributes: {
      critRate: 0,
      comboRate: 0,
      counterRate: 0,
      stunRate: 0,
      dodgeRate: 0,
      vampireRate: 0
    },
    nakedCombatResistance: {
      critResist: 0,
      comboResist: 0,
      counterResist: 0,
      stunResist: 0,
      dodgeResist: 0,
      vampireResist: 0
    },
    // 资源
    spiritStones: 0, // 灵石数量
    phantomCrystals: 0, // 幻灵结晶数量
    reinforceStones: 0, // 强化石数量
    refinementStones: 0, // 高级洗炼石数量（八卦炉大洗练消耗；难度介于高级强化石与至尊强化石之间）
    petEssence: 0, // 灵宠精华
    petFragments: 0, // 灵宠升星碎片
    // 灵宠皮肤解锁记录：{ [templateId]: 已解锁皮肤数 }
    // 用于「同名灵宠已解锁过的无需再次解锁」共享进度。升星解锁新皮肤时更新此记录。
    petSkinUnlockRecord: {},
    // 通胀治理：装备出售月度累计计数器
    // 当月累计出售装备达到一定量后，折价率阶梯下降，斩断"装备→灵石"无限变现乘数
    // { monthKey: 'YYYY-MM', soldCount: N, lastResetTs: timestamp }
    sellTracker: { monthKey: '', soldCount: 0, lastResetTs: 0 },
    // 通胀治理：商店系统状态
    shopState: {
      blackMarketItems: [],   // 当前黑市商品列表
      blackMarketRefreshAt: 0, // 上次刷新时间戳
      manualRefreshCount: 0,  // 当日手动刷新次数
      manualRefreshResetDay: 0 // 手动刷新计数重置日期（天）
    },
    // 通胀治理：增益丹激活状态（消耗品 shop 主力 sink）
    // 每项 { itemId, expireAt, multiplier }
    activeBuffs: [],
    // 商店系统：已解锁外观/称号（黑市购买记录）
    unlockedAppearances: [],
    // 皮肤商店系统
    //   unlockedShopSkins: { [characterId: string]: number[] }
    //   key = 角色 templateId（如 char_001），value = 已购买解锁的皮肤索引数组（如 [6, 7]）
    //   解锁后写入此字段，CharacterPortraitModal.vue 的 maxSkinIndex 会读取它合并突破解锁范围
    unlockedShopSkins: {},
    // 灵石阁皮肤商店状态：当前刷新的商品列表 + 刷新次数计数（按天重置）
    skinShopState: {
      items: [],              // 当前刷新出的 5 个皮肤商品，每项 { uid, characterId, skinIndex, name, price, sold }
      refreshedAt: 0,         // 上次刷新时间戳
      refreshCount: 0,        // 当日手动刷新次数
      refreshResetDay: 0,     // 刷新计数重置日期（按天）
    },
    // BOSS 挑战券商店状态：随机刷新秘境 BOSS 挑战券
    //   items: [{ uid, ticketId, name, zoneId, price, maxPurchase, soldCount }]
    //   龙渊及之前 5 万/张，龙渊之后 20 万/张，每次刷新每张最多购 20 张
    bossTicketShopState: {
      items: [],
      refreshedAt: 0,
    },
    materials: [], // 统一素材库存（herb/ore/liquid/core/special）
    craftCurrencies: {}, // 工艺货币库存（M0-B，{ currencyId: count }）
    runes: [], // 灵纹库存（M1，镶嵌用的灵纹实例数组）
    // 丹药沉淀与系统加成
    permanentBonuses: { attack: 0, health: 0, defense: 0, speed: 0 }, // 永久属性加成（洗髓/锻骨丹）
    breakthroughBonus: 0, // 突破成功率加成（如 0.1 = +10%，下次突破消耗）
    enhanceBonus: 0, // 装备强化成功率加成（下次强化消耗）
    reforgeSafeCharges: 0, // 大洗练保底次数（定灵丹，大洗练时不降属性）
    battlePills: [], // 战斗中可使用的丹药（疗伤/解厄），每项 {uid,type,value,...}
    pillEffects: [], // 临时增益（悟道丹 expGain / 寻宝丹 dropRate，带 expiry）
    items: [], // 物品库存
    artifacts: [], // 法宝装备
    // 装备栏位
    equippedArtifacts: {
      head: null, // 头部
      body: null, // 衣服
      legs: null, // 裤子
      feet: null, // 鞋子
      shoulder: null, // 肩甲
      hands: null, // 手套
      wrist: null, // 护腕
      necklace: null, // 项链
      ring1: null, // 戒指1
      ring2: null, // 戒指2
      belt: null, // 腰带
      artifact: null // 法宝
    },
    // 装备加成属性
    artifactBonuses: {
      // 基础属性加成
      attack: 0,
      health: 0,
      defense: 0,
      speed: 0,
      // 战斗属性加成
      critRate: 0,
      comboRate: 0,
      counterRate: 0,
      stunRate: 0,
      dodgeRate: 0,
      vampireRate: 0,
      // 抗性加成
      critResist: 0,
      comboResist: 0,
      counterResist: 0,
      stunResist: 0,
      dodgeResist: 0,
      vampireResist: 0,
      // 特殊属性加成
      healBoost: 0,
      critDamageBoost: 0,
      critDamageReduce: 0,
      finalDamageBoost: 0,
      finalDamageReduce: 0,
      combatBoost: 0,
      resistanceBoost: 0,
      // 修炼相关加成
      cultivationRate: 1,
      spiritRate: 1
    },
    // 统计数据
    totalCultivationTime: 0, // 总修炼时间
    breakthroughCount: 0, // 突破次数
    explorationCount: 0, // 探索次数
    itemsFound: 0, // 获得物品数量
    eventTriggered: 0, // 触发事件次数
    unlockedPillRecipes: 0, // 解锁丹方数量
    // 秘境相关数据
    dungeonDifficulty: 1, // 难度选择
    dungeonHighestFloor: 0, // 最高通关层数
    dungeonHighestFloor_2: 0, // 最高通关层数
    dungeonHighestFloor_5: 0, // 最高通关层数
    dungeonHighestFloor_10: 0, // 最高通关层数
    dungeonHighestFloor_100: 0, // 最高通关层数
    dungeonLastFailedFloor: 0, // 最后失败层数
    dungeonTotalRuns: 0, // 总探索次数
    dungeonBossKills: 0, // Boss击杀数
    dungeonEliteKills: 0, // 精英击杀数
    dungeonTotalKills: 0, // 总击杀数
    dungeonDeathCount: 0, // 死亡次数
    dungeonTotalRewards: 0, // 获得奖励次数
    // 自动出售相关设置
    autoSellQualities: [], // 选中的装备品质
    autoReleaseRarities: [], // 选中的灵宠品质
    // 心愿单相关设置
    wishlistEnabled: false, // 心愿单开关
    selectedWishEquipQuality: null,
    selectedWishPetRarity: null,
    // 成就与解锁项
    unlockedRealms: ['练气一层'], // 已解锁境界
    unlockedLocations: ['新手村'], // 已解锁地点
    unlockedSkills: [], // 已解锁功法
    completedAchievements: [], // 已完成成就
    beginnerRewardClaimed: false, // 是否已领取新手福利
    // 转生系统
    rebirthCount: 0, // 转生次数
    rebirthBonus: { // 转生加成
      attack: 0,
      health: 0,
      defense: 0,
      speed: 0,
      cultivationRate: 0,
      spiritRate: 0
    },
    // 人物池五星保底计数器（跨抽奖累计，抽出五星时归零）
    gachaFiveStarPity: 0,
    // 人物池四星保底计数器（跨抽奖累计，抽出四星或以上时归零）
    gachaFourStarPity: 0,
    // 灵宠池仙品保底计数器（跨十连累计，连续 5 次十连未出仙品则第 5 次必出）
    petGachaPity: 0,
    // 宗门系统
    sectMembers: [],
    heroRosterVersion: 0,
    gearBook: {},
    // 深度玩法 P0：阵势 / 合击 / 战意预设（账号级）
    formation: { active: 'none', mastery: {} },
    comboState: { unlocked: [], equipped: [], pages: {} },
    intentPresets: [],
    // 连招编排：memberId → 有序技能 ID 列表（仅已装备主动技能，强敌战首回合注入）
    skillChains: {},
    orbBook: { wins:0, ranks:{}, counts:{}, dust:0, last:'' },
    // 深度玩法 P1：天命 / 机缘 / 心魔塔 / 残章 / 道影券
    omens: normalizeOmenState(),
    encounters: normalizeEncounterState(),
    tower: normalizeTowerState(),
    insightPages: 0,
    daoShadowTickets: 0,
    daoShadowDifficulty: 'shi',
    // 深度玩法 P3：道果树 / 轮回道果 / 赛季
    daoFruit: normalizeDaoFruitState(),
    reincarnationFruit: 0,
    season: normalizeSeasonState(),
    legacySectArchive: null,
    secondCycleUnlocked: false,
    teamMembers: [], // 当前出战队伍（最多3人）
    maxSectSize: 100,
    maxTeamSize: 3,
    // 宗门成员 baseStats 重算版本号：升级到此版本时会按 templateId+level+突破次数
    // 用新成长公式重算所有成员 baseStats，修复历史「全0 / 回填默认值 / 成长膨胀到3万+」问题。
    // 每次修改成长公式或重算逻辑时递增此版本号。
    characterStatsVersion: 0
  }),
  getters: {
    // 待领取礼包数量（驱动顶部铃铛红点）
    giftCount: s => (s.gifts || []).length,
    buildStrength() {
      // 综合 Build：装备分 + 角色裸战力（含出战灵宠），并按修炼层级成长
      return calculateTotalBuild(this)
    },
    activeSetBonuses() {
      return getActiveSetBonuses(this.equippedArtifacts)
    },
    // 自然属性（含出战灵宠、不含装备）合并为单一映射，供属性面板对照展示
    getNaturalStats() {
      const merged = {}
      const groups = ['baseAttributes', 'combatAttributes', 'combatResistance', 'specialAttributes']
      groups.forEach(g => {
        const obj = this[g]
        if (obj) Object.entries(obj).forEach(([k, v]) => { merged[k] = (merged[k] || 0) + (Number(v) || 0) })
      })
      return merged
    },
    // 最终生效属性 = 自然属性 + 装备固定/百分比词条 + 套装激活加成
    getEffectiveStats() {
      // 务必拷贝！getNaturalStats 是带缓存的 getter，若直接引用并 mutate，会污染"自然属性"缓存，
      // 导致后续 getNaturalStats 读数被装备数值污染（出现 natAtk 异常偏高）。
      const merged = { ...this.getNaturalStats }
      const applyAffix = (stat, value, valueType) => {
        if (merged[stat] === undefined) return
        if (valueType === 'percent') merged[stat] = merged[stat] * (1 + value)
        else merged[stat] = merged[stat] + value
      }
      // 合并三次 Object.values 遍历为单次，减少迭代开销
      for (const eq of Object.values(this.equippedArtifacts || {})) {
        if (!eq) continue
        // 装备固定属性
        if (eq.stats) {
          for (const [st, v] of Object.entries(eq.stats)) applyAffix(st, v, 'flat')
        }
        // 装备词缀
        if (eq.affixes) {
          for (const a of eq.affixes) applyAffix(a.stat, a.value, a.valueType)
        }
        // 已镶嵌灵纹词缀
        if (Array.isArray(eq.runes)) {
          for (const rs of getRuneStats(eq)) applyAffix(rs.stat, rs.value, rs.valueType)
        }
      }
      // 套装激活加成（仅作用于已存在的属性键），最终属性 = 自然 + 装备 + 套装
      return applySetBonusStats(this.equippedArtifacts || {}, { ...merged })
    },
    // 兼容旧 UI：灵草即素材库中 kind==='herb' 的子集
    herbs() {
      return (this.materials || []).filter(m => m.kind === 'herb')
    },
    // 临时增益聚合（悟道丹修为加成 / 寻宝丹掉落加成），仅统计未过期项
    // P2-A：原 getter 双读 pillEffects + activePillBuffs，会与 P0-B 的"同步刷新"逻辑重复计数。
    // 现统一只读 activePillBuffs（pillEffects 已无写入路径，仅旧存档兼容字段）
    expBonus() {
      const now = Date.now()
      return (this.activePillBuffs || [])
        .filter(e => e.type === 'expGain' && e.expiresAt > now)
        .reduce((s, e) => s + (e.value || 0), 0)
    },
    dropBonus() {
      const now = Date.now()
      return (this.activePillBuffs || [])
        .filter(e => e.type === 'dropRate' && e.expiresAt > now)
        .reduce((s, e) => s + (e.value || 0), 0)
    }
  },
  actions: {
    getCultivationPool() {
      return this.cultivationPool || 0
    },
    // 更新HTML暗黑模式类
    updateHtmlDarkMode(isDarkMode) {
      const htmlEl = document.documentElement
      if (isDarkMode) {
        htmlEl.classList.add('dark')
      } else {
        htmlEl.classList.remove('dark')
      }
    },
    // 同步「禁用下拉刷新」状态到 <html> 标签（CSS 通过 .disable-pull-refresh 类控制 overscroll-behavior）
    updateHtmlPullToRefresh(disabled) {
      const htmlEl = document.documentElement
      if (disabled) {
        htmlEl.classList.add('disable-pull-refresh')
      } else {
        htmlEl.classList.remove('disable-pull-refresh')
      }
    },
    // 同步特效档位到 <html> 标签：CSS 通过 html.fx-low / fx-medium / fx-high / fx-ultra 控制动画降级
    updateHtmlFxQuality(quality) {
      const htmlEl = document.documentElement
      htmlEl.classList.remove('fx-low', 'fx-medium', 'fx-high', 'fx-ultra')
      const valid = ['ultra', 'high', 'medium', 'low'].includes(quality) ? quality : 'high'
      htmlEl.classList.add('fx-' + valid)
    },
    // 初始化玩家数据
    async initializePlayer() {
      try {
        const savedData = await GameDB.getData('playerData')
        if (savedData) {
          // 解密放到 Worker：大存档 AES 解密约 200~700ms，启动阶段放主线程会明显白屏卡顿
          const decryptedJson = await decryptToStringAsync(savedData)
          let decryptedData = null
          try {
            decryptedData = decryptedJson ? JSON.parse(decryptedJson) : null
          } catch (e) {
            console.error('存档 JSON 解析失败:', e)
          }
          if (decryptedData && validateData(decryptedData)) {
            // 旧挂机会话与灵力计时不再继承；已到账的属性和物品照常加载。
            delete decryptedData.idleExploration
            delete decryptedData.lastSpiritUpdate
            if (Array.isArray(decryptedData.activePillBuffs)) {
              const idlePillIds = new Set(decryptedData.activePillBuffs.filter(buff => buff?.idleOnly).map(buff => buff.pillId))
              decryptedData.activePillBuffs = decryptedData.activePillBuffs.filter(buff => !buff?.idleOnly)
              if (Array.isArray(decryptedData.pillEffects)) {
                decryptedData.pillEffects = decryptedData.pillEffects.filter(effect => !idlePillIds.has(effect?.pillId))
              }
            }
            Object.assign(this.$state, decryptedData)
            this.gearBook = migrateGearBook(this, decryptedData.gearBook)
            // 云端精简存档不包含本机的 isNewPlayer 标记。
            if (decryptedData.isNewPlayer == null) this.isNewPlayer = false
            // 迁移：清理历史脏数据——经验/修为必须为整数。
            // 早期版本 cultivate() 中 gained = amount * bonus（悟道丹 expGain 加成是小数），
            // 导致 cultivationPool 与 member.experience 累积成 14171.26400000113 之类的浮点数。
            // 这里在加载时统一取整，修复已有玩家存档。
            // 修为池类型自愈：兼容旧存档里 cultivationPool 可能为 null/undefined/NaN/字符串，
            // 这类值在 Math.floor(pool * 0.05) 时会产出 NaN 污染整个池子（用户反馈"几万变几百"）。
            {
              const cp = this.cultivationPool
              if (typeof cp === 'number' && Number.isFinite(cp)) {
                if (!Number.isInteger(cp)) this.cultivationPool = Math.floor(cp)
              } else {
                this.cultivationPool = 0
              }
            }
            if (typeof this.cultivation === 'number' && !Number.isInteger(this.cultivation)) {
              this.cultivation = Math.floor(this.cultivation)
            }
            if (Array.isArray(this.sectMembers)) {
              this.sectMembers.forEach(m => {
                if (m && typeof m.experience === 'number' && !Number.isInteger(m.experience)) {
                  m.experience = Math.floor(m.experience)
                }
                if (m && typeof m.maxExperience === 'number' && !Number.isInteger(m.maxExperience)) {
                  m.maxExperience = Math.floor(m.maxExperience)
                }
              })
              // 迁移：技能系统从单维度(school)重构为双维度(school+role)
              // 检测非新格式({school}_{role}_N)的老技能，按角色 skillSchool+role 重新分配新技能
              for (const m of this.sectMembers) {
                if (!m) continue
                if (HEROES.some(hero => hero.id === m.templateId)) {
                  m.heroProgression = normalizeHeroProgression(m.heroProgression)
                  attachBook(m,this.orbBook)
                  m.heroProgression.intent = normalizeIntent(m.heroProgression.intent)
                  syncHeroStats(m)
                  syncHeroSkills(m, m.heroProgression.unlockedRealm)
                  continue
                }
                const memberSchool = m.skillSchool || m.school || 'sword'
                const memberRole = m.role || 'vanguard'
                const NEW_SKILL_ID_PATTERN = new RegExp(`^${memberSchool}_${memberRole}_\\d+$`)
                const hasOldSkills = Array.isArray(m.skills) && m.skills.some(s =>
                  s && s.id && !NEW_SKILL_ID_PATTERN.test(s.id)
                )
                if (hasOldSkills || !Array.isArray(m.skills) || m.skills.length === 0) {
                  // 按角色宗门+定位重新分配：初始技能 + 已突破等级对应的所有技能
                  const newSkills = getInitialSkills(memberSchool, memberRole)
                  for (let bt = 1; bt <= (m.breakThrough || 0); bt++) {
                    const btSkills = getSkillsForBreakthrough(memberSchool, memberRole, bt)
                    newSkills.push(...btSkills)
                  }
                  m.skills = deduplicateSkills(newSkills)
                  // 重置 equippedSkills，自动装备前 SKILL_SLOT_COUNT 个主动技能
                  const activeSkills = m.skills.filter(s => s.type === 'active')
                  m.equippedSkills = activeSkills.slice(0, SKILL_SLOT_COUNT).map(s => s.id)
                }
              }
            }
            // 深度玩法 P0：账号级阵势/合击/战意预设规范化（旧存档补默认）
            this.formation = normalizeFormationState(this.formation)
            this.comboState = normalizeComboState(this.comboState)
            if (!Array.isArray(this.intentPresets)) this.intentPresets = []
            // 连招编排规范化：旧存档补默认，剔除已卸下/不存在的技能 ID
            if (!this.skillChains || typeof this.skillChains !== 'object') this.skillChains = {}
            for (const m of this.sectMembers) {
              if (!m || !this.skillChains[m.id]) continue
              const equippedActiveIds = (m.skills || [])
                .filter(sk => sk && sk.type === 'active' && (m.equippedSkills || []).includes(sk.id))
                .map(sk => sk.id)
              const chain = normalizeSkillChain(this.skillChains[m.id], equippedActiveIds)
              if (chain.length) this.skillChains[m.id] = chain
              else delete this.skillChains[m.id]
            }
            // 深度玩法 P1：天命/机缘/心魔塔规范化
            this.omens = normalizeOmenState(this.omens)
            this.encounters = normalizeEncounterState(this.encounters)
            this.tower = normalizeTowerState(this.tower)
            this.daoFruit = normalizeDaoFruitState(this.daoFruit)
            this.season = normalizeSeasonState(this.season)
            this.reincarnationFruit = Math.max(0, Math.floor(Number(this.reincarnationFruit) || 0))
            // 迁移：旧版灵草库存并入统一素材库（kind='herb'），随后移除遗留 herbs 键
            if (Array.isArray(this.$state.herbs)) {
              if (!Array.isArray(this.materials)) this.materials = []
              for (const h of this.$state.herbs) {
                this.materials.push({
                  ...h,
                  kind: 'herb',
                  quality: h.quality || h.rarity || 'common',
                  source: h.source || 'legacy'
                })
              }
              delete this.$state.herbs
            }
            // 迁移：旧版 weapon 槽位合并入 artifact（统一为法宝）
            if (this.equippedArtifacts && this.equippedArtifacts.weapon) {
              const w = this.equippedArtifacts.weapon
              if (!this.equippedArtifacts.artifact) {
                this.equippedArtifacts.artifact = w
                console.log('数据迁移：旧武器已自动转入法宝槽位', w.name)
              } else {
                // 法宝槽已有装备，将旧武器放入背包
                if (!Array.isArray(this.items)) this.items = []
                this.items.push({ ...w, slot: 'artifact' })
                console.log('数据迁移：旧武器已放入背包（法宝槽已被占用）', w.name)
              }
              delete this.equippedArtifacts.weapon
            }
            // 清理背包中 slot 为 weapon 的装备，统一改为 artifact
            if (Array.isArray(this.items)) {
              this.items.forEach(item => {
                if (item && item.slot === 'weapon') {
                  item.slot = 'artifact'
                }
                if (item && item.type === 'weapon') {
                  item.type = 'artifact'
                }
              })
            }
            // 数据清理：移除被错误标记的混合数据
            // 1. type为'pet'但错误带有slot属性的物品（会被误判为装备）
            // 2. 名称像灵宠但格式错误的物品
            if (Array.isArray(this.items)) {
              const beforeCount = this.items.length
              this.items = this.items.filter(item => {
                if (!item) return false
                // 灵宠必须 type === 'pet' 且不能有 slot 属性
                if (item.type === 'pet') {
                  if (item.slot) {
                    console.warn('清理错误数据：type=pet 但带有 slot 属性的混合物品', item.name)
                    return false
                  }
                  return true
                }
                // 装备必须有 slot 或在 EQUIPMENT_SLOTS 中
                if (item.slot && EQUIPMENT_SLOTS.includes(item.slot)) return true
                if (item.type === 'equipment') return true
                // 资源类物品
                if (['spirit_stone', 'reinforce_stone', 'refinement_stone', 'pet_essence', 'pet_fragment'].includes(item.type)) return true
                console.warn('清理未知格式物品', item)
                return false
              })
              const removedCount = beforeCount - this.items.length
              if (removedCount > 0) {
                console.warn(`数据清理完成：移除了 ${removedCount} 个错误格式物品`)
              }
            }
            // 数据清理：移除装备中数值为 0 的属性（旧版洗练可能残留 0 值无意义词条，如 吸血=0）
            // 基础属性(stats)与词条(affixes)一并清理，避免详情页/八卦炉显示无意义的 0 数值
            const cleanZeroStats = (eq) => {
              if (!eq || typeof eq !== 'object') return
              if (eq.stats && typeof eq.stats === 'object') {
                Object.keys(eq.stats).forEach(k => {
                  if (eq.stats[k] === 0 || eq.stats[k] === null || eq.stats[k] === undefined) delete eq.stats[k]
                })
              }
              if (Array.isArray(eq.affixes)) {
                eq.affixes = eq.affixes.filter(a => a && Number(a.value) !== 0)
              }
            }
            if (Array.isArray(this.items)) this.items.forEach(cleanZeroStats)
            if (this.equippedArtifacts && typeof this.equippedArtifacts === 'object') {
              Object.values(this.equippedArtifacts).forEach(cleanZeroStats)
            }
            // M0 迁移：为旧装备补齐 ilvl / qualityTier / 镶嵌与腐化字段（幂等）
            if (Array.isArray(this.items)) this.items.forEach(migrateEquipmentFields)
            if (this.equippedArtifacts && typeof this.equippedArtifacts === 'object') {
              Object.values(this.equippedArtifacts).forEach(migrateEquipmentFields)
            }
            // M2-P0 迁移：宗门成员装备同样补齐技能绑定位（幂等，旧装默认未绑定）
            if (Array.isArray(this.sectMembers)) {
              for (const m of this.sectMembers) {
                if (m?.equippedArtifacts && typeof m.equippedArtifacts === 'object') {
                  Object.values(m.equippedArtifacts).forEach(eq => { if (eq) migrateEquipmentFields(eq) })
                }
              }
            }
            // M0-B 迁移：旧档补工艺货币库存
            if (!this.craftCurrencies || typeof this.craftCurrencies !== 'object') this.craftCurrencies = {}
            // M1 迁移：旧档补灵纹库存
            if (!Array.isArray(this.runes)) this.runes = []
            // M2 迁移：旧档灵宠补 templateId 和 currentSkin 字段（立绘系统启用）
            // 旧档灵宠没有 templateId，按 name 反查 petNameParts 推断；currentSkin 默认 0（原立绘）
            if (Array.isArray(this.items)) {
              this.items.forEach(it => {
                if (it && it.type === 'pet') {
                  if (!it.templateId && it.name) {
                    const nameBase = String(it.name).split('·')[0]
                    const idx = petNameParts.indexOf(nameBase)
                    if (idx >= 0) it.templateId = `pet_kind_${String(idx + 1).padStart(2, '0')}`
                  }
                  if (typeof it.currentSkin !== 'number') it.currentSkin = 0
                }
              })
            }
            // 出战灵宠 / 宗门成员装备灵宠同样需要补齐
            const fixPetFields = (p) => {
              if (!p || p.type !== 'pet') return
              if (!p.templateId && p.name) {
                const nameBase = String(p.name).split('·')[0]
                const idx = petNameParts.indexOf(nameBase)
                if (idx >= 0) p.templateId = `pet_kind_${String(idx + 1).padStart(2, '0')}`
              }
              if (typeof p.currentSkin !== 'number') p.currentSkin = 0
            }
            if (this.activePet) fixPetFields(this.activePet)
            if (Array.isArray(this.sectMembers)) {
              this.sectMembers.forEach(m => { if (m && m.equippedPet) fixPetFields(m.equippedPet) })
            }
            // M3 迁移：初始化灵宠皮肤解锁记录
            // 旧档没有 petSkinUnlockRecord，按现有灵宠星级回填：
            // 5 星解锁 skin1，之后每星 +1，满星全解锁；取同种类最大解锁进度
            if (!this.petSkinUnlockRecord || typeof this.petSkinUnlockRecord !== 'object') {
              this.petSkinUnlockRecord = {}
            }
            if (Array.isArray(this.items)) {
              this.items.forEach(p => {
                if (!p || p.type !== 'pet' || !p.templateId) return
                const star = p.star || 0
                let unlocked = 0
                if (star >= PET_MAX_STAR) {
                  unlocked = getPetSkinCount(p)
                } else if (star >= 5) {
                  unlocked = Math.min(1 + (star - 5), getPetSkinCount(p))
                }
                const tid = p.templateId
                const prev = this.petSkinUnlockRecord[tid] || 0
                if (unlocked > prev) this.petSkinUnlockRecord[tid] = unlocked
              })
            }
          } else {
            console.error('存档数据验证失败，使用初始数据')
          }
        }
      } catch (error) {
        console.error('加载存档失败:', error)
      }
      // 重置非持久化的保存相关状态，避免加载旧计时器 ID 等无效值
      // 必须先 clearTimeout，否则旧定时器仍会在几秒后触发 saveData()，把可能尚未加载完成
      // 或被 migrate $reset 的默认空状态写回 IndexedDB，覆盖真实存档（丢档根因之一）。
      if (this.saveTimer) {
        clearTimeout(this.saveTimer)
      }
      this.saveTimer = null
      this.pendingSave = false
      this.lastSaveTime = 0
      this.cloudConflicts = []
      // 初始化主题设置：默认暗色模式
      const savedDarkMode = localStorage.getItem('darkMode')
      this.isDarkMode = savedDarkMode === null ? true : savedDarkMode === 'true'
      // 同步暗黑模式状态到HTML标签
      this.updateHtmlDarkMode(this.isDarkMode)
      // 同步下拉刷新锁定状态到HTML标签
      this.updateHtmlPullToRefresh(this.disablePullToRefresh)
      // 初始化动态立绘设置：默认开启
      const dynPortrait = localStorage.getItem('dynamicPortrait')
      this.dynamicPortrait = dynPortrait === null ? true : dynPortrait === 'true'
      this.autoPerformance = localStorage.getItem('autoPerformance') !== 'false'
      // 初始化移动端下拉刷新设置：默认锁定（true），用户主动关闭才为 false
      const ptrSaved = localStorage.getItem('disablePullToRefresh')
      this.disablePullToRefresh = ptrSaved === null ? true : ptrSaved === 'true'
      // 初始化击杀动画设置：默认开启
      const bkaSaved = localStorage.getItem('bossKillAnimation')
      this.bossKillAnimation = bkaSaved === null ? true : bkaSaved === 'true'
      // 初始化特效档位：未设置时按屏幕宽度智能默认，并同步到 <html>
      const fxqSaved = localStorage.getItem('fxQuality')
      if (!this.autoPerformance && ['ultra', 'high', 'medium', 'low'].includes(fxqSaved)) {
        this.fxQuality = fxqSaved
      } else {
        this.fxQuality = defaultFxQuality(window)
      }
      this.updateHtmlFxQuality(this.fxQuality)
      // 加载每个角色的击杀立绘设置（per-character）
      const cksSaved = localStorage.getItem('characterKillSkins')
      this.characterKillSkins = cksSaved ? JSON.parse(cksSaved) : {}
      // 加载每个灵宠的击杀立绘设置（per-pet）
      const pksSaved = localStorage.getItem('petKillSkins')
      this.petKillSkins = pksSaved ? JSON.parse(pksSaved) : {}
      // 一次性迁移：旧版本全局 bossKillCharacterId/bossKillSkinIndex → 新版 per-character
      const oldCharId = localStorage.getItem('bossKillCharacterId')
      const oldSkinIdx = localStorage.getItem('bossKillSkinIndex')
      if (oldCharId && !(oldCharId in this.characterKillSkins)) {
        this.characterKillSkins[oldCharId] = oldSkinIdx === null ? 0 : (Number(oldSkinIdx) || 0)
        localStorage.setItem('characterKillSkins', JSON.stringify(this.characterKillSkins))
      }
      // 清理旧版全局字段，避免遗留状态干扰 per-character 逻辑
      localStorage.removeItem('bossKillCharacterId')
      localStorage.removeItem('bossKillSkinIndex')
      // 初始化GM模式设置
      const gmMode = localStorage.getItem('isGMMode')
      if (gmMode !== null) {
        this.isGMMode = gmMode === 'true'
      }
      // 兼容初始化：旧存档可能没有新字段
      if (!this.ownedPills || typeof this.ownedPills !== 'object') this.ownedPills = {}
      if (!Array.isArray(this.activePillBuffs)) this.activePillBuffs = []
      // 加载存档时清理 idleOnly buff：buff 类丹药仅持续一次挂机，不跨会话保留
      this.activePillBuffs = this.activePillBuffs.filter(b => !b.idleOnly)
      // 关键状态对象空值保护，防止 recomputeAttributes 中 Object.keys(null) 崩溃
      if (!this.combatAttributes || typeof this.combatAttributes !== 'object') this.combatAttributes = {}
      if (!this.combatResistance || typeof this.combatResistance !== 'object') this.combatResistance = {}
      if (!this.specialAttributes || typeof this.specialAttributes !== 'object') this.specialAttributes = {}
      if (!this.equippedArtifacts || typeof this.equippedArtifacts !== 'object') this.equippedArtifacts = {}
      if (!this.baseAttributes || typeof this.baseAttributes !== 'object') this.baseAttributes = {}
      if (!this.artifactBonuses || typeof this.artifactBonuses !== 'object') this.artifactBonuses = {}
      if (!this.rebirthBonus || typeof this.rebirthBonus !== 'object') this.rebirthBonus = {}
      if (!this.permanentBonuses || typeof this.permanentBonuses !== 'object') this.permanentBonuses = {}
      // 宗门成员 baseStats 版本化重算：
      //   - 旧存档 characterStatsVersion < 1：存在「全0 / 被回填为玩家默认值 / 旧公式膨胀到3万+」等问题，
      //     一律按 templateId + level + 突破次数 用新成长公式重算（洗点）。
      //   - 之后每次读档只修复异常成员（isMemberBaseStatsAbnormal），不再全量洗点，
      //     避免清掉玩家通过丹药获得的额外加成。
      const TARGET_STATS_VERSION = 1
      if (!this.characterStatsVersion || this.characterStatsVersion < TARGET_STATS_VERSION) {
        if (Array.isArray(this.sectMembers)) {
          let fixed = 0
          this.sectMembers.forEach(m => {
            if (recalculateMemberBaseStats(m)) fixed++
          })
          if (fixed > 0) {
            console.log(`[characterStats] 版本升级到 v${TARGET_STATS_VERSION}，重算 ${fixed} 个宗门成员 baseStats`)
          }
        }
        this.characterStatsVersion = TARGET_STATS_VERSION
      } else {
        // 已是新版存档：仅修复偶发异常（如存档损坏）
        if (Array.isArray(this.sectMembers)) {
          this.sectMembers.forEach(m => {
            if (isMemberBaseStatsAbnormal(m)) {
              recalculateMemberBaseStats(m)
            }
          })
        }
      }
      // 从干净基线重算派生属性（装备/套装/灵宠），根治「存档重载后加成重复叠加」
      try {
        this.recomputeAttributes()
      } catch (e) {
        console.error('重算属性失败，使用默认值:', e)
      }
    },
    // 创建新玩家数据
    initNewPlayer() {
      this.name = '无名修士'
      this.level = 1
      this.realm = '练气期一层'
      this.cultivation = 0
      this.maxCultivation = 100
      this.spirit = 0
      this.spiritRate = 1
      this.luck = 1
      this.cultivationRate = 1
      this.herbRate = 1
      this.alchemyRate = 1
      this.spiritStones = 500
      this.petEssence = 0
      this.sectMembers = createHeroRoster()
      this.teamMembers = starterTeam(this.sectMembers)
      this.heroRosterVersion = 1
      this.isNewPlayer = false
    },
    upgradeHeroRoster() {
      if (this.heroRosterVersion) return { success: false, message: '五主角阵容已启用' }
      const legacy = this.sectMembers.filter(Boolean)
      const roster = createHeroRoster()
      // 备份旧人物与阵容；解绑后的装备和灵宠进入现有背包，不改变物品 ID。
      this.legacySectArchive = JSON.parse(JSON.stringify({ members: legacy, team: this.teamMembers }))
      const key = item => item.type === 'pet' ? `pet:${item.uid ?? item.id}` : `item:${item.id}`
      const owned = new Set(this.items.filter(Boolean).map(key))
      for (const member of legacy) {
        const gear = [...Object.values(member.equippedArtifacts || {}), member.equippedPet]
        for (const item of gear) {
          if (!item || owned.has(key(item))) continue
          this.items.push(item)
          owned.add(key(item))
        }
      }
      this.sectMembers = roster
      this.teamMembers = starterTeam(roster)
      this.heroRosterVersion = 1
      this.spiritStones = Math.max(500, this.spiritStones)
      this.queueSave()
      return { success: true, message: '已启用五主角，旧阵容已归档，穿戴装备和灵宠已返还。' }
    },
    transcendHero(memberId, branch) {
      const member = this.sectMembers.find(entry => entry.id === memberId)
      if (!member?.heroProgression || !ascendGoldenImmortal(member.heroProgression, branch)) {
        return { success: false, message: '须金仙圆满并选择本命分支' }
      }
      this.secondCycleUnlocked = true
      syncHeroStats(member)
      syncHeroSkills(member)
      this.queueSave()
      return { success: true, message: `${member.name}已转生至二周目·元婴` }
    },
    setHeroSkin(memberId, skin) {
      const member = this.sectMembers.find(entry => entry.id === memberId)
      if (!member?.heroProgression || !Number.isInteger(skin) || skin < 0 || skin > getHeroSkinLimit(member)) return false
      member.heroSkin = skin
      this.queueSave()
      return true
    },
    toggleHeroPassive(memberId, skillId) {
      const member = this.sectMembers.find(entry => entry.id === memberId)
      if (!member?.heroProgression || !member.skills.some(skill => skill.id === skillId && skill.type === 'passive')) {
        return { success: false, message: '尚未解锁该被动' }
      }
      const equipped = member.equippedPassives ||= []
      const index = equipped.indexOf(skillId)
      if (index >= 0) equipped.splice(index, 1)
      else if (equipped.length < 4) equipped.push(skillId)
      else return { success: false, message: '被动已装满，请先卸下一项' }
      this.queueSave()
      return { success: true, message: index >= 0 ? '已卸下被动' : '已装配被动' }
    },
    toggleHeroSigil(memberId, id) {
      const progress = this.sectMembers.find(member => member.id === memberId)?.heroProgression
      if (!progress || !Object.hasOwn(heroSigils, id)) return { success: false, message: '符印不存在' }
      const equipped = progress.sigils ||= []
      const index = equipped.indexOf(id)
      if (index >= 0) equipped.splice(index, 1)
      else if (equipped.length < getHeroSigilSlots(progress)) equipped.push(id)
      else return { success: false, message: '没有空余符印槽' }
      this.queueSave()
      return { success: true, message: index >= 0 ? '已卸下符印' : '已装配符印' }
    },
    setHeroTalent(memberId, id) {
      const progress = this.sectMembers.find(member => member.id === memberId)?.heroProgression
      if (!progress || progress.level < 25 || !['origin', 'mastery'].includes(id)) return { success: false, message: '合体境解锁职业天赋' }
      progress.talent = id
      this.queueSave()
      return { success: true, message: '已选择职业天赋' }
    },
    // ===== 深度玩法 P2：本命分支 / 第二天赋 / 技能参悟 =====
    setNatalBranch(memberId, branch) {
      const progress = this.sectMembers.find(m => m.id === memberId)?.heroProgression
      if (!progress || !['left', 'right', 'third'].includes(branch)) return { success: false, message: '分支无效' }
      if (branch === 'third' && (progress.cycle || 1) < 2) return { success: false, message: '二转后解锁第三分支' }
      progress.natalBranch = branch
      this.queueSave()
      return { success: true, message: '本命分支已定（首次免费，重置需轮回露）' }
    },
    setTalent2(memberId, id) {
      const progress = this.sectMembers.find(m => m.id === memberId)?.heroProgression
      if (!progress || progress.level < 45 || !['heng', 'ji'].includes(id)) return { success: false, message: '45级解锁第二天赋' }
      progress.talent2 = id
      this.queueSave()
      return { success: true, message: id === 'heng' ? '已选「恒」：状态延长' : '已选「疾」：短冷却减一' }
    },
    setInsight(memberId, skillName, line) {
      const progress = this.sectMembers.find(m => m.id === memberId)?.heroProgression
      if (!progress || !INSIGHT_MAP[skillName] || !['a', 'b'].includes(line)) return { success: false, message: '参悟无效' }
      if (progress.level < 19) return { success: false, message: '出窍境解锁技能参悟' }
      if ((this.insightPages || 0) < 5 && progress.insights?.[skillName] !== line) return { success: false, message: '参悟残页不足（需5）' }
      if (progress.insights?.[skillName] !== line) this.insightPages -= 5
      progress.insights = { ...(progress.insights || {}), [skillName]: line }
      this.queueSave()
      return { success: true, message: `「${skillName}」已参悟${line === 'a' ? '甲' : '乙'}线` }
    },
    setShadowDifficulty(difficulty) {
      this.daoShadowDifficulty = normalizeShadowDifficulty(difficulty)
      this.queueSave()
      return { success: true, message: `道影难度已设为${SHADOW_DIFFICULTIES[this.daoShadowDifficulty].name}` }
    },
    // ===== 深度玩法 P3：道果树 / 九转 / 赛季 =====
    allocateDaoFruitNode(nodeId) {
      const res = allocateDaoFruit(this.daoFruit, nodeId)
      this.daoFruit = res.state
      this.queueSave()
      return { success: res.ok, message: res.reason }
    },
    reincarnateMember(memberId) {
      const member = this.sectMembers.find(m => m.id === memberId)
      const progress = member?.heroProgression
      const check = canReincarnate(progress, this.reincarnationFruit)
      if (!check.ok) return { success: false, message: check.reason }
      const res = reincarnate(progress)
      this.reincarnationFruit -= 1
      member.heroProgression = normalizeHeroProgression(res.progress)
      this.daoFruit = normalizeDaoFruitState(this.daoFruit)
      this.daoFruit.points += res.daoFruitPoints
      this.season = addSeasonProgress(this.season, 'buildActions', 1)
      syncHeroSkills(member)
      syncHeroStats(member)
      this.queueSave()
      return { success: true, message: `已${res.progress.cycle}转${res.title ? '·' + res.title : ''}，道果点+${res.daoFruitPoints}` }
    },
    trackSeason(track, amount = 1) {
      this.season = addSeasonProgress(this.season, track, amount)
    },
    seasonClaimTask(taskId) {
      const res = claimWeeklyTask(this.season, taskId)
      this.season = res.state
      this.queueSave()
      return { success: res.ok, message: res.ok ? `天命印+${res.gain}` : res.reason }
    },
    seasonBuy(itemId) {
      const res = buySeasonShop(this.season, itemId)
      if (res.ok) {
        this.season = res.state
        const g = res.grant
        if (g.comboPage) this.gainComboPages(this.comboState?.equipped?.[0] || 'frostfire', g.comboPage)
        if (g.insightPage) this.insightPages = (this.insightPages || 0) + g.insightPage
        if (g.reincarnationFruit) this.reincarnationFruit = (this.reincarnationFruit || 0) + g.reincarnationFruit
        this.queueSave()
        return { success: true, message: '兑换成功' }
      }
      this.season = res.state
      return { success: false, message: res.reason }
    },
    seasonAdvanceWeek(weeklyOmens = []) {
      this.season = advanceSeasonWeek(this.season, weeklyOmens)
      this.queueSave()
      return { success: true, message: `进入第${this.season.season}季第${this.season.week}周` }
    },
    seasonClaimMilestones(bestFloor) {
      const res = claimTowerMilestones(this.season, bestFloor)
      this.season = res.state
      for (const m of res.grants) {
        if (m.spiritStones) this.spiritStones = (this.spiritStones || 0) + m.spiritStones
        if (m.phantomCrystals) this.phantomCrystals = (this.phantomCrystals || 0) + m.phantomCrystals
        if (m.insightPage) this.insightPages = (this.insightPages || 0) + m.insightPage
        if (m.omenMarks) this.season.omenMarks += m.omenMarks
        if (m.comboPage) this.gainComboPages(this.comboState?.equipped?.[0] || 'frostfire', m.comboPage)
        if (m.reincarnationFruit) this.reincarnationFruit = (this.reincarnationFruit || 0) + m.reincarnationFruit
      }
      this.queueSave()
      return { success: true, message: `发放${res.grants.length}档里程碑奖励` }
    },
    // ===== 深度玩法 P0：阵势 / 战意 / 合击 =====
    setFormation(id) {
      if (id !== 'none' && !FORMATION_MAP[id]) return { success: false, message: '阵势不存在' }
      const team = this.getTeamMembersDetail()
      const maxRealm = Math.max(0, ...team.map(m => m.heroProgression?.unlockedRealm || 0))
      if (id !== 'none' && FORMATION_MAP[id].unlockRealm > maxRealm) return { success: false, message: '境界不足，尚未解锁该阵势' }
      this.formation = normalizeFormationState(this.formation)
      this.formation.active = id
      this.queueSave()
      return { success: true, message: id === 'none' ? '已撤去阵势' : `已布下${FORMATION_MAP[id].name}` }
    },
    recordFormationBattle() {
      this.formation = normalizeFormationState(this.formation)
      const leveled = addFormationBattle(this.formation)
      this.queueSave()
      return leveled
    },
    setMemberIntent(memberId, intent) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member?.heroProgression) return { success: false, message: '角色不存在' }
      member.heroProgression.intent = normalizeIntent(intent)
      this.queueSave()
      return { success: true, message: '战意已更新' }
    },
    saveIntentPreset(name, intent) {
      const team = this.getTeamMembersDetail()
      const maxRealm = Math.max(0, ...team.map(m => m.heroProgression?.unlockedRealm || 0))
      const limit = getIntentPresetLimit(maxRealm)
      if (limit <= 0) return { success: false, message: '出窍境解锁战意预设' }
      if (!Array.isArray(this.intentPresets)) this.intentPresets = []
      if (this.intentPresets.length >= limit) return { success: false, message: `预设已达上限（${limit} 套）` }
      this.intentPresets.push({ name: String(name || `预设${this.intentPresets.length + 1}`).slice(0, 12), intent: normalizeIntent(intent) })
      this.queueSave()
      return { success: true, message: '预设已保存' }
    },
    applyIntentPreset(memberId, index) {
      const preset = this.intentPresets?.[index]
      if (!preset) return { success: false, message: '预设不存在' }
      return this.setMemberIntent(memberId, preset.intent)
    },
    deleteIntentPreset(index) {
      if (!Array.isArray(this.intentPresets) || !this.intentPresets[index]) return false
      this.intentPresets.splice(index, 1)
      this.queueSave()
      return true
    },
    equipCombo(comboId) {
      this.comboState = normalizeComboState(this.comboState)
      if (!this.comboState.unlocked.includes(comboId)) return { success: false, message: '合击尚未解锁' }
      const team = this.getTeamMembersDetail()
      const cycle = Math.max(1, ...team.map(m => m.heroProgression?.cycle || 1))
      const maxRealm = Math.max(0, ...team.map(m => m.heroProgression?.unlockedRealm || 0))
      const slots = getComboSlotCount({ cycle, unlockedRealm: maxRealm })
      const equipped = this.comboState.equipped
      const index = equipped.indexOf(comboId)
      if (index >= 0) { equipped.splice(index, 1); this.queueSave(); return { success: true, message: '已卸下合击' } }
      if (equipped.length >= slots) return { success: false, message: `合击槽已满（${slots} 个）` }
      equipped.push(comboId)
      this.queueSave()
      return { success: true, message: '已装配合击' }
    },
    gainComboPages(comboId, count = 1) {
      this.comboState = normalizeComboState(this.comboState)
      const unlocked = addComboPages(this.comboState, comboId, count)
      this.queueSave()
      return unlocked
    },
    // ===== 深度玩法 P1：天命 / 机缘 / 心魔塔 =====
    rollOmensForRun(difficulty) {
      this.omens = normalizeOmenState(this.omens)
      const count = difficulty >= 5 ? 3 : difficulty >= 4 ? 2 : 1
      this.omens.active = rollOmens(difficulty, count)
      this.queueSave()
      return this.omens.active
    },
    clearOmens() { this.omens = normalizeOmenState(this.omens); this.omens.active = []; this.queueSave() },
    gainOmenMarks(n = 1) {
      this.omens = normalizeOmenState(this.omens)
      const room = Math.max(0, 60 - this.omens.weeklyMarks)
      const gain = Math.min(room, Math.max(0, Math.floor(n)))
      this.omens.marks += gain; this.omens.weeklyMarks += gain
      this.queueSave(); return gain
    },
    getOmenReward() { return aggregateOmenReward(this.omens?.active || []) },
    setEncounterStrategy(s) {
      this.encounters = normalizeEncounterState(this.encounters)
      if (['conservative', 'aggressive', 'random'].includes(s)) this.encounters.strategy = s
      this.queueSave()
    },
    // 应用机缘结果到账号资源
    applyEncounterGrants(grants = {}) {
      if (grants.stone) this.spiritStones += Math.floor(grants.stone)
      if (grants.exp) this.addCultivationToPool(Math.floor(grants.exp))
      if (grants.crystal) this.phantomCrystals += Math.floor(grants.crystal)
      if (grants.omenMark) this.gainOmenMarks(grants.omenMark)
      if (grants.insightPage) this.insightPages = (this.insightPages || 0) + Math.floor(grants.insightPage)
      if (grants.daoShadowTicket) this.daoShadowTickets = (this.daoShadowTickets || 0) + Math.floor(grants.daoShadowTicket)
      if (grants.comboPage) { const ids = Object.keys(COMBO_MAP); this.gainComboPages(ids[Math.floor(Math.random() * ids.length)], grants.comboPage) }
      if (grants.herb) { this.materials ||= []; for (let i = 0; i < grants.herb; i++) this.materials.push({ kind: 'herb', quality: 'common', source: 'encounter', id: `herb_${Date.now()}_${i}` }) }
      if (grants.cost?.stone) this.spiritStones = Math.max(0, this.spiritStones - Math.floor(grants.cost.stone))
      this.queueSave()
    },
    // 触发并自动结算一次机缘（托管）；map 为图序
    runEncounter(map = 1) {
      this.encounters = normalizeEncounterState(this.encounters)
      const event = ENCOUNTERS[Math.floor(Math.random() * ENCOUNTERS.length)]
      const team = this.getTeamMembersDetail()
      const optIndex = autoChooseOption(event, this.encounters.strategy, team)
      const result = resolveEncounter(event.id, optIndex, { map, members: team })
      this.applyEncounterGrants(result.grants)
      this.encounters.log.push({ name: event.name, option: event.options[optIndex]?.label, log: result.log, at: Date.now() })
      this.encounters.log = this.encounters.log.slice(-50)
      this.encounters.sinceLast = 0
      this.queueSave()
      return { event, optIndex, result }
    },
    startTowerRun() {
      this.tower = normalizeTowerState(this.tower)
      this.tower.blessings = []; this.tower.currentFloor = 1; this.tower.inRun = true
      this.tower.weeklyEntries += 1
      this.queueSave()
      return this.tower
    },
    chooseTowerBlessing(id) {
      this.tower = normalizeTowerState(this.tower)
      if (!BLESSING_MAP[id]) return false
      const existing = this.tower.blessings.find(b => b.id === id)
      if (existing) existing.stacks += 1
      else this.tower.blessings.push({ id, stacks: 1 })
      this.queueSave(); return true
    },
    rollTowerBlessingChoices() { return rollBlessingChoices(this.tower.currentFloor) },
    // 塔战斗胜利结算：首通奖励 + 推进层数
    applyTowerWin() {
      this.tower = normalizeTowerState(this.tower)
      const floor = this.tower.currentFloor
      const first = !this.tower.cleared.includes(floor)
      let reward = {}
      if (first) {
        this.tower.cleared.push(floor)
        reward = towerFirstClearReward(floor)
        if (reward.insightPage) this.insightPages = (this.insightPages || 0) + reward.insightPage
        if (reward.comboPage) { const ids = Object.keys(COMBO_MAP); this.gainComboPages(ids[Math.floor(Math.random() * ids.length)], reward.comboPage) }
        if (reward.omenMark) this.gainOmenMarks(reward.omenMark)
        if (reward.stone) this.spiritStones += reward.stone
      }
      this.tower.highestFloor = Math.max(this.tower.highestFloor, floor)
      // P3：赛季周常（心魔塔层数）+ 里程碑按最佳层数发放
      this.season = addSeasonProgress(this.season, 'towerFloors', 1)
      const ms = claimTowerMilestones(this.season, this.tower.highestFloor)
      this.season = ms.state
      for (const m of ms.grants) {
        if (m.spiritStones) this.spiritStones = (this.spiritStones || 0) + m.spiritStones
        if (m.phantomCrystals) this.phantomCrystals = (this.phantomCrystals || 0) + m.phantomCrystals
        if (m.insightPage) this.insightPages = (this.insightPages || 0) + m.insightPage
        if (m.omenMarks) this.season.omenMarks += m.omenMarks
        if (m.comboPage) this.gainComboPages(Object.keys(COMBO_MAP)[0], m.comboPage)
        if (m.reincarnationFruit) this.reincarnationFruit = (this.reincarnationFruit || 0) + m.reincarnationFruit
      }
      if (floor >= TOWER_MAX_FLOOR) this.tower.inRun = false
      else this.tower.currentFloor = floor + 1
      this.queueSave()
      return { first, reward, floor, nextFloor: this.tower.currentFloor, finished: floor >= TOWER_MAX_FLOOR }
    },
    abandonTower() { this.tower = normalizeTowerState(this.tower); this.tower.inRun = false; this.queueSave() },
    // 切换暗黑模式
    toggle() {
      this.isDarkMode = !this.isDarkMode
      localStorage.setItem('darkMode', this.isDarkMode)
      // 更新html标签的class
      this.updateHtmlDarkMode(this.isDarkMode)
      this.queueSave()
    },
    // 存档体积修剪：清理过期/冗余数据，避免存档膨胀超限
    // 仅清理安全可重建的数据（过期 buff、临时战斗态、过长日志），不触碰核心库存
    trimSaveState() {
      const now = Date.now()
      // 1. 清理已过期的临时增益（避免过期数据持续占体积）
      if (Array.isArray(this.activeBuffs)) {
        this.activeBuffs = this.activeBuffs.filter(b => !b.expireAt || b.expireAt > now)
      }
      if (Array.isArray(this.pillEffects)) {
        this.pillEffects = this.pillEffects.filter(e => !e.endTime || e.endTime > now)
      }
      if (Array.isArray(this.activePillBuffs)) {
        this.activePillBuffs = this.activePillBuffs.filter(b => !b.expiresAt || b.expiresAt > now)
      }
      // 2. 限制各类历史/日志数组长度，防止无限增长
      const MAX_ARRAY_LEN = 100
      const arrayFieldsToTrim = ['killLog', 'bossKillLog', 'dropLog', 'eventLog', 'battleLog', 'cultivationLog', 'refineLog']
      arrayFieldsToTrim.forEach(field => {
        if (Array.isArray(this[field]) && this[field].length > MAX_ARRAY_LEN) {
          this[field] = this[field].slice(-MAX_ARRAY_LEN)
        }
      })
      // 3. sectMembers 临时战斗态瘦身：currentHealth/currentSp/tempBuffs 是战斗运行时态，
      //    重载后由 buildTeamMemberState 重置为满血满气，存档保留纯属浪费体积
      if (Array.isArray(this.sectMembers)) {
        this.sectMembers.forEach(m => {
          if (m && typeof m === 'object') {
            delete m.currentHealth
            delete m.currentSp
            delete m.tempBuffs
          }
        })
      }
      // 3.1 装备词缀临时态瘦身：craftedAffixes 可能缓存大量中间态，只保留最终词缀
      if (Array.isArray(this.sectMembers)) {
        this.sectMembers.forEach(m => {
          if (m && m.equippedArtifacts && typeof m.equippedArtifacts === 'object') {
            Object.values(m.equippedArtifacts).forEach(eq => {
              if (eq && Array.isArray(eq.craftedAffixes) && eq.affixes) {
                delete eq.craftedAffixes  // affixes 已是最终态，craftedAffixes 冗余
              }
            })
          }
        })
      }
      // 4. 商店商品列表瘦身：黑市/皮肤/BOSS券商店的商品列表由 rollXxx 生成，
      //    访问商店时自动刷新，存档保留纯属冗余
      if (this.shopState && Array.isArray(this.shopState.blackMarketItems)) {
        delete this.shopState.blackMarketItems
      }
      if (this.skinShopState && Array.isArray(this.skinShopState.items)) {
        delete this.skinShopState.items
      }
      if (this.bossTicketShopState && Array.isArray(this.bossTicketShopState.items)) {
        delete this.bossTicketShopState.items
      }
      // 5. 存档体积诊断已移除：旧实现每次保存都会额外 JSON.stringify 整个 $state 与每个字段，
      //    大存档下相当于凭空多出数百毫秒主线程开销。需要排查体积时请使用 dev 下 saveData 的体积日志。
    },
    // 保存数据到IndexedDB
    async saveData() {
      // ⚠️ 回档根因修复：migrate 进行中时 $state 可能已被 $reset 清空（重载中），
      // 此时若触发 saveData（挂机自动存档/用户操作），会把空的默认状态写入 IndexedDB，
      // 覆盖真实存档——表现为"存档时间是对的，但人物/装备数据全变低"。
      // migrate 期间必须跳过所有保存，等 initializePlayer 重载完成后再允许保存。
      if (this._migrating) {
        console.warn('[saveData] migrate 进行中，跳过本次保存避免写入空状态覆盖存档')
        return
      }
      // 互斥锁：防止并发写入导致旧快照覆盖新快照（回档根因）
      // saveData 是 async，encryptData 捕获的是调用瞬间的 $state 快照；
      // 若 A、B 两个 saveData 并发，A 先加密旧状态、后完成写入，会把 B 已写入的新状态覆盖掉。
      // 加锁后串行执行，且保存期间若有新变更会标记重存，确保最新状态最终落盘。
      if (this._saving) {
        this._needsResave = true
        return
      }
      this._saving = true
      // 清除待保存计时器，避免重复保存
      if (this.saveTimer) {
        clearTimeout(this.saveTimer)
        this.saveTimer = null
      }
      this.pendingSave = false
      try {
        // 写入时间戳与战力快照：migrate() 依赖 _saveTime 判断新旧，存档列表依赖 _teamPower 显示战力
        this._saveTime = Date.now()
        this._teamPower = this._snapshotTeamPower()
        // 修剪存档体积：清理过期 buff 与过长日志，防止存档膨胀超限
        this.trimSaveState()
        // 只序列化一次：旧实现 encryptData + 两处体积诊断会重复 JSON.stringify 3~4 次，
        // 大存档（数 MB）时这些同步序列化本身就足以造成明显卡顿
        const json = JSON.stringify(this.$state)
        // AES 放到 Worker 执行：crypto-js 是纯 JS，3MB 存档约 200~300ms，8MB 可达 0.7s+
        // 放到 Worker 后主线程不再因自动存档掉帧；Worker 不可用时自动回退同步加密
        const encryptedData = await encryptSaveAsync(json)
        if (encryptedData) {
          if (import.meta.env?.DEV) {
            console.log(`[saveData] 存档体积：原始 ${(json.length / 1024).toFixed(1)}KB → 密文 ${(encryptedData.length / 1024).toFixed(1)}KB`)
          }
          try {
            await GameDB.setData('playerData', encryptedData)
            this.lastSaveTime = Date.now()
          } catch (error) {
            console.error('数据保存失败:', error)
          }
        } else {
          console.error('数据加密失败')
        }
      } finally {
        this._saving = false
        // 保存期间有新数据变更：重新保存一次，确保最新状态落盘
        if (this._needsResave) {
          this._needsResave = false
          this.queueSave()
        }
      }
      // 登录后：本地落盘即自动云同步（节流）
      this._scheduleCloudSync()
    },
    // 队伍总战力快照（与挂机系统 playerBuildStrength 口径一致）
    // 无队伍时返回主角 buildStrength，有队伍时返回 getTeamTotalBuild()
    _snapshotTeamPower() {
      try {
        const team = this.getTeamMembersDetail ? this.getTeamMembersDetail() : []
        if (!team || team.length === 0) return this.buildStrength || 0
        return this.getTeamTotalBuild ? this.getTeamTotalBuild() : (this.buildStrength || 0)
      } catch {
        return this.buildStrength || 0
      }
    },
    // 防抖保存：高频操作使用此接口，避免每次调用都加密写入 IndexedDB
    // 连续活动时会合并保存，但最多 10 秒强制保存一次，防止进度丢失
    queueSave() {
      if (this.saveTimer) {
        clearTimeout(this.saveTimer)
      }
      this.pendingSave = true
      const now = Date.now()
      const maxInterval = 10000
      const debounceDelay = 5000
      const delay = Math.max(debounceDelay, this.lastSaveTime + maxInterval - now)
      this.saveTimer = setTimeout(() => {
        this.saveData()
      }, delay)
    },
    // ===== 云存档同步 / 迁移 =====
    // 取云端全部槽位：返回 { slot: { data, updated_at } }
    // 失败时抛出带明确原因的 Error（不再吞成 null，便于定位是 401/5xx/网络）
    // 对 5xx / 网络等可重试错误自动重试一次（缓解 Cloudflare Functions / D1 冷启动瞬时失败）
    async fetchCloudSaves() {
      const auth = useAuthStore()
      if (!auth.isLoggedIn) throw new Error('请先登录后再拉取云端存档')
      // 开发者模式仅用本地存档、无真实账号 token，不支持云同步
      if (auth.devMode && !auth.token) throw new Error('开发者模式仅使用本地存档，不支持云同步')
      let lastErr = null
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt > 0) await new Promise(r => setTimeout(r, 300))
        try {
          const r = await fetch('/api/save', { headers: { ...auth.authHeaders() }, signal: AbortSignal.timeout(15000) })
          let data = {}
          try { data = await r.json() } catch { /* 响应体非 JSON（如网关错误页）*/ }
          if (r.ok && data.ok) {
            const map = {}
            // 云端数据可能是 gzip 压缩格式（GZ1: 标记）；统一转回本地“普通加密 blob”，
            // 这样写入 GameDB、initializePlayer / decryptData / _slotInfo 等全部无需改动，旧存档天然兼容。
            for (const s of data.saves || []) {
              const blob = s.data == null ? s.data : await toLocalBlob(s.data)
              map[s.slot] = { data: blob, updated_at: s.updated_at }
            }
            return map
          }
          const reason = data.error || ('HTTP ' + r.status)
          // 4xx（含 401 鉴权失败）不重试，直接抛出明确原因
          if (r.status >= 400 && r.status < 500) {
            throw new Error(`拉取云端存档失败：${reason}`)
          }
          // 5xx 等可重试错误：记录后进入下一次重试
          lastErr = new Error(`拉取云端存档失败：${reason}`)
        } catch (e) {
          // 已在上方明确抛出的 4xx 错误，原样向上抛
          if (e && e.message && e.message.startsWith('拉取云端存档失败')) throw e
          lastErr = new Error('拉取云端存档失败：网络请求异常（' + (e && e.message ? e.message : '无法连接服务器') + '）')
        }
      }
      throw lastErr || new Error('拉取云端存档失败')
    },
    // 上传单槽到云端：抛出带原因的 Error（对齐 fetchCloudSaves 模式）+ 重试 + 超时 + 体积预检
    // 修复：原实现吞掉所有错误返回 false，导致 syncToCloud 假成功、用户无法定位失败原因
    // options.precompressed=true 表示调用方已自行完成 gzip+加密（如自动同步），跳过重复的
    // 解密→压缩→加密链路，避免大存档上传时出现 0.5s 以上的主线程停顿
    async pushSlotToCloud(slot, encryptedBlob, updatedAt, { precompressed = false } = {}) {
      const auth = useAuthStore()
      if (!auth.isLoggedIn) throw new Error('请先登录后再上传存档')
      // 开发者模式仅用本地存档、无真实账号 token，不支持云同步（与 fetchCloudSaves 一致）
      if (auth.devMode && !auth.token) throw new Error('开发者模式仅使用本地存档，不支持云同步')
      // 前端主动检测 token 过期：避免发起到 401 的无谓往返，直接提示重新登录
      if (auth.tokenExpired) throw new Error('登录凭证已过期，请重新登录后再上传')
      if (typeof encryptedBlob !== 'string' || !encryptedBlob) {
        throw new Error('存档数据为空，无法上传')
      }
      // 云存档压缩：上传前把“已加密 blob”转成 gzip 压缩格式。
      // 注意 encryptData 产物是 AES 密文（高熵，gzip 压不动），所以 recompressBlob 会先解密出
      // 明文 JSON、压缩、再加密——真正大幅瘦身在“明文 JSON”这一步（materials 等重复数据 8-12 倍压缩）。
      // 7-8MB 明文经 gzip 可降到 <1MB，既解决“境外服务器上传卡顿”，也满足“上传容量只有 3MB”的硬性限制。
      const payloadData = precompressed ? encryptedBlob : await recompressBlob(encryptedBlob)
      // 体积预检：以“压缩后真实上行体积”为准，对齐“上传容量只有 3MB”的平台/后端限制。
      // 正常存档压缩后远低于 3MB，此处仅作兜底；若压缩失败（环境不支持）导致仍超 3MB 则明确报错，
      // 而不是把超大 body 发到境外服务器后神秘失败。
      const SIZE_LIMIT = 3 * 1024 * 1024
      const payloadSize = new Blob([payloadData]).size
      if (payloadSize > SIZE_LIMIT) {
        throw new Error(`存档体积过大（压缩后仍 ${(payloadSize / 1024 / 1024).toFixed(2)}MB > 3MB），请清理部分宗门成员或装备后重试`)
      }
      let lastErr = null
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt > 0) await new Promise(r => setTimeout(r, 400))
        const controller = new AbortController()
        // 30s 超时：大存档在慢网络下不再无限挂起
        const timeoutId = setTimeout(() => controller.abort(), 30000)
        try {
          const r = await fetch('/api/save', {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...auth.authHeaders() },
            body: JSON.stringify({ slot, data: payloadData, updated_at: updatedAt }),
            signal: controller.signal
          })
          clearTimeout(timeoutId)
          let data = {}
          try { data = await r.json() } catch { /* 响应体非 JSON（如网关错误页）*/ }
          if (r.ok && data.ok) return true
          const reason = data.error || ('HTTP ' + r.status)
          // 4xx（含 401 鉴权失败、413 体积超限）不重试，直接抛出明确原因
          if (r.status >= 400 && r.status < 500) {
            if (r.status === 401) throw new Error('登录凭证已过期，请重新登录后再上传')
            throw new Error(`上传存档失败：${reason}`)
          }
          // 5xx 等可重试错误：记录后进入下一次重试
          lastErr = new Error(`上传存档失败：${reason}`)
        } catch (e) {
          clearTimeout(timeoutId)
          // 已在上方明确抛出的 4xx 错误，原样向上抛
          if (e && e.message && e.message.startsWith('上传存档失败')) throw e
          if (e && e.message && e.message.startsWith('登录凭证已过期')) throw e
          if (e && e.name === 'AbortError') {
            lastErr = new Error('上传存档失败：请求超时（30s），请检查网络后重试')
          } else {
            lastErr = new Error('上传存档失败：网络请求异常（' + (e && e.message ? e.message : '无法连接服务器') + '）')
          }
        }
      }
      throw lastErr || new Error('上传存档失败')
    },
    // 从密文 blob 提取基础信息（用于分支③对比弹窗）
    _slotInfo(blob) {
      const d = decryptData(blob)
      if (!d) return { name: '（损坏）', level: '-', realm: '-', teamPower: 0, time: null }
      return {
        name: d.name || '未知',
        level: d.level || 1,
        realm: d.realm || '未知',
        teamPower: d._teamPower || 0,
        time: d._saveTime || null
      }
    },
    // 从云端下载覆盖本地
    async pullFromCloud() {
      const auth = useAuthStore()
      if (!auth.isLoggedIn) throw new Error('请先登录')
      this.cloudSyncStatus = '下载中…'
      try {
        // fetchCloudSaves 失败时已抛出带原因的 Error，这里不再重复判断
        const cloud = await this.fetchCloudSaves()
        let count = 0
        const slots = [0, 1, 2, 3, 4, 5]
        for (const slot of slots) {
          const key = slot === 0 ? 'playerData' : `saveSlot_${slot}`
          const cloudBlob = cloud[slot]?.data
          if (cloudBlob) {
            await GameDB.setData(key, cloudBlob)
            count++
          }
        }
        this.$reset()
        await this.initializePlayer()
        this.cloudSyncStatus = `已从云端下载 ${count} 个存档槽位`
      } catch (e) {
        this.cloudSyncStatus = '下载失败'
        throw e
      }
    },
    // 保存后节流自动云同步：上传活动档(0)
    // 性能：自动同步至少间隔 60s。旧实现每次本地保存（挂机时约每 10s）都会触发一次
    // 加密→解密→gzip→再加密的完整链路，大存档下等于每 10 秒卡一次；本地 IndexedDB
    // 已是唯一可信源，云端仅作备份，没必要如此高频。
    _scheduleCloudSync() {
      const auth = useAuthStore()
      if (!auth.token || auth.needsSync || this.cloudConflicts.length) return
      if (cloudSyncTimer) return
      const elapsed = Date.now() - lastAutoCloudSyncAt
      const delay = Math.max(3000, AUTO_CLOUD_SYNC_MIN_INTERVAL - elapsed)
      cloudSyncTimer = setTimeout(() => {
        cloudSyncTimer = null
        lastAutoCloudSyncAt = Date.now()
        // 自动后台同步：静默吞错（状态已写入 cloudSyncStatus，不弹窗打扰用户）
        this.syncToCloud().catch(() => {})
      }, delay)
    },
    // 云存档体积优化：剔除运行时临时态、UI 偏好、同步状态等无需上传到云端的字段。
    // 这些字段：①登录/启动时可重建（如 gifts、cloudSyncStatus）②本质是设备级偏好（已存 localStorage），
    // 上传云端既无意义还会跨设备污染。日志类数据本身在模块级 ref（不进 store），此处清理 store 内的冗余字段。
    _buildCloudPayload() {
      const payload = { ...this.$state }
      // 1. 运行时/会话临时态（每次启动可重建）
      delete payload.saveTimer
      delete payload.pendingSave
      delete payload.lastSaveTime
      delete payload.cloudConflicts
      delete payload.cloudSyncStatus
      delete payload._cloudSyncing
      delete payload._cloudSyncTimer
      delete payload.cloudSyncTimer
      delete payload._migrating
      delete payload.gifts // 登录时自动从服务器拉取
      delete payload.isNewPlayer
      delete payload.isGMMode
      // 2. UI 偏好（已存 localStorage，上传会覆盖其他设备的设置）
      delete payload.isDarkMode
      delete payload.dynamicPortrait
      delete payload.disablePullToRefresh
      delete payload.bossKillAnimation
      delete payload.characterKillSkins
      delete payload.petKillSkins
      delete payload.fxQuality // 设备级特效档位偏好（已存 localStorage）
      delete payload.autoPerformance // 设备级性能策略
      // 3. 临时快照/死字段
      delete payload._petNaturalSnapshot
      // 5. 商店可重建 items：黑市/皮肤/BOSS券商店的商品列表由 rollXxx 生成，
      //    登录后访问商店时自动重新刷新（items 为空或超 24h 自动刷新），无需上传云端。
      //    仅保留当日计数（refreshCount/refreshResetDay）和刷新时间戳。
      if (payload.shopState) {
        const ss = { ...payload.shopState }
        delete ss.blackMarketItems
        payload.shopState = ss
      }
      if (payload.skinShopState) {
        const sks = { ...payload.skinShopState }
        delete sks.items
        payload.skinShopState = sks
      }
      if (payload.bossTicketShopState) {
        const bts = { ...payload.bossTicketShopState }
        delete bts.items
        payload.bossTicketShopState = bts
      }
      // 6. sectMembers 临时战斗态瘦身：currentHealth/currentSp/tempBuffs 是战斗运行时态，
      //    重载后由 buildTeamMemberState 重置为满血满气，无需上传云端。
      //    注意：combatAttributes/combatResistance/specialAttributes 虽为派生属性，
      //    但 recalculateMemberBaseStats 只重算 baseStats，这些字段保留以免恢复后 NaN。
      if (Array.isArray(payload.sectMembers) && payload.sectMembers.length > 0) {
        payload.sectMembers = payload.sectMembers.map(m => {
          if (!m || typeof m !== 'object') return m
          const slim = { ...m }
          // 临时战斗态：重载时由 buildTeamMemberState 重置
          delete slim.currentHealth
          delete slim.currentSp
          delete slim.tempBuffs
          return slim
        })
      }
      return payload
    },
    // 并发锁：防止手动上传与自动节流同步同时进行导致 last-write-wins 覆盖
    async syncToCloud() {
      const auth = useAuthStore()
      if (!auth.isLoggedIn) return
      // 开发者模式仅用本地存档、无真实账号 token，不支持云同步（静默跳过，不报错）
      if (auth.devMode && !auth.token) return
      if (auth.needsSync || this.cloudConflicts.length) throw new Error('请先核对云存档，刷新页面可重新核对')
      if (this._cloudSyncing) return  // 已有同步进行中，跳过本次
      // 互斥锁：migrate 进行中时跳过自动同步，避免两者并发读写 IndexedDB 造成竞态
      if (this._migrating) { console.warn('[syncToCloud] migrate 进行中，跳过本次自动同步'); return }
      this._cloudSyncing = true
      this.cloudSyncStatus = '同步中…'
      const failures = []
      try {
        // 体积优化：上传精简版存档，剔除运行时态/UI偏好/同步状态等无需云端保存的字段
        const payload = this._buildCloudPayload()
        // 时间戳直接从内存 payload 读取：旧实现为了拿 _saveTime，先 AES 加密再 AES 解密
        // 整个存档（大存档下约 0.5s 主线程），纯属浪费
        const mainTime = (typeof payload._saveTime === 'number' && payload._saveTime > 0)
          ? payload._saveTime
          : 0
        if (mainTime > 0) {
          // 压缩 + 加密在 Worker 中完成，且只序列化一次
          const json = JSON.stringify(payload)
          const compressedBlob = await compressEncryptSaveAsync(json)
          if (compressedBlob) {
            try {
              await this.pushSlotToCloud(0, compressedBlob, mainTime, { precompressed: true })
            } catch (e) {
              failures.push(`当前存档：${e.message}`)
            }
          } else {
            failures.push('当前存档：加密失败')
          }
        } else {
          console.warn('[syncToCloud] 当前存档无有效 _saveTime，跳过本次上传避免污染云端时间戳')
        }
        // 仅上传当前活动档（slot 0，即正在玩的进度），不再自动上传 currentSlot 指向的独立槽位
        // 用户要求：上传云端仅上传当前所选择的存档槽（活动档即为当前进度）
        if (failures.length) {
          // 收集所有失败原因，如实上报并抛出（让 UI 显示真实原因，不再假成功）
          this.cloudSyncStatus = '云同步失败：' + failures.join('；')
          throw new Error(failures.join('；'))
        }
        this.cloudSyncStatus = '已同步到云端'
      } catch (e) {
        // syncToCloud 内部 failures 抛出的错误已经带原因，这里 rethrow 给 UI
        if (!this.cloudSyncStatus || !this.cloudSyncStatus.startsWith('云同步失败')) {
          this.cloudSyncStatus = '云同步失败：' + (e.message || '未知错误')
        }
        throw e
      } finally {
        this._cloudSyncing = false
      }
    },
    // 迁移决策树（登录后调用）
    // interactive=true 时，分支③(本地+云端都有) 收集为冲突交由 UI 弹窗抉择；
    // interactive=false（启动自动）时以 updated_at 较新者胜（最后写入获胜）。
    // signal：可选 AbortSignal，超时/取消时调用方触发 abort；migrate 内部在每个关键节点
    // 检查 signal.aborted，若已中断则提前 return 且不执行末尾的 $reset()+initializePlayer()，
    // 避免后台 migrate 几秒后完成时把用户正在玩的"下午状态"清空重载为"上午状态"。
    async migrate({ interactive = false, signal } = {}) {
      const auth = useAuthStore()
      if (!auth.isLoggedIn) throw new Error('请先登录')
      // 互斥锁：多个 migrate 入口（启动 / StartScreen 登录 / Settings 同步）必须串行，
      // 否则两个 migrate 都执行 $reset()+initializePlayer() 会互相覆盖。
      if (this._migrating) {
        console.warn('[migrate] 已有迁移进行中，跳过本次')
        return { conflicts: [], skipped: true }
      }
      this._migrating = true
      // 中断检查辅助：被 abort 时抛出，让外层 try/finally 走 finally 释放锁
      const checkAbort = () => {
        if (signal?.aborted) {
          const reason = signal.reason instanceof Error ? signal.reason : new Error(String(signal.reason || '已中断'))
          throw reason
        }
      }
      try {
        // fetchCloudSaves 失败时已抛出带原因的 Error
        const cloud = await this.fetchCloudSaves()
        checkAbort()  // 网络往返最慢的一步，超时大概率在这里发生

        const slots = [0, 1, 2, 3, 4, 5]
        const conflicts = []
        let downloadedAny = false  // 追踪本次是否真正下载了云端数据到本地
        for (const slot of slots) {
          checkAbort()
          const key = slot === 0 ? 'playerData' : `saveSlot_${slot}`
          const localBlob = await GameDB.getData(key)
          let localTime = 0
          if (localBlob) {
            const d = decryptData(localBlob)
            // ⚠️ 时间戳回退修复：原 `d?._saveTime || 0` 用 0 表示"未知旧档"，
            //   会落入 `localTime === 0 && cloudTime > 0` 分支按"本地优先"上传；
            //   但若云端时间戳也异常回退成 Date.now()（见 syncToCloud），就会被判定"云端更新"覆盖本地。
            //   这里改为：缺失 _saveTime 时记为 -1（标记为"未知"，下方判定中视为远古旧档），
            //   不再触发上传，避免把未知时间戳数据推到云端污染 last-write-wins。
            localTime = (typeof d?._saveTime === 'number' && d._saveTime > 0) ? d._saveTime : -1
          }
          const cloudSlot = cloud[slot]
          const cloudBlob = cloudSlot?.data
          const cloudTime = cloudSlot?.updated_at || 0

          if (cloudBlob && !localBlob) {
            // ② 云端有、本地无：仅交互模式下载（用户显式同步到新设备），非交互跳过避免误覆盖
            if (interactive) {
              checkAbort()
              await GameDB.setData(key, cloudBlob)
              downloadedAny = true
            } else {
              console.warn(`[migrate] slot=${slot} 云端有本地无，非交互模式跳过下载（避免误覆盖）`)
            }
          } else if (!cloudBlob && localBlob) {
            // ① 本地有、云端无 → 上传（仅当本地时间戳有效时上传，避免污染云端）
            if (localTime > 0) {
              await this.pushSlotToCloud(slot, localBlob, localTime)
            }
          } else if (cloudBlob && localBlob) {
            // ③ 两边都有 → 冲突
            if (interactive) {
              conflicts.push({
                slot,
                local: this._slotInfo(localBlob),
                cloud: this._slotInfo(cloudBlob),
                localTime,
                cloudTime
              })
            } else {
              // ⚠️ 彻底修复回档：非交互模式下本地永远是唯一可信源，绝不下载覆盖本地。
              //   原实现当 cloudTime >= localTime 时用云端数据覆盖 IndexedDB，
              //   但云端可能是较早的弱档（多设备时间戳不一致 / _shouldProtectLocal 字段不足），
              //   覆盖后 $reset() 内存清空重载 = 回档。
              //   现策略：非交互模式只上传本地到云端备份，不下载。
              //   仅当本地时间戳有效时上传，避免污染云端 last-write-wins。
              if (localTime > 0) {
                await this.pushSlotToCloud(slot, localBlob, localTime)
              } else {
                console.warn(`[migrate] slot=${slot} 本地无 _saveTime，保留本地不进行云同步`)
              }
            }
          }
          // ④ 都没有 → 跳过
        }

        // ⚠️ 关键修复：仅在未中断 且 真正下载了云端数据时才 $reset + initializePlayer，
        // 否则会在用户已开始游玩后把内存状态清空重载，造成"突然回档"。
        // 非交互模式只上传不下载，downloadedAny 恒为 false，永远不会 $reset。
        checkAbort()
        if (downloadedAny) {
          this.$reset()
          await this.initializePlayer()
        }
        this.cloudConflicts = conflicts
        return { conflicts }
      } finally {
        this._migrating = false
      }
    },
    // 分支③：用户抉择某一槽位用本地还是云端
    async resolveConflict(slot, useCloud) {
      const key = slot === 0 ? 'playerData' : `saveSlot_${slot}`
      if (useCloud) {
        // 用户显式选择"用云端"覆盖本地：先落盘当前内存状态到备份槽（防误操作丢档），
        // 再下载云端数据覆盖本地。下载后必须 $reset + initializePlayer 才能加载云端数据。
        // 备份写入 currentSlot===0 时使用 saveSlot_5（保留槽），避免污染自动存档槽。
        try {
          await this.saveData()  // 先把内存最新进度落盘，避免 pendingSave 未 flush
          const localBlob = await GameDB.getData(key)
          if (localBlob) {
            const backupKey = 'saveSlot_5'
            await GameDB.setData(backupKey, localBlob)
            console.warn(`[resolveConflict] 已将本地槽位 ${slot} 备份到 ${backupKey}（用云端覆盖前）`)
          }
        } catch (e) {
          console.error('[resolveConflict] 备份本地存档失败，继续覆盖:', e)
        }
        const cloud = await this.fetchCloudSaves()
        const blob = cloud?.[slot]?.data
        if (blob) await GameDB.setData(key, blob)
      } else {
        // 用户显式选择"用本地"：内存中的状态就是用户期望保留的最新状态，
        // 直接上传到云端即可。不需要 $reset + initializePlayer（那会丢弃内存进度导致回档）。
        // 仅当内存状态与磁盘可能不一致时（pendingSave），先 saveData 落盘再上传。
        if (this.pendingSave || this.saveTimer) {
          await this.saveData()
        }
        const localBlob = await GameDB.getData(key)
        if (localBlob) {
          const d = decryptData(localBlob)
          // 时间戳无效时用当前时间上传：这是用户显式选择"用本地"的交互操作，
          // 此时本地存档必然是用户期望保留的最新状态，用当前时间作为时间戳是合理的。
          const ts = (typeof d?._saveTime === 'number' && d._saveTime > 0) ? d._saveTime : Date.now()
          await this.pushSlotToCloud(slot, localBlob, ts)
        }
      }
      this.cloudConflicts = this.cloudConflicts.filter(c => c.slot !== slot)
      if (!this.cloudConflicts.length) useAuthStore().syncComplete()
      // 仅在"用云端"时才需要 $reset + initializePlayer（要加载新下载的云端数据）；
      // "用本地"时内存状态已是最新，$reset 会丢弃进度导致回档，必须跳过。
      if (useCloud && !this.cloudConflicts.length) {
        this.$reset()
        await this.initializePlayer()
      }
    },
    // 拉取当前玩家的待领取礼包（全局，供顶部铃铛与设置页共用）
    async loadGifts() {
      const auth = useAuthStore()
      if (!auth.token) { this.gifts = []; return }
      try {
        const r = await fetch('/api/inbox', { headers: { ...auth.authHeaders() } })
        const data = await r.json().catch(() => ({}))
        this.gifts = data.ok ? (data.gifts || []) : []
      } catch {
        this.gifts = []
      }
    },
    // 领取礼包：标记并入存档
    async claimGift(giftId) {
      const auth = useAuthStore()
      if (!auth.token) throw new Error('请先登录')
      const r = await fetch('/api/inbox/claim', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...auth.authHeaders() },
        body: JSON.stringify({ gift_id: giftId })
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok || !data.ok) throw new Error(data.error || '领取失败')
      const items = data.items
      if (items?.num) {
        for (const [k, v] of Object.entries(items.num)) {
          if (typeof this[k] === 'number') this[k] += v
        }
      }
      if (Array.isArray(items?.materials)) {
        if (!Array.isArray(this.materials)) this.materials = []
        for (const m of items.materials) {
          for (let i = 0; i < m.count; i++) {
            this.materials.push({ kind: 'ore', id: m.id, name: m.name })
          }
        }
      }
      // 即时落盘（不再走防抖 queueSave）：领取结果立刻写入本地 + 触发云同步，
      // 避免在网络同步/页面卸载前被领取前的旧存档覆盖，确保玩家「真的收到」
      await this.saveData()
      return items
    },
    // 导出存档数据
    async exportData() {
      try {
        const data = await GameDB.getData('playerData')
        return data
      } catch (error) {
        console.error('导出存档失败:', error)
        throw error
      }
    },
    // 导入存档数据
    async importData(encryptedData) {
      try {
        await GameDB.setData('playerData', encryptedData)
        this.$reset()
        await this.initializePlayer()
      } catch (error) {
        console.error('导入存档失败:', error)
        throw error
      }
    },
    // 清除存档数据
    async clearData() {
      try {
        await GameDB.setData('playerData', null)
      } catch (error) {
        console.error('清除存档失败:', error)
        throw error
      }
    },
    // === 多存档槽位功能 ===
    // 获取存档槽位列表
    async getSaveSlots() {
      const slots = []
      for (let i = 1; i <= 5; i++) {
        const slotKey = `saveSlot_${i}`
        const encryptedData = await GameDB.getData(slotKey)
        if (encryptedData) {
          try {
            const meta = await decryptSaveMetaAsync(encryptedData)
            if (!meta) throw new Error('解密失败')
            slots.push({
              slot: i,
              name: meta.name || `修士${i}`,
              level: meta.level || 1,
              realm: meta.realm || '未知',
              teamPower: meta.teamPower || 0,
              saveTime: meta.saveTime || null
            })
          } catch {
            slots.push({ slot: i, name: '存档损坏', level: 0, realm: '未知', teamPower: 0, saveTime: null })
          }
        } else {
          slots.push({ slot: i, name: null, level: 0, realm: '', teamPower: 0, saveTime: null })
        }
      }
      return slots
    },
    // 保存到指定槽位
    async saveToSlot(slot) {
      try {
        await this.saveData()
        const currentData = await GameDB.getData('playerData')
        if (!currentData) {
          throw new Error('当前没有可保存的存档数据')
        }
        const decryptedData = decryptData(currentData)
        if (!decryptedData) {
          throw new Error('数据解密失败')
        }
        decryptedData._saveTime = Date.now()
        const encryptedSlotData = encryptData(decryptedData)
        await GameDB.setData(`saveSlot_${slot}`, encryptedSlotData)
        this.currentSlot = slot
        this.autoSaveSlot = slot
        return true
      } catch (error) {
        console.error('保存到槽位失败:', error)
        throw error
      }
    },
    async saveToCurrentSlot() {
      if (this.autoSaveSlot !== null) {
        await this.saveToSlot(this.autoSaveSlot)
        return this.autoSaveSlot
      }
      const currentData = await GameDB.getData('playerData')
      if (!currentData) {
        throw new Error('当前没有可保存的存档数据')
      }
      const decryptedData = decryptData(currentData)
      if (!decryptedData) {
        throw new Error('数据解密失败')
      }
      decryptedData._saveTime = Date.now()
      const encryptedAutoSaveData = encryptData(decryptedData)
      await GameDB.setData('autoSaveTemp', encryptedAutoSaveData)
      return 'auto'
    },
    // 从指定槽位加载
    async loadFromSlot(slot) {
      try {
        const encryptedSlotData = await GameDB.getData(`saveSlot_${slot}`)
        if (!encryptedSlotData) {
          throw new Error('该槽位没有存档')
        }
        const decryptedData = decryptData(encryptedSlotData)
        if (!decryptedData || !validateData(decryptedData)) {
          throw new Error('存档数据损坏或无效')
        }
        // 保留 _saveTime：若删除，写入主档后下次 migrate 会判本地 localTime=0，
        // 而云端 updated_at 总是 > 0，导致云端（可能是读档前的弱档）覆盖刚加载的强档。
        // _teamPower 仅用于存档列表摘要，运行时无意义，可删除。
        delete decryptedData._teamPower
        // 若槽位存档缺 _saveTime（极旧版本），补一个当前时间，避免被云端覆盖
        if (!decryptedData._saveTime) decryptedData._saveTime = Date.now()
        // 写入主存档
        const encryptedData = encryptData(decryptedData)
        await GameDB.setData('playerData', encryptedData)
        // 重新初始化
        this.$reset()
        await this.initializePlayer()
        this.currentSlot = slot
        return true
      } catch (error) {
        console.error('从槽位加载失败:', error)
        throw error
      }
    },
    // 删除指定槽位
    async deleteSlot(slot) {
      try {
        await GameDB.setData(`saveSlot_${slot}`, null)
        return true
      } catch (error) {
        console.error('删除槽位失败:', error)
        throw error
      }
    },
    // 获取灵力
    gainSpirit(amount) {
      this.spirit += amount * this.spiritRate
      this.spirit = Math.min(this.spirit, this.maxSpirit)
      this.queueSave()
    },
    // 修炼增加修为
    cultivate(amount) {
      const numAmount = Number(amount)
      if (!Number.isFinite(numAmount)) return
      // 悟道丹（expGain）提升修为获取
      const bonus = 1 + (this.expBonus || 0)
      const gained = numAmount * bonus
      this.addCultivationToPool(gained)
      this.totalCultivationTime += 1 // 增加修炼时间统计
      this.queueSave()
    },
    // 增加公共池修为
    addCultivationToPool(amount) {
      const numAmount = Number(amount)
      if (!Number.isFinite(numAmount) || numAmount <= 0) return
      // 经验必须为整数：bonus（悟道丹 expGain 加成）是小数时会产生浮点数，
      // 累积后变成 14171.26400000113 之类的脏数据，"一键拉满"会把小数分给角色。
      // 这里统一 Math.floor，保证公共池始终是整数。
      const intAmount = Math.floor(numAmount)
      if (intAmount <= 0) return
      this.cultivationPool = (this.cultivationPool || 0) + intAmount
      this.queueSave()
    },
    // 尝试突破
    tryBreakthrough() {
      // 境界等级对应的境界名称和修为上限
      const realmsLength = getRealmLength()
      // 检查是否可以突破到下一个境界
      if (this.level < realmsLength) {
        // 突破成功率 = 基础(随境界缓降，保底 0.6) + 丹药加成(渡厄丹)
        const baseChance = Math.max(0.6, 1 - (this.level - 1) * 0.015)
        const chance = Math.min(1, baseChance + this.breakthroughBonus)
        if (Math.random() > chance) {
          // 突破受阻：修为已满但不重置，下次修炼将再次尝试（无惩罚）
          return false
        }
        const nextRealm = getRealmName(this.level)
        // 更新境界信息
        this.level += 1
        this.realm = nextRealm.name // 使用完整的境界名称（如：练气一层）
        this.maxCultivation = nextRealm.maxCultivation
        this.cultivation = 0 // 重置修为值
        this.breakthroughCount += 1 // 增加突破次数
        this.breakthroughBonus = 0 // 消耗一次突破加成（渡厄丹为"下次突破"保险）
        // 解锁新境界
        if (!this.unlockedRealms.includes(nextRealm.name)) {
          this.unlockedRealms.push(nextRealm.name)
        }
        // 突破奖励
        this.spirit += 100 * this.level // 获得灵力奖励
        this.spiritRate *= 1.2 // 提升灵力获取倍率
        this.queueSave()
        return true
      }
      return false
    },
    // 转生：重置等级但获得永久加成
    rebirth() {
      if (this.level < 50) return { success: false, message: '需达到50级才能转生' }

      const count = this.rebirthCount + 1
      // 永久加成
      const bonus = {
        attack: Math.floor(5 * count),
        health: Math.floor(50 * count),
        defense: Math.floor(3 * count),
        speed: Math.floor(2 * count),
        cultivationRate: 0.1 * count,
        spiritRate: 0.1 * count
      }

      this.rebirthCount = count
      this.rebirthBonus = bonus
      // 重置等级和修为
      this.level = 1
      this.realm = getRealmName(1).name
      this.cultivation = 0
      this.maxCultivation = getRealmName(1).maxCultivation
      // 应用永久加成到基础属性
      this.baseAttributes.attack = 10 + bonus.attack
      this.baseAttributes.health = 100 + bonus.health
      this.baseAttributes.defense = 5 + bonus.defense
      this.baseAttributes.speed = 10 + bonus.speed
      // 提升倍率
      this.spiritRate = 1 + bonus.spiritRate
      this.cultivationRate = 1 + bonus.cultivationRate
      // 保留灵石和物品
      this.queueSave()
      return { success: true, message: `转生成功！当前为第${count}世，获得永久属性加成` }
    },
    // 获得物品
    gainItem(item) {
      this.items.push(item)
      this.itemsFound++ // 增加获得物品统计
      this.queueSave()
    },
    // 获得单个素材（统一素材模型：{id,name,kind,quality,...}）
    gainMaterial(material) {
      if (!material) return
      if (!Array.isArray(this.materials)) this.materials = []
      this.materials.push(material)
      this.queueSave()
    },
    // 批量获得素材
    gainMaterials(arr) {
      if (!Array.isArray(arr) || arr.length === 0) return
      if (!Array.isArray(this.materials)) this.materials = []
      this.materials.push(...arr)
      this.queueSave()
    },
    // 出售素材（按种类+id，指定数量）
    sellMaterial(kind, materialId, count) {
      if (!Array.isArray(this.materials)) return { success: false, message: '没有素材' }
      let totalCount = 0
      for (const m of this.materials) {
        if (m.kind === kind && m.id === materialId) totalCount++
      }
      if (totalCount === 0) return { success: false, message: '没有该素材' }
      const sellCount = Math.min(count, totalCount)
      let pricePerUnit = 0
      const priceMap = { common: 5, uncommon: 10, rare: 25, epic: 60, legendary: 150, mythic: 400 }
      // BOSS 素材按对应 BOSS 强度定价（getBossMaterialBaseValue 由 hpMult+atkMult 推导）
      // 其余素材沿用品质折价表
      if (kind === 'boss_material') {
        pricePerUnit = getBossMaterialBaseValue(materialId) || priceMap.mythic
      }
      if (!pricePerUnit) {
        for (const m of this.materials) {
          if (m.kind === kind && m.id === materialId) {
            pricePerUnit = priceMap[m.quality] || 5
            break
          }
        }
      }
      let removed = 0
      for (let i = this.materials.length - 1; i >= 0 && removed < sellCount; i--) {
        if (this.materials[i].kind === kind && this.materials[i].id === materialId) {
          this.materials.splice(i, 1)
          removed++
        }
      }
      const totalPrice = sellCount * pricePerUnit
      this.spiritStones += totalPrice
      this.queueSave()
      return { success: true, message: `出售 ${sellCount} 个，获得 ${totalPrice} 灵石`, sellCount, totalPrice }
    },
    // 出售虚拟资源（高级洗炼石 / 工艺货币 / 灵纹）。
    // 这些资源在 player store 中以独立计数器存储（refinementStones / craftCurrencies / runes），
    // 不在 materials 数组中，故不能复用 sellMaterial。
    // materialId 形如 'virt_reforge_stone' / 'virt_<cid>' / 'virt_<runeId>'，去掉 'virt_' 前缀即为资源 key。
    sellVirtualMaterial(kind, materialId, count) {
      const priceMap = { common: 5, uncommon: 10, rare: 25, epic: 60, legendary: 150, mythic: 400 }
      let sellCount = 0
      let pricePerUnit = 0
      if (kind === 'refinement') {
        const have = this.refinementStones || 0
        sellCount = Math.min(count, have)
        pricePerUnit = priceMap.legendary // 高级洗炼石=legendary
        if (sellCount > 0) this.refinementStones = have - sellCount
      } else if (kind === 'craft_currency') {
        const cid = String(materialId).replace(/^virt_/, '')
        const have = this.craftCurrencies?.[cid] || 0
        sellCount = Math.min(count, have)
        pricePerUnit = priceMap.rare // 工艺货币=rare
        if (sellCount > 0) {
          const next = have - sellCount
          if (next > 0) this.craftCurrencies[cid] = next
          else delete this.craftCurrencies[cid]
        }
      } else if (kind === 'rune') {
        const rid = String(materialId).replace(/^virt_/, '')
        const matches = (this.runes || []).filter(r => (r.id || r.name) === rid)
        sellCount = Math.min(count, matches.length)
        const q = matches[0]?.rarity || 'rare'
        pricePerUnit = priceMap[q] || priceMap.rare
        // 按 id 删除 sellCount 个实例（删除最早的）
        let removed = 0
        for (let i = 0; i < (this.runes || []).length && removed < sellCount; i++) {
          if ((this.runes[i].id || this.runes[i].name) === rid) {
            this.runes.splice(i, 1)
            i--
            removed++
          }
        }
      } else {
        return { success: false, message: '该资源不可出售' }
      }
      if (sellCount <= 0) return { success: false, message: '数量不足' }
      const totalPrice = sellCount * pricePerUnit
      this.spiritStones += totalPrice
      this.queueSave()
      return { success: true, message: `出售 ${sellCount} 个，获得 ${totalPrice} 灵石`, sellCount, totalPrice }
    },
    // 战斗界面消耗一枚战斗丹药，返回其效果供战斗逻辑使用
    consumeBattlePill(uid) {
      if (!Array.isArray(this.battlePills)) return null
      const idx = this.battlePills.findIndex(p => p.uid === uid)
      if (idx === -1) return null
      const p = this.battlePills[idx]
      this.battlePills.splice(idx, 1)
      this.queueSave()
      return p
    },
    // 出售装备（获得灵石，按装备评分折价）
    // 通胀治理：折价率随当月累计出售量阶梯下降
    async sellEquipment(equipment) {
      const index = this.items.findIndex(i => i.id === equipment.id)
      if (index === -1) {
        return { success: false, message: '装备不存在' }
      }
      // 跨月重置计数器
      const monthKey = getCurrentMonthKey()
      if (this.sellTracker.monthKey !== monthKey) {
        this.sellTracker = { monthKey, soldCount: 0, lastResetTs: Date.now() }
      }
      const score = calculateEquipmentScore(equipment) || 0
      const rate = getSellDiscountRate(this.sellTracker.soldCount + 1)
      const gained = Math.max(1, Math.round(score * rate))
      this.spiritStones += gained
      this.sellTracker.soldCount += 1
      this.items.splice(index, 1)
      this.queueSave()
      return { success: true, message: `成功出售装备，获得 ${gained} 灵石（评分 ${score}，折率 ${(rate * 100).toFixed(1)}%）` }
    },
    // 分解装备（获得强化石 / 洗练石）
    async disassembleEquipment(equipment) {
      let index = this.items.findIndex(i => i.id === equipment.id)
      if (index === -1) {
        for (const slot of EQUIPMENT_SLOTS) {
          if (this.equippedArtifacts[slot]?.id === equipment.id) {
            return { success: false, message: '请先卸下装备再分解' }
          }
        }
        return { success: false, message: '装备不存在' }
      }
      const result = disassembleEquipment(equipment)
      if (!result.success) {
        return result
      }
      const rewards = result.rewards
      if (rewards.common_enhance_stone) {
        for (let i = 0; i < rewards.common_enhance_stone; i++) {
          this.materials.push({ kind: 'ore', id: 'common_enhance_stone', name: '普通强化石' })
        }
      }
      if (rewards.advanced_enhance_stone) {
        for (let i = 0; i < rewards.advanced_enhance_stone; i++) {
          this.materials.push({ kind: 'ore', id: 'advanced_enhance_stone', name: '高级强化石' })
        }
      }
      if (rewards.supreme_enhance_stone) {
        for (let i = 0; i < rewards.supreme_enhance_stone; i++) {
          this.materials.push({ kind: 'ore', id: 'supreme_enhance_stone', name: '至尊强化石' })
        }
      }
      if (rewards.reforge_stone) {
        this.refinementStones += rewards.reforge_stone
      }
      // M0-B：分解额外返工艺货币（按品质，净 sink）
      const currencyRewards = disassembleCurrencyRewards(equipment.rarity || 'common')
      Object.entries(currencyRewards).forEach(([cid, n]) => this.gainCraftCurrency(cid, n))
      this.items.splice(index, 1)
      this.queueSave()
      const parts = []
      if (rewards.common_enhance_stone) parts.push(`普通强化石×${rewards.common_enhance_stone}`)
      if (rewards.advanced_enhance_stone) parts.push(`高级强化石×${rewards.advanced_enhance_stone}`)
      if (rewards.supreme_enhance_stone) parts.push(`至尊强化石×${rewards.supreme_enhance_stone}`)
      if (rewards.reforge_stone) parts.push(`高级洗炼石×${rewards.reforge_stone}`)
      Object.entries(currencyRewards).forEach(([cid, n]) => parts.push(`${craftCurrencies[cid]?.name || cid}×${n}`))
      return { success: true, message: `分解成功，获得 ${parts.join('、')}` }
    },
    // ===== M0-B 工艺货币 =====
    // 增加货币
    gainCraftCurrency(currencyId, count = 1) {
      if (!this.craftCurrencies || typeof this.craftCurrencies !== 'object') this.craftCurrencies = {}
      this.craftCurrencies[currencyId] = (this.craftCurrencies[currencyId] || 0) + count
    },
    // 查询货币数量
    getCraftCurrencyCount(currencyId) {
      return (this.craftCurrencies && this.craftCurrencies[currencyId]) || 0
    },
    hasCraftCurrency(currencyId, count = 1) {
      return this.getCraftCurrencyCount(currencyId) >= count
    },
    // 消耗货币（不足返回 false）
    consumeCraftCurrency(currencyId, count = 1) {
      if (!this.hasCraftCurrency(currencyId, count)) return false
      this.craftCurrencies[currencyId] -= count
      if (this.craftCurrencies[currencyId] <= 0) delete this.craftCurrencies[currencyId]
      return true
    },
    // 对装备使用工艺货币（craft 面板入口）
    craftEquipmentWithCurrency(equipmentId, currencyId, targetAffixId = null) {
      // 定位装备（背包 / 玩家已装备 / 宗门成员已装备）
      const equip = this._findEquipmentById(equipmentId)
      if (!equip) return { success: false, message: '装备不存在' }
      if (equip.corrupted && currencyId !== 'blood_sigil') return { success: false, message: '已腐化装备不可再 craft' }
      // 锁灵符特殊：解锁免费，仅"锁定"消耗 1 个
      let cost = 1
      if (currencyId === 'lock_rune') {
        const af = (equip.affixes || []).find(a => a.id === targetAffixId)
        if (!af) return { success: false, message: '词缀不存在' }
        if (af.locked) cost = 0 // 解锁免费
      } else {
        cost = getCraftCost(currencyId, equip, targetAffixId) // 凝律石等按档位递增
      }
      if (cost > 0 && !this.consumeCraftCurrency(currencyId, cost)) {
        return { success: false, message: `${craftCurrencies[currencyId]?.name}不足（需 ${cost} 个）` }
      }
      const result = applyCraftCurrency(equip, currencyId, targetAffixId, { allowEmpty: !!this.allowRiskyAnnul })
      if (!result.success) {
        // 失败则退回货币（除血祭已腐化的情况）
        if (currencyId !== 'blood_sigil' && cost > 0) this.gainCraftCurrency(currencyId, cost)
        return result
      }
      // 血祭碎裂：移除装备（覆盖背包 / 玩家 / 成员三处）
      if (result.shattered) this._removeEquipmentById(equipmentId)
      this.queueSave()
      return result
    },
    // ===== M1 灵纹镶嵌 =====
    // 获得灵纹（掉落/Boss）
    gainRune(rune) {
      if (!rune) return
      if (!Array.isArray(this.runes)) this.runes = []
      this.runes.push(rune)
    },
    // 定位装备（背包 / 玩家已装备 / 宗门成员已装备）
    _findEquipmentById(equipmentId) {
      if (equipmentId == null) return null
      // 1) 背包
      let equip = this.items.find(i => i.id === equipmentId)
      if (!equip) {
        // 2) 玩家自身已装备
        for (const slot of EQUIPMENT_SLOTS) {
          if (this.equippedArtifacts[slot]?.id === equipmentId) { equip = this.equippedArtifacts[slot]; break }
        }
      }
      if (!equip && Array.isArray(this.sectMembers)) {
        // 3) 宗门成员已装备（人物详情页点开的装备属于成员）
        for (const m of this.sectMembers) {
          const ea = m && m.equippedArtifacts
          if (!ea || typeof ea !== 'object') continue
          for (const slot of EQUIPMENT_SLOTS) {
            if (ea[slot]?.id === equipmentId) { equip = ea[slot]; break }
          }
          if (equip) break
        }
      }
      return equip || null
    },
    // 从背包 / 玩家已装备 / 宗门成员已装备三处移除指定装备（用于血祭碎裂等）
    _removeEquipmentById(equipmentId) {
      if (equipmentId == null) return false
      const idx = this.items.findIndex(i => i.id === equipmentId)
      if (idx !== -1) this.items.splice(idx, 1)
      for (const slot of EQUIPMENT_SLOTS) {
        if (this.equippedArtifacts[slot]?.id === equipmentId) this.equippedArtifacts[slot] = null
      }
      if (Array.isArray(this.sectMembers)) {
        for (const m of this.sectMembers) {
          const ea = m && m.equippedArtifacts
          if (!ea || typeof ea !== 'object') continue
          for (const slot of EQUIPMENT_SLOTS) {
            if (ea[slot]?.id === equipmentId) ea[slot] = null
          }
        }
      }
      return true
    },
    // M2-P0：技能绑定——装备辅助纹只作用于被绑定技能；绑定免费、随时可换。
    // skillId 须为穿戴者技能表中的主动技能（战斗聚合时校验，不符自动失效）；传 null 解绑。
    bindEquipmentSkill(equipmentId, skillId) {
      const eq = this._findEquipmentById(equipmentId)
      if (!eq) return { success: false, message: '装备不存在' }
      eq.boundSkillId = skillId || null
      this.queueSave()
      return { success: true, message: skillId ? '已绑定技能' : '已解除绑定' }
    },
    // 镶嵌灵纹到装备指定槽位
    socketRune(equipmentId, slotIdx, runeUid) {
      const equip = this._findEquipmentById(equipmentId)
      if (!equip) return { success: false, message: '装备不存在' }
      if (!Array.isArray(equip.runes) || slotIdx < 0 || slotIdx >= equip.runes.length) return { success: false, message: '该槽位不可用' }
      if (equip.runes[slotIdx]) return { success: false, message: '该槽位已有灵纹，请先卸下' }
      const rIdx = (this.runes || []).findIndex(r => r.uid === runeUid)
      if (rIdx === -1) return { success: false, message: '灵纹不存在' }
      const rune = this.runes[rIdx]
      this.runes.splice(rIdx, 1)
      equip.runes[slotIdx] = rune
      this.queueSave()
      return { success: true, message: `已将「${rune.name}」镶嵌到槽位 ${slotIdx + 1}` }
    },
    // 卸下装备指定槽位的灵纹（退回灵纹库存）
    unsocketRune(equipmentId, slotIdx) {
      const equip = this._findEquipmentById(equipmentId)
      if (!equip) return { success: false, message: '装备不存在' }
      if (!Array.isArray(equip.runes) || slotIdx < 0 || slotIdx >= equip.runes.length) return { success: false, message: '该槽位不可用' }
      const rune = equip.runes[slotIdx]
      if (!rune) return { success: false, message: '该槽位为空' }
      equip.runes[slotIdx] = null
      if (!Array.isArray(this.runes)) this.runes = []
      this.runes.push(rune)
      this.queueSave()
      return { success: true, message: `已卸下「${rune.name}」` }
    },
    // 批量分解装备
    async batchDisassembleEquipments(equipmentIds) {
      if (!equipmentIds || equipmentIds.length === 0) {
        return { success: false, message: '请选择要分解的装备' }
      }
      let totalCommon = 0, totalAdvanced = 0, totalSupreme = 0, totalReforge = 0
      const ids = new Set(equipmentIds)
      const protectedIds = presetGearIds(this.sectMembers)
      const toDisassemble = this.items.filter(item => ids.has(item.id) && !item.locked && !item.firstGear && !protectedIds.has(item.id) && Object.hasOwn(equipmentSlots, item.slot || item.type))
      if (!toDisassemble.length) return { success:false, message:'没有可分解装备，已保护锁件、首获职业件和流派装备' }
      const consumed = new Set()
      for (const equip of toDisassemble) {
        const result = disassembleEquipment(equip)
        if (result.success) {
          consumed.add(equip)
          totalCommon += result.rewards.common_enhance_stone || 0
          totalAdvanced += result.rewards.advanced_enhance_stone || 0
          totalSupreme += result.rewards.supreme_enhance_stone || 0
          totalReforge += result.rewards.reforge_stone || 0
        }
      }
      for (let i = 0; i < totalCommon; i++) {
        this.materials.push({ kind: 'ore', id: 'common_enhance_stone', name: '普通强化石' })
      }
      for (let i = 0; i < totalAdvanced; i++) {
        this.materials.push({ kind: 'ore', id: 'advanced_enhance_stone', name: '高级强化石' })
      }
      for (let i = 0; i < totalSupreme; i++) {
        this.materials.push({ kind: 'ore', id: 'supreme_enhance_stone', name: '至尊强化石' })
      }
      this.refinementStones += totalReforge
      this.items = this.items.filter(i => !consumed.has(i))
      this.queueSave()
      const parts = []
      if (totalCommon) parts.push(`普通强化石×${totalCommon}`)
      if (totalAdvanced) parts.push(`高级强化石×${totalAdvanced}`)
      if (totalSupreme) parts.push(`至尊强化石×${totalSupreme}`)
      if (totalReforge) parts.push(`洗练石×${totalReforge}`)
      return { success: true, message: `成功分解 ${consumed.size} 件装备，获得 ${parts.join('、')}，跳过 ${ids.size-consumed.size} 件` }
    },
    // 强化装备
    enhanceEquipmentItem(equipment) {
      let targetEquip = equipment
      let isEquipped = false
      if (!this.items.find(i => i.id === equipment.id)) {
        for (const slot of EQUIPMENT_SLOTS) {
          if (this.equippedArtifacts[slot]?.id === equipment.id) {
            targetEquip = this.equippedArtifacts[slot]
            isEquipped = true
            break
          }
        }
      }
      if (!targetEquip) {
        return { success: false, message: '装备不存在' }
      }
      const usedBonus = this.enhanceBonus || 0
      const result = enhanceEquipment(targetEquip, this.spiritStones, this.materials, usedBonus)
      if (!result.success) {
        if (result.isFailure) {
          this.queueSave()
        }
        return result
      }
      this.spiritStones -= result.goldCost
      const stoneType = result.stoneCost.type
      let remaining = result.stoneCost.count
      for (let i = this.materials.length - 1; i >= 0 && remaining > 0; i--) {
        if (this.materials[i].kind === 'ore' && this.materials[i].id === stoneType) {
          this.materials.splice(i, 1)
          remaining--
        }
      }
      // 12 阶强化每阶消耗对应难度 BOSS 素材 1 个（仅成功时消耗；失败回退不消耗）
      const bossCost = result.bossCost
      if (bossCost) {
        let bossRemaining = bossCost.count
        for (let i = this.materials.length - 1; i >= 0 && bossRemaining > 0; i--) {
          if (this.materials[i].kind === 'boss_material' && this.materials[i].id === bossCost.id) {
            this.materials.splice(i, 1)
            bossRemaining--
          }
        }
      }
      if (usedBonus > 0) {
        this.enhanceBonus = 0
      }
      this.queueSave()
      return result
    },
    // 强化宗门成员的已装备装备（无需脱下即可直接强化）
    enhanceMemberEquipment(memberId, slot) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member || !member.equippedArtifacts) {
        return { success: false, message: '成员或装备不存在' }
      }
      const targetEquip = member.equippedArtifacts[slot]
      if (!targetEquip) {
        return { success: false, message: '该槽位无装备' }
      }
      const usedBonus = this.enhanceBonus || 0
      const result = enhanceEquipment(targetEquip, this.spiritStones, this.materials, usedBonus)
      if (!result.success) {
        if (result.isFailure) {
          this.queueSave()
        }
        return result
      }
      this.spiritStones -= result.goldCost
      const stoneType = result.stoneCost.type
      let remaining = result.stoneCost.count
      for (let i = this.materials.length - 1; i >= 0 && remaining > 0; i--) {
        if (this.materials[i].kind === 'ore' && this.materials[i].id === stoneType) {
          this.materials.splice(i, 1)
          remaining--
        }
      }
      const bossCost = result.bossCost
      if (bossCost) {
        let bossRemaining = bossCost.count
        for (let i = this.materials.length - 1; i >= 0 && bossRemaining > 0; i--) {
          if (this.materials[i].kind === 'boss_material' && this.materials[i].id === bossCost.id) {
            this.materials.splice(i, 1)
            bossRemaining--
          }
        }
      }
      if (usedBonus > 0) {
        this.enhanceBonus = 0
      }
      this.queueSave()
      return result
    },
    // 打造专属装备：消耗任意一件神品装备 + 100 个该角色内丹碎片
    craftExclusiveEquipment(characterId, slot, sourceEquipmentId = null) {
      if (!EXCLUSIVE_EQUIP_SLOTS.includes(slot)) {
        return { success: false, message: '无效的装备部位' }
      }
      // 查找角色定义
      const character = characterDefMap[characterId]
      if (!character) {
        return { success: false, message: '角色不存在' }
      }
      // 检查内丹碎片数量
      const innerPillId = 'inner_pill_char_' + String(characterId).replace(/^char_/, '').padStart(3, '0')
      const pills = (this.materials || []).filter(m => m.id === innerPillId)
      if (pills.length < EXCLUSIVE_EQUIP_CONFIG.innerPillCost) {
        return { success: false, message: `内丹碎片不足，需要 ${EXCLUSIVE_EQUIP_CONFIG.innerPillCost} 个` }
      }
      // 查找可消耗的神品装备（指定 sourceEquipmentId 或自动选取评分最低的神品）
      let sourceEquip = null
      let sourceSlot = null
      if (sourceEquipmentId) {
        // 从背包查找
        sourceEquip = this.items.find(i => i.id === sourceEquipmentId && i.rarity === 'mythic' && !i.isExclusive)
        if (!sourceEquip) {
          // 从已装备查找
          for (const s of EQUIPMENT_SLOTS) {
            const eq = this.equippedArtifacts[s]
            if (eq && eq.id === sourceEquipmentId && eq.rarity === 'mythic' && !eq.isExclusive) {
              sourceEquip = eq
              sourceSlot = s
              break
            }
          }
        }
      } else {
        // 自动选取：背包中评分最低的神品装备（非专属）
        const candidates = this.items.filter(i => i.rarity === 'mythic' && !i.isExclusive)
        if (candidates.length > 0) {
          candidates.sort((a, b) => calculateEquipmentScore(a) - calculateEquipmentScore(b))
          sourceEquip = candidates[0]
        }
      }
      if (!sourceEquip) {
        return { success: false, message: '需要一件神品装备作为材料' }
      }
      // 生成专属装备：继承来源神品装备的数值词条
      const playerLevel = this.level || 50
      const newEquip = generateExclusiveEquipment(character, slot, playerLevel, sourceEquip)
      if (!newEquip) {
        return { success: false, message: '生成专属装备失败' }
      }
      // 消耗神品装备：从背包或已装备槽位移除
      if (sourceSlot) {
        this.equippedArtifacts[sourceSlot] = null
      } else {
        const idx = this.items.findIndex(i => i.id === sourceEquip.id)
        if (idx >= 0) this.items.splice(idx, 1)
      }
      // 消耗 100 个内丹碎片
      let remaining = EXCLUSIVE_EQUIP_CONFIG.innerPillCost
      for (let i = this.materials.length - 1; i >= 0 && remaining > 0; i--) {
        if (this.materials[i].id === innerPillId) {
          this.materials.splice(i, 1)
          remaining--
        }
      }
      // 添加专属装备到背包
      this.items.push(newEquip)
      this.queueSave()
      return {
        success: true,
        message: `成功打造 ${newEquip.name}，消耗 1 件神品装备与 ${EXCLUSIVE_EQUIP_CONFIG.innerPillCost} 个内丹碎片`,
        equipment: newEquip
      }
    },
    // 洗练装备
    reforgeEquipmentItem(equipment, targetStat = null) {
      let targetEquip = equipment
      let isEquipped = false
      if (!this.items.find(i => i.id === equipment.id)) {
        for (const slot of EQUIPMENT_SLOTS) {
          if (this.equippedArtifacts[slot]?.id === equipment.id) {
            targetEquip = this.equippedArtifacts[slot]
            isEquipped = true
            break
          }
        }
      }
      if (!targetEquip) {
        return { success: false, message: '装备不存在' }
      }
      const usedSafe = this.reforgeSafeCharges > 0
      const result = reforgeEquipment(targetEquip, this.refinementStones, false, usedSafe, targetStat, this.materials)
      if (!result.success) {
        return result
      }
      return result
    },
    // 确认洗练结果
    confirmReforge(equipment, newStats) {
      let targetEquip = equipment
      for (const slot of EQUIPMENT_SLOTS) {
        if (this.equippedArtifacts[slot]?.id === equipment.id) {
          targetEquip = this.equippedArtifacts[slot]
          break
        }
      }
      if (!targetEquip) {
        return { success: false, message: '装备不存在' }
      }
      targetEquip.stats = { ...newStats }
      delete targetEquip.enhanceAnchor
      this.refinementStones -= reforgeConfig.costPerAttempt
      const usedSafe = this.reforgeSafeCharges > 0
      if (usedSafe) {
        this.reforgeSafeCharges = Math.max(0, this.reforgeSafeCharges - 1)
      }
      this.queueSave()
      return { success: true, message: '大洗练成功' }
    },
    reforgeEquipmentPreview(equipment, mode = 'all', targetStat = null) {
      let targetEquip = equipment
      if (!this.items.find(i => i.id === equipment.id)) {
        for (const slot of EQUIPMENT_SLOTS) {
          if (this.equippedArtifacts[slot]?.id === equipment.id) {
            targetEquip = this.equippedArtifacts[slot]
            break
          }
        }
      }
      if (!targetEquip) {
        return { success: false, message: '装备不存在' }
      }
      if (this.refinementStones < reforgeConfig.costPerAttempt) {
        return { success: false, message: '高级洗炼石不足' }
      }
      if (mode === 'single' && !targetStat) {
        return { success: false, message: '请选择要洗练的词条' }
      }
      // 按装备品级预检 BOSS 素材（凡品对应青萝林狼王素材）
      const rarity = targetEquip.rarity || 'common'
      const bossDef = getReforgeBossMaterial(rarity)
      if (bossDef) {
        const have = this.materials.filter(m => m.kind === 'boss_material' && m.id === bossDef.id).length
        if (have < 1) {
          return { success: false, message: `BOSS素材【${bossDef.name}】不足` }
        }
      }
      const usedSafe = this.reforgeSafeCharges > 0
      // 点击洗练立即扣费
      this.refinementStones -= reforgeConfig.costPerAttempt
      if (usedSafe) {
        this.reforgeSafeCharges = Math.max(0, this.reforgeSafeCharges - 1)
      }
      // 同步扣除 BOSS 素材 1 个
      if (bossDef) {
        for (let i = this.materials.length - 1; i >= 0; i--) {
          if (this.materials[i].kind === 'boss_material' && this.materials[i].id === bossDef.id) {
            this.materials.splice(i, 1)
            break
          }
        }
      }
      const result = reforgeEquipment(targetEquip, this.refinementStones, false, usedSafe, targetStat, this.materials)
      if (!result.success) {
        return result
      }
      return {
        success: true,
        newStats: result.newStats,
        wasSafe: usedSafe,
        oldStats: result.oldStats
      }
    },
    reforgeEquipmentConfirm(equipment, newStats) {
      let targetEquip = equipment
      if (!this.items.find(i => i.id === equipment.id)) {
        for (const slot of EQUIPMENT_SLOTS) {
          if (this.equippedArtifacts[slot]?.id === equipment.id) {
            targetEquip = this.equippedArtifacts[slot]
            break
          }
        }
      }
      if (!targetEquip) {
        return { success: false, message: '装备不存在' }
      }
      if (this.refinementStones < reforgeConfig.costPerAttempt) {
        return { success: false, message: '高级洗炼石不足' }
      }
      targetEquip.stats = { ...newStats }
      delete targetEquip.enhanceAnchor
      this.queueSave()
      return { success: true, message: '大洗练成功' }
    },
    // 批量出售装备（按当前筛选，统一折算为灵石）
    // 装备分类 → 多 slot 映射（支持 artifact/armor/accessory 分类概念）
    // 通胀治理：折价率随当月累计出售量阶梯下降
    async batchSellEquipments(quality = null, equipmentType = null) {
      const CATEGORY_SLOTS = {
        artifact: ['artifact'],
        armor: ['head', 'body', 'legs', 'feet', 'shoulder', 'hands', 'wrist', 'belt'],
        accessory: ['necklace', 'ring1', 'ring2']
      }
      const allowedSlots = equipmentType && CATEGORY_SLOTS[equipmentType] ? CATEGORY_SLOTS[equipmentType] : null
      const toSell = this.items.filter(item => {
        if (!isEquipmentItem(item)) return false
        if (allowedSlots) {
          if (!allowedSlots.includes(item.slot)) return false
        } else if (equipmentType && equipmentType !== 'all' && item.slot !== equipmentType) {
          return false
        }
        if (quality && item.quality !== quality) return false
        return true
      })
      if (toSell.length === 0) {
        return { success: false, message: '没有可出售的装备' }
      }
      // 跨月重置计数器
      const monthKey = getCurrentMonthKey()
      if (this.sellTracker.monthKey !== monthKey) {
        this.sellTracker = { monthKey, soldCount: 0, lastResetTs: Date.now() }
      }
      // 按累计计数逐件应用阶梯折价
      let total = 0
      let cursor = this.sellTracker.soldCount
      toSell.forEach(eq => {
        cursor += 1
        const rate = getSellDiscountRate(cursor)
        total += Math.max(1, Math.round((calculateEquipmentScore(eq) || 0) * rate))
      })
      this.spiritStones += total
      this.sellTracker.soldCount += toSell.length
      const ids = new Set(toSell.map(e => e.id))
      this.items = this.items.filter(i => !ids.has(i.id))
      this.queueSave()
      return {
        success: true,
        message: `成功出售 ${toSell.length} 件装备，获得 ${total} 灵石`
      }
    },
    // 按 ID 列表批量出售装备（多选模式专用）
    // 通胀治理：折价率随当月累计出售量阶梯下降
    async sellEquipmentsByIds(ids) {
      if (!Array.isArray(ids) || ids.length === 0) {
        return { success: false, message: '没有可出售的装备' }
      }
      const idSet = new Set(ids)
      const toSell = this.items.filter(item => idSet.has(item.id) && isEquipmentItem(item))
      if (toSell.length === 0) {
        return { success: false, message: '没有可出售的装备' }
      }
      // 跨月重置计数器
      const monthKey = getCurrentMonthKey()
      if (this.sellTracker.monthKey !== monthKey) {
        this.sellTracker = { monthKey, soldCount: 0, lastResetTs: Date.now() }
      }
      let total = 0
      let cursor = this.sellTracker.soldCount
      toSell.forEach(eq => {
        cursor += 1
        const rate = getSellDiscountRate(cursor)
        total += Math.max(1, Math.round((calculateEquipmentScore(eq) || 0) * rate))
      })
      this.spiritStones += total
      this.sellTracker.soldCount += toSell.length
      const soldIds = new Set(toSell.map(e => e.id))
      this.items = this.items.filter(i => !soldIds.has(i.id))
      this.queueSave()
      return {
        success: true,
        message: `成功出售 ${toSell.length} 件装备，获得 ${total} 灵石`
      }
    },
    // 使用灵宠（出战/召回）
    usePet(pet) {
      // 如果当前没有出战灵宠，直接出战新灵宠
      if (!this.activePet) {
        return this.deployPet(pet)
      }
      // 如果点击的是当前出战灵宠，则召回
      if (this.activePet.id === pet.id) {
        return this.recallPet()
      }
      // 如果点击的是其他灵宠，先召回当前灵宠，再出战新灵宠
      this.recallPet()
      return this.deployPet(pet)
    },
    // 幻灵结晶兑换（1000灵石 = 1幻灵结晶，比升星碎片更贵，保持稀缺）
    exchangeCrystals(amount) {
      const cost = amount * 1000
      if (this.spiritStones < cost) {
        return { success: false, message: `灵石不足，需要 ${cost} 灵石` }
      }
      this.spiritStones -= cost
      this.phantomCrystals += amount
      this.queueSave()
      return { success: true, message: `成功兑换 ${amount} 幻灵结晶` }
    },
    // 妖兽核兑换幻灵结晶（1 妖兽核 = 5 幻灵结晶）
    exchangeBeastCoreForCrystals(amount) {
      if (!amount || amount <= 0) {
        return { success: false, message: '兑换数量必须大于 0' }
      }
      if (!Array.isArray(this.materials)) this.materials = []
      const beastCoreIndices = []
      for (let i = 0; i < this.materials.length; i++) {
        if (this.materials[i].kind === 'core' && this.materials[i].id === 'beast_core') {
          beastCoreIndices.push(i)
        }
      }
      if (beastCoreIndices.length < amount) {
        return { success: false, message: `妖兽核不足，需要 ${amount} 个，当前 ${beastCoreIndices.length} 个` }
      }
      // 从后往前删，避免索引错位
      for (let i = 0; i < amount; i++) {
        this.materials.splice(beastCoreIndices[beastCoreIndices.length - 1 - i], 1)
      }
      const crystals = amount * 5
      this.phantomCrystals += crystals
      this.queueSave()
      return { success: true, message: `成功使用 ${amount} 个妖兽核兑换 ${crystals} 幻灵结晶` }
    },
    // ===== 通胀治理：商店系统 =====
    // 获取玩家当前境界阶段（用于消耗品定价缩放）
    getShopPhaseMultiplier() {
      const phase = getPhaseByLevel(this.level || 1)
      return PHASE_PRICE_MULT[phase.name] || 1
    },
    // 获取当前可购买的消耗品列表（含动态价格）
    // ===== 求材：定向 BOSS 素材兑换（补缺枢纽核心服务） =====
    // 进度门控 + 溢价定价 + 数量软限，详见 shopConfig.js
    _ensureSeekDayState() {
      const today = Math.floor(Date.now() / 86400000)
      if (!this.shopState) this.shopState = {}
      if (!this.shopState.seek || this.shopState.seek.day !== today) {
        this.shopState.seek = { purchases: {}, day: today }
      }
      return this.shopState.seek
    },
    // 下一次突破（level%9==0）所需 BOSS 素材 id（需求指示用）
    _seekNextBreakthroughMaterialId() {
      const lv = this.level || 1
      const nextMul = Math.ceil((lv + 1) / 9) * 9
      const m = getBossMaterialForLevel(nextMul)
      return m ? m.id : null
    },
    // 求材目录：仅含已解锁秘境的 BOSS 素材，含价格/持有/需求/剩余配额
    getSeekCatalog() {
      const phase = getPhaseByLevel(this.level || 1)
      const phaseName = phase.name
      const seek = this._ensureSeekDayState()
      const purchases = seek.purchases || {}
      const globalUsed = Object.values(purchases).reduce((a, b) => a + b, 0)
      const nextBtMat = this._seekNextBreakthroughMaterialId()
      const catalog = []
      for (const [zone, mats] of Object.entries(BOSS_MATERIALS)) {
        if ((this.level || 1) < (ZONE_UNLOCK_LEVEL[zone] || Infinity)) continue // 进度门控
        for (const m of mats) {
          const owned = (this.materials || []).filter(x => x.kind === 'boss_material' && x.id === m.id).length
          const bought = purchases[m.id] || 0
          const remaining = Math.max(0, SEEK_CONFIG.perMaterialDailyCap - bought)
          const price = getSeekMaterialPrice(m.id, phaseName)
          catalog.push({
            id: m.id,
            name: m.name,
            description: m.description,
            zone,
            owned,
            price,
            remaining,
            neededForBreakthrough: m.id === nextBtMat,
            canBuy: remaining > 0 && globalUsed < SEEK_CONFIG.globalDailyCap && this.spiritStones >= price
          })
        }
      }
      return { items: catalog, globalUsed, globalCap: SEEK_CONFIG.globalDailyCap }
    },
    // 兑换指定 BOSS 素材（扣灵石 + 入背包 + 记配额）
    buySeekMaterial(materialId) {
      const cat = this.getSeekCatalog()
      const item = cat.items.find(i => i.id === materialId)
      if (!item) return { success: false, message: '该素材尚未解锁或不存在' }
      if (item.remaining <= 0) return { success: false, message: '今日该素材兑换已达上限' }
      if (cat.globalUsed >= cat.globalCap) return { success: false, message: '今日求材兑换总次数已用尽' }
      if (this.spiritStones < item.price) return { success: false, message: `灵石不足，需要 ${item.price}` }
      this.spiritStones -= item.price
      this.gainMaterial({ id: materialId, name: item.name, kind: 'boss_material', quality: 'mythic' })
      const seek = this._ensureSeekDayState()
      seek.purchases[materialId] = (seek.purchases[materialId] || 0) + 1
      this.queueSave()
      return { success: true, message: `成功兑换 ${item.name}，消耗 ${item.price} 灵石` }
    },


    // ===== 点化·兑币：定向工艺货币兑换（补缺枢纽） =====
    _ensureShopDailyState(key) {
      const today = Math.floor(Date.now() / 86400000)
      if (!this.shopState) this.shopState = {}
      if (!this.shopState[key] || this.shopState[key].day !== today) {
        this.shopState[key] = { purchases: {}, day: today }
      }
      return this.shopState[key]
    },
    getCraftCatalog() {
      const phase = getPhaseByLevel(this.level || 1).name
      const zp = CRAFT_ZONE_PROGRESS(this.level || 1)
      const st = this._ensureShopDailyState('craft')
      const used = Object.values(st.purchases).reduce((a, b) => a + b, 0)
      const items = Object.values(craftCurrencies)
        .filter(cu => (cu.dropZoneMin || 0) <= zp)
        .map(cu => {
          const bought = st.purchases[cu.id] || 0
          const remaining = Math.max(0, CRAFT_EXCHANGE_CONFIG.perCurrencyDailyCap - bought)
          const price = getCraftCurrencyPrice(cu.id, phase)
          return {
            id: cu.id, name: cu.name, desc: cu.desc, rarity: cu.rarity, bossOnly: !!cu.bossOnly,
            owned: (this.craftCurrencies && this.craftCurrencies[cu.id]) || 0,
            price, remaining,
            canBuy: remaining > 0 && used < CRAFT_EXCHANGE_CONFIG.globalDailyCap && this.spiritStones >= price
          }
        })
      return { items, globalUsed: used, globalCap: CRAFT_EXCHANGE_CONFIG.globalDailyCap }
    },
    buyCraftCurrency(currencyId) {
      const cat = this.getCraftCatalog()
      const item = cat.items.find(i => i.id === currencyId)
      if (!item) return { success: false, message: '该货币尚未解锁或不存在' }
      if (item.remaining <= 0) return { success: false, message: '今日该货币兑换已达上限' }
      if (cat.globalUsed >= cat.globalCap) return { success: false, message: '今日兑币总次数已用尽' }
      if (this.spiritStones < item.price) return { success: false, message: `灵石不足，需要 ${item.price}` }
      this.spiritStones -= item.price
      this.gainCraftCurrency(currencyId, 1)
      const st = this._ensureShopDailyState('craft')
      st.purchases[currencyId] = (st.purchases[currencyId] || 0) + 1
      this.queueSave()
      return { success: true, message: `成功兑换 ${item.name}，消耗 ${item.price} 灵石` }
    },
    getRuneCatalog() {
      const phase = getPhaseByLevel(this.level || 1).name
      const zp = CRAFT_ZONE_PROGRESS(this.level || 1)
      const st = this._ensureShopDailyState('rune')
      const used = Object.values(st.purchases).reduce((a, b) => a + b, 0)
      const items = runes.map(r => {
        const unlocked = r.rarity !== 'epic' || zp >= RUNE_EXCHANGE_CONFIG.epicUnlockZone
        const bought = st.purchases[r.id] || 0
        const remaining = unlocked ? Math.max(0, RUNE_EXCHANGE_CONFIG.perRuneDailyCap - bought) : 0
        const price = getRunePrice(r.id, phase)
        return {
          id: r.id, name: r.name, element: r.element, stat: r.stat,
          value: r.value, valueType: r.valueType, rarity: r.rarity,
          owned: (this.runes || []).filter(x => x.id === r.id).length,
          price, remaining, unlocked,
          canBuy: unlocked && remaining > 0 && used < RUNE_EXCHANGE_CONFIG.globalDailyCap && this.spiritStones >= price
        }
      })
      return { items, globalUsed: used, globalCap: RUNE_EXCHANGE_CONFIG.globalDailyCap }
    },
    buyRune(runeId) {
      const cat = this.getRuneCatalog()
      const item = cat.items.find(i => i.id === runeId)
      if (!item) return { success: false, message: '该灵纹不存在' }
      if (!item.unlocked) return { success: false, message: '该灵纹尚未解锁（需更高秘境进度）' }
      if (item.remaining <= 0) return { success: false, message: '今日该灵纹兑换已达上限' }
      if (cat.globalUsed >= cat.globalCap) return { success: false, message: '今日兑纹总次数已用尽' }
      if (this.spiritStones < item.price) return { success: false, message: `灵石不足，需要 ${item.price}` }
      this.spiritStones -= item.price
      const def = runes.find(r => r.id === runeId)
      this.gainRune({ ...def, uid: `shop_${Date.now()}_${Math.floor(Math.random() * 1e6)}` })
      const st = this._ensureShopDailyState('rune')
      st.purchases[runeId] = (st.purchases[runeId] || 0) + 1
      this.queueSave()
      return { success: true, message: `成功兑换灵纹·${item.name}，消耗 ${item.price} 灵石` }
    },


    // ===== 觅宝/悬赏·兑券（P2-A）：挑战券 → 定向稀缺资源 =====
    _ensureBountyDayState() {
      const today = Math.floor(Date.now() / 86400000)
      if (!this.shopState) this.shopState = {}
      if (!this.shopState.bounty || this.shopState.bounty.day !== today) {
        this.shopState.bounty = { day: today, rerollCount: 0, slots: rollBountyBoard(this.level || 1) }
      }
      return this.shopState.bounty
    },
    getBountyCatalog() {
      const b = this._ensureBountyDayState()
      const owned = {}
      for (const m of (this.materials || [])) {
        if (m.kind === 'boss_ticket') owned[m.id] = (owned[m.id] || 0) + 1
      }
      const items = (b.slots || []).map(s => ({
        ...s,
        ticketOwned: owned[s.ticketId] || 0,
        canClaim: !s.claimed && (owned[s.ticketId] || 0) >= s.ticketCost
      }))
      return {
        items,
        rerollCount: b.rerollCount,
        rerollMax: BOUNTY_CONFIG.rerollMaxPerDay,
        rerollCost: getBountyRerollCost(b.rerollCount)
      }
    },
    buyBounty(uid) {
      const b = this._ensureBountyDayState()
      const slot = (b.slots || []).find(s => s.uid === uid)
      if (!slot) return { success: false, message: '悬赏不存在' }
      if (slot.claimed) return { success: false, message: '该悬赏已领取' }
      const owned = (this.materials || []).filter(m => m.kind === 'boss_ticket' && m.id === slot.ticketId).length
      if (owned < slot.ticketCost) return { success: false, message: `挑战券不足，需要 ${slot.ticketCost} 张（${slot.ticketName}）` }
      const res = this.consumeBossTicket(slot.ticketId, slot.ticketCost)
      if (!res.success) return res
      if (slot.grantKind === 'boss_material') this.gainMaterial({ id: slot.grantId, name: slot.grantName, kind: 'boss_material', quality: 'mythic' })
      else if (slot.grantKind === 'craft_currency') this.gainCraftCurrency(slot.grantId, 1)
      else {
        const def = runes.find(r => r.id === slot.grantId)
        if (def) this.gainRune({ ...def, uid: `shop_${Date.now()}_${Math.floor(Math.random() * 1e6)}` })
      }
      slot.claimed = true
      this.queueSave()
      return { success: true, message: `完成悬赏，获得 ${slot.grantName}` }
    },
    rerollBountyBoard() {
      const b = this._ensureBountyDayState()
      if (b.rerollCount >= BOUNTY_CONFIG.rerollMaxPerDay) return { success: false, message: '今日悬赏刷新次数已用尽' }
      const cost = getBountyRerollCost(b.rerollCount)
      if (this.spiritStones < cost) return { success: false, message: `灵石不足，刷新需要 ${cost}` }
      this.spiritStones -= cost
      b.rerollCount += 1
      b.slots = rollBountyBoard(this.level || 1)
      this.queueSave()
      return { success: true, message: '悬赏榜已刷新' }
    },

    // ===== 易物（P2-B）：多余 ore ↔ 稀缺 boss_material =====
    _consumeMaterialKind(kind, id, count) {
      let need = count
      for (let i = (this.materials || []).length - 1; i >= 0 && need > 0; i--) {
        if (this.materials[i].kind === kind && this.materials[i].id === id) {
          this.materials.splice(i, 1)
          need--
        }
      }
      return need === 0
    },
    getBarterCatalog() {
      const phase = getPhaseByLevel(this.level || 1).name
      const st = this._ensureShopDailyState('barter')
      const used = Object.values(st.purchases).reduce((a, b) => a + b, 0)
      const oreOwned = (this.materials || []).filter(m => m.kind === 'ore' && m.id === BARTER_CONFIG.oreId).length
      const items = getBarterTargets(this.level || 1).map(t => {
        const bought = st.purchases[t.id] || 0
        const remaining = Math.max(0, BARTER_CONFIG.perTargetDailyCap - bought)
        const stonePremium = Math.round(getSeekMaterialPrice(t.id, phase) * BARTER_CONFIG.stonePremiumMult)
        return {
          ...t, oreId: BARTER_CONFIG.oreId, oreOwned, stonePremium, remaining,
          canBuy: remaining > 0 && used < BARTER_CONFIG.globalDailyCap && oreOwned >= t.oreCost && this.spiritStones >= stonePremium
        }
      })
      return { items, globalUsed: used, globalCap: BARTER_CONFIG.globalDailyCap, oreId: BARTER_CONFIG.oreId }
    },
    buyBarter(targetId) {
      const cat = this.getBarterCatalog()
      const item = cat.items.find(i => i.id === targetId)
      if (!item) return { success: false, message: '该易物目标不存在或未解锁' }
      if (item.remaining <= 0) return { success: false, message: '今日该目标易物已达上限' }
      if (cat.globalUsed >= cat.globalCap) return { success: false, message: '今日易物总次数已用尽' }
      if (item.oreOwned < item.oreCost) return { success: false, message: `矿料不足，需要 ${item.oreCost} 个 ${item.oreId}` }
      if (this.spiritStones < item.stonePremium) return { success: false, message: `灵石不足，需要 ${item.stonePremium}` }
      if (!this._consumeMaterialKind('ore', BARTER_CONFIG.oreId, item.oreCost)) return { success: false, message: '矿料扣除失败' }
      this.spiritStones -= item.stonePremium
      this.gainMaterial({ id: targetId, name: item.name, kind: 'boss_material', quality: 'mythic' })
      const st = this._ensureShopDailyState('barter')
      st.purchases[targetId] = (st.purchases[targetId] || 0) + 1
      this.queueSave()
      return { success: true, message: `易物成功：以 ${item.oreCost} ${item.oreId} + ${item.stonePremium} 灵石 换得 ${item.name}` }
    },

    // ===== 黑市系统 =====
    // 获取当前黑市商品列表（自动检测是否需要刷新）
    getBlackMarketItems() {
      const now = Date.now()
      // 修复 TypeError: Cannot read properties of undefined (reading 'length')：
      // shopState 存在但缺 blackMarketItems 字段时，原代码 state = this.shopState（真实对象）
      // 后直接读 state.blackMarketItems.length 报错。现确保 fallback 对象数组字段完整。
      const state = (this.shopState && typeof this.shopState === 'object')
        ? this.shopState
        : { blackMarketItems: [], blackMarketRefreshAt: 0, manualRefreshCount: 0, manualRefreshResetDay: 0 }
      if (!Array.isArray(state.blackMarketItems)) state.blackMarketItems = []
      if (typeof state.blackMarketRefreshAt !== 'number') state.blackMarketRefreshAt = 0
      if (typeof state.manualRefreshCount !== 'number') state.manualRefreshCount = 0
      if (typeof state.manualRefreshResetDay !== 'number') state.manualRefreshResetDay = 0
      // 每日重置手动刷新计数
      const today = Math.floor(now / (24 * 3600 * 1000))
      if (state.manualRefreshResetDay !== today) {
        state.manualRefreshCount = 0
        state.manualRefreshResetDay = today
      }
      // 自动刷新（超过间隔）
      if (now - state.blackMarketRefreshAt >= BLACK_MARKET_CONFIG.autoRefreshInterval || state.blackMarketItems.length === 0) {
        state.blackMarketItems = rollBlackMarketItems()
        state.blackMarketRefreshAt = now
      }
      this.shopState = state
      return state.blackMarketItems
    },
    // 手动刷新黑市（消耗灵石，价格递增）
    refreshBlackMarket() {
      const now = Date.now()
      const state = (this.shopState && typeof this.shopState === 'object')
        ? this.shopState
        : { blackMarketItems: [], blackMarketRefreshAt: 0, manualRefreshCount: 0, manualRefreshResetDay: 0 }
      if (!Array.isArray(state.blackMarketItems)) state.blackMarketItems = []
      if (typeof state.manualRefreshCount !== 'number') state.manualRefreshCount = 0
      if (typeof state.manualRefreshResetDay !== 'number') state.manualRefreshResetDay = 0
      const today = Math.floor(now / (24 * 3600 * 1000))
      if (state.manualRefreshResetDay !== today) {
        state.manualRefreshCount = 0
        state.manualRefreshResetDay = today
      }
      if (state.manualRefreshCount >= BLACK_MARKET_CONFIG.manualRefreshMaxPerDay) {
        return { success: false, message: `今日手动刷新次数已用尽（上限 ${BLACK_MARKET_CONFIG.manualRefreshMaxPerDay} 次）` }
      }
      const cost = getManualRefreshCost(state.manualRefreshCount)
      if (this.spiritStones < cost) {
        return { success: false, message: `灵石不足，刷新需要 ${cost} 灵石` }
      }
      this.spiritStones -= cost
      state.blackMarketItems = rollBlackMarketItems()
      state.blackMarketRefreshAt = now
      state.manualRefreshCount += 1
      this.shopState = state
      this.queueSave()
      return { success: true, message: `黑市已刷新，消耗 ${cost} 灵石` }
    },
    // 购买黑市商品
    buyBlackMarketItem(uid) {
      const items = this.getBlackMarketItems()
      const idx = items.findIndex(i => i.uid === uid)
      if (idx < 0) return { success: false, message: '商品不存在或已下架' }
      const item = items[idx]
      if (item.sold) return { success: false, message: '该商品已售罄' }
      if (this.spiritStones < item.price) {
        return { success: false, message: `灵石不足，需要 ${item.price} 灵石` }
      }
      // 发放奖励
      if (item.grant) {
        const g = item.grant
        if (g.kind === 'craftCurrency') {
          if (!this.craftCurrencies) this.craftCurrencies = {}
          this.craftCurrencies[g.id] = (this.craftCurrencies[g.id] || 0) + g.amount
        } else if (g.kind === 'material') {
          if (!Array.isArray(this.materials)) this.materials = []
          this.gainMaterial({ id: g.id, name: item.name.replace(/ ×\d+$/, ''), kind: 'boss_material', quality: 'mythic' })
          for (let i = 1; i < g.amount; i++) {
            this.gainMaterial({ id: g.id, name: item.name.replace(/ ×\d+$/, ''), kind: 'boss_material', quality: 'mythic' })
          }
        } else if (g.kind === 'resource') {
          if (g.id === 'petEssence') this.petEssence += g.amount
        }
      }
      // 外观/称号：记入 unlockedAppearances
      if (item.type === 'appearance' || item.type === 'title') {
        if (!Array.isArray(this.unlockedAppearances)) this.unlockedAppearances = []
        if (!this.unlockedAppearances.includes(item.id)) {
          this.unlockedAppearances.push(item.id)
        }
      }
      this.spiritStones -= item.price
      items[idx].sold = true
      this.shopState.blackMarketItems = items
      this.queueSave()
      return { success: true, message: `成功购买 ${item.name}，消耗 ${item.price} 灵石` }
    },
    // ===== 皮肤商店（灵石阁·皮肤阁） =====
    // 加载/获取当前皮肤商店商品（首次或跨日时自动刷新）
    async getSkinShopItems() {
      const now = Date.now()
      const today = Math.floor(now / (24 * 3600 * 1000))
      // 修复 TypeError: Cannot read properties of undefined (reading 'length')：
      // trimSaveState 会删除 items 字段（存档瘦身），重载后 skinShopState 存在但 items 缺失。
      // 此处与 getBlackMarketItems 一致做字段完整性校验，确保内部字段始终存在且类型正确。
      if (!this.skinShopState || typeof this.skinShopState !== 'object') {
        this.skinShopState = { items: [], refreshedAt: 0, refreshCount: 0, refreshResetDay: today }
      }
      if (!Array.isArray(this.skinShopState.items)) this.skinShopState.items = []
      if (typeof this.skinShopState.refreshedAt !== 'number') this.skinShopState.refreshedAt = 0
      if (typeof this.skinShopState.refreshCount !== 'number') this.skinShopState.refreshCount = 0
      if (typeof this.skinShopState.refreshResetDay !== 'number') this.skinShopState.refreshResetDay = today
      if (this.skinShopState.refreshResetDay !== today) {
        this.skinShopState.refreshCount = 0
        this.skinShopState.refreshResetDay = today
      }
      // 首次加载或上次刷新距今超过 24 小时 → 自动刷新
      if (this.skinShopState.items.length === 0 || now - this.skinShopState.refreshedAt >= 24 * 3600 * 1000) {
        await this.refreshSkinShop({ autoRefresh: true })
      }
      // 运行时过滤：即使缓存中仍含被屏蔽角色（excludedCharacters 配置变更后未刷新），
      // 也立即从返回结果中剔除，确保屏蔽落实到位
      const excluded = new Set(SKIN_SHOP_CONFIG.excludedCharacters || [])
      return (this.skinShopState.items || []).filter(i => !excluded.has(i.characterId))
    },
    // 手动刷新皮肤商店（消耗灵石）。autoRefresh=true 时为系统自动刷新，不扣费
    async refreshSkinShop({ autoRefresh = false } = {}) {
      const now = Date.now()
      // 同步校验 skinShopState 字段完整性（与 getSkinShopItems 一致，防止 trimSaveState 后字段缺失）
      if (!this.skinShopState || typeof this.skinShopState !== 'object') {
        this.skinShopState = { items: [], refreshedAt: 0, refreshCount: 0, refreshResetDay: 0 }
      }
      if (!Array.isArray(this.skinShopState.items)) this.skinShopState.items = []
      if (typeof this.skinShopState.refreshCount !== 'number') this.skinShopState.refreshCount = 0
      if (typeof this.skinShopState.refreshResetDay !== 'number') this.skinShopState.refreshResetDay = 0
      let cost = 0
      if (!autoRefresh) {
        cost = getSkinShopRefreshCost()
        if (this.spiritStones < cost) {
          return { success: false, message: `灵石不足，刷新需要 ${cost} 灵石` }
        }
      }
      const items = await rollSkinShopItems({
        unlockedShopSkins: this.unlockedShopSkins || {},
        // 仅出售玩家已招募角色的皮肤，避免摆出未解锁角色
        ownedCharacterIds: (this.sectMembers || []).map(m => m.templateId).filter(Boolean)
      })
      this.skinShopState.items = items
      this.skinShopState.refreshedAt = now
      if (!autoRefresh) {
        this.skinShopState.refreshCount += 1
        this.spiritStones -= cost
      }
      this.queueSave()
      return { success: true, message: autoRefresh ? '皮肤阁已自动刷新' : `皮肤阁已刷新，消耗 ${cost} 灵石` }
    },
    // 购买皮肤商品：解锁该角色的指定皮肤索引
    async buySkinShopItem(uid) {
      if (!this.skinShopState || !Array.isArray(this.skinShopState.items)) {
        return { success: false, message: '皮肤阁尚未加载' }
      }
      const idx = this.skinShopState.items.findIndex(i => i.uid === uid)
      if (idx < 0) return { success: false, message: '商品不存在或已下架' }
      const item = this.skinShopState.items[idx]
      if (item.sold) return { success: false, message: '该商品已售罄' }
      if (this.spiritStones < item.price) {
        return { success: false, message: `灵石不足，需要 ${item.price} 灵石` }
      }
      // 写入已购皮肤记录
      if (!this.unlockedShopSkins) this.unlockedShopSkins = {}
      if (!Array.isArray(this.unlockedShopSkins[item.characterId])) {
        this.unlockedShopSkins[item.characterId] = []
      }
      if (this.unlockedShopSkins[item.characterId].includes(item.skinIndex)) {
        return { success: false, message: '该皮肤已解锁，无需重复购买' }
      }
      this.unlockedShopSkins[item.characterId].push(item.skinIndex)
      this.spiritStones -= item.price
      this.skinShopState.items[idx].sold = true
      this.queueSave()
      return {
        success: true,
        message: `成功解锁 ${item.characterName} 的皮肤 ${item.skinIndex}，消耗 ${item.price} 灵石`
      }
    },
    // ===== BOSS 挑战券商店 =====
    // 获取当前 BOSS 挑战券商品（首次访问或距上次刷新超 24h 自动刷新）
    getBossTicketShopItems() {
      const now = Date.now()
      // 修复 TypeError: Cannot read properties of undefined (reading 'length')：
      // trimSaveState 会删除 items 字段（存档瘦身），重载后 bossTicketShopState 存在但 items 缺失。
      // 此处与 getBlackMarketItems/getSkinShopItems 一致做字段完整性校验。
      if (!this.bossTicketShopState || typeof this.bossTicketShopState !== 'object') {
        this.bossTicketShopState = { items: [], refreshedAt: 0 }
      }
      if (!Array.isArray(this.bossTicketShopState.items)) this.bossTicketShopState.items = []
      if (typeof this.bossTicketShopState.refreshedAt !== 'number') this.bossTicketShopState.refreshedAt = 0
      if (this.bossTicketShopState.items.length === 0 || now - this.bossTicketShopState.refreshedAt >= 24 * 3600 * 1000) {
        this.bossTicketShopState.items = rollBossTicketShopItems()
        this.bossTicketShopState.refreshedAt = now
        this.queueSave()
      }
      return this.bossTicketShopState.items
    },
    // 手动刷新 BOSS 挑战券商店（消耗 10 万灵石）
    refreshBossTicketShop() {
      // 同步校验 bossTicketShopState 字段完整性（防止 trimSaveState 后字段缺失导致崩溃）
      if (!this.bossTicketShopState || typeof this.bossTicketShopState !== 'object') {
        this.bossTicketShopState = { items: [], refreshedAt: 0 }
      }
      if (!Array.isArray(this.bossTicketShopState.items)) this.bossTicketShopState.items = []
      const cost = BOSS_TICKET_SHOP_CONFIG.refreshCost
      if (this.spiritStones < cost) {
        return { success: false, message: `灵石不足，刷新需要 ${cost} 灵石` }
      }
      this.spiritStones -= cost
      this.bossTicketShopState.items = rollBossTicketShopItems()
      this.bossTicketShopState.refreshedAt = Date.now()
      this.queueSave()
      return { success: true, message: `挑战券商店已刷新，消耗 ${cost} 灵石` }
    },
    // 购买 BOSS 挑战券（按 uid 定位商品，按 count 购买指定数量）
    buyBossTicket(uid, count = 1) {
      if (!this.bossTicketShopState || !Array.isArray(this.bossTicketShopState.items)) {
        return { success: false, message: '商店未初始化' }
      }
      const idx = this.bossTicketShopState.items.findIndex(i => i.uid === uid)
      if (idx < 0) return { success: false, message: '商品不存在或已下架' }
      const item = this.bossTicketShopState.items[idx]
      const remaining = item.maxPurchase - (item.soldCount || 0)
      if (remaining <= 0) return { success: false, message: '该券已达本次购买上限' }
      const buyCount = Math.min(count, remaining)
      const totalCost = item.price * buyCount
      if (this.spiritStones < totalCost) {
        return { success: false, message: `灵石不足，需要 ${totalCost} 灵石` }
      }
      // 发放挑战券到素材库存
      for (let i = 0; i < buyCount; i++) {
        this.gainMaterial({ kind: 'boss_ticket', id: item.ticketId })
      }
      this.spiritStones -= totalCost
      this.bossTicketShopState.items[idx].soldCount = (item.soldCount || 0) + buyCount
      this.queueSave()
      return {
        success: true,
        message: `购买 ${item.name} ×${buyCount}，消耗 ${totalCost} 灵石`
      }
    },
    // 消耗 BOSS 挑战券（按 id 删除指定数量，从后往前删避免索引错位）
    consumeBossTicket(ticketId, count) {
      if (!ticketId || !count || count <= 0) {
        return { success: false, message: '消耗参数无效' }
      }
      if (!Array.isArray(this.materials)) this.materials = []
      const ticketIndices = []
      for (let i = 0; i < this.materials.length; i++) {
        if (this.materials[i].kind === 'boss_ticket' && this.materials[i].id === ticketId) {
          ticketIndices.push(i)
        }
      }
      if (ticketIndices.length < count) {
        return { success: false, message: `挑战券不足，需要 ${count} 张，当前 ${ticketIndices.length} 张` }
      }
      for (let i = 0; i < count; i++) {
        this.materials.splice(ticketIndices[ticketIndices.length - 1 - i], 1)
      }
      this.queueSave()
      return { success: true, message: `消耗 ${count} 张挑战券` }
    },
    // 统计某种素材的数量（按 kind+id）
    countMaterial(kind, id) {
      if (!Array.isArray(this.materials)) return 0
      return this.materials.filter(m => m.kind === kind && m.id === id).length
    },
    // ===== 人物挑战券兑换（商店·灵石阁）=====
    // 按星级定价：3星 5万/张、4星 10万/张、5星 20万/张
    // 返回所有 50 个人物的兑换目录，供商店下拉菜单使用
    getCharacterTicketCatalog() {
      const catalog = this.heroRosterVersion ? heroBosses : characterList
      return catalog.map(c => {
        const ticketDef = c.ticket || CHARACTER_BOSS_TICKETS[c.id]
        const price = c.star === 5 ? 200000 : (c.star === 4 ? 100000 : 50000)
        const owned = ticketDef ? this.countMaterial('boss_ticket', ticketDef.id) : 0
        return {
          characterId: c.id,
          characterName: c.name,
          star: c.star,
          school: c.school,
          ticketId: ticketDef ? ticketDef.id : null,
          ticketName: ticketDef ? ticketDef.name : `${c.name}的挑战券`,
          price,
          owned,
          canBuy: this.spiritStones >= price && !!ticketDef
        }
      })
    },
    // 兑换指定人物挑战券（购买 1 张）
    buyCharacterTicket(characterId) {
      const char = this.heroRosterVersion ? getHeroBoss(characterId) : characterList.find(c => c.id === characterId)
      if (!char) return { success: false, message: '人物不存在' }
      const ticketDef = char.ticket || CHARACTER_BOSS_TICKETS[characterId]
      if (!ticketDef) return { success: false, message: '该角色未配置挑战券' }
      const price = char.star === 5 ? 200000 : (char.star === 4 ? 100000 : 50000)
      if (this.spiritStones < price) {
        return { success: false, message: `灵石不足，需要 ${price} 灵石` }
      }
      this.spiritStones -= price
      this.gainMaterial({
        id: ticketDef.id,
        name: ticketDef.name,
        kind: 'boss_ticket',
        quality: 'rare',
        description: ticketDef.description
      })
      this.queueSave()
      return { success: true, message: `成功兑换 ${ticketDef.name}，消耗 ${price} 灵石` }
    },
    // ===== 内丹碎片 → 幻灵结晶兑换（抽卡页）=====
    // 1 内丹碎片 = 50 幻灵结晶；支持多选批量兑换
    // 返回所有 50 个内丹碎片的兑换目录
    getInnerPillExchangeCatalog() {
      if (!Array.isArray(this.materials)) this.materials = []
      return characterInnerPillList.map(p => {
        const char = characterList.find(c => c.id === 'char_' + p.id.replace(/^inner_pill_char_/, ''))
        // 内丹碎片在 materials 中以 kind='special' 存储，按 id 统计持有量
        const owned = this.materials.filter(m => m.id === p.id).length
        return {
          pillId: p.id,
          pillName: p.name,
          quality: p.quality,
          star: char ? char.star : 3,
          characterName: char ? char.name : p.name.replace(/的内丹碎片$/, ''),
          owned,
          yield: 50 // 1 碎片 → 50 结晶
        }
      })
    },
    // 批量兑换内丹碎片 → 幻灵结晶（传入 pillId 数组，每个碎片换 50 结晶）
    exchangeInnerPillsForCrystals(pillIds) {
      if (!Array.isArray(pillIds) || pillIds.length === 0) {
        return { success: false, message: '请选择要兑换的内丹碎片' }
      }
      if (!Array.isArray(this.materials)) this.materials = []
      // 统计每种碎片的持有量并校验
      const plan = [] // [{ pillId, count, name }]
      for (const pid of pillIds) {
        if (typeof pid !== 'string') continue
        const def = characterInnerPillList.find(p => p.id === pid)
        if (!def) continue
        // 统计持有：内丹碎片在 materials 中以 kind 为 'special' 存储（grantCharacterBossDrops 未设置 kind）
        // 为兼容历史数据，按 id 统计（不限定 kind）
        const owned = this.materials.filter(m => m.id === pid).length
        if (owned <= 0) continue
        plan.push({ pillId: pid, count: owned, name: def.name })
      }
      if (plan.length === 0) {
        return { success: false, message: '所选内丹碎片均不足，无法兑换' }
      }
      // 扣除素材（从后往前删，避免索引错位）
      let totalCrystals = 0
      let totalFragments = 0
      const removedNames = []
      for (const item of plan) {
        let need = item.count
        for (let i = this.materials.length - 1; i >= 0 && need > 0; i--) {
          if (this.materials[i].id === item.pillId) {
            this.materials.splice(i, 1)
            need--
          }
        }
        totalCrystals += item.count * 50
        totalFragments += item.count
        removedNames.push(`${item.name}×${item.count}`)
      }
      this.phantomCrystals += totalCrystals
      this.queueSave()
      return {
        success: true,
        message: `成功使用 ${totalFragments} 个内丹碎片兑换 ${totalCrystals} 幻灵结晶（${removedNames.join('、')}）`
      }
    },
    // 召回灵宠
    recallPet() {
      if (!this.activePet) {
        return { success: false, message: '当前没有出战的灵宠' }
      }
      // 先解除出战，再从干净基线重算（移除灵宠加成）
      this.activePet = null
      this.resetPetBonuses()
      this.queueSave()
      return { success: true, message: '召回成功' }
    },
    // 出战灵宠
    deployPet(pet) {
      // 如果已有灵宠出战，先召回
      if (this.activePet) {
        this.recallPet()
      }
      // 出战新灵宠
      this.activePet = pet
      // 应用灵宠属性加成
      this.applyPetBonuses()
      this.queueSave()
      return { success: true, message: '出战成功' }
    },
    // 重置灵宠属性加成（统一走 recomputeAttributes，单一来源）
    resetPetBonuses() {
      this.recomputeAttributes()
    },
    // 应用灵宠属性加成（统一走 recomputeAttributes，单一来源）
    applyPetBonuses() {
      this.recomputeAttributes()
    },
    // 穿上装备
    // 重要：装备属性【不再写回】baseAttributes / combatAttributes 等“自然属性”。
    // 自然属性仅由“角色基础 + 出战灵宠缩放”构成；装备/套装效果统一由
    // getEffectiveStats 依据 equippedArtifacts 实时聚合（自然 + 装备固定/百分比词条 + 套装激活）。
    // 这样既能保证「基础/最终/加成」对照面板正确，又彻底杜绝装备/套装数值污染自然属性导致的重复叠加。
    equipArtifact(artifact, slot) {
      // 检查境界要求
      if (artifact.requiredRealm && this.level < artifact.requiredRealm) {
        return { success: false, message: '境界不足，无法装备此装备' }
      }
      // 先卸下当前装备
      if (this.equippedArtifacts[slot]) {
        this.unequipArtifact(slot)
      }
      // 从背包中移除装备
      const index = this.items.findIndex(item => item.id === artifact.id)
      if (index !== -1) {
        this.items.splice(index, 1)
      }
      // 穿上新装备（只登记到槽位，数值在 getEffectiveStats 中聚合）
      this.equippedArtifacts[slot] = artifact
      // 统一从干净基线重算（装备+套装+灵宠），避免逐项烘焙导致的叠加/漂移
      this.recomputeAttributes()
      this.queueSave()
      return { success: true, message: '装备成功' }
    },
    // 依据已装备物品，重新汇总“装备固定加成”镜像（attack/health/defense/speed 的平面值）。
    // 仅保留为兼容字段（个别旧逻辑/外部读取），最终属性一律以 getEffectiveStats 为准。
    recomputeArtifactBonuses() {
      const flatKeys = ['attack', 'health', 'defense', 'speed']
      const bonus = {}
      flatKeys.forEach(k => { bonus[k] = 0 })
      Object.values(this.equippedArtifacts || {}).forEach(eq => {
        if (!eq) return
        if (eq.stats) {
          Object.entries(eq.stats).forEach(([st, v]) => {
            if (st in bonus) bonus[st] += Number(v) || 0
          })
        }
        if (eq.affixes) {
          eq.affixes.forEach(a => {
            if (a.valueType !== 'percent' && (a.stat in bonus)) bonus[a.stat] += Number(a.value) || 0
          })
        }
      })
      this.artifactBonuses = { ...this.artifactBonuses, ...bonus }
    },
    // 一键装备最强装备：遍历所有槽位，自动装备背包中评分最高且未被占用的装备
    autoEquipBest() {
      const equipped = []
      for (const slot of Object.keys(equipmentSlots)) {
        const current = this.equippedArtifacts[slot]
        if (current?.locked) continue
        const candidates = bagEquipment(this, slot).filter(item => !item.requiredRealm || this.level >= item.requiredRealm)
        if (candidates.length === 0) continue
        // 按评分排序，取最高的
        candidates.sort((a, b) => {
          const scoreA = calculateEquipmentScore(a) || 0
          const scoreB = calculateEquipmentScore(b) || 0
          return scoreB - scoreA
        })
        const best = candidates[0]
        const score = calculateEquipmentScore(best) || 0
        if (current && score <= calculateEquipmentScore(current)) continue
        // 装备
        const result = this.equipArtifact(best, slot)
        if (result.success) {
          equipped.push(`${equipmentSlots[slot]}：${best.name}（${score}分）`)
        }
      }
      const total = equipped.length
      if (total === 0) {
        return { success: false, message: '背包中没有更强的可用装备' }
      }
      return { success: true, message: `已一键装备 ${total} 件最强装备`, equipped }
    },
    // 卸下装备：只把物品退回背包、清空槽位。自然属性本就不含装备数值，无需任何回退。
    unequipArtifact(slot) {
      const artifact = this.equippedArtifacts[slot]
      if (artifact) {
        // 从装备栏移除并放回背包，再从干净基线重算
        this.items.push(artifact)
        this.equippedArtifacts[slot] = null
        this.recomputeAttributes()
        this.queueSave()
        return true
      }
      return false
    },
    // 从干净基线重算全部派生属性：裸属性 → 装备(基础+词条) → 套装 → 灵宠
    // 取代逐项烘焙 + __setBonusApplied 非持久化追踪，根治「存档重载后套装加成重复叠加」与浮点漂移
    recomputeAttributes() {
      const INTRINSIC = { attack: 10, health: 100, defense: 5, speed: 10 }
      const intrinsic = {
        attack: INTRINSIC.attack + (this.rebirthBonus.attack || 0) + (this.permanentBonuses.attack || 0),
        health: INTRINSIC.health + (this.rebirthBonus.health || 0) + (this.permanentBonuses.health || 0),
        defense: INTRINSIC.defense + (this.rebirthBonus.defense || 0) + (this.permanentBonuses.defense || 0),
        speed: INTRINSIC.speed + (this.rebirthBonus.speed || 0) + (this.permanentBonuses.speed || 0)
      }
      // 1) 裸身基线（无装备·无套装·含出战灵宠）——先独立计算并保存，供面板对比展示
      const nakedBase = { attack: intrinsic.attack, health: intrinsic.health, defense: intrinsic.defense, speed: intrinsic.speed }
      const nakedCombat = {}
      const nakedResist = {}
      Object.keys(this.combatAttributes).forEach(k => { nakedCombat[k] = 0 })
      Object.keys(this.combatResistance).forEach(k => { nakedResist[k] = 0 })
      if (this.activePet && this.activePet.combatAttributes) {
        const pb = this.activePet.combatAttributes
        nakedBase.attack += pb.attack || 0
        nakedBase.defense += pb.defense || 0
        nakedBase.health += pb.health || 0
        nakedBase.speed += pb.speed || 0
        Object.keys(nakedCombat).forEach(k => { nakedCombat[k] += (pb[k] || 0) })
        Object.keys(nakedResist).forEach(k => { nakedResist[k] += (pb[k] || 0) })
      }
      this.nakedBaseAttributes = { ...nakedBase }
      this.nakedCombatAttributes = { ...nakedCombat }
      this.nakedCombatResistance = { ...nakedResist }

      // 2) 最终值 = 裸身基线 + 装备 + 套装；先以裸身基线为起点
      this.baseAttributes = { ...nakedBase }
      this.combatAttributes = { ...nakedCombat }
      this.combatResistance = { ...nakedResist }
      Object.keys(this.specialAttributes).forEach(k => { this.specialAttributes[k] = 0 })
      Object.assign(this.artifactBonuses, {
        attack: 0, health: 0, defense: 0, speed: 0,
        critRate: 0, comboRate: 0, counterRate: 0, stunRate: 0, dodgeRate: 0, vampireRate: 0,
        critResist: 0, comboResist: 0, counterResist: 0, stunResist: 0, dodgeResist: 0, vampireResist: 0,
        healBoost: 0, critDamageBoost: 0, critDamageReduce: 0, finalDamageBoost: 0, finalDamageReduce: 0,
        combatBoost: 0, resistanceBoost: 0, cultivationRate: 1, spiritRate: 1
      })
      // 3) 装备：基础属性 + 词条
      Object.values(this.equippedArtifacts).forEach(artifact => {
        if (!artifact) return
        if (artifact.stats) {
          Object.entries(artifact.stats).forEach(([key, value]) => {
            if (this.artifactBonuses[key] === undefined) return
            this.artifactBonuses[key] += value
            if (key in this.baseAttributes) this.baseAttributes[key] += value
            else if (key in this.combatAttributes) this.combatAttributes[key] = Math.min(1, this.combatAttributes[key] + value)
            else if (key in this.combatResistance) this.combatResistance[key] = Math.min(1, this.combatResistance[key] + value)
            else if (key in this.specialAttributes) this.specialAttributes[key] += value
          })
        }
        if (artifact.affixes && artifact.affixes.length) {
          artifact.affixes.forEach(affix => {
            const key = affix.stat
            const value = affix.value
            if (affix.valueType === 'percent') {
              if (key in this.baseAttributes) {
                const amt = this.baseAttributes[key] * affix.value
                this.baseAttributes[key] += amt
                if (this.artifactBonuses[key] !== undefined) this.artifactBonuses[key] += amt
              } else if (key in this.combatAttributes) {
                this.combatAttributes[key] = Math.min(1, this.combatAttributes[key] + affix.value)
                if (this.artifactBonuses[key] !== undefined) this.artifactBonuses[key] += affix.value
              } else if (key in this.combatResistance) {
                this.combatResistance[key] = Math.min(1, this.combatResistance[key] + affix.value)
                if (this.artifactBonuses[key] !== undefined) this.artifactBonuses[key] += affix.value
              } else if (key in this.specialAttributes) {
                this.specialAttributes[key] += affix.value
                if (this.artifactBonuses[key] !== undefined) this.artifactBonuses[key] += affix.value
              }
            } else {
              if (this.artifactBonuses[key] !== undefined) {
                this.artifactBonuses[key] += value
                if (key in this.baseAttributes) this.baseAttributes[key] += value
                else if (key in this.combatAttributes) this.combatAttributes[key] = Math.min(1, this.combatAttributes[key] + value)
                else if (key in this.combatResistance) this.combatResistance[key] = Math.min(1, this.combatResistance[key] + value)
                else if (key in this.specialAttributes) this.specialAttributes[key] += value
              }
            }
          })
        }
      })
      // 4) 套装加成
      const activeSets = getActiveSetBonuses(this.equippedArtifacts)
      const setList = []
      activeSets.forEach(setInfo => setInfo.bonuses.forEach(b => setList.push(b)))
      setList.forEach(bonus => {
        const key = bonus.stat
        if (bonus.valueType === 'percent') {
          if (key in this.baseAttributes) {
            const amt = this.baseAttributes[key] * bonus.value
            this.baseAttributes[key] += amt
            if (this.artifactBonuses[key] !== undefined) this.artifactBonuses[key] += amt
          } else if (key in this.combatAttributes) {
            this.combatAttributes[key] = Math.min(1, this.combatAttributes[key] + bonus.value)
            if (this.artifactBonuses[key] !== undefined) this.artifactBonuses[key] += bonus.value
          } else if (key in this.combatResistance) {
            this.combatResistance[key] = Math.min(1, this.combatResistance[key] + bonus.value)
            if (this.artifactBonuses[key] !== undefined) this.artifactBonuses[key] += bonus.value
          } else if (key in this.specialAttributes) {
            this.specialAttributes[key] += bonus.value
            if (this.artifactBonuses[key] !== undefined) this.artifactBonuses[key] += bonus.value
          }
        } else {
          if (this.artifactBonuses[key] !== undefined) {
            this.artifactBonuses[key] += bonus.value
            if (key in this.baseAttributes) this.baseAttributes[key] += bonus.value
            else if (key in this.combatAttributes) this.combatAttributes[key] = Math.min(1, this.combatAttributes[key] + bonus.value)
            else if (key in this.combatResistance) this.combatResistance[key] = Math.min(1, this.combatResistance[key] + bonus.value)
            else if (key in this.specialAttributes) this.specialAttributes[key] += bonus.value
          }
        }
      })
      // 5) 出战灵宠百分比加成：复利成长倍率，乘到最终 baseAttributes 上
      // 使用共享函数 computePetMultiplier，确保 store / Inventory.vue / Cultivation.vue 三处公式完全一致
      // 灵宠扁平属性已在步骤1并入裸身基线（低等级时有效），此处额外按百分比放大玩家最终属性
      if (this.activePet) {
        const petMult = computePetMultiplier(this.activePet)
        // 扁平属性按倍率放大（attack/health/defense/speed）
        this.baseAttributes.attack = Math.floor(this.baseAttributes.attack * petMult)
        this.baseAttributes.health = Math.floor(this.baseAttributes.health * petMult)
        this.baseAttributes.defense = Math.floor(this.baseAttributes.defense * petMult)
        this.baseAttributes.speed = Math.floor(this.baseAttributes.speed * petMult)
      }
    },
    // 兼容旧调用点：重算套装加成（现由 recomputeAttributes 统一处理）
    recalcSetBonuses() {
      this.recomputeAttributes()
    },
    // 获取装备总加成
    getArtifactBonus(type) {
      return this.artifactBonuses[type] || 1
    },
    // 开始挂机探索
    // 获得丹方残页
    gainPillFragment(recipeId) {
      if (!this.pillFragments[recipeId]) {
        this.pillFragments[recipeId] = 0
      }
      this.pillFragments[recipeId]++
      // 检查是否可以合成完整丹方
      const recipe = pillRecipes.find(r => r.id === recipeId)
      if (recipe && this.pillFragments[recipeId] >= recipe.fragmentsNeeded) {
        this.pillFragments[recipeId] -= recipe.fragmentsNeeded
        if (!this.pillRecipes.includes(recipeId)) {
          this.pillRecipes.push(recipeId)
          this.unlockedPillRecipes++
        }
      }
      this.queueSave()
    },
    // 炼制丹药（支持批量）
    craftPill(recipeId, count = 1) {
      const recipe = pillRecipes.find(r => r.id === recipeId)
      if (!recipe || !this.pillRecipes.includes(recipeId)) {
        return { success: false, message: '未掌握丹方' }
      }
      if (count < 1) {
        return { success: false, message: '炼制数量至少为1' }
      }
      const fragments = this.pillFragments[recipeId] || 0

      // 性能优化：预先构建材料索引 Map（key: kind|id → 数量）
      // 避免循环内反复 filter/splice 导致 O(n²) 卡顿
      const matIndex = new Map() // key → [count, indices...]
      for (let i = 0; i < this.materials.length; i++) {
        const m = this.materials[i]
        const key = `${m.kind || 'herb'}|${m.id || m.herb}`
        if (!matIndex.has(key)) matIndex.set(key, [])
        matIndex.get(key).push(i)
      }

      // 检查材料是否足够 N 倍
      for (const material of recipe.materials) {
        const key = `${material.kind || 'herb'}|${material.id || material.herb}`
        const have = (matIndex.get(key) || []).length
        if (have < material.count * count) {
          return { success: false, message: '材料不足' }
        }
      }

      // 预计算批量结果：先模拟全部 N 次成功率判定，不在此循环内操作响应式数组
      const grade = pillGrades[recipe.grade]
      const luckFactor = this.luck * this.alchemyRate
      let successCount = 0
      let failCount = 0
      const FAILURE_LOSS_RATIO = 0.5

      // 累计每种材料需要扣除的总数（成功+失败损耗）
      const matConsume = new Map() // key → totalNeeded
      for (const material of recipe.materials) {
        const key = `${material.kind || 'herb'}|${material.id || material.herb}`
        matConsume.set(key, 0)
      }

      // 模拟 N 次炼制，累计消耗（不触碰响应式数组）
      for (let n = 0; n < count; n++) {
        if (Math.random() <= grade.successRate * luckFactor) {
          // 成功：消耗 1 份材料
          successCount++
          for (const material of recipe.materials) {
            const key = `${material.kind || 'herb'}|${material.id || material.herb}`
            matConsume.set(key, matConsume.get(key) + material.count)
          }
        } else {
          // 失败：消耗 50% 材料（向上取整）
          failCount++
          for (const material of recipe.materials) {
            const key = `${material.kind || 'herb'}|${material.id || material.herb}`
            const loss = Math.ceil(material.count * FAILURE_LOSS_RATIO)
            matConsume.set(key, matConsume.get(key) + loss)
          }
        }
      }

      // 一次性扣减材料：修复"炼制100个丹药+挂机导致页面卡死"恶性 Bug
      // 原实现：for 循环里逐个 splice，每次都触发 Vue 响应式追踪
      //   问题1：100 个材料 = 100 次 splice = 100 次响应式更新堆积（即使 Vue 批处理也极重）
      //   问题2：与挂机系统同步 push 到 materials 冲突，数组长度频繁变化 → 依赖追踪爆炸
      //   问题3：materials 数组可能极大（玩家存档显示 10MB+），每次 splice 都需移动 O(n) 元素
      // 修复：用 filter 一次性重建数组，单次响应式更新
      const indicesToRemove = new Set()
      for (const [key, totalNeeded] of matConsume) {
        const indices = matIndex.get(key) || []
        let needed = totalNeeded
        for (let i = indices.length - 1; i >= 0 && needed > 0; i--) {
          indicesToRemove.add(indices[i])
          needed--
        }
      }
      // 单次 filter 重建数组：O(n) 遍历，只触发 1 次响应式更新
      if (indicesToRemove.size > 0) {
        this.materials = this.materials.filter((_, i) => !indicesToRemove.has(i))
      }

      // 一次性增加丹药
      if (successCount > 0) {
        if (!this.ownedPills[recipeId]) {
          this.ownedPills[recipeId] = { count: 0, craftedAt: Date.now() }
        }
        this.ownedPills[recipeId].count += successCount
        this.ownedPills[recipeId].craftedAt = Date.now()
        this.pillsCrafted += successCount
        this.queueSave()
      }

      if (count === 1) {
        return successCount > 0
          ? { success: true, message: '炼制成功' }
          : { success: false, message: '炼制失败' }
      }
      return {
        success: successCount > 0,
        message: successCount > 0 ? `批量炼制完成，成功 ${successCount} 颗，失败 ${failCount} 颗` : '批量炼制全部失败',
        successCount,
        failCount
      }
    },
    // 获取当前未过期的全局丹药 buff
    getActivePillEffects() {
      const now = Date.now()
      return (this.activePillBuffs || []).filter(buff => buff.expiresAt > now)
    },
    // 清理仅本次挂机生效的 buff 类丹药（idleOnly 标记）。
    // buff 类丹药不再有 25-60 分钟持续时长，改为仅在本次挂机期间生效，挂机结束时统一清理。
    clearIdleOnlyBuffs() {
      if (!Array.isArray(this.activePillBuffs) || !this.activePillBuffs.length) return
      const before = this.activePillBuffs.length
      this.activePillBuffs = this.activePillBuffs.filter(b => !b.idleOnly)
      // 同步清理 pillEffects 中对应的 idleOnly 条目
      if (Array.isArray(this.pillEffects)) {
        this.pillEffects = this.pillEffects.filter(e => {
          const buff = this.activePillBuffs.find(b => b.pillId === e.pillId)
          return buff // 仅保留仍有对应 activePillBuffs 的条目
        })
      }
      if (this.activePillBuffs.length !== before) this.queueSave()
    },
    // 服用丹药（从 ownedPills 消耗）
    consumePill(pillId, memberId) {
      const owned = this.ownedPills[pillId]
      if (!owned || owned.count <= 0) {
        window.$message?.error('丹药不足')
        return { success: false, message: '丹药不足' }
      }
      const recipe = pillRecipes.find(r => r.id === pillId)
      if (!recipe) {
        window.$message?.error('未知丹药')
        return { success: false, message: '未知丹药' }
      }
      const baseEffect = recipe.baseEffect
      const effect = calculatePillEffect(recipe, this.level)
      const now = Date.now()
      const isGlobalBuff = ['spiritStoneRate', 'cultivationRate', 'dropRate', 'expGain'].includes(baseEffect.type)
      // buff 类丹药仅持续一次挂机：expiresAt 设为 Infinity（挂机期间永不过期），
      // 由 finishIdle 在挂机结束时统一清理 idleOnly 标记的 buff。
      const expiresAt = isGlobalBuff ? Infinity : now + (baseEffect.duration || 0) * 1000
      const changes = []
      const statNameMap = { attack: '攻击', health: '生命', defense: '防御', speed: '速度' }

      const globalTypes = ['spiritStoneRate', 'cultivationRate', 'dropRate', 'expGain']
      const memberTypes = ['permanentStat', 'permanentStatMulti', 'effortGain', 'healBattle', 'cleanse', 'breakthroughRate', 'enhanceRate', 'reforgeSafe']

      if (globalTypes.includes(baseEffect.type)) {
        // 战斗buff类丹药可叠加：不同丹药（聚灵丹+凝元丹）可共存，
        // 但同一种丹药（聚灵丹+聚灵丹）不可叠加——服用前仅清除同 pillId 的旧 buff。
        // 各丹药按 effect.type 累加，由 getPillBuffMultiplier 的 cap 封顶。
        this.activePillBuffs = (this.activePillBuffs || []).filter(b => b.pillId !== pillId)
        this.activePillBuffs.push({
          pillId,
          type: baseEffect.type,
          value: effect.value,
          expiresAt,
          scope: 'global',
          idleOnly: true // 仅持续本次挂机，挂机结束自动清理
        })
        // 兼容旧 getter：expGain / dropRate 同步刷新 pillEffects（按 pillId 去重，避免双写累积）
        if (baseEffect.type === 'expGain' || baseEffect.type === 'dropRate') {
          this.pillEffects = (this.pillEffects || []).filter(e => e.pillId !== pillId)
          this.pillEffects.push({
            pillId,
            type: baseEffect.type,
            value: effect.value,
            startTime: now,
            endTime: expiresAt
          })
        }
        const globalStatMap = {
          spiritStoneRate: '灵石获取',
          cultivationRate: '修炼速度',
          dropRate: '掉落加成',
          expGain: '修为获取'
        }
        const pct = Math.round(effect.value * 100)
        changes.push({
          stat: globalStatMap[baseEffect.type] || baseEffect.type,
          old: 0,
          new: pct,
          delta: pct,
          isGlobal: true,
          unit: '%'
        })
      } else if (memberTypes.includes(baseEffect.type)) {
        if (!memberId) {
          window.$message?.error('该丹药需要指定服用角色')
          return { success: false, message: '该丹药需要指定服用角色' }
        }
        const member = this.sectMembers.find(m => m.id === memberId)
        if (!member) {
          window.$message?.error('角色不存在')
          return { success: false, message: '角色不存在' }
        }
        if (!member.activePills) member.activePills = []
        member.activePills.push({
          pillId,
          type: baseEffect.type,
          value: effect.value,
          expiresAt,
          scope: 'member',
          memberId
        })
        // 即时生效逻辑
        switch (baseEffect.type) {
          case 'permanentStat':
          case 'permanentStatMulti': {
            // P0-A：永久丹必须消耗"努力值预算"——这是星级稀有度的总闸门
            // 5★ 无上限跳过；3★/4★ 校验 member.effortValue + cost <= cap
            if (!member.star) member.star = 3
            if (typeof member.effortValue !== 'number') member.effortValue = 0
            const effortCost = effect.effortCost || 0
            const cap = getEffortCap(member.star)
            if (effortCost > 0 && member.effortValue + effortCost > cap) {
              window.$message?.error(`${member.name}的努力值不足（${member.effortValue}/${cap}，需要 ${effortCost}）`)
              return { success: false, message: '努力值不足（受星级上限限制）' }
            }
            if (effortCost > 0) {
              const oldEffort = member.effortValue
              member.effortValue += effortCost
              changes.push({ stat: '努力值', old: oldEffort, new: member.effortValue, delta: effortCost, note: `（占用 ${effortCost}）` })
            }
            if (baseEffect.type === 'permanentStat') {
              const stat = effect.stat
              const pctVal = effect.percent || 0
              if (!member.permanentBonusPercent) member.permanentBonusPercent = { attack: 0, health: 0, defense: 0, speed: 0 }
              if (member.permanentBonusPercent[stat] !== undefined) member.permanentBonusPercent[stat] += pctVal
              const nowVal = Math.round((member.permanentBonusPercent[stat] || 0) * 100)
              changes.push({ stat: statNameMap[stat] || stat, old: Math.round((nowVal - pctVal * 100) * 100) / 100, new: nowVal, delta: pctVal, unit: '%' })
            } else {
              // permanentStatMulti：仙灵丹/五行丹一次性永久提升多属性（百分比）
              if (!member.permanentBonusPercent) member.permanentBonusPercent = { attack: 0, health: 0, defense: 0, speed: 0 }
              const statsPercent = effect.statsPercent || baseEffect.statsPercent || {}
              Object.entries(statsPercent).forEach(([stat, pctVal]) => {
                const roundedPct = Math.round(pctVal * 1000) / 1000
                if (roundedPct <= 0) return
                if (member.permanentBonusPercent[stat] !== undefined) {
                  member.permanentBonusPercent[stat] += roundedPct
                } else {
                  member.permanentBonusPercent[stat] = roundedPct
                }
                changes.push({ stat: statNameMap[stat] || stat, old: 0, new: Math.round((member.permanentBonusPercent[stat] || 0) * 100), delta: roundedPct, unit: '%' })
              })
            }
            break
          }
          case 'effortGain': {
            // 培元丹系列：作为"努力值来源"，受 cap 约束（与永久丹消费方向相反）
            if (!member.star) member.star = 3
            if (typeof member.effortValue !== 'number') member.effortValue = 0
            const gain = effect.value || 0
            const ignoreCap = effect.ignoreCap
            const cap = getEffortCap(member.star)
            if (!ignoreCap && member.effortValue >= cap) {
              window.$message?.error(`${member.name}的努力值已达上限`)
              return { success: false, message: '努力值已达上限' }
            }
            const oldValue = member.effortValue
            let newValue = oldValue + gain
            if (!ignoreCap) newValue = Math.min(newValue, cap)
            const actualGain = Math.round(newValue - oldValue)
            if (actualGain <= 0) {
              window.$message?.error('努力值没有提升')
              return { success: false, message: '努力值没有提升' }
            }
            member.effortValue = Math.round(newValue)
            changes.push({ stat: '努力值', old: Math.round(oldValue), new: Math.round(newValue), delta: actualGain })
            // 直接属性增益（培元丹附赠属性，不消耗 effort，由 effortGain 自身的发放预算承担）
            // 采用百分比加成：写入 permanentBonusPercent，随角色基础属性成长而放大，后期依然有效
            if (effect.extraStatsPercent) {
              if (!member.permanentBonusPercent) member.permanentBonusPercent = { attack: 0, health: 0, defense: 0, speed: 0 }
              Object.entries(effect.extraStatsPercent).forEach(([stat, pctVal]) => {
                const roundedPct = Math.round(pctVal * 1000) / 1000
                if (roundedPct <= 0) return
                if (member.permanentBonusPercent[stat] !== undefined) {
                  member.permanentBonusPercent[stat] += roundedPct
                } else {
                  member.permanentBonusPercent[stat] = roundedPct
                }
                changes.push({ stat: statNameMap[stat] || stat, old: 0, new: Math.round((member.permanentBonusPercent[stat] || 0) * 100), delta: roundedPct, unit: '%' })
              })
            }
            break
          }
          case 'healBattle':
          case 'cleanse':
            // 进入战斗丹药队列，由战斗界面消耗
            this.battlePills.push({
              ...effect,
              uid: `${effect.type}_${now}_${Math.floor(Math.random() * 1e6)}`,
              used: false
            })
            break
          case 'breakthroughRate': {
            const oldVal = member.breakthroughBonus || 0
            if (!member.breakthroughBonus) member.breakthroughBonus = 0
            member.breakthroughBonus = Math.min(0.9, member.breakthroughBonus + effect.value)
            changes.push({ stat: '突破成功率', old: Math.round(oldVal * 100), new: Math.round(member.breakthroughBonus * 100), delta: Math.round(effect.value * 100), unit: '%' })
            break
          }
          case 'enhanceRate': {
            const oldVal = member.enhanceBonus || 0
            if (!member.enhanceBonus) member.enhanceBonus = 0
            member.enhanceBonus = Math.min(0.9, member.enhanceBonus + effect.value)
            changes.push({ stat: '强化成功率', old: Math.round(oldVal * 100), new: Math.round(member.enhanceBonus * 100), delta: Math.round(effect.value * 100), unit: '%' })
            break
          }
          case 'reforgeSafe': {
            const oldVal = member.reforgeSafeCharges || 0
            if (!member.reforgeSafeCharges) member.reforgeSafeCharges = 0
            member.reforgeSafeCharges += Math.max(1, Math.round(effect.value))
            changes.push({ stat: '大洗练保底', old: oldVal, new: member.reforgeSafeCharges, delta: Math.max(1, Math.round(effect.value)) })
            break
          }
        }
      } else {
        // 未知类型默认全局
        this.activePillBuffs.push({
          pillId,
          type: baseEffect.type,
          value: effect.value,
          expiresAt,
          scope: 'global'
        })
      }

      owned.count--
      if (owned.count <= 0) {
        delete this.ownedPills[pillId]
      }
      this.pillsConsumed++
      this.queueSave()

      return { success: true, message: `服用${recipe.name}成功`, changes }
    },
    // 添加装备到背包
    addEquipment(equipment) {
      if (!this.items) {
        this.items = []
      }
      this.items.push(equipment)
      this.queueSave()
    },
    // 升级灵宠（主要增强途径：每级加成 = 升星每星加成的 2 倍）
    // 内部：按 id/uid 在 items / activePet / sectMembers.equippedPet 中查找灵宠实际引用
    // 装备中的灵宠会被移出 items，因此升级/升星需要从装备位置直接定位
    // 返回 { pet, location } location: 'items' | 'activePet' | 'sectMember'
    _findPetRef(petId) {
      const pKey = (p) => p && (p.uid || p.id)
      const targetKey = petId
      // 1) 背包
      const idx = this.items.findIndex(i => i.type === 'pet' && (i.uid || i.id) === targetKey)
      if (idx > -1) return { pet: this.items[idx], location: 'items' }
      // 2) 玩家出战
      if (this.activePet && pKey(this.activePet) === targetKey) {
        return { pet: this.activePet, location: 'activePet' }
      }
      // 3) 宗门成员装备中
      for (const m of this.sectMembers) {
        if (m.equippedPet && pKey(m.equippedPet) === targetKey) {
          return { pet: m.equippedPet, location: 'sectMember' }
        }
      }
      return { pet: null, location: null }
    },
    upgradePet(pet, essenceCount) {
      if (this.petEssence < essenceCount) {
        return { success: false, message: '灵宠精华不足' }
      }
      // 消耗精华并提升等级
      this.petEssence -= essenceCount
      // 统一查找灵宠实际引用：背包 / 玩家出战 / 宗门成员装备中
      const ref = this._findPetRef(pet.uid || pet.id)
      const currentPet = ref.pet
      if (currentPet) {
        currentPet.level = (currentPet.level || 1) + 1
        // 品质倍率：升级系数 = 0.02 * qualityMultiplier（是升星 0.01 的 2 倍）
        // 神品每级 +4%，仙品 +3.6%，玄品 +3.2%，灵品 +2.8%，凡品 +2.4%
        const qualityMultiplier =
          {
            divine: 2.0,
            celestial: 1.8,
            mystic: 1.6,
            spiritual: 1.4,
            mortal: 1.2
          }[currentPet.rarity] || 1.2
        const growthRate = 0.02 * qualityMultiplier // 升级成长率（= 2 × 升星成长率）
        const ca = currentPet.combatAttributes
        // 更新战斗属性：扁平属性按百分比成长，Rate/Resist/Boost 按固定值累加并钳制上限 1.0
        currentPet.combatAttributes = {
          attack: Math.floor(ca.attack * (1 + growthRate)),
          health: Math.floor(ca.health * (1 + growthRate)),
          defense: Math.floor(ca.defense * (1 + growthRate)),
          speed: Math.floor(ca.speed * (1 + growthRate)),

          critRate: Math.min(1, ca.critRate + growthRate),
          comboRate: Math.min(1, ca.comboRate + growthRate),
          counterRate: Math.min(1, ca.counterRate + growthRate),
          stunRate: Math.min(1, ca.stunRate + growthRate),
          dodgeRate: Math.min(1, ca.dodgeRate + growthRate),
          vampireRate: Math.min(1, ca.vampireRate + growthRate),

          critResist: Math.min(1, ca.critResist + growthRate),
          comboResist: Math.min(1, ca.comboResist + growthRate),
          counterResist: Math.min(1, ca.counterResist + growthRate),
          stunResist: Math.min(1, ca.stunResist + growthRate),
          dodgeResist: Math.min(1, ca.dodgeResist + growthRate),
          vampireResist: Math.min(1, ca.vampireResist + growthRate),

          healBoost: ca.healBoost + growthRate,
          critDamageBoost: ca.critDamageBoost + growthRate,
          critDamageReduce: ca.critDamageReduce + growthRate,
          finalDamageBoost: ca.finalDamageBoost + growthRate,
          finalDamageReduce: ca.finalDamageReduce + growthRate,
          combatBoost: ca.combatBoost + growthRate,
          resistanceBoost: ca.resistanceBoost + growthRate
        }
        // 如果是当前出战的灵宠，先还原再按新星级/等级重新应用加成（避免重复叠加）
        if (this.activePet && this.activePet.id === pet.id) {
          // 关键：同步 activePet 引用到 items 中的最新对象
          // 存档加载后 activePet 与 items[petIndex] 可能是不同对象引用（JSON 反序列化），
          // 若不同步，recomputeAttributes 仍会读取 activePet 上的旧 level，导致战力不变化
          this.activePet = currentPet
          this.resetPetBonuses()
          this.applyPetBonuses()
        }
      }
      this.queueSave()
      return { success: true, message: '升级成功' }
    },
    // 升星灵宠（次要增强途径：每星加成 = 升级每级加成的一半；升星后属性真实生效）
    evolvePet(pet) {
      // 统一查找灵宠实际引用：背包 / 玩家出战 / 宗门成员装备中
      const ref = this._findPetRef(pet.uid || pet.id)
      if (!ref.pet) {
        return { success: false, message: '灵宠不存在' }
      }
      const cost = this.getEvolveCost(pet)
      if (this.petFragments < cost) {
        return { success: false, message: `升星碎片不足，需要 ${cost} 个` }
      }
      this.petFragments -= cost
      ref.pet.star = (ref.pet.star || 0) + 1
      // 升星后真实提升 combatAttributes（修复：原版只改 star 字段不触发属性变化）
      // 系数 = 0.01 * qualityMultiplier（升级 0.02 的一半）
      // 神品每星 +2%，10 星累计 ≈ +22%（远低于原 UI 显示的"10星翻10倍"）
      const currentPet = ref.pet
      const qualityMultiplier =
        {
          divine: 2.0,
          celestial: 1.8,
          mystic: 1.6,
          spiritual: 1.4,
          mortal: 1.2
        }[currentPet.rarity] || 1.2
      const growthRate = 0.01 * qualityMultiplier // 升星成长率（= 升级的一半）
      const ca = currentPet.combatAttributes
      if (ca) {
        currentPet.combatAttributes = {
          attack: Math.floor(ca.attack * (1 + growthRate)),
          health: Math.floor(ca.health * (1 + growthRate)),
          defense: Math.floor(ca.defense * (1 + growthRate)),
          speed: Math.floor(ca.speed * (1 + growthRate)),

          critRate: Math.min(1, ca.critRate + growthRate),
          comboRate: Math.min(1, ca.comboRate + growthRate),
          counterRate: Math.min(1, ca.counterRate + growthRate),
          stunRate: Math.min(1, ca.stunRate + growthRate),
          dodgeRate: Math.min(1, ca.dodgeRate + growthRate),
          vampireRate: Math.min(1, ca.vampireRate + growthRate),

          critResist: Math.min(1, ca.critResist + growthRate),
          comboResist: Math.min(1, ca.comboResist + growthRate),
          counterResist: Math.min(1, ca.counterResist + growthRate),
          stunResist: Math.min(1, ca.stunResist + growthRate),
          dodgeResist: Math.min(1, ca.dodgeResist + growthRate),
          vampireResist: Math.min(1, ca.vampireResist + growthRate),

          healBoost: ca.healBoost + growthRate,
          critDamageBoost: ca.critDamageBoost + growthRate,
          critDamageReduce: ca.critDamageReduce + growthRate,
          finalDamageBoost: ca.finalDamageBoost + growthRate,
          finalDamageReduce: ca.finalDamageReduce + growthRate,
          combatBoost: ca.combatBoost + growthRate,
          resistanceBoost: ca.resistanceBoost + growthRate
        }
      }
      // 升星后触发属性重算（修复：原版缺失此调用导致升星对实际属性 0 提升）
      if (this.activePet && this.activePet.id === pet.id) {
        // 关键：同步 activePet 引用到 items 中的最新对象
        // 存档加载后 activePet 与 items[petIndex] 可能是不同对象引用（JSON 反序列化），
        // 若不同步，recomputeAttributes 仍会读取 activePet 上的旧 star，导致战力不变化
        this.activePet = currentPet
        this.resetPetBonuses()
        this.applyPetBonuses()
      }
      // 更新同名灵宠皮肤解锁记录：
      // 5 星解锁 skin1，之后每星 +1，满星全解锁；同名灵宠（同 templateId）已解锁过的进度共享
      this._updatePetSkinUnlockRecord(currentPet)
      this.queueSave()
      return { success: true, message: `升星成功！${pet.name} 升至 ${currentPet.star} 星` }
    },
    // 内部：更新灵宠皮肤解锁记录（按 templateId 共享进度，同名灵宠无需再次解锁）
    _updatePetSkinUnlockRecord(pet) {
      if (!pet) return
      const tid = getPetTemplateId(pet)
      if (!tid) return
      const star = pet.star || 0
      const available = getPetSkinCount(pet)
      if (available === 0) return
      let unlocked = 0
      if (star >= PET_MAX_STAR) {
        unlocked = available
      } else if (star >= 5) {
        unlocked = Math.min(1 + (star - 5), available)
      }
      if (!this.petSkinUnlockRecord) this.petSkinUnlockRecord = {}
      const prev = this.petSkinUnlockRecord[tid] || 0
      if (unlocked > prev) this.petSkinUnlockRecord[tid] = unlocked
    },
    // 灵石兑换升星碎片（1000灵石 = 1碎片，比幻灵结晶 200:1 更贵，保持稀缺）
    exchangePetFragments(amount) {
      const cost = amount * 1000
      if (this.spiritStones < cost) {
        return { success: false, message: `灵石不足，需要 ${cost} 灵石` }
      }
      this.spiritStones -= cost
      this.petFragments += amount
      this.queueSave()
      return { success: true, message: `成功兑换 ${amount} 升星碎片` }
    },
    // 设置灵宠当前展示的皮肤（立绘切换持久化）。
    // skin: 0=原立绘, 1=skin1, 2=skin2 ...
    // 同步更新 items 数组、activePet、宗门成员装备灵宠中的同 id 引用，保证 UI 一致。
    setPetCurrentSkin(petId, skin) {
      if (!petId || typeof skin !== 'number' || skin < 0) return
      const apply = (p) => { if (p && p.id === petId) p.currentSkin = skin }
      if (Array.isArray(this.items)) this.items.forEach(apply)
      if (this.activePet) apply(this.activePet)
      if (Array.isArray(this.sectMembers)) {
        this.sectMembers.forEach(m => { if (m && m.equippedPet) apply(m.equippedPet) })
      }
      this.queueSave()
    },
    getEvolveCost(pet) {
      const baseCost = { divine: 50, celestial: 30, mystic: 15, spiritual: 8, mortal: 3 }
      const starMult = 1 + (pet.star || 0) * 0.5
      return Math.floor((baseCost[pet.rarity] || 5) * starMult)
    },
    // === 宗门系统 ===
    // 添加宗门成员
    addSectMember(character) {
      if (this.heroRosterVersion) return { success: false, message: '五位主角已固定入队' }
      if (!this.sectMembers) this.sectMembers = []
      if (this.sectMembers.length >= this.maxSectSize) {
        return { success: false, message: `宗门已满（上限${this.maxSectSize}人）` }
      }
      const existing = this.sectMembers.find(m => m.templateId === character.templateId)
      if (existing) {
        // 抽到同名角色：已突破<5次时，自动对已有人物突破一次（基础数值×1.2）
        if ((existing.breakThrough || 0) < 5) {
          const r = this.breakThroughCharacter(existing.id)
          if (r && r.success) {
            return {
              success: true,
              message: `${character.name} 突破成功（${existing.breakThrough}/5）`,
              duplicate: true,
              breakThrough: true
            }
          }
        }
        // 超过突破上限后才会转灵魂碎片（突破5层后，重复角色仅给1枚通用灵魂碎片）
        const essenceAmount = 1
        if (!this.characterEssence) this.characterEssence = 0
        this.characterEssence += essenceAmount
        this.queueSave()
        return {
          success: true,
          message: `${character.name} 突破已达上限，自动转换为 1 枚通用灵魂碎片`,
          duplicate: true,
          essence: essenceAmount
        }
      }
      // 初始化技能装备槽（SKILL_SLOT_COUNT 槽位）：默认装备前 N 个主动技能
      // 被动技能不需要装备，自动生效；只有主动技能需要装备到槽位才能在战斗中释放
      if (Array.isArray(character.skills) && !Array.isArray(character.equippedSkills)) {
        character.equippedSkills = character.skills
          .filter(s => s.type === 'active')
          .slice(0, SKILL_SLOT_COUNT)
          .map(s => s.id)
      } else if (!Array.isArray(character.equippedSkills)) {
        character.equippedSkills = []
      }
      this.sectMembers.push(character)
      this.queueSave()
      return { success: true, message: `成功招募${character.name}加入宗门！` }
    },
    // 人物突破：每次 +1（最多5次），每次大幅提升基础数值（×1.2 复利）
    breakThroughCharacter(memberId) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      if (member.heroProgression) {
        const previous = member.heroProgression.unlockedRealm
        if (!breakthroughHero(member.heroProgression)) return { success: false, message: '尚未修满本境，或已达金仙' }
        syncHeroStats(member)
        syncHeroSkills(member, previous)
        this.queueSave()
        return { success: true, message: `已突破至${getHeroRealm(member.heroProgression)}` }
      }
      if ((member.breakThrough || 0) >= 5) {
        return { success: false, message: '已突破至最高境界（5/5）' }
      }
      member.breakThrough = (member.breakThrough || 0) + 1
      // 突破前防御性校验：baseStats 异常时先重算，避免在 0 值上 ×1.2 仍是 0
      if (isMemberBaseStatsAbnormal(member)) {
        recalculateMemberBaseStats(member)
      }
      // 基础数值 ×BREAKTHROUGH_MULT（复利，与 recalculateMemberBaseStats 一致）
      if (member.baseStats) {
        member.baseStats.attack = Math.round(member.baseStats.attack * 1.2)
        member.baseStats.health = Math.round(member.baseStats.health * 1.2)
        member.baseStats.defense = Math.round(member.baseStats.defense * 1.2)
        member.baseStats.speed = Math.round(member.baseStats.speed * 1.2)
      }
      // 战斗/抗性/特殊属性小幅成长（每次 +20% 效果）
      const growAttr = (obj) => {
        if (!obj) return
        for (const k in obj) {
          if (typeof obj[k] === 'number' && obj[k] !== 0) {
            obj[k] = Math.round(obj[k] * 1.2 * 100) / 100
          }
        }
      }
      growAttr(member.combatAttributes)
      growAttr(member.combatResistance)
      growAttr(member.specialAttributes)
      // 突破获得新技能（每突破一次获得2个，按角色 school+role 分配）
      const memberSchool = member.school || member.skillSchool || 'sword'
      const memberRole = member.role || 'vanguard'
      const newSkills = getSkillsForBreakthrough(memberSchool, memberRole, member.breakThrough)
      if (newSkills.length > 0) {
        if (!member.skills) member.skills = []
        // 修复重复技能 bug：push 前按 skill.id 去重，避免老存档已有重复 + 新突破再叠加
        member.skills = deduplicateSkills(member.skills)
        // 过滤掉 member.skills 中已存在的 id（防御性二次保险）
        const existingIds = new Set(member.skills.map(s => s.id))
        const toAdd = newSkills.filter(s => !existingIds.has(s.id))
        member.skills.push(...toAdd)
        // 自动装备新获得的主动技能（如果 equippedSkills 还有空槽位）
        if (!Array.isArray(member.equippedSkills)) member.equippedSkills = []
        for (const s of toAdd) {
          if (s.type === 'active' && member.equippedSkills.length < SKILL_SLOT_COUNT && !member.equippedSkills.includes(s.id)) {
            member.equippedSkills.push(s.id)
          }
        }
      }
      this.queueSave()
      return { success: true, message: `${member.name} 突破成功（${member.breakThrough}/5）`, breakThrough: member.breakThrough }
    },
    // 装备/卸下技能：玩家选择 SKILL_SLOT_COUNT 个主动技能槽位
    // slotIndex: 0..SKILL_SLOT_COUNT-1，skillId: 要装备的 skill.id（必须是 member.skills 中已学的主动技能）
    // 若该 skillId 已装备在其他槽位，会先从原槽位移除（确保同一技能不重复装备）
    equipSkill(memberId, slotIndex, skillId) {
      if (slotIndex < 0 || slotIndex >= SKILL_SLOT_COUNT) {
        return { success: false, message: '槽位无效' }
      }
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      if (!Array.isArray(member.skills)) member.skills = []
      if (!Array.isArray(member.equippedSkills)) {
        member.equippedSkills = []
      }
      // 校验 skillId 是该角色已学的主动技能
      const skill = member.skills.find(s => s.id === skillId)
      if (!skill) return { success: false, message: '未学习该技能' }
      if (skill.type !== 'active') return { success: false, message: '仅主动技能可装备' }
      // 确保 equippedSkills 长度至少 SKILL_SLOT_COUNT（用 null 填充空槽）
      while (member.equippedSkills.length < SKILL_SLOT_COUNT) member.equippedSkills.push(null)
      // 若该 skillId 已在其他槽位，先清空原槽位（避免重复装备）
      for (let i = 0; i < SKILL_SLOT_COUNT; i++) {
        if (member.equippedSkills[i] === skillId && i !== slotIndex) {
          member.equippedSkills[i] = null
        }
      }
      // 装备到目标槽位
      const previous = member.equippedSkills[slotIndex]
      member.equippedSkills[slotIndex] = skillId
      // Replacing a slot must not silently shorten a five-cast opener.
      if (previous && previous !== skillId && this.skillChains?.[memberId]?.includes(previous)) {
        this.setSkillChain(memberId, this.skillChains[memberId].map(id => id === previous ? skillId : id))
      }
      // 清理末尾的 null（保持数组紧凑，但保留中间的 null 表示空槽）
      // 实际上保留 null 更便于 UI 显示空槽位，这里清理末尾的 null
      while (member.equippedSkills.length > 0 && member.equippedSkills[member.equippedSkills.length - 1] === null) {
        member.equippedSkills.pop()
      }
      this.queueSave()
      return { success: true, message: `已装备技能：${skill.name}` }
    },
    // 卸下技能（清空某槽位）
    unequipSkill(memberId, slotIndex) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      if (!Array.isArray(member.equippedSkills)) return { success: false, message: '无装备技能' }
      if (slotIndex < 0 || slotIndex >= member.equippedSkills.length) {
        return { success: false, message: '槽位无效' }
      }
      member.equippedSkills[slotIndex] = null
      this.queueSave()
      return { success: true, message: '已卸下技能' }
    },
    // 连招编排：写入某角色的有序技能序列（空数组 = 清除连招）。
    // 只接受该角色已装备的主动技能；重复收录允许，上限由 normalizeSkillChain 截断。
    awardOrb(tier) {
      const drop = rollOrb(this.orbBook,tier)
      for (const m of this.sectMembers.filter(m=>m.heroProgression)) {
        m.orbitWins=this.orbBook.wins
        if (drop && !m.orbRanks?.[drop.id]) {
          attachBook(m,this.orbBook)
          syncHeroSkills(m,m.heroProgression.unlockedRealm)
        }
      }
      this.queueSave()
      return drop
    },
    setSkillChain(memberId, chain) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      const equippedActiveIds = (member.skills || [])
        .filter(sk => sk && sk.type === 'active' && (member.equippedSkills || []).includes(sk.id))
        .map(sk => sk.id)
      const normalized = normalizeSkillChain(chain, equippedActiveIds)
      if (!this.skillChains || typeof this.skillChains !== 'object') this.skillChains = {}
      if (normalized.length) this.skillChains[memberId] = normalized
      else delete this.skillChains[memberId]
      this.queueSave()
      return { success: true, message: normalized.length ? `连招已编排（${normalized.length} 式）` : '连招已清空' }
    },
    getSkillChain(memberId) {
      return (this.skillChains && this.skillChains[memberId]) || []
    },
    // 从宗门移除成员
    removeSectMember(memberId) {
      const index = this.sectMembers.findIndex(m => m.id === memberId)
      if (index === -1) return { success: false, message: '成员不存在' }
      const member = this.sectMembers[index]
      if (member.heroProgression) return { success: false, message: '主角不可移出宗门，可调整出战阵容' }
      this.sectMembers.splice(index, 1)
      this.teamMembers = this.teamMembers.filter(id => id !== memberId)
      this.queueSave()
      return { success: true, message: `已将${member.name}移出宗门` }
    },
    // 设置出战队伍
    setTeamMembers(memberIds) {
      if (!Array.isArray(memberIds)) return { success: false, message: '无效的队伍配置' }
      if (memberIds.length > this.maxTeamSize) {
        return { success: false, message: `队伍人数超出上限（最多${this.maxTeamSize}人）` }
      }
      const validIds = memberIds.filter(id => this.sectMembers.some(m => m.id === id))
      if (validIds.length !== memberIds.length) {
        return { success: false, message: '存在无效的宗门成员' }
      }
      this.teamMembers = [...validIds]
      this.queueSave()
      return { success: true, message: '队伍配置成功' }
    },
    // 添加成员到队伍
    addToTeam(memberId) {
      if (this.teamMembers.length >= this.maxTeamSize) {
        return { success: false, message: `队伍已满（最多${this.maxTeamSize}人）` }
      }
      if (!this.sectMembers.some(m => m.id === memberId)) {
        return { success: false, message: '成员不在宗门中' }
      }
      if (this.teamMembers.includes(memberId)) {
        return { success: false, message: '成员已在队伍中' }
      }
      this.teamMembers.push(memberId)
      this.queueSave()
      return { success: true, message: '添加成功' }
    },
    // 从队伍移除成员
    removeFromTeam(memberId) {
      const index = this.teamMembers.indexOf(memberId)
      if (index === -1) return { success: false, message: '成员不在队伍中' }
      this.teamMembers.splice(index, 1)
      this.queueSave()
      return { success: true, message: '移除成功' }
    },
    // 获取队伍成员详情
    getTeamMembersDetail() {
      return this.teamMembers.map(id => this.sectMembers.find(m => m.id === id)).filter(Boolean)
    },
    // 获取队伍总Build强度（含宗派共鸣加成）
    getTeamTotalBuild() {
      const team = this.getTeamMembersDetail()
      const baseTotal = team.reduce((sum, member) => {
        return sum + this.getCharacterBuildStrength(member)
      }, 0)
      // 应用宗派共鸣战力加成
      const resonanceMultiplier = getResonanceBuildMultiplier(team)
      return Math.round(baseTotal * resonanceMultiplier)
    },
    // 获取单个角色的Build强度
    // 平衡修复（v2）：原公式装备占 60%，但装备评分被小数值百分比词条（critRate/combatBoost 等
    // value 仅 0.05~0.3 的词条每条 × 300 分）虚高堆分，导致 build 133% 的玩家实际攻击力不够破防。
    // 现调整：人物基础属性（attack/health/defense/speed）占 55%，装备占 45%，
    // 让 build 更忠实反映"能造成多少伤害/能扛多久"，而非"堆了多少词条"。
    getCharacterBuildStrength(character) {
      if (!character) return 0
      if (character.heroProgression) return Math.round(scoreHeroGear(character, computePetMultiplier))
      const effStats = getEffectiveBaseStats(character)
      const ts = character.talentStats || {}
      // 主属性权重提高：attack 从 5→8、health 从 0.5→0.8、defense 从 3→5、speed 从 8→12
      const charBaseScore = ((effStats.attack || 0) + (ts.attack || 0)) * 8 +
                        ((effStats.health || 0) + (ts.health || 0)) * 0.8 +
                        ((effStats.defense || 0) + (ts.defense || 0)) * 5 +
                        ((effStats.speed || 0) + (ts.speed || 0)) * 12
      let equipScore = 0
      const artifacts = character.equippedArtifacts || {}
      Object.values(artifacts).forEach(eq => {
        if (!eq) return
        equipScore += calculateEquipmentScore(eq)
      })
      let petScore = 0
      if (character.equippedPet) {
        const ca = character.equippedPet.combatAttributes || {}
        // 扁平属性贡献
        petScore = (ca.attack || 0) * 8 + (ca.health || 0) * 0.8 + (ca.defense || 0) * 5 + (ca.speed || 0) * 12
        // 百分比倍率贡献：实战中 petMult 乘在 (基础+装备+灵宠扁平) 之上，故 Build 也应乘 (charBaseScore + equipScore)
        // 修复：原仅乘 charBaseScore（裸属性），后期装备分远大于裸属性，灵宠对 Build 拉动被严重低估
        const petMult = computePetMultiplier(character.equippedPet)
        petScore += (charBaseScore + equipScore) * (petMult - 1)
      }
      let setScore = 0
      const activeSets = getActiveSetBonuses(artifacts)
      for (const sb of activeSets) {
        if (sb.count >= 2) setScore += 200
        if (sb.count >= 3) setScore += 100
        if (sb.count >= 4) setScore += 200
        if (sb.count >= 5) setScore += 300
      }
      let skillScore = 0
      const skills = character.skills || []
      for (const skill of skills) {
        const effect = skill.effect || {}
        if (skill.type === 'passive') {
          if (effect.stat === 'attack') skillScore += (effect.value || 0) * 1000
          if (effect.stat === 'health') skillScore += (effect.value || 0) * 500
          if (effect.stat === 'defense') skillScore += (effect.value || 0) * 800
          if (effect.stat === 'speed') skillScore += (effect.value || 0) * 1200
          if (effect.armorPenetration) skillScore += effect.armorPenetration * 800
          if (effect.damagePercent) skillScore += effect.damagePercent * 500
          if (effect.finalDamageReduce) skillScore += effect.finalDamageReduce * 600
          if (effect.vampireRate) skillScore += effect.vampireRate * 400
        } else {
          if (effect.damagePercent) skillScore += effect.damagePercent * 200
          if (effect.stat === 'attack') skillScore += (effect.value || 0) * 400
          if (effect.stat === 'defense') skillScore += (effect.value || 0) * 300
        }
      }
      const characterPower = charBaseScore + skillScore + petScore * 0.5
      const equipmentPower = equipScore + setScore
      // 人物占 55%（原 40%），装备占 45%（原 60%）
      const totalPower = characterPower * 0.55 + equipmentPower * 0.45
      const levelMult = 1 + ((character.level || 1) - 1) * 0.02
      return Math.round(totalPower * levelMult)
    },
    // 角色升级
    levelUpCharacter(memberId) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      const requiredExp = calculateLevelExp(member.level)
      if (member.maxExperience !== requiredExp) {
        member.maxExperience = requiredExp
      }
      if (member.experience < member.maxExperience) {
        return { success: false, message: '经验不足' }
      }
      // 防御性校验：baseStats 异常（全0/缺失/被回填为玩家默认值）时先按 templateId 重算，
      // 否则乘法复利会把 0 永久保留，或从 10/100/5/10 低基数成长导致「二十几级仍很低」。
      if (isMemberBaseStatsAbnormal(member)) {
        recalculateMemberBaseStats(member)
      }
      member.level++
      member.experience -= member.maxExperience
      member.maxExperience = calculateLevelExp(member.level)
      // 成长公式统一走 GROWTH_RATE × starCfg.growthRate，避免内联硬编码与 characters.js 重复
      const growth = characterStarConfig[member.star]?.growthRate || 1
      member.baseStats.attack = Math.round(member.baseStats.attack * (1 + GROWTH_RATE.attack * growth))
      member.baseStats.health = Math.round(member.baseStats.health * (1 + GROWTH_RATE.health * growth))
      member.baseStats.defense = Math.round(member.baseStats.defense * (1 + GROWTH_RATE.defense * growth))
      member.baseStats.speed = Math.round(member.baseStats.speed * (1 + GROWTH_RATE.speed * growth))
      this.queueSave()
      return { success: true, message: `${member.name}升级到${member.level}级！` }
    },
    // 给角色装备物品
    equipCharacterArtifact(memberId, artifact, slot) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      const candidates = bagEquipment(this, slot)
      const item = candidates.find(i => i === artifact) || candidates.find(i => i.id != null && i.id === artifact?.id)
      if (!item) return { success: false, message: '该装备不在背包中或部位不匹配' }
      this.items.splice(this.items.indexOf(item), 1)
      if (!member.equippedArtifacts) member.equippedArtifacts = {}
      const oldArtifact = member.equippedArtifacts[slot]
      if (oldArtifact) {
        this.items.push(oldArtifact)
      }
      member.equippedArtifacts[slot] = item
      this.queueSave()
      return { success: true, message: '装备成功' }
    },
    // 给角色卸下装备
    unequipCharacterArtifact(memberId, slot) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      if (!member.equippedArtifacts || !member.equippedArtifacts[slot]) {
        return { success: false, message: '该槽位没有装备' }
      }
      const artifact = member.equippedArtifacts[slot]
      member.equippedArtifacts[slot] = null
      this.items.push(artifact)
      this.queueSave()
      return { success: true, message: '卸下成功' }
    },
    // 角色获得经验
    addCharacterExperience(memberId, amount) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      if (member.heroProgression) {
        const added = gainHeroExperience(member.heroProgression, amount)
        syncHeroStats(member)
        return { success: added > 0, message: added ? `获得${added}经验` : '本境修为已满' }
      }
      member.experience += amount
      let result = { success: true, message: `获得${amount}经验` }
      while (member.experience >= member.maxExperience) {
        const levelResult = this.levelUpCharacter(memberId)
        if (levelResult.success) {
          result = levelResult
        } else {
          break
        }
      }
      return result
    },
    // 从公共池分配修为给角色
    allocateCultivationToMember(memberId, amount) {
      const numAmount = Math.floor(Number(amount))
      if (!Number.isFinite(numAmount) || numAmount <= 0) {
        return { success: false, message: '无效的修为数量' }
      }
      // 防御：历史脏数据可能让 cultivationPool 残留小数（如 14171.264），
      // 分配时把池子也取整，避免把小数塞进 member.experience。
      if (!Number.isInteger(this.cultivationPool)) {
        this.cultivationPool = Math.floor(this.cultivationPool || 0)
      }
      if (!this.cultivationPool || this.cultivationPool < numAmount) {
        return { success: false, message: '公共修为池不足' }
      }
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) {
        return { success: false, message: '成员不存在' }
      }
      if (member.heroProgression) {
        const added = gainHeroExperience(member.heroProgression, numAmount)
        if (!added) return { success: false, message: '本境修为已满' }
        this.cultivationPool -= added
        syncHeroStats(member)
        this.queueSave()
        return { success: true, message: `已分配 ${added} 修为` }
      }
      if (!member.level) member.level = 1
      if (!member.experience) member.experience = 0
      // baseStats 异常时按 templateId 重算（而非回填玩家默认值 10/100/5/10，
      // 否则 5 星角色从低基数成长，二十几级仍远低于正常 1 级数值）
      if (isMemberBaseStatsAbnormal(member)) {
        recalculateMemberBaseStats(member)
      }
      this.cultivationPool -= numAmount
      member.experience += numAmount
      let levelsGained = 0
      let breakthroughCount = 0
      let safetyCounter = 0
      const MAX_LEVEL = 999
      while (safetyCounter < 200) {
        safetyCounter++
        const requiredExp = calculateLevelExp(member.level)
        if (member.experience < requiredExp) break
        if (member.level >= MAX_LEVEL) break
        const nextLevel = member.level + 1
        // 突破检查：材料不足时仍然允许升级，但不消耗材料、不计入突破次数
        let didBreakthrough = false
        if (member.level % 9 === 0 && member.level > 0) {
          const breakthroughCost = calculateBreakthroughCost(member.level)
          if (this.spiritStones >= breakthroughCost.spiritStones) {
            let hasAllMaterials = true
            if (breakthroughCost.materials && breakthroughCost.materials.length > 0) {
              for (const mat of breakthroughCost.materials) {
                const matCount = this.materials.filter(m => m.id === mat.id).length
                if (matCount < mat.amount) {
                  hasAllMaterials = false
                  break
                }
              }
            }
            if (hasAllMaterials) {
              this.spiritStones -= breakthroughCost.spiritStones
              if (breakthroughCost.materials && breakthroughCost.materials.length > 0) {
                for (const mat of breakthroughCost.materials) {
                  let remaining = mat.amount
                  for (let i = this.materials.length - 1; i >= 0 && remaining > 0; i--) {
                    if (this.materials[i].id === mat.id) {
                      this.materials.splice(i, 1)
                      remaining--
                    }
                  }
                }
              }
              // 真正执行突破：递增 member.breakThrough、×1.2 数值、发放新技能
              // 复用 breakThroughCharacter 统一逻辑（材料/灵石已在上方扣除，此处不重复扣）
              if ((member.breakThrough || 0) < 5) {
                const r = this.breakThroughCharacter(member.id)
                if (r && r.success) {
                  breakthroughCount++
                  didBreakthrough = true
                }
              } else {
                // 已封顶：仅计次数提示
                breakthroughCount++
                didBreakthrough = true
              }
            }
          }
        }
        member.experience -= requiredExp
        member.level = nextLevel
        member.maxExperience = calculateLevelExp(member.level)
        const growth = characterStarConfig[member.star]?.growthRate || 1
        member.baseStats.attack = Math.round(member.baseStats.attack * (1 + GROWTH_RATE.attack * growth))
        member.baseStats.health = Math.round(member.baseStats.health * (1 + GROWTH_RATE.health * growth))
        member.baseStats.defense = Math.round(member.baseStats.defense * (1 + GROWTH_RATE.defense * growth))
        member.baseStats.speed = Math.round(member.baseStats.speed * (1 + GROWTH_RATE.speed * growth))
        levelsGained++
      }
      this.queueSave()
      let message = `成功分配 ${numAmount} 修为给 ${member.name}`
      if (levelsGained > 0) {
        message += `，升级 ${levelsGained} 级`
        if (breakthroughCount > 0) {
          message += `（突破 ${breakthroughCount} 次大境界）`
        }
      }
      return {
        success: true,
        message,
        levelsGained,
        breakthroughCount,
        newLevel: member.level
      }
    },
    // 回炉重造（升星）：80级后可升星到下一级
    rebirthCharacter(memberId) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      if (!member.star) member.star = 3
      if (member.level < 80) {
        return { success: false, message: '角色需达到80级才能回炉重造' }
      }
      if (member.star >= 5) {
        return { success: false, message: '五星角色已达最高星级' }
      }
      const result = rebirthCharacter(member)
      if (!result.success) {
        return { success: false, message: result.message }
      }
      // 保存突破次数（回炉重造保留突破数据）
      const savedBreakThrough = member.breakThrough || 0
      // 应用新的基础属性和天赋值
      member.talentValue = result.newTalent
      member.baseStats = result.newBaseStats
      member.star = result.newStar
      member.effortValue = 0
      // 恢复突破次数
      member.breakThrough = savedBreakThrough
      member.experience = 0
      member.level = 1
      member.maxExperience = calculateLevelExp(1)
      this.queueSave()
      return {
        success: true,
        message: `${member.name}回炉重造成功！晋升${member.star}星，天赋值 ${result.oldTalent} → ${result.newTalent}`,
        oldStar: result.oldStar,
        newStar: result.newStar,
        oldTalent: result.oldTalent,
        newTalent: result.newTalent,
        inheritedBonus: result.inheritedBonus
      }
    },
    // ===== GM 工具：直接修改出战角色数据 =====
    // 供 GM 工具首页「出战角色编辑」使用，绕过正常升级/突破流程，直接覆写字段。
    // changes 支持：level, breakThrough, effortValue, baseStats{attack,health,defense,speed}, experience, star
    gmModifyTeamMember(memberId, changes) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      const before = { level: member.level, breakThrough: member.breakThrough, effortValue: member.effortValue }
      try {
        if (typeof changes.level === 'number' && changes.level >= 1 && changes.level <= 9999) {
          member.level = Math.floor(changes.level)
          member.maxExperience = calculateLevelExp(member.level)
        }
        if (typeof changes.breakThrough === 'number') {
          member.breakThrough = Math.max(0, Math.min(5, Math.floor(changes.breakThrough)))
        }
        if (typeof changes.effortValue === 'number' && changes.effortValue >= 0) {
          member.effortValue = Math.floor(changes.effortValue)
        }
        if (typeof changes.experience === 'number' && changes.experience >= 0) {
          member.experience = Math.floor(changes.experience)
        }
        if (typeof changes.star === 'number' && [3, 4, 5].includes(changes.star)) {
          member.star = changes.star
        }
        if (changes.baseStats && typeof changes.baseStats === 'object') {
          if (!member.baseStats) member.baseStats = {}
          for (const k of ['attack', 'health', 'defense', 'speed']) {
            if (typeof changes.baseStats[k] === 'number' && changes.baseStats[k] >= 0) {
              member.baseStats[k] = Math.floor(changes.baseStats[k])
            }
          }
        }
        // 修复异常 baseStats（全 0 或负值）
        if (isMemberBaseStatsAbnormal(member)) {
          recalculateMemberBaseStats(member)
        }
        this.characterStatsVersion++
        this.queueSave()
        return {
          success: true,
          message: `${member.name} 数据已修改：等级 ${before.level}→${member.level}，突破 ${before.breakThrough}→${member.breakThrough}，努力值 ${before.effortValue}→${member.effortValue}`,
          before,
          after: { level: member.level, breakThrough: member.breakThrough, effortValue: member.effortValue }
        }
      } catch (e) {
        return { success: false, message: '修改失败：' + e.message }
      }
    },
    // GM 工具：重算指定角色的 baseStats（按 templateId + level + breakThrough 重新走成长公式）
    gmRecalcMemberStats(memberId) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      const before = { ...member.baseStats }
      recalculateMemberBaseStats(member)
      this.characterStatsVersion++
      this.queueSave()
      return {
        success: true,
        message: `${member.name} 基础属性已重算`,
        before,
        after: { ...member.baseStats }
      }
    },
    // ===== 化器成灵：将 +8 及以上仙品/神品装备的 1/3 基础数值永久加成到人物 =====
    // 2.2.1 调整：
    //   1) 100% 必成功（不再有失败/保底概率）；强化难度差异已下放到装备强化系统本身
    //   2) 装备门槛由 +12 放宽至 +8（含专属装备 +8~+15），让中后期玩家更易参与
    transmuteEquipmentToSpirit(memberId, equipmentId) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }

      // 在背包 items 中查找装备
      const idx = this.items.findIndex(i => (i.id === equipmentId || i._id === equipmentId) && isEquipmentItem(i))
      if (idx < 0) return { success: false, message: '装备不存在或已被装备' }
      const equip = this.items[idx]

      // 校验：强化等级 >= 8（普通装备 +8~+12，专属装备 +8~+15）
      const enhanceLevel = equip.enhanceLevel || 0
      if (enhanceLevel < 8) {
        return { success: false, message: '仅可选择强化 +8 及以上的装备' }
      }
      // 校验：仙品(legendary) 或 神品(mythic)
      const rarity = equip.rarity || equip.quality
      if (rarity !== 'legendary' && rarity !== 'mythic') {
        return { success: false, message: '仅可选择仙品或神品装备' }
      }

      // 计算灵石消耗：仙品+12=50万，神品+12=100万，每级 ×1.5
      const overLevel = Math.max(0, enhanceLevel - 12)
      const baseCost = rarity === 'legendary' ? 500000 : 1000000
      const stoneCost = Math.floor(baseCost * Math.pow(1.5, overLevel))
      if ((this.spiritStones || 0) < stoneCost) {
        return { success: false, message: `灵石不足，需要 ${stoneCost.toLocaleString()} 灵石` }
      }

      // 扣除灵石
      this.spiritStones -= stoneCost

      // 100% 成功：计算 1/3 基础数值加成
      const stats = equip.stats || {}
      const bonus = { attack: 0, health: 0, defense: 0, speed: 0 }
      if (typeof stats.attack === 'number') bonus.attack = Math.floor(stats.attack / 3)
      if (typeof stats.health === 'number') bonus.health = Math.floor(stats.health / 3)
      if (typeof stats.defense === 'number') bonus.defense = Math.floor(stats.defense / 3)
      if (typeof stats.speed === 'number') bonus.speed = Math.floor(stats.speed / 3)

      // 累加到人物永久加成和基础属性（复用丹药的 permanentBonuses 机制）
      if (!member.permanentBonuses) member.permanentBonuses = { attack: 0, health: 0, defense: 0, speed: 0 }
      if (!member.baseStats) member.baseStats = { attack: 10, health: 100, defense: 5, speed: 10 }
      const bonusLines = []
      Object.entries(bonus).forEach(([stat, val]) => {
        if (val > 0) {
          member.permanentBonuses[stat] = (member.permanentBonuses[stat] || 0) + val
          member.baseStats[stat] = (member.baseStats[stat] || 0) + val
          bonusLines.push(`${stat}+${val}`)
        }
      })

      // 消耗装备：从 items 中移除
      this.items.splice(idx, 1)

      this.queueSave()
      return {
        success: true,
        message: `化器成灵成功！${equip.name} 已融入 ${member.name}，永久加成：${bonusLines.join('、')}`,
        consumed: true,
        bonus,
        bonusLines,
        stoneCost
      }
    },
    // 更新角色头像
    updateCharacterAvatar(memberId, avatarData) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      member.avatar = avatarData
      this.queueSave()
      return { success: true, message: '头像更新成功' }
    },
    // 给角色装备灵宠（排他：同一灵宠按 uid/id 同时只能被一个角色装备）
    equipCharacterPet(memberId, pet) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      if (!pet || pet.type !== 'pet') return { success: false, message: '目标不是灵宠' }
      const petKey = (p) => p && (p.uid || p.id)
      const targetKey = petKey(pet)
      // 排他性：若该灵宠已被其他角色装备，先从其他角色卸下（不回背包，避免同一灵宠被两个角色同时持有）
      this.sectMembers.forEach(m => {
        if (m.id !== memberId && m.equippedPet && (petKey(m.equippedPet) === targetKey || m.equippedPet === pet)) {
          m.equippedPet = null
        }
      })
      // 卸下当前角色旧灵宠（归还背包）
      if (member.equippedPet) {
        this.items.push(member.equippedPet)
      }
      // 从背包移除该灵宠（按 uid/id 精确匹配，清除历史上可能重复的同 id 条目）
      // 修复：原 p.uid === pet.uid 在灵宠无 uid 字段时 undefined===undefined 恒为 true，
      // 导致 while 循环清空整个背包灵宠。改用 petKey 比较（uid 缺失时回退 id）
      let petIndex
      while ((petIndex = this.items.findIndex(p => p.type === 'pet' && petKey(p) === targetKey)) !== -1) {
        this.items.splice(petIndex, 1)
      }
      member.equippedPet = pet
      this.queueSave()
      return { success: true, message: `${pet.name} 已装备给 ${member.name}` }
    },
    // 给角色卸下灵宠
    unequipCharacterPet(memberId) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      if (!member.equippedPet) return { success: false, message: '该角色没有装备灵宠' }
      const pet = member.equippedPet
      // 防御：若背包中已存在同一灵宠（理论不应发生），避免重复持有
      // 修复：原 p.uid===pet.uid 在无 uid 时恒为 true，导致已存在其他灵宠时误判已存在而漏 push
      const pKey = (p) => p && (p.uid || p.id)
      const targetKey = pKey(pet)
      const alreadyInBag = this.items.some(p => p.type === 'pet' && pKey(p) === targetKey)
      if (!alreadyInBag) this.items.push(pet)
      member.equippedPet = null
      this.queueSave()
      return { success: true, message: `${pet.name} 已卸下` }
    },
    // 以角色实际战力排序，计入等级衰减、灵纹、套装和专属效果。
    characterGearOptions(memberId, slot) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return []
      const current = member.equippedArtifacts?.[slot]
      const score = item => member.heroProgression
        ? scoreHeroGear({ ...member, equippedArtifacts: { ...member.equippedArtifacts, [slot]: item } }, computePetMultiplier)
        : calculateEquipmentScore(item)
      const baseline = score(current)
      return bagEquipment(this, slot).map(item => ({item, gain: score(item) - baseline, score: calculateEquipmentScore(item)}))
        .sort((a,b) => b.gain - a.gain || b.score - a.score)
    },
    previewCharacterGear(memberId, preserve = true) {
      const member = this.sectMembers.find(m=>m.id===memberId)
      return member?.heroProgression ? planGear(member, slot=>bagEquipment(this,slot),computePetMultiplier,preserve) : {}
    },
    applyGearSnapshot(memberId, snapshot) {
      const member = this.sectMembers.find(m=>m.id===memberId)
      if (!member || !snapshot) return {success:false,message:'未找到装备方案'}
      const gear = {...member.equippedArtifacts}
      const conflicts = [], returned = [], taken = new Set(), seen = new Set()
      for (const [slot,id] of Object.entries(snapshot)) {
        if (!Object.hasOwn(gearSlotNames,slot) || (id!=null && seen.has(id))) return {success:false,message:'装备方案部位或物品重复'}
        seen.add(id)
        const current = gear[slot]
        if ((current?.id ?? null) === id) continue
        if (current?.locked) { conflicts.push(`${gearSlotNames[slot]}已锁定`); continue }
        const item = id==null ? null : bagEquipment(this,slot).find(i=>i.id===id)
        if (id!=null && !item) { conflicts.push(`${gearSlotNames[slot]}缺失或被占用`); continue }
        if (item) taken.add(item)
        if (current) returned.push(current)
        gear[slot] = item
      }
      if (conflicts.length) return {success:false,message:conflicts.join('、')}
      this.items = this.items.filter(item=>!taken.has(item)).concat(returned)
      member.equippedArtifacts = gear
      this.queueSave()
      return {success:true,message:`已为${member.name}切换装备，换上 ${taken.size} 件`}
    },
    autoEquipCharacter(memberId, preserve = true) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      if (!member.equippedArtifacts) member.equippedArtifacts = {}
      if (member.heroProgression) {
        const plan = this.previewCharacterGear(memberId,preserve)
        if (!Object.keys(plan).length) return {success:false,message:'当前条件下没有可提升的装备'}
        return this.applyGearSnapshot(memberId,Object.fromEntries(Object.entries(plan).map(([slot,item])=>[slot,item.id])))
      }
      let equippedCount = 0
      for (const slot of Object.keys(equipmentSlots)) {
        const current = member.equippedArtifacts[slot]
        if (current?.locked) continue
        const best = this.characterGearOptions(memberId, slot)[0]
        if (!best || best.gain < 0 || (current && best.gain === 0 && best.score <= calculateEquipmentScore(current))) continue
        if (this.equipCharacterArtifact(memberId, best.item, slot).success) equippedCount++
      }
      if (!equippedCount) return { success: false, message: '背包中没有可提升的装备，已锁定的部位不会自动替换' }
      return { success: true, message: `已为 ${member.name} 自动装备 ${equippedCount} 件装备` }
    },
    // 一键卸下角色所有装备（仅装备，不含灵宠——灵宠需单独卸下）
    autoUnequipCharacter(memberId) {
      const member = this.sectMembers.find(m => m.id === memberId)
      if (!member) return { success: false, message: '成员不存在' }
      if (!member.equippedArtifacts) return { success: false, message: '该角色没有装备' }
      let unequippedCount = 0
      for (const slot in member.equippedArtifacts) {
        const artifact = member.equippedArtifacts[slot]
        if (artifact) {
          this.items.push(artifact)
          member.equippedArtifacts[slot] = null
          unequippedCount++
        }
      }
      // 注意：灵宠不在此处理，需通过 unequipCharacterPet 单独卸下，
      // 避免一键卸下装备时把灵宠也一起卸掉。
      this.queueSave()
      return { success: true, message: `已卸下 ${member.name} 的 ${unequippedCount} 件装备` }
    },
    // 灵兽放生（报恩返还培养素养 + 素材 + 升星碎片）
    releasePet(petUid) {
      const pKey = (p) => p && (p.uid || p.id)
      const petIndex = this.items.findIndex(i => i.type === 'pet' && pKey(i) === petUid)
      if (petIndex === -1) return { success: false, message: '灵宠不存在' }
      const pet = this.items[petIndex]
      const targetKey = pKey(pet)
      // 检查是否为出战灵宠
      if (this.activePet && pKey(this.activePet) === targetKey) {
        return { success: false, message: '出战中的灵宠无法放生，请先收回' }
      }
      // 检查是否被宗门成员装备
      for (const m of this.sectMembers) {
        if (m.equippedPet && pKey(m.equippedPet) === targetKey) {
          return { success: false, message: `${m.name}正在装备该灵宠，无法放生` }
        }
      }
      const rarityReturnMap = {
        divine: 100,
        celestial: 60,
        mystic: 35,
        spiritual: 20,
        mortal: 10
      }
      const returnAmount = (rarityReturnMap[pet.rarity] || 5) + (pet.level || 1) * 2 + (pet.star || 0) * 5
      this.petEssence += returnAmount
      // 返还升星碎片（根据星级返还）
      const fragmentReturn = (pet.star || 0) * 2 + Math.floor((rarityReturnMap[pet.rarity] || 5) / 10)
      this.petFragments += fragmentReturn
      this.items.splice(petIndex, 1)
      this.queueSave()
      return { success: true, message: `${pet.name}感恩离去，留下了 ${returnAmount} 灵宠精华、${fragmentReturn} 升星碎片作为报恩`, returnAmount }
    }
  }
})
import { attachBook, rollOrb } from '../plugins/orbit.js'
