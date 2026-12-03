<template>
  <svg class="arena-disciple" :style="palette" viewBox="0 0 120 128" aria-hidden="true">
    <!-- 后侧足、衣摆和披肩：剪影朝右，光源在画面左上方。 -->
    <g stroke="#151e2a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path fill="#1b2532" d="m47 105 10 1 3 12q1 5-5 6l-13-1q-4-2 0-6zM65 105l10-2 5 10 7 4q4 4-2 7l-15-1q-4-1-4-6z" />
      <path fill="var(--deep)" d="M43 52Q28 58 31 75l6 10-6 21q-2 6 8 5l21 3 16-5 8 2 4-6-10-26 4-12-15-17z" />
      <path fill="var(--robe)" d="m42 75 33-2 5 17 6 15-10-2-15 8-21-4-5 1 6-16z" />
      <path fill="var(--silk)" stroke="none" d="m56 78 11-1 3 24-8 7-7-2 4-12z" />
      <path fill="none" stroke="var(--gilt)" stroke-width="1.35" d="m39 104 20 4 14-6m6-2 3 3" />
      <path fill="var(--robe)" d="M45 49q-13 5-14 20l9 12 9-5 1-10m22-15q11 2 16 15l-5 10-11-3-6-16" />
      <path fill="var(--silk)" d="m50 51-7 8 10 11 11 1 12-14-9-8-9 10z" />
      <path fill="var(--deep)" d="M43 72q18 5 34-1l1 7q-17 6-35 1z" />
      <path fill="var(--gilt)" stroke-width="1.3" d="m59 73 7-1 3 4-4 5-6-2z" />
      <path fill="var(--deep)" d="M51 14q-3-10 5-11 9-3 12 9l9 7q8 12 3 25l-2 12-7-5-11 2-15-2-8 6 1-18q-1-16 13-25z" />
      <template v-if="look.hair === 'twin'">
        <path fill="var(--hair)" d="M44 33q-14-6-13-15 1-7 9-6 10 1 12 8m16-1q3-12 11-10 8 3 5 13l-6 11" />
        <path fill="var(--silk)" stroke="var(--gilt)" stroke-width="1.4" d="m37 17 2 4 4 1-3 3v4l-4-2-4 1 2-4-1-4 3 1zm41-3 6 2-5 6-3-3z" />
      </template>
      <path fill="var(--skin)" d="M51 25q12-8 22 1l6 10-1 8q-4 10-15 10-12-1-15-9l-4-5 1-8z" />
      <path fill="var(--hair)" d="M43 43q-7-8-2-19 4-10 16-12 12-2 20 6 6 5 3 15-8-2-13-11-4 11-16 13l-3 11z" />
      <path fill="none" stroke="var(--hair-light)" stroke-width="1.5" d="M43 29q7-13 20-13m-14 9q6-2 9-6" />
      <path fill="none" stroke="#282132" stroke-width="1.65" d="m60 39 4 1m8-3 3 1" />
      <path fill="none" stroke="#a15954" stroke-width="1.15" d="m67 47 3-1" />
      <path v-if="look.hair === 'crown'" fill="var(--gilt)" d="m43 22 5-10 6 3 6-10 7 8 7-5 2 12-9-4-7 5-8-3z" />
      <path v-else-if="look.hair === 'veil'" fill="var(--gilt)" d="m49 19 17-8 9 7-9-2-14 5z" />
      <path v-else-if="look.hair !== 'twin'" fill="var(--gilt)" d="m54 12 2-7 11 4-2 7z" />
      <!-- 装备随定位变化，装备轮廓不穿过脸部。 -->
      <g v-if="look.gear === 'lotus'">
        <path fill="none" stroke="var(--gilt)" stroke-width="3" d="m94 55-6 60" />
        <path fill="var(--silk)" stroke="var(--gilt)" d="M94 57q-10-1-13-12 7 0 10 4-2-8 5-13 4 5 2 12l8-4q-1 10-12 13z" />
        <path fill="var(--skin)" d="m85 68 8-1 2 4-3 5-7-2z" />
      </g>
      <g v-else-if="look.gear === 'fan'">
        <path fill="var(--silk)" d="M87 78 82 59q10-9 25-4l9 9-22 17z" />
        <path fill="none" stroke="var(--gilt)" stroke-width="1.4" d="m90 78-3-19m4 18 5-20m-3 20 12-19m-11 20 17-14" />
        <path fill="var(--skin)" d="m84 70 8 1 1 5-4 3-6-3z" />
      </g>
      <g v-else-if="look.gear === 'shield'">
        <path fill="var(--robe)" stroke="var(--gilt)" d="m80 65 12-7 14 4 1 20-12 13-14-9z" />
        <path fill="var(--silk)" d="m90 67 7 4-1 10-7 5-3-8z" />
      </g>
      <g v-else>
        <path fill="var(--silk)" d="M88 66 106 49l9-3-3 10-20 19z" />
        <path fill="none" stroke="var(--gilt)" stroke-width="1.45" d="m94 68 15-16m-25 13 12 13" />
        <path fill="var(--skin)" d="m84 69 6-1 5 6-4 5-7-3z" />
      </g>
    </g>
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({ avatar: String, role: String })

const roleLooks = {
  vanguard: { colors: ['#746c9a', '#c6bddb', '#342e53'], gear: 'blade' },
  blade: { colors: ['#499087', '#c5e7cc', '#254d49'], gear: 'blade' },
  herb: { colors: ['#be9963', '#f5e7b7', '#695133'], gear: 'lotus' },
  shield: { colors: ['#a85d52', '#efd0aa', '#5d3337'], gear: 'shield' },
  tactician: { colors: ['#547a9b', '#c4deeb', '#304359'], gear: 'fan' }
}

const characterLooks = {
  char_030: { colors: ['#795b9e', '#dbc2ec', '#392a55'], hair: 'veil' },
  char_032: { colors: ['#499c85', '#c5e9d5', '#214f48'], hair: 'twin' },
  char_047: { colors: ['#c59b5a', '#f8edc9', '#674736'], hair: 'crown' }
}

const look = computed(() => {
  const id = /\bchar_\d+/.exec(props.avatar || '')?.[0]
  return { ...(roleLooks[props.role] || roleLooks.vanguard), ...characterLooks[id] }
})

const palette = computed(() => {
  const [robe, silk, deep] = look.value.colors
  return {
    '--robe': robe,
    '--silk': silk,
    '--deep': deep,
    '--skin': '#efc0a0',
    '--hair': look.value.hair === 'crown' ? '#553c36' : '#252537',
    '--hair-light': look.value.hair === 'crown' ? '#ab825c' : '#6d6881',
    '--gilt': '#dfbd7c'
  }
})
</script>

<style scoped>
.arena-disciple {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
</style>
