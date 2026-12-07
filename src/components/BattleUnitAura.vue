<template>
  <!-- 脚下灵阵：贴地椭圆刻环（SVG 压缩空间内旋转 = 地面透视旋转）
       蓄力聚能（攻击/前摇）→ 提亮放大；受击 → 白赤闪烁；极致档才做旋转动画 -->
  <svg
    class="unit-aura"
    :class="[`tone-${tone}`, { 'is-charging': charging, 'is-hurt': hurt, 'is-anim': anim, 'is-dead': dead }]"
    :style="{ '--aura-accent': accent }"
    viewBox="0 0 100 50"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <g class="aura-spin">
      <circle class="aura-ring outer" cx="50" cy="25" r="46" pathLength="100" />
      <circle class="aura-ring inner" cx="50" cy="25" r="35" pathLength="100" />
      <g v-for="n in 6" :key="n" :transform="`rotate(${n * 60} 50 25)`">
        <path class="aura-tick" d="M50 3.6 L50 9.4" />
        <path class="aura-tick short" d="M50 41.6 L50 45.4" />
      </g>
    </g>
    <circle class="aura-core" cx="50" cy="25" r="23" />
  </svg>
</template>

<script setup>
defineProps({
  tone: { type: String, default: 'ally' }, // ally | enemy | boss
  accent: { type: String, default: '' },
  charging: { type: Boolean, default: false },
  hurt: { type: Boolean, default: false },
  anim: { type: Boolean, default: false },
  dead: { type: Boolean, default: false }
})
</script>

<style scoped>
.unit-aura {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
  pointer-events: none;
  --aura-color: 233, 207, 149;
}

.tone-enemy { --aura-color: 224, 117, 107; }
.tone-boss { --aura-color: 240, 96, 84; }

.aura-ring {
  fill: none;
  stroke: rgba(var(--aura-color), 0.34);
  stroke-width: 1.5;
  stroke-dasharray: 100;
}

.aura-ring.inner {
  stroke: rgba(var(--aura-color), 0.2);
  stroke-width: 1.1;
  stroke-dasharray: 4 3;
}

.aura-tick {
  stroke: rgba(var(--aura-color), 0.52);
  stroke-width: 1.5;
  stroke-linecap: round;
}

.aura-tick.short { stroke-width: 1.1; opacity: 0.7; }

.aura-core { fill: rgba(var(--aura-color), 0.05); }

.aura-spin {
  transform-box: view-box;
  transform-origin: 50px 25px;
}

/* 蓄力聚能 */
.is-charging { scale: 1.12; }
.is-charging .aura-ring { stroke: rgba(var(--aura-color), 0.78); }
.is-charging .aura-tick { stroke: rgba(255, 244, 214, 0.9); }
.is-charging .aura-core { fill: rgba(var(--aura-color), 0.14); }

.is-hurt .aura-ring { stroke: rgba(255, 214, 200, 0.85); }
.is-hurt { animation: auraHurt 0.34s ease-out; }

.is-dead { opacity: 0.25; }

.is-anim .aura-spin { animation: auraSpin 10s linear infinite; }
.is-anim.is-charging .aura-spin { animation-duration: 2.2s; }

@keyframes auraSpin {
  from { rotate: 0deg; }
  to { rotate: 360deg; }
}

@keyframes auraHurt {
  0% { scale: 1.22; opacity: 1; }
  100% { scale: 1; opacity: 0.72; }
}

@media (prefers-reduced-motion: reduce) {
  .unit-aura, .aura-spin { animation: none !important; }
}
</style>
