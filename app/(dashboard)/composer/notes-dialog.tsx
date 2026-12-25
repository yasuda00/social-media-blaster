"use client"

import { useState } from 'react'
import { LoaderCircle, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { MAX_AI_TEXT, tones, type Tone } from '@/lib/ai/thread'

type Preview = { posts: { content: string }[]; apply: () => void }

export function NotesDialog({ busy, disabled, onGenerate }: {
  busy: boolean; disabled: boolean; onGenerate: (notes: string, tone: Tone) => Promise<Preview | undefined>
}) {
  const [open, setOpen] = useState(false)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Preview>()
  const [tone, setTone] = useState<Tone>('conversational')

  return <Dialog open={open} onOpenChange={(next) => {
    if (busy) return
    setOpen(next)
    if (!next) { setPreview(undefined); setError('') }
  }}>
    <DialogTrigger render={<Button variant="outline" size="sm" />} disabled={disabled}><Sparkles /> Notes to Thread</DialogTrigger>
    <DialogContent className="sm:max-w-lg" showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>Notes to Thread</DialogTitle>
        <DialogDescription>{preview ? 'Review the generated posts before replacing your current cards.' : 'Send your notes to Gemini to generate a thread preview.'}</DialogDescription>
      </DialogHeader>
      {preview ? <>
        <ol className="grid max-h-[45dvh] list-decimal gap-3 overflow-y-auto ps-6">
          {preview.posts.map(({ content }, index) => <li key={index} className="break-words whitespace-pre-wrap">{content}</li>)}
        </ol>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => { setPreview(undefined); setError('') }}>Back to notes</Button>
          <Button onClick={() => {
            try {
              preview.apply()
              setPreview(undefined)
              setOpen(false)
              setNotes('')
              setError('')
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
          <textarea autoComplete="off" className="min-h-40 resize-y rounded-lg border border-input bg-background p-2.5 font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Paste rough notes, a changelog, or a blog excerpt…" required maxLength={MAX_AI_TEXT} disabled={busy} value={notes} onChange={(event) => setNotes(event.target.value)} />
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
    </DialogContent>
  </Dialog>
}
