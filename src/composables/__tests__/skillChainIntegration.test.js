// 连招编排集成回归：走真实 playerStore + prepareDummyPractice + executeRound 全链路，
// 验证强敌模式下五主角与旧版弟子的连招在首回合真实生效（此前仅有存根单测，真实链路无覆盖）。
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePlayerStore } from '../../stores/player.js'
import { createHeroRoster, syncHeroSkills } from '../../plugins/heroProgression.js'
import { createSwordTrial, setDummyStrongMode, prepareSingleTrial, singleTrials } from '../../plugins/dummyPractice.js'
import { chainCadence, makeBattleBeats, castExtraTime, ULTIMATE_PRELUDE_MS, ULTIMATE_PRELUDE_LOAD_MS } from '../../plugins/battlePresentation.js'
import { castConfig, rageDuration } from '../../plugins/skillCasts.js'
import { useIdleSystem } from '../useIdleSystem.js'

// useIdleSystem 内部缓存 store 实例：整个文件共用同一个 pinia
setActivePinia(createPinia())
const idle = useIdleSystem()
const store = usePlayerStore()

function makeLegacyMember() {
  const skills = [1, 2, 3].map(n => ({
    id: `sword_vanguard_${n}`, name: `测试剑式${n}`, type: 'active', category: 'damage',
    effect: { damagePercent: 1.2 + n * 0.1 }, description: '测试技能'
  }))
  return {
    id: 'm_legacy', name: '测试弟子', role: 'vanguard', level: 10, star: 4,
    school: 'sword', skillSchool: 'sword', schoolName: '剑宗',
    baseStats: { health: 5000, attack: 300, defense: 100, speed: 50 },
    combatAttributes: {}, combatResistance: {}, specialAttributes: {}, talentStats: {},
    equippedArtifacts: {}, equippedPet: null,
    skills, equippedSkills: skills.map(s => s.id), breakThrough: 0
  }
}

describe('连招编排：真实链路（真实仓库 + 演武遭遇）', () => {
  let randomSpy
  beforeEach(() => {
    randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.99)
    store.sectMembers = createHeroRoster()
    store.sectMembers.push(makeLegacyMember())
    store.teamMembers = store.sectMembers.map(m => m.id)
    store.skillChains = {}
    idle.teamMemberStates.value = []
  })
  afterEach(() => { randomSpy.mockRestore() })

  it('低画质下关闭动态待机仍保留全队十招与五个大招的独立动画', async () => {
    const { fxQuality, dynamicPortrait } = store
    try {
      store.fxQuality = 'low'
      store.dynamicPortrait = false
      const played = new Set()
      for (const { id, ultimate } of singleTrials) {
        const enc = prepareSingleTrial(id, idle.prepareDummyPractice)
        await idle.executeRound({}, { encounter: enc })
        const casts = Object.values(enc.presentation.casts)
        expect(casts, id).toHaveLength(1)
        expect(Object.values(enc.presentation.preludes), id).toHaveLength(ultimate ? 1 : 0)
        played.add(casts[0].art)
      }
      expect(played.size).toBe(15)
    } finally {
      Object.assign(store, { fxQuality, dynamicPortrait })
    }
  })

  it('新游戏元婴首发直接携带霜火四招，保留起手技能与闻青蘅治疗', () => {
    store.initNewPlayer()
    const team = idle.prepareDummyPractice().players
    expect(team.map(p => p.heroCombat.id)).toEqual(['shen-zhaoxue','zhu-hongling','wen-qingheng'])
    expect(team.map(p => p.heroCombat.actives.map(s => s.name))).toEqual([
      ['点寒','回锋','穿霜'], ['朱签','引烛','百灯焚','封炉'], ['回春引','护脉']
    ])
    expect(team.every(p => p.heroCombat.actives.every(s => s.heroTier === 0))).toBe(true)
  })

  it.each([['shen-zhaoxue:1','huifeng'],['shen-zhaoxue:2','chuanshuang'],['zhu-hongling:1','baidengfen'],['zhu-hongling:2','fenglu']])('单招 %s 实际命中且只播一次', async (id,art) => {
    const enc = prepareSingleTrial(id, idle.prepareDummyPractice)
    await idle.executeRound({}, {encounter:enc})
    const {events,casts} = enc.presentation
    expect(events.some(e => e.skillId === id && e.hpLost > 0)).toBe(true)
    expect(Object.values(casts).map(c => c.art)).toEqual([art])
    if (art === 'baidengfen') expect(events.some(e => e.skillName === '引燃' && e.hpLost > 0)).toBe(true)
    if (art === 'fenglu') expect(enc.enemy.buffs.some(b => b.type === 'heal_down')).toBe(true)
  })

  it('试用剑式五击全中，不受默认闪避干扰，也不改变玩家技能与编排', async () => {
    randomSpy.mockReturnValue(.01)
    const before = [...store.sectMembers[0].equippedSkills]
    const trial = createSwordTrial()
    const enc = idle.prepareDummyPractice(trial)
    enc.previewChains = { [trial.id]: trial.equippedSkills }
    setDummyStrongMode(enc, true)
    await idle.executeRound({}, { encounter: enc })
    const beats = makeBattleBeats(enc.presentation.events)
    const hits = beats.filter(b => b.chainIndex && !b.isDodged && b.hpLost > 0)
    expect(hits.map(b => b.skillName)).toEqual(['照影', '穿霜', '折雪', '万痕归鞘', '无垠一剑'])
    expect(enc.presentation.shots).toEqual([])
    expect(Object.values(enc.presentation.casts).map(c=>c.art)).toContain('chuanshuang')
    expect(store.sectMembers[0].equippedSkills).toEqual(before)
    expect(store.skillChains).toEqual({})
    const steps = chainCadence(hits, 'elite', false, false)
    expect(steps[3]).toBeLessThan(steps[0])
    expect(steps[4]).toBeGreaterThan(steps[0])
    const crowded = [...hits, ...hits, ...hits]
    expect(chainCadence(crowded, 'elite', true, false).reduce((a,b) => a+b)).toBeLessThan(1520)
  })

  it.each(singleTrials.slice(4))('$name 在真实回合只播放一次，按实际目标结算',async ({id,ultimate})=>{
    store.bossKillAnimation=true
    const enc=prepareSingleTrial(id,idle.prepareDummyPractice)
    await idle.executeRound({},{encounter:enc})
    const packet=enc.presentation
    const config=castConfig(id)
    expect(Object.values(packet.casts)).toEqual([config])
    expect(packet.shots).toEqual([])
    expect(Object.values(packet.preludes)).toHaveLength(ultimate ? 1 : 0)
    expect(castExtraTime(packet)).toBe(ultimate ? 2812.5 + ULTIMATE_PRELUDE_MS + ULTIMATE_PRELUDE_LOAD_MS : 1875)
    const events=packet.events.filter(e=>e.skillId===id)
    expect(events.length).toBeGreaterThan(0)
    if(ultimate) expect(enc.players[0].rage.value).toBe(0)
    if(id==='wen-qingheng:0'||id==='wen-qingheng:extra'){
      expect(events[0].defenderId).toBe(enc.players[1].memberId)
      expect(events[0].amount).toBeGreaterThan(0)
    }
    if(id==='xie-guanxing:0')expect(packet.events.some(e=>e.skillName==='落枢·协击'&&e.hpLost>0)).toBe(true)
    if(id==='rage:xie-guanxing')expect(events.filter(e=>e.hpLost>0)).toHaveLength(3)
    if(id==='rage:wen-qingheng')expect(events.filter(e=>e.kind==='heal')).toHaveLength(3)
    if(id==='rage:wen-qingheng'||id==='rage:pei-zhenyue')expect(events.filter(e=>e.kind==='shield')).toHaveLength(3)
  })

  it('技能动画减速至原速度的 0.8 倍，怒气仍为十个元婴动画平均时长的 1.5 倍',()=>{
    expect(rageDuration({'skills/shen-zhaoxue:1/durationMs':2500})).toBe(3000)
  })

  it('五格实战逐击结算重复招式、剑痕和灵力，下回合不重放起手', async () => {
    const hero = store.sectMembers[0]
    store.teamMembers = [hero.id]
    const [a, b] = hero.equippedSkills
    store.setSkillChain(hero.id, [a, a, b, a, a])
    const enc = idle.prepareDummyPractice()
    enc.isDummyPractice = false
    setDummyStrongMode(enc, true)
    const start = enc.enemy.currentHealth
    await idle.executeRound({}, { encounter: enc })
    const hits = enc.presentation.events.filter(e => e.chainIndex)
    expect(hits.map(e => e.skillName)).toEqual(['点寒', '点寒', '回锋', '点寒', '点寒'])
    expect(hits.map(e => e.resources[hero.id].spirit)).toEqual([84, 68, 42, 26, 10])
    expect(start - enc.enemy.currentHealth).toBe(hits.reduce((sum, e) => sum + e.hpLost, 0))
    expect(enc.combatStats[hero.id].playerDamage).toBe(start - enc.enemy.currentHealth)
    await idle.executeRound({}, { encounter: enc })
    expect(enc.presentation.events.some(e => e.chainIndex)).toBe(false)
  })

  it('五式总费用不足只施放单式，不透支也不额外回灵', async () => {
    const hero=store.sectMembers[0]
    store.teamMembers=[hero.id]
    store.setSkillChain(hero.id,Array(5).fill(hero.equippedSkills[0]))
    const enc=idle.prepareDummyPractice()
    enc.isDummyPractice=false
    setDummyStrongMode(enc,true)
    enc.players[0].battleSpirit=35
    await idle.executeRound({}, {encounter:enc})
    const hits=enc.presentation.events.filter(e=>e.kind==='hit' && e.attackerId===hero.id)
    expect(hits.map(e=>e.skillName)).toEqual(['点寒'])
    expect(hits[0].chainIndex).toBeFalsy()
    expect(enc.players[0].battleSpirit).toBe(19)
  })

  it('实战缺剑痕跳过该式，七星阵禁技只普攻一次，离线同样结算', async () => {
    const hero = store.sectMembers[0]
    store.teamMembers = [hero.id]
    const [a, b] = hero.equippedSkills
    store.setSkillChain(hero.id, [b, a, a, a, b])
    async function fight(qixingFirstRound, animate) {
      const enc = idle.prepareDummyPractice()
      enc.isDummyPractice = false
      enc.players[0].qixingFirstRound = qixingFirstRound
      setDummyStrongMode(enc, true)
      await idle.executeRound({}, { encounter: enc, animate })
      return enc
    }
    const enc = await fight(false, true)
    expect(enc.presentation.events.filter(e => e.chainIndex).map(e => e.chainIndex)).toEqual([2,3,4,5])
    expect((await fight(false, false)).enemy.currentHealth).toBe(enc.enemy.currentHealth)
    const locked = await fight(true, true)
    expect(locked.presentation.events.filter(e => e.kind === 'hit')).toHaveLength(1)
    expect(locked.players[0].battleSpirit).toBe(100)
  })

  it('五主角：强敌木桩首回合按连招优先序真实施放', async () => {
    const hero = store.sectMembers[0]
    // 解锁到化神（穿霜可用）：穿霜无施放条件，首回合必可放
    hero.heroProgression.unlockedRealm = 2
    hero.heroProgression.level = 13
    syncHeroSkills(hero)
    const actives = hero.skills.filter(sk => sk.type === 'active' && hero.equippedSkills.includes(sk.id))
    const chuan = actives.find(sk => sk.name === '穿霜')
    const dian = actives.find(sk => sk.name === '点寒')
    expect(chuan && dian).toBeTruthy()
    const chain = [chuan.id, dian.id]
    const res = store.setSkillChain(hero.id, chain)
    expect(res.success).toBe(true)
    expect(store.getSkillChain(hero.id)).toEqual(chain)

    const enc = idle.prepareDummyPractice()
    setDummyStrongMode(enc, true)
    await idle.executeRound({}, { animate: true, encounter: enc })

    const p = enc.players.find(pl => pl.memberId === hero.id)
    expect(p.heroCombat.intent?.order).toEqual(chain)
    const events = enc.presentation?.events || []
    const heroCasts = events.filter(e => e.attackerId === hero.id && e.skillName)
    expect(heroCasts.some(e => e.skillName === '穿霜')).toBe(true)
    expect(heroCasts.some(e => e.skillName === '点寒')).toBe(false)
    // 连招触发必须在战斗日志中可见
    expect(enc.combatLog.join('\n')).toContain(`${hero.name}连招发动`)
  })

  it('旧版弟子：强敌木桩首回合按连招顺序施放', async () => {
    const chain = ['sword_vanguard_3', 'sword_vanguard_1']
    expect(store.setSkillChain('m_legacy', chain).success).toBe(true)

    const enc = idle.prepareDummyPractice()
    setDummyStrongMode(enc, true)
    await idle.executeRound({}, { animate: false, encounter: enc })

    const ms = idle.teamMemberStates.value.find(m => m.memberId === 'm_legacy')
    expect(ms._skillRotation).toEqual(['sword_vanguard_1'])
    expect(enc.combatLog.join('\n')).toContain('测试弟子连招发动')
    expect(enc.combatLog.join('\n')).toContain('测试剑式3')
    expect(enc.combatLog.join('\n')).not.toContain('测试剑式1')
  })
})
