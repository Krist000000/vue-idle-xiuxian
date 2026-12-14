// 邪修乱入：旧版女性弟子的 skin3~5 立绘作为战斗中乱入的邪修敌人。
// 规则（用户指定）：
//   - 只用旧版女性弟子（char_001~050 中排除 10 位男性），五主角（hero: 前缀）不作邪修。
//   - 立绘仅取 skin3~5（不超过该角色实际拥有的皮肤数）。
// 强度与触发参数见 EVIL_INTRUDER_CONFIG；战斗实体构建在 useIdleSystem.createEvilIntruderEnemy。
import { characterList, skinMap, getCharacterSkinUrl } from './characters.js'

// 游戏内确认的 10 位男性角色（与皮肤商店男性排除名单一致），其余旧版角色视为女性弟子。
export const EVIL_INTRUDER_MALE_IDS = [
  'char_014', // 逆鳞
  'char_017', // 裂魂
  'char_018', // 磐石
  'char_019', // 焚天
  'char_039', // 杀生佛
  'char_041', // 太虚剑帝
  'char_043', // 九阳炎皇
  'char_048', // 洪荒兽神
  'char_049', // 十殿阎罗
  'char_050'  // 永夜天尊
]

export const EVIL_INTRUDER_CONFIG = {
  chance: 0.08,      // 每场非 BOSS 挂机遭遇的乱入概率
  minDifficulty: 2,  // 试炼档起才可能乱入，避免新手期被精英级邪修碾压
  intrudeRound: 2,   // 第 2 回合杀入（乱入＝战斗已开始后的敌方增援）
  skinRange: [3, 5]  // 仅用 skin3~5 立绘
}

const maleSet = new Set(EVIL_INTRUDER_MALE_IDS)

// 候选池：女性旧版弟子（非男性、非五主角）且拥有至少 skin3。
export function evilIntruderPool() {
  const lo = EVIL_INTRUDER_CONFIG.skinRange[0]
  return characterList.filter(c =>
    !maleSet.has(c.id) &&
    !String(c.id).startsWith('hero:') &&
    (skinMap[c.id] || 0) >= lo
  )
}

// 随机选一名女性弟子 + 随机 skin3~5（不超过该角色实际皮肤数）。
// 返回 { character, skin, portraitUrl }；无候选或立绘缺失时返回 null。
export function pickEvilIntruder() {
  const pool = evilIntruderPool()
  if (!pool.length) return null
  const character = pool[Math.floor(Math.random() * pool.length)]
  const count = skinMap[character.id] || 0
  const [lo, hi] = EVIL_INTRUDER_CONFIG.skinRange
  const max = Math.min(hi, count)
  if (max < lo) return null
  const skin = lo + Math.floor(Math.random() * (max - lo + 1))
  const portraitUrl = getCharacterSkinUrl({ id: character.id }, skin)
  if (!portraitUrl) return null
  return { character, skin, portraitUrl }
}