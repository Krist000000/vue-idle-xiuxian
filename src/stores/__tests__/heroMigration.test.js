import { beforeEach, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePlayerStore } from '../player'

beforeEach(() => setActivePinia(createPinia()))

it('启用五主角只返还一次旧装备，保留强化、两只同底材灵宠和已到账券材', () => {
  const store = usePlayerStore()
  store.queueSave = () => {}
  const gear = { id: 21, type: 'equipment', slot: 'head', enhanceLevel: 12, stats: { health: 100 } }
  const firstPet = { id: 'fox', uid: 'fox-1', type: 'pet' }
  const secondPet = { id: 'fox', uid: 'fox-2', type: 'pet' }
  const ticket = { id: 'ticket_character_char_001', kind: 'boss_ticket' }
  const pill = { id: 'inner_pill_char_001', kind: 'special' }
  store.sectMembers = [{ id: 'old', equippedArtifacts: { head: gear }, equippedPet: secondPet }]
  store.teamMembers = ['old']
  store.items = [gear, firstPet]
  store.materials = [ticket, pill]
  store.spiritStones = 800
  expect(store.upgradeHeroRoster().success).toBe(true)
  expect(store.upgradeHeroRoster().success).toBe(false)
  expect(store.sectMembers).toHaveLength(5)
  expect(store.teamMembers).toHaveLength(3)
  expect(store.items).toEqual([gear, firstPet, secondPet])
  expect(store.materials).toEqual([ticket, pill])
  expect(store.spiritStones).toBe(800)
  expect(store.legacySectArchive.members[0].equippedArtifacts.head.enhanceLevel).toBe(12)
  expect(store.getCharacterTicketCatalog()).toHaveLength(5)
})
