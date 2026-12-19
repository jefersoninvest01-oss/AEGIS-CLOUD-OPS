alter table public.endpoints add column if not exists alert_email_enabled boolean not null default true;
