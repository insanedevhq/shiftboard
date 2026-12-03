import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/dal'
import { signOut } from '@/app/auth/actions'
import { Logo } from '@/components/logo'
import { Card, RoleBadge, buttonClass } from '@/components/ui'
import { CreateTeamForm } from './create-team'

export default async function AppHome() {
  const user = await requireUser()
  const supabase = await createClient()
  const { data: teams } = await supabase
    .from('memberships')
    .select('role, team:teams(id, name)')
    .eq('user_id', user.id)
    .order('created_at')

  // One team (the usual case, and every demo account): go straight to it.
  if (teams?.length === 1 && teams[0].team) redirect(`/t/${teams[0].team.id}`)

  return (
    <div className="mx-auto w-full max-w-md px-4 py-10">
      <div className="mb-8 flex items-center justify-between">
        <Logo href="/app" />
        <form action={signOut}>
          <button className={buttonClass('ghost', 'sm')}>Sign out</button>
        </form>
      </div>
      {teams && teams.length > 0 && (
        <div className="mb-8 space-y-2">
          {teams.map((m) =>
            m.team ? (
              <Link key={m.team.id} href={`/t/${m.team.id}`} className="block">
                <Card className="flex items-center justify-between p-4 hover:border-primary/60">
                  <span className="font-medium">{m.team.name}</span>
                  <RoleBadge role={m.role} />
                </Card>
              </Link>
            ) : null,
          )}
        </div>
      )}
      <Card className="p-5">
        <h1 className="text-lg font-semibold">Create a team</h1>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">You become its owner. Invite people by the e-mail they signed up with.</p>
        <CreateTeamForm />
      </Card>
    </div>
  )
}
