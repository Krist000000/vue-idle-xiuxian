<template>
  <dialog ref="panel" aria-label="装备试穿" @cancel.prevent="emit('close')">
    <header><strong>{{member.name}} · 装备试穿</strong><button @click="emit('close')">取消</button></header>
    <nav v-if="auto">
      <button :class="{lit:preserve}" @click="switchPlan(true)">保留套装与传奇</button>
      <button :class="{lit:!preserve}" @click="switchPlan(false)">允许拆套</button>
    </nav>
    <p v-if="!changes.length">没有符合当前条件的提升，已跳过锁定部位。</p>
    <template v-else>
      <div class="items">
        <div v-for="[slot,item] of changes" :key="slot">
          <small>{{gearSlotNames[slot]}}</small> {{worn[slot]?.name||'空'}} → <b>{{item.name}} +{{item.enhanceLevel||0}}</b>
          <div v-if="getItemRequiredLevel(item)>member.heroProgression.level" class="loss">Lv{{getItemRequiredLevel(item)}} 全效 · 当前属性折算，套装与传奇未生效</div>
          <div v-if="worn[slot]?.locked" class="loss">请先解锁原装备</div>
        </div>
      </div>
      <div v-for="[key,label] of after" :key="key" :class="before.has(key)?'dim':'gain'">{{before.has(key)?'保留':'激活'}} · {{label}}</div>
      <template v-for="[key,label] of before" :key="key"><div v-if="!after.has(key)" class="loss">失去 · {{label}}</div></template>
      <div v-for="text in warnings" :key="text" class="loss">{{text}}</div>
      <section><div v-for="row of stats" :key="row.label">{{row.label}} <b>{{row.from}} → {{row.to}}</b></div></section>
      <small>实战灵力与冷却 · 携队友对练 10 轮。木桩每 3 轮起盾，次轮模拟全队损失 25% 气血（不触发受击）。结果受暴击影响，不掉落、不存档。</small>
      <div v-for="row of reports" :key="row.title" class="report">
        <b>{{row.title}}</b> · 伤害 {{row.damage}} · 有效治疗 {{row.heal}} · 余灵 {{row.spirit}}
        <div>{{row.effects||'未记录到职业装备触发'}}</div>
      </div>
      <p v-if="error" class="loss">{{error}}</p>
      <footer><button @click="compare" :disabled="busy">演武对照</button>
        <button v-if="!auto" @click="lock">{{changes[0][1].locked?'取消备选':'锁为备选'}}</button>
        <button class="lit" :disabled="busy||changes.some(([s])=>worn[s]?.locked)" @click="apply">确认换装</button>
      </footer>
    </template>
  </dialog>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { computePetMultiplier, usePlayerStore } from '../stores/player'
import { gearEffects } from '../plugins/gearPlan'
import { gearSlotNames } from '../plugins/gearCollection'
import { getItemRequiredLevel } from '../plugins/buildSystem'
import { getHeroFinalStats } from '../plugins/heroEquipment'
import { getHeroCombatLoadout } from '../plugins/heroProgression'
import { runGearTrial } from '../composables/useIdleSystem'

const props=defineProps({member:Object, initial:Object, auto:Boolean})
const emit=defineEmits(['close','confirm'])
const store=usePlayerStore(), panel=ref(), preserve=ref(true), plan=ref(props.initial)
const busy=ref(false), reports=ref([]), error=ref('')
onMounted(()=>panel.value.showModal())
const worn=computed(()=>props.member.equippedArtifacts||{})
const changes=computed(()=>Object.entries(plan.value))
const trial=computed(()=>({...props.member,equippedArtifacts:{...worn.value,...plan.value}}))
const before=computed(()=>gearEffects(props.member,worn.value))
const after=computed(()=>gearEffects(props.member,trial.value.equippedArtifacts))
const warnings=computed(()=>{
  const load=getHeroCombatLoadout(trial.value)
  const needed={ 'shen-zhaoxue':['回锋','穿霜'], 'zhu-hongling':['百灯焚'], 'wen-qingheng':['净露','续脉散'], 'pei-zhenyue':['横关','回岩'], 'xie-guanxing':['落枢','定衡'] }
  const missing=(needed[load.id]||[]).filter(name=>!load.actives.some(a=>a.name===name))
  const lines=[]
  if(load.gear.four && missing.length) lines.push(`四件效果缺少主动技：${missing.join('、')}`)
  if(load.id==='zhu-hongling' && load.gear.legendary && load.insights['朱签']==='b') lines.push('武火与双芯铜匣首跳效果不叠加')
  return lines
})
const stats=computed(()=>{
  const a=getHeroFinalStats(props.member,computePetMultiplier), b=getHeroFinalStats(trial.value,computePetMultiplier)
  const labels={attack:'攻击',health:'气血',defense:'防御',speed:'速度',critRate:'暴击',critDamageBoost:'暴伤',healBoost:'治疗',finalDamageBoost:'增伤',finalDamageReduce:'减伤',counterRate:'反击',dodgeRate:'闪避',comboRate:'连击',vampireRate:'吸血'}
  return Object.entries(labels).filter(([key])=>a[key]!==b[key]).map(([key,label])=>{
    const fmt=n=>['attack','health','defense','speed'].includes(key)?Math.round(n||0):`${+((n||0)*100).toFixed(2)}%`
    return {label,from:fmt(a[key]),to:fmt(b[key])}
  })
})
function switchPlan(keep){
  preserve.value=keep
  plan.value=store.previewCharacterGear(props.member.id,keep)
  reports.value=[]
}
function lock(){
  const item=changes.value[0][1]
  item.locked=!item.locked
  store.queueSave()
}
function apply(){emit('confirm',Object.fromEntries(changes.value.map(([s,item])=>[s,item.id])))}
async function compare(){
  busy.value=true; error.value=''
  try { reports.value=[{title:'当前',...await runGearTrial(props.member)},{title:'试穿',...await runGearTrial(trial.value)}] }
  catch(e){error.value=`演武失败：${e.message}`}
  finally {busy.value=false}
}
</script>

<style scoped>
dialog{width:min(460px,94vw);max-height:85dvh;box-sizing:border-box;padding:16px;border-radius:16px;border:1px solid #957b50;background:#102531;color:#e2eee9;line-height:1.65;font-size:14px;overscroll-behavior:contain;margin:auto}
dialog::backdrop{background:#030b13be}header,nav,footer{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
header{color:#ffdf9d;font-size:17px}button{background:#1b3843;color:inherit;border:1px solid #5f8189;border-radius:8px;padding:8px 10px;cursor:pointer}button:disabled{opacity:.45}.lit{background:#e9cd92;color:#132b35}
.items,section,.report{margin:10px 0;padding:9px 12px;border-radius:10px;background:#081a24}section>div{display:flex;justify-content:space-between}small,.dim{color:#acc6ca}.gain,b{color:#87e5ca}.loss{color:#ffb099}footer{position:sticky;bottom:-16px;background:#102531;padding:12px 0}nav{margin-top:10px}
</style>
