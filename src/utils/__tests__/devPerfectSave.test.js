// 完美存档注入器测试：构造 → 落盘 → 读档回环，验证五角色满级与毕业配置在 migrate 后仍然成立
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

// GameDB 内存替身：jsdom 无 IndexedDB，用 Map 模拟主档/槽位读写
const mem = vi.hoisted(() => new Map())
vi.mock('../../stores/db', () => ({
  GameDB: {
    getData: async key => (mem.has(key) ? mem.get(key) : null),
    setData: async (key, value) => { mem.set(key, value) },
    batchSet: async items => { items.forEach(([k, v]) => mem.set(k, v)) }
  }
}))

import { usePlayerStore } from '../../stores/player'
import { injectPerfectSave } from '../devPerfectSave'
import { HEROES, HERO_REALMS, getHeroLevelExperience } from '../../plugins/heroProgression'
import { heroGear } from '../../plugins/heroGear'
import { getRealmLength } from '../../plugins/realm'
import { validateData } from '../../plugins/crypto'

const ALL_SLOTS = ['head', 'body', 'legs', 'feet', 'shoulder', 'hands', 'wrist', 'necklace', 'ring1', 'ring2', 'belt', 'artifact']

describe('injectPerfectSave 五角色满级完美存档', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    mem.clear()
  })

  it('注入后五主角全部 60 级金仙，账号满境界，资源到位', async () => {
    const store = usePlayerStore()
    const res = await injectPerfectSave({ slot: 4 })
    expect(res.success).toBe(true)
    expect(store.sectMembers).toHaveLength(5)
    expect(store.sectMembers.map(m => m.templateId)).toEqual(HEROES.map(h => h.id))
    for (const m of store.sectMembers) {
      expect(m.heroProgression.level).toBe(60)
      expect(m.heroProgression.unlockedRealm).toBe(HERO_REALMS.length - 1)
      expect(m.heroProgression.experience).toBe(getHeroLevelExperience(60))
      expect(m.heroProgression.talent).toBeTruthy()
      expect(m.heroProgression.talent2).toBe('heng')
      expect(Object.keys(m.heroProgression.insights)).toHaveLength(5)
      expect(m.heroProgression.sigils).toHaveLength(2)
      expect(m.level).toBe(60)
      expect(m.baseStats.attack).toBeGreaterThan(1000)
      expect(m.equippedSkills).toHaveLength(5)
      expect(m.equippedPassives).toHaveLength(4)
    }
    expect(store.level).toBe(getRealmLength())
    expect(store.realm).toBe('大罗九重')
    expect(store.spiritStones).toBeGreaterThanOrEqual(99999999)
    expect(store.teamMembers).toHaveLength(3)
    expect(store.comboState.unlocked.length).toBeGreaterThanOrEqual(10)
  })

  it('每个角色 12 部位毕业神品：+12、T1 词条、3 灵纹、本命 4 件套 + 法宝、满培养神品宠', async () => {
    const store = usePlayerStore()
    await injectPerfectSave({ slot: 4 })
    for (const m of store.sectMembers) {
      const set = heroGear.find(s => s.hero === m.templateId)
      for (const slot of ALL_SLOTS) {
        const eq = m.equippedArtifacts[slot]
        expect(eq, `${m.name} ${slot}`).toBeTruthy()
        expect(eq.rarity).toBe('mythic')
        expect(eq.enhanceLevel).toBe(12)
        expect(eq.ilvl).toBe(11)
        expect(eq.requiredLevel).toBeLessThanOrEqual(60)
        expect(eq.affixes.length).toBeGreaterThan(0)
        expect(eq.affixes.every(a => a.qualityTier === 1)).toBe(true)
        expect(eq.runes).toHaveLength(3)
        expect(eq.runes.every(Boolean)).toBe(true)
      }
      for (const slot of set.pieces) {
        expect(m.equippedArtifacts[slot].setId).toBe(set.id)
      }
      expect(m.equippedArtifacts[set.legendary.slot].legendaryEffect).toBe(set.legendary.id)
      const pet = m.equippedPet
      expect(pet.type).toBe('pet')
      expect(pet.rarity).toBe('divine')
      expect(pet.level).toBe(80)
      expect(pet.star).toBe(5)
      expect(pet.combatAttributes.attack).toBeGreaterThan(1000000)
    }
    expect(store.activePet?.rarity).toBe('divine')
  })

  it('落盘到槽位 4 后可完整读回，migrate 不破坏满级与毕业装备', async () => {
    const store = usePlayerStore()
    await injectPerfectSave({ slot: 4 })
    expect(mem.has('playerData')).toBe(true)
    expect(mem.has('saveSlot_4')).toBe(true)
    expect(store.currentSlot).toBe(4)

    // 模拟另一会话：清空 store 后从槽位读档
    await store.loadFromSlot(4)
    expect(store.name).toBe('完美测试档')
    expect(store.level).toBe(getRealmLength())
    expect(store.sectMembers).toHaveLength(5)
    for (const m of store.sectMembers) {
      expect(m.heroProgression.level).toBe(60)
      expect(m.heroProgression.unlockedRealm).toBe(9)
      expect(m.equippedArtifacts.head?.rarity).toBe('mythic')
      expect(m.equippedPet?.level).toBe(80)
    }
    // 读档后战力可正常计算（队伍详情/综合 Build 不抛错）
    const team = store.getTeamMembersDetail()
    expect(team).toHaveLength(3)
    expect(store.getTeamTotalBuild()).toBeGreaterThan(0)
  })

  it('slot: null 只写主档不占槽位，且存档通过 validateData', async () => {
    const store = usePlayerStore()
    const res = await injectPerfectSave({ slot: null })
    expect(res.slot).toBeNull()
    expect(mem.has('playerData')).toBe(true)
    expect(mem.has('saveSlot_4')).toBe(false)
    const { decryptData } = await import('../../plugins/crypto')
    const data = decryptData(mem.get('playerData'))
    expect(validateData(data)).toBe(true)
    expect(data.sectMembers).toHaveLength(5)
  })
})