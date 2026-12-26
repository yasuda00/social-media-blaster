"use client"

import { useEffect } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import { Fragment, Slice, type Node } from '@tiptap/pm/model'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { ArrowDown, ArrowUp, LoaderCircle, Plus, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { polishLabels, type PolishAction } from '@/lib/ai/thread'
import { getUtf8ByteLength, MAX_THREADS_BYTES, WARN_THREADS_BYTES } from '@/lib/utf8'

const extensions = [StarterKit.configure({
  blockquote: false, bold: false, bulletList: false, code: false, codeBlock: false, dropcursor: false,
  heading: false, horizontalRule: false, italic: false, link: false, listItem: false,
  listKeymap: false, orderedList: false, strike: false, underline: false,
}), Placeholder.configure({ placeholder: 'Write a post…' })]

const plainDocument = (content: string) => ({
  type: 'doc',
  content: content.split('\n').map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] })),
})

function editorText(doc: Node) {
  const lines: string[] = []
  doc.forEach((node) => lines.push(node.textBetween(0, node.content.size, '', '\n')))
  return lines.join('\n')
}

export function Post({ content, position, count, canAdd, onEdit, onAdd, onDelete, onMove, polishing, aiBusy, onPolish, locked, badge, error }: {
  content: string; position: number; count: number; canAdd: boolean
  locked: boolean; badge?: string; error?: string | null
  polishing: boolean; aiBusy: boolean; onPolish: (action: PolishAction) => void
  onEdit: (value: string) => void; onAdd: () => void; onDelete: () => void; onMove: (delta: number) => void
}) {
  const label = `Post ${position + 1}`
  const editor = useEditor({
    extensions,
    immediatelyRender: false,
    content: plainDocument(content),
    editorProps: {
      attributes: { class: 'post-editor min-h-24 whitespace-pre-wrap break-words px-1 py-1 outline-none', role: 'textbox', 'aria-multiline': 'true' },
      handlePaste(view, event) {
        const raw = event.clipboardData?.getData('text/plain')
        if (!raw) return true
        const nodes = raw.replace(/\r\n?/g, '\n').replaceAll('\0', '').split('\n').map((line) =>
          view.state.schema.nodes.paragraph.create(null, line ? view.state.schema.text(line) : undefined))
        const slice = Slice.maxOpen(Fragment.fromArray(nodes))
        view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView())
        return true
      },
      handleDrop: () => true,
    },
    onUpdate: ({ editor }) => onEdit(editorText(editor.state.doc)),
  })

  useEffect(() => {
    if (editor && editorText(editor.state.doc) !== content) {
      editor.commands.setContent(plainDocument(content), { emitUpdate: false })
    }
  }, [editor, content])

  useEffect(() => {
    if (editor) editor.setEditable(!polishing && !locked, false)
  }, [editor, polishing, locked])

  const bytes = getUtf8ByteLength(content)
  const over = bytes > MAX_THREADS_BYTES
  const color = over ? 'text-red-600 dark:text-red-400' : bytes >= WARN_THREADS_BYTES ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'

  return (
    <article className="rounded-2xl border bg-card p-4 shadow-xs focus-within:border-ring sm:p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id={`post-label-${position}`} className="text-sm font-semibold">{label} {badge && <span className="ml-1 font-normal text-muted-foreground" role="status">{badge}</span>}</h2>
        <div className="flex items-center gap-0.5">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant={over ? 'outline' : 'ghost'} size="xs" />}
              aria-label={`Polish ${label} with Gemini`} disabled={locked || aiBusy || !content.trim()} className={over ? 'border-destructive/50 text-destructive' : undefined}>
              {polishing ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <Sparkles />}
              {polishing ? 'Polishing…' : 'Polish'}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {(Object.keys(polishLabels) as PolishAction[]).map((action) => <DropdownMenuItem key={action}
                variant={over && action === 'shorten_to_fit' ? 'destructive' : 'default'}
                className={over && action === 'shorten_to_fit' ? 'bg-destructive/10 font-semibold' : undefined}
                onClick={() => onPolish(action)}>{polishLabels[action]}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label} up`} title="Move up" disabled={locked || position === 0} onClick={() => onMove(-1)}><ArrowUp /></Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label} down`} title="Move down" disabled={locked || position === count - 1} onClick={() => onMove(1)}><ArrowDown /></Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${label}`} title="Delete post" disabled={locked || count === 1 || polishing} onClick={onDelete}><Trash2 /></Button>
        </div>
      </div>
      <EditorContent editor={editor} className="text-[15px] leading-6" aria-busy={polishing} aria-labelledby={`post-label-${position}`} />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3">
        <Button type="button" variant="ghost" size="sm" disabled={locked || !canAdd} onClick={onAdd} aria-label={`Add a post below ${label}`}><Plus /> Add below</Button>
        <div className={`flex items-center gap-2 text-xs tabular-nums ${color}`}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" className="-rotate-90">
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" opacity="0.18" strokeWidth="2.5" />
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" pathLength="100" strokeDasharray={`${Math.min(bytes / MAX_THREADS_BYTES, 1) * 100} 100`} />
          </svg>
          <span>{over ? `-${bytes - MAX_THREADS_BYTES} bytes` : `${bytes} / ${MAX_THREADS_BYTES} bytes`}</span>
        </div>
      </div>
    </article>
  )
}