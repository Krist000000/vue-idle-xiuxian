/**
 * 序列帧特效播放器（零依赖，纯 DOM background-position 逐帧）
 * 适用：播放 SEAMPROOF / PIPOYA / ansimuz / Brackeys 等免费 sprite sheet 素材
 * 素材下载后放 public/fx/（当前未内置任何素材，体积零增长）
 *
 * 素材来源（商用前逐个核对许可）：
 * - itch.io VFX 标签：https://itch.io/game-assets/free/tag-vfx
 * - PVFX Foundry（CC0）/ SEAMPROOF Free Sampler / PIPOYA FREE VFX
 * - OpenGameArt：https://opengameart.org/（按 CC0 筛选）
 */

/**
 * 播放一张序列帧图。返回 { el, done, stop }
 * @param container 目标容器（需 position:relative/absolute）
 * @param src       序列帧图 URL
 * @param cols/rows 网格行列数（frames 缺省时 = cols*rows）
 * @param fps       帧率；loop 循环；scale 放大倍数；pixelated 像素风必开
 * @param x/y       中心点定位（CSS 值）
 */
export function playSpriteSheet(container, {
  src, cols, rows = 1, frames, fps = 24, loop = false, scale = 1,
  pixelated = false, x = '50%', y = '50%', signal, scheduledAt, layer = 98,
} = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      if (signal?.aborted) return resolve(null)
      const fw = img.naturalWidth / cols
      const fh = img.naturalHeight / rows
      const total = frames ?? cols * rows
      const el = document.createElement('div')
      el.style.cssText = [
        'position:absolute',
        `left:${x}`, `top:${y}`,
        `width:${fw * scale}px`, `height:${fh * scale}px`,
        'transform:translate(-50%,-50%)',
        'pointer-events:none',
        `background-image:url("${src}")`,
        `background-size:${img.naturalWidth * scale}px ${img.naturalHeight * scale}px`,
        'background-repeat:no-repeat',
        pixelated ? 'image-rendering:pixelated' : '',
        `z-index:${layer}`,
        'will-change:background-position',
      ].filter(Boolean).join(';')
      container.appendChild(el)

      const late = scheduledAt == null ? 0 : Math.max(0, performance.now() - scheduledAt)
      let frame = Math.floor(late * fps / 1000)
      if (!loop && frame >= total) { el.remove(); return resolve(null) }
      frame %= total
      let last = performance.now()
      let acc = 0
      let raf = 0
      let stopped = false
      let resolveDone
      const done = new Promise(r => { resolveDone = r })
      const interval = 1000 / fps

      const render = () => {
        const cx = frame % cols
        const cy = Math.floor(frame / cols)
        el.style.backgroundPosition = `${-cx * fw * scale}px ${-cy * fh * scale}px`
      }
      const tick = now => {
        if (stopped) return
        acc += now - last
        last = now
        while (acc >= interval) {
          acc -= interval
          frame++
          if (frame >= total) {
            if (loop) frame = 0
            else { finish(); return }
          }
        }
        render()
        raf = requestAnimationFrame(tick)
      }
      const stop = () => finish(false)
      const finish = (completed = true) => {
        stopped = true
        signal?.removeEventListener('abort', stop)
        cancelAnimationFrame(raf)
        el.remove()
        resolveDone(completed)
      }
      signal?.addEventListener('abort', stop, { once: true })
      render()
      raf = requestAnimationFrame(tick)

      resolve({
        el,
        done,
        stop,
      })
    }
    img.onerror = () => reject(new Error('序列帧图加载失败: ' + src))
    img.src = src
  })
}

/**
 * 带 JSON 元数据的播放（兼容常见字段命名）
 * meta: { frames|frameCount, fps, cols|columns, rows, loop, scale, pixelated }
 */
export async function playFromJson(container, sheetUrl, metaUrl, overrides = {}) {
  const meta = await fetch(metaUrl).then(r => r.json())
  return playSpriteSheet(container, {
    src: sheetUrl,
    cols: meta.cols ?? meta.columns ?? 8,
    rows: meta.rows ?? 8,
    frames: meta.frames ?? meta.frameCount,
    fps: meta.fps ?? 24,
    loop: meta.loop ?? false,
    ...overrides,
  })
}
