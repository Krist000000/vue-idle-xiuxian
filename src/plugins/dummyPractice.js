// 大木桩演武：自由测试人物技能特效与数值的训练场。
// 木桩特性：近乎无限气血、零攻击（永久眩晕）、零防御零闪避——伤害数字即真实输出。
// 战斗走 executeRound 的 encounter 覆盖通道，不占用挂机 currentEncounter，不发放任何奖励。
import { CombatEntity } from './combat.js'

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