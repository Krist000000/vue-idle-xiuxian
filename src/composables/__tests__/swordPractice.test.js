import { afterEach, expect, it, vi } from 'vitest'
import { createSwordPractice } from '../../plugins/swordPractice.js'
import { createHeroRoster } from '../../plugins/heroProgression.js'
import { getBattleTiming } from '../../plugins/battlePresentation.js'
import { isMeleeBeat, meleeKeyframes, meleeStop } from '../../plugins/meleeMotion.js'
import { sampleSwordSlash, swordFrameAt, SWORD_IMPACT, SWORD_RECALL, SWORD_RELEASE } from '../../plugins/swordMotion.js'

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
  expect(hit.resources['hero:shen-zhaoxue'].spirit).toBe(70)
  const starter = createHeroRoster()[0]
  expect(starter.skills.filter(skill => skill.type === 'active').map(skill => skill.name)).toEqual(['点寒', '回锋'])
  expect(practice.encounter.players[0].heroCombat.actives.map(skill => skill.id)).toEqual(starter.equippedSkills)

  const replay = createSwordPractice()
  expect(replay.step().presentation).toMatchObject({ round: 1, hp: first.hp })
})

it('holds the completed slash through impact and fades it only once during recovery', () => {
  expect(swordFrameAt(0)).toBe(0)
  expect(swordFrameAt(SWORD_RELEASE)).toBe(7)
  expect(swordFrameAt(SWORD_IMPACT)).toBe(8)
  expect(swordFrameAt(1)).toBe(17)
  expect(sampleSwordSlash(SWORD_RELEASE)).toMatchObject({ reveal: 0, opacity: 0 })
  expect(sampleSwordSlash(SWORD_IMPACT)).toMatchObject({ reveal: 1, opacity: 1 })
  expect(sampleSwordSlash(.72)).toMatchObject({ reveal: 1, opacity: 1, body: 1 })
  expect(sampleSwordSlash(SWORD_RECALL).opacity).toBe(1)
  for (let t = 72; t < 100; t++) {
    expect(sampleSwordSlash((t + 1) / 100).opacity).toBeLessThanOrEqual(sampleSwordSlash(t / 100).opacity)
  }
  expect(sampleSwordSlash(1).opacity).toBe(0)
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
