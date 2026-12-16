import { basicCanFinish, getCombatShield } from './battleResources.js'

export const RAGE_MAX = 100
export const ultimates = {
  'shen-zhaoxue': { name: '霜天一线', effect: '单体重斩', power: 4.8, color: '#90eaff', fx: ['skyRend','boundlessSword','frostShatter'] },
  'zhu-hongling': { name: '焚天灯海', effect: '群攻灼烧', power: 2.25, color: '#ff976a', fx: ['vortex','flames','sweepBurst'] },
  'wen-qingheng': { name: '青莲复生', effect: '群疗护盾', color: '#7cebbb', fx: ['waves','vines','star'] },
  'pei-zhenyue': { name: '镇岳天门', effect: '震击群盾', power: 2, color: '#ffcd77', fx: ['mountainBreak','quakeStomp','groundCrack'] },
  'xie-guanxing': { name: '星河九转', effect: '三道落雷', power: 1.45, color: '#d8afff', fx: ['hexagram','lightning','star'] }
}

tuneRows('rage',ultimates,{power:{min:.01,max:50},effect:{}})
export function chargeRage(actor, amount) {
  if (actor.rage && actor.currentHealth > 0) actor.rage.value = Math.min(RAGE_MAX, actor.rage.value + amount)
}

// Reserve at most one opening per round; a queued hero keeps priority over auto.
export function chooseUltimate(players, mode, target) {
  const ready = players.filter(p => p.rage?.value === RAGE_MAX && p.currentHealth > 0 && !p.isStunned())
  const queued = ready.find(p => p.rage.queued)
  if (queued || !ready.length || !mode || mode==='手动释放') return queued
  if (mode===true || mode==='全力输出') return ready[0]
  const boss = target?.tier==='boss'
  if (!target || (mode==='仅限首领' && !boss)) return
  const living = players.filter(p=>p.currentHealth>0)
  const health = p => p.currentHealth/p.stats.maxHealth
  const urgent = living.some(p=>health(p)<=.35)
  const healer = ready.find(p=>p.heroCombat.id==='wen-qingheng')
  const guard = ready.find(p=>p.heroCombat.id==='pei-zhenyue')
  if (healer && (urgent || living.filter(p=>health(p)<.65).length>=2)) return healer
  if (guard && (urgent || target.bossIntent?.kind==='strike') && living.some(p=>getCombatShield(p)<p.stats.maxHealth*.1)) return guard
  if (!boss && !target.elite && target.tier!=='elite') return
  return ready.find(p=>p!==healer && !basicCanFinish(p,target))
}
import { tuneRows } from './balance.js'
