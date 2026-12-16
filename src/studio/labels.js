import {stats} from './catalog.js'
import {castArt} from '../plugins/skillCasts.js'
const text={...stats,name:'显示名称',profession:'职业',mechanic:'职业机制',regen:'普攻回灵',xpBase:'初始升级经验',xpGrowth:'每级经验倍率',description:'描述',desc:'描述',cooldown:'冷却 · 回合',spiritCost:'灵力消耗',damagePercent:'攻击倍率',healHealth:'气血治疗比例',shieldHealth:'气血护盾比例',perMark:'每层追加倍率',bypassShield:'护盾穿透比例',burnRatio:'每跳攻击倍率',ticks:'灼烧跳数',layers:'引燃上限',ignite:'结算比例',suppression:'抑疗比例',allyShield:'友方护盾比例',rounds:'持续轮数',assist:'协击倍率',weaken:'普通减攻比例',bossWeaken:'首领减攻比例',animation:'角色演出',durationMs:'演出时长 · ms',hitFx:'目标特效',effect:'效果描述',power:'技能威力',cd:'冷却 · 回合',cap:'上限',weight:'抽取权重',tier:'词条阶级',baseRange:'数值区间',bonus2:'两件套',bonus3:'三件套',bonus4:'四件套',label:'说明',value:'数值',spiritStoneBaseCost:'灵石基础成本',spiritStoneGrowth:'灵石成本倍率',enhanceMult:'属性强化倍率',perLevelDecay:'每级成功率衰减',minSuccessRate:'最低成功率',maxSuccessRate:'最高成功率',costPerAttempt:'每次消耗',newStatChance:'新属性概率',rewardMultiplier:'奖励倍率',recommendedStats:'推荐',costMult:'消耗倍率',scale:'敌方强度',rmMul:'收益倍率',drop:'掉落倍率',stats:'基础',chance:'概率',amount:'数量',fragmentsNeeded:'残页消耗',baseEffect:'药效',duration:'持续秒数',count:'数量',percent:'比例',effortCost:'努力值消耗',successRate:'成功率',baseValue:'基础价值',priceRange:'价格区间',stock:'库存',cost:'消耗',characterRate:'角色概率',petRate:'灵宠概率',artifactRate:'装备概率',resourceRate:'资源概率',common:'凡品',uncommon:'良品',rare:'上品',epic:'极品',legendary:'仙品',mythic:'神品',stone:'灵石',exp:'修为',p:'概率',crystal:'灵晶',out:'奖励',min:'下限',max:'上限',win:'成功',lose:'失败',stoneMult:'灵石倍率',herb:'草药',roll:'随机',gamble:'判定',mods:'修正',healTakenMult:'受疗倍率',base:'基础',statsPercent:'多项加成',extraStatsPercent:'额外属性',spirit_stone:'灵石',cultivation:'修为',equipment:'装备',pet:'灵宠',liquid:'灵液',ore:'矿料',fortune:'奇遇'}
const ab={swordBuild:['攻击倍率','剑痕层数'],swordSpend:['攻击倍率','每痕追加'],swordBreak:['攻击倍率','护盾穿透'],swordCap:['攻击倍率','每痕追加'],fireLay:['攻击倍率','每跳倍率'],fireSeal:['攻击倍率','每跳倍率'],fireConsume:['攻击倍率','引燃比例'],medicine:['治疗比例','气血阈值'],cleanse:['治疗比例','护盾比例'],remedy:['每轮治疗','气血阈值'],teamRemedy:['每轮治疗','气血阈值'],rescue:['回复比例','气血阈值'],guardShield:['自身盾比例','队友盾比例'],guardTeam:['自身盾比例','队友盾比例'],guardCover:['分伤比例','护盾比例'],guardSpend:['攻击倍率','每层追加'],guardCap:['攻击倍率','每层追加'],arrayWeaken:['首领减攻','普通减攻'],arrayAssist:['协击倍率','额外轮数'],arrayCap:['协击倍率','额外轮数'],arrayHaste:['缩短轮数','护盾比例']}
Object.assign(text,{zoneMin:'最低秘境难度',unlockRealm:'解锁境界序号',hint:'应对提示',attackMult:'攻击倍率',speedMult:'速度倍率',defenseMult:'防御倍率',assistBonus:'协击增伤',spiritMult:'耗灵倍率',openingShieldPct:'开场盾比例',everyRounds:'触发间隔（轮）',statRatio:'属性比例',hitDown:'命中降低',shieldRatio:'护盾比例',dotRatio:'持续伤害比例',bossReduceWhileAlive:'召唤物存活时减伤',speedDown:'减速',directReduce:'直击减伤',regenRatio:'回复比例',burnTakenMult:'灼烧承伤倍率',spiritDown:'扣除灵力',cover:'分伤比例',defenseDown:'减防比例',hasteRounds:'缩短冷却（轮）',passiveRatio:'被动效果比例',passiveCount:'额外层数 / 轮数'})
export function label(field,item){
  const path=field.path
  if(['a','b'].includes(path))return ab[item.row.effect.mode]?.[path==='a'?0:1] || path
  if(item.group==='gearNames')return '名称 '+(Number(path)+1)
  if(path.endsWith('Growth')&&path!=='xpGrowth'&&path!=='spiritStoneGrowth')return stats[path.slice(0,-6)]+'成长'
  const parts=path.split('.')
  if(item.group==='formations'&&path==='cost')return '代价说明'
  if(item.group==='phases'&&parts.length>1) parts[0]=`${parts[0].slice(1)}% · ${item.row[parts[0]].name}`
  const prefix=[]
  if(['rewards','drops','options','materials'].includes(parts[0])){
    const [type,index]=parts.splice(0,2)
    const r=item.row[type]?.[index]
    prefix.push(r?.label||r?.name||text[r?.type]||r?.id||r?.type||String(Number(index)+1))
  }
  if(/^[01]$/.test(parts.at(-1)))parts[parts.length-1]=['下限','上限'][parts.at(-1)]
  if(item.group==='equipment'&&parts.length===2)parts[1]=path.endsWith('0')?'起始值':'百级值'
  return [...prefix,...parts.map(k=>text[k]||k)].join(' · ')
}
export const optionName=k=>castArt[k]?.name || ({auto:'沿用默认',mirrorBurst:'镜面爆裂',dashStep:'疾步',dashSurge:'突进',arcEcho:'弧光回响',markEcho:'印记回响',lineNight:'一线照夜',breakLine:'破阵',sheathDraw:'拔剑',myriadMark:'万痕',quakeStomp:'震地',mountainBreak:'崩山',thrust:'突刺',slashQuick:'快斩',pierceFrost:'穿霜剑气',slashBack:'回斩',sweepWide:'横扫',slashHeavy:'重斩',skyRend:'裂空',boundlessSword:'无垠剑',swordMark:'剑痕',markDouble:'双印',shieldBreak:'破盾',snowBurst:'雪爆',sweepBurst:'扫荡',frostShatter:'碎冰',crit:'暴击',boundlessBurst:'无垠爆发',hit:'命中',slashArc:'弧斩',impact:'冲击',lightning:'落雷',flames:'烈焰',crystal:'冰晶',vortex:'漩涡',star:'星芒',hexagram:'六芒法阵',tornado:'旋风',spikes:'岩刺',waves:'水波',cloud:'毒雾',vines:'藤蔓',slash:'剑光',sheath:'归鞘',dashWind:'破风',groundCrack:'裂地',guardClang:'格挡',heavySlam:'重击'})[k]||k
