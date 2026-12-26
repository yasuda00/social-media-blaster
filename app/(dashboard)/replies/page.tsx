import Link from 'next/link'
import { Suspense } from 'react'
import { and, eq, ne } from 'drizzle-orm'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { threadItems } from '@/lib/db/schema'
import { requireUser } from '@/lib/supabase/auth'
import { listOwnedChains } from '@/lib/thread-queries'
import { getThreadReplies } from '@/lib/threads-api'
import { replyAction } from './actions'
import { getReplyAccount } from './data'
import { ThreadList } from './thread-list'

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
  return <div className="mx-auto flex h-full max-w-7xl flex-col px-4 sm:px-8 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-8">
    <ThreadList threads={roots.map(({ chain, root }) => ({ id: chain.id, content: root?.content || '' }))} selected={selected?.chain.id} />
    <ScrollArea className="min-h-0 min-w-0 flex-1 lg:h-full"><div className="space-y-5 py-8 sm:py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Replies</h1>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {params.updated === '1' && <p role="status" className="text-sm">Threads confirmed the change.</p>}
      {selected ? <Suspense key={JSON.stringify([selected.chain.id, after])} fallback={<p role="status" className="text-sm text-muted-foreground">Loading replies…</p>}>
        <Conversation userId={user.id} chainId={selected.chain.id} accountId={selected.chain.accountId} mediaId={selected.root?.publishedPostId ?? null} after={after} />
      </Suspense> : !!roots.length && <p className="text-sm text-muted-foreground">Select a thread to view its replies.</p>}
    </div></ScrollArea>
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
        <details className="text-sm"><summary className="cursor-pointer">Reply directly</summary><ReplyForm chain={chainId} target={reply.id} after={after} /></details>
      </article>)}
      {after && <Link className="mr-4 text-sm underline" href={`/replies?chain=${chainId}`}>Newest replies</Link>}
      {page.next && <Link className="text-sm underline" href={`/replies?chain=${chainId}&after=${encodeURIComponent(page.next)}`}>Older replies</Link>}
    </section>
}
