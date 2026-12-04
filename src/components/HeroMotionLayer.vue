<template>
  <canvas ref="canvas" class="hero-motion-layer" :class="{ 'is-ready': ready }" aria-hidden="true" />
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { drawHeroIdle, drawHeroSprite } from '../plugins/heroMotion.js'
import { swordFrameAt, swordProgress } from '../plugins/swordMotion.js'

const props = defineProps({
  idleProfile: Object,
  actionSrc: String,
  action: Object,
  paused: Boolean,
  bottom: Boolean,
  phaseOffset: { type: Number, default: 0 }
})
const emit = defineEmits(['ready'])
const canvas = ref(null)
const ready = ref(false)
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const idleFrameMs = 1000 / 30
let context, resize, intersection, animation, lastImage, lastIndex
let visible = false
let idleAtlas, actionAtlas
let idleElapsed = 0
let lastTime = null

function setReady(value) {
  if (ready.value === value) return
  ready.value = value
  emit('ready', value)
}

function canDraw() {
  return context && visible && !document.hidden && !props.paused && !reduced.matches &&
    (props.action ? actionAtlas : idleAtlas)
}

function draw(time) {
  animation = undefined
  if (!canDraw()) return
  if (lastTime !== null && !props.action) idleElapsed += Math.min(100, time - lastTime)
  lastTime = time
  const atlas = props.action ? actionAtlas : idleAtlas
  const profile = props.idleProfile
  const sheet = !props.action && profile?.mode === 'sheet'
  const index = props.action ? swordFrameAt(swordProgress(props.action, time))
    : sheet ? Math.floor((idleElapsed + props.phaseOffset * 1000) / 180) % (profile.frames || 24)
    : Math.floor((idleElapsed + props.phaseOffset * 1000) / idleFrameMs)
  if (atlas !== lastImage || index !== lastIndex) {
    const seconds = (idleElapsed + props.phaseOffset * 1000) / 1000
    const pose = sheet ? {
      rotate: 0.024 * Math.sin(seconds * 2 * Math.PI / 5.4),
      shear: 0.009 * Math.sin(seconds * 2 * Math.PI / 6.8 + 1.1),
      scale: 1 + 0.008 * Math.sin(seconds * 2 * Math.PI / 4.2)
    } : null
    if (props.action) drawHeroSprite(context, atlas, index, 6, 3, props.bottom)
    else if (sheet) drawHeroSprite(context, atlas, index, profile.columns || 6, profile.rows || 4, props.bottom, pose)
    else drawHeroIdle(context, atlas, profile.layers, idleElapsed / 1000, props.bottom)
    lastImage = atlas
    lastIndex = index
    setReady(true)
  }
  animation = requestAnimationFrame(draw)
}

function reconcile() {
  if (canDraw()) {
    if (animation === undefined) animation = requestAnimationFrame(draw)
  } else {
    cancelAnimationFrame(animation)
    animation = undefined
    lastTime = null
    lastImage = null
    setReady(false)
  }
}

function measure() {
  const node = canvas.value
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  const { width, height } = node.getBoundingClientRect()
  const pixelWidth = Math.max(1, Math.round(width * dpr))
  const pixelHeight = Math.max(1, Math.round(height * dpr))
  if (node.width === pixelWidth && node.height === pixelHeight) return
  node.width = pixelWidth
  node.height = pixelHeight
  lastImage = null
  reconcile()
}

watch(() => [props.idleProfile?.src, props.actionSrc], ([idleSrc, actionSrc], _, cleanup) => {
  let valid = true
  idleAtlas = actionAtlas = undefined
  for (const [src, isAction] of [[idleSrc, false], [actionSrc, true]]) {
    if (!src) continue
    const image = new Image()
    image.onload = () => {
      if (!valid) return
      if (isAction) actionAtlas = image
      else idleAtlas = image
      reconcile()
    }
    image.src = src
  }
  reconcile()
  cleanup(() => { valid = false })
}, { immediate: true })

watch(() => [props.paused, props.action], (_, [wasPaused, lastAction]) => {
  if (wasPaused || lastAction !== props.action) lastTime = null
  reconcile()
})
onMounted(() => {
  context = canvas.value.getContext('2d')
  resize = new ResizeObserver(measure)
  resize.observe(canvas.value)
  intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    reconcile()
  })
  intersection.observe(canvas.value)
  reduced.addEventListener('change', reconcile)
  document.addEventListener('visibilitychange', reconcile)
  measure()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(animation)
  resize?.disconnect()
  intersection?.disconnect()
  reduced.removeEventListener('change', reconcile)
  document.removeEventListener('visibilitychange', reconcile)
  setReady(false)
})
</script>

<style scoped>
.hero-motion-layer { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; visibility: hidden; }
.hero-motion-layer.is-ready { visibility: visible; }
@media (prefers-reduced-motion: reduce) {
  .hero-motion-layer.is-ready { visibility: hidden; }
}
</style>
