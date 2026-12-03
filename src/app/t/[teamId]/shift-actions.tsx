'use client'

import { useRef } from 'react'
import { ActionForm, Submit } from '@/components/action-form'
import { Avatar, Input, Select, cx } from '@/components/ui'
import { claimShift, assignShift, deleteShift, joinWaitlist, leaveWaitlist, releaseShift, requestMove } from './actions'

export type ShiftView = {
  id: string
  title: string
  time: string
  dayLabel: string
  hours: number
  startsAt: string
  endsAt: string
  assigneeId: string | null
  assigneeName: string | null
  waitlist: { id: string; name: string }[]
  past: boolean
  started: boolean
  hasPendingRequest: boolean
  note: string | null
}

export type ShiftCtx = {
  teamId: string
  me: string
  isManager: boolean
  members: { id: string; name: string; role: string }[]
  tz: string
}

type Status = 'past' | 'live' | 'open' | 'mine' | 'taken'

function statusOf(s: ShiftView, me: string): Status {
  if (s.past) return 'past'
  if (s.started) return 'live'
  if (!s.assigneeId) return 'open'
  return s.assigneeId === me ? 'mine' : 'taken'
}

const tileStyle: Record<Status, string> = {
  past: 'border-border/50 bg-transparent opacity-45 hover:opacity-80',
  live: 'border-mint/40 bg-mint/[0.06]',
  open: 'border-dashed border-primary/70 bg-primary/[0.06] hover:bg-primary/[0.11]',
  mine: 'border-mint/60 bg-mint/[0.07] hover:bg-mint/[0.12]',
  taken: 'border-border bg-background hover:border-muted-foreground/50',
}

/** One shift on the board. Clicking opens the detail dialog with what you may do. */
export function ShiftTile({ shift: s, ctx }: { shift: ShiftView; ctx: ShiftCtx }) {
  const ref = useRef<HTMLDialogElement>(null)
  const status = statusOf(s, ctx.me)
  const myPlace = s.waitlist.findIndex((w) => w.id === ctx.me)

  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className={cx('group w-full cursor-pointer rounded-sm border px-2 py-1.5 text-left text-xs transition-colors', tileStyle[status])}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground group-hover:text-foreground">{s.time}</span>
          <span className="flex items-center gap-1">
            {s.hasPendingRequest && <span title="Move requested" className="size-1.5 rounded-full bg-primary" />}
            {status === 'live' && <span title="In progress" className="size-1.5 animate-pulse rounded-full bg-mint" />}
          </span>
        </div>
        <p className="mt-0.5 truncate font-medium">{s.title}</p>
        <div className="mt-1 flex items-center gap-1.5">
          {s.assigneeId ? (
            <>
              <Avatar name={s.assigneeName ?? '?'} size="xs" />
              <span className={cx('truncate', s.assigneeId === ctx.me && !s.past ? 'text-mint' : 'text-muted-foreground')}>
                {s.assigneeId === ctx.me ? 'You' : s.assigneeName}
              </span>
            </>
          ) : (
            <span className="font-mono text-[10px] uppercase tracking-wider text-primary">
              {s.past ? 'Unfilled' : status === 'live' ? 'Uncovered' : 'Open · claim'}
            </span>
          )}
        </div>
        {(s.waitlist.length > 0 || s.note) && (
          <div className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
            {s.waitlist.length > 0 && (
              <p className={cx('truncate', myPlace >= 0 && 'text-primary')}>
                {myPlace >= 0 ? `You're #${myPlace + 1} in line` : `+${s.waitlist.length} waiting`}
              </p>
            )}
            {s.note && <p className="truncate">{s.note}</p>}
          </div>
        )}
      </button>

      <dialog
        ref={ref}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-sm border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <ShiftDetail shift={s} ctx={ctx} status={status} onClose={() => ref.current?.close()} />
      </dialog>
    </>
  )
}

const statusLabel: Record<Status, string> = {
  past: 'Finished',
  live: 'In progress',
  open: 'Open',
  mine: 'Yours',
  taken: 'Taken',
}

function ShiftDetail({ shift: s, ctx, status, onClose }: { shift: ShiftView; ctx: ShiftCtx; status: Status; onClose: () => void }) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
            {s.dayLabel} · {s.time} · {s.hours}h
          </p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">{s.title}</h3>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cx(
              'rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider',
              status === 'open' ? 'border-primary/60 text-primary' : status === 'mine' || status === 'live' ? 'border-mint/60 text-mint' : 'border-border text-muted-foreground',
            )}
          >
            {statusLabel[status]}
          </span>
          <button type="button" onClick={onClose} aria-label="Close" className="cursor-pointer px-1 text-lg leading-none text-muted-foreground hover:text-foreground">
            ×
          </button>
        </div>
      </div>

      <div className="space-y-4 px-5 py-4 text-sm">
        <div className="flex items-center gap-2.5">
          {s.assigneeId ? (
            <>
              <Avatar name={s.assigneeName ?? '?'} />
              <div>
                <p className="font-medium">{s.assigneeId === ctx.me ? `${s.assigneeName} (you)` : s.assigneeName}</p>
                <p className="text-xs text-muted-foreground">Assigned</p>
              </div>
            </>
          ) : (
            <p className="text-muted-foreground">Nobody has this shift yet. First to claim it gets it.</p>
          )}
        </div>

        {s.note && <p className="border-l-2 border-border pl-3 text-muted-foreground">{s.note}</p>}

        {s.hasPendingRequest && (
          <p className="flex items-center gap-2 text-xs text-primary">
            <span className="size-1.5 rounded-full bg-primary" /> A move request is waiting for a manager.
          </p>
        )}

        {s.waitlist.length > 0 && (
          <div>
            <p className="mb-1.5 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Waitlist</p>
            <ol className="space-y-1">
              {s.waitlist.map((w, i) => (
                <li key={w.id} className="flex items-center gap-2">
                  <span className="w-4 font-mono text-xs text-muted-foreground">{i + 1}</span>
                  <Avatar name={w.name} size="xs" />
                  <span className={cx(w.id === ctx.me && 'text-primary')}>{w.id === ctx.me ? 'You' : w.name}</span>
                </li>
              ))}
            </ol>
            <p className="mt-1.5 text-xs text-muted-foreground">If the shift is given back, #1 gets it automatically (a database trigger does it).</p>
          </div>
        )}
      </div>

      <ShiftActions shift={s} ctx={ctx} />
    </div>
  )
}

function Hidden({ teamId, shiftId }: { teamId: string; shiftId: string }) {
  return (
    <>
      <input type="hidden" name="teamId" value={teamId} />
      <input type="hidden" name="shiftId" value={shiftId} />
    </>
  )
}

/** Local wall-clock value for <input type="datetime-local"> in the team zone. */
function toLocalInput(iso: string, tz: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const get = (t: string) => parts.find((p) => p.type === t)?.value
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

/**
 * Buttons depend on the role only to keep the UI tidy. The server actions and
 * the database check everything again; the "Try to break it" page shows that.
 */
function ShiftActions({ shift: s, ctx }: { shift: ShiftView; ctx: ShiftCtx }) {
  const mine = s.assigneeId === ctx.me
  const onWaitlist = s.waitlist.some((w) => w.id === ctx.me)
  const open = !s.started

  if (s.past && !ctx.isManager) return <Footer>This shift is over. Nothing to change.</Footer>
  if (!open && !ctx.isManager) return <Footer>Already started. Ask a manager if something is wrong.</Footer>

  return (
    <div className="space-y-3 border-t border-border bg-background/40 px-5 py-4">
      {open && !s.assigneeId && (
        <ActionForm action={claimShift}>
          <Hidden teamId={ctx.teamId} shiftId={s.id} />
          <Submit variant="primary" size="md" className="w-full">
            Claim this shift
          </Submit>
        </ActionForm>
      )}

      {open && s.assigneeId && !mine && (
        <ActionForm action={onWaitlist ? leaveWaitlist : joinWaitlist}>
          <Hidden teamId={ctx.teamId} shiftId={s.id} />
          <Submit variant={onWaitlist ? 'outline' : 'primary'} size="md" className="w-full">
            {onWaitlist ? 'Leave the waitlist' : 'Join the waitlist'}
          </Submit>
        </ActionForm>
      )}

      {open && mine && (
        <>
          <ActionForm action={releaseShift}>
            <Hidden teamId={ctx.teamId} shiftId={s.id} />
            <Submit size="md" className="w-full">
              Give it back{s.waitlist.length > 0 ? ` (goes to ${s.waitlist[0].name})` : ''}
            </Submit>
          </ActionForm>
          {!s.hasPendingRequest && (
            <ActionForm action={requestMove} className="space-y-2">
              <Hidden teamId={ctx.teamId} shiftId={s.id} />
              <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Ask to move it</p>
              <div className="grid grid-cols-2 gap-2">
                <Input type="datetime-local" name="from" aria-label="New start" defaultValue={toLocalInput(s.startsAt, ctx.tz)} className="px-2 text-xs" required />
                <Input type="datetime-local" name="to" aria-label="New end" defaultValue={toLocalInput(s.endsAt, ctx.tz)} className="px-2 text-xs" required />
              </div>
              <Input name="reason" placeholder="Reason (optional)" maxLength={280} />
              <Submit>Send to a manager</Submit>
            </ActionForm>
          )}
        </>
      )}

      {ctx.isManager && (
        <div className={cx('space-y-2', open && 'border-t border-dashed border-border pt-3')}>
          <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Manager</p>
          <ActionForm action={assignShift} className="flex gap-2" showOk={false}>
            <Hidden teamId={ctx.teamId} shiftId={s.id} />
            <Select name="assignee" defaultValue={s.assigneeId ?? ''} aria-label="Assignee" className="flex-1">
              <option value="">— open —</option>
              {ctx.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
            <Submit size="md">Assign</Submit>
          </ActionForm>
          <ActionForm action={deleteShift} showOk={false}>
            <Hidden teamId={ctx.teamId} shiftId={s.id} />
            <Submit variant="danger">Delete shift</Submit>
          </ActionForm>
        </div>
      )}
    </div>
  )
}

function Footer({ children }: { children: React.ReactNode }) {
  return <p className="border-t border-border bg-background/40 px-5 py-4 text-xs text-muted-foreground">{children}</p>
}
