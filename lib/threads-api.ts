import 'server-only'
import { setTimeout as delay } from 'node:timers/promises'
import { z } from 'zod'
import type { ReplyControl } from '@/lib/draft'

const graph = 'https://graph.threads.net'
const scopes = 'threads_basic,threads_content_publish,threads_manage_replies,threads_read_replies,threads_manage_insights'
const id = z.object({ id: z.string().regex(/^\d+$/) })
const shortToken = z.object({ access_token: z.string().min(1) })
const longToken = shortToken.extend({ expires_in: z.number().int().positive() })
const container = z.object({ status: z.string(), error_message: z.string().nullish() })
const reply = id.extend({ text: z.string().nullish(), username: z.string(), timestamp: z.string(), hide_status: z.string().nullish(), replied_to: id.nullish(), is_reply_owned_by_me: z.boolean().nullish() })
const replies = z.object({ data: z.array(reply), paging: z.object({ next: z.string().optional(), cursors: z.object({ after: z.string().optional() }).optional() }).optional() })
export const insightMetrics = ['views', 'likes', 'replies', 'reposts', 'quotes'] as const
export const DAILY_PUBLISH_LIMIT = 250

function env(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Missing ${name}`)
  return value
}

export function buildThreadsAuthUrl(state: string) {
  const url = new URL('https://threads.net/oauth/authorize')
  url.search = new URLSearchParams({ client_id: env('THREADS_APP_ID'), redirect_uri: env('THREADS_REDIRECT_URI'), response_type: 'code', scope: scopes, state }).toString()
  return url
}

export class ThreadsContainerError extends Error {}
const graphError = z.object({ error: z.object({
  code: z.number().int().optional().catch(undefined),
  error_subcode: z.number().int().optional().catch(undefined),
  type: z.enum(['OAuthException', 'GraphMethodException', 'GraphAPIException']).optional().catch(undefined),
  message: z.string().optional().catch(undefined),
  error_user_title: z.string().optional().catch(undefined),
  error_user_msg: z.string().optional().catch(undefined),
  fbtrace_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).optional().catch(undefined),
  is_transient: z.boolean().optional().catch(undefined),
}) })

type RequestDiagnostics = {
  kind: 'timeout' | 'no_response' | 'http_error' | 'unreadable_body' | 'unexpected_response' | 'not_confirmed'
  httpStatus?: number
  meta?: z.infer<typeof graphError>['error']
}

export class ThreadsRequestError extends Error {
  readonly diagnostics: RequestDiagnostics

  constructor(message: string, diagnostics: RequestDiagnostics) {
    super(message)
    this.diagnostics = diagnostics
  }
}

async function request<T>(operation: string, path: string, schema: z.ZodType<T>, params: Record<string, string>, { token, post = false }: { token?: string; post?: boolean } = {}): Promise<T> {
  const url = new URL(graph + path)
  const form = new URLSearchParams(params)
  if (!post) url.search = form.toString()
  const signal = AbortSignal.timeout(8_000)
  let response: Response
  try {
    response = await fetch(url, { method: post ? 'POST' : 'GET', body: post ? form : undefined,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: 'no-store', redirect: 'error', signal })
  } catch {
    throw new ThreadsRequestError(`Threads: ${operation} did not receive a response. Try again.`, {
      kind: signal.aborted ? 'timeout' : 'no_response',
    })
  }
  const body: unknown = await response.json().catch(() => undefined)
  const kind = signal.aborted ? 'timeout' : body === undefined ? 'unreadable_body' : undefined
  const meta = graphError.safeParse(body).data?.error
  if (!response.ok) {
    throw new ThreadsRequestError(`Threads: ${operation} failed (HTTP ${response.status}${meta?.code !== undefined ? `, code ${meta.code}${meta.error_subcode !== undefined ? `/${meta.error_subcode}` : ''}` : ''}).`, {
      kind: kind ?? 'http_error', httpStatus: response.status, meta,
    })
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new ThreadsRequestError(`Threads: ${operation} returned an unexpected response.`, {
    kind: kind ?? 'unexpected_response', httpStatus: response.status, meta,
  })
  return parsed.data
}

export async function exchangeCodeForLongLivedToken(code: string) {
  const secret = env('THREADS_APP_SECRET')
  const { access_token } = await request('exchange authorization code', '/oauth/access_token', shortToken, {
    client_id: env('THREADS_APP_ID'), client_secret: secret, code, grant_type: 'authorization_code', redirect_uri: env('THREADS_REDIRECT_URI'),
  }, { post: true })
  return request('exchange long-lived token', '/access_token', longToken, { grant_type: 'th_exchange_token', client_secret: secret, access_token })
}

export function refreshLongLivedToken(token: string) {
  return request('refresh token', '/refresh_access_token', longToken, { grant_type: 'th_refresh_token', access_token: token })
}

export function getThreadsProfile(token: string) {
  return request('read profile', '/v1.0/me', id.extend({ username: z.string().min(1), threads_profile_picture_url: z.string().nullish() }),
    { fields: 'id,username,threads_profile_picture_url' }, { token })
}

export async function getPublishingLimit(threadsUserId: string, token: string) {
  const row = z.object({ quota_usage: z.number().nonnegative(), config: z.object({ quota_total: z.number().positive().optional() }).optional() })
  const { data: [limit] } = await request('read publishing quota', `/v1.0/${encodeURIComponent(threadsUserId)}/threads_publishing_limit`,
    z.object({ data: z.array(row).min(1) }), { fields: 'quota_usage,config' }, { token })
  return limit
}

export async function createTextContainer({ threadsUserId, token, text, replyToId, topicTag, replyControl }: {
  threadsUserId: string; token: string; text: string; replyToId?: string; topicTag?: string | null; replyControl?: ReplyControl
}) {
  return (await request('create post container', `/v1.0/${encodeURIComponent(threadsUserId)}/threads`, id, {
    media_type: 'TEXT', text, ...(replyToId ? { reply_to_id: replyToId } : {}),
    ...(topicTag ? { topic_tag: topicTag } : {}), ...(replyControl ? { reply_control: replyControl } : {}),
  }, { token, post: true })).id
}

export async function waitForContainerReady(containerId: string, token: string) {
  const deadline = Date.now() + 30_000
  do {
    const { status, error_message } = await request('check post container', `/v1.0/${encodeURIComponent(containerId)}`, container,
      { fields: 'id,status,error_message' }, { token })
    if (status === 'FINISHED' || status === 'PUBLISHED') return
    if (status === 'ERROR' || status === 'EXPIRED') {
      const code = error_message && /^[A-Z][A-Z_0-9]{0,100}$/.test(error_message) ? ` (${error_message})` : ''
      throw new ThreadsContainerError(`Threads container ${status.toLowerCase()}${code}.`)
    }
    if (status !== 'IN_PROGRESS') throw new Error('Threads returned an unknown container status.')
    await delay(1500)
  } while (Date.now() < deadline)
  throw new Error('Threads did not finish preparing this post in time.')
}

export async function publishContainer(threadsUserId: string, containerId: string, token: string) {
  return (await request('publish post container', `/v1.0/${encodeURIComponent(threadsUserId)}/threads_publish`, id,
    { creation_id: containerId }, { token, post: true })).id
}

export async function getPostPermalink(mediaId: string, token: string) {
  const result = await request('read post permalink', `/v1.0/${encodeURIComponent(mediaId)}`, id.extend({ permalink: z.url() }), { fields: 'id,permalink' }, { token })
  const url = new URL(result.permalink)
  if (url.protocol !== 'https:' || !['threads.net', 'www.threads.net', 'threads.com', 'www.threads.com'].includes(url.hostname)) throw new Error('Threads returned an invalid permalink.')
  return url.href
}

export async function getThreadReplies(mediaId: string, token: string, after?: string) {
  const page = await request('read replies', `/v1.0/${encodeURIComponent(mediaId)}/conversation`, replies,
    { fields: 'id,text,username,timestamp,hide_status,replied_to,is_reply_owned_by_me', limit: '50', ...(after ? { after } : {}) }, { token })
  console.info('[threads-reply-ownership]', page.data.map((reply) => ({
    reply_id: reply.id,
    selected_post_id: mediaId,
    replied_to_id: reply.replied_to?.id ?? null,
    is_reply_owned_by_me: reply.is_reply_owned_by_me ?? null,
    is_direct_reply: reply.replied_to?.id === mediaId,
    can_moderate: canModerateReply(reply, mediaId),
  })))
  return { replies: page.data, next: page.paging?.next ? page.paging.cursors?.after : undefined }
}

export function canModerateReply(reply: z.infer<typeof replies>['data'][number], mediaId: string) {
  return reply.replied_to?.id === mediaId && reply.is_reply_owned_by_me === false
}

export async function manageReplyVisibility(replyId: string, hide: boolean, token: string) {
  const result = await request('change reply visibility', `/v1.0/${encodeURIComponent(replyId)}/manage_reply`, z.object({ success: z.boolean() }),
    { hide: String(hide) }, { token, post: true })
  if (!result.success) throw new ThreadsRequestError('Threads did not confirm the visibility change.', { kind: 'not_confirmed' })
}

export async function getPostInsights(mediaId: string, token: string) {
  const { data } = await request('read post insights', `/v1.0/${encodeURIComponent(mediaId)}/insights`,
    z.object({ data: z.array(z.object({ name: z.enum(insightMetrics), values: z.array(z.object({ value: z.number() })).optional(), total_value: z.object({ value: z.number() }).optional() })) }),
    { metric: insightMetrics.join(',') }, { token })
  return Object.fromEntries(data.map((metric) => [metric.name, metric.total_value?.value ?? metric.values?.[0]?.value])) as Partial<Record<typeof insightMetrics[number], number>>
}
