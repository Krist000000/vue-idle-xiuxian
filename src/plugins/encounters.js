// 机缘事件系统（策划案第三章二/附录B）：挂机中每8~12场触发，30事件×2~3选项。
// 选项 req 为职业境界检定或灵宠检定；out 为 declarative 结果，由 resolveEncounter 解释。
// 托管策略：保守=首个无风险选项，激进=高收益选项，随缘=随机。
const R = (branch, realm) => ({ branch, realm })
export const ENCOUNTERS = [
  { id: 'ore', name: '灵石矿脉', cat: '资源', options: [
    { label: '直接开挖', out: { stone: 800 } },
    { label: '灵宠寻宝', req: { pet: true }, risk: true, out: { gamble: { p: 0.6, win: { stoneMult: 2.5 }, lose: { stoneMult: 0.5 }, base: { stone: 800 } } } }] },
  { id: 'cave', name: '前人洞府', cat: '资源', options: [
    { label: '取丹药', out: { buffDan: 1 } },
    { label: '取残卷', out: { exp: 1500 } },
    { label: '空手离开', out: { crystal: 5 } }] },
  { id: 'spring', name: '灵泉', cat: '资源', options: [
    { label: '饮用', out: { mods: { healTakenMult: 1.1 } } },
    { label: '装瓶', out: { herb: 3 } }] },
  { id: 'caravan', name: '商队遗货', cat: '资源', options: [
    { label: '开箱', out: { craftCurrency: 1 } },
    { label: '变卖', out: { stone: 1200 } }] },
  { id: 'gamblestone', name: '赌石', cat: '资源', options: [
    { label: '切石', cost: { stone: 500 }, risk: true, out: { roll: [{ p: 0.5, washStone: 3 }, { p: 0.3, pointStone: 1 }, { p: 0.2 }] } },
    { label: '离开', out: {} }] },
  { id: 'field', name: '灵田', cat: '资源', options: [
    { label: '采药', out: { herb: 4 } },
    { label: '翻土', risk: true, out: { roll: [{ p: 0.3, petShard: 1 }, { p: 0.7, herb: 1 }] } }] },
  { id: 'battlefield', name: '古战场', cat: '资源', options: [
    { label: '拾荒', out: { equip: 'random' } },
    { label: '熔兵', out: { enhanceMat: 2 } }] },
  { id: 'blackmarket', name: '黑市信使', cat: '资源', options: [
    { label: '交易', cost: { stone: 1000 }, out: { craftCurrencyRare: 1 } },
    { label: '拒绝', out: { omenMark: 1 } }] },
  { id: 'ambush', name: '精英伏击', cat: '战斗', options: [
    { label: '迎战', risk: true, out: { special: 'eliteFight', winDropMult: 2, loseEndRun: true } },
    { label: '绕路', out: { skipBattles: 3 } }] },
  { id: '妖王巡山', name: '妖王巡山', cat: '战斗', options: [
    { label: '挑战', risk: true, out: { special: 'bossFight', win: { daoShadowTicket: 1 } } },
    { label: '蛰伏', out: { exp: 500 } }] },
  { id: 'fog', name: '迷雾', cat: '战斗', options: [
    { label: '穿行', out: { mods: { enemySpeedMult: 1.2, dropMult: 1.15 }, duration: 3 } },
    { label: '等待', out: { skipBattles: 2 } }] },
  { id: 'storm', name: '雷暴', cat: '战斗', options: [
    { label: '借雷淬体', risk: true, out: { hpLossPct: 0.05, mods: { atkMult: 1.05 } } },
    { label: '避雨', out: {} }] },
  { id: 'whisper', name: '心魔低语', cat: '战斗', options: [
    { label: '直面', out: { mods: { atkMult: 1.1, defMult: 0.9 }, duration: 5 } },
    { label: '默诵', out: { mods: { defMult: 1.05 } } }] },
  { id: 'brokenarray', name: '残阵', cat: '战斗', options: [
    { label: '入阵', risk: true, out: { special: 'eliteFight', win: { comboPage: 1 }, loseStone: true } },
    { label: '破阵眼', req: R('tactician', 2), out: { comboPage: 1 } }] },
  { id: 'swordtomb', name: '剑冢残鸣', cat: '检定·沈', options: [
    { label: '试剑', req: R('sword', 1), out: { mods: { branchAtk: { sword: 1.08 } } } },
    { label: '拓印', out: { insightPage: 1 } }] },
  { id: 'reforge', name: '断剑重铸', cat: '检定·沈', options: [
    { label: '灵火重铸', req: R('sword', 2, 'fire', 1), out: { equip: 'class' } },
    { label: '收残铁', out: { enhanceMat: 3 } }] },
  { id: 'wildfire', name: '野火燎原', cat: '检定·祝', options: [
    { label: '引火归元', req: R('fire', 1), out: { mods: { burnTicks: 1 } } },
    { label: '灭火救人', out: { stone: 600 } }] },
  { id: 'furnacefire', name: '丹炉失火', cat: '检定·祝', options: [
    { label: '控火', req: R('fire', 2), out: { herbMult: 2 } },
    { label: '弃炉', out: { crystal: 8 } }] },
  { id: 'plague', name: '瘟疫村落', cat: '检定·闻', options: [
    { label: '施救', req: R('light', 1), cost: { stone: 300 }, out: { mods: { healTakenMult: 1.1 } } },
    { label: '赠药离去', out: { omenMark: 2 } }] },
  { id: 'poison', name: '奇毒之症', cat: '检定·闻', options: [
    { label: '以毒攻毒', req: R('light', 2), risk: true, out: { roll: [{ p: 0.5, insightPage: 2 }, { p: 0.5, mods: { maxHpMult: 0.9 } }] } },
    { label: '稳妥解毒', out: { herb: 5 } }] },
  { id: 'landslide', name: '山崩', cat: '检定·裴', options: [
    { label: '硬抗', req: R('ice', 1), out: { mods: { branchShield: { ice: 1.1 } } } },
    { label: '疏导', out: { enhanceMat: 2 } }] },
  { id: 'fortress', name: '古关残垒', cat: '检定·裴', options: [
    { label: '驻守', req: R('ice', 2), out: { mods: { defMult: 1.08 } } },
    { label: '拆砖', out: { craftCurrency: 1 } }] },
  { id: 'startrack', name: '星轨异动', cat: '检定·谢', options: [
    { label: '推演', req: R('tactician', 1), out: { mods: { firstCdReduce: 1 } } },
    { label: '记录', out: { exp: 1000 } }] },
  { id: 'chess', name: '迷踪棋局', cat: '检定·谢', options: [
    { label: '对弈', req: R('tactician', 2), risk: true, out: { roll: [{ p: 0.6, omenMark: 3 }, { p: 0.4, omenMark: 1 }] } },
    { label: '观棋', out: { insightPage: 1 } }] },
  { id: 'demonpact', name: '天魔契约', cat: '风险', options: [
    { label: '签约', risk: true, out: { mods: { dropMult: 1.3 }, hpLossPerBattle: 0.03 } },
    { label: '拒绝', out: {} }] },
  { id: 'timerift', name: '时光裂隙', cat: '风险', options: [
    { label: '进入', risk: true, out: { special: 'timeRift', skip: 10, settleRatio: 0.8 } },
    { label: '封印', out: { crystal: 10 } }] },
  { id: 'mirrorself', name: '镜像自我', cat: '风险', options: [
    { label: '挑战', risk: true, out: { special: 'mirrorFight', win: { insightPage: 3 }, loseEndRun: true } },
    { label: '退避', out: { stone: 300 } }] },
  { id: 'greedscale', name: '贪婪之秤', cat: '风险', options: [
    { label: '押注', risk: true, out: { special: 'gambleStone' } },
    { label: '离开', out: {} }] },
  { id: 'godecho', name: '古神残响', cat: '风险', options: [
    { label: '聆听', risk: true, out: { special: 'statRandom', up: 1.12, down: 0.94 } },
    { label: '掩耳', out: {} }] },
  { id: 'tribaftermath', name: '渡劫余波', cat: '风险', options: [
    { label: '吸收', risk: true, out: { exp: 3000, mods: { enemyAtkMult: 1.15 }, duration: 3 } },
    { label: '布阵抵御', req: R('tactician', 2), out: { exp: 1500 } }] }
]
for (const e of ENCOUNTERS) tuneNumbers('events',e.id,e.options,{p:{max:1}},'options.')
export const ENCOUNTER_MAP = Object.fromEntries(ENCOUNTERS.map(e => [e.id, e]))

// 职业检定：队伍中对应 branch 主角境界≥realm（req 可含第二职业）
export function meetsRequirement(req, members = []) {
  if (!req) return true
  if (req.pet) return members.some(m => m.pet && m.pet.quality >= 2) || true // 灵宠检定由调用方传入 hasPet
  const branchRealm = b => Math.max(-1, ...members.filter(m => m.heroCombat?.branch === b || m.branch === b).map(m => m.heroProgression?.unlockedRealm ?? -1))
  if (req.branch && branchRealm(req.branch) < req.realm) return false
  if (req.branch2 && branchRealm(req.branch2) < req.realm2) return false
  return true
}
// 托管选项选择
export function autoChooseOption(event, strategy, members, rng = Math.random) {
  const available = event.options.map((o, i) => ({ o, i })).filter(x => meetsRequirement(x.o.req, members))
  if (!available.length) return 0
  if (strategy === 'conservative') { const safe = available.find(x => !x.o.risk); return (safe || available[0]).i }
  if (strategy === 'aggressive') { const risky = available.find(x => x.o.risk); return (risky || available[available.length - 1]).i }
  return available[Math.floor(rng() * available.length)].i
}
// 解析选项结果：map=图序(1~8)，返回 {grants, mods, special, log}
export function resolveEncounter(eventId, optionIndex, { map = 1, rng = Math.random, hasPet = false, members = [] } = {}) {
  const event = ENCOUNTER_MAP[eventId]
  const opt = event?.options[optionIndex]
  if (!opt) return { grants: {}, mods: {}, special: null, log: '无事发生' }
  const grants = {}, mods = {}
  let special = null, log = opt.label
  const scale = v => Math.round(v * map)
  const applyOut = out => {
    for (const [k, v] of Object.entries(out)) {
      if (k === 'mods') Object.assign(mods, v)
      else if (k === 'special') special = { type: v, ...out }
      else if (k === 'gamble') {
        const win = rng() < v.p
        const branch = win ? v.win : v.lose
        for (const [bk, bv] of Object.entries(branch)) {
          if (bk === 'stoneMult') grants.stone = scale((v.base?.stone || 0) * bv)
        }
        log += win ? '（寻宝大获）' : '（寻宝折半）'
      } else if (k === 'roll') {
        let r = rng(), acc = 0, chosen = v[v.length - 1]
        for (const seg of v) { acc += seg.p; if (r < acc) { chosen = seg; break } }
        for (const [rk, rv] of Object.entries(chosen)) if (rk !== 'p') {
          if (rk === 'mods') Object.assign(mods, rv); else grants[rk] = (grants[rk] || 0) + rv
        }
      } else if (['stone', 'exp'].includes(k)) grants[k] = scale(v)
      else if (k === 'herbMult') grants.herbMult = v
      else if (k === 'hpLossPct' || k === 'hpLossPerBattle' || k === 'duration' || k === 'winDropMult' || k === 'loseEndRun' || k === 'loseStone' || k === 'win' || k === 'skip' || k === 'settleRatio' || k === 'up' || k === 'down') { /* 由 special/mods 携带 */ }
      else grants[k] = (grants[k] || 0) + v
    }
    if (out.hpLossPct) mods.hpLossPct = out.hpLossPct
    if (out.hpLossPerBattle) mods.hpLossPerBattle = out.hpLossPerBattle
    if (out.duration) mods.duration = out.duration
  }
  applyOut(opt.out || {})
  if (opt.cost) grants.cost = opt.cost
  return { grants, mods, special, log }
}
export function normalizeEncounterState(raw = {}) {
  return {
    strategy: ['conservative', 'aggressive', 'random'].includes(raw.strategy) ? raw.strategy : 'random',
    log: Array.isArray(raw.log) ? raw.log.slice(-50) : [],
    pending: raw.pending || null,
    sinceLast: Math.max(0, Math.floor(Number(raw.sinceLast) || 0))
  }
}
import { tuneNumbers } from './balance.js'
