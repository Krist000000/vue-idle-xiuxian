// 大木桩演武：自由测试人物技能特效与数值的训练场。
// 木桩特性：近乎无限气血、零攻击（永久眩晕）、零防御零闪避——伤害数字即真实输出。
// 战斗走 executeRound 的 encounter 覆盖通道，不占用挂机 currentEncounter，不发放任何奖励。
import { CombatEntity } from './combat.js'
import { HEROES, createHeroRoster, syncHeroSkills, syncHeroStats } from './heroProgression.js'
import { gems } from './orbit.js'
import { ultimates, RAGE_MAX } from './rage.js'

export const demonstrations = ['御剑五连','焚夜引爆','万毒回春','玄武防反','星灵追阵']
const trialChains = [
  ['照影', '穿霜', '折雪', '万痕归鞘', '无垠一剑'],
  ['朱签', '飞烛', '流霞火书', '天炉封印', '万灯照劫'],
  ['青针', '枯藤刺', '返照金丹', '蚀骨散', '雾隐千毒'],
  ['立山', '叩关', '镇崖', '断岭', '不动金关'],
  ['照星', '星弹', '彗星坠', '七星落', '九霄神雷'],
]
export const signatures = trialChains.map(chain => chain[chain.length - 1])
export const singleTrials = [
  { id:'shen-zhaoxue:1', name:'回锋', setup:'起手两层剑痕' },
  { id:'shen-zhaoxue:2', name:'穿霜', setup:'起手一层剑痕，命中减防' },
  { id:'zhu-hongling:1', name:'百灯焚', setup:'预置朱签、封炉两层灼烧' },
  { id:'zhu-hongling:2', name:'封炉', setup:'命中灼烧并抑疗' },
  { id:'wen-qingheng:0', name:'回春引', setup:'治疗半血队友', allies:1, health:.5 },
  { id:'wen-qingheng:extra', name:'护脉', setup:'为八成气血的队友施加护盾', allies:1, health:.8 },
  { id:'pei-zhenyue:0', name:'立山', setup:'自身和队友获得护盾', allies:1 },
  { id:'pei-zhenyue:extra', name:'叩关', setup:'命中后自身获得护盾' },
  { id:'xie-guanxing:0', name:'落枢', setup:'布阵后由队友主动攻击触发协击', allies:1 },
  { id:'xie-guanxing:extra', name:'照星', setup:'命中后标记木桩' },
  ...HEROES.map(({id})=>({id:`rage:${id}`,ultimate:true,name:ultimates[id].name,setup:`满怒 · ${ultimates[id].effect}`,
    allies:['wen-qingheng','pei-zhenyue'].includes(id)?2:0, health:id==='wen-qingheng'?.5:1}))
].map(s => ({ ...s, hero:HEROES.find(h => s.id.startsWith(h.id + ':') || s.id===`rage:${h.id}`) }))

export function prepareSingleTrial(id, prepare) {
  const { hero, ultimate, allies=0, health=1 } = singleTrials.find(s => s.id === id)
  const roster = createHeroRoster()
  const member = roster.find(m => m.templateId === hero.id)
  if (!ultimate) member.equippedSkills = [id]
  const team = [member,...roster.filter(m=>m!==member).slice(0,allies)]
  const enc = prepare(team)
  const player = enc.players[0]
  enc.forcedActions = Object.fromEntries(team.map(m=>[m.id,'skip']))
  for (const ally of enc.players) {
    if (ally!==player || ultimate) ally.currentHealth=Math.floor(ally.stats.maxHealth*health)
  }
  if (ultimate) {
    player.rage = {value:RAGE_MAX,queued:true}
    return enc
  }
  if (id==='xie-guanxing:0') {
    player.stats.speed=enc.players[1].stats.speed+1
    enc.forcedActions[team[1].id]='shen-zhaoxue:0'
  }
  if (id === 'shen-zhaoxue:2') player.practiceMarks = 1
  if (id === 'zhu-hongling:1') {
    player.practiceBurns = ['zhu-hongling:0','zhu-hongling:2'].map(key => member.skills.find(s => s.id === key).effect)
  }
  enc.forcedActions[member.id] = id
  return enc
}
export function schoolTrial(index) {
  const m=createHeroRoster()[index]
  Object.assign(m.heroProgression,{level:60,unlockedRealm:9})
  m.heroSkin=0
  m.orbRanks=Object.fromEntries(gems.map(g=>[g.id,1]))
  m.orbitWins=25
  const start=index*30+10
  m.orbit={nodes:Array.from({length:10},(_,i)=>start+i),links:{}}
  if(index===4)m.orbit.nodes=[start,...m.orbit.nodes.map(n=>n+10)]
  syncHeroStats(m);syncHeroSkills(m)
  m.equippedSkills = trialChains[index].map(name => m.skills.find(skill => skill.name === name).id)
  if(index!==0)m.orbit.links[m.equippedSkills[m.equippedSkills.length - 1]]=['link:0','link:1','link:6','link:8','link:38']
  return m
}

// 独立试用角色，技能、编排和数值均不写入玩家仓库。
export function createSwordTrial() {
  const shen = createHeroRoster().find(hero => hero.templateId === 'shen-zhaoxue')
  shen.heroProgression.unlockedRealm = 9
  syncHeroSkills(shen)
  shen.equippedSkills = ['照影', '穿霜', '折雪', '万痕归鞘', '无垠一剑'].map(name => shen.skills.find(skill => skill.name === name).id)
  return shen
}

export const DUMMY_NAME = '大木桩'
export const DUMMY_MAX_HP = 9_999_999_999

export function createDummyEnemy() {
  const enemy = new CombatEntity(DUMMY_NAME, 1, {
    maxHealth: DUMMY_MAX_HP,
    damage: 0,
    defense: 0,
    speed: 0,
    dodgeRate: 0,
    critResist: 0,
    comboResist: 0
  }, '演武场')
  enemy.tier = 'normal'
  // CombatStats 的旧版默认值会用 5% 闪避和 5 防御替换传入的 0。
  Object.assign(enemy.stats, { damage: 0, defense: 0, speed: 0, dodgeRate: 0 })
  enemy.arena = './training-pillar.svg'
  // 永久眩晕：木桩永不行动，队伍不会掉血
  enemy.addBuff({ type: 'stun', value: 0, duration: 9999, source: DUMMY_NAME })
  return enemy
}

// 强敌模式：把木桩伪装成精英，用于在演武场验证连招编排的触发
export function setDummyStrongMode(encounter, strong) {
  if (!encounter?.enemy) return
  encounter.enemy.tier = strong ? 'elite' : 'normal'
  if (encounter.enemyData) encounter.enemyData.isElite = Boolean(strong)
}
