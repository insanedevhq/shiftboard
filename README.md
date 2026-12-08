# Shiftboard

> A portfolio project by **Serhii Rudyk**, full-stack developer. I built it end to end: product, UI, database, tests, deploy.

**In plain words:** a shared weekly shift board for a small team. The manager plans who works when; staff take free
shifts, give them back, queue for them or ask to move them. The point of the project: these rules can't be bypassed,
not even with a direct API call.

Crew scheduling for a small team (a café, a shop, a warehouse shift) where **the database enforces who may do what**.
Next.js App Router on the front, Supabase (Postgres + Auth) behind it, and every permission written as a Row Level
Security policy or a Postgres function.

**Live demo:** https://shiftboard.insanedev.dev — one click to enter as owner, manager or worker; inside, a short "What to try" list gives three things to do for each role. The demo team is
rebuilt every hour, so break whatever you like.

![Landing page](docs/screens/landing.png)

| | |
|---|---|
| Frontend | Next.js 16 (App Router, Server Components, Server Actions), React 19, Tailwind CSS 4 |
| Backend | Supabase: Postgres 17, Auth, PostgREST. No custom API server |
| Security | RLS on every table, `SECURITY DEFINER` functions for multi-row changes, exclusion constraint against double-booking |
| Tests | 28 Vitest tests that run the real migrations on Postgres and act as each role |
| Deploy | Docker (Next standalone output) on Coolify, CI on GitHub Actions |

## Case study

### The problem

Small teams run their rota in a group chat and a spreadsheet. Three things go wrong all the time: two people think
they have the same shift, someone drops a shift and nobody picks it up, and "can I swap?" gets lost in the chat.
The obvious fix is an app with roles. The less obvious part is making the roles real: in most CRUD apps the
permissions live in the UI and the API handlers, and one forgotten check opens everything.

### The approach

Put the rules where the data is. The browser talks to Postgres through Supabase with the user's own token, so the
database has to say no by itself. The app server adds nicer error messages, not security. The live demo has a page
that proves it by attacking the API from the browser.

### The screens

**Manager's week.** Stats on top (shifts, open ahead, coverage, requests to decide), the week grid with today
highlighted, requests on the right with the old and new times side by side, crew hours as bars, and an activity
timeline written only by database functions.

![Manager board](docs/screens/board-manager.png)

**Worker's week.** Same page, same queries. What differs is what RLS returns: a worker sees their own requests only,
and their own shifts are highlighted. "You're #1 in line" comes from the waitlist order.

![Worker board](docs/screens/board-worker.png)

**Shift details.** Clicking a shift opens a dialog that offers only what applies to you right now: claim an open
shift, join or leave a waitlist, give your shift back or ask to move it, and for managers, assign or delete.

| Open shift | On the waitlist | Manager view |
|---|---|---|
| ![Open shift](docs/screens/shift-dialog-open.png) | ![Waitlist](docs/screens/shift-dialog-waitlist.png) | ![Manager dialog](docs/screens/shift-dialog-manager.png) |

**Team and permissions.** Owners change roles, managers add and remove workers only. The table at the bottom lists
every action per role and the policy or function that enforces it, so a reviewer can check the claim in the
migration.

![Team page](docs/screens/team-owner.png)

**Try to break it.** Seven attacks run from the browser with the signed-in user's session, skipping the Next.js server
entirely: read other teams, take a shift with a direct `UPDATE`, promote yourself, approve your own request, queue a
teammate, forge the activity log, call the admin reset. The scoreboard shows how many the database refused.

![Security playground](docs/screens/security-worker.png)

**On a phone.** The landing and the board at 390 px. The board stacks by day and starts from today.

<p><img src="docs/screens/mobile.png" alt="Landing and board on a phone" width="560"></p>

### Things that broke on the way (and what they taught)

- **The live board was empty, locally it was fine.** PostgREST found two paths from `shifts` to `profiles`
  (the assignee, and many-to-many through `waitlist`) and refused the embed with `PGRST201`. The page swallowed the
  error and showed "No shifts". Fix: name the foreign key in every embed (`profiles!shifts_assignee_id_fkey`) and make
  the page throw on query errors, because RLS never errors, it only hides rows. An error is always a bug.
- **CI went red after adding the hourly reset.** `create extension pg_cron` exists on Supabase but not on plain
  Postgres in CI. The migration now checks `pg_available_extensions` first.
- **A worker could "request" the same hours.** Found by clicking through the demo. The insert policy now also requires
  a future shift and changed times. A test covers it, and it was checked to fail without the policy.
- **A demo frozen in time.** The first seed started on Monday, so on Sunday evening everything was in the past. The
  reset now builds a week back and two weeks ahead of today, with open shifts tomorrow, waitlists both ways and some
  history.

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
