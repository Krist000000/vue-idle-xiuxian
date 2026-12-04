// node scripts/audit-hero-runtime.mjs [runs per opponent and composition]
import { createServer } from 'vite'

const runs = Number(process.argv[2] || 32)
if (!Number.isInteger(runs) || runs < 1) throw new Error('Expected a positive integer sample count')
const server = await createServer({ server: { middlewareMode: true, watch: null, ws: false }, appType: 'custom' })
const originalRandom = Math.random
try {
  const { usePlayerStore } = await server.ssrLoadModule('/src/stores/player.js')
  const { createPinia, setActivePinia } = await import('pinia')
  if (!globalThis.localStorage?.getItem) {
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  }
  setActivePinia(createPinia())
  const store = usePlayerStore()
  const { zones } = await server.ssrLoadModule('/src/plugins/zones.js')
  const { createHeroRoster, normalizeHeroProgression, syncHeroSkills, syncHeroStats } = await server.ssrLoadModule('/src/plugins/heroProgression.js')
  const { heroGear } = await server.ssrLoadModule('/src/plugins/heroGear.js')
  const { useIdleSystem, generateEquipment, generateZoneEnemy, createBossEnemy, createMemberCombatEntity } = await server.ssrLoadModule('/src/composables/useIdleSystem.js')
  const idle = useIdleSystem()
  const teams = [[0, 1, 2], [0, 1, 3], [0, 1, 4], [0, 2, 3], [0, 2, 4], [0, 3, 4], [1, 2, 3], [1, 2, 4], [1, 3, 4], [2, 3, 4]]
  const slots = ['artifact', 'head', 'body', 'legs', 'feet', 'shoulder', 'hands', 'wrist', 'necklace', 'ring1', 'ring2', 'belt']
  function seed(initial) {
    let state = initial
    Math.random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state / 4294967296
    }
  }
  function prepare(level, source, profile) {
    return createHeroRoster().map(member => {
      const reborn = profile === 'reborn'
      member.heroProgression = normalizeHeroProgression({ level: reborn ? Math.max(1, level - 6) : level, cycle: reborn ? 2 : 1, natalBranch: reborn ? 'right' : null, sigils: ['force', 'aid', 'tempo'] })
      syncHeroStats(member)
      syncHeroSkills(member)
      if (profile === 'advanced' && level >= 19) {
        // 职业循环不是把等级最高的三个技能直接塞进去：保留产资源和消费配对。
        const loadouts = {
          'shen-zhaoxue': [3, level >= 55 ? 9 : 4, 2],
          'zhu-hongling': [0, level >= 43 ? 7 : 3, level >= 55 ? 9 : 1],
          'wen-qingheng': [3, level >= 31 ? 5 : 2, level >= 37 ? 6 : 1],
          'pei-zhenyue': [3, level >= 25 ? 4 : 2, level >= 31 ? 5 : 1],
          'xie-guanxing': [level >= 55 ? 9 : level >= 25 ? 4 : 0, 3, level >= 31 ? 5 : 2]
        }
        const chosen = loadouts[member.templateId].map(tier => `${member.templateId}:${tier}`)
        const available = new Set(member.skills.map(skill => skill.id))
        member.equippedSkills = chosen.filter(id => available.has(id))
        member.equippedPassives = [member.equippedPassives[0], ...chosen.map(id => `${member.templateId}:p${2 * Number(id.split(':')[1])}`)].filter(id => available.has(id))
        member.heroProgression.talent = level >= 25 ? 'mastery' : null
      }
      const set = heroGear.find(entry => entry.hero === member.templateId)
      const targeted = ['build', 'advanced', 'reborn'].includes(profile)
      const rarity = targeted ? 'legendary' : 'rare'
      const wanted = new Set(profile === 'bare' ? [] : profile === 'entry' ? ['artifact', 'body', 'legs', 'hands'] : slots)
      for (let roll = 0; wanted.size && roll < 3000; roll++) {
        const piece = generateEquipment(rarity, source, { professionLoot: targeted, hero: member.templateId })
        if (!wanted.has(piece.slot)) continue
        if (targeted && set.pieces.includes(piece.slot) && piece.setId !== set.id) continue
        if (targeted && piece.slot === set.legendary.slot && piece.legendaryEffect !== set.legendary.id) continue
        member.equippedArtifacts[piece.slot] = piece
        wanted.delete(piece.slot)
      }
      if (wanted.size) throw new Error(`Missing requested equipment: ${[...wanted]}`)
      return member
    })
  }
  function summarize(rounds, total) {
    rounds.sort((a, b) => a - b)
    return `${Math.round(100 * rounds.length / total)}% / ${rounds[Math.ceil(rounds.length / 2) - 1] ?? '–'}`
  }
  const levels = [1, 7, 13, 19, 25, 31, 43, 49]
  const results = []
  for (const [zoneIndex, zone] of zones.entries()) {
    const diff = zone.difficulties.find(d => d.key === 'xiongxian')
    const effective = idle.buildEffectiveZone(zone, diff, !process.env.HERO_AUDIT_BASELINE)
    const sourceZone = zones[Math.max(0, zoneIndex - 1)]
    const priorSource = idle.buildEffectiveZone(sourceZone, sourceZone.difficulties[zoneIndex === 0 ? 0 : 2])
    const profiles = zoneIndex === 0 ? ['bare', 'entry', 'build', 'reborn'] : ['entry', 'build', 'reborn']
    if (zoneIndex >= 3) profiles.push('advanced')
    for (const profile of profiles) {
      const source = profile === 'entry' || profile === 'bare' ? priorSource : idle.buildEffectiveZone(zone, zone.difficulties[0])
      seed(713 + zoneIndex)
      const roster = prepare(levels[zoneIndex], source, profile)
      const row = { map: zone.name, profile }
      for (const tier of ['normal', 'elite', 'boss']) {
        const winRounds = []
        const opponents = tier === 'boss' ? effective.bosses : [null]
        for (const indices of teams) {
          store.sectMembers = indices.map(index => roster[index])
          store.teamMembers = store.sectMembers.map(member => member.id)
          for (const boss of opponents) {
            for (let trial = 0; trial < runs; trial++) {
              seed(13579 + trial * 7919)
               const enemies = boss ? [createBossEnemy(boss, effective)] : generateZoneEnemy(effective, tier === 'normal' ? 1 : 5, diff.key, false).enemies
               const enemy = enemies[0]
              const players = store.sectMembers.map(createMemberCombatEntity)
               idle.currentEncounter.value = { players, enemy, enemies, round: 0, inProgress: true, combatLog: [], combatStats: {} }
              for (let round = 1; round <= 50; round++) {
                const outcome = await idle.executeRound(effective, { animate: false })
                if (!outcome.finished) continue
                if (outcome.victory) winRounds.push(round)
                break
              }
            }
          }
        }
        row[tier] = summarize(winRounds, teams.length * opponents.length * runs)
      }
      results.push(row)
    }
  }
  console.table(results)
  console.log(`凶险档，${runs} 种子 × 10 队伍；列值为胜率 / 胜场中位轮数。Boss 覆盖每图全部普通首领。`)
} finally {
  Math.random = originalRandom
  await server.close()
}
