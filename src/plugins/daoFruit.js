// 道果树（P3·附录E）：账号级永久加点，攻守辅缘四系各5节点。
// 每系：2基础(各1点) + 2进阶互斥(各2点) + 1终结(3点，需本系已投≥3点)。点满四系需28点。
// 效果全队生效，单节点强度≤3分。mod 形与战斗聚合一致。
export const DAO_FRUIT_TREE = [
  // 攻
  { id: 'ruifeng', school: '攻', name: '锐锋', cost: 1, tier: 'base', desc: '全队攻击+2%', mods: { attackMult: 1.02 } },
  { id: 'huixin', school: '攻', name: '会心', cost: 1, tier: 'base', desc: '全队暴击率+2%', mods: { critRateAdd: 0.02 } },
  { id: 'pojun', school: '攻', name: '破军', cost: 2, tier: 'adv', exclusive: 'mianyan', desc: '全队直击伤害+3%', mods: { damageMult: 1.03 } },
  { id: 'mianyan', school: '攻', name: '绵焰', cost: 2, tier: 'adv', exclusive: 'pojun', desc: '灼烧与持续伤害+4%', mods: { burnRatioMult: 1.04 } },
  { id: 'jianxin', school: '攻', name: '剑心', cost: 3, tier: 'final', desc: '全队暴击伤害+5%', mods: { critDamageAdd: 0.05 } },
  // 守
  { id: 'houtu', school: '守', name: '厚土', cost: 1, tier: 'base', desc: '全队气血+2%', mods: { healthMult: 1.02 } },
  { id: 'jianbi', school: '守', name: '坚壁', cost: 1, tier: 'base', desc: '全队防御+2%', mods: { defenseMult: 1.02 } },
  { id: 'budong', school: '守', name: '不动', cost: 2, tier: 'adv', exclusive: 'liuzhuan', desc: '全队最终减伤+3%', mods: { finalReduceAdd: 0.03 } },
  { id: 'liuzhuan', school: '守', name: '流转', cost: 2, tier: 'adv', exclusive: 'budong', desc: '全队护盾额度+4%', mods: { shieldMult: 1.04 } },
  { id: 'shanjun', school: '守', name: '山君', cost: 3, tier: 'final', desc: '护盾上限+3个百分点', mods: { shieldCapAdd: 0.03 } },
  // 辅
  { id: 'renxin', school: '辅', name: '仁心', cost: 1, tier: 'base', desc: '治疗量+2%', mods: { healMult: 1.02 } },
  { id: 'ziyang', school: '辅', name: '滋养', cost: 1, tier: 'base', desc: '受疗+2%', mods: { healTakenMult: 1.02 } },
  { id: 'tonglu', school: '辅', name: '同露', cost: 2, tier: 'adv', exclusive: 'changchun', desc: '净化与护盾效果+4%', mods: { shieldMult: 1.04, cleanseMult: 1.04 } },
  { id: 'changchun', school: '辅', name: '长春', cost: 2, tier: 'adv', exclusive: 'tonglu', desc: '持续治疗跳数+1', mods: { burnTicksDelta: 1 } },
  { id: 'yaowang', school: '辅', name: '药王', cost: 3, tier: 'final', desc: '治疗溢出的20%转为护盾', mods: { flags: { overflowToShield: 0.2 } } },
  // 缘
  { id: 'juling', school: '缘', name: '聚灵', cost: 1, tier: 'base', desc: '灵力回复每轮+1', mods: { spiritRegenAdd: 1 } },
  { id: 'fuyuan', school: '缘', name: '福缘', cost: 1, tier: 'base', desc: '掉落率+2%', mods: { dropRateAdd: 0.02 } },
  { id: 'tianming', school: '缘', name: '天命', cost: 2, tier: 'adv', exclusive: 'jiyuan', desc: '天命奖励倍率+10%', mods: { omenRewardMult: 1.10 } },
  { id: 'jiyuan', school: '缘', name: '机缘', cost: 2, tier: 'adv', exclusive: 'tianming', desc: '机缘高收益选项出现率+10个百分点', mods: { encounterHighBias: 0.10 } },
  { id: 'daolv', school: '缘', name: '道侣', cost: 3, tier: 'final', desc: '合击每场触发上限+1', mods: { comboCapAdd: 1 } }
]
export const DAO_FRUIT_MAP = Object.fromEntries(DAO_FRUIT_TREE.map(n => [n.id, n]))
export const DAO_FRUIT_SCHOOLS = ['攻', '守', '辅', '缘']

export function normalizeDaoFruitState(state) {
  const nodes = Array.isArray(state?.nodes) ? [...new Set(state.nodes)].filter(id => DAO_FRUIT_MAP[id]) : []
  return { points: Math.max(0, Math.floor(Number(state?.points) || 0)), nodes }
}

export function schoolInvested(nodes, school) {
  return nodes.filter(id => DAO_FRUIT_MAP[id]?.school === school).reduce((sum, id) => sum + DAO_FRUIT_MAP[id].cost, 0)
}

// 校验某节点可否加点：余额足够、互斥未占、终结需本系≥3点
export function canAllocate(state, nodeId) {
  const node = DAO_FRUIT_MAP[nodeId]
  if (!node) return { ok: false, reason: '节点不存在' }
  const s = normalizeDaoFruitState(state)
  if (s.nodes.includes(nodeId)) return { ok: false, reason: '已点亮' }
  if (s.points < node.cost) return { ok: false, reason: '道果点不足' }
  if (node.exclusive && s.nodes.includes(node.exclusive)) return { ok: false, reason: `与「${DAO_FRUIT_MAP[node.exclusive].name}」互斥` }
  if (node.tier === 'final' && schoolInvested(s.nodes, node.school) < 3) return { ok: false, reason: '需本系已投入不少于3点' }
  return { ok: true }
}

export function allocateDaoFruit(state, nodeId) {
  const check = canAllocate(state, nodeId)
  if (!check.ok) return { state: normalizeDaoFruitState(state), ...check }
  const s = normalizeDaoFruitState(state)
  s.nodes.push(nodeId)
  s.points -= DAO_FRUIT_MAP[nodeId].cost
  return { state: s, ok: true, reason: `已点亮「${DAO_FRUIT_MAP[nodeId].name}」` }
}

// 聚合全队 mod（乘区相乘、加区相加、flags 合并）
export function aggregateDaoFruitMods(nodes) {
  const out = { flags: {} }
  const multKeys = ['attackMult', 'healthMult', 'defenseMult', 'damageMult', 'burnRatioMult', 'shieldMult', 'healMult', 'healTakenMult', 'cleanseMult', 'omenRewardMult']
  const addKeys = ['critRateAdd', 'critDamageAdd', 'finalReduceAdd', 'shieldCapAdd', 'spiritRegenAdd', 'dropRateAdd', 'encounterHighBias', 'comboCapAdd', 'burnTicksDelta']
  for (const id of nodes || []) {
    const m = DAO_FRUIT_MAP[id]?.mods
    if (!m) continue
    for (const k of multKeys) if (m[k] != null) out[k] = (out[k] ?? 1) * m[k]
    for (const k of addKeys) if (m[k] != null) out[k] = (out[k] || 0) + m[k]
    if (m.flags) for (const [k, v] of Object.entries(m.flags)) out.flags[k] = typeof v === 'boolean' ? true : Math.max(out.flags[k] || 0, v)
  }
  return out
}