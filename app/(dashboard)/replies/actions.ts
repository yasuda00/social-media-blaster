"use server"

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { validPost } from '@/lib/publisher'
import { requireUser } from '@/lib/supabase/auth'
import { canModerateReply, createTextContainer, getThreadReplies, manageReplyVisibility, publishContainer, ThreadsRequestError, waitForContainerReady } from '@/lib/threads-api'
import { getReplyContext } from './data'

export async function replyAction(form: FormData) {
  const user = await requireUser()
  const chain = z.uuid().safeParse(form.get('chain'))
  if (!chain.success) return
  const target = z.string().regex(/^\d+$/).safeParse(form.get('target'))
  const cursor = z.string().max(2048).safeParse(form.get('after'))
  const operation = form.get('operation')
  const text = form.get('text')
  const path = `/replies?chain=${chain.data}`
  const fail = (error: string) => redirect(`${path}&error=${error}`)
  if (!target.success || !['hide', 'unhide', 'reply'].includes(String(operation))) return fail('invalid')
  if (operation === 'reply' && (typeof text !== 'string' || !validPost(text))) return fail('length')

  let result = 'ok'
  try {
    const context = await getReplyContext(user.id, chain.data)
    if (!context) result = 'account'
    else {
      const { mediaId, token, threadsUserId } = context
      const rootReply = target.data === mediaId && operation === 'reply'
      const page = rootReply ? null : await getThreadReplies(mediaId, token, cursor.data)
      const reply = page?.replies.find(({ id }) => id === target.data)
      if (!rootReply && (!reply || (operation !== 'reply' && !canModerateReply(reply, mediaId, context.username)))) result = 'invalid'
      else if (operation === 'reply' && typeof text === 'string') {
        const container = await createTextContainer({ threadsUserId, token, text, replyToId: target.data })
        await waitForContainerReady(container, token)
        await publishContainer(threadsUserId, container, token)
      } else await manageReplyVisibility(target.data, operation === 'hide', token)
    }
  } catch (error) {
    if (operation === 'hide' || operation === 'unhide') {
      console.warn('[threads-reply-moderation]', operation, error instanceof ThreadsRequestError ? error.message : 'Reply action failed before confirmation.')
    }
    result = 'provider'
  }
  if (result !== 'ok') return fail(result)
  revalidatePath('/replies')
  redirect(`${path}${operation === 'reply' || !cursor.data ? '' : `&after=${encodeURIComponent(cursor.data)}`}&updated=1`)
}
