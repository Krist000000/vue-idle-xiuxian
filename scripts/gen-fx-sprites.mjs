#!/usr/bin/env node
/**
 * 程序化序列帧特效生成器（零依赖，Node 18+）
 *
 * 渲染管线：浮点 HDR 加色累加 → 4 级降采样 bloom → 指数色调映射 → 透明底 PNG sprite sheet
 * 输出：public/fx/<name>.png + public/fx/fx-manifest.json（供 playSpriteSheet 直接读取）
 *
 * 用法：
 *   node scripts/gen-fx-sprites.mjs                # 全量生成
 *   node scripts/gen-fx-sprites.mjs slash impact   # 只生成指定特效
 *   node scripts/gen-fx-sprites.mjs --size 192     # 调整单帧尺寸（默认 256）
 *   node scripts/gen-fx-sprites.mjs --preview      # 额外输出深色底预览图到 .tools/out/
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync, readFileSync, existsSync, unlinkSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'public', 'fx')
const PREVIEW_DIR = join(ROOT, '.tools', 'out')

/* ============================ PNG 编码 ============================ */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
function crc32(buf) {
  let c = 0xFFFFFFFF
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8)
  return (c ^ 0xFFFFFFFF) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function encodePNG(w, h, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  const stride = w * 4 + 1
  const raw = Buffer.alloc(stride * h)
  for (let y = 0; y < h; y++) {
    const o = y * stride
    raw[o] = 0
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, o + 1)
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/* ============================ 数学工具 ============================ */
const TAU = Math.PI * 2
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v)
const seg = (t, a, b) => clamp01((t - a) / (b - a))
const lerp = (a, b, t) => a + (b - a) * t
const easeOut = t => 1 - Math.pow(1 - t, 3)
const easeIn = t => t * t * t
const mulberry32 = seed => () => {
  let t = (seed += 0x6D2B79F5)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed)
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}
function fbm(x, y, seed, oct = 4) {
  let s = 0, amp = 0.5, f = 1
  for (let i = 0; i < oct; i++) {
    s += amp * vnoise(x * f, y * f, seed + i * 17)
    f *= 2
    amp *= 0.5
  }
  return s
}
const hex = h => {
  const n = parseInt(h.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const mix3 = (out, a, b, k) => {
  out[0] = a[0] + (b[0] - a[0]) * k
  out[1] = a[1] + (b[1] - a[1]) * k
  out[2] = a[2] + (b[2] - a[2]) * k
}
/** 调色板：deep 暗边 → mid 主色 → hot 亮部 → core 白；alt 为辅色 */
function palette(main, alt) {
  const m = hex(main), a = hex(alt || main)
  return {
    deep: m.map(v => v * 0.32),
    mid: m,
    hot: m.map(v => v + (1 - v) * 0.55),
    core: [1, 1, 1],
    alt: a,
    altHot: a.map(v => v + (1 - v) * 0.5),
  }
}
/** 色带映射：v 0→1 依次取 deep/mid/hot/core */
function ramp(P, v, out) {
  if (v < 0.34) mix3(out, P.deep, P.mid, clamp01(v / 0.34))
  else if (v < 0.68) mix3(out, P.mid, P.hot, (v - 0.34) / 0.34)
  else mix3(out, P.hot, P.core, clamp01((v - 0.68) / 0.32))
}

/* ============================ 渲染层（HDR 加色） ============================ */
class Layer {
  constructor(w, h) {
    this.w = w
    this.h = h
    this.d = new Float32Array(w * h * 3)
  }
  clear() { this.d.fill(0) }

  /** 高斯软光点 */
  splat(cx, cy, r, col, I = 1) {
    if (r <= 0.2 || I <= 0) return
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(this.w - 1, Math.ceil(cx + r))
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(this.h - 1, Math.ceil(cy + r))
    const inv = 1 / (r * r), d = this.d, w = this.w
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx
        const q = 1 - (dx * dx + dy * dy) * inv
        if (q <= 0) continue
        const a = q * q * I, o = (y * w + x) * 3
        d[o] += col[0] * a; d[o + 1] += col[1] * a; d[o + 2] += col[2] * a
      }
    }
  }

  /** 线段，宽度沿 t 从 w0 渐变到 w1（可做拖尾/收尖） */
  line(x0, y0, x1, y1, w0, w1, col, I = 1) {
    const wm = Math.max(w0, w1)
    if (wm <= 0.2 || I <= 0) return
    const bx0 = Math.max(0, Math.floor(Math.min(x0, x1) - wm)), bx1 = Math.min(this.w - 1, Math.ceil(Math.max(x0, x1) + wm))
    const by0 = Math.max(0, Math.floor(Math.min(y0, y1) - wm)), by1 = Math.min(this.h - 1, Math.ceil(Math.max(y0, y1) + wm))
    const vx = x1 - x0, vy = y1 - y0, len2 = vx * vx + vy * vy || 1e-6
    const d = this.d, w = this.w
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        const px = x + 0.5 - x0, py = y + 0.5 - y0
        let t = (px * vx + py * vy) / len2
        t = t < 0 ? 0 : t > 1 ? 1 : t
        const dx = px - vx * t, dy = py - vy * t
        const r = (w0 + (w1 - w0) * t) * 0.5
        if (r <= 0.05) continue
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist >= r) continue
        const q = 1 - dist / r
        const a = q * q * I, o = (y * w + x) * 3
        d[o] += col[0] * a; d[o + 1] += col[1] * a; d[o + 2] += col[2] * a
      }
    }
  }

  /** 圆环 / 弧（a0→a1） */
  ring(cx, cy, R, width, col, I = 1, a0 = 0, a1 = TAU) {
    if (width <= 0.2 || I <= 0 || R <= 0) return
    const ro = R + width / 2
    const x0 = Math.max(0, Math.floor(cx - ro)), x1 = Math.min(this.w - 1, Math.ceil(cx + ro))
    const y0 = Math.max(0, Math.floor(cy - ro)), y1 = Math.min(this.h - 1, Math.ceil(cy + ro))
    const span = a1 - a0, full = span >= TAU - 1e-6
    const hw = width / 2, d = this.d, w = this.w
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy
        const dist = Math.abs(Math.sqrt(dx * dx + dy * dy) - R)
        if (dist >= hw) continue
        if (!full) {
          let da = Math.atan2(dy, dx) - a0
          da = ((da % TAU) + TAU) % TAU
          if (da > span) continue
        }
        const q = 1 - dist / hw
        const a = q * q * I, o = (y * w + x) * 3
        d[o] += col[0] * a; d[o + 1] += col[1] * a; d[o + 2] += col[2] * a
      }
    }
  }

  /** 月牙光带：沿圆弧，宽度两端收尖，头部（a1 端）更亮 —— 剑气/浪刃主力图元 */
  arcBand(cx, cy, R, a0, a1, wMax, col, I = 1, rot = 0) {
    const span = a1 - a0
    if (span <= 0.01 || wMax <= 0.2 || I <= 0) return
    const ro = R + wMax / 2, ri = Math.max(0, R - wMax / 2)
    const x0 = Math.max(0, Math.floor(cx - ro)), x1 = Math.min(this.w - 1, Math.ceil(cx + ro))
    const y0 = Math.max(0, Math.floor(cy - ro)), y1 = Math.min(this.h - 1, Math.ceil(cy + ro))
    const d = this.d, w = this.w
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy
        const rr = Math.sqrt(dx * dx + dy * dy)
        if (rr > ro || rr < ri) continue
        let da = Math.atan2(dy, dx) - rot - a0
        da = ((da % TAU) + TAU) % TAU
        if (da > span) continue
        const u = da / span
        const ww = wMax * Math.pow(Math.sin(Math.PI * u), 0.6)
        const dist = Math.abs(rr - R)
        if (dist >= ww / 2) continue
        const q = 1 - dist / (ww / 2)
        const a = q * q * I * (0.3 + 0.7 * u), o = (y * w + x) * 3
        d[o] += col[0] * a; d[o + 1] += col[1] * a; d[o + 2] += col[2] * a
      }
    }
  }

  /** 压扁圆环：地面冲击波、贯穿环 */
  ellipse(cx, cy, rx, ry, width, col, I = 1) {
    if (width <= 0.2 || I <= 0 || rx <= 0.5 || ry <= 0.5) return
    const x0 = Math.max(0, Math.floor(cx - rx - width)), x1 = Math.min(this.w - 1, Math.ceil(cx + rx + width))
    const y0 = Math.max(0, Math.floor(cy - ry - width)), y1 = Math.min(this.h - 1, Math.ceil(cy + ry + width))
    const k = Math.min(rx, ry), hw = width / 2, d = this.d, w = this.w
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry
        const dist = Math.abs(Math.sqrt(u * u + v * v) - 1) * k
        if (dist >= hw) continue
        const q = 1 - dist / hw
        const a = q * q * I, o = (y * w + x) * 3
        d[o] += col[0] * a; d[o + 1] += col[1] * a; d[o + 2] += col[2] * a
      }
    }
  }

  /** 凸多边形（冰片、碎岩），soft 为边缘柔化像素 */
  poly(pts, col, I = 1, soft = 1.5) {
    if (I <= 0) return
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const p of pts) {
      minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0])
      minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1])
    }
    const x0 = Math.max(0, Math.floor(minX)), x1 = Math.min(this.w - 1, Math.ceil(maxX))
    const y0 = Math.max(0, Math.floor(minY)), y1 = Math.min(this.h - 1, Math.ceil(maxY))
    const n = pts.length, d = this.d, w = this.w
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5
        let pos = 0, neg = 0, minD = Infinity
        for (let i = 0; i < n; i++) {
          const a = pts[i], b = pts[(i + 1) % n]
          const ex = b[0] - a[0], ey = b[1] - a[1]
          const cross = ex * (py - a[1]) - ey * (px - a[0])
          if (cross > 0) pos++
          else if (cross < 0) neg++
          let t = ((px - a[0]) * ex + (py - a[1]) * ey) / (ex * ex + ey * ey || 1e-6)
          t = t < 0 ? 0 : t > 1 ? 1 : t
          const dx = px - (a[0] + ex * t), dy = py - (a[1] + ey * t)
          const dd = Math.sqrt(dx * dx + dy * dy)
          if (dd < minD) minD = dd
        }
        if (pos && neg) continue
        const a = Math.min(1, minD / soft) * I, o = (y * w + x) * 3
        d[o] += col[0] * a; d[o + 1] += col[1] * a; d[o + 2] += col[2] * a
      }
    }
  }

  /** 逐像素场：fn(x, y, c) 返回强度，c 为回调写入的颜色 */
  field(fn) {
    const { w, h, d } = this
    const c = [0, 0, 0]
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        c[0] = c[1] = c[2] = 0
        const v = fn(x + 0.5, y + 0.5, c)
        if (v <= 0) continue
        const o = (y * w + x) * 3
        d[o] += c[0] * v; d[o + 1] += c[1] * v; d[o + 2] += c[2] * v
      }
    }
  }

  scale(k) {
    const d = this.d
    for (let i = 0; i < d.length; i++) d[i] *= k
  }
}

/** 抛射粒子群（解析式，任意帧可独立渲染） */
function burst(L, t, o) {
  const {
    n, seed, cx, cy, speed, spread = TAU, dir = 0, gravity = 0, life = 0.5,
    delay = 0.12, size = 2, col, I = 1, grow = 0.6, start = 0, fadePow = 1.5,
  } = o
  const r = mulberry32(seed)
  for (let i = 0; i < n; i++) {
    const ang = dir + (r() - 0.5) * spread
    const v = speed * (0.35 + 0.65 * r())
    const d0 = start + r() * delay
    const lf = life * (0.6 + 0.4 * r())
    const sz = size * (0.5 + r())
    const lt = (t - d0) / lf
    if (lt <= 0 || lt >= 1) continue
    const e = 1 - Math.pow(1 - lt, 3)
    const x = cx + Math.cos(ang) * v * e
    const y = cy + Math.sin(ang) * v * e + gravity * lt * lt
    L.splat(x, y, sz * (1 - grow * lt), col, I * Math.pow(1 - lt, fadePow))
  }
}

/* ============================ 后处理 ============================ */
function downsample(img) {
  const w = img.w >> 1, h = img.h >> 1
  const d = new Float32Array(w * h * 3)
  const s = img.d, sw = img.w
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = ((y * 2) * sw + x * 2) * 3, k = i + sw * 3
      const o = (y * w + x) * 3
      d[o] = (s[i] + s[i + 3] + s[k] + s[k + 3]) * 0.25
      d[o + 1] = (s[i + 1] + s[i + 4] + s[k + 1] + s[k + 4]) * 0.25
      d[o + 2] = (s[i + 2] + s[i + 5] + s[k + 2] + s[k + 5]) * 0.25
    }
  }
  return { d, w, h }
}
function boxBlur(img, r) {
  const { w, h, d } = img
  const tmp = new Float32Array(d.length)
  const win = r * 2 + 1
  for (let y = 0; y < h; y++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0
      for (let k = -r; k <= r; k++) sum += d[(y * w + Math.min(w - 1, Math.max(0, k))) * 3 + c]
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 3 + c] = sum / win
        const xo = Math.max(0, x - r), xi = Math.min(w - 1, x + r + 1)
        sum += d[(y * w + xi) * 3 + c] - d[(y * w + xo) * 3 + c]
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0
      for (let k = -r; k <= r; k++) sum += tmp[(Math.min(h - 1, Math.max(0, k)) * w + x) * 3 + c]
      for (let y = 0; y < h; y++) {
        d[(y * w + x) * 3 + c] = sum / win
        const yo = Math.max(0, y - r), yi = Math.min(h - 1, y + r + 1)
        sum += tmp[(yi * w + x) * 3 + c] - tmp[(yo * w + x) * 3 + c]
      }
    }
  }
}
function upsampleAdd(dst, src, k) {
  for (let y = 0; y < dst.h; y++) {
    const sy = ((y + 0.5) / dst.h) * src.h - 0.5
    const y0 = Math.max(0, Math.floor(sy)), y1 = Math.min(src.h - 1, y0 + 1)
    const fy = clamp01(sy - y0)
    for (let x = 0; x < dst.w; x++) {
      const sx = ((x + 0.5) / dst.w) * src.w - 0.5
      const x0 = Math.max(0, Math.floor(sx)), x1 = Math.min(src.w - 1, x0 + 1)
      const fx = clamp01(sx - x0)
      const o = (y * dst.w + x) * 3
      for (let c = 0; c < 3; c++) {
        const top = src.d[(y0 * src.w + x0) * 3 + c] * (1 - fx) + src.d[(y0 * src.w + x1) * 3 + c] * fx
        const bot = src.d[(y1 * src.w + x0) * 3 + c] * (1 - fx) + src.d[(y1 * src.w + x1) * 3 + c] * fx
        dst.d[o + c] += (top * (1 - fy) + bot * fy) * k
      }
    }
  }
}
/** 4 级 bloom：只让超过阈值的亮部发光，避免整格铺雾 */
function bloom(L, strength = 0.8, threshold = 0.3) {
  if (strength <= 0) return
  const { w, h, d } = L
  const bright = { w, h, d: new Float32Array(d.length) }
  for (let i = 0; i < d.length; i++) bright.d[i] = d[i] > threshold ? d[i] - threshold : 0
  const levels = []
  let cur = bright
  for (let i = 0; i < 4; i++) {
    cur = downsample(cur)
    boxBlur(cur, 2)
    levels.push(cur)
  }
  // 越宽的层级权重越低：否则最大层级会把光铺满整格，贴图带出方形雾边
  const gains = [1, 0.7, 0.45, 0.25]
  levels.forEach((lv, i) => {
    const g = gains[i] ?? 0.25
    for (let j = 0; j < lv.d.length; j++) lv.d[j] *= g
  })
  for (let i = levels.length - 1; i > 0; i--) upsampleAdd(levels[i - 1], levels[i], 0.8)
  upsampleAdd(L, levels[0], strength)
}
/** HDR → 8bit RGBA（straight alpha，叠加后近似加色发光） */
function toRGBA(L, exposure = 1.2, mask = 0.1) {
  const { w, h, d } = L
  const out = new Uint8Array(w * h * 4)
  const mx = w * mask, my = h * mask
  for (let i = 0, n = w * h; i < n; i++) {
    const px = i % w, py = (i / w) | 0
    // 边缘渐隐：bloom 铺到格边的雾一律收掉，保证序列帧贴图四边完全透明
    const ex = clamp01(Math.min(px, w - 1 - px) / mx)
    const ey = clamp01(Math.min(py, h - 1 - py) / my)
    const edge = Math.min(ex, ey)
    const edgeK = edge * edge * (3 - 2 * edge)
    if (edgeK <= 0) continue
    let r = d[i * 3] * exposure, g = d[i * 3 + 1] * exposure, b = d[i * 3 + 2] * exposure
    const m = Math.max(r, g, b)
    if (m <= 0.004) continue
    // 保色相压缩：按最大通道映射，避免整片冲白
    const k = (1 - Math.exp(-m)) / m
    r *= k; g *= k; b *= k
    // 仅在极高亮度处向白色收拢，保留白热核心
    const hot = clamp01((m - 1.8) / 3.4) * 0.8
    r += (1 - r) * hot; g += (1 - g) * hot; b += (1 - b) * hot
    r = Math.pow(r, 1 / 2.2); g = Math.pow(g, 1 / 2.2); b = Math.pow(b, 1 / 2.2)
    // alpha 地板：极淡的雾直接透明，避免特效带出一圈方形灰边
    const a = clamp01((Math.max(r, g, b) - 0.12) / 0.88) * edgeK
    if (a <= 0) continue
    out[i * 4] = Math.round(clamp01(r / a) * 255)
    out[i * 4 + 1] = Math.round(clamp01(g / a) * 255)
    out[i * 4 + 2] = Math.round(clamp01(b / a) * 255)
    out[i * 4 + 3] = Math.round(a * 255)
  }
  return out
}
function blit(dst, src, ox, oy) {
  const { w, h, d } = src
  for (let y = 0; y < h; y++) {
    const o = ((oy + y) * dst.w + ox) * 3
    dst.d.set(d.subarray(y * w * 3, (y + 1) * w * 3), o)
  }
}

/* ============================ 特效定义 ============================ */
/** 折线闪电（递归中点位移），env 为整体亮度包络 */
function bolt(L, r, x0, y0, x1, y1, w, P, env, depth = 4) {
  let pts = [[x0, y0], [x1, y1]]
  const len = Math.hypot(x1 - x0, y1 - y0)
  const disp = len * 0.18
  for (let it = 0; it < depth; it++) {
    const np = [pts[0]]
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]
      np.push([(a[0] + b[0]) / 2 + (r() - 0.5) * disp * (1 - it * 0.18), (a[1] + b[1]) / 2 + (r() - 0.5) * disp * 0.35], b)
    }
    pts = np
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]
    L.line(a[0], a[1], b[0], b[1], w * 2.4, w * 2.4, P.mid, 0.5 * env)
    L.line(a[0], a[1], b[0], b[1], w, w, P.core, 2.4 * env)
  }
  return pts
}

const FX = {
  /* 剑系（法系剑气）：双道月牙交叉斩过 */
  slashArc: {
    colors: ['#7FD4FF', '#FFFFFF'], frames: 24, fps: 40, bloom: 0.9, exposure: 1.3,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const charge = seg(t, 0, 0.12) * (1 - seg(t, 0.12, 0.24))
      L.splat(cx, cy, 0.2 * S, P.hot, charge * 1.6)
      L.splat(cx, cy, 0.09 * S, P.core, charge * 2.4)
      const sweep = (d, rot, R, wMax, I) => {
        const p = easeOut(seg(t, d, d + 0.5))
        if (p <= 0) return
        const A0 = -2.95, A1 = -0.2
        const head = lerp(A0, A1, p), tail = lerp(A0, A1, Math.max(0, p - 0.58))
        if (head - tail < 0.03) return
        const fade = 1 - seg(t, d + 0.42, d + 0.85)
        const ccx = cx, ccy = cy + 0.95 * S
        L.arcBand(ccx, ccy, R, tail, head, wMax, P.mid, I * fade, rot)
        L.arcBand(ccx, ccy, R, tail, head, wMax * 0.42, P.core, I * 1.5 * fade, rot)
        const hx = ccx + Math.cos(head + rot) * R, hy = ccy + Math.sin(head + rot) * R
        L.splat(hx, hy, wMax * 0.8, P.hot, I * 1.6 * fade * (1 - seg(t, d + 0.3, d + 0.55)))
      }
      sweep(0.06, -0.45, 0.88 * S, 0.15 * S, 1.3)
      sweep(0.2, 0.5, 0.8 * S, 0.11 * S, 1.0)
      // 碎光
      burst(L, t, { n: 44, seed: 91, cx, cy, speed: 0.5 * S, life: 0.55, delay: 0.3, size: 2.2, col: P.hot, I: 1.5, start: 0.1 })
      burst(L, t, { n: 26, seed: 97, cx, cy, speed: 0.34 * S, life: 0.6, delay: 0.35, size: 1.4, col: P.core, I: 1.3, start: 0.18, gravity: 0.08 * S })
      // 收刀横闪
      const fin = seg(t, 0.55, 0.7) * (1 - seg(t, 0.7, 0.98))
      if (fin > 0) {
        const len = 0.5 * S * fin
        L.line(cx - len, cy, cx + len, cy, 0.01 * S, 0.05 * S, P.core, 2.4 * fin)
        L.line(cx - len, cy, cx + len, cy, 0.07 * S, 0.14 * S, P.mid, 0.5 * fin)
        L.splat(cx, cy, 0.14 * S, P.hot, 1.5 * fin)
      }
    },
  },

  /* 战系：重击爆裂 —— 闪白、冲击波、放射火花、抛射碎片 */
  impact: {
    colors: ['#FFC94D', '#FF5E3A'], frames: 24, fps: 40, bloom: 1.0, exposure: 1.35,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const flash = Math.pow(1 - seg(t, 0, 0.16), 2)
      L.splat(cx, cy, 0.44 * S, P.core, flash * 3.4)
      L.splat(cx, cy, 0.24 * S, P.hot, flash * 2.2)
      const star = 1 - seg(t, 0, 0.34)
      if (star > 0) {
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 4 + 0.2, len = (i % 2 ? 0.36 : 0.52) * S * star
          L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.06 * S * star, 0.004 * S, P.hot, 1.8 * star)
        }
      }
      for (let i = 0; i < 3; i++) {
        const d = 0.02 + i * 0.09
        const p = easeOut(seg(t, d, d + 0.64))
        if (p <= 0 || p >= 1) continue
        L.ring(cx, cy, (0.06 + p * 0.43) * S, (0.075 - p * 0.055) * S, i === 0 ? P.core : P.hot, Math.pow(1 - p, 1.3) * 2.4)
      }
      const r = mulberry32(7)
      for (let i = 0; i < 42; i++) {
        const a = r() * TAU, v = (0.26 + 0.3 * r()) * S, d0 = r() * 0.1, lf = 0.3 + 0.32 * r(), len = (0.06 + 0.1 * r()) * S
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 3)
        const x = cx + Math.cos(a) * v * e, y = cy + Math.sin(a) * v * e
        const back = len * (1 - lt)
        L.line(x, y, x - Math.cos(a) * back, y - Math.sin(a) * back, 0.018 * S * (1 - lt * 0.6), 0.002 * S, r() > 0.5 ? P.hot : P.altHot, 2.0 * Math.pow(1 - lt, 1.2))
      }
      burst(L, t, { n: 28, seed: 21, cx, cy, speed: 0.4 * S, gravity: 0.26 * S, life: 0.62, delay: 0.12, size: 2.6, col: P.alt, I: 1.6 })
      burst(L, t, { n: 36, seed: 33, cx, cy, speed: 0.22 * S, gravity: -0.12 * S, life: 0.78, delay: 0.26, size: 1.7, col: P.hot, I: 1.2 })
    },
  },

  /* 雷系：落雷 —— 每帧重绘折线，落点电弧扩散 */
  lightning: {
    colors: ['#FFF36B', '#8AE9FF'], frames: 24, fps: 44, bloom: 1.0, exposure: 1.4,
    draw(L, t, S, P) {
      const cx = S / 2
      const r = mulberry32(1000 + Math.floor(t * 24) * 7)
      const env = t < 0.08 ? 1 : (1 - seg(t, 0.72, 1)) * (0.62 + 0.38 * Math.abs(Math.sin(t * 37)))
      const top = [cx + (r() - 0.5) * 0.22 * S, -0.02 * S], hit = [cx, 0.74 * S]
      const main = bolt(L, r, top[0], top[1], hit[0], hit[1], 0.022 * S, P, env, 4)
      for (let i = 0; i < 4; i++) {
        const k = main[3 + Math.floor(r() * Math.max(1, main.length - 8))]
        const side = i % 2 ? 1 : -1
        bolt(L, r, k[0], k[1], k[0] + side * (0.12 + 0.16 * r()) * S, k[1] + (0.08 + 0.14 * r()) * S, 0.011 * S, P, env * 0.8, 3)
      }
      // 落点
      L.splat(hit[0], hit[1], 0.32 * S, P.core, env * 2.8)
      L.splat(hit[0], hit[1], 0.18 * S, P.hot, env * 2.2)
      const p = easeOut(seg(t, 0.05, 0.78))
      if (p > 0 && p < 1) L.ring(hit[0], hit[1], (0.05 + p * 0.42) * S, (0.045 - p * 0.035) * S, P.altHot, (1 - p) * 1.8 * env)
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1, len = (0.16 + 0.3 * r()) * S * (0.5 + 0.5 * env)
        bolt(L, r, hit[0], hit[1], hit[0] + side * len, hit[1] + (r() - 0.5) * 0.1 * S, 0.008 * S, P, env * 0.9, 3)
      }
      // 起始全屏闪白
      L.splat(cx, S * 0.4, 0.72 * S, P.core, Math.pow(1 - seg(t, 0, 0.12), 2) * 1.6)
      burst(L, t, { n: 30, seed: 44, cx: hit[0], cy: hit[1], speed: 0.42 * S, dir: -Math.PI / 2, spread: 2.4, gravity: 0.1 * S, life: 0.5, delay: 0.5, size: 1.8, col: P.hot, I: 1.5, start: 0.04 })
    },
  },

  /* 火系：炎柱 —— fbm 噪声火舌 + 余烬 */
  flames: {
    colors: ['#FF7A1A', '#FFD166'], frames: 24, fps: 36, bloom: 0.95, exposure: 1.25,
    draw(L, t, S, P) {
      const cx = S / 2, base = S * 0.92
      const rise = easeOut(seg(t, 0, 0.26)), fade = 1 - seg(t, 0.62, 1)
      const kick = Math.sin(clamp01(t / 0.5) * Math.PI)
      L.field((x, y, c) => {
        const ny = (base - y) / (S * 0.92)
        if (ny < -0.04 || ny > 1) return 0
        const n1 = fbm((x / S) * 5, (y / S) * 5 + t * 7, 11, 4)
        const n2 = fbm((x / S) * 9 + 40, (y / S) * 9 + t * 11, 23, 3)
        const width = 0.36 * (1 - ny * 0.72) * (0.35 + 0.65 * rise) + 0.02
        const d = Math.abs(x - cx) / (S * width)
        let v = (1 - d) * (0.55 + n1 * 1.1) + (n2 - 0.5) * 0.5
        v *= rise * (1 - ny * 0.45) * (ny < 0 ? 1 + ny * 25 : 1)
        v = clamp01(v) * fade
        if (v <= 0.02) return 0
        ramp(P, v * 1.25, c)
        return v * 2.3
      })
      L.splat(cx, base, 0.36 * S, P.hot, 1.5 * kick * fade)
      L.splat(cx, base, 0.2 * S, P.core, 1.4 * kick * fade)
      L.ring(cx, base, 0.3 * S, 0.05 * S, P.mid, 0.9 * kick * fade)
      burst(L, t, { n: 44, seed: 5, cx, cy: base, speed: 0.52 * S, dir: -Math.PI / 2, spread: 0.9, gravity: -0.16 * S, life: 0.72, delay: 0.45, size: 2.3, col: P.hot, I: 1.6, start: 0.02 })
      burst(L, t, { n: 24, seed: 15, cx, cy: base, speed: 0.3 * S, dir: -Math.PI / 2, spread: 1.6, gravity: -0.1 * S, life: 0.8, delay: 0.4, size: 1.5, col: P.alt, I: 1.3, start: 0.08 })
    },
  },

  /* 冰系：霜冻新星 —— 六向雪花冰晶爆射 */
  crystal: {
    colors: ['#8FE3FF', '#E8FBFF'], frames: 24, fps: 36, bloom: 0.9, exposure: 1.3,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const flash = Math.pow(1 - seg(t, 0, 0.18), 2)
      L.splat(cx, cy, 0.42 * S, P.core, flash * 3.0)
      const grow = easeOut(seg(t, 0.03, 0.52)), fade = 1 - seg(t, 0.6, 1)
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.26, len = 0.45 * S * grow
        L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.04 * S, 0.006 * S, P.mid, 1.6 * fade)
        L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.015 * S, 0.003 * S, P.core, 2.2 * fade)
        for (const k of [0.42, 0.72]) {
          const bx = cx + Math.cos(a) * len * k, by = cy + Math.sin(a) * len * k, bl = len * 0.32
          for (const s of [-1, 1]) {
            const ba = a + s * 0.9
            L.line(bx, by, bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl, 0.022 * S, 0.004 * S, P.hot, 1.4 * fade)
          }
        }
        // 臂尖冰棱
        L.splat(cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.035 * S, P.hot, 1.8 * fade)
      }
      for (const k of [0.17, 0.31]) L.ring(cx, cy, k * S * grow, 0.022 * S, P.alt, 0.9 * fade)
      burst(L, t, { n: 38, seed: 3, cx, cy, speed: 0.48 * S, life: 0.62, delay: 0.16, size: 2.7, col: P.hot, I: 1.7, grow: 0.3 })
      burst(L, t, { n: 26, seed: 9, cx, cy, speed: 0.25 * S, life: 0.86, delay: 0.3, size: 1.5, col: P.core, I: 1.3, gravity: 0.1 * S })
      L.splat(cx, cy, 0.52 * S, P.mid, 0.4 * Math.sin(clamp01(t) * Math.PI))
    },
  },

  /* 暗系：虚空魔球 —— 旋臂吸积盘 + 吸入粒子 + 坍缩爆发 */
  vortex: {
    colors: ['#A66BFF', '#FF4FD8'], frames: 24, fps: 36, bloom: 0.95, exposure: 1.3,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const grow = easeOut(seg(t, 0, 0.3)), fade = 1 - seg(t, 0.74, 1)
      const spin = t * TAU * 2.4
      const R0 = 0.42 * S * grow
      for (let arm = 0; arm < 4; arm++) {
        const base = (arm * TAU) / 4 + spin
        for (let i = 0; i < 28; i++) {
          const u = i / 27, rr = R0 * (0.18 + 0.82 * u), a = base + u * 2.4
          L.splat(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.82, (0.055 - 0.03 * u) * S, arm % 2 ? P.mid : P.alt, (1.3 - u * 0.75) * fade)
        }
      }
      L.ring(cx, cy, R0 * 0.2, 0.032 * S, P.core, 1.8 * fade)
      L.ring(cx, cy, R0 * 0.32, 0.013 * S, P.hot, 1.3 * fade)
      const r = mulberry32(77)
      for (let i = 0; i < 46; i++) {
        const a0 = r() * TAU, r0 = (0.5 + 0.22 * r()) * S, d0 = r() * 0.62, lf = 0.3 + 0.26 * r(), sz = 1 + r() * 2
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const rr = r0 * (1 - easeIn(lt)), a = a0 + lt * 3.6
        L.splat(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.82, sz, P.hot, 1.5 * Math.sin(lt * Math.PI) * fade)
      }
      L.splat(cx, cy, 0.32 * S, P.core, Math.pow(1 - seg(t, 0, 0.14), 2) * 2.4)
      const p = seg(t, 0.76, 1)
      if (p > 0) {
        L.splat(cx, cy, 0.24 * S, P.alt, p * 2.2)
        L.ring(cx, cy, (0.1 + p * 0.42) * S, 0.05 * S * (1 - p) + 0.008, P.altHot, (1 - p) * 2.0)
      }
    },
  },

  /* 光系：圣光爆发 —— 光柱 + 八向光芒 + 上升光环 */
  star: {
    colors: ['#FFE27A', '#FFFFFF'], frames: 24, fps: 36, bloom: 1.0, exposure: 1.3,
    draw(L, t, S, P) {
      const cx = S / 2, base = S * 0.9
      const rise = easeOut(seg(t, 0, 0.3)), fade = 1 - seg(t, 0.7, 1)
      L.field((x, y, c) => {
        const ny = (base - y) / (S * 0.96)
        if (ny < 0 || ny > 1) return 0
        const w = (0.21 - ny * 0.1) * rise + 0.012
        const d = Math.abs(x - cx) / (S * w)
        if (d >= 1) return 0
        const n = fbm((x / S) * 8, (y / S) * 4 - t * 9, 31, 3)
        const v = clamp01((1 - d * d) * (0.7 + n * 0.7) * rise * (1 - ny * 0.3))
        ramp(P, v * 1.3, c)
        return v * 2.1 * fade
      })
      const ray = Math.sin(clamp01(t / 0.82) * Math.PI)
      const oy = S * 0.46
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8 + t * 0.6, len = (i % 2 ? 0.32 : 0.5) * S * ray
        L.line(cx, oy, cx + Math.cos(a) * len, oy + Math.sin(a) * len, 0.065 * S * ray, 0.004 * S, i % 2 ? P.hot : P.core, 1.6 * fade)
      }
      for (let i = 0; i < 3; i++) {
        const lt = (t * 1.6 + i / 3) % 1
        const y = base - lt * S * 0.8, R = (0.14 + 0.17 * lt) * S
        const k = 1.2 * Math.sin(lt * Math.PI) * fade
        for (let j = 0; j < 30; j++) {
          const a = (j / 30) * TAU
          L.splat(cx + Math.cos(a) * R, y + Math.sin(a) * R * 0.22, 0.022 * S, P.hot, k)
        }
      }
      L.splat(cx, base, 0.32 * S, P.core, 1.8 * Math.sin(clamp01(t / 0.62) * Math.PI) * fade)
      burst(L, t, { n: 38, seed: 13, cx, cy: base, speed: 0.78 * S, dir: -Math.PI / 2, spread: 0.5, gravity: -0.1 * S, life: 0.82, delay: 0.55, size: 2, col: P.core, I: 1.5, start: 0.02 })
    },
  },

  /* 阵法：六芒星法阵 —— 旋转星阵 + 符文环 + 收尾喷发 */
  hexagram: {
    colors: ['#7DF9FF', '#FFD166'], frames: 24, fps: 36, bloom: 0.95, exposure: 1.3,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const grow = easeOut(seg(t, 0, 0.3)), fade = 1 - seg(t, 0.82, 1)
      const rot = t * TAU * 0.75
      const R = 0.32 * S * grow
      const tri = (off, col, w, I) => {
        for (let i = 0; i < 3; i++) {
          const a1 = off + rot + (i * TAU) / 3, a2 = off + rot + ((i + 1) * TAU) / 3
          L.line(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R, cx + Math.cos(a2) * R, cy + Math.sin(a2) * R, w, w, col, I)
        }
      }
      tri(-Math.PI / 2, P.mid, 0.024 * S, 1.7 * fade)
      tri(Math.PI / 2, P.mid, 0.024 * S, 1.7 * fade)
      tri(-Math.PI / 2, P.core, 0.009 * S, 2.2 * fade)
      tri(Math.PI / 2, P.core, 0.009 * S, 2.2 * fade)
      L.ring(cx, cy, R * 1.08, 0.024 * S, P.mid, 1.5 * fade)
      L.ring(cx, cy, R * 1.08, 0.009 * S, P.core, 2.0 * fade)
      L.ring(cx, cy, R * 1.3, 0.013 * S, P.alt, 1.2 * fade)
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU - rot * 1.5, r1 = R * 1.18, r2 = R * (i % 2 ? 1.24 : 1.28)
        L.line(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * r2, cy + Math.sin(a) * r2, 0.012 * S, 0.012 * S, P.altHot, 1.3 * fade)
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + rot * 0.6
        L.splat(cx + Math.cos(a) * R * 1.44, cy + Math.sin(a) * R * 1.44, 0.024 * S, P.hot, 1.4 * fade)
      }
      L.splat(cx, cy, R * 0.55, P.hot, 1.0 * fade * grow)
      L.splat(cx, cy, R * 0.24, P.core, 2.0 * fade)
      const p = seg(t, 0.58, 1)
      if (p > 0) {
        L.splat(cx, cy, (0.1 + 0.5 * p) * S, P.core, (1 - p) * 2.6)
        for (let i = 0; i < 14; i++) {
          const x = cx + (i - 6.5) * 0.05 * S
          L.line(x, cy, x, cy - p * 0.78 * S, 0.032 * S * (1 - p) + 0.004, 0.004, P.hot, (1 - p) * 1.7)
        }
      }
      burst(L, t, { n: 32, seed: 17, cx, cy, speed: 0.62 * S, dir: -Math.PI / 2, spread: 1.5, gravity: -0.08 * S, life: 0.62, delay: 0.42, size: 1.9, col: P.altHot, I: 1.4, start: 0.1 })
    },
  },

  /* 风系：龙卷 —— 螺旋粒子带 + 弧形风刃 */
  tornado: {
    colors: ['#B8F5E0', '#FFFFFF'], frames: 24, fps: 36, bloom: 0.9, exposure: 1.25,
    draw(L, t, S, P) {
      const cx = S / 2, base = S * 0.9
      const grow = easeOut(seg(t, 0, 0.26)), fade = 1 - seg(t, 0.72, 1)
      const r = mulberry32(55)
      for (let i = 0; i < 120; i++) {
        const u = r(), ph = r() * TAU, sp = 1.6 + r() * 1.3, sz = 1.2 + r() * 2.5
        const y = base - u * S * 0.84 * grow
        const R = (0.05 + u * 0.31) * S * grow
        const a = ph + t * TAU * sp
        const wob = Math.sin(t * TAU * 2 + u * 6) * 0.03 * S
        L.splat(cx + wob + Math.cos(a) * R, y, sz, u < 0.5 ? P.hot : P.mid, (0.85 + u * 0.65) * fade * Math.min(1, u * 6 + 0.2))
      }
      for (let i = 0; i < 7; i++) {
        const u = i / 6, y = base - u * S * 0.8 * grow, R = (0.06 + u * 0.33) * S * grow
        const a0 = t * TAU * 1.8 + i * 1.3
        L.arcBand(cx, y, R, a0, a0 + 2.3, 0.034 * S, i % 2 ? P.mid : P.alt, 1.3 * fade)
        L.arcBand(cx, y, R, a0 + 0.6, a0 + 1.6, 0.012 * S, P.core, 1.6 * fade)
      }
      L.ring(cx, base, 0.11 * S * grow, 0.032 * S, P.mid, 0.9 * fade)
      burst(L, t, { n: 28, seed: 8, cx, cy: base, speed: 0.36 * S, dir: -Math.PI / 2, spread: TAU, gravity: -0.05 * S, life: 0.62, delay: 0.5, size: 1.7, col: P.core, I: 1.2, start: 0.05 })
    },
  },

  /* 土系：岩刺 —— 尖刺破土 + 地面裂纹 + 碎石 */
  spikes: {
    colors: ['#E0A458', '#FFE3B0'], frames: 24, fps: 34, bloom: 0.85, exposure: 1.25,
    draw(L, t, S, P) {
      const base = S * 0.86, r = mulberry32(61), n = 7
      for (let i = 0; i < n; i++) {
        const x = S * (0.14 + (0.72 * i) / (n - 1)) + (r() - 0.5) * 0.04 * S
        const hgt = (0.44 + 0.3 * r()) * S * (1 - (Math.abs(i - 3) / 3) * 0.35)
        const d0 = 0.02 + r() * 0.16 + Math.abs(i - 3) * 0.015
        const lean = (r() - 0.5) * 0.14 * S
        const p = easeOut(seg(t, d0, d0 + 0.22))
        if (p <= 0) continue
        const fade = 1 - seg(t, 0.68, 1)
        const h = hgt * p, w = 0.078 * S
        const tx = x + lean * p, ty = base - h
        L.line(x - w, base, tx, ty, 0.032 * S, 0.008 * S, P.mid, 1.6 * fade)
        L.line(x + w, base, tx, ty, 0.032 * S, 0.008 * S, P.deep, 2.0 * fade)
        L.line(x, base, tx, ty, 0.055 * S, 0.006 * S, P.hot, 1.3 * fade)
        L.line(x, base, tx, ty, 0.018 * S, 0.003 * S, P.core, 1.8 * fade)
        L.splat(x, base, 0.13 * S, P.core, Math.pow(1 - seg(t, d0, d0 + 0.22), 2) * 2.2)
      }
      const crack = seg(t, 0.05, 0.42) * (1 - seg(t, 0.7, 1))
      if (crack > 0) {
        for (let i = 0; i < 9; i++) {
          const a = Math.PI * (0.05 + (0.9 * i) / 8), len = (0.22 + 0.2 * r()) * S * crack
          L.line(S / 2, base, S / 2 + Math.cos(a) * len, base + Math.sin(a) * len * 0.35, 0.032 * S, 0.004 * S, P.hot, 1.4 * crack)
        }
      }
      L.splat(S / 2, base, 0.44 * S, P.mid, 0.7 * Math.sin(clamp01(t / 0.6) * Math.PI))
      burst(L, t, { n: 36, seed: 19, cx: S / 2, cy: base, speed: 0.52 * S, dir: -Math.PI / 2, spread: 2.3, gravity: 0.36 * S, life: 0.56, delay: 0.26, size: 2.5, col: P.alt, I: 1.6, start: 0.04 })
    },
  },

  /* 水系：浪击 —— 三道弧形巨浪推进 + 飞沫 */
  waves: {
    colors: ['#4FC3F7', '#C5F1FF'], frames: 24, fps: 36, bloom: 0.9, exposure: 1.25,
    draw(L, t, S, P) {
      const cy = S * 0.62
      for (let i = 0; i < 3; i++) {
        const d = i * 0.12
        const p = easeOut(seg(t, d, d + 0.56))
        if (p <= 0) continue
        const fade = 1 - seg(t, d + 0.4, d + 0.88)
        const ccx = -0.25 * S + p * 0.46 * S + i * 0.1 * S, ccy = cy + 0.5 * S
        const R = (0.56 + i * 0.08) * S
        const a0 = -1.95, a1 = -1.05
        L.arcBand(ccx, ccy, R, a0, a1, 0.17 * S, P.mid, 1.6 * fade)
        L.arcBand(ccx, ccy, R, a0, a1, 0.075 * S, P.core, 2.0 * fade)
        L.arcBand(ccx, ccy, R * 0.9, a0 + 0.1, a1 - 0.1, 0.05 * S, P.alt, 1.0 * fade)
        const r = mulberry32(40 + i)
        for (let k = 0; k < 18; k++) {
          const a = lerp(a0, a1, r()), x = ccx + Math.cos(a) * R, y = ccy + Math.sin(a) * R
          const off = r(), sp = r()
          const lt = (t - d - 0.14) / 0.42
          if (lt <= 0 || lt >= 1) continue
          L.splat(x - lt * 0.12 * S * off, y - lt * 0.18 * S * (0.4 + sp), 1.5 + r() * 2.2, P.alt, 1.6 * (1 - lt) * fade)
        }
      }
      const ring = easeOut(seg(t, 0.1, 0.82))
      if (ring > 0 && ring < 1) L.ring(S / 2, S * 0.86, (0.1 + ring * 0.4) * S, 0.045 * S * (1 - ring) + 0.006, P.hot, (1 - ring) * 1.3)
      burst(L, t, { n: 42, seed: 27, cx: S * 0.45, cy: S * 0.55, speed: 0.52 * S, dir: -Math.PI / 2, spread: 1.7, gravity: 0.3 * S, life: 0.62, delay: 0.42, size: 2.1, col: P.alt, I: 1.5, start: 0.08 })
    },
  },

  /* 毒系：毒云 —— fbm 云团 + 上升气泡 */
  cloud: {
    colors: ['#8BE36B', '#D9FF8F'], frames: 24, fps: 32, bloom: 0.85, exposure: 1.25,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S * 0.55
      const grow = easeOut(seg(t, 0, 0.32)), fade = 1 - seg(t, 0.7, 1)
      L.field((x, y, c) => {
        const dx = (x - cx) / (S * 0.45), dy = (y - cy) / (S * 0.38)
        const d = dx * dx + dy * dy
        if (d >= 1.3) return 0
        const n = fbm((x / S) * 3.2 + 7, (y / S) * 3.2 + t * 2.4, 41, 4)
        const v = clamp01((1.15 - d) * 1.1 * (0.35 + n * 1.4) * grow - 0.12)
        if (v <= 0.02) return 0
        ramp(P, v * 1.1, c)
        return v * 1.7 * fade
      })
      const r = mulberry32(71)
      for (let i = 0; i < 18; i++) {
        const x0 = cx + (r() - 0.5) * 0.62 * S, d0 = r() * 0.62, lf = 0.36 + r() * 0.3, sz = (0.02 + 0.032 * r()) * S
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const y = S * 0.82 - lt * 0.72 * S
        const bx = x0 + Math.sin(lt * 9 + i) * 0.03 * S
        const k = Math.sin(lt * Math.PI) * fade
        L.ring(bx, y, sz * (0.5 + lt * 0.8), 0.009 * S, P.hot, 1.6 * k)
        L.splat(bx - sz * 0.3, y - sz * 0.3, sz * 0.28, P.core, 1.3 * k)
      }
      burst(L, t, { n: 32, seed: 29, cx, cy, speed: 0.52 * S, gravity: 0.2 * S, life: 0.62, delay: 0.36, size: 2.1, col: P.alt, I: 1.4, start: 0.1 })
    },
  },

  /* 木系：藤蔓 —— 藤条生长 + 叶片 + 末端绽放 */
  vines: {
    colors: ['#6FE08A', '#DFFF9E'], frames: 24, fps: 34, bloom: 0.85, exposure: 1.25,
    draw(L, t, S, P) {
      const base = S * 0.92, fade = 1 - seg(t, 0.76, 1)
      const r = mulberry32(83)
      for (let i = 0; i < 6; i++) {
        const x0 = S * (0.18 + (0.64 * i) / 5) + (r() - 0.5) * 0.05 * S
        const hgt = (0.56 + 0.3 * r()) * S
        const d0 = r() * 0.15, sway = (r() - 0.5) * 0.3, ph = r() * TAU
        const p = easeOut(seg(t, d0, d0 + 0.5))
        if (p <= 0) continue
        const N = 18
        let px = x0, py = base
        for (let k = 1; k <= N; k++) {
          const u = (k / N) * p
          const x = x0 + Math.sin(u * 4 + ph) * 0.05 * S + sway * u * S, y = base - hgt * u
          const w = (0.036 - u * 0.022) * S
          L.line(px, py, x, y, w, w, P.mid, 1.4 * fade)
          L.line(px, py, x, y, w * 0.4, w * 0.4, P.core, 1.3 * fade)
          if (k % 3 === 0 && u > 0.2) {
            const side = k % 2 ? 1 : -1
            const la = -Math.PI / 2 + side * 1.0 + Math.sin(u * 5 + ph) * 0.3
            L.line(x, y, x + Math.cos(la) * 0.065 * S, y + Math.sin(la) * 0.065 * S, 0.038 * S, 0.004 * S, P.hot, 1.3 * fade)
          }
          px = x; py = y
        }
        const bloomP = seg(t, d0 + 0.45, d0 + 0.78)
        if (bloomP > 0) {
          L.splat(px, py, 0.075 * S * bloomP, P.hot, 2.0 * fade * bloomP)
          L.splat(px, py, 0.032 * S * bloomP, P.core, 2.4 * fade * bloomP)
          for (let k = 0; k < 6; k++) {
            const a = (k * TAU) / 6 + ph
            L.line(px, py, px + Math.cos(a) * 0.065 * S * bloomP, py + Math.sin(a) * 0.065 * S * bloomP, 0.013 * S, 0.002 * S, P.alt, 1.5 * fade)
          }
        }
      }
      L.splat(S / 2, base, 0.3 * S, P.mid, 0.26 * Math.sin(clamp01(t) * Math.PI) * fade)
      burst(L, t, { n: 30, seed: 37, cx: S / 2, cy: base, speed: 0.62 * S, dir: -Math.PI / 2, spread: 1.9, gravity: -0.06 * S, life: 0.72, delay: 0.5, size: 1.9, col: P.alt, I: 1.4, start: 0.15 })
    },
  },

  /* ============ 近战专属 ============ */

  /* 近战刀光（普攻 / 点寒）：单道粗月牙 + 白刃 + 刃纹 + 落点星芒 */
  slash: {
    colors: ['#6FD0FF', '#FFFFFF'], frames: 20, fps: 44, bloom: 0.6, exposure: 1.15,
    draw(L, t, S, P) {
      const cy = S * 0.5, hitX = S * 0.74, hitY = S * 0.46
      const p = easeOut(seg(t, 0.02, 0.5))
      const fade = 1 - seg(t, 0.45, 0.95)
      if (p > 0 && fade > 0) {
        const ccx = S * 0.5, ccy = cy + 0.95 * S, R = 0.9 * S, rot = -0.42
        const A0 = -2.95, A1 = -0.2
        const head = lerp(A0, A1, p), tail = lerp(A0, A1, Math.max(0, p - 0.6))
        if (head - tail > 0.03) {
          L.arcBand(ccx, ccy, R, tail, head, 0.17 * S, P.mid, 1.2 * fade, rot)
          L.arcBand(ccx, ccy, R, tail, head, 0.11 * S, P.hot, 1.9 * fade, rot)
          L.arcBand(ccx, ccy, R, tail, head, 0.06 * S, P.core, 2.6 * fade, rot)
          L.arcBand(ccx, ccy, R * 1.05, tail + 0.05, head - 0.02, 0.016 * S, P.alt, 1.4 * fade, rot)
          L.arcBand(ccx, ccy, R * 0.95, tail + 0.08, head - 0.05, 0.016 * S, P.alt, 1.2 * fade, rot)
          const hx = ccx + Math.cos(head + rot) * R, hy = ccy + Math.sin(head + rot) * R
          L.splat(hx, hy, 0.1 * S, P.hot, 1.6 * fade * (1 - seg(t, 0.3, 0.55)))
        }
      }
      const im = seg(t, 0.16, 0.26) * (1 - seg(t, 0.3, 0.8))
      if (im > 0) {
        L.splat(hitX, hitY, 0.14 * S, P.core, 2.0 * im)
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 4 + 0.3, len = (i % 2 ? 0.16 : 0.26) * S * im
          L.line(hitX, hitY, hitX + Math.cos(a) * len, hitY + Math.sin(a) * len, 0.035 * S * im, 0.003 * S, P.core, 2.2 * im)
        }
        const rp = easeOut(seg(t, 0.16, 0.75))
        if (rp > 0 && rp < 1) L.ring(hitX, hitY, (0.05 + rp * 0.3) * S, (0.05 - rp * 0.04) * S, P.hot, (1 - rp) * 1.6)
      }
      burst(L, t, { n: 34, seed: 91, cx: hitX, cy: hitY, speed: 0.42 * S, life: 0.5, delay: 0.25, size: 2.2, col: P.hot, I: 1.5, start: 0.14 })
      burst(L, t, { n: 20, seed: 97, cx: S * 0.4, cy, speed: 0.3 * S, dir: -0.4, spread: 1.2, life: 0.5, delay: 0.3, size: 1.5, col: P.core, I: 1.2, start: 0.08, gravity: 0.06 * S })
    },
  },

  /* 回锋：双道交叉重斩 + 冰晶碎屑 + 双冲击环 */
  slashHeavy: {
    colors: ['#8FE3FF', '#FFFFFF'], frames: 24, fps: 44, bloom: 0.65, exposure: 1.2,
    draw(L, t, S, P) {
      const cy = S * 0.5, hitX = S * 0.72, hitY = S * 0.46
      const sweep = (d, rot, R, wMax, I) => {
        const p = easeOut(seg(t, d, d + 0.46))
        if (p <= 0) return
        const fade = 1 - seg(t, d + 0.4, d + 0.9)
        const A0 = -2.95, A1 = -0.2
        const head = lerp(A0, A1, p), tail = lerp(A0, A1, Math.max(0, p - 0.62))
        if (head - tail < 0.03) return
        const ccx = S * 0.5, ccy = cy + 0.95 * S
        L.arcBand(ccx, ccy, R, tail, head, wMax, P.mid, I * fade, rot)
        L.arcBand(ccx, ccy, R, tail, head, wMax * 0.55, P.hot, I * 1.1 * fade, rot)
        L.arcBand(ccx, ccy, R, tail, head, wMax * 0.22, P.core, I * 1.6 * fade, rot)
      }
      sweep(0.02, -0.5, 0.9 * S, 0.19 * S, 1.25)
      sweep(0.14, 0.42, 0.82 * S, 0.15 * S, 1.05)
      const im = seg(t, 0.2, 0.3) * (1 - seg(t, 0.36, 0.9))
      if (im > 0) {
        L.splat(hitX, hitY, 0.18 * S, P.core, 2.4 * im)
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + 0.2, len = (i % 2 ? 0.2 : 0.36) * S * im
          L.line(hitX, hitY, hitX + Math.cos(a) * len, hitY + Math.sin(a) * len, 0.04 * S * im, 0.003 * S, i % 2 ? P.hot : P.core, 2.2 * im)
        }
        for (let i = 0; i < 2; i++) {
          const rp = easeOut(seg(t, 0.2 + i * 0.1, 0.85 + i * 0.1))
          if (rp > 0 && rp < 1) L.ring(hitX, hitY, (0.06 + rp * 0.36) * S, (0.06 - rp * 0.045) * S, i ? P.hot : P.core, (1 - rp) * 1.8)
        }
      }
      const r = mulberry32(131)
      for (let i = 0; i < 16; i++) {
        const a = r() * TAU, v = (0.2 + 0.3 * r()) * S, d0 = 0.18 + r() * 0.14, lf = 0.35 + 0.3 * r()
        const sz = (0.02 + 0.03 * r()) * S, rot0 = r() * TAU, spin = (r() - 0.5) * 8
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 3)
        const x = hitX + Math.cos(a) * v * e, y = hitY + Math.sin(a) * v * e + 0.12 * S * lt * lt
        const ang = rot0 + spin * lt
        L.poly([
          [x + Math.cos(ang) * sz, y + Math.sin(ang) * sz],
          [x + Math.cos(ang + 2.2) * sz * 0.5, y + Math.sin(ang + 2.2) * sz * 0.5],
          [x - Math.cos(ang) * sz, y - Math.sin(ang) * sz],
          [x + Math.cos(ang - 2.2) * sz * 0.5, y + Math.sin(ang - 2.2) * sz * 0.5],
        ], P.hot, (1 - lt) * 1.5)
      }
      burst(L, t, { n: 40, seed: 133, cx: hitX, cy: hitY, speed: 0.46 * S, life: 0.55, delay: 0.25, size: 2.3, col: P.hot, I: 1.5, start: 0.16 })
      const fin = seg(t, 0.5, 0.66) * (1 - seg(t, 0.66, 0.98))
      if (fin > 0) {
        const len = 0.46 * S * fin
        L.line(hitX - len, hitY, hitX + len * 0.6, hitY, 0.012 * S, 0.04 * S, P.core, 2.2 * fin)
      }
    },
  },

  /* 突刺（点寒 / 穿霜）：锥形贯穿光 + 速度线 + 竖直贯穿环 */
  thrust: {
    colors: ['#7FD8FF', '#FFFFFF'], frames: 18, fps: 44, bloom: 0.6, exposure: 1.15,
    draw(L, t, S, P) {
      const y = S * 0.5, x0 = S * 0.08, tip = S * 0.88
      const p = easeOut(seg(t, 0.02, 0.34))
      const fade = 1 - seg(t, 0.4, 0.95)
      if (p > 0 && fade > 0) {
        const head = lerp(x0, tip, p), tailX = lerp(x0, tip, Math.max(0, p - 0.75))
        const mid = lerp(tailX, head, 0.7)
        L.line(tailX, y, mid, y, 0.02 * S, 0.1 * S, P.mid, 1.4 * fade)
        L.line(mid, y, head, y, 0.1 * S, 0.004 * S, P.mid, 1.4 * fade)
        L.line(tailX, y, mid, y, 0.008 * S, 0.045 * S, P.core, 2.0 * fade)
        L.line(mid, y, head, y, 0.045 * S, 0.002 * S, P.core, 2.2 * fade)
        L.splat(head, y, 0.09 * S, P.hot, 1.8 * fade * (1 - seg(t, 0.3, 0.5)))
      }
      const r = mulberry32(211)
      for (let i = 0; i < 12; i++) {
        const yy = y + (r() - 0.5) * 0.5 * S, len = (0.15 + 0.3 * r()) * S, d0 = r() * 0.2, lf = 0.25 + 0.25 * r()
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const x = lerp(x0, tip, lt)
        L.line(x - len * 0.5, yy, x + len * 0.5, yy, 0.012 * S, 0.002 * S, P.hot, 1.3 * (1 - lt))
      }
      const im = seg(t, 0.2, 0.3) * (1 - seg(t, 0.34, 0.9))
      if (im > 0) {
        const hx = S * 0.76
        L.splat(hx, y, 0.12 * S, P.core, 2.0 * im)
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + 0.2, len = (i % 2 ? 0.2 : 0.3) * S * im
          L.line(hx, y, hx + Math.cos(a) * len, y + Math.sin(a) * len, 0.03 * S * im, 0.003 * S, P.core, 2.0 * im)
        }
        const rp = easeOut(seg(t, 0.2, 0.8))
        if (rp > 0 && rp < 1) L.ellipse(hx + rp * 0.1 * S, y, (0.03 + rp * 0.08) * S, (0.08 + rp * 0.26) * S, (0.04 - rp * 0.03) * S, P.hot, (1 - rp) * 1.8)
      }
      burst(L, t, { n: 30, seed: 213, cx: S * 0.76, cy: y, speed: 0.44 * S, dir: 0, spread: 0.9, life: 0.45, delay: 0.2, size: 2, col: P.hot, I: 1.5, start: 0.18 })
    },
  },

  /* 剑痕：命中后留在目标身上的冰蓝刻痕（短促，10 帧） */
  swordMark: {
    colors: ['#8FE3FF', '#FFFFFF'], frames: 12, fps: 30, bloom: 0.55, exposure: 1.15,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const open = easeOut(seg(t, 0, 0.25)), fade = 1 - seg(t, 0.55, 1)
      const k = open * fade
      if (k <= 0) return
      for (const [dx, dy] of [[-0.6, 0.42], [0.55, -0.35]]) {
        const len = 0.4 * S * open
        const ax = cx - dx * len, ay = cy - dy * len * 0.62, bx = cx + dx * len, by = cy + dy * len * 0.62
        L.line(ax, ay, cx, cy, 0.004 * S, 0.05 * S, P.mid, 1.6 * fade)
        L.line(cx, cy, bx, by, 0.05 * S, 0.004 * S, P.mid, 1.6 * fade)
        L.line(ax, ay, cx, cy, 0.002 * S, 0.02 * S, P.core, 2.4 * fade)
        L.line(cx, cy, bx, by, 0.02 * S, 0.002 * S, P.core, 2.4 * fade)
      }
      L.splat(cx, cy, 0.1 * S, P.core, 1.6 * k)
      const r = mulberry32(301)
      for (let i = 0; i < 14; i++) {
        const a = r() * TAU, d = (0.05 + 0.3 * r()) * S * open, sz = 1 + r() * 1.8, kk = r()
        L.splat(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.7, sz, P.hot, 1.3 * fade * (0.5 + 0.5 * kk))
      }
    },
  },

  /* 冰晶碎裂（折雪 / 穿霜破盾）：冰片四散 + 冷雾 */
  frostShatter: {
    colors: ['#9BE7FF', '#FFFFFF'], frames: 20, fps: 40, bloom: 0.6, exposure: 1.2,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      L.splat(cx, cy, 0.16 * S, P.core, Math.pow(1 - seg(t, 0, 0.2), 2) * 1.6)
      const rp = easeOut(seg(t, 0.02, 0.7))
      if (rp > 0 && rp < 1) L.ring(cx, cy, (0.06 + rp * 0.4) * S, (0.06 - rp * 0.045) * S, P.hot, (1 - rp) * 1.9)
      const r = mulberry32(401)
      for (let i = 0; i < 14; i++) {
        const a = r() * TAU, v = (0.2 + 0.32 * r()) * S, d0 = r() * 0.1, lf = 0.45 + 0.35 * r()
        const sz = (0.03 + 0.045 * r()) * S, rot0 = r() * TAU, spin = (r() - 0.5) * 9
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 3)
        const x = cx + Math.cos(a) * v * e, y = cy + Math.sin(a) * v * e + 0.16 * S * lt * lt
        const ang = rot0 + spin * lt
        const w = sz * (0.35 + 0.3 * Math.abs(Math.cos(lt * 7 + i)))
        L.poly([
          [x + Math.cos(ang) * sz, y + Math.sin(ang) * sz],
          [x + Math.cos(ang + 1.9) * w, y + Math.sin(ang + 1.9) * w],
          [x - Math.cos(ang) * sz * 0.8, y - Math.sin(ang) * sz * 0.8],
          [x + Math.cos(ang - 1.9) * w, y + Math.sin(ang - 1.9) * w],
        ], i % 3 ? P.hot : P.core, (1 - lt) * 1.7, 1.2)
      }
      burst(L, t, { n: 34, seed: 403, cx, cy, speed: 0.44 * S, life: 0.6, delay: 0.2, size: 2.2, col: P.hot, I: 1.5, start: 0.04 })
      L.splat(cx, cy, 0.3 * S, P.mid, 0.1 * Math.sin(clamp01(t) * Math.PI))
    },
  },

  /* 归鞘：寒光收束 + 鞘口星芒 */
  sheath: {
    colors: ['#BFEFFF', '#FFFFFF'], frames: 16, fps: 36, bloom: 0.55, exposure: 1.15,
    draw(L, t, S, P) {
      const y = S * 0.5, x1 = S * 0.3
      const p = easeOut(seg(t, 0, 0.5))
      const len = 0.5 * S * (1 - p * 0.85)
      const fade = 1 - seg(t, 0.62, 1)
      L.line(x1, y, x1 + len, y, 0.03 * S, 0.006 * S, P.mid, 1.5 * fade)
      L.line(x1, y, x1 + len, y, 0.012 * S, 0.003 * S, P.core, 2.2 * fade)
      const gl = seg(t, 0.42, 0.56) * (1 - seg(t, 0.6, 1))
      if (gl > 0) {
        L.splat(x1, y, 0.12 * S, P.core, 2.2 * gl)
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2, len2 = (i % 2 ? 0.14 : 0.3) * S * gl
          L.line(x1 - Math.cos(a) * len2, y - Math.sin(a) * len2, x1 + Math.cos(a) * len2, y + Math.sin(a) * len2, 0.02 * S * gl, 0.02 * S * gl, P.core, 2.2 * gl)
        }
        const rp = easeOut(seg(t, 0.44, 0.95))
        if (rp > 0 && rp < 1) L.ring(x1, y, (0.04 + rp * 0.26) * S, (0.035 - rp * 0.025) * S, P.hot, (1 - rp) * 1.6)
      }
      burst(L, t, { n: 18, seed: 501, cx: x1, cy: y, speed: 0.3 * S, life: 0.5, delay: 0.2, size: 1.6, col: P.hot, I: 1.3, start: 0.4 })
    },
  },

  /* 突进破风：速度线 + 残影光带 + 地面尘浪 */
  dashWind: {
    colors: ['#CFF6FF', '#FFFFFF'], frames: 14, fps: 40, bloom: 0.5, exposure: 1.1,
    draw(L, t, S, P) {
      const r = mulberry32(601)
      const fade = 1 - seg(t, 0.5, 1)
      for (let i = 0; i < 16; i++) {
        const y = S * (0.18 + 0.64 * r()), len = (0.25 + 0.5 * r()) * S, d0 = r() * 0.25, lf = 0.3 + 0.3 * r(), w = (0.006 + 0.014 * r()) * S
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const x = lerp(-0.1 * S, S, lt)
        L.line(x - len * 0.4, y, x + len * 0.6, y, w, w * 0.2, i % 3 ? P.mid : P.core, 1.5 * (1 - lt) * fade)
      }
      L.line(0, S * 0.5, S * (0.2 + 0.7 * seg(t, 0, 0.4)), S * 0.5, 0.3 * S, 0.08 * S, P.mid, 0.35 * fade)
      for (let i = 0; i < 2; i++) {
        const d = i * 0.14, p = easeOut(seg(t, d, d + 0.5))
        if (p <= 0) continue
        const f = 1 - seg(t, d + 0.35, d + 0.9)
        const ccx = S * (0.1 + p * 0.5), ccy = S * 0.98, R = (0.3 + i * 0.1) * S
        L.arcBand(ccx, ccy, R, -2.6, -1.3, 0.07 * S, P.hot, 1.2 * f)
        L.arcBand(ccx, ccy, R, -2.6, -1.3, 0.025 * S, P.core, 1.6 * f)
      }
      burst(L, t, { n: 20, seed: 603, cx: S * 0.3, cy: S * 0.8, speed: 0.4 * S, dir: Math.PI, spread: 1.2, gravity: -0.04 * S, life: 0.5, delay: 0.3, size: 1.8, col: P.hot, I: 1.2, start: 0.05 })
    },
  },

  /* 轻突进：点寒／截锋的短促蹬地，拖尾短、无尘压 */
  dashStep: {
    colors: ['#E8FBFF', '#FFFFFF'], frames: 10, fps: 48, bloom: 0.4, exposure: 1.05,
    draw(L, t, S, P) {
      const r = mulberry32(607)
      const fade = 1 - seg(t, 0.4, 1)
      for (let i = 0; i < 9; i++) {
        const y = S * (0.3 + 0.4 * r()), len = (0.14 + 0.26 * r()) * S, d0 = r() * 0.18, lf = 0.2 + 0.16 * r(), w = (0.005 + 0.009 * r()) * S
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const x = lerp(-0.08 * S, 0.95 * S, lt)
        L.line(x - len * 0.4, y, x + len * 0.6, y, w, w * 0.2, P.core, 1.3 * (1 - lt) * fade)
      }
      const p = easeOut(seg(t, 0, 0.45))
      if (p > 0 && p < 1) L.ring(S * 0.18, S * 0.86, (0.05 + p * 0.14) * S, (0.02 - p * 0.012) * S, P.mid, (1 - p) * 1.1)
      burst(L, t, { n: 10, seed: 611, cx: S * 0.22, cy: S * 0.84, speed: 0.22 * S, dir: Math.PI, spread: 1.1, gravity: -0.03 * S, life: 0.4, delay: 0.15, size: 1.4, col: P.mid, I: 1.0, start: 0.02 })
    },
  },

  /* 重突进：回锋／万痕归鞘／无垠一剑的压低冲锋，地面冲浪 + 尘压 */
  dashSurge: {
    colors: ['#A9DCFF', '#FFE9B0'], frames: 16, fps: 38, bloom: 0.55, exposure: 1.15,
    draw(L, t, S, P) {
      const r = mulberry32(613)
      const fade = 1 - seg(t, 0.55, 1)
      const p0 = easeOut(seg(t, 0, 0.5))
      if (p0 > 0) L.line(0, S * 0.62, S * (0.3 + 0.62 * p0), S * 0.58, 0.34 * S, 0.1 * S, P.mid, 0.4 * fade)
      for (let i = 0; i < 22; i++) {
        const y = S * (0.36 + 0.5 * r()), len = (0.3 + 0.55 * r()) * S, d0 = r() * 0.3, lf = 0.28 + 0.3 * r(), w = (0.008 + 0.02 * r()) * S
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const x = lerp(-0.12 * S, S * 1.02, lt)
        L.line(x - len * 0.45, y, x + len * 0.55, y, w, w * 0.22, i % 4 ? P.mid : P.core, 1.45 * (1 - lt) * fade)
      }
      for (let i = 0; i < 2; i++) {
        const d = i * 0.16, p = easeOut(seg(t, d, d + 0.55))
        if (p <= 0) continue
        const f = 1 - seg(t, d + 0.4, d + 0.95)
        const ccx = S * (0.05 + p * 0.55), ccy = S * 0.96, R = (0.34 + i * 0.12) * S
        L.arcBand(ccx, ccy, R, -2.7, -1.25, 0.09 * S, P.hot, 1.3 * f)
        L.arcBand(ccx, ccy, R, -2.7, -1.25, 0.03 * S, P.core, 1.7 * f)
      }
      burst(L, t, { n: 26, seed: 617, cx: S * 0.34, cy: S * 0.86, speed: 0.5 * S, dir: Math.PI, spread: 1.3, gravity: -0.05 * S, life: 0.55, delay: 0.22, size: 2.0, col: P.hot, I: 1.3, start: 0.04 })
    },
  },

  /* 天隙斩：竖直巨刃劈落 + 落地裂痕 */
  skyRend: {
    colors: ['#9BE7FF', '#FFF2C0'], frames: 24, fps: 40, bloom: 0.65, exposure: 1.2,
    draw(L, t, S, P) {
      const cx = S * 0.5, ground = S * 0.82
      const p = easeOut(seg(t, 0, 0.3)), fade = 1 - seg(t, 0.45, 0.95)
      if (p > 0 && fade > 0) {
        const head = lerp(-0.05 * S, ground, p)
        L.line(cx, -0.05 * S, cx, head, 0.16 * S, 0.03 * S, P.mid, 1.5 * fade)
        L.line(cx, -0.05 * S, cx, head, 0.09 * S, 0.015 * S, P.hot, 1.6 * fade)
        L.line(cx, -0.05 * S, cx, head, 0.035 * S, 0.006 * S, P.core, 2.4 * fade)
        L.line(cx - 0.07 * S, -0.05 * S, cx - 0.05 * S, head * 0.92, 0.02 * S, 0.004 * S, P.alt, 1.4 * fade)
        L.line(cx + 0.07 * S, -0.05 * S, cx + 0.05 * S, head * 0.92, 0.02 * S, 0.004 * S, P.alt, 1.4 * fade)
      }
      const im = seg(t, 0.24, 0.34) * (1 - seg(t, 0.4, 1))
      if (im > 0) {
        L.splat(cx, ground, 0.2 * S, P.core, 2.4 * im)
        for (let i = 0; i < 3; i++) {
          const rp = easeOut(seg(t, 0.26 + i * 0.08, 0.9 + i * 0.06))
          if (rp > 0 && rp < 1) L.ellipse(cx, ground, (0.08 + rp * 0.42) * S, (0.03 + rp * 0.14) * S, (0.05 - rp * 0.04) * S, i % 2 ? P.hot : P.core, (1 - rp) * 1.9)
        }
        const r = mulberry32(701)
        for (let i = 0; i < 8; i++) {
          const a = Math.PI * (0.04 + (0.92 * i) / 7), len = (0.16 + 0.24 * r()) * S * im
          L.line(cx, ground, cx + Math.cos(a) * len, ground + Math.sin(a) * len * 0.3, 0.03 * S, 0.003 * S, P.hot, 1.6 * im)
        }
      }
      burst(L, t, { n: 36, seed: 703, cx, cy: ground, speed: 0.5 * S, dir: -Math.PI / 2, spread: 2.2, gravity: 0.24 * S, life: 0.6, delay: 0.25, size: 2.3, col: P.hot, I: 1.5, start: 0.24 })
    },
  },

  /* 裂地（裴镇岳）：放射裂纹 + 尘环 + 碎石 */
  groundCrack: {
    colors: ['#E0A458', '#FFE3B0'], frames: 20, fps: 36, bloom: 0.55, exposure: 1.15,
    draw(L, t, S, P) {
      const cx = S * 0.5, ground = S * 0.66
      const open = easeOut(seg(t, 0, 0.28)), fade = 1 - seg(t, 0.6, 1)
      const r = mulberry32(801)
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.06 + (0.88 * i) / 8) + (r() - 0.5) * 0.15
        const len = (0.2 + 0.26 * r()) * S * open
        const ex = cx + Math.cos(a) * len, ey = ground + Math.sin(a) * len * 0.38
        L.line(cx, ground, ex, ey, 0.04 * S, 0.004 * S, P.mid, 1.6 * fade)
        L.line(cx, ground, ex, ey, 0.016 * S, 0.002 * S, P.core, 2.0 * fade)
        if (i % 2 === 0) {
          const bx = lerp(cx, ex, 0.55), by = lerp(ground, ey, 0.55), ba = a + (r() > 0.5 ? 0.5 : -0.5), bl = len * 0.4
          L.line(bx, by, bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl * 0.4, 0.02 * S, 0.003 * S, P.hot, 1.4 * fade)
        }
      }
      L.splat(cx, ground, 0.2 * S, P.core, Math.pow(1 - seg(t, 0, 0.25), 2) * 2.0)
      L.splat(cx, ground, 0.36 * S, P.mid, 0.2 * Math.sin(clamp01(t) * Math.PI))
      for (let i = 0; i < 2; i++) {
        const rp = easeOut(seg(t, 0.04 + i * 0.1, 0.8 + i * 0.1))
        if (rp > 0 && rp < 1) L.ellipse(cx, ground, (0.08 + rp * 0.42) * S, (0.03 + rp * 0.13) * S, (0.05 - rp * 0.04) * S, i ? P.hot : P.core, (1 - rp) * 1.7)
      }
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 2.4, v = (0.2 + 0.3 * r()) * S, d0 = r() * 0.12, lf = 0.45 + 0.3 * r()
        const sz = (0.02 + 0.03 * r()) * S, rot0 = r() * TAU, spin = (r() - 0.5) * 8
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const x = cx + Math.cos(a) * v * lt, y = ground + Math.sin(a) * v * lt + 0.34 * S * lt * lt
        const ang = rot0 + spin * lt
        L.poly([
          [x + Math.cos(ang) * sz, y + Math.sin(ang) * sz],
          [x + Math.cos(ang + 2.1) * sz * 0.8, y + Math.sin(ang + 2.1) * sz * 0.8],
          [x + Math.cos(ang + 4.2) * sz * 0.9, y + Math.sin(ang + 4.2) * sz * 0.9],
        ], i % 2 ? P.hot : P.mid, (1 - lt) * 1.7, 1.2)
      }
    },
  },

  /* 架盾火星（裴镇岳）：金属十字闪光 + 火星四溅 */
  guardClang: {
    colors: ['#FFD86B', '#FFFFFF'], frames: 14, fps: 40, bloom: 0.6, exposure: 1.2,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      L.splat(cx, cy, 0.18 * S, P.core, Math.pow(1 - seg(t, 0, 0.25), 2) * 2.2)
      const star = 1 - seg(t, 0, 0.55)
      if (star > 0) {
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4, len = (i % 2 ? 0.22 : 0.46) * S * star
          L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.05 * S * star, 0.003 * S, i % 2 ? P.hot : P.core, 2.4 * star)
        }
      }
      const rp = easeOut(seg(t, 0.02, 0.75))
      if (rp > 0 && rp < 1) L.ring(cx, cy, (0.08 + rp * 0.38) * S, (0.06 - rp * 0.045) * S, P.hot, (1 - rp) * 2.0)
      const r = mulberry32(901)
      for (let i = 0; i < 34; i++) {
        const a = r() * TAU, v = (0.25 + 0.35 * r()) * S, lf = 0.3 + 0.3 * r(), len = (0.05 + 0.09 * r()) * S, pick = r()
        const lt = t / lf
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 3)
        const x = cx + Math.cos(a) * v * e, y = cy + Math.sin(a) * v * e + 0.2 * S * lt * lt
        L.line(x, y, x - Math.cos(a) * len * (1 - lt), y - Math.sin(a) * len * (1 - lt), 0.016 * S, 0.002 * S, pick > 0.4 ? P.core : P.hot, 2.2 * Math.pow(1 - lt, 1.1))
      }
    },
  },

  /* 重砸（断岭 / 镇崖）：下砸光柱 + 三层冲击波 + 碎岩 */
  heavySlam: {
    colors: ['#FFB04D', '#FFE9B8'], frames: 22, fps: 38, bloom: 0.6, exposure: 1.2,
    draw(L, t, S, P) {
      const cx = S * 0.5, ground = S * 0.7
      const drop = easeIn(seg(t, 0, 0.22)), fade = 1 - seg(t, 0.4, 0.95)
      if (drop > 0 && fade > 0) {
        const head = lerp(-0.05 * S, ground, drop)
        L.line(cx, -0.05 * S, cx, head, 0.12 * S, 0.05 * S, P.mid, 1.2 * fade)
        L.line(cx, -0.05 * S, cx, head, 0.05 * S, 0.02 * S, P.core, 2.0 * fade)
      }
      const im = seg(t, 0.2, 0.3) * (1 - seg(t, 0.42, 1))
      if (im > 0) {
        L.splat(cx, ground, 0.22 * S, P.core, 2.2 * im)
        L.splat(cx, ground, 0.32 * S, P.hot, 0.5 * im)
        for (let i = 0; i < 3; i++) {
          const rp = easeOut(seg(t, 0.22 + i * 0.07, 0.88 + i * 0.05))
          if (rp > 0 && rp < 1) L.ellipse(cx, ground, (0.06 + rp * 0.44) * S, (0.025 + rp * 0.15) * S, (0.07 - rp * 0.055) * S, i % 2 ? P.hot : P.core, (1 - rp) * 2.1)
        }
        const r = mulberry32(1001)
        for (let i = 0; i < 10; i++) {
          const a = Math.PI * (0.05 + (0.9 * i) / 9), len = (0.18 + 0.22 * r()) * S * im
          L.line(cx, ground, cx + Math.cos(a) * len, ground + Math.sin(a) * len * 0.32, 0.035 * S, 0.003 * S, P.hot, 1.7 * im)
        }
      }
      const r2 = mulberry32(1003)
      for (let i = 0; i < 16; i++) {
        const a = -Math.PI / 2 + (r2() - 0.5) * 2.6, v = (0.22 + 0.34 * r2()) * S, d0 = 0.2 + r2() * 0.12, lf = 0.45 + 0.3 * r2()
        const sz = (0.022 + 0.035 * r2()) * S, rot0 = r2() * TAU, spin = (r2() - 0.5) * 8
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const x = cx + Math.cos(a) * v * lt, y = ground + Math.sin(a) * v * lt + 0.36 * S * lt * lt
        const ang = rot0 + spin * lt
        L.poly([
          [x + Math.cos(ang) * sz, y + Math.sin(ang) * sz],
          [x + Math.cos(ang + 2.1) * sz * 0.8, y + Math.sin(ang + 2.1) * sz * 0.8],
          [x + Math.cos(ang + 4.2) * sz, y + Math.sin(ang + 4.2) * sz],
        ], i % 2 ? P.hot : P.mid, (1 - lt) * 1.8, 1.2)
      }
      burst(L, t, { n: 30, seed: 1005, cx, cy: ground, speed: 0.46 * S, dir: -Math.PI / 2, spread: 2.4, gravity: 0.2 * S, life: 0.6, delay: 0.25, size: 2.2, col: P.hot, I: 1.4, start: 0.2 })
    },
  },

  /* 截锋出手：快短双连斩 —— 两道窄弧先后掠过，收尖快 */
  slashQuick: {
    colors: ['#7FD8FF', '#FFFFFF'], frames: 16, fps: 48, bloom: 0.55, exposure: 1.15,
    draw(L, t, S, P) {
      const hitX = S * 0.7, hitY = S * 0.46
      const tap = (d, rot, R, wMax) => {
        const p = easeOut(seg(t, d, d + 0.3))
        if (p <= 0) return
        const fade = 1 - seg(t, d + 0.24, d + 0.62)
        const A0 = -2.7, A1 = -0.5
        const head = lerp(A0, A1, p), tail = lerp(A0, A1, Math.max(0, p - 0.5))
        if (head - tail < 0.03) return
        const ccx = S * 0.5, ccy = S * 0.5 + 0.9 * S
        L.arcBand(ccx, ccy, R, tail, head, wMax, P.mid, 1.2 * fade, rot)
        L.arcBand(ccx, ccy, R, tail, head, wMax * 0.4, P.core, 2.2 * fade, rot)
      }
      tap(0.02, -0.35, 0.82 * S, 0.1 * S)
      tap(0.16, 0.3, 0.74 * S, 0.08 * S)
      const im = seg(t, 0.2, 0.3) * (1 - seg(t, 0.34, 0.8))
      if (im > 0) {
        L.splat(hitX, hitY, 0.1 * S, P.core, 2.0 * im)
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 4 + 0.4, len = (i % 2 ? 0.12 : 0.2) * S * im
          L.line(hitX, hitY, hitX + Math.cos(a) * len, hitY + Math.sin(a) * len, 0.028 * S * im, 0.003 * S, P.core, 2.0 * im)
        }
      }
      burst(L, t, { n: 22, seed: 1101, cx: hitX, cy: hitY, speed: 0.36 * S, life: 0.4, delay: 0.2, size: 1.8, col: P.hot, I: 1.4, start: 0.16 })
    },
  },

  /* 穿霜出手：贯穿冰枪 + 竖直破盾环 + 前冲冰屑 */
  pierceFrost: {
    colors: ['#8FE3FF', '#FFFFFF'], frames: 20, fps: 44, bloom: 0.6, exposure: 1.18,
    draw(L, t, S, P) {
      const y = S * 0.5, x0 = S * 0.06, tip = S * 0.9
      const p = easeOut(seg(t, 0.02, 0.3))
      const fade = 1 - seg(t, 0.36, 0.92)
      if (p > 0 && fade > 0) {
        const head = lerp(x0, tip, p), tailX = lerp(x0, tip, Math.max(0, p - 0.8))
        L.line(tailX, y, head, y, 0.05 * S, 0.004 * S, P.mid, 1.5 * fade)
        L.line(tailX, y, head, y, 0.02 * S, 0.002 * S, P.core, 2.3 * fade)
        L.splat(head, y, 0.1 * S, P.hot, 1.9 * fade * (1 - seg(t, 0.28, 0.5)))
      }
      // 竖直破盾环（比 thrust 更强调"破"）
      const rp = easeOut(seg(t, 0.18, 0.8))
      if (rp > 0 && rp < 1) {
        const hx = S * 0.74
        L.ellipse(hx, y, (0.04 + rp * 0.1) * S, (0.1 + rp * 0.32) * S, (0.05 - rp * 0.035) * S, P.core, (1 - rp) * 2.0)
        L.ellipse(hx, y, (0.06 + rp * 0.14) * S, (0.14 + rp * 0.4) * S, (0.04 - rp * 0.03) * S, P.hot, (1 - rp) * 1.5)
      }
      const r = mulberry32(1103)
      for (let i = 0; i < 12; i++) {
        const a = (r() - 0.5) * 1.2, v = (0.24 + 0.3 * r()) * S, d0 = 0.16 + r() * 0.12, lf = 0.35 + 0.3 * r()
        const sz = (0.02 + 0.03 * r()) * S, rot0 = r() * TAU
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 3)
        const x = S * 0.74 + Math.cos(a) * v * e, yy = y + Math.sin(a) * v * e
        L.poly([[x + Math.cos(rot0) * sz, yy + Math.sin(rot0) * sz], [x - Math.cos(rot0) * sz, yy - Math.sin(rot0) * sz], [x + Math.cos(rot0 + 1.6) * sz * 0.5, yy + Math.sin(rot0 + 1.6) * sz * 0.5]], P.hot, (1 - lt) * 1.6, 1.2)
      }
      burst(L, t, { n: 26, seed: 1105, cx: S * 0.74, cy: y, speed: 0.46 * S, dir: 0, spread: 0.8, life: 0.45, delay: 0.2, size: 2, col: P.core, I: 1.5, start: 0.16 })
    },
  },

  /* 折雪出手：回身反手斩 —— 弧向相反（右→左）+ 拖尾冰晶 */
  slashBack: {
    colors: ['#9BE7FF', '#FFFFFF'], frames: 20, fps: 44, bloom: 0.6, exposure: 1.18,
    draw(L, t, S, P) {
      const hitX = S * 0.3, hitY = S * 0.46
      const p = easeOut(seg(t, 0.02, 0.46))
      const fade = 1 - seg(t, 0.42, 0.94)
      if (p > 0 && fade > 0) {
        // 反手：从右上往左下掠，rot 取正使弧开口朝左
        const ccx = S * 0.5, ccy = S * 0.5 + 0.95 * S, R = 0.9 * S, rot = 0.5
        const A0 = -2.95, A1 = -0.2
        const head = lerp(A1, A0, p), tail = lerp(A1, A0, Math.max(0, p - 0.6))
        if (tail - head > 0.03) {
          L.arcBand(ccx, ccy, R, head, tail, 0.15 * S, P.mid, 1.2 * fade, rot)
          L.arcBand(ccx, ccy, R, head, tail, 0.09 * S, P.hot, 1.8 * fade, rot)
          L.arcBand(ccx, ccy, R, head, tail, 0.05 * S, P.core, 2.5 * fade, rot)
        }
      }
      const im = seg(t, 0.18, 0.28) * (1 - seg(t, 0.32, 0.85))
      if (im > 0) {
        L.splat(hitX, hitY, 0.13 * S, P.core, 2.0 * im)
        const rp = easeOut(seg(t, 0.18, 0.78))
        if (rp > 0 && rp < 1) L.ring(hitX, hitY, (0.05 + rp * 0.3) * S, (0.05 - rp * 0.04) * S, P.hot, (1 - rp) * 1.6)
      }
      // 回身拖尾冰晶（向左抛）
      burst(L, t, { n: 26, seed: 1107, cx: hitX, cy: hitY, speed: 0.4 * S, dir: Math.PI, spread: 1.4, life: 0.55, delay: 0.24, size: 2.2, col: P.hot, I: 1.5, start: 0.14, gravity: 0.1 * S })
    },
  },

  /* 横霜出手：宽幅横扫 —— 扁平大月牙横贯 + 地面霜线 */
  sweepWide: {
    colors: ['#8FE3FF', '#FFFFFF'], frames: 22, fps: 42, bloom: 0.6, exposure: 1.18,
    draw(L, t, S, P) {
      const cy = S * 0.46
      const p = easeOut(seg(t, 0.02, 0.5))
      const fade = 1 - seg(t, 0.46, 0.95)
      if (p > 0 && fade > 0) {
        const ccx = S * 0.5, ccy = cy + 1.3 * S, R = 1.32 * S, rot = -0.12
        const A0 = -2.5, A1 = -0.65
        const head = lerp(A0, A1, p), tail = lerp(A0, A1, Math.max(0, p - 0.7))
        if (head - tail > 0.03) {
          L.arcBand(ccx, ccy, R, tail, head, 0.13 * S, P.mid, 1.2 * fade, rot)
          L.arcBand(ccx, ccy, R, tail, head, 0.08 * S, P.hot, 1.8 * fade, rot)
          L.arcBand(ccx, ccy, R, tail, head, 0.04 * S, P.core, 2.5 * fade, rot)
        }
      }
      // 地面霜线横贯
      const gl = seg(t, 0.2, 0.4) * (1 - seg(t, 0.5, 0.95))
      if (gl > 0) {
        const len = 0.46 * S * gl
        L.line(S * 0.5 - len, S * 0.72, S * 0.5 + len, S * 0.72, 0.02 * S, 0.05 * S, P.hot, 1.4 * gl)
        L.line(S * 0.5 - len, S * 0.72, S * 0.5 + len, S * 0.72, 0.008 * S, 0.02 * S, P.core, 2.0 * gl)
      }
      burst(L, t, { n: 30, seed: 1109, cx: S * 0.6, cy, speed: 0.44 * S, dir: 0, spread: 1.6, life: 0.5, delay: 0.24, size: 2, col: P.hot, I: 1.4, start: 0.16 })
    },
  },

  /* 无垠一剑出手：开天横浪 + 竖直光柱 + 放射光芒（大招） */
  boundlessSword: {
    colors: ['#BFEFFF', '#FFF2C0'], frames: 26, fps: 40, bloom: 0.7, exposure: 1.25,
    draw(L, t, S, P) {
      const cx = S * 0.5, cy = S * 0.46
      // 竖直光柱自天而降
      const drop = easeIn(seg(t, 0, 0.2))
      const fade = 1 - seg(t, 0.4, 0.95)
      if (drop > 0 && fade > 0) {
        const head = lerp(-0.05 * S, cy, drop)
        L.line(cx, -0.05 * S, cx, head, 0.14 * S, 0.04 * S, P.mid, 1.4 * fade)
        L.line(cx, -0.05 * S, cx, head, 0.06 * S, 0.015 * S, P.core, 2.2 * fade)
      }
      // 开天横浪：超宽月牙向两侧推开
      const p = easeOut(seg(t, 0.16, 0.6))
      if (p > 0 && fade > 0) {
        const R = 1.5 * S, ccy = cy + 1.42 * S
        const half = 0.5 * p
        L.arcBand(cx, ccy, R, -Math.PI / 2 - half, -Math.PI / 2 + half, 0.16 * S, P.mid, 1.3 * fade)
        L.arcBand(cx, ccy, R, -Math.PI / 2 - half, -Math.PI / 2 + half, 0.09 * S, P.hot, 1.9 * fade)
        L.arcBand(cx, ccy, R, -Math.PI / 2 - half, -Math.PI / 2 + half, 0.045 * S, P.core, 2.6 * fade)
      }
      // 放射光芒
      const ray = Math.sin(clamp01(seg(t, 0.18, 0.8)) * Math.PI)
      if (ray > 0) {
        for (let i = 0; i < 10; i++) {
          const a = (i * TAU) / 10 + 0.2, len = (i % 2 ? 0.3 : 0.5) * S * ray
          L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.05 * S * ray, 0.004 * S, i % 2 ? P.hot : P.core, 1.7 * fade)
        }
      }
      L.splat(cx, cy, 0.24 * S, P.core, Math.pow(1 - seg(t, 0.14, 0.4), 2) * 2.4)
      burst(L, t, { n: 44, seed: 1111, cx, cy, speed: 0.56 * S, life: 0.66, delay: 0.24, size: 2.4, col: P.hot, I: 1.6, start: 0.16 })
      burst(L, t, { n: 26, seed: 1113, cx, cy, speed: 0.3 * S, gravity: -0.1 * S, life: 0.8, delay: 0.34, size: 1.6, col: P.core, I: 1.3, start: 0.24 })
    },
  },

  /* 截锋命中：双重剑痕叠刻 */
  markDouble: {
    colors: ['#8FE3FF', '#FFFFFF'], frames: 12, fps: 32, bloom: 0.55, exposure: 1.15,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const open = easeOut(seg(t, 0, 0.25)), fade = 1 - seg(t, 0.55, 1)
      const k = open * fade
      if (k <= 0) return
      for (const off of [-0.12, 0.12]) {
        const oy = cy + off * S
        for (const [dx, dy] of [[-0.5, 0.3], [0.45, -0.26]]) {
          const len = 0.32 * S * open
          L.line(cx - dx * len, oy - dy * len * 0.6, cx, oy, 0.004 * S, 0.04 * S, P.mid, 1.5 * fade)
          L.line(cx, oy, cx + dx * len, oy + dy * len * 0.6, 0.04 * S, 0.004 * S, P.mid, 1.5 * fade)
          L.line(cx - dx * len, oy - dy * len * 0.6, cx, oy, 0.002 * S, 0.016 * S, P.core, 2.2 * fade)
          L.line(cx, oy, cx + dx * len, oy + dy * len * 0.6, 0.016 * S, 0.002 * S, P.core, 2.2 * fade)
        }
      }
      L.splat(cx, cy, 0.09 * S, P.core, 1.5 * k)
    },
  },

  /* 穿霜命中：破盾 —— 六边盾廓碎裂 + 碎片 */
  shieldBreak: {
    colors: ['#9BE7FF', '#FFFFFF'], frames: 16, fps: 40, bloom: 0.6, exposure: 1.2,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const R = 0.3 * S
      const crack = seg(t, 0, 0.3), fade = 1 - seg(t, 0.5, 1)
      // 六边盾廓
      if (fade > 0) {
        for (let i = 0; i < 6; i++) {
          const a1 = (i * TAU) / 6 - Math.PI / 2, a2 = ((i + 1) * TAU) / 6 - Math.PI / 2
          const gap = crack * 0.12
          L.line(cx + Math.cos(a1) * R * (1 + gap), cy + Math.sin(a1) * R * (1 + gap), cx + Math.cos(a2) * R * (1 + gap), cy + Math.sin(a2) * R * (1 + gap), 0.03 * S, 0.03 * S, P.mid, 1.5 * fade)
        }
      }
      L.splat(cx, cy, 0.14 * S, P.core, Math.pow(1 - seg(t, 0, 0.24), 2) * 2.0)
      const r = mulberry32(1115)
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12 + r() * 0.3, v = (0.24 + 0.3 * r()) * S, d0 = 0.1 + r() * 0.12, lf = 0.4 + 0.3 * r()
        const sz = (0.025 + 0.035 * r()) * S, rot0 = r() * TAU
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 3)
        const x = cx + Math.cos(a) * (R + v * e), y = cy + Math.sin(a) * (R + v * e)
        L.poly([[x + Math.cos(rot0) * sz, y + Math.sin(rot0) * sz], [x - Math.cos(rot0) * sz * 0.7, y - Math.sin(rot0) * sz * 0.7], [x + Math.cos(rot0 + 1.8) * sz * 0.5, y + Math.sin(rot0 + 1.8) * sz * 0.5]], i % 2 ? P.hot : P.core, (1 - lt) * 1.7, 1.2)
      }
    },
  },

  /* 折雪命中：雪爆 —— 六向雪晶柔爆 + 冷雾 */
  snowBurst: {
    colors: ['#CFF6FF', '#FFFFFF'], frames: 16, fps: 38, bloom: 0.6, exposure: 1.18,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      L.splat(cx, cy, 0.16 * S, P.core, Math.pow(1 - seg(t, 0, 0.2), 2) * 1.8)
      const grow = easeOut(seg(t, 0.02, 0.5)), fade = 1 - seg(t, 0.55, 1)
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.4, len = 0.36 * S * grow
        L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.03 * S, 0.005 * S, P.mid, 1.4 * fade)
        L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.012 * S, 0.002 * S, P.core, 2.0 * fade)
        for (const k of [0.5, 0.8]) {
          const bx = cx + Math.cos(a) * len * k, by = cy + Math.sin(a) * len * k
          for (const s of [-1, 1]) {
            const ba = a + s * 0.8
            L.line(bx, by, bx + Math.cos(ba) * len * 0.24, by + Math.sin(ba) * len * 0.24, 0.016 * S, 0.003 * S, P.hot, 1.3 * fade)
          }
        }
      }
      L.splat(cx, cy, 0.34 * S, P.mid, 0.16 * Math.sin(clamp01(t) * Math.PI))
      burst(L, t, { n: 26, seed: 1117, cx, cy, speed: 0.34 * S, life: 0.6, delay: 0.2, size: 1.8, col: P.core, I: 1.3, start: 0.06 })
    },
  },

  /* 横霜命中：横向霜爆 —— 扁长冲击 + 两侧霜屑 */
  sweepBurst: {
    colors: ['#8FE3FF', '#FFFFFF'], frames: 14, fps: 40, bloom: 0.6, exposure: 1.18,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      L.splat(cx, cy, 0.14 * S, P.core, Math.pow(1 - seg(t, 0, 0.22), 2) * 1.9)
      const rp = easeOut(seg(t, 0.02, 0.7))
      if (rp > 0 && rp < 1) L.ellipse(cx, cy, (0.1 + rp * 0.42) * S, (0.05 + rp * 0.16) * S, (0.05 - rp * 0.035) * S, P.hot, (1 - rp) * 1.8)
      const gl = seg(t, 0.1, 0.34) * (1 - seg(t, 0.44, 0.9))
      if (gl > 0) {
        const len = 0.44 * S * gl
        L.line(cx - len, cy, cx + len, cy, 0.016 * S, 0.04 * S, P.core, 2.0 * gl)
      }
      burst(L, t, { n: 24, seed: 1119, cx, cy, speed: 0.42 * S, dir: 0, spread: 0.7, life: 0.45, delay: 0.18, size: 2, col: P.hot, I: 1.5, start: 0.08 })
      burst(L, t, { n: 24, seed: 1121, cx, cy, speed: 0.42 * S, dir: Math.PI, spread: 0.7, life: 0.45, delay: 0.18, size: 2, col: P.hot, I: 1.5, start: 0.08 })
    },
  },

  /* 无垠一剑命中：开天爆裂 —— 超大白金放射 + 双环 + 余柱 */
  boundlessBurst: {
    colors: ['#FFF2C0', '#FFFFFF'], frames: 22, fps: 40, bloom: 0.8, exposure: 1.3, energy: 0.8,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const flash = Math.pow(1 - seg(t, 0, 0.2), 2)
      L.splat(cx, cy, 0.4 * S, P.core, flash * 2.6)
      L.splat(cx, cy, 0.22 * S, P.hot, flash * 1.8)
      const star = 1 - seg(t, 0, 0.46)
      if (star > 0) {
        for (let i = 0; i < 12; i++) {
          const a = (i * TAU) / 12, len = (i % 2 ? 0.34 : 0.56) * S * star
          L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.06 * S * star, 0.004 * S, i % 2 ? P.mid : P.core, 2.0 * star)
        }
      }
      for (let i = 0; i < 3; i++) {
        const p = easeOut(seg(t, 0.02 + i * 0.08, 0.66 + i * 0.08))
        if (p <= 0 || p >= 1) continue
        L.ring(cx, cy, (0.08 + p * 0.46) * S, (0.08 - p * 0.06) * S, i % 2 ? P.hot : P.core, Math.pow(1 - p, 1.2) * 2.3)
      }
      // 余柱冲天
      const pil = seg(t, 0.2, 0.5) * (1 - seg(t, 0.6, 1))
      if (pil > 0) L.line(cx, cy, cx, cy - 0.5 * S * pil, 0.06 * S * (1 - pil * 0.5), 0.01 * S, P.core, 1.8 * pil)
      burst(L, t, { n: 40, seed: 1123, cx, cy, speed: 0.5 * S, life: 0.7, delay: 0.16, size: 2.6, col: P.hot, I: 1.6 })
      burst(L, t, { n: 26, seed: 1125, cx, cy, speed: 0.24 * S, gravity: -0.12 * S, life: 0.84, delay: 0.3, size: 1.6, col: P.core, I: 1.3 })
    },
  },

  /* 镇崖出手：架盾震地 —— 盾面金环 + 向下震波 + 地尘 */
  quakeStomp: {
    colors: ['#FFD86B', '#FFE3B0'], frames: 18, fps: 40, bloom: 0.6, exposure: 1.18,
    draw(L, t, S, P) {
      const cx = S * 0.5, ground = S * 0.72
      // 盾面金环收束
      const guard = seg(t, 0, 0.24) * (1 - seg(t, 0.3, 0.7))
      if (guard > 0) {
        L.ring(cx, S * 0.4, 0.24 * S, 0.05 * S, P.mid, 1.6 * guard)
        L.ring(cx, S * 0.4, 0.24 * S, 0.02 * S, P.core, 2.2 * guard)
        L.splat(cx, S * 0.4, 0.12 * S, P.core, 1.6 * guard)
      }
      // 向下震波柱
      const drop = easeIn(seg(t, 0.16, 0.34))
      const fade = 1 - seg(t, 0.4, 0.92)
      if (drop > 0 && fade > 0) {
        const head = lerp(S * 0.4, ground, drop)
        L.line(cx, S * 0.4, cx, head, 0.1 * S, 0.04 * S, P.mid, 1.3 * fade)
        L.line(cx, S * 0.4, cx, head, 0.04 * S, 0.015 * S, P.core, 2.0 * fade)
      }
      const im = seg(t, 0.3, 0.4) * (1 - seg(t, 0.46, 1))
      if (im > 0) {
        L.splat(cx, ground, 0.18 * S, P.core, 2.0 * im)
        for (let i = 0; i < 2; i++) {
          const rp = easeOut(seg(t, 0.32 + i * 0.08, 0.86 + i * 0.06))
          if (rp > 0 && rp < 1) L.ellipse(cx, ground, (0.08 + rp * 0.4) * S, (0.03 + rp * 0.12) * S, (0.05 - rp * 0.035) * S, i ? P.hot : P.core, (1 - rp) * 1.8)
        }
      }
      burst(L, t, { n: 26, seed: 1201, cx, cy: ground, speed: 0.4 * S, dir: -Math.PI / 2, spread: 2.4, gravity: 0.24 * S, life: 0.55, delay: 0.24, size: 2.2, col: P.hot, I: 1.4, start: 0.3 })
    },
  },

  /* 断岭出手：崩山重砸 —— 斜向巨岩光刃劈落 + 三层裂地波 */
  mountainBreak: {
    colors: ['#FFB04D', '#FFE9B8'], frames: 24, fps: 38, bloom: 0.65, exposure: 1.22,
    draw(L, t, S, P) {
      const ground = S * 0.74
      const drop = easeIn(seg(t, 0, 0.24))
      const fade = 1 - seg(t, 0.42, 0.95)
      if (drop > 0 && fade > 0) {
        // 斜向劈落（区别于 heavySlam 的竖直）
        const x0 = S * 0.3, y0 = -0.05 * S
        const hx = lerp(x0, S * 0.56, drop), hy = lerp(y0, ground, drop)
        L.line(x0, y0, hx, hy, 0.15 * S, 0.05 * S, P.mid, 1.3 * fade)
        L.line(x0, y0, hx, hy, 0.07 * S, 0.02 * S, P.core, 2.1 * fade)
      }
      const im = seg(t, 0.22, 0.32) * (1 - seg(t, 0.44, 1))
      if (im > 0) {
        const cx = S * 0.56
        L.splat(cx, ground, 0.22 * S, P.core, 2.3 * im)
        for (let i = 0; i < 3; i++) {
          const rp = easeOut(seg(t, 0.24 + i * 0.07, 0.9 + i * 0.05))
          if (rp > 0 && rp < 1) L.ellipse(cx, ground, (0.06 + rp * 0.46) * S, (0.025 + rp * 0.16) * S, (0.07 - rp * 0.055) * S, i % 2 ? P.hot : P.core, (1 - rp) * 2.1)
        }
        const r = mulberry32(1203)
        for (let i = 0; i < 10; i++) {
          const a = Math.PI * (0.05 + (0.9 * i) / 9), len = (0.2 + 0.24 * r()) * S * im
          L.line(cx, ground, cx + Math.cos(a) * len, ground + Math.sin(a) * len * 0.32, 0.035 * S, 0.003 * S, P.hot, 1.7 * im)
        }
      }
      burst(L, t, { n: 34, seed: 1205, cx: S * 0.56, cy: ground, speed: 0.5 * S, dir: -Math.PI / 2, spread: 2.5, gravity: 0.3 * S, life: 0.62, delay: 0.26, size: 2.5, col: P.hot, I: 1.5, start: 0.22 })
    },
  },

  /* 照影出手：镜影三连弧 —— 三重错位弧光叠出"影" */
  arcEcho: {
    colors: ['#A8DCFF', '#FFFFFF'], frames: 20, fps: 44, bloom: 0.6, exposure: 1.16,
    draw(L, t, S, P) {
      const layers = [
        { d: 0.0, rot: -0.28, R: 0.88, w: 0.13, a: 1.0 },
        { d: 0.06, rot: 0.0, R: 0.84, w: 0.1, a: 0.8 },
        { d: 0.12, rot: 0.28, R: 0.8, w: 0.08, a: 0.62 },
      ]
      for (const ly of layers) {
        const p = easeOut(seg(t, ly.d, ly.d + 0.38))
        if (p <= 0) continue
        const fade = (1 - seg(t, ly.d + 0.32, ly.d + 0.8)) * ly.a
        if (fade <= 0) continue
        const ccx = S * 0.5, ccy = S * 0.5 + 0.86 * S, R = ly.R * S
        const A0 = -2.8, A1 = -0.45
        const head = lerp(A0, A1, p), tail = lerp(A0, A1, Math.max(0, p - 0.55))
        if (head - tail < 0.03) continue
        L.arcBand(ccx, ccy, R, tail, head, ly.w * S, P.mid, 1.15 * fade, ly.rot)
        L.arcBand(ccx, ccy, R, tail, head, ly.w * 0.42 * S, P.core, 2.0 * fade, ly.rot)
      }
      L.splat(S * 0.68, S * 0.46, 0.12 * S, P.core, seg(t, 0.2, 0.3) * (1 - seg(t, 0.34, 0.8)) * 1.8)
      burst(L, t, { n: 24, seed: 1301, cx: S * 0.68, cy: S * 0.46, speed: 0.34 * S, life: 0.42, delay: 0.22, size: 1.8, col: P.hot, I: 1.3, start: 0.18 })
    },
  },

  /* 照影命中：镜面三重烙印 —— 同心三痕逐层浮现 */
  markEcho: {
    colors: ['#A8DCFF', '#FFFFFF'], frames: 14, fps: 34, bloom: 0.58, exposure: 1.15,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      for (let k = 0; k < 3; k++) {
        const d = k * 0.07
        const open = easeOut(seg(t, d, d + 0.22)), fade = 1 - seg(t, 0.5 + d, 1)
        const a = open * fade
        if (a <= 0) continue
        const rot = -0.6 + k * 0.6
        const len = (0.34 - k * 0.07) * S * open
        const dx = Math.cos(rot) * len, dy = Math.sin(rot) * len
        L.line(cx - dx, cy - dy, cx + dx, cy + dy, 0.03 * S, 0.002 * S, P.mid, 1.4 * fade)
        L.line(cx - dx, cy - dy, cx + dx, cy + dy, 0.012 * S, 0.001 * S, P.core, 2.0 * fade)
        L.splat(cx, cy, 0.05 * S, P.core, 1.2 * a)
      }
      const rp = easeOut(seg(t, 0.06, 0.66))
      if (rp > 0 && rp < 1) L.ring(cx, cy, (0.06 + rp * 0.26) * S, (0.05 - rp * 0.04) * S, P.hot, (1 - rp) * 1.5)
    },
  },

  /* 照影命中：镜面炸裂 —— 碎镜菱形四散 + 双环冲击 + 镜面射线（0.82s 全程有画面） */
  mirrorBurst: {
    colors: ['#9FD8FF', '#4FB6FF'], frames: 28, fps: 34, bloom: 0.4, exposure: 1.0,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      L.splat(cx, cy, 0.085 * S, P.core, Math.pow(1 - seg(t, 0, 0.3), 2) * 1.5)
      const r1 = easeOut(seg(t, 0, 0.55)), r2 = easeOut(seg(t, 0.06, 0.95))
      if (r1 > 0 && r1 < 1) L.ring(cx, cy, (0.05 + r1 * 0.36) * S, (0.05 - r1 * 0.036) * S, P.core, (1 - r1) * 2.3)
      if (r2 > 0 && r2 < 1) L.ring(cx, cy, (0.04 + r2 * 0.52) * S, (0.035 - r2 * 0.026) * S, P.hot, (1 - r2) * 1.6)
      const rl = seg(t, 0.02, 0.62), rlFade = 1 - seg(t, 0.55, 1)
      if (rl > 0 && rlFade > 0) {
        for (let i = 0; i < 5; i++) {
          const a = -1.35 + i * 0.62, len = (0.22 + 0.26 * (i % 2 ? 0.6 : 1)) * S * easeOut(rl)
          L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.016 * S, 0.0015 * S, P.core, 2.2 * rlFade)
        }
      }
      const r = mulberry32(731)
      for (let i = 0; i < 18; i++) {
        const a = r() * TAU, v = (0.18 + 0.3 * r()) * S, d0 = r() * 0.12, lf = 0.72 + 0.26 * r()
        const sz = (0.04 + 0.055 * r()) * S, spin = (r() - 0.5) * 8, rot0 = r() * TAU
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 2.4)
        const x = cx + Math.cos(a) * v * e, y = cy + Math.sin(a) * v * e + 0.1 * S * lt * lt
        const ang = rot0 + spin * lt, sq = 0.55 + 0.5 * Math.abs(Math.cos(ang * 1.7))
        const pts = []
        for (let k = 0; k < 4; k++) {
          const ka = ang + (k * Math.PI) / 2
          const rr = k % 2 ? sz * sq * 1.15 : sz * 0.62
          pts.push([x + Math.cos(ka) * rr, y + Math.sin(ka) * rr])
        }
        L.poly(pts, i % 3 ? P.altHot : P.hot, (1 - lt) * 2.6, 1.0)
        if (i % 2 === 0) L.line(pts[0][0], pts[0][1], pts[1][0], pts[1][1], 0.008 * S, 0.001 * S, P.core, (1 - lt) * 2.2)
      }
      burst(L, t, { n: 28, seed: 733, cx, cy, speed: 0.42 * S, life: 0.7, delay: 0.12, size: 2.0, col: P.hot, I: 1.6, start: 0.02 })
      L.splat(cx, cy, 0.24 * S, P.mid, 0.06 * Math.sin(clamp01(t) * Math.PI))
    },
  },

  /* 一线照夜出手：极细一线贯通 —— 细长光丝横贯全场 + 微芒 */
  lineNight: {
    colors: ['#DFF4FF', '#FFFFFF'], frames: 18, fps: 46, bloom: 0.62, exposure: 1.2,
    draw(L, t, S, P) {
      const y = S * 0.47
      const p = easeOut(seg(t, 0.02, 0.26))
      const fade = 1 - seg(t, 0.34, 0.9)
      if (p > 0 && fade > 0) {
        const head = lerp(0, S, p), tail = lerp(0, S, Math.max(0, p - 0.86))
        // 极细一线
        L.line(tail, y, head, y, 0.018 * S, 0.0015 * S, P.core, 2.6 * fade)
        L.line(tail, y, head, y, 0.06 * S, 0.02 * S, P.mid, 1.1 * fade)
        // 线上的细碎光点
        const r = mulberry32(1303)
        for (let i = 0; i < 10; i++) {
          const x = lerp(tail, head, r())
          L.splat(x, y + (r() - 0.5) * 0.03 * S, (0.006 + 0.01 * r()) * S, P.core, 1.6 * fade)
        }
        L.splat(head, y, 0.09 * S, P.hot, 1.8 * fade * (1 - seg(t, 0.26, 0.5)))
      }
      burst(L, t, { n: 18, seed: 1305, cx: S * 0.8, cy: y, speed: 0.3 * S, dir: Math.PI, spread: 0.5, life: 0.36, delay: 0.2, size: 1.5, col: P.core, I: 1.4, start: 0.14 })
    },
  },

  /* 一线照夜命中：破防断线 —— 横向裂断 + 碎盾片飞散 */
  breakLine: {
    colors: ['#DFF4FF', '#FFFFFF'], frames: 16, fps: 38, bloom: 0.62, exposure: 1.2,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const open = easeOut(seg(t, 0, 0.24)), fade = 1 - seg(t, 0.52, 1)
      const k = open * fade
      if (k > 0) {
        const len = 0.44 * S * open
        L.line(cx - len, cy, cx + len, cy, 0.012 * S, 0.0015 * S, P.core, 2.4 * fade)
        L.line(cx - len, cy, cx + len, cy, 0.05 * S, 0.02 * S, P.mid, 1.2 * fade)
        L.splat(cx, cy, 0.12 * S, P.core, 1.9 * k)
      }
      // 碎盾片沿断线上下飞散
      const r = mulberry32(1307)
      for (let i = 0; i < 10; i++) {
        const up = i % 2 ? 1 : -1
        const v = (0.2 + 0.26 * r()) * S, d0 = 0.08 + r() * 0.1, lf = 0.36 + 0.28 * r()
        const sz = (0.03 + 0.03 * r()) * S, rot0 = r() * TAU
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 3)
        const x = cx + (r() - 0.5) * 0.4 * S * e, y = cy + up * v * e
        L.poly([[x + Math.cos(rot0) * sz, y + Math.sin(rot0) * sz], [x - Math.cos(rot0) * sz, y - Math.sin(rot0) * sz], [x + Math.cos(rot0 + 2) * sz * 0.6, y + Math.sin(rot0 + 2) * sz * 0.6]], i % 2 ? P.hot : P.core, (1 - lt) * 1.6, 1.2)
      }
    },
  },

  /* 万痕归鞘出手：归鞘重斩 —— 大开大合双弧 + 收势气旋 */
  sheathDraw: {
    colors: ['#9BD6FF', '#FFF3D0'], frames: 24, fps: 42, bloom: 0.66, exposure: 1.2,
    draw(L, t, S, P) {
      const ccx = S * 0.5, ccy = S * 0.52 + 1.0 * S, R = 1.06 * S
      const p = easeOut(seg(t, 0.02, 0.4))
      const fade = 1 - seg(t, 0.44, 0.94)
      if (p > 0 && fade > 0) {
        // 第一斩
        const A0 = -3.0, A1 = -0.3
        const head = lerp(A0, A1, p), tail = lerp(A0, A1, Math.max(0, p - 0.6))
        if (head - tail > 0.03) {
          L.arcBand(ccx, ccy, R, tail, head, 0.2 * S, P.mid, 1.2 * fade, -0.2)
          L.arcBand(ccx, ccy, R, tail, head, 0.1 * S, P.hot, 1.8 * fade, -0.2)
          L.arcBand(ccx, ccy, R, tail, head, 0.045 * S, P.core, 2.5 * fade, -0.2)
        }
        // 第二斩（反向收势）
        const p2 = easeOut(seg(t, 0.18, 0.62))
        if (p2 > 0) {
          const h2 = lerp(A1, A0, p2), t2 = lerp(A1, A0, Math.max(0, p2 - 0.5))
          if (t2 - h2 > 0.03) {
            L.arcBand(ccx, ccy, R * 0.88, h2, t2, 0.13 * S, P.hot, 1.5 * fade, 0.32)
            L.arcBand(ccx, ccy, R * 0.88, h2, t2, 0.05 * S, P.core, 2.2 * fade, 0.32)
          }
        }
      }
      // 收势气旋
      const sw = seg(t, 0.6, 0.9) * (1 - seg(t, 0.86, 1))
      if (sw > 0) {
        const rp = easeOut(seg(t, 0.6, 0.94))
        L.ring(S * 0.5, S * 0.5, (0.28 - rp * 0.2) * S, 0.03 * S, P.core, 1.6 * sw)
      }
      L.splat(S * 0.72, S * 0.47, 0.15 * S, P.core, seg(t, 0.22, 0.32) * (1 - seg(t, 0.36, 0.82)) * 2.0)
      burst(L, t, { n: 30, seed: 1309, cx: S * 0.72, cy: S * 0.47, speed: 0.42 * S, life: 0.5, delay: 0.26, size: 2, col: P.hot, I: 1.4, start: 0.2 })
    },
  },

  /* 万痕归鞘命中：万痕密刻 —— 密集放射刻痕 + 中心爆点 */
  myriadMark: {
    colors: ['#9BD6FF', '#FFF3D0'], frames: 20, fps: 38, bloom: 0.66, exposure: 1.22,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const burstK = Math.pow(1 - seg(t, 0, 0.22), 2)
      L.splat(cx, cy, 0.2 * S, P.core, burstK * 2.4)
      L.splat(cx, cy, 0.1 * S, P.hot, burstK * 1.7)
      const r = mulberry32(1311)
      for (let i = 0; i < 16; i++) {
        const a = r() * TAU
        const d0 = 0.04 + r() * 0.16
        const len = (0.16 + 0.24 * r()) * S
        const lt = (t - d0) / 0.34
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 2)
        const fade = 1 - seg(t, 0.5, 1)
        const r0 = 0.05 * S + len * e * 0.5
        const r1 = r0 + len * 0.5
        L.line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, 0.02 * S, 0.002 * S, i % 3 ? P.core : P.hot, 1.6 * fade)
      }
      for (let k = 0; k < 2; k++) {
        const p = easeOut(seg(t, 0.02 + k * 0.1, 0.7 + k * 0.08))
        if (p > 0 && p < 1) L.ring(cx, cy, (0.08 + p * 0.4) * S, (0.06 - p * 0.05) * S, k ? P.hot : P.core, Math.pow(1 - p, 1.3) * 2.0)
      }
      burst(L, t, { n: 34, seed: 1313, cx, cy, speed: 0.46 * S, life: 0.56, delay: 0.14, size: 2.2, col: P.hot, I: 1.5 })
    },
  },

  /* 普攻命中：小型十字火花（12 帧短促） */
  hit: {
    colors: ['#FFE9A8', '#FF8A3D'], frames: 12, fps: 40, bloom: 0.9, exposure: 1.3, energy: 0.82,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const flash = Math.pow(1 - seg(t, 0, 0.3), 2)
      L.splat(cx, cy, 0.26 * S, P.core, flash * 2.0)
      const star = 1 - seg(t, 0, 0.6)
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4 + 0.35, len = (i % 2 ? 0.3 : 0.46) * S * star
        L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.05 * S * star, 0.004 * S, i % 2 ? P.hot : P.core, 2.0 * star)
      }
      const p = easeOut(seg(t, 0.04, 0.8))
      if (p > 0 && p < 1) L.ring(cx, cy, (0.06 + p * 0.36) * S, (0.05 - p * 0.04) * S, P.hot, (1 - p) * 1.8)
      const r = mulberry32(12)
      for (let i = 0; i < 18; i++) {
        const a = r() * TAU, v = (0.24 + 0.26 * r()) * S, lf = 0.3 + 0.3 * r(), len = (0.05 + 0.08 * r()) * S
        const lt = t / lf
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 3)
        const x = cx + Math.cos(a) * v * e, y = cy + Math.sin(a) * v * e
        L.line(x, y, x - Math.cos(a) * len * (1 - lt), y - Math.sin(a) * len * (1 - lt), 0.015 * S, 0.002 * S, P.hot, 1.8 * (1 - lt))
      }
    },
  },

  /* 暴击：金色爆裂（重击强化版） */
  crit: {
    colors: ['#FFD700', '#FF3D71'], frames: 20, fps: 40, bloom: 1.0, exposure: 1.4, energy: 0.78,
    draw(L, t, S, P) {
      const cx = S / 2, cy = S / 2
      const flash = Math.pow(1 - seg(t, 0, 0.2), 2)
      L.splat(cx, cy, 0.36 * S, P.core, flash * 2.6)
      L.splat(cx, cy, 0.2 * S, P.hot, flash * 1.8)
      const star = 1 - seg(t, 0, 0.42)
      if (star > 0) {
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4, len = (i % 2 ? 0.3 : 0.54) * S * star
          L.line(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 0.07 * S * star, 0.004 * S, i % 2 ? P.mid : P.core, 2.0 * star)
        }
      }
      for (let i = 0; i < 4; i++) {
        const d = 0.02 + i * 0.07
        const p = easeOut(seg(t, d, d + 0.6))
        if (p <= 0 || p >= 1) continue
        L.ring(cx, cy, (0.08 + p * 0.44) * S, (0.08 - p * 0.06) * S, i % 2 ? P.hot : P.core, Math.pow(1 - p, 1.2) * 2.4)
      }
      const r = mulberry32(23)
      for (let i = 0; i < 48; i++) {
        const a = r() * TAU, v = (0.3 + 0.32 * r()) * S, d0 = r() * 0.12, lf = 0.32 + 0.32 * r(), len = (0.07 + 0.12 * r()) * S
        const lt = (t - d0) / lf
        if (lt <= 0 || lt >= 1) continue
        const e = 1 - Math.pow(1 - lt, 3)
        const x = cx + Math.cos(a) * v * e, y = cy + Math.sin(a) * v * e
        L.line(x, y, x - Math.cos(a) * len * (1 - lt), y - Math.sin(a) * len * (1 - lt), 0.02 * S * (1 - lt * 0.6), 0.002 * S, r() > 0.4 ? P.hot : P.alt, 2.2 * Math.pow(1 - lt, 1.2))
      }
      burst(L, t, { n: 34, seed: 31, cx, cy, speed: 0.44 * S, gravity: 0.22 * S, life: 0.66, delay: 0.14, size: 2.8, col: P.alt, I: 1.7 })
      burst(L, t, { n: 30, seed: 39, cx, cy, speed: 0.2 * S, gravity: -0.1 * S, life: 0.8, delay: 0.3, size: 1.6, col: P.core, I: 1.3 })
    },
  },
}

/* ============================ 渲染与输出 ============================ */
/** 近战特效整体降能量：多张贴图叠加 + 闪白时容易整片冲白 */
const MELEE = new Set(['slash', 'slashHeavy', 'thrust', 'swordMark', 'frostShatter', 'sheath', 'dashWind', 'dashStep', 'dashSurge', 'skyRend', 'groundCrack', 'guardClang', 'heavySlam', 'slashQuick', 'pierceFrost', 'slashBack', 'sweepWide', 'boundlessSword', 'markDouble', 'shieldBreak', 'snowBurst', 'sweepBurst', 'boundlessBurst', 'quakeStomp', 'mountainBreak', 'arcEcho', 'markEcho', 'mirrorBurst', 'lineNight', 'breakLine', 'sheathDraw', 'myriadMark'])
const energyOf = (name, def) => (MELEE.has(name) ? 0.66 : 1) * (def.energy ?? 1)

function renderSheet(name, def, size, cols) {
  const frames = def.frames
  const rows = Math.ceil(frames / cols)
  const sheetW = size * cols, sheetH = size * rows
  const out = new Uint8Array(sheetW * sheetH * 4)
  const L = new Layer(size, size)
  const P = palette(def.colors[0], def.colors[1])
  const energy = energyOf(name, def)
  for (let f = 0; f < frames; f++) {
    const t = f / frames
    L.clear()
    def.draw(L, t, size, P)
    // 首尾包络：保证第一帧与最后一帧接近全透明，循环播放无跳变
    L.scale(Math.min(1, t / 0.02 + 0.25) * (1 - seg(t, 0.9, 1)))
    bloom(L, (def.bloom ?? 0.9) * energy)
    // 逐帧转 RGBA：边缘渐隐必须按单格计算，否则只有整张图集的外圈会收边
    const rgba = toRGBA(L, (def.exposure ?? 1.25) * energy)
    const ox = (f % cols) * size, oy = Math.floor(f / cols) * size
    for (let y = 0; y < size; y++) {
      out.set(rgba.subarray(y * size * 4, (y + 1) * size * 4), ((oy + y) * sheetW + ox) * 4)
    }
  }
  return { png: encodePNG(sheetW, sheetH, out), frames, rows, cols }
}

/** 深色底预览：每个特效抽 6 帧缩略拼接，便于肉眼验收 */
function renderPreview(names, size, thumb = 128) {
  const picks = [0.08, 0.22, 0.38, 0.54, 0.7, 0.86]
  const w = thumb * picks.length, h = thumb * names.length
  const out = new Uint8Array(w * h * 4)
  const k = size / thumb
  const L = new Layer(size, size)
  const rgba = new Uint8Array(size * size * 4)
  names.forEach((name, row) => {
    const def = FX[name]
    const P = palette(def.colors[0], def.colors[1])
    const energy = energyOf(name, def)
    picks.forEach((t, col) => {
      L.clear()
      def.draw(L, t, size, P)
      bloom(L, (def.bloom ?? 0.9) * energy)
      rgba.set(toRGBA(L, (def.exposure ?? 1.25) * energy))
      for (let y = 0; y < thumb; y++) {
        for (let x = 0; x < thumb; x++) {
          let r = 0, g = 0, b = 0, a = 0
          for (let sy = 0; sy < k; sy++) {
            for (let sx = 0; sx < k; sx++) {
              const o = ((y * k + sy) * size + (x * k + sx)) * 4
              r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; a += rgba[o + 3]
            }
          }
          const n = k * k
          r /= n; g /= n; b /= n; a = a / n / 255
          const o = ((row * thumb + y) * w + col * thumb + x) * 4
          out[o] = Math.min(255, Math.round(r * a + 12 * (1 - a)))
          out[o + 1] = Math.min(255, Math.round(g * a + 16 * (1 - a)))
          out[o + 2] = Math.min(255, Math.round(b * a + 32 * (1 - a)))
          out[o + 3] = 255
        }
      }
    })
  })
  return encodePNG(w, h, out)
}

/* ============================ CLI ============================ */
const argv = process.argv.slice(2)
const opt = (k, d) => {
  const i = argv.indexOf(k)
  return i >= 0 ? argv[i + 1] : d
}
const size = Number(opt('--size', 256))
const cols = Number(opt('--cols', 8))
const wantPreview = argv.includes('--preview')
const only = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--size' && argv[i - 1] !== '--cols')
const names = (only.length ? only : Object.keys(FX)).filter(n => FX[n])
if (!names.length) {
  console.error('未匹配到任何特效名，可选：', Object.keys(FX).join(' '))
  process.exit(1)
}

mkdirSync(OUT_DIR, { recursive: true })
let sharp = null
try { sharp = (await import('sharp')).default } catch { /* 无 sharp 时退回 PNG */ }
const useWebp = Boolean(sharp) && !argv.includes('--png')
const ext = useWebp ? 'webp' : 'png'
const manifest = { _meta: { size, cols, format: ext, generator: 'scripts/gen-fx-sprites.mjs' } }
let total = 0
for (const name of names) {
  const t0 = Date.now()
  const { png, frames, rows, cols: c } = renderSheet(name, FX[name], size, cols)
  const buf = useWebp
    ? await sharp(png).webp({ quality: 84, alphaQuality: 92, effort: 5 }).toBuffer()
    : png
  writeFileSync(join(OUT_DIR, `${name}.${ext}`), buf)
  if (useWebp) {
    // 清掉上一版同名 PNG，避免两套格式同时进构建产物
    const stale = join(OUT_DIR, `${name}.png`)
    if (existsSync(stale)) unlinkSync(stale)
  }
  manifest[name] = { src: `/fx/${name}.${ext}`, cols: c, rows, frames, fps: FX[name].fps, size, w: size * c, h: size * rows }
  total += buf.length
  console.log(`${name.padEnd(12)} ${String(frames).padStart(2)}帧 ${c}x${rows} ${(buf.length / 1024).toFixed(0).padStart(4)}KB ${Date.now() - t0}ms`)
}

// 合并已有 manifest（增量生成时不丢其他条目）
const mfPath = join(OUT_DIR, 'fx-manifest.json')
try {
  const old = JSON.parse(readFileSync(mfPath, 'utf8'))
  Object.assign(manifest, { ...old, ...manifest, _meta: manifest._meta })
} catch { /* 首次生成 */ }
writeFileSync(mfPath, JSON.stringify(manifest, null, 2))
console.log(`\n合计 ${names.length} 个特效（${ext}），${(total / 1024 / 1024).toFixed(2)}MB → ${OUT_DIR}`)

if (wantPreview) {
  mkdirSync(PREVIEW_DIR, { recursive: true })
  const p = join(PREVIEW_DIR, 'fx-preview.png')
  writeFileSync(p, renderPreview(names, size))
  console.log('预览图 →', p)
}
