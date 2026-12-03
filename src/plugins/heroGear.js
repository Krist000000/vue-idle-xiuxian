// 职业装备只改变指定技能的行为；基础属性和随机词条仍走普通装备流程。
export const heroGear = [
  { hero: 'shen-zhaoxue', id: 'hero_frost', name: '霜痕归锋', color: '#82d5f5', pieces: ['head', 'shoulder', 'hands', 'legs'],
    bonus2: { label: '2 件·点寒命中带盾目标时额外加一痕，每轮一次' },
    bonus4: { label: '4 件·回锋消耗至少两痕后留下弱点，穿霜额外造成 35% 攻击的伤害' },
    legendary: { id: 'frost_clasp', slot: 'artifact', name: '分霜剑扣', description: '点寒首次将剑痕叠满时，回锋冷却缩短一轮。' } },
  { hero: 'zhu-hongling', id: 'hero_embers', name: '百灯余烬', color: '#fa9268', pieces: ['shoulder', 'body', 'hands', 'feet'],
    bonus2: { label: '2 件·每场首个可引燃火源，延后一轮打出最后一跳' },
    bonus4: { label: '4 件·百灯焚消耗两层灼烧后，留下两跳不可引燃的余烬（每跳 18% 攻击）' },
    legendary: { id: 'twin_censer', slot: 'belt', name: '双芯铜匣', description: '朱签的灼烧首跳提前至施法当轮，跳数不变。' } },
  { hero: 'wen-qingheng', id: 'hero_verdant', name: '青囊接脉', color: '#83dcb2', pieces: ['head', 'body', 'wrist', 'legs'],
    bonus2: { label: '2 件·净化成功后，优先对净化目标施放续脉散' },
    bonus4: { label: '4 件·对净化目标的续脉散首跳转为等额护盾' },
    legendary: { id: 'dew_flask', slot: 'artifact', name: '回露玉壶', description: '回春引治疗低于 35% 气血的目标时，30% 治疗额度转为护盾。' } },
  { hero: 'pei-zhenyue', id: 'hero_rampart', name: '残垒回山', color: '#e6b979', pieces: ['head', 'body', 'belt', 'feet'],
    bonus2: { label: '2 件·横关实际分伤获得一层岩势，每轮一次' },
    bonus4: { label: '4 件·回岩消耗两层以上岩势时，为上次横关保护的目标补盾（施法者气血的 8%）' },
    legendary: { id: 'gate_rivet', slot: 'wrist', name: '关门铜铆', description: '立山护盾总量不变，改按自身 70%、队友 30% 分配。' } },
  { hero: 'xie-guanxing', id: 'hero_lodestars', name: '两宿借法', color: '#bfb1ff', pieces: ['head', 'shoulder', 'legs', 'necklace'],
    bonus2: { label: '2 件·封步实际削弱敌人后，下一次落枢多保留一轮' },
    bonus4: { label: '4 件·落枢成功协击或护盾后，定衡冷却缩短一轮' },
    legendary: { id: 'hexagram', slot: 'ring1', name: '回仪六角盘', description: '队友的主动治疗也可触发落枢，协击改为给受治疗者一个 8% 气血的护盾。' } }
]

export function getHeroLegendary(id) {
  return heroGear.find(set => set.legendary.id === id)?.legendary
}

export function getHeroGearEffects(hero, pieces) {
  const set = heroGear.find(entry => entry.hero === hero)
  if (!set) return {}
  const count = set.pieces.filter(slot => pieces[slot]?.setId === set.id).length
  return {
    two: count >= 2,
    four: count >= 4,
    legendary: pieces[set.legendary.slot]?.legendaryEffect === set.legendary.id
  }
}
