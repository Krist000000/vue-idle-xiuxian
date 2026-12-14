import { beforeEach, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePlayerStore } from '../player'
import { createHeroRoster } from '../../plugins/heroProgression'

let store, hero, other
const head = (id, attack) => ({ id, type:'equipment', slot:'head', stats:{attack} })
beforeEach(() => {
  setActivePinia(createPinia())
  store = usePlayerStore()
  store.queueSave = () => {}
  store.sectMembers = createHeroRoster()
  ;[hero, other] = store.sectMembers
})

it('旧格式与新装备一起按实际提升选择，换下的物品只归还一次', () => {
  hero.equippedArtifacts.head = head('old', 3)
  store.items = [{id:'legacy',type:'head',stats:{attack:30},equipped:true},head('weak',1),{...head('high',50),requiredLevel:55}]
  expect(store.autoEquipCharacter(hero.id).success).toBe(true)
  expect(hero.equippedArtifacts.head.id).toBe('legacy')
  expect(store.autoEquipCharacter(hero.id).success).toBe(false)
  expect(store.items.map(i=>i.id).sort()).toEqual(['high','old','weak'])
})

it('锁定、占用、过期选择和错部位均不破坏装备归属', () => {
  other.equippedArtifacts.head = head('taken', 200)
  hero.equippedArtifacts.head = {...head('keep', 5),locked:true}
  store.items = [head('taken',200),head('free',30)]
  expect(store.characterGearOptions(hero.id,'head').map(x=>x.item.id)).toEqual(['free'])
  store.autoEquipCharacter(hero.id)
  expect(hero.equippedArtifacts.head.id).toBe('keep')
  const free = store.items[1]
  expect(store.equipCharacterArtifact(hero.id,free,'feet').success).toBe(false)
  expect(store.equipCharacterArtifact(hero.id,free,'head').success).toBe(true)
  expect(store.equipCharacterArtifact(other.id,free,'head').success).toBe(false)
  expect(other.equippedArtifacts.head.id).toBe('taken')
})

it('账号一键装备不会把强装换弱，也不会穿上超过境界的装备', () => {
  store.level = 1
  store.equippedArtifacts.head = head('keep',10)
  store.items = [head('weak',1),{...head('high',100),requiredRealm:10}]
  expect(store.autoEquipBest().success).toBe(false)
  expect(store.equippedArtifacts.head.id).toBe('keep')
})
