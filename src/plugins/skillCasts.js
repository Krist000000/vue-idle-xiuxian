import { tune } from './balance.js'
import { mediaBinding, mediaUrl } from './workshopMedia.js'

export const SKILL_MOTION_SCALE = 1.25

export const originalCasts = {
  // Foot and contact points measured in a 560 × 308 source frame. The two
  // layers move independently; never stretch the actor to fit the battlefield.
  huifeng: { name:'回锋', hero:'shen-zhaoxue', impact:35, foot:[177,278], contact:[408,130], split:294 },
  chuanshuang: { name:'穿霜', hero:'shen-zhaoxue', impact:30, foot:[180,276], contact:[426,150], split:310 },
  baidengfen: { name:'百灯焚', hero:'zhu-hongling', impact:29, foot:[120,283], contact:[379,147], split:217 },
  fenglu: { name:'封炉', hero:'zhu-hongling', impact:31, foot:[103,279], contact:[382,181], split:203 },
  huichun: { name:'回春引', hero:'wen-qingheng', impact:32, foot:[280,278], support:true },
  humai: { name:'护脉', hero:'wen-qingheng', impact:30, foot:[275,288], bodyHeight:273, arenaEdit:true, support:true },
  lishan: { name:'立山', hero:'pei-zhenyue', impact:28, foot:[274,302], bodyHeight:285, support:true },
  kouguan: { name:'叩关', hero:'pei-zhenyue', impact:25, foot:[280,288], bodyHeight:285, arenaEdit:true },
  luoshu: { name:'落枢', hero:'xie-guanxing', impact:24, foot:[248,301], bodyHeight:281, support:true },
  zhaoxing: { name:'照星', hero:'xie-guanxing', impact:33, foot:[255,288], bodyHeight:275, arenaEdit:true },
  shuangtian: { name:'霜天一线', hero:'shen-zhaoxue', impact:48, foot:[184,275], ultimate:true },
  denghai: { name:'焚天灯海', hero:'zhu-hongling', impact:53, foot:[192,275], ultimate:true },
  qinglian: { name:'青莲复生', hero:'wen-qingheng', impact:38, foot:[278,292], bodyHeight:278, ultimate:true, support:true },
  tianmen: { name:'镇岳天门', hero:'pei-zhenyue', impact:46, foot:[276,282], bodyHeight:272, ultimate:true },
  xinghe: { name:'星河九转', hero:'xie-guanxing', impact:34, foot:[280,288], bodyHeight:280, ultimate:true, interval:10 }
}
export function castProfile(art,binding) {
  const base=originalCasts[art]
  if (!binding) return base
  const o=binding.options
  return {...base,custom:true,impact:o.impact,interval:o.interval,foot:[o.footX,o.footY],bodyHeight:o.bodyHeight,
    contact:[o.contactX,o.contactY],split:o.split}
}
export const castArt = Object.fromEntries(Object.keys(originalCasts).map(art=>[art,castProfile(art,mediaBinding(`cast/${art}`))]))
export const frameCount = profile => profile.ultimate ? 72 : 48
export const defaultCastIds = {
  'shen-zhaoxue:1':'huifeng', 'shen-zhaoxue:2':'chuanshuang',
  'zhu-hongling:1':'baidengfen', 'zhu-hongling:2':'fenglu',
  'wen-qingheng:0':'huichun', 'wen-qingheng:extra':'humai',
  'pei-zhenyue:0':'lishan', 'pei-zhenyue:extra':'kouguan',
  'xie-guanxing:0':'luoshu', 'xie-guanxing:extra':'zhaoxing',
  'rage:shen-zhaoxue':'shuangtian', 'rage:zhu-hongling':'denghai',
  'rage:wen-qingheng':'qinglian', 'rage:pei-zhenyue':'tianmen', 'rage:xie-guanxing':'xinghe'
}
export const hitEffects = ['auto','mirrorBurst','dashStep','dashSurge','arcEcho','markEcho','lineNight','breakLine','sheathDraw','myriadMark','quakeStomp','mountainBreak','thrust','slashQuick','pierceFrost','slashBack','sweepWide','slashHeavy','skyRend','boundlessSword','swordMark','markDouble','shieldBreak','snowBurst','sweepBurst','frostShatter','crit','boundlessBurst','hit','slashArc','impact','lightning','flames','crystal','vortex','star','hexagram','tornado','spikes','waves','cloud','vines','slash','sheath','dashWind','groundCrack','guardClang','heavySlam']
export function hitEffect(id) {
  return id ? tune('skills',id,'hitFx','auto',{options:hitEffects}) : 'auto'
}
const normalIds = Object.keys(defaultCastIds).filter(id=>!id.startsWith('rage:'))
const baseNormalDuration = id => tune('skills', id, 'durationMs', 1500, { min:800, max:3500, integer:true })
const normalDuration = id => baseNormalDuration(id) * SKILL_MOTION_SCALE
export function rageDuration(draft) {
  const total = normalIds.reduce((sum,id)=>sum+(draft ? Number(draft[`skills/${id}/durationMs`] ?? 1500) : baseNormalDuration(id)),0)
  return 1.5 * total / normalIds.length * SKILL_MOTION_SCALE
}
export function castConfig(id) {
  if (!id) return
  const ultimate = id.startsWith('rage:')
  const hero = ultimate ? id.slice(5) : id.split(':')[0]
  const options = ['auto', ...Object.keys(castArt).filter(k => castArt[k].hero === hero && Boolean(castArt[k].ultimate) === ultimate)]
  const art = tune(ultimate?'rage':'skills', ultimate?hero:id, 'animation', defaultCastIds[id] || 'auto', { options })
  const duration = ultimate ? rageDuration() : normalDuration(id)
  if (art !== 'auto' && options.includes(art)) return { art, duration, impact:castArt[art].impact, frames:frameCount(castArt[art]) }
}

export function planCasts(beats, players) {
  const casts = {}
  const seen = new Set()
  for (const [i,b] of beats.entries()) {
    if (!b.skillId || b.isDodged || !['hit','cast','heal','shield'].includes(b.kind)) continue
    const hero = players.find(p=>p.memberId === b.attackerId)?.heroCombat?.id
    if (!hero || (b.ultimate ? b.skillId !== `rage:${hero}` : !b.skillId.startsWith(hero + ':'))) continue
    const cast = castConfig(b.skillId)
    const key = `${b.attackerId}:${b.castEvent ?? i}`
    if (!cast || seen.has(key)) continue
    seen.add(key)
    casts[i] = cast
  }
  return casts
}

const cache = new Map()
export function originalCastUrl(art, sound=false) {
  const file = !sound && originalCasts[art].arenaEdit ? `${art}-arena-v2` : art
  return `${import.meta.env.BASE_URL}fx/casts/${file}.${sound?'mp3':'webp'}${art==='shuangtian'?'?v=2':''}`
}
export function warmCast(art, override) {
  if (!castArt[art]) return
  const url=override || mediaUrl(`cast/${art}`,originalCastUrl(art))
  if (!cache.has(url)) {
    const img = new Image()
    img.src = url
    if(cache.size>=5)cache.delete(cache.keys().next().value)
    cache.set(url, img)
    img.onerror = () => { if(cache.get(url)===img)cache.delete(url) }
  }
  return cache.get(url)
}
