<script setup>
import {computed,ref,watch,onBeforeUnmount} from 'vue'
import CastSequence from '../components/CastSequence.vue'
import {heroBaseAt,HERO_REALMS} from '../plugins/heroProgression.js'
import {castProfile,originalCastUrl,castArt,frameCount,rageDuration,warmCast,SKILL_MOTION_SCALE} from '../plugins/skillCasts.js'
import {mediaFile} from '../plugins/workshopMedia.js'
import {schoolEffects} from '../plugins/battlePresentation.js'
import {playFxAt} from '../effects/meleeFx.js'
import {stats,catalog,valueOf} from './catalog.js'
import {optionName} from './labels.js'
const props=defineProps({item:Object,draft:Object})
defineEmits(['pick'])
const level=ref(30), metric=ref('attack'),skin=ref(1),frame=ref(0),now=ref(0),sound=ref(false),target=ref(null),msg=ref('')
const keys=['attack','health','defense','speed']
const values=computed(()=>Object.fromEntries(props.item.fields.map(f=>[f.path,valueOf(props.draft,f)])))
const hero=computed(()=>props.item.hero)
function artPath(id,skin,kind){
  const b=props.draft.$media?.[`hero/${id}/${skin}/${kind}`]
  return b?mediaFile(b.file):`/heroes/s1/${id}/${skin}-${kind}.webp`
}
const preview=computed(()=>{
  const id=art.value,b=props.draft.$media?.[`cast/${id}`],s=props.draft.$media?.[`sound/${id}`]
  return {profile:castProfile(id,b),src:b?mediaFile(b.file):originalCastUrl(id),sound:s?mediaFile(s.file):originalCastUrl(id,true)}
})
const art=computed(()=>castArt[values.value.animation]?values.value.animation:null)
const duration=computed(()=>props.item.group==='rage'?rageDuration(props.draft):(Number(values.value.durationMs)||1500)*SKILL_MOTION_SCALE)
const frames=computed(()=>frameCount(castArt[art.value]||{}))
const points=computed(()=>Array.from({length:60},(_,i)=>stat(metric.value,i+1)))
const y=n=>104-94*n/Math.max(1,points.value.at(-1))
const line=computed(()=>points.value.map((n,i)=>`${i*300/59},${y(n)}`).join(' '))
function stat(k,lv){return heroBaseAt(Number(values.value[k])||0,Number(values.value[k+'Growth'])||1,lv)}
const hits=computed(()=>{
  const {row}=props.item
  if(values.value.hitFx!=='auto')return [values.value.hitFx]
  const list=schoolEffects(hero.value,{skillName:row.name,kind:'hit'})
  return list.length?list:['slash']
})
let controller,token=0
function stop(){token++;now.value=0;controller?.abort()}
async function playCast(){
  stop();msg.value=''
  const id=token
  try {
    await warmCast(art.value,preview.value.src).decode()
    if(id===token) now.value=performance.now()
  } catch {msg.value='演出资源加载失败'}
}
function playHit(){
  controller?.abort();controller=new AbortController()
  const el=target.value
  hits.value.forEach((key,i)=>playFxAt(el,key,{x:el.clientWidth*.59,y:el.clientHeight*.5},{size:el.clientHeight*1.1,delay:i*65,signal:controller.signal}).catch(()=>{msg.value='特效加载失败'}))
}
watch([()=>props.item.key,art,()=>props.draft.$media],()=>{stop();skin.value=1;frame.value=art.value?preview.value.profile.impact:0;msg.value=''}, {immediate:true})
onBeforeUnmount(stop)
</script>
<template>
  <section class="panel inspector">
    <template v-if="item.group==='heroes'">
      <div class="portrait">
        <div class="seal">{{values.profession}}</div>
        <img :src="artPath(hero,skin,'portrait')" :alt="values.name">
        <div class="skins"><button v-for="n in 3" :key="n" :class="{selected:skin===n}" @click="skin=n">外观 {{n}}</button></div>
      </div>
      <div class="pad">
        <h3>成长预览 <span>Lv. {{level}} · {{HERO_REALMS[Math.floor((level-1)/6)]}}</span></h3>
        <input class="range" type="range" min="1" max="60" aria-label="预览等级" v-model.number="level">
        <div class="metrics"><button v-for="k in keys" :class="{selected:metric===k}" :key="k" @click="metric=k">{{stats[k]}}<b>{{stat(k,level).toLocaleString()}}</b></button></div>
        <svg class="chart" viewBox="0 0 300 112" preserveAspectRatio="none" role="img" :aria-label="stats[metric]+'成长曲线'">
          <defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#23c6a0" stop-opacity=".33"/><stop offset="1" stop-color="#23c6a0" stop-opacity=".02"/></linearGradient></defs>
          <path d="M0 12h300M0 42h300M0 72h300M0 104h300" stroke="#d9e5e4" stroke-dasharray="3 4"/>
          <polygon :points="'0,104 '+line+' 300,104'" fill="url(#fill)"/><polyline :points="line" stroke="#0b937e" fill="none" stroke-width="2.5"/>
          <g :transform="`translate(${(level-1)*300/59},0)`"><path d="M0 0v104" stroke="#60b5ac" stroke-dasharray="3 3"/><circle :cy="y(points[level-1])" r="4" stroke="white" fill="#098574"/></g>
        </svg>
        <div class="between faint"><span>Lv.1</span><span>{{stats[metric]}} · 基础值</span><span>Lv.60</span></div>
      </div>
    </template>
    <div v-else-if="['skills','rage'].includes(item.group)" class="pad">
      <h3>演出预览 <span v-if="art">{{frames}} 帧 · {{duration}} ms</span></h3>
      <p v-if="item.group==='rage'">时长随十招元婴动画的平均时长 × 1.5 自动调整。</p>
      <div v-if="art" class="player hit preview-field">
        <div data-battle-actor="hero"><div class="preview-actor unit-art"><img :src="artPath(hero,1,'arena')" alt=""></div></div>
        <div data-battle-actor="target"><div class="preview-actor unit-art"><img :src="castArt[art].support?'/heroes/s1/shen-zhaoxue/1-arena.webp':'/training-pillar.svg'" alt="目标"></div></div>
        <CastSequence :key="preview.src+now" :preview="preview" :art="art" attacker-id="hero" defender-id="target" :duration="duration" :started-at="now" :scrub="now?undefined:frame" :sound="sound && !!now" @end="now=0"/>
      </div>
      <template v-if="art">
        <input type="range" aria-label="逐帧查看" class="range" v-model.number="frame" min="0" :max="frames-1" @input="stop">
        <div class="between faint"><span>第 {{frame+1}} 帧</span><button class="link" @click="stop();frame=preview.profile.impact">命中 {{ Math.round(duration*preview.profile.impact/frames) }} ms</button></div>
        <div class="between space"><button class="primary" @click="playCast">▶ 播放演出</button><label><input type="checkbox" v-model="sound"> 音效</label></div>
      </template>
      <p v-else class="hint">使用常规战斗动作。</p>
      <template v-if="!art && item.group==='skills'">
      <h3 class="space">命中特效 <span>{{hits.map(optionName).join(' / ')}}</span></h3>
      <div class="player hit" ref="target"><img src="/training-pillar.svg" alt="演武木桩"></div>
      <button class="secondary wide" @click="playHit">▶ 试放命中特效</button>
      </template>
      <p v-if="msg">{{msg}}</p>
      <p class="hint" v-if="values.damagePercent || item.row.effect?.damagePercent">100 攻击的基础直伤：<b>{{+((values.damagePercent??values.a)*100).toFixed(2)}}</b>，未计防御、剑痕和其他修正。</p>
    </div>
    <div v-else class="pad">
      <h3>配置参考</h3>
      <img v-if="hero" class="ref-art" :src="artPath(hero,1,'card')">
      <img v-if="item.row.image" class="ref-art" :src="item.row.image">
      <p v-if="item.row.trigger">{{item.row.trigger}}</p>
      <p v-if="item.row.pieces">部位：{{item.row.pieces.join(' · ')}}</p>
      <p v-if="item.row.stat">对应属性：{{stats[item.row.stat]||item.row.stat}}</p>
      <p v-if="item.group==='passives'">{{item.fields.length>1?'效果参数参与实战，调整后请同步修改文案。':'此项为机制型被动，可编辑文案。'}}触发条件由战斗脚本控制。</p>
      <p v-if="item.group==='growth'">各级升级所需经验</p>
      <div v-if="item.group==='growth'"><p v-for="lv in [1,6,12,18,24,30,36,42,48,54,60]" :key="lv" class="between">Lv.{{lv}} <b>{{Math.floor(values.xpBase*values.xpGrowth**(lv-1)).toLocaleString()}}</b></p></div>
      <div v-if="['quality','pets'].includes(item.group)"><p v-for="it in catalog[item.group]" :key="it.key" class="between">{{it.title}} <b>{{valueOf(draft,it.fields.find(f=>f.path==='weight'))}} 权重</b></p></div>
      <p class="hint">{{item.key}} · {{item.fields.length}} 个字段</p>
      <div v-for="f in item.fields" :key="f.key" class="ref-field"><code>{{f.path}}</code><small>原始值：{{f.initial}}</small></div>
    </div>
  </section>
</template>
