// 心魔塔（策划案第三章三/附录C）：100层roguelike，每3层祝福三选一，每10层心魔BOSS。
// 祝福仅塔内生效，同名可叠加。祝福聚合为战斗修饰，注入 createHeroCombat。
export const BLESSINGS = [
  { id: 'swordwill', name: '剑意', tier: '凡', cat: '攻', mod: { atkMult: 0.10 } },
  { id: 'addfuel', name: '添薪', tier: '灵', cat: '攻', mod: { burnTicks: 1 } },
  { id: 'eagleeye', name: '鹰眼', tier: '凡', cat: '攻', mod: { critRate: 0.08 } },
  { id: 'blaze', name: '烈炎', tier: '灵', cat: '攻', mod: { critDamage: 0.20 } },
  { id: 'resonance', name: '共鸣', tier: '灵', cat: '攻', mod: { assistMult: 0.30 } },
  { id: 'devourmark', name: '噬痕', tier: '玄', cat: '攻', mod: { swordSpendBonus: 0.08 } },
  { id: 'detonate', name: '爆燃', tier: '玄', cat: '攻', mod: { igniteBonus: 0.10 } },
  { id: 'shieldbreak', name: '破盾', tier: '灵', cat: '攻', mod: { shieldDmgMult: 0.25 } },
  { id: 'execute', name: '斩杀', tier: '仙', cat: '攻', mod: { execute: 0.15 } },
  { id: 'combo', name: '连击', tier: '凡', cat: '攻', mod: { doubleAttack: 0.10 } },
  { id: 'fortify', name: '固垒', tier: '玄', cat: '守', mod: { shieldCapAdd: 0.10 } },
  { id: 'openarray', name: '开阵', tier: '灵', cat: '守', mod: { openingShieldPct: 0.10 } },
  { id: 'sweetrain', name: '甘霖', tier: '凡', cat: '守', mod: { healTakenMult: 0.15 } },
  { id: 'bedrock', name: '磐石', tier: '凡', cat: '守', mod: { defMult: 0.12 } },
  { id: 'counter', name: '回击', tier: '灵', cat: '守', mod: { counterMult: 1.0 } },
  { id: 'mountain', name: '山势', tier: '玄', cat: '守', mod: { rockPerRound: 1 } },
  { id: 'share', name: '分险', tier: '灵', cat: '守', mod: { coverAdd: 0.10 } },
  { id: 'vitality', name: '生机', tier: '凡', cat: '守', mod: { hpMult: 0.15 } },
  { id: 'overflow', name: '溢露', tier: '玄', cat: '辅', mod: { healOverflow: 0.5 } },
  { id: 'pureshield', name: '净盾', tier: '灵', cat: '辅', mod: { cleanseShield: 0.02 } },
  { id: 'longpulse', name: '长脉', tier: '灵', cat: '辅', mod: { remedyTicks: 1 } },
  { id: 'mercy', name: '仁心', tier: '凡', cat: '辅', mod: { healMult: 0.20 } },
  { id: 'mourning', name: '哀兵', tier: '仙', cat: '辅', mod: { allyDeathAtk: 0.20 } },
  { id: 'rest', name: '休整', tier: '灵', cat: '辅', mod: { fullRestore: true } },
  { id: 'danpower', name: '丹力', tier: '凡', cat: '辅', mod: { danMult: 1.0 } },
  { id: 'petpact', name: '灵契', tier: '玄', cat: '辅', mod: { petMult: 0.20 } },
  { id: 'spiritssea', name: '灵海', tier: '凡', cat: '节奏', mod: { spiritMax: 30 } },
  { id: 'spring', name: '涌泉', tier: '灵', cat: '节奏', mod: { spiritRegen: 4 } },
  { id: 'firststrike', name: '先手', tier: '灵', cat: '节奏', mod: { firstCdReduce: 2 } },
  { id: 'haste', name: '急速', tier: '仙', cat: '节奏', mod: { cdReduceAll: 1 } },
  { id: 'lightbody', name: '轻身', tier: '凡', cat: '节奏', mod: { speedMult: 0.15 } },
  { id: 'drainspirit', name: '吸灵', tier: '灵', cat: '节奏', mod: { killSpirit: 20 } },
  { id: 'campchain', name: '连营', tier: '玄', cat: '节奏', mod: { comboCapAdd: 1 } },
  { id: 'breath', name: '吐纳', tier: '灵', cat: '节奏', mod: { basicSpirit: 8 } },
  { id: 'cycle', name: '周流', tier: '玄', cat: '节奏', mod: { cdEvery5: 1 } },
  { id: 'pivot', name: '留枢', tier: '灵', cat: '节奏', mod: { pivotDuration: 2 } }
]
export const BLESSING_MAP = Object.fromEntries(BLESSINGS.map(b => [b.id, b]))
export const TOWER_MAX_FLOOR = 100
const TIER_WEIGHT = {
  early: { 凡: 60, 灵: 35, 玄: 5, 仙: 0 },
  mid: { 凡: 30, 灵: 40, 玄: 28, 仙: 2 },
  late: { 凡: 15, 灵: 30, 玄: 35, 仙: 20 }
}
function tierBand(floor) { return floor <= 30 ? 'early' : floor <= 70 ? 'mid' : 'late' }
// 祝福三选一（按层段权重）
export function rollBlessingChoices(floor, rng = Math.random) {
  const weights = TIER_WEIGHT[tierBand(floor)]
  const pool = BLESSINGS.filter(b => weights[b.tier] > 0)
  const choices = []
  const copy = [...pool]
  for (let i = 0; i < 3 && copy.length; i++) {
    const total = copy.reduce((s, b) => s + weights[b.tier], 0)
    let r = rng() * total, idx = 0
    for (let j = 0; j < copy.length; j++) { r -= weights[copy[j].tier]; if (r <= 0) { idx = j; break } }
    choices.push(copy.splice(idx, 1)[0].id)
  }
  return choices
}
// 聚合祝福修饰（数值叠加，布尔取或）
export function aggregateBlessings(blessings = []) {
  const agg = {}
  for (const { id, stacks = 1 } of blessings) {
    const mod = BLESSING_MAP[id]?.mod || {}
    for (const [k, v] of Object.entries(mod)) {
      if (typeof v === 'boolean') agg[k] = agg[k] || v
      else agg[k] = (agg[k] || 0) + v * stacks
    }
  }
  return agg
}
// 生成某层敌人配置（属性随层数缩放，每10层心魔BOSS）
export function generateTowerFloor(floor, rng = Math.random) {
  const isBoss = floor % 10 === 0
  const base = 1 + floor * 0.12
  const count = isBoss ? 1 : Math.min(5, 1 + Math.floor(floor / 20))
  return {
    floor, isBoss, count,
    hp: Math.round(2000 * base * (isBoss ? 6 : 1)),
    damage: Math.round(120 * base * (isBoss ? 1.8 : 1)),
    defense: Math.round(40 * base),
    speed: Math.round(20 + floor * 0.6),
    name: isBoss ? `心魔·第${floor / 10}劫` : `塔灵·${floor}层`
  }
}
// 塔内首通奖励
export function towerFirstClearReward(floor) {
  if (floor % 10 === 0) return { insightPage: 3, comboPage: 2, omenMark: 5, title: floor === 100 ? '心魔塔主' : null }
  if (floor % 3 === 0) return { insightPage: 1 }
  return { stone: 500 * floor }
}
export function normalizeTowerState(raw = {}) {
  return {
    highestFloor: Math.max(0, Math.min(TOWER_MAX_FLOOR, Math.floor(Number(raw.highestFloor) || 0))),
    currentFloor: Math.max(1, Math.floor(Number(raw.currentFloor) || 1)),
    blessings: Array.isArray(raw.blessings) ? raw.blessings.filter(b => BLESSING_MAP[b.id]).map(b => ({ id: b.id, stacks: Math.max(1, Math.floor(Number(b.stacks) || 1)) })) : [],
    weeklyEntries: Math.max(0, Math.floor(Number(raw.weeklyEntries) || 0)),
    cleared: Array.isArray(raw.cleared) ? raw.cleared.filter(f => Number.isInteger(f)) : [],
    inRun: !!raw.inRun
  }
}

// 把祝福修饰应用到战斗实体（属性级 + 战斗引擎已支持的标记）
export function applyBlessingMods(entity, mods = {}) {
  const s = entity.stats
  if (mods.atkMult) s.damage = Math.floor(s.damage * (1 + mods.atkMult))
  if (mods.defMult) s.defense = Math.floor(s.defense * (1 + mods.defMult))
  if (mods.hpMult) { s.maxHealth = Math.floor(s.maxHealth * (1 + mods.hpMult)); entity.currentHealth = s.maxHealth }
  if (mods.speedMult) s.speed = Math.floor(s.speed * (1 + mods.speedMult))
  if (mods.critRate) s.critRate = (s.critRate || 0) + mods.critRate
  if (mods.critDamage) s.critDamage = (s.critDamage || 1.5) + mods.critDamage
  if (mods.doubleAttack) s.doubleAttack = (s.doubleAttack || 0) + mods.doubleAttack
  if (mods.healTakenMult) entity.healTakenMult = (entity.healTakenMult ?? 1) * (1 + mods.healTakenMult)
  if (mods.healMult) entity.healMult = (entity.healMult || 1) * (1 + mods.healMult)
  if (mods.openingShieldPct) entity.openingShieldPct = (entity.openingShieldPct || 0) + mods.openingShieldPct
  if (mods.assistMult) entity.assistBonus = (entity.assistBonus || 0) + mods.assistMult
  if (mods.shieldCapAdd) entity.shieldCapAdd = (entity.shieldCapAdd || 0) + mods.shieldCapAdd
  if (mods.spiritMax) entity.spiritMaxBonus = (entity.spiritMaxBonus || 0) + mods.spiritMax
  if (mods.spiritRegen) entity.spiritRegenBonus = (entity.spiritRegenBonus || 0) + mods.spiritRegen
  entity.blessingMods = mods
}

// 解算一层塔战斗：players 为已装配英雄实体，deps 注入战斗引擎，返回 {win, rounds}
export function resolveTowerBattle(players, floorCfg, mods = {}, deps = {}) {
  const { createHeroCombat, CombatEntity, CombatManager } = deps
  for (const p of players) { applyBlessingMods(p, mods); p.currentHealth = p.stats.maxHealth; p.battleSpirit = p.spiritMax || 100 }
  const enemies = []
  for (let i = 0; i < floorCfg.count; i++) {
    const e = new CombatEntity(floorCfg.name + (floorCfg.count > 1 ? `·${i + 1}` : ''), 1, {
      maxHealth: floorCfg.hp, damage: floorCfg.damage, defense: floorCfg.defense, speed: floorCfg.speed
    })
    e.isBoss = floorCfg.isBoss
    enemies.push(e)
  }
  const ctx = createHeroCombat(players, enemies)
  const manager = new CombatManager(players[0], enemies)
  manager.start()
  let rounds = 0
  while (rounds < 60) {
    ctx.beginRound()
    const alivePlayers = players.filter(p => p.currentHealth > 0)
    const aliveEnemies = enemies.filter(e => e.currentHealth > 0)
    if (!alivePlayers.length || !aliveEnemies.length) break
    manager.state = 'in_progress'
    manager.executeTurn(alivePlayers, aliveEnemies, alivePlayers, ctx, null)
    ctx.restoreRoundSpirit()
    rounds++
  }
  return { win: enemies.every(e => e.currentHealth <= 0) && players.some(p => p.currentHealth > 0), rounds }
}