/**
 * RLS tests. They run the real migration on a real Postgres and then act as
 * different users exactly the way PostgREST does: `set role authenticated`
 * plus the JWT `sub` claim. Every test runs in a transaction that is rolled
 * back, so tests don't affect each other.
 *
 *   DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:db
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from 'vitest'

const ADMIN_URL = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres'
const DB = 'shiftboard_rls_test'
const dir = join(__dirname, '..')

const ids = {
  owner: '00000000-0000-4000-8000-000000000001',
  manager: '00000000-0000-4000-8000-000000000002',
  worker: '00000000-0000-4000-8000-000000000003',
  worker2: '00000000-0000-4000-8000-000000000004',
  outsider: '00000000-0000-4000-8000-000000000005',
  team: '10000000-0000-4000-8000-000000000001',
  otherTeam: '10000000-0000-4000-8000-000000000002',
  openShift: '20000000-0000-4000-8000-000000000001',
  workerShift: '20000000-0000-4000-8000-000000000002',
  soonShift: '20000000-0000-4000-8000-000000000003',
  otherTeamShift: '20000000-0000-4000-8000-000000000004',
}

let db: pg.Client

async function as(user: keyof typeof ids | null, sql: string, params: unknown[] = []) {
  await db.query('reset role')
  if (user) {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: ids[user], role: 'authenticated' })])
    await db.query('set local role authenticated')
  } else {
    await db.query(`select set_config('request.jwt.claims', '', true)`)
    await db.query('set local role anon')
  }
  await db.query('savepoint q')
  try {
    const res = await db.query(sql, params)
    await db.query('release savepoint q')
    return res
  } catch (e) {
    await db.query('rollback to savepoint q')
    throw e
  } finally {
    await db.query('reset role')
  }
}

beforeAll(async () => {
  const admin = new pg.Client({ connectionString: ADMIN_URL })
  await admin.connect()
  await admin.query(`drop database if exists ${DB}`)
  await admin.query(`create database ${DB}`)
  await admin.end()

  const url = new URL(ADMIN_URL)
  url.pathname = `/${DB}`
  db = new pg.Client({ connectionString: url.toString() })
  await db.connect()
  await db.query(readFileSync(join(dir, 'tests/supabase-stub.sql'), 'utf8'))
  for (const f of readdirSync(join(dir, 'migrations')).sort()) {
    await db.query(readFileSync(join(dir, 'migrations', f), 'utf8'))
  }

  // Fixture, inserted as the database owner (bypasses RLS on purpose).
  await db.query(`
    insert into auth.users (id, email, raw_user_meta_data) values
      ('${ids.owner}',    'owner@demo.test',    '{"full_name":"Olena Owner"}'),
      ('${ids.manager}',  'manager@demo.test',  '{"full_name":"Max Manager"}'),
      ('${ids.worker}',   'worker@demo.test',   '{"full_name":"Wes Worker"}'),
      ('${ids.worker2}',  'worker2@demo.test',  '{"full_name":"Willa Worker"}'),
      ('${ids.outsider}', 'outsider@demo.test', '{"full_name":"Oscar Outsider"}');
    insert into public.teams (id, name, created_by) values
      ('${ids.team}', 'Demo Crew', '${ids.owner}'),
      ('${ids.otherTeam}', 'Other Crew', '${ids.outsider}');
    insert into public.memberships (team_id, user_id, role) values
      ('${ids.team}', '${ids.manager}', 'manager'),
      ('${ids.team}', '${ids.worker}',  'worker'),
      ('${ids.team}', '${ids.worker2}', 'worker');
    insert into public.shifts (id, team_id, title, starts_at, ends_at, assignee_id, created_by) values
      ('${ids.openShift}',   '${ids.team}', 'Open',   now() + interval '2 days',  now() + interval '2 days 8 hours', null,              '${ids.manager}'),
      ('${ids.workerShift}', '${ids.team}', 'Wes',    now() + interval '3 days',  now() + interval '3 days 8 hours', '${ids.worker}',   '${ids.manager}'),
      ('${ids.soonShift}',   '${ids.team}', 'Soon',   now() + interval '2 hours', now() + interval '10 hours',       '${ids.worker}',   '${ids.manager}'),
      ('${ids.otherTeamShift}', '${ids.otherTeam}', 'Secret', now() + interval '1 day', now() + interval '1 day 4 hours', '${ids.outsider}', '${ids.outsider}');
  `)
})

afterAll(async () => {
  await db?.end()
})

beforeEach(async () => {
  await db.query('begin')
})
afterEach(async () => {
  await db.query('rollback')
})

describe('isolation between teams', () => {
  it('anonymous visitors see nothing', async () => {
    await expect(as(null, 'select * from public.shifts')).rejects.toThrow(/permission denied/)
  })

  it('a member sees only their own team', async () => {
    const { rows } = await as('worker', 'select team_id from public.shifts')
    expect(rows.length).toBe(3)
    expect(rows.every((r) => r.team_id === ids.team)).toBe(true)
  })

  it('an outsider sees none of our shifts, members or profiles', async () => {
    const shifts = await as('outsider', `select * from public.shifts where team_id = $1`, [ids.team])
    const members = await as('outsider', `select * from public.memberships where team_id = $1`, [ids.team])
    const profiles = await as('outsider', `select * from public.profiles where id = $1`, [ids.worker])
    expect([shifts.rowCount, members.rowCount, profiles.rowCount]).toEqual([0, 0, 0])
  })

  it('a manager cannot create shifts in someone else\'s team', async () => {
    await expect(
      as('manager', `insert into public.shifts (team_id, title, starts_at, ends_at) values ($1, 'x', now() + interval '1 day', now() + interval '1 day 1 hour')`, [ids.otherTeam]),
    ).rejects.toThrow(/row-level security/)
  })
})

describe('shifts', () => {
  it('a worker cannot edit shifts directly, not even to take one', async () => {
    const res = await as('worker', `update public.shifts set assignee_id = $1 where id = $2`, [ids.worker, ids.openShift])
    expect(res.rowCount).toBe(0)
  })

  it('a worker cannot create or delete shifts', async () => {
    await expect(
      as('worker', `insert into public.shifts (team_id, title, starts_at, ends_at) values ($1, 'x', now() + interval '1 day', now() + interval '1 day 1 hour')`, [ids.team]),
    ).rejects.toThrow(/row-level security/)
    const del = await as('worker', `delete from public.shifts where id = $1`, [ids.workerShift])
    expect(del.rowCount).toBe(0)
  })

  it('a manager creates and assigns shifts', async () => {
    const res = await as(
      'manager',
      `insert into public.shifts (team_id, title, starts_at, ends_at, assignee_id) values ($1, 'Bar', now() + interval '5 days', now() + interval '5 days 6 hours', $2) returning id`,
      [ids.team, ids.worker2],
    )
    expect(res.rowCount).toBe(1)
  })

  it('cannot assign someone who is not in the team', async () => {
    await expect(
      as('manager', `update public.shifts set assignee_id = $1 where id = $2`, [ids.outsider, ids.openShift]),
    ).rejects.toThrow(/not a member/)
  })

  it('the database refuses double-booking a person', async () => {
    await expect(
      as(
        'manager',
        `insert into public.shifts (team_id, title, starts_at, ends_at, assignee_id)
         select team_id, 'Overlap', starts_at + interval '1 hour', ends_at + interval '1 hour', assignee_id from public.shifts where id = $1`,
        [ids.workerShift],
      ),
    ).rejects.toThrow(/no_double_booking/)
  })
})

describe('claim, release and waitlist', () => {
  it('a worker claims an open shift', async () => {
    const { rows } = await as('worker2', `select assignee_id from public.claim_shift($1)`, [ids.openShift])
    expect(rows[0].assignee_id).toBe(ids.worker2)
  })

  it('cannot claim a taken shift', async () => {
    await expect(as('worker2', `select public.claim_shift($1)`, [ids.workerShift])).rejects.toThrow(/already taken/)
  })

  it('cannot claim a shift of another team', async () => {
    await expect(as('worker', `select public.claim_shift($1)`, [ids.otherTeamShift])).rejects.toThrow(/not found/)
  })

  it('only the assignee can release, and not at the last minute', async () => {
    await expect(as('worker2', `select public.release_shift($1)`, [ids.workerShift])).rejects.toThrow(/your own shift/)
    await expect(as('worker', `select public.release_shift($1)`, [ids.soonShift])).rejects.toThrow(/Too late/)
  })

  it('a released shift goes to the first person on the waitlist', async () => {
    await as('worker2', `insert into public.waitlist (shift_id) values ($1)`, [ids.workerShift])
    await as('worker', `select public.release_shift($1)`, [ids.workerShift])
    const { rows } = await as('worker', `select assignee_id from public.shifts where id = $1`, [ids.workerShift])
    expect(rows[0].assignee_id).toBe(ids.worker2)
    const left = await as('worker2', `select * from public.waitlist where shift_id = $1`, [ids.workerShift])
    expect(left.rowCount).toBe(0)
  })

  it('you cannot put someone else on the waitlist', async () => {
    await expect(
      as('worker', `insert into public.waitlist (shift_id, user_id) values ($1, $2)`, [ids.openShift, ids.worker2]),
    ).rejects.toThrow(/row-level security/)
  })

  it('outsiders cannot join our waitlist', async () => {
    await expect(as('outsider', `insert into public.waitlist (shift_id) values ($1)`, [ids.openShift])).rejects.toThrow(
      /row-level security/,
    )
  })
})

describe('reschedule requests', () => {
  const ask = (who: keyof typeof ids, shift: string) =>
    as(
      who,
      `insert into public.reschedule_requests (shift_id, new_starts_at, new_ends_at, reason)
       select id, starts_at + interval '1 day', ends_at + interval '1 day', 'exam' from public.shifts where id = $1
       returning id`,
      [shift],
    )

  it('only the assignee can ask to move a shift', async () => {
    await expect(ask('worker2', ids.workerShift)).rejects.toThrow(/row-level security/)
    const { rowCount } = await ask('worker', ids.workerShift)
    expect(rowCount).toBe(1)
  })

  it('a request has to actually move the shift', async () => {
    const same = as(
      'worker',
      `insert into public.reschedule_requests (shift_id, new_starts_at, new_ends_at)
       select id, starts_at, ends_at from public.shifts where id = $1`,
      [ids.workerShift],
    )
    await expect(same).rejects.toThrow(/row-level security/)
  })

  it('a worker cannot approve their own request', async () => {
    const { rows } = await ask('worker', ids.workerShift)
    const upd = await as('worker', `update public.reschedule_requests set status = 'approved' where id = $1`, [rows[0].id]).catch(
      (e) => e,
    )
    expect(String(upd)).toMatch(/permission denied/)
    await expect(as('worker', `select public.decide_request($1, true)`, [rows[0].id])).rejects.toThrow(/not found/)
  })

  it('other workers do not see my requests, managers do', async () => {
    await ask('worker', ids.workerShift)
    expect((await as('worker2', 'select * from public.reschedule_requests')).rowCount).toBe(0)
    expect((await as('manager', 'select * from public.reschedule_requests')).rowCount).toBe(1)
  })

  it('approval moves the shift', async () => {
    const { rows } = await ask('worker', ids.workerShift)
    const before = await as('manager', 'select starts_at from public.shifts where id = $1', [ids.workerShift])
    await as('manager', `select public.decide_request($1, true)`, [rows[0].id])
    const after = await as('manager', 'select starts_at from public.shifts where id = $1', [ids.workerShift])
    expect(after.rows[0].starts_at.getTime() - before.rows[0].starts_at.getTime()).toBe(24 * 3600 * 1000)
  })
})

describe('team roles', () => {
  it('a manager can add workers but not managers', async () => {
    await expect(as('manager', `select public.add_member_by_email($1, 'outsider@demo.test', 'manager')`, [ids.team])).rejects.toThrow(
      /Not allowed/,
    )
    const { rowCount } = await as('manager', `select public.add_member_by_email($1, 'outsider@demo.test', 'worker')`, [ids.team])
    expect(rowCount).toBe(1)
  })

  it('a manager cannot promote themselves', async () => {
    const res = await as('manager', `update public.memberships set role = 'owner' where user_id = $1`, [ids.manager])
    expect(res.rowCount).toBe(0)
  })

  it('a worker cannot remove a teammate', async () => {
    const res = await as('worker', `delete from public.memberships where user_id = $1`, [ids.worker2])
    expect(res.rowCount).toBe(0)
  })

  it('the last owner cannot leave', async () => {
    await expect(as('owner', `delete from public.memberships where user_id = $1`, [ids.owner])).rejects.toThrow(/at least one owner/)
  })

  it('creating a team makes you its owner', async () => {
    const { rows } = await as('worker', `insert into public.teams (name) values ('My own crew') returning id`)
    const role = await as('worker', 'select public.my_role($1) as role', [rows[0].id])
    expect(role.rows[0].role).toBe('owner')
  })
})

describe('demo reset', () => {
  it('only the service role may reset the demo', async () => {
    await expect(as('owner', 'select public.reset_demo()')).rejects.toThrow(/permission denied/)
  })

  it('builds the demo team and wipes what visitors did', async () => {
    await db.query(`insert into auth.users (email) values
      ('owner@shiftboard.demo'), ('manager@shiftboard.demo'), ('worker@shiftboard.demo'),
      ('ira@shiftboard.demo'), ('taras@shiftboard.demo')`)
    await db.query('set local role service_role')
    const first = (await db.query('select public.reset_demo() as id')).rows[0].id
    const second = (await db.query('select public.reset_demo() as id')).rows[0].id
    await db.query('reset role')
    expect(second).not.toBe(first)
    const teams = await db.query(`select count(*)::int as n from public.teams where name = 'Night Owl Coffee'`)
    expect(teams.rows[0].n).toBe(1)
    const shifts = await db.query('select count(*)::int as n from public.shifts where team_id = $1', [second])
    expect(shifts.rows[0].n).toBeGreaterThan(28)
    const pending = await db.query(`select count(*)::int as n from public.reschedule_requests where team_id = $1 and status = 'pending'`, [second])
    expect(pending.rows[0].n).toBe(2)
    const waiting = await db.query('select count(*)::int as n from public.waitlist where team_id = $1', [second])
    expect(waiting.rows[0].n).toBe(2)
    // The board rolls with the calendar: there is always something to claim soon.
    const open = await db.query(
      `select count(*)::int as n from public.shifts
       where team_id = $1 and assignee_id is null and starts_at between now() and now() + interval '3 days'`,
      [second],
    )
    expect(open.rows[0].n).toBeGreaterThan(0)
  })
})
