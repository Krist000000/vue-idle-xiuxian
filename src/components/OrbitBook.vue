<template>
 <Teleport to="body">
  <dialog ref="dlg" class="atlas" @close="$emit('close')">
   <header><strong>万法星图</strong><select v-model="who" aria-label="选择主角"><option v-for="m in heroes" :key="m.id" :value="m.id">{{m.name}}</option></select><button @click="dlg.close()">返回</button></header>
   <template v-if="hero">
    <nav><button v-for="t in ['宝珠','经脉','流派']" :key="t" :class="{lit:tab===t}" @click="tab=t">{{t}}</button></nav>
    <p role="status">{{notice || `宗门 ${book.wins} 胜 · ${book.last?'最近获得 '+book.last:'首胜必得御剑术'}`}}</p>
    <section v-if="tab==='宝珠'">
     <div class="slots"><button v-for="i in 5" :key="i" :class="{lit:slot===i-1}" @click="slot=i-1; selectSocket(0)" @dragover.prevent @drop.prevent="slot=i-1; socket=0; equip()">{{skill(i-1)?.name||'＋'}}</button></div>
     <div class="thread">
      <button class="core" :aria-pressed="socket===0" @click="selectSocket(0)">{{current?.name || '选主珠'}}</button>
      <button v-for="i in 5" :key="i" :disabled="i>capacity(hero)" :aria-pressed="socket===i"
        :aria-label="`第${i}孔 · ${gemMap[wired[i-1]]?.name || (i>capacity(hero)?'未解锁':'空孔')}`"
        @click="selectSocket(i)">{{gemMap[wired[i-1]]?.name || (i>capacity(hero)?'锁':'＋')}}</button>
     </div>
     <button v-if="selectedGem" class="remove-gem" @click="unlink">取下第 {{socket}} 孔的「{{selectedGem.name}}」</button>
     <small>下场探索生效。自动战斗优先使用连珠技和主动珠，手动编排优先。每 5 胜或突破一境多一孔，最多五孔。仅直击技能可连珠，点圆孔选中后可取下宝珠。</small>
     <nav><button v-for="t in ['主动','辅助','触发','传说']" :key="t" :class="{lit:filter===t}" @click="t==='主动'?selectSocket(0):switchFilter(t)">{{t}}</button></nav>
     <div v-if="pick" class="card"><b>{{pick.name}} · {{book.ranks[pick.id]||0}}阶 × {{book.counts[pick.id]||0}}</b><p>{{pick.description}} <span v-if="pick.spiritCost"> · {{pick.spiritCost}}灵 / 冷却{{pick.cooldown}}轮</span></p>
      <nav v-if="book.ranks[pick.id]"><button class="lit" @click="equip">{{pick.type==='active'?'装入当前槽':'连入当前技能'}}</button><button v-if="pick.id.includes(':') && gemMap[pick.id]" :disabled="!canUpgrade" @click="upgrade">合成升阶</button><button :disabled="!(book.counts[pick.id]>1)" @click="salvage">回收</button></nav>
      <button v-else-if="!gemMap[pick.id]" @click="equip">装入本命技能</button>
      <button v-else :disabled="book.dust<price" @click="craft">{{price}} 星砂合成</button>
     </div>
     <div class="grid"><button v-for="g in shown" :key="g.id" :draggable="!!book.ranks[g.id]" @dragstart="pick=g" :class="{lit:g.id===pick?.id,locked:gemMap[g.id]&&!book.ranks[g.id]}" @click="pick=g">{{g.name}}<small>{{!gemMap[g.id]?'本命':book.ranks[g.id]?`${book.ranks[g.id]}阶`:'未得'}}</small></button></div>
     <p>星砂 {{book.dust}} · 重复珠回收得 1 砂。3 枚同名珠升一阶，最多 5 阶，每阶基础倍率 +10%（回灵、条件触发除外）。全队共享图鉴。精英可掉触发珠，首领可掉传说珠。</p>
    </section>
    <section v-if="tab==='经脉'">
     <nav><input v-model="query" placeholder="搜索流派 / 属性" @input="findNode"><button @click="zoom(.8)">－</button><button @click="zoom(1.25)">＋</button><button @click="center(rootOf(hero))">归位</button></nav>
     <svg viewBox="0 0 600 600" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @wheel.prevent="zoom($event.deltaY>0?.88:1.14)">
      <g :transform="`translate(${cx} ${cy}) scale(${scale})`">
       <image href="/astrolabe.svg" x="40" y="40" width="1120" height="1120" opacity=".38"/>
       <g v-for="n in nodes" :key="`l${n.id}`"><line v-for="i in n.links.filter(i=>i>n.id)" :key="i" :x1="n.x" :y1="n.y" :x2="nodes[i].x" :y2="nodes[i].y" :stroke="lit(n.id)&&lit(i)?'#ffc764':'#54727b'" stroke-width="3"/></g>
       <g v-for="n in nodes" :key="n.id" :data-node="n.id" :transform="`translate(${n.x} ${n.y})`">
        <circle :r="n.depth===9?21:16" :fill="active.includes(n.id)?'#ffce73':lit(n.id)?'#58b9ae':'#102235'" :stroke="n.id===selected?'white':n.depth===9?'#ffd785':'#7abbb7'" :stroke-width="n.id===selected?5:2"/>
        <text text-anchor="middle" y="5" :fill="active.includes(n.id)?'#392311':'#fff'" font-size="15">{{n.depth===9?'✦':n.name.split(' · ')[1][0]}}</text>
        <text v-if="n.depth===9" text-anchor="middle" y="-28" fill="#ffe0a2" font-size="18">{{paths[n.arm]}}</text>
       </g>
      </g>
     </svg>
     <div class="card"><b>{{node.name}}</b> · 余 {{budget(hero)-active.length}} 点<p>{{node.depth===9?ascensions[node.arm]+' · 仅可升华一路':'单指平移，双指缩放。每两级与胜场平方根各增星点。'}}</p>
     <nav><button class="lit" @click="unlock" :disabled="!path.length||active.length+path.length>budget(hero)">{{path.length?`点亮路径 · ${path.length}点`:'已点亮'}}</button><button @click="undo">撤一点</button><button @click="hero.orbit.nodes=[];save('已洗点')">重置</button></nav></div>
    </section>
    <section v-if="tab==='流派'">
     <label><input type="checkbox" v-model="includeGear"> 保存时记录装备（含空位）</label>
     <h3>{{paths[stars(hero).asc] || '尚未升华'}}</h3><p>{{tacticHints[hero.templateId] || '剑痕叠至两层后回锋，配合起手五式打出连击。'}}</p>
     <div class="card" v-for="(t,i) in ['清图','首领','辅助']" :key="i"><b>{{t}}</b><p>{{hero.presets?.[i]?.label||'空白构筑'}}</p><nav><button @click="preset(i,true)">保存当前</button><button :disabled="!hero.presets?.[i]" @click="preset(i,false)">切换</button></nav></div>
     <small>记录主动槽、连招、宝珠和星图。含装备的预设不会抢占队友装备，冲突时整套不切换。下场战斗生效。</small>
    </section>
   </template><p v-else>请先在宗门启用五主角阵容。</p>
  </dialog>
 </Teleport>
</template>
<script setup>
import {ref,computed,onMounted,watch} from 'vue'
import {usePlayerStore} from '../stores/player.js'
import {syncHeroSkills} from '../plugins/heroProgression.js'
import {tacticHints} from '../plugins/heroTactics.js'
import {gems,gemMap,nodes,paths,route,budget,capacity,stars,rootOf,attachBook,ascensions} from '../plugins/orbit.js'
const props=defineProps({memberId:String})
defineEmits(['close'])
const store=usePlayerStore(),book=store.orbBook,dlg=ref(),tab=ref('宝珠'),slot=ref(0),filter=ref('主动'),pick=ref(),notice=ref('')
const heroes=computed(()=>store.sectMembers.filter(m=>m.heroProgression)),who=ref(props.memberId||heroes.value[0]?.id),hero=computed(()=>heroes.value.find(m=>m.id===who.value))
const skill=i=>hero.value.skills.find(s=>s.id===hero.value.equippedSkills[i]),current=computed(()=>skill(slot.value))
const wired=computed(()=>hero.value.orbit.links[current.value?.id]||[])
// 0 是主珠，1–5 对应右侧五个珠孔。
const socket=ref(0)
const selectedGem=computed(()=>gemMap[wired.value[socket.value-1]])
const shown=computed(()=>[...hero.value.skills.filter(s=>s.type==='active'&&!s.effect.orb),...gems].filter(g=>g.type===(filter.value==='主动'?'active':filter.value)).sort((a,b)=>Number(!!book.ranks[b.id])-Number(!!book.ranks[a.id])))
const price=computed(()=>({传说:25,触发:10}[filter.value]||5)),canUpgrade=computed(()=>book.counts[pick.value.id]>=3 && book.ranks[pick.value.id]<5 && !['restore','trigger'].includes(pick.value.key))
function save(t){notice.value=t;store.queueSave()}
function sync(m){attachBook(m,book);syncHeroSkills(m,m.heroProgression.unlockedRealm)}
function refresh(){heroes.value.forEach(sync);save('图鉴已更新')}
function upgrade(){if(!canUpgrade.value)return;book.counts[pick.value.id]-=2;book.ranks[pick.value.id]++;refresh()}
function salvage(){if(book.counts[pick.value.id]>1){book.counts[pick.value.id]--;book.dust++;save('星砂 +1')}}
function craft(){if(book.dust>=price.value){book.dust-=price.value;book.ranks[pick.value.id]=1;book.counts[pick.value.id]=1;refresh()}}
function switchFilter(type){
 filter.value=type
 pick.value=null
}
function selectSocket(i){
 socket.value=i
 switchFilter(i ? selectedGem.value?.type || '辅助' : '主动')
 notice.value=i?`已选中第 ${i} 孔 · ${selectedGem.value?.name || '空孔'}`:`已选中主珠 · ${current.value?.name || '空槽'}`
}
function unlink(){
 const ids=wired.value
 ids[socket.value-1]=null
 while(ids.length && !ids.at(-1))ids.pop()
 save(`第 ${socket.value} 孔 · 宝珠已取下`)
}
function equip(){
 const m=hero.value,g=pick.value
 if(!g || (gemMap[g.id]&&!book.ranks[g.id]))return
 if(g.type==='active'){
  const result=store.equipSkill(m.id,slot.value,g.id)
    socket.value=0;notice.value=result.message;return
 }
 if(current.value?.category!=='attack')return notice.value='请先选中直击类主动技能'
  const free=i=>i<=capacity(m) && !wired.value[i-1]
  const target=socket.value && free(socket.value) ? socket.value : [1,2,3,4,5].find(free)
  if(wired.value.includes(g.id)||!target)return notice.value='已连接或珠孔已满'
  const next=[...wired.value]
  next[target-1]=g.id
  m.orbit.links[current.value.id]=next
  socket.value=target;save(`${g.name} · 已连接第 ${target} 孔`)
}
const selected=ref(0),node=computed(()=>nodes[selected.value]),active=computed(()=>hero.value.orbit.nodes),path=computed(()=>route(hero.value,selected.value)),lit=i=>active.value.includes(i)||path.value.includes(i)
const cx=ref(0),cy=ref(0),scale=ref(1),query=ref('')
function center(i){selected.value=i;cx.value=300-nodes[i].x*scale.value;cy.value=300-nodes[i].y*scale.value}
function findNode(){const n=nodes.find(n=>n.name.includes(query.value));if(n)center(n.id)}
function zoom(r){const next=Math.min(3,Math.max(.44,scale.value*r));cx.value=300+(cx.value-300)*next/scale.value;cy.value=300+(cy.value-300)*next/scale.value;scale.value=next}
const pointers=new Map();let tap
function down(e){pointers.set(e.pointerId,e);tap=pointers.size===1?e.target.closest('[data-node]')?.dataset.node:null;e.currentTarget.setPointerCapture(e.pointerId)}
function move(e){const old=pointers.get(e.pointerId);if(!old)return
 const other=[...pointers.values()].find(p=>p.pointerId!==e.pointerId),k=600/e.currentTarget.clientWidth
 if(other){const d=p=>Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY);zoom(d(e)/Math.max(1,d(old)))}
 else{cx.value+=(e.clientX-old.clientX)*k;cy.value+=(e.clientY-old.clientY)*k}
 pointers.set(e.pointerId,e)
}
function up(e){pointers.delete(e.pointerId);if(tap!=null)selected.value=Number(tap);tap=null}
function unlock(){if([...active.value,...path.value].filter(i=>i%10===9).length>1)return notice.value='已升华，请先洗点';active.value.push(...path.value);save('经脉已贯通')}
function undo(){active.value.pop();save('已退回末点')}
import { gearSnapshot } from '../plugins/gearPlan'
const includeGear=ref(false)
const copy=o=>JSON.parse(JSON.stringify(o))
function preset(i,write){const m=hero.value;m.presets||={}
 if(write)m.presets[i]=copy({label:(includeGear.value?'【含装备】':'')+m.equippedSkills.map((_,i)=>skill(i)?.name).filter(Boolean).join(' · '),gear:includeGear.value?gearSnapshot(m):undefined,orbit:m.orbit,skills:m.equippedSkills,chain:store.getSkillChain(m.id)})
 else{
   const p=copy(m.presets[i])
   if(p.gear){const result=store.applyGearSnapshot(m.id,p.gear);if(!result.success)return notice.value=result.message}
   m.orbit=p.orbit;m.equippedSkills=p.skills;store.setSkillChain(m.id,p.chain);socket.value=0
 }
 save(write?'构筑已保存':'构筑已切换')
}
watch(hero,m=>{if(m){sync(m);center(rootOf(m));pick.value=null;slot.value=0;socket.value=0;filter.value='主动';notice.value=''}},{immediate:true})
onMounted(()=>dlg.value.showModal())
</script>
<style scoped>
.atlas{margin:auto;padding:16px;box-sizing:border-box;width:min(100vw,640px);height:94dvh;max-height:100dvh;max-width:100vw;overflow:auto;overscroll-behavior:contain;border:1px solid #ad945c;border-radius:16px;color:#eee3c7;background:linear-gradient(#071922df,#08151efc),url('/jade-valley.webp') center/cover;font:14px/1.55 system-ui;scrollbar-width:thin}
.atlas::backdrop{background:#020913d9}header,nav,.slots,.thread{display:flex;align-items:center;gap:5px;margin:9px 0}header{position:sticky;top:-16px;background:#091d28;z-index:2;justify-content:space-between;padding:8px 0}strong{font:26px Wendao,serif;color:#ffdb99}button,select,input{font:inherit;min-width:0;min-height:42px;cursor:pointer;color:#f9e0ab;border:1px solid #a28c605e;background:#112831;border-radius:7px;padding:4px 7px;touch-action:manipulation}nav>*,.slots>*{flex:1}.slots button{padding:2px;font-size:13px}.lit,.core{border-color:#e4bc74;color:#fff6d3;background:linear-gradient(140deg,#396560,#183639);box-shadow:inset 0 0 12px #ffda8429}button:disabled,.locked{opacity:.48}p,small{color:#acc8c5;margin:7px 0}small{font-size:12px}.thread{justify-content:space-around;background:linear-gradient(transparent 48%,#caa569 49% 51%,transparent 52%);padding:9px 0}.thread button{border-radius:50%;width:15%;aspect-ratio:1;padding:1px;font-size:12px;line-height:1.15;background:radial-gradient(circle at 30% 20%,#32615e,#0c1824);border-color:#f4ca80}.thread .core{color:#fff1c8;box-shadow:0 0 14px #ffc47066}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.grid small{display:block;margin:0}.card{background:#11242ce8;padding:12px;border-left:2px solid #deb777;margin:10px 0}.card b{color:#f2d69d}svg{width:100%;display:block;touch-action:none;background:radial-gradient(#17414a88,#06111c);border:1px solid #947441;cursor:grab}svg text{user-select:none}nav input{flex:2.5}
@media(max-width:640px){.atlas{height:100dvh;border-radius:0;padding:max(12px,env(safe-area-inset-top)) 12px max(22px,env(safe-area-inset-bottom))}.grid button{padding:3px;font-size:13px}}
.remove-gem{display:block;margin:0 auto 6px}
.thread .core:not([aria-pressed="true"]){box-shadow:none}
.thread button[aria-pressed="true"]{
 position:relative;z-index:1;font-weight:700;color:#35200b;border-color:#fff7ce;
 background:radial-gradient(circle at 35% 25%,#fff6ca,#ffcf70 60%,#c88530);
 box-shadow:0 0 0 2px #372713,0 0 0 4px #ffe19c,0 0 16px 4px #ffbd4773;
}
.thread button[aria-pressed="true"]::after{
 content:'✓';position:absolute;top:-6px;right:-3px;width:16px;line-height:16px;
 border-radius:50%;background:#184844;border:1px solid #ffe19c;color:#fff5c3;font-size:12px;
}
svg text{pointer-events:none}
</style>
