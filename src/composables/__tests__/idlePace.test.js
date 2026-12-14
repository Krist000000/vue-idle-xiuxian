import { expect, it } from 'vitest'
import { idleCadence } from '../../plugins/battlePresentation'

it('挂机秒杀保留完整出手和收势，五连中段加速，尾击留足时间', () => {
  const chain = Array.from({length:5}, (_,i) => ({kind:'hit',chainIndex:i+1,chainSize:5}))
  expect(idleCadence(chain.slice(0,1),'normal',true)[0]).toBeGreaterThan(1500)
  const steps = idleCadence(chain,'elite',true)
  expect(steps[0]).toBeGreaterThan(steps[2])
  expect(steps[4]).toBeGreaterThan(1000)
  expect(steps.reduce((a,b)=>a+b)).toBeGreaterThan(3000)
})

it('密集协击仍在下轮前结束，附伤不挤掉收招', () => {
  const beats = [...Array(20).fill({kind:'followup'}),{kind:'hit'},{kind:'dot'}]
  for (const [tier, budget] of [['boss',5600],['normal',4000]]) {
    const steps = idleCadence(beats,tier,false)
    expect(steps.reduce((a,b)=>a+b)+340).toBeLessThan(budget)
    const end = idleCadence(beats,tier,true)
    expect(end.at(-2)).toBeGreaterThan(620)
    expect(end.reduce((a,b)=>a+b)+750).toBeLessThan(tier==='boss'?5600:5000)
  }
})
