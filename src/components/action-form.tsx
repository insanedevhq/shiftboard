'use client'

import { useActionState, useEffect, useRef } from 'react'
import { useFormStatus } from 'react-dom'
import type { ActionState } from '@/lib/errors'
import { Button, cx } from '@/components/ui'

type Props = {
  action: (state: ActionState, form: FormData) => Promise<ActionState>
  children: React.ReactNode
  className?: string
  resetOnOk?: boolean
  showOk?: boolean
}

/** A form bound to a Server Action that shows the action's error/ok message inline. */
export function ActionForm({ action, children, className, resetOnOk, showOk = true }: Props) {
  const [state, formAction] = useActionState(action, {})
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (state.ok && resetOnOk) ref.current?.reset()
  }, [state, resetOnOk])
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      {state.error && <p className="mt-2 w-full text-xs text-danger" role="alert">{state.error}</p>}
      {showOk && state.ok && <p className="mt-2 w-full text-xs text-mint">{state.ok}</p>}
    </form>
  )
}

export function Submit({ children, variant = 'outline', size = 'sm', className }: { children: React.ReactNode; variant?: 'primary' | 'outline' | 'ghost' | 'danger'; size?: 'sm' | 'md'; className?: string }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant={variant} size={size} disabled={pending} className={cx(className)}>
      {pending ? '…' : children}
    </Button>
  )
}
