import 'server-only'
import { and, eq } from 'drizzle-orm'
import { threadChains, threadItems } from '@/lib/db/schema'

export async function getOwnedChain(userId: string, chainId: string) {
  const { db } = await import('@/lib/db')
  const rows = await db.select({ chain: threadChains, item: threadItems }).from(threadChains)
    .leftJoin(threadItems, eq(threadItems.chainId, threadChains.id))
    .where(and(eq(threadChains.id, chainId), eq(threadChains.userId, userId))).orderBy(threadItems.position)
  return rows.length ? { chain: rows[0].chain, items: rows.flatMap(({ item }) => item ? [item] : []) } : null
}

export async function listOwnedChains(userId: string) {
  const { db } = await import('@/lib/db')
  return db.select({ chain: threadChains, root: threadItems }).from(threadChains)
    .leftJoin(threadItems, and(eq(threadItems.chainId, threadChains.id), eq(threadItems.position, 0)))
    .where(eq(threadChains.userId, userId)).orderBy(threadChains.updatedAt)
}
