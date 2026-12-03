import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getTeamContext } from '@/lib/dal'
import { dayKey, fmt, hours, weekOf } from '@/lib/time'
import { Card, SectionTitle, buttonClass, cx } from '@/components/ui'
import { ShiftActions, type ShiftCtx, type ShiftView } from './shift-actions'
import { NewShiftForm, RequestDecision, CancelRequest } from './forms'

export default async function SchedulePage({ params, searchParams }: PageProps<'/t/[teamId]'>) {
  const { teamId } = await params
  const { week } = await searchParams
  const ctx = await getTeamContext(teamId)
  const { team, user, isManager } = ctx
  const tz = team.timezone
  const w = weekOf(tz, typeof week === 'string' ? week : null)
  const supabase = await createClient()

  // Same queries for every role. What comes back is decided by RLS:
  // e.g. a worker gets only their own reschedule requests, a manager all.
  const [shiftsRes, membersRes, requestsRes, activityRes] = await Promise.all([
    supabase
      .from('shifts')
      .select('id, title, starts_at, ends_at, note, assignee_id, assignee:profiles!shifts_assignee_id_fkey(full_name), waitlist(user_id, created_at, who:profiles!waitlist_user_id_fkey(full_name))')
      .eq('team_id', teamId)
      .gte('starts_at', w.start)
      .lt('starts_at', w.end)
      .order('starts_at')
      .order('created_at', { referencedTable: 'waitlist' }),
    supabase.from('memberships').select('user_id, role, profile:profiles!memberships_user_id_fkey(full_name)').eq('team_id', teamId),
    supabase
      .from('reschedule_requests')
      .select('id, status, reason, new_starts_at, new_ends_at, created_at, requested_by, who:profiles!reschedule_requests_requested_by_fkey(full_name), shift:shifts(id, title, starts_at, ends_at)')
      .eq('team_id', teamId)
      .eq('status', 'pending')
      .order('created_at'),
    supabase
      .from('activity')
      .select('id, kind, created_at, actor:profiles!activity_actor_id_fkey(full_name), shift:shifts(title, starts_at)')
      .eq('team_id', teamId)
      .order('created_at', { ascending: false })
      .limit(8),
  ])

  // RLS hides rows, it doesn't error. An error here is a bug (bad embed, schema drift),
  // so fail loudly instead of rendering an empty week.
  const failed = [shiftsRes, membersRes, requestsRes, activityRes].find((r) => r.error)
  if (failed?.error) throw new Error(`Schedule query failed: ${failed.error.message}`)

  const shifts = shiftsRes.data ?? []
  const members = (membersRes.data ?? []).map((m) => ({ id: m.user_id, role: m.role, name: m.profile?.full_name ?? '—' }))
  const requests = requestsRes.data ?? []
  const pendingShiftIds = new Set(requests.map((r) => r.shift?.id))
  const now = w.now

  const byDay = new Map<string, typeof shifts>()
  for (const s of shifts) {
    const k = dayKey(s.starts_at, tz)
    byDay.set(k, [...(byDay.get(k) ?? []), s])
  }

  const mine = shifts.filter((s) => s.assignee_id === user.id)
  const myHours = mine.reduce((sum, s) => sum + hours(s.starts_at, s.ends_at), 0)
  const openCount = shifts.filter((s) => !s.assignee_id && new Date(s.starts_at).getTime() > now).length

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <section>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold tracking-tight">{w.title}</h1>
          <div className="flex gap-1">
            <Link href={`?week=${w.prev}`} className={buttonClass('outline', 'sm')} aria-label="Previous week">←</Link>
            <Link href="?" className={buttonClass('outline', 'sm')}>Today</Link>
            <Link href={`?week=${w.next}`} className={buttonClass('outline', 'sm')} aria-label="Next week">→</Link>
          </div>
          <div className="ml-auto flex gap-4 font-mono text-xs text-muted-foreground">
            <span>
              <b className="text-foreground">{myHours}</b>h mine
            </span>
            <span>
              <b className="text-primary">{openCount}</b> open
            </span>
          </div>
        </div>

        <div className="grid gap-px overflow-hidden rounded-sm border border-border bg-border md:grid-cols-7">
          {w.days.map((d) => {
            const list = byDay.get(d.key) ?? []
            const isToday = d.key === w.today
            return (
              <div key={d.key} className="flex min-h-40 flex-col bg-card">
                <div className={cx('flex items-baseline justify-between px-2.5 py-2', isToday && 'text-primary')}>
                  <span className="font-mono text-xs uppercase tracking-wider">{d.label}</span>
                  <span className="text-xs text-muted-foreground">{d.date}</span>
                </div>
                <div className="flex flex-1 flex-col gap-1.5 px-1.5 pb-1.5">
                  {list.length === 0 && <p className="px-1 py-3 text-xs text-muted-foreground/70">No shifts</p>}
                  {list.map((s) => {
                    const past = new Date(s.ends_at).getTime() < now
                    const view: ShiftView = {
                      id: s.id,
                      title: s.title,
                      time: `${fmt(s.starts_at, tz, 'HH:mm')}–${fmt(s.ends_at, tz, 'HH:mm')}`,
                      startsAt: s.starts_at,
                      endsAt: s.ends_at,
                      assigneeId: s.assignee_id,
                      assigneeName: s.assignee?.full_name ?? null,
                      waitlist: s.waitlist.map((x) => ({ id: x.user_id, name: x.who?.full_name ?? '—' })),
                      past,
                      started: new Date(s.starts_at).getTime() <= now,
                      hasPendingRequest: pendingShiftIds.has(s.id),
                      note: s.note,
                    }
                    return <ShiftCard key={s.id} shift={view} ctx={{ teamId, me: user.id, isManager, members, tz }} />
                  })}
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1fr]">
          {isManager ? (
            <Card className="p-4">
              <SectionTitle>New shift</SectionTitle>
              <NewShiftForm teamId={teamId} members={members} defaultDate={w.today >= w.days[0].key && w.today <= w.days[6].key ? w.today : w.days[0].key} />
            </Card>
          ) : (
            <Card className="p-4">
              <SectionTitle>How it works for you</SectionTitle>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                <li>Open shifts (pink) can be claimed by anyone in the team.</li>
                <li>Taken shift you want? Join its waitlist. If the person releases it, it&apos;s yours automatically.</li>
                <li>You can give a shift back up to 12 hours before it starts.</li>
                <li>Need other hours? Ask to move it, a manager approves.</li>
              </ul>
            </Card>
          )}
          <Card className="p-4">
            <SectionTitle>Activity</SectionTitle>
            <ul className="space-y-2 text-sm">
              {(activityRes.data ?? []).map((a) => (
                <li key={a.id} className="flex gap-2">
                  <span className="mt-0.5 font-mono text-[11px] text-muted-foreground">{fmt(a.created_at, tz, 'dd.MM HH:mm')}</span>
                  <span>
                    <b className="font-medium">{a.actor?.full_name ?? 'Someone'}</b>{' '}
                    <span className="text-muted-foreground">{ACTIVITY[a.kind] ?? a.kind}</span>
                    {a.shift && (
                      <span className="text-muted-foreground"> · {a.shift.title} {fmt(a.shift.starts_at, tz, 'EEE d')}</span>
                    )}
                  </span>
                </li>
              ))}
              {!activityRes.data?.length && <li className="text-muted-foreground">Nothing yet</li>}
            </ul>
          </Card>
        </div>
      </section>

      <aside className="space-y-6">
        <Card className="p-4">
          <SectionTitle aside={<span className="font-mono text-xs text-primary">{requests.length}</span>}>
            {isManager ? 'Requests to decide' : 'My requests'}
          </SectionTitle>
          {requests.length === 0 && <p className="text-sm text-muted-foreground">{isManager ? 'All clear.' : 'No pending requests.'}</p>}
          <ul className="space-y-3">
            {requests.map((r) => (
              <li key={r.id} className="border-l-2 border-primary/60 pl-3 text-sm">
                <p>
                  <b className="font-medium">{r.who?.full_name}</b> · {r.shift?.title}
                </p>
                <p className="font-mono text-xs text-muted-foreground">
                  {r.shift && `${fmt(r.shift.starts_at, tz, 'EEE d HH:mm')}`} → {fmt(r.new_starts_at, tz, 'EEE d HH:mm')}–{fmt(r.new_ends_at, tz, 'HH:mm')}
                </p>
                {r.reason && <p className="mt-0.5 text-xs text-muted-foreground">“{r.reason}”</p>}
                {isManager ? (
                  <RequestDecision teamId={teamId} requestId={r.id} />
                ) : (
                  r.requested_by === user.id && <CancelRequest teamId={teamId} requestId={r.id} />
                )}
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-4">
          <SectionTitle>My shifts this week</SectionTitle>
          {mine.length === 0 && <p className="text-sm text-muted-foreground">None this week.</p>}
          <ul className="space-y-1.5 text-sm">
            {mine.map((s) => (
              <li key={s.id} className="flex justify-between gap-2">
                <span>{s.title}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {fmt(s.starts_at, tz, 'EEE HH:mm')}–{fmt(s.ends_at, tz, 'HH:mm')}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-4">
          <SectionTitle>Crew</SectionTitle>
          <ul className="space-y-1.5 text-sm">
            {members.map((m) => {
              const h = shifts.filter((s) => s.assignee_id === m.id).reduce((t, s) => t + hours(s.starts_at, s.ends_at), 0)
              return (
                <li key={m.id} className="flex items-center justify-between gap-2">
                  <span className={cx(m.id === user.id && 'text-primary')}>{m.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {m.role} · {h}h
                  </span>
                </li>
              )
            })}
          </ul>
        </Card>
      </aside>
    </div>
  )
}

const ACTIVITY: Record<string, string> = {
  shift_claimed: 'claimed',
  shift_released: 'released',
  waitlist_promoted: 'got a shift from the waitlist',
  request_approved: 'approved a move',
  request_rejected: 'rejected a move',
  demo_reset: 'reset the demo',
}

function ShiftCard({ shift: s, ctx }: { shift: ShiftView; ctx: ShiftCtx }) {
  const me = ctx.me
  const open = !s.assigneeId
  const mine = s.assigneeId === me
  return (
    <div
      className={cx(
        'rounded-sm border px-2 py-1.5 text-xs',
        s.past ? 'border-border/60 opacity-50' : open ? 'border-dashed border-primary/70 bg-primary/5' : mine ? 'border-mint/60 bg-mint/5' : 'border-border bg-background',
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-mono text-[11px]">{s.time}</span>
        {s.hasPendingRequest && <span title="Move requested" className="size-1.5 rounded-full bg-primary" />}
      </div>
      <p className="mt-0.5 truncate font-medium">{s.title}</p>
      <p className={cx('truncate', open ? 'text-primary' : mine ? 'text-mint' : 'text-muted-foreground')}>
        {open ? 'Open' : mine ? 'You' : s.assigneeName}
      </p>
      {s.waitlist.length > 0 && (
        <p className="truncate text-[11px] text-muted-foreground" title={s.waitlist.map((x) => x.name).join(', ')}>
          +{s.waitlist.length} waiting
        </p>
      )}
      {s.note && <p className="truncate text-[11px] text-muted-foreground">{s.note}</p>}
      {!s.past && <ShiftActions shift={s} ctx={ctx} />}
    </div>
  )
}
