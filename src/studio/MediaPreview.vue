<script setup>
import { computed, ref, watch } from 'vue'
import {mediaFile} from '../plugins/workshopMedia.js'
import {builtInIdle,workshopIdle} from '../plugins/heroMotion.js'
import {castProfile,originalCastUrl,warmCast,SKILL_MOTION_SCALE,rageDuration} from '../plugins/skillCasts.js'
import { REWARD_ICON_MAP } from '../plugins/icons.js'
import CastSequence from '../components/CastSequence.vue'
import HeroMotionLayer from '../components/HeroMotionLayer.vue'

const props=defineProps({slot:Object,binding:Object,draft:Object})
const frame=ref(0),now=ref(0),sound=ref(false),error=ref('')
const url=computed(()=>{
  const s=props.slot
  if(props.binding)return mediaFile(props.binding.file)
  if(s.role==='prelude')return `/fx/preludes/${s.hero}.mp4?v=2`
  if(s.art)return originalCastUrl(s.art,s.role==='sound')
  if(s.role==='avatar'){
    const card=props.draft.$media?.[`hero/${s.hero}/${s.skin}/card`]
    return card?mediaFile(card.file):`/heroes/s1/${s.hero}/${s.skin}-card.webp`
  }
  if(s.hero)return `/heroes/s1/${s.hero}/${s.skin}-${s.role.replace('-idle','')}.webp`
  return s.key.startsWith('gear/')?REWARD_ICON_MAP[s.key.slice(5).replace(/@m$/,'')]:''
})
const idle=computed(()=>props.binding?workshopIdle(props.binding,props.slot.role==='portrait-idle'):builtInIdle(url.value))
const cast=computed(()=>{
  const art=props.slot.art
  const audio=props.draft.$media?.[`sound/${art}`]
  return {src:url.value,profile:castProfile(art,props.binding),sound:audio?mediaFile(audio.file):originalCastUrl(art,true)}
})
const duration=computed(()=>props.slot.trial.startsWith('rage:') ? rageDuration(props.draft) : (props.draft[`skills/${props.slot.trial}/durationMs`]??1500)*SKILL_MOTION_SCALE)
const actor=computed(()=>{
  const hero=props.slot.hero
  const b=props.draft.$media?.[`hero/${hero}/1/arena`]
  return b?mediaFile(b.file):`/heroes/s1/${hero}/1-arena.webp`
})
watch(url,()=>{now.value=0;error.value='';if(props.slot.role==='cast')frame.value=cast.value.profile.impact},{immediate:true})
async function play(){
  const src=url.value
  try{await warmCast(props.slot.art,src).decode();if(url.value===src)now.value=performance.now()}
  catch{error.value='图集加载失败，请重新生成'}
}
</script>
<template>
  <div class="media-player" :key="slot.key">
    <template v-if="slot.role==='cast'">
      <div class="player hit preview-field">
        <div data-battle-actor="hero"><div class="preview-actor unit-art"><img :src="actor" alt=""></div></div>
        <div data-battle-actor="target"><div class="preview-actor unit-art"><img :src="cast.profile.support?'/heroes/s1/shen-zhaoxue/1-arena.webp':'/training-pillar.svg'" alt=""></div></div>
        <CastSequence :key="url+now" :preview="cast" :art="slot.art" :duration="duration" attacker-id="hero" defender-id="target" :started-at="now" :scrub="now?undefined:frame" :sound="sound&&!!now" @end="now=0"/>
      </div>
      <input aria-label="逐帧预览" type="range" min="0" :max="slot.frames-1" v-model.number="frame" @input="now=0" class="range">
      <div class="between"><button class="secondary" @click="now?now=0:play()">{{now?'停止':'▶ 播放演出'}}</button><label><input type="checkbox" v-model="sound"> 音效</label><button class="link" @click="now=0;frame=cast.profile.impact">命中 {{Math.round(cast.profile.impact*duration/slot.frames)}} ms</button></div>
      <p class="hint">第 {{frame+1}} / {{slot.frames}} 帧 · 战场动作 {{(duration/1000).toFixed(2)}} 秒</p>
    </template>
    <div v-else-if="slot.frames>1" class="idle-stage"><HeroMotionLayer :key="idle?.src" :idle-profile="idle" bottom /></div>
    <video v-else-if="slot.role==='prelude'" :src="url" controls muted playsinline @loadedmetadata="$event.target.playbackRate=.8"/>
    <audio v-else-if="slot.role==='sound'" :src="url" controls />
    <div v-else class="still-stage checker"><img v-if="url" :src="url" :class="{smallIcon:slot.role==='icon'}" alt="效果预览"><span v-else>原版使用文字或通用标记</span></div>
    <p v-if="error" class="error">{{error}}</p>
  </div>
</template>
<style scoped>
.media-player{min-width:0}.media-player video,.media-player audio{width:100%;max-height:380px}.idle-stage,.still-stage{position:relative;height:clamp(210px,36vh,420px);display:grid;place-items:center;overflow:hidden;border-radius:10px;color:var(--muted)}.idle-stage{background:linear-gradient(#09232a40,#07192489),url('/jade-valley.webp') center/cover}.idle-stage :deep(canvas),.still-stage img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.still-stage .smallIcon{margin:auto;width:128px;height:128px}.player{margin:0 0 10px}.media-player .between{flex-wrap:wrap;font-size:12px}
</style>
