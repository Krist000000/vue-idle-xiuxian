import { describe, it, expect } from 'vitest'
import { OMENS, rollOmens, aggregateOmenEnemy, aggregateOmenTeam, aggregateOmenReward, normalizeOmenState } from '../omens'
import { ENCOUNTERS, resolveEncounter, autoChooseOption, meetsRequirement, normalizeEncounterState } from '../encounters'
import { BLESSINGS, rollBlessingChoices, aggregateBlessings, generateTowerFloor, towerFirstClearReward, normalizeTowerState, resolveTowerBattle, applyBlessingMods } from '../tower'
import { createHeroCombat } from '../heroCombat'
import { CombatEntity, CombatManager } from '../combat'
import { createHeroRoster, getHeroCombatLoadout, gainHeroExperience, breakthroughHero, syncHeroSkills, syncHeroStats } from '../heroProgression'

describe('天命词缀', () => {
  it('24张全表且按档位投放', () => {
    expect(OMENS.length).toBe(24)
    const t3 = rollOmens(3, 3)
    expect(t3.every(id => OMENS.find(o => o.id === id).tier <= 3)).toBe(true)
    const t5 = rollOmens(5, 3)
    expect(t5.length).toBe(3)
    expect(new Set(t5).size).toBe(3)
  })
  it('敌方同类取高、我方叠加', () => {
    const e = aggregateOmenEnemy(['stoneskin', 'swiftshadow'])
    expect(e.defenseMult).toBe(1.3)
    expect(e.speedMult).toBe(1.25)
    const t = aggregateOmenTeam(['spiritlock', 'healbane'])
    expect(t.spiritRegenDelta).toBe(-4)
    expect(t.healTakenMult).toBe(0.8)
  })
  it('奖励聚合加法', () => {
    const r = aggregateOmenReward(['stoneskin', 'swiftshadow'])
    expect(r.enhanceMat).toBe(0.5)
    expect(r.stone).toBe(0.3)
  })
  it('规范化上限3张', () => {
    const s = normalizeOmenState({ active: ['miasma', 'stoneskin', 'swiftshadow', 'bloodline'], marks: -5 })
    expect(s.active.length).toBe(3)
    expect(s.marks).toBe(0)
  })
})

describe('机缘事件', () => {
  it('30事件全表', () => { expect(ENCOUNTERS.length).toBe(30) })
  it('资源选项按图序缩放', () => {
    const r = resolveEncounter('ore', 0, { map: 3 })
    expect(r.grants.stone).toBe(2400)
  })
  it('职业检定门槛', () => {
    const members = [{ heroCombat: { branch: 'tactician' }, heroProgression: { unlockedRealm: 2 } }]
    expect(meetsRequirement({ branch: 'tactician', realm: 2 }, members)).toBe(true)
    expect(meetsRequirement({ branch: 'tactician', realm: 3 }, members)).toBe(false)
  })
  it('保守托管选无风险项', () => {
    const ev = ENCOUNTERS.find(e => e.id === 'ore')
    const idx = autoChooseOption(ev, 'conservative', [])
    expect(ev.options[idx].risk).toBeFalsy()
  })
  it('规范化策略默认random', () => {
    expect(normalizeEncounterState({ strategy: 'xxx' }).strategy).toBe('random')
  })
})

describe('心魔塔', () => {
  it('36祝福全表', () => { expect(BLESSINGS.length).toBe(36) })
  it('祝福三选一不重复', () => {
    const c = rollBlessingChoices(50)
    expect(c.length).toBe(3)
    expect(new Set(c).size).toBe(3)
  })
  it('祝福数值叠加', () => {
    const m = aggregateBlessings([{ id: 'swordwill', stacks: 2 }, { id: 'eagleeye', stacks: 1 }])
    expect(m.atkMult).toBeCloseTo(0.2)
    expect(m.critRate).toBeCloseTo(0.08)
  })
  it('每10层为BOSS', () => {
    expect(generateTowerFloor(10).isBoss).toBe(true)
    expect(generateTowerFloor(11).isBoss).toBe(false)
    expect(generateTowerFloor(100).isBoss).toBe(true)
  })
  it('首通奖励', () => {
    expect(towerFirstClearReward(10).insightPage).toBe(3)
    expect(towerFirstClearReward(100).title).toBe('心魔塔主')
  })
  it('祝福应用提升攻击', () => {
    const e = new CombatEntity('测试', 1, { maxHealth: 1000, damage: 100, defense: 10, speed: 10 })
    applyBlessingMods(e, { atkMult: 0.1 })
    expect(e.stats.damage).toBe(110)
  })
  it('塔战斗可解算（强队伍胜弱敌）', () => {
    const roster = createHeroRoster()
    for (const m of roster) {
      for (let i = 0; i < 4; i++) { const p = m.heroProgression.unlockedRealm; gainHeroExperience(m.heroProgression, 1e8); breakthroughHero(m.heroProgression); syncHeroStats(m); syncHeroSkills(m, p) }
    }
    const players = roster.map(m => { const e = new CombatEntity(m.name, m.level, { maxHealth: 50000, damage: 5000, defense: 500, speed: 60 }); e.heroCombat = getHeroCombatLoadout(m); e.memberId = m.id; e.role = m.role || 'vanguard'; return e })
    const cfg = generateTowerFloor(1)
    const r = resolveTowerBattle(players, cfg, { atkMult: 0.5 }, { createHeroCombat, CombatEntity, CombatManager })
    expect(r.win).toBe(true)
    expect(r.rounds).toBeGreaterThan(0)
  })
})