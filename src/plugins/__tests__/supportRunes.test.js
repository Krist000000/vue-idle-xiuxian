import { describe, expect, it } from 'vitest'
import {
  SUPPORT_RUNES, HERO_ELEMENTS, getSupportCap, getSkillTags, supportApplies,
  aggregateSupports, getSupportMods, getRandomSupportRune
} from '../supportRunes'
import { createHeroRoster, gainHeroExperience, breakthroughHero, syncHeroSkills, syncHeroStats } from '../heroProgression'
import { getRuneStats, getRuneSynergy, runes as statRunePool } from '../runes'

function promote(member, targetRealm) {
  while (member.heroProgression.unlockedRealm < targetRealm) {
    const previous = member.heroProgression.unlockedRealm
    gainHeroExperience(member.heroProgression, 10_000_000)
    expect(breakthroughHero(member.heroProgression)).toBe(true)
    syncHeroStats(member)
    syncHeroSkills(member, previous)
  }
}

const support = id => ({ ...SUPPORT_RUNES[id], kind: 'support', uid: `${id}_test` })
const piece = (boundSkillId, runeIds) => ({
  id: `eq_${boundSkillId}_${runeIds.join('_')}`, slot: 'head', stats: {},
  boundSkillId, runes: runeIds.map(support)
})
const skillOf = (member, name) => member.skills.find(skill => skill.name === name)

describe('辅助灵纹规则（M2-P0）', () => {
  it('生效上限随境界解锁：化神一枚／返虚两枚／合体三枚', () => {
    expect(getSupportCap(0)).toBe(0)
    expect(getSupportCap(1)).toBe(0)
    expect(getSupportCap(2)).toBe(1)
    expect(getSupportCap(3)).toBe(2)
    expect(getSupportCap(4)).toBe(3)
    expect(getSupportCap(9)).toBe(3)
  })

  it('技能标签只读引擎已有字段，五职业代表技能各归其类', () => {
    const [sword, fire, medic, guard, array] = createHeroRoster()
    promote(fire, 2) // 百灯焚为化神招
    expect(getSkillTags(skillOf(sword, '点寒'))).toEqual(expect.arrayContaining(['attack', 'markBuild']))
    expect(getSkillTags(skillOf(sword, '回锋'))).toEqual(expect.arrayContaining(['attack', 'markSpend']))
    expect(getSkillTags(skillOf(fire, '朱签'))).toEqual(expect.arrayContaining(['attack', 'burn']))
    expect(getSkillTags(skillOf(fire, '百灯焚'))).toEqual(expect.arrayContaining(['attack', 'ignite']))
    expect(getSkillTags(skillOf(medic, '回春引'))).toEqual(expect.arrayContaining(['heal']))
    expect(getSkillTags(skillOf(guard, '立山'))).toEqual(expect.arrayContaining(['shield']))
    expect(getSkillTags(skillOf(guard, '叩关'))).toEqual(expect.arrayContaining(['attack', 'shield']))
    // 辅助类技能只有 any 标签，仅疾咏纹可用；冷却三轮及以上另带 longCd
    const luoshu = skillOf(array, '落枢')
    expect(getSkillTags(luoshu)).toEqual(expect.arrayContaining(['any']))
    expect(supportApplies(SUPPORT_RUNES.jiyong, luoshu)).toBe(true)
    expect(supportApplies(SUPPORT_RUNES.ningli, luoshu)).toBe(false)
    // 疾咏纹只吃冷却三轮及以上：点寒冷却二轮，不吃；封炉冷却四轮，吃
    expect(getSkillTags(skillOf(sword, '点寒'))).not.toContain('longCd')
    expect(supportApplies(SUPPORT_RUNES.jiyong, skillOf(sword, '点寒'))).toBe(false)
    expect(supportApplies(SUPPORT_RUNES.jiyong, skillOf(sword, '回锋'))).toBe(true)
    expect(getSkillTags({ type: 'passive' })).toEqual([])
  })

  it('未达化神不聚合；未绑定或绑定他人技能整件失效', () => {
    const [sword] = createHeroRoster()
    sword.equippedArtifacts = { head: piece('shen-zhaoxue:0', ['ningli']) }
    expect(aggregateSupports(sword, sword.equippedArtifacts)).toEqual({})
    promote(sword, 2)
    expect(aggregateSupports(sword, sword.equippedArtifacts)['shen-zhaoxue:0']).toHaveLength(1)
    sword.equippedArtifacts = { head: piece(null, ['ningli']) }
    expect(aggregateSupports(sword, sword.equippedArtifacts)).toEqual({})
    sword.equippedArtifacts = { head: piece('zhu-hongling:0', ['ningli']) }
    expect(aggregateSupports(sword, sword.equippedArtifacts)).toEqual({})
  })

  it('适用性不符单枚失效；每技能超上限后镶者失效；同 id 只取一枚', () => {
    const [sword, , medic] = createHeroRoster()
    promote(sword, 2)
    promote(medic, 2)
    // 凝力纹（attack）绑治疗技能 → 失效
    medic.equippedArtifacts = { head: piece('wen-qingheng:0', ['ningli']) }
    expect(aggregateSupports(medic, medic.equippedArtifacts)).toEqual({})
    medic.equippedArtifacts = { head: piece('wen-qingheng:0', ['yilu']) }
    expect(aggregateSupports(medic, medic.equippedArtifacts)['wen-qingheng:0']).toHaveLength(1)
    // 化神上限 1：第二件绑同一技能 → 后镶者失效
    sword.equippedArtifacts = {
      head: piece('shen-zhaoxue:0', ['ningli']),
      body: piece('shen-zhaoxue:0', ['tougu'])
    }
    expect(aggregateSupports(sword, sword.equippedArtifacts)['shen-zhaoxue:0']).toHaveLength(1)
    // 返虚上限 2：两件不同 id 生效，第三件失效；同 id 去重
    promote(sword, 3)
    sword.equippedArtifacts = {
      head: piece('shen-zhaoxue:0', ['ningli']),
      body: piece('shen-zhaoxue:0', ['tougu']),
      legs: piece('shen-zhaoxue:0', ['fenying'])
    }
    expect(aggregateSupports(sword, sword.equippedArtifacts)['shen-zhaoxue:0'].map(entry => entry.id)).toEqual(['ningli', 'tougu'])
    sword.equippedArtifacts = {
      head: piece('shen-zhaoxue:0', ['ningli']),
      body: piece('shen-zhaoxue:0', ['ningli'])
    }
    expect(aggregateSupports(sword, sword.equippedArtifacts)['shen-zhaoxue:0']).toHaveLength(1)
    // 不同技能各自计数
    sword.equippedArtifacts = {
      head: piece('shen-zhaoxue:0', ['ningli']),
      body: piece('shen-zhaoxue:1', ['guiren'])
    }
    const supports = aggregateSupports(sword, sword.equippedArtifacts)
    expect(supports['shen-zhaoxue:0']).toHaveLength(1)
    expect(supports['shen-zhaoxue:1']).toHaveLength(1)
  })

  it('五行亲和：同系数值代价按七成向下取整到整百分点，冷却类代价不减免', () => {
    const [, fire] = createHeroRoster()
    promote(fire, 3)
    expect(HERO_ELEMENTS[fire.templateId]).toBe('fire')
    fire.equippedArtifacts = {
      head: piece('zhu-hongling:0', ['wenhuo']),
      body: piece('zhu-hongling:2', ['wuhuo'])
    }
    const supports = aggregateSupports(fire, fire.equippedArtifacts)
    const wenhuo = supports['zhu-hongling:0'][0]
    expect(wenhuo.affinity).toBe(true)
    expect(wenhuo.cost.damageDown).toBe(0.07) // floor(.10*.7*100)/100
    const wuhuo = supports['zhu-hongling:2'][0]
    expect(wuhuo.cost.burnTicksSub).toBe(1) // 跳数类代价不减免
    // 异系不打折（百灯焚冷却三轮，疾咏纹可用）
    fire.equippedArtifacts = { head: piece('zhu-hongling:1', ['jiyong']) }
    expect(aggregateSupports(fire, fire.equippedArtifacts)['zhu-hongling:1'][0].cost.powerDown).toBe(0.15)
  })

  it('修正量汇总：不同键叠乘、冷却加减合并、行为旗标透传', () => {
    const entry = id => ({ id, effect: { ...SUPPORT_RUNES[id].effect }, cost: { ...SUPPORT_RUNES[id].cost } })
    const mods = getSupportMods({ s: [entry('ningli')] }, 's')
    expect(mods.damageMult).toBe(1.32)
    expect(mods.cdDelta).toBe(1)
    const both = getSupportMods({ s: [entry('ningli'), entry('jiyong')] }, 's')
    expect(both.damageMult).toBeCloseTo(1.32 * 0.85)
    expect(both.cdDelta).toBe(0)
    expect(both.healMult).toBeCloseTo(0.85)
    expect(both.shieldMult).toBeCloseTo(0.85)
    const fireMods = getSupportMods({ s: [entry('wuhuo'), entry('lianyan')] }, 's')
    expect(fireMods.flags.burnFirstNow).toBe(true)
    expect(fireMods.burnTicksDelta).toBe(-1)
    expect(fireMods.igniteBonus).toBe(0.18)
    expect(fireMods.spiritMult).toBeCloseTo(1.3 * 1.15)
    expect(getSupportMods({}, 's').damageMult).toBe(1)
    expect(getSupportMods(undefined, 's').cdDelta).toBe(0)
  })

  it('辅助纹不产属性、不触发共鸣、不计评分；掉落实例带 kind 与 uid', () => {
    const statRune = { ...statRunePool[0] } // 离火纹 fire attack
    const eq = { runes: [statRune, support('wenhuo'), { ...statRune }] }
    expect(getRuneStats(eq)).toHaveLength(2)
    expect(getRuneSynergy(eq)).toHaveLength(0) // 辅助纹隔开相邻同系
    expect(getRuneSynergy({ runes: [statRune, { ...statRune }] })).toHaveLength(1)
    const drop = getRandomSupportRune(5)
    expect(drop.kind).toBe('support')
    expect(drop.uid).toBeTruthy()
    expect(SUPPORT_RUNES[drop.id]).toBeTruthy()
  })
})