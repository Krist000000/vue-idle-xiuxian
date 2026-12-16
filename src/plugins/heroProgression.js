import { getEffectiveHeroEquipment } from './buildSystem.js'
import { getHeroGearEffects } from './heroGear.js'
import { advancedSkills, advancedEffectText } from './heroAdvancedSkills.js'
import { aggregateSupports } from './supportRunes.js'
import { SIGILS_EXT, BRANCH_NAMES, INSIGHT_MAP, TALENT2 } from './buildDepth.js'
import { SKILL_SLOT_COUNT } from './skillSlots.js'
import { knownOrbs, linkMods, stars } from './orbit.js'
import { tune, tuneRows } from './balance.js'

// 五主角的修炼轴独立于旧角色等级和账号境界。
export const HERO_REALMS = [
  '元婴', '出窍', '化神', '返虚', '合体', '大乘', '渡劫', '仙人', '真仙', '金仙'
]
const LEVELS_PER_REALM = 6
const LAST_LEVEL = HERO_REALMS.length * LEVELS_PER_REALM

export const HEROES = [
  { id: 'shen-zhaoxue', name: '沈照雪', profession: '御剑师', role: 'vanguard', school: 'sword', gender: 'female', mechanic: '剑痕' },
  { id: 'zhu-hongling', name: '祝红绫', profession: '火符师', role: 'blade', school: 'fire', gender: 'female', mechanic: '灼烧／引燃' },
  { id: 'wen-qingheng', name: '闻青蘅', profession: '药师', role: 'herb', school: 'light', gender: 'female', mechanic: '治疗／净化' },
  { id: 'pei-zhenyue', name: '裴镇岳', profession: '镇岳卫', role: 'shield', school: 'ice', gender: 'male', mechanic: '护盾／反击' },
  { id: 'xie-guanxing', name: '谢观星', profession: '阵师', role: 'tactician', school: 'dao', gender: 'male', mechanic: '协击／削弱' }
]

tuneRows('heroes', HEROES, {name:{}, profession:{}, mechanic:{}})

const starterHeroes = ['shen-zhaoxue', 'zhu-hongling', 'wen-qingheng']
export function starterTeam(roster) {
  return starterHeroes.map(id => roster.find(member => member.templateId === id).id)
}
const starterCasts = new Set(['shen-zhaoxue:1', 'shen-zhaoxue:2', 'zhu-hongling:1', 'zhu-hongling:2'])

// 首批实装采用现有回合引擎；职业机制可按稳定的技能 ID 单独扩展。
const EARLY_SKILLS = {
  'shen-zhaoxue': [
    ['点寒', 2, { damagePercent: 1.35 }],
    ['回锋', 3, { damagePercent: 1.05, perMark:.38 }],
    ['穿霜', 4, { damagePercent: 1.48, bypassShield:.35, defenseDown:.12, rounds:2 }]
  ],
  'zhu-hongling': [
    ['朱签', 2, { damagePercent: 0.92, burnRatio:.29, ticks:3 }],
    ['百灯焚', 3, { damagePercent: 1.12, ignite:.9, layers:2 }],
    ['封炉', 4, { damagePercent: 0.82, burnRatio:.21, ticks:4, suppression:.25 }]
  ],
  'wen-qingheng': [
    ['回春引', 2, { healHealth: 0.23 }],
    ['净露', 3, { healHealth: 0.1 }],
    ['续脉散', 4, { healHealth: 0.105 }]
  ],
  'pei-zhenyue': [
    ['立山', 3, { shieldHealth: 0.18, allyShield:.14 }],
    ['回岩', 3, { damagePercent: 1.07, perMark:.24 }],
    ['横关', 4, { rounds:2, cover:.32 }]
  ],
  'xie-guanxing': [
    ['落枢', 3, { assist:1.18 }],
    ['封步', 3, { weaken:.28, bossWeaken:.18 }],
    ['定衡', 5, { hasteRounds:1 }]
  ]
}

// Additional actives keep a separate ID so existing loadouts and gear links
// (notably 回锋 at :1) do not shift when a realm gains a second skill.
const EXTRA_ACTIVES = {
  'shen-zhaoxue': [1, '截锋', 3, { damagePercent: 1.12 }, '少于两层剑痕时施放，造成 112% 攻击伤害，命中叠一层剑痕。'],
  'zhu-hongling': [0, '引烛', 3, { damagePercent: .84 }, '敌人有自身施加、尚未延长的可引燃灼烧时施放。造成 84% 攻击伤害，命中后令其中最早结束的一层多跳一次。'],
  'wen-qingheng': [0, '护脉', 3, { shieldHealth: .09 }, '为气血处于 70% 至不足 90%、且没有护盾的队友施加相当于施法者最大气血 9% 的护盾，优先保护气血比例最低者，可保护自身。'],
  'pei-zhenyue': [0, '叩关', 3, { damagePercent: 1.15, shieldHealth: .08 }, '造成 115% 攻击伤害，命中时为自己补充相当于最大气血 8% 的护盾。'],
  'xie-guanxing': [0, '照星', 3, { damagePercent: 1 }, '造成 100% 攻击伤害并标记目标，下一次其他队友对其造成的直击按 85% 防御结算。标记最迟保留到下一轮结束，不叠加。']
}

// 元婴首招、原出窍招、化神招、新增招；后期随境界缓慢加耗。
const EARLY_SPIRIT_COSTS = {
  'shen-zhaoxue': [16, 26, 24, 18],
  'zhu-hongling': [16, 26, 24, 18],
  'wen-qingheng': [20, 18, 24, 16],
  'pei-zhenyue': [22, 26, 20, 18],
  'xie-guanxing': [20, 18, 24, 16]
}

export const natalBranches = {
  'shen-zhaoxue': ['并霜', '归锋', '藏剑'],
  'zhu-hongling': ['长明', '双芯', '传灯'],
  'wen-qingheng': ['深诊', '回露', '以身入药'],
  'pei-zhenyue': ['厚垒', '护众', '山不过来'],
  'xie-guanxing': ['守枢', '借法', '斗转星移']
}

const earlyPassives = {
  'shen-zhaoxue': ['起锋','守鞘','余刃','藏息','断铠','霜痕'],
  'zhu-hongling': ['描红','火种','惜薪','灯芯','燎铠','刻铜'],
  'wen-qingheng': ['望诊','积露','辨毒','余香','温服','留方'],
  'pei-zhenyue': ['立足','留岩','盾沿','稳膝','铁衣','看旗'],
  'xie-guanxing': ['认星','拾签','测刻','封后','顺盘','余度']
}

const earlyDescriptions = [
  ['造成 135% 攻击伤害，命中叠一层剑痕。', '至少两痕可用，造成 105% 攻击伤害，每消耗一痕追加 38%。', '造成 148% 攻击伤害，绕过 35% 护盾；有剑痕时削弱防御。', '首个点寒额外叠一痕。', '两轮未用剑技，下一次点寒增伤 12%。', '回锋消耗四痕时返还一痕。', '回锋命中但未斩杀时，点寒冷却提前一轮。', '穿霜击中护盾时叠一痕。', '穿霜的减防到期时，追加 22% 攻击伤害。'],
  ['造成 92% 攻击伤害，附加三跳灼烧（每跳 29%）。', '造成 112% 攻击伤害，引燃至多两层灼烧，结算剩余伤害的 90%。', '造成 82% 攻击伤害，附加四跳灼烧（每跳 21%）并抑疗。', '每场首个灼烧多跳一次。', '可引燃灼烧自然结束后，下一轮追加一跳火种（12% 攻击）。', '引燃两层时，百灯焚冷却提前一轮。', '引燃成功后留两跳不可引燃的余焰。', '灼烧对护盾额外消盾 20%，不溢出到气血。', '已有灼烧时，封炉的抑疗延长。'],
  ['为低于 70% 气血的伤者恢复施法者气血的 23%。', '移除一项持续伤害并回复施法者气血的 10%。', '治疗伤者三跳，每跳回复施法者气血的 10.5%。', '回春引对不高于 35% 气血的目标疗量提高 15%。', '回春引部分溢出治疗转盾。', '净露优先清除剩余伤害最高的持续伤害。', '净露后追加一跳治疗。', '续脉散首跳提前到施法时。', '续脉散末跳有效治疗时，该技能冷却提前一轮。'],
  ['自身与队友获得气血 18%／14% 的盾。格挡或破盾反击，每轮一次，防御越高威力越强。', '至少两层岩势可用，造成 107% 攻击伤害，每消耗一层追加 24%。', '为指定队友分担下一次直伤的 32%。', '开战为自身施加 7% 气血护盾。', '自己提供的护盾实际吸收伤害时获得岩势，每轮最多两层。', '回岩命中为自身补 6% 气血护盾。', '破盾后下一次回岩增伤 12%。', '横关分担伤害降低 8%。', '横关优先保护无盾队友。'],
  ['架阵，下一次队友主动命中后协击，造成 118% 攻击伤害。', '削弱敌人下一击：普通敌人 28%，首领 18%。', '让队友上次使用的主动技能冷却提前一轮。', '首个落枢多保留一轮。', '落枢连续由不同队友触发时缩短其冷却。', '封步对首领额外降低 5% 攻击。', '封步生效时延长已部署的落枢。', '定衡优先选择本战尚未受定衡影响的队友。', '落枢未触发到期时，其冷却提前一轮。']
]

const earlyBonuses = {
  起锋:1,守鞘:.12,霜痕:.22,描红:1,火种:.12,灯芯:.16,燎铠:.2,望诊:.15,积露:.35,余香:.04,
  立足:.07,盾沿:.06,稳膝:.12,铁衣:.08,认星:1,测刻:.05
}
function passiveBonus(id,name,mode,index){
  const base=mode ? (index%2===1||mode==='arrayHaste'?1:mode==='arrayWeaken'?.03:.12) : earlyBonuses[name]
  if (base==null)return
  const count=Number.isInteger(base)
  return tune('passives',id,count?'passiveCount':'passiveRatio',base,count?{min:1,max:6,integer:true}:{min:0,max:1})
}

function normalizeInsights(value) {
  const out = {}
  if (!value || typeof value !== 'object') return out
  for (const [skillName, line] of Object.entries(value)) {
    if (INSIGHT_MAP[skillName] && ['a', 'b'].includes(line)) out[skillName] = line
  }
  return out
}

export function getHeroCombatLoadout(member) {
  if (!member.heroProgression) return null
  const skills = new Map(member.skills.map(skill => [skill.id, skill]))
  const pieces = Object.fromEntries(Object.entries(member.equippedArtifacts || {}).map(([slot, item]) =>
    [slot, getEffectiveHeroEquipment(item, member.heroProgression.level)]))
  return {
    id: member.templateId,
    passiveBonuses: Object.fromEntries(member.skills.filter(s=>s.type==='passive'&&s.bonus!=null).map(s=>[s.name,s.bonus])),
    asc: stars(member).asc,
    branch: member.heroProgression.natalBranch,
    gear: getHeroGearEffects(member.templateId, pieces),
    sigils: member.heroProgression.sigils || [],
    talent: member.heroProgression.talent,
    intent: member.heroProgression.intent || null,
    // P2：参悟/第二天赋/终结被动（二转且已选分支）
    insights: member.heroProgression.insights || {},
    talent2: member.heroProgression.talent2 || null,
    branchName: BRANCH_NAMES[member.templateId]?.[['left', 'right', 'third'].indexOf(member.heroProgression.natalBranch)] || null,
    finisher: (member.heroProgression.cycle >= 2 && member.heroProgression.natalBranch)
      ? (BRANCH_NAMES[member.templateId]?.[['left', 'right', 'third'].indexOf(member.heroProgression.natalBranch)] || null) : null,
    // M2-P0：按技能聚合的辅助灵纹（绑定＋适用＋上限＋亲和在聚合内完成）
    supports: aggregateSupports(member, pieces),
    actives: (member.equippedSkills || []).map(id => skills.get(id)).filter(skill => skill?.type === 'active')
      .map(skill => member.orbit?.links?.[skill.id]?.length ? {...skill, links:linkMods(member,skill.id)} : skill),
    passives: (member.equippedPassives || []).map(id => skills.get(id)).filter(skill => skill?.type === 'passive').map(skill => skill.name)
  }
}

export function effectDescription(id, effect, fallback) {
  const pct = n => `${+(n*100).toFixed(2)}%`
  const {damagePercent, burnRatio, ticks, perMark, bypassShield, defenseDown, rounds, layers, ignite, suppression, mode, a, b} = effect
  if (mode) return advancedEffectText[mode](a,b)
  switch(id){
    case 'shen-zhaoxue:0': return `造成 ${pct(damagePercent)} 攻击伤害，命中叠一层剑痕。`
    case 'shen-zhaoxue:1': return `至少两痕可用，造成 ${pct(damagePercent)} 攻击伤害，每消耗一痕追加 ${pct(perMark)}。`
    case 'shen-zhaoxue:2': return `造成 ${pct(damagePercent)} 攻击伤害，绕过 ${pct(bypassShield)} 护盾；有剑痕时减防 ${pct(defenseDown)}，持续 ${rounds} 轮。`
    case 'zhu-hongling:0': return `造成 ${pct(damagePercent)} 攻击伤害，附加 ${ticks} 跳灼烧（每跳 ${pct(burnRatio)}）。`
    case 'zhu-hongling:1': return `造成 ${pct(damagePercent)} 攻击伤害，引燃至多 ${layers} 层灼烧，结算剩余伤害的 ${pct(ignite)}。`
    case 'zhu-hongling:2': return `造成 ${pct(damagePercent)} 攻击伤害，附加 ${ticks} 跳灼烧（每跳 ${pct(burnRatio)}）并抑疗 ${pct(suppression)}。`
    case 'wen-qingheng:0': return `为低于 70% 气血的伤者恢复施法者气血的 ${pct(effect.healHealth)}。`
    case 'wen-qingheng:1': return `移除一项持续伤害并回复施法者气血的 ${pct(effect.healHealth)}。`
    case 'wen-qingheng:2': return `治疗伤者三跳，每跳回复施法者气血的 ${pct(effect.healHealth)}。`
    case 'pei-zhenyue:0': return fallback.replace('18%／14%',`${pct(effect.shieldHealth)}／${pct(effect.allyShield)}`)
    case 'pei-zhenyue:1': return `至少两层岩势可用，造成 ${pct(damagePercent)} 攻击伤害，每消耗一层追加 ${pct(perMark)}。`
    case 'pei-zhenyue:2': return `${rounds} 轮内为指定队友分担下一次直伤的 ${pct(effect.cover)}。`
    case 'xie-guanxing:0': return fallback.replace('118%',pct(effect.assist))
    case 'xie-guanxing:1': return `削弱敌人下一击：普通敌人 ${pct(effect.weaken)}，首领 ${pct(effect.bossWeaken)}。`
    case 'xie-guanxing:2': return `使一位队友上次施放的技能冷却缩短 ${effect.hasteRounds} 轮。`
    default: return fallback.replace(/(112|84|115|100)% 攻击/,`${pct(damagePercent)} 攻击`).replace(/(9|8)% 的护盾/,`${pct(effect.shieldHealth)} 的护盾`)
  }
}

function configuredSkill(skill) {
  const {id, effect} = skill
  skill.cooldown = tune('skills',id,'cooldown',skill.cooldown,{min:1,max:99,integer:true})
  skill.spiritCost = tune('skills',id,'spiritCost',skill.spiritCost,{min:1,max:100,integer:true})
  for (const [key,value] of Object.entries(effect)) {
    if (typeof value !== 'number' || (effect.mode && key==='damagePercent')) continue
    const count = ['rounds','ticks','layers','hasteRounds'].includes(key) || (key==='b' && ['swordBuild','arrayAssist','arrayCap'].includes(effect.mode)) || (key==='a' && effect.mode==='arrayHaste')
    const fraction = ['bypassShield','defenseDown','cover','suppression','weaken','bossWeaken'].includes(key) || (key==='b' && ['medicine','remedy','teamRemedy','rescue','swordBreak','arrayWeaken'].includes(effect.mode)) || (key==='a' && ['guardCover','arrayWeaken'].includes(effect.mode))
    effect[key] = tune('skills',id,key,value,{min:count?1:.001,max:fraction?1:count?12:20,integer:count})
  }
  if (effect.mode && effect.damagePercent) effect.damagePercent = effect.a
  const custom=tune('skills',id,'description',skill.description)
  skill.description = custom===skill.description ? effectDescription(id,effect,skill.description) : custom
  return skill
}

export function syncHeroSkills(member, previousRealm = -1) {
  const { templateId } = member
  const heroIndex = HEROES.findIndex(hero => hero.id === templateId)
  const descriptions = earlyDescriptions[heroIndex]
  const late = advancedSkills[templateId]
  const all = [...EARLY_SKILLS[templateId], ...late.map(([name, cooldown, mode, a, b]) => {
    const attack = mode.startsWith('sword') || mode.startsWith('fire') || ['guardSpend', 'guardCap'].includes(mode)
    return [name, cooldown, { mode, a, b, ...(attack ? { damagePercent: a } : {}) }, advancedEffectText[mode](a, b)]
  })]
  const progress = member.heroProgression
  const isShen = templateId === 'shen-zhaoxue'
  const [extraTier, extraName, extraCooldown, extraEffect, extraText] = EXTRA_ACTIVES[templateId]
  const spiritCosts = EARLY_SPIRIT_COSTS[templateId]
  const extraId = `${templateId}:extra`
  const previouslyKnown = new Set(member.skills?.map(skill => skill.id))
  const activeSkill = (id, name, cooldown, effect, description, heroTier, spiritCost) => ({
    id,
    type: 'active',
    name,
    description,
    cooldown,
    spiritCost,
    effect: { ...effect },
    category: effect.damagePercent ? 'attack' : effect.healHealth ? 'heal' : effect.shieldHealth ? 'shield' : 'buff',
    heroTier
  })
  const actives = all.map(([name, cooldown, effect, text], index) => {
    const tier = starterCasts.has(`${templateId}:${index}`) ? 0 : index
    const spiritCost = index < 3 ? spiritCosts[index] : 22 + 2 * Math.floor((index - 3) / 2)
    return activeSkill(`${templateId}:${index}`, name, cooldown, effect, text || descriptions[index], tier, spiritCost)
  })
  actives.splice(isShen ? 2 : 1, 0, activeSkill(extraId, extraName, extraCooldown, extraEffect, extraText, extraTier, spiritCosts[3]))
  member.skills = actives.filter(skill => skill.heroTier <= progress.unlockedRealm).map(configuredSkill)
  member.skills.push(...knownOrbs(member))
  const unlocked = new Set(member.skills.map(skill => skill.id))
  member.equippedSkills = (member.equippedSkills || []).slice(0, SKILL_SLOT_COUNT).map(id => unlocked.has(id) ? id : null)
  for (const skill of member.skills) {
    if (skill.effect.orb) continue
    // On load, fill an empty slot for newly added skills once. Resyncs must
    // respect skills intentionally unequipped after the player learned them.
    const addedToSave = previousRealm === progress.unlockedRealm && !previouslyKnown.has(skill.id) &&
      (skill.id === extraId || starterCasts.has(skill.id))
    if ((!addedToSave && skill.heroTier <= previousRealm) || member.equippedSkills.includes(skill.id)) continue
    const free = member.equippedSkills.indexOf(null)
    if (free >= 0) member.equippedSkills[free] = skill.id
    else if (member.equippedSkills.length < SKILL_SLOT_COUNT) member.equippedSkills.push(skill.id)
  }
  const allPassives = [...earlyPassives[member.templateId], ...late.flatMap(row => row.slice(-2))]
  const passives = allPassives.slice(0, 2 * (progress.unlockedRealm + 1)).map((name, index) => {
    const tier = Math.floor(index / 2)
    const skill = all[tier][0]
    const description = tier < 3 ? descriptions[index + 3] : index % 2 === 0
      ? `「${skill}」的主要效果增强：直伤、协击、治疗或成盾提高 12%；削弱额外 3 个百分点（首领上限 25%）；定向缩短冷却改为两轮。`
      : `每战第一次施放「${skill}」后，其冷却缩短一轮。`
    const natalText = ['转生后首个点寒额外叠两痕。', '转生后首个灼烧多跳两次。', '转生后望诊的疗量加成提高至 28%。', '转生后开战护盾提高至 13%。', '转生后首阵额外延长两轮。']
    const bonus=passiveBonus(`${member.templateId}:p${index}`,name,late[tier-3]?.[2],index)
    return { id: `${member.templateId}:p${index}`, name, type: 'passive', category: 'buff', heroTier: tier, bonus,
      description: tune('passives',`${member.templateId}:p${index}`,'description',description) + (index === 0 && progress.natalBranch ? ` ${natalText[heroIndex]}` : '') }
  })
  for (const skill of member.skills) {
    if (skill.heroTier >= 3) skill.passiveNames = late[skill.heroTier - 3].slice(-2)
  }
  member.skills.push(...passives)
  const knownPassiveIds = new Set(passives.map(skill => skill.id))
  member.equippedPassives = Array.isArray(member.equippedPassives)
    ? [...new Set(member.equippedPassives)].filter(id => knownPassiveIds.has(id)).slice(0, 4)
    : passives.slice(0, 4).map(skill => skill.id)
  for (const skill of passives) {
    if (member.equippedPassives.length >= 4) break
    if (skill.heroTier > previousRealm && !member.equippedPassives.includes(skill.id)) member.equippedPassives.push(skill.id)
  }
}

export function normalizeHeroProgression(progress) {
  const level = Math.min(LAST_LEVEL, Math.max(1, Math.floor(Number(progress?.level) || 1)))
  return {
    level,
    unlockedRealm: Math.floor((level - 1) / LEVELS_PER_REALM),
    experience: Math.min(getHeroLevelExperience(level), Math.max(0, Math.floor(Number(progress?.experience) || 0))),
    cycle: Math.max(1, Math.min(9, Math.floor(Number(progress?.cycle) || 1))),
    natalBranch: ['left', 'right', 'third'].includes(progress?.natalBranch) ? progress.natalBranch : null,
    sigils: normalizeHeroSigils(progress?.sigils, level, progress?.cycle),
    talent: level >= 25 && ['origin', 'mastery'].includes(progress?.talent) ? progress.talent : null,
    // P2：45级第二天赋（恒/疾）+ 技能参悟（每技能甲/乙线）
    talent2: level >= 45 && ['heng', 'ji'].includes(progress?.talent2) ? progress.talent2 : null,
    insights: normalizeInsights(progress?.insights),
    highestSkinRealm: progress?.cycle === 2 ? HERO_REALMS.length - 1 : Math.floor((level - 1) / LEVELS_PER_REALM)
  }
}

export const heroSigils = {
  tempo: { name: '息轮', description: '每场首次主动技能冷却缩短一轮。' },
  force: { name: '穿云', description: '主动直击伤害提高 8%。' },
  aid: { name: '承露', description: '职业治疗和护盾额度提高 8%。' },
  opening: { name: '先机', description: '每场开战自身获得 5% 最大气血护盾。' },
  borrow: { name: '借势', description: '合击触发后自身冷却减一，每轮一次。' },
  ember: { name: '余烬', description: '灼烧自然结束时追加一跳 12% 攻击，每轮一次。' },
  coldedge: { name: '寒锋', description: '对防御被削弱目标直击加 10%。' },
  rockheart: { name: '磐心', description: '自身护盾被击破时获得 15% 气血护盾，每场一次。' },
  comrade: { name: '同袍', description: '对队友的治疗与护盾加 6%，对自身降 3%。' },
  startrack: { name: '星轨', description: '星标记与协击阵同时存在时协击伤害加 20%。' },
  bloodthirst: { name: '渴血', description: '直击吸血 5%。' },
  return: { name: '归元', description: '普攻额外恢复 8 点灵力。' }
}

export function getHeroSigilSlots(progress) {
  const cycle = progress.cycle || 1
  if (cycle >= 4) return 5
  if (cycle === 3) return 4
  if (cycle === 2) return 3
  return Number(progress.level >= 19) + Number(progress.level >= 31)
}

export function normalizeHeroSigils(sigils, level, cycle) {
  return (Array.isArray(sigils) ? [...new Set(sigils)].filter(id => Object.hasOwn(heroSigils, id)) : []).slice(0, getHeroSigilSlots({ level, cycle }))
}

const STARTER_STATS = [[19, 125, 18, 26], [17, 116, 15, 24], [12, 146, 20, 21], [11, 194, 32, 15], [15, 133, 19, 23]]
const STAT_KEYS = ['attack', 'health', 'defense', 'speed']
const GROWTH = [1.08, 1.085, 1.08, 1.035]
export const heroBaseAt = (base, growth, level) => Math.round(base * growth ** (level - 1))
const heroCurves = HEROES.map((hero, i) => STAT_KEYS.map((key,j) => [
  tune('heroes',hero.id,key,STARTER_STATS[i][j],{min:1,max:100000,integer:true}),
  tune('heroes',hero.id,key+'Growth',GROWTH[j],{min:1,max:1.3})
]))

export function syncHeroStats(member) {
  const index = HEROES.findIndex(hero => hero.id === member.templateId)
  const progress = member.heroProgression
  member.level = progress.level
  const hero = HEROES[index]
  member.name = hero.name
  member.roleName = member.schoolName = member.profession = hero.profession
  member.description = member.mechanic = hero.mechanic
  member.experience = progress.experience
  member.maxExperience = getHeroLevelExperience(progress.level)
  member.baseStats = Object.fromEntries(STAT_KEYS.map((key, stat) => [key,
    heroBaseAt(...heroCurves[index][stat],progress.level)
  ]))
}

export function createHeroRoster() {
  return HEROES.map(hero => {
    const member = {
      ...hero,
      id: `hero:${hero.id}`,
      templateId: hero.id,
      schoolName: hero.profession,
      roleName: hero.profession,
      description: hero.mechanic,
      star: 5,
      equippedArtifacts: {},
      equippedSkills: [],
      heroProgression: createHeroProgression()
    }
    syncHeroStats(member)
    syncHeroSkills(member)
    return member
  })
}

export function createHeroProgression() {
  return { level: 1, experience: 0, unlockedRealm: 0, cycle: 1 }
}

export function getHeroRealm(progress) {
  return HERO_REALMS[progress.unlockedRealm]
}

const xpBase = tune('growth','realm','xpBase',100,{min:1,max:100000,integer:true})
const xpGrowth = tune('growth','realm','xpGrowth',1.15,{min:1,max:1.35})
export function getHeroLevelExperience(level) {
  return Math.floor(xpBase * xpGrowth ** (level - 1))
}

// 停在本境末级并允许存满一次经验。超出的修为由调用方留在公共池。
export function gainHeroExperience(progress, amount) {
  let remaining = Math.floor(amount)
  if (!Number.isSafeInteger(remaining) || remaining <= 0) return 0
  const original = remaining
  const cap = (progress.unlockedRealm + 1) * LEVELS_PER_REALM
  while (remaining > 0) {
    const required = getHeroLevelExperience(progress.level)
    const applied = Math.min(remaining, required - progress.experience)
    remaining -= applied
    progress.experience += applied
    if (progress.experience < required || progress.level >= cap) break
    progress.level++
    progress.experience = 0
  }
  return original - remaining
}

export function breakthroughHero(progress) {
  if (progress.level !== (progress.unlockedRealm + 1) * LEVELS_PER_REALM
    || progress.level >= LAST_LEVEL
    || progress.experience < getHeroLevelExperience(progress.level)) return false
  progress.unlockedRealm++
  progress.highestSkinRealm = Math.max(progress.highestSkinRealm || 0, progress.unlockedRealm)
  progress.level++
  progress.experience = 0
  return true
}

export function ascendGoldenImmortal(progress, branch) {
  if (progress.level !== LAST_LEVEL || progress.unlockedRealm !== HERO_REALMS.length - 1
    || progress.experience < getHeroLevelExperience(LAST_LEVEL)
    || progress.cycle !== 1 || !['left', 'right'].includes(branch)) return false
  Object.assign(progress, createHeroProgression(), {
    cycle: 2,
    natalBranch: branch,
    sigils: normalizeHeroSigils(progress.sigils, 1, 2),
    talent: null,
    highestSkinRealm: HERO_REALMS.length - 1
  })
  return true
}
