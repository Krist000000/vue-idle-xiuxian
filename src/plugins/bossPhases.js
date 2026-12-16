// 八秘境BOSS阶段脚本（P3·附录F）：七成与四成气血各触发一次，战斗内状态不持久化。
// 心魔塔每10层BOSS按层数复用本表脚本并换皮。登场文案明示职业解法。
import { tuneNumbers, tune } from './balance.js'
export const BOSS_PHASES = [
  { zone: '青萝林', boss: '狼王', hint: '协击清场；封步压狂暴',
    p70: { type: 'summon', name: '召唤狼仆', count: 2, statRatio: 0.3 },
    p40: { type: 'enrage', name: '狂暴', attackMult: 1.3 } },
  { zone: '迷雾谷', boss: '雾妖', hint: '照星必中；战意集火本体',
    p70: { type: 'blind', name: '迷雾', hitDown: 0.15 },
    p40: { type: 'summon', name: '镜分', count: 2, statRatio: 0.25, shareDamage: true } },
  { zone: '凤凰窟', boss: '焰凰', hint: '穿霜绕盾；净露净化',
    p70: { type: 'shield', name: '涅槃盾', shieldRatio: 0.3 },
    p40: { type: 'aura', name: '灼烧光环', dotRatio: 0.03 } },
  { zone: '龙渊', boss: '蛟龙', hint: '削防对齐爆发；横关分担加群疗',
    p70: { type: 'fortify', name: '龙鳞', defenseMult: 1.5 },
    p40: { type: 'aoe', name: '怒涛', everyRounds: 2 } },
  { zone: '鬼荒原', boss: '鬼王', hint: '归元刻印；战意目标条件清仆',
    p70: { type: 'spiritDrain', name: '噬魂', spiritDown: 5 },
    p40: { type: 'summon', name: '鬼仆', count: 2, bossReduceWhileAlive: 0.25 } },
  { zone: '冰雪宫', boss: '冰皇', hint: '祝红绫火克冰；定衡提速',
    p70: { type: 'slow', name: '冰封', speedDown: 0.3 },
    p40: { type: 'iceArmor', name: '冰甲', directReduce: 0.25, burnTakenMult: 1.5 } },
  { zone: '仙墟', boss: '墟主', hint: '封炉抑疗；横关对齐天罚',
    p70: { type: 'regen', name: '仙光', regenRatio: 0.03 },
    p40: { type: 'smite', name: '天罚', everyRounds: 3, attackMult: 2 } },
  { zone: '混沌界', boss: '混沌魔', hint: '按词缀轮换解法；龟旋抗压',
    p70: { type: 'chaos', name: '混沌', everyRounds: 2 },
    p40: { type: 'enrage', name: '归墟', attackMult: 1.5, speedMult: 1.3 } }
]

for(const config of BOSS_PHASES) {
  config.hint=tune('phases',config.boss,'hint',config.hint)
  const ratio={max:1}, multiplier={min:.01,max:10}
  tuneNumbers('phases',config.boss,config,{count:{min:1,max:5,integer:true},everyRounds:{min:1,max:30,integer:true},
    statRatio:ratio,attackMult:multiplier,defenseMult:multiplier,speedMult:multiplier,burnTakenMult:multiplier,
    speedDown:ratio,hitDown:ratio,shieldRatio:ratio,dotRatio:ratio,bossReduceWhileAlive:ratio,directReduce:ratio,regenRatio:ratio})
}
// 按秘境序号(0-7)或BOSS名取脚本；心魔塔层数映射到8脚本循环
export function getBossPhaseConfig(key) {
  if (typeof key === 'number') return BOSS_PHASES[((key % 8) + 8) % 8]
  return BOSS_PHASES.find(p => p.boss === key || p.zone === key) || null
}
export function getTowerBossPhase(floor) {
  return getBossPhaseConfig(Math.floor((floor - 1) / 10))
}

// 初始化BOSS战斗内阶段状态
export function initBossPhaseState(enemy, config) {
  if (!config) return
  enemy.bossPhase = { config, triggered70: false, triggered40: false, round: 0, summons: [], mods: {} }
}

// 每轮检查血量阈值，返回本轮新触发的阶段（70/40），并累计持续型mod
export function checkBossPhase(enemy) {
  const ps = enemy.bossPhase
  if (!ps) return null
  ps.round++
  const hpRatio = enemy.currentHealth / enemy.stats.maxHealth
  let triggered = null
  if (!ps.triggered70 && hpRatio <= 0.7) { ps.triggered70 = true; triggered = ps.config.p70; applyPhaseEffect(enemy, triggered) }
  else if (!ps.triggered40 && hpRatio <= 0.4) { ps.triggered40 = true; triggered = ps.config.p40; applyPhaseEffect(enemy, triggered) }
  // 持续型阶段每轮生效
  applyPeriodicPhase(enemy, ps)
  return triggered
}

function applyPhaseEffect(enemy, phase) {
  if (!phase) return
  const m = enemy.bossPhase.mods
  switch (phase.type) {
    case 'enrage':
      enemy.stats.damage = Math.floor(enemy.stats.damage * (phase.attackMult || 1))
      if (phase.speedMult) enemy.stats.speed = Math.floor(enemy.stats.speed * phase.speedMult)
      break
    case 'fortify':
      enemy.stats.defense = Math.floor(enemy.stats.defense * (phase.defenseMult || 1))
      break
    case 'shield':
      enemy.shield = (enemy.shield || 0) + Math.floor(enemy.stats.maxHealth * (phase.shieldRatio || 0))
      break
    case 'iceArmor':
      m.directReduce = (m.directReduce || 0) + (phase.directReduce || 0)
      m.burnTakenMult = (m.burnTakenMult || 1) * (phase.burnTakenMult || 1)
      break
    case 'slow':
      m.speedDown = (m.speedDown || 0) + (phase.speedDown || 0)
      break
    case 'blind':
      m.hitDown = (m.hitDown || 0) + (phase.hitDown || 0)
      break
    case 'spiritDrain':
      m.spiritDown = (m.spiritDown || 0) + (phase.spiritDown || 0)
      break
    case 'summon':
      // 召唤数据：由战斗层据此生成附加实体（属性为首领×statRatio）
      enemy.bossPhase.summons.push({ count: phase.count, statRatio: phase.statRatio, shareDamage: !!phase.shareDamage, bossReduceWhileAlive: phase.bossReduceWhileAlive || 0 })
      if (phase.bossReduceWhileAlive) m.bossReduce = (m.bossReduce || 0) + phase.bossReduceWhileAlive
      break
  }
}

function applyPeriodicPhase(enemy, ps) {
  const m = ps.mods
  // 仙光回复
  const regen = ps.config.p70?.type === 'regen' && ps.triggered70 ? ps.config.p70.regenRatio : 0
  if (regen) enemy.currentHealth = Math.min(enemy.stats.maxHealth, enemy.currentHealth + Math.floor(enemy.stats.maxHealth * regen))
  // 灼烧光环（对我方持续伤害，由战斗层读取 auraDot）
  if (ps.config.p40?.type === 'aura' && ps.triggered40) m.auraDot = ps.config.p40.dotRatio
  // 怒涛/天罚周期重击标记
  for (const key of ['p40']) {
    const ph = ps.config[key]
    if ((ph?.type === 'aoe' || ph?.type === 'smite') && ps['triggered40'] && ps.round % ph.everyRounds === 0) {
      m.periodicStrike = { attackMult: ph.attackMult || 1, aoe: ph.type === 'aoe' }
    }
  }
  // 混沌每两轮轮换精英词缀
  if (ps.config.p70?.type === 'chaos' && ps.triggered70 && ps.round % ps.config.p70.everyRounds === 0) m.chaosRoll = true
}
