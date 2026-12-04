<template>
  <Teleport to="body">
    <dialog ref="dialog" class="sword-practice" aria-labelledby="sword-practice-title" @close="emit('close')"
      @keydown.esc.stop.prevent="dialog.close()">
      <header class="practice-header">
        <div>
          <small>沈照雪 · 元婴试招</small>
          <h2 id="sword-practice-title">宗门试剑 · 回锋</h2>
        </div>
        <button type="button" class="btn btn-small" autofocus @click="dialog.close()">关闭</button>
      </header>
      <p>先用「点寒」叠剑痕，再以「回锋」拔剑横斩、收势归鞘。试剑使用场内战斗灵力，不消耗修炼灵力，也不发放奖励。</p>
      <BattleStage :encounter="encounter" practice />
      <footer>
        <button type="button" class="btn btn-primary" :disabled="running || !available" @click="play">
          {{ running ? '试剑中…' : encounter.round ? '再试一次' : '演练回锋' }}
        </button>
        <small v-if="!available">请联网并保持此页面在前台。</small>
        <small v-else>用中或高特效观看完整动作。</small>
      </footer>
    </dialog>
  </Teleport>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import BattleStage from './BattleStage.vue'
import { createSwordPractice } from '../plugins/swordPractice.js'
import { motionDuration } from '../plugins/motionSpeed.js'

const emit = defineEmits(['close'])
const dialog = ref(null)
let practice = createSwordPractice()
const encounter = shallowRef(practice.encounter)
const running = ref(false)
const available = ref(!document.hidden && navigator.onLine)
let timer

function updateAvailability() {
  available.value = !document.hidden && navigator.onLine
  if (!available.value) stop()
}

function stop() {
  clearTimeout(timer)
  running.value = false
}

function advance() {
  const next = practice.step()
  encounter.value = { ...next }
}

async function play() {
  if (!available.value || running.value) return
  running.value = true
  practice = createSwordPractice()
  encounter.value = practice.encounter
  await nextTick()
  if (!running.value) return
  advance()
  timer = setTimeout(() => {
    advance()
    // Leave enough time for the whole dash, recovery, and the wolf's reply.
    timer = setTimeout(stop, motionDuration(1550))
  }, motionDuration(1100))
}

onMounted(() => {
  dialog.value.showModal()
  document.addEventListener('visibilitychange', updateAvailability)
  window.addEventListener('online', updateAvailability)
  window.addEventListener('offline', updateAvailability)
})
onBeforeUnmount(() => {
  stop()
  document.removeEventListener('visibilitychange', updateAvailability)
  window.removeEventListener('online', updateAvailability)
  window.removeEventListener('offline', updateAvailability)
})
</script>

<style scoped>
.sword-practice {
  width: min(760px, calc(100% - 20px));
  max-height: calc(100dvh - 24px);
  box-sizing: border-box;
  padding: clamp(10px, 3vw, 24px);
  border: 1px solid #587184;
  border-radius: 16px;
  background: #151b28;
  color: #edf6ff;
  overscroll-behavior: contain;
}
.sword-practice::backdrop { background: #080d18d4; }
.practice-header, footer { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
h2 { margin: 4px 0 0; font-size: clamp(19px, 4vw, 25px); }
small { color: #a4c8de; }
p { margin: 10px 0; color: #c2cedd; font-size: 14px; }
</style>
