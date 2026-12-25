import 'server-only'
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

function encryptionKey() {
  const raw = process.env.TOKEN_ENCRYPTION_KEY ?? ''
  if (/^[0-9a-f]{64}$/i.test(raw)) return Buffer.from(raw, 'hex')
  if (/^[A-Za-z0-9+/]{43}=?$/.test(raw)) {
    const key = Buffer.from(raw, 'base64')
    if (key.length === 32) return key
  }
  throw new Error('TOKEN_ENCRYPTION_KEY must be a 32-byte hex or base64 key')
}

export function encryptToken(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('hex')).join(':')
}

export function decryptToken(payload: string): string {
  if (!/^[0-9a-f]{24}:[0-9a-f]{32}:(?:[0-9a-f]{2})*$/i.test(payload)) throw new Error('Invalid encrypted token')
  const [iv, tag, ciphertext] = payload.split(':').map((part) => Buffer.from(part, 'hex'))
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), iv, { authTagLength: 16 })
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}

export function hashApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey, 'utf8').digest('hex')
}
