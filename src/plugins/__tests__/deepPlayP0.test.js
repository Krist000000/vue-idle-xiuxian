import { describe, expect, it } from 'vitest'
import { CombatEntity } from '../combat'
import { createHeroRoster, getHeroCombatLoadout, gainHeroExperience, breakthroughHero, syncHeroSkills, syncHeroStats } from '../heroProgression'
import { createHeroCombat } from '../heroCombat'
import { normalizeIntent, evaluateIntentCondition, getIntentPresetLimit, encodeIntent, decodeIntent, INTENT_CONDITIONS } from '../combatIntent'
import { normalizeFormationState, formationMasteryBonus, addFormationBattle, applyFormationToEntity, FORMATIONS } from '../formations'
import { normalizeComboState, getComboSlotCount, addComboPages, getTeamCombos, COMBOS } from '../combos'
import { rollEliteAffix, applyEliteToEntity, ELITE_AFFIXES } from '../elites'

function entity(member) {
  const { attack, ...stats } = member.baseStats
  const player = new CombatEntity(member.name, member.level, { ...stats, damage: attack })
  player.memberId = member.id
  player.heroCombat = getHeroCombatLoadout(member)
  return player
}
function promote(member, times = 2) {
  for (let i = 0; i < times; i++) {
    const previous = member.heroProgression.unlockedRealm
    gainHeroExperience(member.heroProgression, 10_000_000)
    breakthroughHero(member.heroProgression)
    syncHeroStats(member)
    syncHeroSkills(member, previous)
  }
}

describe('战意系统', () => {
  it('条件词表完整且规范化会夹紧非法参数', () => {
    expect(INTENT_CONDITIONS.length).toBeGreaterThanOrEqual(16)
    const intent = normalizeIntent({ mode: 'priority', order: ['a:0'], rules: [{ skillId: 'a:0', cond: 'ally_below', param: 999 }] })
    expect(intent.mode).toBe('priority')
    expect(intent.rules[0].param).toBe(90)
    expect(normalizeIntent({ mode: 'bogus' }).mode).toBe('rotate')
    expect(normalizeIntent(null).mode).toBe('rotate')
  })
  it('条件评估覆盖队伍/自身/敌方/回合', () => {
    const snap = { selfHpPct: .4, selfMarks: 3, selfResolve: 1, selfShielded: false, allies: [{ hpPct: .2, shielded: true }], allyShieldedCount: 1, enemyHpPct: .3, enemyShielded: true, enemyBurns: 2, enemyWeakened: true, enemyBroken: true, enemyIsBoss: true, enemyCount: 3, formationActive: true, round: 5 }
    expect(evaluateIntentCondition('ally_below', 50, snap)).toBe(true)
    expect(evaluateIntentCondition('self_below', 30, snap)).toBe(false)
    expect(evaluateIntentCondition('enemy_burns_ge', 2, snap)).toBe(true)
    expect(evaluateIntentCondition('self_marks_ge', 4, snap)).toBe(false)
    expect(evaluateIntentCondition('enemy_is_boss', undefined, snap)).toBe(true)
    expect(evaluateIntentCondition('round_ge', 6, snap)).toBe(false)
    expect(evaluateIntentCondition('always', undefined, snap)).toBe(true)
  })
  it('预设套数按境界解锁，分享码可往返', () => {
    expect(getIntentPresetLimit(0)).toBe(0)
    expect(getIntentPresetLimit(1)).toBe(1)
    expect(getIntentPresetLimit(2)).toBe(2)
    expect(getIntentPresetLimit(3)).toBe(3)
    const intent = { mode: 'priority', order: ['x:0'], rules: [{ skillId: 'x:0', cond: 'enemy_shielded' }] }
    expect(decodeIntent(encodeIntent(intent))).toEqual(normalizeIntent(intent))
    expect(decodeIntent('!!!invalid!!!')).toBeNull()
  })
  it('优先级战意改变首发技能（集成）', () => {
    const member = createHeroRoster()[0]; promote(member, 3)
    const idOf = n => member.skills.find(s => s.name === n && s.type === 'active').id
    member.equippedSkills = [idOf('点寒'), idOf('回锋'), idOf('穿霜')]
    const sword = entity(member)
    const enemy = new CombatEntity('沙袋', 1, { maxHealth: 99999, speed: 1, damage: 1 })
    const byName = n => sword.heroCombat.actives.find(s => s.name === n)
    const defaultCtx = createHeroCombat([sword], [enemy])
    defaultCtx.beginRound()
    expect(defaultCtx.plan(sword, enemy).skill.name).toBe('点寒')
    const chuan = byName('穿霜'), dian = byName('点寒')
    sword.heroCombat.intent = { mode: 'priority', order: [chuan.id, dian.id], rules: [] }
    const priorityCtx = createHeroCombat([sword], [enemy])
    priorityCtx.beginRound()
    expect(priorityCtx.plan(sword, enemy).skill.name).toBe('穿霜')
  })
  it('附加条件不满足时跳过该技能（集成）', () => {
    const member = createHeroRoster()[0]; promote(member, 3)
    const idOf = n => member.skills.find(s => s.name === n && s.type === 'active').id
    member.equippedSkills = [idOf('点寒'), idOf('回锋'), idOf('穿霜')]
    const sword = entity(member)
    const enemy = new CombatEntity('沙袋', 1, { maxHealth: 99999, speed: 1, damage: 1 })
    const chuan = sword.heroCombat.actives.find(s => s.name === '穿霜')
    const dian = sword.heroCombat.actives.find(s => s.name === '点寒')
    sword.heroCombat.intent = { mode: 'priority', order: [chuan.id, dian.id], rules: [{ skillId: chuan.id, cond: 'enemy_is_boss' }] }
    const ctx = createHeroCombat([sword], [enemy])
    ctx.beginRound()
    expect(ctx.plan(sword, enemy).skill.name).toBe('点寒')
  })
})

describe('阵势系统', () => {
  it('五套阵势齐全，规范化补默认', () => {
    expect(FORMATIONS).toHaveLength(5)
    expect(normalizeFormationState(null)).toEqual({ active: 'none', mastery: {} })
    expect(normalizeFormationState({ active: 'bogus' }).active).toBe('none')
    expect(normalizeFormationState({ active: 'fengshi' }).active).toBe('fengshi')
  })
  it('熟练度每50场升1级，每级+0.2pp，上限10级', () => {
    const state = normalizeFormationState({ active: 'fengshi' })
    for (let i = 0; i < 49; i++) addFormationBattle(state)
    expect(state.mastery.fengshi.level).toBe(0)
    addFormationBattle(state)
    expect(state.mastery.fengshi.level).toBe(1)
    expect(formationMasteryBonus(state, 'fengshi')).toBeCloseTo(0.002)
    for (let i = 0; i < 600; i++) addFormationBattle(state)
    expect(state.mastery.fengshi.level).toBe(10)
    expect(formationMasteryBonus(state, 'fengshi')).toBeCloseTo(0.02)
  })
  it('锋矢阵攻击+8%且受治疗-10%，龟旋阵加最终减伤', () => {
    const e = new CombatEntity('测试', 1, { maxHealth: 1000, damage: 100, defense: 50, speed: 20 })
    applyFormationToEntity(e, 'fengshi', 0)
    expect(e.stats.damage).toBe(108)
    expect(e.healTakenMult).toBe(0.9)
    const g = new CombatEntity('测试', 1, { maxHealth: 1000, damage: 100, defense: 50 })
    applyFormationToEntity(g, 'guixuan', 0)
    expect(g.stats.finalDamageReduce).toBeCloseTo(0.08)
    expect(g.stats.damage).toBe(94)
  })
})

describe('合击系统', () => {
  it('十组合击齐全，槽位按转数', () => {
    expect(COMBOS).toHaveLength(10)
    expect(getComboSlotCount({ cycle: 1, unlockedRealm: 3 })).toBe(0)
    expect(getComboSlotCount({ cycle: 1, unlockedRealm: 4 })).toBe(1)
    expect(getComboSlotCount({ cycle: 2, unlockedRealm: 4 })).toBe(2)
    expect(getComboSlotCount({ cycle: 3, unlockedRealm: 4 })).toBe(3)
  })
  it('残页累计20自动解锁，装配需在解锁列表', () => {
    const state = normalizeComboState(null)
    for (let i = 0; i < 19; i++) addComboPages(state, 'frostfire')
    expect(state.unlocked).not.toContain('frostfire')
    expect(addComboPages(state, 'frostfire')).toBe(true)
    expect(state.unlocked).toContain('frostfire')
    expect(state.pages.frostfire).toBe(20)
  })
  it('getTeamCombos 仅返回双方在场且已装配的合击', () => {
    const roster = createHeroRoster()
    const players = [entity(roster[0]), entity(roster[1])]
    const comboState = { unlocked: ['frostfire', 'starshield'], equipped: ['frostfire', 'starshield'], pages: {} }
    const team = getTeamCombos(players, comboState)
    expect(team).toContain('frostfire')
    expect(team).not.toContain('starshield')
  })
})

describe('精英词缀', () => {
  it('十种词缀齐全，按难度概率出现', () => {
    expect(ELITE_AFFIXES).toHaveLength(10)
    expect(rollEliteAffix(1, () => 0)).toBeNull()
    expect(rollEliteAffix(3, () => 0.99)).toBeNull()
    expect(rollEliteAffix(3, () => 0.05)).toBe(ELITE_AFFIXES[0].id)
    expect(rollEliteAffix(8, () => 0.5)).toBe(ELITE_AFFIXES[5].id)
  })
  it('石肤防御×1.5，迅捷速度×1.4，护体开战获盾', () => {
    const e = new CombatEntity('妖', 1, { maxHealth: 1000, defense: 100, speed: 20 })
    applyEliteToEntity(e, 'stoneskin')
    expect(e.stats.defense).toBe(150)
    expect(e.elite).toBe('stoneskin')
    const s = new CombatEntity('妖', 1, { maxHealth: 1000, speed: 20 })
    applyEliteToEntity(s, 'swift')
    expect(s.stats.speed).toBe(28)
    const g = new CombatEntity('妖', 1, { maxHealth: 1000 })
    applyEliteToEntity(g, 'shieldguard')
    expect(g.buffs.some(b => b.type === 'shield' && b.value === 200)).toBe(true)
  })
  it('坚韧免疫削弱（集成）', () => {
    const roster = createHeroRoster()
    const tacticianMember = roster[4]; promote(tacticianMember, 3)
    const fengbuId = tacticianMember.skills.find(s => s.name === '封步' && s.type === 'active').id
    tacticianMember.equippedSkills = [fengbuId]
    const tactician = entity(tacticianMember)
    const enemy = new CombatEntity('坚韧妖', 1, { maxHealth: 99999, speed: 1, damage: 1 })
    applyEliteToEntity(enemy, 'tenacity')
    tactician.stats.speed = 50
    const ctx = createHeroCombat([tactician], [enemy])
    ctx.beginRound()
    const fengbu = tactician.heroCombat.actives.find(s => s.name === '封步')
    tactician.heroCombat.intent = { mode: 'priority', order: [fengbu.id], rules: [] }
    const action = ctx.plan(tactician, enemy)
    expect(action.skill?.name).not.toBe('封步')
  })
})