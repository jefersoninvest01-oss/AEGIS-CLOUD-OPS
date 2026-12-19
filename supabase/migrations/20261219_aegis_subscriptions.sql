create table if not exists public.aegis_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null check (plan in ('starter','growth','enterprise')),
  status text not null default 'active' check (status in ('active','expired','cancelled')),
  current_period_end timestamptz not null,
  last_payment_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.aegis_payment_events (
  payment_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('starter','growth','enterprise')),
  amount numeric(10,2) not null,
  status text not null,
  processed_at timestamptz not null default now()
);
alter table public.aegis_subscriptions enable row level security;
alter table public.aegis_payment_events enable row level security;
drop policy if exists "own subscription read" on public.aegis_subscriptions;
create policy "own subscription read" on public.aegis_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "own payment events read" on public.aegis_payment_events;
create policy "own payment events read" on public.aegis_payment_events
  for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.aegis_subscriptions from anon, authenticated;
revoke insert, update, delete on public.aegis_payment_events from anon, authenticated;
grant select on public.aegis_subscriptions to authenticated;
grant select on public.aegis_payment_events to authenticated;
