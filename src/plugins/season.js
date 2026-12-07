// 周常赛季（P3·附录G）：8周一季，合体境解锁。每周轮换2张本周天命+5个周常任务，完成得天命印。
// 天命印周获取上限60枚。赛季结束天命印清零，外观进常驻兑换（价格上浮50%）。
export const SEASON_WEEKS = 8
export const WEEKLY_OMEN_CAP = 60

// 心魔塔里程碑（永久奖励，每周按当周最佳层数重发已达成档位；称号/立绘框一次性）
export const TOWER_MILESTONES = [
  { floor: 10, spiritStones: 50000, comboPage: 2 },
  { floor: 20, phantomCrystals: 50, insightPage: 5 },
  { floor: 30, comboPage: 3, omenMarks: 10 },
  { floor: 40, insightPage: 8, craftCurrency: 2 },
  { floor: 50, comboPage: 4, title: '心魔克星' },
  { floor: 60, insightPage: 10, omenMarks: 15 },
  { floor: 70, comboPage: 5, petShard: 5 },
  { floor: 80, insightPage: 12, immortalEquip: 1 },
  { floor: 90, comboPage: 6, omenMarks: 20 },
  { floor: 100, reincarnationFruit: 1, title: '心魔不侵', portraitFrame: true }
]

// 周常五任务（每周一刷新）+ 周全勤
export const WEEKLY_TASKS = [
  { id: 'idle100', name: '完成挂机遇遇100场', target: 100, reward: 8, track: 'idleBattles' },
  { id: 'shadow3', name: '道影挑战胜利3次', target: 3, reward: 8, track: 'shadowWins' },
  { id: 'tower20', name: '心魔塔推进20层', target: 20, reward: 8, track: 'towerFloors' },
  { id: 'combo50', name: '合击累计触发50次', target: 50, reward: 8, track: 'comboTriggers' },
  { id: 'build1', name: '完成一次参悟或转生', target: 1, reward: 8, track: 'buildActions' }
]
export const WEEKLY_FULL_BONUS = 10

// 赛季商店（天命印计价；周/季限购）
export const SEASON_SHOP = [
  { id: 'comboPage', name: '合击残页', price: 8, weeklyLimit: 2, grant: { comboPage: 1 } },
  { id: 'insightPage', name: '悟道残章', price: 4, weeklyLimit: 5, grant: { insightPage: 1 } },
  { id: 'reincarnationFruit', name: '轮回道果', price: 40, seasonLimit: 1, grant: { reincarnationFruit: 1 } },
  { id: 'skin', name: '限定外观', price: 60, seasonLimit: 1, grant: { skin: 1 }, cosmetic: true },
  { id: 'frame', name: '立绘框', price: 30, seasonLimit: 1, grant: { frame: 1 }, cosmetic: true }
]

export function normalizeSeasonState(state) {
  return {
    season: Math.max(1, Math.floor(Number(state?.season) || 1)),
    week: Math.max(1, Math.min(SEASON_WEEKS, Math.floor(Number(state?.week) || 1))),
    omenMarks: Math.max(0, Math.floor(Number(state?.omenMarks) || 0)),
    weeklyGained: Math.max(0, Math.floor(Number(state?.weeklyGained) || 0)),
    progress: state?.progress && typeof state.progress === 'object' ? { ...state.progress } : {},
    claimed: Array.isArray(state?.claimed) ? [...state.claimed] : [],
    purchases: state?.purchases && typeof state.purchases === 'object' ? { ...state.purchases } : {},
    bestTowerFloor: Math.max(0, Math.floor(Number(state?.bestTowerFloor) || 0)),
    milestonesClaimed: Array.isArray(state?.milestonesClaimed) ? [...state.milestonesClaimed] : [],
    weeklyOmens: Array.isArray(state?.weeklyOmens) ? [...state.weeklyOmens] : []
  }
}

// 增加周常进度（track 累计），返回是否跨阈值
export function addSeasonProgress(state, track, amount = 1) {
  const s = normalizeSeasonState(state)
  s.progress[track] = (s.progress[track] || 0) + amount
  return s
}

// 领取某周常任务奖励（受周上限60约束）
export function claimWeeklyTask(state, taskId) {
  const s = normalizeSeasonState(state)
  const task = WEEKLY_TASKS.find(t => t.id === taskId)
  if (!task) return { state: s, ok: false, reason: '任务不存在' }
  if (s.claimed.includes(taskId)) return { state: s, ok: false, reason: '已领取' }
  if ((s.progress[task.track] || 0) < task.target) return { state: s, ok: false, reason: '进度未达成' }
  const gain = Math.min(task.reward, WEEKLY_OMEN_CAP - s.weeklyGained)
  if (gain <= 0) return { state: s, ok: false, reason: '本周天命印已达上限' }
  s.omenMarks += gain
  s.weeklyGained += gain
  s.claimed.push(taskId)
  // 周全勤
  if (WEEKLY_TASKS.every(t => s.claimed.includes(t.id)) && !s.claimed.includes('full')) {
    const bonus = Math.min(WEEKLY_FULL_BONUS, WEEKLY_OMEN_CAP - s.weeklyGained)
    s.omenMarks += bonus
    s.weeklyGained += bonus
    s.claimed.push('full')
  }
  return { state: s, ok: true, gain }
}

// 商店兑换
export function buySeasonShop(state, itemId) {
  const s = normalizeSeasonState(state)
  const item = SEASON_SHOP.find(i => i.id === itemId)
  if (!item) return { state: s, ok: false, reason: '商品不存在' }
  const bought = s.purchases[itemId] || 0
  const limit = item.weeklyLimit || item.seasonLimit || Infinity
  if (bought >= limit) return { state: s, ok: false, reason: '已达限购' }
  if (s.omenMarks < item.price) return { state: s, ok: false, reason: '天命印不足' }
  s.omenMarks -= item.price
  s.purchases[itemId] = bought + 1
  return { state: s, ok: true, grant: item.grant }
}

// 周重置：清空周常进度/领取/周限购/周获取计数，轮换本周天命，周+1（满8周进新赛季）
export function advanceSeasonWeek(state, weeklyOmens = []) {
  const s = normalizeSeasonState(state)
  s.week += 1
  if (s.week > SEASON_WEEKS) { s.week = 1; s.season += 1; s.omenMarks = 0; s.purchases = {} }
  s.progress = {}
  s.claimed = []
  s.weeklyGained = 0
  s.weeklyOmens = weeklyOmens
  // 周限购重置（保留季限购）
  for (const item of SEASON_SHOP) if (item.weeklyLimit) delete s.purchases[item.id]
  return s
}

// 按当周最佳层数发放已达成里程碑（称号/立绘框/道果一次性）
export function claimTowerMilestones(state, bestFloor) {
  const s = normalizeSeasonState(state)
  s.bestTowerFloor = Math.max(s.bestTowerFloor, bestFloor)
  const grants = []
  for (const m of TOWER_MILESTONES) {
    if (s.bestTowerFloor < m.floor) continue
    const key = `m${m.floor}`
    const oneTime = m.title || m.portraitFrame || m.reincarnationFruit
    if (oneTime && s.milestonesClaimed.includes(key)) continue
    grants.push(m)
    if (oneTime) s.milestonesClaimed.push(key)
  }
  return { state: s, grants }
}