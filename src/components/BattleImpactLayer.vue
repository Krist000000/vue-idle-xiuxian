<template>
  <div v-if="frame && points" class="impact-layer" aria-hidden="true"
    :class="[quality, { reduced: frame.reduced }]" :style="{ '--ink': frame.style.color }">
    <svg v-if="decorated && frame.phase === 'windup' && points.from && !frame.move" :key="`trail-${frame.key}`" class="impact-trails">
      <path v-for="target in points.targets" :key="target.id" :d="trail(points.from, target.point)" class="travel-trail" />
    </svg>
    <svg v-if="swordActive" ref="swordSvg" class="impact-trails sword-slash" opacity="0">
      <path class="sword-ribbon" :d="swordShape.ribbon" />
      <path class="sword-edge" :d="swordShape.edge" pathLength="1" stroke-dasharray="1 1" />
    </svg>
    <template v-if="decorated && frame.phase === 'impact' && (!frame.sword || frame.beat.isDodged)">
      <div v-for="target in points.targets" :key="`impact-${frame.key}-${target.id}`"
         class="impact-glyph" :class="[frame.styleId, frame.beat.kind, { critical: frame.beat.isCrit && !frame.beat.isDodged, heavy: frame.beat.emphasis === 'heavy' && !frame.beat.isDodged, avoided: frame.beat.isDodged, combo: frame.beat.isCombo && !frame.beat.isDodged, finishing: frame.beat.defenderHP === 0 && frame.beat.defenderId === 'enemy' }]"
        :style="position(target.point)">
        <span class="glyph-ring"></span><span class="glyph-stroke"></span>
        <span v-if="quality === 'high' && !frame.beat.isDodged" class="glyph-sparks"></span>
      </div>
    </template>
    <div v-for="mark in points.marks" :key="`${frame.key}-${mark.index}`" class="impact-number" :class="mark.tone"
      :style="{ ...position(mark.point), '--offset': `${mark.stack * 24}px` }">
      <small v-if="mark.lead">{{ mark.lead }}</small>{{ mark.value }}
    </div>
  </div>
</template>

<script setup>
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue'
import { isSwordMotionArt, sampleSwordSlash, swordProgress } from '../plugins/swordMotion.js'
import { measureMeleeStop } from '../plugins/meleeMotion.js'

const props = defineProps({ frame: Object, field: Object, view: String, quality: String })
const points = shallowRef(null)
const decorated = computed(() => props.quality !== 'low' && !props.frame?.reduced)
const position = point => ({ left: `${point.x}px`, top: `${point.y}px` })
const trail = (from, to) => `M ${from.x} ${from.y} Q ${(from.x + to.x) / 2} ${Math.min(from.y, to.y) - 32} ${to.x} ${to.y}`
const swordSvg = ref(null)
const swordShape = computed(() => {
  const start = points.value?.from?.release
  const end = points.value?.targets[0]?.point
  if (!start || !end) return null
  const width = Math.hypot(end.x - start.x, end.y - start.y)
  const bow = Math.min(29, Math.max(13, width * .20))
  const midX = (start.x + end.x) / 2
  const midY = (start.y + end.y) / 2
  const edge = `M ${start.x} ${start.y} Q ${midX} ${midY - bow} ${end.x} ${end.y}`
  return { edge, ribbon: `${edge} Q ${midX} ${midY + bow * .12} ${start.x} ${start.y} Z` }
})
const swordActive = computed(() => decorated.value && props.frame?.sword && props.frame.phase !== 'rest' && swordShape.value)

function renderSword(svg, time) {
  const { reveal, opacity, body } = sampleSwordSlash(swordProgress(props.frame.sword, time))
  const [ribbon, edge] = svg.children
  svg.setAttribute('opacity', opacity)
  ribbon.setAttribute('opacity', body * .66)
  edge.setAttribute('stroke-dashoffset', 1 - reveal)
}

watch(swordSvg, (svg, _, cleanup) => {
  if (!svg) return
  let animation
  function draw(time) {
    if (!swordActive.value) return
    renderSword(svg, time)
    animation = requestAnimationFrame(draw)
  }
  draw(performance.now())
  cleanup(() => cancelAnimationFrame(animation))
}, { flush: 'post' })

function measure() {
  const { field, frame } = props
  if (!field || !frame) { points.value = null; return }
  const bounds = field.getBoundingClientRect()
  const actors = new Map()
  for (const unit of field.querySelectorAll('[data-battle-actor]')) {
    const anchor = unit.querySelector('.unit-art, .medallion') || unit
    const rect = anchor.getBoundingClientRect()
    const x = rect.left - bounds.left + rect.width / 2
    const y = rect.top - bounds.top + rect.height * .45
    const standingArt = anchor.querySelector('.ally-cutout')?.getAttribute('src')
    const artSize = isSwordMotionArt(standingArt) ? Math.min(rect.width, rect.height) : 0
    const release = artSize ? { x: x + .17 * artSize, y: rect.bottom - bounds.top - .73 * artSize }
      : { x: x + Math.min(12, rect.width * .15), y }
    actors.set(unit.dataset.battleActor, { x, y, release })
  }
  const locate = id => actors.get(String(id))
  const stacks = new Map()
  const marks = frame.marks.flatMap((mark, index) => {
    const point = locate(mark.id)
    if (!point) return []
    const stack = stacks.get(mark.id) || 0
    stacks.set(mark.id, stack + 1)
    return [{ ...mark, point: { x: point.x, y: Math.max(21 + stack * 24, point.y - 28) }, stack, index }]
  })
  const targets = [...new Set(frame.beat.events.map(event => event.defenderId))]
    .map(id => ({ id, point: locate(id) })).filter(target => target.point)
  const from = locate(frame.beat.attackerId)
  const arena = frame.melee && field.querySelector('.td-arena')
  const approach = arena && measureMeleeStop(arena, frame.beat)
  if (from && approach) {
    const origin = approach.attacker.getBoundingClientRect()
    const art = approach.attacker.querySelector('.unit-art')
    const size = Math.min(art.offsetWidth, art.offsetHeight)
    from.release = { x: origin.x - bounds.left + approach.dx + .12 * size,
      y: origin.y - bounds.top + approach.dy - .61 * size }
  }
  points.value = { from, targets, marks }
}

watch(() => [props.frame, props.view], measure, { flush: 'post', immediate: true })
let observer
watch(() => props.field, field => {
  observer?.disconnect()
  measure()
  if (field && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(measure)
    observer.observe(field)
  }
}, { flush: 'post', immediate: true })
onUnmounted(() => observer?.disconnect())
</script>

<style scoped>
.impact-layer { position: absolute; inset: 0; z-index: 16; pointer-events: none; overflow: hidden; }
.impact-trails { width: 100%; height: 100%; overflow: visible; }
.travel-trail { fill: none; stroke: var(--ink); stroke-linecap: round; stroke-width: 2; stroke-dasharray: 9 6; opacity: .6; }
.sword-ribbon { fill: var(--ink); }
.sword-edge { fill: none; stroke: #e0f8ff; stroke-width: 2.6; }
.impact-glyph { position: absolute; width: clamp(36px, 12%, 112px); aspect-ratio: 1; translate: -50% -50%; animation: seal-burst calc(310ms * var(--motion-duration-scale, 1)) ease-out both; color: var(--ink); }
.glyph-ring, .glyph-stroke, .glyph-sparks { position: absolute; inset: 0; display: block; }
.glyph-ring { border-radius: 50%; border: 1px solid currentColor; box-shadow: 0 0 15px color-mix(in srgb, currentColor 35%, transparent); }
.glyph-stroke { inset: 45% -12%; background: linear-gradient(90deg, transparent, currentColor 30%, #f8f2df 64%, transparent); clip-path: polygon(0 100%, 72% 0, 100% 15%, 35% 94%); rotate: -29deg; }
.fire .glyph-ring { border-radius: 27% 50%; rotate: 45deg; }
.fire .glyph-stroke, .enemy .glyph-stroke { inset: 15%; rotate: 0deg; clip-path: polygon(48% 0, 61% 38%, 91% 21%, 77% 68%, 98% 86%, 54% 82%, 24% 98%, 31% 66%, 4% 51%, 40% 39%); background: radial-gradient(circle, #ffe7b4, currentColor 45%, transparent 75%); }
.medicine .glyph-stroke, .heal .glyph-stroke { inset: 22%; rotate: 0deg; clip-path: polygon(44% 0, 56% 0, 56% 44%, 100% 44%, 100% 56%, 56% 56%, 56% 100%, 44% 100%, 44% 56%, 0 56%, 0 44%, 44% 44%); background: currentColor; }
.array .glyph-stroke, .guard .glyph-stroke, .shield .glyph-stroke { inset: 9%; rotate: 45deg; background: transparent; border: 2px solid currentColor; clip-path: none; }
.array .glyph-ring { border-style: dashed; }
.guard .glyph-ring { border-radius: 22%; }
.dot .glyph-stroke, .avoided .glyph-stroke { opacity: 0; }
.avoided .glyph-ring { border-style: dashed; }
.critical { width: clamp(48px, 16%, 145px); }
.critical .glyph-ring { border-width: 2px; }
.heavy { width: clamp(65px, 25%, 192px); }
.heavy .glyph-ring { border: 3px double #ffbe87; box-shadow: 0 0 22px #e8755aa0; }
.finishing .glyph-ring { border: 3px double #ffdb9a; }
.combo .glyph-ring::after { content: ''; position: absolute; inset: 10%; border: 1px dashed currentColor; border-radius: inherit; }
.shield .glyph-ring { background: radial-gradient(transparent 42%, #a8d2ff60); border-color: #c2e4ff; }
.heal .glyph-ring { border-style: double; border-width: 3px; }
.high .fire .glyph-sparks { rotate: 25deg; }
.high .array .glyph-sparks { opacity: .9; }
.glyph-sparks { inset: -20%; background: conic-gradient(from 20deg, transparent 0 11%, currentColor 12%, transparent 13% 37%, currentColor 38%, transparent 39% 66%, currentColor 67%, transparent 68% 89%, currentColor 90%, transparent 91%); mask-image: radial-gradient(circle, transparent 49%, #000 51%, transparent 65%); opacity: .65; }
.impact-number { position: absolute; translate: -50% calc(-50% - var(--offset)); display: flex; align-items: baseline; gap: 4px; color: #fff3db; white-space: nowrap; font: 800 clamp(15px, 3.4vw, 29px)/1.05 system-ui, sans-serif; font-variant-numeric: tabular-nums; text-shadow: 0 2px 3px #080c12, 0 0 8px #080c12, 1px 1px #080c12, -1px -1px #080c12; animation: number-rise 320ms ease-out both; }
.impact-number small { font-size: .53em; letter-spacing: .06em; }
.impact-number { animation-duration: calc(320ms * var(--motion-duration-scale, 1)); }
.impact-number.crit { color: #ffcc78; font-size: clamp(21px, 4.2vw, 38px); }
.impact-number.heal { color: #9ef0b9; }
.impact-number.shield { color: #a9d9ff; }
.impact-number.dot { color: #ffab7e; }
.impact-number.dodge { color: #cbd7e8; }
.low .impact-number, .reduced .impact-number { animation: none; }
@keyframes seal-burst { 0% { opacity: .9; transform: scale(.45); } 35% { opacity: .85; } 100% { opacity: .12; transform: scale(1.18); } }
@keyframes number-rise { from { transform: translateY(3px) scale(.93); } to { transform: translateY(-8px); } }
@media (prefers-reduced-motion: reduce) { .impact-trails, .impact-glyph { display: none; } .impact-number { animation: none; } }
</style>
