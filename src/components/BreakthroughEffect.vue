<template>
  <Transition name="breakthrough">
    <div v-if="visible" class="breakthrough-overlay">
      <div class="breakthrough-container" ref="containerRef">
        <!-- 开源特效核心视觉：pixelfx 圣光柱 + 符文法阵（代码绘制，境界色自动调色） -->
        <canvas ref="pillarCanvas" class="bt-canvas"></canvas>
        <canvas ref="circleCanvas" class="bt-canvas"></canvas>
        <div class="text-container">
          <div class="title">突破成功！</div>
          <div class="realm-name" ref="realmNameRef" :style="{ color: realmColor }">{{ realmName }}</div>
          <div class="subtitle">恭喜道友踏入新境界</div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
  import { ref, watch, onUnmounted } from 'vue'
  import { usePlayerStore } from '../stores/player'
  import { atLeast } from '../effects/quality.js'

  const props = defineProps({
    visible: {
      type: Boolean,
      default: false
    },
    realmName: {
      type: String,
      default: ''
    },
    realmColor: {
      type: String,
      default: '#DAA520'
    }
  })

  const emit = defineEmits(['complete'])

  const playerStore = usePlayerStore()
  const containerRef = ref(null)
  const realmNameRef = ref(null)
  const pillarCanvas = ref(null)
  const circleCanvas = ref(null)

  let completeTimer = null
  const fxTimers = []
  const fxHandles = []
  watch(() => props.visible, (newVal) => {
    if (newVal) {
      completeTimer = setTimeout(() => {
        completeTimer = null
        emit('complete')
      }, 3000)
      playEnhancedFx()
    }
  })

  /**
   * 突破演出（全开源库驱动，src/effects 懒加载）：
   * - pixelfx 圣光柱 + 符文法阵（境界色调色板，核心视觉）
   * - GSAP 弹性冲入 + 金光脉冲
   * - tsParticles 境界色纸屑三波
   * - party.js 境界名灵光
   * 低画质 / 减弱动画偏好下只保留文字与基础过渡
   */
  async function playEnhancedFx() {
    if (!atLeast(playerStore.fxQuality, 'medium')) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    try {
      // 直连子模块（不走 effects 门面）：未用到的特效库不进构建产物
      const [{ breakthrough }, { confetti }, { sparkles }, { playPixelFx }, { buildPalette }] = await Promise.all([
        import('../effects/juice.js'),
        import('../effects/celebration.js'),
        import('../effects/party.js'),
        import('../effects/pixelfx.js'),
        import('../effects/skillFx.js'),
      ])
      if (!props.visible) return
      const color = props.realmColor || '#DAA520'
      const palette = buildPalette(color)

      // 核心视觉：圣光柱自中心腾起 + 符文法阵旋转
      if (pillarCanvas.value) {
        playPixelFx(pillarCanvas.value, 'holy/holy-pillar', {
          fitHeight: 380, x: '50%', y: '46%', once: true, palette,
        }).then(h => fxHandles.push(h)).catch(() => {})
      }
      if (circleCanvas.value) {
        fxTimers.push(setTimeout(() => {
          if (!props.visible || !circleCanvas.value) return
          playPixelFx(circleCanvas.value, 'arcane/rune-circle', {
            fitHeight: 300, x: '50%', y: '62%', once: true, palette,
          }).then(h => fxHandles.push(h)).catch(() => {})
        }, 250))
      }

      if (containerRef.value) {
        breakthrough(containerRef.value, { color }).catch(() => {})
      }
      const confettiPalette = [color, '#FFD700', '#FFF6D5']
      confetti({ particleCount: 90, spread: 100, origin: { x: 0.5, y: 0.45 }, colors: confettiPalette, ticks: 200 }).catch(() => {})
      fxTimers.push(setTimeout(() => {
        if (!props.visible) return
        confetti({ particleCount: 45, angle: 60, spread: 55, origin: { x: 0, y: 0.7 }, colors: confettiPalette, ticks: 160 }).catch(() => {})
      }, 350))
      fxTimers.push(setTimeout(() => {
        if (!props.visible) return
        confetti({ particleCount: 45, angle: 120, spread: 55, origin: { x: 1, y: 0.7 }, colors: confettiPalette, ticks: 160 }).catch(() => {})
      }, 520))
      fxTimers.push(setTimeout(() => {
        if (!props.visible || !realmNameRef.value) return
        sparkles(realmNameRef.value, { count: 14 }).catch(() => {})
      }, 700))
    } catch (e) { /* 强化层失败保留文字演出 */ }
  }

  onUnmounted(() => {
    if (completeTimer) {
      clearTimeout(completeTimer)
      completeTimer = null
    }
    while (fxTimers.length) clearTimeout(fxTimers.pop())
    while (fxHandles.length) {
      try { fxHandles.pop().stop() } catch (_) {}
    }
  })
</script>

<style scoped>
  .breakthrough-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.9);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    pointer-events: none;
  }

  .breakthrough-container {
    position: relative;
    width: 400px;
    height: 400px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* pixelfx 特效 canvas：定位/尺寸由 playPixelFx 运行时设置，置于文字之下 */
  .bt-canvas {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 0;
    height: 0;
    z-index: 1;
  }

  .text-container {
    position: relative;
    z-index: 10;
    text-align: center;
    animation: textReveal 0.8s ease-out forwards;
    opacity: 0;
  }

  @keyframes textReveal {
    0% {
      opacity: 0;
      transform: scale(0.5);
    }
    100% {
      opacity: 1;
      transform: scale(1);
    }
  }

  .title {
    font-family: 'Ma Shan Zheng', cursive;
    font-size: 36px;
    color: #DAA520;
    text-shadow: 0 0 20px rgba(218, 165, 32, 0.8);
    margin-bottom: 12px;
    animation: titleGlow 1.5s ease-in-out infinite;
  }

  @keyframes titleGlow {
    0%, 100% {
      text-shadow: 0 0 20px rgba(218, 165, 32, 0.8);
    }
    50% {
      text-shadow: 0 0 40px rgba(218, 165, 32, 1);
    }
  }

  .realm-name {
    font-family: 'Ma Shan Zheng', cursive;
    font-size: 48px;
    font-weight: bold;
    margin-bottom: 8px;
    text-shadow: 0 0 30px currentColor;
    animation: realmGlow 2s ease-in-out infinite;
  }

  @keyframes realmGlow {
    0%, 100% {
      text-shadow: 0 0 30px currentColor;
    }
    50% {
      text-shadow: 0 0 60px currentColor;
    }
  }

  .subtitle {
    font-family: 'Noto Serif SC', serif;
    font-size: 16px;
    color: #8B8B8B;
  }

  .breakthrough-enter-active {
    animation: fadeIn 0.3s ease-out;
  }

  .breakthrough-leave-active {
    animation: fadeOut 0.5s ease-in;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes fadeOut {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
    }
  }
</style>