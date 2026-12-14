export const RAGE_MAX = 100
export const ultimates = {
  'shen-zhaoxue': { name: '霜天一线', effect: '单体重斩', power: 4.8, color: '#90eaff', fx: ['skyRend','boundlessSword','frostShatter'] },
  'zhu-hongling': { name: '焚天灯海', effect: '群攻灼烧', power: 2.25, color: '#ff976a', fx: ['vortex','flames','sweepBurst'] },
  'wen-qingheng': { name: '青莲复生', effect: '群疗护盾', color: '#7cebbb', fx: ['waves','vines','star'] },
  'pei-zhenyue': { name: '镇岳天门', effect: '震击群盾', power: 2, color: '#ffcd77', fx: ['mountainBreak','quakeStomp','groundCrack'] },
  'xie-guanxing': { name: '星河九转', effect: '三道落雷', power: 1.45, color: '#d8afff', fx: ['hexagram','lightning','star'] }
}

export function chargeRage(actor, amount) {
  if (actor.rage && actor.currentHealth > 0) actor.rage.value = Math.min(RAGE_MAX, actor.rage.value + amount)
}

// Reserve at most one opening per round; a queued hero keeps priority over auto.
export function chooseUltimate(players, auto) {
  const ready = players.filter(p => p.rage?.value === RAGE_MAX && p.currentHealth > 0 && !p.isStunned())
  return ready.find(p => p.rage.queued) || (auto && ready[0])
}
