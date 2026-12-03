// 存档加密 Worker
// 目的：把 AES 加解密（crypto-js 纯 JS 实现，3MB 存档约 200-300ms）移出主线程，
// 避免自动存档 / 云同步时整页掉帧。加密格式与主线程 plugins/crypto.js 完全一致
// （CryptoJS.AES.encrypt(明文, 同一个 SECRET)），旧存档与旧客户端天然兼容。
//
// 消息协议：
//   { id, type: 'encrypt', json }        -> { id, ok: true, result: 密文 }
//   { id, type: 'compressEncrypt', json } -> { id, ok: true, result: "GZ1:"+base64(AES(gzip(json))) }
//   { id, type: 'decrypt', blob }        -> { id, ok: true, result: 明文 }
//   { id, ok: false, error }             -> 失败，由主线程回退到同步实现

import CryptoJS from 'crypto-js'
import { compressSave } from '../utils/saveCompression'

const SECRET = 'vue-idle-xiuxian'

self.onmessage = async event => {
  const data = event.data || {}
  const { id, type } = data
  try {
    if (type === 'encrypt') {
      if (typeof data.json !== 'string') throw new Error('encrypt 需要 json 字符串')
      const result = CryptoJS.AES.encrypt(data.json, SECRET).toString()
      self.postMessage({ id, ok: true, result })
      return
    }
    if (type === 'compressEncrypt') {
      if (typeof data.json !== 'string') throw new Error('compressEncrypt 需要 json 字符串')
      const compressed = await compressSave(data.json)
      const result = CryptoJS.AES.encrypt(compressed, SECRET).toString()
      self.postMessage({ id, ok: true, result })
      return
    }
    if (type === 'decrypt') {
      if (typeof data.blob !== 'string') throw new Error('decrypt 需要密文字符串')
      const bytes = CryptoJS.AES.decrypt(data.blob, SECRET)
      const result = bytes.toString(CryptoJS.enc.Utf8)
      self.postMessage({ id, ok: true, result })
      return
    }
    if (type === 'decryptMeta') {
      // 存档列表只需要少量元信息：在 Worker 里完成解密 + JSON.parse，
      // 避免把数 MB 的明文和解析开销带回主线程
      if (typeof data.blob !== 'string') throw new Error('decryptMeta 需要密文字符串')
      const bytes = CryptoJS.AES.decrypt(data.blob, SECRET)
      const plain = bytes.toString(CryptoJS.enc.Utf8)
      let parsed = null
      try { parsed = JSON.parse(plain) } catch (_) { parsed = null }
      self.postMessage({
        id,
        ok: true,
        result: parsed
          ? {
              name: parsed.name || '',
              level: parsed.level || 1,
              realm: parsed.realm || '',
              teamPower: parsed._teamPower || 0,
              saveTime: parsed._saveTime || null
            }
          : null
      })
      return
    }
    throw new Error('未知任务类型：' + type)
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) })
  }
}
