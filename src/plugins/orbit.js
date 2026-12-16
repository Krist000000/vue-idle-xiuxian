import { tuneRows } from './balance.js'
export const schools = ['shen-zhaoxue','zhu-hongling','wen-qingheng','pei-zhenyue','xie-guanxing']
export const paths = '无双剑圣 御剑仙尊 冰魄剑仙 焚天法尊 红莲妖姬 天符真君 青莲医仙 万毒圣手 枯荣道主 玄武尊者 破军武圣 撼天力士 星辰道君 天机阵师 御灵天尊'.split(' ')
const traits = ['连击率','攻击','眩晕率','暴伤','攻击','速度','气血','攻击','吸血率','防御','防御','眩晕率','暴击率','速度','攻击']
const stats = {攻击:'attack',防御:'defense',气血:'health',速度:'speed',暴击率:'critRate',暴伤:'critDamageBoost',吸血率:'vampireRate',连击率:'comboRate',眩晕率:'stunRate'}
export const ascensions = ['直击追加35%剑气','飞剑追加两道24%剑气','直击额外20%冰封','命中溅射全场40%','命中附加三跳30%灼烧','每两轮追加80%符击','治疗与护盾提高40%','命中附加三跳38%毒伤','直击伤害的25%回复最低血队友','格挡率+25%','防反伤害+85%','额外25%震晕','直击追加50%星陨','协击威力+70%','每轮星灵自动攻击55%']
export const nodes = Array.from({length:150},(_,id)=>{
  const arm=Math.floor(id/10), depth=id%10, angle=arm*Math.PI*2/15-Math.PI/2+.055*Math.sin(depth*1.3)
  const r=110+depth*50, trait=depth%3===1?'气血':depth%3===2?'攻击':traits[arm]
  const value=(['气血','攻击','防御','暴伤'].includes(trait)?2:1)*(depth===5?3:1)
  const links=[id-1,id+1].filter(i=>Math.floor(i/10)===arm)
  if ([0,4,8].includes(depth)) links.push((id+10)%150,(id+140)%150)
  return {id,arm,depth,links,x:600+r*Math.cos(angle),y:600+r*Math.sin(angle),stat:stats[trait],value:value/100,
    name:paths[arm]+' · '+(depth===9?'升华':trait+' +'+value+'%')}
})
export const rootOf = m => Math.max(0,schools.indexOf(m.templateId))*30+10
export const budget = m => Math.min(70,3+Math.floor((m.heroProgression?.level||1)/2)+Math.floor(Math.sqrt(m.orbitWins||0)))
export const capacity = m => Math.min(5,2+Math.floor((m.orbitWins||0)/5)+(m.heroProgression?.unlockedRealm||0))
export function route(member,to,active=member.orbit?.nodes||[]) {
  if (active.includes(to)) return []
  const seen=new Set(active), q=active.length?active.map(i=>[i]):[[rootOf(member)]]
  for(const seq of q){
     const id=seq[seq.length-1]
    if(id===to) return active.length?seq.slice(1):seq
    seen.add(id)
    for(const next of nodes[id].links) if(!seen.has(next)){seen.add(next); q.push([...seq,next])}
  }
  return []
}
export function stars(m){
  const out={}
  for(const i of new Set(m.orbit?.nodes?.slice(0,budget(m))||[])) {
    const n=nodes[i]
    if(!n) continue
    if(n.depth===9) out.asc=n.arm
    else out[n.stat]=(out[n.stat]||0)+n.value
  }
  return out
}

const names=['御剑术 霜花落 飞雪引 凌霄斩 剑雨 冰轮 天河断 万剑诀','炎符 赤鸦 流火印 红莲破 火雨 噬焰 焚海 九阳劫','青针 蚀骨散 药蝶 枯藤刺 青莲阵 摄魂 断肠 雾隐千毒','玄武盾击 碎岩诀 金钟印 陨石破 震地 地脉 铁山靠 山河倾覆','星弹 落雷 天罡印 彗星坠 群星 天机引 七星落 九霄神雷']
const elements=['剑痕+1','灼烧三轮','毒伤三轮','岩势+1','附星标记']
const patterns=['轻击','快攻','自护8%','穿盾50%','全场溅射45%','吸血18%','追击40%','重击']
export const activeOrbs=names.flatMap((line,school)=>line.split(' ').map((name,form)=>{
  const power=[110,90,98,150,125,135,145,235][form]
  return {id:`orb:${school}:${form}`,name,type:'active',category:'attack',heroTier:-1,spiritCost:[12,7,18,20,22,21,25,31][form],cooldown:[2,1,3,3,4,3,4,5][form],
    description:`${power}%攻击 · ${elements[school]} · ${patterns[form]}`,effect:{orb:true,school,form,damagePercent:power/100}}
}))
// Linked modifiers apply only to the chosen attack; extra hits never recursively cast.
const supports=[['回响','echo',35,'追击'],['多重投射','multi',22,'双弹各'],['扩散','area',40,'溅射'],['汲血','leech',12,'吸血'],['震荡','stun',16,'眩晕'],['灼炎','fire',24,'三跳灼烧每跳'],['破甲','pierce',45,'忽略防御'],['凝神','mana',25,'节灵'],['聚锋','power',22,'增伤'],['护体','ward',5,'气血转盾'],['散华','area',28,'溅射'],['回气','restore',6,'回灵'],['残影','echo',26,'追击'],['燃魂','power',34,'增伤，耗灵+20% · 增伤'],['碎冰','stun',10,'眩晕'],['流毒','poison',23,'三跳毒伤每跳'],['锋芒','pierce',30,'忽略防御'],['血泉','leech',8,'吸血'],['燎原','fire',18,'三跳灼烧每跳'],['灵甲','ward',4,'气血转盾'],['星雨','multi',15,'双弹各'],['连斩','echo',42,'追击'],['裂地','area',52,'溅射'],['炼心','mana',18,'节灵'],['归元','restore',9,'回灵'],['淬毒','poison',29,'三跳毒伤每跳'],['重压','stun',20,'眩晕'],['锐意','power',15,'增伤'],['破障','bypass',60,'穿盾'],['透骨','bypass',35,'穿盾']]
export const triggers=['暴击','连击','敌血低于半数','气血低于半数','击杀溅射','命中护盾','首轮','偶数轮','敌方首领','己方有盾','每三轮','满血']
const legends=[['不动明王','counter',100,'施展后本战防反增伤（不叠加）'],['万剑归宗','multi',58,'双弹各'],['薪火不灭','fire',55,'三跳灼烧每跳'],['生生不息','ward',14,'气血转盾'],['星河倒卷','area',95,'溅射'],['噬天','leech',30,'吸血'],['霜狱','stun',42,'眩晕'],['虚空','pierce',90,'忽略防御'],['千机','echo',100,'追击'],['万毒','poison',63,'三跳毒伤每跳']]
export const links=[...supports,...triggers.map((t,i)=>['应·'+t,'trigger',65,t+'时追加',i]),...legends].map(([name,key,value,text,when],i)=>({id:'link:'+i,name,key,value,when,type:i<30?'辅助':i<42?'触发':'传说',description:text+value+(key==='restore'?'点':'%')}))
tuneRows('orbs',activeOrbs,{cooldown:{min:1,max:99,integer:true},spiritCost:{min:1,max:100,integer:true},'effect.damagePercent':{min:.01,max:20}})
for (const orb of activeOrbs) orb.description=orb.description.replace(/^\d+%/,`${+(orb.effect.damagePercent*100).toFixed(2)}%`)
for (const link of links.filter(l=>l.key!=='trigger')) {
  const previous=link.value
  tuneRows('links',[link],{value:{min:1,max:100,integer:true}})
  link.description=link.description.replace(`${previous}${link.key==='restore'?'点':'%'}`,`${link.value}${link.key==='restore'?'点':'%'}`)
}
export const gems=[...activeOrbs,...links]
export const gemMap=Object.fromEntries(gems.map(g=>[g.id,g]))
export function linkMods(m,id){
  const mods={trigger:[],names:[]}
  for(const key of new Set((m.orbit?.links?.[id]||[]).slice(0,capacity(m)))){
    const g=gemMap[key]
    if(!g?.key || !m.orbRanks?.[key]) continue
    mods.names.push(g.name)
    if(g.key==='trigger') mods.trigger.push(g.when)
    else mods[g.key]=(mods[g.key]||0)+g.value*(g.key==='restore'?1:.01)*(1+.1*(m.orbRanks[key]-1))
    if(g.name==='燃魂') mods.mana=(mods.mana||0)-.2
  }
  return mods
}
export function rollOrb(book,tier,rng=Math.random){
  const n=++book.wins
  const first=[activeOrbs[0],links[0],links[1],activeOrbs[12],links[30]]
  let gem=first[n-1]
  if(!gem){
    const boss=tier==='boss', elite=tier==='elite'
    if(!boss && n%5 && rng()>(elite?.65:.24)) return
    const pool=boss?links.slice(30):elite?gems.slice(25,82):gems.slice(0,70)
    const newOnes=pool.filter(g=>!book.ranks[g.id])
    const pick=newOnes.length && rng()<.6?newOnes:pool
    gem=pick[Math.floor(rng()*pick.length)]
  }
  book.ranks[gem.id] ||= 1
  book.counts[gem.id]=(book.counts[gem.id]||0)+1
  book.last=gem.name
  return gem
}
export function attachBook(m,book){
  m.orbitWins=book.wins
  m.orbRanks={...book.ranks}
  m.orbit ||= {nodes:[],links:{}}
}
export function knownOrbs(m){
  return activeOrbs.filter(g=>m.orbRanks?.[g.id]).map(g=>({...g,effect:{...g.effect,damagePercent:g.effect.damagePercent*(1+.1*(m.orbRanks[g.id]-1))}}))
}
