import Link from 'next/link'

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 font-mono text-sm font-semibold tracking-tight">
      <span className="grid size-6 place-items-center rounded-sm bg-primary text-[11px] text-primary-foreground">sb</span>
      shiftboard
    </Link>
  )
}
