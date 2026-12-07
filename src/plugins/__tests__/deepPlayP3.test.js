import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePlayerStore } from '../../stores/player.js'
import { createHeroRoster, normalizeHeroProgression } from '../heroProgression.js'
import { DAO_FRUIT_TREE, DAO_FRUIT_MAP, normalizeDaoFruitState, canAllocate, allocateDaoFruit, aggregateDaoFruitMods, schoolInvested } from '../daoFruit.js'
import { canReincarnate, reincarnate, reincarnationModifier, cycleExpMult, CYCLE_MAX } from '../reincarnation.js'
import { BOSS_PHASES, getBossPhaseConfig, getTowerBossPhase, initBossPhaseState, checkBossPhase } from '../bossPhases.js'
import { TOWER_MILESTONES, WEEKLY_TASKS, SEASON_SHOP, normalizeSeasonState, addSeasonProgress, claimWeeklyTask, buySeasonShop, advanceSeasonWeek, claimTowerMilestones, WEEKLY_OMEN_CAP } from '../season.js'

describe('P3 道果树', () => {
  it('20节点四系各5，互斥与终结前置校验', () => {
    expect(DAO_FRUIT_TREE).toHaveLength(20)
    for (const school of ['攻', '守', '辅', '缘']) expect(DAO_FRUIT_TREE.filter(n => n.school === school)).toHaveLength(5)
    let s = normalizeDaoFruitState({ points: 10, nodes: [] })
    expect(canAllocate(s, 'pojun').ok).toBe(true)
    s = allocateDaoFruit(s, 'pojun').state
    expect(canAllocate(s, 'mianyan').ok).toBe(false) // 互斥
    expect(canAllocate(s, 'jianxin').ok).toBe(false) // 攻系仅2点<3
    s = allocateDaoFruit(s, 'ruifeng').state // 攻系3点
    expect(canAllocate(s, 'jianxin').ok).toBe(true)
  })
  it('聚合全队mod乘区相乘', () => {
    const m = aggregateDaoFruitMods(['ruifeng', 'houtu', 'renxin'])
    expect(m.attackMult).toBeCloseTo(1.02)
    expect(m.healthMult).toBeCloseTo(1.02)
    expect(m.healMult).toBeCloseTo(1.02)
  })
})

describe('P3 九转轮回', () => {
  it('转生上限9，需60级+道果；重置天赋保留参悟刻印', () => {
    expect(CYCLE_MAX).toBe(9)
    const p = normalizeHeroProgression({ level: 60, cycle: 2, natalBranch: 'left', talent: 'origin', talent2: 'heng', insights: { 穿霜: 'a' }, sigils: ['force'] })
    expect(canReincarnate(p, 0).ok).toBe(false)
    expect(canReincarnate(p, 1).ok).toBe(true)
    const res = reincarnate(p)
    expect(res.progress.cycle).toBe(3)
    expect(res.progress.level).toBe(1)
    expect(res.progress.talent).toBeNull()
    expect(res.progress.insights).toEqual({ 穿霜: 'a' })
    expect(res.progress.sigils).toEqual(['force'])
    expect(res.daoFruitPoints).toBe(3)
    expect(res.title).toBe('真人')
  })
  it('轮回修饰档3转起，经验3转起+20%/转', () => {
    expect(reincarnationModifier(2)).toBeNull()
    expect(reincarnationModifier(3).enemyMult).toBeCloseTo(2.5)
    expect(reincarnationModifier(3).dropMult).toBeCloseTo(1.9)
    expect(cycleExpMult(2)).toBe(1)
    expect(cycleExpMult(3)).toBeCloseTo(1.2)
  })
})

describe('P3 BOSS阶段脚本', () => {
  it('8脚本齐全，七成/四成各触发一次', () => {
    expect(BOSS_PHASES).toHaveLength(8)
    expect(getTowerBossPhase(10).boss).toBe('狼王')
    expect(getTowerBossPhase(70).boss).toBe('墟主')
    const enemy = { currentHealth: 100, stats: { maxHealth: 100, damage: 10, defense: 10, speed: 10 }, shield: 0 }
    initBossPhaseState(enemy, getBossPhaseConfig(0))
    enemy.currentHealth = 69
    const t70 = checkBossPhase(enemy)
    expect(t70.type).toBe('summon')
    enemy.currentHealth = 39
    const t40 = checkBossPhase(enemy)
    expect(t40.type).toBe('enrage')
    expect(enemy.stats.damage).toBe(13)
    expect(checkBossPhase(enemy)).toBeNull() // 不重复触发
  })
})

describe('P3 赛季周常', () => {
  it('里程碑10档、周常5任务、商店5商品', () => {
    expect(TOWER_MILESTONES).toHaveLength(10)
    expect(WEEKLY_TASKS).toHaveLength(5)
    expect(SEASON_SHOP).toHaveLength(5)
  })
  it('周常领取受周上限60约束，周全勤额外10', () => {
    let s = normalizeSeasonState()
    for (const t of WEEKLY_TASKS) s = addSeasonProgress(s, t.track, t.target)
    for (const t of WEEKLY_TASKS) s = claimWeeklyTask(s, t.id).state
    expect(s.omenMarks).toBe(50) // 5×8=40 + 周全勤10
    expect(s.claimed.includes('full')).toBe(true)
  })
  it('商店限购与天命印扣减；周重置清空进度', () => {
    let s = normalizeSeasonState({ omenMarks: 100 })
    s = buySeasonShop(s, 'reincarnationFruit').state
    expect(s.omenMarks).toBe(60)
    expect(buySeasonShop(s, 'reincarnationFruit').ok).toBe(false) // 季限购1
    s = addSeasonProgress(s, 'idleBattles', 50)
    s = advanceSeasonWeek(s, ['a', 'b'])
    expect(s.progress.idleBattles).toBeUndefined()
    expect(s.week).toBe(2)
    expect(s.weeklyOmens).toEqual(['a', 'b'])
  })
  it('里程碑按最佳层数发放，称号一次性', () => {
    let s = normalizeSeasonState()
    const r1 = claimTowerMilestones(s, 50)
    expect(r1.grants.length).toBe(5)
    const r2 = claimTowerMilestones(r1.state, 50)
    expect(r2.grants.some(g => g.title)).toBe(false) // 称号已领
  })
})

describe('P3 store 动作', () => {
  beforeEach(() => { setActivePinia(createPinia()); localStorage.clear() })
  it('道果加点扣点；转生消耗道果并加道果点', () => {
    const store = usePlayerStore()
    store.initNewPlayer()
    if (!store.sectMembers.length) store.sectMembers = createHeroRoster()
    store.daoFruit = normalizeDaoFruitState({ points: 5, nodes: [] })
    expect(store.allocateDaoFruitNode('ruifeng').success).toBe(true)
    expect(store.daoFruit.points).toBe(4)
    expect(store.daoFruit.nodes).toContain('ruifeng')
    const id = store.sectMembers[0].id
    const progress = store.sectMembers.find(m => m.id === id).heroProgression
    progress.level = 60; progress.cycle = 2
    store.reincarnationFruit = 1
    expect(store.reincarnateMember(id).success).toBe(true)
    expect(store.reincarnationFruit).toBe(0)
    expect(store.daoFruit.points).toBe(7)
    expect(store.sectMembers.find(m => m.id === id).heroProgression.cycle).toBe(3)
  })
})