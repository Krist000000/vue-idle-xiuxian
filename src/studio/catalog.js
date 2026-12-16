import { fields } from '../plugins/balance.js'
import { validateMedia } from './mediaSlots.js'
import { HEROES, HERO_REALMS, createHeroRoster, syncHeroSkills } from '../plugins/heroProgression.js'
import { castConfig, hitEffect } from '../plugins/skillCasts.js'
import { affixPool, setBonuses } from '../plugins/buildSystem.js'
import { equipmentQualities,equipmentTypeNames,petRarities,gachaPools } from '../plugins/gacha.js'
import { zones, DIFFICULTY_TEMPLATES, ADVANCED_DIFFICULTY_TEMPLATES } from '../plugins/zones.js'
import { BLACK_MARKET_POOL } from '../plugins/shopConfig.js'
import { runes } from '../plugins/runes.js'
import { herbs } from '../plugins/herbs.js'
import { pillRecipes,pillGrades } from '../plugins/pills.js'
import { COMBOS } from '../plugins/combos.js'
import { ENCOUNTERS } from '../plugins/encounters.js'
import { ultimates } from '../plugins/rage.js'
import { allMaterials } from '../plugins/materials.js'
import { FORMATIONS } from '../plugins/formations.js'
import { BOSS_PHASES } from '../plugins/bossPhases.js'
import { activeOrbs, links } from '../plugins/orbit.js'
import '../plugins/equipment.js'

export const stats = {attack:'攻击',health:'气血',defense:'防御',speed:'速度',critRate:'暴击率',critDamageBoost:'暴伤加成',comboRate:'连击率',dodgeRate:'闪避率',vampireRate:'吸血率',counterRate:'反击率',stunRate:'眩晕率',healBoost:'治疗加成',finalDamageBoost:'最终增伤',finalDamageReduce:'最终减伤',combatBoost:'战斗增幅',resistanceBoost:'抗性增幅',critResist:'抗暴',comboResist:'抗连击',counterResist:'抗反击',stunResist:'抗眩晕',dodgeResist:'抗闪避',vampireResist:'抗吸血',spiritRate:'灵力获取',cultivationRate:'修为获取',haste:'急速'}
const roster = createHeroRoster()
for(const id of Object.keys(ultimates)) castConfig(`rage:${id}`)
export const skills = roster.flatMap(m=>{
  m.heroProgression.unlockedRealm=9
  syncHeroSkills(m)
  return m.skills.filter(s=>!s.effect?.orb).map(s=>{
    if(s.type==='active') { castConfig(s.id); hitEffect(s.id) }
    return {...s,hero:m.templateId,sub:`${m.name} · ${HERO_REALMS[s.heroTier]}`}
  })
})
export const groups = {
  formations:'阵势配置',materials:'锻造素材',phases:'首领阶段',orbs:'主动灵珠',links:'辅助灵珠',
  heroes:'人物管理',skills:'主动技能',passives:'被动技能',rage:'怒气绝技',combos:'双人合击',growth:'修炼成长',
  equipment:'装备属性',gearNames:'部位与命名',quality:'品质权重',affixes:'随机词条',sets:'装备套装',forge:'强化洗练',reforge:'洗练区间',runes:'五行灵纹',
  zones:'秘境地图',difficulty:'难度模板',bosses:'首领配置',rewards:'秘境掉落',events:'机缘事件',
  pills:'丹方配比',grades:'丹药品阶',herbs:'灵草素材',market:'黑市商品',shop:'商店定价',gacha:'抽取概率',pets:'灵宠品质'
}
const labels = {realm:'升级经验',enhance:'装备强化',reforge:'洗练消耗',rates:'各品质成功率',phase:'阶段倍率',craft:'锻造货币',runes:'灵纹定价',seek:'求材定价'}
const sources = {
  materials:allMaterials,formations:FORMATIONS,phases:Object.fromEntries(BOSS_PHASES.map(p=>[p.boss,{...p,name:p.boss,sub:p.zone}])),orbs:activeOrbs,links,
  heroes:HEROES,skills:skills.filter(s=>s.type==='active'),passives:skills.filter(s=>s.type==='passive'),rage:ultimates,combos:COMBOS,
  quality:equipmentQualities,pets:petRarities,affixes:affixPool,sets:setBonuses,runes,zones,rewards:zones,
  bosses:zones.flatMap(z=>z.bosses.map(b=>({...b,sub:z.name}))),difficulty:[...DIFFICULTY_TEMPLATES,...ADVANCED_DIFFICULTY_TEMPLATES],events:ENCOUNTERS,
  pills:pillRecipes,grades:pillGrades,herbs,market:BLACK_MARKET_POOL,gacha:gachaPools
}
export const catalog = Object.fromEntries(Object.keys(groups).map(group=>[group,[]]))
const byId = new Map()
for (const field of fields.values()) {
  const {group,id}=field
  const key=group+'/'+id
  if(!byId.has(key)) {
    const source=sources[group]
    const row=(Array.isArray(source)?source.find(r=>(r.id??r.key)===id):source?.[id]) || {}
    const title=row.name||row.label||stats[id]||equipmentTypeNames[id]||labels[id]||id
    const hero=group==='heroes'||group==='rage'?id:row.hero
    const sub=row.sub||row.profession||row.cat||stats[row.stat]||HEROES.find(h=>h.id===hero)?.name||id
    const item={key,group,id,title,hero,sub,row,fields:[]}
    byId.set(key,item)
    catalog[group].push(item)
  }
  byId.get(key).fields.push(field)
}
export const items=[...byId.values()]
export const valueOf=(patch,f)=>patch[f.key]??f.initial

export function validate(patch) {
  if (!patch || typeof patch!=='object'||Array.isArray(patch)) return ['配置格式错误']
  const errors=[]
  for(const [key,value] of Object.entries(patch)) {
    if(key==='$media'){errors.push(...validateMedia(value));continue}
    const f=fields.get(key)
    if(!f){errors.push(`未知字段 ${key}`);continue}
    const bad=typeof f.initial==='number' ? !Number.isFinite(value) || value<(f.min??0) || value>(f.max??1e10) || (f.integer&&!Number.isInteger(value)) :
      typeof value!=='string'||!value.trim()||value.length>500|| (f.options&&!f.options.includes(value))
    if(bad) errors.push(`${key} 数值或格式无效`)
  }
  for(const item of items) {
    const v=Object.fromEntries(item.fields.map(f=>[f.path,valueOf(patch,f)]))
    const check=(a,b)=>{if(v[a]>v[b]) errors.push(`${item.title}：${a} 不可大于 ${b}`)}
    check('baseRange.0','baseRange.1');check('priceRange.0','priceRange.1');check('minSuccessRate','maxSuccessRate')
    for(const i of [0,1]) check(`min.${i}`,`max.${i}`)
    for(const k of Object.keys(v)) if(k.endsWith('.0')&&(item.group==='reforge'||k.endsWith('amount.0'))) check(k,k.slice(0,-1)+'1')
    if(item.group==='gacha'&&Math.abs(v.characterRate+v.artifactRate+v.petRate+v.resourceRate-1)>1e-6) errors.push(`${item.title}：抽取概率总和应为 1`)
  }
  return errors
}
