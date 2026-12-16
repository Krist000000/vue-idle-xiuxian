/**
 * pixelfx 代码像素特效（MIT，github.com/patch-gg/pixelfx）
 * 244 个特效全部由代码绘制，无图片资源；palette 一换即改色（橙火→蓝灵火）
 * 适用：技能命中、渡劫雷、拾取闪光、UI 反馈（像素风或放大后当风格化特效）
 *
 * 用法：
 *   import { fx } from '../effects'
 *   await fx.pixelfx(canvasEl, 'lightning/lightning-strike')
 *   await fx.pixelfx(canvasEl, 'fire/spirit-flame', { palette: ['#0a2a4a','#1f5f8a','#3fa9f5','#bfeaff','#ffffff'] })
 * 也可直接传自行 import 的特效模块（任意 244 个）：
 *   const mod = await import('pixelfx/fx/weather/rain-storm')
 *   await fx.pixelfx(canvasEl, mod)
 */

// 常用特效懒加载映射（ literals 保证 vite 可静态分析分包）
const loaders = {
  'fire/fireball': () => import('pixelfx/fx/fire/fireball'),
  'fire/spirit-flame': () => import('pixelfx/fx/fire/spirit-flame'),
  'fire/flame-pillar': () => import('pixelfx/fx/fire/flame-pillar'),
  'fire/meteor': () => import('pixelfx/fx/fire/meteor'),
  'fire/fire-tornado': () => import('pixelfx/fx/fire/fire-tornado'),
  'ice/frost-nova': () => import('pixelfx/fx/ice/frost-nova'),
  'ice/ice-spikes': () => import('pixelfx/fx/ice/ice-spikes'),
  'ice/freeze': () => import('pixelfx/fx/ice/freeze'),
  'lightning/lightning-strike': () => import('pixelfx/fx/lightning/lightning-strike'),
  'lightning/chain-lightning': () => import('pixelfx/fx/lightning/chain-lightning'),
  'lightning/charge-up': () => import('pixelfx/fx/lightning/charge-up'),
  'lightning/ball-lightning': () => import('pixelfx/fx/lightning/ball-lightning'),
  'arcane/magic-circle-cast': () => import('pixelfx/fx/arcane/magic-circle-cast'),
  'arcane/rune-circle': () => import('pixelfx/fx/arcane/rune-circle'),
  'arcane/portal': () => import('pixelfx/fx/arcane/portal'),
  'arcane/spell-charge': () => import('pixelfx/fx/arcane/spell-charge'),
  'arcane/star-fall': () => import('pixelfx/fx/arcane/star-fall'),
  'holy/heal': () => import('pixelfx/fx/holy/heal'),
  'holy/blessing': () => import('pixelfx/fx/holy/blessing'),
  'holy/holy-pillar': () => import('pixelfx/fx/holy/holy-pillar'),
  'holy/sunburst': () => import('pixelfx/fx/holy/sunburst'),
  'shadow/shadow-flames': () => import('pixelfx/fx/shadow/shadow-flames'),
  'shadow/void-orb': () => import('pixelfx/fx/shadow/void-orb'),
  'shadow/soul-drain': () => import('pixelfx/fx/shadow/soul-drain'),
  'explosions/small-explosion': () => import('pixelfx/fx/explosions/small-explosion'),
  'explosions/big-explosion': () => import('pixelfx/fx/explosions/big-explosion'),
  'impacts/hit-spark': () => import('pixelfx/fx/impacts/hit-spark'),
  'impacts/crit-hit': () => import('pixelfx/fx/impacts/crit-hit'),
  'impacts/ground-slam': () => import('pixelfx/fx/impacts/ground-slam'),
  'impacts/blunt-hit': () => import('pixelfx/fx/impacts/blunt-hit'),
  'impacts/bullet-impact': () => import('pixelfx/fx/impacts/bullet-impact'),
  'impacts/heavy-landing': () => import('pixelfx/fx/impacts/heavy-landing'),
  'impacts/hit-flash': () => import('pixelfx/fx/impacts/hit-flash'),
  'impacts/impact-frame': () => import('pixelfx/fx/impacts/impact-frame'),
  'impacts/parry': () => import('pixelfx/fx/impacts/parry'),
  'impacts/ricochet': () => import('pixelfx/fx/impacts/ricochet'),
  'impacts/shield-block': () => import('pixelfx/fx/impacts/shield-block'),
  'melee/sword-slash': () => import('pixelfx/fx/melee/sword-slash'),
  'melee/spin-slash': () => import('pixelfx/fx/melee/spin-slash'),
  'pickups/loot-beam': () => import('pixelfx/fx/pickups/loot-beam'),
  'pickups/collect-burst': () => import('pixelfx/fx/pickups/collect-burst'),
  'pickups/xp-orb': () => import('pixelfx/fx/pickups/xp-orb'),
  'pickups/chest-open': () => import('pixelfx/fx/pickups/chest-open'),
  'ui/level-up': () => import('pixelfx/fx/ui/level-up'),
  'ui/achievement': () => import('pixelfx/fx/ui/achievement'),
  'status/burning': () => import('pixelfx/fx/status/burning'),
  'status/frozen': () => import('pixelfx/fx/status/frozen'),
  'status/stunned': () => import('pixelfx/fx/status/stunned'),
  'status/poisoned': () => import('pixelfx/fx/status/poisoned'),
  'nature/tornado': () => import('pixelfx/fx/nature/tornado'),
  'nature/poison-cloud': () => import('pixelfx/fx/nature/poison-cloud'),
  'nature/healing-bloom': () => import('pixelfx/fx/nature/healing-bloom'),
  'nature/earth-spike': () => import('pixelfx/fx/nature/earth-spike'),
  'nature/leaf-storm': () => import('pixelfx/fx/nature/leaf-storm'),
  'nature/quake': () => import('pixelfx/fx/nature/quake'),
  'water/wave-crash': () => import('pixelfx/fx/water/wave-crash'),
  'water/whirlpool': () => import('pixelfx/fx/water/whirlpool'),
  'water/geyser': () => import('pixelfx/fx/water/geyser'),
  'weather/god-rays': () => import('pixelfx/fx/weather/god-rays'),
  'weather/storm': () => import('pixelfx/fx/weather/storm'),
  'weather/aurora': () => import('pixelfx/fx/weather/aurora'),
  'spawn/soul-rise': () => import('pixelfx/fx/spawn/soul-rise'),
  'spawn/summon-rise': () => import('pixelfx/fx/spawn/summon-rise'),
  'arcane/mana-burst': () => import('pixelfx/fx/arcane/mana-burst'),
  'holy/resurrection': () => import('pixelfx/fx/holy/resurrection'),
  'shadow/black-hole': () => import('pixelfx/fx/shadow/black-hole'),
  'lightning/thunderclap': () => import('pixelfx/fx/lightning/thunderclap'),
  'explosions/firework-burst': () => import('pixelfx/fx/explosions/firework-burst'),
}

/** 已收录的特效名列表 */
export function listPixelFx() {
  return Object.keys(loaders)
}

/**
 * 在 canvas 上播放一个 pixelfx 特效，播完自动清理。返回 { done, stop, instance }
 * @param canvas  目标 canvas（自动设尺寸并绝对定位居中于 x/y）
 * @param nameOrMod  映射名（如 'lightning/lightning-strike'）或已 import 的特效模块
 * @param scale   显示放大倍数（像素风建议整数倍）
 * @param fitHeight  目标显示高度（px），优先于 scale：按特效原始高度自动取整倍放大
 * @param x/y     CSS 定位（相对最近定位祖先）
 * @param once    循环特效只播一轮（meta.duration 后收尾淡出）
 * @param timeScale 播放速度倍率（<1 为慢镜头）
 * @param fxOpts  透传给特效的选项：palette / seed / flip / angle / light 等
 */
export async function playPixelFx(canvas, nameOrMod, {
  scale = 3, fitHeight, x = '50%', y = '50%', once = false, timeScale = 1, ...fxOpts
} = {}) {
  const core = await import('pixelfx')
  let mod
  if (typeof nameOrMod === 'string') {
    const load = loaders[nameOrMod]
    if (!load) throw new Error(`未收录 "${nameOrMod}"，用 listPixelFx() 查看，或自行 import('pixelfx/fx/...') 后传模块`)
    mod = await load()
  } else {
    mod = nameOrMod
  }
  const meta = mod.meta ?? {}
  const [w, h] = meta.size ?? [128, 128]
  const [ox, oy] = meta.origin ?? [w / 2, h / 2]
  if (fitHeight > 0) scale = Math.max(1, Math.round(fitHeight / h))

  canvas.width = w
  canvas.height = h
  canvas.style.cssText = [
    'position:absolute',
    `left:${x}`, `top:${y}`,
    `width:${w * scale}px`, `height:${h * scale}px`,
    'transform:translate(-50%,-50%)',
    'image-rendering:pixelated',
    'pointer-events:none',
    'z-index:98',
  ].join(';')
  const ctx = canvas.getContext('2d')
  const frame = core.createFrame(w, h)
  const out = new Uint8ClampedArray(w * h * 4)
  const imgData = new ImageData(out, w, h)
  // 剔除值为 undefined 的选项：pixelfx resolveOptions 对显式 undefined 的 palette 等会崩溃
  const cleanOpts = Object.fromEntries(Object.entries(fxOpts).filter(([, v]) => v !== undefined))
  const instance = core.createFx(mod, { x: ox, y: oy, ...cleanOpts })

  let raf = 0
  let stopped = false
  let last = performance.now()
  let resolveDone
  const done = new Promise(r => { resolveDone = r })
  const finish = ok => {
    stopped = true
    cancelAnimationFrame(raf)
    ctx.clearRect(0, 0, w, h)
    resolveDone(ok)
  }
  const tick = now => {
    if (stopped) return
    // 首帧时间戳可能早于初始化时的 performance.now()，负步长会让灼烧特效读取 scorch[-1]。
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.1)) * timeScale
    last = now
    instance.update(dt)
    if (once && meta.loop && instance.t >= (meta.duration ?? 1)) instance.stop()
    core.clearFrame(frame)
    instance.draw(frame)
    core.composite(frame, out, null)
    ctx.putImageData(imgData, 0, 0)
    if (instance.done()) { finish(true); return }
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)

  return {
    instance,
    done,
    stop() { if (!stopped) finish(false) },
  }
}
