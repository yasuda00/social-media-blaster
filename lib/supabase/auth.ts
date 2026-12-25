import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from './server'

export const requireUser = cache(async () => {
  const supabase = await createClient()
  const { data } = (await supabase?.auth.getUser()) ?? {}
  if (!data?.user) redirect('/login')
  return data.user
})
