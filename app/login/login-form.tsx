"use client"

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'

export function LoginForm({ configured }: { configured: boolean }) {
  const params = useSearchParams()
  const [error, setError] = useState(params.has('error') ? 'Google sign-in did not complete. Try again.' : '')
  const [pending, setPending] = useState(false)

  async function signIn() {
    if (!configured || pending) return
    setError('')
    setPending(true)
    try {
      const { createClient } = await import('@/lib/supabase/client')
      const client = createClient()
      if (!client) { setPending(false); return }
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      })
      if (!error) return
    } catch {
      // Show the same retry message if the redirect could not start.
    }
    setError('Could not start Google sign-in. Try again.')
    setPending(false)
  }

  return (
    <div className="grid gap-4">
      <Button type="button" onClick={signIn} disabled={!configured || pending}>{pending ? 'Redirecting…' : 'Continue with Google'}</Button>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {!configured ? 'Supabase Auth is not configured. See .env.example.' : error}
      </p>
    </div>
  )
}
