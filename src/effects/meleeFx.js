/**
 * 近战打击感运行时（零依赖：WAAPI + 序列帧播放器，不引入 gsap）
 *
 * 一次近战出手 = 突进破风 → 出手刀光 → 命中瞬间（顿帧 + 命中特效 + 闪白 + 击退 + 震屏 + 推镜）→ 余势
 * 编排数据来自 plugins/meleeChoreo.js；序列帧元数据来自 public/fx/fx-manifest.json。
 * 调用方（BattleStage / FxLab）动态 import 本模块，首屏零开销。
 */
import { playSpriteSheet } from './spriteFx.js'
import { meleePlan } from '../plugins/meleeChoreo.js'

const BASE = import.meta.env?.BASE_URL || '/'
let manifestPromise = null

/** 读取序列帧清单（失败返回空对象，调用方静默跳过）；src 统一改写到 BASE_URL 下，兼容子路径部署 */
export function loadFxManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch(`${BASE}fx/fx-manifest.json`)
      .then(r => (r.ok ? r.json() : {}))
      .then(manifest => {
        for (const key in manifest) {
          const src = manifest[key]?.src
          if (typeof src === 'string' && src.startsWith('/')) manifest[key].src = BASE + src.slice(1)
        }
        return manifest
      })
      .catch(() => ({}))
  }
  return manifestPromise
}

// Keep a bounded set of decoded sheets warm, never the entire library.
const warm = new Map()
export async function warmBattleFx(names) {
  const manifest = await loadFxManifest()
  await Promise.allSettled([...new Set(names)].map(name => {
    const src = manifest[name]?.src
    if (!src) return
    if (!warm.has(src)) {
      const img = new Image()
      img.src = src
      const ready = img.decode?.()?.catch(() => warm.delete(src))
      warm.set(src, { img, ready })
      if (warm.size > 14) warm.delete(warm.keys().next().value)
    }
    return warm.get(src).ready
  }))
}

/**
 * 在容器内某点播放一张序列帧
 * @param container 需 position:relative/absolute
 * @param name      fx-manifest.json 里的特效名
 * @param point     { x, y } 容器内像素坐标
 * @param size      目标显示边长（px）
 * @param flip      水平镜像（目标在左侧时用）
 */
export async function playFxAt(container, name, point, { size = 180, flip = false, fps, speed = 1, delay = 0, signal } = {}) {
  const scheduledAt = performance.now() + delay
  const manifest = await loadFxManifest()
  const meta = manifest[name]
  if (!meta || !container || signal?.aborted) return null
  const start = () => {
    if (signal?.aborted) return null
    return playSpriteSheet(container, {
      signal, scheduledAt, layer: 14,
      src: meta.src,
      cols: meta.cols,
      rows: meta.rows,
      frames: meta.frames,
      fps: (fps || meta.fps) * speed,
      scale: size / meta.size,
      x: `${point.x}px`,
      y: `${point.y}px`,
    }).then(handle => {
      if (handle?.el) handle.el.dataset.battleFx = name
      if (handle?.el && flip) handle.el.style.transform = 'translate(-50%,-50%) scaleX(-1)'
      return handle
    })
  }
  const remaining = scheduledAt - performance.now()
  if (remaining <= 0) return start()
  return new Promise(resolve => setTimeout(() => resolve(start()), remaining))
}

/** 顿帧：冻结容器内全部 WAAPI 动画 N 毫秒后恢复（CSS 动画由调用方挂 is-hitstop 类处理） */
export function hitstop(field, ms = 60) {
  if (!field?.getAnimations || ms <= 0) return
  const anims = field.getAnimations({ subtree: true }).filter(a => a.playState === 'running' && !a.effect?.target?.closest('.impact-layer'))
  anims.forEach(a => { try { a.pause() } catch { /* 已结束 */ } })
  setTimeout(() => anims.forEach(a => { if (a.playState === 'paused' && a.effect?.target?.isConnected) a.play() }), ms)
}

/** 震屏：幅度随时间衰减。axis 决定主震方向（斩击走 x，砸地走 y） */
export function shake(el, { intensity = 6, duration = 300, axis = 'both', steps = 9 } = {}) {
  if (!el?.animate || intensity <= 0) return null
  const frames = []
  for (let i = 0; i < steps; i++) {
    const decay = 1 - i / steps
    const dx = axis === 'y' ? 0 : (Math.random() * 2 - 1) * intensity * decay
    const dy = axis === 'x' ? 0 : (Math.random() * 2 - 1) * intensity * decay
    frames.push({ translate: `${dx.toFixed(1)}px ${dy.toFixed(1)}px` })
  }
  frames.push({ translate: '0px 0px' })
  return el.animate(frames, { duration, easing: 'linear' })
}

/** 击退：目标被推开后回弹。用 translate 属性，不与元素自身的 transform 动画冲突 */
export function knockback(el, { distance = 12, direction = 1, duration = 280 } = {}) {
  if (!el?.animate || distance <= 0) return null
  const d = direction * distance
  return el.animate([
    { translate: '0px 0px' },
    { translate: `${d}px -3px`, offset: .26 },
    { translate: `${d * .38}px 0px`, offset: .62 },
    { translate: '0px 0px' },
  ], { duration, easing: 'cubic-bezier(.2,.8,.3,1)' })
}

/** 受击闪白 */
export function hitFlash(el, { strength = 1.7, duration = 150 } = {}) {
  if (!el?.animate) return null
  return el.animate([
    { filter: `brightness(${strength}) saturate(1.25)` },
    { filter: 'brightness(1) saturate(1)' },
  ], { duration, easing: 'ease-out' })
}

/** 镜头推近后回弹（用 scale 属性，叠加在容器原有变换之上） */
export function punchIn(el, { scale = 1.04, duration = 340, origin = '50% 50%' } = {}) {
  if (!el?.animate || scale <= 1) return null
  return el.animate([{ scale: 1, transformOrigin: origin }, { scale, offset: .22 }, { scale: 1, transformOrigin: origin }], { duration, easing: 'ease-out' })
}

/**
 * 执行一次近战出手的完整演出
 * @param field   战斗区容器（position:relative，overflow 可为 hidden）
 * @param plan    meleePlan() 的返回值
 * @param anchors { attacker, strike, target, ground } 各锚点在 field 内的像素坐标
 * @param impactDelay 距命中瞬间还有多少毫秒（前摇起点调用时 = prep；命中起点调用时 = 0）
 * @param onImpact    命中瞬间回调（调用方据此挂 CSS 顿帧类等）
 * @param signal      AbortSignal：战斗切换 / 页面隐藏时中止未触发的特效与反馈
 */
export async function playMeleeBeat(field, plan, anchors, { attackerEl, defenderEl, direction = 1, targetSize = 90, impactDelay = 0, onImpact, signal, speed = 1 } = {}) {
  if (!field || !plan || signal?.aborted) return
  const { feel } = plan
  const sizeOf = k => Math.max(120, targetSize * k)
  const tasks = plan.fx.map(item => {
    const point = (item.at > 0 && item.anchor === 'attacker' ? anchors.strike : anchors[item.anchor]) || anchors.target
    if (!point) return null
    return playFxAt(field, item.name, point, {
      size: sizeOf(item.size),
      flip: direction < 0,
      delay: Math.max(0, impactDelay + item.at / speed),
      speed,
      signal,
    })
  }).filter(Boolean)

  // 命中瞬间的打击反馈：先顿帧，再闪白/击退/震屏/推镜
  setTimeout(() => {
    if (signal?.aborted) return
    hitstop(field, feel.hitstop)
    onImpact?.(feel)
    const animations = [
      hitFlash(defenderEl, { strength: feel.flash }),
      knockback(defenderEl, { distance: feel.knock, direction, duration: Math.min(280, feel.shakeMs) }),
      shake(field, { intensity: feel.shake, duration: feel.shakeMs, axis: feel.shakeAxis }),
      punchIn(field, { scale: feel.zoom, duration: Math.min(340, feel.shakeMs), origin: `${direction > 0 ? 62 : 38}% 50%` }),
    ].filter(Boolean)
    const cancel = () => animations.forEach(a => a.cancel())
    signal?.addEventListener('abort', cancel, { once: true })
    Promise.allSettled(animations.map(a => a.finished)).then(() => signal?.removeEventListener('abort', cancel))
  }, Math.max(0, impactDelay))

  await Promise.allSettled(tasks)
}

/**
 * 近战编排一站式入口：量锚点 → 取编排 → 播放。BattleStage 与 FxLab 共用。
 * @param field  战斗区容器（内含 [data-battle-actor] 单位）
 * @param beat   战斗拍（attackerId / defenderId / skillName / isCrit / emphasis）
 * @param heroId 攻击者英雄模板 id（shen-zhaoxue / pei-zhenyue）
 * @param prep   距命中瞬间的毫秒数（前摇起点调用时传入）
 * @returns {boolean} 是否已接管本次打击演出（false 时调用方回落到 pixelfx 管线）
 */
export function playMeleeChoreo(field, beat, { heroId, prep = 0, quality = 'high', reduced = false, signal, onImpact, speed = 1 } = {}) {
  if (!field || !beat) return false
  const plan = meleePlan({ heroId, skillName: beat.skillName, crit: Boolean(beat.isCrit), heavy: beat.emphasis === 'heavy' || beat.chainIndex === 5, quality, reduced })
  if (!plan) return false
  const linking = beat.chainIndex && beat.chainIndex < beat.chainSize
  if (quality === 'medium' || linking) {
    const f = plan.feel
    f.shake = Math.min(linking ? 3 : 6, f.shake)
    f.zoom = Math.min(linking ? 1.014 : 1.045, f.zoom)
    f.knock = Math.min(linking ? 7 : 16, f.knock)
    f.shakeMs = Math.min(linking ? 155 : 265, f.shakeMs)
    f.hitstop = Math.min(linking ? 32 : 72, f.hitstop)
    if (quality === 'medium') plan.fx = plan.fx.filter(item => item.name !== 'crit' || item.at === 0)
  }
  if (beat.chainIndex > 1) plan.fx = plan.fx.filter(item => item.anchor !== 'attacker' || item.at > 0)
  if (linking) for (const item of plan.fx) if (item.at > 0) item.at = Math.min(item.at, 95)
  const bounds = field.getBoundingClientRect()
  const scale = bounds.width / field.offsetWidth || 1
  const locate = id => {
    const key = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(id)) : String(id)
    const el = field.querySelector(`[data-battle-actor="${key}"]`)
    if (!el) return null
    const anchor = el.querySelector('.unit-art, .medallion') || el
    const rect = anchor.getBoundingClientRect()
    if (!rect.width) return null
    return {
      el,
      x: (rect.left - bounds.left + rect.width / 2) / scale,
      y: (rect.top - bounds.top + rect.height * .45) / scale,
      w: rect.width / scale,
      bottom: (rect.bottom - bounds.top) / scale,
    }
  }
  const from = locate(beat.attackerId)
  const to = locate(beat.defenderId)
  if (!from || !to) return false
  const direction = to.x >= from.x ? 1 : -1
  const anchors = {
    attacker: { x: from.x, y: from.y },
    target: { x: to.x, y: to.y },
    strike: { x: to.x - direction * Math.min(to.w * .28, Math.abs(to.x - from.x) * .4), y: to.y },
    ground: { x: to.x, y: to.bottom - 18 },
  }
  playMeleeBeat(field, plan, anchors, {
    attackerEl: from.el, defenderEl: to.el, direction,
    targetSize: Math.min(field.offsetWidth * .36, to.w), impactDelay: prep, signal, onImpact, speed,
  })
  return true
}
