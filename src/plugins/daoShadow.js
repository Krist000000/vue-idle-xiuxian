// 道影镜像战（P2）：道影使用玩家未选的本命分支，携带两枚随机刻印，技能境界与玩家持平。
// 三档难度：试（掉职业装）/ 劫（加掉悟道残章1~2）/ 灭（加掉合击残页1~2）。
import { BRANCH_NAMES, SIGILS_EXT } from './buildDepth.js'

export const SHADOW_DIFFICULTIES = {
  shi: { name: '道影·试', desc: '掉落对应职业装备', statMult: 1.0, bonus: null },
  jie: { name: '道影·劫', desc: '额外掉落悟道残章 1~2 张', statMult: 1.35, bonus: 'insightPage' },
  mie: { name: '道影·灭', desc: '额外掉落合击残页 1~2 张', statMult: 1.8, bonus: 'comboPage' }
}

const SIGIL_KEYS = Object.keys(SIGILS_EXT)

// 计算镜像构筑：未选分支（未二转随机）+ 两枚随机刻印
export function buildMirror(templateId, playerProgression, rng = Math.random) {
  const branches = BRANCH_NAMES[templateId] || []
  const selectedIdx = ['left', 'right', 'third'].indexOf(playerProgression?.natalBranch)
  const cycle = playerProgression?.cycle || 1
  let mirrorIdx
  if (cycle >= 2 && selectedIdx >= 0) {
    // 未选分支中随机
    const others = branches.map((_, i) => i).filter(i => i !== selectedIdx)
    mirrorIdx = others[Math.floor(rng() * others.length)] ?? 0
  } else {
    mirrorIdx = Math.floor(rng() * branches.length)
  }
  // 两枚不重复随机刻印
  const pool = [...SIGIL_KEYS]
  const sigils = []
  for (let i = 0; i < 2 && pool.length; i++) {
    const idx = Math.floor(rng() * pool.length)
    sigils.push(pool.splice(idx, 1)[0])
  }
  return {
    branch: branches[mirrorIdx] || null,
    branchKey: ['left', 'right', 'third'][mirrorIdx],
    sigils,
    realm: playerProgression?.unlockedRealm || 0
  }
}

// 难度额外掉落（劫/灭），返回 {insightPage?, comboPage?}
export function shadowBonusDrop(difficulty, rng = Math.random) {
  const def = SHADOW_DIFFICULTIES[difficulty] || SHADOW_DIFFICULTIES.shi
  if (!def.bonus) return {}
  const amount = 1 + (rng() < 0.5 ? 1 : 0)
  return { [def.bonus]: amount }
}

export function normalizeShadowDifficulty(value) {
  return SHADOW_DIFFICULTIES[value] ? value : 'shi'
}