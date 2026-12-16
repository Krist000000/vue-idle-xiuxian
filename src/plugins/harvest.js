// A run owns its ledger. Stack only fungible drops, never individual equipment rolls.
const labels = {orb:'宝珠',pet:'灵宠',equipment:'装备',boss_ticket:'挑战券',boss_material:'首领素材',
  character_inner_pill:'内丹',pill_recipe:'丹方',rune:'灵纹',craft_currency:'工艺',special:'奇珍',core:'妖丹'}
export function recordDrops(ledger, rewards) {
  for (const r of rewards) {
    const type = r.materialKind || r.type || r.kind
    if (!type || ['spirit_stone','cultivation','phantom_crystal','fortune'].includes(type)) continue
    const name = r.material?.name || r.name || r.item?.name || labels[type] || type
    const amount = r.amount ?? 1
    if (!(amount>0)) continue
    const unique = type==='equipment' || type==='pet'
    const rarity = r.rarity || r.item?.rarity || r.material?.quality || r.quality || ''
    const id = unique ? `item:${ledger.size}` : JSON.stringify([type,name,rarity,r.currencyId,r.orb?.id])
    const prev = ledger.get(id)
    const important = ['legendary','mythic','celestial','divine'].includes(rarity) || r.item?.isExclusive || r.item?.legendaryEffect || r.orb?.type==='传说'
    const priority = r.item?.firstGear || r.gearHint ? 4 : important ? 3 : type==='orb' || type==='pet' || ['rare','epic','mystic'].includes(rarity) ? 2 :
      ['boss_material','boss_ticket','character_inner_pill','special','pill_recipe','rune'].includes(type) ? 1 : 0
    if (prev) ledger.delete(id)
    ledger.set(id,{id,name,type,rarity,priority,amount:(prev?.amount||0)+amount,label:labels[type] || '材料',item:r.item,orb:r.orb,first:prev?.first||r.first||r.item?.firstGear,gearHint:r.gearHint})
  }
}

export function harvestSnapshot(ledger, stats) {
  return {rows:[...ledger.values()].reverse(),stones:stats.spiritStones,cultivation:stats.cultivation,crystals:stats.phantomCrystals}
}
