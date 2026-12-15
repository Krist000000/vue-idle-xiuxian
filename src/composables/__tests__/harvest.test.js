import { describe, it, expect } from 'vitest'
import { recordDrops, harvestSnapshot } from '../../plugins/harvest.js'

describe('本次探索收获',()=>{
  it('奇遇和普通掉落按实际材料合并，品质分列，货币不重复入账',()=>{
    const ledger=new Map()
    const herb={kind:'herb',name:'月草',quality:'common'}
    recordDrops(ledger,[herb,{type:'fortune',material:herb,materialKind:'herb'},
      {...herb,quality:'rare'}, {type:'spirit_stone',amount:80}, {type:'fortune',name:'奇遇'}])
    const stats={spiritStones:80,cultivation:32,phantomCrystals:6}
    const snapshot=harvestSnapshot(ledger,stats)
    expect(snapshot).toMatchObject({stones:80,cultivation:32,crystals:6,rows:[
      {name:'月草',rarity:'rare',amount:1},{name:'月草',rarity:'common',amount:2}]})
    recordDrops(ledger,[herb])
    expect(snapshot.rows[1].amount).toBe(2)
    expect(harvestSnapshot(ledger,stats).rows[0].amount).toBe(3)
  })
  it('同名装备和灵宠各自保留，新珠叠加保留首次标记',()=>{
    const ledger=new Map()
    const orb={type:'orb',name:'回响',orb:{id:'link:0'}}
    recordDrops(ledger,[{...orb,first:true},orb])
    for (const type of ['equipment','pet']) {
      for (const id of [1,2]) recordDrops(ledger,[{type,item:{id,name:'玄武',rarity:'legendary'}}])
    }
    const {rows}=harvestSnapshot(ledger,{})
    expect(rows).toHaveLength(5)
    expect(rows.filter(r=>r.priority===3).map(r=>r.item.id)).toEqual([2,1,2,1])
    expect(rows.at(-1)).toMatchObject({first:true,amount:2})
  })
})
