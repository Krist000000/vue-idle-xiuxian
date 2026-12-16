// 账号 store：登录 / 注册 / 登出，token 持久化到 localStorage
import { defineStore } from 'pinia'

const TOKEN_KEY = 'xx_token'
const USER_KEY = 'xx_user'
const DEV_KEY = 'xx_dev'
const SYNC_KEY = 'xx_pending_login'
export const isPlaytest = ['playtest','studio'].includes(import.meta.env.MODE)

function savedUser() {
  if (isPlaytest || localStorage.getItem(DEV_KEY) === 'true') {
    return localStorage.getItem(DEV_KEY) === 'true' ? { username: '试玩玩家', dev: true } : null
  }
  try { return JSON.parse(localStorage.getItem(USER_KEY)) } catch { return null }
}

async function requestAccount(path, options) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)
  try {
    const r = await fetch(`/api/${path}`, { ...options, signal: controller.signal, cache: 'no-store' })
    const data = await r.json().catch(() => null)
    if (!r.ok || !data?.ok || !Number.isSafeInteger(data.user?.id) || data.user.id < 1 ||
        typeof data.user.username !== 'string' || (path !== 'me' && !data.token)) {
      throw Object.assign(new Error(data?.error || '账号服务暂不可用，请稍后重试'), { status: r.status })
    }
    return data
  } catch (e) {
    if (e.status) throw e
    throw new Error('连接账号服务失败，请检查网络后重试')
  } finally {
    clearTimeout(timeout)
  }
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: isPlaytest || localStorage.getItem(DEV_KEY) === 'true' ? '' : localStorage.getItem(TOKEN_KEY) || '',
    user: savedUser(),
    needsSync: !isPlaytest && !!localStorage.getItem(SYNC_KEY),
    // 开发者通道：免登录进入游戏，仅使用本地存档，跳过云同步
    // 专为智能体调试设计，无需密码，仅通过隐藏入口触发
    devMode: localStorage.getItem(DEV_KEY) === 'true'
  }),
  getters: {
    // 开发者模式下视为已登录，路由守卫放行
    isLoggedIn: s => !!s.token || s.devMode,
    isDev: s => s.devMode,
    // token 是否已过期（前端解码 JWT payload.exp 判断，提前 60s 视为过期避免边界请求失败）
    // 用于在发起云同步前主动提示用户重新登录，而非等到 401
    tokenExpired: s => {
      if (!s.token) return false  // 无 token 时不报过期（由 isLoggedIn 拦截）
      try {
        const parts = s.token.split('.')
        if (parts.length !== 3) return true
        const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
        if (!Number.isSafeInteger(payload.exp)) return true
        return payload.exp < Date.now() + 60000  // 提前 60s 判定过期
      } catch {
        return true  // token 格式异常视为过期
      }
    }
  },
  actions: {
    login(username, password) { return this.authenticate('login', username, password) },
    register(username, password) { return this.authenticate('register', username, password) },
    async authenticate(mode, username, password) {
      if (isPlaytest) throw new Error('试玩版仅支持本地存档')
      username = username.trim()
      if (username.length < 2 || username.length > 20) throw new Error('账号长度需 2–20 位')
      if (mode === 'register' && (password.length < 8 || !password.trim())) throw new Error('新密码至少 8 位，不能全为空格')
      const data = await requestAccount(mode, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username, password })
      })
      this.disableDevMode()
      this.token = data.token
      this.user = data.user
      if (mode === 'login') this.requestSync()
      else this.syncComplete()
      localStorage.setItem(TOKEN_KEY, this.token)
      localStorage.setItem(USER_KEY, JSON.stringify(this.user))
      return data
    },
    async restoreSession() {
      if (!this.token || this.devMode) return
      const token = this.token
      try {
        if (!this.tokenExpired) {
          const data = await requestAccount('me', { headers: this.authHeaders() })
          if (token !== this.token) return
          this.user = data.user
          localStorage.setItem(USER_KEY, JSON.stringify(this.user))
          return
        }
      } catch (e) {
        if (token !== this.token) return
        if (e.status !== 401 && this.user?.id) throw e
      }
      this.logout()
      throw new Error('登录已过期，请重新登录以继续云存档')
    },
    requestSync() {
      this.needsSync = true
      localStorage.setItem(SYNC_KEY, String(this.user.id))
    },
    syncComplete() {
      this.needsSync = false
      localStorage.removeItem(SYNC_KEY)
    },
    logout() {
      this.token = ''
      this.user = null
      // 同时退出开发者模式：否则 devMode 仍为 true 会使 isLoggedIn 持续为真，
      // 表现为“开发者模式免登录后无法退出登录”
      this.devMode = false
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
      localStorage.removeItem(DEV_KEY)
      this.syncComplete()
    },
    authHeaders() {
      return this.token ? { Authorization: `Bearer ${this.token}` } : {}
    },
    // 开发者通道：直接启用，无需密码（专为智能体调试设计）
    enableDevMode() {
      this.logout()
      this.devMode = true
      this.user = { username: '试玩玩家', dev: true }
      localStorage.setItem(DEV_KEY, 'true')
    },
    disableDevMode() {
      this.devMode = false
      if (this.user && this.user.dev) this.user = null
      localStorage.removeItem(DEV_KEY)
    }
  }
})
