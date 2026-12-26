import type { Metadata } from 'next'
import { ThemeProvider } from 'next-themes'
import { Toaster } from 'sonner'
import './globals.css'

export const metadata: Metadata = {
  title: 'Threads Studio',
  description: 'A private workspace for drafting Meta Threads chains.',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return <html lang="en" className="h-full antialiased" suppressHydrationWarning><body className="min-h-full"><ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>{children}<Toaster /></ThemeProvider></body></html>
}
