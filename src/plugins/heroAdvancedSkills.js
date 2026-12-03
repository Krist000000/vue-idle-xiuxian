// 每行对应返虚至金仙的一项主动与两项专属被动。倍率以最终攻击 A、最大气血 H 为准。
export const advancedSkills = {
  'shen-zhaoxue': [
    ['照影', 3, 'swordBuild', 1.32, 2, '镜锋', '映壁'],
    ['折雪', 4, 'swordSpend', 1.28, .34, '折芒', '雪返'],
    ['横霜', 5, 'swordBreak', 1.74, .45, '霜隙', '凝锋'],
    ['天隙斩', 5, 'swordSpend', 1.46, .43, '入隙', '留锋'],
    ['一线照夜', 5, 'swordBreak', 2.05, .55, '照骨', '守夜'],
    ['万痕归鞘', 6, 'swordBuild', 2.28, 3, '归锋诀', '敛锋'],
    ['无垠一剑', 7, 'swordCap', 1.52, .5, '太白', '余光']
  ],
  'zhu-hongling': [
    ['飞烛', 3, 'fireLay', 1.16, .22, '烛心', '传焰'],
    ['照炉', 4, 'fireConsume', 1.26, .85, '添薪', '护焰'],
    ['朱门夜火', 4, 'fireSeal', 1.6, .28, '封门', '照胆'],
    ['劫灰回火', 5, 'fireConsume', 1.72, .95, '劫薪', '藏烬'],
    ['流霞火书', 5, 'fireLay', 2.02, .34, '丹书', '乘霞'],
    ['天炉封印', 6, 'fireSeal', 2.15, .39, '天炉', '不熄'],
    ['万灯照劫', 7, 'fireConsume', 1.95, 1, '众明', '照劫']
  ],
  'wen-qingheng': [
    ['青芝露', 3, 'medicine', .28, .68, '岐脉', '听息'],
    ['解厄方', 4, 'cleanse', .16, .06, '识厄', '去翳'],
    ['百草调元', 4, 'remedy', .13, .77, '草木心', '徐服'],
    ['度厄引', 5, 'medicine', .42, .41, '急诊', '续元'],
    ['清微渡世', 5, 'cleanse', .24, .09, '清明', '兰息'],
    ['万脉同春', 6, 'teamRemedy', .13, .72, '同春', '活络'],
    ['返照金丹', 7, 'rescue', .48, .42, '回生', '丹衣']
  ],
  'pei-zhenyue': [
    ['抱山', 3, 'guardShield', .19, .12, '压阵', '厚息'],
    ['垒壁', 4, 'guardCover', .34, .08, '分险', '藏势'],
    ['镇崖', 4, 'guardSpend', 1.48, .22, '振岩', '慢卸'],
    ['护劫门', 5, 'guardCover', .42, .10, '拒劫', '镇关'],
    ['山河壁', 5, 'guardTeam', .15, .11, '连垒', '护野'],
    ['断岭', 6, 'guardSpend', 1.92, .29, '碎岭', '护脊'],
    ['不动金关', 7, 'guardCap', 2.02, .35, '金关印', '守极']
  ],
  'xie-guanxing': [
    ['离宫', 3, 'arrayWeaken', .16, .24, '辨宫', '离明'],
    ['合宿', 4, 'arrayAssist', 1.42, 2, '并宿', '应星'],
    ['天衍', 4, 'arrayHaste', 1, .08, '演算', '照位'],
    ['断斗', 5, 'arrayWeaken', .21, .30, '断枢', '斗移'],
    ['百宿朝元', 5, 'arrayAssist', 2.04, 2, '聚宿', '归仪'],
    ['星河倒卷', 6, 'arrayHaste', 1, .15, '移斗', '引流'],
    ['太一巡天', 7, 'arrayCap', 2.75, 2, '太一诀', '巡星']
  ]
}

const percent = value => `${Math.round(value * 100)}%`

export const advancedEffectText = {
  swordBuild: (a, b) => `${a} 倍攻击，命中叠加 ${b} 剑痕。`,
  swordSpend: (a, b) => `至少两痕可施放，${a} 倍攻击，每消耗一痕追加 ${b} 倍攻击。`,
  swordBreak: (a, b) => `${a} 倍攻击，绕过 ${percent(b)} 护盾；有剑痕时命中削弱防御。`,
  swordCap: (a, b) => `满四痕可施放，${a} 倍攻击，每消耗一痕追加 ${b} 倍攻击。`,
  fireLay: (a, b) => `${a} 倍攻击，命中留下三跳灼烧（每跳 ${b} 倍攻击）。`,
  fireSeal: (a, b) => `${a} 倍攻击，命中留下三跳灼烧（每跳 ${b} 倍攻击）并抑疗 25%。`,
  fireConsume: (a, b) => `${a} 倍攻击；引燃至多两层灼烧，兑现其剩余伤害的 ${percent(b)}。`,
  medicine: (a, b) => `为气血低于 ${percent(b)} 的队友恢复施法者气血的 ${percent(a)}。`,
  cleanse: (a, b) => `净化一项持续伤害，回复施法者气血的 ${percent(a)} 并给予 ${percent(b)} 护盾。`,
  remedy: (a, b) => `为气血低于 ${percent(b)} 的一人持续治疗两轮，每轮回复施法者气血的 ${percent(a)}。`,
  teamRemedy: (a, b) => `当最低气血低于 ${percent(b)}，为至多两名伤者持续治疗两轮，每轮回复施法者气血的 ${percent(a)}。`,
  rescue: (a, b) => `为气血低于 ${percent(b)} 的一人回复施法者气血的 ${percent(a)}，并追加护盾。`,
  guardShield: (a, b) => `为自身和气血最低的队友分别施加 ${percent(a)}／${percent(b)} 气血护盾。`,
  guardCover: (a, b) => `为队友施加 ${percent(b)} 气血护盾，分担其下一次直伤的 ${percent(a)}。`,
  guardSpend: (a, b) => `至少两层岩势可施放，${a} 倍攻击，每消耗一层追加 ${b} 倍攻击，命中补盾。`,
  guardTeam: (a, b) => `为自身施加 ${percent(a)} 气血护盾，为每名队友施加 ${percent(b)} 气血护盾。`,
  guardCap: (a, b) => `满四层岩势可施放，${a} 倍攻击，每消耗一层追加 ${b} 倍攻击，命中全队补盾。`,
  arrayWeaken: (a, b) => `下一次敌方行动减攻，普通敌人 ${percent(b)}，首领 ${percent(a)}。`,
  arrayAssist: (a, b) => `架阵 ${b + 1} 轮，下一次队友主动命中触发 ${a} 倍攻击协击。`,
  arrayHaste: (a, b) => `指定队友上次施放的主动冷却缩短 ${a} 轮，并给其 ${percent(b)} 气血护盾。`,
  arrayCap: (a, b) => `架阵 ${b + 1} 轮，下一次队友主动命中触发 ${a} 倍攻击协击，并使该技能冷却缩短一轮。`
}
