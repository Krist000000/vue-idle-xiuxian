import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { CombatEntity } from '../../plugins/combat.js'
import { createHeroRoster, getHeroCombatLoadout, syncHeroSkills } from '../../plugins/heroProgression.js'
import { chainToIntent } from '../../plugins/skillChain.js'

// 最小玩家仓库存根：executeRound 只读取 skillChains（连招注入）与可选 trackSeason。
const mockStore = vi.hoisted(() => ({ sectMembers: [], skillChains: {} }))
vi.mock('../../stores/player', () => ({ usePlayerStore: vi.fn(() => mockStore) }))

import { useIdleSystem } from '../useIdleSystem.js'
const idle = useIdleSystem()
const { executeRound, teamMemberStates, currentEncounter } = idle

function makePlayer(memberId, maxHP, damage) {
  const e = new CombatEntity('P_' + memberId, 1, { maxHealth: maxHP, damage, defense: 5, speed: 10 }, '练气一层')
  e.memberId = memberId
  return e
}
function makeEnemy(tier = 'normal') {
  const e = new CombatEntity('木桩敌', 1, { maxHealth: 100000, damage: 0, defense: 0, speed: 1 }, '练气一层')
  e.tier = tier
  return e
}
function makeSkill(id, name) {
  return { id, name, type: 'active', category: 'damage', effect: { damagePercent: 1.5 } }
}
function setupEncounter(players, enemy, extra = {}) {
  currentEncounter.value = {
    enemy, enemies: [enemy], players, round: 0, inProgress: true,
    combatLog: [], combatStats: {}, manager: null, enemyData: null, ...extra
  }
  return currentEncounter.value
}
const logText = () => currentEncounter.value.combatLog.join('\n')

describe('连招编排：强敌首回合注入', () => {
  let randomSpy
  beforeEach(() => {
    randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.99)
    teamMemberStates.value = []
    mockStore.skillChains = {}
    currentEncounter.value = { enemy: null, players: [], round: 0, inProgress: false, combatLog: [], combatStats: {}, manager: null, enemyData: null }
  })
  afterEach(() => randomSpy.mockRestore())

  it('旧版成员：精英战按连招顺序逐回合施放，放完回归常规轮询', async () => {
    const skA = makeSkill('a', '甲式')
    const skB = makeSkill('b', '乙式')
    teamMemberStates.value = [{ memberId: 'm1', hp: 100, maxHP: 100, role: 'vanguard', skills: [skA, skB], attack: 40, damage: 40 }]
    mockStore.skillChains = { m1: ['b', 'a'] }
    setupEncounter([makePlayer('m1', 100, 40)], makeEnemy('elite'))

    await executeRound({}, { animate: false })
    expect(logText()).toContain('乙式')
    expect(logText()).not.toContain('甲式')
    await executeRound({}, { animate: false })
    expect(logText()).toContain('甲式')
    // 第三回合：连招耗尽，回归默认轮询（vanguard 首位技能 a）
    await executeRound({}, { animate: false })
    expect(teamMemberStates.value[0]._skillRotation.length).toBeGreaterThan(0)
  })

  it('普通遭遇不注入连招，沿用常规 AI 轮询', async () => {
    const skA = makeSkill('a', '甲式')
    const skB = makeSkill('b', '乙式')
    teamMemberStates.value = [{ memberId: 'm1', hp: 100, maxHP: 100, role: 'vanguard', skills: [skA, skB], attack: 40, damage: 40 }]
    mockStore.skillChains = { m1: ['b', 'a'] }
    setupEncounter([makePlayer('m1', 100, 40)], makeEnemy('normal'))

    await executeRound({}, { animate: false })
    expect(logText()).toContain('甲式')
    expect(logText()).not.toContain('乙式')
  })

  it('五主角：强敌战把连招转为优先序战意；普通遭遇保留原战意', async () => {
    const [hero] = createHeroRoster()
    const chain = ['shen-zhaoxue:1', 'shen-zhaoxue:0']
    mockStore.skillChains = { m1: chain }

    const strong = makePlayer('m1', 1000, 50)
    strong.heroCombat = getHeroCombatLoadout(hero)
    setupEncounter([strong], makeEnemy('boss'))
    await executeRound({}, { animate: false })
    expect(strong.heroCombat.intent).toEqual(chainToIntent(chain))

    const normal = makePlayer('m1', 1000, 50)
    normal.heroCombat = getHeroCombatLoadout(hero)
    setupEncounter([normal], makeEnemy('normal'))
    await executeRound({}, { animate: false })
    expect(normal.heroCombat.intent).toBeFalsy()
  })
})

describe('大木桩：强制动作表', () => {
  let randomSpy
  beforeEach(() => {
    randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.99)
    teamMemberStates.value = []
    mockStore.skillChains = {}
    currentEncounter.value = { enemy: null, players: [], round: 0, inProgress: false, combatLog: [], combatStats: {}, manager: null, enemyData: null }
  })
  afterEach(() => randomSpy.mockRestore())

  it('旧版成员：指定技能强制施放，skip 成员本轮不行动', async () => {
    const skA = makeSkill('a', '甲式')
    const skB = makeSkill('b', '乙式')
    teamMemberStates.value = [
      { memberId: 'm1', hp: 100, maxHP: 100, role: 'vanguard', skills: [skA, skB], attack: 40, damage: 40 },
      { memberId: 'm2', hp: 100, maxHP: 100, role: 'vanguard', skills: [skA, skB], attack: 40, damage: 40 }
    ]
    setupEncounter([makePlayer('m1', 100, 40), makePlayer('m2', 100, 40)], makeEnemy(), {
      forcedActions: { m1: 'b', m2: 'skip' }
    })
    await executeRound({}, { animate: false })
    expect(logText()).toContain('乙式')
    // m2 被跳过：不产生任何以 m2 为攻击者的日志（仍可能被敌人攻击）
    expect(logText()).not.toMatch(/P_m2施展|⚔️ P_m2对/)

    // 普攻强制
    currentEncounter.value.forcedActions = { m1: 'attack', m2: 'skip' }
    await executeRound({}, { animate: false })
    expect(logText()).toContain('⚔️ P_m1')
  })

  it('五主角：强制施放无视冷却/灵力/前置，点谁演谁；skip 不行动', async () => {
    const [hero] = createHeroRoster()
    // 解锁到包含「截锋」的境界，演武技能栏才会出现这张牌
    hero.heroProgression.unlockedRealm = 3
    syncHeroSkills(hero, -1)
    const player = makePlayer('m1', 1000, 50)
    player.heroCombat = getHeroCombatLoadout(hero)
    const enc = setupEncounter([player], makeEnemy(), { forcedActions: { m1: 'shen-zhaoxue:0' } })
    await executeRound({}, { animate: true })
    expect(enc.presentation.events.some(e => e.skillName === '点寒')).toBe(true)

    // 回锋需 2 痕：演武点它时按最低条件补 2 痕并放行，必须能出招（否则玩家只会看到普攻）
    const player2 = makePlayer('m1', 1000, 50)
    player2.heroCombat = getHeroCombatLoadout(hero)
    const enc2 = setupEncounter([player2], makeEnemy(), { forcedActions: { m1: 'shen-zhaoxue:1' } })
    await executeRound({}, { animate: true })
    expect(enc2.presentation.events.some(e => e.skillName === '回锋')).toBe(true)

    // 截锋是「少于两层痕才可用」：层数被补高后仍需经 demo 通道出招
    const player4 = makePlayer('m1', 1000, 50)
    player4.heroCombat = getHeroCombatLoadout(hero)
    const enc4 = setupEncounter([player4], makeEnemy(), { forcedActions: { m1: 'shen-zhaoxue:extra' } })
    await executeRound({}, { animate: true })
    expect(enc4.presentation.events.some(e => e.skillName === '截锋')).toBe(true)

    // skip：主角本轮完全不行动
    const player3 = makePlayer('m1', 1000, 50)
    player3.heroCombat = getHeroCombatLoadout(hero)
    const enc3 = setupEncounter([player3], makeEnemy(), { forcedActions: { m1: 'skip' } })
    await executeRound({}, { animate: true })
    expect(enc3.presentation.events.some(e => e.attackerId === 'm1')).toBe(false)
  })

  it('encounter 覆盖参数：独立演武 encounter 不占用挂机 currentEncounter', async () => {
    const skA = makeSkill('a', '甲式')
    teamMemberStates.value = [{ memberId: 'm1', hp: 100, maxHP: 100, role: 'vanguard', skills: [skA], attack: 40, damage: 40 }]
    const dummy = {
      enemy: makeEnemy(), enemies: [makeEnemy()], players: [makePlayer('m1', 100, 40)],
      round: 0, inProgress: true, combatLog: [], combatStats: {}, manager: null, enemyData: null,
      forcedActions: { m1: 'a' }
    }
    dummy.enemies = [dummy.enemy]
    const before = currentEncounter.value
    const result = await executeRound({}, { animate: false, encounter: dummy })
    expect(result.finished).toBe(false)
    expect(dummy.round).toBe(1)
    expect(dummy.combatLog.join('\n')).toContain('甲式')
    expect(currentEncounter.value).toBe(before)
    expect(currentEncounter.value.round).toBe(0)
  })
})