import Link from 'next/link'
import { Suspense } from 'react'
import { and, eq, ne } from 'drizzle-orm'
import { Button } from '@/components/ui/button'
import { threadItems } from '@/lib/db/schema'
import { requireUser } from '@/lib/supabase/auth'
import { listOwnedChains } from '@/lib/thread-queries'
import { canModerateReply, getThreadReplies } from '@/lib/threads-api'
import { replyAction } from './actions'
import { getReplyAccount } from './data'

export const maxDuration = 300

function ReplyForm({ chain, target, after }: { chain: string; target: string; after?: string }) {
  return <form action={replyAction} className="mt-2 flex flex-wrap items-end gap-2">
    <input type="hidden" name="chain" value={chain} /><input type="hidden" name="target" value={target} />
    <input type="hidden" name="operation" value="reply" />{after && <input type="hidden" name="after" value={after} />}
    <label className="grid flex-1 gap-1 text-sm">Reply text (500 UTF-8 bytes max)
      <textarea name="text" required maxLength={500} className="rounded-lg border bg-background p-2" rows={2} />
    </label>
    <Button size="sm" type="submit">Send reply</Button>
  </form>
}

const errors: Record<string, string> = {
  invalid: 'That reply is no longer available on this thread.', length: 'A reply must contain text and be at most 500 UTF-8 bytes.',
  account: 'Reconnect the original Threads account.', provider: 'Threads did not confirm the change. Refresh and check the conversation before trying again.',
}

export default async function RepliesPage({ searchParams }: PageProps<'/replies'>) {
  const user = await requireUser()
  const [params, roots] = await Promise.all([
    searchParams,
    listOwnedChains(user.id, and(eq(threadItems.status, 'published'), ne(threadItems.publishedPostId, ''))),
  ])
  const selected = roots.find(({ chain }) => chain.id === params.chain)
  const after = typeof params.after === 'string' && params.after.length <= 2048 ? params.after : undefined
  const error = typeof params.error === 'string' && Object.hasOwn(errors, params.error) ? errors[params.error] : null
  return <div className="mx-auto max-w-3xl space-y-5">
    <h1 className="text-3xl font-semibold tracking-tight">Replies</h1>
    {!roots.length && <p className="text-sm text-muted-foreground">Published threads will appear here.</p>}
    {!!roots.length && <nav aria-label="Published threads" className="grid gap-2">
      {roots.map(({ chain, root }) => <Link key={chain.id} href={`/replies?chain=${chain.id}`} aria-current={selected?.chain.id === chain.id ? 'page' : undefined}
        className="truncate rounded-lg border bg-card px-3 py-2 text-sm aria-[current=page]:border-primary">{root?.content || 'Thread'}</Link>)}
    </nav>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {params.updated === '1' && <p role="status" className="text-sm">Threads confirmed the change.</p>}
    {selected && <Suspense key={JSON.stringify([selected.chain.id, after])} fallback={<p role="status" className="text-sm text-muted-foreground">Loading replies…</p>}>
      <Conversation userId={user.id} chainId={selected.chain.id} accountId={selected.chain.accountId} mediaId={selected.root?.publishedPostId ?? null} after={after} />
    </Suspense>}
  </div>
}

async function Conversation({ userId, chainId, accountId, mediaId, after }: {
  userId: string; chainId: string; accountId: string | null; mediaId: string | null; after?: string
}) {
  const context = await getReplyAccount(userId, accountId, mediaId).catch(() => null)
  if (!context) return <p className="text-sm">Reconnect the original Threads account to load replies.</p>
  const page = await getThreadReplies(context.mediaId, context.token, after).catch(() => null)
  if (!page) return <p className="text-sm">Replies unavailable. Reload to try again.</p>
  return <section className="space-y-4" aria-label="Conversation">
      <div className="rounded-2xl border bg-card p-4"><h2 className="font-semibold">Reply to the thread</h2><ReplyForm chain={chainId} target={context.mediaId} /></div>
      {!page.replies.length && <p className="text-sm text-muted-foreground">No replies on this page.</p>}
      {page.replies.map((reply) => <article key={reply.id} className="space-y-2 rounded-2xl border bg-card p-4">
        <h2 className="text-sm font-semibold">@{reply.username}</h2>
        <time className="text-xs text-muted-foreground" dateTime={reply.timestamp}>{reply.timestamp.replace('T', ' ')}</time>
        {reply.hide_status === 'HIDDEN' && <p className="text-xs text-muted-foreground">Hidden</p>}
        <p className="whitespace-pre-wrap break-words">{reply.text}</p>
        {canModerateReply(reply, context.mediaId, context.username) && <form action={replyAction}>
          <input type="hidden" name="chain" value={chainId} /><input type="hidden" name="target" value={reply.id} />
          {after && <input type="hidden" name="after" value={after} />}
          <Button size="sm" variant="outline" type="submit" name="operation" value={reply.hide_status === 'HIDDEN' ? 'unhide' : 'hide'}>{reply.hide_status === 'HIDDEN' ? 'Unhide' : 'Hide'}</Button>
        </form>}
        <details className="text-sm"><summary className="cursor-pointer">Reply directly</summary><ReplyForm chain={chainId} target={reply.id} after={after} /></details>
      </article>)}
      {after && <Link className="mr-4 text-sm underline" href={`/replies?chain=${chainId}`}>Newest replies</Link>}
      {page.next && <Link className="text-sm underline" href={`/replies?chain=${chainId}&after=${encodeURIComponent(page.next)}`}>Older replies</Link>}
    </section>
}
