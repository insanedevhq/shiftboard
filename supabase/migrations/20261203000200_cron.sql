-- Rebuild the demo every hour inside the database (no secret key needed by
-- the app). Skipped where pg_cron isn't installed (plain Postgres in tests and
-- CI); the /api/cron/reset-demo route is the alternative there.
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('reset-demo', '0 * * * *', 'select public.reset_demo()');
  end if;
end
$do$;
