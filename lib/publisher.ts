import 'server-only'
import { and, eq, inArray, lte, or } from 'drizzle-orm'
import { decryptToken } from '@/lib/crypto'
import { threadChains, threadItems } from '@/lib/db/schema'
import { STALE_PUBLISH_MS } from '@/lib/publishing-state'
import { findThreadsAccount } from '@/lib/threads-accounts'
import { createTextContainer, getPostPermalink, publishContainer, ThreadsContainerError, waitForContainerReady } from '@/lib/threads-api'
import { isWithinThreadsLimit } from '@/lib/utf8'

export function stalePublishing(now = new Date()) {
  return and(eq(threadChains.status, 'publishing'), lte(threadChains.updatedAt, new Date(now.getTime() - STALE_PUBLISH_MS)))
}

export function validPost(content: string) {
  return Boolean(content.trim()) && isWithinThreadsLimit(content)
}

export class PublishInputError extends Error {}

export async function publishThreadChain(chainId: string, userId?: string, options: { revision?: Date; deadline?: number; fromQueue?: boolean } = {}) {
  const { db } = await import('@/lib/db')
  const now = new Date()
  // Stale recovery starts only after the previous route's hard 300s limit.
  const deadline = options.deadline ?? now.getTime() + 230_000
  const scope = and(eq(threadChains.id, chainId), userId ? eq(threadChains.userId, userId) : undefined)
  const eligible = userId ? inArray(threadChains.status, options.fromQueue ? ['scheduled', 'partial_failure'] : ['draft', 'scheduled', 'partial_failure'])
    : and(eq(threadChains.status, 'scheduled'), lte(threadChains.scheduledFor, now))
  const [chain] = await db.update(threadChains).set({ status: 'publishing', updatedAt: now })
    .where(and(scope, or(eligible, stalePublishing(now)), options.revision ? and(eq(threadChains.status, 'draft'), eq(threadChains.updatedAt, options.revision)) : undefined))
    .returning()
  if (!chain) return { status: 'not_claimed' as const }

  const finish = async (status: 'published' | 'partial_failure') => {
    await db.update(threadChains).set({ status, updatedAt: new Date() }).where(scope)
    return { status }
  }
  let active: typeof threadItems.$inferSelect | undefined
  try {
    const items = await db.select().from(threadItems).where(eq(threadItems.chainId, chain.id)).orderBy(threadItems.position)
    active = items.find((item) => item.status !== 'published' || !item.publishedPostId)
    if (!items.length) throw new PublishInputError('Add at least one post before publishing.')
    const invalid = items.find((item) => !item.publishedPostId && !validPost(item.content))
    if (invalid) {
      active = invalid
      throw new PublishInputError('Post must contain text and be at most 500 UTF-8 bytes.')
    }
    if (!active) return await finish('published')
    const account = await findThreadsAccount(chain.userId, chain.accountId)
    if (!account || account.tokenExpiresAt.getTime() <= Date.now()) throw new PublishInputError('Connect or reconnect the Threads account for this chain.')
    await db.update(threadChains).set({ accountId: account.id }).where(scope)
    let previousPostId: string | undefined
    for (const item of items) {
      if (item.status === 'published' && item.publishedPostId) {
        previousPostId = item.publishedPostId
        continue
      }
      active = item
      if (Date.now() >= deadline) throw new PublishInputError('Publishing paused at the time limit. Resume to continue from this card.')
      const connection = await findThreadsAccount(chain.userId, account.id)
      if (!connection || connection.tokenExpiresAt.getTime() <= Date.now()) throw new PublishInputError('Connect or reconnect the Threads account for this chain.')
      const token = decryptToken(connection.encryptedAccessToken)
      const update = (fields: Partial<typeof threadItems.$inferInsert>) => db.update(threadItems)
        .set({ ...fields, updatedAt: new Date() }).where(eq(threadItems.id, item.id))
      await update({ status: 'publishing', errorMessage: null })
      let publishedId = item.publishedPostId
      if (!publishedId) {
        if (item.position > 0 && !previousPostId) throw new PublishInputError('The preceding post is missing its Threads ID.')
        let containerId = item.containerId
        if (!containerId) {
          containerId = await createTextContainer({ threadsUserId: account.threadsUserId, token, text: item.content,
            replyToId: previousPostId, topicTag: chain.topicTag, replyControl: item.position === 0 ? chain.replyControl : undefined })
          await update({ containerId })
        }
        try {
          await waitForContainerReady(containerId, token)
        } catch (error) {
          // Only a provider-confirmed terminal, unpublished container may be replaced.
          if (error instanceof ThreadsContainerError) await update({ containerId: null })
          throw error
        }
        if (!await findThreadsAccount(chain.userId, account.id)) throw new PublishInputError('The Threads account was disconnected.')
        publishedId = await publishContainer(account.threadsUserId, containerId, token)
        await update({ publishedPostId: publishedId })
      }
      const permalink = await getPostPermalink(publishedId, token)
      await update({ status: 'published', publishedPostId: publishedId, permalink, errorMessage: null })
      previousPostId = publishedId
    }
    return await finish('published')
  } catch (error) {
    const message = error instanceof PublishInputError || (error instanceof Error && error.message.startsWith('Threads'))
      ? error.message : 'Could not complete this card. Resume publishing to try again.'
    if (active) await db.update(threadItems).set({ status: 'failed', errorMessage: message, updatedAt: new Date() }).where(eq(threadItems.id, active.id))
    return await finish('partial_failure')
  }
}