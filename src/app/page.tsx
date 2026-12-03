import Link from 'next/link'
import { demoSignIn } from '@/app/auth/actions'
import { Logo } from '@/components/logo'
import { buttonClass, Card, RoleBadge } from '@/components/ui'

const REPO = process.env.NEXT_PUBLIC_REPO_URL ?? 'https://github.com/insanedevhq'

const roles = [
  {
    role: 'owner' as const,
    name: 'Olena',
    can: ['Everything a manager can', 'Promote and demote people', 'Rename or delete the team'],
  },
  {
    role: 'manager' as const,
    name: 'Max',
    can: ['Create, assign and delete shifts', 'Approve or reject reschedules', 'Add workers to the team'],
  },
  {
    role: 'worker' as const,
    name: 'Wes',
    can: ['Claim open shifts, join waitlists', 'Give a shift back 12h+ ahead', 'Ask to move own shift'],
  },
]

const POLICY = `create policy "shifts: managers update"
  on public.shifts for update to authenticated
  using      (public.is_manager(team_id))
  with check (public.is_manager(team_id));`

export default function Home() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
      <header className="flex h-16 items-center justify-between">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          <a href={REPO} className={buttonClass('ghost')}>GitHub</a>
          <Link href="/login" className={buttonClass('outline')}>Sign in</Link>
        </nav>
      </header>

      <section className="py-14 sm:py-20">
        <p className="mb-4 font-mono text-xs uppercase tracking-widest text-mint">Next.js · Supabase · Postgres RLS</p>
        <h1 className="max-w-3xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
          Crew scheduling where the <span className="text-primary">database</span> enforces the rules.
        </h1>
        <p className="mt-6 max-w-2xl text-base text-muted-foreground sm:text-lg">
          Shifts, swaps and a waitlist for a small team with three roles. Every permission lives in Row Level Security
          policies and Postgres functions, so hiding a button is cosmetic: a direct API call gets the same answer.
        </p>
      </section>

      <section aria-labelledby="demo">
        <h2 id="demo" className="mb-4 font-mono text-xs uppercase tracking-widest text-muted-foreground">
          Try the live demo as
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {roles.map((r) => (
            <form key={r.role} action={demoSignIn}>
              <input type="hidden" name="role" value={r.role} />
              <button className="group block h-full w-full cursor-pointer text-left">
                <Card className="flex h-full flex-col p-5 transition-colors group-hover:border-primary/70">
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-semibold">{r.name}</span>
                    <RoleBadge role={r.role} />
                  </div>
                  <ul className="mt-4 flex-1 space-y-1.5 text-sm text-muted-foreground">
                    {r.can.map((c) => (
                      <li key={c} className="flex gap-2">
                        <span className="text-primary">›</span>
                        {c}
                      </li>
                    ))}
                  </ul>
                  <span className="mt-5 font-mono text-xs text-primary group-hover:underline">enter as {r.role} →</span>
                </Card>
              </button>
            </form>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Shared demo café, rebuilt every hour. Break things freely.</p>
      </section>

      <section className="grid gap-8 py-16 sm:grid-cols-2 sm:py-24">
        <div className="space-y-5 text-sm">
          {[
            ['RLS on every table', 'Members read only their team. Writes are checked per role, including who may add whom.'],
            ['State changes as functions', 'Claim, release, approve: multi-row transitions run in one transaction inside Postgres.'],
            ['No double-booking', 'An exclusion constraint on time ranges, so even two managers racing can’t overbook a person.'],
            ['Tested like code', '27 tests run the real migration on Postgres and act as each role, the way the API does.'],
          ].map(([t, d]) => (
            <div key={t}>
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
        <Card className="self-start overflow-x-auto p-4">
          <pre className="font-mono text-xs leading-relaxed text-muted-foreground">
            <code>{POLICY}</code>
          </pre>
        </Card>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-6 text-xs text-muted-foreground">
        <span>
          Built by <a className="hover:text-primary" href="https://insanedev.dev">insanedev</a>
        </span>
        <a className="font-mono hover:text-primary" href={REPO}>source →</a>
      </footer>
    </div>
  )
}
