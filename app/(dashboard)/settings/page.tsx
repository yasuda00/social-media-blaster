import { Button } from '@/components/ui/button'
import { decryptToken } from '@/lib/crypto'
import { requireUser } from '@/lib/supabase/auth'
import { findThreadsAccount } from '@/lib/threads-accounts'
import { DAILY_PUBLISH_LIMIT, getPublishingLimit } from '@/lib/threads-api'
import { disconnectThreadsAction } from './actions'

const errors: Record<string, string> = {
  config: 'Threads OAuth is not configured.', state: 'The connection attempt expired or changed. Start again.',
  denied: 'Threads authorization was not completed.', exchange: 'Could not connect to Threads. Check the app configuration and try again.',
}

export default async function SettingsPage({ searchParams }: PageProps<'/settings'>) {
  const user = await requireUser()
  const params = await searchParams
  const account = await findThreadsAccount(user.id)
  const now = new Date().getTime()
  const days = account ? Math.max(0, Math.ceil((account.tokenExpiresAt.getTime() - now) / 86_400_000)) : 0
  const quota = account && days ? await (async () => getPublishingLimit(account.threadsUserId, decryptToken(account.encryptedAccessToken)))().catch(() => null) : null
  const limit = quota?.config?.quota_total ?? DAILY_PUBLISH_LIMIT
  const error = typeof params.error === 'string' && Object.hasOwn(errors, params.error) ? errors[params.error] : null
  return <div className="mx-auto max-w-3xl space-y-5">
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
        <Button nativeButton={false} aria-describedby="threads-connect-help" render={<a href="/api/oauth/threads/start" target="_blank" rel="noopener noreferrer" />}>{account ? 'Reconnect' : 'Connect Threads'}</Button>
        {account && <form action={disconnectThreadsAction}><input type="hidden" name="account" value={account.id} /><Button type="submit" variant="outline">Disconnect</Button></form>}
      </div>
      <div id="threads-connect-help" className="space-y-1 text-sm text-muted-foreground">
        <p>Threads authorization opens in a new tab so you can return here if it fails.</p>
        <p>If Threads says the tester invite hasn’t been accepted (error 1349245), close the error tab. Open <a className="underline underline-offset-4" href="https://www.threads.com/settings/account" target="_blank" rel="noopener noreferrer">Threads account settings</a>, go to <strong>Website permissions</strong>, and accept the invite with the same account you want to connect. Then return here and try again.</p>
      </div>
    </section>
    {account && <section className="space-y-2 rounded-2xl border bg-card p-5">
      <h2 className="font-semibold">Daily Publishing Quota</h2>
      {quota ? <><progress className="h-3 w-full accent-primary" aria-label="Daily Publishing Quota" max={limit} value={quota.quota_usage} /><p className="text-sm text-muted-foreground">{quota.quota_usage} / {limit} posts in the last 24 hours</p></> : <p className="text-sm text-muted-foreground">Live quota unavailable.</p>}
    </section>}
  </div>
}