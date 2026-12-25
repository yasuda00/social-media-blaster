"use server"

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { threadChains, threadItems } from '@/lib/db/schema'
import { validPost } from '@/lib/publisher'
import { requireUser } from '@/lib/supabase/auth'
import { findThreadsAccount } from '@/lib/threads-accounts'

export async function scheduleThreadAction(id: string, revision: string, iso: string) {
  const user = await requireUser()
  const input = z.tuple([z.uuid(), z.iso.datetime(), z.iso.datetime()]).safeParse([id, revision, iso])
  const date = new Date(iso)
  if (!input.success || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) return { error: 'Choose a valid future date.' }
  try {
    const account = await findThreadsAccount(user.id)
    if (!account || account.tokenExpiresAt.getTime() <= Date.now()) return { error: 'Connect or reconnect Threads first.' }
    const { db } = await import('@/lib/db')
    return await db.transaction(async (tx) => {
      const scope = and(eq(threadChains.id, id), eq(threadChains.userId, user.id), eq(threadChains.status, 'draft'), eq(threadChains.updatedAt, new Date(revision)))
      const [chain] = await tx.select({ id: threadChains.id }).from(threadChains).where(scope).for('update')
      if (!chain) return { error: 'Draft changed elsewhere. Reload before scheduling.' }
      const items = await tx.select({ content: threadItems.content }).from(threadItems).where(eq(threadItems.chainId, chain.id))
      if (!items.length || items.some(({ content }) => !validPost(content))) return { error: 'Each post must contain text and be at most 500 UTF-8 bytes.' }
      await tx.update(threadChains).set({ scheduledFor: date, accountId: account.id, status: 'scheduled', updatedAt: new Date() }).where(scope)
      return { ok: true }
    })
  } catch {
    return { error: 'Could not confirm scheduling. Check the queue before trying again.' }
  }
}
