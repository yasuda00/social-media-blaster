"use server"

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { decryptToken } from '@/lib/crypto'
import { threadChains, threadItems } from '@/lib/db/schema'
import { requireUser } from '@/lib/supabase/auth'
import { findThreadsAccount } from '@/lib/threads-accounts'
import { getPostInsights } from '@/lib/threads-api'

export async function changeQueueAction(form: FormData) {
  const user = await requireUser()
  const id = z.uuid().safeParse(form.get('id'))
  const operation = form.get('operation')
  if (!id.success || (operation !== 'cancel' && operation !== 'delete')) return
  const { db } = await import('@/lib/db')
  const scope = and(eq(threadChains.id, id.data), eq(threadChains.userId, user.id))
  if (operation === 'cancel') await db.update(threadChains).set({ status: 'draft', accountId: null, scheduledFor: null, updatedAt: new Date() }).where(and(scope, eq(threadChains.status, 'scheduled')))
  else await db.delete(threadChains).where(and(scope, eq(threadChains.status, 'draft')))
  revalidatePath('/queue')
  revalidatePath('/composer')
}

export async function loadInsights(id: string) {
  const user = await requireUser()
  if (!z.uuid().safeParse(id).success) return { error: 'Invalid thread.' }
  const { db } = await import('@/lib/db')
  const [root] = await db.select({ accountId: threadChains.accountId, mediaId: threadItems.publishedPostId })
    .from(threadChains).innerJoin(threadItems, eq(threadItems.chainId, threadChains.id))
    .where(and(eq(threadChains.id, id), eq(threadChains.userId, user.id), eq(threadChains.status, 'published'), eq(threadItems.position, 0)))
  if (!root?.mediaId || !root.accountId) return { error: 'Published post unavailable.' }
  const account = await findThreadsAccount(user.id, root.accountId)
  if (!account) return { error: 'Reconnect the original Threads account to see insights.' }
  try {
    return { metrics: await getPostInsights(root.mediaId, decryptToken(account.encryptedAccessToken)) }
  } catch {
    return { error: 'Threads insights are unavailable right now.' }
  }
}
