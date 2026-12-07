// 开发/测试用：五角色满级完美存档注入器
// ------------------------------------------------------------
// 用途：一键构造「五主角全部满级（60级·金仙）+ 账号满境界（大罗九重）+ 毕业装备 + 满培养神品灵宠 + 海量资源」
// 的测试存档，写入当前主档并保存到指定槽位，供联调、数值验证、UI 走查使用。
//
// 设计要点：
// - 全部数值走游戏自身的成长/掉落公式（syncHeroStats、混沌界神品掉落口径、灵宠升级/升星复利），
//   不手拍脑袋数字，保证注入档与真实毕业档同量级，migrate/validateData 天然兼容。
// - 仅开发环境通过 main.js 动态 import 挂到 window.__injectPerfectSave，生产包零开销。
// - 默认写入槽位 4，避开玩家常用的 1~3 号槽与 5 号保留备份槽。
//
// 用法（dev 启动后浏览器控制台）：
//   await __injectPerfectSave()            // 注入并保存到槽位 4
//   await __injectPerfectSave({ slot: 3 }) // 指定槽位
//   await __injectPerfectSave({ slot: null }) // 只写主档，不占槽位

import { usePlayerStore } from '../stores/player'
import { createHeroRoster, syncHeroStats, syncHeroSkills, getHeroLevelExperience, HERO_REALMS } from '../plugins/heroProgression'
import { SKILL_SLOT_COUNT } from '../plugins/skillSlots'
import { heroGear } from '../plugins/heroGear'
import { getRealmName, getRealmLength } from '../plugins/realm'
import { getEquipmentDropLevel, getEquipmentRequiredLevel, affixPool, rarityConfig } from '../plugins/buildSystem'
import { runes as runePool, getSocketsByRarity } from '../plugins/runes'
import { COMBOS } from '../plugins/combos'
import { INSIGHTS } from '../plugins/buildDepth'
import { zones } from '../plugins/zones'
import { equipmentNameParts, petNameParts, petDescriptions, petRarities } from '../plugins/gacha'

const ALL_SLOTS = ['head', 'body', 'legs', 'feet', 'shoulder', 'hands', 'wrist', 'necklace', 'ring1', 'ring2', 'belt', 'artifact']
const TOP_ZONE = zones.find(z => z.id === 'chaos_realm')
const TOP_DIFFICULTY = 12 // 混沌界最高难度档口径：ilvl 封顶 11、需求等级封顶 55
const MYTHIC_MULT = 7   // 与 useIdleSystem 掉落口径 RARITY_MULT.mythic 一致
const ENHANCE_MULT = Math.pow(1.2, 12)

// 各职业毕业灵纹（3 槽同元素，吃满 2 对共鸣）
const ROLE_RUNES = {
  vanguard: ['rune_fire_atk', 'rune_fire_crit', 'rune_fire_atk'],
  blade: ['rune_fire_atk', 'rune_fire_crit', 'rune_fire_atk'],
  herb: ['rune_water_hp', 'rune_water_heal', 'rune_water_hp'],
  shield: ['rune_metal_def', 'rune_metal_pen', 'rune_metal_def'],
  tactician: ['rune_metal_def', 'rune_metal_pen', 'rune_metal_def']
}
// 各职业毕业命纹（一周目满级 2 槽）
const ROLE_SIGILS = {
  'shen-zhaoxue': ['force', 'coldedge'],
  'zhu-hongling': ['force', 'ember'],
  'wen-qingheng': ['aid', 'comrade'],
  'pei-zhenyue': ['opening', 'rockheart'],
  'xie-guanxing': ['startrack', 'tempo']
}
const ROLE_TALENT = { vanguard: 'mastery', blade: 'mastery', herb: 'origin', shield: 'origin', tactician: 'mastery' }

let uidSeq = 0
const uid = prefix => `${prefix}_${Date.now().toString(36)}_${(++uidSeq).toString(36)}`

// 完美词条：该部位可用词条中按类别 tier 取前 5 条，全部 T1 顶值（中点 ×2.0 ×1.08，与 buildSystem 档位公式一致）
function perfectAffixes(slot) {
  const available = affixPool.filter(a => a.slots.includes(slot))
  available.sort((a, b) => b.tier - a.tier || (b.baseRange[0] + b.baseRange[1]) - (a.baseRange[0] + a.baseRange[1]))
  return available.slice(0, 5).map(a => {
    const mid = (a.baseRange[0] + a.baseRange[1]) / 2
    return {
      id: a.id, name: a.name, stat: a.stat,
      value: Math.round(mid * 2.0 * 1.08 * 1000) / 1000,
      valueType: a.valueType, tier: a.tier, qualityTier: 1
    }
  })
}

function makeRune(id) {
  const def = runePool.find(r => r.id === id)
  return def ? { ...def, uid: uid(def.id) } : null
}

// 毕业装备：混沌界最高难神品掉落口径 + 满强化 +12 + T1 词条 + 3 槽毕业灵纹
// heroSet：传 heroGear 条目时，套装部位带 setId，本命法宝部位带 legendaryEffect
export function perfectEquipment(slot, { idPrefix, heroSet = null, genericSetId = null } = {}) {
  const isSetPiece = heroSet && heroSet.pieces.includes(slot)
  const isLegendary = heroSet && heroSet.legendary.slot === slot
  const setId = isSetPiece ? heroSet.id : (isLegendary ? null : genericSetId)
  const nameBase = (equipmentNameParts[slot] || ['无名'])[0]
  const name = isLegendary ? heroSet.legendary.name
    : isSetPiece ? `${heroSet.name}·${nameBase}`
    : `${nameBase}·${rarityConfig.mythic.name}`
  const attack = Math.floor(TOP_ZONE.recommendedStats.attack * 0.22 * MYTHIC_MULT * ENHANCE_MULT)
  const health = Math.floor(TOP_ZONE.recommendedStats.health * 0.16 * MYTHIC_MULT * ENHANCE_MULT)
  const defense = Math.floor(TOP_ZONE.recommendedStats.attack * 0.13 * MYTHIC_MULT * ENHANCE_MULT)
  return {
    id: uid(`eq_${idPrefix}_${slot}`),
    type: 'equipment',
    slot,
    name,
    quality: 'mythic',
    rarity: 'mythic',
    qualityInfo: { name: rarityConfig.mythic.name, color: rarityConfig.mythic.color },
    ilvl: getEquipmentDropLevel(TOP_ZONE.id, TOP_DIFFICULTY),
    dropZoneId: TOP_ZONE.id,
    dropDifficulty: TOP_DIFFICULTY,
    requiredLevel: getEquipmentRequiredLevel(TOP_ZONE.id, TOP_DIFFICULTY, 12),
    sockets: getSocketsByRarity('mythic'),
    runes: [],
    boundSkillId: null,
    corrupted: false,
    isExclusive: false,
    stats: { attack, health, defense, speed: Math.floor(8 * MYTHIC_MULT) },
    affixes: perfectAffixes(slot),
    setId,
    ...(isLegendary && { legendaryEffect: heroSet.legendary.id }),
    enhanceLevel: 12,
    value: Math.floor(50 * TOP_DIFFICULTY * MYTHIC_MULT)
  }
}

// 满培养神品灵宠：混沌界神品掉落基础值 × 升星 5 次（2%/星）× 升级 79 次（4%/级），与 upgradePet/evolvePet 公式一致
export function perfectPet(nameIdx) {
  const idx = nameIdx % petNameParts.length
  const templateId = `pet_kind_${String(idx + 1).padStart(2, '0')}`
  const level = 80
  const star = 5
  const flatMult = Math.pow(1.02, star) * Math.pow(1.04, level - 1)
  const rateAdd = 0.02 * star + 0.04 * (level - 1)
  const zAtk = TOP_ZONE.recommendedStats.attack
  const zHp = TOP_ZONE.recommendedStats.health
  const flat = v => Math.floor(v * flatMult)
  const rate = v => Math.min(1, v + rateAdd)
  const id = uid(`pet_${templateId}`)
  return {
    id, uid: id,
    name: `${petNameParts[idx]}·${petRarities.divine.name}`,
    type: 'pet',
    description: petDescriptions[0],
    rarity: 'divine',
    level, star, templateId, currentSkin: 0,
    combatAttributes: {
      attack: flat(zAtk * 0.16 * 5),
      defense: flat(zAtk * 0.09 * 5),
      health: flat(zHp * 0.09 * 5),
      speed: flat(6 * 5),
      critRate: rate(0.25), comboRate: rate(0.25), counterRate: rate(0.2),
      stunRate: rate(0.2), dodgeRate: rate(0.25), vampireRate: rate(0.2),
      critResist: rate(0.2), comboResist: rate(0.2), counterResist: rate(0.2),
      stunResist: rate(0.2), dodgeResist: rate(0.2), vampireResist: rate(0.2),
      healBoost: rateAdd, critDamageBoost: rateAdd, critDamageReduce: rateAdd,
      finalDamageBoost: rateAdd, finalDamageReduce: rateAdd, combatBoost: rateAdd, resistanceBoost: rateAdd
    }
  }
}

// 五主角满级：60 级金仙、经验满（可转生）、天赋/第二天赋/参悟/命纹全齐、毕业套装 + 本命法宝 + 满培养灵宠
export function maxHero(member, index) {
  const lastLevel = HERO_REALMS.length * 6
  member.heroProgression = {
    level: lastLevel,
    experience: getHeroLevelExperience(lastLevel),
    unlockedRealm: HERO_REALMS.length - 1,
    cycle: 1,
    natalBranch: null,
    sigils: ROLE_SIGILS[member.templateId] || ['force', 'tempo'],
    talent: ROLE_TALENT[member.role] || 'mastery',
    talent2: 'heng',
    insights: Object.fromEntries(INSIGHTS.filter(i => i.hero === member.templateId).map(i => [i.skill, 'a'])),
    highestSkinRealm: HERO_REALMS.length - 1
  }
  member.star = 5
  member.breakThrough = 5
  syncHeroStats(member)
  syncHeroSkills(member, -1)
  // 毕业技能配置：SKILL_SLOT_COUNT 个最高阶主动 + 4 个最高阶被动
  member.equippedSkills = member.skills.filter(s => s.type === 'active').slice(-SKILL_SLOT_COUNT).map(s => s.id)
  member.equippedPassives = member.skills.filter(s => s.type === 'passive').slice(-4).map(s => s.id)
  // 毕业装备：本命 4 件套 + 本命法宝 + 其余部位神品
  const set = heroGear.find(s => s.hero === member.templateId)
  member.equippedArtifacts = {}
  for (const slot of ALL_SLOTS) {
    const eq = perfectEquipment(slot, { idPrefix: member.templateId, heroSet: set })
    eq.runes = (ROLE_RUNES[member.role] || ROLE_RUNES.vanguard).map(makeRune)
    member.equippedArtifacts[slot] = eq
  }
  member.equippedPet = perfectPet(index + 1)
}

// 构造并注入完美存档。slot 默认 4；传 null 只写主档不占槽位。
export async function injectPerfectSave({ slot = 4, name = '完美测试档' } = {}) {
  const store = usePlayerStore()

  // ===== 账号：满境界 + 海量资源 =====
  const maxLevel = getRealmLength()
  const topRealm = getRealmName(maxLevel)
  store.name = name
  store.level = maxLevel
  store.realm = topRealm.name
  store.cultivation = topRealm.maxCultivation
  store.maxCultivation = topRealm.maxCultivation
  store.cultivationPool = 50000000
  store.spirit = 999999
  store.maxSpirit = 999999
  store.baseAttributes = { attack: 600000, health: 1800000, defense: 120000, speed: 60 }
  store.spiritStones = 99999999
  store.phantomCrystals = 100000
  store.reinforceStones = 100000
  store.refinementStones = 100000
  store.petEssence = 500000
  store.petFragments = 50000
  store.insightPages = 500
  store.daoShadowTickets = 200
  store.unlockedRealms = Array.from({ length: maxLevel }, (_, i) => getRealmName(i + 1).name)
  store.unlockedLocations = zones.map(z => z.name)
  store.isNewPlayer = false
  store.beginnerRewardClaimed = true

  // ===== 五主角满级 + 毕业配置 =====
  store.sectMembers = createHeroRoster()
  store.sectMembers.forEach((m, i) => maxHero(m, i))
  store.heroRosterVersion = 1
  store.teamMembers = [store.sectMembers[0].id, store.sectMembers[2].id, store.sectMembers[3].id]
  store.characterStatsVersion = Math.max(1, store.characterStatsVersion || 0)

  // ===== 账号自身装备（无队伍时的主角战力口径）=====
  store.items = []
  store.artifacts = []
  store.equippedArtifacts = {}
  for (const slot of ALL_SLOTS) {
    const genericSetId = ['head', 'body', 'feet', 'artifact'].includes(slot) ? 'dao_immortal' : null
    const eq = perfectEquipment(slot, { idPrefix: 'player', genericSetId })
    eq.runes = ROLE_RUNES.vanguard.map(makeRune)
    store.equippedArtifacts[slot] = eq
  }

  // ===== 出战灵宠 =====
  store.activePet = perfectPet(0)
  store.petSkinUnlockRecord = {}

  // ===== 合击：全解锁 + 满残页，装配默认队伍可用的一组 =====
  store.comboState = {
    unlocked: COMBOS.map(c => c.id),
    pages: Object.fromEntries(COMBOS.map(c => [c.id, 20])),
    equipped: ['rocksword']
  }

  // ===== 素材：强化石 / BOSS 素材 / 灵草，灵纹库存 =====
  store.materials = []
  const pushMaterials = (entry, count) => { for (let i = 0; i < count; i++) store.materials.push({ ...entry }) }
  pushMaterials({ kind: 'ore', id: 'common_enhance_stone', name: '普通强化石' }, 300)
  pushMaterials({ kind: 'ore', id: 'advanced_enhance_stone', name: '高级强化石' }, 300)
  pushMaterials({ kind: 'ore', id: 'supreme_enhance_stone', name: '至尊强化石' }, 300)
  for (const boss of TOP_ZONE.bosses) {
    pushMaterials({ kind: 'boss_material', id: boss.id, name: boss.name, quality: 'mythic' }, 40)
  }
  for (let i = 0; i < 100; i++) store.materials.push({ kind: 'herb', quality: 'common', id: uid('herb') })
  store.runes = runePool.filter(r => r.rarity === 'epic').flatMap(r => Array.from({ length: 4 }, () => ({ ...r, uid: uid(r.id) })))

  // ===== 丹药等临时状态清空，保证测试基线干净 =====
  store.pills = []
  store.ownedPills = {}
  store.pillFragments = {}
  store.pillRecipes = []
  store.activeEffects = []
  store.activePillBuffs = []
  store.pillEffects = []
  store.battlePills = []
  store.activeBuffs = []

  // 从干净基线重算派生属性（装备/套装/灵宠），与读档路径一致
  store.recomputeAttributes()

  // ===== 落盘：主档 + 指定槽位 =====
  if (slot === null || slot === undefined) {
    await store.saveData()
  } else {
    await store.saveToSlot(slot)
  }

  return {
    success: true,
    slot: slot ?? null,
    name: store.name,
    level: store.level,
    realm: store.realm,
    heroes: store.sectMembers.map(m => ({
      name: m.name,
      level: m.heroProgression.level,
      realm: HERO_REALMS[m.heroProgression.unlockedRealm]
    }))
  }
}