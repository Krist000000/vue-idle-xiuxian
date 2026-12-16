<template>
  <div v-if="frame && points" class="impact-layer" aria-hidden="true"
    :class="[quality, { reduced: frame.reduced }]" :style="{ '--ink': frame.style.color }">
    <svg v-if="decorated && frame.phase === 'windup' && points.from && !frame.melee && !frame.cast" :key="`trail-${frame.key}`" class="impact-trails" :style="{ '--travel': `${frame.prep}ms` }">
      <g v-for="target in points.targets" :key="target.id">
        <path class="travel-wash" :d="trail(points.from, target.point)" />
        <path class="travel-trail" :d="trail(points.from, target.point)" pathLength="100" />
        <g v-if="!frame.melee && frame.heroId && target.id !== frame.beat.attackerId" class="cast-mote">
          <animateMotion :path="trail(points.from, target.point)" :dur="`${frame.prep}ms`" rotate="auto" fill="freeze" />
          <path v-if="frame.beat.skillName==='珠·飞剑'||frame.styleId==='sword'" d="M-18 -2L10 -3L21 0L10 3L-18 2L-28 0Z" fill="#baf9ff" stroke="white"/>
          <path v-else-if="frame.styleId === 'fire'" d="M-24 -6L6 -5L11 0L6 5L-24 6L-18 0Z" fill="#ffbd63" stroke="#f35a22"/>
          <path v-else-if="frame.styleId === 'medicine'" d="M-18 0Q-4 -14 9 0Q-4 14 -18 0M-8 0L-17 -9" fill="#8df5bc"/>
          <path v-else-if="frame.styleId === 'array'" d="M-18 0L-3 -3L0 -11L3 -3L13 0L3 3L0 11L-3 3Z" fill="#eee1ff"/>
          <path v-else d="M-7 -9H7V3L0 10L-7 3Z" fill="#ffd387"/>
        </g>
      </g>
    </svg>
    <template v-if="decorated && frame.phase === 'impact' && !frame.meleeFx && !frame.cast">
      <strong v-if="frame.beat.blocked||frame.beat.isStun||/反击|防反/.test(frame.beat.skillName)" style="position:absolute;top:45%;right:7%;color:#ffdc89;text-shadow:0 2px 5px black;font:24px Wendao,serif">{{frame.beat.blocked?'格挡 −'+frame.beat.blocked:frame.beat.isStun?'眩晕':frame.beat.skillName}}</strong>
      <div v-for="target in points.targets" :key="`impact-${frame.key}-${target.id}`"
         class="impact-glyph" :class="[frame.styleId, frame.beat.kind, { critical: frame.beat.isCrit && !frame.beat.isDodged, heavy: frame.beat.emphasis === 'heavy' && !frame.beat.isDodged, avoided: frame.beat.isDodged, combo: frame.beat.isCombo && !frame.beat.isDodged, finishing: frame.beat.defenderHP === 0 && frame.beat.defenderId === 'enemy' }]"
        :style="position(target.point)">
        <span class="glyph-ring"></span><span class="glyph-stroke"></span>
        <span v-if="atLeast(quality, 'high') && !frame.beat.isDodged" class="glyph-sparks"></span>
      </div>
    </template>
    <div v-for="mark in floating" :key="mark.key" class="impact-number" :class="[mark.tone, { finisher: mark.finisher }]"
      :style="{ ...position(mark.point), '--offset': `${mark.stack * 24}px` }">
      <small v-if="mark.lead">{{ mark.lead }}</small>{{ mark.value }}
    </div>
    <div v-if="combo > 1 && !frame.beat.chainIndex" :key="`combo-${frame.key}-${combo}`" class="combo-badge" :style="comboStyle">
      <b>{{ combo }}</b><small>连击</small>
    </div>
  </div>
</template>

<script setup>
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue'
import { atLeast } from '../effects/quality.js'

const props = defineProps({ frame: Object, field: Object, view: String, quality: String })
const points = shallowRef(null)
const decorated = computed(() => atLeast(props.quality, 'medium') && !props.frame?.reduced)
const position = point => ({ left: `${point.x}px`, top: `${point.y}px` })
function trail(from, to) {
  const style = props.frame.styleId
  const start = `M ${from.x} ${from.y}`, end = `${to.x} ${to.y}`
  if (style === 'sword' || style === 'guard') return `${start} L ${end}`
  if (style === 'array') return `${start} L ${from.x*.65+to.x*.35-17} ${from.y*.6+to.y*.4} L ${from.x*.4+to.x*.6+15} ${from.y*.4+to.y*.6} L ${end}`
  const lift = style === 'fire' ? 48 : 22
  return `${start} Q ${(from.x+to.x)/2+lift} ${Math.max(0, Math.min(from.y,to.y)-lift)} ${end}`
}

function measure() {
  const { field, frame } = props
  if (!field || !frame) { points.value = null; return }
  const bounds = field.getBoundingClientRect()
  const scale = bounds.width / field.offsetWidth || 1
  const actors = new Map()
  for (const unit of field.querySelectorAll('[data-battle-actor]')) {
    const anchor = unit.querySelector('.unit-art, .medallion') || unit
    const rect = anchor.getBoundingClientRect()
    const x = rect.left - bounds.left + rect.width / 2
    const y = rect.top - bounds.top + rect.height * .45
    actors.set(unit.dataset.battleActor, { x:x/scale, y:y/scale })
  }
  const locate = id => actors.get(String(id)) || actors.get(`member-${id}`)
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
  points.value = { from, targets, marks }
}

watch(() => [props.frame, props.view], measure, { flush: 'post', immediate: true })

// 飘字独立收尾，下一式起手时仍可读到上一击。
const floating = shallowRef([])
const clearMarks = new Set()
function resetMarks() {
  clearMarks.forEach(clearTimeout)
  clearMarks.clear()
  floating.value = []
}
onUnmounted(resetMarks)
watch(() => props.frame, frame => {
  if (!frame || (frame.phase === 'windup' && !frame.beat.chainIndex)) return resetMarks()
  if (frame.phase !== 'impact' || !points.value) return
  const marks = points.value.marks.map(m => ({ ...m, key: `${frame.key}-${m.index}`, finisher: frame.beat.chainIndex === 5 }))
  const chain = frame.beat.chainIndex && decorated.value
  floating.value = chain ? [...floating.value, ...marks].slice(-6) : marks
  const timer = setTimeout(() => {
    floating.value = floating.value.filter(m => !marks.includes(m))
    clearMarks.delete(timer)
  }, chain ? 490 : Math.max(330, frame.step))
  clearMarks.add(timer)
}, { flush: 'post' })

// 连击角标：连续 combo beat 累加，1.8s 无新连击归零
const combo = ref(0)
let comboTimer
watch(() => [props.frame?.key, props.frame?.phase], () => {
  const beat = props.frame?.beat
  if (props.frame?.phase !== 'impact' || !beat?.isCombo || beat.isDodged) return
  combo.value += 1
  clearTimeout(comboTimer)
  comboTimer = setTimeout(() => { combo.value = 0 }, 1800)
})
const comboStyle = computed(() => {
  const from = points.value?.from
  if (!from) return { right: '7%', top: '15%' }
  return { left: `${from.x}px`, top: `${Math.max(30, from.y - 82)}px` }
})
onUnmounted(() => { clearTimeout(comboTimer); observer?.disconnect() })
let observer
watch(() => props.field, field => {
  observer?.disconnect()
  measure()
  if (field && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(measure)
    observer.observe(field)
  }
}, { flush: 'post', immediate: true })
</script>

<style scoped>
.impact-layer { position: absolute; inset: 0; z-index: 16; pointer-events: none; overflow: hidden; }
.impact-trails { width: 100%; height: 100%; overflow: visible; }
.impact-trails .cast-mote { filter: drop-shadow(0 0 5px var(--ink)); }
.impact-trails .travel-wash,.impact-trails .travel-trail { animation-duration: var(--travel); }
/* 墨迹拖尾：底层淡墨晕染 + 表层飞白笔触，笔锋由细到粗并沿路径流动 */
.travel-wash { fill: none; stroke: var(--ink); stroke-linecap: round; stroke-width: 12; opacity: 0; filter: blur(3px); animation: ink-wash calc(340ms * var(--motion-duration-scale, 1)) ease-out both; }
.travel-trail { fill: none; stroke: var(--ink); stroke-linecap: round; stroke-width: 4; stroke-dasharray: 22 3 12 2.5 30 4; opacity: 0; filter: drop-shadow(0 0 5px color-mix(in srgb, var(--ink) 60%, transparent)); animation: ink-trail calc(340ms * var(--motion-duration-scale, 1)) cubic-bezier(.2, .7, .2, 1) both; }
@keyframes ink-trail { 0% { opacity: 0; stroke-dashoffset: 30; stroke-width: 1.5; } 25% { opacity: .92; } 100% { opacity: 0; stroke-dashoffset: -50; stroke-width: 5.5; } }
@keyframes ink-wash { 0% { opacity: 0; } 30% { opacity: .22; } 100% { opacity: 0; } }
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
.impact-number { animation-duration: 480ms; }
.impact-number.finisher { font-size: clamp(23px,5vw,41px); color: #ffe199; text-shadow: 0 2px 5px #160a06, 0 0 12px #ff9139; }
.impact-number.crit { color: #ffcc78; font-size: clamp(21px, 4.2vw, 38px); -webkit-text-stroke: 1px #7a3b12; text-shadow: 0 2px 3px #080c12, 0 0 12px #ff9d3c80, 0 0 2px #080c12; animation-name: number-pop; }
.impact-number.combo { color: #ffe9b0; text-shadow: 0 2px 3px #080c12, 0 0 9px #ffb34766, 1px 1px #080c12; }
.impact-number.crit small, .impact-number.combo small { padding: 1px 5px; border-radius: 3px; background: #7a3b12b0; color: #ffe9c2; }
.impact-number.dot { font-size: .84em; opacity: .92; }
.impact-number.heal { color: #9ef0b9; }
.impact-number.spirit { color:#66e4ff; font-size:clamp(15px,3.2vw,22px); }
.impact-number.shield { color: #a9d9ff; }
.impact-number.dot { color: #ffab7e; }
.impact-number.dodge { color: #cbd7e8; font-style: italic; }
.combo-badge { position: absolute; translate: -50% -50%; display: flex; align-items: baseline; gap: 3px; color: #ffe9b0; font: 900 clamp(17px, 3.4vw, 32px)/1 system-ui, sans-serif; white-space: nowrap; text-shadow: 0 2px 4px #080c12, 0 0 12px #ff9d3c90; animation: combo-pop calc(260ms * var(--motion-duration-scale, 1)) cubic-bezier(.2, 1.6, .4, 1) both; }
.combo-badge b { font-size: 1.35em; color: #ffb347; -webkit-text-stroke: 1px #6b2f0e; }
.combo-badge small { font-size: .5em; letter-spacing: .14em; }
@keyframes combo-pop { 0% { transform: scale(1.7); opacity: 0; } 60% { opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
@keyframes number-pop { 0% { transform: translateY(2px) scale(1.5); } 42% { transform: translateY(-4px) scale(.96); } 100% { transform: translateY(-10px) scale(1); } }
.low .impact-number, .reduced .impact-number, .low .combo-badge, .reduced .combo-badge { animation: none; }
@keyframes seal-burst { 0% { opacity: .9; transform: scale(.45); } 35% { opacity: .85; } 100% { opacity: .12; transform: scale(1.18); } }
@keyframes number-rise { from { transform: translateY(3px) scale(1.28); } 32% { transform: translateY(-8px); } 76% {opacity:1} to { transform: translateY(-34px); opacity:0 } }
@media (prefers-reduced-motion: reduce) { .impact-trails, .impact-glyph { display: none; } .impact-number { animation: none; } }
</style>
