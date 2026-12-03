import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { getTeamContext } from '@/lib/dal'
import { Playground } from './playground'

export const metadata: Metadata = { title: 'Try to break it' }

export default async function SecurityPage({ params }: PageProps<'/t/[teamId]/security'>) {
  const { teamId } = await params
  const { role, user } = await getTeamContext(teamId)
  const supabase = await createClient()
  const [{ data: open }, { data: other }, { data: req }] = await Promise.all([
    supabase.from('shifts').select('id').eq('team_id', teamId).is('assignee_id', null).gt('starts_at', new Date().toISOString()).limit(1).maybeSingle(),
    supabase.from('memberships').select('user_id').eq('team_id', teamId).neq('user_id', user.id).limit(1).maybeSingle(),
    supabase.from('reschedule_requests').select('id').eq('team_id', teamId).eq('status', 'pending').limit(1).maybeSingle(),
  ])

  return (
    <div>
      <p className="font-mono text-[11px] uppercase tracking-widest text-primary">security playground</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight">Try to break it</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        These buttons skip the app&apos;s server entirely. They call the Supabase API straight from your browser with your
        own session token, the same thing anyone could do from the dev-tools console. Whatever stops them is in the
        database.
      </p>
      <Playground
        role={role}
        me={user.id}
        teamId={teamId}
        openShiftId={open?.id ?? null}
        otherUserId={other?.user_id ?? null}
        requestId={req?.id ?? null}
      />
    </div>
  )
}
