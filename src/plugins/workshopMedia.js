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
export function equipmentIcon(item, fallback = '') {
  if (!item) return fallback
  const slot = item.slot || item.type
  return mediaUrl(`legend/${item.legendaryEffect}`, mediaUrl(`gear/${slot}`, fallback))
}
export const preludeUrl = hero => mediaUrl(`prelude/${hero}`, `${import.meta.env.BASE_URL}fx/preludes/${hero}.mp4?v=2`)
