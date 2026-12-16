import { describe, it, expect, afterEach, vi } from 'vitest'
import { slots, slotMap, checkOptions, defaultOptions, validateMedia } from '../mediaSlots.js'
import { originalCasts, castProfile, frameCount } from '../../plugins/skillCasts.js'

const clip = {kind:'video', duration:4, fps:24}
const file = 'a'.repeat(64)+'.webp'
const source = 'b'.repeat(64)
const binding = {file,source,size:2048,options:defaultOptions(slotMap.get('gear/head'))}

describe('工坊素材校验',()=>{
  it('每招的战场动作和独立音轨使用同一试打入口',()=>{
    expect(slotMap.size).toBe(slots.length)
    for(const [art,profile] of Object.entries(originalCasts)){
      const cast=slotMap.get(`cast/${art}`), sound=slotMap.get(`sound/${art}`)
      expect(cast.frames).toBe(frameCount(profile))
      expect(sound.trial).toBe(cast.trial)
      const audio={kind:'audio',duration:2}
      const options={...defaultOptions(sound,audio),cue:profile.impact}
      expect(checkOptions(sound,options,audio)).toBe('')
      expect(checkOptions(sound,{...options,cue:cast.frames},audio)).toBeTruthy()
    }
  })
  it('拒绝外部路径、音视频类型混用与未知用途',()=>{
    expect(validateMedia({'gear/head':binding})).toEqual([])
    for (const invalid of [{'gear/head':{...binding,file:'../test.webp'}},{'sound/huifeng':binding},{'gear/unknown':binding}]){
      expect(validateMedia(invalid)).toHaveLength(1)
    }
  })
  it('调整三段命中不会增加段数或修改原版时间轴',()=>{
    const s=slotMap.get('cast/xinghe'), options={...defaultOptions(s,clip),impact:51,interval:10}
    const before={...originalCasts.xinghe}
    expect(checkOptions(s,options,clip)).toBe('')
    expect(checkOptions(s,{...options,impact:52},clip)).toBeTruthy()
    expect(checkOptions(s,{...options,interval:0},clip)).toBeTruthy()
    expect(castProfile(s.art,{options})).toMatchObject({impact:51,interval:10,ultimate:true})
    expect(originalCasts.xinghe).toEqual(before)
  })
  it('待机要求至少两帧，不能传静态图片或空片段',()=>{
    const s=slotMap.get('hero/shen-zhaoxue/1/portrait-idle')
    const options=defaultOptions(s,clip)
    expect(checkOptions(s,options,clip)).toBe('')
    expect(checkOptions(s,options,{kind:'image'})).toBeTruthy()
    expect(checkOptions(s,{...options,end:0},clip)).toBeTruthy()
    expect(checkOptions(s,{...options,end:.1},{...clip,fps:10})).toBeTruthy()
  })
})

describe('工坊草稿游戏预览',()=>{
  afterEach(()=>{
    sessionStorage.removeItem('studio:preview')
    history.replaceState(null,'','/')
    vi.resetModules()
  })
  it('覆盖只作用于所选外观，静态立绘不会被旧待机遮挡',async()=>{
    const hero='shen-zhaoxue'
    const key=`hero/${hero}/1/portrait`
    const idle={file:'c'.repeat(64)+'.webp',options:{start:1,end:4.6,speed:2,mirror:true}}
    history.replaceState(null,'','/?studioPreview=1')
    sessionStorage.setItem('studio:preview',JSON.stringify({$media:{[key]:binding,[`hero/${hero}/2/portrait-idle`]:idle}}))
    vi.resetModules()
    const {portraitUrl}=await import('../../plugins/workshopMedia.js')
    const {getHeroMotionProfile}=await import('../../plugins/heroMotion.js')
    expect(portraitUrl(hero,1,'portrait')).toContain(file)
    expect(getHeroMotionProfile(portraitUrl(hero,1,'portrait'))).toBeNull()
    const profile=getHeroMotionProfile(portraitUrl(hero,2,'portrait'))
    expect(profile.src).toContain(idle.file)
    expect(profile.frameMs).toBeCloseTo(50)
    expect(profile.mirrorLoop).toBe(true)
    expect(getHeroMotionProfile(portraitUrl(hero,3,'portrait')).src).toContain('3-portrait-video-v1.webp')
  })
  it('独立头像和专属装备优先，缺省时回退到卡面和部位图',async()=>{
    const hero='shen-zhaoxue', custom={file:'e'.repeat(64)+'.webp'}, male={file:'d'.repeat(64)+'.webp'}
    history.replaceState(null,'','/?studioPreview=1')
    sessionStorage.setItem('studio:preview',JSON.stringify({$media:{
      [`hero/${hero}/1/card`]:binding,[`hero/${hero}/1/avatar`]:custom,[`hero/${hero}/2/card`]:binding,
      'gear/artifact':binding,'legend/frost_clasp':custom,'legend/frost_clasp@m':male,
      'gear/head':binding,'gear/head@m':male,'gear-set/hero_frost/head':custom,'gear-set/hero_frost/head@m':male,
      'gear-set/flame_blade/artifact':binding,'gear-set/flame_blade/artifact@m':custom
    }}))
    vi.resetModules()
    const {portraitUrl,equipmentIcon,equipmentArtSources}=await import('../../plugins/workshopMedia.js')
    expect(slotMap.get('gear-set/hero_frost/head')).toMatchObject({role:'icon',width:256,height:256})
    expect(equipmentArtSources({slot:'head',setId:'hero_frost'})).toEqual([expect.stringContaining(custom.file),expect.stringContaining(file)])
    expect(slotMap.get('gear-set/flame_blade/artifact@m')).toMatchObject({role:'icon',width:256,height:256})
    expect(slotMap.get('gear-set/hero_frost/head@m')).toMatchObject({role:'icon',width:256,height:256})
    expect(slotMap.get('gear/head@m')).toMatchObject({role:'icon',width:256,height:256})
    expect(slotMap.get('legend/frost_clasp@m')).toMatchObject({role:'icon',width:256,height:256})
    expect(equipmentArtSources({slot:'head',setId:'hero_frost'},'head','m')).toEqual([expect.stringContaining(male.file)])
    expect(equipmentArtSources({slot:'artifact',legendaryEffect:'frost_clasp'},'artifact','m')).toEqual([expect.stringContaining(male.file),expect.stringContaining(file)])
    expect(equipmentArtSources({slot:'wrist'},'wrist','m')).toEqual([])
    expect(equipmentArtSources({slot:'artifact',setId:'flame_blade'},'artifact','m')).toEqual([expect.stringContaining(custom.file),expect.stringContaining(file)])
    expect(equipmentArtSources({slot:'artifact',setId:'flame_blade'},'artifact','f')).toEqual([expect.stringContaining(file)])
    expect(portraitUrl(hero,1,'avatar')).toContain(custom.file)
    expect(portraitUrl(hero,1,'card')).toContain(file)
    expect(portraitUrl(hero,2,'avatar')).toContain(file)
    expect(equipmentIcon({slot:'artifact',legendaryEffect:'frost_clasp'})).toContain(custom.file)
    expect(equipmentIcon({slot:'artifact',legendaryEffect:'frost_clasp'},'', 'm')).toContain(male.file)
    expect(equipmentIcon({slot:'artifact'})).toContain(file)
    expect(equipmentIcon({slot:'belt'},'default')).toBe('default')
    expect(equipmentIcon({slot:'belt'},'default','m')).toBe('default')
  })
})
