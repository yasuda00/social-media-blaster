import 'server-only'
import { and, eq } from 'drizzle-orm'
import { decryptToken } from '@/lib/crypto'
import { threadChains, threadItems } from '@/lib/db/schema'
import { findThreadsAccount } from '@/lib/threads-accounts'

export async function getReplyContext(userId: string, id: string) {
  const { db } = await import('@/lib/db')
  const [root] = await db.select({ accountId: threadChains.accountId, mediaId: threadItems.publishedPostId })
    .from(threadChains).innerJoin(threadItems, eq(threadItems.chainId, threadChains.id))
    .where(and(eq(threadChains.id, id), eq(threadChains.userId, userId), eq(threadItems.status, 'published'), eq(threadItems.position, 0)))
  return root ? getReplyAccount(userId, root.accountId, root.mediaId) : null
}

export async function getReplyAccount(userId: string, accountId: string | null, mediaId: string | null) {
  if (!mediaId || !accountId) return null
  const account = await findThreadsAccount(userId, accountId)
  if (!account || account.tokenExpiresAt.getTime() <= Date.now()) return null
  return { mediaId, threadsUserId: account.threadsUserId, username: account.username, token: decryptToken(account.encryptedAccessToken) }
}
