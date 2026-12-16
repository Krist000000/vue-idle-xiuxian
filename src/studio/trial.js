import { createApp } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import DummyPractice from '../components/DummyPractice.vue'
import { usePlayerStore } from '../stores/player.js'
import '../styles/theme.css'
import '../styles/ui-refresh.css'
import '../styles/immortal.css'

const pinia = createPinia()
setActivePinia(pinia)
const store = usePlayerStore()
store.initNewPlayer()
const skill = new URLSearchParams(location.search).get('trial')
document.title = '草稿试打 · 大木桩'
createApp(DummyPractice, {initialSkill:skill, onClose:()=>{
  if(window.opener) window.close()
  else location.replace('/studio.html')
}}).use(pinia).mount('#studio')
