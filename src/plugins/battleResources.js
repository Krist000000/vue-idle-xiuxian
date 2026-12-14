export const HERO_SHIELD_CAP = .35
export const BATTLE_SPIRIT_MAX = 100
export const BATTLE_SPIRIT_ROUND = 12
export const BATTLE_SPIRIT_ATTACK = 8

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
