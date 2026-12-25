import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  const client = await createClient()
  const result = code && client ? await client.auth.exchangeCodeForSession(code) : null
  const path = result && !result.error ? '/composer' : '/login?error=callback'
  return NextResponse.redirect(new URL(path, request.url), { headers: { 'Cache-Control': 'private, no-store' } })
}
