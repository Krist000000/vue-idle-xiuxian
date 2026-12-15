import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePlayerStore } from '../../stores/player.js'
import { schoolTrial } from '../../plugins/dummyPractice.js'
import { chooseUltimate } from '../../plugins/rage.js'
import { makeBattleBeats, castShots } from '../../plugins/battlePresentation.js'
import { useIdleSystem } from '../useIdleSystem.js'

setActivePinia(createPinia())
const idle = useIdleSystem()
const store = usePlayerStore()
const round = encounter => idle.executeRound({}, { encounter })

describe('怒气独立结算', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(.99)
    store.skillChains = {}
  })
  afterEach(() => vi.restoreAllMocks())

  it.each([0,1,2,3,4])('职业 %i 五式蓄满，单次释放与出招立绘同步', async i => {
    const member = schoolTrial(i)
    const enc = idle.prepareDummyPractice(member)
    const p = enc.players[0]
    enc.enemy.tier = 'boss'
    enc.previewChains = { [member.id]: member.equippedSkills }
    if (i === 2) p.currentHealth = Math.floor(p.stats.maxHealth * .26)
    await round(enc)
    expect(p.rage.value).toBe(100)
    expect(enc.presentation.events.some(e => e.ultimate)).toBe(false)
    enc.forcedActions = { [member.id]: 'skip' }
    // 五式的「不动金关」已经叠至护盾上限，模拟护盾被击破后再开大。
    if (i === 3) p.buffs = p.buffs.filter(b => b.type !== 'shield')
    if (i === 2) p.currentHealth = Math.floor(p.stats.maxHealth * .25)
    p.rage.queued = true
    const spirit = p.battleSpirit
    await round(enc)
    const events = enc.presentation.events.filter(e => e.ultimate)
    expect(events.length).toBeGreaterThan(0)
    expect(events.every(e => e.resources[p.memberId].rage === 0)).toBe(true)
    const shots = castShots(makeBattleBeats(enc.presentation.events),enc.players)
    expect(shots.filter(s => s.ultimate)).toHaveLength(1)
    expect(p.battleSpirit).toBeGreaterThanOrEqual(spirit)
    expect(p.rage).toEqual({ value: 0, queued: false })
    if (i === 2) expect(events.some(e => e.kind === 'heal' && e.amount > 0)).toBe(true)
    else expect(events.some(e => e.hpLost > 0)).toBe(true)
    if (i === 3) expect(events.some(e => e.kind === 'shield')).toBe(true)
    if (i === 4) expect(events).toHaveLength(3)
    await round(enc)
    expect(enc.presentation.events.some(e => e.ultimate)).toBe(false)
    expect(member.rage).toBeUndefined()
  })

  it('智能留怒打强敌、避免普攻可收尾的目标，并允许危急救治和手动插队', () => {
    const actors=[0,1,2].map(i=>idle.prepareDummyPractice(schoolTrial(i)).players[0])
    const enemy=idle.prepareDummyPractice(schoolTrial(0)).enemy
    for (const p of actors) p.rage.value=100
    enemy.currentHealth=1e10
    enemy.tier='normal';enemy.elite=false
    expect(chooseUltimate(actors,'智能释放',enemy)).toBeFalsy()
    expect(chooseUltimate(actors,'全力输出',enemy)).toBe(actors[0])
    enemy.tier='elite'
    expect(chooseUltimate(actors,'智能释放',enemy)).toBe(actors[0])
    expect(chooseUltimate(actors,'仅限首领',enemy)).toBeFalsy()
    enemy.tier='boss'
    expect(chooseUltimate(actors,'仅限首领',enemy)).toBe(actors[0])
    enemy.currentHealth=1
    expect(chooseUltimate(actors,'智能释放',enemy)).toBeFalsy()
    actors[0].currentHealth=1
    expect(chooseUltimate(actors,'智能释放',enemy)).toBe(actors[2])
    expect(chooseUltimate(actors,'手动释放',enemy)).toBeFalsy()
    actors[1].rage.queued=true
    expect(chooseUltimate(actors,'智能释放',enemy)).toBe(actors[1])
    expect(chooseUltimate(actors,'手动释放',enemy)).toBe(actors[1])
  })

  it('手动优先，眩晕和阵亡保留怒气但不能出招', () => {
    const actors = [0,1,2].map(i => idle.prepareDummyPractice(schoolTrial(i)).players[0])
    for (const p of actors) p.rage.value = 100
    expect(chooseUltimate(actors, false)).toBeFalsy()
    actors[1].rage.queued = true
    expect(chooseUltimate(actors,true)).toBe(actors[1])
    actors[1].currentHealth = 0
    actors[0].isStunned = () => true
    expect(chooseUltimate(actors,true)).toBe(actors[2])
    expect(actors[2].rage.queued).toBe(false)
  })
})
