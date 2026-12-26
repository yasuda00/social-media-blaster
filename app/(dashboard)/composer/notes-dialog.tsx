"use client"

import { useState } from 'react'
import { LoaderCircle, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { MAX_AI_TEXT, tones, type Tone } from '@/lib/ai/thread'

export type Preview = { posts: { content: string }[]; apply: () => void }

export function NotesEditor({ busy, notes, setNotes, tone, setTone, onGenerate, onApplied, notesRef }: {
  busy: boolean; notes: string; setNotes: (notes: string) => void; tone: Tone; setTone: (tone: Tone) => void
  onGenerate: (notes: string, tone: Tone) => Promise<Preview | undefined>; onApplied: () => void
  notesRef: (input: HTMLTextAreaElement | null) => void
}) {
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Preview>()

  return <>
      <DialogHeader>
        <DialogTitle>Notes to Thread</DialogTitle>
        <DialogDescription>{preview ? 'Review the generated posts before replacing your current cards.' : 'Send your notes to Gemini to generate a thread preview.'}</DialogDescription>
      </DialogHeader>
      {preview ? <>
        <ScrollArea className="h-[45dvh]"><ol className="grid list-decimal gap-3 ps-6">
          {preview.posts.map(({ content }, index) => <li key={index} className="break-words whitespace-pre-wrap">{content}</li>)}
        </ol></ScrollArea>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => { setPreview(undefined); setError('') }}>Back to notes</Button>
          <Button onClick={() => {
            try {
              preview.apply()
              setNotes('')
              onApplied()
            } catch (error) {
              setError(error instanceof Error ? error.message : 'Could not replace the draft.')
            }
          }}>Replace current cards</Button>
        </div>
      </> : <form className="grid gap-4" onSubmit={async (event) => {
        event.preventDefault()
        setError('')
        try {
          if (notes.trim()) setPreview(await onGenerate(notes, tone))
        } catch (error) {
          if (!(error instanceof Error && error.name === 'AbortError')) setError(error instanceof Error ? error.message : 'Could not generate a thread.')
        }
      }}>
        <label className="grid gap-1.5 font-medium">Notes
          <textarea ref={notesRef} autoComplete="off" className="min-h-40 resize-y rounded-lg border border-input bg-background p-2.5 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Paste rough notes, a changelog, or a blog excerpt…" required maxLength={MAX_AI_TEXT} disabled={busy} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        <label className="grid gap-1.5 font-medium">Tone
          <select className="h-9 rounded-lg border border-input bg-background px-2.5 font-normal capitalize" disabled={busy} value={tone} onChange={(event) => setTone(event.target.value as Tone)}>
            {tones.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
          </select>
        </label>
        <Button type="submit" className="justify-self-end" disabled={busy || !notes.trim()}>
          {busy ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <Sparkles />}
          {busy ? 'Generating…' : 'Generate Thread'}
        </Button>
      </form>}
      <p role="alert" className={error ? "text-destructive" : "sr-only"}>{error}</p>
  </>
}
