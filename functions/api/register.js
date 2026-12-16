import { res, hashPassword } from '../_utils.js'
import { credentials, session } from '../_account.js'

// 注册：写 users（密码 PBKDF2 哈希存储，绝不明文落库），签发 JWT
export async function onRequest({ request, env }) {
  const input = await credentials(request, env, true)
  if (input instanceof Response) return input
  const { username, password } = input
  const passwordHash = await hashPassword(password)
  const user = await env.DB.prepare(
    'INSERT INTO users (username, password, created_at) VALUES (?,?,?) ON CONFLICT(username) DO NOTHING RETURNING id'
  ).bind(username, passwordHash, Date.now()).first()
  if (!user) return res({ ok: false, error: '该账号已存在，请直接登录或更换账号' }, 409)
  return session(env, user.id, username)
}
