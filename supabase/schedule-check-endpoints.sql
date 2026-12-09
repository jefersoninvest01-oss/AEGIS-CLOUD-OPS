-- Run once in Supabase SQL Editor after enabling pg_cron, pg_net, and Vault.
-- Replace both placeholders before running. Never commit the secret value.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault with schema vault;

select vault.create_secret(
  'https://YOUR_PROJECT_REF.supabase.co/functions/v1/check-endpoints',
  'aegis_check_endpoints_url'
);

select vault.create_secret(
  'PASTE_THE_SAME_RANDOM_SECRET_USED_FOR_MONITOR_FUNCTION_SECRET',
  'aegis_monitor_function_secret'
);

select cron.unschedule(jobid)
from cron.job
where jobname = 'aegis-check-endpoints-every-5-minutes';

select cron.schedule(
  'aegis-check-endpoints-every-5-minutes',
  '*/5 * * * *',
  $$
    select net.http_post(
      url := (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'aegis_check_endpoints_url'
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-monitor-secret', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'aegis_monitor_function_secret'
        )
      ),
      body := '{}'::jsonb
    );
  $$
);
