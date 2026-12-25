import { timingSafeEqual } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { encryptToken } from '@/lib/crypto'
import { threadsAccounts } from '@/lib/db/schema'
import { createClient } from '@/lib/supabase/server'
import { exchangeCodeForLongLivedToken, getThreadsProfile } from '@/lib/threads-api'
import { stateCookie, stateOptions } from '../state'

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const user = (await supabase?.auth.getUser())?.data.user
  const { searchParams } = request.nextUrl
  const finish = (path: string) => {
    const response = new NextResponse(null, { status: 303, headers: { Location: path } })
    response.cookies.set(stateCookie, '', { ...stateOptions, maxAge: 0, secure: request.nextUrl.protocol === 'https:' })
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  if (!user) return finish('/login')
  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const stored = request.cookies.get(stateCookie)?.value
  const expected = Buffer.from(stored ?? '')
  const supplied = Buffer.from(`${user.id}:${state ?? ''}`)
  if (!state || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return finish('/settings?error=state')
  if (!code || searchParams.has('error')) return finish('/settings?error=denied')

  try {
    const { access_token, expires_in } = await exchangeCodeForLongLivedToken(code)
    const tokenExpiresAt = new Date(Date.now() + expires_in * 1000)
    const profile = await getThreadsProfile(access_token)
    const { db } = await import('@/lib/db')
    const fields = {
      username: profile.username, avatarUrl: profile.threads_profile_picture_url ?? null,
      encryptedAccessToken: encryptToken(access_token), tokenExpiresAt, updatedAt: new Date(),
    }
    await db.insert(threadsAccounts).values({ userId: user.id, threadsUserId: profile.id, ...fields })
      .onConflictDoUpdate({ target: [threadsAccounts.userId, threadsAccounts.threadsUserId], set: fields })
    return finish('/settings?connected=1')
  } catch {
    return finish('/settings?error=exchange')
  }
}
