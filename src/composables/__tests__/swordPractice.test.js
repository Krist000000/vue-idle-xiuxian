import { afterEach, expect, it, vi } from 'vitest'
import { createSwordPractice } from '../../plugins/swordPractice.js'
import { createHeroRoster } from '../../plugins/heroProgression.js'
import { getBattleTiming } from '../../plugins/battlePresentation.js'
import { isMeleeBeat, meleeKeyframes, meleeStop } from '../../plugins/meleeMotion.js'
import { swordFrameAt, SWORD_IMPACT, SWORD_RELEASE } from '../../plugins/swordMotion.js'
import { meleePlan } from '../../plugins/meleeChoreo.js'

afterEach(() => vi.restoreAllMocks())

it('plays 回锋 with the actual level-one loadout, without borrowing later skills', () => {
  vi.spyOn(Math, 'random').mockReturnValue(.99)
  const practice = createSwordPractice()
  expect(practice.encounter.players[0]).toMatchObject({ level: 1, realm: '元婴' })

  const first = practice.step().presentation
  expect(first.events[0].skillName).toBe('点寒')
  expect(first.startResources['hero:shen-zhaoxue'].spirit).toBe(100)
  expect(first.events[0].resources['hero:shen-zhaoxue'].spirit).toBe(84)

  const second = practice.step().presentation
  const hit = second.events.find(event => event.skillName === '回锋')
  expect(hit.hpLost).toBeGreaterThan(0)
  expect(second.startHp.enemy - second.hp.enemy).toBeCloseTo(hit.hpLost)
  // 点寒与回锋之间没有自然回灵。
  expect(hit.resources['hero:shen-zhaoxue'].spirit).toBe(100 - 16 - 26)
  const starter = createHeroRoster()[0]
  expect(starter.skills.filter(skill => skill.type === 'active').map(skill => skill.name)).toEqual(['点寒', '回锋', '穿霜'])
  expect(practice.encounter.players[0].heroCombat.actives.map(skill => skill.id)).toEqual(starter.equippedSkills)

  const replay = createSwordPractice()
  expect(replay.step().presentation).toMatchObject({ round: 1, hp: first.hp })
})

it('回锋按完整动作帧收势，不循环短挥斩', () => {
  expect(swordFrameAt(0)).toBe(0)
  expect(swordFrameAt(SWORD_RELEASE)).toBe(7)
  expect(swordFrameAt(SWORD_IMPACT)).toBe(8)
  expect(swordFrameAt(1)).toBe(17)
  const frames = Array.from({length: 101}, (_, i) => swordFrameAt(i / 100))
  expect([...new Set(frames)]).toEqual(Array.from({length: 18}, (_, i) => i))
  expect(frames).toEqual([...frames].sort((a, b) => a - b))
  expect(getBattleTiming('medium', 'normal', 2, false, false, true)).toEqual({ step: 590, featuredStep: 1860, windup: 194 })
  expect(getBattleTiming('high', 'normal', 2, true, false, true).featuredStep).toBe(0)
})

it('stops a melee attack next to its target at impact and returns to the original slot', () => {
  expect(isMeleeBeat({ kind: 'hit', skillName: '回锋' }, 'shen-zhaoxue')).toBe(true)
  expect(isMeleeBeat({ kind: 'hit', skillName: '百灯焚' }, 'zhu-hongling')).toBe(false)
  expect(isMeleeBeat({ kind: 'followup', skillName: '回锋' }, 'shen-zhaoxue')).toBe(false)

  const stop = meleeStop({ x: 70, y: 100 }, { x: 210, y: 145 }, 67, 91)
  expect(stop.x).toBeGreaterThan(70)
  expect(stop.x).toBeLessThan(210)
  expect(stop.y).toBe(149)
  const frames = meleeKeyframes(stop.x - 70, stop.y - 100, true)
  expect(frames[0].transform).toBe(frames.at(-1).transform)
  expect(frames.find(frame => frame.offset === SWORD_IMPACT).transform).toBe(frames.find(frame => frame.offset === .29).transform)
})

it('回锋使用重斩与碎冰命中', () => {
  const plan = meleePlan({ heroId: 'shen-zhaoxue', skillName: '回锋', quality: 'medium' })
  expect(plan.fx.map(f => f.name)).toEqual(['dashSurge', 'slashHeavy', 'frostShatter', 'sheath'])
  expect(plan.feel.knock).toBeGreaterThan(0)
})
