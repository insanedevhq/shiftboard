'use client'

import { useSyncExternalStore } from 'react'
import { cx } from '@/components/ui'

type Role = 'owner' | 'manager' | 'worker'

/** Three things worth trying for each demo role, in plain words. */
const STEPS: Record<Role, { lead: string; steps: [string, string][] }> = {
  manager: {
    lead: 'You plan the week for the café.',
    steps: [
      ['Decide a request', 'On the right, approve or reject a worker’s request to move a shift.'],
      ['Try to double-book', 'Below the board, add a shift for someone at a time they already work. The database refuses it.'],
      ['Fill a gap', 'Click a pink dashed OPEN shift and assign it to someone.'],
    ],
  },
  worker: {
    lead: 'You work the bar and pick your own shifts.',
    steps: [
      ['Take a shift', 'Click a pink dashed OPEN shift and press “Claim this shift”.'],
      ['Queue for one', 'Click a teammate’s shift and join its waitlist. If they give it back, it becomes yours automatically.'],
      ['Try to cheat', 'Open “Try to break it” and run the attacks: real API calls with your session. All of them are refused.'],
    ],
  },
  owner: {
    lead: 'You own the café and manage the people.',
    steps: [
      ['See who can do what', 'Open “Team”: a table of every action and which role may do it.'],
      ['Change a role', 'Make a worker a manager, or back. Nobody else can do this.'],
      ['Look for leaks', 'Open “Try to break it”: even as owner you can’t read another team’s data.'],
    ],
  },
}

const KEY = 'sb-guide-hidden'
const listeners = new Set<() => void>()
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
const read = () => localStorage.getItem(KEY) === '1'

export function DemoGuide({ role }: { role: Role }) {
  // Server render and first paint show the guide; a saved "Hide" applies after hydration.
  const hidden = useSyncExternalStore(subscribe, read, () => false)
  const toggle = (v: boolean) => {
    localStorage.setItem(KEY, v ? '1' : '0')
    listeners.forEach((l) => l())
  }
  const g = STEPS[role]

  if (hidden) {
    return (
      <button
        onClick={() => toggle(false)}
        className="cursor-pointer font-mono text-xs text-primary hover:underline underline-offset-4"
      >
        What to try? →
      </button>
    )
  }

  return (
    <div className="w-full border-t border-border/70 pt-3 pb-1">
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <p className="text-sm">
          <span className="font-semibold">What to try</span>
          <span className="text-muted-foreground"> · {g.lead}</span>
        </p>
        <button onClick={() => toggle(true)} className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
          Hide
        </button>
      </div>
      <ol className="grid gap-2 sm:grid-cols-3">
        {g.steps.map(([t, d], i) => (
          <li key={t} className={cx('flex gap-3 rounded-sm border border-border bg-card px-3 py-2.5')}>
            <span className="grid size-6 shrink-0 place-items-center rounded-sm border border-primary/50 font-mono text-xs text-primary">
              {i + 1}
            </span>
            <span className="text-[13px] leading-snug">
              <b className="font-semibold">{t}.</b> <span className="text-muted-foreground">{d}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
