import 'server-only'
import { cache } from 'react'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/database.types'

export type Role = Database['public']['Enums']['team_role']

/** Current user id + e-mail from the verified JWT, or null. One call per request. */
export const getUser = cache(async () => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (!claims?.sub) return null
  return { id: claims.sub, email: (claims.email as string | undefined) ?? '' }
})

export async function requireUser() {
  const user = await getUser()
  if (!user) redirect('/login')
  return user
}

export const DEMO_DOMAIN = '@shiftboard.demo'
export const isDemoEmail = (email: string) => email.endsWith(DEMO_DOMAIN)

/**
 * Team + my role in it. RLS returns no row when I'm not a member, which we
 * turn into a 404: the app never learns that a foreign team exists.
 */
export const getTeamContext = cache(async (teamId: string) => {
  const user = await requireUser()
  const supabase = await createClient()
  const [{ data: team }, { data: me }, { data: profile }] = await Promise.all([
    supabase.from('teams').select('id, name, timezone').eq('id', teamId).maybeSingle(),
    supabase.from('memberships').select('role').eq('team_id', teamId).eq('user_id', user.id).maybeSingle(),
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
  ])
  if (!team || !me) notFound()
  return {
    user: { ...user, name: profile?.full_name ?? user.email },
    team,
    role: me.role as Role,
    isManager: me.role === 'owner' || me.role === 'manager',
    isDemo: isDemoEmail(user.email),
  }
})
