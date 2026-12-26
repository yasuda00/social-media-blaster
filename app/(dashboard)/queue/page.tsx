import { and, eq, inArray } from 'drizzle-orm'
import Link from 'next/link'
import { Suspense } from 'react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { threadChains, threadItems } from '@/lib/db/schema'
import { STALE_PUBLISH_MS } from '@/lib/publishing-state'
import { requireUser } from '@/lib/supabase/auth'
import { listOwnedChains } from '@/lib/thread-queries'
import { changeQueueAction } from './actions'
import { Insights, QueuePublish } from './controls'
import { QueueRealtime } from './realtime'

const tabs = { scheduled: 'Scheduled', partial_failure: 'Needs Retry', published: 'Published' } as const

type Filter = keyof typeof tabs

function QueueFilters({ filter }: { filter?: Filter }) {
  return <nav aria-label="Queue filters" className="flex flex-wrap gap-2">{Object.entries(tabs).map(([status, label]) =>
    <Link key={status} href={`/queue?tab=${status}`} aria-current={filter === status ? 'page' : undefined}
      className={`rounded-lg border px-3 py-1.5 text-sm ${filter === status ? 'bg-primary text-primary-foreground' : 'bg-card'}`}>{label}</Link>)}</nav>
}

export default function QueuePage({ searchParams }: PageProps<'/queue'>) {
  return <ScrollArea className="h-full"><div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-8 sm:py-12">
    <h1 className="text-3xl font-semibold tracking-tight">Queue</h1>
    <Suspense fallback={<><QueueFilters /><p role="status" className="text-sm text-muted-foreground">Loading queue…</p></>}>
      <QueueContent searchParams={searchParams} />
    </Suspense>
  </div></ScrollArea>
}

async function findFailures(ids: string[]) {
  const { db } = await import('@/lib/db')
  const items = await db.select({ id: threadItems.id, chainId: threadItems.chainId, position: threadItems.position, errorMessage: threadItems.errorMessage })
    .from(threadItems).where(and(inArray(threadItems.chainId, ids), eq(threadItems.status, 'failed'))).orderBy(threadItems.position)
  return Map.groupBy(items, (item) => item.chainId)
}

type Failures = Promise<Awaited<ReturnType<typeof findFailures>> | null>

async function FailureDetails({ id, failures }: { id: string; failures: Failures }) {
  const grouped = await failures
  return grouped?.get(id)?.map((item) => <p key={item.id} className="text-sm text-destructive">Post {item.position + 1}: {item.errorMessage ?? 'Publishing failed.'}</p>)
}

async function FailureStatus({ failures }: { failures: Failures }) {
  return await failures ? null : <p role="status" className="text-sm text-muted-foreground">Could not load failure details. Refresh to try again.</p>
}

async function QueueContent({ searchParams }: Pick<PageProps<'/queue'>, 'searchParams'>) {
  const user = await requireUser()
  const { tab } = await searchParams
  const filter = typeof tab === 'string' && Object.hasOwn(tabs, tab) ? tab as Filter : 'scheduled'
  const includesPublishing = filter === 'scheduled' || filter === 'partial_failure'
  const candidates = await listOwnedChains(user.id, inArray(threadChains.status,
    includesPublishing ? [filter, 'publishing'] : [filter]))
  // A publishing chain can cross the retry threshold while the query runs.
  const cutoff = new Date().getTime() - STALE_PUBLISH_MS
  const rows = candidates.filter(({ chain }) => chain.status !== 'publishing' ||
    (chain.updatedAt.getTime() <= cutoff ? filter === 'partial_failure' : filter === 'scheduled'))
  const failedIds = rows.filter(({ chain }) => chain.status === 'partial_failure').map(({ chain }) => chain.id)
  const failures = failedIds.length ? findFailures(failedIds).catch(() => {
    console.error('[queue] Failed to load publishing failure details')
    return null
  }) : null
  return <>
    <QueueRealtime userId={user.id} />
    <QueueFilters filter={filter} />
    {failures && <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading failure details…</p>}>
      <FailureStatus failures={failures} />
    </Suspense>}
    {!rows.length && <p className="text-sm text-muted-foreground">Nothing in {tabs[filter]}.</p>}
    {rows.map(({ chain, root }) => {
      const running = chain.status === 'publishing' && filter === 'scheduled'
      return <article key={chain.id} className="space-y-3 rounded-2xl border bg-card p-4">
        <p className="line-clamp-2 break-words font-medium">{root?.content || 'Untitled chain'}</p>
        {chain.status === 'scheduled' && chain.scheduledFor && <time dateTime={chain.scheduledFor.toISOString()} className="text-sm text-muted-foreground">{chain.scheduledFor.toISOString().replace('T', ' ').slice(0, 16)} UTC</time>}
        {chain.status === 'partial_failure' && failures && <Suspense fallback={null}>
          <FailureDetails id={chain.id} failures={failures} />
        </Suspense>}
        {chain.status === 'publishing' && !running && <p className="text-sm text-muted-foreground">Publishing was interrupted. Resume to recover from the last checkpoint.</p>}
        <div className="flex flex-wrap items-center gap-2">
          {chain.status === 'draft' || running ? <Link className="text-sm underline" href={`/composer?chain=${chain.id}`}>{running ? 'View progress' : 'Edit in Composer'}</Link> : null}
          {chain.status === 'scheduled' && <QueuePublish id={chain.id} label="Publish Now" />}
          {filter === 'partial_failure' && <QueuePublish id={chain.id} label="Resume Publishing" />}
          {(chain.status === 'draft' || chain.status === 'scheduled') && <form action={changeQueueAction}>
            <input type="hidden" name="id" value={chain.id} /><input type="hidden" name="operation" value={chain.status === 'draft' ? 'delete' : 'cancel'} />
            <Button size="sm" type="submit" variant="outline">{chain.status === 'draft' ? 'Delete' : 'Cancel to Draft'}</Button>
          </form>}
          {chain.status === 'published' && root?.permalink && <a className="text-sm underline" href={root.permalink} target="_blank" rel="noreferrer">View on Threads ↗</a>}
        </div>
        {chain.status === 'published' && <Insights id={chain.id} />}
      </article>
    })}
  </>
}