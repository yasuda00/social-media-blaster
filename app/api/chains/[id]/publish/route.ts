import { z } from 'zod'
import { publishThreadChain } from '@/lib/publisher'
import { createClient } from '@/lib/supabase/server'
import { getOwnedChain } from '@/lib/thread-queries'

export const maxDuration = 300
const input = z.object({ revision: z.iso.datetime().optional() })
const bad = (error: string, status: number) => Response.json({ error }, { status })

async function getUser() {
  return (await (await createClient())?.auth.getUser())?.data.user
}

export async function GET(_request: Request, context: RouteContext<'/api/chains/[id]/publish'>) {
  const user = await getUser()
  if (!user) return bad('Sign in to see publishing progress.', 401)
  const { id } = await context.params
  if (!z.uuid().safeParse(id).success) return bad('Invalid chain.', 400)
  const snapshot = await getOwnedChain(user.id, id)
  if (!snapshot) return bad('Chain not found.', 404)
  return Response.json({ status: snapshot.chain.status, items: snapshot.items.map(({ position, status, errorMessage, permalink }) => ({ position, status, errorMessage, permalink })) },
    { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function POST(request: Request, context: RouteContext<'/api/chains/[id]/publish'>) {
  const user = await getUser()
  if (!user) return bad('Sign in before publishing.', 401)
  const url = new URL(request.url)
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host
  const protocol = request.headers.get('x-forwarded-proto') ?? url.protocol.slice(0, -1)
  if (request.headers.get('origin') !== `${protocol}://${host}`) return bad('Invalid request origin.', 403)
  const { id } = await context.params
  const payload = input.safeParse(await request.json().catch(() => null))
  if (!payload.success || !z.uuid().safeParse(id).success) return bad('Invalid publish request.', 400)
  const { revision } = payload.data
  try {
    const result = await publishThreadChain(id, user.id, { revision: revision ? new Date(revision) : undefined, fromQueue: !revision })
    if (result.status === 'not_claimed') return bad('The chain changed or is already being published. Refresh before trying again.', 409)
    return GET(request, context)
  } catch {
    return bad('Could not confirm publishing. Check the queue before retrying.', 503)
  }
}