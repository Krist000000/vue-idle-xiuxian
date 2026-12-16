import vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'
import { NaiveUiResolver } from 'unplugin-vue-components/resolvers'
import Components from 'unplugin-vue-components/vite'
import { defineConfig } from 'vite'
import { execSync } from 'child_process'
import pkg from './package.json'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { studioPlugin } from './scripts/studio-server.mjs'
import { workshopOutput } from './scripts/studio-assets.mjs'

// 构建时读取最新 Git 提交短 hash，注入到前端用于版本号下方展示
// 读取失败（非 git 仓库等）回退为 'unknown'，不影响构建
function readCommitHash() {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim() || 'unknown'
  } catch (_) {
    return 'unknown'
  }
}

const config = {
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __COMMIT_HASH__: JSON.stringify(readCommitHash())
  },
  base: './',
  server: {
    host: '0.0.0.0',
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/archive/**', '**/.tools/studio-history/**'] },
    port: 2025,
    allowedHosts: true,
    // dev 全量 no-store：vite 默认给 ?t= 时间戳模块发 immutable 缓存，
    // 重启 dev server 后浏览器（尤其内置 webview）会复用上一轮的旧模块图，
    // 导致引用已删除模块的 SyntaxError。禁缓存后每次刷新必拿最新转换产物。
    headers: { 'Cache-Control': 'no-store' },
    // 本地开发：把 /api 转发到 wrangler pages dev（Cloudflare Functions + 本地 D1）
    // 启动顺序：pnpm dev 之外另开一个终端跑 pnpm dev:api
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET || 'http://127.0.0.1:8788',
        changeOrigin: true
      }
    },
    watch: {
      ignored: [
        '**/.pnpm-store/**',
        '**/node_modules/**',
        '**/.git/**',
        '**/.deploy/**',
        '**/docs/**',
        '**/archive/workshop/**',
        '**/resources/workshop/**',
        // .tools 下有上万张视频中间帧，逐个监听会阻塞 Windows 上的首屏请求。
        '**/.tools/**',
        '**/public/**'
      ]
    }
  },
  build: {
    minify: 'terser',
    chunkSizeWarningLimit: 800,
    // pixi-fx 是 836KB 的动态 chunk（仅技能演出时 import('pixi.js') 才加载）。
    // 默认 vite 会把入口可解析的 chunk 全部 modulepreload，导致首屏白白下载 836KB。
    // 这里从 preload 依赖中排除 pixi-fx 与 src/effects 的 fx-* 特效 chunk，
    // 让它们在首次调用时才按需加载（动态 import）。
    modulePreload: {
      resolveDependencies: (filename, deps) => deps.filter(d => !d.includes('pixi-fx') && !d.includes('/fx-'))
    },
    // 素材/装备图标已压缩到 3-7KB（96x96），内联为 base64 避免每次渲染都发网络请求
    // 修复「素材图标加载延迟非常大」的问题：内联后图标随 JS bundle 一次性加载，0 网络请求
    assetsInlineLimit: 8192,
    rollupOptions: {
      output: {
        manualChunks: id => {
          if (id.includes('node_modules')) {
            // pixi-filters 必须先于 pixi.js 判断（pnpm 路径里含 pixi.js 字样）
            if (id.includes('pixi-filters')) return 'fx-pixi-filters'
            // pixi.js 独立 chunk：仅在使用动态 import('pixi.js') 时才加载
            // 避免把 ~860KB PixiJS 塞进 vendor 拖慢首屏
            if (id.includes('pixi.js')) return 'pixi-fx'
            // src/effects 特效库各自独立 chunk（fx-*），未被动态 import 触发前 0 加载
            if (id.includes('node_modules/gsap')) return 'fx-gsap'
            if (id.includes('party-js')) return 'fx-party'
            if (id.includes('@tsparticles')) return 'fx-particles'
            if (id.includes('node_modules/motion')) return 'fx-motion'
            if (id.includes('proton-engine')) return 'fx-proton'
            if (id.includes('node_modules/three')) return 'fx-three'
            if (id.includes('gl-transitions')) return 'fx-transitions'
            // pixelfx 不合并、也不进 vendor：返回 undefined 交给 Rollup 按动态 import
            // 自动分包，每个特效独立小 chunk（2-8KB），用到哪个加载哪个
            if (id.includes('pixelfx')) return
            if (id.includes('naive-ui')) return 'naive-ui'
            if (id.includes('vue')) return 'vue-vendor'
            if (id.includes('pinia')) return 'pinia-vendor'
            return 'vendor'
          }
        },
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: () => {
          return 'assets/[ext]/[name]-[hash].[ext]'
        }
      }
    },
    terserOptions: {
      compress: {
        drop_console: false,
        drop_debugger: true
      }
    }
  },
  plugins: [
    vue(),
    AutoImport({
      imports: [
        'vue',
        {
          'naive-ui': ['useDialog', 'useMessage', 'useNotification', 'useLoadingBar']
        }
      ]
    }),
    Components({
      resolvers: [NaiveUiResolver()]
    }),
    // CSS 异步加载插件：把 <link rel="stylesheet"> 改为 preload，
    // 让浏览器解析 HTML 时立即渲染 inline loading 占位，不被外部 CSS 阻塞首次绘制
    // CSS 仍会在加载完后立即应用（onload 回退为 stylesheet），不会出现长时间无样式
    {
      name: 'async-css-load',
      transformIndexHtml(html) {
        return html.replace(
          /<link\s+rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,
          (match, href) => `<link rel="preload" href="${href}" as="style" onload="this.onload=null;this.rel='stylesheet'">`
        )
      }
    }
  ],
  worker: {
    format: 'es'
  }
}

export default defineConfig(({ mode }) => {
  const isPlaytest = mode === 'playtest'
  const outDir = isPlaytest ? '.deploy/playtest' : 'docs'
  const root = path.dirname(fileURLToPath(import.meta.url))
  const outputPath = (...parts) => path.resolve(root, outDir, ...parts)

  const outputPlugins = [
    // Service Worker 版本注入：把 sw.js 中的 __SW_VERSION__ 占位符
    // 替换为 v{version}_{timestamp}，发版时 SW 自动更新 + 清理旧缓存
    {
      name: 'sw-version-inject',
      closeBundle: () => {
        const swPath = outputPath('sw.js')
        if (!fs.existsSync(swPath)) return
        const version = `v${pkg.version}_${Date.now()}`
        const content = fs.readFileSync(swPath, 'utf8')
        fs.writeFileSync(swPath, content.replace(/__SW_VERSION__/g, version))
      }
    },
    // 特效 chunk 清单生成：扫描构建目录的 assets/js/pixi-fx-*.js
    // 供 useAssetManager 主动预载 PixiJS chunk（避免首次技能演出卡顿）
    // 清单内含 _version 字段，与 skins.json 一致的版本号机制
    {
      name: 'fx-manifest-gen',
      closeBundle: () => {
        const jsDir = outputPath('assets/js')
        if (!fs.existsSync(jsDir)) return
        const files = fs.readdirSync(jsDir)
        const pixiChunk = files.find(f => /^pixi-fx-[a-zA-Z0-9_-]+\.js$/i.test(f))
        if (!pixiChunk) return
        const manifest = {
          _version: `v${pkg.version}_${Date.now()}`,
          pixiChunk: `assets/js/${pixiChunk}`
        }
        fs.writeFileSync(
          outputPath('fx-manifest.json'),
          JSON.stringify(manifest, null, 2)
        )
      }
    },
    isPlaytest && {
      name: 'isolated-playtest-assets',
      apply: 'build',
      transformIndexHtml: {
        order: 'pre',
        handler: () => [
          { tag: 'meta', attrs: { name: 'robots', content: 'noindex' }, injectTo: 'head' }
        ]
      },
      closeBundle() {
        for (const file of ['CNAME', '_redirects', '.well-known/assetlinks.json']) {
          fs.rmSync(outputPath(file), { force: true })
        }
        // 游戏采用 hash 路由；缺失的资源应返回 404，让浏览器和监测工具能识别错误。
        fs.writeFileSync(outputPath('404.html'), '<!doctype html><meta charset="utf-8"><title>404</title><p>未找到试玩资源。<a href="/">返回试玩首页</a></p>')
      }
    }
  ]

  return {
    ...config,
    ...(mode === 'studio' ? {server:{...config.server, host:'127.0.0.1', allowedHosts:[], proxy:{}, cors:false}} : {}),
    // The local playtest uses hash routing and has no API backend.
    ...(isPlaytest ? { appType: 'mpa', preview: { proxy: {} } } : {}),
    build: { ...config.build, outDir },
    plugins: [...config.plugins, ...outputPlugins, workshopOutput(root), mode === 'studio' && studioPlugin(root)]
  }
})
