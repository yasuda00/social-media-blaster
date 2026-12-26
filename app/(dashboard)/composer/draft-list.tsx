"use client"

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FileText, Menu, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { ScrollArea } from '@/components/ui/scroll-area'
import { createClient } from '@/lib/supabase/client'
import { deleteDraftAction, listDraftsAction } from './actions'

type DraftRow = Awaited<ReturnType<typeof listDraftsAction>>[number]

export function DraftList({ userId, selected, initial }: { userId: string; selected: string; initial: DraftRow[] }) {
  const [drafts, setDrafts] = useState(initial)
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const router = useRouter()

  useEffect(() => {
    let active = true
    let busy = false
    let queued = false
    async function refresh() {
      if (!active || document.visibilityState !== 'visible') return
      if (busy) { queued = true; return }
      busy = true
      try {
        const rows = await listDraftsAction()
        if (active) { setDrafts(rows); setError(false) }
      } catch { if (active) setError(true) }
      finally {
        busy = false
        if (queued) { queued = false; void refresh() }
      }
    }
    const client = createClient()
    const channel = client?.channel(`draft-list:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'thread_chains', filter: `user_id=eq.${userId}` }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'thread_chains', filter: `user_id=eq.${userId}` }, refresh)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'thread_chains' }, refresh)
      .subscribe((status) => { if (status === 'SUBSCRIBED') void refresh() })
    const timer = setInterval(refresh, 30000)
    const onVisible = () => { void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      if (client && channel) void client.removeChannel(channel)
    }
  }, [userId])

  function newDraft() {
    setOpen(false)
    router.push(`/composer?new=${crypto.randomUUID()}`)
  }

  async function remove(id: string) {
    if (deleting) return
    try {
      if (localStorage.getItem(`threads-studio:draft:v1:${userId}:${id}`)) {
        toast.error('This draft has unsaved edits on this device. Save or recover them before deleting.')
        return
      }
      setDeleting(id)
      if (!await deleteDraftAction(id)) throw new Error()
      setDrafts((rows) => rows.filter((row) => row.id !== id))
      if (selected === id) newDraft()
    } catch { toast.error('Could not delete the draft. Try again.') }
    finally { setDeleting(null) }
  }

  const content = <div className="flex min-h-0 flex-col gap-4">
    <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Drafts</h2><Button size="sm" onClick={newDraft}><Plus /> New draft</Button></div>
    {error && <p role="status" className="text-xs text-muted-foreground">Could not refresh drafts. They will be retried automatically.</p>}
    {!drafts.length && <p className="text-sm text-muted-foreground">Your saved drafts will appear here.</p>}
    <nav aria-label="Drafts" className="grid gap-1">
      {drafts.map((draft) => <div key={draft.id} className={`group flex items-center gap-1 rounded-lg ${selected === draft.id ? 'bg-accent' : 'hover:bg-muted'}`}>
        <Link href={`/composer?chain=${draft.id}`} onNavigate={() => setOpen(false)} aria-current={selected === draft.id ? 'page' : undefined} className="flex min-w-0 flex-1 items-start gap-2 rounded-lg px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0"><span className="line-clamp-2 break-words font-medium">{draft.content.trim() || 'Untitled draft'}</span>{draft.topicTag && <span className="mt-1 block truncate text-xs text-muted-foreground">{draft.topicTag}</span>}</span>
        </Link>
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" className="mr-1 shrink-0" aria-label="Delete draft" title="Delete draft" disabled={deleting !== null} />}><Trash2 /></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Delete draft?</AlertDialogTitle><AlertDialogDescription>This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={deleting !== null} onClick={() => void remove(draft.id)}>Delete draft</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>)}
    </nav>
  </div>

  return <>
    <aside className="hidden min-h-0 min-w-0 border-r pr-5 lg:block"><ScrollArea className="h-full"><div className="py-12">{content}</div></ScrollArea></aside>
    <div className="shrink-0 pt-8 lg:hidden"><Sheet open={open} onOpenChange={setOpen}><SheetTrigger render={<Button variant="outline" />}><Menu /> Drafts</SheetTrigger><SheetContent side="left"><SheetHeader><SheetTitle>Drafts</SheetTitle></SheetHeader><ScrollArea className="min-h-0 flex-1"><div className="px-4 pb-4">{content}</div></ScrollArea></SheetContent></Sheet></div>
  </>
}
