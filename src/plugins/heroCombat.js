import { BATTLE_SPIRIT_ATTACK, BATTLE_SPIRIT_ROUND, HERO_SHIELD_CAP, getCombatShield, initBattleSpirit, restoreBattleSpirit } from './battleResources.js'

// One instance per encounter: cooldowns, marks and formations never enter the save.
export function createHeroCombat(players, opponents, report = {}) {
  const enemies = [opponents].flat()
  const enemySet = new Set(enemies)
  const frontEnemy = () => enemies.find(enemy => enemy.currentHealth > 0)
  const heroStates = new Map(players.filter(player => player.heroCombat).map(player => [player, {
    cooldowns: new Map(), marks: 0, resolve: 0, cursor: 0, lastSword: -Infinity
  }]))
  for (const player of heroStates.keys()) initBattleSpirit(player)
  const burns = []
  const remedies = []
  const weakened = new Map()
  const brokenDefense = new Map()
  const starMarks = new Map()
  let formation, guard
  let round = 0
  const pct = player => player.currentHealth / player.stats.maxHealth
  const allies = player => players.filter(ally => ally !== player && ally.currentHealth > 0).sort((a, b) => pct(a) - pct(b))
  const shieldTotal = getCombatShield
  const shield = (source, target, ratio, skillName) => {
    if (!target) return
    if (source.heroCombat.sigils?.includes('aid')) ratio *= 1.08
    const value = Math.floor(Math.min(source.stats.maxHealth * ratio, target.stats.maxHealth * HERO_SHIELD_CAP - shieldTotal(target)))
    if (value > 0) {
      target.addBuff({ type: 'shield', value, duration: 2, source: source.name, sourceId: source.memberId })
      report.shield?.(source, target, value, skillName)
    }
  }
  const heal = (source, target, ratio) => {
    if (!target || target.currentHealth <= 0) return
    if (source.heroCombat.sigils?.includes('aid')) ratio *= 1.08
    const value = target.heal(source.stats.maxHealth * ratio)
    report.heal?.(source, target, value)
    return value
  }
  const passive = (player, id) => player.heroCombat.passives.includes(id)
  const gear = player => player.heroCombat.gear || {}
  const shorten = (state, skillId) => {
    if (skillId && state.cooldowns.has(skillId)) state.cooldowns.set(skillId, Math.max(round + 1, state.cooldowns.get(skillId) - 1))
  }
  const snapshot = (source, ratio, target) => Math.floor(target.stats.calculateDamageReduction(source.stats.damage * ratio))
  const derived = (results, source, target, value, skillName, afterDamage) => {
    if (target.currentHealth <= 0 || value < 1) return
    const hpBefore = target.currentHealth
    const result = target.takeDamage(value, source, { cannotDodge: true, derived: true, mitigated: true })
    afterDamage?.(result)
    const hit = { ...result, attacker: source.name, defender: target.name, skillName,
      kind: skillName.includes('灼烧') || skillName === '霜痕' ? 'dot' : 'followup',
      hpLost: hpBefore - target.currentHealth,
      attackerId: source.memberId ?? null, defenderId: target.memberId ?? null,
      attackerHP: source.currentHealth, defenderHP: target.currentHealth,
      attackerMaxHP: source.stats.maxHealth, defenderMaxHP: target.stats.maxHealth }
    results.push(hit)
    report.impact?.(hit)
    return result
  }
  function addBurn(source, ratio, ticks, ignitable, target) {
    const same = burns.findIndex(b => b.target === target && b.source === source && b.ratio === ratio)
    if (same >= 0) burns.splice(same, 1)
    const burn = { source, target, ratio, value: snapshot(source, ratio, target), ticks, next: round + 1, ignitable }
    burns.push(burn)
    return burn
  }

  function triggerFormation(player, results, healedTarget, target = frontEnemy()) {
    if (!formation || formation.source === player || formation.source.currentHealth <= 0 || !target || target.currentHealth <= 0) return
    const { source, ratio, refund, skillId } = formation
    if (healedTarget && (!gear(source).legendary || source.heroCombat.branch)) return
    formation = null
    const state = heroStates.get(source)
    if (passive(source, '拾签') && state.lastAssist && state.lastAssist !== player) shorten(state, `${source.heroCombat.id}:0`)
    state.lastAssist = player
    if (gear(source).four && !skillId) shorten(state, `${source.heroCombat.id}:2`)
    if (refund && heroStates.has(player)) shorten(heroStates.get(player), heroStates.get(player).lastSkill)
    if (healedTarget) shield(source, healedTarget, .08)
    else derived(results, source, target, snapshot(source, ratio, target), '落枢·协击')
  }

  function beginRound() {
    round++
    const results = []
    if (round === 1) {
      for (const player of heroStates.keys()) {
        if (passive(player, '立足')) shield(player, player, player.heroCombat.branch ? .13 : .07)
        if (player.heroCombat.sigils?.includes('opening')) shield(player, player, .05)
      }
    }
    if (formation?.until < round) {
      if (passive(formation.source, '余度')) shorten(heroStates.get(formation.source), `${formation.source.heroCombat.id}:0`)
      formation = null
    }
    if (guard?.until < round) guard = null
    for (const [target, weaken] of weakened) if (target.currentHealth <= 0 || weaken.until < round) weakened.delete(target)
    for (const [target, mark] of starMarks) if (target.currentHealth <= 0 || mark.until < round) starMarks.delete(target)
    for (const [target, defenseBreak] of brokenDefense) {
      if (target.currentHealth <= 0) brokenDefense.delete(target)
      else if (defenseBreak.until < round) {
        if (passive(defenseBreak.source, '霜痕')) derived(results, defenseBreak.source, target, snapshot(defenseBreak.source, .22, target), '霜痕')
        brokenDefense.delete(target)
      }
    }
    for (let index = burns.length - 1; index >= 0; index--) {
      const burn = burns[index]
      const enemy = burn.target
      if (enemy.currentHealth <= 0) { burns.splice(index, 1); continue }
      if (burn.next > round) continue
      if (burn.delayLast && burn.ticks === 1) {
        burn.delayLast = false
        burn.next++
        continue
      }
      derived(results, burn.source, enemy, burn.value, '灼烧', hit => {
        if (!hit.shieldAbsorbed || !passive(burn.source, '燎铠')) return
        let extra = Math.floor(hit.shieldAbsorbed * .2)
        for (const buff of enemy.buffs) {
          if (buff.type !== 'shield' || buff.duration <= 0 || extra <= 0) continue
          const absorbed = Math.min(buff.value, extra)
          buff.value -= absorbed
          extra -= absorbed
        }
      })
      burn.next++
      if (--burn.ticks <= 0) {
        burns.splice(index, 1)
        const state = heroStates.get(burn.source)
        if (passive(burn.source, '火种') && burn.ignitable && state.fireSeedRound !== round) {
          state.fireSeedRound = round
          addBurn(burn.source, .12, 1, false, enemy)
        }
      }
    }
    for (let index = remedies.length - 1; index >= 0; index--) {
      const remedy = remedies[index]
      let recovered = 0
      if (remedy.shieldFirst && remedy.target.currentHealth > 0) {
        shield(remedy.source, remedy.target, remedy.ratio)
        remedy.shieldFirst = false
      } else recovered = heal(remedy.source, remedy.target, remedy.ratio)
      if (--remedy.ticks === 0) {
        if (recovered > 0 && remedy.skill && passive(remedy.source, '留方')) shorten(heroStates.get(remedy.source), remedy.skill)
        remedies.splice(index, 1)
      }
    }
    return results
  }

  function useAdvanced(player, state, skill, wounded, cleanseTarget, ally, enemy) {
    const { mode, a, b } = skill.effect
    const enhanced = passive(player, skill.passiveNames[0]) || player.heroCombat.talent === 'mastery'
    const power = enhanced ? 1.12 : 1
    const attack = { skill, multiplier: a * power }
    const support = { skill, skipAttack: true }
    switch (mode) {
      case 'swordBuild':
      case 'fireLay':
      case 'fireSeal': return attack
      case 'swordBreak': return { ...attack, bypassShield: b }
      case 'swordSpend':
      case 'swordCap':
        if (state.marks >= (mode === 'swordCap' ? 4 : 2)) return { ...attack, multiplier: (a + b * state.marks) * power }
        return
      case 'fireConsume':
        if (burns.some(burn => burn.target === enemy && burn.source === player && burn.ignitable)) return attack
        return
      case 'medicine':
      case 'rescue':
        if (!wounded || pct(wounded) >= b) return
        if (heal(player, wounded, a * power) > 0) triggerFormation(player, null, wounded)
        if (mode === 'rescue') shield(player, wounded, .13 * power)
        return { ...support, target: wounded }
      case 'cleanse': {
        if (!cleanseTarget) return
        const index = cleanseTarget.buffs.findIndex(buff => buff.type === 'damage_over_time' && buff.duration > 0)
        cleanseTarget.buffs.splice(index, 1)
        if (heal(player, cleanseTarget, a * power) > 0) triggerFormation(player, null, cleanseTarget)
        shield(player, cleanseTarget, b * power)
        return { ...support, target: cleanseTarget }
      }
      case 'remedy':
      case 'teamRemedy': {
        if (!wounded || pct(wounded) >= b) return
        const targets = mode === 'remedy' ? [wounded] : [player, ...allies(player)].sort((first, second) => pct(first) - pct(second)).slice(0, 2)
        const eligible = targets.filter(target => pct(target) < .95 && !remedies.some(remedy => remedy.target === target && remedy.ticks >= 2))
        if (!eligible.length) return
        for (const target of eligible) remedies.push({ source: player, target, ratio: a * power, ticks: 2 })
        return { ...support, target: eligible[0] }
      }
      case 'guardShield':
      case 'guardTeam':
        if ([player, ...allies(player)].every(target => shieldTotal(target) >= target.stats.maxHealth * .1)) return
        shield(player, player, a * power)
        for (const target of mode === 'guardTeam' ? allies(player) : [ally]) shield(player, target, b * power)
        return support
      case 'guardCover':
        if (!ally || guard) return
        shield(player, ally, b * power)
        guard = { source: player, target: ally, until: round + 1, ratio: a }
        return support
      case 'guardSpend':
      case 'guardCap':
        if (state.resolve >= (mode === 'guardCap' ? 4 : 2)) return { ...attack, multiplier: (a + b * state.resolve) * power }
        return
      case 'arrayWeaken':
        if (weakened.has(enemy)) return
        weakened.set(enemy, { source: player, until: round + 1, value: enemy.tier === 'boss' ? Math.min(.25, a + (enhanced ? .03 : 0)) : b + (enhanced ? .03 : 0) })
        return { ...support, target: enemy }
      case 'arrayAssist':
      case 'arrayCap':
        if (formation || !ally) return
        formation = { source: player, until: round + b, ratio: a * power, refund: mode === 'arrayCap', skillId: skill.id }
        return support
      case 'arrayHaste': {
        const target = allies(player).find(other => {
          const allyState = heroStates.get(other)
          return allyState?.cooldowns.get(allyState.lastSkill) > round + 1
        })
        if (!target) return
        const allyState = heroStates.get(target)
        for (let step = 0; step < a + Number(enhanced); step++) shorten(allyState, allyState.lastSkill)
        shield(player, target, b)
        return support
      }
    }
  }

  function useSkill(player, state, skill, wounded, cleanseTarget, enemy) {
    const { name, effect, heroTier } = skill
    const branch = heroTier === 0 ? player.heroCombat.branch : null
    const attack = { skill, multiplier: effect.damagePercent ?? 1 }
    const support = { skill, skipAttack: true }
    const ally = allies(player)[0]
    if (effect.mode) return useAdvanced(player, state, skill, wounded, cleanseTarget, ally, enemy)
    switch (name) {
      case '点寒':
        if (branch === 'left') attack.multiplier += .45
        if (passive(player, '守鞘') && round - state.lastSword >= 3) attack.multiplier *= 1.12
        return attack
      case '回锋':
        if (state.marks < 2) return
        return { ...attack, multiplier: attack.multiplier + .38 * state.marks }
      case '截锋': return state.marks < 2 ? attack : undefined
      case '穿霜': return { ...attack, bypassShield: .35 }
      case '朱签':
      case '封炉': return attack
      case '百灯焚': return burns.some(burn => burn.target === enemy && burn.source === player && burn.ignitable) ? attack : undefined
      case '引烛': {
        const fuel = burns.filter(burn => burn.source === player && burn.target === enemy && burn.ignitable && !burn.extended)
          .sort((first, second) => (first.next + first.ticks) - (second.next + second.ticks))[0]
        if (fuel) return { ...attack, fuel }
        return
      }
      case '回春引': {
        if (!wounded || pct(wounded) >= .7) return
        const deep = pct(wounded) <= .35
        const value = .23 * (deep && passive(player, '望诊') ? (branch ? 1.28 : 1.15) : 1) * (branch === 'left' && deep ? 1.7 : 1)
        const converted = !branch && deep && gear(player).legendary ? value * .3 : 0
        const effective = heal(player, wounded, value - converted)
        if (converted) shield(player, wounded, converted)
        if (branch === 'right') shield(player, wounded, .12)
        if (passive(player, '积露')) shield(player, wounded, Math.min(.06, Math.max(0, value - converted - effective / player.stats.maxHealth) * .35))
        if (effective > 0) triggerFormation(player, null, wounded)
        return support
      }
      case '净露': {
        if (!cleanseTarget) return
        const dots = cleanseTarget.buffs.filter(b => b.type === 'damage_over_time' && b.duration > 0)
        if (passive(player, '辨毒')) dots.sort((a, b) => b.duration * b.value - a.duration * a.value)
        cleanseTarget.buffs.splice(cleanseTarget.buffs.indexOf(dots[0]), 1)
        if (heal(player, cleanseTarget, .10) > 0) triggerFormation(player, null, cleanseTarget)
        if (gear(player).two) state.cleaned = cleanseTarget
        if (passive(player, '余香')) remedies.push({ source: player, target: cleanseTarget, ratio: .04, ticks: 1 })
        return { ...support, target: cleanseTarget }
      }
      case '护脉': {
        const target = [player, ...allies(player)].filter(p => pct(p) >= .7 && pct(p) < .9 && shieldTotal(p) === 0)
          .sort((first, second) => pct(first) - pct(second))[0]
        if (!target) return
        shield(player, target, effect.shieldHealth)
        return { ...support, target }
      }
      case '续脉散': {
        const marked = gear(player).two && state.cleaned?.currentHealth > 0 && pct(state.cleaned) < .85 ? state.cleaned : null
        const target = marked || wounded
        if (!target || pct(target) >= .85 || remedies.some(r => r.target === target && r.ticks >= 2)) return
        const shieldFirst = Boolean(marked && gear(player).four)
        const warm = passive(player, '温服')
        if (warm && shieldFirst) shield(player, target, .105)
        else if (warm && heal(player, target, .105) > 0) triggerFormation(player, null, target)
        if (marked) state.cleaned = null
        remedies.push({ source: player, target, ratio: .105, ticks: warm ? 2 : 3, shieldFirst: !warm && shieldFirst, skill: skill.id })
        return { ...support, target }
      }
      case '立山':
        if (shieldTotal(player) >= player.stats.maxHealth * .18 && (!ally || shieldTotal(ally) >= player.stats.maxHealth * .14)) return
        if (!branch && ally && gear(player).legendary) {
          shield(player, player, .32 * .7)
          shield(player, ally, .32 * .3)
        } else {
          shield(player, player, branch === 'left' ? .28 : .18)
          shield(player, ally, branch === 'left' ? .20 : .14)
        }
        if (branch === 'right') shield(player, allies(player)[1], .14)
        return support
      case '回岩':
        return state.resolve >= 2 ? { ...attack, multiplier: (attack.multiplier + .24 * state.resolve) * (state.broken && passive(player, '稳膝') ? 1.12 : 1) } : undefined
      case '叩关': return attack
      case '横关': {
        const target = passive(player, '看旗') ? allies(player).find(p => shieldTotal(p) === 0) || ally : ally
        if (!target || guard) return
        guard = { source: player, target, until: round + 1 }
        return { ...support, target }
      }
      case '落枢':
        if (formation || !ally) return
        formation = { source: player, until: round + 1 + (branch === 'left' ? 2 : 0) + (!state.formed && passive(player, '认星') ? (branch ? 2 : 1) : 0) + (state.extendFormation ? 1 : 0), ratio: branch === 'right' ? 1.85 : 1.18 }
        state.formed = true
        state.extendFormation = false
        return support
      case '照星': return starMarks.has(enemy) ? undefined : attack
      case '封步':
        if (weakened.has(enemy)) return
        weakened.set(enemy, { source: player, until: round + 1, value: enemy.tier === 'boss' ? .18 + (passive(player, '测刻') ? .05 : 0) : .28 })
        return { ...support, target: enemy }
      case '定衡': {
        const candidates = allies(player).filter(p => {
          const other = heroStates.get(p)
          return other?.lastSkill && other.cooldowns.get(other.lastSkill) > round + 1
        })
        const target = passive(player, '顺盘') ? candidates.find(p => !heroStates.get(p).balanced) || candidates[0] : candidates[0]
        if (!target) return
        const other = heroStates.get(target)
        shorten(other, other.lastSkill)
        other.balanced = true
        return { ...support, target }
      }
      default: return
    }
  }

  function plan(player, target) {
    if (enemySet.has(player)) {
      const weaken = weakened.get(player)
      const action = { multiplier: 1 - (weaken?.value || 0) }
      if (weaken) {
        if (formation?.source === weaken.source && passive(weaken.source, '封后')) formation.until++
        if (gear(weaken.source).two) heroStates.get(weaken.source).extendFormation = true
        weakened.delete(player)
      }
      if (guard?.target === target && guard.source.currentHealth > 0) {
        action.cover = guard.source
        action.redirect = amount => {
          const redirected = Math.floor(amount * action.coverRatio)
          if (redirected > 0) guard = null
          action.redirected = redirected
          return redirected
        }
        action.coverRatio = guard.ratio || .32
      }
      return action
    }
    const state = heroStates.get(player)
    const mark = starMarks.get(target)
    const starAssist = Boolean(mark && mark.source !== player)
    const defenseMultiplier = (brokenDefense.has(target) ? .88 : 1) * (starAssist ? .85 : 1)
    if (!state) return { defenseMultiplier }
    const skills = player.heroCombat.actives
    const wounded = [player, ...allies(player)].sort((a, b) => pct(a) - pct(b))[0]
    const cleanseTarget = [player, ...allies(player)].find(p => p.buffs.some(b => b.type === 'damage_over_time' && b.duration > 0))
    for (let offset = 0; offset < skills.length; offset++) {
      const index = (state.cursor + offset) % skills.length
      const skill = skills[index]
      const spiritCost = skill.spiritCost ?? 0
      if ((state.cooldowns.get(skill.id) || 0) > round || player.battleSpirit < spiritCost) continue
      report.startCast?.()
      // Support skills can emit multiple effects inside useSkill; each must
      // snapshot the same post-cast balance. Ineligible skills spend nothing.
      player.battleSpirit -= spiritCost
      const action = useSkill(player, state, skill, wounded, cleanseTarget, target)
      if (!action) {
        player.battleSpirit += spiritCost
        continue
      }
      state.cursor = (index + 1) % skills.length
      state.lastSkill = skill.id
      state.cooldowns.set(skill.id, round + skill.cooldown)
      state.casts ||= new Set()
      if (!state.casts.has(skill.id)) {
        const first = state.casts.size === 0
        const tempo = first && player.heroCombat.sigils?.includes('tempo')
        const origin = skill.heroTier === 0 && player.heroCombat.talent === 'origin'
        const linked = skill.passiveNames && passive(player, skill.passiveNames[1])
        if (tempo || origin || linked) shorten(state, skill.id)
        state.casts.add(skill.id)
      }
      if (!action.skipAttack && player.heroCombat.sigils?.includes('force')) action.multiplier *= 1.08
      report.cast?.(player, skill, action.skipAttack, action.target || player)
      return { defenseMultiplier, ...action }
    }
    restoreBattleSpirit(player, BATTLE_SPIRIT_ATTACK)
    return { defenseMultiplier }
  }

  function afterHit(player, target, action, result, results) {
    if (result.dodged) return
    if (enemySet.has(player)) {
      const cover = action?.cover
      if (action?.redirected && cover) {
        const amount = passive(cover, '铁衣') ? .92 * action.redirected : action.redirected
        derived(results, player, cover, amount, '横关·分担')
        const state = heroStates.get(cover)
        state.covered = target
        if ((gear(cover).two || action.coverRatio > .32) && state.coverRound !== round) {
          state.resolve = Math.min(4, state.resolve + 1)
          state.coverRound = round
        }
      }
      for (const [hero, state] of heroStates) {
        const providedShield = hero.memberId == null ? result.shieldSources?.includes(hero.name) : result.shieldSourceIds?.includes(hero.memberId)
        if (providedShield && (passive(hero, '留岩') || hero.role === 'shield')) {
          if (state.resolveRound !== round) { state.resolveRound = round; state.shieldGains = 0 }
          if (state.shieldGains < (passive(hero, '留岩') ? 2 : 1)) {
            state.resolve = Math.min(4, state.resolve + 1)
            state.shieldGains++
          }
        }
        if (hero === target && result.shieldAbsorbed > 0 && shieldTotal(target) === 0) {
          state.broken = true
          if (hero.role === 'shield' && hero.currentHealth > 0 && !action?.redirected && (state.counterRound ?? -3) + 2 <= round) {
            state.counterRound = round
            derived(results, hero, player, snapshot(hero, .38, player), '破盾·反击')
          }
        }
      }
      return
    }
    const mark = starMarks.get(target)
    if (mark && mark.source !== player) starMarks.delete(target)
    const state = heroStates.get(player)
    if (!state || !action?.skill) return
    const { name, heroTier, id } = action.skill
    const branch = heroTier === 0 ? player.heroCombat.branch : null
    let generated = false
    const { mode, b } = action.skill.effect
    const enemy = target
    switch (mode) {
      case 'swordBuild': state.marks = Math.min(4, state.marks + b); break
      case 'swordSpend':
      case 'swordCap': state.marks = 0; break
      case 'swordBreak':
        if (state.marks) brokenDefense.set(enemy, { source: player, until: round + 2 })
        break
      case 'fireLay':
      case 'fireSeal':
        addBurn(player, b, 3, true, enemy)
        if (mode === 'fireSeal') enemy.addBuff({ type: 'heal_down', value: .25, duration: 3 })
        break
      case 'fireConsume': {
        const fuel = burns.filter(burn => burn.target === enemy && burn.source === player && burn.ignitable).slice(0, 2)
        for (const burn of fuel) burns.splice(burns.indexOf(burn), 1)
        generated = Boolean(derived(results, player, enemy, b * fuel.reduce((sum, burn) => sum + burn.value * burn.ticks, 0), '引燃'))
        break
      }
      case 'guardSpend':
      case 'guardCap':
        state.resolve = 0
        {
          const ratio = passive(player, action.skill.passiveNames[0]) || player.heroCombat.talent === 'mastery' ? .09 * 1.12 : .09
          shield(player, player, ratio)
          if (mode === 'guardCap') for (const ally of allies(player)) shield(player, ally, ratio)
        }
        break
    }
    switch (name) {
      case '点寒': {
        const before = state.marks
        const setMark = gear(player).two && result.shieldAbsorbed > 0 && state.setMarkRound !== round
        if (setMark) state.setMarkRound = round
        state.marks = Math.min(4, state.marks + (branch === 'right' ? 2 : 1) + (!state.marked && passive(player, '起锋') ? (branch ? 2 : 1) : 0) + Number(setMark))
        if (gear(player).legendary && !branch && before < 4 && state.marks === 4 && !state.maxMarked) {
          state.maxMarked = true
          shorten(state, `${player.heroCombat.id}:1`)
        }
        state.marked = true
        state.lastSword = round
        break
      }
      case '回锋':
        if (gear(player).four && state.marks >= 2) state.weakPoint = true
        state.marks = state.marks === 4 && passive(player, '余刃') ? 1 : 0
        state.lastSword = round
        if (!result.isDead && passive(player, '藏息')) shorten(state, `${player.heroCombat.id}:0`)
        break
      case '截锋':
        state.marks = Math.min(4, state.marks + 1)
        state.lastSword = round
        break
      case '穿霜':
        if (gear(player).four && state.weakPoint) {
          state.weakPoint = false
          generated = Boolean(derived(results, player, enemy, snapshot(player, .35, enemy), '霜痕归锋·弱点'))
        }
        if (state.marks) brokenDefense.set(enemy, { source: player, until: round + 2 })
        if (result.shieldAbsorbed > 0 && passive(player, '断铠')) state.marks = Math.min(4, state.marks + 1)
        state.lastSword = round
        break
      case '朱签':
      case '封炉': {
        const burn = addBurn(player, name === '朱签' ? .29 : .21, (name === '朱签' ? 3 : 4) + (branch === 'left' ? 2 : 0) + (!state.burned && passive(player, '描红') ? (player.heroCombat.branch ? 2 : 1) : 0), true, enemy)
        if (name === '朱签' && !branch && gear(player).legendary) {
          generated = Boolean(derived(results, player, enemy, burn.value, '双芯铜匣·灼烧'))
          if (generated) burn.ticks--
        }
        if (!state.burned && gear(player).two) burn.delayLast = true
        if (branch === 'right') addBurn(player, .22, 3, true, enemy)
        if (name === '封炉') enemy.addBuff({ type: 'heal_down', value: .25, duration: burns.filter(b => b.target === enemy && b.source === player).length > 1 && passive(player, '刻铜') ? 4 : 3 })
        state.burned = true
        break
      }
      case '百灯焚': {
        const fuel = burns.filter(b => b.target === enemy && b.source === player && b.ignitable).slice(0, 2)
        const value = .90 * fuel.reduce((sum, b) => sum + b.ticks * b.value, 0)
        for (const burn of fuel) burns.splice(burns.indexOf(burn), 1)
        generated = Boolean(derived(results, player, enemy, value, '引燃'))
        if (fuel.length === 2 && passive(player, '惜薪')) shorten(state, id)
        if (fuel.length === 2 && gear(player).four) addBurn(player, .18, 2, false, enemy)
        else if (fuel.length && passive(player, '灯芯')) addBurn(player, .16, 2, false, enemy)
        break
      }
      case '引烛':
        action.fuel.ticks++
        action.fuel.extended = true
        break
      case '回岩':
        if (gear(player).four && state.resolve >= 2 && state.covered?.currentHealth > 0) shield(player, state.covered, .08)
        state.resolve = 0
        state.broken = false
        if (passive(player, '盾沿')) shield(player, player, .06)
        break
      case '叩关':
        shield(player, player, action.skill.effect.shieldHealth, name)
        break
      case '照星':
        if (target.currentHealth > 0) starMarks.set(target, { source: player, until: round + 1 })
        break
    }
    if (!generated) triggerFormation(player, results, null, target)
  }
  return {
    beginRound, plan, afterHit,
    restoreRoundSpirit() { for (const player of heroStates.keys()) restoreBattleSpirit(player, BATTLE_SPIRIT_ROUND) },
    reportTo(callbacks) { report = callbacks }
  }
}
