import { Skeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <p role="status" className="sr-only">Loading page…</p>
      <div aria-hidden="true" className="space-y-5">
        <Skeleton className="h-9 w-40 bg-foreground/10 motion-reduce:animate-none" />
        <Skeleton className="h-32 w-full bg-foreground/10 motion-reduce:animate-none" />
      </div>
    </div>
  )
}
