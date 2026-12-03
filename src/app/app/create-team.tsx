'use client'

import { ActionForm, Submit } from '@/components/action-form'
import { Input } from '@/components/ui'
import { createTeam } from './actions'

export function CreateTeamForm() {
  return (
    <ActionForm action={createTeam} className="flex flex-wrap gap-2">
      <Input name="name" placeholder="e.g. Night Owl Coffee" className="flex-1" required />
      <Submit variant="primary" size="md">Create</Submit>
    </ActionForm>
  )
}
