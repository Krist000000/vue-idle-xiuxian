import { HEROES } from '../plugins/heroProgression.js'
import { heroGear } from '../plugins/heroGear.js'
import { castArt, defaultCastIds, frameCount } from '../plugins/skillCasts.js'
import { equipmentTypeNames } from '../plugins/gacha.js'
import { pillRecipes } from '../plugins/pills.js'
import { allMaterials } from '../plugins/materials.js'
import { heroSlot, setIconSlot, gearSlot, legendSlot } from '../plugins/workshopMedia.js'
import { setBonuses } from '../plugins/buildSystem.js'

export const slots = []
const add = (key, group, label, role, width, height, frames = 1, extra = {}) => {
  const kind = role === 'sound' ? 'audio' : frames > 1 || role === 'prelude' ? 'video' : 'image'
  const ext = role === 'sound' ? 'mp3' : role === 'prelude' ? 'mp4' : 'webp'
  slots.push({ key, group, label, role, width, height, frames, kind, ext, ...extra })
}
for (const { id, name } of HEROES) {
  for (const skin of [1, 2, 3]) {
    for (const [role, title, w, h, n] of [
      ['portrait', '人物立绘', 900, 1350, 1], ['card', '卡面', 360, 540, 1], ['avatar', '头像', 256, 256, 1], ['arena', '战场形象', 512, 512, 1],
      ['portrait-idle', '人物待机', 384, 528, 36], ['arena-idle', '战场待机', 192, 264, 24]
    ]) add(heroSlot(id,skin,role), n === 1 ? '人物外观' : '动态待机', `${name} · 外观 ${skin} · ${title}`, role,w,h,n,{hero:id,skin})
  }
  add(`prelude/${id}`, '大招特写', `${name} · 准备特写`, 'prelude',800,440,1,{hero:id,trial:`rage:${id}`})
  for (const [trial, art] of Object.entries(defaultCastIds)) {
    const profile = castArt[art]
    if (profile.hero !== id) continue
    const meta = {hero:id,trial,art}
    add(`cast/${art}`, '技能动作', `${name} · ${profile.name}`, 'cast',560,308,frameCount(profile),meta)
    add(`sound/${art}`, '技能音效', `${name} · ${profile.name} · 音效`, 'sound',0,0,1,meta)
  }
}
for (const [slot,name] of Object.entries(equipmentTypeNames)) {
  add(gearSlot(slot),'装备图标',`${name} · ${slot}`,'icon',256,256)
  add(gearSlot(slot,'m'),'装备图标',`${name} · 男式 · ${slot}`,'icon',256,256)
}
for (const set of setBonuses) {
  for (const slot of set.pieces) {
    add(setIconSlot(set.id,slot),'装备图标',`${set.name} · ${equipmentTypeNames[slot]} · ${slot}`,'icon',256,256)
    add(setIconSlot(set.id,slot,'m'),'装备图标',`${set.name} · ${equipmentTypeNames[slot]} · 男式 · ${slot}`,'icon',256,256)
  }
}
for (const {legendary} of heroGear) {
  add(legendSlot(legendary.id),'装备图标',`传奇 · ${legendary.name}`,'icon',256,256)
  add(legendSlot(legendary.id,'m'),'装备图标',`传奇 · ${legendary.name} · 男式`,'icon',256,256)
}
for (const {id,name} of pillRecipes) add(`pill/${id}`,'丹药图标',name,'icon',256,256)
for (const {id,name,kind} of allMaterials) add(`material/${id}`,kind === 'herb' ? '灵草图标' : '材料图标',name,'icon',256,256)
export const slotMap = new Map(slots.map(s => [s.key,s]))
export const slotGroups = [...new Set(slots.map(s=>s.group))]

export function defaultOptions(slot, source) {
  const p = castArt[slot.art]
  return { fit:['card','avatar'].includes(slot.role)?'cover':'contain', zoom:100, x:0, y:0, key:'none', color:'#00ff00', threshold:18, softness:42,
    ...(slot.role==='sound'?{cue:0}:{}),
    start:0,end:Math.min(12,source?.duration || 1),speed:1, mirror:false, impact:p?.impact || 1, interval:p?.interval || 0,
    footX:280,footY:288,bodyHeight:270,split:0,contactX:408,contactY:130 }
}

export function checkOptions(slot, o, source) {
  if (!source || source.kind !== slot.kind) return '素材类型与用途不一致'
  const within = (v,low,high) => Number.isFinite(v) && v>=low && v<=high
  if (!o || !['contain','cover'].includes(o.fit) || !['none','green','blue','color'].includes(o.key) || !/^#[\da-f]{6}$/i.test(o.color) ||
    !within(o.threshold,0,255) || !within(o.softness,1,255) || !within(o.zoom,10,400) || !within(o.x,-100,100) || !within(o.y,-100,100)) return '请检查画面参数'
  if (slot.kind!=='image' && (!within(o.start,0,source.duration) || !within(o.end,o.start+.099,source.duration+.001) || o.end-o.start>30.001)) return '请选择 0.1～30 秒的有效片段'
  if (slot.role==='prelude' && o.end-o.start<.5) return '准备特写至少需要 0.5 秒'
  if (slot.role==='sound' && (!Number.isInteger(o.cue??0) || !within(o.cue??0,0,frameCount(castArt[slot.art])-1))) return '音效起始帧超出演出范围'
  if (slot.frames>1 && (o.end-o.start)*source.fps<2) return '请至少选择两帧视频'
  if (!within(o.speed,.25,3) || typeof o.mirror!=='boolean') return '请检查循环速度'
  if (slot.role==='cast') {
    if (!within(o.footX,0,560) || !within(o.footY,0,308) || !within(o.bodyHeight,60,308) ||
        (o.split!==0 && !within(o.split,40,460)) || !within(o.contactX,0,560) || !within(o.contactY,0,308)) return '请检查脚底、身高与特效锚点'
    const multi = !!castArt[slot.art].interval
    if (!Number.isInteger(o.impact) || !Number.isInteger(o.interval) || (multi ? o.interval<1 : o.interval!==0) ||
        !within(o.impact,1,slot.frames-1-2*o.interval)) return '命中帧必须在演出范围内，请同时检查多段间隔'
  }
  return ''
}

export function validateMedia(media) {
  if (!media || typeof media!=='object' || Array.isArray(media)) return ['素材绑定格式无效']
  const errors=[]
  for (const [key,b] of Object.entries(media)) {
    const s=slotMap.get(key)
    if (!s || !b || typeof b.file!=='string' || !/^[a-f0-9]{64}\.(webp|mp4|mp3)$/.test(b.file) || !b.file.endsWith('.'+s.ext) || typeof b.source!=='string' || !/^[a-f0-9]{64}$/.test(b.source) || !Number.isInteger(b.size) || b.size<1 || b.size>25*1024*1024 ||
        checkOptions(s,b.options,{kind:s.kind,duration:120,fps:240})) errors.push(`素材配置无效：${key}`)
  }
  return errors
}
