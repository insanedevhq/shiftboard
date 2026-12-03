-- Shiftboard: crew scheduling with roles enforced in the database.
--
-- Design rule used everywhere below:
--   * plain reads and simple CRUD go through RLS policies on the tables;
--   * state transitions that touch several rows (claim a shift, release it and
--     promote the waitlist, approve a reschedule) go through SECURITY DEFINER
--     functions that check the caller's role themselves.
-- The UI never decides who may do what. If a button is hidden, the database
-- would still refuse the request.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.team_role as enum ('owner', 'manager', 'worker');
create type public.request_status as enum ('pending', 'approved', 'rejected', 'cancelled');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Foreign keys to people point at public.profiles (not auth.users) so the
-- API can embed names: shifts?select=*,assignee:profiles(full_name)
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null check (char_length(full_name) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.teams (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 80),
  timezone   text not null default 'Europe/Kyiv',
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.memberships (
  team_id    uuid not null references public.teams (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       public.team_role not null default 'worker',
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.shifts (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 60),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  assignee_id uuid references public.profiles (id) on delete set null,
  note        text check (char_length(note) <= 280),
  created_by  uuid not null default auth.uid() references auth.users (id),
  created_at  timestamptz not null default now(),
  constraint shift_has_length check (ends_at > starts_at),
  constraint shift_max_16h check (ends_at - starts_at <= interval '16 hours'),
  -- One person can't be in two places at once. Enforced by Postgres itself,
  -- so a race between two managers assigning the same worker can't slip through.
  constraint no_double_booking exclude using gist (
    assignee_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (assignee_id is not null)
);
create index shifts_team_time_idx on public.shifts (team_id, starts_at);
create index shifts_assignee_idx on public.shifts (assignee_id);

create table public.reschedule_requests (
  id            uuid primary key default gen_random_uuid(),
  shift_id      uuid not null references public.shifts (id) on delete cascade,
  team_id       uuid not null references public.teams (id) on delete cascade,
  requested_by  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  new_starts_at timestamptz not null,
  new_ends_at   timestamptz not null,
  reason        text check (char_length(reason) <= 280),
  status        public.request_status not null default 'pending',
  decided_by    uuid references auth.users (id),
  decided_at    timestamptz,
  created_at    timestamptz not null default now(),
  constraint request_has_length check (new_ends_at > new_starts_at)
);
-- At most one open request per shift.
create unique index one_pending_request_per_shift
  on public.reschedule_requests (shift_id) where status = 'pending';
create index requests_team_idx on public.reschedule_requests (team_id, status);

create table public.waitlist (
  shift_id   uuid not null references public.shifts (id) on delete cascade,
  team_id    uuid not null references public.teams (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key (shift_id, user_id)
);
create index waitlist_order_idx on public.waitlist (shift_id, created_at);

create table public.activity (
  id         bigint generated always as identity primary key,
  team_id    uuid not null references public.teams (id) on delete cascade,
  actor_id   uuid references public.profiles (id) on delete set null,
  kind       text not null,
  shift_id   uuid references public.shifts (id) on delete set null,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_team_idx on public.activity (team_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Role helpers
--
-- SECURITY DEFINER so a policy on memberships can ask "what is my role?"
-- without recursing into the memberships policy itself. `stable` + the
-- `(select auth.uid())` form lets Postgres evaluate them once per statement
-- instead of once per row.
-- ---------------------------------------------------------------------------

create or replace function public.my_role(p_team uuid)
returns public.team_role
language sql stable security definer set search_path = ''
as $$
  select m.role from public.memberships m
  where m.team_id = p_team and m.user_id = (select auth.uid())
$$;

create or replace function public.is_member(p_team uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.team_id = p_team and m.user_id = (select auth.uid())
  )
$$;

create or replace function public.is_manager(p_team uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.team_id = p_team and m.user_id = (select auth.uid())
      and m.role in ('owner', 'manager')
  )
$$;

-- Do two users share at least one team? Used to show names of teammates only.
create or replace function public.shares_team_with(p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships a
    join public.memberships b on b.team_id = a.team_id
    where a.user_id = (select auth.uid()) and b.user_id = p_user
  )
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- New auth user -> profile row.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1), 'New user')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Whoever creates a team becomes its owner.
create or replace function public.handle_new_team()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.memberships (team_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

create trigger on_team_created
  after insert on public.teams
  for each row execute function public.handle_new_team();

-- A team must always keep at least one owner.
create or replace function public.keep_one_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner')
     and exists (select 1 from public.teams t where t.id = old.team_id) -- team itself not being deleted
     and not exists (
       select 1 from public.memberships m
       where m.team_id = old.team_id and m.role = 'owner' and m.user_id <> old.user_id
     )
  then
    raise exception 'A team must keep at least one owner' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger memberships_keep_one_owner
  before update or delete on public.memberships
  for each row execute function public.keep_one_owner();

-- The assignee of a shift must be a member of that team.
create or replace function public.check_assignee_is_member()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.assignee_id is not null and not exists (
    select 1 from public.memberships m
    where m.team_id = new.team_id and m.user_id = new.assignee_id
  ) then
    raise exception 'Assignee is not a member of this team' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger shifts_assignee_is_member
  before insert or update of assignee_id, team_id on public.shifts
  for each row execute function public.check_assignee_is_member();

-- team_id on child rows is copied from the shift, never trusted from the client.
create or replace function public.copy_team_from_shift()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  select s.team_id into new.team_id from public.shifts s where s.id = new.shift_id;
  if new.team_id is null then
    raise exception 'Shift not found' using errcode = 'P0002';
  end if;
  return new;
end;
$$;

create trigger requests_copy_team
  before insert on public.reschedule_requests
  for each row execute function public.copy_team_from_shift();

create trigger waitlist_copy_team
  before insert on public.waitlist
  for each row execute function public.copy_team_from_shift();

-- When a shift loses its assignee, the first eligible person on the waitlist
-- gets it. "Eligible" = still a member and free at that time.
create or replace function public.promote_from_waitlist()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_next uuid;
begin
  if new.assignee_id is null and old.assignee_id is not null then
    select w.user_id into v_next
    from public.waitlist w
    join public.memberships m on m.team_id = new.team_id and m.user_id = w.user_id
    where w.shift_id = new.id
      and not exists (
        select 1 from public.shifts s
        where s.assignee_id = w.user_id
          and s.id <> new.id
          and tstzrange(s.starts_at, s.ends_at) && tstzrange(new.starts_at, new.ends_at)
      )
    order by w.created_at
    limit 1;

    if v_next is not null then
      update public.shifts set assignee_id = v_next where id = new.id;
      delete from public.waitlist where shift_id = new.id and user_id = v_next;
      insert into public.activity (team_id, actor_id, kind, shift_id, details)
      values (new.team_id, v_next, 'waitlist_promoted', new.id, '{}'::jsonb);
    end if;
  end if;
  return null;
end;
$$;

create trigger shifts_promote_waitlist
  after update of assignee_id on public.shifts
  for each row execute function public.promote_from_waitlist();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles            enable row level security;
alter table public.teams               enable row level security;
alter table public.memberships         enable row level security;
alter table public.shifts              enable row level security;
alter table public.reschedule_requests enable row level security;
alter table public.waitlist            enable row level security;
alter table public.activity            enable row level security;

-- profiles: see yourself and your teammates, edit only yourself.
create policy "profiles: read self and teammates" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_team_with(id));

create policy "profiles: update self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- teams
create policy "teams: members read" on public.teams
  for select to authenticated
  using (public.is_member(id) or created_by = (select auth.uid()));
  -- created_by lets `insert ... returning` see the row before the owner
  -- membership trigger has been observed by this statement's snapshot.

create policy "teams: anyone signed in can create, as themselves" on public.teams
  for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "teams: owner renames" on public.teams
  for update to authenticated
  using (public.my_role(id) = 'owner')
  with check (public.my_role(id) = 'owner');

create policy "teams: owner deletes" on public.teams
  for delete to authenticated
  using (public.my_role(id) = 'owner');

-- memberships
create policy "memberships: members read their team" on public.memberships
  for select to authenticated
  using (public.is_member(team_id));

-- Owners may add anyone with any role; managers may only add workers.
create policy "memberships: owner adds any, manager adds workers" on public.memberships
  for insert to authenticated
  with check (
    public.my_role(team_id) = 'owner'
    or (public.my_role(team_id) = 'manager' and role = 'worker')
  );

-- Only owners change roles, and never their own (prevents accidental lock-out
-- and self-promotion paths).
create policy "memberships: owner changes others' roles" on public.memberships
  for update to authenticated
  using (public.my_role(team_id) = 'owner' and user_id <> (select auth.uid()))
  with check (public.my_role(team_id) = 'owner' and user_id <> (select auth.uid()));

-- Owners remove anyone (except the last owner, see trigger), managers remove
-- workers, everyone may leave.
create policy "memberships: remove" on public.memberships
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    or public.my_role(team_id) = 'owner'
    or (public.my_role(team_id) = 'manager' and role = 'worker')
  );

-- shifts: everyone in the team sees the schedule; only managers edit it.
-- Workers change shifts only through claim_shift / release_shift below.
create policy "shifts: members read" on public.shifts
  for select to authenticated
  using (public.is_member(team_id));

create policy "shifts: managers create" on public.shifts
  for insert to authenticated
  with check (public.is_manager(team_id));

create policy "shifts: managers update" on public.shifts
  for update to authenticated
  using (public.is_manager(team_id))
  with check (public.is_manager(team_id));

create policy "shifts: managers delete" on public.shifts
  for delete to authenticated
  using (public.is_manager(team_id));

-- reschedule requests: a worker asks for their own shift; managers see all
-- requests of the team; workers see only their own.
create policy "requests: own or managed" on public.reschedule_requests
  for select to authenticated
  using (requested_by = (select auth.uid()) or public.is_manager(team_id));

create policy "requests: assignee asks for own shift" on public.reschedule_requests
  for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.shifts s
      where s.id = shift_id and s.assignee_id = (select auth.uid())
    )
  );
-- No UPDATE/DELETE policies: deciding and cancelling go through functions,
-- so a worker can't flip their own request to 'approved'.

-- waitlist: teammates see the queue; you can only queue yourself.
create policy "waitlist: members read" on public.waitlist
  for select to authenticated
  using (public.is_member(team_id));

create policy "waitlist: join as yourself" on public.waitlist
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.shifts s
      where s.id = shift_id
        and public.is_member(s.team_id)
        and s.assignee_id is distinct from (select auth.uid())
        and s.starts_at > now()
    )
  );

create policy "waitlist: leave yourself, managers remove anyone" on public.waitlist
  for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_manager(team_id));

-- activity: read-only feed, written only by functions/triggers.
create policy "activity: members read" on public.activity
  for select to authenticated
  using (public.is_member(team_id));

-- ---------------------------------------------------------------------------
-- Functions for multi-row state changes
-- ---------------------------------------------------------------------------

-- Worker takes an open shift.
create or replace function public.claim_shift(p_shift uuid)
returns public.shifts
language plpgsql security definer set search_path = ''
as $$
declare
  v_shift public.shifts;
begin
  select * into v_shift from public.shifts where id = p_shift for update;
  if not found or not public.is_member(v_shift.team_id) then
    raise exception 'Shift not found' using errcode = 'P0002';
  end if;
  if v_shift.assignee_id is not null then
    raise exception 'Shift is already taken, join the waitlist instead' using errcode = 'P0001';
  end if;
  if v_shift.starts_at <= now() then
    raise exception 'Shift has already started' using errcode = 'P0001';
  end if;

  update public.shifts set assignee_id = (select auth.uid())
  where id = p_shift
  returning * into v_shift;  -- no_double_booking may raise 23P01 here

  delete from public.waitlist where shift_id = p_shift and user_id = (select auth.uid());
  insert into public.activity (team_id, actor_id, kind, shift_id)
  values (v_shift.team_id, (select auth.uid()), 'shift_claimed', p_shift);
  return v_shift;
end;
$$;

-- Assignee gives a shift back (at least 12 h before start). The waitlist
-- trigger then hands it to the next person in line.
create or replace function public.release_shift(p_shift uuid)
returns public.shifts
language plpgsql security definer set search_path = ''
as $$
declare
  v_shift public.shifts;
begin
  select * into v_shift from public.shifts where id = p_shift for update;
  if not found or v_shift.assignee_id is distinct from (select auth.uid()) then
    raise exception 'You can only release your own shift' using errcode = '42501';
  end if;
  if v_shift.starts_at - now() < interval '12 hours' then
    raise exception 'Too late to release: less than 12 hours before start, ask a manager' using errcode = 'P0001';
  end if;

  insert into public.activity (team_id, actor_id, kind, shift_id)
  values (v_shift.team_id, (select auth.uid()), 'shift_released', p_shift);

  update public.shifts set assignee_id = null where id = p_shift;
  select * into v_shift from public.shifts where id = p_shift;
  return v_shift;
end;
$$;

-- Manager approves or rejects a reschedule request. Approval moves the shift.
create or replace function public.decide_request(p_request uuid, p_approve boolean)
returns public.reschedule_requests
language plpgsql security definer set search_path = ''
as $$
declare
  v_req public.reschedule_requests;
begin
  select * into v_req from public.reschedule_requests where id = p_request for update;
  if not found or not public.is_manager(v_req.team_id) then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'Request was already decided' using errcode = 'P0001';
  end if;

  if p_approve then
    update public.shifts
    set starts_at = v_req.new_starts_at, ends_at = v_req.new_ends_at
    where id = v_req.shift_id;  -- no_double_booking still applies
  end if;

  update public.reschedule_requests
  set status = case when p_approve then 'approved' else 'rejected' end::public.request_status,
      decided_by = (select auth.uid()),
      decided_at = now()
  where id = p_request
  returning * into v_req;

  insert into public.activity (team_id, actor_id, kind, shift_id, details)
  values (v_req.team_id, (select auth.uid()),
          case when p_approve then 'request_approved' else 'request_rejected' end,
          v_req.shift_id, '{}'::jsonb);
  return v_req;
end;
$$;

-- Requester withdraws their own pending request.
create or replace function public.cancel_request(p_request uuid)
returns public.reschedule_requests
language plpgsql security definer set search_path = ''
as $$
declare
  v_req public.reschedule_requests;
begin
  update public.reschedule_requests
  set status = 'cancelled', decided_at = now()
  where id = p_request and requested_by = (select auth.uid()) and status = 'pending'
  returning * into v_req;
  if not found then
    raise exception 'No pending request of yours with this id' using errcode = 'P0002';
  end if;
  return v_req;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants. Explicit, so the project works even where new tables are not
-- exposed to the API roles by default. RLS still decides which rows.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;

grant select, update            on public.profiles            to authenticated;
grant select, insert, update, delete on public.teams          to authenticated;
grant select, insert, update, delete on public.memberships    to authenticated;
grant select, insert, update, delete on public.shifts         to authenticated;
grant select, insert            on public.reschedule_requests to authenticated;
grant select, insert, delete    on public.waitlist            to authenticated;
grant select                    on public.activity            to authenticated;

grant execute on function public.my_role(uuid), public.is_member(uuid),
  public.is_manager(uuid), public.shares_team_with(uuid),
  public.claim_shift(uuid), public.release_shift(uuid),
  public.decide_request(uuid, boolean), public.cancel_request(uuid)
  to authenticated;

grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Inviting an existing user by e-mail. auth.users isn't readable by clients,
-- so the lookup lives here; the role rules mirror the memberships policy.
-- ---------------------------------------------------------------------------
create or replace function public.add_member_by_email(p_team uuid, p_email text, p_role public.team_role default 'worker')
returns public.memberships
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_row public.memberships;
  v_me public.team_role := public.my_role(p_team);
begin
  if v_me is null or v_me = 'worker' or (v_me = 'manager' and p_role <> 'worker') then
    raise exception 'Not allowed to add this member' using errcode = '42501';
  end if;
  select u.id into v_user from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'No user with this e-mail has signed up yet' using errcode = 'P0002';
  end if;
  insert into public.memberships (team_id, user_id, role)
  values (p_team, v_user, p_role)
  returning * into v_row;
  return v_row;
end;
$$;

revoke execute on function public.add_member_by_email(uuid, text, public.team_role) from anon, public;
grant execute on function public.add_member_by_email(uuid, text, public.team_role) to authenticated;
