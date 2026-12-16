import { basicSpirit, basicCanFinish, HERO_SHIELD_CAP, getCombatShield, initBattleSpirit, restoreBattleSpirit } from './battleResources.js'
import { evaluateIntentCondition } from './combatIntent.js'
import { tacticScore, tacticHints } from './heroTactics.js'
import { COMBO_MAP, getTeamCombos } from './combos.js'
import { ELITE_MAP } from './elites.js'
import { getSupportMods } from './supportRunes.js'
import { getInsightMods, mergeMods, FINISHERS } from './buildDepth.js'
import { checkBossPhase } from './bossPhases.js'
import { ultimates, RAGE_MAX, chargeRage } from './rage.js'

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

  // ---- 合击状态（每场独立，不入库）----
  const comboState = players.find(p => p.comboState)?.comboState || null
  const teamCombos = getTeamCombos(players, comboState)
  const comboCd = new Map()
  const comboCount = new Map()
  const comboCtx = { lastBroken: null, lastIgniteRound: 0, rockSpend: null, wenHealBonus: 0 }
  const comboReady = id => teamCombos.includes(id) && (comboCd.get(id) || 0) <= round && (comboCount.get(id) || 0) < (COMBO_MAP[id]?.cap ?? 0)
  const useCombo = id => { comboCd.set(id, round + (COMBO_MAP[id]?.cd || 0)); comboCount.set(id, (comboCount.get(id) || 0) + 1); report.combo?.(id) }
  const heroById = id => players.find(p => p.heroCombat?.id === id)

  // ---- 精英光环（开战生效）----
  let spiritSeal = false
  for (const enemy of enemies) {
    if (enemy.elite === 'healdown') for (const p of heroStates.keys()) p.healTakenMult = (p.healTakenMult ?? 1) * .75
    if (enemy.elite === 'spiritseal') spiritSeal = true
  }
  const pct = player => player.currentHealth / player.stats.maxHealth
  const allies = player => players.filter(ally => ally !== player && ally.currentHealth > 0).sort((a, b) => pct(a) - pct(b))
  // M2-P0：读取某技能的辅助纹修正（聚合已在 loadout 完成，这里只做汇总）
  const modsFor = (player, skillId) => {
    const hc = player.heroCombat
    const skill = hc?.actives?.find(s => s.id === skillId)
    let mods = getSupportMods(hc?.supports, skillId)
    mods = mergeMods(mods, getInsightMods(hc?.insights, skill?.name))
    if (hc?.talent2 === 'heng') mods = mergeMods(mods, { burnTicksDelta: 1, shieldDurationDelta: 1 })
    if (hc?.talent2 === 'ji' && skill && skill.cooldown <= 3) mods = mergeMods(mods, { cdDelta: -1 })
    if (hc?.finisher && FINISHERS[hc.finisher]) mods = mergeMods(mods, FINISHERS[hc.finisher].mods)
    if (player.daoFruitMods) mods = mergeMods(mods, player.daoFruitMods)
    const links = skill?.links
    if (links) {
      mods.spiritMult *= Math.max(.35,1-(links.mana||0))
      mods.damageMult *= 1+(links.power||0)
      if (links.pierce) mods.flags.defensePierce = Math.min(.95,(mods.flags.defensePierce||0)+links.pierce)
    }
    return mods
  }
  const shieldTotal = getCombatShield
  const shield = (source, target, ratio, skillName, skillId = null) => {
    if (!target) return
    if (source.heroCombat.asc===6) ratio*=1.4
    if (source.heroCombat.sigils?.includes('aid')) ratio *= 1.08
    const mods = skillId ? modsFor(source, skillId) : null
    if (mods) ratio *= mods.shieldMult
    const value = Math.floor(Math.min(source.stats.maxHealth * ratio, target.stats.maxHealth * HERO_SHIELD_CAP - shieldTotal(target)))
    if (value > 0) {
      const duration = Math.max(1, 2 + (mods?.shieldDurationDelta || 0))
      target.addBuff({ type: 'shield', value, duration, source: source.name, sourceId: source.memberId })
      report.shield?.(source, target, value, skillName)
    }
  }
  const heal = (source, target, ratio, skillId = null) => {
    if (!target || target.currentHealth <= 0) return
    if (source.heroCombat.asc===6) ratio*=1.4
    if (source.heroCombat.sigils?.includes('aid')) ratio *= 1.08
    // 合击·青焰还春（引燃后同回合治疗+25%）与·回春定衡（定衡后下一个治疗+0.08）
    if (source.heroCombat?.id === 'wen-qingheng') {
      if (comboReady('greenflame') && comboCtx.lastIgniteRound === round) { ratio *= 1.25; useCombo('greenflame') }
      if (comboCtx.wenHealBonus > 0) { ratio *= 1 + comboCtx.wenHealBonus; comboCtx.wenHealBonus = 0 }
    }
    const mods = skillId ? modsFor(source, skillId) : null
    if (mods) ratio *= mods.healMult
    const baseRatio = ratio
    if (target.noHeal) return 0
    ratio *= target.healTakenMult ?? 1
    const intended = source.stats.maxHealth * ratio
    const value = target.heal(intended)
    report.heal?.(source, target, value)
    // 溢露纹：溢出治疗转盾（抑疗折减不算溢出，只算目标满血截断的部分）
    if (mods?.flags.overflowToShield) {
      const overflow = Math.max(0, intended - value)
      if (overflow > 0) shield(source, target, overflow / source.stats.maxHealth * mods.flags.overflowToShield, '溢露纹')
    }
    // 链泉纹：弹射另一名气血最低队友（按折减前疗量计；弹射不带技能上下文，不会二次弹射）
    if (mods?.flags.healSplash) {
      const other = allies(source).find(ally => ally !== target && pct(ally) < 1)
      if (other) heal(source, other, baseRatio * mods.flags.healSplash)
    }
    return value
  }
  const passive = (player, id) => player.heroCombat.passives.includes(id)
  const bonus = (player,name,base) => player.heroCombat.passiveBonuses?.[name] ?? base
  const advancedBonus = (player,skill,base) => passive(player,skill.passiveNames[0]) ? bonus(player,skill.passiveNames[0],base) : base
  function firstCastCooldown(player,state,skill,tempo,origin) {
    const linked = skill.passiveNames?.[1]
    const count = linked && passive(player,linked) ? bonus(player,linked,1) : Number(Boolean(tempo || origin))
    for(let i=0;i<count;i++) shorten(state,skill.id)
  }
  const gear = player => player.heroCombat.gear || {}
  const shorten = (state, skillId) => {
    if (skillId && state.cooldowns.has(skillId)) state.cooldowns.set(skillId, Math.max(round + 1, state.cooldowns.get(skillId) - 1))
  }
  const snapshot = (source, ratio, target) => Math.floor(target.stats.calculateDamageReduction(source.stats.damage * ratio))
  const derived = (results, source, target, value, skillName, afterDamage) => {
    if (target.currentHealth <= 0 || value < 1) return
    if (target.elite === 'tenacity') value *= .7
    const hpBefore = target.currentHealth
    const result = target.takeDamage(value, source, { cannotDodge: true, derived: true, mitigated: true })
    afterDamage?.(result)
    const hit = { ...result, attacker: source.name, defender: target.name, skillName,
      kind: skillName.includes('灼烧') || skillName === '毒蚀' || skillName === '霜痕' ? 'dot' : 'followup',
      hpLost: hpBefore - target.currentHealth,
      attackerId: source.memberId ?? null, defenderId: target.memberId ?? null,
      attackerHP: source.currentHealth, defenderHP: target.currentHealth,
      attackerMaxHP: source.stats.maxHealth, defenderMaxHP: target.stats.maxHealth }
    results.push(hit)
    report.impact?.(hit)
    return result
  }
  function addBurn(source, ratio, ticks, ignitable, target, poison=false) {
    const same = burns.findIndex(b => b.target === target && b.source === source && b.ratio === ratio && b.poison===poison)
    if (same >= 0) burns.splice(same, 1)
    const burn = { source, target, ratio, value: snapshot(source, ratio, target), ticks, next: round + 1, ignitable }
    burn.poison=poison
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
    if (gear(source).four && !skillId) {
      const id = `${source.heroCombat.id}:2`
      if (state.cooldowns.get(id) > round + 1) report.gear?.(source,'定衡提前')
      shorten(state, id)
    }
    if (healedTarget) report.gear?.(source,'借法转盾')
    if (refund && heroStates.has(player)) shorten(heroStates.get(player), heroStates.get(player).lastSkill)
    if (healedTarget) shield(source, healedTarget, .08)
    else {
      // 鹤翼阵：协击伤害+25%（含熟练度）
      const assistBonus = players.find(p => p.formation === 'heyi')?.assistBonus || 0
      const ratioFinal = ratio * (1 + assistBonus) * (source.heroCombat.asc===13?1.7:1)
      derived(results, source, target, snapshot(source, ratioFinal, target), '落枢·协击')
      // 合击·借火布阵：协击时祝红绫有灼烧在场 → 附 0.15×攻击灼烧 2 跳
      if (comboReady('borrowfire') && burns.some(b => b.source.heroCombat?.id === 'zhu-hongling' && b.target === target && b.ticks > 0)) {
        const zhu = heroById('zhu-hongling')
        if (zhu) { addBurn(zhu, .15, 2, true, target); useCombo('borrowfire') }
      }
    }
  }

  function beginRound() {
    round++
    const results = []
    for (const player of heroStates.keys()) player.spiritPenalty = spiritSeal ? 4 : 0
    if (round === 1) {
      for (const player of heroStates.keys()) {
        if (passive(player, '立足')) shield(player, player, player.heroCombat.branch ? .13 : bonus(player,'立足',.07))
        if (player.heroCombat.sigils?.includes('opening')) shield(player, player, .05)
        if (player.openingShieldPct) shield(player, player, player.openingShieldPct)
      }
    }
    // 精英词缀每回合机制：回春/狂暴/护体
    for (const enemy of enemies) {
      if (enemy.currentHealth <= 0) continue
      const affix = ELITE_MAP[enemy.elite]
      if (!affix) continue
      if (affix.perRound === 'regen') {
        const recovered = enemy.heal(Math.floor(enemy.stats.maxHealth * .03))
        if (recovered > 0) report.heal?.(enemy, enemy, recovered)
      } else if (affix.perRound === 'berserk') {
        enemy.eliteBerserkStacks = Math.min(10, (enemy.eliteBerserkStacks || 0) + 1)
        enemy.eliteBerserkMult = 1 + enemy.eliteBerserkStacks * .03 + (enemy.currentHealth / enemy.stats.maxHealth < .4 ? .35 : 0)
      } else if (affix.perRound === 'shieldguard') {
        if (shieldTotal(enemy) <= 0) {
          if ((enemy.eliteShieldCooldown || 0) <= 0) {
            enemy.addBuff({ type: 'shield', value: Math.max(1, Math.floor(enemy.stats.maxHealth * .2)), duration: 99, source: enemy.name, sourceId: 'elite' })
            enemy.eliteShieldCooldown = 3
          } else enemy.eliteShieldCooldown -= 1
        }
      }
    }
    // 天命敌方动态词条：回生/狂性
    for (const enemy of enemies) {
      if (enemy.currentHealth <= 0 || !enemy.omenMods) continue
      if (enemy.omenMods.regenPct) { const r = enemy.heal(Math.floor(enemy.stats.maxHealth * enemy.omenMods.regenPct)); if (r > 0) report.heal?.(enemy, enemy, r) }
      if (enemy.omenMods.lowHpAtkMult && enemy.currentHealth / enemy.stats.maxHealth < .3) enemy.omenAtkMult = enemy.omenMods.lowHpAtkMult
      else enemy.omenAtkMult = 1
    }
    // BOSS阶段脚本（P3）：七成/四成触发，持续型每轮生效
    for (const enemy of enemies) {
      if (enemy.currentHealth <= 0 || !enemy.bossPhase) continue
      const triggered = checkBossPhase(enemy)
      if (triggered) report.phase?.(enemy, triggered)
      const m = enemy.bossPhase.mods
      if (m.spiritDown) for (const player of heroStates.keys()) player.spiritPenalty += m.spiritDown
      // 灼烧光环：我方每轮受气血持续伤害
      if (m.auraDot) for (const player of heroStates.keys()) {
        if (player.currentHealth <= 0) continue
        const dot = Math.max(1, Math.floor(player.stats.maxHealth * m.auraDot))
        player.currentHealth = Math.max(0, player.currentHealth - dot)
        report.damage?.(enemy, player, dot, '灼烧光环')
      }
      // 怒涛/天罚周期重击
      if (m.periodicStrike) {
        const targets = m.periodicStrike.aoe ? [...heroStates.keys()] : [[...heroStates.keys()].find(p => p.currentHealth > 0)].filter(Boolean)
        for (const player of targets) {
          if (player.currentHealth <= 0) continue
          const dmg = Math.max(1, Math.floor(enemy.stats.damage * (m.periodicStrike.attackMult || 1)))
          player.currentHealth = Math.max(0, player.currentHealth - dmg)
          report.damage?.(enemy, player, dmg, '阶段重击')
        }
        m.periodicStrike = null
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
        if (passive(defenseBreak.source, '霜痕')) derived(results, defenseBreak.source, target, snapshot(defenseBreak.source, bonus(defenseBreak.source,'霜痕',.22), target), '霜痕')
        brokenDefense.delete(target)
      }
    }
    for(const p of heroStates.keys()) {
      const target=frontEnemy()
      if(p.currentHealth>0 && target && p.heroCombat.asc===14) derived(results,p,target,snapshot(p,.55,target),'星灵·巡天')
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
      derived(results, burn.source, enemy, burn.value, burn.poison?'毒蚀':'灼烧', hit => {
        if (!hit.shieldAbsorbed || !passive(burn.source, '燎铠')) return
        let extra = Math.floor(hit.shieldAbsorbed * bonus(burn.source,'燎铠',.2))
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
          addBurn(burn.source, bonus(burn.source,'火种',.12), 1, false, enemy)
        }
      }
    }
    for (let index = remedies.length - 1; index >= 0; index--) {
      const remedy = remedies[index]
      let recovered = 0
      if (remedy.shieldFirst && remedy.target.currentHealth > 0) {
        shield(remedy.source, remedy.target, remedy.ratio)
        remedy.shieldFirst = false
      } else recovered = heal(remedy.source, remedy.target, remedy.ratio, remedy.skill)
      // 合击·药盾同源：HoT 与护盾同在一名队友 → 每跳补 2% 最大生命护盾
      if (comboReady('medshield') && remedy.target.currentHealth > 0 && shieldTotal(remedy.target) > 0) {
        shield(remedy.source, remedy.target, .02, '药盾同源')
        useCombo('medshield')
      }
      if (--remedy.ticks === 0) {
        if (recovered > 0 && remedy.skill && passive(remedy.source, '留方')) shorten(heroStates.get(remedy.source), remedy.skill)
        remedies.splice(index, 1)
      }
    }
    return results
  }

  function useAdvanced(player, state, skill, wounded, cleanseTarget, ally, enemy, demo = false) {
    const { mode, a, b } = skill.effect
    const enhanced = passive(player, skill.passiveNames[0]) || player.heroCombat.talent === 'mastery'
    const power = enhanced ? 1+advancedBonus(player,skill,.12) : 1
    const attack = { skill, multiplier: a * power }
    const support = { skill, skipAttack: true }
    switch (mode) {
      case 'swordBuild':
      case 'fireLay':
      case 'fireSeal': return attack
      case 'swordBreak': return { ...attack, bypassShield: b }
      case 'swordSpend':
      case 'swordCap':
        if (state.marks >= (mode === 'swordCap' ? 4 : 2) || demo) return { ...attack, multiplier: (a + b * state.marks) * power }
        return
      case 'fireConsume':
        if (burns.some(burn => burn.target === enemy && burn.source === player && burn.ignitable)) return attack
        return
      case 'medicine':
      case 'rescue':
        if (!wounded || pct(wounded) >= b) return
        if (heal(player, wounded, a * power, skill.id) > 0) triggerFormation(player, null, wounded)
        if (mode === 'rescue') shield(player, wounded, .13 * power, null, skill.id)
        return { ...support, target: wounded }
      case 'cleanse': {
        if (!cleanseTarget) return
        const index = cleanseTarget.buffs.findIndex(buff => buff.type === 'damage_over_time' && buff.duration > 0)
        cleanseTarget.buffs.splice(index, 1)
        if (heal(player, cleanseTarget, a * power, skill.id) > 0) triggerFormation(player, null, cleanseTarget)
        shield(player, cleanseTarget, b * power, null, skill.id)
        return { ...support, target: cleanseTarget }
      }
      case 'remedy':
      case 'teamRemedy': {
        if (!wounded || pct(wounded) >= b) return
        const targets = mode === 'remedy' ? [wounded] : [player, ...allies(player)].sort((first, second) => pct(first) - pct(second)).slice(0, 2)
        const eligible = targets.filter(target => pct(target) < .95 && !remedies.some(remedy => remedy.target === target && remedy.ticks >= 2))
        if (!eligible.length) return
        for (const target of eligible) remedies.push({ source: player, target, ratio: a * power, ticks: 2, skill: skill.id })
        return { ...support, target: eligible[0] }
      }
      case 'guardShield':
      case 'guardTeam':
        if ([player, ...allies(player)].every(target => shieldTotal(target) >= target.stats.maxHealth * .1)) return
        shield(player, player, a * power, null, skill.id)
        for (const target of mode === 'guardTeam' ? allies(player) : [ally]) shield(player, target, b * power, null, skill.id)
        return support
      case 'guardCover':
        if (!ally || guard) return
        shield(player, ally, b * power, null, skill.id)
        guard = { source: player, target: ally, until: round + 1, ratio: a }
        return support
      case 'guardSpend':
      case 'guardCap':
        if (state.resolve >= (mode === 'guardCap' ? 4 : 2) || demo) return { ...attack, multiplier: (a + b * state.resolve) * power }
        return
      case 'arrayWeaken':
        if (weakened.has(enemy) || enemy.elite === 'tenacity') return
        weakened.set(enemy, { source: player, until: round + 1, value: Math.min(enemy.tier === 'boss' ? .25 : 1, (enemy.tier === 'boss' ? a : b) + (enhanced ? advancedBonus(player,skill,.03) : 0)) })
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
        for (let step = 0; step < a + (enhanced ? advancedBonus(player,skill,1) : 0); step++) shorten(allyState, allyState.lastSkill)
        shield(player, target, b, null, skill.id)
        return support
      }
    }
  }

  function useSkill(player, state, skill, wounded, cleanseTarget, enemy, demo = false) {
    const { name, effect, heroTier } = skill
    const branch = heroTier === 0 ? player.heroCombat.branch : null
    const attack = { skill, multiplier: effect.damagePercent ?? 1 }
    const support = { skill, skipAttack: true }
    const ally = allies(player)[0]
    if (effect.orb) return attack
    if (effect.mode) return useAdvanced(player, state, skill, wounded, cleanseTarget, ally, enemy, demo)
    switch (name) {
      case '点寒':
        if (branch === 'left') attack.multiplier += .45
        if (passive(player, '守鞘') && round - state.lastSword >= 3) attack.multiplier *= 1+bonus(player,'守鞘',.12)
        return attack
      case '回锋':
        if (state.marks < 2 && !demo) return
        return { ...attack, multiplier: attack.multiplier + (effect.perMark ?? .38) * state.marks }
      // 截锋是「低层数」技（少于两层痕才可用），演武点它时层数已被补高，故 demo 通道放行
      case '截锋': return (state.marks < 2 || demo) ? attack : undefined
      case '穿霜': return { ...attack, bypassShield: effect.bypassShield ?? .35 }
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
        const value = (effect.healHealth ?? .23) * (deep && passive(player, '望诊') ? (branch ? 1.28 : 1+bonus(player,'望诊',.15)) : 1) * (branch === 'left' && deep ? 1.7 : 1)
        const converted = !branch && deep && gear(player).legendary ? value * .3 : 0
        const effective = heal(player, wounded, value - converted, skill.id)
        if (converted) { report.gear?.(player,'玉壶转盾'); shield(player, wounded, converted, null, skill.id) }
        if (branch === 'right') shield(player, wounded, .12, null, skill.id)
        if (passive(player, '积露')) shield(player, wounded, Math.min(.06, Math.max(0, value - converted - effective / player.stats.maxHealth) * bonus(player,'积露',.35)), null, skill.id)
        if (effective > 0) triggerFormation(player, null, wounded)
        return support
      }
      case '净露': {
        if (!cleanseTarget) return
        const dots = cleanseTarget.buffs.filter(b => b.type === 'damage_over_time' && b.duration > 0)
        if (passive(player, '辨毒')) dots.sort((a, b) => b.duration * b.value - a.duration * a.value)
        cleanseTarget.buffs.splice(cleanseTarget.buffs.indexOf(dots[0]), 1)
        if (heal(player, cleanseTarget, effect.healHealth ?? .10, skill.id) > 0) triggerFormation(player, null, cleanseTarget)
        if (gear(player).two) state.cleaned = cleanseTarget
        if (passive(player, '余香')) remedies.push({ source: player, target: cleanseTarget, ratio: bonus(player,'余香',.04), ticks: 1 })
        return { ...support, target: cleanseTarget }
      }
      case '护脉': {
        const target = [player, ...allies(player)].filter(p => pct(p) >= .7 && pct(p) < .9 && shieldTotal(p) === 0)
          .sort((first, second) => pct(first) - pct(second))[0]
        if (!target) return
        shield(player, target, effect.shieldHealth, null, skill.id)
        return { ...support, target }
      }
      case '续脉散': {
        const marked = gear(player).two && state.cleaned?.currentHealth > 0 && pct(state.cleaned) < .85 ? state.cleaned : null
        const target = marked || wounded
        if (!target || pct(target) >= .85 || remedies.some(r => r.target === target && r.ticks >= 2)) return
        const shieldFirst = Boolean(marked && gear(player).four)
        if (shieldFirst) report.gear?.(player,'接脉转盾')
        const warm = passive(player, '温服')
        const ratio = effect.healHealth ?? .105
        if (warm && shieldFirst) shield(player, target, ratio, null, skill.id)
        else if (warm && heal(player, target, ratio, skill.id) > 0) triggerFormation(player, null, target)
        if (marked) state.cleaned = null
        remedies.push({ source: player, target, ratio, ticks: warm ? 2 : 3, shieldFirst: !warm && shieldFirst, skill: skill.id })
        return { ...support, target }
      }
      case '立山':
        if (shieldTotal(player) >= player.stats.maxHealth * (effect.shieldHealth ?? .18) && (!ally || shieldTotal(ally) >= player.stats.maxHealth * (effect.allyShield ?? .14))) return
        if (!branch && ally && gear(player).legendary) {
          report.gear?.(player,'立山分盾')
          shield(player, player, .32 * .7, null, skill.id)
          shield(player, ally, .32 * .3, null, skill.id)
        } else {
          shield(player, player, branch === 'left' ? .28 : effect.shieldHealth ?? .18, null, skill.id)
          shield(player, ally, branch === 'left' ? .20 : effect.allyShield ?? .14, null, skill.id)
        }
        if (branch === 'right') shield(player, allies(player)[1], .14, null, skill.id)
        return support
      case '回岩':
        return state.resolve >= 2 ? { ...attack, multiplier: (attack.multiplier + (effect.perMark ?? .24) * state.resolve) * (state.broken && passive(player, '稳膝') ? 1+bonus(player,'稳膝',.12) : 1) } : undefined
      case '叩关': return attack
      case '横关': {
        const target = passive(player, '看旗') ? allies(player).find(p => shieldTotal(p) === 0) || ally : ally
        if (!target || guard) return
        guard = { source: player, target, ratio: effect.cover ?? .32, until: round + (effect.rounds ?? 2) - 1 }
        return { ...support, target }
      }
      case '落枢':
        if (formation || !ally) return
        formation = { source: player, until: round + 1 + (branch === 'left' ? 2 : 0) + (!state.formed && passive(player, '认星') ? (branch ? 2 : bonus(player,'认星',1)) : 0) + (state.extendFormation ? 1 : 0), ratio: branch === 'right' ? 1.85 : effect.assist ?? 1.18 }
        state.formed = true
        state.extendFormation = false
        return support
      case '照星': return starMarks.has(enemy) ? undefined : attack
      case '封步':
        if (weakened.has(enemy) || enemy.elite === 'tenacity') return
        weakened.set(enemy, { source: player, until: round + 1, value: enemy.tier === 'boss' ? Math.min(1,(effect.bossWeaken ?? .18) + (passive(player, '测刻') ? bonus(player,'测刻',.05) : 0)) : effect.weaken ?? .28 })
        return { ...support, target: enemy }
      case '定衡': {
        const candidates = allies(player).filter(p => {
          const other = heroStates.get(p)
          return other?.lastSkill && other.cooldowns.get(other.lastSkill) > round + 1
        })
        const target = passive(player, '顺盘') ? candidates.find(p => !heroStates.get(p).balanced) || candidates[0] : candidates[0]
        if (!target) return
        const other = heroStates.get(target)
        for(let i=0; i<(effect.hasteRounds ?? 1); i++) shorten(other, other.lastSkill)
        other.balanced = true
        if (target.heroCombat?.id === 'wen-qingheng' && comboReady('springbalance')) { comboCtx.wenHealBonus = .08; useCombo('springbalance') }
        return { ...support, target }
      }
      default: return
    }
  }

  function buildIntentSnapshot(player, target) {
    const state = heroStates.get(player)
    const living = players.filter(p => p.currentHealth > 0)
    return {
      selfHpPct: pct(player), selfMarks: state?.marks || 0, selfResolve: state?.resolve || 0,
      selfShielded: shieldTotal(player) > 0,
      allies: living.map(a => ({ hpPct: pct(a), shielded: shieldTotal(a) > 0 })),
      allyShieldedCount: living.filter(a => shieldTotal(a) > 0).length,
      enemyHpPct: pct(target), enemyShielded: shieldTotal(target) > 0,
      enemyBurns: burns.filter(b => b.target === target && b.ticks > 0).length,
      enemyWeakened: weakened.has(target) || brokenDefense.has(target),
      enemyBroken: brokenDefense.has(target), enemyIsBoss: target.tier === 'boss',
      enemyCount: enemies.filter(e => e.currentHealth > 0).length,
      formationActive: Boolean(formation && formation.until >= round), round
    }
  }

  function plan(player, target, slot) {
    if (enemySet.has(player)) {
      const weaken = weakened.get(player)
      const action = { multiplier: (1 - (weaken?.value || 0)) * (player.eliteBerserkMult || 1) }
      if (target.heroCombat?.id==='pei-zhenyue') action.blockChance=target.practiceBlock ? 1 : .35+(shieldTotal(target)>0?.15:0)+(target.heroCombat.asc===9?.25:0)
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
    let defenseMultiplier = (brokenDefense.has(target) ? 1 - (brokenDefense.get(target).ratio ?? .12) : 1) * (starAssist ? .85 : 1)
    if (!state) return { defenseMultiplier }
    const basic = () => {
      const before = player.battleSpirit
      restoreBattleSpirit(player, basicSpirit(player))
      return { defenseMultiplier, spiritGain: player.battleSpirit - before }
    }
    // 七星阵：首回合禁用主动技能，强制普攻回灵
    // 演武场的强制施放与连招演示除外，否则玩家在木桩首回合永远只看到普攻
    if (player._forceBasic || (player.qixingFirstRound && round === 1 && !player._forceSkillId && !player._dummyFulfill)) {
      return basic()
    }
    // 演武场连招演示：每回合补满前置资源，让编排的每一式都能真正出招
    if (player._dummyFulfill) {
      state.marks = 4
      state.resolve = 4
    }
    const skills = player.heroCombat.actives
    const wounded = [player, ...allies(player)].sort((a, b) => pct(a) - pct(b))[0]
    const cleanseTarget = [player, ...allies(player)].filter(p => p.buffs.some(b => b.type === 'damage_over_time' && b.duration > 0))
      .sort((a, b) => pct(a) - pct(b))[0]
    // 大木桩演武：强制施放指定技能。忽略冷却与灵力消耗，但技能自身条件（剑意层数、灼烧在场等）
    // 仍然生效——条件不满足时退回普攻，便于玩家理解技能的施放前置。
    const forcedId = player._forceSkillId
    if (forcedId) {
      delete player._forceSkillId
      const skill = skills.find(s => s.id === forcedId)
      if (skill) {
        // 演武点技能：按该技能自身的最低条件补足层数（不再一律补满 4 层，否则截锋这类
        // 「低层数才可用」的技反而永远出不了招），并走 demo 通道放行前置判断
        const demoMode = skill.effect?.mode
        if (skill.name === '截锋') state.marks = 0
        else if (skill.name === '回锋' || demoMode === 'swordSpend') state.marks = Math.max(state.marks, 2)
        else if (demoMode === 'swordCap') state.marks = 4
        else if (demoMode === 'guardSpend') state.resolve = Math.max(state.resolve, 2)
        else if (demoMode === 'guardCap') state.resolve = 4
        if (player._dummyFulfill && player.practiceMarks) state.marks = player.practiceMarks
        if (player._dummyFulfill && player.practiceBurns && skill.name === '百灯焚') {
          for (const {burnRatio, ticks} of player.practiceBurns) addBurn(player, burnRatio, ticks, true, target)
          delete player.practiceBurns
        }
        // The isolated signature trial starts with no previous casts to supply fuel.
        if (player._dummyFulfill && skill.name === '万灯照劫' &&
          !burns.some(burn => burn.target === target && burn.source === player && burn.ignitable)) {
          addBurn(player, .29, 3, true, target)
          addBurn(player, .22, 3, true, target)
        }
        const mods = modsFor(player, skill.id)
        const spiritCost = Math.ceil((skill.spiritCost ?? 0) * (player.formationSpiritMult || 1) * mods.spiritMult)
        if (player.battleSpirit < spiritCost) player.battleSpirit = spiritCost
        report.startCast?.()
        player.battleSpirit -= spiritCost
        const action = useSkill(player, state, skill, wounded, cleanseTarget, target, true)
        if (action) {
          state.cursor = (skills.indexOf(skill) + 1) % skills.length
          state.lastSkill = skill.id
          state.cooldowns.set(skill.id, round + Math.max(1, skill.cooldown + mods.cdDelta))
          state.casts ||= new Set()
          if (!state.casts.has(skill.id)) {
            const first = state.casts.size === 0
            const tempo = first && player.heroCombat.sigils?.includes('tempo')
            const origin = skill.heroTier === 0 && player.heroCombat.talent === 'origin'
            firstCastCooldown(player,state,skill,tempo,origin)
            state.casts.add(skill.id)
          }
          if (!action.skipAttack) {
            if (player.heroCombat.sigils?.includes('force')) action.multiplier *= 1.08
            action.multiplier *= mods.damageMult
            if (mods.flags.defensePierce) defenseMultiplier *= 1 - mods.flags.defensePierce
          }
          report.cast?.(player, skill, action.skipAttack, action.target || player)
          return prepare(action,defenseMultiplier)
        }
        player.battleSpirit += spiritCost
      }
      return basic()
    }
    const intent = player.heroCombat.intent
    const priority = intent?.mode === 'priority' && intent.order?.length
    const snap = priority ? buildIntentSnapshot(player, target) : null
    const ruleBySkill = priority ? Object.fromEntries((intent.rules || []).map(r => [r.skillId, r])) : null
    const rotation = Array.from({ length: skills.length }, (_, k) => (state.cursor + k) % skills.length)
    const hero = player.heroCombat.id
    const automatic = !slot && !priority
    const urgent = (hero === 'wen-qingheng' && (pct(wounded) <= .35 || cleanseTarget)) ||
      (hero === 'pei-zhenyue' && allies(player).some(a => pct(a) < .45 && !shieldTotal(a))) ||
      (target.bossIntent?.kind === 'strike' && hero !== 'shen-zhaoxue' && hero !== 'zhu-hongling')
    const minor = !target.elite && !['elite','boss'].includes(target.tier)
    if (automatic && !urgent && basicCanFinish(player,target)) return basic()
    if (!slot && !priority && tacticHints[hero] && rotation.length > 1) {
      const fuel = burns.filter(b => b.source === player && b.target === target && b.ignitable && b.ticks > 0)
      const situation = {
        heavy: target.bossIntent?.kind === 'strike', lowest: pct(wounded),
        allyDanger: allies(player).some(ally => pct(ally) < .45 && !shieldTotal(ally)),
        layers: fuel.length, expiring: fuel.some(b => b.ticks <= 1), enemyLow: pct(target) <= .28,
        resolve: state.resolve, poisoned: !!cleanseTarget, activeArray: !!formation,
      }
      const scores = skills.map(skill => tacticScore(hero, skill, situation))
      rotation.sort((a, b) => scores[b] - scores[a])
    }
    // Short encounters often finish before the second action. Give socketed
    // attacks a turn before routine AI choices, but keep emergency responses,
    // explicit chains and conditional priorities ahead of auto selection.
    if (!slot && !priority && skills.length > 1) {
      if (!urgent) {
        const rank = skill => state.casts?.has(skill.id) ? 0 : skill.links?.names?.length ? 2 : skill.effect?.orb ? 1 : 0
        rotation.sort((a,b) => rank(skills[b]) - rank(skills[a]))
      }
    }
    // 连招优先序里若某一式因前置/冷却不可用，后续仍继续尝试；全部不可用时回落常规轮询，
    // 避免「连招整体失效导致整回合只剩普攻」
    const indices = slot ? [skills.findIndex(skill => skill.id === slot.id)] : priority
      ? [...new Set([...intent.order.map(id => skills.findIndex(s => s.id === id)).filter(i => i >= 0), ...rotation])]
      : rotation
    const spiritMult = player.formationSpiritMult || 1
    const reserveSkill = automatic && skills.find(s =>
      (hero==='wen-qingheng' && s.category==='heal') || (hero==='pei-zhenyue' && s.category==='shield') ||
      (hero==='shen-zhaoxue' && state.marks && s.name==='回锋'))
    const reserve = reserveSkill ? costOf(player,reserveSkill) : 0
    const pack = minor && enemies.filter(e=>e.currentHealth>0).length>1
    for (const index of indices) {
      const skill = skills[index]
      if (!skill) continue
      if (!slot && priority) {
        const rule = ruleBySkill[skill.id]
        if (rule && !evaluateIntentCondition(rule.cond, rule.param, snap)) continue
      }
      const mods = modsFor(player, skill.id)
      const spiritCost = Math.ceil((skill.spiritCost ?? 0) * spiritMult * mods.spiritMult)
      // 同一套起手式共享一次冷却，但每次施放独立扣灵、判定前置、触发命中。
      const repeat = slot?.chain.used.has(skill.id)
      if (!repeat && (state.cooldowns.get(skill.id) || 0) > round) continue
      if (slot && player._dummyFulfill) player.battleSpirit = Math.max(player.battleSpirit, spiritCost)
      if (player.battleSpirit < spiritCost) continue
      if (automatic && !urgent && skill.category==='attack') {
        if (skill!==reserveSkill && player.battleSpirit-spiritCost<reserve) continue
        // Keep one basic attack's worth of spirit before spending heavily on a minor foe.
        // At high spirit even an all-expensive loadout can take a turn.
        if (minor && skill!==reserveSkill) {
          const expensive = spiritCost > (pack ? 26 : 20)
          if (expensive && player.battleSpirit < Math.min(100,spiritCost + reserve + basicSpirit(player))) continue
          if (player.battleSpirit < 25 && spiritCost > 16) continue
        }
      }
      report.startCast?.()
      // Support skills can emit multiple effects inside useSkill; each must
      // snapshot the same post-cast balance. Ineligible skills spend nothing.
      player.battleSpirit -= spiritCost
      const action = useSkill(player, state, skill, wounded, cleanseTarget, target, Boolean(player._dummyFulfill))
      if (!action) {
        player.battleSpirit += spiritCost
        continue
      }
      state.cursor = (index + 1) % skills.length
      state.lastSkill = skill.id
      if (!repeat) state.cooldowns.set(skill.id, round + Math.max(1, skill.cooldown + mods.cdDelta))
      state.casts ||= new Set()
      if (!state.casts.has(skill.id)) {
        const first = state.casts.size === 0
        const tempo = first && player.heroCombat.sigils?.includes('tempo')
        const origin = skill.heroTier === 0 && player.heroCombat.talent === 'origin'
        firstCastCooldown(player,state,skill,tempo,origin)
        state.casts.add(skill.id)
      }
      if (!action.skipAttack) {
        if (player.heroCombat.sigils?.includes('force')) action.multiplier *= 1.08
        // M2-P0：辅助纹直击修正（凝力增伤／分影・归刃・聚锋・疾咏代价／透骨无视防御）
        action.multiplier *= mods.damageMult
        if (mods.flags.defensePierce) defenseMultiplier *= 1 - mods.flags.defensePierce
      }
      if (slot) {
        slot.chain.used.add(skill.id)
        slot.chain.casts++
        action.chainIndex = slot.index + 1
      }
      report.cast?.(player, skill, action.skipAttack, action.target || player, slot)
      return prepare(action,defenseMultiplier)
    }
    if (slot && (slot.index + 1 < slot.total || slot.chain.casts)) return { skipAttack: true }
    return basic()
  }

  function costOf(player, skill) {
    return Math.ceil((skill.spiritCost || 0) * (player.formationSpiritMult || 1) * modsFor(player,skill.id).spiritMult)
  }
  function openerCost(player,order) {
    return order.reduce((sum,id)=>sum+costOf(player,player.heroCombat.actives.find(s=>s.id===id)),0)
  }

  function prepare(action,defenseMultiplier) {
    const skill=action.skill
    const bypass=(skill?.effect?.form===3?.5:0)+(skill?.links?.bypass||0)
    if(bypass) action.bypassShield=Math.min(1,(action.bypassShield||0)+bypass)
    return { defenseMultiplier,...action }
  }
  const immuneUntil=new Map()
  function control(source,target,action,natural=false,counter=false){
    if(!enemySet.has(target)||target.currentHealth<=0||target.isStunned()||(immuneUntil.get(target)||0)>round)return false
    const asc=source.heroCombat.asc, boss=target.tier==='boss'
    const chance=(source.heroCombat.id==='pei-zhenyue'?(counter?.38:.2):0)+(action?.skill?.links?.stun||0)+(asc===2?.2:asc===11?.25:0)
    if(!natural && (!chance||Math.random()>=Math.max(0,chance-target.stats.stunResist)*(boss?.35:1)))return false
    if(natural && boss && Math.random()>.35)return false
    // A slower attacker must interrupt the next turn rather than an already finished one.
    target.addBuff({type:'stun',duration:counter || source.stats.speed<target.stats.speed?2:1,value:0,source:source.name})
    immuneUntil.set(target,round+(boss?4:2))
    return true
  }
  function discharge(p,t,skill,hit,state,results){
    const {school,form}=skill.effect, a=p.heroCombat.asc, l=skill.links||{}
    const damage=hit.hpLost+hit.shieldAbsorbed
    const extra=(ratio,name,target=t)=>derived(results,p,target,Math.floor(ratio*damage),name)
    if(school===0) state.marks=Math.min(4,state.marks+1)
    if(school===3) state.resolve=Math.min(4,state.resolve+1)
    if(school===4 && t.currentHealth>0) starMarks.set(t,{source:p,until:round+1})
    const fire=(school===1?.22:0)+(l.fire||0)+(a===4?.3:0)
    const poison=(school===2?.21:0)+(l.poison||0)+(a===7?.38:0)
    if(fire) addBurn(p,fire,3,true,t)
    if(poison) addBurn(p,poison,3,false,t,true)
    if(l.counter) state.counterBonus=l.counter
    if(l.restore) restoreBattleSpirit(p,l.restore)
    if(form===2||l.ward)shield(p,p,(form===2?.08:0)+(l.ward||0),'珠·护体')
    if(form===5||l.leech)heal(p,p,hit.hpLost*((form===5?.18:0)+(l.leech||0))/p.stats.maxHealth)
    if(a===8)heal(p,[p,...allies(p)].sort((x,y)=>pct(x)-pct(y))[0],hit.hpLost*.25/p.stats.maxHealth)
    const area=(l.area||0)+(a===3?.4:0)+(form===4?.45:0)
    if(area)for(const other of enemies)if(other!==t)extra(area,'珠·扩散',other)
    if(l.echo||form===6)extra((l.echo||0)+(form===6?.4:0),'珠·回响')
    if(l.multi||a===1)for(let i=0;i<2;i++)extra((l.multi||0)+(a===1?.24:0),'珠·飞剑')
    if(a===0)extra(.35,'剑心·追斩')
    if(a===5&&round%2===0)extra(.8,'天符·追印')
    if(a===12)extra(.5,'天星·坠')
    if(l.trigger?.length){
      const eligible=[hit.isCrit,hit.isCombo,pct(t)<.5,pct(p)<.5,hit.isDead,hit.shieldAbsorbed,round===1,round%2===0,t.tier==='boss',shieldTotal(p),round%3===0,pct(p)===1]
      for(const i of l.trigger)if(eligible[i]){
        if(i===4){for(const other of enemies)if(other!==t)extra(.65,'珠·击杀爆散',other)}
        else extra(.65,'珠·应击')
      }
    }
  }
  function unleash(player, target, results) {
    const id = player.heroCombat?.id
    const skill = ultimates[id]
    if (!skill || !target || player.rage?.value !== RAGE_MAX || player.currentHealth <= 0 || player.isStunned()) return
    player.rage.value = 0
    player.rage.queued = false
    const team = players.filter(p => p.currentHealth > 0)
    const strike = (enemy, bonus = 0) => {
      const power = player.getEffectiveStat('damage') * skill.power + bonus
      derived(results, player, enemy, Math.max(1, enemy.stats.calculateDamageReduction(power)), skill.name)
    }
    switch (id) {
      case 'wen-qingheng':
        for (const ally of team) heal(player, ally, .28)
        for (const ally of team) shield(player, ally, .10, skill.name)
        break
      case 'pei-zhenyue':
        strike(target, player.getEffectiveStat('defense') * 2)
        for (const ally of team) shield(player, ally, .22, skill.name)
        break
      case 'zhu-hongling':
        for (const enemy of enemies) {
          if (enemy.currentHealth <= 0) continue
          strike(enemy)
          if (enemy.currentHealth > 0) addBurn(player, .42, 3, true, enemy)
        }
        break
      case 'xie-guanxing':
        for (let i = 0; i < 3; i++) {
          const enemy = target.currentHealth > 0 ? target : frontEnemy()
          if (!enemy) break
          strike(enemy)
        }
        break
      default: strike(target)
    }
  }
  function afterHit(player, target, action, result, results) {
    if (result.dodged) return
    if (enemySet.has(player)) {
      // 天命·血裔：敌方攻击吸血
      if (player.omenMods?.lifesteal && result.hpLost > 0) player.heal(Math.floor(result.hpLost * player.omenMods.lifesteal))
      const cover = action?.cover
      if (action?.redirected && cover) {
        const amount = passive(cover, '铁衣') ? (1-bonus(cover,'铁衣',.08)) * action.redirected : action.redirected
        derived(results, player, cover, amount, '横关·分担')
        chargeRage(cover, 10)
        const state = heroStates.get(cover)
        state.covered = target
        if ((gear(cover).two || action.coverRatio > .32) && state.coverRound !== round) {
          state.resolve = Math.min(4, state.resolve + 1)
          state.coverRound = round
          if (gear(cover).two) report.gear?.(cover,'分伤蓄势')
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
        const broken=result.shieldAbsorbed>0 && shieldTotal(target)===0
        if(hero===target && hero.heroCombat.id==='pei-zhenyue' && hero.currentHealth>0 && (result.blocked||broken) && state.counterRound!==round){
          state.counterRound=round
          if(result.blocked)state.resolve=Math.min(4,state.resolve+1)
          const perfect=player.bossIntent?.kind==='strike' && result.blocked
          const power=hero.stats.damage*1.15+hero.getEffectiveStat('defense')*1.6+((result.blocked||0)+result.shieldAbsorbed)*.55
          const damage=player.stats.calculateDamageReduction(power*(perfect?1.6:1)*(hero.heroCombat.asc===10?1.85:1)*(1+(state.counterBonus||0)))
          derived(results,hero,player,damage,perfect?'完美防反':broken?'破盾·反击':'玄武·反击',r=>{r.isStun=control(hero,player,null,false,true)})
        }
        if (hero === target && broken) {
          state.broken = true
          // 合击·灼盾燎原：裴镇岳护盾被击破且攻击者身上有灼烧 → 灼烧跳 1 次 + 裴 4% 盾
          if (hero.heroCombat?.id === 'pei-zhenyue' && comboReady('burnshield')) {
            const burn = burns.find(b => b.target === player && b.ticks > 0)
            if (burn) {
              derived(results, burn.source, player, burn.value, '灼盾燎原')
              burn.ticks -= 1
              shield(hero, hero, .04, '灼盾燎原')
              useCombo('burnshield')
            }
          }
        }
      }
      return
    }
    const mark = starMarks.get(target)
    const starOnTarget = Boolean(mark && mark.source !== player)
    if (mark && mark.source !== player) starMarks.delete(target)
    const state = heroStates.get(player)
    if (!state || !action?.skill) return
    discharge(player,target,action.skill,result,state,results)
    const { name, heroTier, id } = action.skill
    const branch = heroTier === 0 ? player.heroCombat.branch : null
    const mods = modsFor(player, id)
    let generated = false
    const { mode, b } = action.skill.effect
    const enemy = target
    switch (mode) {
      case 'swordBuild': state.marks = Math.min(4, state.marks + b + (mods.flags.markAdd || 0)); break
      case 'swordSpend':
      case 'swordCap':
        if (mode === 'swordSpend' && comboReady('froststar') && starOnTarget) useCombo('froststar')
        else state.marks = mods.flags.markRefund ? Math.min(1, state.marks) : 0
        break
      case 'swordBreak':
        if (state.marks) brokenDefense.set(enemy, { source: player, ratio:action.skill.effect.defenseDown, until: round + (action.skill.effect.rounds ?? 2) })
        if (comboReady('frostfire')) comboCtx.lastBroken = { target: enemy, round }
        break
      case 'fireLay':
      case 'fireSeal': {
        const burn = addBurn(player, b * mods.burnRatioMult, Math.max(1, 3 + mods.burnTicksDelta), true, enemy)
        if (mods.flags.burnFirstNow) {
          generated = Boolean(derived(results, player, enemy, Math.floor(burn.value * (mods.flags.burnFirstMult || 1)), '武火纹·灼烧'))
          if (generated) burn.ticks--
        }
        if (mode === 'fireSeal') enemy.addBuff({ type: 'heal_down', value: .25, duration: 3 })
        break
      }
      case 'fireConsume': {
        const cap = (comboReady('torchnight') && formation && formation.until >= round) ? 3 : 2
        if (cap === 3) useCombo('torchnight')
        const fuel = burns.filter(burn => burn.target === enemy && burn.source === player && burn.ignitable).slice(0, cap)
        for (const burn of fuel) burns.splice(burns.indexOf(burn), 1)
        generated = Boolean(derived(results, player, enemy, (b + mods.igniteBonus) * fuel.reduce((sum, burn) => sum + burn.value * burn.ticks, 0), '引燃'))
        comboCtx.lastIgniteRound = round
        break
      }
      case 'guardSpend':
      case 'guardCap':
        if (comboReady('rocksword')) comboCtx.rockSpend = { round, layers: state.resolve }
        state.resolve = 0
        {
          const ratio = passive(player, action.skill.passiveNames[0]) || player.heroCombat.talent === 'mastery' ? .09 * (1+advancedBonus(player,action.skill,.12)) : .09
          shield(player, player, ratio, null, id)
          if (mode === 'guardCap') for (const ally of allies(player)) shield(player, ally, ratio, null, id)
        }
        if (mode === 'guardCap' && comboReady('starshield') && starOnTarget) {
          for (const ally of [player, ...allies(player)]) shield(player, ally, .05, '星落盾开')
          useCombo('starshield')
        }
        break
    }
    switch (name) {
      case '点寒': {
        const before = state.marks
        const setMark = gear(player).two && result.shieldAbsorbed > 0 && state.setMarkRound !== round
        if (setMark) state.setMarkRound = round
        if (setMark) report.gear?.(player,'击盾叠痕')
        state.marks = Math.min(4, state.marks + (branch === 'right' ? 2 : 1) + (!state.marked && passive(player, '起锋') ? (branch ? 2 : bonus(player,'起锋',1)) : 0) + Number(setMark) + (mods.flags.markAdd || 0))
        if (gear(player).legendary && !branch && before < 4 && state.marks === 4 && !state.maxMarked) {
          state.maxMarked = true
          if (state.cooldowns.get(`${player.heroCombat.id}:1`) > round+1) report.gear?.(player,'回锋提前')
          shorten(state, `${player.heroCombat.id}:1`)
        }
        state.marked = true
        state.lastSword = round
        break
      }
      case '回锋':
        if (gear(player).four && state.marks >= 2) { state.weakPoint = true; report.gear?.(player,'留下弱点') }
        if (comboReady('froststar') && starOnTarget) useCombo('froststar')
        else state.marks = (mods.flags.markRefund || (state.marks === 4 && passive(player, '余刃'))) ? 1 : 0
        state.lastSword = round
        if (!result.isDead && passive(player, '藏息')) shorten(state, `${player.heroCombat.id}:0`)
        break
      case '截锋':
        state.marks = Math.min(4, state.marks + 1 + (mods.flags.markAdd || 0))
        state.lastSword = round
        break
      case '穿霜':
        if (gear(player).four && state.weakPoint) {
          state.weakPoint = false
          generated = Boolean(derived(results, player, enemy, snapshot(player, .35, enemy), '霜痕归锋·弱点'))
          if (generated) report.gear?.(player,'兑现弱点')
        }
        if (state.marks) brokenDefense.set(enemy, { source: player, until: round + 2 })
        if (result.shieldAbsorbed > 0 && passive(player, '断铠')) state.marks = Math.min(4, state.marks + 1)
        if (comboReady('frostfire')) comboCtx.lastBroken = { target: enemy, round }
        state.lastSword = round
        break
      case '朱签':
      case '封炉': {
        const ratio = action.skill.effect.burnRatio ?? (name === '朱签' ? .29 : .21)
        const ticks = action.skill.effect.ticks ?? (name === '朱签' ? 3 : 4)
        const burn = addBurn(player, ratio * mods.burnRatioMult, Math.max(1, ticks + (branch === 'left' ? 2 : 0) + (!state.burned && passive(player, '描红') ? (player.heroCombat.branch ? 2 : bonus(player,'描红',1)) : 0) + mods.burnTicksDelta), true, enemy)
        let firstTickNow = false
        if (name === '朱签' && !branch && gear(player).legendary) {
          generated = Boolean(derived(results, player, enemy, burn.value, '双芯铜匣·灼烧'))
          if (generated) { burn.ticks--; firstTickNow = true; report.gear?.(player,'铜匣首跳') }
        }
        // 武火纹：首跳提前（与双芯铜匣同类取高，不重复结算）
        if (mods.flags.burnFirstNow && !firstTickNow) {
          const immediate = Boolean(derived(results, player, enemy, Math.floor(burn.value * (mods.flags.burnFirstMult || 1)), '武火纹·灼烧'))
          if (immediate) burn.ticks--
          generated = generated || immediate
        }
        if (!state.burned && gear(player).two) { burn.delayLast = true; report.gear?.(player,'延后末跳') }
        if (branch === 'right') addBurn(player, .22 * mods.burnRatioMult, Math.max(1, 3 + mods.burnTicksDelta), true, enemy)
        if (name === '封炉') enemy.addBuff({ type: 'heal_down', value: action.skill.effect.suppression ?? .25, duration: burns.filter(b => b.target === enemy && b.source === player).length > 1 && passive(player, '刻铜') ? 4 : 3 })
        state.burned = true
        break
      }
      case '百灯焚': {
        const linked = comboReady('torchnight') && formation && formation.until >= round
        const cap = (action.skill.effect.layers ?? 2) + (linked ? 1 : 0)
        if (linked) useCombo('torchnight')
        const fuel = burns.filter(b => b.target === enemy && b.source === player && b.ignitable).slice(0, cap)
        const value = ((action.skill.effect.ignite ?? .90) + mods.igniteBonus) * fuel.reduce((sum, b) => sum + b.ticks * b.value, 0)
        for (const burn of fuel) burns.splice(burns.indexOf(burn), 1)
        generated = Boolean(derived(results, player, enemy, value, '引燃'))
        comboCtx.lastIgniteRound = round
        if (fuel.length === 2 && passive(player, '惜薪')) shorten(state, id)
        if (fuel.length === 2 && gear(player).four) { addBurn(player, .18, 2, false, enemy); report.gear?.(player,'留下余烬') }
        else if (fuel.length && passive(player, '灯芯')) addBurn(player, bonus(player,'灯芯',.16), 2, false, enemy)
        break
      }
      case '引烛':
        action.fuel.ticks++
        action.fuel.extended = true
        break
      case '回岩':
        if (gear(player).four && state.resolve >= 2 && state.covered?.currentHealth > 0) {
          report.gear?.(player,'回岩补盾')
          shield(player, state.covered, .08, null, id)
        }
        if (comboReady('rocksword')) comboCtx.rockSpend = { round, layers: state.resolve }
        state.resolve = 0
        state.broken = false
        if (passive(player, '盾沿')) shield(player, player, bonus(player,'盾沿',.06), null, id)
        break
      case '叩关':
        shield(player, player, action.skill.effect.shieldHealth, name, id)
        if (comboReady('starshield') && starOnTarget) {
          for (const ally of [player, ...allies(player)]) shield(player, ally, .05, '星落盾开')
          useCombo('starshield')
        }
        break
      case '照星':
        if (target.currentHealth > 0) starMarks.set(target, { source: player, until: round + 1 })
        break
    }
    // 合击·霜火淬刃：祝红绫命中沈照雪 1 轮内击破的目标 → 引爆全部灼烧×1.25 不耗层
    if (player.heroCombat?.id === 'zhu-hongling' && comboReady('frostfire') && comboCtx.lastBroken && comboCtx.lastBroken.target === enemy && round - comboCtx.lastBroken.round <= 1) {
      const total = burns.filter(b => b.target === enemy && b.ticks > 0).reduce((s, b) => s + b.value * b.ticks, 0)
      if (total > 0) derived(results, player, enemy, total * 1.25, '霜火淬刃')
      useCombo('frostfire')
      comboCtx.lastBroken = null
    }
    // 合击·磐岩剑冢：沈照雪在裴镇岳回岩同回合命中 → 附加岩势层数×0.15 倍率伤害
    if (player.heroCombat?.id === 'shen-zhaoxue' && comboReady('rocksword') && comboCtx.rockSpend && comboCtx.rockSpend.round === round) {
      derived(results, player, enemy, snapshot(player, comboCtx.rockSpend.layers * .15, enemy), '磐岩剑冢')
      useCombo('rocksword')
      comboCtx.rockSpend = null
    }
    // 精英·反噬：受直击反弹 12% 伤害给攻击者
    if (enemy.elite === 'reflect' && result.damage > 0) derived(results, enemy, player, result.damage * .12, '反噬')
    // 天命·镜像：受直击反弹 15%
    if (enemy.omenMods?.reflectPct && result.damage > 0) derived(results, enemy, player, result.damage * enemy.omenMods.reflectPct, '镜像')
    // 分影纹：直击命中对另一随机敌人追加该次伤害的一部分（派生伤害不再触发派生与合击）
    if (mods.flags.splash && !action.skipAttack) {
      const others = enemies.filter(other => other !== enemy && other.currentHealth > 0)
      if (others.length) {
        const other = others[Math.floor(Math.random() * others.length)]
        const base = (result.rawDamage ?? result.damage) + (result.shieldAbsorbed || 0)
        if (base > 0) derived(results, player, other, Math.floor(base * mods.flags.splash), '分影纹')
      }
    }
    if (!generated) triggerFormation(player, results, null, target)
  }
  return {
    beginRound, plan, afterHit, control, unleash,
    completeCast(player) { report.completeCast?.(player) },
    openerCost,
    reportTo(callbacks) { report = callbacks }
  }
}
