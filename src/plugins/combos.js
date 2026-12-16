// 双人合击技：把「五人各打各的」缝成「队」。
// 每对主角 2 个合击，共 10 个。槽位：合体境(1)/二转(2)/三转(3)。
// 触发逻辑在 heroCombat 内实现（需访问剑痕/灼烧/星标记/阵/护盾等内部状态）。

export const COMBOS = Object.freeze([
  { id: 'frostfire', name: '霜火淬刃', heroes: ['shen-zhaoxue', 'zhu-hongling'], cd: 4, cap: 3, unlock: 'combo',
    trigger: '沈照雪穿霜击破后 1 轮内祝红绫命中同一目标', desc: '引爆全部灼烧且倍率×1.25，不消耗层数' },
  { id: 'froststar', name: '寒星引路', heroes: ['shen-zhaoxue', 'xie-guanxing'], cd: 3, cap: 4, unlock: 'combo',
    trigger: '谢观星照星后沈照雪命中星标记目标', desc: '该次回锋不耗剑痕（需≥2痕）' },
  { id: 'torchnight', name: '焰炬照夜', heroes: ['zhu-hongling', 'xie-guanxing'], cd: 4, cap: 3, unlock: 'combo',
    trigger: '落枢阵生效期间祝红绫百灯焚命中', desc: '本次引燃上限 2→3 层' },
  { id: 'burnshield', name: '灼盾燎原', heroes: ['zhu-hongling', 'pei-zhenyue'], cd: 0, cap: 2, unlock: 'combo',
    trigger: '裴镇岳护盾被击破时目标身上有灼烧', desc: '灼烧立即跳 1 次，裴镇岳获 4% 最大生命护盾' },
  { id: 'greenflame', name: '青焰还春', heroes: ['zhu-hongling', 'wen-qingheng'], cd: 0, cap: 3, unlock: 'combo',
    trigger: '祝红绫引燃结算后闻青蘅同回合治疗', desc: '该次治疗量+25%' },
  { id: 'medshield', name: '药盾同源', heroes: ['wen-qingheng', 'pei-zhenyue'], cd: 0, cap: 3, unlock: 'combo',
    trigger: '闻青蘅续脉散 HoT 与裴镇岳护盾同在一名队友身上', desc: '每次 HoT 跳动为该队友补 2% 最大生命护盾' },
  { id: 'starshield', name: '星落盾开', heroes: ['xie-guanxing', 'pei-zhenyue'], cd: 5, cap: 2, unlock: 'combo',
    trigger: '照星标记目标被裴镇岳叩关命中', desc: '全队获 5% 最大生命护盾' },
  { id: 'rocksword', name: '磐岩剑冢', heroes: ['pei-zhenyue', 'shen-zhaoxue'], cd: 4, cap: 3, unlock: 'combo',
    trigger: '裴镇岳回岩消费岩势后沈照雪同回合命中', desc: '沈照雪该次直击附加岩势层数×0.15 倍率伤害' },
  { id: 'borrowfire', name: '借火布阵', heroes: ['xie-guanxing', 'zhu-hongling'], cd: 0, cap: 3, unlock: 'combo',
    trigger: '协击触发时祝红绫有灼烧在场', desc: '该次协击附 0.15×攻击灼烧 2 跳' },
  { id: 'springbalance', name: '回春定衡', heroes: ['wen-qingheng', 'xie-guanxing'], cd: 3, cap: 3, unlock: 'combo',
    trigger: '定衡减 CD 作用于闻青蘅', desc: '闻青蘅下一个治疗技能倍率+0.08' }
])

tuneRows('combos',COMBOS,{cd:{integer:true,max:99},cap:{min:1,max:99,integer:true},desc:{}})
export const COMBO_MAP = Object.freeze(Object.fromEntries(COMBOS.map(c => [c.id, c])))

// 槽位数：合体境(unlockedRealm>=4)1 / 二转(cycle>=2)2 / 三转(cycle>=3)3
export function getComboSlotCount(progress) {
  const cycle = progress?.cycle || 1
  if (cycle >= 3) return 3
  if (cycle >= 2) return 2
  if ((progress?.unlockedRealm || 0) >= 4) return 1
  return 0
}

export function normalizeComboState(raw) {
  const unlocked = Array.isArray(raw?.unlocked) ? raw.unlocked.filter(id => COMBO_MAP[id]) : []
  const pages = {}
  if (raw?.pages && typeof raw.pages === 'object') {
    for (const c of COMBOS) {
      const n = Math.max(0, Math.floor(Number(raw.pages[c.id]) || 0))
      if (n) pages[c.id] = Math.min(20, n)
    }
  }
  const equipped = Array.isArray(raw?.equipped) ? raw.equipped.filter(id => unlocked.includes(id)) : []
  return { unlocked, equipped, pages }
}

// 残页解锁：累计 20 张自动解锁
export function addComboPages(state, comboId, count = 1) {
  if (!COMBO_MAP[comboId]) return false
  state.pages ||= {}
  state.unlocked ||= []
  state.pages[comboId] = Math.min(20, (state.pages[comboId] || 0) + count)
  if (state.pages[comboId] >= 20 && !state.unlocked.includes(comboId)) {
    state.unlocked.push(comboId)
    return true
  }
  return false
}

// 取队伍已装配且双方都在场的合击 id 列表
export function getTeamCombos(players, comboState) {
  const equipped = comboState?.equipped || []
  const present = new Set(players.map(p => p.heroCombat?.id).filter(Boolean))
  return equipped.filter(id => {
    const c = COMBO_MAP[id]
    return c && c.heroes.every(h => present.has(h))
  })
}
import { tuneRows } from './balance.js'
