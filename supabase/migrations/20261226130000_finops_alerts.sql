-- Aegis: alertas FinOps orçamento/anomalia por e-mail (26/12/2026).
-- Idempotente. RLS: cada usuário só enxerga/altera as próprias linhas;
-- a Edge Function grava log/snapshot com service role.
create table if not exists public.finops_alert_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  orcamento_usd numeric not null check (orcamento_usd > 0),
  limiares integer[] not null default '{50,80,100}',
  anomalia_pct numeric not null default 30 check (anomalia_pct between 5 and 500),
  anomalia_min_usd numeric not null default 50 check (anomalia_min_usd >= 0),
  enabled boolean not null default true,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.finops_cost_snapshots (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  periodo text not null check (periodo ~ '^\d{4}-\d{2}$'),
  provedor text not null,
  servico text not null,
  custo_usd numeric not null default 0,
  atualizado_em timestamptz not null default now(),
  unique (user_id, periodo, provedor, servico)
);

create table if not exists public.finops_alert_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  dedupe_key text not null,
  tipo text not null,
  titulo text not null,
  detalhe text,
  email_para text,
  email_id text,
  status text not null default 'ENVIADO',
  criado_em timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

alter table public.finops_alert_settings enable row level security;
alter table public.finops_cost_snapshots enable row level security;
alter table public.finops_alert_log enable row level security;

drop policy if exists "Aegis alert settings owner" on public.finops_alert_settings;
create policy "Aegis alert settings owner" on public.finops_alert_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Aegis snapshots owner read" on public.finops_cost_snapshots;
create policy "Aegis snapshots owner read" on public.finops_cost_snapshots
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Aegis alert log owner read" on public.finops_alert_log;
create policy "Aegis alert log owner read" on public.finops_alert_log
  for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.finops_alert_settings, public.finops_cost_snapshots, public.finops_alert_log from anon, public;
grant select, insert, update, delete on public.finops_alert_settings to authenticated;
grant select on public.finops_cost_snapshots, public.finops_alert_log to authenticated;

comment on table public.finops_alert_log is
  'Dedupe de alertas FinOps: 1 envio por dedupe_key (ex.: orcamento:2026-12:80).';
