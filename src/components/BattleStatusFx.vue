<template>
  <!-- 单位状态特效层：pixelfx 循环特效（高/极致档）+ CSS 灵光兜底
       状态优先级：眩晕 > 冰冻 > 灼烧 > 中毒 > 流血 -->
  <div ref="box" class="unit-status-fx" aria-hidden="true">
    <canvas v-show="pixelKey" ref="canvas" class="status-canvas"></canvas>
    <span v-for="k in cssKeys" :key="k" class="status-aura" :class="k"></span>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { atLeast } from '../effects/quality.js'

const props = defineProps({
  statuses: { type: Array, default: () => [] },
  quality: { type: String, default: 'medium' }
})

// pixelfx 状态特效（全部为循环特效）
const PIXEL_MAP = {
  stun: 'status/stunned',
  frozen: 'status/frozen',
  shock: 'lightning/ball-lightning',
  burn: 'status/burning',
  poison: 'status/poisoned',
  bleed: 'status/bleeding',
  shield: 'holy/blessing'
}
const PRIORITY = ['stun', 'frozen', 'shock', 'burn', 'poison', 'bleed', 'shield']

const reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const pixelOn = computed(() => atLeast(props.quality, 'high') && !reducedMotion)
const pixelKey = computed(() => (pixelOn.value ? PRIORITY.find(k => props.statuses.includes(k)) || '' : ''))
const cssKeys = computed(() => {
  if (!atLeast(props.quality, 'high')) return []
  return props.statuses.filter(k => !(pixelOn.value && k === pixelKey.value))
})

const box = ref(null)
const canvas = ref(null)
let handle = null
let token = 0

function stopFx() {
  try { handle?.stop?.() } catch (_) {}
  handle = null
}

async function playFx(key) {
  stopFx()
  const mine = ++token
  if (!key || !canvas.value || !box.value) return
  try {
    const { playPixelFx } = await import('../effects/pixelfx.js')
    if (mine !== token || !canvas.value) return
    const fitHeight = Math.max(46, Math.round(box.value.clientHeight * 0.94))
    handle = await playPixelFx(canvas.value, PIXEL_MAP[key], { fitHeight, x: '50%', y: '52%' })
  } catch (_) {
    handle = null
  }
}

watch(pixelKey, playFx, { immediate: true })

onBeforeUnmount(() => {
  token++
  stopFx()
})
</script>

<style scoped>
.unit-status-fx {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 3;
}

.status-canvas { opacity: 0.92; mix-blend-mode: screen; }

.status-aura {
  position: absolute;
  inset: 6% 4% -4%;
  border-radius: 50%;
  pointer-events: none;
}

.status-aura.burn {
  background: radial-gradient(ellipse at 50% 100%, rgba(255, 140, 60, 0.44), transparent 62%);
  animation: statusFlicker 1.1s ease-in-out infinite;
}

.status-aura.frozen {
  background: radial-gradient(ellipse at 50% 58%, rgba(140, 210, 255, 0.34), transparent 64%);
  box-shadow: inset 0 0 18px rgba(160, 220, 255, 0.3);
}

.status-aura.poison {
  background: radial-gradient(ellipse at 50% 100%, rgba(160, 110, 220, 0.38), transparent 62%);
  animation: statusBubble 1.9s ease-in-out infinite;
}

.status-aura.bleed {
  background: radial-gradient(ellipse at 50% 100%, rgba(214, 44, 66, 0.36), transparent 60%);
}

.status-aura.stun {
  background: radial-gradient(ellipse at 50% 8%, rgba(255, 226, 120, 0.36), transparent 52%);
  animation: statusFlicker 0.9s ease-in-out infinite;
}

.status-aura.shock {
  background: radial-gradient(ellipse at 50% 50%, rgba(255, 235, 90, 0.3), transparent 60%);
  animation: statusFlicker 0.45s steps(2, jump-none) infinite;
}

.status-aura.shield {
  background: radial-gradient(ellipse at 50% 55%, rgba(120, 180, 255, 0.26), transparent 66%);
  box-shadow: inset 0 0 22px rgba(120, 180, 255, 0.34);
}

.status-aura.heal {
  background: radial-gradient(ellipse at 50% 100%, rgba(120, 255, 180, 0.32), transparent 62%);
  animation: statusRise 1.6s ease-in-out infinite;
}

@keyframes statusFlicker {
  0%, 100% { opacity: 0.7; }
  50% { opacity: 1; }
}

@keyframes statusBubble {
  0%, 100% { opacity: 0.66; scale: 1; }
  50% { opacity: 1; scale: 1.04; }
}

@keyframes statusRise {
  0%, 100% { opacity: 0.6; translate: 0 0; }
  50% { opacity: 1; translate: 0 -4px; }
}

@media (prefers-reduced-motion: reduce) {
  .status-aura { animation: none !important; }
}
</style>
