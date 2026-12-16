import { createServer } from 'vite'

const server = await createServer({
  mode: 'studio',
  server: { host: '127.0.0.1', port: 2077, strictPort: true, open: false }
})

try {
  console.log('正在启动问道工坊，请保持此窗口打开…')
  await server.listen()
  // Vite 开始监听端口时可能还在扫描文件，先确认首屏和项目数据可用。
  const base = server.resolvedUrls.local[0]
  const signal = AbortSignal.timeout(30000)
  const [page, project] = await Promise.all([
    fetch(new URL('/studio.html', base), { signal }),
    fetch(new URL('/__studio/project', base), { signal })
  ])
  if (!page.ok || !(await page.text()).includes('/src/studio/main.js')) throw new Error('工坊页面加载失败')
  if (!project.ok || !(await project.json()).version) throw new Error('工坊项目读取失败')
  await server.transformRequest('/src/studio/Studio.vue')
  server.config.server.open = '/studio.html'
  console.log(`问道工坊已就绪：${new URL('/studio.html', base)}`)
  server.openBrowser()
  server.bindCLIShortcuts({ print: true })
} catch (error) {
  await server.close()
  throw error
}
