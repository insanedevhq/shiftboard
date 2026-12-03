-- Demo data for the public showcase. The five demo accounts are created by
-- scripts/seed-demo.mjs through the Supabase Admin API (so they are real auth
-- users with passwords); this function only (re)builds their team and a
-- realistic two-week schedule around "now". It runs hourly, so whatever
-- visitors break in the demo heals itself.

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
  v_team    uuid;
  v_day     date;
  v_monday  date := date_trunc('week', (now() at time zone 'Europe/Kyiv'))::date;
  v_req_shift uuid;
  i int;
begin
  if v_owner is null or v_manager is null or v_wes is null or v_ira is null or v_taras is null then
    raise exception 'Demo users are missing, run scripts/seed-demo.mjs first';
  end if;

  -- Drop every team any demo user belongs to (visitors may have created some).
  delete from public.teams t
  where exists (
    select 1 from public.memberships m
    where m.team_id = t.id and m.user_id in (v_owner, v_manager, v_wes, v_ira, v_taras)
  ) or t.created_by in (v_owner, v_manager, v_wes, v_ira, v_taras);

  update public.profiles set full_name = 'Olena Koval'  where id = v_owner;
  update public.profiles set full_name = 'Max Bondar'   where id = v_manager;
  update public.profiles set full_name = 'Wes Hrytsenko' where id = v_wes;
  update public.profiles set full_name = 'Ira Melnyk'   where id = v_ira;
  update public.profiles set full_name = 'Taras Lysenko' where id = v_taras;

  insert into public.teams (name, created_by) values ('Night Owl Coffee', v_owner)
  returning id into v_team;  -- trigger makes Olena the owner

  insert into public.memberships (team_id, user_id, role) values
    (v_team, v_manager, 'manager'),
    (v_team, v_wes,     'worker'),
    (v_team, v_ira,     'worker'),
    (v_team, v_taras,   'worker');

  -- Two weeks: morning (07-15) and evening (15-23) shifts, a few left open.
  for i in 0..13 loop
    v_day := v_monday + i;
    insert into public.shifts (team_id, title, starts_at, ends_at, assignee_id, created_by)
    values
      (v_team, 'Morning bar',
       (v_day + time '07:00') at time zone 'Europe/Kyiv',
       (v_day + time '15:00') at time zone 'Europe/Kyiv',
       case i % 3 when 0 then v_wes when 1 then v_ira else v_taras end,
       v_manager),
      (v_team, 'Evening bar',
       (v_day + time '15:00') at time zone 'Europe/Kyiv',
       (v_day + time '23:00') at time zone 'Europe/Kyiv',
       case when i % 4 = 3 then null else case i % 3 when 0 then v_ira when 1 then v_taras else v_wes end end,
       v_manager);
    if extract(isodow from v_day) in (5, 6) then
      insert into public.shifts (team_id, title, starts_at, ends_at, assignee_id, note, created_by)
      values (v_team, 'Weekend rush',
              (v_day + time '11:00') at time zone 'Europe/Kyiv',
              (v_day + time '17:00') at time zone 'Europe/Kyiv',
              null, 'Extra hands for brunch', v_manager);
    end if;
  end loop;

  -- Past shifts stay as history; only future open shifts matter for claiming.
  -- Someone is already waiting for a future open shift.
  insert into public.waitlist (shift_id, team_id, user_id)
  select s.id, v_team, v_taras
  from public.shifts s
  where s.team_id = v_team and s.assignee_id = v_wes and s.starts_at > now() + interval '1 day'
  order by s.starts_at limit 1;

  -- And one pending reschedule request for the manager to decide.
  select s.id into v_req_shift
  from public.shifts s
  where s.team_id = v_team and s.assignee_id = v_ira and s.starts_at > now() + interval '1 day'
  order by s.starts_at limit 1;
  if v_req_shift is not null then
    insert into public.reschedule_requests (shift_id, team_id, requested_by, new_starts_at, new_ends_at, reason)
    select s.id, v_team, v_ira, s.starts_at + interval '2 hours', s.ends_at + interval '2 hours', 'Uni lecture until 9'
    from public.shifts s where s.id = v_req_shift;
  end if;

  insert into public.activity (team_id, actor_id, kind, details)
  values (v_team, v_owner, 'demo_reset', '{}'::jsonb);
  return v_team;
end;
$$;

revoke execute on function public.reset_demo() from anon, authenticated, public;
grant execute on function public.reset_demo() to service_role;
