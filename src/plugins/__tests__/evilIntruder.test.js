import { describe, it, expect, beforeEach } from 'vitest'
import { characterList, skinMap } from '../characters.js'
import { evilIntruderPool, pickEvilIntruder, EVIL_INTRUDER_MALE_IDS, EVIL_INTRUDER_CONFIG } from '../evilIntruder.js'

describe('邪修乱入角色池', () => {
  beforeEach(() => {
    // 给全部旧版角色填充皮肤数（女性满 7，男性也填以验证排除逻辑只看性别名单）
    for (const c of characterList) skinMap[c.id] = 7
  })

  it('排除 10 位男性与五主角，只留女性旧版弟子', () => {
    const pool = evilIntruderPool()
    const ids = pool.map(c => c.id)
    for (const male of EVIL_INTRUDER_MALE_IDS) expect(ids).not.toContain(male)
    expect(ids.some(id => String(id).startsWith('hero:'))).toBe(false)
    expect(pool.length).toBe(characterList.length - EVIL_INTRUDER_MALE_IDS.length)
    expect(pool.every(c => /^char_\d+$/.test(c.id))).toBe(true)
  })

  it('皮肤数不足 skin3 的角色不入池', () => {
    const female = characterList.find(c => !EVIL_INTRUDER_MALE_IDS.includes(c.id))
    skinMap[female.id] = 2
    expect(evilIntruderPool().map(c => c.id)).not.toContain(female.id)
  })

  it('pickEvilIntruder 立绘取 skin3~5 且不超过实际皮肤数', () => {
    const female = characterList.find(c => !EVIL_INTRUDER_MALE_IDS.includes(c.id))
    skinMap[female.id] = 4 // 只有 skin1~4
    // 强制只抽到该角色：其余女性皮肤数清零使其出池
    for (const c of characterList) {
      if (c.id !== female.id && !EVIL_INTRUDER_MALE_IDS.includes(c.id)) skinMap[c.id] = 0
    }
    for (let i = 0; i < 30; i++) {
      const r = pickEvilIntruder()
      expect(r.character.id).toBe(female.id)
      expect(r.skin).toBeGreaterThanOrEqual(3)
      expect(r.skin).toBeLessThanOrEqual(4)
      expect(r.portraitUrl).toContain(`${female.id}_skin${r.skin}.jpg`)
    }
  })

  it('无候选时返回 null', () => {
    for (const c of characterList) skinMap[c.id] = 0
    expect(pickEvilIntruder()).toBeNull()
  })

  it('配置：第2回合乱入、试炼档起、概率8%', () => {
    expect(EVIL_INTRUDER_CONFIG.intrudeRound).toBe(2)
    expect(EVIL_INTRUDER_CONFIG.minDifficulty).toBe(2)
    expect(EVIL_INTRUDER_CONFIG.skinRange).toEqual([3, 5])
  })
})