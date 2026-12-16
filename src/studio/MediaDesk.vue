<script setup>
import {ref,computed,watch,onMounted,onBeforeUnmount} from 'vue'
import {library,queue,sourceUrl,sizeText,uploadFiles,renderAsset} from './library.js'
import {slots,slotGroups,slotMap,defaultOptions,checkOptions} from './mediaSlots.js'
import MediaPreview from './MediaPreview.vue'
import {castArt,frameCount} from '../plugins/skillCasts.js'

const props=defineProps({draft:Object,initial:String})
const emit=defineEmits(['change','trial','notify','navigate'])
const target=ref(props.initial || slots[0].key),slot=computed(()=>slotMap.get(target.value))
const sourceId=ref(''),source=computed(()=>library.value.find(s=>s.id===sourceId.value))
const active=computed(()=>props.draft.$media?.[target.value])
const options=ref({}),result=ref(),busy=ref(false),filter=ref(''),query=ref(''),targetQuery=ref('')
const picker=ref(),folder=ref(),clip=ref(),compare=ref(false),error=ref(''),drag=ref(false),status=ref('')
const kindLabel={image:'图片',video:'视频',audio:'音频'}
const loading=computed(()=>queue.value.some(r=>['等待','导入中'].includes(r.status)))
const references=id=>Object.entries(props.draft.$media||{}).filter(([,b])=>b.source===id).map(([key])=>slotMap.get(key)).filter(Boolean)
const files=computed(()=>library.value.filter(s=>(filter.value==='unused'?!references(s.id).length:!filter.value||filter.value===s.kind)&&s.name.toLowerCase().includes(query.value.toLowerCase())))
const choices=computed(()=>slotGroups.map(group=>({group,list:slots.filter(s=>s.group===group&&(!targetQuery.value||`${s.label} ${s.key}`.toLowerCase().includes(targetQuery.value.trim().toLowerCase())))})).filter(g=>g.list.length))
const validation=computed(()=>source.value?checkOptions(slot.value,options.value,source.value):'')
const idle=computed(()=>slot.value.role.endsWith('-idle'))
const frameStyle=computed(()=>({aspectRatio:`${slot.value.width}/${slot.value.height}`,maxWidth:`${Math.min(540,310*slot.value.width/slot.value.height)}px`}))
const transform=computed(()=>({objectFit:options.value.fit,transform:`translate(${options.value.x}%,${options.value.y}%) scale(${options.value.zoom/100})`}))
const inUse=computed(()=>result.value && result.value.file===active.value?.file)
function reset(){
  const current=active.value
  options.value=current && current.source===sourceId.value ? {...defaultOptions(slot.value,source.value),...current.options} : defaultOptions(slot.value,source.value)
  result.value=null;error.value='';compare.value=false
}
function selectFile(s){
  if(busy.value)return
  sourceId.value=s.id
  if(slot.value.kind!==s.kind)target.value=slots.find(v=>v.kind===s.kind && v.hero===slot.value.hero)?.key || slots.find(v=>v.kind===s.kind).key
  reset()
}
function choose(key){
  if(!key || busy.value)return
  target.value=key;targetQuery.value=''
  if(!source.value||source.value.kind!==slot.value.kind)sourceId.value=active.value?.source||''
  reset()
}
watch(()=>props.initial,key=>{if(key && key!==target.value)choose(key)})
watch(target,key=>emit('navigate',key))
watch(options,()=>{result.value=null;error.value='';compare.value=false},{deep:true})
watch(()=>active.value?.file,()=>{if(!busy.value)reset()})
sourceId.value=active.value?.source||''
reset()
async function incoming(input){
  drag.value=false
  if(loading.value||busy.value||!input?.length)return
  const added=await uploadFiles(input)
  if(added.length){selectFile(added.find(s=>s.kind===slot.value.kind)||added[0]);query.value='';filter.value=''}
}
function paste(e){if(e.clipboardData?.files.length)incoming(e.clipboardData.files)}
onMounted(()=>window.addEventListener('paste',paste))
onBeforeUnmount(()=>window.removeEventListener('paste',paste))
function seek(edge){if(clip.value && Number.isFinite(options.value[edge]))clip.value.currentTime=options.value[edge]}
function mark(edge){if(clip.value)options.value[edge]=Number(clip.value.currentTime.toFixed(3))}
function togglePlay(){if(clip.value.paused){seek('start');clip.value.play()}else clip.value.pause()}
function loop(e){if(!e.target.paused && e.target.currentTime>=options.value.end)seek('start')}
function point(e){
  const rect=e.currentTarget.getBoundingClientRect()
  options.value.footX=Math.round((e.clientX-rect.left)*560/rect.width)
  options.value.footY=Math.round((e.clientY-rect.top)*308/rect.height)
}
async function generate(){
  if(!source.value||validation.value||busy.value)return
  busy.value=true;status.value='正在处理原片…';error.value='';compare.value=false
  try{result.value=await renderAsset(source.value.id,target.value,options.value)}
  catch(e){error.value=e.message}finally{busy.value=false;status.value=''}
}
function apply(){
  if(!result.value)return
  emit('change',{[target.value]:result.value});emit('notify','已应用到草稿，可试跑或保存项目')
}
async function paired(){
  const keys=idle.value?['portrait-idle','arena-idle']:['portrait','card','arena']
  const targets=keys.map(role=>`hero/${slot.value.hero}/${slot.value.skin}/${role}`)
  if(!confirm(`将从当前原片生成并替换草稿中的${idle.value?'人物、战场两套待机':'立绘、卡面与战场形象'}。确认继续？`))return
  busy.value=true;error.value=''
  try{
    const batch={}
    for(const [i,key] of targets.entries()){
      status.value=`生成中 ${i+1}/${targets.length} · ${slotMap.get(key).label}`
      batch[key]=await renderAsset(source.value.id,key,{...options.value,fit:key===target.value?options.value.fit:slotMap.get(key).role==='card'?'cover':'contain'})
    }
    result.value=batch[target.value];emit('change',batch);emit('notify',`已应用 ${targets.length} 个用途，请逐项检查裁切`)
  }catch(e){error.value=e.message}finally{busy.value=false;status.value=''}
}
</script>
<template>
  <main class="desk" @dragover.prevent="drag=true" @dragleave.self="drag=false" @drop.prevent="incoming($event.dataTransfer.files)">
    <div class="between desk-head"><div><small>创作中心　/　素材与演出</small><h1>美术资源库</h1></div>
      <div class="tools"><button class="secondary" :disabled="busy||loading" @click="folder.click()">导入文件夹</button><button class="primary" :disabled="busy||loading" @click="picker.click()">＋ 导入素材</button></div>
      <input type="file" ref="picker" hidden multiple accept=".png,.jpg,.jpeg,.webp,.avif,.mp4,.webm,.mov,.m4v,.wav,.ogg,.mp3,.flac,.m4a" @change="incoming($event.target.files); $event.target.value=''">
      <input type="file" ref="folder" hidden multiple webkitdirectory @change="incoming($event.target.files); $event.target.value=''">
    </div>
    <div class="media-columns">
      <div class="panel pad rack">
        <h3>本地原片 <span>{{files.length}} / {{library.length}}</span></h3>
        <button class="dropzone" :class="{drag}" :disabled="busy||loading" @click="picker.click()"><strong>拖放文件或粘贴图片</strong><small>图片、视频、音效 · 单个 ≤ 128 MB</small></button>
        <div v-if="queue.length" class="jobs"><div class="between"><b>{{loading?'正在导入':'导入结果'}}</b><button v-if="!loading" class="link" @click="queue=[]">收起</button><button v-else class="link" @click="queue.filter(r=>r.status==='等待').forEach(r=>r.status='取消')">取消排队</button></div>
          <div v-for="(r,i) in queue" :key="i" :class="{warn:r.failed}">{{r.file.name}} · {{r.status}}</div>
          <button class="link" v-if="!loading&&queue.some(r=>r.failed)" @click="incoming(queue.filter(r=>r.failed).map(r=>r.file))">重试失败项</button>
        </div>
        <div class="rack-filter"><input v-model="query" placeholder="搜索原文件" aria-label="搜索原文件"><select v-model="filter" aria-label="素材类型"><option value="">全部</option><option v-for="(v,k) in kindLabel" :key="k" :value="k">{{v}}</option><option value="unused">未使用</option></select></div>
        <div class="shelf">
          <button v-for="s in files" :key="s.id" :title="s.name" :class="{selected:sourceId===s.id}" @click="selectFile(s)">
            <img v-if="s.kind==='image'" :src="sourceUrl(s.id)" loading="lazy" alt=""><video v-else-if="s.kind==='video'" :src="sourceUrl(s.id)" muted playsinline preload="metadata" @mouseenter="$event.target.play().catch(()=>{})" @mouseleave="$event.target.pause()"/><b v-else>♫</b>
            <span>{{s.name}}</span><small>{{kindLabel[s.kind]}} · {{references(s.id).length}} 处</small>
          </button>
        </div>
        <p class="hint" v-if="!files.length">{{library.length?'没有匹配项':'从电脑导入外部生成的素材。内置素材可在右侧「绑定位置」逐项查看。'}}</p>
        <template v-if="source"><h4 class="space">引用位置</h4><button v-for="s in references(source.id)" :key="s.key" class="link" @click="choose(s.key)">{{s.label}} ↗</button><p v-if="!references(source.id).length" class="hint">当前草稿未引用</p></template>
      </div>
      <div class="form-stack">
        <section class="panel pad">
          <h3>绑定位置 <span>{{kindLabel[slot.kind]}} · {{slot.width?`${slot.width} × ${slot.height}`:'MP3'}} {{slot.frames>1?`· ${slot.frames} 帧`:''}}</span></h3>
          <div class="bind-target"><input v-model="targetQuery" placeholder="搜索人物、技能或物品" aria-label="搜索用途" :disabled="busy"><select :value="targetQuery?'':target" aria-label="绑定位置" :disabled="busy" @change="choose($event.target.value)"><option v-if="targetQuery" disabled value="">{{choices.length?'选择搜索结果':'没有匹配项'}}</option><optgroup v-for="g in choices" :key="g.group" :label="g.group"><option v-for="s in g.list" :key="s.key" :value="s.key">{{draft.$media?.[s.key]?'● ':''}}{{s.label}}</option></optgroup></select></div>
          <div class="chips space"><button v-for="g in slotGroups" :key="g" :disabled="busy" :class="{selected:slot.group===g}" @click="choose((slots.find(s=>s.group===g&&s.hero===slot.hero&&(!s.skin||s.skin===slot.skin))||slots.find(s=>s.group===g)).key)">{{g}}</button></div>
        </section>
        <section class="panel pad" v-if="source">
          <h3>原片调整 <button class="link" @click="options=defaultOptions(slot,source)" :disabled="busy">重置参数</button></h3>
          <div class="source-meta">{{source.name}} · {{sizeText(source.size)}} <small v-if="source.width">{{source.width}} × {{source.height}}</small> <small v-if="source.duration">{{source.duration}} s {{source.fps?`· ${source.fps} fps`:''}}</small></div>
          <div class="crop-window checker" v-if="slot.kind!=='audio'" :style="frameStyle" @click="slot.role==='cast'&&!busy&&point($event)" :class="{pointable:slot.role==='cast'}">
            <img v-if="source.kind==='image'" :src="sourceUrl(source.id)" :style="transform" alt="原片调整">
            <video v-else ref="clip" :key="source.id" :src="sourceUrl(source.id)" :style="transform" muted playsinline @timeupdate="loop" />
            <template v-if="slot.role==='cast'"><i class="floor" :style="{top:options.footY/308*100+'%'}"></i><i class="anchor" :style="{left:options.footX/560*100+'%',top:options.footY/308*100+'%'}"></i></template>
          </div>
          <audio v-else controls ref="clip" :src="sourceUrl(source.id)" style="width:100%"/>
          <fieldset :disabled="busy">
            <template v-if="source.duration">
              <div class="between"><button class="secondary" @click="togglePlay">▶ / 暂停</button><button class="link" @click="mark('start')">设为起点</button><button class="link" @click="mark('end')">设为终点</button></div>
              <label v-for="edge in ['start','end']" :key="edge" class="slider">{{edge==='start'?'起点 / 秒':'终点 / 秒'}}<input type="range" min="0" :max="source.duration" step=".01" v-model.number="options[edge]" @input="seek(edge)"><input type="number" min="0" :max="source.duration" step=".01" v-model.number="options[edge]" @change="seek(edge)"></label>
            </template>
            <div class="grid space" v-if="source.kind!=='audio'">
              <label>画面适配<select v-model="options.fit"><option value="contain">完整显示</option><option value="cover">居中铺满</option></select></label>
              <label v-if="slot.role!=='prelude'">背景处理<select v-model="options.key"><option value="none">保留原始 / 透明通道</option><option value="green">绿幕抠像</option><option value="blue">蓝幕抠像</option><option value="color">指定颜色</option></select></label>
            </div>
            <template v-if="!['sound','prelude'].includes(slot.role)">
              <label v-if="options.key==='color'">背景色 <input type="color" v-model="options.color"></label>
              <label v-for="[k,title,min,max] in [['zoom','缩放 %',10,400],['x','水平 %',-100,100],['y','垂直 %',-100,100],...(options.key==='none'?[]:[['threshold','容差',0,255],['softness','柔边',1,255]])]" :key="k" class="slider">{{title}}<input type="range" :min="min" :max="max" v-model.number="options[k]"><input type="number" :min="min" :max="max" v-model.number="options[k]"></label>
            </template>
            <template v-if="slot.role==='sound'">
              <label class="slider">音效入点<input type="range" min="0" :max="frameCount(castArt[slot.art])-1" v-model.number="options.cue"><b>第 {{options.cue+1}} 帧</b></label>
              <button class="link" @click="options.cue=draft.$media?.['cast/'+slot.art]?.options.impact??castArt[slot.art].impact">对齐命中帧</button>
              <p class="hint">从所选帧开始发声，随战斗速度同步播放。动作结束时停止。</p>
            </template>
            <div v-if="idle" class="grid space"><label>播放速度<input type="number" v-model.number="options.speed" min="0.25" max="3" step=".05"></label><label><input type="checkbox" v-model="options.mirror"> 往返循环</label></div>
            <p v-if="slot.role==='prelude'" class="hint">保留背景，画面等比适配。选段统一转为 3.6 秒静音视频，按战斗默认速度约播放 4.5 秒。</p>
            <template v-if="slot.role==='cast'">
              <h3 class="space">战场定位 <span>点击画面标定脚底</span></h3>
              <div class="grid"><label v-for="[k,title] in [['footX','脚底 X'],['footY','脚底 Y'],['bodyHeight','身高 / 像素'],['split','分层线 X · 0 关闭'],...(options.split?[['contactX','目标 X'],['contactY','目标 Y']]:[])]" :key="k">{{title}}<input type="number" v-model.number="options[k]"></label></div>
              <label class="slider">命中帧<input aria-label="命中帧" type="range" min="1" :max="slot.frames-1" v-model.number="options.impact"><b>{{options.impact+1}} / {{slot.frames}}</b></label>
              <label class="slider" v-if="options.interval">三段间隔<input type="range" min="1" max="30" v-model.number="options.interval"><b>{{options.interval}} 帧</b></label>
            </template>
          </fieldset>
        </section>
        <section v-else class="panel pad"><h3>选择{{kindLabel[slot.kind]}}原片</h3><p class="hint">导入后可反复裁切、调整或绑定到其他位置。点击「生成预览」查看处理结果，再应用到草稿。</p>
          <button class="primary space" :disabled="loading||busy" @click="picker.click()">导入{{kindLabel[slot.kind]}}</button>
          <button class="secondary" v-if="active&&library.some(s=>s.id===active.source)" @click="selectFile(library.find(s=>s.id===active.source))">编辑当前原片</button>
        </section>
      </div>
      <div class="panel pad output">
        <h3>游戏预览 <span>{{compare?'内置原版':result?'新生成':active?'当前绑定':'内置原版'}}</span></h3>
        <p>{{slot.label}}</p>
        <MediaPreview :slot="slot" :binding="compare?null:(result||active)" :draft="draft"/>
        <p class="hint" v-if="result||active">输出 {{sizeText((result||active).size)}} · <button class="link" @click="compare=!compare">{{compare?'返回新版':'对照原版'}}</button></p>
        <p v-if="result?.edges?.length" class="warn">上下边缘有内容：{{result.edges.length}} 帧（从第 {{result.edges[0]}} 帧起），请核对头脚与背景。</p>
        <p v-if="result?.empty" class="warn">有 {{result.empty}} 帧完全透明，请检查抠像。</p>
        <p v-if="validation||error" role="alert" class="error">{{validation||error}}</p>
        <div class="stack-actions">
          <button v-if="source" class="secondary" :disabled="busy||!!validation" @click="generate">{{status||'生成预览'}}</button>
          <button v-if="source" class="primary" :disabled="busy||!result||inUse||compare" @click="apply">{{inUse?'已应用':'应用到草稿'}}</button>
          <button v-if="source&&slot.skin&&slot.role!=='avatar'" class="secondary" :disabled="busy||!!validation" @click="paired">{{idle?'同时生成两套待机':'一键生成立绘、卡面与战场形象'}}</button>
          <button v-if="slot.role==='sound'" class="link" :disabled="busy" @click="choose('cast/'+slot.art)">预览草稿动作与音效 →</button>
          <button v-if="slot.role==='cast'" class="link" :disabled="busy" @click="choose('sound/'+slot.art)">调整配套音效 →</button>
          <button v-if="slot.trial" class="secondary" :disabled="busy" @click="emit('trial',slot.trial)">▷ 木桩试打草稿</button>
          <button v-if="active" class="link" :disabled="busy" @click="emit('change',{[target]:null})">恢复内置素材</button>
        </div>
        <p class="hint" v-if="slot.role==='portrait'||slot.role==='arena'">仅替换静态图时，原版待机自动隐藏。需动态展示时，请绑定同外观的待机视频。</p>
        <p class="hint" v-if="source">原片调整区显示裁切。抠像与最终画质以生成预览为准。试跑只读取已应用的草稿。</p>
      </div>
    </div>
  </main>
</template>
