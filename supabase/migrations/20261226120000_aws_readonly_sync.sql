-- Aegis: sync AWS somente leitura (Fase 2 concorrentes, 26/12/2026).
-- Idempotente: tabelas cloud_connections/finops_resources já existem no
-- projeto; aqui só entram as colunas que faltam para o sync de verdade.
alter table public.cloud_connections
  add column if not exists external_id text,
  add column if not exists sync_status text not null default 'PENDING_ACTIVATION',
  add column if not exists last_sync_error text,
  add column if not exists last_synced_at timestamptz;

alter table public.finops_resources
  add column if not exists connection_id uuid references public.cloud_connections(id) on delete cascade;

create index if not exists finops_resources_connection_idx
  on public.finops_resources (connection_id)
  where connection_id is not null;

comment on column public.cloud_connections.external_id is
  'ExternalId único da conexão (aegis-<uuid>) exigido na trust policy da IAM Role do cliente.';
comment on column public.cloud_connections.sync_status is
  'PENDING_ACTIVATION | OK | ERROR — last_synced_at só muda após sync real concluído.';
