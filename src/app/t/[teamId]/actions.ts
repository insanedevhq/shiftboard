'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getTeamContext } from '@/lib/dal'
import { friendly, type ActionState } from '@/lib/errors'
import { localInputToIso } from '@/lib/time'

// Server Actions are public POST endpoints. Each one re-reads who the caller
// is, validates input, and then lets the database (RLS + functions) decide.
// The checks here are for nicer messages, not for security.

const uuid = z.string().uuid()

function done(teamId: string, ok: string): ActionState {
  revalidatePath(`/t/${teamId}`, 'layout')
  return { ok }
}

const shiftInput = z.object({
  teamId: uuid,
  title: z.string().trim().min(1, 'Title is required').max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
  from: z.string().regex(/^\d{2}:\d{2}$/),
  to: z.string().regex(/^\d{2}:\d{2}$/),
  assignee: z.union([uuid, z.literal('')]),
  note: z.string().trim().max(280).optional(),
})

export async function createShift(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = shiftInput.safeParse(Object.fromEntries(form))
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const v = parsed.data
  const { team } = await getTeamContext(v.teamId)

  const startsAt = localInputToIso(`${v.date}T${v.from}`, team.timezone)
  let endsAt = localInputToIso(`${v.date}T${v.to}`, team.timezone)
  if (endsAt <= startsAt) endsAt = new Date(new Date(endsAt).getTime() + 86_400_000).toISOString() // overnight

  const supabase = await createClient()
  const { error } = await supabase.from('shifts').insert({
    team_id: v.teamId,
    title: v.title,
    starts_at: startsAt,
    ends_at: endsAt,
    assignee_id: v.assignee || null,
    note: v.note || null,
  })
  return error ? { error: friendly(error) } : done(v.teamId, 'Shift added')
}

export async function assignShift(_: ActionState, form: FormData): Promise<ActionState> {
  const v = z.object({ teamId: uuid, shiftId: uuid, assignee: z.union([uuid, z.literal('')]) }).safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Invalid input' }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('shifts')
    .update({ assignee_id: v.data.assignee || null })
    .eq('id', v.data.shiftId)
    .select('id')
  if (error) return { error: friendly(error) }
  if (!data.length) return { error: 'The database refused this: only managers can assign shifts.' }
  return done(v.data.teamId, v.data.assignee ? 'Assigned' : 'Unassigned')
}

export async function deleteShift(_: ActionState, form: FormData): Promise<ActionState> {
  const v = z.object({ teamId: uuid, shiftId: uuid }).safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Invalid input' }
  const supabase = await createClient()
  const { data, error } = await supabase.from('shifts').delete().eq('id', v.data.shiftId).select('id')
  if (error) return { error: friendly(error) }
  if (!data.length) return { error: 'The database refused this: only managers can delete shifts.' }
  return done(v.data.teamId, 'Shift deleted')
}

const shiftRef = z.object({ teamId: uuid, shiftId: uuid })

export async function claimShift(_: ActionState, form: FormData): Promise<ActionState> {
  const v = shiftRef.safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Invalid input' }
  const supabase = await createClient()
  const { error } = await supabase.rpc('claim_shift', { p_shift: v.data.shiftId })
  return error ? { error: friendly(error) } : done(v.data.teamId, 'Shift is yours')
}

export async function releaseShift(_: ActionState, form: FormData): Promise<ActionState> {
  const v = shiftRef.safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Invalid input' }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('release_shift', { p_shift: v.data.shiftId })
  if (error) return { error: friendly(error) }
  return done(v.data.teamId, data?.assignee_id ? 'Released: it went to the next person on the waitlist' : 'Released')
}

export async function joinWaitlist(_: ActionState, form: FormData): Promise<ActionState> {
  const v = shiftRef.safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Invalid input' }
  const supabase = await createClient()
  // team_id is filled by a trigger from the shift; the client value is ignored.
  const { error } = await supabase.from('waitlist').insert({ shift_id: v.data.shiftId, team_id: v.data.teamId })
  return error ? { error: friendly(error) } : done(v.data.teamId, "You're on the waitlist")
}

export async function leaveWaitlist(_: ActionState, form: FormData): Promise<ActionState> {
  const v = shiftRef.extend({ userId: uuid.optional() }).safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Invalid input' }
  const { user } = await getTeamContext(v.data.teamId)
  const supabase = await createClient()
  const { error } = await supabase
    .from('waitlist')
    .delete()
    .eq('shift_id', v.data.shiftId)
    .eq('user_id', v.data.userId ?? user.id)
  return error ? { error: friendly(error) } : done(v.data.teamId, 'Removed from waitlist')
}

export async function requestMove(_: ActionState, form: FormData): Promise<ActionState> {
  const v = shiftRef
    .extend({ from: z.string().min(16), to: z.string().min(16), reason: z.string().trim().max(280).optional() })
    .safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Pick the new start and end' }
  const { team } = await getTeamContext(v.data.teamId)
  const supabase = await createClient()
  const from = localInputToIso(v.data.from, team.timezone)
  const to = localInputToIso(v.data.to, team.timezone)
  if (to <= from) return { error: 'The end has to be after the start' }
  // The insert policy refuses an unchanged request too; this is only a nicer message.
  const { data: shift } = await supabase.from('shifts').select('starts_at, ends_at').eq('id', v.data.shiftId).maybeSingle()
  if (shift && new Date(shift.starts_at).getTime() === new Date(from).getTime() && new Date(shift.ends_at).getTime() === new Date(to).getTime())
    return { error: 'Change the hours first, these are the current ones' }
  const { error } = await supabase.from('reschedule_requests').insert({
    shift_id: v.data.shiftId,
    team_id: v.data.teamId,
    new_starts_at: from,
    new_ends_at: to,
    reason: v.data.reason || null,
  })
  if (error?.code === '23505') return { error: 'There is already a pending request for this shift.' }
  return error ? { error: friendly(error) } : done(v.data.teamId, 'Request sent to managers')
}

export async function decideRequest(_: ActionState, form: FormData): Promise<ActionState> {
  const v = z
    .object({ teamId: uuid, requestId: uuid, approve: z.enum(['1', '0']) })
    .safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Invalid input' }
  const supabase = await createClient()
  const { error } = await supabase.rpc('decide_request', {
    p_request: v.data.requestId,
    p_approve: v.data.approve === '1',
  })
  return error ? { error: friendly(error) } : done(v.data.teamId, v.data.approve === '1' ? 'Approved, shift moved' : 'Rejected')
}

export async function cancelRequest(_: ActionState, form: FormData): Promise<ActionState> {
  const v = z.object({ teamId: uuid, requestId: uuid }).safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Invalid input' }
  const supabase = await createClient()
  const { error } = await supabase.rpc('cancel_request', { p_request: v.data.requestId })
  return error ? { error: friendly(error) } : done(v.data.teamId, 'Request withdrawn')
}

// --- team management -------------------------------------------------------

export async function addMember(_: ActionState, form: FormData): Promise<ActionState> {
  const v = z
    .object({ teamId: uuid, email: z.string().trim().email('Enter an e-mail'), role: z.enum(['owner', 'manager', 'worker']) })
    .safeParse(Object.fromEntries(form))
  if (!v.success) return { error: v.error.issues[0].message }
  const supabase = await createClient()
  const { error } = await supabase.rpc('add_member_by_email', {
    p_team: v.data.teamId,
    p_email: v.data.email,
    p_role: v.data.role,
  })
  if (error?.code === '23505') return { error: 'Already in the team.' }
  return error ? { error: friendly(error) } : done(v.data.teamId, 'Member added')
}

export async function changeRole(_: ActionState, form: FormData): Promise<ActionState> {
  const v = z
    .object({ teamId: uuid, userId: uuid, role: z.enum(['owner', 'manager', 'worker']) })
    .safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Invalid input' }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('memberships')
    .update({ role: v.data.role })
    .eq('team_id', v.data.teamId)
    .eq('user_id', v.data.userId)
    .select('user_id')
  if (error) return { error: friendly(error) }
  if (!data.length) return { error: 'The database refused this: only owners change roles, and not their own.' }
  return done(v.data.teamId, 'Role updated')
}

export async function removeMember(_: ActionState, form: FormData): Promise<ActionState> {
  const v = z.object({ teamId: uuid, userId: uuid }).safeParse(Object.fromEntries(form))
  if (!v.success) return { error: 'Invalid input' }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('memberships')
    .delete()
    .eq('team_id', v.data.teamId)
    .eq('user_id', v.data.userId)
    .select('user_id')
  if (error) return { error: friendly(error) }
  if (!data.length) return { error: 'The database refused this: your role cannot remove this member.' }
  return done(v.data.teamId, 'Removed')
}
