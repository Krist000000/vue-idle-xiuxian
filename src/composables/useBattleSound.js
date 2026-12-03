import { ref } from 'vue'

const storageKey = 'idle_xiuxian_battle_sound'
const enabled = ref(typeof localStorage !== 'undefined' && localStorage.getItem(storageKey) === 'on')
let context

const cues = {
  hit: ['triangle', 190, 78, .1],
  sword: ['triangle', 740, 155, .12],
  fire: ['sawtooth', 260, 68, .13],
  medicine: ['sine', 430, 650, .16],
  guard: ['triangle', 230, 430, .13],
  array: ['sine', 530, 810, .16],
  enemy: ['triangle', 145, 58, .13],
  crit: ['triangle', 510, 100, .15],
  dodge: ['sine', 525, 320, .1],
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
    if (beat.isDodged) cue = 'dodge'
    else if (boss && beat.hpLost > 0 && beat.defenderId === 'enemy' && beat.defenderHP === 0) cue = 'finish'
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
    tone.frequency.setValueAtTime(from, now)
    tone.frequency.exponentialRampToValueAtTime(to, now + duration)
    volume.gain.setValueAtTime(.001, now)
    volume.gain.exponentialRampToValueAtTime(cue === 'finish' ? .11 : .06, now + .012)
    volume.gain.exponentialRampToValueAtTime(.001, now + duration)
    tone.connect(volume).connect(context.destination)
    tone.onended = () => { tone.disconnect(); volume.disconnect() }
    tone.start(now)
    tone.stop(now + duration)
  }

  return { enabled, unlock, toggle, play }
}
