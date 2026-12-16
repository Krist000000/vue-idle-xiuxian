const DB_NAME = import.meta.env.MODE === 'studio' ? 'idle-xiuxian-studio' : 'idle-xiuxian'
const DB_VERSION = 1
const STORE_NAME = 'player-data'
const CACHE = new Map() // 新增内存缓存

export class GameDB {
  static dbPromise = null
  // 页面生命周期内固定分区，切换身份通过重新载入页面完成，避免延迟保存写入新账号。
  static prefix = ''

  static selectAccount(id) {
    this.prefix = Number.isSafeInteger(id) && id > 0 ? `user:${id}:` : ''
  }

  static async openDB() {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION)
        request.onerror = () => reject(request.error)
        request.onsuccess = () => resolve(request.result)
        request.onupgradeneeded = event => {
          const db = event.target.result
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME)
          }
        }
      })
    }
    return this.dbPromise
  }

  static async getData(key) {
    key = this.prefix + key
    // 内存缓存检查
    if (CACHE.has(key)) return CACHE.get(key)
    const db = await this.openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.get(key)
      request.onerror = () => reject(request.error)
      request.onsuccess = e => {
        CACHE.set(key, e.target.result) // 更新缓存
        resolve(e.target.result)
      }
    })
  }

  static async setData(key, value) {
    key = this.prefix + key
    CACHE.set(key, value) // 先更新缓存
    const db = await this.openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.put(value, key)
      request.onerror = () => {
        CACHE.delete(key) // 回滚缓存
        reject(request.error)
      }
      request.onsuccess = () => resolve(request.result)
    })
  }

  // 新增批量操作接口
  static async copyGuestSaves(id) {
    if (this.prefix || !Number.isSafeInteger(id) || id < 1) throw new Error('无法复制本地存档')
    const keys = ['playerData', ...Array.from({ length: 5 }, (_, i) => `saveSlot_${i+1}`)]
    const items = await Promise.all(keys.map(async key => [`user:${id}:${key}`, await this.getData(key)]))
    await this.batchSet(items.filter(([, value]) => value))
  }

  static async batchSet(items) {
    items = items.map(([key, value]) => [this.prefix + key, value])
    const db = await this.openDB()
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      items.forEach(([key, value]) => store.put(value, key))
      transaction.onabort = () => reject(transaction.error)
      transaction.oncomplete = () => {
        items.forEach(([key, value]) => CACHE.set(key, value))
        resolve()
      }
    })
  }
}
