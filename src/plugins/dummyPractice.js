// 大木桩演武：自由测试人物技能特效与数值的训练场。
// 木桩特性：近乎无限气血、零攻击（永久眩晕）、零防御零闪避——伤害数字即真实输出。
// 战斗走 executeRound 的 encounter 覆盖通道，不占用挂机 currentEncounter，不发放任何奖励。
import { CombatEntity } from './combat.js'
import { createHeroRoster, syncHeroSkills, syncHeroStats } from './heroProgression.js'
import { gems } from './orbit.js'

export const demonstrations = ['御剑五连','焚夜引爆','万毒回春','玄武防反','星灵追阵']
const trialChains = [
  ['照影', '穿霜', '折雪', '万痕归鞘', '无垠一剑'],
  ['朱签', '飞烛', '流霞火书', '天炉封印', '万灯照劫'],
  ['青针', '枯藤刺', '返照金丹', '蚀骨散', '雾隐千毒'],
  ['立山', '叩关', '镇崖', '断岭', '不动金关'],
  ['照星', '星弹', '彗星坠', '七星落', '九霄神雷'],
]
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
  if(index!==0)m.orbit.links[m.equippedSkills.at(-1)]=['link:0','link:1','link:6','link:8','link:38']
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
