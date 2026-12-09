create table if not exists public.monitor_logs (
  id uuid primary key default gen_random_uuid(),
  endpoint_id uuid not null references public.endpoints(id) on delete cascade,
  status_code integer,
  latencia_ms integer check (latencia_ms is null or latencia_ms >= 0),
  online boolean not null,
  erro_detalhe text,
  verificado_em timestamptz not null default now()
);

create index if not exists monitor_logs_endpoint_verified_idx
  on public.monitor_logs (endpoint_id, verificado_em desc);

alter table public.monitor_logs enable row level security;

drop policy if exists "Empresa visualiza logs dos seus endpoints"
  on public.monitor_logs;

create policy "Empresa visualiza logs dos seus endpoints"
  on public.monitor_logs
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.endpoints e
      where e.id = monitor_logs.endpoint_id
        and e.user_id = (select auth.uid())
    )
  );

grant select on public.monitor_logs to authenticated;
