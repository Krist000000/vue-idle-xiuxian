import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { usePlayerStore } from '../player'
import { normalizeSkillChain, isStrongEnemyEncounter, chainToIntent } from '../../plugins/skillChain'
import { SKILL_CHAIN_MAX } from '../../plugins/skillSlots'

describe('连招编排：纯函数', () => {
  it('normalizeSkillChain 剔除无效 ID、截断上限、允许重复', () => {
    expect(normalizeSkillChain(null)).toEqual([])
    expect(normalizeSkillChain(['a', 'x', 'b', 'a'], ['a', 'b'])).toEqual(['a', 'b', 'a'])
    expect(normalizeSkillChain(['a', 'a', 'a', 'a', 'a', 'a'], ['a'])).toHaveLength(SKILL_CHAIN_MAX)
    expect(normalizeSkillChain([1, '', null, 'a'], ['a'])).toEqual(['a'])
  })

  it('isStrongEnemyEncounter：首领/精英/词缀/enemyData 标记命中，普通遭遇不命中', () => {
    expect(isStrongEnemyEncounter(null)).toBe(false)
    expect(isStrongEnemyEncounter({ enemy: { tier: 'normal' } })).toBe(false)
    expect(isStrongEnemyEncounter({ enemy: { tier: 'boss' } })).toBe(true)
    expect(isStrongEnemyEncounter({ enemies: [{ tier: 'normal' }, { tier: 'elite' }] })).toBe(true)
    expect(isStrongEnemyEncounter({ enemies: [{ tier: 'normal', elite: 'tenacity' }] })).toBe(true)
    expect(isStrongEnemyEncounter({ enemy: { tier: 'normal' }, enemyData: { isElite: true } })).toBe(true)
    expect(isStrongEnemyEncounter({ enemy: { tier: 'normal' }, enemyData: { hasBoss: true } })).toBe(true)
  })

  it('chainToIntent 生成优先序战意', () => {
    expect(chainToIntent(['b', 'a'])).toEqual({ mode: 'priority', order: ['b', 'a'], rules: [] })
  })
})

describe('连招编排：存档动作', () => {
  let store
  beforeEach(() => {
    setActivePinia(createPinia())
    store = usePlayerStore()
    store.sectMembers = [{
      id: 'm1', name: '甲',
      skills: [
        { id: 'a', type: 'active', name: '甲式' },
        { id: 'b', type: 'active', name: '乙式' },
        { id: 'p', type: 'passive', name: '被动' }
      ],
      equippedSkills: ['a', 'b']
    }]
    store.queueSave = () => {}
    store.saveData = () => {}
  })

  it('setSkillChain 只收已装备主动技能，空数组清除连招', () => {
    expect(store.setSkillChain('m1', ['b', 'a', 'p', 'x']).success).toBe(true)
    expect(store.getSkillChain('m1')).toEqual(['b', 'a'])
    expect(store.setSkillChain('m1', []).success).toBe(true)
    expect(store.getSkillChain('m1')).toEqual([])
    expect(store.skillChains.m1).toBeUndefined()
    expect(store.setSkillChain('ghost', ['a']).success).toBe(false)
  })

  it('卸下连招中的技能后，迁移规范化会剔除已卸下的技能 ID', () => {
    store.setSkillChain('m1', ['b', 'a'])
    store.sectMembers[0].equippedSkills = ['a']
    // 模拟读档迁移中的规范化逻辑（与 migrate 内一致）
    const m = store.sectMembers[0]
    const valid = m.skills.filter(sk => sk.type === 'active' && m.equippedSkills.includes(sk.id)).map(sk => sk.id)
    expect(normalizeSkillChain(store.getSkillChain('m1'), valid)).toEqual(['a'])
  })
})