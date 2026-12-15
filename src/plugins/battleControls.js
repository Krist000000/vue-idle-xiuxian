import { reactive } from 'vue'

// Session settings shared by the round clock and its presentation, never saved on an actor.
export const rageModes = ['智能释放','全力输出','仅限首领','手动释放']
export const battleControls = reactive({ speed: 1, aim: '自动', simple: false, cinema: false, rageMode: rageModes[0] })
export function chooseFocus(opponents, front) {
  if (battleControls.aim === '残血') return opponents.filter(p => p.currentHealth > 0)
    .reduce((a,b) => a.currentHealth <= b.currentHealth ? a : b, front)
  if (battleControls.aim === '后排') return opponents.find(p => p.currentHealth > 0 && p.packRole === 'rear') || front
  return front
}
