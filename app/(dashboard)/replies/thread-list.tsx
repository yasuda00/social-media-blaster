"use client"

import { useState } from 'react'
import Link from 'next/link'
import { Menu } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { ScrollArea } from '@/components/ui/scroll-area'

export function ThreadList({ threads, selected }: { threads: { id: string; content: string }[]; selected?: string }) {
  const [open, setOpen] = useState(false)
  const content = <div className="space-y-4">
    <h2 className="text-sm font-semibold">Published threads</h2>
    {!threads.length && <p className="text-sm text-muted-foreground">Published threads will appear here.</p>}
    <nav aria-label="Published threads" className="grid gap-2">
      {threads.map((thread) => <Link key={thread.id} href={`/replies?chain=${thread.id}`} onNavigate={() => setOpen(false)} aria-current={selected === thread.id ? 'page' : undefined}
        className="truncate rounded-lg border bg-card px-3 py-2 text-sm aria-[current=page]:border-primary">{thread.content || 'Thread'}</Link>)}
    </nav>
  </div>

  return <>
    <aside className="hidden min-h-0 min-w-0 border-r pr-5 lg:block"><ScrollArea className="h-full"><div className="py-12">{content}</div></ScrollArea></aside>
    <div className="shrink-0 pt-8 lg:hidden"><Sheet open={open} onOpenChange={setOpen}><SheetTrigger render={<Button variant="outline" />}><Menu /> Threads</SheetTrigger><SheetContent side="left"><SheetHeader><SheetTitle>Published threads</SheetTitle></SheetHeader><ScrollArea className="min-h-0 flex-1"><div className="px-4 pb-4">{content}</div></ScrollArea></SheetContent></Sheet></div>
  </>
}
