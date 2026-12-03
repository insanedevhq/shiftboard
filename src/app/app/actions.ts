'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { friendly, type ActionState } from '@/lib/errors'

export async function createTeam(_: ActionState, form: FormData): Promise<ActionState> {
  const name = z.string().trim().min(1, 'Name the team').max(80).safeParse(form.get('name'))
  if (!name.success) return { error: name.error.issues[0].message }
  const supabase = await createClient()
  // created_by defaults to auth.uid(); a trigger adds the owner membership.
  const { data, error } = await supabase.from('teams').insert({ name: name.data }).select('id').single()
  if (error) return { error: friendly(error) }
  redirect(`/t/${data.id}`)
}
