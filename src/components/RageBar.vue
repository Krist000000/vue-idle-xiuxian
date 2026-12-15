<template>
  <section v-if="slots.length" class="rage-dock" :class="{ simple }" aria-label="怒气大招">
    <div class="rage-head">
      <strong>怒气 · 大招</strong>
      <span>{{ practice ? '蓄满后点击释放' : '满怒可预约下回合' }}</span>
      <button v-if="!practice" type="button" :aria-label="`切换大招策略：${controls.rageMode}`" @click="controls.rageMode = rageModes[(rageModes.indexOf(controls.rageMode)+1)%rageModes.length]">
        {{ controls.rageMode }} ↻
      </button>
    </div>
    <div class="rage-slots">
      <button v-for="{ player, skill, amount, ready } in slots" :key="player.memberId" type="button"
        class="rage-slot" :class="{ ready, queued: player.rage.queued }" :style="{ '--ink': skill.color }"
        :disabled="!ready || (practice && playing) || !online" :title="skill.name + ' · ' + skill.effect"
        :aria-label="`${player.name} ${skill.name} ${skill.effect} 怒气${amount}/${RAGE_MAX} ${player.rage.queued ? '取消预约' : '释放大招'}`"
        @click="request(player)">
        <span class="rage-name">{{ player.name }}<b>{{ amount }}</b></span>
        <span class="rage-track"><i :style="{ width: `${amount}%` }"></i></span>
        <span class="rage-skill">{{ player.rage.queued ? '已预约' : ready ? (practice ? '释放' : '预约') + ' · ' + skill.name : skill.name }}</span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { battleControls as controls, rageModes } from '../plugins/battleControls.js'
import { RAGE_MAX, ultimates } from '../plugins/rage.js'

const props = defineProps({ players: Array, resources: Object, playing: Boolean, practice: Boolean, online: Boolean, simple: Boolean })
const emit = defineEmits(['ultimate'])
const slots = computed(() => props.players.filter(p => p.rage).map(player => {
  const amount = props.resources[player.memberId]?.rage ?? 0
  const ready = amount === RAGE_MAX && player.rage.value === RAGE_MAX && player.currentHealth > 0
  return { player, skill: ultimates[player.heroCombat.id], amount, ready }
}))
function request(player) {
  if (props.practice) return emit('ultimate', player)
  player.rage.queued = !player.rage.queued
}
</script>

<style scoped>
.rage-dock { padding: 4px 3px; background:linear-gradient(90deg,transparent,#0c2028b8,transparent); }
.rage-head,.rage-name { display:flex; align-items:center; gap:6px; }
.rage-head { color:#c0cfcf; font-size:11px; min-height:23px; margin-bottom:3px; }
.rage-head strong { font:600 13px var(--ui-font-serif,serif); color:#f8d698; letter-spacing:.12em; }
.rage-head button { margin-left:auto; padding:5px 9px; background:#102834; color:#cdddda; border:1px solid #84704f; border-radius:4px; font-size:12px; cursor:pointer; }
.rage-head button[aria-pressed=true] { color:#ffe2a3; background:#49361e; }
.rage-slots { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(89px,100%),1fr)); gap:5px; }
.rage-slot { position:relative; overflow:hidden; min-width:0; min-height:49px; padding:4px 6px; border:1px solid #b999654d; border-radius:5px; background:#081820; color:#e9dfcc; font:12px/1.2 var(--ui-font-serif,serif); opacity:1; }
.rage-name { justify-content:space-between; font-size:12px; }
.rage-name b { font:600 11px system-ui; color:var(--ink); }
.rage-track { display:block; height:5px; margin:4px 0; background:#31404a; border-radius:4px; overflow:hidden; }
.rage-track i { display:block; height:100%; background:linear-gradient(90deg,var(--ink),#fff7bf); }
.rage-skill { display:block; color:var(--ink); font-size:11px; }
.rage-slot.ready { cursor:pointer; border-color:var(--ink); box-shadow:inset 0 0 14px color-mix(in srgb,var(--ink) 22%,transparent); }
.ready .rage-skill { color:#fff2c8; text-shadow:0 0 8px var(--ink); }
.rage-slot.queued { border-color:#fff2b4; background:#4a351e; }
@media(prefers-reduced-motion:no-preference) {
  .rage-dock:not(.simple) .rage-track i { transition:width .2s; }
  .rage-dock:not(.simple) .ready::after { content:''; position:absolute; inset:0; background:linear-gradient(116deg,transparent 36%,#fff6 49%,transparent 62%); animation:gleam 2s infinite; }
  @keyframes gleam { 0% { transform:translateX(-100%) } 62%,100% { transform:translateX(110%) } }
}
</style>
