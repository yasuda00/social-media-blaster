"use client"

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export function QueueRealtime({ userId }: { userId: string }) {
  const router = useRouter()

  useEffect(() => {
    const client = createClient()
    let refreshTimer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      clearTimeout(refreshTimer)
      refreshTimer = setTimeout(() => router.refresh(), 300)
    }
    const channel = client?.channel('queue')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'thread_chains', filter: `user_id=eq.${userId}` }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'thread_chains', filter: `user_id=eq.${userId}` }, refresh)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'thread_items' }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'thread_items' }, refresh)
      .subscribe((status) => { if (status === 'SUBSCRIBED') refresh() })
    const interval = setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(refreshTimer)
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
      if (client && channel) void client.removeChannel(channel)
    }
  }, [router, userId])

  return null
}
