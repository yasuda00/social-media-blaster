import { Suspense, type ReactNode } from 'react'
import { requireUser } from '@/lib/supabase/auth'
import { DashboardNav } from './nav'

async function WorkspaceNav() {
  const user = await requireUser()
  return <DashboardNav email={user.email} />
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-muted/40 md:grid md:grid-cols-[220px_minmax(0,1fr)]">
      <Suspense fallback={<div aria-hidden="true" className="h-36 border-b bg-background min-[400px]:h-28 md:hidden" />}>
        <WorkspaceNav />
      </Suspense>
      <main className="min-w-0 px-4 py-8 sm:px-8 sm:py-12 md:col-start-2 md:row-start-1">{children}</main>
    </div>
  )
}
