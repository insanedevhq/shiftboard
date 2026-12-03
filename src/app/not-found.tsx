import Link from 'next/link'
import { buttonClass } from '@/components/ui'

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">404</p>
      <h1 className="mt-2 text-2xl font-bold">Not here, or not yours to see</h1>
      <p className="mt-2 text-sm text-muted-foreground">For teams, RLS doesn&apos;t reveal which one, and that&apos;s the point.</p>
      <Link href="/app" className={buttonClass('outline') + ' mt-6'}>Back to my teams</Link>
    </div>
  )
}
