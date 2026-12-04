import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// 玩家仓库：仅提供 runIdleEncounter 同步前缀所需的最小表面（与 idleStart.test.js 同构）
vi.mock('../../stores/player', () => {
  const members = [
    {
      id: 'm1', name: '测试弟子', role: 'vanguard', level: 1, schoolName: '剑宗',
      baseStats: { health: 300, attack: 80, defense: 30, speed: 20 },
      combatAttributes: {}, combatResistance: {}, specialAttributes: {}, talentStats: {},
      equippedArtifacts: {}, equippedPet: null, skills: [],
    },
  ]
  return {
    usePlayerStore: vi.fn(() => ({
      sectMembers: members,
      getTeamMembersDetail: () => members,
      baseAttributes: { attack: 100, health: 100, defense: 50, speed: 30 },
      spiritStones: 999999,
      cultivationPool: 1000,
      items: [], itemsFound: 0, phantomCrystals: 0, petFragments: 0, pillRecipes: [], pillBuffs: [],
      getActivePillEffects: () => [],
      getCharacterBuildStrength: () => 1,
      getTeamTotalBuild: () => 1,
      queueSave: vi.fn(),
      saveData: vi.fn(),
      saveToCurrentSlot: () => Promise.resolve(),
      gainMaterial: vi.fn(), cultivate: vi.fn(), gainPillFragment: vi.fn(),
      getPillsByZone: () => [], addCharacterExperience: vi.fn(),
    })),
  }
})

const fakeDiff = {
  key: 'xiongxian', label: '游历', color: '#fff', spiritCost: 1,
  difficulty: 1, enemyScale: 1, dropBonus: 1, rewardMultiplier: 1,
  recommendedStats: { attack: 100, health: 100 },
}
// 含 bosses 的秘境（与 setSelectedZone 使用的 zoneStub 形状一致）
const bossZone = { id: 'z', name: '测试秘境', monsters: ['测试妖兽'], minLevel: 1, rewards: [], bosses: [{ id: 'b1', name: '测试BOSS', stats: { health: 5000, attack: 80, defense: 30, speed: 15 } }] }
vi.mock('../../plugins/zones', () => ({
  zones: [],
  getZoneById: () => bossZone,
  getZoneDifficulty: () => fakeDiff,
}))
vi.mock('../../plugins/characters', () => ({ getCharacterThumbnail: () => '', getEffectiveBaseStats: () => ({ attack: 0, health: 0, defense: 0, speed: 0 }) }))
vi.mock('../../plugins/monsters', () => ({ getMonsterAvatarSync: () => '' }))

import { useIdleSystem } from '../useIdleSystem.js'

const idle = useIdleSystem()
const { startIdle, stopIdle, setSelectedZone, currentEncounter, bossSpawned, idleCombatLog } = idle

describe('挂机 BOSS 调度：按轮后段刷新限时 BOSS（核心玩法）', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] })
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    setSelectedZone(bossZone)
  })

  afterEach(() => {
    // 停止挂机以清除 setInterval / 日志定时器，避免测试进程挂起
    try { stopIdle() } catch (e) { /* 忽略清理异常 */ }
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('累计在线到达窗口才刷新秘境 BOSS，断网期间不扣挑战时间', async () => {
    startIdle(5)
    expect(bossSpawned.value).toBe(false)
    while (!bossSpawned.value && performance.now() < 250000) {
      // 保留弱队与真实战斗的首轮路径，再让小怪在下一回合结束，防止测试提前团灭。
      const { enemy, enemies, players } = currentEncounter.value
      if (enemy && enemy.tier !== 'boss') {
        for (const mob of enemies || [enemy]) mob.currentHealth = 0
        for (const player of players) player.currentHealth = player.stats.maxHealth
      }
      await vi.advanceTimersByTimeAsync(500)
    }

    // 已刷新 BOSS
    expect(bossSpawned.value).toBe(true)
    expect(currentEncounter.value.enemy).toBeTruthy()
    expect(currentEncounter.value.enemy.tier).toBe('boss')
    expect(currentEncounter.value.enemy.name).toBe('测试BOSS')
    expect(currentEncounter.value.enemies).toHaveLength(1)

    // 完整战斗日志中以 BOSS 分隔符标记该场决战
    expect(idleCombatLog.value.some(l => l.includes('BOSS')), JSON.stringify(idle.idleDiag.value)).toBe(true)
    const countdown = idle.bossTimeRemaining.value
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    window.dispatchEvent(new Event('offline'))
    await vi.advanceTimersByTimeAsync(120000)
    expect(bossSpawned.value, JSON.stringify(idle.idleDiag.value)).toBe(true)
    expect(idle.bossTimeRemaining.value).toBe(countdown)
  })
})
