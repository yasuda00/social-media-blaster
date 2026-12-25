import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { decryptToken, encryptToken, hashApiKey } from '../lib/crypto.ts'
import { getUtf8ByteLength, isWithinThreadsLimit } from '../lib/utf8.ts'

const emoji = String.fromCodePoint(0x1f600)

test('UTF-8 counts emoji and enforces an inclusive 500-byte draft limit check', () => {
  assert.equal(getUtf8ByteLength(emoji), 4)
  assert.equal(getUtf8ByteLength(emoji.repeat(125)), 500)
  assert.equal(isWithinThreadsLimit(emoji.repeat(125)), true)
  assert.equal(isWithinThreadsLimit(emoji.repeat(125) + 'a'), false)
})

test('token crypto accepts both key encodings and verifies authentication tags', () => {
  const previous = process.env.TOKEN_ENCRYPTION_KEY
  const key = randomBytes(32)
  try {
    process.env.TOKEN_ENCRYPTION_KEY = key.toString('hex')
    const payload = encryptToken('sample')
    assert.notEqual(payload, encryptToken('sample'))
    process.env.TOKEN_ENCRYPTION_KEY = key.toString('base64')
    assert.equal(decryptToken(payload), 'sample')
    const [iv, tag, ciphertext] = payload.split(':')
    const wrongTag = (tag[0] === '0' ? '1' : '0') + tag.slice(1)
    assert.throws(() => decryptToken(`${iv}:${wrongTag}:${ciphertext}`))
    assert.equal(hashApiKey('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  } finally {
    if (previous === undefined) delete process.env.TOKEN_ENCRYPTION_KEY
    else process.env.TOKEN_ENCRYPTION_KEY = previous
  }
})
