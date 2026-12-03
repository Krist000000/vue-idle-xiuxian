<template>
  <!-- 环形状态槽：外环 HP（270° 开口弧），内环槽位预留（灵力等后续设定）
       纯 SVG + stroke-dasharray，血量变化只做小面积 paint，不用 filter / 每帧 JS -->
  <svg
    class="battle-ring"
    :class="[`tier-${tier}`, { 'is-low': isLow }]"
    :width="size"
    :height="size"
    :viewBox="`0 0 ${size} ${size}`"
    aria-hidden="true"
  >
    <!-- 品阶外描边：BOSS 金 / 精英 紫，普通不渲染 -->
    <circle
      v-if="tier !== 'normal'"
      class="ring-accent"
      :cx="c"
      :cy="c"
      :r="size / 2 - 1"
      fill="none"
      :stroke-width="1"
    />
    <!-- 底轨：完整 270° 弧 -->
    <circle
      class="ring-track"
      :cx="c"
      :cy="c"
      :r="r"
      fill="none"
      :stroke-width="stroke"
      pathLength="100"
      :stroke-dasharray="`${ARC} 100`"
      :transform="rotation"
      stroke-linecap="round"
    />
    <!-- 血量弧：长度 = pct * 75 -->
    <circle
      class="ring-hp"
      :cx="c"
      :cy="c"
      :r="r"
      fill="none"
      :stroke-width="stroke"
      :stroke="hpColor"
      pathLength="100"
      :stroke-dasharray="`${dashLen} 100`"
      :transform="rotation"
      stroke-linecap="round"
    />
    <!-- 内环槽位：当前隐藏，将来灵力槽直接填这一层 -->
    <circle
      v-if="showInner"
      class="ring-inner"
      :cx="c"
      :cy="c"
      :r="r - stroke - 4"
      fill="none"
      :stroke-width="innerStroke"
      pathLength="100"
      :stroke-dasharray="`${innerDash} 100`"
      :transform="rotation"
      stroke-linecap="round"
    />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  // 0-100 百分比
  pct: { type: Number, default: 100 },
  size: { type: Number, default: 104 },
  stroke: { type: Number, default: 5 },
  // 开口朝向：right=对敌（我方），left=对我（敌方），bottom=默认
  gap: { type: String, default: 'bottom' },
  tier: { type: String, default: 'normal' },
  // 内环（预留）：showInner=true 时才渲染
  showInner: { type: Boolean, default: false },
  innerPct: { type: Number, default: 0 },
  innerStroke: { type: Number, default: 3 }
})

// 270° 弧占整圆的 75%
const ARC = 75

const c = computed(() => props.size / 2)
const r = computed(() => props.size / 2 - props.stroke / 2 - 2)
const clamped = computed(() => Math.max(0, Math.min(100, props.pct || 0)))
const dashLen = computed(() => (clamped.value / 100) * ARC)
const innerDash = computed(() => (Math.max(0, Math.min(100, props.innerPct || 0)) / 100) * ARC)
const isLow = computed(() => clamped.value > 0 && clamped.value <= 30)

const hpColor = computed(() => {
  if (clamped.value > 60) return '#7cd3a8'
  if (clamped.value > 30) return '#e3c07a'
  return '#d97066'
})

// 缺口中心角：right=0° left=180° bottom=90°；弧起点 = 缺口中心 + 45°
const rotation = computed(() => {
  const center = props.gap === 'right' ? 0 : props.gap === 'left' ? 180 : 90
  return `rotate(${center + 45} ${c.value} ${c.value})`
})
</script>

<style scoped>
.battle-ring {
  display: block;
  overflow: visible;
}

.ring-track {
  stroke: rgba(255, 255, 255, 0.09);
}

.ring-hp {
  transition: stroke-dasharray 0.35s ease, stroke 0.3s ease;
}

.ring-inner {
  stroke: rgba(127, 182, 232, 0.55);
  transition: stroke-dasharray 0.35s ease;
}

.ring-accent {
  stroke: rgba(201, 168, 94, 0.35);
  stroke-dasharray: 3 5;
}

.battle-ring.tier-elite .ring-accent {
  stroke: rgba(177, 140, 255, 0.4);
}

.battle-ring.tier-boss .ring-accent {
  stroke: rgba(224, 117, 107, 0.5);
}

/* 低血：整环轻微呼吸（transform，合成层），不做发光重绘 */
.battle-ring.is-low {
  animation: ringLowBreath 1.4s ease-in-out infinite;
  transform-origin: 50% 50%;
}

@keyframes ringLowBreath {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.02); opacity: 0.82; }
}

@media (prefers-reduced-motion: reduce) {
  .battle-ring.is-low { animation: none; }
}
</style>
