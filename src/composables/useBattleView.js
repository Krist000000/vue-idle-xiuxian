import { ref } from 'vue'

/**
 * 战斗呈现视角：
 * - arena: 俯视角演武场（默认）——小人自动战斗
 * - duel:  对决视角——圆徽 + 环形血条
 *
 * 用 localStorage 持久化，不写入存档，避免影响云同步与旧档兼容。
 */
const STORAGE_KEY = 'idle_xiuxian_battle_view'
const VALID = new Set(['arena', 'duel'])

function readInitial() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (VALID.has(saved)) return saved
  } catch {
    /* ignore */
  }
  return 'arena'
}

const battleView = ref(readInitial())

export function setBattleView(view) {
  if (!VALID.has(view)) return
  battleView.value = view
  try {
    localStorage.setItem(STORAGE_KEY, view)
  } catch {
    /* ignore */
  }
}

export function useBattleView() {
  return { battleView, setBattleView }
}
