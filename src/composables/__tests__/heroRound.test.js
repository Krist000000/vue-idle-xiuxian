import { afterEach, describe, expect, it, vi } from 'vitest'
import { CombatEntity } from '../../plugins/combat'
import { createHeroRoster, getHeroCombatLoadout, gainHeroExperience, breakthroughHero, syncHeroSkills, syncHeroStats, ascendGoldenImmortal, normalizeHeroProgression, getHeroSigilSlots } from '../../plugins/heroProgression'
import { getHeroArt, getHeroSkinLimit } from '../../plugins/heroArt'
import { getEffectiveHeroEquipment, getEquipmentDropLevel, getItemRequiredLevel } from '../../plugins/buildSystem'
import { heroGear } from '../../plugins/heroGear'
import { getZoneById } from '../../plugins/zones'
import { getBattleTiming, makeBattleBeats } from '../../plugins/battlePresentation'
import { generateEquipment, generateZoneEnemy, useIdleSystem } from '../useIdleSystem'

vi.mock('../../stores/player', () => ({ usePlayerStore: () => ({ sectMembers: [] }) }))

const idle = useIdleSystem()

function promote(member) {
  const progress = member.heroProgression
  const previous = progress.unlockedRealm
  gainHeroExperience(progress, 10_000_000)
  expect(breakthroughHero(progress)).toBe(true)
  syncHeroStats(member)
  syncHeroSkills(member, previous)
}

function entity(member) {
  const { attack, ...stats } = member.baseStats
  const player = new CombatEntity(member.name, member.level, { ...stats, damage: attack })
  player.memberId = member.id
  player.heroCombat = getHeroCombatLoadout(member)
  return player
}

afterEach(() => vi.restoreAllMocks())

describe('五主角接入真实回合', () => {
  it('灵力不足仅在实际普攻时回灵，下一轮不自动回复', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const sword = entity(createHeroRoster()[0])
    const enemy = new CombatEntity('沙袋', 1, { maxHealth: 9999, speed: 1, damage: 1 })
    sword.battleSpirit = 0
    idle.teamMemberStates.value = []
    idle.currentEncounter.value = { players: [sword], enemy, round: 0, inProgress: true, combatStats: {}, combatLog: [] }
    await idle.executeRound({})
    const first = idle.currentEncounter.value.presentation
    expect(first.startResources[sword.memberId].spirit).toBe(0)
    expect(first.events[0].skillName).toBeUndefined()
    expect(first.events[0].spiritGain).toBe(18)
    await idle.executeRound({})
    const second = idle.currentEncounter.value.presentation
    expect(second.startResources[sword.memberId].spirit).toBe(18)
    expect(second.events[0]).toMatchObject({ skillName: '点寒', resources: { [sword.memberId]: { spirit: 2 } } })
    expect(first.events[0].resources[sword.memberId].spirit).toBe(18)
    expect(second.resources.enemy.spirit).toBeUndefined()
  })

  it('护盾条在受击扣除真实护盾，未用完的部分在回合末到期', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const guard = entity(createHeroRoster()[3])
    const enemy = new CombatEntity('沙袋', 1, { maxHealth: 9999, speed: 1, damage: 10 })
    guard.heroCombat.actives = []
    guard.heroCombat.passives = []
    guard.addBuff({ type: 'shield', value: 30, duration: 1 })
    idle.teamMemberStates.value = []
    idle.currentEncounter.value = { players: [guard], enemy, round: 0, inProgress: true, combatStats: {}, combatLog: [] }
    await idle.executeRound({})
    const packet = idle.currentEncounter.value.presentation
    const hit = packet.events.find(event => event.attackerId === 'enemy')
    expect(packet.startResources[guard.memberId].shield).toBe(30)
    expect(hit.shieldAbsorbed).toBeGreaterThan(0)
    expect(hit.hpLost).toBe(0)
    expect(hit.resources[guard.memberId].shield).toBe(30 - hit.shieldAbsorbed)
    expect(packet.resources[guard.memberId].shield).toBe(0)
  })

  it('首发技能按冷却释放，阵师只协击一次，灼烧下一轮才跳', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const roster = createHeroRoster()
    const players = [roster[0], roster[1], roster[4]].map(entity)
    players[2].stats.speed = 50
    const enemy = new CombatEntity('沙袋', 1, { maxHealth: 900, damage: 3, speed: 1 })
    idle.teamMemberStates.value = []
    idle.currentEncounter.value = { players, enemy, round: 0, inProgress: true, combatStats: {}, combatLog: [] }
    await idle.executeRound({})
    let log = idle.currentEncounter.value.combatLog
    expect(log.filter(line => line.includes('点寒'))).toHaveLength(1)
    expect(log.filter(line => line.includes('落枢·协击'))).toHaveLength(1)
    expect(log.some(line => line.includes('灼烧'))).toBe(false)
    await idle.executeRound({})
    expect(log.filter(line => line.includes('点寒'))).toHaveLength(1)
    expect(log.filter(line => line.includes('灼烧'))).toHaveLength(1)
    expect(idle.currentEncounter.value.presentation.events.map(event => event.kind)).toContain('dot')
    await idle.executeRound({})
    expect(log.filter(line => line.includes('穿霜'))).toHaveLength(1)
    await idle.executeRound({})
    expect(log.filter(line => line.includes('点寒'))).toHaveLength(2)
  })

  it('元婴新增招式在正式回合里产生续燃、护盾与接力破防', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const [, fire, medic, guard, tactician] = createHeroRoster()
    const start = (members, enemyStats = {}) => {
      const players = members.map(entity)
      const enemy = new CombatEntity('沙袋', 1, { maxHealth: 99999, speed: 1, damage: 1, ...enemyStats })
      idle.teamMemberStates.value = []
      idle.currentEncounter.value = { players, enemy, round: 0, inProgress: true, combatStats: {}, combatLog: [] }
      return players
    }
    const next = async () => {
      await idle.executeRound({})
      return idle.currentEncounter.value.presentation.events
    }

    // Isolate the extra tick from 火种, which creates its own burn on expiry.
    fire.equippedPassives = fire.equippedPassives.filter(id => !id.endsWith(':p1'))
    start([fire])
    await next()
    expect(await next()).toContainEqual(expect.objectContaining({ kind: 'hit', skillName: '引烛', hpLost: expect.any(Number) }))
    // Leave the original burn to run its course without refreshing 朱签.
    idle.currentEncounter.value.players[0].heroCombat.actives = []
    for (let tick = 2; tick <= 5; tick++) {
      expect((await next()).filter(event => event.kind === 'dot' && event.skillName === '灼烧')).toHaveLength(1)
    }
    expect((await next()).some(event => event.skillName === '灼烧')).toBe(false)

    guard.equippedPassives = guard.equippedPassives.filter(id => !id.endsWith(':p0'))
    const [healer, ally] = start([medic, guard])
    ally.currentHealth = Math.floor(ally.stats.maxHealth * .8)
    const protect = await next()
    expect(protect).toContainEqual(expect.objectContaining({ kind: 'shield', skillName: '护脉', defenderId: ally.memberId,
      amount: Math.floor(healer.stats.maxHealth * .09) }))
    expect(await next()).toContainEqual(expect.objectContaining({ kind: 'shield', skillName: '叩关', defenderId: ally.memberId,
      amount: Math.floor(ally.stats.maxHealth * .08) }))

    const strikeAfterStar = async withMark => {
      const [caster, striker] = start([tactician, fire], { defense: 100 })
      caster.stats.speed = striker.stats.speed + 1
      striker.stats.damage = 100
      striker.heroCombat.actives = []
      caster.heroCombat.actives = withMark ? caster.heroCombat.actives.filter(skill => skill.name === '照星') : []
      const hit = events => events.find(event => event.kind === 'hit' && event.attackerId === striker.memberId).hpLost
      const first = hit(await next())
      return [first, hit(await next())]
    }
    const [marked, consumed] = await strikeAfterStar(true)
    const [unmarked] = await strikeAfterStar(false)
    expect(marked).toBeGreaterThan(unmarked)
    expect(consumed).toBe(unmarked)
  })

  it('出窍截锋命中补剑痕，配合点寒让回锋可用', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const [member] = createHeroRoster()
    promote(member)
    member.equippedPassives = []
    // 单独测试截锋叠痕，排除刚加入元婴轮询的穿霜。
    member.equippedSkills = ['shen-zhaoxue:0','shen-zhaoxue:1','shen-zhaoxue:extra']
    const sword = entity(member)
    const enemy = new CombatEntity('沙袋', 1, { maxHealth: 99999, speed: 1, damage: 1 })
    idle.teamMemberStates.value = []
    idle.currentEncounter.value = { players: [sword], enemy, round: 0, inProgress: true, combatStats: {}, combatLog: [] }
    for (const skillName of ['点寒', '截锋', '点寒', '回锋']) {
      await idle.executeRound({})
      expect(idle.currentEncounter.value.presentation.events[0]).toMatchObject({ kind: 'hit', skillName })
    }
  })

  it('演出按出手顺序和角色身份记录同名目标、真实伤害与护盾，不受战报上限影响', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const roster = createHeroRoster()
    const sword = entity(roster[0])
    const guard = entity(roster[3])
    sword.name = guard.name = '同名'
    sword.stats.speed = 30
    guard.stats.speed = 20
    const enemy = new CombatEntity('同名', 1, { maxHealth: 99999, damage: 10, speed: 100 })
    idle.teamMemberStates.value = []
    idle.currentEncounter.value = { players: [sword, guard], enemy, round: 0, inProgress: true, combatStats: {}, combatLog: [] }
    await idle.executeRound({})
    const { startHp, events, hp } = idle.currentEncounter.value.presentation
    const hits = events.filter(event => event.kind === 'hit')
    expect(hits.map(event => event.attackerId)).toEqual(['enemy', sword.memberId])
    expect(hits[0]).toMatchObject({ defenderId: guard.memberId, hpLost: expect.any(Number) })
    expect(startHp[guard.memberId] - hits[0].defenderHP).toBe(hits[0].hpLost)
    expect(events.filter(event => event.kind === 'shield' && event.skillName === '立山').map(event => event.defenderId)).toEqual([guard.memberId, sword.memberId])
    for (const event of events.filter(event => event.kind === 'shield' && event.skillName === '立山')) {
      expect(event.resources[guard.memberId].spirit).toBe(78)
      expect(event.resources[event.defenderId].shield).toBeGreaterThanOrEqual(event.amount)
    }
    expect(hp.enemy).toBe(enemy.currentHealth)
    for (const stats of Object.values(idle.currentEncounter.value.combatStats)) stats.roundDetails = Array(30).fill({})
    await idle.executeRound({})
    expect(idle.currentEncounter.value.presentation.events.some(event => event.kind === 'hit')).toBe(true)
  })

  it('斩杀飘字只显示实际扣除的气血，关闭演出不会改变结算', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const run = async animate => {
      const sword = entity(createHeroRoster()[0])
      const enemy = new CombatEntity('残血首领', 1, { maxHealth: 1, speed: 1 })
      idle.currentEncounter.value = { players: [sword], enemy, round: 0, inProgress: true, combatStats: {}, combatLog: [] }
      const result = await idle.executeRound({}, { animate })
      return { result, packet: idle.currentEncounter.value.presentation }
    }
    const visible = await run(true)
    const silent = await run(false)
    expect(visible.result.victory).toBe(true)
    expect(silent.result.victory).toBe(true)
    expect(silent.packet).toBeUndefined()
    expect(visible.packet).toMatchObject({ finished: true, startHp: { enemy: 1 }, hp: { enemy: 0 } })
    expect(visible.packet.events.at(-1)).toMatchObject({ hpLost: 1, defenderHP: 0, skillName: undefined })
  })

  it('三只同名杂兵各自行动，前卫倒下后换目标，只在全灭时判胜', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const sword = entity(createHeroRoster()[0])
    sword.stats.speed = 1
    const enemies = ['front', 'flank', 'rear'].map(role => {
      const enemy = new CombatEntity('同名妖兽', 1, { maxHealth: 1, speed: 20, damage: 1 })
      enemy.memberId = `enemy:${role}`
      enemy.packRole = role
      return enemy
    })
    idle.teamMemberStates.value = []
    idle.currentEncounter.value = { players: [sword], enemy: enemies[0], enemies, round: 0, inProgress: true, combatStats: {}, combatLog: [] }
    expect(await idle.executeRound({})).toMatchObject({ finished: false })
    expect(idle.currentEncounter.value.presentation.events.filter(event => event.kind === 'hit').map(event => event.attackerId))
      .toEqual(['enemy:front', 'enemy:flank', 'enemy:rear', sword.memberId])
    expect(idle.currentEncounter.value.presentation.hp).toMatchObject({ 'enemy:front': 0, 'enemy:flank': 1, 'enemy:rear': 1 })
    expect(await idle.executeRound({})).toMatchObject({ finished: false })
    expect(idle.currentEncounter.value.presentation.events.some(event => event.attackerId === 'enemy:front')).toBe(false)
    expect(idle.currentEncounter.value.presentation.hp).toMatchObject({ 'enemy:front': 0, 'enemy:flank': 0, 'enemy:rear': 1 })
    expect(await idle.executeRound({})).toMatchObject({ finished: true, victory: true })
    expect(idle.currentEncounter.value.presentation.hp).toMatchObject({ 'enemy:front': 0, 'enemy:flank': 0, 'enemy:rear': 0 })
  })

  it('高难随机首领仍独立登场，精英只占杂兵阵的一席', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const zone = { ...getZoneById('forest_edge'), enemyScale: 1 }
    const boss = generateZoneEnemy(zone, 5, 'tiandao')
    expect(boss.hasBoss).toBe(true)
    expect(boss.enemies).toEqual([boss.mainEnemy])
    const elite = generateZoneEnemy(zone, 5, 'tiandao', false)
    expect(elite.enemies.map(enemy => enemy.tier)).toEqual(['elite', 'normal', 'normal'])
  })

  it('首领蓄势和重击预告由同一真实回合产出', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const sword = entity(createHeroRoster()[0])
    sword.stats.damage = 1
    const enemy = new CombatEntity('首领', 1, { maxHealth: 99999, damage: 10, speed: 1 })
    enemy.tier = 'boss'
    idle.teamMemberStates.value = []
    idle.currentEncounter.value = { players: [sword], enemy, round: 2, inProgress: true, combatStats: {}, combatLog: [] }
    await idle.executeRound({})
    expect(idle.currentEncounter.value.presentation.nextBossIntent.kind).toBe('charge')
    await idle.executeRound({})
    const charge = idle.currentEncounter.value.presentation
    expect(charge.nextBossIntent.kind).toBe('strike')
    await idle.executeRound({})
    const strike = idle.currentEncounter.value.presentation.events.find(event => event.attackerId === 'enemy')
    expect(strike).toMatchObject({ skillName: '破阵重击', emphasis: 'heavy' })
    expect(strike.damage).toBeGreaterThan(charge.events.find(event => event.attackerId === 'enemy').damage)
  })

  it('特效档位和减少动态不堆积回合，多目标护盾不吞掉目标', () => {
    const ward = { kind: 'shield', attackerId: 'guard', defenderId: 'guard', skillName: '立山' }
    const allyWard = { ...ward, defenderId: 'sword' }
    const hit = { kind: 'hit', attackerId: 'enemy', defenderId: 'sword' }
    expect(makeBattleBeats([ward, allyWard, hit]).map(beat => beat.events)).toEqual([[ward, allyWard], [hit]])
    for (const quality of ['low', 'medium', 'high']) {
      for (const reduced of [false, true]) {
        const { step, windup } = getBattleTiming(quality, 'boss', 20, reduced)
        expect(step * 20).toBeLessThan(5600)
        if (reduced || quality === 'low') expect(windup).toBe(0)
        expect(getBattleTiming(quality, 'boss', 20, reduced, true).step * 20).toBeLessThanOrEqual(2900)
        const featured = getBattleTiming(quality, 'normal', 20, reduced, true, true)
        expect(featured.step * (20 - Number(Boolean(featured.featuredStep))) + featured.featuredStep).toBeLessThanOrEqual(1400)
      }
    }
  })

  it('出窍／化神解锁对应美术，金仙转生保留化神皮肤和穿戴装备', () => {
    const [member] = createHeroRoster()
    expect(getHeroArt(member, 'arena')).toMatch(/1-arena.webp$/)
    promote(member)
    expect(getHeroArt(member, 'portrait')).toMatch(/2-portrait.webp$/)
    promote(member)
    expect(getHeroArt(member, 'card')).toMatch(/3-card.webp$/)
    // 5 槽时代：化神已解锁 4 个主动，全部自动入槽（旧 3 槽上限截断为 3）
    expect(member.equippedSkills).toHaveLength(4)
    expect(member.equippedPassives).toHaveLength(4)
    const item = { id: 80, enhanceLevel: 8, requiredLevel: 13, stats: { attack: 100 }, setId: 'test' }
    member.equippedArtifacts.head = item
    member.heroProgression = normalizeHeroProgression({ level: 60, experience: Infinity })
    expect(ascendGoldenImmortal(member.heroProgression, 'right')).toBe(true)
    expect(getHeroSkinLimit(member)).toBe(2)
    expect(member.equippedArtifacts.head).toBe(item)
    expect(getEffectiveHeroEquipment(item, 1)).toMatchObject({ setId: null, enhanceLevel: 8 })
    expect(getEffectiveHeroEquipment(item, 13)).toBe(item)
    expect(getEquipmentDropLevel('ice_palace', 8)).toBeGreaterThan(getEquipmentDropLevel('ice_palace', 5))
  })

  it('元婴与转生均保留初始主动；金仙各有十一主动和二十被动；转生保留三个符印槽', () => {
    for (const member of createHeroRoster()) {
      const count = ({'shen-zhaoxue':3, 'zhu-hongling':4})[member.templateId] ?? 2
      expect(member.skills.filter(skill => skill.type === 'active')).toHaveLength(count)
      expect(member.equippedSkills).toHaveLength(count)
      for (let realm = 1; realm < 10; realm++) promote(member)
      expect(member.skills.filter(skill => skill.type === 'active')).toHaveLength(11)
      expect(member.skills.filter(skill => skill.type === 'passive')).toHaveLength(20)
      expect(member.skills.every(skill => Boolean(skill.description))).toBe(true)
      member.heroProgression.sigils = ['aid', 'force']
      gainHeroExperience(member.heroProgression, 10_000_000)
      expect(ascendGoldenImmortal(member.heroProgression, 'left')).toBe(true)
      syncHeroSkills(member)
      expect(member.skills.filter(skill => skill.type === 'active')).toHaveLength(count)
      expect(member.skills).toHaveLength(count+2)
      expect(getHeroSigilSlots(member.heroProgression)).toBe(3)
      expect(member.heroProgression.sigils).toEqual(['aid', 'force'])
    }
  })

  it('旧档解锁新增技能，只占空槽并保留已有技能 ID 和已知技能的卸下状态', () => {
    const roster = createHeroRoster()
    for (const member of roster) {
      const starter = member.equippedSkills.slice()
      member.skills = member.skills.filter(skill => skill.type !== 'active' || skill.id === starter[0])
      member.equippedSkills = [starter[0]]
      syncHeroSkills(member, 0)
      expect(member.equippedSkills).toEqual(starter)
      member.equippedSkills = [starter[0]]
      syncHeroSkills(member, 0)
      expect(member.equippedSkills).toEqual([starter[0]])
    }

    const sword = roster[0]
    sword.heroProgression = normalizeHeroProgression({ level: 13 })
    sword.equippedSkills = ['shen-zhaoxue:2', 'shen-zhaoxue:1', 'shen-zhaoxue:0']
    syncHeroSkills(sword, 2)
    // 5 槽时代：新解锁的截锋自动补入第 4 槽，已有三槽顺序不变
    expect(getHeroCombatLoadout(sword).actives.map(skill => skill.name)).toEqual(['穿霜', '回锋', '点寒', '截锋'])
    expect(sword.skills.find(skill => skill.name === '回锋')).toMatchObject({ id: 'shen-zhaoxue:1', heroTier: 0 })
    expect(sword.skills.find(skill => skill.name === '截锋')).toMatchObject({ heroTier: 1 })
  })

  it('定向掉落产生传奇与套装；越级失效，达标恢复', () => {
    const zone = getZoneById('phoenix_cave')
    const effective = idle.buildEffectiveZone(zone, zone.difficulties[0], true)
    const spy = vi.spyOn(Math, 'random').mockReturnValue(.01)
    const [member] = createHeroRoster()
    const [set] = heroGear
    const opts = { hero: member.templateId, professionLoot: true, guaranteedProfession: true }
    const legendary = generateEquipment('legendary', effective, { ...opts, enhanceLevel: 8 })
    expect(legendary.legendaryEffect).toBe(set.legendary.id)
    expect(legendary.requiredLevel).toBe(15)
    expect(getItemRequiredLevel({ ...legendary, enhanceLevel: 12 })).toBe(16)
    spy.mockReturnValue(.91)
    const piece = generateEquipment('epic', effective, opts)
    expect(piece.setId).toBe(set.id)
    member.equippedArtifacts = Object.fromEntries(set.pieces.map(slot => [slot, { ...piece, slot }]))
    member.equippedArtifacts[legendary.slot] = legendary
    expect(getHeroCombatLoadout(member).gear).toEqual({ two: false, four: false, legendary: false })
    member.heroProgression.level = 15
    expect(getHeroCombatLoadout(member).gear).toEqual({ two: true, four: true, legendary: true })
  })

  it('朱签传奇首跳占唯一派生位，灼烧斩杀归属施法者', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const [, fire, , , array] = createHeroRoster()
    const { legendary } = heroGear.find(entry => entry.hero === fire.templateId)
    fire.equippedArtifacts[legendary.slot] = { slot: legendary.slot, legendaryEffect: legendary.id }
    const players = [entity(array), entity(fire)]
    players[0].stats.speed = 50
    players[1].stats.damage = 100
    const enemy = new CombatEntity('朱签试炼', 1, { maxHealth: 220, damage: 1, speed: 1 })
    enemy.tier = 'boss'
    idle.teamMemberStates.value = []
    idle.currentEncounter.value = { players, enemy, round: 0, inProgress: true, combatStats: {}, combatLog: [] }
    await idle.executeRound({}, { animate: false })
    const log = idle.currentEncounter.value.combatLog
    expect(log.filter(line => line.includes('双芯铜匣·灼烧'))).toHaveLength(1)
    expect(log.some(line => line.includes('落枢·协击'))).toBe(false)
    enemy.currentHealth = 2
    const result = await idle.executeRound({}, { animate: false })
    expect(result).toMatchObject({ finished: true, victory: true, lastPlayerAttacker: { memberId: fire.id } })
  })
})
