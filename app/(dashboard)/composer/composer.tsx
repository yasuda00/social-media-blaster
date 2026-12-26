"use client"

import { useEffect, useRef, useState } from 'react'
import { Check, CloudOff, LoaderCircle, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { createStore, useStore } from 'zustand'
import { MAX_AI_TEXT, polishResponse, splitResponse, type PolishAction, type Tone } from '@/lib/ai/thread'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { isThreadDraft, MAX_DRAFT_POSTS, MAX_TOPIC_LENGTH, replyControls, type ReplyControl, type ThreadDraft } from '@/lib/draft'
import { isWithinThreadsLimit } from '@/lib/utf8'
import { readThreadDraftAction, saveThreadDraftAction } from './actions'
import { rememberSelection } from './selection-queue'
import { createClient } from '@/lib/supabase/client'
import { Post } from './post'
import type { Preview } from './notes-dialog'
import { notifyPublished, PublishControls, publishUrl, usePublishingProgress, type ChainProgress } from './publish-controls'
import { scheduleThreadAction } from './schedule'
import { publishLabels } from '@/lib/publishing-state'
import Link from 'next/link'

type Cards = Pick<ThreadDraft, 'posts' | 'topicTag'>
type AiEdit = { target: string; controller: AbortController }
type Snapshot = { draft: ThreadDraft; revision: string | null }
type SaveStatus = 'saved' | 'saving' | 'offline' | 'conflict' | 'error'

const labels: Record<ReplyControl, string> = {
  everyone: 'Everyone', accounts_you_follow: 'Accounts you follow',
  mentioned_only: 'Mentioned only', followers_only: 'Followers only',
}
const blankPost = () => ({ id: crypto.randomUUID(), content: '' })

function NotesDialog({ busy, disabled, onGenerate }: {
  busy: boolean; disabled: boolean; onGenerate: (notes: string, tone: Tone) => Promise<Preview | undefined>
}) {
  const [open, setOpen] = useState(false)
  const [notes, setNotes] = useState('')
  const [tone, setTone] = useState<Tone>('conversational')
  const [failed, setFailed] = useState(false)
  const popup = useRef<HTMLDivElement>(null)
  const notesInput = useRef<HTMLTextAreaElement>(null)
  const focusWhenReady = useRef(false)
  function focusLoadedNotes() {
    if (!open || !focusWhenReady.current || !notesInput.current || document.activeElement !== popup.current) return
    focusWhenReady.current = false
    notesInput.current.focus()
  }
  // A failed chunk must not take the draft editor (or its recovery state) down.
  const [editor, setEditor] = useState<typeof import('./notes-dialog')>()
  function openEditor(next: boolean) {
    if (busy) return
    setOpen(next)
    if (next && !editor) {
      setFailed(false)
      void import('./notes-dialog').then(setEditor, () => setFailed(true))
    }
  }
  const Editor = editor?.NotesEditor
  return <Dialog open={open} onOpenChange={openEditor}>
    <DialogTrigger render={<Button variant="outline" size="sm" />} disabled={disabled}><Sparkles /> Notes to Thread</DialogTrigger>
    <DialogContent ref={popup} className="sm:max-w-lg" showCloseButton={!busy}
      initialFocus={(type) => {
        focusWhenReady.current = !Editor && !failed && type !== 'touch'
        return type === 'touch' || focusWhenReady.current ? popup.current : true
      }}
      onFocus={(event) => {
        if (event.target === popup.current) focusLoadedNotes()
        else focusWhenReady.current = false
      }}>
      {Editor ? <Editor busy={busy} notes={notes} setNotes={setNotes} tone={tone} setTone={setTone} onGenerate={onGenerate} onApplied={() => setOpen(false)}
        notesRef={(input) => {
          notesInput.current = input
          if (input) focusLoadedNotes()
        }} /> :
        <><DialogTitle>Notes to Thread</DialogTitle>{failed ? <p role="alert">Could not load the editor. Close the dialog to keep editing your draft.</p> : <p role="status">Loading notes editor…</p>}</>}
    </DialogContent>
  </Dialog>
}

export function Composer({ owner, initial, explicit, connected }: { owner: string; initial: Snapshot; explicit: boolean; connected: boolean }) {
  const key = `threads-studio:draft:v1:${owner}:${initial.draft.id}`
  const legacyKey = `threads-studio:draft:v1:${owner}`
  const [store] = useState(() => createStore(() => ({
    draft: initial.draft, revision: initial.revision, submitting: false, ready: false, status: 'saved' as SaveStatus, localError: false, retry: 0,
    aiEdit: null as AiEdit | null, aiUndo: null as Cards | null,
  })))
  const { draft, ready, status, localError, aiEdit, submitting } = useStore(store)
  const { progress, setProgress } = usePublishingProgress(draft.id, { status: 'draft', items: [] }, submitting)
  const locked = submitting || progress.status !== 'draft'
  const attempted = useRef(false)
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('chain') && !url.searchParams.has('new')) {
      url.searchParams.set(initial.revision ? 'chain' : 'new', initial.draft.id)
      window.history.replaceState(window.history.state, '', url)
    }
    rememberSelection(owner, initial.draft.id, initial.revision === null)
  }, [owner, initial.draft.id, initial.revision])
  useEffect(() => {
    if (!attempted.current) return
    if (progress.status === 'published') {
      attempted.current = false
      notifyPublished(progress)
    } else if (progress.status === 'partial_failure') {
      attempted.current = false
      toast.error('Publishing paused. Resume from the queue.')
    }
  }, [progress])

  useEffect(() => {
    let revision = initial.revision
    let pending = false
    let active = true
    let busy = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let due = 0
    let syncing = false
    let syncQueued = false
    let applyingRemote = false

    async function sync() {
      if (!active || document.visibilityState !== 'visible') return
      if (syncing) { syncQueued = true; return }
      syncing = true
      try {
        const result = await readThreadDraftAction(initial.draft.id)
        if (!active || !result) return
        if (result.status !== 'draft') {
          if (!pending && !busy && !store.getState().submitting) window.location.reload()
          return
        }
        const snapshot = result.snapshot
        if (!snapshot || snapshot.revision === revision || (revision && snapshot.revision && snapshot.revision < revision)) return
        if (pending || busy || store.getState().submitting || store.getState().aiEdit) {
          if (!busy && pending) store.setState({ status: 'conflict' })
          return
        }
        revision = snapshot.revision
        applyingRemote = true
        store.setState({ draft: snapshot.draft, revision, status: 'saved', aiUndo: null })
        applyingRemote = false
      } catch { /* Retry on the next event or foreground refresh. */ }
      finally {
        syncing = false
        if (syncQueued) { syncQueued = false; void sync() }
      }
    }

    function persist(value: ThreadDraft) {
      try {
        localStorage.setItem(key, JSON.stringify({ draft: value, revision }))
        store.setState({ localError: false })
      } catch {
        store.setState({ localError: true })
      }
    }

    function schedule() {
      clearTimeout(timer)
      if (active && pending && !busy) timer = setTimeout(save, Math.max(0, due - Date.now()))
    }

    async function save() {
      if (!active || busy || !pending) return
      if (!navigator.onLine) { store.setState({ status: 'offline' }); return }
      busy = true
      const sent = store.getState().draft
      const sentRevision = revision
      store.setState({ status: 'saving' })
      const result = await saveThreadDraftAction(owner, sent, revision).catch(() => null)
      busy = false
      if (!active) return
      const latest = store.getState().draft
      if (result?.ok) {
        revision = result.revision
        store.setState({ revision })
        pending = latest !== sent
        if (pending) {
          persist(latest)
          schedule()
        } else {
          try {
            // Don't remove another tab's recovery copy.
            if (localStorage.getItem(key) === JSON.stringify({ draft: sent, revision: sentRevision })) localStorage.removeItem(key)
            store.setState({ localError: false })
          } catch { /* The server has the draft. */ }
          store.setState({ status: 'saved' })
        }
      } else if (result?.reason === 'conflict') {
        store.setState({ status: 'conflict' })
      } else {
        store.setState({ status: !navigator.onLine ? 'offline' : 'error' })
        if (latest !== sent) schedule()
      }
    }

    try {
      const raw = localStorage.getItem(key) ?? (!explicit ? localStorage.getItem(legacyKey) : null)
      const recovered: Snapshot | null = raw ? JSON.parse(raw) : null
      if (recovered && recovered.draft.id === initial.draft.id && isThreadDraft(recovered.draft) && (recovered.revision === null || typeof recovered.revision === 'string')) {
        if (!localStorage.getItem(key)) { localStorage.setItem(key, raw!); localStorage.removeItem(legacyKey) }
        revision = recovered.revision
        pending = true
        store.setState({ draft: recovered.draft, revision, status: navigator.onLine ? 'saving' : 'offline' })
      }
    } catch { store.setState({ localError: true }) }

    store.setState({ ready: true })
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.draft !== previous.draft && !applyingRemote) {
        pending = true
        persist(state.draft)
        due = Date.now() + 600
        if (state.status === 'conflict') return
        store.setState({ status: navigator.onLine ? 'saving' : 'offline' })
        schedule()
      } else if (state.retry !== previous.retry) reconnect()
    })
    function reconnect() {
      if (pending && store.getState().status !== 'conflict') schedule()
    }
    function disconnect() {
      if (pending && store.getState().status !== 'conflict') store.setState({ status: 'offline' })
    }
    const client = createClient()
    const channel = client?.channel(`composer:${initial.draft.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'thread_chains', filter: `id=eq.${initial.draft.id}` }, sync)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'thread_chains', filter: `id=eq.${initial.draft.id}` }, sync)
      .subscribe((state) => { if (state === 'SUBSCRIBED') void sync() })
    const interval = setInterval(sync, 30000)
    const refresh = () => { void sync() }
    document.addEventListener('visibilitychange', refresh)
    addEventListener('online', reconnect)
    addEventListener('offline', disconnect)
    schedule()
    return () => {
      active = false
      clearTimeout(timer)
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
      if (client && channel) void client.removeChannel(channel)
      unsubscribe()
      removeEventListener('online', reconnect)
      removeEventListener('offline', disconnect)
      store.getState().aiEdit?.controller.abort()
      store.setState({ aiEdit: null, aiUndo: null })
    }
  }, [initial, key, owner, store])

  async function submit(date?: string) {
    const current = store.getState()
    if (locked || current.submitting || current.status !== 'saved' || current.aiEdit || !current.revision) return
    store.setState({ submitting: true, aiUndo: null })
    try {
      if (date) {
        const result = await scheduleThreadAction(current.draft.id, current.revision, date)
        if (result.error) throw new Error(result.error)
        setProgress({ status: 'scheduled', items: [] })
        toast.success('Thread scheduled')
        return
      }
      attempted.current = true
      setProgress({ status: 'publishing', items: [] })
      const url = publishUrl(current.draft.id)
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: current.revision }),
      }).catch(() => null)
      const result = await response?.json().catch(() => null)
      if (response?.ok && result) {
        const snapshot: ChainProgress = result
        setProgress(snapshot)
      } else {
        const check = await fetch(url, { cache: 'no-store' }).catch(() => null)
        if (check?.ok) {
          const snapshot: ChainProgress = await check.json()
          setProgress(snapshot)
          if (snapshot.status === 'published' || snapshot.status === 'partial_failure') return
        }
        throw new Error(result?.error ?? 'Could not confirm publishing. Check the queue before trying again.')
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not complete the request. Check the queue.')
    } finally {
      store.setState({ submitting: false })
    }
  }

  function edit(update: (current: ThreadDraft) => ThreadDraft) {
    if (locked || store.getState().submitting) return
    store.setState(({ draft }) => ({ draft: update(draft) }))
  }

  function editPosts(update: (posts: ThreadDraft['posts']) => void) {
    edit((current) => {
      const posts = [...current.posts]
      update(posts)
      return { ...current, posts }
    })
  }

  async function runAI<T>(target: string, body: object, apply: (result: unknown) => T) {
    if (locked || store.getState().submitting || store.getState().aiEdit) return
    const controller = new AbortController()
    store.setState({ aiEdit: { target, controller } })
    try {
      const response = await fetch('/api/ai/thread', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal,
      })
      const result = await response.json().catch(() => null)
      if (controller.signal.aborted) return
      if (!response.ok) throw new Error(typeof result?.error === 'string' ? result.error : 'AI is unavailable. Please try again.')
      return apply(result)
    } finally {
      if (!controller.signal.aborted) store.setState({ aiEdit: null })
    }
  }

  function applyAI(next: Cards, message: string, polishedId?: string) {
    const { draft: current } = store.getState()
    const snapshot = { posts: current.posts, topicTag: current.topicTag }
    store.setState({ aiUndo: snapshot, draft: { ...current, ...next } })
    toast.success(message, { duration: 10_000, action: { label: 'Undo', onClick: () => {
      const { draft: latest, aiUndo } = store.getState()
      if (aiUndo !== snapshot) return
      if (polishedId) {
        const prior = snapshot.posts.find((post) => post.id === polishedId)
        const applied = next.posts.find((post) => post.id === polishedId)
        if (!prior || !applied || !latest.posts.includes(applied)) {
          toast.error('This card changed after polishing. Undo would overwrite your edits.')
          return
        }
        store.setState({ aiUndo: null, draft: { ...latest, posts: latest.posts.map((post) => post === applied ? prior : post) } })
      } else {
        if (latest.posts !== next.posts || latest.topicTag !== next.topicTag) {
          toast.error('This thread changed after generation. Undo would overwrite your edits.')
          return
        }
        store.setState({ aiUndo: null, draft: { ...latest, ...snapshot } })
      }
    } } })
  }

  async function generateThread(rawText: string, tone: Tone) {
    const { posts, topicTag } = store.getState().draft
    return (await runAI('split', { mode: 'split', rawText, tone }, (result) => {
      const parsed = splitResponse.safeParse(result)
      if (!parsed.success) throw new Error('Gemini returned an invalid thread. Please try again.')
      return { posts: parsed.data.posts, apply: () => {
        const current = store.getState().draft
        if (current.posts !== posts || current.topicTag !== topicTag) throw new Error('The draft changed. Generate again before replacing the current cards.')
        applyAI({ posts: parsed.data.posts.map(({ content }) => ({ id: crypto.randomUUID(), content })), topicTag: topicTag.trim() ? topicTag : parsed.data.suggestedTopicTag }, 'Thread generated ✨')
      } }
    }))
  }

  async function polishCard(id: string, action: PolishAction) {
    const { posts } = store.getState().draft
    const position = posts.findIndex((post) => post.id === id)
    const post = posts[position]
    if (!post?.content.trim()) return
    const previousCardContext = posts[position - 1]?.content.slice(0, MAX_AI_TEXT).trim() || undefined
    try {
      await runAI(id, { mode: 'polish', content: post.content, action, previousCardContext }, (result) => {
        const parsed = polishResponse.safeParse(result)
        if (!parsed.success) throw new Error('Gemini returned an invalid rewrite. Please try again.')
        const latest = store.getState().draft
        if (!latest.posts.includes(post)) throw new Error('The card changed while Gemini was working. Your draft was not overwritten.')
        applyAI({ posts: latest.posts.map((item) => item === post ? { ...item, content: parsed.data.rewritten } : item), topicTag: latest.topicTag }, 'Card polished ✨', id)
      })
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) toast.error(error instanceof Error ? error.message : 'Could not polish this card.')
    }
  }

  const overLimit = draft.posts.some((post) => !isWithinThreadsLimit(post.content))
  const canAdd = draft.posts.length < MAX_DRAFT_POSTS
  const statusText = status === 'saved' ? 'Saved ✓' : status === 'saving' ? 'Saving…' : status === 'offline' ? 'Unsaved offline' : status === 'conflict' ? 'Draft changed elsewhere' : 'Not saved to Supabase'
  const StatusIcon = status === 'saved' ? Check : status === 'saving' ? LoaderCircle : CloudOff

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-7">
        <p className="mb-2 text-xs font-semibold tracking-widest text-muted-foreground uppercase">Workspace</p>
        <h1 className="text-3xl font-semibold tracking-tight">Composer</h1>
        <p className="mt-2 text-sm text-muted-foreground">Draft a chain one post at a time.</p>
      </header>
      {!ready ? <p role="status" className="text-sm text-muted-foreground">Opening draft…</p> : <>
        <div className="mb-5 rounded-2xl border bg-card p-4 shadow-xs sm:p-5">
          <div className="grid items-end gap-4 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">Topic tag
              <Input placeholder="Optional topic" maxLength={MAX_TOPIC_LENGTH} disabled={locked} value={draft.topicTag} onChange={(event) => edit((current) => ({ ...current, topicTag: event.target.value.replace(/#/g, '') }))} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Who can reply?
              <select disabled={locked} className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm font-normal" value={draft.replyControl} onChange={(event) => {
                const value = event.target.value as ReplyControl
                if (replyControls.includes(value)) edit((current) => ({ ...current, replyControl: value }))
              }}>
                {replyControls.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground"><StatusIcon size={14} aria-hidden className={status === 'saving' ? 'motion-safe:animate-spin' : undefined} />{statusText}</p>
            <NotesDialog busy={aiEdit?.target === 'split'} disabled={locked || aiEdit !== null} onGenerate={generateThread} />
            {(status === 'offline' || status === 'error') && <Button variant="outline" size="sm" onClick={() => store.setState((state) => ({ retry: state.retry + 1 }))}>Retry save</Button>}
          </div>
          {status === 'conflict' && <p className="mt-2 text-xs text-muted-foreground">These edits are kept on this device. Copy them before reopening the latest server draft. <Button variant="link" size="xs" onClick={() => {
            try { localStorage.removeItem(key); window.location.reload() } catch { store.setState({ localError: true }) }
          }}>Discard local edits and reload</Button></p>}
          {localError && <p role="alert" className="mt-2 text-xs text-destructive">Local recovery is unavailable in this browser. Keep this tab open until the draft is saved.</p>}
        </div>
        <div className="grid gap-4">
          {draft.posts.map((post, position) => <Post key={post.id} content={post.content} position={position} count={draft.posts.length} canAdd={canAdd} locked={locked}
            badge={locked ? publishLabels[progress.items.find((item) => item.position === position)?.status ?? 'pending'] : undefined}
            error={progress.items.find((item) => item.position === position)?.errorMessage}
            polishing={aiEdit?.target === post.id} aiBusy={aiEdit !== null} onPolish={(action) => polishCard(post.id, action)}
            onEdit={(content) => edit((current) => ({ ...current, posts: current.posts.map((item) => item.id === post.id ? { ...item, content } : item) }))}
            onAdd={() => editPosts((posts) => { if (posts.length < MAX_DRAFT_POSTS) posts.splice(position + 1, 0, blankPost()) })}
            onDelete={() => editPosts((posts) => { if (posts.length > 1) posts.splice(position, 1) })}
            onMove={(delta) => editPosts((posts) => {
              const target = position + delta
              if (target >= 0 && target < posts.length) [posts[position], posts[target]] = [posts[target], posts[position]]
            })} />)}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" disabled={locked || !canAdd} onClick={() => editPosts((posts) => { if (posts.length < MAX_DRAFT_POSTS) posts.push(blankPost()) })}><Plus /> Add post</Button>
          {overLimit && <p role="status" className="text-sm font-medium text-destructive">Shorten posts over 500 bytes before scheduling or publishing.</p>}
        </div>
        {progress.status === 'draft' && <PublishControls connected={connected} disabled={!connected || locked || status !== 'saved' || aiEdit !== null || overLimit || draft.posts.some((post) => !post.content.trim())} onSubmit={submit} />}
        {progress.status !== 'draft' && <p className="mt-4 text-sm" role="status">{progress.status.replace('_', ' ')} · <Link className="underline" href="/queue">Open queue</Link></p>}
      </>}
    </div>
  )
}