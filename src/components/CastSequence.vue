<template>
  <canvas ref="canvas" class="cast-sequence" :data-art="art" aria-hidden="true" />
</template>
<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { castArt, frameCount, warmCast, SKILL_MOTION_SCALE, originalCastUrl } from '../plugins/skillCasts.js'
import { mediaUrl } from '../plugins/workshopMedia.js'
import { castAnchor, castLayers, paintCast } from '../effects/castChoreo.js'
import { hitFlash, knockback } from '../effects/meleeFx.js'

const props = defineProps({ art:String, startedAt:Number, duration:Number, sound:Boolean, scrub:Number, preview:Object,
  attackerId:[String,Number], defenderId:[String,Number], targets:Array, impactIndex:Number })
const emit = defineEmits(['end'])
const canvas = ref(null)
const profile = props.preview?.profile || castArt[props.art]
const frames = frameCount(profile)
let anchors = []
let raf, audio, img, layers, source, target, observer, last = -1, decoded = false
const reactions = []

function release() {
  source?.classList.remove('casting-pose')
  audio?.pause()
  cancelAnimationFrame(raf)
}
function render() {
  const el=canvas.value
  if(!el)return
  const scrub=props.scrub!=null
  const p=scrub?props.scrub/frames:Math.max(0,(performance.now()-props.startedAt)/props.duration)
  if(p>=1){release();el.style.opacity=0;emit('end');return}
  if(!scrub)raf=requestAnimationFrame(render)
  if(!decoded)return
  const field=el.parentElement
  if(!field.contains(source)||!field.contains(target)){
    source?.classList.remove('casting-pose')
    source=castAnchor(field,props.attackerId)
    target=castAnchor(field,props.defenderId)
    anchors=(props.targets || [{id:props.defenderId,kind:profile.support?'cast':'hit'}]).map(({id,kind})=>({el:castAnchor(field,id),kind})).filter(a=>a.el)
  }
  if(!source||!target)return
  const i=Math.floor(p*frames)
  if(i!==last){layers.forEach(layer=>layer.update(img,i));last=i}
  if(paintCast(el,layers,source,target,profile,p,props.art,anchors)){
    source.classList.toggle('casting-pose',p<.96)
  }
}
onMounted(()=>{
  layers=castLayers(profile.split,props.art==='shuangtian' && !profile.custom)
  img=warmCast(props.art,props.preview?.src)
  img.decode().then(()=>{decoded=true;if(props.scrub!=null)render()}).catch(()=>{})
  if(props.scrub!=null){
    observer=new ResizeObserver(render);observer.observe(canvas.value)
  }else{
    if(props.sound){
      audio=new Audio(props.preview?.sound || mediaUrl(`sound/${props.art}`,originalCastUrl(props.art,true)))
      audio.playbackRate=Math.min(4,frames*1000/32/props.duration);audio.volume=.55
      audio.play().catch(()=>{})
    }
    render()
  }
})
watch(()=>props.scrub, i=>{if(i!=null)render()})
watch(()=>props.sound, v=>{if(!v)audio?.pause()})
watch(()=>props.impactIndex, index=>{
  if(index<0||!source)return
  const hits=profile.interval ? anchors.slice(index,index+1) : anchors
  for(const {el,kind} of hits){
    if(kind!=='hit'||el===source)continue
    const direction=el.getBoundingClientRect().left>=source.getBoundingClientRect().left?1:-1
    const distance={huifeng:17,chuanshuang:22,baidengfen:13,fenglu:6,kouguan:21,shuangtian:25,xinghe:8}[props.art]??12
    reactions.push(knockback(el,{direction,distance,duration:Math.min(260*SKILL_MOTION_SCALE,props.duration*.2)}),
      hitFlash(el,{duration:150*SKILL_MOTION_SCALE}))
  }
})
onBeforeUnmount(()=>{release();observer?.disconnect();reactions.forEach(a=>a?.cancel())})
</script>
<style>
.cast-sequence{position:absolute;inset:0;width:100%;height:100%;z-index:13;pointer-events:none}
.casting-pose.unit-art,.casting-pose.medallion .avatar-wrap,.casting-pose.preview-actor img{opacity:0!important;animation:none!important}
</style>
