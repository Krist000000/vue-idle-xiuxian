import { motionDuration } from './motionSpeed.js'
import { SKILL_MOTION_SCALE } from './skillCasts.js'
import { snapshotBattleResources } from './battleResources.js'
import { ultimates } from './rage.js'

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

const signatureEffects = {
  '回锋': ['slashBack','frostShatter'], '穿霜': ['pierceFrost','shieldBreak'],
  '朱签': ['flames', 'markEcho'], '百灯焚': ['vortex','flames'], '封炉': ['hexagram','flames'],
  '引烛': ['tornado','markDouble'], '飞烛': ['dashWind','flames'], '照炉': ['star','vortex'],
  '朱门夜火': ['lineNight','flames'], '劫灰回火': ['flames','tornado','impact'],
  '流霞火书': ['myriadMark','flames'], '天炉封印': ['hexagram','vortex','flames'],
  '回春引': ['vines'], '净露': ['waves','star'], '续脉散': ['cloud','vines'], '护脉': ['crystal','vines'],
  '青芝露': ['vines','star'], '解厄方': ['waves','crystal'], '百草调元': ['vines','cloud'],
  '度厄引': ['star','vines','waves'], '清微渡世': ['tornado','waves'], '万脉同春': ['hexagram','vines','star'],
  '立山': ['guardClang','spikes'], '横关': ['guardClang','hexagram'], '抱山': ['spikes','crystal'],
  '垒壁': ['groundCrack','guardClang'], '护劫门': ['hexagram','guardClang','star'], '山河壁': ['mountainBreak','crystal'],
  '落枢': ['hexagram'], '封步': ['vortex','markDouble'], '定衡': ['star','hexagram'], '照星': ['star','swordMark'],
  '离宫': ['hexagram','vortex'], '合宿': ['markDouble','star'], '天衍': ['tornado','hexagram'],
  '断斗': ['lightning','breakLine'], '百宿朝元': ['myriadMark','star'], '星河倒卷': ['waves','vortex','star'],
  '万灯照劫': ['vortex', 'flames', 'crit'],
  '返照金丹': ['waves', 'crystal', 'star'],
  '雾隐千毒': ['cloud', 'vines', 'waves'],
  '太一巡天': ['hexagram', 'star', 'lightning'],
  '九霄神雷': ['hexagram', 'lightning', 'star'],
}

// The two indices are the school and form encoded in orb:<school>:<form>.
const orbEffects = [
  ['thrust swordMark','snowBurst','crystal slashArc','pierceFrost shieldBreak','myriadMark sweepWide','mirrorBurst frostShatter','lineNight slashBack','boundlessSword boundlessBurst'],
  ['flames','dashSurge flames','markEcho flames','breakLine flames','flames sweepBurst','vortex flames markEcho','waves flames','star flames boundlessBurst'],
  ['thrust vines','cloud','vines crystal','spikes vines','hexagram vines','vortex cloud','vines breakLine','cloud vines waves'],
  ['guardClang impact','groundCrack','guardClang star','heavySlam spikes','quakeStomp groundCrack','waves spikes','dashStep heavySlam','mountainBreak spikes quakeStomp'],
  ['star','lightning','hexagram crystal','star groundCrack','myriadMark lightning','hexagram tornado','star lightning markEcho','hexagram lightning star']
].map(row => row.map(names => names.split(' ')))

export function getBattleStyle(actorId, templateId, kind, element) {
  if (actorId === 'enemy' || String(actorId).startsWith('enemy:')) return 'enemy'
  if (kind === 'heal') return 'medicine'
  if (kind === 'shield') return 'guard'
  if (element != null) return ['sword','fire','medicine','guard','array'][element] || 'sword'
  return heroStyles[templateId] || 'sword'
}

export function schoolEffects(heroId, beat) {
  if (beat.ultimate && beat.kind === 'shield') return ['guardClang','crystal']
  if (beat.ultimate) return ultimates[heroId]?.fx || []
  const { skillName, kind } = beat
  if (beat.element != null && beat.skillId?.startsWith('orb:')) {
    const fx = orbEffects[beat.element]?.[beat.skillId.split(':')[2]]
    if (fx) return fx
  }
  if (skillName==='霜痕归锋·弱点') return ['swordMark','skyRend','frostShatter']
  if (skillName==='落枢·协击') return ['hexagram','lightning','star']
  if (Object.hasOwn(signatureEffects, skillName)) return signatureEffects[skillName]
  if (/反击|防反/.test(skillName)) return ['guardClang','quakeStomp','groundCrack']
  if (skillName==='毒蚀') return ['cloud']
  if (skillName==='灼烧') return ['flames']
  if (skillName==='珠·飞剑') return ['slash','frostShatter']
  if (skillName==='珠·回响') return ['arcEcho','mirrorBurst']
  if (skillName==='珠·扩散' || skillName==='珠·击杀爆散') return ['sweepBurst','groundCrack']
  if (skillName==='珠·护体') return ['crystal']
  if (skillName?.startsWith('珠·')) return ['star','hit']
  if (kind === 'followup' && heroId === 'xie-guanxing') return ['lightning','star']
  if (beat.element!=null) return [['slashHeavy','frostShatter'],['flames','vortex'],['vines','waves'],['mountainBreak','quakeStomp'],['hexagram','lightning']][beat.element]
  if (heroId === 'zhu-hongling') {
    if (skillName === '引燃' || skillName === '霜火淬刃') return ['flames', 'crit']
    if (kind === 'dot') return ['flames']
    if (skillName === '引烛') return ['tornado']
    if (['百灯焚', '照炉', '劫灰回火', '万灯照劫'].includes(skillName)) return ['vortex']
    return ['flames']
  }
  if (heroId === 'wen-qingheng') {
    if (kind === 'shield') return ['crystal']
    if (kind === 'hit') return ['vines']
    if (['净露','解厄方','清微渡世'].includes(skillName)) return ['waves', 'star']
    return ['vines', 'cloud']
  }
  if (heroId === 'pei-zhenyue') {
    if (kind === 'followup') return ['guardClang', 'groundCrack']
    return kind === 'shield' || kind === 'cast' ? ['guardClang'] : ['heavySlam']
  }
  if (heroId === 'xie-guanxing') {
    if (kind === 'followup') return ['lightning', 'star']
    if (kind === 'hit') return ['star']
    return ['hexagram', 'star']
  }
  return []
}

// Only real casts count. One cast can emit several damage or support events.
export function fiveCastShots(beats, players) {
  const shots = []
  for (const actor of players) {
    if (!actor.heroCombat?.id || !actor.castPortrait) continue
    let next = 1, start
    for (const [index, beat] of beats.entries()) {
      if (beat.attackerId !== actor.memberId || beat.chainSize !== 5 || beat.chainIndex !== next) continue
      if (next === 1) start = index
      if (++next === 6) {
        let end = index
        while (beats[end + 1]?.attackerId === actor.memberId &&
          (beats[end + 1].chainIndex === 5 ||
            (beat.castEvent != null && beats[end + 1].castEvent === beat.castEvent))) end++
        shots.push({start, end, id:actor.memberId})
        break
      }
    }
  }
  return shots
}

const signatureSkills = {
  'shen-zhaoxue': new Set(['无垠一剑']),
  'zhu-hongling': new Set(['万灯照劫']),
  'wen-qingheng': new Set(['返照金丹', '雾隐千毒']),
  'pei-zhenyue': new Set(['不动金关']),
  'xie-guanxing': new Set(['太一巡天', '九霄神雷']),
}

export function castShots(beats, players, casts = {}, preludes = {}) {
  const shots = fiveCastShots(beats, players)
  const heroes = new Map(players.filter(actor => actor.castPortrait)
    .map(actor => [actor.memberId, actor.heroCombat?.id]))
  for (const [index, beat] of beats.entries()) {
    if (preludes[index] || !heroes.has(beat.attackerId) || !beat.skillId || (!beat.ultimate && !signatureSkills[heroes.get(beat.attackerId)]?.has(beat.skillName))) continue
    if (shots.some(shot => shot.start <= index && index <= shot.end)) continue
    let end = index
    while (beat.castEvent != null && beats[end + 1]?.attackerId === beat.attackerId &&
      beats[end + 1].castEvent === beat.castEvent) end++
    shots.push({ start: index, end, id: beat.attackerId, skill: beat.skillName, ...(beat.ultimate && { ultimate: true }) })
  }
  return shots.filter(shot=>![...Object.keys(casts), ...Object.keys(preludes)].some(i=>i>=shot.start && i<=shot.end)).sort((a, b) => a.start - b.start)
}

export function planUltimatePreludes(beats, players) {
  const heroes = new Map(players.map(actor => [actor.memberId, actor.heroCombat?.id]))
  const preludes = {}
  for (const [index, beat] of beats.entries()) {
    const heroId = heroes.get(beat.attackerId)
    if (beat.ultimate && Object.hasOwn(ultimates, heroId) && beat.skillId === `rage:${heroId}`) {
      preludes[index] = { heroId, skill: beat.skillName || ultimates[heroId].name }
    }
  }
  return preludes
}

export const CAST_INTRO_MS = 2450 * SKILL_MOTION_SCALE
export const CAST_ZOOM_MS = 380 * SKILL_MOTION_SCALE
export const CAST_RETURN_MS = 330 * SKILL_MOTION_SCALE
export const ULTIMATE_PRELUDE_MS = 3600 * SKILL_MOTION_SCALE
export const ULTIMATE_PRELUDE_LOAD_MS = 3600
export const ULTIMATE_HOLD_MS = 720 * SKILL_MOTION_SCALE
export const castExtraTime = packet => (packet?.shots?.reduce((total, shot) => total + CAST_INTRO_MS + CAST_ZOOM_MS + CAST_RETURN_MS +
  (shot.ultimate ? ULTIMATE_HOLD_MS : 0), 0) || 0) + Object.values(packet?.casts || {}).reduce((ms,cast)=>ms+cast.duration,0) +
  Object.keys(packet?.preludes || {}).length * (ULTIMATE_PRELUDE_MS + ULTIMATE_PRELUDE_LOAD_MS)

export function makeBattleBeats(events) {
  const beats = []
  for (const event of events) {
    const previous = beats[beats.length - 1]
    // Keep all sub-events in settlement order, sharing a single release timeline.
    if (previous?.ultimate && event.ultimate && event.castEvent != null && previous.castEvent === event.castEvent &&
        previous.attackerId === event.attackerId && previous.skillId === event.skillId) {
      previous.events.push(event)
    } else if (previous && ['heal', 'shield'].includes(event.kind) && previous.kind === event.kind &&
      event.attackerId === previous.attackerId && event.skillName === previous.skillName &&
      event.chainIndex === previous.chainIndex && event.castEvent === previous.castEvent) {
      previous.events.push(event)
    } else {
      beats.push({ ...event, events: [event] })
    }
  }
  return beats
}

// 挂机利用两轮之间的展示时间，击杀轮不再将所有动作挤进 1.4 秒。
// 单位为真实毫秒；仅压缩密集回合，优先保留起手与最后一次直击。
export function idleCadence(beats, tier, finished) {
  const boss = tier === 'boss'
  const budget = boss ? 4800 : finished ? 3900 : 3350
  const lastHit = beats.findLastIndex(b => b.kind === 'hit')
  const firstHit = beats.findIndex(b => b.kind === 'hit')
  const lengths = beats.map((b, i) => {
    if (b.kind === 'dot') return 240
    if (b.kind === 'followup') return 410
    if (finished && i === lastHit) return firstHit === lastHit ? 1850 : 1320
    if (b.chainIndex) return b.chainIndex === b.chainSize ? 1080 : [870, 610, 540, 480][b.chainIndex - 1] || 500
    if (b.kind !== 'hit' && b.kind !== 'cast') return 610
    return i === firstHit || b.emphasis === 'heavy' ? 1150 : 900
  })
  const reserve = finished && lastHit >= 0 ? 620 : 0
  const scale = Math.min(1, (budget - reserve) / Math.max(1, lengths.reduce((a,b) => a+b, 0) - reserve))
  return lengths.map((ms,i) => {
    const keep = i === lastHit ? reserve : 0
    return Math.floor(keep + (ms - keep) * scale)
  })
}

// 起手留出突进时间，中段加速，末式留出落点和收势。协击、持续伤害仍在原位结算。
export function chainCadence(beats, tier, finished, simple) {
  if (!beats.some(b => b.chainIndex)) return null
  const lengths = beats.map(b => {
    if (b.kind === 'dot' || b.kind === 'followup') return 145
    if (!b.chainIndex) return simple ? 235 : 440
    if (b.chainIndex === b.chainSize) return simple ? 320 : 590
    return simple ? 215 : [430, 335, 310, 285][b.chainIndex - 1] || 310
  })
  const boss = tier === 'boss'
  const budget = finished ? (boss ? 2740 : 1330) : (boss ? 5100 : 3590)
  const factor = Math.min(1, budget / lengths.reduce((sum, n) => sum + n, 0))
  return lengths.map(ms => Math.floor(ms * factor))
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
