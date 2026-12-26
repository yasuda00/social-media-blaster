import { notFound } from 'next/navigation'
import { z } from 'zod'
import { requireUser } from '@/lib/supabase/auth'
import { getOwnedChain } from '@/lib/thread-queries'
import { findThreadsAccount } from '@/lib/threads-accounts'
import { Composer } from './composer'
import { draftSnapshot, loadDraft } from './drafts'
import { Progress } from './progress'
import { DraftList } from './draft-list'
import { listDraftsAction } from './actions'

export default async function ComposerPage({ searchParams }: PageProps<'/composer'>) {
  const user = await requireUser()
  const { chain, new: fresh } = await searchParams
  const id = z.uuid().safeParse(chain)
  const newId = z.uuid().safeParse(fresh)
  if ((chain !== undefined && !id.success) || (fresh !== undefined && !newId.success) || (id.success && newId.success)) notFound()
  const selected = id.success ? await getOwnedChain(user.id, id.data) : newId.success ? await getOwnedChain(user.id, newId.data) : null
  if (id.success && !selected) notFound()
  if (selected && selected.chain.status !== 'draft') return <Progress key={selected.chain.id} id={selected.chain.id}
    initial={{ status: selected.chain.status, items: selected.items.map(({ position, status, errorMessage, permalink }) => ({ position, status, errorMessage, permalink })) }}
    posts={selected.items.map(({ content }) => content)} />
  const accountLookup = findThreadsAccount(user.id, selected?.chain.accountId).catch(() => null)
  const blank = newId.success ? draftSnapshot(undefined, []) : null
  const initial = selected ? draftSnapshot(selected.chain, selected.items) : blank && newId.success ? { ...blank, draft: { ...blank.draft, id: newId.data } } : await loadDraft(user.id).catch(() => null)
  if (!initial) return <div className="mx-auto max-w-3xl"><h1 className="text-2xl font-semibold">Composer</h1><p className="mt-3 text-muted-foreground">Could not load the draft. Refresh to try again. Your local recovery copy is unchanged.</p></div>
  const [account, drafts] = await Promise.all([accountLookup, listDraftsAction().catch(() => [])])
  return <div className="mx-auto max-w-7xl lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
    <DraftList userId={user.id} selected={initial.draft.id} initial={drafts} />
    <Composer key={initial.draft.id} owner={user.id} initial={initial} explicit={id.success || newId.success} connected={Boolean(account && account.tokenExpiresAt.getTime() > new Date().getTime())} />
  </div>
}