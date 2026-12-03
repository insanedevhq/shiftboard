# Shiftboard

Crew scheduling for a small team (a café, a shop, a warehouse shift) where **the database enforces who may do what**.
Next.js App Router on the front, Supabase (Postgres + Auth) behind it, and every permission written as a Row Level
Security policy or a Postgres function.

**Live demo:** https://shiftboard.insanedev.dev — one click to enter as owner, manager or worker. The demo team is rebuilt every hour.

| | |
|---|---|
| Frontend | Next.js 16 (App Router, Server Components, Server Actions), React 19, Tailwind CSS 4 |
| Backend | Supabase: Postgres 17, Auth, PostgREST. No custom API server |
| Security | RLS on every table, `SECURITY DEFINER` functions for multi-row changes, exclusion constraint against double-booking |
| Tests | 27 Vitest tests that run the real migrations on Postgres and act as each role |
| Deploy | Docker (Next standalone output) on Coolify, CI on GitHub Actions |

## What it does

- **Week board** of shifts. Open shifts are visible to the whole team.
- **Owner / manager / worker** roles per team. One person can be in several teams with different roles.
- **Claim** an open shift. **Give a shift back** up to 12 hours before it starts.
- **Waitlist** on a taken shift: when the assignee gives it back, the first eligible person in line gets it automatically.
- **Reschedule requests**: a worker asks to move their shift, a manager approves (the shift moves) or rejects.
- **Team management**: owners change roles, managers can add and remove workers only.
- **"Try to break it" page**: buttons that call the Supabase API straight from the browser with your session, skipping the
  app server, to show that the database refuses what the UI hides.

## How access control works

The rule of thumb used throughout:

1. **Reads and simple writes go through RLS.** The app runs every query as the signed-in user (their JWT goes to
   Supabase). The same query returns different rows for different people: `select * from reschedule_requests` gives a
   manager the whole team's requests and a worker only their own.
2. **State transitions go through functions.** Claiming a shift, giving it back, approving a request touch several rows
   and have rules that a per-row policy can't express ("only if the shift is still open", "not later than 12 h before").
   They are `SECURITY DEFINER` functions that check the caller's role themselves and run in one transaction.
3. **Invariants live in constraints and triggers**, so they hold no matter who writes:
   - `exclude using gist (assignee_id with =, tstzrange(starts_at, ends_at) with &&)` — a person can't have two
     overlapping shifts, even if two managers assign at the same moment;
   - the assignee must be a member of the team;
   - a team always keeps at least one owner;
   - `team_id` on waitlist and requests is copied from the shift by a trigger, never trusted from the client.

Some details worth pointing out:

- Role checks are `SECURITY DEFINER` helpers (`is_member`, `is_manager`, `my_role`). Without that, a policy on
  `memberships` that reads `memberships` recurses forever.
- Policies call `(select auth.uid())`, not `auth.uid()`, so Postgres evaluates it once per statement instead of once per
  row (Supabase's own performance advice).
- `reschedule_requests` has no UPDATE policy at all. A worker physically can't set their own request to `approved`;
  approval only exists as `decide_request()`, which checks for manager.
- Grants are explicit (`revoke` from `anon`, `grant` only what each table needs to `authenticated`). RLS decides rows,
  grants decide which operations exist.
- The service-role key is used in exactly one place: the cron route that resets the demo.
- Server Actions are public POST endpoints, so each validates input with zod and re-reads the user. Their checks give
  nicer error messages; the database is the actual gate.

## Data model

```
teams ─┬─ memberships (team_id, user_id, role)        profiles (1:1 with auth.users)
       ├─ shifts (starts_at, ends_at, assignee_id) ─┬─ waitlist (shift_id, user_id, created_at)
       │                                            └─ reschedule_requests (new times, status)
       └─ activity (feed, written only by functions)
```

All of it is in [`supabase/migrations`](supabase/migrations). The policies are commented.

## Tests

`supabase/tests/rls.test.ts` creates a database, applies the migrations on top of a small stand-in for the Supabase
`auth` schema, inserts a fixture (an owner, a manager, two workers, an outsider with their own team), and then switches
role the way PostgREST does: `set role authenticated` plus the JWT `sub` claim. Each test runs in a transaction that is
rolled back.

What is covered: team isolation, worker can't edit/create/delete shifts, double-booking is refused, claim/release rules,
waitlist promotion, nobody queues someone else, only the assignee asks to move a shift, a worker can't approve their own
request, managers can't add managers or promote themselves, the last owner can't leave, the demo reset is service-role
only.

```bash
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:db
```

The tests were checked the other way too: loosening a policy (e.g. letting any member update shifts) makes them fail.

## Running it

```bash
cp .env.example .env.local        # fill in your Supabase project values
npx supabase link --project-ref <ref>
npx supabase db push              # applies supabase/migrations
node --env-file=.env.local scripts/seed-demo.mjs   # demo accounts + demo team
# (or paste supabase/seed-demo-users.sql into the SQL editor)
npm run dev
```

Regenerate types after changing the schema: `DATABASE_URL=... npm run db:types`.

The demo resets hourly via `pg_cron` inside Supabase (see the `_cron.sql` migration). Without pg_cron, call the route from any scheduler:

```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/cron/reset-demo
```

## Project layout

```
src/proxy.ts                    session refresh + redirect for signed-out users (Next 16 "proxy", formerly middleware)
src/lib/supabase/server.ts      per-request client acting as the user; service client for the cron only
src/lib/dal.ts                  current user, team + role (a non-member gets 404, RLS returns nothing)
src/app/t/[teamId]/page.tsx     week board
src/app/t/[teamId]/actions.ts   all Server Actions
src/app/t/[teamId]/security/    the "try to break it" playground
supabase/migrations/            schema, RLS, functions, demo reset
supabase/tests/                 RLS tests
```

## Trade-offs and what I'd do next

- **One assignee per shift.** Real rosters often need "3 baristas". It would become a `shift_slots` table; the overlap
  constraint moves there.
- **Times are stored in UTC, shown in the team's time zone.** Shifts crossing midnight work; DST edge cases are handled
  by `date-fns/tz` but not tested separately.
- **No realtime yet.** Supabase Realtime respects RLS, so subscribing to `shifts` for the team is the natural next step.
- **Invites by e-mail need an existing account.** A proper invite (token, accept page) is a small extra table.
- **Notifications** (e-mail/Telegram when a waitlist promotes you) would go into a database webhook or an Edge Function.
