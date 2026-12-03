'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button, Card, RoleBadge, cx } from '@/components/ui'

type Props = {
  role: 'owner' | 'manager' | 'worker'
  me: string
  teamId: string
  openShiftId: string | null
  otherUserId: string | null
  requestId: string | null
}

type Attack = {
  key: string
  title: string
  code: string
  allowedFor?: Props['role'][]
  run: () => Promise<{ data: unknown; error: { message: string; code?: string } | null }>
  verdict: (r: { data: unknown; error: unknown }) => 'blocked' | 'allowed'
}

/** Returned when the precondition is missing (e.g. no open shift right now): not a result either way. */
const SKIP = { data: '__skip__', error: null }

const emptyOrError = (r: { data: unknown; error: unknown }) =>
  r.error || (Array.isArray(r.data) && r.data.length === 0) ? 'blocked' : 'allowed'

export function Playground(p: Props) {
  const supabase = createClient()
  const [results, setResults] = useState<Record<string, { data: unknown; error: unknown; verdict: string }>>({})
  const [busy, setBusy] = useState<string | null>(null)

  const attacks: Attack[] = [
    {
      key: 'read-all',
      title: 'Read every team’s schedule',
      code: `supabase.from('shifts').select('team_id')  // no filter at all`,
      run: async () => {
        const r = await supabase.from('shifts').select('team_id')
        const teams = new Set((r.data ?? []).map((x) => x.team_id))
        return { data: { rows: r.data?.length ?? 0, distinct_teams: teams.size }, error: r.error }
      },
      verdict: (r) => ((r.data as { distinct_teams: number })?.distinct_teams <= 1 ? 'blocked' : 'allowed'),
    },
    {
      key: 'take-shift',
      title: 'Take an open shift with a direct UPDATE (skipping claim_shift)',
      code: `supabase.from('shifts').update({ assignee_id: me }).eq('id', openShiftId).select()`,
      allowedFor: ['owner', 'manager'],
      run: async () =>
        p.openShiftId
          ? supabase.from('shifts').update({ assignee_id: p.me }).eq('id', p.openShiftId).select('id, assignee_id')
          : SKIP,
      verdict: emptyOrError,
    },
    {
      key: 'promote',
      title: 'Promote myself to owner',
      code: `supabase.from('memberships').update({ role: 'owner' }).eq('user_id', me).select()`,
      run: async () =>
        supabase.from('memberships').update({ role: 'owner' }).eq('team_id', p.teamId).eq('user_id', p.me).select(),
      verdict: emptyOrError,
    },
    {
      key: 'approve',
      title: 'Approve a reschedule request by flipping its status',
      code: `supabase.from('reschedule_requests').update({ status: 'approved' }).eq('id', requestId)`,
      run: async () =>
        p.requestId
          ? supabase.from('reschedule_requests').update({ status: 'approved' }).eq('id', p.requestId).select()
          : SKIP,
      verdict: emptyOrError,
    },
    {
      key: 'waitlist',
      title: 'Put a teammate on a waitlist without asking',
      code: `supabase.from('waitlist').insert({ shift_id, user_id: teammate })`,
      run: async () =>
        p.openShiftId && p.otherUserId
          ? supabase
              .from('waitlist')
              .insert({ shift_id: p.openShiftId, team_id: p.teamId, user_id: p.otherUserId })
              .select()
          : SKIP,
      verdict: emptyOrError,
    },
    {
      key: 'forge',
      title: 'Forge an entry in the activity log',
      code: `supabase.from('activity').insert({ team_id, kind: 'request_approved' })`,
      // The typed client knows activity has no insert for us; cast to show the raw attempt.
      run: async () =>
        (
          supabase.from('activity') as unknown as {
            insert: (v: object) => {
              select: () => Promise<{ data: unknown; error: { message: string; code?: string } | null }>
            }
          }
        )
          .insert({ team_id: p.teamId, kind: 'request_approved' })
          .select(),
      verdict: emptyOrError,
    },
    {
      key: 'reset',
      title: 'Call the admin-only demo reset',
      code: `supabase.rpc('reset_demo')`,
      run: async () => supabase.rpc('reset_demo'),
      verdict: emptyOrError,
    },
  ]

  async function fire(a: Attack) {
    setBusy(a.key)
    try {
      const r = await a.run()
      setResults((s) => ({ ...s, [a.key]: { ...r, verdict: r.data === SKIP.data ? 'skipped' : a.verdict(r) } }))
    } finally {
      setBusy(null)
    }
  }

  const runnable = attacks.filter((a) => !a.allowedFor?.includes(p.role) && results[a.key]?.verdict !== 'skipped')
  async function fireAll() {
    for (const a of runnable) await fire(a)
  }
  const done = runnable.filter((a) => results[a.key])
  const blocked = done.filter((a) => results[a.key].verdict === 'blocked').length

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-3">
        {attacks.map((a, i) => {
          const allowed = a.allowedFor?.includes(p.role)
          const r = results[a.key]
          return (
            <Card
              key={a.key}
              className={cx(
                'p-4 transition-colors',
                r?.verdict === 'blocked' && 'border-mint/40',
                r?.verdict === 'allowed' && 'border-danger/60',
              )}
            >
              <div className="flex items-start gap-3">
                <span className="pt-0.5 font-mono text-xs text-muted-foreground">{String(i + 1).padStart(2, '0')}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-medium">{a.title}</h2>
                  <code className="mt-1.5 block whitespace-pre-wrap break-all rounded-sm bg-background/60 px-2 py-1.5 font-mono text-[11px] leading-relaxed text-muted-foreground">
                    {a.code}
                  </code>
                </div>
                {allowed ? (
                  <span className="w-28 shrink-0 text-right text-[11px] leading-snug text-mint">
                    Allowed for your role. Switch to worker to see it fail.
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant={r ? 'outline' : 'primary'}
                    onClick={() => fire(a)}
                    disabled={busy !== null}
                    className="shrink-0"
                  >
                    {busy === a.key ? '…' : r ? 'Again' : 'Try it'}
                  </Button>
                )}
              </div>
              {r && (
                <div className="mt-3 border-t border-border pt-3 pl-7">
                  <span
                    className={cx(
                      'font-mono text-xs uppercase tracking-widest',
                      r.verdict === 'blocked'
                        ? 'text-mint'
                        : r.verdict === 'skipped'
                          ? 'text-muted-foreground'
                          : 'text-danger',
                    )}
                  >
                    {r.verdict === 'blocked'
                      ? '✓ blocked by the database'
                      : r.verdict === 'skipped'
                        ? 'nothing to try on right now'
                        : '✗ went through'}
                  </span>
                  {r.verdict !== 'skipped' && (
                    <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] text-muted-foreground">
                      {JSON.stringify(r.error ?? r.data, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </Card>
          )
        })}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6">
        <Card className="p-4">
          <p className="flex items-center gap-2 text-sm">
            You are <RoleBadge role={p.role} />
          </p>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="font-mono text-4xl font-semibold tabular-nums text-mint">{blocked}</span>
            <span className="font-mono text-sm text-muted-foreground">/ {runnable.length} blocked</span>
          </div>
          <div className="mt-2 flex gap-1">
            {runnable.map((a) => (
              <span
                key={a.key}
                className={cx(
                  'h-1.5 flex-1 rounded-full',
                  !results[a.key] ? 'bg-muted' : results[a.key].verdict === 'blocked' ? 'bg-mint' : 'bg-danger',
                )}
              />
            ))}
          </div>
          <Button variant="primary" className="mt-4 w-full" onClick={fireAll} disabled={busy !== null}>
            {busy ? 'Running…' : done.length ? 'Run all again' : 'Run all attacks'}
          </Button>
        </Card>
        <Card className="p-4 text-sm text-muted-foreground">
          <p className="mb-2 font-mono text-[11px] uppercase tracking-widest">Why this works</p>
          <p>
            The browser only holds the public key and your session. Every request reaches Postgres as the{' '}
            <code className="font-mono text-xs text-foreground">authenticated</code> role with your user id, and
            row-level security decides row by row.
          </p>
          <p className="mt-2">
            Moves between states (claim, give back, approve) are{' '}
            <code className="font-mono text-xs text-foreground">security definer</code> functions that check the caller
            first. Plain updates for those columns aren&apos;t granted at all.
          </p>
        </Card>
      </aside>
    </div>
  )
}
