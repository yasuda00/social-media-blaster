"use client"

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { notifyPublished, publishUrl } from '../composer/publish-controls'
import { loadInsights } from './actions'

export function QueuePublish({ id, label }: { id: string; label: string }) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  async function publish() {
    setBusy(true)
    try {
      const response = await fetch(publishUrl(id), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      if (result.status === 'published') notifyPublished(result)
      else toast.error('Publishing paused. See the failed card in Needs Retry.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not confirm publishing.')
    } finally {
      setBusy(false)
      router.refresh()
    }
  }
  return <Button disabled={busy} size="sm" onClick={publish}>{busy ? 'Publishing…' : label}</Button>
}

export function Insights({ id }: { id: string }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof loadInsights>>>()
  const [loading, setLoading] = useState(false)
  async function load() {
    setLoading(true)
    setResult(await loadInsights(id).catch(() => ({ error: 'Could not load insights.' })))
    setLoading(false)
  }
  return <details className="text-sm" onToggle={(event) => { if (event.currentTarget.open && !result && !loading) void load() }}>
    <summary className="cursor-pointer">Insights</summary>
    {loading && <p role="status">Loading insights…</p>}
    {result?.error && <p role="alert">{result.error} <Button type="button" variant="link" onClick={load} disabled={loading}>Retry</Button></p>}
    {result?.metrics && <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
      {(['views', 'likes', 'replies', 'reposts', 'quotes'] as const).map((metric) => <div key={metric}><dt className="capitalize text-muted-foreground">{metric}</dt><dd>{result.metrics?.[metric] ?? '—'}</dd></div>)}
    </dl>}
  </details>
}
