import 'server-only'

import { google } from '@ai-sdk/google'
import { APICallError, generateText, Output } from 'ai'
import { z } from 'zod'
import { getUtf8ByteLength, MAX_THREADS_BYTES } from '@/lib/utf8'

const smartModel = 'gemini-3.8-flash'
const fastModel = 'gemini-3.5-flash-lite'

export function isGeminiQuotaError(error: unknown) {
  if (!APICallError.isInstance(error)) return false
  const data = error.data as { error?: { status?: string; code?: number } } | undefined
  return error.statusCode === 429 || data?.error?.code === 429 || data?.error?.status === 'RESOURCE_EXHAUSTED'
    || /\bRESOURCE_EXHAUSTED\b|\bquota\b|\brate[\s_-]*limit/i.test(error.message)
}

export async function generateStructuredWithFallback<T>({ preferSmartModel, schema, system, prompt, signal }: {
  preferSmartModel: boolean; schema: z.ZodType<T>; system: string; prompt: string; signal: AbortSignal
}) {
  async function generate(modelUsed: typeof smartModel | typeof fastModel) {
    const { output } = await generateText({
      model: google(modelUsed), output: Output.object({ schema }), system, prompt,
      maxRetries: 0, abortSignal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
    })
    return { output, modelUsed }
  }

  if (!preferSmartModel) return generate(fastModel)
  try {
    return await generate(smartModel)
  } catch (error) {
    const transient = APICallError.isInstance(error) && error.isRetryable
      || error instanceof Error && error.name === 'TimeoutError'
    if (signal.aborted || (!isGeminiQuotaError(error) && !transient)) throw error
    return generate(fastModel)
  }
}

const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' })
const words = new Intl.Segmenter(undefined, { granularity: 'word' })
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

export function splitPostToFit(value: string): string[] {
  const limit = MAX_THREADS_BYTES
  let text = value.replace(/\r\n?/g, '\n').replaceAll('\0', '').trim()
  const posts: string[] = []
  while (text) {
    if (getUtf8ByteLength(text) <= limit) {
      posts.push(text)
      break
    }
    let end = 0
    let used = 0
    for (const { segment } of graphemes.segment(text)) {
      used += getUtf8ByteLength(segment)
      if (used > limit) break
      end += segment.length
    }
    // A single grapheme (e.g. hundreds of combining marks) can exceed the entire budget.
    if (!end) {
      for (const point of text) {
        end += point.length
        if (getUtf8ByteLength(text.slice(0, end)) > limit) { end -= point.length; break }
      }
    }
    let boundary = 0
    for (const segmenter of [sentences, words]) {
      for (const { index, segment } of segmenter.segment(text)) {
        const next = index + segment.length
        if (next > end) break
        boundary = next
      }
      if (boundary) break
    }
    let cut = boundary || end
    for (const link of text.matchAll(/https?:\/\/\S+/gi)) {
      if (link.index >= cut) break
      if (cut < link.index + link[0].length && getUtf8ByteLength(link[0]) <= limit) {
        cut = link.index || link[0].length
        break
      }
    }
    posts.push(text.slice(0, cut).trimEnd())
    text = text.slice(cut).trimStart()
  }
  return posts
}
