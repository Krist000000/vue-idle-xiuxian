// 邪修乱入集成：通过 executeRound 验证第2回合概率增援、阵容/日志/演出与各类守卫。
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const playerStore = { skillChains: {}, getSkillChain: () => [] }
vi.mock('../../stores/player.js', () => ({ usePlayerStore: () => playerStore }))

import { CombatEntity } from '../../plugins/combat.js'
import { characterList, skinMap } from '../../plugins/characters.js'
import { EVIL_INTRUDER_MALE_IDS } from '../../plugins/evilIntruder.js'
import { useIdleSystem } from '../useIdleSystem.js'

const idle = useIdleSystem()

const effectiveZone = {
  id: 'qingluo', difficulty: 3, enemyScale: 1, minLevel: 10, heroRules: false,
  recommendedStats: { health: 8000, attack: 300, defense: 100 }
}

function makeEnemy(name = '青萝妖', tier = 'normal') {
  const e = new CombatEntity(name, 10, { health: 3000, maxHealth: 3000, damage: 80, defense: 20, speed: 8 }, '测试')
  e.memberId = 'enemy:front'
  e.tier = tier
  return e
}

function makeEncounter(overrides = {}) {
  const enemy = makeEnemy()
  const player = new CombatEntity('弟子', 10, { health: 5000, maxHealth: 5000, damage: 200, defense: 50, speed: 10 }, '玩家')
  player.memberId = 'm1'
  player.tier = 'player'
  return {
    inProgress: true,
    round: 1, // executeRound ++ → 2，触发乱入判定
    players: [player],
    enemies: [enemy],
    enemy,
    enemyData: { hasBoss: false, isElite: false, enemies: [enemy] },
    combatStats: {
      m1: { playerDamage: 0, playerTookDamage: 0, enemyDamage: 0, shieldAbsorbed: 0, critCount: 0, comboCount: 0, vampireCount: 0, stunCount: 0, counterCount: 0, dodgeCount: 0, rounds: 0, roundDetails: [], playerFinalHP: 0, enemyFinalHP: 0 }
    },
    combatLog: [],
    ...overrides
  }
}

describe('邪修乱入：executeRound 增援', () => {
  let randomSpy
  beforeEach(() => {
    for (const c of characterList) skinMap[c.id] = 7
    randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0) // 强制命中乱入概率
    idle.teamMemberStates.value = []
    idle.characterBossIntro.value = { show: false }
  })
  afterEach(() => randomSpy.mockRestore())

  it('第2回合命中概率：邪修加入敌方阵容并播报', async () => {
    const enc = makeEncounter()
    await idle.executeRound(effectiveZone, { animate: false, encounter: enc })
    expect(enc.evilIntruder).toBeTruthy()
    expect(enc.evilIntruder.isEvilIntruder).toBe(true)
    expect(enc.evilIntruder.tier).toBe('elite')
    expect(enc.evilIntruder.name.startsWith('邪修·')).toBe(true)
    expect(enc.evilIntruder.evilIntruderSkin).toBeGreaterThanOrEqual(3)
    expect(enc.evilIntruder.evilIntruderSkin).toBeLessThanOrEqual(5)
    expect(enc.evilIntruder.portrait).toContain(`_skin${enc.evilIntruder.evilIntruderSkin}.jpg`)
    expect(EVIL_INTRUDER_MALE_IDS).not.toContain(enc.evilIntruder.evilIntruderId)
    expect(enc.enemies).toContain(enc.evilIntruder)
    expect(enc.enemyData.enemies).toContain(enc.evilIntruder)
    expect(enc.combatLog.join('\n')).toContain('邪修乱入')
    // 登场演出驱动
    expect(idle.characterBossIntro.value.show).toBe(true)
    expect(idle.characterBossIntro.value.sub).toBe('邪修 · 乱入')
  })

  it('演武木桩不触发乱入', async () => {
    const enc = makeEncounter({ isDummyPractice: true })
    await idle.executeRound(effectiveZone, { animate: false, encounter: enc })
    expect(enc.evilIntruder).toBeFalsy()
  })

  it('BOSS 遭遇不触发乱入', async () => {
    const enc = makeEncounter()
    enc.enemyData.hasBoss = true
    await idle.executeRound(effectiveZone, { animate: false, encounter: enc })
    expect(enc.evilIntruder).toBeFalsy()
  })

  it('非第2回合不触发乱入', async () => {
    const enc = makeEncounter({ round: 2 }) // ++ → 3
    await idle.executeRound(effectiveZone, { animate: false, encounter: enc })
    expect(enc.evilIntruder).toBeFalsy()
  })

  it('低于试炼档不触发乱入', async () => {
    const enc = makeEncounter()
    await idle.executeRound({ ...effectiveZone, difficulty: 1 }, { animate: false, encounter: enc })
    expect(enc.evilIntruder).toBeFalsy()
  })

  it('未命中概率不触发乱入', async () => {
    randomSpy.mockReturnValue(0.99) // 0.99 >= 0.08
    const enc = makeEncounter()
    await idle.executeRound(effectiveZone, { animate: false, encounter: enc })
    expect(enc.evilIntruder).toBeFalsy()
  })
})