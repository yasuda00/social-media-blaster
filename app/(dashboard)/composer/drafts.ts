import 'server-only'
import { and, desc, eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { threadChains, threadItems } from '@/lib/db/schema'
import type { ThreadDraft } from '@/lib/draft'

export async function loadDraft(userId: string) {
  const { db } = await import('@/lib/db')
  const rows = await db.select({
    chain: threadChains, id: threadItems.id, content: threadItems.content,
  }).from(threadChains).leftJoin(threadItems, eq(threadItems.chainId, threadChains.id))
    .where(eq(threadChains.id, db.select({ id: threadChains.id }).from(threadChains)
      .where(and(eq(threadChains.userId, userId), eq(threadChains.status, 'draft')))
      .orderBy(desc(threadChains.updatedAt), desc(threadChains.id)).limit(1)))
    .orderBy(threadItems.position)
  return draftSnapshot(rows[0]?.chain, rows.flatMap(({ id, content }) => id && content !== null ? [{ id, content }] : []))
}

export function draftSnapshot(
  chain: Pick<typeof threadChains.$inferSelect, 'id' | 'topicTag' | 'replyControl' | 'updatedAt'> | undefined,
  posts: ThreadDraft['posts'],
): { draft: ThreadDraft; revision: string | null } {
  return {
    draft: {
      id: chain?.id ?? randomUUID(), topicTag: chain?.topicTag ?? '', replyControl: chain?.replyControl ?? 'everyone',
      posts: posts.length ? posts.map(({ id, content }) => ({ id, content })) : [{ id: randomUUID(), content: '' }],
    },
    revision: chain?.updatedAt.toISOString() ?? null,
  }
}
