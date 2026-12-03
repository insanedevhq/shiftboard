import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { getTeamContext } from '@/lib/dal'
import { Avatar, Card, RoleBadge, SectionTitle, cx } from '@/components/ui'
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
              <Avatar name={m.profile?.full_name ?? '?'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">
                  {m.profile?.full_name}
                  {m.user_id === user.id && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">since {m.created_at.slice(0, 10)}</span>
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
      </div>
      <Card className="p-4 md:col-span-2">
        <SectionTitle aside={<span className="font-mono text-[11px] text-muted-foreground">enforced by RLS + functions</span>}>
          Who can do what
        </SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-sm">
            <thead>
              <tr className="text-left font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                <th className="py-2 pr-4 font-normal">Action</th>
                {(['owner', 'manager', 'worker'] as const).map((r) => (
                  <th key={r} className={cx('w-24 py-2 text-center font-normal', r === role && 'text-primary')}>
                    {r}
                  </th>
                ))}
                <th className="hidden py-2 pl-4 font-normal lg:table-cell">Where it is enforced</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {MATRIX.map(([action, o, mg, w, where]) => (
                <tr key={action}>
                  <td className="py-2 pr-4">{action}</td>
                  {[o, mg, w].map((v, i) => (
                    <td key={i} className={cx('py-2 text-center font-mono', v === '✓' ? 'text-mint' : v === '—' ? 'text-muted-foreground/60' : 'text-primary')}>
                      {v}
                    </td>
                  ))}
                  <td className="hidden py-2 pl-4 font-mono text-xs text-muted-foreground lg:table-cell">{where}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

const MATRIX: [string, string, string, string, string][] = [
  ['See the team schedule', '✓', '✓', '✓', 'select policy: is_member(team_id)'],
  ['Create, edit, delete shifts', '✓', '✓', '—', 'shifts policies: is_manager(team_id)'],
  ['Claim an open shift', '✓', '✓', '✓', 'claim_shift() locks the row'],
  ['Give a shift back (12h+ ahead)', 'own', 'own', 'own', 'release_shift() + waitlist trigger'],
  ['Join a waitlist', 'self', 'self', 'self', 'insert policy: user_id = auth.uid()'],
  ['Ask to move a shift', 'own', 'own', 'own', 'insert policy: assignee, future, changed'],
  ['Approve or reject a move', '✓', '✓', '—', 'decide_request() checks is_manager'],
  ['Add or remove workers', '✓', '✓', '—', 'membership policies + add_member_by_email()'],
  ['Change roles, add managers', '✓', '—', '—', 'policy: my_role = owner, never own row'],
]
