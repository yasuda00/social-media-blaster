import 'server-only'
import { and, desc, eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { threadChains, threadItems } from '@/lib/db/schema'
import type { ThreadDraft } from '@/lib/draft'

export async function loadDraft(userId: string, chainId?: string): Promise<{ draft: ThreadDraft; revision: string | null }> {
  const { db } = await import('@/lib/db')
  const rows = await db.select({
    chain: threadChains, id: threadItems.id, content: threadItems.content,
  }).from(threadChains).leftJoin(threadItems, eq(threadItems.chainId, threadChains.id))
    .where(eq(threadChains.id, db.select({ id: threadChains.id }).from(threadChains)
      .where(and(eq(threadChains.userId, userId), eq(threadChains.status, 'draft'), chainId ? eq(threadChains.id, chainId) : undefined))
      .orderBy(desc(threadChains.updatedAt), desc(threadChains.id)).limit(1)))
    .orderBy(threadItems.position)
  const chain = rows[0]?.chain
  const posts = rows.flatMap(({ id, content }) => id && content !== null ? [{ id, content }] : [])
  return {
    draft: {
      id: chain?.id ?? randomUUID(), topicTag: chain?.topicTag ?? '', replyControl: chain?.replyControl ?? 'everyone',
      posts: posts.length ? posts : [{ id: randomUUID(), content: '' }],
    },
    revision: chain?.updatedAt.toISOString() ?? null,
  }
}
