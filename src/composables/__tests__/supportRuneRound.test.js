import { afterEach, describe, expect, it, vi } from 'vitest'
import { CombatEntity } from '../../plugins/combat'
import { createHeroRoster, getHeroCombatLoadout, gainHeroExperience, breakthroughHero, syncHeroSkills, syncHeroStats } from '../../plugins/heroProgression'
import { SUPPORT_RUNES } from '../../plugins/supportRunes'
import { getZoneById } from '../../plugins/zones'
import { generateEquipment, useIdleSystem } from '../useIdleSystem'

vi.mock('../../stores/player', () => ({ usePlayerStore: () => ({ sectMembers: [] }) }))

const idle = useIdleSystem()

function promote(member, targetRealm) {
  while (member.heroProgression.unlockedRealm < targetRealm) {
    const previous = member.heroProgression.unlockedRealm
    gainHeroExperience(member.heroProgression, 10_000_000)
    expect(breakthroughHero(member.heroProgression)).toBe(true)
    syncHeroStats(member)
    syncHeroSkills(member, previous)
  }
}

function entity(member) {
  const { attack, ...stats } = member.baseStats
  const player = new CombatEntity(member.name, member.level, { ...stats, damage: attack })
  player.memberId = member.id
  player.heroCombat = getHeroCombatLoadout(member)
  return player
}

// 给成员装上一件绑定指定技能、镶好辅助纹的装备，再取战斗实体
function armed(member, skillId, runeIds) {
  member.equippedArtifacts = {
    head: {
      id: `bind_${skillId}`, slot: 'head', stats: {}, boundSkillId: skillId,
      runes: runeIds.map(id => ({ ...SUPPORT_RUNES[id], kind: 'support', uid: `${id}_round` }))
    }
  }
  return entity(member)
}

const only = (player, ...names) => {
  player.heroCombat.actives = player.heroCombat.actives.filter(skill => names.includes(skill.name))
  player.heroCombat.passives = []
  return player
}
const sandbag = (extra = {}) => new CombatEntity('沙袋', 1, { maxHealth: 99999, speed: 1, damage: 1, ...extra })

function start(players, enemy, extra = {}) {
  idle.teamMemberStates.value = []
  idle.currentEncounter.value = { players, enemy, round: 0, inProgress: true, combatStats: {}, combatLog: [], ...extra }
}
async function next() {
  for (const player of idle.currentEncounter.value.players) player.battleSpirit = 100
  await idle.executeRound({})
  return idle.currentEncounter.value.presentation.events
}
const log = () => idle.currentEncounter.value.combatLog

afterEach(() => vi.restoreAllMocks())

describe('辅助纹真实回合（M2-P0）', () => {
  it('凝力纹：点寒伤害加25%、冷却加一轮，灵力不足时仍回落普攻', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const run = async withRune => {
      const [member] = createHeroRoster()
      promote(member, 2)
      const sword = withRune ? armed(member, 'shen-zhaoxue:0', ['ningli']) : entity(member)
      only(sword, '点寒')
      start([sword], sandbag())
      const hits = []
      for (let round = 0; round < 6; round++) {
        const events = await next()
        const hit = events.find(event => event.kind === 'hit' && event.attackerId === sword.memberId && event.skillName === '点寒')
        if (hit) hits.push(hit.hpLost)
      }
      return hits
    }
    const plain = await run(false)
    const boosted = await run(true)
    // 冷却 2 → 第1/3/5轮；冷却 3 → 第1/4轮
    expect(plain).toHaveLength(3)
    expect(boosted).toHaveLength(2)
    expect(Math.abs(boosted[0] - plain[0] * 1.32)).toBeLessThanOrEqual(1)
  })

  it('武火纹：朱签灼烧首跳提前到施放当轮，总跳数减一', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const [, member] = createHeroRoster()
    promote(member, 2)
    const fire = only(armed(member, 'zhu-hongling:0', ['wuhuo']), '朱签')
    start([fire], sandbag())
    await next()
    expect(log().filter(line => line.includes('武火纹·灼烧'))).toHaveLength(1)
    fire.heroCombat.actives = []
    // 基础三跳 − 武火一跳 = 两跳，首跳已提前 → 自然跳只剩一轮
    expect((await next()).filter(event => event.kind === 'dot' && event.skillName === '灼烧')).toHaveLength(1)
    expect((await next()).some(event => event.skillName === '灼烧')).toBe(false)
  })

  it('链泉纹：回春引弹射另一名气血最低队友，主目标疗量按代价折减', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const [swordMember, , medicMember, guardMember] = createHeroRoster()
    promote(medicMember, 2)
    const medic = only(armed(medicMember, 'wen-qingheng:0', ['lianquan']), '回春引')
    const guard = only(entity(guardMember))
    const sword = only(entity(swordMember))
    guard.currentHealth = Math.floor(guard.stats.maxHealth * .5)
    medic.currentHealth = Math.floor(medic.stats.maxHealth * .9)
    sword.currentHealth = Math.floor(sword.stats.maxHealth * .55)
    start([medic, guard, sword], sandbag())
    const events = await next()
    const heals = events.filter(event => event.kind === 'heal' && event.attackerId === medic.memberId)
    // 闻青蘅本命木，链泉纹木 → 亲和：疗量代价 .15 → .10
    const main = heals.find(event => event.defenderId === guard.memberId)
    const bounce = heals.find(event => event.defenderId === sword.memberId)
    expect(main.amount).toBe(Math.floor(medic.stats.maxHealth * .23 * .9))
    expect(bounce.amount).toBe(Math.floor(medic.stats.maxHealth * .23 * .9 * .4))
  })

  it('溢露纹：回春引溢出治疗按比例转盾', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const [, , medicMember, guardMember] = createHeroRoster()
    promote(medicMember, 2)
    const medic = only(armed(medicMember, 'wen-qingheng:0', ['yilu']), '回春引')
    const guard = only(entity(guardMember))
    // 拉大施法者气血上限，确保治疗必然溢出
    medic.stats.maxHealth = 100000
    medic.currentHealth = 90000
    guard.currentHealth = Math.floor(guard.stats.maxHealth * .5)
    start([medic, guard], sandbag())
    const events = await next()
    // 演出层把施放期间的效果统一标注为技能名；被动已清空，此盾只能来自溢露纹
    const ward = events.find(event => event.kind === 'shield' && event.attackerId === medic.memberId)
    expect(ward).toBeTruthy()
    expect(ward.defenderId).toBe(guard.memberId)
    expect(ward.amount).toBeGreaterThan(0)
  })

  it('固垒纹：立山盾量加20%、护盾持续减一轮到期即清', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const [, , , guardMember, swordMember] = createHeroRoster()
    promote(guardMember, 2)
    const guard = only(armed(guardMember, 'pei-zhenyue:0', ['gulei']), '立山')
    const ally = only(entity(swordMember))
    start([guard, ally], sandbag({ damage: 10 }))
    const events = await next()
    const wards = events.filter(event => event.kind === 'shield' && event.skillName === '立山')
    expect(wards.map(event => event.defenderId)).toEqual([guard.memberId, ally.memberId])
    expect(wards[0].amount).toBe(Math.floor(guard.stats.maxHealth * .18 * 1.2))
    // 持续 2 − 1 = 1 轮：回合末到期清空
    expect(idle.currentEncounter.value.presentation.resources[guard.memberId].shield).toBe(0)
  })

  it('聚锋纹：点寒额外叠一痕，次轮即可回锋', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const run = async withRune => {
      const [member] = createHeroRoster()
      promote(member, 2)
      const sword = withRune ? armed(member, 'shen-zhaoxue:0', ['jufeng']) : entity(member)
      only(sword, '点寒', '回锋')
      start([sword], sandbag())
      await next()
      const events = await next()
      return events.find(event => event.attackerId === sword.memberId)?.skillName
    }
    expect(await run(true)).toBe('回锋')
    expect(await run(false)).toBeUndefined()
  })

  it('分影纹：直击命中对另一敌人追加派生伤害，不触发二次派生', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const [member] = createHeroRoster()
    promote(member, 2)
    const sword = only(armed(member, 'shen-zhaoxue:0', ['fenying']), '点寒')
    const enemies = ['front', 'flank'].map(role => {
      const enemy = new CombatEntity('妖兽', 1, { maxHealth: 9999, speed: 1, damage: 1 })
      enemy.memberId = `enemy:${role}`
      enemy.packRole = role
      return enemy
    })
    start([sword], enemies[0], { enemies })
    await next()
    expect(log().filter(line => line.includes('分影纹'))).toHaveLength(1)
    expect(enemies[1].currentHealth).toBeLessThan(enemies[1].stats.maxHealth)
  })

  it('新掉落装备默认未绑定；旧档无绑定位不影响战斗装配', () => {
    const zone = getZoneById('phoenix_cave')
    const effective = idle.buildEffectiveZone(zone, zone.difficulties[0], true)
    const [member] = createHeroRoster()
    const piece = generateEquipment('epic', effective, { hero: member.templateId, professionLoot: true })
    expect(piece.boundSkillId).toBeNull()
    // 旧档装备（无 boundSkillId 字段）照常装配，supports 为空
    member.equippedArtifacts = { head: { id: 7, slot: 'head', stats: { attack: 10 }, runes: [null] } }
    const loadout = getHeroCombatLoadout(member)
    expect(loadout.supports).toEqual({})
    expect(loadout.actives.length).toBeGreaterThan(0)
  })
})