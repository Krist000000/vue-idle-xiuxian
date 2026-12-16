import { CombatEntity, CombatManager, CombatState } from './combat.js'
import { battleImpact, recordBattleEvent, makeBattleBeats } from './battlePresentation.js'
import { planCasts } from './skillCasts.js'
import { snapshotBattleResources } from './battleResources.js'
import { getHeroArt } from './heroArt.js'
import { createHeroCombat } from './heroCombat.js'
import { createHeroRoster, getHeroCombatLoadout } from './heroProgression.js'

// Always use a level-one practice copy, regardless of the player's equipment or progress.
export function createSwordPractice() {
  const member = createHeroRoster()[0]
  const shen = new CombatEntity(member.name, member.level, {
    ...member.baseStats, damage: member.baseStats.attack, dodgeResist: 1
  }, '元婴')
  shen.heroCombat = getHeroCombatLoadout(member)
  shen.memberId = member.id
  shen.role = member.role
  shen.portrait = getHeroArt(member, 'card')
  shen.arenaSprite = getHeroArt(member, 'arena')

  const wolf = new CombatEntity('野狼', 1, {
    health: 4000, damage: 5, defense: 10, speed: 1, dodgeResist: 1, critResist: 1
  })
  wolf.tier = 'normal'
  wolf.arena = `${import.meta.env.BASE_URL}battle/cutouts/monsters/zone_forest_wolf_portrait.webp`
  const players = [shen]
  const enemies = [wolf]
  const combat = new CombatManager(shen, wolf)
  const hero = createHeroCombat(players, enemies)
  const encounter = {
    players, enemies, enemy: wolf, zoneName: '宗门试剑', round: 0, inProgress: true, combatLog: []
  }
  const snapshotHp = () => ({ [shen.memberId]: shen.currentHealth, enemy: wolf.currentHealth })
  combat.start()

  function step() {
    if (!encounter.inProgress) return encounter
    const startHp = snapshotHp()
    const actors = [...players, ...enemies]
    const startResources = snapshotBattleResources(actors)
    const events = []
    const impact = hit => recordBattleEvent(events, actors, battleImpact(hit))
    hero.reportTo({ impact })
    hero.beginRound()
    const turn = combat.executeTurn(players, enemies, players, hero, impact)
    encounter.round = turn.round
    encounter.inProgress = turn.state === CombatState.IN_PROGRESS
    encounter.combatLog = turn.results.filter(hit => hit.skillName).map(hit =>
      `${hit.attacker}施展「${hit.skillName}」，造成 ${Math.round(hit.hpLost)} 点伤害。`)
    encounter.presentation = {
      round: turn.round, startHp, hp: snapshotHp(), events,
      casts: planCasts(makeBattleBeats(events),players),
      startResources, resources: snapshotBattleResources(actors),
      finished: !encounter.inProgress, createdAt: performance.now()
    }
    return encounter
  }

  return { encounter, step }
}
