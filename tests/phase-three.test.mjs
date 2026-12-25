import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

function setEnv(t, key, value) {
  const previous = process.env[key]
  process.env[key] = value
  t.after(() => {
    if (previous === undefined) delete process.env[key]
    else process.env[key] = previous
  })
}

const root = new URL('../', import.meta.url)
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return next('data:text/javascript,export {}', context)
    if (specifier.startsWith('@/') || (specifier.startsWith('.') && /\.ts$/.test(context.parentURL ?? ''))) {
      const base = specifier.startsWith('@/') ? new URL(specifier.slice(2), root) : new URL(specifier, context.parentURL)
      for (const candidate of [new URL(base.href + '.ts'), new URL(base.href + '/index.ts')]) {
        if (existsSync(candidate)) return next(candidate.href, context)
      }
    }
    return next(specifier, context)
  },
})

const api = await import('../lib/threads-api.ts')
const { POST: cron } = await import('../app/api/cron/run/route.ts')

test('Composer reuses saved draft metadata and sends only editable post fields', async () => {
  const { draftSnapshot } = await import('../app/(dashboard)/composer/drafts.ts')
  const updatedAt = new Date('2026-01-01T00:00:00Z')
  const chain = { id: 'chain', topicTag: 'topic', replyControl: 'everyone', updatedAt }
  assert.deepEqual(draftSnapshot(chain, [{ id: 'post', content: 'saved', containerId: 'internal' }]), {
    draft: { id: 'chain', topicTag: 'topic', replyControl: 'everyone', posts: [{ id: 'post', content: 'saved' }] },
    revision: updatedAt.toISOString(),
  })
  assert.equal(draftSnapshot(chain, []).draft.posts[0].content, '')
  assert.equal(draftSnapshot(undefined, []).revision, null)
})

test('OAuth requests all scopes and exchanges both tokens without leaking provider errors', async (t) => {
  setEnv(t, 'THREADS_APP_ID', '100')
  setEnv(t, 'THREADS_APP_SECRET', 'fixture-secret')
  setEnv(t, 'THREADS_REDIRECT_URI', 'http://localhost/api/oauth/threads/callback')
  const auth = api.buildThreadsAuthUrl('fixture-state')
  assert.equal(auth.origin, 'https://threads.net')
  assert.equal(auth.searchParams.get('state'), 'fixture-state')
  assert.deepEqual(auth.searchParams.get('scope').split(','), ['threads_basic', 'threads_content_publish', 'threads_manage_replies', 'threads_read_replies', 'threads_manage_insights'])
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.origin, 'https://graph.threads.net')
    if (++calls === 1) {
      assert.equal(url.pathname, '/oauth/access_token')
      assert.equal(init.method, 'POST')
      assert.equal(init.body.get('code'), 'fixture-code')
      return Response.json({ access_token: 'short' })
    }
    if (calls === 2) {
      assert.equal(url.pathname, '/access_token')
      assert.equal(url.searchParams.get('access_token'), 'short')
      assert.equal(url.searchParams.get('grant_type'), 'th_exchange_token')
      return Response.json({ access_token: 'long', expires_in: 5_184_000 })
    }
    return Response.json({ error: { code: 190, message: 'fixture-secret' } }, { status: 401 })
  })
  assert.deepEqual(await api.exchangeCodeForLongLivedToken('fixture-code'), { access_token: 'long', expires_in: 5_184_000 })
  await assert.rejects(api.refreshLongLivedToken('long'), { message: 'Threads: refresh token failed (HTTP 401, code 190).' })
})

test('Threads reply moderation is available only on other users’ direct replies', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.ok(url.searchParams.get('fields').split(',').includes('is_reply_owned_by_me'))
    const reply = { username: 'visitor', timestamp: '2026-01-01T00:00:00Z', replied_to: { id: '100' } }
    return Response.json({ data: [
      { ...reply, id: '101', is_reply_owned_by_me: true },
      { ...reply, id: '102', is_reply_owned_by_me: false },
      { ...reply, id: '103', replied_to: { id: '102' } },
      { ...reply, id: '104' },
      { ...reply, id: '105', username: 'FIXTURE' },
      { ...reply, id: '106', username: '' },
      { ...reply, id: '107', replied_to: null },
    ] })
  })
  const { replies } = await api.getThreadReplies('100', 'fixture-token')
  assert.deepEqual(replies.filter((reply) => api.canModerateReply(reply, '100', 'fixture')).map(({ id }) => id), ['102', '104'])
})

test('Threads moderation errors retain codes without including provider text', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: { code: 200, error_subcode: 99, message: 'private provider text' } }, { status: 403 }))
  await assert.rejects(api.manageReplyVisibility('102', true, 'fixture-token'), (error) => {
    assert.ok(error instanceof api.ThreadsRequestError)
    assert.equal(error.message, 'Threads: change reply visibility failed (HTTP 403, code 200/99).')
    return true
  })
})

test('cron rejects missing or incorrect bearer credentials without initializing the database', async (t) => {
  setEnv(t, 'CRON_SECRET', 'fixture-cron')
  for (const token of ['', 'Bearer wrong', 'Bearer fixture-crom']) {
    const response = await cron(new Request('http://localhost/api/cron/run', { method: 'POST', headers: new Headers([['authorization', token]]) }))
    assert.equal(response.status, 401)
  }
})

const fixtureUrl = process.env.THREADS_TEST_DATABASE_URL
test('Postgres serializes claims and recovers a published container after a lost response', { skip: !fixtureUrl }, async (t) => {
  const url = new URL(fixtureUrl)
  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.pathname, '/threads_phase3_test')
  setEnv(t, 'DATABASE_URL', fixtureUrl)
  setEnv(t, 'TOKEN_ENCRYPTION_KEY', '11'.repeat(32))
  const { and, eq } = await import('drizzle-orm')
  const { randomUUID } = await import('node:crypto')
  const { db } = await import('../lib/db/index.ts')
  t.after(() => db.$client.end())
  const { threadItems, threadChains, threadsAccounts } = await import('../lib/db/schema.ts')
  const { encryptToken } = await import('../lib/crypto.ts')
  const { publishThreadChain } = await import('../lib/publisher.ts')
  const userId = randomUUID()
  const [account] = await db.insert(threadsAccounts).values({ userId, threadsUserId: '100', username: 'fixture', encryptedAccessToken: encryptToken('token'), tokenExpiresAt: new Date(Date.now() + 3600_000) }).returning()
  const [chain] = await db.insert(threadChains).values({ userId, accountId: account.id, topicTag: 'Test' }).returning()
  const items = await db.insert(threadItems).values([{ chainId: chain.id, content: 'Root', position: 0 }, { chainId: chain.id, content: 'Reply', position: 1 }]).returning()
  const creations = []
  const publishes = []
  let loseResponse = true
  let failPermalink = true
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer token')
    if (url.pathname.endsWith('/threads')) {
      const { text, reply_to_id, reply_control, topic_tag } = Object.fromEntries(init.body)
      creations.push([text, reply_to_id, reply_control, topic_tag])
      return Response.json({ id: String(200 + creations.length) })
    }
    if (url.pathname.endsWith('/threads_publish')) {
      const container = init.body.get('creation_id')
      publishes.push(container)
      if (loseResponse) { loseResponse = false; throw new Error('fixture dropped response after commit') }
      return Response.json({ id: String(Number(container) + 100) })
    }
    if (url.searchParams.get('fields').includes('status')) return Response.json({ status: publishes.includes(url.pathname.split('/').at(-1)) ? 'PUBLISHED' : 'FINISHED' })
    if (failPermalink) { failPermalink = false; return Response.json({}, { status: 503 }) }
    return Response.json({ id: url.pathname.split('/').at(-1), permalink: 'https://www.threads.net/@fixture/post/test' })
  })
  assert.equal((await publishThreadChain(chain.id, randomUUID())).status, 'not_claimed')
  const competing = await Promise.all([publishThreadChain(chain.id, userId), publishThreadChain(chain.id, userId)])
  assert.deepEqual(competing.map(({ status }) => status).sort(), ['not_claimed', 'partial_failure'])
  let [rootItem] = await db.select().from(threadItems).where(eq(threadItems.id, items[0].id))
  assert.equal(rootItem.containerId, '201')
  assert.equal(rootItem.publishedPostId, null)
  // Simulate an interrupted worker whose original request has timed out.
  await db.update(threadChains).set({ status: 'publishing', updatedAt: new Date(Date.now() - 7 * 60_000) }).where(eq(threadChains.id, chain.id))
  assert.equal((await publishThreadChain(chain.id, userId)).status, 'partial_failure')
  ;[rootItem] = await db.select().from(threadItems).where(eq(threadItems.id, items[0].id))
  assert.equal(rootItem.publishedPostId, '301')
  assert.equal((await publishThreadChain(chain.id, userId)).status, 'published')
  assert.deepEqual(creations, [['Root', undefined, 'everyone', 'Test'], ['Reply', '301', undefined, 'Test']])
  assert.deepEqual(publishes, ['201', '201', '202'])
  const published = await db.select().from(threadItems).where(and(eq(threadItems.chainId, chain.id), eq(threadItems.status, 'published')))
  assert.equal(published.length, 2)
  await db.delete(threadChains).where(eq(threadChains.id, chain.id))
  await db.delete(threadsAccounts).where(eq(threadsAccounts.id, account.id))
})