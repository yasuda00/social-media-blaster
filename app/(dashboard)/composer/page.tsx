import { notFound } from 'next/navigation'
import { z } from 'zod'
import { requireUser } from '@/lib/supabase/auth'
import { getOwnedChain } from '@/lib/thread-queries'
import { findThreadsAccount } from '@/lib/threads-accounts'
import { Composer } from './composer'
import { draftSnapshot, loadDraft } from './drafts'
import { Progress } from './progress'

export default async function ComposerPage({ searchParams }: PageProps<'/composer'>) {
  const user = await requireUser()
  const { chain } = await searchParams
  const id = z.uuid().safeParse(chain)
  if (chain !== undefined && !id.success) notFound()
  const selected = id.success ? await getOwnedChain(user.id, id.data) : null
  if (id.success && !selected) notFound()
  if (selected && selected.chain.status !== 'draft') return <Progress key={selected.chain.id} id={selected.chain.id}
    initial={{ status: selected.chain.status, items: selected.items.map(({ position, status, errorMessage, permalink }) => ({ position, status, errorMessage, permalink })) }}
    posts={selected.items.map(({ content }) => content)} />
  const accountLookup = findThreadsAccount(user.id, selected?.chain.accountId).catch(() => null)
  const initial = selected ? draftSnapshot(selected.chain, selected.items) : await loadDraft(user.id).catch(() => null)
  if (!initial) return <div className="mx-auto max-w-3xl"><h1 className="text-2xl font-semibold">Composer</h1><p className="mt-3 text-muted-foreground">Could not load the draft. Refresh to try again. Your local recovery copy is unchanged.</p></div>
  const account = await accountLookup
  return <Composer key={id.data ?? user.id} owner={user.id} initial={initial} explicit={id.success} connected={Boolean(account && account.tokenExpiresAt.getTime() > new Date().getTime())} />
}