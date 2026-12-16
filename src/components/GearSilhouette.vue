<template>
  <section class="gear-map" :aria-label="`${member.name}的装备`">
    <header><strong>{{ member.name }}</strong><span>已穿戴 {{ filled }} / {{ nodes.length }}</span></header>
    <div class="chart">
      <svg class="figure" viewBox="0 0 400 540" aria-hidden="true">
        <g class="halo" fill="none" stroke="currentColor">
          <circle cx="200" cy="156" r="106" stroke-dasharray="1 5" stroke-width="3"/>
          <circle cx="200" cy="156" r="100"/>
          <circle cx="200" cy="156" r="85" stroke-dasharray="55 12"/>
          <path d="M200 32 320 156 200 280 80 156Z M200 12V525" opacity=".5"/>
          <ellipse cx="200" cy="503" rx="110" ry="18"/>
          <ellipse cx="200" cy="503" rx="90" ry="12" stroke-dasharray="24 5"/>
        </g>
        <!-- 立绘只保留原始透明轮廓，不拉伸人物，也不重绘服饰。 -->
        <image v-if="portrait" :key="portrait" :href="portrait" class="silhouette"
          x="40" y="30" width="320" height="480" preserveAspectRatio="xMidYMid meet"
          @error="failed.add($event.target.getAttribute('href'))" />
        <text v-else x="200" y="265" text-anchor="middle" fill="#b5cfc9" font-size="16">暂无角色立绘</text>
        <g v-for="node in nodes" :key="node.slot" :class="['guide',{active:node.item,lit:focus===node.slot}]">
          <path :d="node.line" fill="none" stroke="currentColor"/>
          <circle :cx="node.x" :cy="node.y" r="4" fill="#10222a" stroke="currentColor"/>
          <circle :cx="node.x" :cy="node.y" r="1.5" fill="currentColor"/>
        </g>
      </svg>
      <button v-for="node in nodes" :key="node.slot" type="button" :data-slot="node.slot"
        class="socket" :class="{empty: !node.item, lit: focus===node.slot}"
        :style="{gridRow:node.row,gridColumn:node.column,'--tint':node.tint}"
        :title="node.description" :aria-label="node.description + '，点击换装'"
        @focus="focus=node.slot" @mouseenter="focus=node.slot" @click="select(node.slot)">
        <span class="frame">
          <slot name="art" :item="node.item" :slot-key="node.slot" :sources="node.sources">
            <img v-if="node.sources[0]" :key="node.sources[0]" :src="node.sources[0]" alt="" @error="failed.add(node.sources[0])" />
            <span v-else aria-hidden="true">{{ node.label[0] }}</span>
          </slot>
          <b v-if="node.item?.enhanceLevel">+{{ node.item.enhanceLevel }}</b>
          <i v-if="node.item?.locked" aria-label="已锁定">锁</i>
        </span>
        <span class="label">{{ node.label }}</span>
      </button>
    </div>
    <footer aria-live="polite">
      <template v-if="current?.item">
        <div><strong :style="{color:current.tint}">{{ current.item.name }}</strong>
          <small>{{ current.label }} · 评分 {{ formatEquipmentScore(current.item) }}{{ current.item.locked ? ' · 已锁定' : '' }}</small>
        </div>
        <button type="button" @click="emit('detail',current.slot)">详情</button>
      </template>
      <span v-else>{{ current ? current.label+' · 未穿戴' : '点击部位选择装备' }}</span>
    </footer>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { gearSlotNames } from '../plugins/gearCollection.js'
import { getCharacterAvatar } from '../plugins/characters.js'
import { getHeroDisplaySkin, isHero, getMemberGender } from '../plugins/heroArt.js'
import { portraitAnchors } from '../plugins/gearPose.js'
import { equipmentArtSources } from '../plugins/workshopMedia.js'
import { getIconUrl } from '../plugins/icons.js'
import { formatEquipmentScore } from '../plugins/buildSystem.js'

const props = defineProps({member:{type:Object,required:true}})
const emit = defineEmits(['select','detail'])
const colors = {common:'#d6dce2',uncommon:'#85dca6',rare:'#72bfff',epic:'#d69dff',legendary:'#ffd275',mythic:'#ff8b71'}
const icons = {ring1:'ring',ring2:'ring',hands:'wrist'}
const failed = reactive(new Set())
const skin = computed(()=>getHeroDisplaySkin(props.member))
const gender = computed(()=>getMemberGender(props.member))
const portrait = computed(()=>{
  const member=props.member
  const sources=[getCharacterAvatar(member)]
  if (isHero(member)) {
    const base=`${import.meta.env.BASE_URL}heroes/s1/${member.templateId || member.id}/`
    sources.push(`${base}${skin.value+1}-portrait.webp`, `${base}1-portrait.webp`)
  }
  return sources.find(src=>src && !failed.has(src))
})
const anchors = computed(()=>portraitAnchors(props.member.templateId || props.member.id, skin.value))
const focus = ref('')
const nodes = computed(()=>anchors.value.map(([slot,x,y],index)=>{
  const right = index%2 === 1
  const row = Math.floor(index/2)+1
  const startY = (row-.5)*90
  const item = props.member.equippedArtifacts?.[slot]
  const label = gearSlotNames[slot]
  const sources = [...equipmentArtSources(item, slot, gender.value), getIconUrl(`reward_eq_${icons[slot]||slot}.png`)]
    .filter(src=>src && !failed.has(src))
  return {slot,x,y,row,column:right?3:1,item,label,sources,
    line:`M${right?335:65} ${startY} H${right?316:84} L${x} ${y}`,
    tint:item ? colors[item.rarity||item.quality] || colors.common : '#9db4b4',
    description:`${label}：${item ? item.name + (item.enhanceLevel ? ` +${item.enhanceLevel}` : '') : '未穿戴'}`}
}))
const filled = computed(()=>nodes.value.filter(n=>n.item).length)
const current = computed(()=>nodes.value.find(n=>n.slot===focus.value) || nodes.value.find(n=>n.item))
watch(()=>props.member.id,()=>{focus.value=''})
function select(slot){
  focus.value=slot
  emit('select',slot)
}
</script>

<style scoped>
.gear-map{width:100%;max-width:470px;margin:10px auto 0;box-sizing:border-box;container-type:inline-size;border:1px solid #9e895c80;border-radius:14px;background:#0c1b23;color:#e7e3cb;overflow:hidden;box-shadow:inset 0 0 28px #020c1455}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;font-size:13px;color:#aec7c7;background:#0f232b}
header{border-bottom:1px solid #bda06945}header strong{color:#efcf91;font-size:16px;letter-spacing:.12em}
.chart{display:grid;position:relative;isolation:isolate;grid-template-columns:23% 54% 23%;grid-template-rows:repeat(6,1fr);height:clamp(414px,135cqw,580px);background:radial-gradient(ellipse at 50% 32%,#487773 0%,#22434a 33%,transparent 68%),linear-gradient(#0b1a23,#102934 80%,#12232b)}
.figure{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1}
.halo{color:#dec993;opacity:.4}
.silhouette{filter:brightness(0) invert(5%) drop-shadow(0 0 1px #b9fff0) drop-shadow(0 0 6px #77d7bf85)}
.guide{color:#8fb1ae;opacity:.72;stroke-width:1.3}.guide.active{color:#f0cc86;opacity:1}.guide.lit{color:#fff2c2;stroke-width:2.3;opacity:1}
.socket{appearance:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;align-self:stretch;min-width:0;padding:0;border:none;background:none;color:var(--tint);font:inherit;cursor:pointer;touch-action:manipulation}
.frame{position:relative;display:grid;place-items:center;width:clamp(42px,14cqw,64px);aspect-ratio:1;box-sizing:border-box;border-radius:10px;border:1px solid currentColor;box-shadow:inset 0 0 14px #0009,0 2px 7px #03121a;background:linear-gradient(145deg,#28414c,#101e29)}
.frame::before{content:'';position:absolute;inset:3px;border:1px solid currentColor;opacity:.35;border-radius:7px}
.empty .frame{border-style:dashed;background:#0a1b25;box-shadow:none}.empty .frame::before{display:none}
.frame :deep(img){display:block;width:84%;height:84%;object-fit:contain}.empty img{opacity:.54;filter:grayscale(1)}
.label{font-size:clamp(12px,3.6cqw,14px);line-height:1.25;letter-spacing:.08em;text-shadow:0 1px 2px #000}
.socket.lit .frame,.socket:focus-visible .frame{border-color:#f5d79a;box-shadow:0 0 12px #efc67470}.socket:focus-visible{outline:1px solid #f5d79a;outline-offset:-2px}
.frame b,.frame i{position:absolute;padding:0 3px;border-radius:4px;font:600 11px/15px sans-serif;background:#0a121cf2;color:#ffe6a3}.frame b{bottom:-2px;right:-3px}.frame i{top:-3px;left:-3px}
footer{min-height:44px;box-sizing:content-box;border-top:1px solid #bda06945}footer div{min-width:0;overflow-wrap:anywhere}footer small{display:block;font-size:12px;margin-top:3px}footer button{flex:none;padding:9px 14px;border:1px solid #b79c66;background:#27343a;color:#f3d599;border-radius:7px;cursor:pointer}
</style>
