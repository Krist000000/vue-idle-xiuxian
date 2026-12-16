import { defaultFxQuality } from '../utils/device.js'

/**
 * 画质档位等级序工具（零依赖，供战斗呈现层与特效调用处使用）
 *
 * ultra（极致） > high（高） > medium（中） > low（低）
 *
 * 背景：原先各处散落 `quality === 'high'` / `quality !== 'low'` 这类判断，
 * 新增"极致"档后容易漏改。统一改用本模块的等级序判断：
 *   atLeast(q, 'high')   → 高档及以上（含极致）
 *   atLeast(q, 'medium') → 中档及以上
 *   atLeast(q, 'ultra')  → 仅极致
 */

/** 档位从低到高 */
export const FX_LEVELS = ['low', 'medium', 'high', 'ultra']

const FX_RANK = { low: 0, medium: 1, high: 2, ultra: 3 }

/** 档位数值序；未知值按 high 处理（与历史默认一致） */
export function fxRank(quality) {
  return FX_RANK[quality] ?? FX_RANK.high
}

/** 当前档位是否不低于 min 档 */
export function atLeast(quality, min) {
  return fxRank(quality) >= fxRank(min)
}

/** 是否为合法档位名 */
export function isFxQuality(value) {
  return Object.prototype.hasOwnProperty.call(FX_RANK, value)
}

/**
 * 规整档位值：合法则原样返回，否则按设备给默认（移动端中档，桌面高档）
 * 极致档不做自动默认，需用户在设置中手动开启，避免低端设备自动卡顿
 */
export function normalizeFxQuality(value) {
  if (isFxQuality(value)) return value
  return typeof window !== 'undefined' ? defaultFxQuality(window) : 'high'
}

/** 同步到 <html> 的 class 名（CSS 用 html.fx-low / fx-medium / fx-high / fx-ultra 控制降级） */
export function fxQualityClass(quality) {
  return 'fx-' + normalizeFxQuality(quality)
}
