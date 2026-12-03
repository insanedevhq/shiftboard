import Link from 'next/link'
import { demoSignIn } from '@/app/auth/actions'
import { Logo } from '@/components/logo'
import { buttonClass, RoleBadge, cx } from '@/components/ui'

const REPO = process.env.NEXT_PUBLIC_REPO_URL ?? 'https://github.com/insanedevhq/shiftboard'

const roles = [
  {
    role: 'owner' as const,
    name: 'Olena',
    line: 'Runs the café',
    can: ['Everything a manager can', 'Promotes and demotes people', 'Renames or deletes the team'],
  },
  {
    role: 'manager' as const,
    name: 'Max',
    line: 'Builds the rota',
    can: ['Creates, assigns, deletes shifts', 'Approves or rejects moves', 'Adds workers to the team'],
  },
  {
    role: 'worker' as const,
    name: 'Wes',
    line: 'Works the bar',
    can: ['Claims open shifts', 'Joins waitlists, gives shifts back', 'Asks to move own shift'],
  },
]

const stats = [
  ['7', 'tables'],
  ['20', 'RLS policies'],
  ['16', 'Postgres functions'],
  ['28', 'database tests'],
]

const features = [
  {
    k: '01',
    t: 'RLS on every table',
    d: 'Members read only their own team. Writes are checked per role, down to who may add whom.',
  },
  {
    k: '02',
    t: 'Transitions as functions',
    d: 'Claim, give back, approve: multi-row changes run as one transaction inside Postgres, with their own rules.',
  },
  {
    k: '03',
    t: 'No double-booking, ever',
    d: 'A gist exclusion constraint on time ranges. Two managers racing to assign the same person both can’t win.',
  },
  {
    k: '04',
    t: 'Self-healing waitlist',
    d: 'When someone gives a shift back, a trigger hands it to the first person in line who is free at that time.',
  },
  {
    k: '05',
    t: 'Server Components, no API layer',
    d: 'Pages query Supabase as the signed-in user. Server Actions validate with zod; the database has the last word.',
  },
  {
    k: '06',
    t: 'Tested like code',
    d: 'Vitest applies the real migrations to Postgres and acts as each role the way PostgREST does. CI runs it on every push.',
  },
]

const POLICY = `-- a worker can't flip their own request to "approved":
-- there is no UPDATE policy at all, only this function
create function decide_request(p_request uuid, p_approve bool)
returns reschedule_requests
language plpgsql security definer as $$
begin
  select * into v_req from reschedule_requests
   where id = p_request for update;
  if not is_manager(v_req.team_id) then
    raise exception 'Request not found';
  end if;
  ...`

const ATTACK = [
  { t: 'cmd', v: `await supabase.from('memberships')` },
  { t: 'cmd', v: `  .update({ role: 'owner' }).eq('user_id', me).select()` },
  { t: 'out', v: '{ data: [], error: null }   // 0 rows: RLS filtered it out' },
  { t: 'cmd', v: `await supabase.rpc('reset_demo')` },
  { t: 'out', v: '{ code: "42501", message: "permission denied for function reset_demo" }' },
]

// Decorative preview of the board (static markup, not live data).
const preview = [
  { d: 'Mon', s: [['07–15', 'Morning bar', 'Wes', 'mine'], ['15–23', 'Evening bar', 'Ira', '']] },
  { d: 'Tue', s: [['07–15', 'Morning bar', 'Ira', ''], ['15–23', 'Evening bar', 'Taras', '']] },
  { d: 'Wed', s: [['07–15', 'Morning bar', 'Taras', ''], ['15–23', 'Evening bar', 'Wes', 'mine']] },
  { d: 'Thu', s: [['07–15', 'Morning bar', 'Wes', 'mine'], ['15–23', 'Evening bar', 'Open', 'open']] },
  { d: 'Fri', s: [['07–15', 'Morning bar', 'Ira', ''], ['11–17', 'Weekend rush', 'Open', 'open']] },
]

export default function Home() {
  return (
    <div className="relative overflow-hidden">
      {/* background: fine grid + soft pink glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[900px] opacity-[0.35] [background-image:linear-gradient(var(--border)_1px,transparent_1px),linear-gradient(90deg,var(--border)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px]"
      />

      <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
        <header className="flex h-16 items-center justify-between">
          <Logo />
          <nav className="flex items-center gap-1 text-sm">
            <a href="#how" className={cx(buttonClass('ghost'), 'hidden sm:inline-flex')}>How it works</a>
            <a href={REPO} className={buttonClass('ghost')}>GitHub</a>
            <Link href="/login" className={buttonClass('outline')}>Sign in</Link>
          </nav>
        </header>

        <section className="grid items-center gap-12 pt-14 pb-16 lg:grid-cols-[1fr_1.05fr] lg:pt-24">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-sm border border-mint/40 bg-mint/10 px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-mint">
              <span className="size-1.5 animate-pulse rounded-full bg-mint" /> Next.js · Supabase · Postgres RLS
            </p>
            <h1 className="text-[42px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-6xl lg:text-[60px]">
              Crew scheduling where the{' '}
              <span className="bg-gradient-to-r from-primary to-[color-mix(in_oklab,var(--primary)_60%,var(--mint))] bg-clip-text text-transparent">
                database
              </span>{' '}
              enforces the rules.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Shifts, swaps and a waitlist for a small team with three roles. Every permission lives in Row Level Security
              and Postgres functions, so hiding a button is only cosmetic: a direct API call gets the same answer.
            </p>
            <div className="mt-8 flex flex-wrap gap-2">
              <form action={demoSignIn}>
                <input type="hidden" name="role" value="manager" />
                <button className={cx(buttonClass('primary'), 'h-11 px-5 text-[15px]')}>Open the live demo →</button>
              </form>
              <a href={REPO} className={cx(buttonClass('outline'), 'h-11 px-5 text-[15px]')}>Read the code</a>
            </div>
          </div>

          <BoardPreview />
        </section>

        <section className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border sm:grid-cols-4">
          {stats.map(([n, l]) => (
            <div key={l} className="bg-card/80 px-5 py-5 backdrop-blur">
              <div className="font-mono text-3xl font-semibold tracking-tight">{n}</div>
              <div className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">{l}</div>
            </div>
          ))}
        </section>

        <section aria-labelledby="demo" className="pt-20">
          <SectionHead id="demo" kicker="Live demo" title="Step in as anyone on the crew" />
          <div className="grid gap-3 sm:grid-cols-3">
            {roles.map((r) => (
              <form key={r.role} action={demoSignIn}>
                <input type="hidden" name="role" value={r.role} />
                <button className="group block h-full w-full cursor-pointer text-left">
                  <div className="relative flex h-full flex-col rounded-sm border border-border bg-card p-5 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/70 group-hover:shadow-[0_12px_40px_-12px_color-mix(in_oklab,var(--primary)_45%,transparent)]">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <span className="grid size-10 place-items-center rounded-sm border border-border bg-muted font-mono text-sm font-semibold">
                          {r.name[0]}
                        </span>
                        <div>
                          <div className="font-semibold">{r.name}</div>
                          <div className="text-xs text-muted-foreground">{r.line}</div>
                        </div>
                      </div>
                      <RoleBadge role={r.role} />
                    </div>
                    <ul className="mt-5 flex-1 space-y-2 text-sm text-muted-foreground">
                      {r.can.map((c) => (
                        <li key={c} className="flex gap-2">
                          <span className="text-primary">›</span>
                          {c}
                        </li>
                      ))}
                    </ul>
                    <span className="mt-6 font-mono text-xs text-primary">
                      enter as {r.role} <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
                    </span>
                  </div>
                </button>
              </form>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">A shared demo café, rebuilt every hour. Break things freely.</p>
        </section>

        <section id="how" className="pt-24">
          <SectionHead kicker="How it works" title="Authorization lives next to the data" />
          <div className="grid gap-px overflow-hidden rounded-sm border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.k} className="bg-card p-6">
                <span className="font-mono text-xs text-primary">{f.k}</span>
                <h3 className="mt-3 font-semibold">{f.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-6 pt-24 lg:grid-cols-2">
          <div>
            <SectionHead kicker="Architecture" title="Three hops, one gate" />
            <Architecture />
          </div>
          <div>
            <SectionHead kicker="Try to break it" title="The UI is not the security" />
            <Terminal />
            <p className="mt-3 text-sm text-muted-foreground">
              Inside the demo, the <span className="text-foreground">Try to break it</span> tab runs attacks like these straight from
              your browser with your own session.
            </p>
          </div>
        </section>

        <section className="pt-24">
          <SectionHead kicker="In the migration" title="Rules you can read" />
          <div className="overflow-hidden rounded-sm border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
              <span className="size-2.5 rounded-full bg-primary/70" />
              <span className="size-2.5 rounded-full bg-mint/70" />
              <span className="size-2.5 rounded-full bg-muted-foreground/40" />
              <span className="ml-2 font-mono text-xs text-muted-foreground">supabase/migrations/…_schema.sql</span>
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-[12.5px] leading-relaxed">
              <code>
                {POLICY.split('\n').map((line, i) => (
                  <div key={i} className={line.trim().startsWith('--') ? 'text-muted-foreground' : ''}>
                    {line || ' '}
                  </div>
                ))}
              </code>
            </pre>
          </div>
        </section>

        <section className="py-24">
          <div className="relative overflow-hidden rounded-sm border border-primary/40 bg-card px-6 py-12 text-center sm:px-12">
            <div aria-hidden className="pointer-events-none absolute -bottom-24 left-1/2 h-48 w-[600px] -translate-x-1/2 rounded-full bg-primary/25 blur-[90px]" />
            <h2 className="relative text-3xl font-extrabold tracking-tight sm:text-4xl">See it hold up.</h2>
            <p className="relative mx-auto mt-3 max-w-md text-muted-foreground">
              Enter as a worker, try to give yourself a shift you shouldn&apos;t have, and watch Postgres say no.
            </p>
            <form action={demoSignIn} className="relative mt-7">
              <input type="hidden" name="role" value="worker" />
              <button className={cx(buttonClass('primary'), 'h-11 px-6 text-[15px]')}>Enter as worker →</button>
            </form>
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-6 text-xs text-muted-foreground">
          <span>
            Designed and built by{' '}
            <a className="text-foreground hover:text-primary" href="https://insanedev.dev">
              insanedev
            </a>
          </span>
          <a className="font-mono hover:text-primary" href={REPO}>
            source on GitHub →
          </a>
        </footer>
      </div>
    </div>
  )
}

function SectionHead({ kicker, title, id }: { kicker: string; title: string; id?: string }) {
  return (
    <div className="mb-6">
      <p className="font-mono text-xs uppercase tracking-widest text-primary">{kicker}</p>
      <h2 id={id} className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
        {title}
      </h2>
    </div>
  )
}

function BoardPreview() {
  return (
    <div aria-hidden className="relative select-none [perspective:1600px]">
      <div className="rounded-sm border border-border bg-card/90 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)] backdrop-blur lg:[transform:rotateY(-8deg)_rotateX(4deg)]">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">Night Owl Coffee</span>
            <RoleBadge role="worker" />
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            <b className="text-foreground">24</b>h mine · <b className="text-primary">2</b> open
          </span>
        </div>
        <div className="grid grid-cols-5 gap-px bg-border">
          {preview.map((col, ci) => (
            <div key={col.d} className="bg-card p-1.5">
              <div className={cx('mb-1.5 px-1 font-mono text-[10px] uppercase tracking-wider', ci === 3 ? 'text-primary' : 'text-muted-foreground')}>
                {col.d}
              </div>
              <div className="space-y-1.5">
                {col.s.map(([time, title, who, kind]) => (
                  <div
                    key={time + title}
                    className={cx(
                      'rounded-sm border px-1.5 py-1 text-[10px] leading-tight',
                      kind === 'open' && 'border-dashed border-primary/70 bg-primary/10',
                      kind === 'mine' && 'border-mint/60 bg-mint/10',
                      !kind && 'border-border bg-background',
                    )}
                  >
                    <div className="font-mono text-muted-foreground">{time}</div>
                    <div className="truncate font-medium">{title}</div>
                    <div className={cx('truncate', kind === 'open' ? 'text-primary' : kind === 'mine' ? 'text-mint' : 'text-muted-foreground')}>
                      {kind === 'mine' ? 'You' : who}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* floating toasts */}
      <div className="absolute -bottom-5 left-2 rounded-sm border border-mint/50 bg-card px-3 py-2 font-mono text-[11px] shadow-xl sm:-left-6">
        <span className="text-mint">✓</span> Taras got Thu evening from the waitlist
      </div>
      <div className="absolute -top-4 right-2 rounded-sm border border-primary/50 bg-card px-3 py-2 font-mono text-[11px] shadow-xl sm:-right-4">
        <span className="text-primary">✗</span> 0 rows: RLS refused direct update
      </div>
    </div>
  )
}

function Architecture() {
  const box = 'rounded-sm border border-border bg-card px-4 py-3'
  const arrow = (label: string) => (
    <div className="flex items-center gap-3 py-1.5 pl-6">
      <span className="h-6 w-px bg-gradient-to-b from-primary/80 to-primary/10" />
      <span className="font-mono text-[11px] text-muted-foreground">{label}</span>
    </div>
  )
  return (
    <div>
      <div className={box}>
        <div className="font-medium">Browser</div>
        <div className="text-xs text-muted-foreground">Server-rendered HTML, small client islands, session in cookies</div>
      </div>
      {arrow('form posts → Server Actions (zod, auth check)')}
      <div className={box}>
        <div className="font-medium">Next.js 16 · App Router</div>
        <div className="text-xs text-muted-foreground">Server Components query as the user · proxy.ts refreshes the JWT</div>
      </div>
      {arrow('user JWT on every request')}
      <div className={cx(box, 'border-primary/50')}>
        <div className="flex items-center justify-between">
          <span className="font-medium">Supabase · Postgres</span>
          <span className="font-mono text-[10px] uppercase tracking-widest text-primary">the gate</span>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5 font-mono text-[11px]">
          {['RLS policies', 'definer funcs', 'constraints'].map((x) => (
            <span key={x} className="rounded-sm border border-border bg-background px-2 py-1 text-center text-muted-foreground">
              {x}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function Terminal() {
  return (
    <div className="overflow-hidden rounded-sm border border-border bg-[#0d0e10] text-[#d9d8d3]">
      <div className="border-b border-white/10 px-4 py-2.5 font-mono text-xs text-white/50">devtools console · signed in as a worker</div>
      <pre className="overflow-x-auto whitespace-pre-wrap break-words p-4 font-mono text-[12px] leading-relaxed">
        {ATTACK.map((l, i) => (
          <div key={i} className={l.t === 'out' ? 'mb-3 text-[#81d8d0]' : ''}>
            {l.t === 'cmd' ? <span className="text-[#f5a3c7]">› </span> : '  '}
            {l.v}
          </div>
        ))}
      </pre>
    </div>
  )
}
