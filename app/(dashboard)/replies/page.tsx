import Link from 'next/link'
import { Suspense } from 'react'
import { and, eq, ne } from 'drizzle-orm'
import { Button } from '@/components/ui/button'
import { threadItems } from '@/lib/db/schema'
import { requireUser } from '@/lib/supabase/auth'
import { listOwnedChains } from '@/lib/thread-queries'
import { getThreadReplies } from '@/lib/threads-api'
import { replyAction } from './actions'
import { getReplyAccount } from './data'

export const maxDuration = 300

function ReplyForm({ chain, target, after, includeNested }: { chain: string; target: string; after?: string; includeNested: boolean }) {
  return <form action={replyAction} className="mt-2 flex flex-wrap items-end gap-2">
    <input type="hidden" name="chain" value={chain} /><input type="hidden" name="target" value={target} />
    <input type="hidden" name="operation" value="reply" />{after && <input type="hidden" name="after" value={after} />}
    {includeNested && <input type="hidden" name="view" value="all" />}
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
  const includeNested = params.view === 'all'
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
    {selected && <Suspense key={JSON.stringify([selected.chain.id, includeNested, after])} fallback={<p role="status" className="text-sm text-muted-foreground">Loading replies…</p>}>
      <Conversation userId={user.id} chainId={selected.chain.id} accountId={selected.chain.accountId} mediaId={selected.root?.publishedPostId ?? null} after={after} includeNested={includeNested} />
    </Suspense>}
  </div>
}

async function Conversation({ userId, chainId, accountId, mediaId, after, includeNested }: {
  userId: string; chainId: string; accountId: string | null; mediaId: string | null; after?: string; includeNested: boolean
}) {
  const context = await getReplyAccount(userId, accountId, mediaId).catch(() => null)
  if (!context) return <p className="text-sm">Reconnect the original Threads account to load replies.</p>
  const page = await getThreadReplies(context.mediaId, context.token, after, includeNested).catch(() => null)
  const directPath = `/replies?chain=${chainId}`
  const allPath = `${directPath}&view=all`
  const viewPath = includeNested ? allPath : directPath
  return <section className="space-y-4" aria-label="Conversation">
      <div className="rounded-2xl border bg-card p-4"><h2 className="font-semibold">Reply to the thread</h2><ReplyForm chain={chainId} target={context.mediaId} includeNested={includeNested} /></div>
      <nav aria-label="Reply views" className="flex gap-4 text-sm">
        <Link className="underline aria-[current=page]:font-semibold" href={directPath} aria-current={!includeNested ? 'page' : undefined}>Direct replies</Link>
        <Link className="underline aria-[current=page]:font-semibold" href={allPath} aria-current={includeNested ? 'page' : undefined}>All replies</Link>
      </nav>
      <p className="text-sm text-muted-foreground">{includeNested ? 'Use Direct replies to hide or unhide a reply and its nested replies.' : 'Hiding a direct reply also hides its nested replies.'}</p>
      {!page ? <p className="text-sm">Replies unavailable. Reload to try again.</p> : !page.replies.length && <p className="text-sm text-muted-foreground">No replies on this page.</p>}
      {page?.replies.map((reply) => <article key={reply.id} className="space-y-2 rounded-2xl border bg-card p-4">
        <h2 className="text-sm font-semibold">{reply.username ? `@${reply.username}` : 'Threads user'}</h2>
        <time className="text-xs text-muted-foreground" dateTime={reply.timestamp}>{reply.timestamp.replace('T', ' ')}</time>
        {reply.hide_status === 'HIDDEN' && <p className="text-xs text-muted-foreground">Hidden</p>}
        <p className="whitespace-pre-wrap break-words">{reply.text}</p>
        {!includeNested && <form action={replyAction}>
          <input type="hidden" name="chain" value={chainId} /><input type="hidden" name="target" value={reply.id} />
          {after && <input type="hidden" name="after" value={after} />}
          <input type="hidden" name="operation" value={reply.hide_status === 'HIDDEN' ? 'unhide' : 'hide'} />
          <Button size="sm" variant="outline" type="submit">{reply.hide_status === 'HIDDEN' ? 'Unhide' : 'Hide'}</Button>
        </form>}
        <details className="text-sm"><summary className="cursor-pointer">Reply directly</summary><ReplyForm chain={chainId} target={reply.id} after={after} includeNested={includeNested} /></details>
      </article>)}
      {after && <Link className="mr-4 text-sm underline" href={viewPath}>Newest replies</Link>}
      {page?.next && <Link className="text-sm underline" href={`${viewPath}&after=${encodeURIComponent(page.next)}`}>Older replies</Link>}
    </section>
}
