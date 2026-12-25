import { Suspense, type ReactNode } from 'react'
import { requireUser } from '@/lib/supabase/auth'
import { DashboardNav } from './nav'

async function Dashboard({ children }: { children: ReactNode }) {
  const user = await requireUser()
  return (
    <div className="min-h-dvh bg-muted/40 md:grid md:grid-cols-[220px_minmax(0,1fr)]">
      <DashboardNav email={user.email} />
      <main className="min-w-0 px-4 py-8 sm:px-8 sm:py-12">{children}</main>
    </div>
  )
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">Loading workspace…</p>}><Dashboard>{children}</Dashboard></Suspense>
}
