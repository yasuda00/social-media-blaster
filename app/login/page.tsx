import { Suspense } from 'react'
import { AtSign } from 'lucide-react'
import { supabaseConfig } from '@/lib/supabase/config'
import { LoginForm } from './login-form'

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 px-5 py-12">
      <section className="w-full max-w-sm rounded-3xl border bg-card p-8 shadow-sm">
        <div className="mb-7 flex items-center gap-2 text-sm font-semibold"><AtSign size={18} /> Threads Studio</div>
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-2 mb-6 text-sm text-muted-foreground">Pick up where you left off in your private workspace.</p>
        <Suspense><LoginForm configured={!!supabaseConfig()} /></Suspense>
      </section>
    </main>
  )
}
