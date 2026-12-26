import { Suspense } from 'react'
import { AtSign, CalendarClock, ListTree, Send } from 'lucide-react'
import { ModeToggle } from '@/components/mode-toggle'
import { supabaseConfig } from '@/lib/supabase/config'
import { LoginForm } from './login-form'

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section className="flex min-h-dvh flex-col gap-4 p-6 md:p-10 lg:min-h-0">
        <div className="flex items-center justify-between gap-2 font-medium">
          <div className="flex items-center gap-2"><span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground"><AtSign className="size-4" /></span>Threads Studio</div>
          <ModeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center py-16">
          <div className="w-full max-w-xs">
            <div className="mb-6 text-center">
              <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
              <p className="mt-2 text-sm text-muted-foreground">Sign in to continue to your private workspace.</p>
            </div>
            <Suspense><LoginForm configured={!!supabaseConfig()} /></Suspense>
          </div>
        </div>
      </section>
      <aside className="hidden flex-col justify-between bg-muted p-10 lg:flex xl:p-16">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><AtSign className="size-4" /> Threads Studio</div>
        <div className="max-w-lg">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">Your ideas, ready for Threads.</h2>
          <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground">A private workspace to take a thought from first draft to published thread.</p>
          <ul className="mt-10 space-y-6">
            <li className="flex gap-4"><ListTree className="mt-0.5 size-5 shrink-0" /><div><h3 className="font-medium">Write in sequence</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">Draft and refine your Threads chains in one place.</p></div></li>
            <li className="flex gap-4"><CalendarClock className="mt-0.5 size-5 shrink-0" /><div><h3 className="font-medium">Plan ahead</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">Schedule your posts for the right time.</p></div></li>
            <li className="flex gap-4"><Send className="mt-0.5 size-5 shrink-0" /><div><h3 className="font-medium">Publish to Threads</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">Connect your account and publish your chain.</p></div></li>
          </ul>
        </div>
        <p className="text-sm text-muted-foreground">A little more space for your next idea.</p>
      </aside>
    </main>
  )
}
