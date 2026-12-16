import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePlayerStore } from '../player'
import { createHeroRoster } from '../../plugins/heroProgression'
import { heroGear } from '../../plugins/heroGear'
import { migrateGearBook, registerGear, seekSlot, harvestGearHint } from '../../plugins/gearCollection'
import { gearSnapshot } from '../../plugins/gearPlan'
import { generateEquipment, runGearTrial, useIdleSystem } from '../../composables/useIdleSystem'
import { advanceEnhancement, enhanceEquipment, getEnhanceStoneCost, getEnhanceBossMaterialCost } from '../../plugins/equipment'

let store, hero
const set=heroGear[0]
const piece=(slot,id=slot,attack=12)=>({type:'equipment',slot,id,setId:set.id,stats:{attack},rarity:'epic'})
beforeEach(()=>{
  setActivePinia(createPinia())
  store=usePlayerStore()
  store.queueSave=vi.fn()
  store.sectMembers=createHeroRoster()
  hero=store.sectMembers[0]
})
afterEach(()=>vi.restoreAllMocks())

it('迁移现有部位，暂停不累计，第五次重复按目标补缺，首集齐后停止',()=>{
  hero.equippedArtifacts.head=piece('head')
  store.items=[piece('hands')]
  const book=migrateGearBook(store)
  const entry=book[set.hero]
  expect(entry.seen.sort()).toEqual(['hands','head'])
  entry.enabled=false
  seekSlot(entry,set,'head')
  expect(entry.repeats).toBe(0)
  entry.enabled=true
  entry.target='legs'
  for(let i=0;i<4;i++) expect(seekSlot(entry,set,'hands')).toBe('hands')
  registerGear(book,{legendaryEffect:set.legendary.id})
  expect(entry.repeats).toBe(4)
  expect(seekSlot(entry,set,'head')).toBe('legs')
  registerGear(book,piece('legs'))
  registerGear(book,piece('shoulder'))
  expect(seekSlot(entry,set,'head')).toBe('head')
  expect(entry.repeats).toBe(0)
})

it('道影生成的补缺部位决定词缀和标识，不影响原始品质',()=>{
  vi.spyOn(Math,'random').mockReturnValue(.01)
  const seek={enabled:true,seen:['head'],target:'hands',repeats:4}
  const item=generateEquipment('epic',{id:'forest_edge',difficulty:1,recommendedStats:{attack:50,health:110}},
    {hero:set.hero,guaranteedProfession:true,professionLoot:true,seek})
  expect(item).toMatchObject({slot:'hands',soughtGear:true,rarity:'epic',setId:set.id})
  hero.equippedArtifacts.head=piece('head')
  expect(harvestGearHint([hero],item)).toContain('2件')
})

it('保套拦截拆套，主动放开后可换，快照冲突不会局部生效',()=>{
  hero.equippedArtifacts.head=piece('head')
  hero.equippedArtifacts.hands=piece('hands')
  const snapshot=gearSnapshot(hero)
  store.items=[{...piece('head','raw',900),setId:null}]
  expect(store.previewCharacterGear(hero.id)).toEqual({})
  expect(store.autoEquipCharacter(hero.id,false).success).toBe(true)
  expect(store.applyGearSnapshot(hero.id,{...snapshot,body:'lost'}).success).toBe(false)
  expect(hero.equippedArtifacts.head.id).toBe('raw')
  expect(store.applyGearSnapshot(hero.id,snapshot).success).toBe(true)
  expect(store.items.map(i=>i.id)).toEqual(['raw'])
})

it('批量分解跳过锁件、首次职业件与被预设引用的物品',async()=>{
  hero.presets={0:{gear:{hands:'hands'}}}
  store.items=[piece('hands'),{...piece('head'),locked:true},{...piece('legs'),firstGear:true},piece('shoulder')]
  await store.batchDisassembleEquipments(store.items.map(i=>i.id))
  expect(store.items.map(i=>i.id)).toEqual(['hands','head','legs'])
})

it('预强化与手动逐级一致，失败回退同时恢复速度和攻击',()=>{
  const zone={id:'forest_edge',difficulty:1,recommendedStats:{attack:99,health:140}}
  const item=generateEquipment('epic',zone,{enhanceLevel:3})
  const raw=generateEquipment('epic',zone)
  const original={...raw.stats}
  for(let i=0;i<3;i++) advanceEnhancement(raw)
  expect(item.stats).toEqual(raw.stats)
  const stone=getEnhanceStoneCost(3),boss=getEnhanceBossMaterialCost(3)
  const materials=Array(stone.count).fill({kind:'ore',id:stone.type})
  if(boss) materials.push(...Array(boss.count).fill({kind:'boss_material',id:boss.id}))
  vi.spyOn(Math,'random').mockReturnValue(.999)
  expect(enhanceEquipment(item,1e9,materials).isFailure).toBe(true)
  expect(item.enhanceLevel).toBe(0)
  expect(item.stats).toEqual(original)
})

it('实战资源试穿不改挂机队伍、不写存档和奖励',async()=>{
  const idle=useIdleSystem()
  idle.teamMemberStates.value=[{memberId:hero.id,hp:8,battleSpirit:3}]
  const before=JSON.stringify(store.$state)
  const trial=await runGearTrial({...hero,equippedArtifacts:{head:piece('head'),hands:piece('hands')}})
  expect(Number.isFinite(trial.damage)).toBe(true)
  expect(trial.spirit).toBeLessThanOrEqual(100)
  expect(idle.teamMemberStates.value).toEqual([{memberId:hero.id,hp:8,battleSpirit:3}])
  expect(JSON.stringify(store.$state)).toBe(before)
  expect(store.queueSave).not.toHaveBeenCalled()
})
