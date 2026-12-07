// 九转轮回（P3）：转生上限2→9。每转需金仙60级满经验+轮回道果1枚。
// 重置等级/境界/两段天赋，保留皮肤/专属装备/合击解锁/参悟图鉴/刻印解锁/道果树。
// 每转+3道果点、刻印槽+1（4转封顶5槽）、称号立绘框。3转起每转圆满经验+20%。
export const CYCLE_MAX = 9
export const CYCLE_TITLES = { 3: '真人', 5: '天仙', 7: '道君', 9: '道祖' }

// 第N转所需圆满经验倍率（1→2维持现状，3转起每转+20%）
export function cycleExpMult(cycle) {
  return cycle >= 3 ? 1 + 0.2 * (cycle - 2) : 1
}

// 轮回·N转修饰档（3转起解锁）：敌人属性×(1+0.5N)，掉落×(1+0.3N)
export function reincarnationModifier(cycle) {
  if (cycle < 3) return null
  return { name: `轮回·${cycle}转`, enemyMult: 1 + 0.5 * cycle, dropMult: 1 + 0.3 * cycle }
}

export function canReincarnate(progress, daoFruitItems) {
  if (!progress) return { ok: false, reason: '角色不存在' }
  const cycle = progress.cycle || 1
  if (cycle >= CYCLE_MAX) return { ok: false, reason: '已九转圆满' }
  if (progress.level < 60) return { ok: false, reason: '需金仙六十级' }
  if ((daoFruitItems || 0) < 1) return { ok: false, reason: '需轮回道果一枚' }
  return { ok: true }
}

// 执行转生：返回新progress与奖励（道果点+3、称号）。保留insights/sigils，重置天赋与分支以便重选。
export function reincarnate(progress) {
  const cycle = (progress.cycle || 1) + 1
  const next = {
    ...progress,
    cycle,
    level: 1,
    experience: 0,
    unlockedRealm: 0,
    talent: null,
    talent2: null,
    natalBranch: null,
    insights: progress.insights || {},
    sigils: progress.sigils || []
  }
  return {
    progress: next,
    daoFruitPoints: 3,
    title: CYCLE_TITLES[cycle] || null,
    sigilSlots: cycle >= 4 ? 5 : cycle + 1
  }
}