"use client"

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { publishLabels } from '@/lib/publishing-state'
import { notifyPublished, usePublishingProgress, type ChainProgress } from './publish-controls'

export function Progress({ id, initial, posts }: { id: string; initial: ChainProgress; posts: string[] }) {
  const { progress } = usePublishingProgress(id, initial)
  const previous = useRef(initial.status)
  useEffect(() => {
    if (previous.current === 'publishing') {
      if (progress.status === 'published') notifyPublished(progress)
      if (progress.status === 'partial_failure') toast.error('Publishing paused. Resume from the queue.')
    }
    previous.current = progress.status
  }, [progress])
  return <div className="mx-auto max-w-3xl space-y-4">
    <h1 className="text-3xl font-semibold">Composer</h1>
    <p role="status" className="capitalize">{progress.status.replace('_', ' ')}</p>
    {posts.map((text, index) => {
      const item = progress.items.find((item) => item.position === index)
      return <article key={index} className="space-y-2 rounded-2xl border bg-card p-4">
        <h2 className="flex justify-between gap-2 font-semibold">Post {index + 1} <span className="text-sm font-normal" role="status">{publishLabels[item?.status ?? 'pending']}</span></h2>
        <p className="whitespace-pre-wrap break-words">{text}</p>
        {item?.errorMessage && <p className="text-sm text-destructive">{item.errorMessage}</p>}
        {item?.permalink && <a className="text-sm underline" href={item.permalink} target="_blank" rel="noreferrer">View on Threads ↗</a>}
      </article>
    })}
    <Link className="text-sm underline" href="/queue">Open queue</Link>
  </div>
}
