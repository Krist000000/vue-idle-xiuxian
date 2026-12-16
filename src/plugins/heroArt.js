import { HEROES } from './heroProgression.js'
import { portraitUrl } from './workshopMedia.js'

const heroIds = new Set(HEROES.map(hero => hero.id))
const lastDeliveredSkin = 2

export function isHero(member) {
  return heroIds.has(member?.templateId || member?.id)
}

// 套装贴图按角色性别选版：女式为默认图位，男式走 @m 图位。
export function getMemberGender(member) {
  const hero = HEROES.find(item => item.id === (member?.templateId || member?.id))
  return (hero?.gender || member?.gender) === 'male' ? 'm' : 'f'
}

export function getHeroSkinCount(member) {
  return isHero(member) ? lastDeliveredSkin : 0
}

export function getHeroSkinLimit(member) {
  const { unlockedRealm = 0, highestSkinRealm = 0 } = member?.heroProgression || {}
  return Math.min(getHeroSkinCount(member), Math.max(0, unlockedRealm, highestSkinRealm))
}

export function getHeroDisplaySkin(member) {
  const selected = Number.isInteger(member?.heroSkin) ? member.heroSkin : member?.heroProgression?.unlockedRealm ?? 0
  return Math.max(0, Math.min(getHeroSkinLimit(member), selected))
}

export function getHeroArt(member, variant = 'portrait', skin = getHeroDisplaySkin(member)) {
  if (!isHero(member) || !Number.isInteger(skin) || skin < 0 || skin > lastDeliveredSkin) return null
  return portraitUrl(member.templateId || member.id,skin+1,variant)
}
