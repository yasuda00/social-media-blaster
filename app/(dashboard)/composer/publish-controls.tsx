"use client"

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { threadChains, threadItems } from '@/lib/db/schema'

export type ChainProgress = {
  status: typeof threadChains.$inferSelect.status
  items: Pick<typeof threadItems.$inferSelect, 'position' | 'status' | 'errorMessage' | 'permalink'>[]
}

export function notifyPublished(progress: ChainProgress) {
  const root = progress.items.find((item) => item.position === 0)?.permalink
  toast.success('Thread published', { action: root ? { label: 'View on Threads ↗', onClick: () => window.open(root, '_blank', 'noopener,noreferrer') } : undefined })
}

export function publishUrl(id: string) { return `/api/chains/${id}/publish` }

export function usePublishingProgress(id: string, initial: ChainProgress, waitingForClaim = false) {
  const [progress, setProgress] = useState(initial)
  const publishing = progress.status === 'publishing'
  useEffect(() => {
    if (!publishing) return
    let active = true
    let busy = false
    let queued = false
    async function sync() {
      if (!active) return
      if (busy) { queued = true; return }
      busy = true
      try {
        const response = await fetch(publishUrl(id), { cache: 'no-store' })
        if (!response.ok) return
        const snapshot: ChainProgress = await response.json()
        if (!active) return
        setProgress(snapshot.status === 'draft' && waitingForClaim ? { ...snapshot, status: 'publishing' } : snapshot)
      } catch { /* Polling is a fallback for missed events and will retry. */ }
      finally {
        busy = false
        if (queued) { queued = false; void sync() }
      }
    }
    let unsubscribe: (() => void) | undefined
    void import('@/lib/supabase/client').then(({ createClient }) => {
      if (!active) return
      const client = createClient()
      if (!client) return
      const channel = client.channel(`publishing:${id}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'thread_items', filter: `chain_id=eq.${id}` }, sync)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'thread_chains', filter: `id=eq.${id}` }, sync)
        .subscribe((status) => { if (status === 'SUBSCRIBED') void sync() })
      unsubscribe = () => { void client.removeChannel(channel) }
    }).catch(() => { /* Polling remains active if Realtime cannot load. */ })
    const timer = setInterval(sync, 2500)
    return () => {
      active = false
      clearInterval(timer)
      unsubscribe?.()
    }
  }, [id, publishing, waitingForClaim])
  return { progress, setProgress }
}

export function PublishControls({ connected, disabled, onSubmit }: {
  connected: boolean; disabled: boolean; onSubmit: (date?: string) => Promise<void>
}) {
  const [date, setDate] = useState('')
  return <div className="mt-5 flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-4">
    <Button type="button" disabled={disabled} onClick={() => void onSubmit()}>Publish Now</Button>
    <label className="grid gap-1 text-sm">Schedule time (local)
      <Input type="datetime-local" value={date} onChange={(event) => setDate(event.currentTarget.value)} disabled={disabled} />
    </label>
    <Button type="button" variant="outline" disabled={disabled || !date} onClick={() => {
      const time = new Date(date)
      if (!Number.isFinite(time.getTime()) || time.getTime() <= Date.now()) return toast.error('Choose a future time.')
      void onSubmit(time.toISOString())
    }}>Schedule</Button>
    {!connected && <Link className="text-sm underline" href="/settings">Connect or reconnect Threads</Link>}
  </div>
}