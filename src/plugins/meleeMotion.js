const meleeSkills = {
  'shen-zhaoxue': new Set(['点寒', '回锋', '截锋', '穿霜', '折雪', '横霜', '天隙斩']),
  'pei-zhenyue': new Set(['叩关', '回岩', '镇崖', '断岭'])
}

export function isMeleeBeat(beat, heroId) {
  return beat.kind === 'hit' && Boolean(meleeSkills[heroId]?.has(beat.skillName))
}

export function meleeStop(origin, target, actorHeight, targetWidth) {
  // Stop at the near edge of the enemy, in the same ground lane.
  const gap = Math.max(28, Math.min(75, targetWidth * .23 + actorHeight * .14))
  const side = origin.x <= target.x ? -1 : 1
  const distance = Math.max(0, Math.abs(target.x - origin.x) - gap)
  return { x: origin.x - side * distance, y: target.y + 4 }
}

export function measureMeleeStop(arena, beat) {
  const units = [...arena.querySelectorAll('.td-unit[data-battle-actor]')]
  const attacker = units.find(unit => unit.dataset.battleActor === String(beat.attackerId))
  const defender = units.find(unit => unit.dataset.battleActor === String(beat.defenderId))
  if (!attacker || !defender) return null
  const origin = attacker.getBoundingClientRect()
  const destination = meleeStop(origin, defender.getBoundingClientRect(),
    attacker.querySelector('.unit-art').offsetHeight, defender.querySelector('.unit-art').offsetWidth)
  return { attacker, dx: destination.x - origin.x, dy: destination.y - origin.y }
}

export function meleeKeyframes(dx, dy, featured) {
  const position = (x, y) => `translate3d(${x}px, ${y}px, 0)`
  const approach = featured ? .29 : .36
  const retreat = featured ? .72 : .60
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
