'use client'

import { ActionForm, Submit } from '@/components/action-form'
import { Input, Label, Select } from '@/components/ui'
import { cancelRequest, createShift, decideRequest } from './actions'

export function NewShiftForm({ teamId, members, defaultDate }: { teamId: string; members: { id: string; name: string }[]; defaultDate: string }) {
  return (
    <ActionForm action={createShift} className="grid grid-cols-6 gap-2.5" resetOnOk>
      <input type="hidden" name="teamId" value={teamId} />
      <label className="col-span-6">
        <Label>Title</Label>
        <Input name="title" placeholder="Morning bar" required maxLength={60} />
      </label>
      <label className="col-span-6 sm:col-span-2">
        <Label>Date</Label>
        <Input name="date" type="date" defaultValue={defaultDate} required />
      </label>
      <label className="col-span-3 sm:col-span-2">
        <Label>From</Label>
        <Input name="from" type="time" defaultValue="09:00" required />
      </label>
      <label className="col-span-3 sm:col-span-2">
        <Label>To</Label>
        <Input name="to" type="time" defaultValue="17:00" required />
      </label>
      <label className="col-span-6 sm:col-span-3">
        <Label>Assignee</Label>
        <Select name="assignee" defaultValue="">
          <option value="">Leave open</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Select>
      </label>
      <label className="col-span-6 sm:col-span-3">
        <Label>Note</Label>
        <Input name="note" placeholder="Optional" maxLength={280} />
      </label>
      <div className="col-span-6 flex items-center gap-3 pt-1">
        <Submit variant="primary" size="md">Add shift</Submit>
        <span className="text-xs text-muted-foreground">Double-booking is refused by an exclusion constraint.</span>
      </div>
    </ActionForm>
  )
}

export function RequestDecision({ teamId, requestId }: { teamId: string; requestId: string }) {
  return (
    <div className="mt-2 flex gap-1.5">
      {(['1', '0'] as const).map((a) => (
        <ActionForm key={a} action={decideRequest} showOk={false}>
          <input type="hidden" name="teamId" value={teamId} />
          <input type="hidden" name="requestId" value={requestId} />
          <input type="hidden" name="approve" value={a} />
          <Submit variant={a === '1' ? 'primary' : 'outline'}>{a === '1' ? 'Approve' : 'Reject'}</Submit>
        </ActionForm>
      ))}
    </div>
  )
}

export function CancelRequest({ teamId, requestId }: { teamId: string; requestId: string }) {
  return (
    <ActionForm action={cancelRequest} className="mt-2" showOk={false}>
      <input type="hidden" name="teamId" value={teamId} />
      <input type="hidden" name="requestId" value={requestId} />
      <Submit variant="ghost">Withdraw</Submit>
    </ActionForm>
  )
}
