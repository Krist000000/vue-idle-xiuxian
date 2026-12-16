import {createApp} from 'vue'

async function openProject() {
  if (import.meta.env.MODE !== 'studio') throw new Error('请在项目目录运行 pnpm studio')
  const query = new URLSearchParams(location.search)
  if (query.has('trial')) {
    await import('./trial.js')
    return
  }
  await import('./studio.css')
  const {default: Studio} = await import('./Studio.vue')
  const res = await fetch('/__studio/project')
  if (!res.ok) throw new Error('项目读取失败，请重新启动 pnpm studio')
  createApp(Studio, { project: await res.json() }).mount('#studio')
}
openProject().catch(e=>{document.getElementById('studio').textContent=e.message})
