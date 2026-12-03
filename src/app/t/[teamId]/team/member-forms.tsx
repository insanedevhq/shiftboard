'use client'

import { ActionForm, Submit } from '@/components/action-form'
import { Input, Select } from '@/components/ui'
import { addMember, changeRole, removeMember } from '../actions'

export function AddMemberForm({ teamId, canPickRole }: { teamId: string; canPickRole: boolean }) {
  return (
    <ActionForm action={addMember} className="space-y-2" resetOnOk>
      <input type="hidden" name="teamId" value={teamId} />
      <Input name="email" type="email" placeholder="name@example.com" required />
      {canPickRole ? (
        <Select name="role" defaultValue="worker">
          <option value="worker">Worker</option>
          <option value="manager">Manager</option>
          <option value="owner">Owner</option>
        </Select>
      ) : (
        <input type="hidden" name="role" value="worker" />
      )}
      <Submit variant="primary" size="md">Add</Submit>
    </ActionForm>
  )
}

export function MemberControls({ teamId, userId, role, canChangeRole }: { teamId: string; userId: string; role: string; canChangeRole: boolean }) {
  return (
    <div className="flex flex-wrap items-start gap-1.5">
      {canChangeRole && (
        <ActionForm action={changeRole} className="flex gap-1.5" showOk={false}>
          <input type="hidden" name="teamId" value={teamId} />
          <input type="hidden" name="userId" value={userId} />
          <Select name="role" defaultValue={role} className="h-7 w-28 text-xs" aria-label="Role">
            <option value="worker">worker</option>
            <option value="manager">manager</option>
            <option value="owner">owner</option>
          </Select>
          <Submit>Save</Submit>
        </ActionForm>
      )}
      <ActionForm action={removeMember} showOk={false}>
        <input type="hidden" name="teamId" value={teamId} />
        <input type="hidden" name="userId" value={userId} />
        <Submit variant="danger">Remove</Submit>
      </ActionForm>
    </div>
  )
}
