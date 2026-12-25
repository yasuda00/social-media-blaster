import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/supabase/auth'
import { buildThreadsAuthUrl } from '@/lib/threads-api'
import { stateCookie, stateOptions } from '../state'

export async function GET() {
  const user = await requireUser()
  const state = randomBytes(32).toString('hex')
  try {
    const url = buildThreadsAuthUrl(state)
    const response = NextResponse.redirect(url)
    response.cookies.set(stateCookie, `${user.id}:${state}`, { ...stateOptions, secure: new URL(url.searchParams.get('redirect_uri')!).protocol === 'https:' })
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  } catch {
    return new NextResponse(null, { status: 303, headers: { Location: '/settings?error=config', 'Cache-Control': 'private, no-store' } })
  }
}
