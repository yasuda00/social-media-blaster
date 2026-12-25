import type { Metadata } from 'next'
import { Toaster } from 'sonner'
import './globals.css'

export const metadata: Metadata = {
  title: 'Threads Studio',
  description: 'A private workspace for drafting Meta Threads chains.',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return <html lang="en" className="h-full antialiased"><body className="min-h-full">{children}<Toaster /></body></html>
}
