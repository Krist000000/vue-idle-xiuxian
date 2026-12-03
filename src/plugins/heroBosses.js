import { HEROES } from './heroProgression.js'

export const heroBosses = HEROES.map((hero, index) => ({
  ...hero, star: 5, challengeZoneIndex: index + 2,
  ticket: {
    id: `ticket_echo_${hero.id}`,
    name: `${hero.name}·道影挑战券`,
    description: `用于挑战${hero.name}的道影，胜利掉落对应职业装备。`
  }
}))

export function getHeroBoss(id) {
  return heroBosses.find(hero => hero.id === id)
}
