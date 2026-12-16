<template>
  <section v-if="set" class="seek">
    <strong>{{set.name}} · 已收集 {{entry.seen.length}}/4</strong>
    <div>持有 {{held}} 个部位 · 已生效 {{active}} 件 · 本次掉落 Lv{{required}} 全效</div>
    <template v-if="missing.length">
      <label><input type="checkbox" :checked="entry.enabled" @change="change({enabled: !entry.enabled})"> 道影寻缺 {{entry.repeats}}/{{seekLimit}}</label>
      <select aria-label="优先补齐部位" :disabled="!entry.enabled" :value="entry.target" @change="change({target:$event.target.value})">
        <option value="">随机补缺</option>
        <option v-for="slot in missing" :key="slot" :value="slot">优先 · {{gearSlotNames[slot]}}</option>
      </select>
      <small>{{!entry.enabled?'已暂停，保留进度':entry.repeats===seekLimit-1?'下一件重复套装必补缺':'每第 5 件重复道影套装替换为缺件，传奇不计数'}} · 缺{{missing.map(s=>gearSlotNames[s]).join('、')}}</small>
    </template>
    <small v-else>已集齐，后续保留原始掉落</small>
  </section>
</template>
<script setup>
import { computed } from 'vue'
import { usePlayerStore } from '../stores/player'
import { heroGear } from '../plugins/heroGear'
import { collectionEntry, gearSlotNames, seekLimit } from '../plugins/gearCollection'
import { getEquipmentRequiredLevel, getEffectiveHeroEquipment } from '../plugins/buildSystem'
import { zones } from '../plugins/zones'
const props = defineProps({ boss: Object })
const store = usePlayerStore()
const set = computed(()=>heroGear.find(s=>s.hero===props.boss.id))
const entry = computed(()=>store.gearBook[props.boss.id] || collectionEntry(set.value))
const missing = computed(()=>set.value.pieces.filter(slot=>!entry.value.seen.includes(slot)))
const held = computed(()=>{
  const items = [...store.items, ...[store,...store.sectMembers].flatMap(m=>Object.values(m.equippedArtifacts||{}))]
  return new Set(items.filter(i=>i?.setId===set.value.id).map(i=>i.slot||i.type)).size
})
const active = computed(()=>{
  const m=store.sectMembers.find(m=>m.templateId===props.boss.id)
  return set.value.pieces.filter(slot=>getEffectiveHeroEquipment(m?.equippedArtifacts?.[slot],m?.heroProgression?.level)?.setId===set.value.id).length
})
const required = computed(()=>{
  const zone=zones[props.boss.challengeZoneIndex]
  const diff=zone.difficulties.find(d=>d.key==='mieshi') || zone.difficulties[2]
  return getEquipmentRequiredLevel(zone.id,diff.difficulty)
})
function change(patch){
  store.gearBook[props.boss.id]={...entry.value,...patch}
  store.queueSave()
}
</script>
<style scoped>
.seek{padding:10px 12px;background:#478d9017;border:1px solid #63afa84a;border-radius:10px;font-size:13px;line-height:1.8;text-align:left}
.seek select{margin-left:8px;border-radius:6px;padding:4px;color:inherit;background:transparent;border:1px solid #63afa880}
.seek option{color:#173949;background:white}.seek small{display:block;opacity:.8}
</style>
