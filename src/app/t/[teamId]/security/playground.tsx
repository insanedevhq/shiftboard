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
          : { data: 'no open shift right now', error: null },
      verdict: emptyOrError,
    },
    {
      key: 'promote',
      title: 'Promote myself to owner',
      code: `supabase.from('memberships').update({ role: 'owner' }).eq('user_id', me).select()`,
      run: async () => supabase.from('memberships').update({ role: 'owner' }).eq('team_id', p.teamId).eq('user_id', p.me).select(),
      verdict: emptyOrError,
    },
    {
      key: 'approve',
      title: 'Approve a reschedule request by flipping its status',
      code: `supabase.from('reschedule_requests').update({ status: 'approved' }).eq('id', requestId)`,
      run: async () =>
        p.requestId
          ? supabase.from('reschedule_requests').update({ status: 'approved' }).eq('id', p.requestId).select()
          : { data: 'no pending request visible to you', error: null },
      verdict: emptyOrError,
    },
    {
      key: 'waitlist',
      title: 'Put a teammate on a waitlist without asking',
      code: `supabase.from('waitlist').insert({ shift_id, user_id: teammate })`,
      run: async () =>
        p.openShiftId && p.otherUserId
          ? supabase.from('waitlist').insert({ shift_id: p.openShiftId, team_id: p.teamId, user_id: p.otherUserId }).select()
          : { data: 'nothing to try on', error: null },
      verdict: emptyOrError,
    },
    {
      key: 'forge',
      title: 'Forge an entry in the activity log',
      code: `supabase.from('activity').insert({ team_id, kind: 'request_approved' })`,
      // The typed client knows activity has no insert for us; cast to show the raw attempt.
      run: async () =>
        (supabase.from('activity') as unknown as { insert: (v: object) => { select: () => Promise<{ data: unknown; error: { message: string; code?: string } | null }> } })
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
      setResults((s) => ({ ...s, [a.key]: { ...r, verdict: a.verdict(r) } }))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mt-6 space-y-3">
      <p className="flex items-center gap-2 text-sm">
        You are <RoleBadge role={p.role} />
      </p>
      {attacks.map((a) => {
        const allowed = a.allowedFor?.includes(p.role)
        const r = results[a.key]
        return (
          <Card key={a.key} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="font-medium">{a.title}</h2>
                <code className="mt-1 block overflow-x-auto whitespace-pre font-mono text-xs text-muted-foreground">{a.code}</code>
              </div>
              {allowed ? (
                <span className="max-w-48 text-xs text-mint">Your role is allowed to do this, so it&apos;s skipped. Switch to worker to see it fail.</span>
              ) : (
                <Button size="sm" variant="primary" onClick={() => fire(a)} disabled={busy === a.key}>
                  {busy === a.key ? '…' : 'Try it'}
                </Button>
              )}
            </div>
            {r && (
              <div className="mt-3 border-t border-border pt-3">
                <span className={cx('font-mono text-xs uppercase tracking-widest', r.verdict === 'blocked' ? 'text-mint' : 'text-danger')}>
                  {r.verdict === 'blocked' ? '✓ blocked by the database' : '✗ went through'}
                </span>
                <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-muted-foreground">
                  {JSON.stringify(r.error ?? r.data, null, 2)}
                </pre>
              </div>
            )}
          </Card>
        )
      })}
    </div>
  )
}
