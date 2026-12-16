import { tune } from './balance.js'
export const HERO_SHIELD_CAP = .35
export const BATTLE_SPIRIT_MAX = 100
const attackSpirit = { 'shen-zhaoxue':18, 'pei-zhenyue':15, 'zhu-hongling':30, 'wen-qingheng':28, 'xie-guanxing':26 }
for (const id of Object.keys(attackSpirit)) attackSpirit[id] = tune('heroes',id,'regen',attackSpirit[id],{min:1,max:100,integer:true})

export function basicSpirit(actor) {
  const base = attackSpirit[actor.heroCombat?.id] ?? 18
  const bonus = actor.heroCombat?.sigils?.includes('return') ? 8 : 0
  return Math.max(1, base + bonus + (actor.spiritRegenDelta || 0) + (actor.spiritRegenBonus || 0) - (actor.spiritPenalty || 0))
}

export function basicCanFinish(actor, target) {
  const attack = actor.getEffectiveStat('damage') * (1 + (actor.stats.combatBoost || 0))
  return target.currentHealth + getCombatShield(target) <= Math.floor(target.stats.calculateDamageReduction(attack))
}

export function getCombatShield(actor) {
  if (!actor || actor.currentHealth <= 0) return 0
  return (actor.buffs || []).reduce((total, buff) =>
    buff.type === 'shield' && buff.duration > 0 && buff.value > 0 ? total + buff.value : total, 0)
}

export function initBattleSpirit(actor) {
  if (actor.heroCombat && actor.battleSpirit == null) actor.battleSpirit = BATTLE_SPIRIT_MAX
}

export function restoreBattleSpirit(actor, amount) {
  if (actor.currentHealth > 0 && actor.battleSpirit != null) {
    actor.battleSpirit = Math.min(BATTLE_SPIRIT_MAX, actor.battleSpirit + amount)
  }
}

export function getBattleResources(actor) {
  return {
    shield: getCombatShield(actor),
    ...(actor?.rage && { rage: actor.rage.value }),
    spirit: actor?.currentHealth > 0 ? actor.battleSpirit : undefined
  }
}

export function snapshotBattleResources(actors) {
  return Object.fromEntries(actors.map(actor => [actor.memberId ?? 'enemy', getBattleResources(actor)]))
}
