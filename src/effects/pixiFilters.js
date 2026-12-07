/**
 * pixi-filters 画面滤镜（MIT）
 * 适用：冲击波、受击色散、金光描边等"打击感"后处理
 * 文档：https://pixijs.io/filters/examples/
 * 与现有 usePixiFx.js 配合：app 传 usePixiFx 内部的 PIXI.Application，
 * target 传 stage 或某个 sprite（filters 作用于 DisplayObject 及其子级）
 */

/** 拿到全部滤镜类（AdvancedBloomFilter / CRTFilter / OldFilmFilter 等）自行发挥 */
export async function loadFilters() {
  return import('pixi-filters')
}

/**
 * 冲击波：从 (x,y) 扩散一圈畸变，结束后自动移除滤镜
 * app: PIXI.Application；target: 应用滤镜的 DisplayObject（如 app.stage）
 */
export async function shockwave(app, target, {
  x, y, duration = 0.8, amplitude = 24, wavelength = 90, speed = 420, radius = 260,
} = {}) {
  const { ShockwaveFilter } = await import('pixi-filters')
  const center = { x: x ?? app.screen.width / 2, y: y ?? app.screen.height / 2 }
  const filter = new ShockwaveFilter({ center, amplitude, wavelength, speed, radius })
  target.filters = [...(target.filters ?? []), filter]
  return new Promise(resolve => {
    let elapsed = 0
    const step = ticker => {
      elapsed += ticker.deltaMS / 1000
      filter.time = elapsed
      if (elapsed >= duration) {
        app.ticker.remove(step)
        target.filters = (target.filters ?? []).filter(f => f !== filter)
        try { filter.destroy() } catch (_) {}
        resolve()
      }
    }
    app.ticker.add(step)
  })
}

/** 受击 RGB 色散：短暂错位红蓝通道，duration 毫秒后自动还原 */
export async function hitSplit(target, { offset = 8, duration = 180 } = {}) {
  const { RGBSplitFilter } = await import('pixi-filters')
  const filter = new RGBSplitFilter({
    red: { x: -offset, y: 0 },
    green: { x: 0, y: 0 },
    blue: { x: offset, y: 0 },
  })
  target.filters = [...(target.filters ?? []), filter]
  await new Promise(r => setTimeout(r, duration))
  target.filters = (target.filters ?? []).filter(f => f !== filter)
  try { filter.destroy() } catch (_) {}
}

/**
 * 外发光（突破金光 / 稀有宠物描边）
 * 返回 filter 实例；移除时 target.filters = target.filters.filter(f => f !== filter)
 */
export async function glow(target, { color = 0xffd700, outerStrength = 3, innerStrength = 0, distance = 12 } = {}) {
  const { GlowFilter } = await import('pixi-filters')
  const filter = new GlowFilter({ color, outerStrength, innerStrength, distance })
  target.filters = [...(target.filters ?? []), filter]
  return filter
}