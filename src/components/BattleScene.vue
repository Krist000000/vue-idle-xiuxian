<template>
  <!-- 演武场场景层：纯代码绘制（零图片素材）
       天光 → 光轮 → 三层水墨远山（视差）→ 体积光柱 → 雾带 → 石台阵纹 → 灵尘粒子
       画质分档：q-low 仅底色 / q-medium 静态 / q-high 光影+粒子 / q-ultra 全开 -->
  <div class="td-scene" :class="[`q-${tier}`, { 'is-boss': boss }]" :style="{ '--scene-accent': accent }" aria-hidden="true">
    <div class="scene-sky"></div>
    <div class="scene-halo"></div>

    <!-- 三层水墨远山：近层压暗、远层留白，底部交给雾带 -->
    <svg class="scene-mountains" viewBox="0 0 1000 420" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient :id="`${uid}-far`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#8fa6b2" stop-opacity=".30" />
          <stop offset="1" stop-color="#8fa6b2" stop-opacity="0" />
        </linearGradient>
        <linearGradient :id="`${uid}-mid`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#5d7381" stop-opacity=".46" />
          <stop offset="1" stop-color="#5d7381" stop-opacity="0" />
        </linearGradient>
        <linearGradient :id="`${uid}-near`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2b3a45" stop-opacity=".82" />
          <stop offset="1" stop-color="#2b3a45" stop-opacity=".1" />
        </linearGradient>
      </defs>

      <g class="mtn mtn-far">
        <path :fill="`url(#${uid}-far)`" d="M0 230 L0 122 C40 112 60 90 100 98 C140 106 160 72 210 66 C250 62 270 94 310 100 C350 106 380 80 420 86 C460 92 490 114 530 110 C580 106 600 74 650 68 C700 62 720 98 760 104 C800 110 840 86 880 92 C920 98 950 118 1000 112 L1000 230 Z" />
      </g>

      <g class="mtn mtn-mid">
        <path :fill="`url(#${uid}-mid)`" d="M0 230 L0 152 C30 142 50 124 90 130 C130 136 150 110 190 114 C230 118 250 142 290 146 C330 150 360 122 400 126 C440 130 470 152 510 148 C550 144 580 120 620 124 C660 128 690 150 730 152 C770 154 800 130 840 134 C880 138 920 156 1000 148 L1000 230 Z" />
      </g>

      <g class="mtn mtn-near">
        <path :fill="`url(#${uid}-near)`" d="M0 230 L0 178 C40 170 70 152 110 158 C150 164 170 142 210 148 C250 154 270 172 310 174 C350 176 380 158 420 162 C460 166 500 180 540 178 C580 176 600 160 640 164 C680 168 700 182 740 182 C780 182 800 162 840 166 C880 170 930 182 1000 176 L1000 230 Z" />
        <!-- 飞檐塔影 -->
        <g class="mtn-pagoda" transform="translate(862 172)">
          <rect x="-7" y="-12" width="14" height="12" />
          <path d="M-13 -12 L13 -12 L8 -18 L-8 -18 Z" />
          <rect x="-5.5" y="-26" width="11" height="8" />
          <path d="M-10.5 -26 L10.5 -26 L6.5 -32 L-6.5 -32 Z" />
          <rect x="-4" y="-38" width="8" height="6" />
          <path d="M-8 -38 L8 -38 L4.5 -44 L-4.5 -44 Z" />
          <rect x="-0.9" y="-54" width="1.8" height="10" />
        </g>
        <!-- 松影 -->
        <g class="mtn-pine" transform="translate(118 162)">
          <rect x="-1" y="-8" width="2" height="8" />
          <path d="M-9 -8 L9 -8 L0 -20 Z" />
          <path d="M-7 -16 L7 -16 L0 -27 Z" />
          <path d="M-5 -24 L5 -24 L0 -33 Z" />
        </g>
        <g class="mtn-pine" transform="translate(142 166) scale(.78)">
          <rect x="-1" y="-8" width="2" height="8" />
          <path d="M-9 -8 L9 -8 L0 -20 Z" />
          <path d="M-7 -16 L7 -16 L0 -27 Z" />
        </g>
      </g>
    </svg>

    <div class="scene-beams"></div>

    <div class="scene-mist m1"></div>
    <div class="scene-mist m2"></div>

    <!-- 石台：台面 + 同心刻环 + 八卦刻线 + 阵眼 -->
    <div class="scene-dais">
      <svg :key="igniteKey" class="dais-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
        <defs>
          <radialGradient :id="`${uid}-plate`" cx="50%" cy="46%" r="52%">
            <stop offset="0" stop-color="#c9a85e" stop-opacity=".17" />
            <stop offset=".46" stop-color="#1c262e" stop-opacity=".56" />
            <stop offset=".82" stop-color="#0a0e13" stop-opacity=".42" />
            <stop offset="1" stop-color="#0a0e13" stop-opacity="0" />
          </radialGradient>
          <radialGradient :id="`${uid}-eye`" cx="50%" cy="50%" r="50%">
            <stop offset="0" stop-color="#ffe7b0" stop-opacity=".46" />
            <stop offset=".55" stop-color="#c9a85e" stop-opacity=".14" />
            <stop offset="1" stop-color="#c9a85e" stop-opacity="0" />
          </radialGradient>
        </defs>

        <circle class="dais-plate" cx="500" cy="500" r="496" :fill="`url(#${uid}-plate)`" />
        <circle class="dais-rim" cx="500" cy="500" r="490" pathLength="100" style="--r: 0" />

        <circle class="dais-ring" cx="500" cy="500" r="452" pathLength="100" style="--r: 1" />
        <circle class="dais-ring" cx="500" cy="500" r="396" pathLength="100" style="--r: 2" />
        <circle class="dais-ring thin" cx="500" cy="500" r="376" pathLength="100" style="--r: 2" />
        <circle class="dais-ring" cx="500" cy="500" r="236" pathLength="100" style="--r: 4" />
        <circle class="dais-ring thin" cx="500" cy="500" r="216" pathLength="100" style="--r: 4" />

        <!-- 八卦刻线：8 组辐条 + 三爻 -->
        <g class="dais-spin">
          <g v-for="n in 8" :key="n" :transform="`rotate(${n * 45} 500 500)`">
            <line class="dais-spoke" x1="500" y1="128" x2="500" y2="262" />
            <rect class="dais-bar" x="468" y="92" width="64" height="8" />
            <template v-if="n % 2">
              <rect class="dais-bar" x="468" y="108" width="26" height="8" />
              <rect class="dais-bar" x="506" y="108" width="26" height="8" />
            </template>
            <rect v-else class="dais-bar" x="476" y="108" width="48" height="8" />
            <rect class="dais-bar" x="468" y="124" width="64" height="8" />
            <circle class="dais-node" cx="500" cy="300" r="9" />
          </g>
        </g>

        <!-- 阵眼：双正方叠成八芒 + 核心 -->
        <g class="dais-eye">
          <circle cx="500" cy="500" r="150" :fill="`url(#${uid}-eye)`" />
          <g class="dais-star">
            <rect class="dais-star-edge" x="396" y="396" width="208" height="208" />
            <rect class="dais-star-edge" x="396" y="396" width="208" height="208" transform="rotate(45 500 500)" />
          </g>
          <circle class="dais-eye-ring" cx="500" cy="500" r="52" pathLength="100" style="--r: 5" />
          <path class="dais-eye-cross" d="M500 380 L500 620 M380 500 L620 500" />
        </g>

        <!-- 首领战：台面崩裂 -->
        <g v-if="boss" class="dais-cracks">
          <path pathLength="100" d="M500 500 L556 424 L538 356 L622 296 L612 232 L706 168" />
          <path pathLength="100" d="M500 500 L432 566 L452 642 L378 704 L402 792" />
          <path pathLength="100" d="M500 500 L612 562 L664 524 L748 596 L792 580" />
          <path pathLength="100" d="M500 500 L420 430 L366 452 L292 380" />
        </g>
      </svg>
      <span class="scene-glyph">{{ boss ? '煞' : '戰' }}</span>
    </div>

    <!-- 首领威压：天色转暗 + 脉动 -->
    <div v-if="boss" class="scene-dread"></div>
    <div v-if="boss" class="scene-pressure"></div>

    <!-- 灵尘粒子（Canvas，单实例，隐藏即停） -->
    <canvas v-show="dustCount > 0" ref="canvas" class="scene-dust"></canvas>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { atLeast } from '../effects/quality.js'

const props = defineProps({
  quality: { type: String, default: 'medium' },
  boss: { type: Boolean, default: false },
  accent: { type: String, default: '#e0756b' },
  igniteKey: { type: [String, Number], default: 0 }
})

const uid = `td-scene-${Math.random().toString(36).slice(2, 8)}`
const tier = computed(() => (['ultra', 'high', 'medium', 'low'].includes(props.quality) ? props.quality : 'medium'))
const dustCount = computed(() => (tier.value === 'ultra' ? 90 : tier.value === 'high' ? 38 : 0))

const canvas = ref(null)
let rafId = 0
let ctx = null
let particles = []
let visible = true
let observer = null
let width = 0
let height = 0
let dpr = 1
let lastTs = 0

const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function seedParticles(count) {
  particles = Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    z: 0.35 + Math.random() * 0.65,
    sway: 6 + Math.random() * 16,
    freq: 0.2 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2,
    speed: 0.012 + Math.random() * 0.03,
    twinkle: 0.6 + Math.random() * 1.6
  }))
}

function resize() {
  const el = canvas.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  width = rect.width
  height = rect.height
  el.width = Math.round(width * dpr)
  el.height = Math.round(height * dpr)
  ctx = el.getContext('2d')
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function draw(ts) {
  rafId = 0
  if (!ctx || !visible || document.hidden) return
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016)
  lastTs = ts
  const t = ts / 1000
  ctx.clearRect(0, 0, width, height)
  for (const p of particles) {
    p.y -= p.speed * p.z * dt
    if (p.y < -0.04) {
      p.y = 1.04
      p.x = Math.random()
    }
    const px = (p.x + Math.sin(t * p.freq + p.phase) * p.sway / Math.max(width, 1)) * width
    const py = p.y * height
    const r = 0.6 + p.z * 1.5
    const alpha = (0.16 + 0.34 * p.z) * (0.55 + 0.45 * Math.sin(t * p.twinkle + p.phase))
    ctx.globalAlpha = Math.max(0, alpha * 0.35)
    ctx.beginPath()
    ctx.arc(px, py, r * 3.4, 0, Math.PI * 2)
    ctx.fillStyle = '#e9cf95'
    ctx.fill()
    ctx.globalAlpha = Math.max(0, alpha)
    ctx.beginPath()
    ctx.arc(px, py, r, 0, Math.PI * 2)
    ctx.fillStyle = '#fff2cf'
    ctx.fill()
  }
  ctx.globalAlpha = 1
  rafId = requestAnimationFrame(draw)
}

function start() {
  if (rafId || !ctx || !visible || document.hidden || !particles.length) return
  lastTs = 0
  rafId = requestAnimationFrame(draw)
}

function stop() {
  if (rafId) cancelAnimationFrame(rafId)
  rafId = 0
}

function applyDust() {
  const count = reducedMotion ? 0 : dustCount.value
  if (!count) {
    stop()
    particles = []
    if (ctx) ctx.clearRect(0, 0, width, height)
    return
  }
  seedParticles(count)
  resize()
  start()
}

function onVisibility() {
  if (document.hidden) stop()
  else start()
}

onMounted(() => {
  if (!canvas.value) return
  resize()
  applyDust()
  observer = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting)
    if (visible) start()
    else stop()
  }, { threshold: 0.05 })
  observer.observe(canvas.value)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('resize', resize)
})

watch(dustCount, applyDust)

onBeforeUnmount(() => {
  stop()
  observer?.disconnect()
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('resize', resize)
})
</script>

<style scoped>
.td-scene {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  --scene-gold: 233, 207, 149;
  --scene-accent: #e0756b;
}

/* ============ 天光 / 光轮 ============ */
.scene-sky {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(62% 52% at 26% -6%, rgba(255, 212, 142, 0.16), transparent 68%),
    radial-gradient(46% 40% at 82% 8%, rgba(160, 190, 205, 0.10), transparent 70%);
}

.scene-halo {
  position: absolute;
  right: 11%;
  top: 7%;
  width: clamp(34px, 6.4cqw, 70px);
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle at 42% 38%, #fff7e0 0%, #f1d9a6 36%, rgba(241, 217, 166, 0.22) 62%, transparent 72%);
  box-shadow: 0 0 38px 10px rgba(255, 222, 160, 0.16), 0 0 110px 36px rgba(255, 214, 150, 0.07);
  opacity: 0.92;
}

.scene-halo::after {
  content: '';
  position: absolute;
  inset: -62%;
  border-radius: 50%;
  border: 1px solid rgba(255, 232, 186, 0.16);
  box-shadow: inset 0 0 22px rgba(255, 232, 186, 0.06);
}

/* ============ 远山 ============ */
.scene-mountains {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.mtn { transform-box: view-box; }
.mtn-pagoda, .mtn-pine { fill: #1a252e; opacity: 0.86; }

/* ============ 体积光柱 ============ */
.scene-beams {
  position: absolute;
  inset: -18% -12% 0 -12%;
  background: conic-gradient(
    from 0deg at 24% -10%,
    transparent 98deg, rgba(255, 220, 160, 0.11) 107deg, transparent 116deg,
    transparent 124deg, rgba(255, 220, 160, 0.07) 133deg, transparent 142deg,
    transparent 150deg, rgba(255, 220, 160, 0.09) 158deg, transparent 167deg,
    transparent 175deg, rgba(255, 220, 160, 0.05) 183deg, transparent 192deg
  );
  filter: blur(9px);
  mask-image: linear-gradient(180deg, #000 0%, rgba(0, 0, 0, 0.5) 46%, transparent 84%);
  transform-origin: 24% -10%;
  opacity: 0.85;
}

/* ============ 雾带 ============ */
.scene-mist {
  position: absolute;
  left: -16%;
  width: 132%;
  height: 24%;
  background: radial-gradient(ellipse 46% 100% at 50% 50%, rgba(188, 206, 214, 0.11), transparent 72%);
  filter: blur(11px);
}

.scene-mist.m1 { top: 28%; }
.scene-mist.m2 { top: 41%; opacity: 0.8; }

/* ============ 石台 ============ */
.scene-dais {
  position: absolute;
  left: 50%;
  bottom: 3%;
  width: 88%;
  height: 64%;
  transform: translateX(-50%);
}

.dais-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.dais-plate { }

.dais-rim,
.dais-ring {
  fill: none;
  stroke: rgba(var(--scene-gold), 0.26);
  stroke-width: 3.4;
  stroke-dasharray: 100;
  stroke-dashoffset: 0;
}

.dais-rim { stroke: rgba(var(--scene-gold), 0.34); stroke-width: 4.4; }
.dais-ring.thin { stroke-width: 2; stroke: rgba(var(--scene-gold), 0.16); }

.dais-spoke {
  stroke: rgba(var(--scene-gold), 0.2);
  stroke-width: 2.6;
  stroke-linecap: round;
}

.dais-bar { fill: rgba(var(--scene-gold), 0.3); }
.dais-node { fill: rgba(var(--scene-gold), 0.42); }

.dais-star-edge {
  fill: none;
  stroke: rgba(var(--scene-gold), 0.32);
  stroke-width: 3;
}

.dais-eye-ring {
  fill: none;
  stroke: rgba(255, 231, 176, 0.5);
  stroke-width: 3.6;
  stroke-dasharray: 100;
}

.dais-eye-cross {
  stroke: rgba(var(--scene-gold), 0.22);
  stroke-width: 2.2;
  fill: none;
}

.dais-spin, .dais-star { transform-box: view-box; transform-origin: 500px 500px; }

/* ============ 阵眼字 ============ */
.scene-glyph {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%) perspective(520px) rotateX(58deg);
  font: 400 clamp(26px, 7cqw, 64px)/1 'Ma Shan Zheng', 'STKaiti', 'KaiTi', serif;
  color: rgba(var(--scene-gold), 0.12);
  letter-spacing: 0.1em;
  text-shadow: 0 0 18px rgba(var(--scene-gold), 0.18);
  user-select: none;
}

/* ============ 首领战 ============ */
.is-boss .scene-sky {
  background:
    radial-gradient(66% 56% at 72% -8%, rgba(224, 117, 107, 0.2), transparent 66%),
    radial-gradient(60% 50% at 20% 0%, rgba(88, 52, 96, 0.22), transparent 70%);
}

.is-boss .scene-halo {
  background: radial-gradient(circle at 42% 38%, #ffe0d6 0%, #e0756b 38%, rgba(224, 117, 107, 0.2) 62%, transparent 72%);
  box-shadow: 0 0 46px 14px rgba(224, 117, 107, 0.24), 0 0 120px 40px rgba(224, 117, 107, 0.1);
}

.is-boss .scene-halo::after { border-color: rgba(255, 190, 178, 0.2); }

.is-boss .dais-rim,
.is-boss .dais-ring {
  stroke: color-mix(in srgb, var(--scene-accent) 46%, transparent);
}

.is-boss .dais-bar,
.is-boss .dais-node { fill: color-mix(in srgb, var(--scene-accent) 52%, transparent); }

.is-boss .dais-star-edge,
.is-boss .dais-eye-ring { stroke: color-mix(in srgb, var(--scene-accent) 60%, transparent); }

.is-boss .scene-glyph { color: color-mix(in srgb, var(--scene-accent) 30%, transparent); }

.dais-cracks path {
  fill: none;
  stroke: color-mix(in srgb, var(--scene-accent) 70%, #000);
  stroke-width: 3.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 100;
  stroke-dashoffset: 0;
  filter: drop-shadow(0 0 6px color-mix(in srgb, var(--scene-accent) 60%, transparent));
}

.scene-dread {
  position: absolute;
  inset: 0;
  background: radial-gradient(120% 90% at 50% 40%, transparent 42%, rgba(40, 8, 12, 0.5) 100%);
  box-shadow: inset 0 0 120px rgba(120, 22, 22, 0.28);
}

.scene-pressure {
  position: absolute;
  inset: -10%;
  background: radial-gradient(circle at 74% 62%, transparent 34%, rgba(224, 117, 107, 0.09) 46%, transparent 58%);
}

/* ============ 灵尘 ============ */
.scene-dust {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* ============ 画质分档 ============ */
/* 低：只留台面底色 */
.q-low .scene-halo,
.q-low .scene-mountains,
.q-low .scene-beams,
.q-low .scene-mist,
.q-low .scene-dust,
.q-low .scene-glyph,
.q-low .dais-ring,
.q-low .dais-rim,
.q-low .dais-spin,
.q-low .dais-eye,
.q-low .dais-cracks {
  display: none;
}

/* 中：静态场景 */
.q-medium .scene-beams,
.q-medium .scene-dust { display: none; }
.q-medium .dais-ring,
.q-medium .dais-rim,
.q-medium .dais-eye-ring,
.q-medium .dais-cracks path { animation: none; }

/* 高：光影 + 开场点亮 + 粒子 */
.q-high .dais-ring,
.q-high .dais-rim,
.q-high .dais-eye-ring,
.q-high .dais-cracks path {
  animation: ringIgnite 1.5s ease-out both;
  animation-delay: calc(var(--r) * 130ms);
}
.q-high .scene-mist { animation: mistDrift 26s ease-in-out infinite alternate; }
.q-high .scene-mist.m2 { animation-duration: 34s; animation-delay: -9s; }
.q-high .scene-dread { animation: dreadBreath 5.2s ease-in-out infinite; }

/* 极致：全开 */
.q-ultra .dais-ring,
.q-ultra .dais-rim,
.q-ultra .dais-eye-ring,
.q-ultra .dais-cracks path {
  animation: ringIgnite 1.5s ease-out both;
  animation-delay: calc(var(--r) * 130ms);
}
.q-ultra .dais-spin { animation: daisSpin 96s linear infinite; }
.q-ultra .dais-star { animation: daisSpinReverse 64s linear infinite; }
.q-ultra .dais-eye { animation: eyePulse 3.6s ease-in-out infinite; }
.q-ultra .scene-beams { animation: beamSwing 15s ease-in-out infinite alternate; }
.q-ultra .scene-halo { animation: haloBreath 7s ease-in-out infinite; }
.q-ultra .scene-mist { animation: mistDrift 26s ease-in-out infinite alternate; }
.q-ultra .scene-mist.m2 { animation-duration: 34s; animation-delay: -9s; }
.q-ultra .mtn-far { animation: mtnDrift 30s ease-in-out infinite alternate; }
.q-ultra .mtn-mid { animation: mtnDrift 24s ease-in-out infinite alternate-reverse; }
.q-ultra .mtn-near { animation: mtnDrift 19s ease-in-out infinite alternate; }
.q-ultra .scene-dread { animation: dreadBreath 5.2s ease-in-out infinite; }
.q-ultra .scene-pressure { animation: pressurePulse 3.2s ease-out infinite; }

@keyframes ringIgnite {
  0% { stroke-dashoffset: 100; opacity: 0; }
  35% { opacity: 1; }
  100% { stroke-dashoffset: 0; opacity: 1; }
}

@keyframes daisSpin {
  from { rotate: 0deg; }
  to { rotate: 360deg; }
}

@keyframes daisSpinReverse {
  from { rotate: 360deg; }
  to { rotate: 0deg; }
}

@keyframes eyePulse {
  0%, 100% { opacity: 0.78; }
  50% { opacity: 1; }
}

@keyframes beamSwing {
  from { rotate: -2.6deg; opacity: 0.7; }
  to { rotate: 2.6deg; opacity: 1; }
}

@keyframes haloBreath {
  0%, 100% { opacity: 0.82; scale: 1; }
  50% { opacity: 1; scale: 1.03; }
}

@keyframes mistDrift {
  from { translate: -4% 0; opacity: 0.6; }
  to { translate: 4% -2%; opacity: 0.95; }
}

@keyframes mtnDrift {
  from { translate: -7px 0; }
  to { translate: 7px 0; }
}

@keyframes dreadBreath {
  0%, 100% { opacity: 0.78; }
  50% { opacity: 1; }
}

@keyframes pressurePulse {
  0% { scale: 0.86; opacity: 0; }
  30% { opacity: 1; }
  100% { scale: 1.24; opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .td-scene * { animation: none !important; }
}
</style>
