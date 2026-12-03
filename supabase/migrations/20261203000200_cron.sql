-- Rebuild the demo every hour inside the database (no secret key needed by
-- the app). The /api/cron/reset-demo route stays as an alternative for
-- self-hosted Postgres without pg_cron.
create extension if not exists pg_cron;
select cron.schedule('reset-demo', '0 * * * *', $$select public.reset_demo()$$);
