import { z } from 'zod'
import { MAX_DRAFT_POSTS, MAX_TOPIC_LENGTH } from '@/lib/draft'
import { getUtf8ByteLength, MAX_THREADS_BYTES } from '@/lib/utf8'

export const MAX_AI_TEXT = 12_000
export const tones = ['conversational', 'punchy', 'educational', 'storytelling'] as const
export const polishLabels = {
  punchier_hook: 'Punchier Hook',
  shorten_to_fit: 'Shorten to Fit (<500B)',
  conversational: 'Make Conversational',
  fix_grammar: 'Fix Grammar & Flow',
} as const
export type PolishAction = keyof typeof polishLabels
export type Tone = (typeof tones)[number]

const inputText = z.string().max(MAX_AI_TEXT).trim().min(1)
export const threadRequest = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('split'), rawText: inputText, tone: z.enum(tones) }),
  z.object({ mode: z.literal('polish'), content: inputText, action: z.enum(Object.keys(polishLabels) as PolishAction[]), previousCardContext: inputText.optional() }),
])

const safePost = z.string().min(1).refine((text) => !text.includes('\0') && getUtf8ByteLength(text) <= MAX_THREADS_BYTES)
export const splitResponse = z.object({
  suggestedTopicTag: z.string().max(MAX_TOPIC_LENGTH), posts: z.array(z.object({ content: safePost })).min(1).max(MAX_DRAFT_POSTS), modelUsed: z.string(),
})
export const polishResponse = z.object({ rewritten: safePost, byteLength: z.number().int().positive().max(MAX_THREADS_BYTES), modelUsed: z.string() })
