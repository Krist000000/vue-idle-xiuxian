// 相同分数保持装备轮询顺序。评分只负责排队，前置、冷却和灵力由 plan 逐式校验。
export const tacticHints = {
  'zhu-hongling': '先铺火，单层续燃；两层、火将熄或敌方残血时优先引爆。',
  'wen-qingheng': '三成半血以下优先急救，平时先净化，再按伤势补血、续疗或护脉。',
  'pei-zhenyue': '重击前护队，危急时替队友分伤；岩势充足后反攻，破盾时反击。',
  'xie-guanxing': '重击前削敌，平时先布阵借队友协击，再照星破防或为队友缩短冷却。',
}

export function tacticScore(hero, skill, situation) {
  const { name, effect } = skill
  const mode = effect?.mode
  const { heavy, lowest, allyDanger, layers, expiring, enemyLow, resolve, poisoned, activeArray } = situation
  switch (hero) {
    case 'zhu-hongling': {
      const consume = mode === 'fireConsume' || name === '百灯焚'
      if (consume) return layers >= 2 || expiring || enemyLow ? 100 : 15
      if (name === '引烛') return layers === 1 ? 80 : 5
      return layers ? 40 : 60
    }
    case 'wen-qingheng': {
      if (mode === 'rescue') return lowest <= .35 ? 110 : 65
      if (mode === 'medicine' || name === '回春引') return lowest <= .35 ? 100 : 60
      if (mode === 'cleanse' || name === '净露') return poisoned ? 90 : 0
      if (name === '护脉') return heavy ? 55 : 30
      return 40
    }
    case 'pei-zhenyue': {
      if (mode === 'guardCover' || name === '横关') return allyDanger ? 110 : 10
      if (mode === 'guardTeam' || mode === 'guardShield' || name === '立山') return heavy || allyDanger ? 100 : 65
      if (mode === 'guardCap' && resolve >= 4) return 95
      if (mode === 'guardSpend' || name === '回岩') return resolve >= 2 ? 80 : 0
      return 30
    }
    case 'xie-guanxing': {
      if (mode === 'arrayWeaken' || name === '封步') return heavy ? 110 : 30
      if (mode === 'arrayCap' || mode === 'arrayAssist' || name === '落枢') return activeArray ? 0 : 85
      if (name === '照星') return 65
      return 45
    }
    default: return 0
  }
}
