// Design-only audit. Runs the game damage/turn engine with proposed skill effects.
// Usage: node scripts/audit-character-balance.mjs [runs per scenario, default 1000]
import assert from 'node:assert/strict'
import { CombatEntity, CombatManager } from '../src/plugins/combat.js'
import { getZoneById, getZoneDifficulty } from '../src/plugins/zones.js'

const runs = Number(process.argv[2] ?? 1000)
assert.ok(Number.isInteger(runs) && runs > 0, 'expected a positive integer run count')
const maxRounds = 24
const jobs = ['sword', 'fire', 'medic', 'guard', 'array']
const coefficients = {
  point: 1.35, reap: 1.05, mark: 0.38, pierce: 1.48,
  sign: 0.92, burn: 0.29, ignite: 1.12, burnSpent: 0.90, seal: 0.82, longBurn: 0.21,
  heal: 0.23, cleanseHeal: 0.10, medicine: 0.105,
  shield: 0.18, shieldAlly: 0.14, counter: 1.07, momentum: 0.24, intercept: 0.32,
  assist: 1.18, weaken: 0.28, arrayBossWeaken: 0.18,
}

function rng(seed) {
  let value = seed
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

// Mirrors buildEffectiveZone + base createBossEnemy / generateZoneEnemy, without
// variants, special Boss skills, drops, or timers. The zone/difficulty data is live.
function makeEnemy(zoneId, difficulty, tier) {
  const zone = getZoneById(zoneId)
  const diff = getZoneDifficulty(zone, difficulty)
  const scale = diff.enemyScale
  const n = diff.difficulty
  const late = { phoenix_cave: 1.1, dragon_abyss: 1.2, ghost_wasteland: 1.35,
    ice_palace: 2.2, immortal_ruins: 3, chaos_realm: 4.5 }[zoneId] ?? 1
  const { attack, health } = diff.recommendedStats
  let stats
  const boss = zone.bosses[0]
  if (tier === 'boss') {
    stats = {
      health: Math.floor(boss.stats.health * scale * 1.3 * late),
      damage: Math.floor(health * scale * 0.22 * (1 + (late - 1) * 0.3)),
      defense: Math.floor(boss.stats.defense * scale * 1.3 * late),
      speed: Math.floor((boss.stats.speed || 10) * 1.3 * Math.sqrt(late)),
      critRate: Math.min(0.35, 0.05 + n * 0.02),
      comboRate: Math.min(0.2, 0.02 + n * 0.01),
      counterRate: Math.min(0.2, 0.02 + n * 0.01),
      stunRate: Math.min(0.15, 0.02 + n * 0.006),
      dodgeRate: Math.min(0.2, 0.03 + n * 0.015),
      vampireRate: Math.min(0.15, 0.02 + n * 0.006),
      critDamageBoost: 0.5,
      finalDamageBoost: Math.min(0.25, 0.03 + Math.max(0, (scale - 1) * 0.08) + (late - 1) * 0.04),
      finalDamageReduce: Math.min(0.4, Math.max(0, (scale - 1) * 0.12) + (late - 1) * 0.08),
      combatBoost: Math.min(0.4, Math.max(0, (scale - 1) * 0.15) + (late - 1) * 0.08),
    }
    for (const key of ['crit', 'combo', 'counter', 'stun', 'dodge', 'vampire']) {
      stats[`${key}Resist`] = Math.min(0.25, 0.05 + n * 0.02)
    }
    for (const [key, value] of Object.entries(stats)) {
      stats[key] = /Rate|Resist|Boost|Reduce/.test(key) ? Math.min(0.95, value * 1.2) : Math.floor(value * 1.2)
    }
  } else {
    stats = {
      health: Math.floor(health * 1.10 * scale * late),
      damage: Math.floor(attack * 0.80 * scale * late),
      defense: Math.floor(attack * 0.20 * scale * late),
      speed: 5 + n * 2 + Math.floor((late - 1) * 8),
      critRate: Math.min(0.22, 0.02 + n * 0.012 + (late - 1) * 0.04),
      comboRate: Math.min(0.18, 0.01 + n * 0.008 + (late - 1) * 0.03),
      critDamageBoost: 0.3,
      finalDamageBoost: Math.min(0.35, Math.max(0, (scale - 1) * 0.16) + (late - 1) * 0.1),
      finalDamageReduce: Math.min(0.30, Math.max(0, (scale - 1) * 0.13) + (late - 1) * 0.08),
      combatBoost: Math.min(0.40, Math.max(0, (scale - 1) * 0.19) + (late - 1) * 0.1),
    }
    stats.dodgeRate = stats.critRate
    stats.counterRate = stats.comboRate
    stats.stunRate = Math.min(0.14, 0.01 + n * 0.005 + (late - 1) * 0.02)
    stats.vampireRate = stats.stunRate
    for (const key of ['crit', 'combo', 'counter', 'stun', 'dodge', 'vampire']) {
      stats[`${key}Resist`] = Math.min(0.18, 0.02 + n * 0.008 + (late - 1) * 0.04)
    }
    if (tier === 'elite') {
      stats.health = Math.floor(stats.health * 1.7)
      stats.damage = Math.floor(stats.damage * 1.45)
      stats.critRate = Math.min(0.2, stats.critRate + 0.05)
    }
  }
  return new CombatEntity(tier === 'boss' ? boss.name : tier, 1, stats)
}

const stages = [
  { phase: 1, zone: 'forest_edge', diff: 'shilian', gear: [8, 4] },
  { phase: 2, zone: 'misty_valley', diff: 'xiongxian', gear: [3.8, 2.2] },
  { phase: 3, zone: 'phoenix_cave', diff: 'xiongxian', gear: [9, 2.6] },
]

function makeTeam(stage, roster, profile) {
  const rec = getZoneDifficulty(getZoneById(stage.zone), stage.diff).recommendedStats
  const [attackScale, healthScale] = profile === 'recommended' ? [1, 1] :
    stage.gear.map(value => value * (profile === 'low' ? 0.8 : profile === 'high' ? 1.2 : 1))
  const weights = {
    sword: [1.15, 0.93, 1], fire: [1.16, 0.92, 0.88], medic: [0.82, 0.90, 0.98],
    guard: [0.85, 1.25, 1.35], array: [0.95, 1, 1.03],
  }
  return roster.map(job => {
    const [attackWeight, healthWeight, defenseWeight] = weights[job]
    const player = new CombatEntity(job, 1, {
      damage: Math.round(rec.attack / 3 * attackScale * attackWeight),
      health: Math.round(rec.health / 3 * healthScale * healthWeight),
      defense: Math.round(rec.attack * 0.22 * healthScale * defenseWeight),
      speed: { sword: 33, fire: 31, guard: 26, medic: 29, array: 36 }[job],
      critRate: 0.14, comboRate: 0.06, dodgeRate: 0.07, dodgeResist: 0.04,
    })
    player.role = job === 'guard' ? 'shield' : job
    return player
  })
}

function mitigationDamage(target, raw) {
  return Math.floor(target.stats.calculateDamageReduction(raw))
}

function applyPacket(target, amount) {
  // Amount has already passed defense; spend the current shield pool once.
  const shields = target.buffs.filter(buff => buff.type === 'shield' && buff.duration > 0 && buff.value > 0)
    .sort((a, b) => b.value - a.value)
  for (const shield of shields) {
    const absorb = Math.min(amount, shield.value)
    shield.value -= absorb
    amount -= absorb
  }
  target.currentHealth = Math.max(0, target.currentHealth - amount)
}

function fight(stage, tier, roster, profile, mode, seed) {
  const random = Math.random
  Math.random = rng(seed)
  try {
    const enemy = makeEnemy(stage.zone, stage.diff, tier)
    const players = makeTeam(stage, roster, profile)
    const manager = new CombatManager(null, null)
    manager.start()
    const cooldowns = new Map()
    const key = coefficients
    let marks = 0
    let momentum = 0
    let burns = []
    let medicines = []
    let eye = null
    let interceptUntil = 0
    let shortened = null
    let shieldUsed = 0
    let healed = 0
    let assists = 0
    let interceptions = 0
    for (let round = 1; round <= maxRounds; round++) {
      const available = (id) => (cooldowns.get(id) ?? 1) <= round
      const spend = (id, cooldown) => cooldowns.set(id, round + cooldown)
      const tank = players.find(p => p.role === 'shield' && p.currentHealth > 0)
      if (mode === 'mechanic' && tier === 'boss') {
        // Defined synthetic hazards, not any existing Boss AI.
        if (round % 4 === 3) {
          for (const p of players.filter(p => p.currentHealth > 0)) {
            p.addBuff({ type: 'damage_over_time', source: 'audit-hazard', duration: 3, value: Math.floor(p.stats.maxHealth * 0.055) })
          }
        }
        if (round % 4 === 1) {
          enemy.addBuff({ type: 'shield', source: 'audit-hazard', duration: 2, value: Math.floor(enemy.stats.maxHealth * 0.06) })
        }
      }
      for (const p of [...players, enemy].filter(p => p.currentHealth > 0)) {
        p.applyBuffs()
        p.tickDebuffs()
      }
      for (const burn of burns.filter(burn => burn.ticks > 0)) {
        if (enemy.currentHealth <= 0) break
        applyPacket(enemy, burn.amount)
        burn.ticks--
      }
      burns = burns.filter(burn => burn.ticks > 0)
      for (const medicine of medicines) {
        if (medicine.target.currentHealth > 0) healed += medicine.target.heal(medicine.amount)
        medicine.ticks--
      }
      medicines = medicines.filter(medicine => medicine.ticks > 0)
      if (enemy.currentHealth <= 0) return { win: 1, round, shieldUsed, healed, assists, interceptions }
      if (!players.some(p => p.currentHealth > 0)) return { win: 0, round, shieldUsed, healed, assists, interceptions }

      const attacking = []
      const originals = new Map()
      const hits = new Map()
      const enemyDamage = enemy.stats.damage
      const team = players.filter(p => p.currentHealth > 0)
      const ratio = p => p.currentHealth / p.stats.maxHealth
      const lowest = team.reduce((best, p) => ratio(p) < ratio(best) ? p : best)
      const addAttack = (p, multiplier = 1, id = null, afterHit = null) => {
        originals.set(p, p.stats.damage)
        p.stats.damage = Math.max(1, Math.floor(p.stats.damage * multiplier))
        attacking.push(p)
        if (id) hits.set(p.name, { id, afterHit })
      }
      const addBurn = (raw, ticks) => {
        if (burns.length < 4) burns.push({ amount: mitigationDamage(enemy, raw), ticks })
      }
      const addShield = (p, maxHealthRatio) => {
        p.buffs = p.buffs.filter(buff => !(buff.type === 'shield' && buff.source === 'stand'))
        p.addBuff({ type: 'shield', source: 'stand', duration: 2, value: Math.floor(tank.stats.maxHealth * maxHealthRatio) })
      }

      for (const p of team) {
        if (p.isStunned()) continue
        if (mode === 'basic') { addAttack(p); continue }
        const attack = p.stats.damage
        if (p.name === 'sword') {
          if (stage.phase >= 3 && available('pierce') && enemy.buffs.some(b => b.type === 'shield' && b.value > 0)) {
            spend('pierce', 4)
            // CombatManager has no per-hit shield pierce hook. Apply an equivalent
            // capped shield strike on hit; this is an approximation for the audit.
            addAttack(p, key.pierce, 'pierce', () => {
              for (const shield of enemy.buffs.filter(b => b.type === 'shield')) shield.value = Math.floor(shield.value * 0.65)
            })
          } else if (stage.phase >= 2 && available('reap') && marks >= 2) {
            spend('reap', 3)
            const count = marks
            addAttack(p, key.reap + count * key.mark, 'reap', () => { marks -= count })
          } else if (available('point')) {
            spend('point', 2)
            addAttack(p, key.point, 'point', () => { marks = Math.min(4, marks + 1) })
          } else addAttack(p)
        } else if (p.name === 'fire') {
          if (stage.phase >= 2 && available('ignite') && burns.reduce((total, b) => total + b.ticks, 0) >= 2) {
            spend('ignite', 3)
            addAttack(p, key.ignite, 'ignite', () => {
              const spent = burns.splice(0, 2)
              const amount = spent.reduce((total, b) => total + b.ticks * b.amount, 0)
              applyPacket(enemy, Math.floor(Math.min(amount * key.burnSpent, mitigationDamage(enemy, attack * 1.45))))
            })
          } else if (stage.phase >= 3 && available('seal') && tier === 'boss' && round % 4 === 0) {
            spend('seal', 4)
            addAttack(p, key.seal, 'seal', () => addBurn(attack * key.longBurn, 4))
          } else if (available('sign')) {
            spend('sign', 2)
            addAttack(p, key.sign, 'sign', () => addBurn(attack * key.burn, 3))
          } else addAttack(p)
        } else if (p.name === 'medic') {
          const afflicted = team.filter(target => target.buffs.some(b => b.type === 'damage_over_time'))
          if (stage.phase >= 2 && available('cleanse') && afflicted.length) {
            spend('cleanse', 3)
            const target = afflicted.reduce((best, next) => ratio(next) < ratio(best) ? next : best)
            target.buffs.splice(target.buffs.findIndex(b => b.type === 'damage_over_time'), 1)
            healed += target.heal(p.stats.maxHealth * key.cleanseHeal)
          } else if (available('heal') && ratio(lowest) <= 0.70) {
            spend('heal', 2)
            healed += lowest.heal(p.stats.maxHealth * key.heal)
          } else if (stage.phase >= 3 && available('medicine') && ratio(lowest) <= 0.82) {
            spend('medicine', 4)
            medicines.push({ target: lowest, ticks: 3, amount: p.stats.maxHealth * key.medicine })
          } else addAttack(p)
        } else if (p.name === 'guard') {
          if (stage.phase >= 3 && available('intercept') && ratio(lowest) <= 0.55 && lowest !== p && ratio(p) > 0.50) {
            spend('intercept', 4)
            interceptUntil = round + 1
          } else if (available('shield') && (round === 1 || ratio(lowest) <= 0.78) && !p.buffs.some(b => b.type === 'shield' && b.value > 0)) {
            spend('shield', 3)
            addShield(p, key.shield)
            const others = team.filter(x => x !== p)
            if (others.length) addShield(others.reduce((best, next) => ratio(next) < ratio(best) ? next : best), key.shieldAlly)
          } else if (stage.phase >= 2 && available('counter') && momentum >= 2) {
            spend('counter', 3)
            const count = momentum
            addAttack(p, key.counter + key.momentum * count, 'counter', () => { momentum -= count })
          } else addAttack(p)
        } else if (p.name === 'array') {
          if (stage.phase >= 2 && available('weaken') && tier === 'boss' && (round % 4 === 1 || ratio(lowest) < 0.45)) {
            spend('weaken', 3)
            enemy.stats.damage = Math.floor(enemyDamage * (1 - (round % 4 === 1 ? key.arrayBossWeaken : key.weaken)))
          } else if (stage.phase >= 3 && available('balance') && round > 1 && !shortened && team.some(x => x.name === 'sword' || x.name === 'fire')) {
            spend('balance', 5)
            shortened = { until: round + 1 }
          } else if (available('eye') && team.length > 1 && team.some(x => x.name === 'sword' || x.name === 'fire') && !eye) {
            spend('eye', 3)
            eye = { amount: mitigationDamage(enemy, attack * key.assist), until: round + 1 }
          } else addAttack(p)
        }
      }

      const result = manager.executeTurn(attacking, enemy, team)
      enemy.stats.damage = enemyDamage
      for (const [p, amount] of originals) p.stats.damage = amount
      for (const hit of result.results) {
        if (hit.isDodged) continue
        if (hit.shieldAbsorbed > 0 && hit.attacker === enemy.name) {
          shieldUsed += hit.shieldAbsorbed
          if (tank?.currentHealth > 0) momentum = Math.min(4, momentum + 1)
        }
        if (hit.attacker === enemy.name && interceptUntil >= round && tank?.currentHealth > 0 && hit.defender !== tank.name && hit.damage > 0) {
          const target = team.find(p => p.name === hit.defender)
          if (target.currentHealth > 0) {
            const transfer = Math.floor(hit.damage * key.intercept)
            target.currentHealth += transfer
            applyPacket(tank, transfer)
            interceptUntil = 0
            interceptions++
          }
        }
        const active = hits.get(hit.attacker)
        if (!active || enemy.currentHealth <= 0) continue
        active.afterHit?.()
        // One derivative per eligible action: eye first, otherwise a cooldown refund.
        if (hit.attacker !== 'array' && eye && eye.until >= round && enemy.currentHealth > 0) {
          applyPacket(enemy, eye.amount)
          assists++
          eye = null
        } else if (hit.attacker !== 'array' && shortened && shortened.until >= round) {
          cooldowns.set(active.id, Math.max(round + 1, (cooldowns.get(active.id) ?? round + 1) - 1))
          shortened = null
        }
      }
      if (eye?.until <= round) eye = null
      if (shortened?.until <= round) shortened = null
      if (enemy.currentHealth <= 0) return { win: 1, round, shieldUsed, healed, assists, interceptions }
      if (!players.some(p => p.currentHealth > 0)) return { win: 0, round, shieldUsed, healed, assists, interceptions }
    }
    return { win: 0, round: maxRounds, shieldUsed, healed, assists, interceptions }
  } finally {
    Math.random = random
  }
}

const rosters = []
for (let i = 0; i < jobs.length; i++) {
  for (let j = i + 1; j < jobs.length; j++) {
    for (let k = j + 1; k < jobs.length; k++) rosters.push([jobs[i], jobs[j], jobs[k]])
  }
}

function measure(stage, tier, roster, profile, mode) {
  const winRounds = []
  for (let i = 0; i < runs; i++) {
    const result = fight(stage, tier, roster, profile, mode, 13579 + i * 7919)
    if (result.win) winRounds.push(result.round)
  }
  winRounds.sort((a, b) => a - b)
  const percent = n => (n * 100).toFixed(1)
  return `${percent(winRounds.length / runs)}%/${winRounds[Math.ceil(winRounds.length / 2) - 1] ?? '-'}r`
}

console.log(`Runs/cell: ${runs}, seed = 13579 + i*7919. Win % / median winning rounds (cap ${maxRounds}r).`)
for (const stage of stages) {
  const tierStats = ['normal', 'elite', 'boss'].map(tier => {
    const { name, stats } = makeEnemy(stage.zone, stage.diff, tier)
    return `${name}=${stats.maxHealth}/${stats.damage}/${stats.defense}`
  })
  console.log(`\nPhase ${stage.phase}: ${stage.zone}/${stage.diff} HP/ATK/DEF: ${tierStats.join(', ')}`)
  const reference = ['sword', 'fire', 'guard']
  console.log('Recommended normal/elite/Boss: ' + ['normal', 'elite', 'boss']
    .map(tier => measure(stage, tier, reference, 'recommended', 'skills')).join('  '))
  console.log('Geared roster             | Basic Boss | Skill mob  | Skill elite | Skill Boss | Hazard Boss')
  for (const roster of rosters) {
    const values = [measure(stage, 'boss', roster, 'geared', 'basic'),
      ...['normal', 'elite', 'boss'].map(tier => measure(stage, tier, roster, 'geared', 'skills')),
      measure(stage, 'boss', roster, 'geared', 'mechanic')]
    console.log(`${roster.join('/').padEnd(25)} | ${values.join(' | ')}`)
  }
  console.log('Hazard Boss gear sensitivity (-20%, nominal, +20%):')
  for (const roster of [reference, ['sword', 'medic', 'array']]) {
    console.log(`  ${roster.join('/')}: ${['low', 'geared', 'high']
      .map(profile => measure(stage, 'boss', roster, profile, 'mechanic')).join(' | ')}`)
  }
}

// Unit checks on the common components and numeric budgets, independent of win-rate.
assert.equal(mitigationDamage(new CombatEntity('t', 1, { defense: 10000 }), 100), 50)
assert.equal(mitigationDamage(new CombatEntity('t', 1, { defense: 10000, finalDamageReduce: 0.4 }), 100), 30)
assert.ok(coefficients.burnSpent <= 1)
for (const stage of stages) {
  const roster = ['sword', 'fire', 'guard']
  assert.deepEqual(fight(stage, 'boss', roster, 'geared', 'skills', 71), fight(stage, 'boss', roster, 'geared', 'skills', 71))
}
