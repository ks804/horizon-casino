-- Monday 00:05 KST (Sunday 15:05 UTC): store last week's top ten.
-- Only where pg_cron exists (Supabase); a no-op elsewhere (PGlite tests).
-- cron.schedule with an existing job name replaces it, so re-applying keeps one job.
do $migration$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    grant usage on schema cron to postgres;
    grant all privileges on all tables in schema cron to postgres;
    perform cron.schedule(
      'weekly-ranking-snapshot',
      '5 15 * * 0',
      $$select public._snapshot_weekly_ranking(public._kst_week_start(now()) - 7)$$
    );
  end if;
end
$migration$;
