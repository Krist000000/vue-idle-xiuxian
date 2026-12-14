<template>
  <Teleport to="body">
    <dialog ref="dialog" class="chain-editor" aria-labelledby="chain-editor-title" @close="emit('close')"
      @keydown.esc.stop.prevent="dialog.close()">
      <header class="chain-header">
        <div>
          <small>遭遇首领 / 精英时自动触发 · 可不编排</small>
          <h2 id="chain-editor-title">连招编排</h2>
        </div>
        <button type="button" class="btn btn-small" autofocus @click="dialog.close()">关闭</button>
      </header>
      <p class="chain-tip">五主角填满 {{ SKILL_CHAIN_MAX }} 格，遇首领或精英时首回合按序连放。重复招式共享冷却，逐式扣灵；条件不足跳过该式。未满五格或后续回合按优先级出招，旧版弟子逐轮施放。</p>

      <div v-if="!members.length" class="chain-empty">队伍为空，请先在修炼页编组出战队伍。</div>
      <section v-for="m in members" :key="m.id" class="chain-member" :class="{ focused: m.id === focusMemberId }">
        <header class="member-head">
          <span class="member-name">{{ m.name }}</span>
          <span class="member-school">{{ m.skillSchoolName || m.schoolName || '' }}</span>
          <button v-if="swordOrder(m)" type="button" class="auto-chain" @click="store.setSkillChain(m.id, swordOrder(m))">填入五连</button>
          <button v-if="chainOf(m.id).length" type="button" class="btn-clear" @click="clearChain(m.id)">清空</button>
        </header>
        <div v-if="!equippedActives(m).length" class="chain-empty-small">尚未装备主动技能，先到修炼页装备技能。</div>
        <template v-else>
          <div class="chain-skills">
            <button v-for="sk in equippedActives(m)" :key="sk.id" type="button" class="skill-chip"
              :disabled="chainOf(m.id).length >= SKILL_CHAIN_MAX"
              :title="sk.description || sk.name"
              @click="appendSkill(m.id, sk.id)">
              <span class="chip-icon">{{ categoryIcon(sk.category) }}</span>{{ sk.name }}
            </button>
          </div>
          <div class="chain-slots">
            <template v-if="chainOf(m.id).length">
              <span v-for="(id, idx) in chainOf(m.id)" :key="idx" class="chain-token">
                <i class="token-idx">{{ idx + 1 }}</i>{{ skillName(m, id) }}
                <button type="button" class="token-x" title="移除这一式" @click="removeAt(m.id, idx)">✕</button>
              </span>
            </template>
            <span v-else class="chain-placeholder">未编排 · 常规 AI</span>
          </div>
        </template>
      </section>
    </dialog>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { usePlayerStore } from '../stores/player'
import { SKILL_CHAIN_MAX } from '../plugins/skillSlots'

const props = defineProps({
  focusMemberId: { type: [String, Number], default: null }
})
const emit = defineEmits(['close'])
const dialog = ref(null)
const store = usePlayerStore()

const members = computed(() => store.getTeamMembersDetail())

function equippedActives(member) {
  const equipped = member.equippedSkills || []
  return (member.skills || []).filter(sk => sk && sk.type === 'active' && equipped.includes(sk.id))
}
function swordOrder(member) {
  if (member.templateId !== 'shen-zhaoxue') return null
  const skills = equippedActives(member)
  const a = skills.find(s => s.name === '点寒')?.id
  const b = skills.find(s => s.name === '回锋')?.id
  const c = skills.find(s => s.name === '穿霜')?.id
  return a && b ? [a, a, c || a, a, b] : null
}
function chainOf(memberId) {
  return store.getSkillChain(memberId)
}
function skillName(member, id) {
  return (member.skills || []).find(sk => sk.id === id)?.name || id
}
function categoryIcon(category) {
  return { damage: '⚔️', heal: '💚', shield: '🛡️', buff: '✨', debuff: '💀', control: '🔮' }[category] || '✦'
}
function appendSkill(memberId, skillId) {
  const chain = chainOf(memberId)
  if (chain.length >= SKILL_CHAIN_MAX) return
  store.setSkillChain(memberId, [...chain, skillId])
}
function removeAt(memberId, idx) {
  const chain = chainOf(memberId).slice()
  chain.splice(idx, 1)
  store.setSkillChain(memberId, chain)
}
function clearChain(memberId) {
  store.setSkillChain(memberId, [])
}

onMounted(() => dialog.value.showModal())
</script>

<style scoped>
.chain-editor {
  width: min(720px, calc(100% - 20px));
  max-height: calc(100dvh - 24px);
  box-sizing: border-box;
  padding: clamp(10px, 3vw, 24px);
  border: 1px solid #587184;
  border-radius: 16px;
  background: #151b28;
  color: #edf6ff;
  overscroll-behavior: contain;
}
.chain-editor::backdrop { background: #080d18d4; }
.chain-header { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
h2 { margin: 4px 0 0; font-size: clamp(19px, 4vw, 25px); }
small { color: #a4c8de; }
.chain-tip { margin: 10px 0 14px; color: #c2cedd; font-size: 13px; line-height: 1.6; }
.chain-empty { color: #a4c8de; padding: 18px 0; }
.chain-empty-small { color: #8fa3b8; font-size: 13px; padding: 6px 0; }
.chain-member {
  border: 1px solid #2c3a50;
  border-radius: 12px;
  padding: 12px 14px;
  margin-bottom: 12px;
  background: #1a2233;
}
.chain-member.focused { border-color: #d8b45a; box-shadow: 0 0 0 1px #d8b45a55; }
.member-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 8px; }
.auto-chain { background: #223b3a; color: #ffe1a2; padding: 7px 12px; border: 1px solid #bb9b62; border-radius: 7px; cursor: pointer; }
.member-name { font-weight: 700; font-size: 15px; }
.member-school { color: #8fa3b8; font-size: 12px; flex: 1; }
.btn-clear {
  border: 1px solid #587184; background: transparent; color: #a4c8de;
  border-radius: 8px; padding: 3px 10px; font-size: 12px; cursor: pointer;
}
.btn-clear:hover { border-color: #d8b45a; color: #d8b45a; }
.chain-skills { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.skill-chip {
  border: 1px solid #3a4c68; background: #202c42; color: #edf6ff;
  border-radius: 999px; padding: 5px 12px; font-size: 13px; cursor: pointer;
  transition: border-color .15s, transform .15s;
}
.skill-chip:hover:not(:disabled) { border-color: #d8b45a; transform: translateY(-1px); }
.skill-chip:disabled { opacity: .45; cursor: not-allowed; }
.chip-icon { margin-right: 4px; }
.chain-slots { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-height: 30px; }
.chain-token {
  display: inline-flex; align-items: center; gap: 5px;
  background: #2a3852; border: 1px solid #d8b45a66; border-radius: 8px;
  padding: 4px 8px; font-size: 13px;
}
.token-idx {
  font-style: normal; font-size: 11px; color: #0f1522; background: #d8b45a;
  border-radius: 5px; padding: 0 5px; font-weight: 700;
}
.token-x { border: none; background: transparent; color: #8fa3b8; cursor: pointer; font-size: 12px; padding: 0 2px; }
.token-x:hover { color: #ff8f8f; }
.chain-placeholder { color: #6d8098; font-size: 12px; }
</style>
