<template>
  <Teleport to="body">
    <dialog ref="dialog" class="dummy-practice" aria-labelledby="dummy-practice-title" @close="emit('close')"
      @keydown.esc.stop.prevent="dialog.close()">
      <header class="dummy-header">
        <div>
          <small>无限气血 · 永不还手 · 不耗灵力 · 无奖励</small>
          <h2 id="dummy-practice-title">大木桩 · 演武场</h2>
        </div>
        <button type="button" class="btn btn-small" autofocus @click="dialog.close()">关闭</button>
      </header>
      <p class="dummy-tip">选择弟子后点击技能即可试招，伤害数字即真实输出。开启「强敌模式」并重置木桩，可验证连招编排在首回合的触发。</p>

      <BattleStage :encounter="encounterView" practice />

      <div v-if="!players.length" class="dummy-empty">队伍为空，请先在修炼页编组出战队伍。</div>
      <div v-else class="dummy-controls">
        <div class="member-tabs">
          <button v-for="p in players" :key="p.memberId" type="button" class="member-tab"
            :class="{ active: p.memberId === selectedId }" @click="selectedId = p.memberId">
            {{ p.name }}
          </button>
        </div>
        <div class="skill-bar">
          <button type="button" class="skill-btn attack" :disabled="busy || !available" @click="cast('attack')">⚔️ 普攻</button>
          <button v-for="sk in selectedSkills" :key="sk.id" type="button" class="skill-btn"
            :disabled="busy || !available" :title="sk.description || sk.name" @click="cast(sk.id)">
            {{ sk.name }}<small v-if="sk.spiritCost"> {{ sk.spiritCost }}灵</small>
          </button>
        </div>
        <div class="dummy-options">
          <label class="strong-toggle">
            <input type="checkbox" v-model="strongMode" @change="applyStrongMode" />
            强敌模式（触发连招）
          </label>
          <button type="button" class="btn btn-small" :disabled="busy || !available" @click="autoRound">🎲 常规一轮</button>
          <button type="button" class="btn btn-small" :disabled="busy" @click="resetDummy">♻️ 重置木桩</button>
        </div>
        <table class="dummy-stats">
          <thead>
            <tr><th>弟子</th><th>总伤害</th><th>本轮</th><th>暴击</th><th>治疗</th></tr>
          </thead>
          <tbody>
            <tr v-for="p in players" :key="'stat-' + p.memberId" :class="{ selected: p.memberId === selectedId }">
              <td>{{ p.name }}</td>
              <td>{{ formatNumber(statOf(p.memberId).playerDamage) }}</td>
              <td>{{ formatNumber(lastRound[p.memberId] || 0) }}</td>
              <td>{{ statOf(p.memberId).critCount }}</td>
              <td>{{ formatNumber(statOf(p.memberId).playerHeal) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <footer>
        <small v-if="!available">请联网并保持此页面在前台。</small>
        <small v-else>演武血量与统计独立于挂机；关闭后队伍状态恢复如前。</small>
      </footer>
    </dialog>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import BattleStage from './BattleStage.vue'
import { useIdleSystem } from '../composables/useIdleSystem'
import { setDummyStrongMode } from '../plugins/dummyPractice.js'
import { motionDuration } from '../plugins/motionSpeed.js'
import { formatNumber } from '../utils/formatNumber.js'

const emit = defineEmits(['close'])
const dialog = ref(null)
const idle = useIdleSystem()

// 演武会把队伍重建为满血：先快照挂机侧状态，关闭时恢复
const teamSnapshot = idle.teamMemberStates.value.map(ms => ({ ...ms }))
let enc = idle.prepareDummyPractice()
const encounterView = shallowRef(enc)
const selectedId = ref(enc.players[0]?.memberId ?? null)
const strongMode = ref(false)
const busy = ref(false)
const available = ref(!document.hidden && navigator.onLine)
const lastRound = ref({})
let lockTimer

const players = computed(() => enc.players)
const selectedSkills = computed(() => {
  const p = enc.players.find(pl => pl.memberId === selectedId.value)
  if (!p) return []
  if (p.heroCombat) return p.heroCombat.actives || []
  const ms = idle.teamMemberStates.value.find(m => m.memberId === p.memberId)
  return (ms?.skills || []).filter(sk => sk.type === 'active')
})

function statOf(memberId) {
  return enc.combatStats[memberId] || { playerDamage: 0, playerHeal: 0, critCount: 0 }
}

function updateAvailability() {
  available.value = !document.hidden && navigator.onLine
}

async function runRound(forced) {
  if (busy.value || !available.value || !enc.players.length) return
  busy.value = true
  enc.forcedActions = forced
  const before = Object.fromEntries(enc.players.map(p => [p.memberId, statOf(p.memberId).playerDamage]))
  try {
    await idle.executeRound({}, { animate: true, encounter: enc })
  } finally {
    lastRound.value = Object.fromEntries(enc.players.map(p => [p.memberId, statOf(p.memberId).playerDamage - (before[p.memberId] || 0)]))
    encounterView.value = { ...enc }
    clearTimeout(lockTimer)
    lockTimer = setTimeout(() => { busy.value = false }, motionDuration(2300))
  }
}

function cast(action) {
  const forced = Object.fromEntries(enc.players.map(p => [p.memberId, p.memberId === selectedId.value ? action : 'skip']))
  runRound(forced)
}
function autoRound() {
  runRound({})
}
function resetDummy() {
  clearTimeout(lockTimer)
  busy.value = false
  enc = idle.prepareDummyPractice()
  setDummyStrongMode(enc, strongMode.value)
  lastRound.value = {}
  encounterView.value = enc
  if (!enc.players.some(p => p.memberId === selectedId.value)) selectedId.value = enc.players[0]?.memberId ?? null
}
function applyStrongMode() {
  // 连招只在遭遇首回合注入：切换模式后重置木桩，让下一轮成为「首回合」
  resetDummy()
}

onMounted(() => {
  dialog.value.showModal()
  document.addEventListener('visibilitychange', updateAvailability)
  window.addEventListener('online', updateAvailability)
  window.addEventListener('offline', updateAvailability)
})
onBeforeUnmount(() => {
  clearTimeout(lockTimer)
  idle.teamMemberStates.value = teamSnapshot
  document.removeEventListener('visibilitychange', updateAvailability)
  window.removeEventListener('online', updateAvailability)
  window.removeEventListener('offline', updateAvailability)
})
</script>

<style scoped>
.dummy-practice {
  width: min(920px, calc(100% - 20px));
  max-height: calc(100dvh - 24px);
  box-sizing: border-box;
  padding: clamp(10px, 3vw, 24px);
  border: 1px solid #587184;
  border-radius: 16px;
  background: #151b28;
  color: #edf6ff;
  overscroll-behavior: contain;
}
.dummy-practice::backdrop { background: #080d18d4; }
.dummy-header, footer { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
h2 { margin: 4px 0 0; font-size: clamp(19px, 4vw, 25px); }
small { color: #a4c8de; }
.dummy-tip { margin: 10px 0; color: #c2cedd; font-size: 13px; line-height: 1.6; }
.dummy-empty { color: #a4c8de; padding: 16px 0; }
.dummy-controls { margin-top: 12px; display: flex; flex-direction: column; gap: 10px; }
.member-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
.member-tab {
  border: 1px solid #3a4c68; background: #202c42; color: #c2cedd;
  border-radius: 999px; padding: 5px 14px; font-size: 13px; cursor: pointer;
}
.member-tab.active { border-color: #d8b45a; color: #d8b45a; background: rgba(216, 180, 90, 0.1); }
.skill-bar { display: flex; flex-wrap: wrap; gap: 8px; }
.skill-btn {
  border: 1px solid #3a4c68; background: #202c42; color: #edf6ff;
  border-radius: 10px; padding: 8px 14px; font-size: 14px; cursor: pointer;
  transition: border-color .15s, transform .15s;
}
.skill-btn:hover:not(:disabled) { border-color: #d8b45a; transform: translateY(-1px); }
.skill-btn:disabled { opacity: .45; cursor: not-allowed; }
.skill-btn.attack { border-color: #587184; }
.skill-btn small { margin-left: 4px; font-size: 11px; }
.dummy-options { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.strong-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: #c2cedd; cursor: pointer; }
.dummy-stats { width: 100%; border-collapse: collapse; font-size: 13px; }
.dummy-stats th, .dummy-stats td { padding: 6px 10px; text-align: left; border-bottom: 1px solid #2c3a50; }
.dummy-stats th { color: #8fa3b8; font-weight: 600; }
.dummy-stats tr.selected td { color: #d8b45a; }
footer { margin-top: 12px; }
</style>