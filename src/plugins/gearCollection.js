import { heroGear } from './heroGear.js'
import { getEffectiveHeroEquipment, setBonuses } from './buildSystem.js'

export const seekLimit = 5
export const gearSlotNames = { head:'头部', shoulder:'肩甲', hands:'手套', legs:'腿部', feet:'鞋履', body:'衣服', wrist:'护腕', belt:'腰带', necklace:'项链', ring1:'戒一', ring2:'戒二', artifact:'法宝' }

export function collectionEntry(set, saved) {
  const seen = set.pieces.filter(slot => saved?.seen?.includes?.(slot))
  return {
    seen, legendary: !!saved?.legendary, enabled: saved?.enabled !== false,
    target: set.pieces.includes(saved?.target) && !seen.includes(saved.target) ? saved.target : '',
    repeats: Math.min(seekLimit - 1, Math.max(0, Math.floor(Number(saved?.repeats) || 0)))
  }
}

export function migrateGearBook(store, saved) {
  const book = Object.fromEntries(heroGear.map(set => [set.hero, collectionEntry(set, saved?.[set.hero])]))
  for (const owner of [store, ...store.sectMembers || []]) {
    for (const item of Object.values(owner?.equippedArtifacts || {})) registerGear(book, item)
  }
  for (const item of store.items || []) registerGear(book, item)
  return book
}

// Only the guaranteed echo roll can spend progress. Pick the slot before affixes are rolled.
export function seekSlot(entry, set, slot, random = Math.random) {
  if (!entry?.enabled || !entry.seen.includes(slot)) return slot
  const missing = set.pieces.filter(s => !entry.seen.includes(s))
  if (!missing.length || ++entry.repeats < seekLimit) return slot
  entry.repeats = 0
  return missing.includes(entry.target) ? entry.target : missing[Math.floor(random() * missing.length)]
}

export function registerGear(book, item) {
  if (!item?.setId && !item?.legendaryEffect) return
  const set = heroGear.find(s => s.id === item.setId || s.legendary.id === item.legendaryEffect)
  if (!set) return
  const entry = book[set.hero] ||= collectionEntry(set)
  if (item.legendaryEffect === set.legendary.id) {
    if (entry.legendary) return
    entry.legendary = true
  } else {
    const slot = item.slot || item.type
    if (!set.pieces.includes(slot) || entry.seen.includes(slot)) return
    entry.seen.push(slot)
    if (slot === entry.target) entry.target = ''
    if (entry.seen.length === set.pieces.length) entry.repeats = 0
  }
  item.firstGear = true
}

export function presetGearIds(members) {
  const ids = new Set()
  for (const member of members || []) for (const preset of Object.values(member?.presets || {})) {
    for (const id of Object.values(preset?.gear || {})) if (id != null) ids.add(id)
  }
  return ids
}

export function harvestGearHint(members, item) {
  const set = setBonuses.find(s => s.id === item?.setId)
  if (!set) return ''
  for (const m of members || []) {
    if (!m?.heroProgression || (set.hero && set.hero !== m.templateId)) continue
    const active = gear => getEffectiveHeroEquipment(gear, m.heroProgression.level)?.setId === set.id
    const worn = m.equippedArtifacts || {}
    if (!active(item) || active(worn[item.slot])) continue
    const count = Object.values(worn).filter(active).length + 1
    if (set[`bonus${count}`]) return `${m.name}可凑${count}件`
  }
  return ''
}
