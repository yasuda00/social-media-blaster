"use client"

import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createClient } from '@/lib/supabase/client'

export function LoginForm({ configured }: { configured: boolean }) {
  const params = useSearchParams()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const client = createClient()
    if (!client || pending) return
    setError('')
    setPending(true)
    const form = new FormData(event.currentTarget)
    try {
      const { error } = await client.auth.signInWithPassword({ email: String(form.get('email')).trim(), password: String(form.get('password')) })
      if (!error) {
        window.location.replace('/composer')
        return
      }
      setError('Could not sign in with those credentials.')
    } catch {
      setError('Unable to reach Supabase. Try again shortly.')
    }
    setPending(false)
  }

  return (
    <form method="post" onSubmit={signIn} className="grid gap-4">
      <label className="grid gap-1.5 text-sm font-medium">Email<Input name="email" type="email" autoComplete="username" required /></label>
      <label className="grid gap-1.5 text-sm font-medium">Password<Input name="password" type="password" autoComplete="current-password" required /></label>
      <Button type="submit" disabled={!configured || pending}>{pending ? 'Signing in…' : 'Sign in'}</Button>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {!configured ? 'Supabase Auth is not configured. See .env.example.' : error || (params.has('error') ? 'The sign-in link could not be verified. Sign in below.' : '')}
      </p>
    </form>
  )
}
