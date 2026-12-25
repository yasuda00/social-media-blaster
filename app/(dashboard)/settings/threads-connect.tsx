'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'

export function ThreadsConnect({ reconnect }: { reconnect: boolean }) {
  const [accepted, setAccepted] = useState(false)
  const inviteSteps = <>
    <Button nativeButton={false} variant={reconnect ? 'outline' : 'default'} render={<a href="https://www.threads.com/settings/account" target="_blank" rel="noopener noreferrer" />}>
      Accept tester invite<span className="sr-only"> (opens in a new tab)</span>
    </Button>
    <p className="text-sm text-muted-foreground">
      In Threads, open <strong>Website permissions</strong> under <strong>Account</strong> settings and accept the invite with the same Threads profile you want to connect. If you don’t see an invite, ask the app admin to invite that profile before continuing.
    </p>
  </>

  return <div className="space-y-3">
    {reconnect ? (
      <Button nativeButton={false} aria-describedby="threads-connect-help" render={<a href="/api/oauth/threads/start" target="_blank" rel="noopener noreferrer" />}>Reconnect</Button>
    ) : <>
      {inviteSteps}
      <form action="/api/oauth/threads/start" target="_blank" rel="noopener noreferrer" className="space-y-3">
        <label className="flex items-start gap-2 text-sm">
          <Checkbox className="mt-0.5" checked={accepted} onCheckedChange={setAccepted} />
          I’ve accepted the invite and am signed in to that Threads profile.
        </label>
        <Button type="submit" variant="outline" disabled={!accepted} aria-describedby="threads-connect-help">Connect Threads</Button>
      </form>
    </>}
    <p id="threads-connect-help" className="text-sm text-muted-foreground">
      Authorization opens in a new tab. If Threads shows error 1349245, close that tab, check the invite and active profile, then try again here.
    </p>
    {reconnect && <details className="space-y-3 text-sm">
      <summary className="cursor-pointer">Trouble with your tester invite?</summary>
      {inviteSteps}
    </details>}
  </div>
}
