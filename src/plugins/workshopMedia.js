import project from '../data/balance.json'

// Only compiled assets enter the player. Originals and recipes stay in the local workshop.
let bindings = project.$media || {}
if (import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(location.search).has('studioPreview')) {
  try {
    const preview = JSON.parse(sessionStorage.getItem('studio:preview'))
    if (preview) bindings = preview.$media || {}
  } catch { /* use saved project */ }
}

export const mediaFile = file => `${import.meta.env.BASE_URL}workshop/${file}`
export const mediaBinding = slot => bindings[slot]
export const mediaUrl = (slot, fallback = '') => bindings[slot] ? mediaFile(bindings[slot].file) : fallback
export const heroSlot = (hero, skin, kind) => `hero/${hero}/${skin}/${kind}`
export function portraitUrl(hero, skin, kind) {
  if (kind==='avatar' && !bindings[heroSlot(hero,skin,kind)]) kind='card'
  const slot = heroSlot(hero, skin, kind)
  // A shared image may have different idle clips in different costumes.
  return bindings[slot] ? `${mediaUrl(slot)}?heroArt=${hero}/${skin}-${kind}` : `${import.meta.env.BASE_URL}heroes/s1/${hero}/${skin}-${kind}.webp`
}
// 装备图标分男女两版：无后缀为女式，@m 为男式；未出男式图的槽位回退到女式。
export const setIconSlot = (setId, slot, gender = 'f') => `gear-set/${setId}/${slot}${gender === 'm' ? '@m' : ''}`
export const gearSlot = (slot, gender = 'f') => `gear/${slot}${gender === 'm' ? '@m' : ''}`
export const legendSlot = (id, gender = 'f') => `legend/${id}${gender === 'm' ? '@m' : ''}`
export function equipmentArtSources(item, slot = item?.slot || item?.type, gender = 'f') {
  if (!item) return []
  const male = gender === 'm'
  const pick = (m, f) => (male && mediaUrl(m)) || mediaUrl(f)
  return [...new Set([
    item.legendaryEffect && pick(legendSlot(item.legendaryEffect, 'm'), legendSlot(item.legendaryEffect)),
    item.setId && pick(setIconSlot(item.setId, slot, 'm'), setIconSlot(item.setId, slot)),
    slot && pick(gearSlot(slot, 'm'), gearSlot(slot))
  ].filter(Boolean))]
}
export function equipmentIcon(item, fallback = '', gender = 'f') {
  return equipmentArtSources(item, undefined, gender)[0] || fallback
}
export const preludeUrl = hero => mediaUrl(`prelude/${hero}`, `${import.meta.env.BASE_URL}fx/preludes/${hero}.mp4?v=2`)
