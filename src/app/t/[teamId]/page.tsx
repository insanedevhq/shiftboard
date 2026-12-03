import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getTeamContext } from '@/lib/dal'
import { dayKey, fmt, hours, weekOf } from '@/lib/time'
import { Avatar, Card, SectionTitle, buttonClass, cx } from '@/components/ui'
import { ShiftTile, type ShiftCtx, type ShiftView } from './shift-actions'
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
  const upcoming = shifts.filter((s) => new Date(s.starts_at).getTime() > now)
  const openCount = upcoming.filter((s) => !s.assignee_id).length
  const coverage = shifts.length ? Math.round((shifts.filter((s) => s.assignee_id).length / shifts.length) * 100) : 100
  const hoursBy = new Map<string, number>()
  for (const s of shifts) if (s.assignee_id) hoursBy.set(s.assignee_id, (hoursBy.get(s.assignee_id) ?? 0) + hours(s.starts_at, s.ends_at))
  const maxHours = Math.max(40, ...hoursBy.values())
  const shiftCtx: ShiftCtx = { teamId, me: user.id, isManager, members, tz }

  const stats = [
    isManager
      ? { label: 'shifts this week', value: shifts.length, tone: 'text-mint' }
      : { label: 'my hours', value: `${myHours}h`, tone: 'text-mint' },
    { label: 'open ahead', value: openCount, tone: openCount ? 'text-primary' : '' },
    { label: 'covered', value: `${coverage}%`, tone: '' },
    { label: isManager ? 'to decide' : 'my requests', value: requests.length, tone: requests.length ? 'text-primary' : '' },
  ]

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <section className="min-w-0">
        <div className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{team.name} · schedule</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{w.title}</h1>
          </div>
          <div className="flex gap-1 pb-0.5">
            <Link href={`?week=${w.prev}`} className={buttonClass('outline', 'sm')} aria-label="Previous week">←</Link>
            <Link href="?" className={buttonClass('outline', 'sm')}>Today</Link>
            <Link href={`?week=${w.next}`} className={buttonClass('outline', 'sm')} aria-label="Next week">→</Link>
          </div>
        </div>

        <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="bg-card px-4 py-3">
              <dt className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{s.label}</dt>
              <dd className={cx('mt-0.5 font-mono text-xl font-semibold tabular-nums', s.tone)}>{s.value}</dd>
            </div>
          ))}
        </dl>

        <div className="grid gap-px overflow-hidden rounded-sm border border-border bg-border md:grid-cols-7">
          {w.days.map((d) => {
            const list = byDay.get(d.key) ?? []
            const isToday = d.key === w.today
            const isPast = d.key < w.today
            return (
              <div key={d.key} className={cx('flex flex-col md:min-h-44', isToday ? 'bg-primary/[0.04]' : 'bg-card', isPast && 'max-md:hidden')}>
                <div className={cx('flex items-baseline justify-between border-t-2 px-2.5 pb-2 pt-2', isToday ? 'border-primary' : 'border-transparent')}>
                  <span className={cx('font-mono text-xs uppercase tracking-wider', isToday ? 'text-primary' : isPast ? 'text-muted-foreground' : 'text-foreground')}>
                    {d.label}
                  </span>
                  <span className={cx('text-xs', isToday ? 'text-primary' : 'text-muted-foreground')}>{isToday ? 'today' : d.date}</span>
                </div>
                <div className="flex flex-1 flex-col gap-1.5 px-1.5 pb-1.5">
                  {list.length === 0 && <p className="px-1 py-3 text-xs text-muted-foreground/70">No shifts</p>}
                  {list.map((s) => {
                    const view: ShiftView = {
                      id: s.id,
                      title: s.title,
                      time: `${fmt(s.starts_at, tz, 'HH:mm')}–${fmt(s.ends_at, tz, 'HH:mm')}`,
                      dayLabel: fmt(s.starts_at, tz, 'EEE d MMM'),
                      hours: hours(s.starts_at, s.ends_at),
                      startsAt: s.starts_at,
                      endsAt: s.ends_at,
                      assigneeId: s.assignee_id,
                      assigneeName: s.assignee?.full_name ?? null,
                      waitlist: s.waitlist.map((x) => ({ id: x.user_id, name: x.who?.full_name ?? '—' })),
                      past: new Date(s.ends_at).getTime() < now,
                      started: new Date(s.starts_at).getTime() <= now,
                      hasPendingRequest: pendingShiftIds.has(s.id),
                      note: s.note,
                    }
                    return <ShiftTile key={s.id} shift={view} ctx={shiftCtx} />
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {w.days.some((d) => d.key < w.today) && (
          <p className="mt-2 text-xs text-muted-foreground md:hidden">Earlier days of this week are hidden on small screens.</p>
        )}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-[1px] border border-dashed border-primary/70 bg-primary/10" /> open</span>
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-[1px] border border-mint/60 bg-mint/10" /> yours</span>
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-[1px] border border-border bg-background" /> taken</span>
          <span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-primary" /> move requested</span>
          <span className="ml-auto normal-case tracking-normal">Click a shift for details</span>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {isManager ? (
            <Card className="p-4">
              <SectionTitle>New shift</SectionTitle>
              <NewShiftForm teamId={teamId} members={members} defaultDate={w.today >= w.days[0].key && w.today <= w.days[6].key ? w.today : w.days[0].key} />
            </Card>
          ) : (
            <Card className="p-4">
              <SectionTitle>How it works for you</SectionTitle>
              <ol className="space-y-2.5 text-sm">
                {[
                  ['Open shifts', 'are dashed pink. Anyone in the team can claim one.'],
                  ['Want a taken shift?', 'Join its waitlist. If it is given back, #1 gets it automatically.'],
                  ['Changed plans?', 'Give a shift back up to 12 hours before it starts.'],
                  ['Other hours?', 'Ask to move it. A manager approves or rejects.'],
                ].map(([b, t], i) => (
                  <li key={b} className="flex gap-3">
                    <span className="font-mono text-xs text-primary">0{i + 1}</span>
                    <span className="text-muted-foreground">
                      <b className="font-medium text-foreground">{b}</b> {t}
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
          )}
          <Card className="p-4">
            <SectionTitle>Activity</SectionTitle>
            <ol className="relative space-y-3 text-sm before:absolute before:bottom-1 before:left-[3px] before:top-1 before:w-px before:bg-border">
              {(activityRes.data ?? []).map((a) => (
                <li key={a.id} className="relative flex gap-3 pl-4">
                  <span className={cx('absolute left-0 top-1.5 size-[7px] rounded-full', ACTIVITY[a.kind]?.dot ?? 'bg-muted-foreground')} />
                  <span className="min-w-0 flex-1">
                    <b className="font-medium">{a.actor?.full_name ?? 'Someone'}</b>{' '}
                    <span className="text-muted-foreground">{ACTIVITY[a.kind]?.text ?? a.kind}</span>
                    {a.shift && (
                      <span className="text-muted-foreground"> · {a.shift.title} {fmt(a.shift.starts_at, tz, 'EEE d')}</span>
                    )}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{fmt(a.created_at, tz, 'dd.MM HH:mm')}</span>
                </li>
              ))}
              {!activityRes.data?.length && <li className="pl-4 text-muted-foreground">Nothing yet</li>}
            </ol>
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
              <li key={r.id} className="rounded-sm border border-border bg-background/50 p-3 text-sm">
                <div className="flex items-center gap-2">
                  <Avatar name={r.who?.full_name ?? '?'} size="xs" />
                  <b className="font-medium">{r.who?.full_name}</b>
                  <span className="truncate text-muted-foreground">· {r.shift?.title}</span>
                </div>
                <div className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 font-mono text-xs">
                  <span className="text-muted-foreground">from</span>
                  <span className="text-muted-foreground line-through decoration-muted-foreground/60">
                    {r.shift && `${fmt(r.shift.starts_at, tz, 'EEE d HH:mm')}–${fmt(r.shift.ends_at, tz, 'HH:mm')}`}
                  </span>
                  <span className="text-muted-foreground">to</span>
                  <span className="text-primary">
                    {fmt(r.new_starts_at, tz, 'EEE d HH:mm')}–{fmt(r.new_ends_at, tz, 'HH:mm')}
                  </span>
                </div>
                {r.reason && <p className="mt-2 text-xs text-muted-foreground">“{r.reason}”</p>}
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
          <SectionTitle aside={<span className="font-mono text-xs text-mint">{myHours}h</span>}>My shifts this week</SectionTitle>
          {mine.length === 0 && <p className="text-sm text-muted-foreground">None this week.</p>}
          <ul className="space-y-1.5 text-sm">
            {mine.map((s) => {
              const done = new Date(s.ends_at).getTime() < now
              return (
                <li key={s.id} className={cx('flex justify-between gap-2', done && 'text-muted-foreground line-through decoration-border')}>
                  <span>{s.title}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {fmt(s.starts_at, tz, 'EEE HH:mm')}–{fmt(s.ends_at, tz, 'HH:mm')}
                  </span>
                </li>
              )
            })}
          </ul>
        </Card>

        <Card className="p-4">
          <SectionTitle aside={<span className="font-mono text-xs text-muted-foreground">{members.length}</span>}>Crew this week</SectionTitle>
          <ul className="space-y-2.5 text-sm">
            {members.map((m) => {
              const h = hoursBy.get(m.id) ?? 0
              return (
                <li key={m.id} className="flex items-center gap-2.5">
                  <Avatar name={m.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={cx('truncate', m.id === user.id && 'text-primary')}>{m.name}</span>
                      <span className="font-mono text-xs text-muted-foreground">{h}h</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                        <div className={cx('h-full rounded-full', m.id === user.id ? 'bg-primary' : 'bg-mint/70')} style={{ width: `${(h / maxHours) * 100}%` }} />
                      </div>
                      <span className="w-14 text-right font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{m.role}</span>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      </aside>
    </div>
  )
}

const ACTIVITY: Record<string, { text: string; dot: string }> = {
  shift_claimed: { text: 'claimed', dot: 'bg-mint' },
  shift_released: { text: 'gave back', dot: 'bg-muted-foreground' },
  waitlist_promoted: { text: 'got a shift from the waitlist', dot: 'bg-primary' },
  request_approved: { text: 'approved a move', dot: 'bg-mint' },
  request_rejected: { text: 'rejected a move', dot: 'bg-danger' },
  demo_reset: { text: 'reset the demo', dot: 'bg-border' },
}
