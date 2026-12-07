import { describe, expect, it, vi } from 'vitest'
import { CombatEntity } from '../../plugins/combat'
import { createHeroRoster, getHeroCombatLoadout, gainHeroExperience, breakthroughHero, syncHeroSkills, syncHeroStats } from '../../plugins/heroProgression'
import { SUPPORT_RUNES } from '../../plugins/supportRunes'
import { useIdleSystem } from '../useIdleSystem'

// 辅助灵纹数值体检：每枚纹"有/无"同配置对比，守住文档第八章预算（单枚净收益 ≤12%）。
// 事件口径为逐轮累加——presentation.events 只含当轮事件，不能直接取最后一轮。
vi.mock('../../stores/player', () => ({ usePlayerStore: () => ({ sectMembers: [] }) }))
const idle = useIdleSystem()

function promote(member, targetRealm) {
  while (member.heroProgression.unlockedRealm < targetRealm) {
    const previous = member.heroProgression.unlockedRealm
    gainHeroExperience(member.heroProgression, 10_000_000)
    breakthroughHero(member.heroProgression)
    syncHeroStats(member)
    syncHeroSkills(member, previous)
  }
}
function entity(member) {
  const { attack, ...stats } = member.baseStats
  const player = new CombatEntity(member.name, member.level, { ...stats, damage: attack })
  player.memberId = member.id
  player.heroCombat = getHeroCombatLoadout(member)
  return player
}
function arm(member, skillId, runeId) {
  if (!runeId) { member.equippedArtifacts = {}; return }
  member.equippedArtifacts = {
    head: {
      id: `b_${runeId}`, slot: 'head', stats: {}, boundSkillId: skillId,
      runes: [{ ...SUPPORT_RUNES[runeId], kind: 'support', uid: `${runeId}_x` }]
    }
  }
}

const ROUNDS = 24
async function run({ hero, names, runeId, skillId, enemyDef = 60, enemyHp = 5e6, enemyDmg = 120, twoEnemies = false, ally = false }) {
  const member = createHeroRoster()[hero]
  promote(member, 2)
  arm(member, skillId, runeId)
  const p = entity(member)
  p.heroCombat.actives = p.heroCombat.actives.filter(s => names.includes(s.name))
  p.heroCombat.passives = []
  // 气血拉满，避免施法者被打死后施放次数骤降污染口径
  p.stats.maxHealth = 3e6
  p.currentHealth = 3e6
  const players = [p]
  if (ally) {
    for (const idx of [3, 4].slice(0, ally === true ? 1 : ally)) {
      const other = entity(createHeroRoster()[idx])
      other.heroCombat.actives = []
      other.heroCombat.passives = []
      other.stats.maxHealth = 1e5
      other.currentHealth = 4e4
      players.push(other)
    }
  }
  const mk = id => { const e = new CombatEntity('沙袋', 1, { maxHealth: enemyHp, speed: 1, damage: enemyDmg, defense: enemyDef }); e.memberId = id; return e }
  const enemy = mk('enemy')
  const enemies = twoEnemies ? [enemy, mk('enemy2')] : undefined
  idle.teamMemberStates.value = []
  idle.currentEncounter.value = { players, enemy, enemies, round: 0, inProgress: true, combatStats: {}, combatLog: [] }
  const casts = {}
  let heal = 0, shield = 0
  for (let r = 0; r < ROUNDS; r++) {
    await idle.executeRound({})
    for (const e of idle.currentEncounter.value.presentation?.events || []) {
      if (e.kind === 'hit' && e.skillName) casts[e.skillName] = (casts[e.skillName] || 0) + 1
      if (e.kind === 'heal') heal += e.amount || 0
      if (e.kind === 'shield') shield += e.amount || 0
    }
  }
  const enc = idle.currentEncounter.value
  const total = (enc.enemies || [enc.enemy]).reduce((sum, e) => sum + (e.stats.maxHealth - Math.max(0, e.currentHealth)), 0)
  return { total, heal, shield, casts }
}
const pct = (a, b) => b === 0 ? 0 : (a / b - 1) * 100
const show = r => Object.entries(r.casts).map(([k, v]) => `${k}×${v}`).join(' ')

describe('数值体检（事件口径）', () => {
  it('十二枚净收益落在预算区间', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    const out = {}
    const cmp = async (label, cfg) => {
      const b = await run({ ...cfg, runeId: null })
      const r = await run(cfg)
      out[label] = { net: pct(r.total, b.total), base: show(b), rune: show(r), b, r }
    }
    await cmp('凝力纹', { hero: 0, names: ['点寒'], runeId: 'ningli', skillId: 'shen-zhaoxue:0' })
    await cmp('分影纹·单体', { hero: 0, names: ['点寒'], runeId: 'fenying', skillId: 'shen-zhaoxue:0' })
    await cmp('分影纹·双目标', { hero: 0, names: ['点寒'], runeId: 'fenying', skillId: 'shen-zhaoxue:0', twoEnemies: true })
    await cmp('透骨纹·防800', { hero: 0, names: ['点寒'], runeId: 'tougu', skillId: 'shen-zhaoxue:0', enemyDef: 800 })
    await cmp('透骨纹·防60', { hero: 0, names: ['点寒'], runeId: 'tougu', skillId: 'shen-zhaoxue:0' })
    await cmp('疾咏纹·点寒CD2', { hero: 0, names: ['点寒'], runeId: 'jiyong', skillId: 'shen-zhaoxue:0' })
    await cmp('聚锋纹', { hero: 0, names: ['点寒', '回锋'], runeId: 'jufeng', skillId: 'shen-zhaoxue:0' })
    await cmp('归刃纹', { hero: 0, names: ['点寒', '回锋'], runeId: 'guiren', skillId: 'shen-zhaoxue:1' })
    await cmp('文火纹', { hero: 1, names: ['朱签'], runeId: 'wenhuo', skillId: 'zhu-hongling:0' })
    await cmp('武火纹', { hero: 1, names: ['朱签'], runeId: 'wuhuo', skillId: 'zhu-hongling:0' })
    await cmp('敛焰纹', { hero: 1, names: ['朱签', '百灯焚'], runeId: 'lianyan', skillId: 'zhu-hongling:1' })

    for (const [id, allyCount] of [['yilu', 1], ['lianquan', 2]]) {
      const base = { hero: 2, names: ['回春引'], skillId: 'wen-qingheng:0', enemyDmg: 25000, ally: allyCount }
      const b = await run({ ...base, runeId: null })
      const r = await run({ ...base, runeId: id })
      out[SUPPORT_RUNES[id].name + '·回春引'] = {
        net: pct(r.heal, b.heal), b, r, shieldNet: pct(r.shield, b.shield),
        base: `疗${b.heal}/盾${b.shield}`, rune: `疗${r.heal}/盾${r.shield}`
      }
    }
    const guardBase = { hero: 3, names: ['立山'], skillId: 'pei-zhenyue:0', enemyDmg: 25000, ally: true }
    {
      const b = await run({ ...guardBase, runeId: null })
      const r = await run({ ...guardBase, runeId: 'gulei' })
      out['固垒纹·立山'] = {
        net: pct(r.shield, b.shield), b, r, shieldNet: pct(r.shield, b.shield),
        base: `盾${b.shield}`, rune: `盾${r.shield}`
      }
    }

    console.table(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, {
      净收益: v.net.toFixed(1) + '%', 基线: v.base, 镶纹: v.rune
    }])))

    // 输出类：净收益为正且不超一成二
    for (const key of ['凝力纹', '透骨纹·防800', '透骨纹·防60', '聚锋纹', '文火纹', '武火纹', '分影纹·双目标']) {
      expect(out[key].net, key).toBeGreaterThan(1)
      expect(out[key].net, key).toBeLessThanOrEqual(12)
    }
    // 换轴件：不为负、上限放宽
    expect(out['归刃纹'].net).toBeGreaterThanOrEqual(0)
    expect(out['归刃纹'].net).toBeLessThanOrEqual(10)
    expect(out['敛焰纹'].net).toBeGreaterThanOrEqual(0)
    // 分影单体是设计内的清层代价，但不许跌出 -8%
    expect(out['分影纹·单体'].net).toBeLessThan(0)
    expect(out['分影纹·单体'].net).toBeGreaterThan(-8)
    // 疾咏纹对 CD2 技能不生效：数值必须与未镶完全一致
    expect(out['疾咏纹·点寒CD2'].net).toBe(0)
    // 治疗侧
    expect(out['溢露纹·回春引'].b.shield).toBe(0)
    expect(out['溢露纹·回春引'].r.shield).toBeGreaterThan(0)
    expect(out['链泉纹·回春引'].net).toBeGreaterThan(10)
    expect(out['链泉纹·回春引'].net).toBeLessThanOrEqual(25)
    expect(out['固垒纹·立山'].shieldNet).toBeGreaterThan(15)
    expect(out['固垒纹·立山'].shieldNet).toBeLessThanOrEqual(25)
  }, 180000)
})
