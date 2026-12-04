import { afterEach, expect, it, vi } from 'vitest'
import { createSwordPractice } from '../../plugins/swordPractice.js'
import { createHeroRoster } from '../../plugins/heroProgression.js'
import { getBattleTiming } from '../../plugins/battlePresentation.js'
import { sampleSwordSlash, swordFrameAt, SWORD_IMPACT, SWORD_RECALL, SWORD_RELEASE } from '../../plugins/swordMotion.js'

afterEach(() => vi.restoreAllMocks())

it('lets a level-one Shen build marks and deal real 回锋 damage without granting the skill', () => {
  vi.spyOn(Math, 'random').mockReturnValue(.99)
  const practice = createSwordPractice()
  expect(practice.encounter.players[0]).toMatchObject({ level: 1, realm: '元婴' })

  const first = practice.step().presentation
  expect(first.events[0].skillName).toBe('点寒')

  const second = practice.step().presentation
  const hit = second.events.find(event => event.skillName === '回锋')
  expect(hit.hpLost).toBeGreaterThan(0)
  expect(second.startHp.enemy - second.hp.enemy).toBeCloseTo(hit.hpLost)
  expect(createHeroRoster()[0].skills.map(skill => skill.name)).not.toContain('回锋')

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
  expect(getBattleTiming('medium', 'normal', 2, false, false, true).featuredStep).toBeGreaterThanOrEqual(750)
  expect(getBattleTiming('high', 'normal', 2, true, false, true).featuredStep).toBe(0)
})
