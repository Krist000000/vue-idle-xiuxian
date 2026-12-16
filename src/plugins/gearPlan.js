import { getActiveSetBonuses, getEffectiveHeroEquipment, setBonuses } from './buildSystem.js'
import { heroGear } from './heroGear.js'
import { gearSlotNames } from './gearCollection.js'
import { scoreHeroGear } from './heroEquipment.js'

const slots = Object.keys(gearSlotNames)
export function gearSnapshot(member) {
  return Object.fromEntries(slots.map(slot => [slot, member.equippedArtifacts?.[slot]?.id ?? null]))
}

export function gearEffects(member, gear) {
  const pieces = Object.fromEntries(Object.entries(gear).map(([slot,item]) =>
    [slot, getEffectiveHeroEquipment(item, member.heroProgression.level)]))
  const effects = new Map()
  for (const active of getActiveSetBonuses(pieces)) {
    const set = setBonuses.find(s => s.id === active.setId)
    if (set.hero && set.hero !== member.templateId) continue
    for (const bonus of active.bonuses) effects.set(`${set.id}:${bonus.label}`, `${set.name} · ${bonus.label}`)
  }
  const special = heroGear.find(s => s.hero === member.templateId)?.legendary
  if (special && pieces[special.slot]?.legendaryEffect === special.id) {
    effects.set(special.id, `${special.name} · ${member.heroProgression.natalBranch ? '被本命分支覆盖' : special.description}`)
  }
  return effects
}

// Evaluate whole set substitutions as well as single slots. Keep one candidate per
// slot/set and enumerate only that set's subsets (at most four slots per set).
export function planGear(member, candidates, petMultiplier, preserve = true) {
  const score = gear => scoreHeroGear({...member, equippedArtifacts:gear}, petMultiplier)
  let best = {...member.equippedArtifacts}
  let value = score(best)
  const wanted = preserve ? [...gearEffects(member,best).keys()] : []
  function consider(gear) {
    const next = score(gear)
    if (next <= value) return
    if (wanted.length) {
      const effects = gearEffects(member,gear)
      if (!wanted.every(key => effects.has(key))) return
    }
    best = gear
    value = next
  }
  const sets = new Map()
  for (const slot of slots) {
    if (best[slot]?.locked) continue
    const start = best
    for (const item of candidates(slot)) {
      if (item.id == null) continue
      const gear = {...start,[slot]:item}
      consider(gear)
      const id = getEffectiveHeroEquipment(item,member.heroProgression.level).setId
      if (!id || !setBonuses.some(s=>s.id===id && s.pieces.includes(slot) && (!s.hero || s.hero===member.templateId))) continue
      if (!sets.has(id)) sets.set(id,new Map())
      const pool = sets.get(id)
      const rank = score(gear)
      if (!pool.has(slot) || pool.get(slot).rank < rank) pool.set(slot,{item,rank})
    }
  }
  for (const pool of sets.values()) {
    let plans = [best]
    for (const [slot,{item}] of pool) plans = plans.concat(plans.map(g=>({...g,[slot]:item})))
    plans.forEach(consider)
  }
  return Object.fromEntries(Object.entries(best).filter(([slot,item])=>item && item!==member.equippedArtifacts?.[slot]))
}
