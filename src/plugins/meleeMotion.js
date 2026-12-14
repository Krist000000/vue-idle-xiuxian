import { MELEE_CHOREO } from './meleeChoreo.js'

export function isMeleeBeat(beat, heroId) {
  const moves = MELEE_CHOREO[heroId]
  return beat.kind === 'hit' && !!moves && (!beat.skillName || Object.hasOwn(moves, beat.skillName))
}

export function meleeStop(origin, target, actorHeight, targetWidth) {
  // Stop at the near edge of the enemy, in the same ground lane.
  const gap = Math.max(28, Math.min(75, targetWidth * .23 + actorHeight * .14))
  const side = origin.x <= target.x ? -1 : 1
  if (origin.y - target.y > actorHeight && Math.abs(origin.x - target.x) < gap) return { x: target.x + side * gap, y: target.y + 12 }
  const distance = Math.max(0, Math.abs(target.x - origin.x) - gap)
  return { x: origin.x - side * distance, y: target.y + 4 }
}

export function measureMeleeStop(arena, beat) {
  const units = [...arena.querySelectorAll('.td-unit[data-battle-actor]')]
  const attacker = units.find(unit => unit.dataset.battleActor === String(beat.attackerId))
  const defender = units.find(unit => unit.dataset.battleActor === String(beat.defenderId))
  if (!attacker || !defender) return null
  // Measure in arena CSS pixels, even while the camera tracks at 1.62×.
  const scale = arena.getBoundingClientRect().width / arena.offsetWidth || 1
  const local = node => { const r = node.getBoundingClientRect(); return {x:r.x/scale,y:r.y/scale} }
  const origin = local(attacker)
  const destination = meleeStop(origin, local(defender),
    attacker.querySelector('.unit-art').offsetHeight, defender.querySelector('.unit-art').offsetWidth)
  return { attacker, dx: destination.x - origin.x, dy: destination.y - origin.y }
}

export function meleeKeyframes(dx, dy, featured) {
  const position = (x, y) => `translate3d(${x}px, ${y}px, 0)`
  const approach = featured ? .29 : .36
  // 回锋大演出：连斩（.55–.92）期间钉在目标身前，三遍挥斩完成后才快速归位
  const retreat = featured ? .92 : .60
  const shallowTurn = Math.min(10, Math.abs(dx) * .045)
  const direction = Math.sign(dx)
  return [
    { transform: position(0, 0), offset: 0, easing: 'cubic-bezier(.42,0,.7,.76)' },
    { transform: position(dx * .58, dy * .58 + shallowTurn), offset: approach * .51, easing: 'cubic-bezier(.26,.46,.36,1)' },
    { transform: position(dx, dy), offset: approach, easing: 'cubic-bezier(.4,0,.4,1)' },
    { transform: position(dx + (featured ? 0 : direction * 4), dy), offset: .47, easing: 'ease-out' },
    { transform: position(dx, dy), offset: retreat, easing: 'cubic-bezier(.52,0,.72,.47)' },
    { transform: position(dx * .46, dy * .46 + shallowTurn * .7), offset: retreat + (1 - retreat) * .52, easing: 'cubic-bezier(.14,.42,.28,1)' },
    { transform: position(0, 0), offset: 1 }
  ]
}

/**
 * 连招驻留：从上一段停留点 (fromX, fromY) 前压到 (dx, dy) 后原地守住，不回位。
 * 已在身前（位移差很小）时改为一次短促前刺再守住，避免连招段重复做整段冲锋。
 */
export function meleeKeyframesHold(fromX, fromY, dx, dy, featured) {
  const position = (x, y) => `translate3d(${x}px, ${y}px, 0)`
  const approach = featured ? .29 : .36
  const shallowTurn = Math.min(10, Math.abs(dx) * .045)
  const near = Math.abs(dx - fromX) + Math.abs(dy - fromY)
  if (near < 3) {
    const jab = Math.max(5, Math.min(12, Math.abs(dx) * .06)) * (Math.sign(dx) || 1)
    return [
      { transform: position(fromX, fromY), offset: 0, easing: 'ease-out' },
      { transform: position(dx - jab * .55, dy - 3), offset: .23, easing: 'ease-in' },
      { transform: position(dx + jab, dy), offset: .47, easing: 'ease-out' },
      { transform: position(dx, dy), offset: .8, easing: 'ease-out' },
      { transform: position(dx, dy), offset: 1 }
    ]
  }
  return [
    { transform: position(fromX, fromY), offset: 0, easing: 'cubic-bezier(.42,0,.7,.76)' },
    { transform: position(fromX + (dx - fromX) * .6, fromY + (dy - fromY) * .6 + shallowTurn), offset: approach * .51, easing: 'cubic-bezier(.26,.46,.36,1)' },
    { transform: position(dx, dy), offset: approach, easing: 'cubic-bezier(.4,0,.4,1)' },
    { transform: position(dx, dy), offset: 1 }
  ]
}

/** 连招收势：从驻留点退回站位 */
export function meleeKeyframesRetreat(fromX, fromY) {
  const position = (x, y) => `translate3d(${x}px, ${y}px, 0)`
  return [
    { transform: position(fromX, fromY), offset: 0, easing: 'cubic-bezier(.42,0,.3,1)' },
    { transform: position(fromX * .38, fromY * .38), offset: .62, easing: 'cubic-bezier(.2,.6,.3,1)' },
    { transform: position(0, 0), offset: 1 }
  ]
}
