import { Suspense, type ReactNode } from 'react'
import { ModeToggle } from '@/components/mode-toggle'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { requireUser } from '@/lib/supabase/auth'
import { DashboardNav, DashboardSection } from './nav'

async function WorkspaceNav() {
  const user = await requireUser()
  return <DashboardNav email={user.email} />
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <TooltipProvider>
        <Suspense fallback={<div aria-hidden="true" className="hidden w-(--sidebar-width) shrink-0 border-r border-sidebar-border bg-sidebar md:block" />}>
          <WorkspaceNav />
        </Suspense>
        <SidebarInset className="min-h-0 min-w-0 overflow-hidden">
          <header className="flex h-16 shrink-0 items-center gap-3 border-b px-4 transition-[height] group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 motion-reduce:transition-none sm:px-6">
            <SidebarTrigger />
            <Separator orientation="vertical" className="data-vertical:h-4 data-vertical:self-auto" />
            <DashboardSection />
            <div className="ml-auto"><ModeToggle /></div>
          </header>
          <ScrollArea className="min-h-0 flex-1">
            <div className="px-4 py-8 sm:px-8 sm:py-12">{children}</div>
          </ScrollArea>
        </SidebarInset>
      </TooltipProvider>
    </SidebarProvider>
  )
}
