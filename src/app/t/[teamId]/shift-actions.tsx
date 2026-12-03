'use client'

import { ActionForm, Submit } from '@/components/action-form'
import { Input, Select } from '@/components/ui'
import { claimShift, assignShift, deleteShift, joinWaitlist, leaveWaitlist, releaseShift, requestMove } from './actions'

export type ShiftView = {
  id: string
  title: string
  time: string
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
export function ShiftActions({ shift: s, ctx }: { shift: ShiftView; ctx: ShiftCtx }) {
  const mine = s.assigneeId === ctx.me
  const onWaitlist = s.waitlist.some((w) => w.id === ctx.me)
  const canWorkerAct = !s.started

  return (
    <details className="group mt-1.5">
      <summary className="cursor-pointer list-none font-mono text-[10px] uppercase tracking-wider text-muted-foreground hover:text-primary group-open:text-primary">
        actions
      </summary>
      <div className="mt-1.5 space-y-2 border-t border-border pt-2">
        {ctx.isManager && (
          <>
            <ActionForm action={assignShift} className="flex flex-wrap gap-1" showOk={false}>
              <Hidden teamId={ctx.teamId} shiftId={s.id} />
              <Select name="assignee" defaultValue={s.assigneeId ?? ''} className="h-7 text-xs" aria-label="Assignee">
                <option value="">— open —</option>
                {ctx.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
              <Submit>Assign</Submit>
            </ActionForm>
            {s.waitlist.length > 0 && (
              <div className="text-[11px] text-muted-foreground">
                Waiting: {s.waitlist.map((w, i) => `${i + 1}. ${w.name}`).join(', ')}
              </div>
            )}
            <ActionForm action={deleteShift} showOk={false}>
              <Hidden teamId={ctx.teamId} shiftId={s.id} />
              <Submit variant="danger">Delete shift</Submit>
            </ActionForm>
          </>
        )}

        {canWorkerAct && !s.assigneeId && (
          <ActionForm action={claimShift}>
            <Hidden teamId={ctx.teamId} shiftId={s.id} />
            <Submit variant="primary">Claim</Submit>
          </ActionForm>
        )}

        {canWorkerAct && s.assigneeId && !mine && (
          <ActionForm action={onWaitlist ? leaveWaitlist : joinWaitlist}>
            <Hidden teamId={ctx.teamId} shiftId={s.id} />
            <Submit>{onWaitlist ? 'Leave waitlist' : 'Join waitlist'}</Submit>
          </ActionForm>
        )}

        {canWorkerAct && mine && (
          <>
            <ActionForm action={releaseShift}>
              <Hidden teamId={ctx.teamId} shiftId={s.id} />
              <Submit>Give back</Submit>
            </ActionForm>
            {!s.hasPendingRequest && (
              <ActionForm action={requestMove} className="space-y-1">
                <Hidden teamId={ctx.teamId} shiftId={s.id} />
                <p className="text-[11px] text-muted-foreground">Ask to move to:</p>
                <Input type="datetime-local" name="from" defaultValue={toLocalInput(s.startsAt, ctx.tz)} className="h-7 px-1.5 text-[11px]" required />
                <Input type="datetime-local" name="to" defaultValue={toLocalInput(s.endsAt, ctx.tz)} className="h-7 px-1.5 text-[11px]" required />
                <Input name="reason" placeholder="Reason (optional)" maxLength={280} className="h-7 px-1.5 text-[11px]" />
                <Submit>Send request</Submit>
              </ActionForm>
            )}
          </>
        )}
      </div>
    </details>
  )
}
