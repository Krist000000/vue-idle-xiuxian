// 存档加密的 Worker 客户端
// - 优先把 JSON.stringify 后的明文丢给 Worker 做 AES（/ gzip + AES），主线程不阻塞
// - Worker 不可用、初始化失败或超时时，自动回退到同步实现，保证任何环境都能存档
import { encryptString, decryptToString, decryptData, compressEncryptJson } from '../plugins/crypto'

let worker = null
let broken = false
let seq = 0
const pending = new Map()
const TASK_TIMEOUT = 20000

function failAll(error) {
  for (const task of pending.values()) {
    clearTimeout(task.timer)
    task.reject(error)
  }
  pending.clear()
}

function ensureWorker() {
  if (broken || typeof Worker === 'undefined') return null
  if (worker) return worker
  try {
    worker = new Worker(new URL('../workers/saveCrypto.js', import.meta.url), { type: 'module' })
    worker.onmessage = event => {
      const data = event.data || {}
      const task = pending.get(data.id)
      if (!task) return
      pending.delete(data.id)
      clearTimeout(task.timer)
      if (data.ok) task.resolve(data.result)
      else task.reject(new Error(data.error || '存档加密失败'))
    }
    worker.onerror = event => {
      // 模块加载失败 / Worker 崩溃：标记为不可用并回退同步实现
      broken = true
      failAll(new Error(event && event.message ? event.message : '存档加密线程异常'))
      try { worker.terminate() } catch (_) { /* 忽略 */ }
      worker = null
    }
  } catch (e) {
    broken = true
    worker = null
    return null
  }
  return worker
}

function run(type, payload) {
  const w = ensureWorker()
  if (!w) return Promise.reject(new Error('Worker 不可用'))
  const id = ++seq
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error('存档加密超时'))
    }, TASK_TIMEOUT)
    pending.set(id, { resolve, reject, timer })
    try {
      w.postMessage({ id, type, ...payload })
    } catch (e) {
      pending.delete(id)
      clearTimeout(timer)
      reject(e)
    }
  })
}

// 本地存档：JSON 字符串 -> AES 密文（与旧格式完全一致）
export async function encryptSaveAsync(json) {
  if (typeof json !== 'string') return null
  try {
    return await run('encrypt', { json })
  } catch (e) {
    return encryptString(json)
  }
}

// 云存档：JSON 字符串 -> gzip 压缩后再 AES（大幅缩小上传体积）
export async function compressEncryptSaveAsync(json) {
  if (typeof json !== 'string') return null
  try {
    return await run('compressEncrypt', { json })
  } catch (e) {
    return compressEncryptJson(json)
  }
}

// 密文 -> 明文（用于云端压缩包解压后的转换，保持同步 API 的兼容）
export async function decryptToStringAsync(blob) {
  if (typeof blob !== 'string') return null
  try {
    return await run('decrypt', { blob })
  } catch (e) {
    return decryptToString(blob)
  }
}

// 密文 -> 存档元信息（列表展示用，避免在主线程解析完整存档）
export async function decryptSaveMetaAsync(blob) {
  if (typeof blob !== 'string') return null
  try {
    return await run('decryptMeta', { blob })
  } catch (e) {
    try {
      const d = decryptData(blob)
      return d
        ? {
            name: d.name || '',
            level: d.level || 1,
            realm: d.realm || '',
            teamPower: d._teamPower || 0,
            saveTime: d._saveTime || null
          }
        : null
    } catch (_) {
      return null
    }
  }
}
