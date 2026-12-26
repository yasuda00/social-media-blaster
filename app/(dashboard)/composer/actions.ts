"use server"

import { and, eq, sql } from 'drizzle-orm'
import { composerSelections, threadChains, threadItems } from '@/lib/db/schema'
import { isThreadDraft, type ThreadDraft } from '@/lib/draft'
import { requireUser } from '@/lib/supabase/auth'
import { z } from 'zod'

type SaveResult = { ok: true; revision: string } | { ok: false; reason: 'invalid' | 'conflict' | 'unavailable' }

export async function rememberDraftAction(owner: string, id: string, fresh: boolean) {
  const user = await requireUser()
  if (owner !== user.id || !z.uuid().safeParse(id).success || typeof fresh !== 'boolean') return
  const { db } = await import('@/lib/db')
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`)
    const [chain] = await tx.select({ userId: threadChains.userId, status: threadChains.status }).from(threadChains).where(eq(threadChains.id, id))
    if (chain ? chain.userId !== user.id || chain.status !== 'draft' : !fresh) return
    await tx.insert(composerSelections).values({ userId: user.id, draftId: id, fresh: !chain })
      .onConflictDoUpdate({ target: composerSelections.userId, set: { draftId: id, fresh: !chain } })
  })
}

export async function listDraftsAction() {
  const user = await requireUser()
  const { listOwnedChains } = await import('@/lib/thread-queries')
  const rows = await listOwnedChains(user.id, eq(threadChains.status, 'draft'))
  return rows.map(({ chain, root }) => ({ id: chain.id, content: root?.content ?? '', topicTag: chain.topicTag }))
}

export async function deleteDraftAction(id: string) {
  const user = await requireUser()
  if (!z.uuid().safeParse(id).success) return false
  const { db } = await import('@/lib/db')
  const deleted = await db.delete(threadChains).where(and(eq(threadChains.id, id), eq(threadChains.userId, user.id), eq(threadChains.status, 'draft'))).returning({ id: threadChains.id })
  return deleted.length > 0
}

export async function readThreadDraftAction(id: string) {
  const user = await requireUser()
  const { getOwnedChain } = await import('@/lib/thread-queries')
  const selected = await getOwnedChain(user.id, id)
  if (!selected) return null
  if (selected.chain.status !== 'draft') return { status: selected.chain.status, snapshot: null }
  const { draftSnapshot } = await import('./drafts')
  return { status: 'draft' as const, snapshot: draftSnapshot(selected.chain, selected.items) }
}

export async function saveThreadDraftAction(owner: string, draft: ThreadDraft, revision: string | null): Promise<SaveResult> {
  const user = await requireUser()
  if (user.id !== owner || !isThreadDraft(draft)) return { ok: false, reason: 'invalid' }
  const previous = typeof revision === 'string' ? new Date(revision) : null
  if (revision !== null && (!previous || !Number.isFinite(previous.getTime()))) return { ok: false, reason: 'invalid' }

  try {
    const { db } = await import('@/lib/db')
    return await db.transaction(async (tx): Promise<SaveResult> => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`)
      const fields = {
        topicTag: draft.topicTag.replace(/#/g, '').trim() || null,
        replyControl: draft.replyControl,
        updatedAt: new Date(Math.max(Date.now(), (previous?.getTime() ?? 0) + 1)),
      }
      const [chain] = previous
        ? await tx.update(threadChains).set(fields).where(and(eq(threadChains.id, draft.id), eq(threadChains.userId, user.id), eq(threadChains.status, 'draft'), eq(threadChains.updatedAt, previous))).returning({ id: threadChains.id })
        : await tx.insert(threadChains).values({ id: draft.id, userId: user.id, ...fields }).onConflictDoNothing({ target: threadChains.id }).returning({ id: threadChains.id })
      if (!chain) {
        // A response can be lost after commit. Recognize a matching retry without replaying writes.
        const [existing] = await tx.select().from(threadChains).where(and(eq(threadChains.id, draft.id), eq(threadChains.userId, user.id), eq(threadChains.status, 'draft'))).for('update')
        if (!existing || existing.topicTag !== fields.topicTag || existing.replyControl !== fields.replyControl) return { ok: false, reason: 'conflict' }
        const items = await tx.select({ content: threadItems.content }).from(threadItems).where(eq(threadItems.chainId, existing.id)).orderBy(threadItems.position)
        if (items.length !== draft.posts.length || !items.every((item, i) => item.content === draft.posts[i].content)) return { ok: false, reason: 'conflict' }
        return { ok: true, revision: existing.updatedAt.toISOString() }
      }
      // Use database-generated item IDs so a client cannot collide with another owner's item.
      await tx.delete(threadItems).where(eq(threadItems.chainId, chain.id))
      await tx.insert(threadItems).values(draft.posts.map(({ content }, position) => ({ chainId: chain.id, position, content, updatedAt: sql`now()` })))
      // Selection storage must not prevent an otherwise valid draft save.
      await tx.transaction(async (nested) => {
        await nested.update(composerSelections).set({ fresh: false }).where(and(eq(composerSelections.userId, user.id), eq(composerSelections.draftId, draft.id)))
      }).catch(() => {})
      return { ok: true, revision: fields.updatedAt.toISOString() }
    })
  } catch {
    return { ok: false, reason: 'unavailable' }
  }
}
