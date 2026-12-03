// 测试环境兼容层
// Node 26 默认开启实验性 Web Storage：未提供 --localstorage-file 时全局 localStorage 为 undefined，
// 且会遮蔽 jsdom 提供的实现，导致 store 初始化读取 localStorage 时直接报错。
// 这里提供一个最小的内存实现，保证 `pnpm test` 在 Node 20~26 下行为一致。
class MemoryStorage {
  constructor() {
    this.map = new Map()
  }
  get length() {
    return this.map.size
  }
  key(index) {
    return Array.from(this.map.keys())[index] ?? null
  }
  getItem(key) {
    const k = String(key)
    return this.map.has(k) ? this.map.get(k) : null
  }
  setItem(key, value) {
    this.map.set(String(key), String(value))
  }
  removeItem(key) {
    this.map.delete(String(key))
  }
  clear() {
    this.map.clear()
  }
}

for (const key of ['localStorage', 'sessionStorage']) {
  try {
    if (!globalThis[key]) {
      Object.defineProperty(globalThis, key, {
        configurable: true,
        writable: true,
        value: new MemoryStorage()
      })
    }
  } catch (e) {
    // 某些环境下属性不可配置，忽略即可（测试会给出更明确的错误）
  }
}
