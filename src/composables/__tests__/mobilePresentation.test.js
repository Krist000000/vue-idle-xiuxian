import { describe, expect, it } from 'vitest'
import { compileStyle, parse } from 'vue/compiler-sfc'
import { defaultFxQuality } from '../../utils/device.js'
import { getHeroMotionProfile } from '../../plugins/heroMotion.js'

describe('手机首屏与战斗预加载', () => {
  it('横屏触屏设备默认保留中档演出', () => {
    expect(defaultFxQuality({ innerWidth: 1280, navigator: { maxTouchPoints: 5 } })).toBe('medium')
  })

  it('预加载的组件样式不能在低画质下隐藏整个文档', () => {
    // Vue scoped CSS 会把 :global(html.fx-low) .child 编译为单独的 html.fx-low。
    const components = import.meta.glob('../../components/*.vue', { query: '?raw', import: 'default', eager: true })
    for (const [filename, source] of Object.entries(components)) {
      if (!source.includes('fx-low')) continue
      for (const style of parse(source, { filename }).descriptor.styles) {
        const { code } = compileStyle({ source: style.content, filename, scoped: style.scoped, id: 'data-v-test' })
        expect(code, filename).not.toMatch(/html\.fx-low\s*(?:,[^{}]*)?\{[^{}]*display:\s*none/)
      }
    }
  })

  it('原版待机按人物 48 帧、战场 24 帧切分，换装不能退回静图变形素材', () => {
    const hero = './heroes/s1/shen-zhaoxue/'
    expect(getHeroMotionProfile(hero + '1-portrait.webp')).toMatchObject({ frames: 48, rows: 8, columns: 6 })
    expect(getHeroMotionProfile(hero + '1-arena.webp')).toMatchObject({ frames: 24, rows: 4, columns: 6 })
    for (const skin of [1, 2, 3]) for (const kind of ['portrait', 'arena']) {
      expect(getHeroMotionProfile(`${hero}${skin}-${kind}.webp`).src).not.toContain('idle-v11')
    }
  })
})
