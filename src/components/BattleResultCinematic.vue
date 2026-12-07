<template>
  <!-- 胜负全屏演出 / 首领登场威压（BattleStage 与演武场共用） -->
  <div
    v-if="mode === 'entrance'"
    class="boss-entrance"
    aria-hidden="true"
  >
    <i class="boss-entrance-dim"></i>
    <i class="boss-entrance-ring r1"></i>
    <i class="boss-entrance-ring r2"></i>
    <i class="boss-entrance-ring r3"></i>
    <div class="boss-entrance-body">
      <span>首领现身</span>
      <strong>{{ name }}</strong>
      <em v-if="tierText">{{ tierText }}</em>
    </div>
  </div>

  <div
    v-else
    class="result-cinematic"
    :class="[`result-cinematic-${type}`, { 'is-ultra': ultra }]"
    aria-hidden="true"
  >
    <!-- 胜利：4 道金光斜射 + 冲击环 + 金粉上飘 -->
    <template v-if="type === 'victory'">
      <div class="victory-ray r1"></div>
      <div class="victory-ray r2"></div>
      <div class="victory-ray r3"></div>
      <div class="victory-ray r4"></div>
      <div class="rc-shock"></div>
      <div class="rc-motes"><i v-for="n in 16" :key="n" :style="moteStyle(n)"></i></div>
    </template>
    <!-- 败北：墨染扩散 + 灰烬下落 -->
    <template v-else>
      <div class="rc-ink"></div>
      <div class="rc-ash"><i v-for="n in 12" :key="n" :style="ashStyle(n)"></i></div>
    </template>
    <div class="rc-scroll"></div>
    <!-- 大字砸下：胜利/败北 -->
    <div class="result-cinematic-text" :class="type">
      {{ type === 'victory' ? '胜  利' : '败  北' }}
    </div>
  </div>
</template>

<script setup>
defineProps({
  mode: { type: String, default: 'result' }, // 'result' | 'entrance'
  type: { type: String, default: 'victory' }, // 'victory' | 'defeat'
  name: { type: String, default: '' },
  tierText: { type: String, default: '' },
  ultra: { type: Boolean, default: false }
})

// 胜负演出粒子：金粉上飘 / 灰烬下落，按序号错开相位
const moteStyle = n => ({ left: `${(n * 37) % 100}%`, animationDelay: `${(n % 7) * 0.12}s`, animationDuration: `${1.5 + (n % 5) * 0.25}s` })
const ashStyle = n => ({ left: `${(n * 53) % 100}%`, animationDelay: `${(n % 6) * 0.16}s`, animationDuration: `${1.7 + (n % 4) * 0.3}s` })
</script>

<style scoped>
/* ===== 首领登场威压：暗场 + 三重威压环 + 卷轴名号砸入 ===== */
.boss-entrance {
  position: absolute; inset: 0; z-index: 17; pointer-events: none; overflow: hidden;
  display: grid; place-items: center;
  animation: boss-arrival calc(1300ms * var(--motion-duration-scale, 1)) ease-out both;
}
.boss-entrance-dim { position: absolute; inset: 0; background: radial-gradient(circle at 50% 50%, rgba(46, 10, 12, 0.3) 0%, rgba(8, 4, 6, 0.88) 100%); }
.boss-entrance-ring {
  position: absolute; left: 50%; top: 50%; width: 46vmin; height: 46vmin; margin: -23vmin 0 0 -23vmin;
  border-radius: 50%; border: 2px solid #ef9779; box-shadow: 0 0 26px #b3412e80, inset 0 0 18px #b3412e55;
  animation: boss-ring calc(1300ms * var(--motion-duration-scale, 1)) ease-out both;
}
.boss-entrance-ring.r2 { animation-delay: 120ms; }
.boss-entrance-ring.r3 { animation-delay: 240ms; }
.boss-entrance-body {
  position: relative; display: grid; justify-items: center; gap: 2px; padding: 10px 40px; color: #ffdbb8; text-align: center;
}
.boss-entrance-body::before {
  content: ''; position: absolute; inset: 0; z-index: -1;
  background: linear-gradient(90deg, transparent, #321a20f2 16%, #321a20f2 84%, transparent);
  border-top: 1px solid #ef9779; border-bottom: 1px solid #ef9779;
}
.boss-entrance span { font-size: 11px; letter-spacing: 0.34em; color: #f0b9a2; }
.boss-entrance strong {
  font: bold clamp(24px, 5.4vw, 52px)/1.25 'STKaiti', 'KaiTi', serif; letter-spacing: 0.08em;
  text-shadow: 0 0 18px #b3412e90, 0 3px 6px #000;
  animation: boss-name-in calc(420ms * var(--motion-duration-scale, 1)) cubic-bezier(.2, 1.4, .4, 1) both;
}
.boss-entrance em { font-style: normal; font-size: 10px; letter-spacing: 0.2em; color: #d9a48d; }
@keyframes boss-arrival { 0% { opacity: 0; } 12%, 80% { opacity: 1; } 100% { opacity: 0; } }
@keyframes boss-ring { 0% { opacity: 0; transform: scale(2.2); } 30% { opacity: 0.9; } 100% { opacity: 0; transform: scale(0.55); } }
@keyframes boss-name-in { 0% { opacity: 0; transform: scale(1.6); } 100% { opacity: 1; transform: none; } }

/* ===== 胜负全屏演出：覆盖整个战斗舞台 ===== */
.result-cinematic {
  position: absolute; inset: 0; z-index: 50;
  display: flex; align-items: center; justify-content: center;
  pointer-events: none; overflow: hidden;
}
.result-cinematic-victory {
  background: radial-gradient(circle, rgba(255, 215, 0, 0.18) 0%, transparent 70%);
  animation: rc-fade calc(1.8s * var(--motion-duration-scale, 1)) ease-out forwards;
}
.result-cinematic-defeat {
  background: radial-gradient(circle, rgba(0, 0, 0, 0.2) 30%, rgba(0, 0, 0, 0.85) 100%);
  animation: rc-fade calc(1.8s * var(--motion-duration-scale, 1)) ease-out forwards;
}
@keyframes rc-fade { 0% { opacity: 0; } 15% { opacity: 1; } 75% { opacity: 1; } 100% { opacity: 0; } }

.victory-ray {
  position: absolute; top: 50%; left: 50%; width: 6px; height: 80vmin;
  background: linear-gradient(to top, transparent, rgba(255, 215, 0, 0.9), transparent);
  transform-origin: bottom center; opacity: 0;
  animation: rc-ray calc(1.5s * var(--motion-duration-scale, 1)) ease-out forwards;
}
.victory-ray.r1 { transform: translate(-50%, -100%) rotate(45deg); animation-delay: 0s; }
.victory-ray.r2 { transform: translate(-50%, -100%) rotate(135deg); animation-delay: 0.1s; }
.victory-ray.r3 { transform: translate(-50%, -100%) rotate(225deg); animation-delay: 0.2s; }
.victory-ray.r4 { transform: translate(-50%, -100%) rotate(315deg); animation-delay: 0.3s; }
@keyframes rc-ray { 0% { opacity: 0; height: 20vmin; } 40% { opacity: 1; height: 90vmin; } 100% { opacity: 0; height: 110vmin; } }

.result-cinematic-text {
  position: relative; z-index: 10;
  font-family: 'Ma Shan Zheng', 'STKaiti', 'KaiTi', serif;
  font-size: clamp(48px, 10vw, 96px); font-weight: 900;
  letter-spacing: 0.2em; text-indent: 0.2em;
  opacity: 0; transform: translateY(-80px) scale(2);
  animation: rc-text-drop calc(1.6s * var(--motion-duration-scale, 1)) cubic-bezier(0.18, 0.89, 0.32, 1.28) forwards;
}
.result-cinematic-text.victory { color: #FFD700; text-shadow: 0 0 20px #FFD700, 0 0 40px #FFA500, 0 4px 8px rgba(0, 0, 0, 0.8); }
.result-cinematic-text.defeat { color: #DC2626; text-shadow: 0 0 20px #DC2626, 0 0 40px #7F1D1D, 0 4px 8px rgba(0, 0, 0, 0.9); }
.result-cinematic.is-ultra .result-cinematic-text { font-size: clamp(58px, 12vw, 120px); }
@keyframes rc-text-drop {
  0% { opacity: 0; transform: translateY(-80px) scale(2); filter: blur(8px); }
  35% { opacity: 1; transform: translateY(0) scale(0.9); filter: blur(0); }
  50% { transform: translateY(0) scale(1.1); }
  65% { transform: translateY(0) scale(1); }
  80% { opacity: 1; transform: translateY(0) scale(1); }
  100% { opacity: 0; transform: translateY(-15px) scale(1); }
}

/* 冲击环 / 卷轴底 / 金粉 / 墨染 / 灰烬 */
.rc-shock {
  position: absolute; left: 50%; top: 50%; width: 30vmin; height: 30vmin; margin: -15vmin 0 0 -15vmin;
  border-radius: 50%; border: 3px solid #ffe7a8; box-shadow: 0 0 30px #ffd70090;
  animation: rc-shock calc(1.1s * var(--motion-duration-scale, 1)) cubic-bezier(.2, .7, .2, 1) both;
}
@keyframes rc-shock { 0% { opacity: 0; transform: scale(.2); } 25% { opacity: 1; } 100% { opacity: 0; transform: scale(3.4); } }
.rc-scroll {
  position: absolute; left: 50%; top: 50%; width: min(88%, 640px); height: 34%; translate: -50% -50%; z-index: 5;
  background: linear-gradient(180deg, transparent, #1a1410d0 18%, #1a1410d0 82%, transparent);
  border-top: 1px solid #c9a85e; border-bottom: 1px solid #c9a85e;
  animation: rc-scroll calc(1.6s * var(--motion-duration-scale, 1)) ease-out both;
}
@keyframes rc-scroll { 0% { opacity: 0; scale: 1 .08; } 16% { opacity: 1; scale: 1 1; } 80% { opacity: 1; } 100% { opacity: 0; scale: 1 1; } }
.rc-motes i {
  position: absolute; bottom: 12%; width: 5px; height: 5px; border-radius: 50%;
  background: #ffe7a8; box-shadow: 0 0 8px #ffd700; opacity: 0;
  animation: rc-mote linear forwards;
}
@keyframes rc-mote { 0% { opacity: 0; transform: translateY(0) scale(.6); } 15% { opacity: 1; } 100% { opacity: 0; transform: translateY(-36vh) scale(1.1); } }
.rc-ink {
  position: absolute; inset: 0;
  background: radial-gradient(circle at 50% 50%, rgba(64, 10, 12, 0.55) 0%, rgba(6, 3, 4, 0.95) 72%);
  animation: rc-ink calc(1.6s * var(--motion-duration-scale, 1)) ease-out both;
}
@keyframes rc-ink { 0% { opacity: 0; scale: 1.5; } 20% { opacity: 1; scale: 1; } 100% { opacity: 1; } }
.rc-ash i {
  position: absolute; top: 18%; width: 4px; height: 4px; border-radius: 50%;
  background: #c9b9a6; opacity: 0; animation: rc-ash linear forwards;
}
@keyframes rc-ash { 0% { opacity: 0; transform: translateY(0); } 20% { opacity: .8; } 100% { opacity: 0; transform: translateY(34vh); } }

/* 低画质 / 减弱动画：只保留静态大字 */
:global(html.fx-low) :is(.boss-entrance-ring, .rc-motes, .rc-ash, .rc-shock, .rc-scroll, .rc-ink, .victory-ray) { display: none; }
:global(html.fx-low) :is(.boss-entrance, .result-cinematic, .result-cinematic-text, .boss-entrance strong) { animation: none; opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) {
  :is(.boss-entrance, .boss-entrance-ring, .boss-entrance strong, .result-cinematic, .result-cinematic-text, .victory-ray, .rc-shock, .rc-scroll, .rc-ink, .rc-motes i, .rc-ash i) { animation: none; opacity: 1; transform: none; }
  :is(.boss-entrance-ring, .rc-motes, .rc-ash, .rc-shock) { display: none; }
}
</style>
