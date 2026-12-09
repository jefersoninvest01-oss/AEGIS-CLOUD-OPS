alter table public.endpoints enable row level security;

drop policy if exists "Aegis endpoint owner access"
  on public.endpoints;

drop policy if exists "Aegis endpoint owner restriction"
  on public.endpoints;

create policy "Aegis endpoint owner access"
  on public.endpoints
  as permissive
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Aegis endpoint owner restriction"
  on public.endpoints
  as restrictive
  for all
  to public
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.endpoints from anon, public;
grant select, insert, delete on public.endpoints to authenticated;
