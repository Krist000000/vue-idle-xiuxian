<template>
  <div class="ultimate-prelude" :style="{ '--prelude-duration': `${ULTIMATE_PRELUDE_MS / speed}ms` }" role="status" :aria-label="`${name}大招准备`">
    <div class="prelude-frame">
      <video :src="preludeUrl(heroId)" autoplay muted playsinline preload="auto"
        @loadedmetadata="syncRate" @playing.once="emit('playing')" @ended="emit('done')" @error="emit('done')" />
      <div class="prelude-vignette"></div>
      <div class="prelude-caption"><small>极意将启</small><strong>{{ skill }}</strong><span>{{ name }}</span></div>
      <i class="prelude-line"></i>
    </div>
  </div>
</template>

<script setup>
import { ULTIMATE_PRELUDE_MS } from '../plugins/battlePresentation.js'
import { SKILL_MOTION_SCALE } from '../plugins/skillCasts.js'
import { preludeUrl } from '../plugins/workshopMedia.js'
const props = defineProps({ heroId: String, name: String, skill: String, speed: { type:Number, default:1 } })
const emit = defineEmits(['playing', 'done'])
function syncRate(event) { event.currentTarget.playbackRate = props.speed / SKILL_MOTION_SCALE }
</script>

<style scoped>
.ultimate-prelude{position:fixed;inset:0;z-index:100110;display:grid;place-items:center;pointer-events:none;background:#020914d9;animation:veil 300ms ease-out both}
.prelude-frame{position:relative;width:min(100vw,144vh,1280px);width:min(100vw,144dvh,1280px);aspect-ratio:960/528;overflow:hidden;border-block:1px solid #f4dfae88;box-shadow:0 0 50px #8ad9ff20;background:#07101b;animation:reveal 420ms cubic-bezier(.16,.8,.24,1) both}
video{width:100%;height:100%;display:block;object-fit:contain}
.prelude-vignette{position:absolute;inset:0;background:linear-gradient(90deg,#020914b0 0%,transparent 54%),linear-gradient(0deg,#020914ad,transparent 48%);}
.prelude-caption{position:absolute;left:clamp(18px,7vw,92px);bottom:clamp(18px,6vh,56px);display:flex;flex-direction:column;gap:5px;color:#fff4d2;text-shadow:0 2px 16px #020914;font-family:serif}
.prelude-caption small{font-size:clamp(10px,1.6vw,16px);letter-spacing:.45em;color:#b6eaff}
.prelude-caption strong{font-size:clamp(24px,5vw,60px);letter-spacing:.16em}
.prelude-caption span{font-size:clamp(12px,1.8vw,18px);letter-spacing:.2em;color:#e9ddbf}
.prelude-line{position:absolute;left:0;bottom:0;width:100%;height:2px;background:linear-gradient(90deg,#9fe9ff,#fff1c4);transform-origin:left;animation:run var(--prelude-duration,3.6s) linear both}
@keyframes veil{from{opacity:0}to{opacity:1}}@keyframes reveal{from{opacity:0;transform:scale(.97);filter:brightness(.55)}to{opacity:1;transform:scale(1);filter:brightness(1)}}@keyframes run{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@media(prefers-reduced-motion:reduce){.ultimate-prelude,.prelude-frame,.prelude-line{animation-duration:1ms}}
</style>
