import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { getTeamContext } from '@/lib/dal'
import { Card, RoleBadge, SectionTitle } from '@/components/ui'
import { AddMemberForm, MemberControls } from './member-forms'

export const metadata: Metadata = { title: 'Team' }

export default async function TeamPage({ params }: PageProps<'/t/[teamId]/team'>) {
  const { teamId } = await params
  const { role, user, isDemo } = await getTeamContext(teamId)
  const supabase = await createClient()
  const { data } = await supabase
    .from('memberships')
    .select('user_id, role, created_at, profile:profiles!memberships_user_id_fkey(full_name)')
    .eq('team_id', teamId)
    .order('role')
    .order('created_at')

  return (
    <div className="grid max-w-4xl gap-6 md:grid-cols-[1fr_300px]">
      <Card className="p-4">
        <SectionTitle>Members</SectionTitle>
        <ul className="divide-y divide-border">
          {(data ?? []).map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="min-w-0 flex-1 truncate">
                {m.profile?.full_name}
                {m.user_id === user.id && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}
              </span>
              <RoleBadge role={m.role} />
              {m.user_id !== user.id && role !== 'worker' && (role === 'owner' || m.role === 'worker') && (
                <MemberControls teamId={teamId} userId={m.user_id} role={m.role} canChangeRole={role === 'owner'} />
              )}
            </li>
          ))}
        </ul>
      </Card>
      <div className="space-y-6">
        {role !== 'worker' && (
          <Card className="p-4">
            <SectionTitle>Add by e-mail</SectionTitle>
            <p className="mb-3 text-xs text-muted-foreground">
              {role === 'owner' ? 'Owners can add anyone with any role.' : 'Managers can add workers only.'} The person must have
              signed up already.
              {isDemo && ' In the demo, try ira@shiftboard.demo after removing Ira.'}
            </p>
            <AddMemberForm teamId={teamId} canPickRole={role === 'owner'} />
          </Card>
        )}
        <Card className="p-4 text-sm text-muted-foreground">
          <SectionTitle>Rules</SectionTitle>
          <ul className="space-y-1.5">
            <li>Owner: everything, including roles.</li>
            <li>Manager: shifts, requests, adding and removing workers.</li>
            <li>Worker: claims, waitlists, own requests.</li>
            <li>Nobody changes their own role. The last owner can&apos;t leave.</li>
          </ul>
        </Card>
      </div>
    </div>
  )
}
