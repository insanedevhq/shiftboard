import type { ComponentProps } from 'react'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type Variant = 'primary' | 'outline' | 'ghost' | 'danger'
export function buttonClass(variant: Variant = 'outline', size: 'sm' | 'md' = 'md') {
  return cx(
    'inline-flex items-center justify-center gap-1.5 rounded-sm border font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
    size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-9 px-3.5 text-sm',
    variant === 'primary' && 'border-primary bg-primary text-primary-foreground hover:opacity-90',
    variant === 'outline' && 'border-border bg-card hover:border-primary/60',
    variant === 'ghost' && 'border-transparent hover:bg-muted',
    variant === 'danger' && 'border-border bg-card text-danger hover:border-danger',
  )
}

export function Button({ variant, size, className, ...props }: ComponentProps<'button'> & { variant?: Variant; size?: 'sm' | 'md' }) {
  return <button {...props} className={cx(buttonClass(variant, size), className)} />
}

export const inputClass =
  'h-9 w-full rounded-sm border border-border bg-background px-2.5 text-sm outline-none focus:border-primary placeholder:text-muted-foreground'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input {...props} className={cx(inputClass, className)} />
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select {...props} className={cx(inputClass, 'pr-7', className)} />
}

export function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cx('mb-1 block text-xs text-muted-foreground', className)}>{children}</span>
}

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} className={cx('rounded-sm border border-border bg-card', className)} />
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{children}</h2>
      {aside}
    </div>
  )
}

const roleStyle = {
  owner: 'border-primary/50 text-primary',
  manager: 'border-mint/50 text-mint',
  worker: 'border-border text-muted-foreground',
} as const

export function RoleBadge({ role }: { role: keyof typeof roleStyle }) {
  return (
    <span className={cx('inline-flex h-5 items-center rounded-sm border px-1.5 font-mono text-[11px] uppercase tracking-wider', roleStyle[role])}>
      {role}
    </span>
  )
}

export { cx }
