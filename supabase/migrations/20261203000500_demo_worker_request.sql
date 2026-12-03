-- Demo v3: Wes (the worker visitors log in as) also has a pending move
-- request. The security playground's "approve by flipping status" attack
-- needs a request the worker can see; before, it had nothing to try on.

create or replace function public.reset_demo()
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner   uuid := (select id from auth.users where email = 'owner@shiftboard.demo');
  v_manager uuid := (select id from auth.users where email = 'manager@shiftboard.demo');
  v_wes     uuid := (select id from auth.users where email = 'worker@shiftboard.demo');
  v_ira     uuid := (select id from auth.users where email = 'ira@shiftboard.demo');
  v_taras   uuid := (select id from auth.users where email = 'taras@shiftboard.demo');
  v_tz      text := 'Europe/Kyiv';
  v_today   date := (now() at time zone 'Europe/Kyiv')::date;
  v_team    uuid;
  v_day     date;
  v_shift   uuid;
  i int;
begin
  if v_owner is null or v_manager is null or v_wes is null or v_ira is null or v_taras is null then
    raise exception 'Demo users are missing, run supabase/seed-demo-users.sql first';
  end if;

  -- Drop every team any demo user belongs to (visitors may have created some).
  delete from public.teams t
  where exists (
    select 1 from public.memberships m
    where m.team_id = t.id and m.user_id in (v_owner, v_manager, v_wes, v_ira, v_taras)
  ) or t.created_by in (v_owner, v_manager, v_wes, v_ira, v_taras);

  update public.profiles set full_name = 'Olena Koval'   where id = v_owner;
  update public.profiles set full_name = 'Max Bondar'    where id = v_manager;
  update public.profiles set full_name = 'Wes Hrytsenko' where id = v_wes;
  update public.profiles set full_name = 'Ira Melnyk'    where id = v_ira;
  update public.profiles set full_name = 'Taras Lysenko' where id = v_taras;

  insert into public.teams (name, created_by) values ('Night Owl Coffee', v_owner)
  returning id into v_team;  -- trigger makes Olena the owner

  insert into public.memberships (team_id, user_id, role) values
    (v_team, v_manager, 'manager'),
    (v_team, v_wes,     'worker'),
    (v_team, v_ira,     'worker'),
    (v_team, v_taras,   'worker');

  -- From a week ago to two weeks ahead. i = 7 is today.
  for i in 0..21 loop
    v_day := v_today - 7 + i;
    insert into public.shifts (team_id, title, starts_at, ends_at, assignee_id, created_by)
    values
      (v_team, 'Morning bar',
       (v_day + time '07:00') at time zone v_tz,
       (v_day + time '15:00') at time zone v_tz,
       case i % 3 when 0 then v_ira when 1 then v_wes else v_taras end,
       v_manager),
      (v_team, 'Evening bar',
       (v_day + time '15:00') at time zone v_tz,
       (v_day + time '23:00') at time zone v_tz,
       -- Tomorrow (i = 8) and every fourth day after it is left open.
       case when i >= 8 and i % 4 = 0 then null
            else case i % 3 when 0 then v_taras when 1 then v_ira else v_wes end end,
       v_manager);
    if extract(isodow from v_day) in (5, 6) then
      insert into public.shifts (team_id, title, starts_at, ends_at, assignee_id, note, created_by)
      values (v_team, 'Weekend rush',
              (v_day + time '11:00') at time zone v_tz,
              (v_day + time '17:00') at time zone v_tz,
              -- In the past it went to whoever had no bar shift that day.
              case when v_day < v_today then case i % 3 when 0 then v_wes when 1 then v_taras else v_ira end end,
              'Extra hands for brunch', v_manager);
    end if;
  end loop;

  -- Taras waits for one of Wes's shifts, Wes waits for one of Ira's.
  insert into public.waitlist (shift_id, team_id, user_id, created_at)
  select s.id, v_team, v_taras, now() - interval '5 hours'
  from public.shifts s
  where s.team_id = v_team and s.assignee_id = v_wes and s.starts_at > now() + interval '1 day'
  order by s.starts_at limit 1;

  insert into public.waitlist (shift_id, team_id, user_id, created_at)
  select s.id, v_team, v_wes, now() - interval '3 hours'
  from public.shifts s
  where s.team_id = v_team and s.assignee_id = v_ira and s.title = 'Evening bar'
    and s.starts_at > now() + interval '2 days'
  order by s.starts_at limit 1;

  -- One pending reschedule request for the manager to decide.
  select s.id into v_shift
  from public.shifts s
  where s.team_id = v_team and s.assignee_id = v_ira and s.title = 'Morning bar'
    and s.starts_at > now() + interval '1 day'
  order by s.starts_at limit 1;
  if v_shift is not null then
    insert into public.reschedule_requests (shift_id, team_id, requested_by, new_starts_at, new_ends_at, reason, created_at)
    select s.id, v_team, v_ira, s.starts_at + interval '2 hours', s.ends_at + interval '2 hours',
           'Uni lecture until 9', now() - interval '2 hours'
    from public.shifts s where s.id = v_shift;
  end if;

  -- Wes has a request of his own, so "Try to break it" always has one to tamper with.
  insert into public.reschedule_requests (shift_id, team_id, requested_by, new_starts_at, new_ends_at, reason, created_at)
  select s.id, v_team, v_wes, s.starts_at - interval '1 hour', s.ends_at - interval '1 hour',
         'Can I start an hour earlier?', now() - interval '40 minutes'
  from public.shifts s
  where s.team_id = v_team and s.assignee_id = v_wes and s.starts_at > now() + interval '1 day'
    and not exists (select 1 from public.waitlist w where w.shift_id = s.id)
  order by s.starts_at limit 1;

  -- A little history so the activity feed reads like a real week.
  insert into public.activity (team_id, actor_id, kind, shift_id, created_at)
  select v_team, x.actor, x.kind,
         (select s.id from public.shifts s
          where s.team_id = v_team and s.starts_at < now() order by s.starts_at desc offset x.n limit 1),
         now() - x.ago
  from (values
    (v_wes,   'shift_claimed',     2, interval '2 days 4 hours'),
    (v_taras, 'shift_released',    5, interval '1 day 9 hours'),
    (v_ira,   'waitlist_promoted', 5, interval '1 day 9 hours'),
    (v_manager, 'request_approved', 3, interval '20 hours'),
    (v_wes,   'shift_claimed',     1, interval '6 hours')
  ) as x(actor, kind, n, ago);

  insert into public.activity (team_id, actor_id, kind, details)
  values (v_team, v_owner, 'demo_reset', '{}'::jsonb);
  return v_team;
end;
$$;

revoke execute on function public.reset_demo() from anon, authenticated, public;
grant execute on function public.reset_demo() to service_role;
