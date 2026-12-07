<template>
  <!-- 俯视角地面血环：轨道和血量共用同一条椭圆路径
       仅 SVG dasharray 变化，不触发整块重绘 -->
  <svg
    class="ground-ring"
    :class="[`tier-${tier}`, { 'is-low': isLow }]"
    :viewBox="`0 0 ${W} ${H}`"
    aria-hidden="true"
  >
    <path
      class="ring-track"
      :d="trackPath"
      fill="none"
      :stroke-width="stroke"
      pathLength="100"
      stroke-dasharray="1.2 3.4"
      stroke-linecap="round"
    />
    <!-- 掉血残影：比血量慢一拍收拢，刚掉的血以浅色留痕（画在血量弧之下） -->
    <path
      v-show="ghost > 0"
      class="ring-ghost"
      :d="trackPath"
      fill="none"
      :stroke-width="stroke"
      pathLength="100"
      :stroke-dasharray="`${ghost} 100`"
      stroke-linecap="round"
    />
    <path
      v-show="clamped > 0"
      class="ring-hp"
      :d="trackPath"
      fill="none"
      :stroke="color"
      :stroke-width="stroke"
      pathLength="100"
      :stroke-dasharray="`${clamped} 100`"
      stroke-linecap="round"
    />
    <!-- 流动光点：沿血环轨道循环（仅高/极致档） -->
    <circle v-if="flow && clamped > 0" class="ring-dot" r="2.1" cx="0" cy="0">
      <animateMotion :dur="`${dotDuration}s`" repeatCount="indefinite" :path="trackPath" />
    </circle>
    <ellipse
      class="ring-inner"
      :cx="W / 2"
      :cy="H / 2"
      :rx="RX - stroke - 5"
      :ry="RY - stroke - 3"
      fill="none"
      :stroke-width="1"
      pathLength="100"
      stroke-dasharray="0 100"
      opacity="0"
    />
  </svg>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  pct: { type: Number, default: 100 },
  stroke: { type: Number, default: 3.4 },
  tier: { type: String, default: 'normal' },
  flow: { type: Boolean, default: false }
})

const W = 120
const H = 60
const RX = 54
const RY = 23
const top = H / 2 - RY
const trackPath = `M ${W / 2} ${top} a ${RX} ${RY} 0 1 1 0 ${RY * 2} a ${RX} ${RY} 0 1 1 0 ${-RY * 2}`

const clamped = computed(() => Math.max(0, Math.min(100, props.pct || 0)))
const isLow = computed(() => clamped.value > 0 && clamped.value <= 30)
const color = computed(() => {
  if (clamped.value > 60) return '#7cd3a8'
  if (clamped.value > 30) return '#e3c07a'
  return '#d97066'
})

// 残影：跟随血量但用更长的过渡，掉血时形成一段浅色尾巴
const ghost = ref(clamped.value)
watch(clamped, (now) => { ghost.value = now })
const dotDuration = computed(() => (props.tier === 'boss' ? 5.2 : 6.4))
</script>

<style scoped>
.ground-ring {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
  pointer-events: none;
}

.ring-track {
  stroke: rgba(233, 207, 149, 0.16);
}

.ring-hp {
  transition: stroke-dasharray 0.35s ease, stroke 0.3s ease;
}

.ring-ghost {
  stroke: rgba(255, 226, 208, 0.62);
  transition: stroke-dasharray 1.1s cubic-bezier(0.2, 0.6, 0.2, 1) 0.12s;
}

.ring-dot {
  fill: #fff6dc;
  filter: drop-shadow(0 0 2.4px rgba(255, 244, 214, 0.9));
}

.ground-ring.tier-boss .ring-track {
  stroke: rgba(224, 117, 107, 0.28);
}

.ground-ring.tier-elite .ring-track {
  stroke: rgba(177, 140, 255, 0.28);
}

.ground-ring.is-low {
  animation: groundRingPulse 1.5s ease-in-out infinite;
  transform-origin: 50% 50%;
}

@keyframes groundRingPulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.62; }
}

@media (prefers-reduced-motion: reduce) {
  .ground-ring.is-low { animation: none; }
  .ring-hp, .ring-ghost { transition: none; }
}

:global(html.fx-low) .ground-ring.is-low { animation: none; }
:global(html.fx-low) .ring-ghost { display: none; }
</style>
