alter table public.endpoints
  add column if not exists alert_webhook_url text;

grant select, insert, update, delete
  on public.endpoints to authenticated;
grant select
  on public.monitor_logs to authenticated;
grant select, insert, update, delete
  on public.endpoints to service_role;
grant select, insert, update, delete
  on public.monitor_logs to service_role;
