import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { io } from 'next/cache'
import { cookies } from 'next/headers'
import { supabaseConfig } from './config'

export async function createClient() {
  const jar = await cookies()
  const config = supabaseConfig()
  if (!config) return null
  // Runtime prefetch can resolve cookies before Supabase reads the clock.
  await io()
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try {
          for (const { name, value, options } of values) jar.set(name, value, options)
        } catch {
          // Server Components cannot write cookies; proxy.ts handles refreshes.
        }
      },
    },
  })
}
