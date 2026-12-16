<template>
  <canvas ref="canvas" class="hero-motion-layer" :class="{ 'is-ready': ready }" aria-hidden="true" />
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { drawHeroSprite } from '../plugins/heroMotion.js'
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
let context, resize, intersection, animation, lastImage, lastIndex, retry
let visible = false
let idleAtlas, actionAtlas
let idleElapsed = 0
let lastTime = null

function setReady(value) {
  if (ready.value === value) return
  ready.value = value
  emit('ready', value)
}

// IntersectionObserver 在部分容器（弹窗/teleport/过渡动画）里首帧不回报可见性，
// 这里用几何位置兜底，避免画布一直停在 visibility:hidden 而看不到动态。
function onScreen() {
  const node = canvas.value
  if (!node) return false
  const rect = node.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0 &&
    rect.bottom > 0 && rect.right > 0 &&
    rect.top < window.innerHeight && rect.left < window.innerWidth
}

function canDraw() {
  return context && (visible || onScreen()) && !document.hidden && !props.paused && !reduced.matches &&
    (props.action ? actionAtlas : idleAtlas)
}

function draw(time) {
  animation = undefined
  if (!canDraw()) return
  if (lastTime !== null && !props.action) idleElapsed += Math.min(100, time - lastTime)
  lastTime = time
  const atlas = props.action ? actionAtlas : idleAtlas
  const profile = props.idleProfile
  let index
  if (props.action) index = swordFrameAt(swordProgress(props.action, time))
  else {
    const period = profile.mirrorLoop ? 2 * (profile.frames - 1) : profile.frames
    const tick = Math.floor((idleElapsed + props.phaseOffset * 1000) / profile.frameMs)
    const phase = ((tick % period) + period) % period
    index = phase < profile.frames ? phase : period - phase
  }
  if (atlas !== lastImage || index !== lastIndex) {
    drawHeroSprite(context, atlas, index, props.action ? 6 : profile.columns, props.action ? 3 : profile.rows, props.bottom)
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
    // 图集往往比弹窗入场动画更早就绪，此刻几何可见性还是 0 尺寸，
    // 之后没有事件再叫醒本组件，画布就永久停住。这里定时重试直到真正画上。
    if (!props.paused && !document.hidden && !reduced.matches && (props.action ? actionAtlas : idleAtlas)) retryLater()
  }
}

function retryLater() {
  clearTimeout(retry)
  retry = setTimeout(() => {
    if (ready.value) return
    reconcile()
  }, 250)
}

function measure() {
  const node = canvas.value
  const dpr = Math.min(window.devicePixelRatio || 1, 1)
  const { clientWidth: width, clientHeight: height } = node
  const pixelWidth = Math.max(1, Math.round(width * dpr))
  const pixelHeight = Math.max(1, Math.round(height * dpr))
  if (node.width === pixelWidth && node.height === pixelHeight) return
  node.width = pixelWidth
  node.height = pixelHeight
  lastImage = null
  reconcile()
}

// 分两条 watch，分别盯字符串 src：避免 idleProfile 是新对象导致 watch 反复重跑、把已加载的图集清空
function loadAtlas(src, onDone) {
  if (!src) return () => {}
  let valid = true
  const image = new Image()
  image.onload = () => { if (valid) onDone(image) }
  image.onerror = () => { valid = false; clearTimeout(retry) }
  image.src = src
  return () => { valid = false }
}

watch(() => props.idleProfile?.src, (src, _, cleanup) => {
  idleAtlas = undefined
  if (!props.action) setReady(false)
  cleanup(loadAtlas(src, image => {
    idleAtlas = image
    lastImage = null
    reconcile()
  }))
}, { immediate: true })

watch(() => props.actionSrc, (src, _, cleanup) => {
  actionAtlas = undefined
  cleanup(loadAtlas(src, image => {
    actionAtlas = image
    lastImage = null
    reconcile()
  }))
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
  clearTimeout(retry)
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
