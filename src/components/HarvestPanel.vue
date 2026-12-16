<template>
  <section class="harvest" v-if="data && (data.rows.length || data.stones || data.cultivation || data.crystals)">
    <header><strong>◆ {{ summary ? '本次收获' : '最近收获' }}</strong>
      <button type="button" :aria-expanded="expanded" @click="expanded=!expanded">{{ expanded?'收起':`全部明细（${data.rows.length}）` }} {{expanded?'↑':'↓'}}</button>
    </header>
    <div class="drops">
      <template v-for="row in visible" :key="row.id">
        <component :is="row.orb || row.item && row.type==='equipment' ? 'button':'div'" class="drop"
          :class="{prized:row.priority===3, fresh:row.first}" :style="{'--color':row.item?.qualityInfo?.color || (row.orb?'#8bf4dc':'#d7e8e8')}" @click="inspect(row)">
          <small>{{row.item?.qualityInfo?.name || row.label}}</small>
        <span>{{row.name}}<small v-if="row.gearHint"> · {{row.gearHint}}</small></span><b v-if="row.first">{{row.item?.soughtGear?'寻缺':'新'}}</b>
          <em v-if="row.type==='equipment' || row.orb">{{row.orb?`×${row.amount} `:''}}›</em><em v-else>×{{row.amount}}</em>
        </component>
        <p v-if="row.orb && detail===row.id">{{row.orb.type==='active'?'主动':row.orb.type}}珠 · {{store.orbBook.ranks[row.orb.id] || 1}} 阶 · {{row.orb.description}}。{{row.orb.type==='active'?'装入主动槽':'连接直击技能'}}</p>
      </template>
      <template v-if="!expanded">
        <details v-for="group in groups" :key="group.name">
          <summary>{{group.name}} · {{group.rows.length}}{{group.gear?'件':'种'}}{{group.gear?'':`，共 ${group.total} 件`}}</summary>
          <component v-for="row in group.rows" :key="row.id" :is="group.gear?'button':'div'" class="drop" @click="inspect(row)">
            <span>{{row.name}}</span><em>{{group.gear?`${row.item?.qualityInfo?.name || '装备'} ›`:`×${row.amount}`}}</em>
          </component>
        </details>
      </template>
    </div>
    <footer><span>灵石 +{{formatNumber(data.stones)}}</span><span>修为 +{{formatNumber(data.cultivation)}}</span><span v-if="data.crystals">幻灵结晶 +{{formatNumber(data.crystals)}}</span></footer>
  </section>
</template>

<script setup>
import {computed,ref} from 'vue'
import {formatNumber} from '../utils/formatNumber.js'
import {usePlayerStore} from '../stores/player.js'
const props=defineProps({data:Object,summary:Boolean})
const emit=defineEmits(['equipment'])
const store=usePlayerStore(),expanded=ref(false),detail=ref(null)
const visible=computed(()=>expanded.value?props.data.rows:props.data.rows.filter(r=>r.priority).sort((a,b)=>b.priority-a.priority).slice(0,5))
const groups=computed(()=>[false,true].map(gear=>{
  const rows=props.data.rows.filter(r=>!r.priority && (r.type==='equipment')===gear)
  return {name:gear?'普通装备':'材料与道具',gear,rows,total:rows.reduce((n,r)=>n+r.amount,0)}
}).filter(g=>g.rows.length))
function inspect(row){
  if(row.type==='equipment' && row.item)emit('equipment',row.item)
  if(row.orb)detail.value=detail.value===row.id?null:row.id
}
</script>

<style scoped>
.harvest{margin-top:10px;padding:10px 12px;background:linear-gradient(120deg,#102b33,#0c1922);color:#deedeb;border:1px solid #bca46b60;border-radius:10px;font-size:13px;min-width:0}
header,footer,.drop{display:flex;justify-content:space-between;align-items:center;gap:8px}
header strong{color:#ffdc93;letter-spacing:.08em}
button,summary{cursor:pointer;touch-action:manipulation}
button{border:0;background:none;color:#a3e1d5;padding:5px 0;font:inherit}
.drops{max-height:240px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.drop,summary{min-height:37px;box-sizing:border-box;width:100%;border-top:1px solid #b4dacc22;color:var(--color,#d5e6df);text-align:left}
.drop span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.drop em{font-style:normal;font-variant-numeric:tabular-nums}
.drop small,.drop b{font-size:11px;border:1px solid currentColor;border-radius:4px;padding:0 4px}
.prized{color:#ffda89;background:linear-gradient(90deg,#d2974029,transparent);text-shadow:0 0 8px #e5ad5299}
.fresh b{color:#ffe0a0}summary{padding:9px 0;color:#a9ceca}p{margin:2px 0 8px;color:#cbe5dc;line-height:1.6}
footer{flex-wrap:wrap;color:#ebd9aa;justify-content:flex-start;font-size:12px;border-top:1px solid #bda77542;padding-top:7px}
</style>
