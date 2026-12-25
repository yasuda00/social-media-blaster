import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { supabaseConfig } from '@/lib/supabase/config'

const independentAuth = new Set(['/api/oauth/threads/callback', '/api/cron/run', '/api/mcp', '/api/ai/thread'])

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  if (independentAuth.has(path) || /^\/api\/chains\/[^/]+\/publish$/.test(path)) return NextResponse.next()
  const isPublic = path === '/login' || path.startsWith('/auth/')
  let response = NextResponse.next({ request })
  const settings = supabaseConfig()
  const supabase = settings && createServerClient(settings.url, settings.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        for (const { name, value } of values) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of values) response.cookies.set(name, value, options)
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value)
      },
    },
  })
  const claims = supabase ? (await supabase.auth.getClaims()).data?.claims : null
  if (isPublic || claims?.sub) return response

  const redirect = NextResponse.redirect(new URL('/login', request.url), 303)
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie)
  redirect.headers.set('Cache-Control', 'private, no-store')
  return redirect
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\.ico$).*)'],
}
