"use client"

import { AtSign, CalendarDays, ChevronsUpDown, CircleUser, LogOut, MessageCircle, PenLine, Settings } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarRail, useSidebar,
} from '@/components/ui/sidebar'

const links = [
  ['/composer', 'Composer', PenLine], ['/queue', 'Queue', CalendarDays],
  ['/replies', 'Replies', MessageCircle], ['/settings', 'Settings', Settings],
] as const

export function DashboardSection() {
  const path = usePathname()
  return <span className="text-sm font-medium">{links.find(([href]) => href === path)?.[1] ?? 'Threads Studio'}</span>
}

export function DashboardNav({ email }: { email?: string }) {
  const path = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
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
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Threads Studio" aria-label="Threads Studio" render={<Link href="/composer" onNavigate={() => setOpenMobile(false)} />}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"><AtSign aria-hidden /></span>
              <span className="font-semibold group-data-[collapsible=icon]:hidden">Threads Studio</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Workspace">
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarMenu className="gap-1">
              {links.map(([href, name, Icon]) => (
                <SidebarMenuItem key={href}>
                  <SidebarMenuButton
                    tooltip={name}
                    aria-label={name}
                    isActive={path === href}
                    render={<Link href={href} aria-current={path === href ? 'page' : undefined} onNavigate={() => setOpenMobile(false)} />}
                  >
                    <Icon aria-hidden />
                    <span className="group-data-[collapsible=icon]:hidden">{name}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Account menu"
                render={<SidebarMenuButton size="lg" className="aria-expanded:bg-sidebar-accent" />}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent"><CircleUser aria-hidden /></span>
                <span className="min-w-0 flex-1 truncate group-data-[collapsible=icon]:hidden">{pending ? 'Signing out…' : email ?? 'Account'}</span>
                <ChevronsUpDown className="text-muted-foreground group-data-[collapsible=icon]:hidden" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent side={isMobile ? 'top' : 'right'} align="end" className="w-60 max-w-(--available-width)">
                {email && <>
                  <DropdownMenuGroup><DropdownMenuLabel className="wrap-anywhere">{email}</DropdownMenuLabel></DropdownMenuGroup>
                  <DropdownMenuSeparator />
                </>}
                <DropdownMenuItem disabled={pending} onClick={signOut}><LogOut aria-hidden />{pending ? 'Signing out…' : 'Sign out'}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      {!isMobile && <SidebarRail />}
    </Sidebar>
  )
}
