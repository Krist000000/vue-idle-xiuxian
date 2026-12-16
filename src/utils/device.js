export function isTouchDevice(view = globalThis) {
  return Boolean(view?.matchMedia?.('(pointer: coarse)').matches ||
    view?.navigator?.maxTouchPoints > 0)
}

export function isMobilePerformanceDevice(view = globalThis) {
  if (!view) return false
  const width = Math.max(view.innerWidth || 0, view.screen?.width || 0, view.screen?.height || 0)
  const memory = view.navigator?.deviceMemory || Infinity
  const cores = view.navigator?.hardwareConcurrency || Infinity
  return isTouchDevice(view) || width <= 900 || memory <= 4 || cores <= 4
}

export function defaultFxQuality(view = globalThis) {
  return isMobilePerformanceDevice(view) ? 'medium' : 'high'
}
