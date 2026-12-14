<template>
  <Teleport to="body">
    <dialog ref="dialog" class="dummy-practice" aria-labelledby="dummy-practice-title" @close="emit('close')"
      @keydown.esc.stop.prevent="dialog.close()">
      <header class="dummy-header">
        <div>
          <small>自由试招 · 自动补灵 · 无奖励</small>
          <h2 id="dummy-practice-title">大木桩 · 演武场</h2>
        </div>
        <button type="button" class="btn btn-small" autofocus @click="dialog.close()">关闭</button>
      </header>
      <BattleStage :encounter="encounterView" practice @playback-end="finishRound" @ultimate="castUltimate" />
      <div class="trial-bar">
        <button class="trial-btn" type="button" :disabled="busy || !available" @click="swordTrial">{{ busy && trial ? '五式连放中' : '试打五连击' }}</button>
        <button v-if="trialIndex !== null" class="trial-exit signature-btn" type="button"
          :disabled="busy || !available" @click="demonstrate(trialIndex, true)">试放绝式</button>
        <button v-if="trial" class="trial-exit" type="button" :disabled="busy" @click="resetDummy">返回我的队伍</button>
        <button v-else class="trial-exit" type="button" :disabled="busy || !available || !players.length" @click="chainRound">我的连招演示</button>
      </div>
      <div class="schools"><button v-for="(name,i) in demonstrations" :key="name" :disabled="busy" @click="demonstrate(i)">{{name}}</button></div>
      <p v-if="trial" class="dummy-tip">{{trialLabel}}</p>
      <p v-else-if="hintText" class="dummy-hint">{{ hintText }}</p>
      <p v-else-if="tacticHints[selectedHero?.templateId]" class="dummy-hint">默认战术 · {{ tacticHints[selectedHero.templateId] }}</p>

      <div v-if="!players.length" class="dummy-empty">队伍为空，请先在修炼页编组出战队伍。</div>
      <div v-else class="dummy-controls">
        <div v-if="!trial" class="member-tabs">
          <button v-for="p in players" :key="p.memberId" type="button" class="member-tab"
            :class="{ active: p.memberId === selectedId }" @click="selectedId = p.memberId">
            {{ p.name }}
          </button>
        </div>
        <div v-if="!trial" class="skill-bar">
          <button type="button" class="skill-btn attack" :disabled="busy || !available" @click="cast('attack')">⚔️ 普攻</button>
          <button v-for="sk in selectedSkills" :key="sk.id" type="button" class="skill-btn"
            :disabled="busy || !available" :title="sk.description || sk.name" @click="cast(sk.id)">
            {{ sk.name }}<small v-if="sk.spiritCost"> {{ sk.spiritCost }}灵</small>
          </button>
        </div>
        <div v-if="!trial" class="dummy-options">
          <label class="strong-toggle">
            <input type="checkbox" v-model="strongMode" :disabled="busy" @change="applyStrongMode" />
            强敌模式（触发连招）
          </label>
          <button type="button" class="btn btn-small" :disabled="busy || !available" @click="autoRound">🎲 常规一轮</button>
          <button type="button" class="btn btn-small" :disabled="busy" @click="resetDummy">♻️ 重置木桩</button>
        </div>
        <table v-if="!busy" class="dummy-stats">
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
import { tacticHints } from '../plugins/heroTactics.js'
import { useIdleSystem } from '../composables/useIdleSystem'
import { usePlayerStore } from '../stores/player'
import { setDummyStrongMode, createSwordTrial,schoolTrial,demonstrations } from '../plugins/dummyPractice.js'
import { formatNumber } from '../utils/formatNumber.js'

const emit = defineEmits(['close'])
const dialog = ref(null)
const idle = useIdleSystem()
const store = usePlayerStore()

// 演武会把队伍重建为满血：先快照挂机侧状态，关闭时恢复
const teamSnapshot = idle.teamMemberStates.value.map(ms => ({ ...ms }))
let enc = idle.prepareDummyPractice()
const encounterView = shallowRef(enc)
const selectedId = ref(enc.players[0]?.memberId ?? null)
const strongMode = ref(false)
const hintText = ref('')
const busy = ref(false)
const available = ref(!document.hidden && navigator.onLine)
const lastRound = ref({})
const trial = ref(false)
const trialIndex = ref(null)
const trialLabel=ref('')
const selectedHero = computed(() => store.sectMembers.find(m => m.id === selectedId.value && m.heroProgression))

const players = computed(() => encounterView.value.players)
const selectedSkills = computed(() => {
  const p = players.value.find(pl => pl.memberId === selectedId.value)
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
  } catch (error) {
    busy.value = false
    throw error
  } finally {
    lastRound.value = Object.fromEntries(enc.players.map(p => [p.memberId, statOf(p.memberId).playerDamage - (before[p.memberId] || 0)]))
    encounterView.value = { ...enc }
    if (!enc.presentation) busy.value = false
  }
}

function finishRound(packet) {
  if (packet === enc.presentation) {
    busy.value = false
  }
}
function demonstrate(i, signatureOnly = false){
  const m=schoolTrial(i)
  const signature = m.equippedSkills.at(-1)
  trial.value=true
  trialIndex.value=i
  enc=idle.prepareDummyPractice(m)
  if (!signatureOnly) enc.previewChains={[m.id]:m.equippedSkills}
  enc.enemy.arena='./battle/cutouts/monsters/zone_forest_wolfking_portrait.webp'
  enc.enemy.name='苍狼王 · 幻象'
  enc.enemy.tier='boss'
  if(i===3){
    enc.enemy.buffs=[]
    enc.enemy.stats.damage=Math.floor(enc.players[0].stats.maxHealth*.36)
    enc.nextBossIntent={kind:'strike',name:'裂空重击'}
    enc.players[0].stats.dodgeRate=0
    enc.players[0].practiceBlock=true
  }
  if(i===2)enc.players[0].currentHealth=Math.floor(enc.players[0].stats.maxHealth*.26)
  const order = signatureOnly ? [signature] : m.equippedSkills
  trialLabel.value=`金仙 · ${m.name}　${order.map(id=>m.skills.find(s=>s.id===id).name).join(' › ')}${i===3?'（演武必格挡）':''}`
  dialog.value.scrollTop=0
  runRound(signatureOnly ? { [m.id]: signature } : {})
}
function swordTrial() {
  trialLabel.value='沈照雪 · 照影 › 穿霜 › 折雪 › 万痕归鞘 › 无垠一剑'
  const shen = createSwordTrial()
  trial.value = true
  trialIndex.value = 0
  enc = idle.prepareDummyPractice(shen)
  enc.previewChains = { [shen.id]: shen.equippedSkills }
  setDummyStrongMode(enc, true)
  runRound({})
}

function castUltimate(player) {
  if (busy.value || !available.value || !enc.players.includes(player)) return
  player.rage.queued = true
  dialog.value.scrollTop = 0
  runRound(Object.fromEntries(enc.players.map(p => [p.memberId, 'skip'])))
}
function cast(action) {
  const forced = Object.fromEntries(enc.players.map(p => [p.memberId, p.memberId === selectedId.value ? action : 'skip']))
  runRound(forced)
}
function autoRound() {
  runRound({})
}
// 连招演示：连招只在强敌遭遇首回合注入，故先置强敌并重置木桩（round 归零），再跑一轮
async function chainRound() {
  const chosen = enc.players.find(p => p.memberId === selectedId.value && store.getSkillChain(p.memberId)?.length)
    || enc.players.find(p => store.getSkillChain(p.memberId)?.length)
  if (!chosen) {
    hintText.value = '队伍尚未编排连招：请先到修炼页人物详情点「📜 编排连招」，或在区服选择页的「连招编排」里录入技能序列。'
    return
  }
  selectedId.value = chosen.memberId
  strongMode.value = true
  resetDummy()
  enc.previewChains = { [chosen.memberId]: store.getSkillChain(chosen.memberId) }
  hintText.value = chosen.heroCombat ? `${chosen.name} · 按编排试招，自动补足剑痕与岩势。` : `${chosen.name} · 旧版弟子按回合施放，点「常规一轮」继续。`
  await runRound(Object.fromEntries(enc.players.filter(p => p.memberId !== chosen.memberId).map(p => [p.memberId, 'skip'])))
}
function resetDummy() {
  trial.value = false
  trialIndex.value = null
  hintText.value = ''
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
  border: 1px solid #b4965d;
  border-radius: 16px;
  background: radial-gradient(ellipse at top left,#1a3d44,transparent 60%),#0b1920;
  color: #edf6ff;
  overscroll-behavior: contain;
}
.dummy-practice::backdrop { background: #080d18d4; }
.dummy-header { margin-bottom: 8px; color: #f6deb0; }
.trial-bar { display: flex; gap: 8px; margin: 9px 0; }
.schools { display:flex; gap:4px; margin-block:8px; }
.schools button { flex:1; padding:2px; background:linear-gradient(#204248,#11212e); border:1px solid #bd9659; border-radius:6px; color:#ffe4a8; min-height:44px; cursor:pointer; font-size:13px; }
.trial-bar button { flex: 1; border-radius: 8px; border: 1px solid #caa969; font: 700 15px/1.25 'KaiTi',serif; min-height: 44px; cursor: pointer; }
.trial-bar .trial-btn { color: #241809; letter-spacing: .1em; background: linear-gradient(110deg,#bf9455,#ffe9b3 58%,#c99c5a); box-shadow: inset 0 0 0 3px #4a260828; }
.trial-exit { color: #c7efe9; background: #12383d; }
.trial-bar button:disabled { opacity: .65; cursor: wait; }
.dummy-practice .dummy-tip { text-align: center; color: #e3cc9c; }
@media(max-width: 580px) {
  .dummy-practice { width: calc(100% - 10px); max-height: calc(100dvh - 10px); padding: 9px; }
  .dummy-practice :deep(.battle-stage) { padding: 5px; margin: 0; }
  .dummy-practice :deep(.td-arena) { height: clamp(272px, 40dvh, 350px); }
  .dummy-practice .dummy-stats :is(td,th) { padding: 6px 3px; font-size: 12px; }
  .dummy-practice .member-tab { min-height: 36px; padding-inline: 10px; }
}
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
.dummy-hint { margin: 0; color: #f0c674; font-size: 13px; line-height: 1.6; }
.strong-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: #c2cedd; cursor: pointer; }
.dummy-stats { width: 100%; border-collapse: collapse; font-size: 13px; }
.dummy-stats th, .dummy-stats td { padding: 6px 10px; text-align: left; border-bottom: 1px solid #2c3a50; }
.dummy-stats th { color: #8fa3b8; font-weight: 600; }
.dummy-stats tr.selected td { color: #d8b45a; }
footer { margin-top: 12px; }
</style>
