<template>
  <div ref="stage" class="hero-finish" :class="[theme.id, { still: simple, preview, ultimate, remote: remoteTarget }]" :style="{ '--ink': theme.ink }" aria-hidden="true">
    <div class="scroll">
      <div class="sky"></div>
      <div class="orbit"></div>
      <div v-if="ultimate && !simple" class="celestial-ring"><i v-for="n in 24" :key="n" :style="{rotate:`${n*15}deg`}"></i></div>
      <div class="rays"><i v-for="n in 12" :key="n" :style="{'--angle': `${30*n}deg`, '--lag': `${(n%4)*55}ms`}"></i></div>
      <div v-if="portrait" class="hero"><img v-show="!ready" :src="portrait" alt="" style="width:100%;height:100%;object-fit:contain"/><HeroMotionLayer v-if="profile && !simple" :idle-profile="profile" @ready="ready=$event"/></div>
      <div v-if="remoteTarget" class="target-card">
        <div class="target-label">{{ targetName || '敌方首领' }}</div>
        <img v-if="targetPortrait" :src="targetPortrait" alt="" class="target-art" />
        <div v-else class="target-placeholder">敌</div>
      </div>
      <img v-if="pet" class="pet" :src="pet" alt="" />
      <div ref="fx" class="burst"></div>
      <div class="brush"></div>
      <div class="copy">
        <div class="credit"><span>{{ theme.seal }}</span>{{ name }}<small v-if="count">{{ count }}</small></div>
        <strong>{{ ultimate ? skill : theme.title }}</strong>
        <div class="skill">{{ ultimate ? ultimates[heroId]?.effect : skill || theme.school }}<b v-if="damage"> · {{ formatNumber(damage) }}</b></div>
        <div class="boss">{{ ultimate ? '满怒 · 大招释放' : signature ? '绝式施展' : '五式连放' }}</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { playFxAt, warmBattleFx } from '../effects/meleeFx.js'
import { formatNumber } from '../utils/formatNumber.js'
import HeroMotionLayer from './HeroMotionLayer.vue'
import {getHeroMotionProfile} from '../plugins/heroMotion.js'
import { ultimates } from '../plugins/rage.js'

const themes = {
  'shen-zhaoxue': { id: 'frost', title: '一剑霜天', seal: '劍', school: '御剑', ink: '#8ce8ff', fx: ['boundlessSword','frostShatter'] },
  'zhu-hongling': { id: 'fire', title: '万灯焚夜', seal: '符', school: '火符', ink: '#ff9452', fx: ['flames','vortex'] },
  'wen-qingheng': { id: 'leaf', title: '青莲渡厄', seal: '藥', school: '药术', ink: '#79f1ba', fx: ['vines','waves'] },
  'pei-zhenyue': { id: 'earth', title: '山河镇魄', seal: '嶽', school: '镇岳', ink: '#ffd784', fx: ['mountainBreak','quakeStomp'] },
  'xie-guanxing': { id: 'star', title: '星落九霄', seal: '陣', school: '星阵', ink: '#c8a3ff', fx: ['hexagram','star'] },
}
const props = defineProps({ heroId: String, portrait: String, name: String, skill: String, ultimate: Boolean, signature: Boolean, damage: Number, count: String, quality: String, pet: String, preview: Boolean, speed: {type:Number, default:1}, remoteTarget: Boolean, targetName: String, targetPortrait: String })
const emit = defineEmits(['done'])
const profile=computed(()=>getHeroMotionProfile(props.portrait))
const ready=ref(false)
const theme = computed(() => themes[props.heroId] || themes['shen-zhaoxue'])
const simple = props.quality === 'low' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
const fx = ref(null)
const stage = ref(null)
const controller = new AbortController()
let timer
function finish() { controller.abort(); emit('done') }
function visibility() { if (document.hidden) finish() }
onMounted(() => {
  for (const animation of stage.value.getAnimations({subtree:true})) animation.playbackRate = props.speed
  timer = setTimeout(finish, (simple ? 1450 : 2450) / props.speed)
  document.addEventListener('visibilitychange', visibility)
  if (simple) return
  const { width, height } = fx.value.getBoundingClientRect()
  const size = Math.min(width * .98, height * 1.25)
  const sheets = props.ultimate ? ultimates[props.heroId].fx : theme.value.fx
  warmBattleFx(sheets)
  sheets.forEach((name, i) => {
    const x = width * (i ? .55 : .38)
    const y = height * (theme.value.id === 'earth' ? .72 : .51)
    playFxAt(fx.value, name, { x, y }, { size: size * (i ? .62 : 1), delay: (255 + i * 335) / props.speed, signal: controller.signal }).catch(() => {})
  })
})
onBeforeUnmount(() => {
  controller.abort()
  clearTimeout(timer)
  document.removeEventListener('visibilitychange', visibility)
})
</script>

<style scoped>
.hero-finish { position: fixed; inset: 0; display: grid; place-items: center; z-index: 100100; pointer-events: none; background: radial-gradient(ellipse,#040c1466,#030810da); animation: veil 2.43s both; }
.scroll { width: min(100%,1220px); height: min(76dvh,640px); isolation: isolate; position: relative; overflow: hidden; background: #08141b; color: var(--ink); animation: cut 2.4s both; }
.sky,.burst,.rays { position: absolute; inset: 0; }
.sky { background: radial-gradient(circle at 36% 44%,color-mix(in srgb,var(--ink) 57%,transparent),transparent 47%),linear-gradient(115deg,#08131a22 25%,#071118ed 68%),url('/jade-valley.webp') center/cover; }
.orbit { position:absolute; left:34%; top:50%; translate:-50% -50%; width:min(85vw,69dvh); aspect-ratio:1; background:url('/astrolabe.svg') center/contain no-repeat; mix-blend-mode:screen; animation: orbit 2.5s ease-out both; }
.rays { left:34%; top:50%; width:0; height:0; }
.rays i { position:absolute; width:clamp(4px,1vw,10px); height: min(32dvh,28vw); background:linear-gradient(white,currentColor 28%,transparent); transform-origin:50% 100%; bottom:0; clip-path:polygon(50% 0,100% 30%,50% 100%,0 30%); animation: ray 1.6s var(--lag) both; }
.fire .rays i { width:24px; clip-path:polygon(40% 0,100% 52%,58% 100%,0 60%); }
.leaf .rays i { width: 9vw; border-radius: 100% 0; clip-path:none; opacity:.6; }
.earth .rays i { width:5vw; clip-path:polygon(10% 0,80% 20%,100% 90%,30% 100%); }
.star .rays i { width:3vw; clip-path:polygon(50% 0,60% 13%,100% 16%,60% 19%,50% 34%,40% 19%,0 16%,40% 13%); }
.hero { position:absolute; width:70%; height:115%; left:-2%; bottom:-16%; object-fit:contain; object-position:50% 5%; filter:drop-shadow(0 0 13px #0009); mask-image:linear-gradient(90deg,transparent,#000 20% 77%,transparent); animation: arrive 2.45s both; }
.remote .hero { width:54%; left:-4%; }
.target-card { position:absolute; right:3%; top:10%; width:34%; height:78%; border:1px solid color-mix(in srgb,var(--ink) 65%,white 8%); border-radius:18px; overflow:hidden; background:linear-gradient(180deg,#0c1720aa,#03070bd9); box-shadow:inset 0 0 38px #0009,0 0 30px color-mix(in srgb,var(--ink) 36%,transparent); animation: target-arrive 2.45s both; }
.target-card::after { content:''; position:absolute; inset:0; background:linear-gradient(180deg,transparent 45%,#02060cbb 100%); pointer-events:none; }
.target-art { position:absolute; inset:4% 4% 0; width:92%; height:92%; object-fit:contain; object-position:center bottom; filter:drop-shadow(0 0 18px var(--ink)); }
.target-label { position:absolute; z-index:2; left:10px; right:10px; bottom:10px; padding:5px 8px; text-align:center; color:#fff1c5; font:700 clamp(13px,2vw,24px)/1.2 'STKaiti','KaiTi',serif; letter-spacing:.12em; text-shadow:0 2px 7px #000; background:linear-gradient(90deg,transparent,#02060ccc,transparent); }
.target-placeholder { display:grid; place-items:center; height:100%; color:var(--ink); font-size:clamp(72px,12vw,170px); font-weight:900; text-shadow:0 0 25px var(--ink); }
.pet { position:absolute; height:36%; width:27%; left:4%; bottom:2%; object-fit:contain; animation: arrive 1.7s both; }
.burst { mix-blend-mode: screen; opacity:.79; }
.brush { position:absolute; width:145%; height:5px; top:53%; left:-22%; rotate:-13deg; background:linear-gradient(90deg,transparent,currentColor 22%,white 64%,transparent); box-shadow:0 0 26px 7px currentColor; animation: strike .61s .31s both; }
.earth .brush { rotate:0deg; top:70%; }
.star .brush { rotate:-49deg; }
.ultimate .sky { box-shadow:inset 0 0 70px var(--ink); }
.ultimate .copy strong { color:#fff2bc; text-shadow:0 3px 5px #08141b,0 0 23px var(--ink); }
.ultimate .boss { color:#ffe0a0; letter-spacing:.28em; border-color:currentColor; }
.celestial-ring { position:absolute; top:50%; left:34%; translate:-50% -50%; width:min(75vw,60dvh); aspect-ratio:1; border-radius:50%; border:3px double #ffdf93; box-shadow:inset 0 0 30px currentColor,0 0 25px currentColor; animation:converge 2.35s both; }
.celestial-ring i { position:absolute; left:49%; bottom:50%; width:2%; height:62%; transform-origin:50% 100%; background:linear-gradient(#fff8d4,currentColor 14%,transparent 30%); clip-path:polygon(50% 0,100% 13%,50% 30%,0 13%); }
.celestial-ring i:nth-child(3n) { height:73%; width:3%; }
@keyframes converge { 0% {opacity:0; transform:scale(2) rotate(110deg)} 32% {opacity:1;transform:scale(.92) rotate(25deg)} 78% {opacity:.9;transform:scale(1.08)} 100% {opacity:0;transform:scale(1.6) rotate(-25deg)} }
.copy { position:absolute; right:5%; top:50%; translate:0 -50%; text-align:right; line-height:1.3; font-family:'STKaiti','KaiTi',serif; text-shadow:0 2px 7px #000,0 0 23px #000; animation: stamp .44s .43s both; }
.remote .copy { right:39%; max-width:34%; }
.credit { display:flex; justify-content:flex-end; align-items:center; gap:10px; color:#fff3cf; font-size:clamp(18px,2.4vw,34px); letter-spacing:.15em; }
.credit span,.credit small { padding:3px 5px; background:#9d3628; border:1px solid #ffcd92; font-size:.68em; letter-spacing:.06em; }
.credit small { background:#09191e; color:#efc788; }
.copy strong { display:block; font-size:clamp(37px,7.3vw,94px); font-weight:900; margin:.12em 0; transform:skew(-7deg); }
.skill { font-size:clamp(18px,2.6vw,34px); color:#fff1c5; }
.boss { margin-top:14px; border-top:1px solid #e7c58a88; padding-top:12px; letter-spacing:.13em; color:#f5eaca; font-size:clamp(15px,2vw,24px); }
@media (max-aspect-ratio: 1/1) {
  .scroll { height:min(79dvh,750px); }
  .hero { width:110%; height:83%; bottom:7%; left:-10%; mask-image:linear-gradient(black 54%,transparent 94%); }
  .copy { top:auto; bottom:10%; translate:none; right:8%; }
  .copy strong { font-size:12.5vw; }
  .orbit,.rays,.celestial-ring { top:34%; left:42%; }
  .pet { bottom:32%; }
  .remote .hero { width:96%; height:66%; left:-12%; bottom:18%; }
  .remote .target-card { right:4%; top:8%; width:43%; height:54%; }
  .remote .copy { right:7%; bottom:7%; top:auto; max-width:88%; }
}
@keyframes veil { 0%,100% { opacity:0 } 10%,85% { opacity:1 } }
@keyframes cut { 0%,100% {clip-path:polygon(0 59%,100% 39%,100% 39%,0 59%)} 17%,86% {clip-path:polygon(0 9%,100% 0,100% 91%,0 100%)} }
@keyframes orbit { from {transform:scale(.54) rotate(-80deg)} to {transform:scale(1.17) rotate(45deg)} }
@keyframes ray { 0% {transform:rotate(var(--angle)) scale(.08);opacity:0} 48% {opacity:.86} 100% {transform:rotate(var(--angle)) scale(1.65) translateY(-32%);opacity:0} }
@keyframes arrive { 0% {transform:translateX(-32%);opacity:0} 20%,100% {transform:none;opacity:1} }
@keyframes target-arrive { 0% { transform:translateX(20%); opacity:0 } 20%,100% { transform:none; opacity:1 } }
@keyframes stamp { from {transform:scale(1.45);opacity:0} 65% {transform:scale(.96);opacity:1} to {transform:none} }
@keyframes strike { 0% {scale:0 0} 27% {scale:1 1;opacity:.92} 100% {scale:1 0;opacity:0} }
.still,.still * { animation:none; }
.still :is(.orbit,.rays,.brush,.burst) { display:none; }
</style>
