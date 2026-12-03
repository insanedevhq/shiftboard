'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/components/ui'

export function TeamNav({ teamId }: { teamId: string }) {
  const path = usePathname()
  const base = `/t/${teamId}`
  const items = [
    { href: base, label: 'Schedule' },
    { href: `${base}/team`, label: 'Team' },
    { href: `${base}/security`, label: 'Try to break it' },
  ]
  return (
    <nav className="mx-auto flex max-w-7xl gap-5 overflow-x-auto px-4 [scrollbar-width:none] text-sm sm:px-6">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={cx(
            '-mb-px whitespace-nowrap border-b-2 pb-2.5',
            path === i.href ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  )
}
