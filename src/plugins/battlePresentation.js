import { motionDuration } from './motionSpeed.js'
import { snapshotBattleResources } from './battleResources.js'

export function recordBattleEvent(events, actors, event) {
  events.push({ ...event, resources: snapshotBattleResources(actors) })
}

// Only the current round is retained by the encounter. These snapshots never enter a save.
export function battleImpact(result) {
  return {
    ...result,
    kind: result.kind || 'hit',
    attackerId: result.attackerId ?? 'enemy',
    defenderId: result.defenderId ?? 'enemy'
  }
}

export function battleSupport(kind, source, target, amount, skillName) {
  return {
    kind, amount, skillName,
    attacker: source.name, attackerId: source.memberId ?? 'enemy',
    defender: target.name, defenderId: target.memberId ?? 'enemy',
    defenderHP: target.currentHealth, defenderMaxHP: target.stats.maxHealth
  }
}

export const battleStyles = {
  sword: { color: '#9de4ff', seal: '劍', name: '御剑', fx: 'slash' },
  fire: { color: '#ff9d6b', seal: '符', name: '火符', fx: 'flames' },
  medicine: { color: '#91e7b3', seal: '藥', name: '药术', fx: 'vines' },
  guard: { color: '#ffd28b', seal: '嶽', name: '镇岳', fx: 'spikes' },
  array: { color: '#d2b2ff', seal: '陣', name: '星阵', fx: 'hexagram' },
  enemy: { color: '#f48782', seal: '煞', name: '敌袭', fx: 'impact' }
}

const heroStyles = {
  'shen-zhaoxue': 'sword', 'zhu-hongling': 'fire', 'wen-qingheng': 'medicine',
  'pei-zhenyue': 'guard', 'xie-guanxing': 'array'
}

export function getBattleStyle(actorId, templateId, kind) {
  if (actorId === 'enemy' || String(actorId).startsWith('enemy:')) return 'enemy'
  if (kind === 'heal') return 'medicine'
  if (kind === 'shield') return 'guard'
  return heroStyles[templateId] || 'sword'
}

export function makeBattleBeats(events) {
  const beats = []
  for (const event of events) {
    const previous = beats.at(-1)
    // A multi-target ward/heal is one visual beat. Damage always retains real order.
    if (previous && ['heal', 'shield'].includes(event.kind) && previous.kind === event.kind &&
      event.attackerId === previous.attackerId && event.skillName === previous.skillName) {
      previous.events.push(event)
    } else {
      beats.push({ ...event, events: [event] })
    }
  }
  return beats
}

export function getBattleTiming(quality, tier, count, reduced = false, finished = false, featured = false) {
  const boss = tier === 'boss'
  // ultra 在 high 基础上略放宽预算，让极致档的慢镜头特写有足够时间
  const regularBudget = { low: 650, medium: boss ? 1750 : 1550, high: boss ? 2550 : 1780, ultra: boss ? 2850 : 1980 }[quality] || 1550
  const budget = finished ? Math.min(regularBudget, boss ? 1450 : 700) : regularBudget
  const normalStep = { low: 155, medium: 295, high: 400, ultra: 430 }[quality] || 295
  const desired = quality === 'low' ? normalStep : normalStep + (boss ? 70 : tier === 'elite' ? 30 : 0)
  const featuredStep = featured && !reduced && quality !== 'low'
    ? Math.min(quality === 'high' ? 1020 : quality === 'ultra' ? 1180 : 930, Math.floor(budget * .78)) : 0
  const step = Math.max(1, Math.min(reduced ? 180 : desired, Math.floor((budget - featuredStep) / Math.max(1, count - Number(Boolean(featuredStep))))))
  const windup = reduced || quality === 'low' ? 0 : Math.min(145, Math.floor(step * .33))
  return { step: motionDuration(step), featuredStep: motionDuration(featuredStep), windup: motionDuration(windup) }
}
