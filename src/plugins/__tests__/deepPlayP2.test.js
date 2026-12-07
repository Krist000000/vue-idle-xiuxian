import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePlayerStore } from '../../stores/player.js'
import { createHeroRoster, normalizeHeroProgression, getHeroCombatLoadout, getHeroSigilSlots, heroSigils, natalBranches } from '../heroProgression.js'
import { THIRD_BRANCHES, FINISHERS, SIGILS_EXT, INSIGHT_MAP, getInsightMods, mergeMods, TALENT2, SCHOOLS } from '../buildDepth.js'
import { buildMirror, shadowBonusDrop, SHADOW_DIFFICULTIES, normalizeShadowDifficulty } from '../daoShadow.js'

describe('P2 构筑深度数据', () => {
  it('第三分支5条、终结被动15条、刻印12种、参悟25技能50线、流派15套', () => {
    expect(Object.keys(THIRD_BRANCHES)).toHaveLength(5)
    expect(Object.keys(FINISHERS)).toHaveLength(15)
    expect(Object.keys(SIGILS_EXT)).toHaveLength(12)
    expect(Object.keys(INSIGHT_MAP)).toHaveLength(25)
    expect(SCHOOLS).toHaveLength(15)
    expect(Object.keys(heroSigils)).toHaveLength(12)
    Object.values(natalBranches).forEach(b => expect(b).toHaveLength(3))
  })
  it('参悟按技能名取甲/乙线mod，未参悟为null', () => {
    expect(getInsightMods({ 无垠一剑: 'b' }, '无垠一剑').damageMult).toBeGreaterThan(1)
    expect(getInsightMods({ 穿霜: 'a' }, '穿霜').flags.defensePierce).toBeTruthy()
    expect(getInsightMods({}, '穿霜')).toBeNull()
    expect(getInsightMods({ 不存在: 'a' }, '不存在')).toBeNull()
  })
  it('mergeMods乘区叠乘、加法相加、flags合并', () => {
    const m = mergeMods({ damageMult: 1.1, cdDelta: -1, flags: { splash: true } }, { damageMult: 1.2, cdDelta: -1, flags: { markRefund: true } })
    expect(m.damageMult).toBeCloseTo(1.32)
    expect(m.cdDelta).toBe(-2)
    expect(m.flags.splash && m.flags.markRefund).toBe(true)
  })
  it('第二天赋恒/疾配置存在', () => {
    expect(TALENT2.heng.name).toBe('恒')
    expect(TALENT2.ji.name).toBe('疾')
  })
})

describe('P2 角色养成扩展', () => {
  it('刻印槽随转数扩展：1转按等级、2转3槽、3转4槽、4转5槽', () => {
    expect(getHeroSigilSlots({ level: 31, cycle: 1 })).toBe(2)
    expect(getHeroSigilSlots({ level: 60, cycle: 2 })).toBe(3)
    expect(getHeroSigilSlots({ level: 60, cycle: 3 })).toBe(4)
    expect(getHeroSigilSlots({ level: 60, cycle: 4 })).toBe(5)
  })
  it('normalize认third分支、45级第二天赋、参悟甲乙线', () => {
    const p = normalizeHeroProgression({ level: 50, cycle: 2, natalBranch: 'third', talent2: 'heng', insights: { 穿霜: 'a', 假技能: 'a' } })
    expect(p.natalBranch).toBe('third')
    expect(p.talent2).toBe('heng')
    expect(p.insights).toEqual({ 穿霜: 'a' })
    const low = normalizeHeroProgression({ level: 30, cycle: 1, natalBranch: 'third', talent2: 'ji' })
    expect(low.talent2).toBeNull()
  })
  it('loadout暴露参悟/第二天赋/终结被动（二转选分支后）', () => {
    const member = createHeroRoster()[0]
    member.heroProgression = normalizeHeroProgression({ level: 50, cycle: 2, natalBranch: 'left', talent2: 'ji', insights: { 穿霜: 'a' } })
    const loadout = getHeroCombatLoadout(member)
    expect(loadout.insights).toEqual({ 穿霜: 'a' })
    expect(loadout.talent2).toBe('ji')
    expect(loadout.branchName).toBe('并霜')
    expect(loadout.finisher).toBe('并霜')
  })
})

describe('P2 store 动作', () => {
  beforeEach(() => { setActivePinia(createPinia()); localStorage.clear() })
  it('第三分支需二转；第二天赋需45级；参悟扣5残页', () => {
    const store = usePlayerStore()
    store.initNewPlayer()
    if (!store.sectMembers.length) store.sectMembers = createHeroRoster()
    const id = store.sectMembers[0].id
    const progress = store.sectMembers.find(m => m.id === id).heroProgression
    expect(store.setNatalBranch(id, 'third').success).toBe(false)
    progress.cycle = 2
    expect(store.setNatalBranch(id, 'third').success).toBe(true)
    progress.level = 50
    expect(store.setTalent2(id, 'heng').success).toBe(true)
    store.insightPages = 10
    expect(store.setInsight(id, '穿霜', 'a').success).toBe(true)
    expect(store.insightPages).toBe(5)
    expect(progress.insights.穿霜).toBe('a')
    expect(store.setInsight(id, '穿霜', 'a').success).toBe(true)
    expect(store.insightPages).toBe(5)
  })
})

describe('P2 道影镜像', () => {
  it('二转选左分支时镜像取未选分支，携两枚不重复刻印', () => {
    const m = buildMirror('shen-zhaoxue', { natalBranch: 'left', cycle: 2, unlockedRealm: 3 }, () => 0)
    expect(['归锋', '藏剑']).toContain(m.branch)
    expect(m.sigils).toHaveLength(2)
    expect(new Set(m.sigils).size).toBe(2)
    expect(m.realm).toBe(3)
  })
  it('未二转随机分支；难度劫掉残章、灭掉合击残页、试无额外', () => {
    const m = buildMirror('zhu-hongling', { cycle: 1 }, () => 0.5)
    expect(m.branch).toBeTruthy()
    expect(shadowBonusDrop('jie', () => 0.9).insightPage).toBe(1)
    expect(shadowBonusDrop('mie', () => 0).comboPage).toBe(2)
    expect(shadowBonusDrop('shi')).toEqual({})
    expect(normalizeShadowDifficulty('xxx')).toBe('shi')
    expect(Object.keys(SHADOW_DIFFICULTIES)).toHaveLength(3)
  })
})