<template>
  <div class="tower-page fade-in-up">
    <div class="glass-card">
      <h2 class="sect-title">心魔塔 · 百层证道</h2>
      <div class="tower-stats">
        <span>最高层 {{ playerStore.tower.highestFloor }}/100</span>
        <span>当前层 {{ playerStore.tower.currentFloor }}</span>
        <span>本周次数 {{ playerStore.tower.weeklyEntries }}</span>
        <span>悟道残章 {{ playerStore.insightPages }}</span>
      </div>
      <div class="tower-actions">
        <button v-if="!playerStore.tower.inRun" class="btn btn-primary" @click="start">开始挑战</button>
        <template v-else>
          <button class="btn btn-success" :disabled="choosing || busy" @click="climb">挑战第 {{ playerStore.tower.currentFloor }} 层</button>
          <button class="btn btn-outline" @click="abandon">放弃本次</button>
        </template>
      </div>
      <div v-if="lastResult" class="tower-result" :class="lastResult.win ? 'win' : 'lose'">
        {{ lastResult.win ? `✓ 第${lastResult.floor}层通关（${lastResult.rounds}回合）` : `✗ 第${lastResult.floor}层失败` }}
        <span v-if="lastResult.settlement?.first"> · 首通奖励已发放</span>
      </div>
    </div>

    <div v-if="choosing" class="glass-card">
      <h3 class="section-title">祝福三选一（第 {{ choiceFloor }} 层）</h3>
      <div class="dp-grid">
        <div v-for="id in choices" :key="id" class="dp-card blessing" @click="pick(id)">
          <div class="dp-card-head"><span class="dp-card-name">{{ blessingName(id) }}</span><span class="dp-tag">{{ blessingTier(id) }}</span></div>
          <div class="dp-card-desc">{{ blessingDesc(id) }}</div>
        </div>
      </div>
    </div>

    <div class="glass-card">
      <h3 class="section-title">已获祝福（{{ playerStore.tower.blessings.length }}）</h3>
      <div v-if="!playerStore.tower.blessings.length" class="dp-hint">每通关 3 层可选一道祝福，同名叠加，仅塔内生效。</div>
      <div class="blessing-list">
        <span v-for="b in playerStore.tower.blessings" :key="b.id" class="blessing-chip">{{ blessingName(b.id) }} ×{{ b.stacks }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useMessage } from 'naive-ui'
import { usePlayerStore } from '../stores/player'
import { BLESSING_MAP } from '../plugins/tower'

const playerStore = usePlayerStore()
const message = useMessage()
const choosing = ref(false)
const busy = ref(false)
const choices = ref([])
const choiceFloor = ref(0)
const lastResult = ref(null)
let climbFn = null
async function loadClimb() { if (!climbFn) { const m = await import('../composables/useIdleSystem'); climbFn = m.climbTower } return climbFn }
const blessingName = id => BLESSING_MAP[id]?.name || id
const blessingTier = id => BLESSING_MAP[id]?.tier || ''
const blessingDesc = id => BLESSING_MAP[id]?.cat || ''
function start() { playerStore.startTowerRun(); lastResult.value = null; message.success('心魔塔挑战开始') }
function abandon() { playerStore.abandonTower(); choosing.value = false; message.info('已放弃本次挑战') }
async function climb() {
  busy.value = true
  try {
    const fn = await loadClimb()
    const r = fn()
    if (r.error) { message.warning(r.error); return }
    lastResult.value = r
    if (r.win) {
      message.success(`第${r.floor}层通关`)
      if (r.floor % 3 === 0 && !r.settlement?.finished) {
        choiceFloor.value = r.floor
        choices.value = playerStore.rollTowerBlessingChoices()
        choosing.value = true
      }
      if (r.settlement?.finished) message.success('百层通关，证道心魔塔主！')
    } else message.warning(`第${r.floor}层挑战失败，可提升战力后再试`)
  } finally { busy.value = false }
}
function pick(id) { playerStore.chooseTowerBlessing(id); choosing.value = false; choices.value = []; message.success(`获得祝福·${blessingName(id)}`) }
</script>

<style scoped>
.tower-page { padding: 12px; display: flex; flex-direction: column; gap: 12px; }
.tower-stats { display: flex; gap: 16px; flex-wrap: wrap; font-size: 13px; opacity: .85; margin: 8px 0; }
.tower-actions { display: flex; gap: 8px; margin: 10px 0; }
.tower-result { font-size: 14px; padding: 8px; border-radius: 6px; }
.tower-result.win { color: #7fff7f; }
.tower-result.lose { color: #ff7f7f; }
.dp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; margin-top: 10px; }
.dp-card { border: 1px solid rgba(255,255,255,.15); border-radius: 10px; padding: 12px; cursor: pointer; background: rgba(255,255,255,.03); }
.dp-card.blessing:hover { border-color: #ffd700; }
.dp-card-head { display: flex; justify-content: space-between; }
.dp-card-name { font-weight: 700; }
.dp-tag { font-size: 12px; opacity: .8; }
.dp-card-desc { font-size: 12px; opacity: .7; margin-top: 6px; }
.dp-hint { font-size: 12px; opacity: .7; }
.blessing-list { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.blessing-chip { font-size: 12px; padding: 4px 8px; border-radius: 12px; background: rgba(255,215,0,.15); border: 1px solid rgba(255,215,0,.3); }
</style>