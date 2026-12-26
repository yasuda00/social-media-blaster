import { Suspense } from 'react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { decryptToken } from '@/lib/crypto'
import { requireUser } from '@/lib/supabase/auth'
import { findThreadsAccount } from '@/lib/threads-accounts'
import { DAILY_PUBLISH_LIMIT, getPublishingLimit } from '@/lib/threads-api'
import { disconnectThreadsAction } from './actions'

const errors: Record<string, string> = {
  config: 'Threads OAuth is not configured.', state: 'The connection attempt expired or changed. Start again.',
  denied: 'Threads authorization was not completed.', exchange: 'Could not connect to Threads. Check the app configuration and try again.',
}

async function PublishingQuota({ account, active }: {
  account: NonNullable<Awaited<ReturnType<typeof findThreadsAccount>>>
  active: boolean
}) {
  const quota = active ? await (async () => getPublishingLimit(account.threadsUserId, decryptToken(account.encryptedAccessToken)))().catch(() => null) : null
  if (!quota) return <p className="text-sm text-muted-foreground">Live quota unavailable.</p>
  const limit = quota.config?.quota_total ?? DAILY_PUBLISH_LIMIT
  return <><progress className="h-3 w-full accent-primary" aria-label="Daily Publishing Quota" max={limit} value={quota.quota_usage} /><p className="text-sm text-muted-foreground">{quota.quota_usage} / {limit} posts in the last 24 hours</p></>
}

export default async function SettingsPage({ searchParams }: PageProps<'/settings'>) {
  const user = await requireUser()
  const [params, account] = await Promise.all([searchParams, findThreadsAccount(user.id)])
  const now = new Date().getTime()
  const days = account ? Math.max(0, Math.ceil((account.tokenExpiresAt.getTime() - now) / 86_400_000)) : 0
  const error = typeof params.error === 'string' && Object.hasOwn(errors, params.error) ? errors[params.error] : null
  return <ScrollArea className="h-full"><div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-8 sm:py-12">
    <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {params.connected === '1' && account && <p role="status" className="text-sm">Threads connected.</p>}
    <section className="space-y-4 rounded-2xl border bg-card p-5">
      <h2 className="font-semibold">Threads account</h2>
      {account ? <div className="flex items-center gap-3">
        {account.avatarUrl?.startsWith('https://') && (
          // eslint-disable-next-line @next/next/no-img-element -- Meta avatar CDN hosts vary.
          <img src={account.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-10 rounded-full object-cover" />
        )}
        <div><p>@{account.username}</p><p className="text-sm text-muted-foreground">{days ? `Token expires in ${days} ${days === 1 ? 'day' : 'days'}` : 'Token expired — reconnect to publish.'}</p></div>
      </div> : <p className="text-sm text-muted-foreground">No Threads account connected.</p>}
      <div className="flex flex-wrap gap-2">
        <Button nativeButton={false} render={<a href="/api/oauth/threads/start" target="_blank" rel="noopener noreferrer" />}>{account ? 'Reconnect' : 'Connect Threads'}</Button>
        {account && <form action={disconnectThreadsAction}><input type="hidden" name="account" value={account.id} /><Button type="submit" variant="outline">Disconnect</Button></form>}
      </div>
    </section>
    {account && <section className="space-y-2 rounded-2xl border bg-card p-5">
      <h2 className="font-semibold">Daily Publishing Quota</h2>
      <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading live quota…</p>}>
        <PublishingQuota account={account} active={days > 0} />
      </Suspense>
    </section>}
  </div></ScrollArea>
}
