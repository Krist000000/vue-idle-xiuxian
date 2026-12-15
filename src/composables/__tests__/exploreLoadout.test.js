import { describe, expect, it, vi, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePlayerStore } from '../../stores/player.js'
import { createHeroRoster, syncHeroSkills } from '../../plugins/heroProgression.js'
import { createMemberCombatEntity, useIdleSystem } from '../useIdleSystem.js'
import { CombatEntity } from '../../plugins/combat.js'
import { isMeleeBeat } from '../../plugins/meleeMotion.js'
import { activeOrbs } from '../../plugins/orbit.js'
import { schoolEffects } from '../../plugins/battlePresentation.js'
import manifest from '../../../public/fx/fx-manifest.json'

setActivePinia(createPinia())
const store = usePlayerStore(), idle = useIdleSystem()
afterEach(() => vi.restoreAllMocks())

describe('探索实装', () => {
  it.each([[0,18],[1,30],[2,28],[3,15],[4,26]])('角色 %i 普攻一次回灵，换怪继承，新挂机重置', async (index,gain) => {
    vi.spyOn(Math,'random').mockReturnValue(.99)
    const member=createHeroRoster()[index]
    idle.teamMemberStates.value=[{memberId:member.id,battleSpirit:0}]
    const state=idle.teamMemberStates.value[0]
    const hero=createMemberCombatEntity(member,state)
    const enemy=new CombatEntity('守卫',1,{maxHealth:1,damage:1,speed:1})
    idle.currentEncounter.value={players:[hero],enemy,round:0,inProgress:true,combatLog:[],combatStats:{}}
    const result=await idle.executeRound({})
    expect(result.finished).toBe(true)
    const gains=idle.currentEncounter.value.presentation.events.filter(e=>e.spiritGain)
    expect(gains.map(e=>e.spiritGain)).toEqual([gain])
    expect(createMemberCombatEntity(member,state).battleSpirit).toBe(gain)
    expect(createMemberCombatEntity(member,{memberId:member.id}).battleSpirit).toBe(100)
    idle.teamMemberStates.value=[]
  })

  it('末槽装珠首战直击、回响、双飞剑和战报对应实际扣血，换珠保留五式', async () => {
    vi.spyOn(store, 'queueSave').mockImplementation(() => {})
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    store.sectMembers = createHeroRoster()
    for (let i=0; i<4; i++) store.awardOrb('normal')
    const m = store.sectMembers[0]
    const id = 'orb:0:0'
    store.equipSkill(m.id, 4, id)
    m.orbit.links[id] = ['link:0','link:1']
    syncHeroSkills(m,0)
    const hero = createMemberCombatEntity(m,{memberId:m.id})
    const enemy = new CombatEntity('秘境守卫',1,{maxHealth:1000000,damage:1,speed:1})
    idle.currentEncounter.value={players:[hero],enemy,round:0,inProgress:true,combatLog:[],combatStats:{}}
    await idle.executeRound({}, {idleSpeed:1})
    const enc=idle.currentEncounter.value
    const attacks=enc.presentation.events.filter(e=>e.attackerId===m.id)
    expect(attacks.map(e=>e.skillName)).toEqual(['御剑术','珠·回响','珠·飞剑','珠·飞剑'])
    expect(attacks[1].hpLost).toBe(Math.floor(attacks[0].hpLost*.35))
    expect(attacks.every(e=>!e.spiritGain)).toBe(true)
    expect(hero.battleSpirit).toBeLessThan(100)
    expect(enc.combatStats[m.id].proc).toBe(3)
    expect(1000000-enemy.currentHealth).toBe(attacks.reduce((n,h)=>n+h.hpLost,0))
    store.setSkillChain(m.id,Array(5).fill(id))
    store.equipSkill(m.id,4,'orb:1:4')
    expect(store.getSkillChain(m.id)).toEqual(Array(5).fill('orb:1:4'))
  })
  it.each([0,3])('满怒角色 %i 在探索首轮贴身命中，护盾不突进',async index=>{
    const m=createHeroRoster()[index]
    const p=createMemberCombatEntity(m,{memberId:m.id,rage:{value:100,queued:true}})
    const enemy=new CombatEntity('守卫',1,{maxHealth:1e6,damage:1})
    idle.currentEncounter.value={players:[p],enemy,round:0,inProgress:true,combatLog:[],combatStats:{}}
    await idle.executeRound({}, {idleSpeed:1})
    const rage=idle.currentEncounter.value.presentation.events.filter(e=>e.ultimate)
    expect(rage.filter(e=>isMeleeBeat(e,m.templateId)).map(e=>e.kind)).toEqual(['hit'])
  })
  it('各主动珠使用独立且存在的图集编排',()=>{
    const plans=activeOrbs.map(g=>schoolEffects('shen-zhaoxue',{kind:'hit',skillName:g.name,skillId:g.id,element:g.effect.school}))
    expect(new Set(plans.map(p=>p.join('/'))).size).toBe(40)
    for(const key of plans.flat()) expect(manifest[key]?.src).toBeTruthy()
  })
})
