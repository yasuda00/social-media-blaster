"use client"

import { AtSign, CalendarDays, MessageCircle, PenLine, Settings } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

const links = [
  ['/composer', 'Composer', PenLine], ['/queue', 'Queue', CalendarDays],
  ['/replies', 'Replies', MessageCircle], ['/settings', 'Settings', Settings],
] as const

export function DashboardNav({ email }: { email?: string }) {
  const path = usePathname()
  const [pending, setPending] = useState(false)

  async function signOut() {
    if (pending) return
    setPending(true)
    try {
      const { createClient } = await import('@/lib/supabase/client')
      const result = await createClient()?.auth.signOut({ scope: 'local' })
      if (result && !result.error) {
        window.location.replace('/login')
        return
      }
    } catch { /* A failed sign-out leaves the session in place. */ }
    toast.error('Could not sign out. Try again.')
    setPending(false)
  }

  return (
    <aside className="flex flex-wrap items-center gap-3 border-b bg-background px-4 py-4 md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:gap-6 md:border-r md:border-b-0 md:py-6">
      <Link href="/composer" className="flex items-center gap-2 px-2 text-sm font-semibold"><AtSign size={18} /> Threads Studio</Link>
      <nav aria-label="Workspace" className="order-last flex w-full flex-wrap gap-1 md:order-none md:flex-col">
        {links.map(([href, name, Icon]) => (
          <Link key={href} href={href} aria-current={path === href ? 'page' : undefined} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-muted-foreground hover:bg-muted aria-[current=page]:bg-muted aria-[current=page]:font-medium aria-[current=page]:text-foreground"><Icon size={16} aria-hidden />{name}</Link>
        ))}
      </nav>
      <div className="ml-auto min-w-0 md:mt-auto md:ml-0">
        {email && <p className="mb-2 hidden truncate px-2 text-xs text-muted-foreground md:block" title={email}>{email}</p>}
        <Button variant="outline" size="sm" className="md:w-full" disabled={pending} onClick={signOut}>{pending ? 'Signing out…' : 'Sign out'}</Button>
      </div>
    </aside>
  )
}
