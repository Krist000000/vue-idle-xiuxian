import { getEffectiveHeroEquipment, applySetBonusStats } from './buildSystem.js'
import { getExclusiveMultiplier } from './exclusiveEquipment'
import { getEffectiveBaseStats } from './characters'
import { getRuneStats } from './runes.js'
import { getHeroGearEffects } from './heroGear.js'
import { stars } from './orbit.js'

const coreStats = ['attack', 'health', 'defense', 'speed']

export function getHeroEquipmentBonuses(member) {
  const flat = {}, percent = {}, pieces = {}
  for (const [slot, item] of Object.entries(member.equippedArtifacts || {})) {
    if (!item) continue
    const effective = getEffectiveHeroEquipment(item, member.heroProgression.level)
    const multiplier = getExclusiveMultiplier(effective, member.templateId)
    pieces[slot] = effective
    for (const [key, value] of Object.entries(effective.stats || {})) {
      flat[key] = (flat[key] || 0) + value * multiplier
    }
    for (const affix of [...(effective.affixes || []), ...getRuneStats(effective)]) {
      if (!affix.stat) continue
      const target = affix.valueType === 'percent' && coreStats.includes(affix.stat) ? percent : flat
      target[affix.stat] = (target[affix.stat] || 0) + affix.value * multiplier
    }
  }
  return { flat, percent, pieces }
}

export function getHeroFinalStats(member, computePetMultiplier = () => 1) {
  const base = getEffectiveBaseStats(member)
  const pet = member.equippedPet
  const petAttributes = pet?.combatAttributes || {}
  const stats = { ...base, ...member.combatAttributes, ...member.combatResistance, ...member.specialAttributes }
  const { flat, percent, pieces } = getHeroEquipmentBonuses(member)
  const {asc, ...bonus} = stars(member)
  const keys = new Set([...Object.keys(stats), ...Object.keys(flat), ...Object.keys(petAttributes), ...Object.keys(bonus)])
  for (const key of keys) {
    const talent = (member.talentStats?.[key] || 0) + (bonus[key] || 0)
    const baseValue = stats[key] || 0
    if (coreStats.includes(key)) {
      stats[key] = Math.floor(((baseValue * (1 + talent) + (flat[key] || 0)) * (1 + (percent[key] || 0)) + (petAttributes[key] || 0)) * computePetMultiplier(pet))
    } else {
      stats[key] = baseValue + talent + (flat[key] || 0) + (petAttributes[key] || 0)
    }
  }
  return applySetBonusStats(pieces, stats)
}

export function buildHeroCombatStats(member, computePetMultiplier) {
  const stats = getHeroFinalStats(member, computePetMultiplier)
  return { ...stats, damage: stats.attack, maxHealth: stats.health }
}

export function scoreHeroGear(member, computePetMultiplier) {
  const stats = getHeroFinalStats(member, computePetMultiplier)
  const pieces = Object.fromEntries(Object.entries(member.equippedArtifacts || {}).map(([slot, item]) =>
    [slot, getEffectiveHeroEquipment(item, member.heroProgression.level)]))
  const gear = getHeroGearEffects(member.templateId, pieces)
  return (stats.attack * 8 + stats.health * .8 + stats.defense * 5 + stats.speed * 12) *
    (1 + (gear.two ? .03 : 0) + (gear.four ? .05 : 0) + (gear.legendary ? .03 : 0))
}
