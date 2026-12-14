import { ref } from 'vue'

const storageKey = 'idle_xiuxian_battle_sound'
const enabled = ref(typeof localStorage !== 'undefined' && localStorage.getItem(storageKey) === 'on')
let context

const cues = {
  ultimate: ['triangle', 690, 46, .52],
  hit: ['triangle', 190, 78, .1],
  sword: ['triangle', 740, 155, .12],
  fire: ['sawtooth', 260, 68, .13],
  medicine: ['sine', 430, 650, .16],
  guard: ['triangle', 230, 430, .13],
  array: ['sine', 530, 810, .16],
  enemy: ['triangle', 145, 58, .13],
  crit: ['triangle', 510, 100, .15],
  dodge: ['sine', 525, 320, .1],
  block: ['triangle',1280,420,.18],
  counter: ['sawtooth',165,35,.24],
  finish: ['triangle', 330, 110, .22]
}

export function useBattleSound() {
  // AudioContext must start after a real user gesture on mobile browsers.
  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!enabled.value || !Audio) return
    try {
      context ||= new Audio()
      if (context.state === 'suspended') context.resume().catch(() => {})
    } catch { /* Audio is optional on unsupported devices. */ }
  }

  function toggle() {
    enabled.value = !enabled.value
    localStorage.setItem(storageKey, enabled.value ? 'on' : 'off')
    if (enabled.value) unlock()
    else context?.suspend().catch(() => {})
  }

  function play(beat, styleId, boss) {
    if (!enabled.value || context?.state !== 'running' || document.hidden || navigator.onLine === false) return
    let cue
    if (beat.ultimate) cue = 'ultimate'
    else if (beat.isDodged) cue = 'dodge'
    else if (beat.blocked) cue='block'
    else if (/反击|防反/.test(beat.skillName)) cue='counter'
    else if (beat.hpLost > 0 && ((boss && beat.defenderId === 'enemy' && beat.defenderHP === 0) || beat.chainIndex === 5)) cue = 'finish'
    else if (beat.kind === 'heal') cue = 'medicine'
    else if (beat.kind === 'shield' || beat.shieldAbsorbed > 0) cue = 'guard'
    else if (beat.isCrit) cue = 'crit'
    else if (beat.kind === 'dot') return
    else cue = beat.skillName || styleId === 'enemy' ? styleId : 'hit'

    const [type, from, to, duration] = cues[cue] || cues.hit
    const now = context.currentTime
    const tone = context.createOscillator()
    const volume = context.createGain()
    tone.type = type
    const pitch = beat.chainIndex && cue !== 'finish' && !beat.isDodged ? 1 + .085 * (beat.chainIndex - 1) : 1
    tone.frequency.setValueAtTime(from * pitch, now)
    tone.frequency.exponentialRampToValueAtTime(to, now + duration)
    volume.gain.setValueAtTime(.001, now)
    volume.gain.exponentialRampToValueAtTime(cue === 'finish' ? .11 : .06, now + .012)
    volume.gain.exponentialRampToValueAtTime(.001, now + duration)
    tone.connect(volume).connect(context.destination)
    tone.onended = () => { tone.disconnect(); volume.disconnect() }
    tone.start(now)
    tone.stop(now + duration)
  }

  // Pentatonic plucked ostinato. Keep a single short bar scheduled; muted tabs do no synthesis.
  function score(boss,active) {
    let bar=0
    const tick=()=>{
      if(!enabled.value || context?.state!=='running' || document.hidden || !active())return
      const root=[146.83,110,130.81,98][bar++%4]
      const notes=boss()?[1,1.5,2,2.4,3,2.4,2,1.5]:[1,1.5,2.4,2]
      notes.forEach((r,i)=>{
        const t=context.currentTime+i*2/notes.length
        const voice=context.createOscillator(),amp=context.createGain()
        voice.type=i?'triangle':'sine';voice.frequency.value=root*r
        amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(i?.021:.045,t+.018);amp.gain.exponentialRampToValueAtTime(.0001,t+.68)
        voice.connect(amp).connect(context.destination);voice.start(t);voice.stop(t+.7)
        voice.onended=()=>{voice.disconnect();amp.disconnect()}
      })
    }
    const timer=setInterval(tick,2000)
    return ()=>clearInterval(timer)
  }
  return { enabled, unlock, toggle, play, score }
}
