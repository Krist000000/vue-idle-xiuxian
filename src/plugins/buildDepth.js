// 构筑深度（策划案第四章）：第三分支 + 15终结被动 + 12刻印 + 50参悟 + 45级第二天赋 + 15命名流派。
// 参悟/刻印/终结/天赋的效果统一表达为 getSupportMods 同形 mod，由战斗引擎 modsFor 合并消费。
export const THIRD_BRANCHES = {
  'shen-zhaoxue': { id: 'cangjian', name: '藏剑', desc: '剑痕上限+2至6层；耗痕技倍率-15%、每痕追加+0.10；点寒叠痕+1但伤害-20%。' },
  'zhu-hongling': { id: 'chuandeng', name: '传灯', desc: '目标死亡剩余灼烧转移至下一敌人并保留跳数；朱签跳数+1但每跳-15%；封炉抑疗+1轮。' },
  'wen-qingheng': { id: 'yishenruyao', name: '以身入药', desc: '治疗可耗自身8%气血换1.5倍疗量（自身<30%禁用）；回春引默认启用。' },
  'pei-zhenyue': { id: 'shanbuguolai', name: '山不过来', desc: '横关改光环：全队直伤12%由裴分担不限次；自身护盾获取+30%；立山自身份额降至30%但横关冷却-1。' },
  'xie-guanxing': { id: 'douzhuanxingyi', name: '斗转星移', desc: '照星标记叠2层，每层队友直击无视15%防御；落枢协击复制触发者技能30%伤害，持续+2轮。' }
}
// 15条分支的终结被动（二转后生效）
export const FINISHERS = {
  '并霜': { name: '霜华', mods: { damageMult: 1.15 } },
  '归锋': { name: '锋回', mods: { flags: { guaranteedCritAfterSpend: true } } },
  '藏剑': { name: '鞘中天下', mods: { flags: { sixMarkCrit: true, critDamageAdd: 0.5 } } },
  '长明': { name: '薪传', mods: { burnTicksDelta: 1 } },
  '双芯': { name: '焚野', mods: { burnRatioMult: 1.06 } },
  '传灯': { name: '灯灯相续', mods: { flags: { thirdIgniteExtraTick: true } } },
  '深诊': { name: '回春', mods: { flags: { healThresholdUp: 0.8 } } },
  '回露': { name: '玉露', mods: { shieldMult: 1.04 } },
  '以身入药': { name: '药人', mods: { flags: { selfHpLossHealBoost: true } } },
  '厚垒': { name: '万仞', mods: { shieldMult: 1.06 } },
  '护众': { name: '共济', mods: { shieldMult: 1.06 } },
  '山不过来': { name: '我即山岳', mods: { flags: { lowHpTeamReduce: true } } },
  '守枢': { name: '长夜', mods: { flags: { pivotDurationAdd: 1 } } },
  '借法': { name: '借力', mods: { flags: { assistMultAdd: 0.25 } } },
  '斗转星移': { name: '周天', mods: { flags: { assistCdReduce: true } } }
}
export const BRANCH_NAMES = {
  'shen-zhaoxue': ['并霜', '归锋', '藏剑'],
  'zhu-hongling': ['长明', '双芯', '传灯'],
  'wen-qingheng': ['深诊', '回露', '以身入药'],
  'pei-zhenyue': ['厚垒', '护众', '山不过来'],
  'xie-guanxing': ['守枢', '借法', '斗转星移']
}
// 12刻印（旧4 + 新8）
export const SIGILS_EXT = {
  tempo: { name: '息轮', tag: '节奏', desc: '每场首个主动冷却-1轮。' },
  force: { name: '穿云', tag: '攻', desc: '主动直击伤害+8%。' },
  aid: { name: '承露', tag: '辅', desc: '职业治疗与护盾+8%。' },
  opening: { name: '先机', tag: '守', desc: '开战自身5%气血护盾。' },
  borrow: { name: '借势', tag: '节奏', desc: '合击触发后自身冷却-1，每轮一次。' },
  ember: { name: '余烬', tag: '攻', desc: '灼烧自然结束追加一跳12%攻击，每轮一次。' },
  coldedge: { name: '寒锋', tag: '攻', desc: '对削防目标直击+10%。' },
  rockheart: { name: '磐心', tag: '守', desc: '自身护盾被击破获15%气血护盾，每场一次。' },
  comrade: { name: '同袍', tag: '辅', desc: '对队友治疗与护盾+6%，对自身-3%。' },
  startrack: { name: '星轨', tag: '节奏', desc: '星标记与协击阵同在时协击伤害+20%。' },
  bloodthirst: { name: '渴血', tag: '攻', desc: '直击吸血5%。' },
  return: { name: '归元', tag: '节奏', desc: '普攻回灵 +8 点。' }
}
// 50参悟（每技能甲乙两线互斥），mod 同 getSupportMods 形
const I = (hero, skill, aName, aMods, bName, bMods) => ({ hero, skill, a: { name: aName, mods: aMods }, b: { name: bName, mods: bMods } })
export const INSIGHTS = [
  I('shen-zhaoxue', '点寒', '寒光', { flags: { markAdd: 1 }, damageMult: 0.9 }, '透骨', { flags: { defensePierce: 0.15 } }),
  I('shen-zhaoxue', '回锋', '连环', { flags: { markRefund: 1 } }, '崩山', { damageMult: 1.08, cdDelta: 1 }),
  I('shen-zhaoxue', '穿霜', '破甲', { flags: { defensePierce: 0.15 } }, '追魂', { damageMult: 1.25 }),
  I('shen-zhaoxue', '截锋', '快剑', { cdDelta: -1 }, '叠浪', { flags: { markAdd: 2 }, damageMult: 0.75 }),
  I('shen-zhaoxue', '无垠一剑', '太白遗风', { flags: { markRefund: 2 } }, '一剑开天', { damageMult: 1.3, cdDelta: 2 }),
  I('zhu-hongling', '朱签', '文火', { burnTicksDelta: 1, burnRatioMult: 0.85 }, '武火', { flags: { burnFirstNow: true } }),
  I('zhu-hongling', '百灯焚', '燎原', { flags: { igniteLeaveTick: true } }, '爆燃', { igniteBonus: 0.10 }),
  I('zhu-hongling', '封炉', '窒息', { flags: { healSuppressAdd: 0.1 } }, '闷烧', { burnTicksDelta: 2 }),
  I('zhu-hongling', '引烛', '续明', { burnTicksDelta: 2 }, '挑灯', { burnTicksDelta: 1, flags: { markAdd: 1 } }),
  I('zhu-hongling', '万灯照劫', '万家生佛', { flags: { igniteCapAdd: 1 } }, '劫火', { igniteBonus: 0.15, spiritMult: 1.15 }),
  I('wen-qingheng', '回春引', '急救', { flags: { healLowTargetBoost: 0.2 } }, '缓释', { flags: { healTwoTicks: true }, healMult: 1.2 }),
  I('wen-qingheng', '净露', '广净', { flags: { cleanseTwo: true }, healMult: 0.6 }, '深净', { flags: { cleanseShield: 0.05 } }),
  I('wen-qingheng', '续脉散', '长效', { burnTicksDelta: 1 }, '速效', { flags: { firstTickBoost: 1.5 } }),
  I('wen-qingheng', '护脉', '厚盾', { shieldMult: 1.04 }, '广护', { flags: { shieldExtraTarget: true } }),
  I('wen-qingheng', '返照金丹', '回光', { flags: { healLowTargetBoost: 0.5 } }, '丹衣', { shieldMult: 1.10 }),
  I('pei-zhenyue', '立山', '独峙', { shieldMult: 1.10 }, '广厦', { flags: { shieldExtraTarget: true } }),
  I('pei-zhenyue', '回岩', '崩岩', { damageMult: 1.06 }, '回流', { flags: { hitShieldAdd: 0.04 } }),
  I('pei-zhenyue', '横关', '铁索', { flags: { coverAdd: 0.08 } }, '长关', { shieldDurationDelta: 1 }),
  I('pei-zhenyue', '叩关', '重叩', { damageMult: 1.2 }, '坚叩', { shieldMult: 1.05 }),
  I('pei-zhenyue', '不动金关', '山岳', { flags: { teamShieldAdd: 0.05 } }, '金汤', { shieldMult: 1.3, flags: { markRefund: 1 } }),
  I('xie-guanxing', '落枢', '久视', { shieldDurationDelta: 1 }, '烈枢', { flags: { assistMultAdd: 0.25 } }),
  I('xie-guanxing', '封步', '夺志', { flags: { weakenAdd: 0.05 } }, '迟滞', { flags: { speedDown: 0.2 } }),
  I('xie-guanxing', '定衡', '双衡', { flags: { cdExtraTarget: true } }, '深衡', { cdDelta: -2 }),
  I('xie-guanxing', '照星', '双星', { flags: { markAdd: 1, defensePierce: 0.15 } }, '朗照', { shieldDurationDelta: 1 }),
  I('xie-guanxing', '太一巡天', '周天', { flags: { assistCdReduce: true } }, '太一', { flags: { assistMultAdd: 0.5 }, spiritMult: 1.2 })
]
export const INSIGHT_MAP = Object.fromEntries(INSIGHTS.map(i => [i.skill, i]))
// 取某技能已选参悟线 mod
export function getInsightMods(insights, skillName) {
  const line = insights?.[skillName]
  const def = INSIGHT_MAP[skillName]
  if (!def || !line) return null
  return (line === 'a' ? def.a : def.b).mods
}
// 第二天赋（45级）：恒/疾
export const TALENT2 = {
  heng: { name: '恒', desc: '持续类效果+1跳/轮（灼烧、续脉散、落枢、封步抑疗）。' },
  ji: { name: '疾', desc: '冷却≤3轮的主动冷却-1（最少1轮）。' }
}
export const TALENT2_COMBOS = { origin_heng: '守正', origin_ji: '出奇', mastery_heng: '恒久', mastery_ji: '速攻' }
// 15命名流派（验收基准）
export const SCHOOLS = [
  { hero: 'shen-zhaoxue', name: '霜爆流', branch: '并霜', sigils: ['force', 'coldedge'], insights: { 回锋: 'b', 穿霜: 'b' }, combo: 'frostfire', formation: 'fengshi' },
  { hero: 'shen-zhaoxue', name: '循环回锋流', branch: '归锋', sigils: ['tempo', 'return'], insights: { 回锋: 'a', 截锋: 'a' }, combo: 'rocksword', formation: 'yanxing' },
  { hero: 'shen-zhaoxue', name: '一线斩杀流', branch: '藏剑', sigils: ['force', 'borrow'], insights: { 截锋: 'b', 无垠一剑: 'a' }, combo: 'froststar', formation: 'fengshi' },
  { hero: 'zhu-hongling', name: '文火慢烧流', branch: '长明', sigils: ['ember', 'borrow'], insights: { 朱签: 'a', 封炉: 'b' }, combo: 'borrowfire', formation: 'yanxing' },
  { hero: 'zhu-hongling', name: '爆燃流', branch: '双芯', sigils: ['force', 'coldedge'], insights: { 百灯焚: 'b', 万灯照劫: 'b' }, combo: 'torchnight', formation: 'fengshi' },
  { hero: 'zhu-hongling', name: '传灯流', branch: '传灯', sigils: ['ember', 'startrack'], insights: { 朱签: 'a', 万灯照劫: 'a' }, combo: 'burnshield', formation: 'heyi' },
  { hero: 'wen-qingheng', name: '急救流', branch: '深诊', sigils: ['aid', 'comrade'], insights: { 回春引: 'a', 续脉散: 'b' }, combo: 'springbalance', formation: 'guixuan' },
  { hero: 'wen-qingheng', name: '盾医流', branch: '回露', sigils: ['aid', 'rockheart'], insights: { 护脉: 'b', 护脉: 'a' }, combo: 'medshield', formation: 'guixuan' },
  { hero: 'wen-qingheng', name: '药人流', branch: '以身入药', sigils: ['aid', 'comrade'], insights: { 回春引: 'b', 返照金丹: 'b' }, combo: 'greenflame', formation: 'fengshi' },
  { hero: 'pei-zhenyue', name: '主盾流', branch: '厚垒', sigils: ['aid', 'rockheart'], insights: { 立山: 'a', 叩关: 'b' }, combo: 'medshield', formation: 'guixuan' },
  { hero: 'pei-zhenyue', name: '反击流', branch: '护众', sigils: ['rockheart', 'borrow'], insights: { 回岩: 'a', 横关: 'a' }, combo: 'rocksword', formation: 'guixuan' },
  { hero: 'pei-zhenyue', name: '山岳光环流', branch: '山不过来', sigils: ['aid', 'comrade'], insights: { 横关: 'b', 不动金关: 'b' }, combo: 'starshield', formation: 'qixing' },
  { hero: 'xie-guanxing', name: '协击流', branch: '守枢', sigils: ['startrack', 'borrow'], insights: { 落枢: 'a', 太一巡天: 'a' }, combo: 'starshield', formation: 'heyi' },
  { hero: 'xie-guanxing', name: '削弱流', branch: '借法', sigils: ['tempo', 'coldedge'], insights: { 封步: 'a', 定衡: 'b' }, combo: 'borrowfire', formation: 'yanxing' },
  { hero: 'xie-guanxing', name: '星轨流', branch: '斗转星移', sigils: ['startrack', 'return'], insights: { 照星: 'a', 太一巡天: 'b' }, combo: 'froststar', formation: 'yanxing' }
]
// 合并两个同形 mod（乘区相乘、加区相加、flags 取或）
export function mergeMods(base, extra) {
  if (!extra) return base
  const out = { ...base, flags: { ...base.flags } }
  for (const k of ['damageMult', 'healMult', 'shieldMult', 'spiritMult', 'burnRatioMult']) if (extra[k] != null) out[k] = (out[k] ?? 1) * extra[k]
  for (const k of ['cdDelta', 'burnTicksDelta', 'igniteBonus', 'shieldDurationDelta']) if (extra[k] != null) out[k] = (out[k] || 0) + extra[k]
  if (extra.flags) for (const [k, v] of Object.entries(extra.flags)) out.flags[k] = typeof v === 'boolean' ? (out.flags[k] || v) : Math.max(out.flags[k] || 0, v)
  return out
}
