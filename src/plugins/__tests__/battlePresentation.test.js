import { describe, expect, it } from 'vitest'
import { castShots, makeBattleBeats } from '../battlePresentation.js'

const actor = { memberId: 'fire-1', heroCombat: { id: 'zhu-hongling' }, castPortrait: '/fire.webp' }
const fire = (index, event = {}) => ({
  attackerId: actor.memberId, kind: 'hit', chainSize: 5, chainIndex: index, ...event,
})
const signature = { skillName: '万灯照劫', skillId: 'fire-signature' }

describe('cast cinematics', () => {
  it('shows one intro for a completed chain and follows the final cast through its derived damage', () => {
    const beats = makeBattleBeats([
      fire(1), fire(2), fire(3), fire(4), fire(5, { ...signature, castEvent: 4 }),
      { attackerId: actor.memberId, kind: 'followup', castEvent: 4 },
      { attackerId: 'enemy', kind: 'hit' },
    ])
    expect(castShots(beats, [actor])).toEqual([{ start: 0, end: 5, id: actor.memberId }])
  })

  it('does not fake missing casts; a real signature can still play by itself', () => {
    const beats = makeBattleBeats([fire(1), fire(2), fire(4), fire(5, signature)])
    expect(castShots(beats, [actor])).toEqual([{ start: 3, end: 3, id: actor.memberId, skill: '万灯照劫' }])
    expect(castShots(beats.slice(0, 3), [actor])).toEqual([])
    expect(castShots([fire(undefined, { skillName: signature.skillName })], [actor])).toEqual([])
  })
})
