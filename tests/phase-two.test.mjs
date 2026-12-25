import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

let authenticated = false
let authChecks = 0
Object.defineProperty(globalThis, 'threadTestSession', { value: () => {
  authChecks++
  return { data: { user: authenticated ? { id: 'test-user' } : null } }
} })
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return next('data:text/javascript,export {}', context)
    if (specifier === '@/lib/supabase/server') {
      return next('data:text/javascript,export const createClient = () => ({ auth: { getUser: globalThis.threadTestSession } })', context)
    }
    if (specifier.startsWith('@/')) return next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context)
    return next(specifier, context)
  },
})
const { POST } = await import('../app/api/ai/thread/route.ts')
const { splitPostToFit } = await import('../lib/ai/gemini.ts')

const split = { mode: 'split', rawText: 'Our changelog', tone: 'punchy' }
const polish = { mode: 'polish', content: '🙂'.repeat(200), action: 'shorten_to_fit' }
const send = (body) => POST(new Request('http://localhost/api/ai/thread', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}))
const generated = (output) => Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(output) }] }, finishReason: 'STOP' }] })
const upstreamError = (code, status, http = code) => Response.json({ error: { code, status, message: 'Do not expose upstream details' } }, { status: http })

function fixture(t, responses) {
  const calls = []
  const previousKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY
  process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'fixture-key'
  t.after(() => {
    if (previousKey === undefined) delete process.env.GOOGLE_GENERATIVE_AI_API_KEY
    else process.env.GOOGLE_GENERATIVE_AI_API_KEY = previousKey
  })
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const endpoint = new URL(url)
    assert.equal(endpoint.hostname, 'generativelanguage.googleapis.com')
    const model = /\/models\/([^:]+):generateContent$/.exec(endpoint.pathname)?.[1]
    assert.ok(model)
    assert.equal(new Headers(init.headers).get('x-goog-api-key'), 'fixture-key')
    calls.push(model)
    assert.ok(responses.length, 'unexpected provider request')
    return responses.shift()
  })
  return calls
}

test('requires getUser before parsing and blocks invalid input without using Gemini', async (t) => {
  const calls = fixture(t, [])
  authenticated = false
  const before = authChecks
  assert.equal((await send(null)).status, 401)
  assert.equal(authChecks, before + 1)
  authenticated = true
  assert.equal((await send({ ...split, rawText: 'a'.repeat(12001) })).status, 400)
  assert.equal((await send({ ...polish, content: '   ' })).status, 400)
  assert.deepEqual(calls, [])
})

test('Flash falls back exactly once; ordered UTF-8-safe cards and cleaned tag are returned', async (t) => {
  authenticated = true
  const emoji = '🙂'.repeat(126)
  const calls = fixture(t, [upstreamError(429, 'RESOURCE_EXHAUSTED'), generated({ suggestedTopicTag: '#Dev #Notes #Today #Extra', posts: [{ content: emoji }, { content: 'Next idea.' }] })])
  const response = await send(split)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    modelUsed: 'gemini-3.5-flash-lite', suggestedTopicTag: 'Dev Notes Today',
    posts: [{ content: '🙂'.repeat(125) }, { content: '🙂' }, { content: 'Next idea.' }],
  })
  assert.deepEqual(calls, ['gemini-3.8-flash', 'gemini-3.5-flash-lite'])
})

test('polish uses Flash-Lite directly and returns a single card of at most 500 bytes', async (t) => {
  authenticated = true
  const calls = fixture(t, [generated({ rewritten: '🙂'.repeat(125) }), generated({ rewritten: '🙂'.repeat(126) })])
  const response = await send(polish)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { rewritten: '🙂'.repeat(125), byteLength: 500, modelUsed: 'gemini-3.5-flash-lite' })
  const oversized = await send(polish)
  assert.equal(oversized.status, 500)
  assert.match((await oversized.json()).error, /card is unchanged/)
  assert.deepEqual(calls, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite'])
})

test('transient errors fall back, exhausted quota returns 429, and permanent errors do not retry', async (t) => {
  authenticated = true
  const calls = fixture(t, [upstreamError(503, 'UNAVAILABLE'), upstreamError(429, 'RESOURCE_EXHAUSTED', 403), upstreamError(400, 'INVALID_ARGUMENT')])
  const limited = await send(split)
  assert.equal(limited.status, 429)
  assert.match((await limited.json()).error, /try again/i)
  const failed = await send(split)
  assert.equal(failed.status, 500)
  assert.doesNotMatch((await failed.json()).error, /upstream details/)
  assert.deepEqual(calls, ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'])
})

test('the safety splitter prefers sentences and survives a single over-budget grapheme', () => {
  const wordRun = `Café ${'café '.repeat(89).trim()}`
  const parts = splitPostToFit(`Start here. ${wordRun}.`)
  assert.equal(parts[0], 'Start here.')
  assert.equal(parts.join(' '), `Start here. ${wordRun}.`)
  const link = 'https://example.com/a-long-address'
  assert.deepEqual(splitPostToFit(`${'a'.repeat(490)} ${link}`), ['a'.repeat(490), link])
  assert.equal(splitPostToFit(`${link} ${'b'.repeat(510)}`)[0], link)
  const combined = 'é' + '\u0301'.repeat(300)
  assert.equal(splitPostToFit(combined).join(''), combined)
  for (const part of [...parts, ...splitPostToFit(combined)]) assert.ok(Buffer.byteLength(part) <= 500)
})
