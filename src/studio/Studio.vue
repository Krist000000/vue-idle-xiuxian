<script setup>
import { computed, ref, shallowRef, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import MediaDesk from './MediaDesk.vue'
import {slots,slotMap} from './mediaSlots.js'
import {library,versions,versionTitle,refresh,request,sizeText} from './library.js'
import {mediaFile} from '../plugins/workshopMedia.js'
import {defaultCastIds} from '../plugins/skillCasts.js'
import './workshop.css'
import { catalog, groups, items, validate, valueOf } from './catalog.js'
import { label, optionName } from './labels.js'
import Inspector from './Inspector.vue'
import { singleTrials } from '../plugins/dummyPractice.js'
import { effectDescription } from '../plugins/heroProgression.js'

const props=defineProps({project:Object})
const sections=[['人物与战斗','heroes','skills','passives','rage','combos','growth','formations'],['装备与打造','equipment','gearNames','quality','affixes','sets','forge','reforge','runes','orbs','links'],['探索与关卡','zones','difficulty','bosses','phases','rewards','events'],['资源与经济','pills','grades','herbs','materials','market','shop','gacha','pets']]
const saved=ref(props.project.patch), version=ref(props.project.version), draft=ref({...saved.value})
const current=shallowRef(items.find(it=>it.key===location.hash.slice(1))||catalog.heroes[0])
const page=ref(location.hash.startsWith('#media/')?'media':location.hash.includes('/')?'forms':'home')
const initial=ref(slotMap.has(location.hash.slice(7))?location.hash.slice(7):slots[0].key)
const snapshots=ref(), searchBox=ref(),recent=ref(JSON.parse(localStorage.getItem('studio:recent')||'[]'))
const prev=ref([]),future=ref([])
const media=computed(()=>draft.value.$media || {})
const mediaChanges=computed(()=>slots.filter(s=>media.value[s.key]?.file!==saved.value.$media?.[s.key]?.file))
const count=computed(()=>changes.value.length+mediaChanges.value.length)
const mediaSize=computed(()=>Object.values(media.value).reduce((sum,b)=>sum+(b.size||0),0))
const currentSlot=computed(()=>{
  const {id,group}=current.value
  const art=draft.value[`${group}/${id}/animation`]||defaultCastIds[id]
  return {heroes:`hero/${id}/1/portrait`,skills:`cast/${art}`,rage:`prelude/${id}`,gearNames:`gear/${id}`,herbs:`material/${id}`,materials:`material/${id}`,pills:`pill/${id}`}[group]
})
const thumbnail=(hero,kind='card')=>{
  const b=media.value[`hero/${hero}/1/${kind}`]
  return b?mediaFile(b.file):`/heroes/s1/${hero}/1-${kind}.webp`
}
const sourceName=b=>b?(library.value.find(s=>s.id===b.source)?.name||b.file.slice(0,10)):'内置原版'
function home(){page.value='home';history.replaceState(null,'','#home')}
function openMedia(key=slots[0].key){
  initial.value=slotMap.has(key)?key:slots[0].key;page.value='media';history.replaceState(null,'','#media/'+initial.value)
}
function bind(batch){
  const next={...media.value}
  for(const [key,b] of Object.entries(batch)) if(b)next[key]=b;else delete next[key]
  if(Object.keys(next).length)draft.value.$media=next
  else delete draft.value.$media
}
function shortcuts(e){
  if(!(e.ctrlKey||e.metaKey) || document.querySelector('dialog[open]'))return
  const key=e.key.toLowerCase()
  if(key==='k'){e.preventDefault();pick(current.value);nextTick(()=>searchBox.value?.focus())}
  if(key==='s'){e.preventDefault();review.value.showModal()}
  if(key==='z' && !e.target.matches('input,textarea')){e.preventDefault();travel(e.shiftKey)}
}
onMounted(()=>{refresh().catch(e=>notify(e.message));window.addEventListener('keydown',shortcuts)})
onBeforeUnmount(()=>window.removeEventListener('keydown',shortcuts))
async function recover(id){
  try{
    const patch=await request('history/'+id)
    const errors=validate(patch)
    if(errors.length)throw new Error(errors[0])
    draft.value=patch;snapshots.value.close();review.value.showModal()
  }catch(e){snapshots.value.close();notify(e.message)}
}
const query=ref(''), hero=ref(''), busy=ref(false), message=ref(''), file=ref(null), review=ref(null), menu=ref(null), editor=ref(null)
const group=computed(()=>current.value.group)
const errors=computed(()=>validate(draft.value))
const allFields=items.flatMap(item=>item.fields.map(f=>({item,f})))
const changes=computed(()=>allFields.filter(({f})=>valueOf(draft.value,f)!==valueOf(saved.value,f)))
const edited=computed(()=>new Set(changes.value.map(({item})=>item.key)))
const trialId=computed(()=>group.value==='rage'?`rage:${current.value.id}`:current.value.id)
const canTrial=computed(()=>['skills','rage'].includes(group.value) && singleTrials.some(s=>s.id===trialId.value))
const title=it=>draft.value[it.key+'/name']??it.fields.find(f=>f.path==='name')?.initial??it.title
const list=computed(()=>{
  const q=query.value.trim().toLowerCase()
  if(q) return items.filter(it=>[title(it),it.sub,it.key,groups[it.group]].join(' ').toLowerCase().includes(q))
  return catalog[group.value].filter(it=>!hero.value||it.hero===hero.value)
})
const linked=computed(()=>catalog.skills.filter(it=>it.hero===current.value.hero))
const autoText=computed(()=>{
  const {id,row,fields}=current.value
  if(group.value!=='skills')return ''
  const values=Object.fromEntries(fields.map(f=>[f.path,valueOf(draft.value,f)]))
  return effectDescription(id,{...row.effect,...values},fields.find(f=>f.path==='description').initial)
})
function fieldValue(f){
  if(f.group==='skills' && f.path==='description' && !Object.hasOwn(draft.value,f.key))return autoText.value
  return valueOf(draft.value,f)
}
const blocks=computed(()=>{
  const {fields}=current.value
  const classified=group.value==='heroes' ? [['人物资料',f=>typeof f.initial==='string'||f.path==='regen'],['基础属性与每级成长',()=>true]] :
    group.value==='skills' ? [['技能数值',f=>typeof f.initial==='number'&&f.path!=='durationMs'],['动画与特效',f=>f.options||f.path==='durationMs'],['技能文案',()=>true]] : [['配置参数',()=>true]]
  let rest=fields
  return classified.map(([name,match])=>{
    const rows=rest.filter(match);rest=rest.filter(f=>!match(f))
    return {name,rows}
  }).filter(b=>b.rows.length)
})
const cacheKey='studio:draft'
const cached=JSON.parse(sessionStorage.getItem(cacheKey)||'null')
if(cached?.version===version.value) draft.value=cached.patch
let moving=false
watch(()=>JSON.stringify(draft.value),(value,old)=>{
  if(!moving){prev.value.push(old);if(prev.value.length>50)prev.value.shift();future.value=[]}
  sessionStorage.setItem(cacheKey,JSON.stringify({version:version.value,patch:draft.value}))
},{flush:'sync'})
function travel(forward){
  const from=forward?future:prev,to=forward?prev:future
  if(!from.value.length)return
  moving=true;to.value.push(JSON.stringify(draft.value));draft.value=JSON.parse(from.value.pop());moving=false
}
let timer
function notify(msg){message.value=msg; clearTimeout(timer); timer=setTimeout(()=>message.value='',4600)}
function pick(it){
  if(!it)return
  page.value='forms'
  recent.value=[it.key,...recent.value.filter(k=>k!==it.key)].slice(0,6)
  localStorage.setItem('studio:recent',JSON.stringify(recent.value))
  if(it.group!==group.value||query.value)hero.value=''
  query.value='';current.value=it;history.replaceState(null,'','#'+it.key)
  nextTick(()=>{if(editor.value)editor.value.scrollTop=0;document.querySelector('.entries .selected')?.scrollIntoView({block:'nearest'})})
}
function openGroup(g){hero.value='';pick(catalog[g][0])}
function set(f,v){if(v===f.initial)delete draft.value[f.key];else draft.value[f.key]=v}
function input(f,e){set(f,typeof f.initial==='number' && e.target.value!==''?Number(e.target.value):e.target.value)}
function resetRow(){for(const f of current.value.fields)set(f,f.initial)}
function restore(){draft.value={...saved.value};review.value.close()}
function preview(trial){
  if(errors.value.length)return notify(errors.value[0])
  sessionStorage.setItem('studio:preview',JSON.stringify(draft.value))
  const url=trial?`/studio.html?studioPreview=1&trial=${encodeURIComponent(trial===true?trialId.value:trial)}`:'/?studioPreview=1'
  if(!window.open(url,'_blank'))notify('请允许浏览器打开试跑窗口')
}
function exportDraft(){
  menu.value.open=false
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(draft.value,null,2)],{type:'application/json'}))
  a.download='问道配置-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
async function importDraft(e){
  const selected=e.target.files[0];e.target.value='';if(!selected)return
  try{
    const patch=JSON.parse(await selected.text()),bad=validate(patch)
    if(bad.length)return notify(bad[0])
    if(count.value&&!confirm('用导入的配置替换当前草稿？'))return
    draft.value=patch;review.value.showModal()
  }catch{notify('请选择有效的配置 JSON 文件')}
}
async function save(){
  if(busy.value||errors.value.length||!count.value)return
  busy.value=true
  try{
    const res=await fetch('/__studio/project',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({patch:draft.value,version:version.value})})
    const result=await res.json()
    if(!res.ok)throw new Error(result.error)
    saved.value=result.patch;version.value=result.version;sessionStorage.removeItem(cacheKey)
    refresh().catch(e=>notify(e.message))
    review.value.close();notify('已保存到项目，旧配置已备份')
  }catch(e){review.value.close();notify(e.message)}finally{busy.value=false}
}
</script>
<template>
  <header class="toolbar">
    <button class="brand" @click="home"><img src="/astrolabe.svg" alt="">问道工坊 <small>2.0</small></button>
    <span class="env">本机项目</span>
    <div class="tools">
      <button class="link" @click="home">项目</button><button class="link" @click="pick(current)">配置</button><button class="link" @click="openMedia(initial)">素材</button>
      <button title="撤销 Ctrl+Z" :disabled="!prev.length" @click="travel(false)">↶</button><button title="重做 Ctrl+Shift+Z" :disabled="!future.length" @click="travel(true)">↷</button>
      <details ref="menu"><summary>文件 ▾</summary><div class="popup">
        <button @click="menu.open=false;file.click()">导入配置</button><button @click="exportDraft">导出草稿</button>
        <button @click="menu.open=false;snapshots.showModal()">历史版本</button>
        <button @click="menu.open=false;draft={};review.showModal()">全部恢复默认…</button>
      </div></details>
      <input hidden type="file" accept=".json" ref="file" @change="importDraft">
      <button class="link" @click="review.showModal()">改动 {{count}}</button>
      <button class="secondary" @click="preview(false)">▷ 试跑游戏</button>
      <button class="primary" :disabled="!count || !!errors.length || busy" @click="review.showModal()">保存项目</button>
    </div>
  </header>
  <div class="workspace" :class="{expanded:page!=='forms'}" @click="menu.open=false">
    <nav>
      <h4>创作中心</h4>
      <button :class="{selected:page==='home'}" @click="home">项目总览 <small>⌂</small></button>
      <button :class="{selected:page==='media'}" @click="openMedia(initial)">美术资源库 <small>{{library.length}}</small></button>
      <button @click="openMedia('cast/huifeng')">动画工作室 <small>▶</small></button>
      <button @click="snapshots.showModal()">历史版本 <small>{{versions.length}}</small></button>
      <div v-for="[section,...keys] in sections" :key="section"><h4>{{section}}</h4>
        <button v-for="k in keys" :key="k" :class="{selected:page==='forms'&&group===k}" @click="openGroup(k)">{{groups[k]}}<small>{{catalog[k].length}}</small></button>
      </div>
    </nav>
    <main v-if="page==='home'" class="overview"><div class="home-body">
      <div class="between page-head"><div><small>创作中心　 /　 本机工作区</small><h1>项目总览</h1></div><button class="secondary" @click="pick(current);nextTick(()=>searchBox?.focus())">搜索全项目　 Ctrl K</button></div>
      <div class="banner"><div><small>美术与演出</small><h2>从原片到实战</h2><p>导入立绘或视频，标定脚底、裁切画面，<br>在真实战场检验动作和命中时间。</p><button class="primary" @click="openMedia()">打开素材库　→</button> <button @click="openMedia('cast/huifeng')">动画工作室</button></div><img :src="thumbnail('shen-zhaoxue','portrait')" alt=""></div>
      <div class="overview-counts"><button v-for="[name,num,action] in [['人物',catalog.heroes.length,'heroes'],['主动技能',catalog.skills.length,'skills'],['秘境',catalog.zones.length,'zones'],['丹方',catalog.pills.length,'pills'],['原片',library.length,'media']]" :key="name" class="panel" @click="action==='media'?openMedia():openGroup(action)"><small>{{name}} ↗</small><b>{{num}}</b></button></div>
      <h3>人物工作区 <button class="link" @click="openGroup('heroes')">全部人物 →</button></h3>
      <div class="hero-strip"><div class="panel" v-for="it in catalog.heroes" :key="it.id"><button @click="pick(it)"><img :src="thumbnail(it.id)" alt=""><strong>{{title(it)}}</strong></button><div><button class="link" @click="openMedia(`hero/${it.id}/1/portrait`)">外观</button><button class="link" @click="openMedia(`prelude/${it.id}`)">大招</button></div></div></div>
      <div class="columns"><section class="panel pad"><h3>最近编辑 <span>本机记录</span></h3><div class="chips"><button v-for="key in recent" :key="key" @click="pick(items.find(i=>i.key===key))">{{items.find(i=>i.key===key)?.title||key}}</button></div><p class="hint" v-if="!recent.length">打开人物或配置后可从这里快速返回。</p></section>
      <section class="panel pad"><h3>草稿检查 <span>{{errors.length}} 个错误</span></h3><p class="hint">{{Object.keys(media).length}} 个自定义绑定 · {{sizeText(mediaSize)}}　版本 {{version.slice(0,8)}}</p><button class="link" @click="review.showModal()">查看 {{count}} 项改动 →</button><button class="link" @click="snapshots.showModal()">历史版本</button></section></div>
    </div></main>
    <MediaDesk v-else-if="page==='media'" :draft="draft" :initial="initial" @navigate="openMedia" @change="bind" @trial="preview" @notify="notify" />
    <template v-else><aside>
      <select class="compact" aria-label="配置分类" :value="group" @change="openGroup($event.target.value)"><option v-for="(name,key) in groups" :key="key" :value="key">{{name}}</option></select>
      <div class="search"><input ref="searchBox" type="search" v-model="query" placeholder="搜索全项目名称 / ID" aria-label="搜索配置"></div>
      <div class="between list-title">{{query?'搜索结果':groups[group]}} <small>{{list.length}} 项</small></div>
      <select v-if="!query&&['skills','passives'].includes(group)" v-model="hero" aria-label="按人物筛选" @change="pick(list[0])"><option value="">全部人物</option><option v-for="h in catalog.heroes" :key="h.id" :value="h.id">{{title(h)}}</option></select>
      <div class="entries">
        <button v-for="it in list" :key="it.key" :class="{selected:it.key===current.key}" @click="pick(it)">
          <img v-if="it.hero" :src="thumbnail(it.hero)" alt="">
          <span>{{title(it)}}<small>{{query?groups[it.group]+' · ':''}}{{it.sub}}</small></span><i v-if="edited.has(it.key)"></i>
        </button>
        <p v-if="!list.length" class="hint">没有匹配项</p>
      </div>
    </aside>
    <main ref="editor">
      <div v-if="errors.length" role="alert" class="error">{{errors[0]}} <button @click="review.showModal()">检查改动</button></div>
      <div class="between page-head"><div><small>{{groups[group]}}　/　{{current.id}}</small><h1>{{title(current)}} <span v-if="current.hero">{{current.sub}}</span></h1></div>
        <div class="tools"><button v-if="slotMap.has(currentSlot)" class="secondary" @click="openMedia(currentSlot)">编辑素材</button><button v-if="canTrial" class="primary" @click="preview(true)">▷ 木桩试打</button></div>
      </div>
      <div class="columns">
        <div class="form-stack">
          <section v-for="(block,n) in blocks" :key="block.name" class="panel pad">
            <h3>{{block.name}}<button v-if="!n" class="link" @click="resetRow">本项恢复默认</button></h3>
            <div class="grid">
              <div v-for="f in block.rows" :key="f.key" class="field" :class="{long:/description|desc|label/.test(f.path),changed:valueOf(draft,f)!==valueOf(saved,f)}">
                <div class="between"><label :for="f.key" :title="f.path">{{label(f,current)}}</label>
                  <button v-if="valueOf(draft,f)!==valueOf(saved,f)" class="link" title="撤回修改" @click="set(f,valueOf(saved,f))">↶</button></div>
                <select v-if="f.options" :id="f.key" :value="valueOf(draft,f)" @change="input(f,$event)"><option v-for="opt in f.options" :key="opt" :value="opt">{{optionName(opt)}}</option></select>
                <textarea v-else-if="/description|desc|label/.test(f.path)" :id="f.key" rows="3" :value="fieldValue(f)" @input="input(f,$event)"></textarea>
                <input v-else :id="f.key" :type="typeof f.initial==='number'?'number':'text'" :min="f.min??0" :max="f.max" :step="f.integer?1:'any'" :value="valueOf(draft,f)" @input="input(f,$event)">
                <small v-if="f.group==='skills'&&f.path==='description'">{{Object.hasOwn(draft,f.key)?'手动文案，数值变化后请同步更新':'根据技能数值自动生成'}} <button v-if="Object.hasOwn(draft,f.key)" class="link" @click="set(f,f.initial)">恢复自动</button></small>
              </div>
            </div>
            <p v-if="block.name==='技能数值'" class="hint">倍率 1.05 表示 105%，比例 0.35 表示 35%。</p>
          </section>
          <section v-if="group==='heroes'" class="panel pad"><h3>主动技能 <span>{{linked.length}} 式</span></h3><div class="chips"><button v-for="it in linked" :key="it.key" @click="pick(it)">{{it.title}}</button></div></section>
        </div>
        <Inspector :item="current" :draft="draft" />
      </div>
    </main></template>
  </div>
  <dialog ref="snapshots"><div class="between"><h2>项目历史</h2><button class="link" @click="snapshots.close()">关闭</button></div><p class="hint">保存前自动备份。载入会替换当前草稿，可撤销；确认保存后才更新本地项目。</p><p v-if="!versions.length">还没有备份</p><div class="between ref-field" v-for="v in versions" :key="v">{{versionTitle(v)}} · {{v.slice(14,22)}}<button class="secondary" @click="recover(v)">载入草稿</button></div></dialog>
  <dialog ref="review"><div class="between"><h2>改动对比 · {{count}}</h2><button class="link" @click="review.close()">关闭</button></div>
    <p class="hint">保存会更新本地项目，并备份旧配置。{{!count?'当前草稿与项目一致。':''}}</p>
    <p class="error" v-for="err in errors" :key="err">{{err}}</p>
    <div v-for="s in mediaChanges" :key="s.key" class="diff"><button class="link" @click="openMedia(s.key);review.close()">{{s.label}}</button><s>{{sourceName(saved.$media?.[s.key])}}</s><b>{{sourceName(media[s.key])}} {{media[s.key]?.file.slice(0,6)}}</b><button class="link" @click="bind({[s.key]:saved.$media?.[s.key]})">撤回</button></div>
    <div v-for="{item,f} in changes" :key="f.key" class="diff">
      <button class="link" @click="pick(item);review.close()">{{item.title}} · {{label(f,item)}}</button><s>{{valueOf(saved,f)}}</s><b>{{valueOf(draft,f)}}</b><button class="link" @click="set(f,valueOf(saved,f))">撤回</button>
    </div>
    <div class="between space"><button class="secondary" :disabled="busy" @click="restore">放弃草稿</button><button class="primary" :disabled="busy||!count||!!errors.length" @click="save">确认保存</button></div>
  </dialog>
  <div v-if="message" role="status" class="toast">{{message}}</div>
</template>
