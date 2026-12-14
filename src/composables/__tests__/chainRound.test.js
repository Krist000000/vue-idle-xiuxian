// 连招首回合注入的真实回归：走完整 executeRound，验证木桩强敌首回合是否真的按连招出招。
import { describe, it, expect, vi, beforeEach } from 'vitest'

const playerStore = { skillChains: {}, getSkillChain: () => [], trackSeason: () => {}, getCharacterBuildStrength: () => 0 }
vi.mock('../../stores/player.js', () => ({ usePlayerStore: () => playerStore }))

import { CombatEntity } from '../../plugins/combat.js'
import { createHeroRoster, syncHeroSkills } from '../../plugins/heroProgression.js'
import { useIdleSystem } from '../useIdleSystem.js'

const idle = useIdleSystem()
const zone = { id: 'dummy', difficulty: 1, enemyScale: 1, minLevel: 1, heroRules: true, recommendedStats: { health: 1, attack: 1, defense: 1 } }

function makeShen() {
  const roster = createHeroRoster()
  const shen = roster.find(h => h.templateId === 'shen-zhaoxue')
  shen.heroProgression.unlockedRealm = 6
  shen.heroProgression.level = 300
  syncHeroSkills(shen, -1)
  shen.equippedSkills = shen.skills.slice(0, 5).map(s => s.id)
  return shen
}
function heroPlayer(member) {
  const p = new CombatEntity(member.name, 300, { health: 100000, maxHealth: 100000, damage: 1000, defense: 200, speed: 20 }, '剑修')
  p.memberId = 'm1'
  p.heroCombat = {
    id: member.templateId, branch: 'left', gear: {}, sigils: [], supports: {}, insights: {},
    talent: null, talent2: null, finisher: null, actives: (member.equippedSkills || []).map(id => member.skills.find(s => s.id === id)).filter(Boolean), intent: null, passives: [],
  }
  return p
}
function emptyStats() {
  return { playerDamage: 0, playerTookDamage: 0, enemyDamage: 0, shieldAbsorbed: 0, critCount: 0, comboCount: 0, vampireCount: 0, stunCount: 0, counterCount: 0, dodgeCount: 0, rounds: 0, roundDetails: [], playerFinalHP: 0, enemyFinalHP: 0 }
}

describe('连招：木桩强敌首回合注入', () => {
  beforeEach(() => { idle.teamMemberStates.value = []; idle.characterBossIntro.value = { show: false } })

  it('按连招优先序出招，而不是普攻', async () => {
    const shen = makeShen()
    const player = heroPlayer(shen)
    const first = player.heroCombat.actives[0]
    playerStore.skillChains = { m1: [first.id] }

    const enemy = new CombatEntity('大木桩', 1, { health: 9e9, maxHealth: 9e9, damage: 0, defense: 0, speed: 0 }, '演武场')
    enemy.memberId = 'e1'
    enemy.tier = 'elite'
    enemy.addBuff({ type: 'stun', value: 0, duration: 9999, source: 'x' })

    const enc = {
      inProgress: true, round: 0, players: [player], enemies: [enemy], enemy: enemy,
      enemyData: { mainEnemy: enemy, enemies: [enemy], hasBoss: false, isElite: true },
      combatStats: { m1: emptyStats() }, combatLog: [], forcedActions: {}, isDummyPractice: true,
    }
    await idle.executeRound(zone, { animate: false, encounter: enc })

    const log = enc.combatLog.join('\n')
    expect(log).toContain('连招发动')
    expect(log).toContain('施展')
  })

  it('连招以需剑痕的技能起手，木桩首回合仍能出招（不再只剩普攻）', async () => {
    const shen = makeShen()
    const player = heroPlayer(shen)
    // 强制连招首式为高前置技能（回锋需 2 痕、天隙斩需 2 痕）
    const gated = player.heroCombat.actives.find(s => ['swordSpend', 'swordCap'].includes(s.effect?.mode) || s.name === '回锋')
      || player.heroCombat.actives[0]
    playerStore.skillChains = { m1: [gated.id] }

    const enemy = new CombatEntity('大木桩', 1, { health: 9e9, maxHealth: 9e9, damage: 0, defense: 0, speed: 0 }, '演武场')
    enemy.memberId = 'e1'
    enemy.tier = 'elite'
    enemy.addBuff({ type: 'stun', value: 0, duration: 9999, source: 'x' })

    const enc = {
      inProgress: true, round: 0, players: [player], enemies: [enemy], enemy: enemy,
      enemyData: { mainEnemy: enemy, enemies: [enemy], hasBoss: false, isElite: true },
      combatStats: { m1: emptyStats() }, combatLog: [], forcedActions: {}, isDummyPractice: true,
    }
    await idle.executeRound(zone, { animate: false, encounter: enc })

    const log = enc.combatLog.join('\n')
    expect(log).toContain('连招发动')
    expect(log).toContain(`施展「${gated.name}」`)
  })

  it('七星阵首回合禁技不影响演武连招', async () => {
    const shen = makeShen()
    const player = heroPlayer(shen)
    player.qixingFirstRound = true
    const first = player.heroCombat.actives[0]
    playerStore.skillChains = { m1: [first.id] }

    const enemy = new CombatEntity('大木桩', 1, { health: 9e9, maxHealth: 9e9, damage: 0, defense: 0, speed: 0 }, '演武场')
    enemy.memberId = 'e1'
    enemy.tier = 'elite'
    enemy.addBuff({ type: 'stun', value: 0, duration: 9999, source: 'x' })

    const enc = {
      inProgress: true, round: 0, players: [player], enemies: [enemy], enemy: enemy,
      enemyData: { mainEnemy: enemy, enemies: [enemy], hasBoss: false, isElite: true },
      combatStats: { m1: emptyStats() }, combatLog: [], forcedActions: {}, isDummyPractice: true,
    }
    await idle.executeRound(zone, { animate: false, encounter: enc })

    const log = enc.combatLog.join('\n')
    expect(log).toContain('连招发动')
    expect(log).toContain('施展')
  })
})