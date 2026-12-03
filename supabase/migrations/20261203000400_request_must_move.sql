-- Found while testing the live demo: a worker could send a "move" request
-- with the same hours as the shift, or for a shift that has already started.
-- Both are noise for the manager, so the insert policy now refuses them.
drop policy "requests: assignee asks for own shift" on public.reschedule_requests;

create policy "requests: assignee asks for own shift" on public.reschedule_requests
  for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.shifts s
      where s.id = shift_id
        and s.assignee_id = (select auth.uid())
        and s.starts_at > now()
        and (s.starts_at, s.ends_at) is distinct from (new_starts_at, new_ends_at)
    )
  );
