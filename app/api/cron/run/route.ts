import { timingSafeEqual } from 'node:crypto'
import { and, eq, gt, lt, lte, ne, or } from 'drizzle-orm'
import { decryptToken, encryptToken } from '@/lib/crypto'
import { threadChains, threadsAccounts } from '@/lib/db/schema'
import { publishThreadChain, stalePublishing } from '@/lib/publisher'
import { refreshLongLivedToken } from '@/lib/threads-api'

export const maxDuration = 300

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET
  const actual = Buffer.from(request.headers.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { db } = await import('@/lib/db')
  const now = new Date()
  const deadline = now.getTime() + 210_000
  const due = await db.select({ id: threadChains.id }).from(threadChains).where(or(
    and(eq(threadChains.status, 'scheduled'), lte(threadChains.scheduledFor, now)), stalePublishing(now),
  )).orderBy(threadChains.updatedAt).limit(5)
  const outcomes = await Promise.allSettled(due.map(({ id }) => publishThreadChain(id, undefined, { deadline })))
  const renewal = await db.select().from(threadsAccounts).where(and(
    ne(threadsAccounts.encryptedAccessToken, ''), gt(threadsAccounts.tokenExpiresAt, now),
    lt(threadsAccounts.tokenExpiresAt, new Date(now.getTime() + 10 * 86_400_000)),
  )).orderBy(threadsAccounts.tokenExpiresAt).limit(5)
  const refreshes = await Promise.allSettled(renewal.map(async (account) => {
    const { access_token, expires_in } = await refreshLongLivedToken(decryptToken(account.encryptedAccessToken))
    const [updated] = await db.update(threadsAccounts).set({
      encryptedAccessToken: encryptToken(access_token), tokenExpiresAt: new Date(Date.now() + expires_in * 1000),
    }).where(and(eq(threadsAccounts.id, account.id), eq(threadsAccounts.encryptedAccessToken, account.encryptedAccessToken)))
      .returning({ id: threadsAccounts.id })
    return Boolean(updated)
  }))
  return Response.json({
    publishedCount: outcomes.filter((result) => result.status === 'fulfilled' && result.value.status === 'published').length,
    failedCount: outcomes.filter((result) => result.status === 'rejected' || result.value.status === 'partial_failure').length,
    refreshedTokens: refreshes.filter((result) => result.status === 'fulfilled' && result.value).length,
  })
}
