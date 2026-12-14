import { describe,it,expect,vi,afterEach } from 'vitest'
import { CombatEntity } from '../../plugins/combat.js'
import { createHeroRoster,getHeroCombatLoadout,syncHeroSkills } from '../../plugins/heroProgression.js'
import { createHeroCombat } from '../../plugins/heroCombat.js'
import { attachBook,rollOrb,nodes,rootOf,route,stars,capacity,links,activeOrbs } from '../../plugins/orbit.js'
import { useIdleSystem } from '../useIdleSystem.js'
import { schoolTrial } from '../../plugins/dummyPractice.js'
vi.mock('../../stores/player',()=>({usePlayerStore:()=>({sectMembers:[]})}))
afterEach(()=>vi.restoreAllMocks())
describe('万法构筑',()=>{
 it('金仙五套演武在首领长战中能持续轮换，数值有界且派生不会递归',async()=>{
  const idle=useIdleSystem()
  let seed=1234
  vi.spyOn(Math,'random').mockImplementation(()=>((seed=seed*16807%2147483647)/2147483647))
  for(let i=0;i<5;i++){
    const m=schoolTrial(i), loadout=getHeroCombatLoadout(m)
    const p=new CombatEntity(m.name,60,{damage:2000,maxHealth:1e7,defense:1500,speed:100})
    Object.assign(p,{memberId:m.id,heroCombat:loadout,role:m.role})
    const enemy=new CombatEntity('试炼',60,{maxHealth:1e10,damage:1000,speed:5,defense:1200});enemy.tier='boss'
    idle.teamMemberStates.value=[]
    idle.currentEncounter.value={players:[p],enemy,round:0,inProgress:true,combatLog:[],combatStats:{}}
    for(let j=0;j<80;j++){
      await idle.executeRound({})
      const packet=idle.currentEncounter.value.presentation
      expect(packet.events.length).toBeLessThan(35)
      expect(packet.resources[p.memberId].spirit).toBeGreaterThanOrEqual(0)
    }
    expect(idle.currentEncounter.value.combatStats[p.memberId].playerDamage).toBeGreaterThan(0)
  }
 })
 it('五职业从各自起点可达全部星点，路径连续',()=>{
  const roots=new Set()
  for(const h of createHeroRoster()){
   roots.add(rootOf(h))
   for(const n of nodes){const path=route(h,n.id);expect(path[0]).toBe(rootOf(h));expect(path.at(-1)).toBe(n.id);expect(path.every((id,i)=>!i||nodes[path[i-1]].links.includes(id))).toBe(true)}
  }
  expect(roots.size).toBe(5)
 })
 it('首胜保底、读档重建、五孔追加伤害与灵力结算',async()=>{
  vi.spyOn(Math,'random').mockReturnValue(.99)
  const book={wins:0,ranks:{},counts:{}}
  for(let i=0;i<15;i++)rollOrb(book,'normal',()=>.5)
  expect(book.ranks).toMatchObject({'orb:0:0':1,'link:0':1,'link:1':1})
  const h=createHeroRoster()[0]
  attachBook(h,book);expect(capacity(h)).toBe(5)
  h.equippedSkills=['orb:0:0'];h.orbit.links['orb:0:0']=['link:0','link:1','link:30']
  syncHeroSkills(h,0)
  const p=new CombatEntity(h.name,1,{damage:200,maxHealth:1000,speed:100});p.memberId=h.id;p.heroCombat=getHeroCombatLoadout(h)
  const idle=useIdleSystem(),enemy=new CombatEntity('试炼',1,{maxHealth:5000,damage:1})
  idle.teamMemberStates.value=[];idle.currentEncounter.value={players:[p],enemy,round:0,inProgress:true,combatLog:[],combatStats:{}}
  await idle.executeRound({})
  const packet=idle.currentEncounter.value.presentation
  expect(packet.events.filter(e=>e.attackerId===p.memberId).map(e=>e.skillName)).toEqual(['御剑术','珠·回响','珠·飞剑','珠·飞剑'])
  expect(packet.startResources[p.memberId].spirit-packet.resources[p.memberId].spirit).toBe(12)
 })
 it('重击格挡减伤、防反独立结算且受防御增益，首领眩晕有免疫窗口',()=>{
  vi.spyOn(Math,'random').mockReturnValue(.09)
  function counter(defense){
   const m=createHeroRoster()[3],p=new CombatEntity(m.name,1,{maxHealth:5000,damage:100,defense})
   p.heroCombat=getHeroCombatLoadout(m);p.memberId=m.id
   const e=new CombatEntity('首领',1,{maxHealth:10000,damage:180});e.tier='boss';e.bossIntent={kind:'strike'}
   const ctx=createHeroCombat([p],e);ctx.beginRound();const action=ctx.plan(e,p),hits=[]
   const result=p.takeDamage(180,e,action);expect(result.blocked).toBeGreaterThan(70)
   ctx.afterHit(e,p,action,result,hits);expect(hits[0]).toMatchObject({skillName:'完美防反',isStun:true})
   e.buffs=[];ctx.beginRound();expect(ctx.control(p,e,null,true)).toBe(false)
   return hits[0].hpLost
  }
  expect(counter(200)).toBeGreaterThan(counter(10))
 })
 it('所有主动珠都有战斗行动，升华按当前路线计算',()=>{
  const h=createHeroRoster()[0];h.orbit={nodes:[9],links:{}}
  expect(stars(h).asc).toBe(0)
  expect(new Set([...activeOrbs,...links].map(g=>g.id)).size).toBe(92)
  const p=new CombatEntity(h.name,1,{}),target=new CombatEntity('试炼',1,{maxHealth:99999})
  p.heroCombat=getHeroCombatLoadout(h);p.heroCombat.actives=activeOrbs
  const ctx=createHeroCombat([p],target);ctx.beginRound()
  for(const skill of activeOrbs){p._forceSkillId=skill.id;expect(ctx.plan(p,target).multiplier).toBeGreaterThan(0)}
 })
})
