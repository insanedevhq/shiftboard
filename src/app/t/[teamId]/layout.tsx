import { getTeamContext } from '@/lib/dal'
import { demoSignIn, signOut } from '@/app/auth/actions'
import { Logo } from '@/components/logo'
import { RoleBadge, buttonClass, cx } from '@/components/ui'
import { TeamNav } from './team-nav'
import { DemoGuide } from './demo-guide'

export default async function TeamLayout({ children, params }: LayoutProps<'/t/[teamId]'>) {
  const { teamId } = await params
  const { team, role, user, isDemo } = await getTeamContext(teamId)

  return (
    <div className="flex flex-1 flex-col">
      {isDemo && (
        <div className="border-b border-border bg-muted/60">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-xs sm:px-6">
            <span className="text-muted-foreground">
              <span className="mr-1.5 rounded-sm bg-primary px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary-foreground">
                Live demo
              </span>
              You are <b className="text-foreground">{user.name}</b>. Be someone else:
            </span>
            {(['owner', 'manager', 'worker'] as const).map((r) => (
              <form key={r} action={demoSignIn}>
                <input type="hidden" name="role" value={r} />
                <button
                  className={cx('cursor-pointer font-mono uppercase tracking-wider hover:text-primary', r === role ? 'text-primary underline underline-offset-4' : 'text-muted-foreground')}
                >
                  {r}
                </button>
              </form>
            ))}
            <span className="ml-auto hidden text-muted-foreground sm:inline">Shared sandbox, resets every hour</span>
            <DemoGuide role={role} />
          </div>
        </div>
      )}
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Logo href="/app" />
          <span className="hidden h-5 w-px bg-border sm:block" />
          <span className="hidden truncate font-medium sm:block">{team.name}</span>
          <RoleBadge role={role} />
          <div className="ml-auto flex items-center gap-1">
            <span className="mr-2 hidden text-sm text-muted-foreground md:block">{user.name}</span>
            <form action={signOut}>
              <button className={buttonClass('ghost', 'sm')}>Sign out</button>
            </form>
          </div>
        </div>
        <TeamNav teamId={teamId} />
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
    </div>
  )
}
