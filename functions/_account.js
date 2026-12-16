import { res, signJWT } from './_utils.js'

export async function credentials(request, env, register = false) {
  if (request.method !== 'POST') return res({ ok: false, error: 'Method Not Allowed' }, 405)
  if (!env.JWT_SECRET || !env.DB) return res({ ok: false, error: '账号服务暂不可用' }, 503)
  const body = await request.json().catch(() => null)
  const username = typeof body?.username === 'string' ? body.username.trim() : ''
  const password = body?.password
  if (username.length < 2 || username.length > 20 || /[\u0000-\u001f\u007f]/.test(username)) {
    return res({ ok: false, error: '账号长度需 2–20 位，不能含控制字符' }, 400)
  }
  if (typeof password !== 'string' || !password || password.length > 128) {
    return res({ ok: false, error: '请输入密码（最多 128 位）' }, 400)
  }
  if (register && (password.length < 8 || !password.trim())) {
    return res({ ok: false, error: '新密码至少 8 位，不能全为空格' }, 400)
  }
  return { username, password }
}

export async function session(env, id, username) {
  const iat = Date.now()
  const token = await signJWT({ sub: id, username, iat, exp: iat + 30 * 86400000 }, env.JWT_SECRET)
  return res({ ok: true, token, user: { id, username } })
}
