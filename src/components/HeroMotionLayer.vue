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
let context, resize, intersection, animation, lastImage, lastIndex, lastPaint = 0, retry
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
  const sheet = !props.action && profile?.mode === 'sheet'
  const index = props.action ? swordFrameAt(swordProgress(props.action, time))
    : sheet ? Math.floor((idleElapsed + props.phaseOffset * 1000) / (profile.frameMs || 180)) % (profile.frames || 24)
    : Math.floor((idleElapsed + props.phaseOffset * 1000) / idleFrameMs)
  const seconds = (idleElapsed + props.phaseOffset * 1000) / 1000
  // 序列帧待机叠加四层动作：整体风摆（以脚底为轴）、左右剪切、呼吸缩放，
  // 以及按身高分配权重的条带风场（发根钉住、长发与衣摆依次加大）。
  // 风动需要逐帧重绘，限到 30fps 控制开销。
  const pose = sheet && !profile.baked ? {
    rotate: 0.012 * Math.sin(seconds * 2 * Math.PI / 5.4),
    shear: 0.008 * Math.sin(seconds * 2 * Math.PI / 6.8 + 1.1),
    scale: 1 + 0.010 * Math.sin(seconds * 2 * Math.PI / 4.2),
    wind: { time: seconds, amp: 0.030, slices: 18 }
  } : null
  const windFrame = !!pose && time - lastPaint >= 31
  if (windFrame || atlas !== lastImage || index !== lastIndex) {
    if (props.action) drawHeroSprite(context, atlas, index, 6, 3, props.bottom)
    else if (sheet) drawHeroSprite(context, atlas, index, profile.columns || 6, profile.rows || 4, props.bottom, pose)
    else drawHeroIdle(context, atlas, profile.layers, idleElapsed / 1000, props.bottom)
    lastImage = atlas
    lastIndex = index
    lastPaint = time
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
    if (!ready.value && !props.paused && (idleAtlas || actionAtlas)) retryLater()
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
