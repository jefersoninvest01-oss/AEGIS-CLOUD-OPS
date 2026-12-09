# Supabase endpoint monitor setup

The worker runs only after it has been deployed and scheduled in Supabase. It
checks public HTTP/HTTPS endpoints every five minutes and writes results to
`public.monitor_logs`. HTTPS means the request completed over HTTPS; the worker
does not report certificate expiry dates or perform a security audit.

1. Confirm `public.endpoints` exists and has a `user_id` column associated with
   `auth.uid()`. Run `migrations/20261207130000_secure_endpoints_rls.sql` in the
   SQL Editor. It enables RLS and restricts endpoint access to the owning user.
2. Run `migrations/20261207120000_create_monitor_logs.sql` in the Supabase SQL
   Editor.
3. Install and authenticate the Supabase CLI, link this folder to the correct
   project, then deploy the function:

   ```powershell
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase secrets set MONITOR_FUNCTION_SECRET=YOUR_LONG_RANDOM_SECRET
   supabase functions deploy check-endpoints --no-verify-jwt
   ```

   Use a unique random secret of at least 32 bytes. The function also uses the
   hosted Supabase `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment
   values; never put the service-role key in the Vite app or commit it.
4. In the Supabase SQL Editor, replace the URL and secret placeholders in
   `schedule-check-endpoints.sql` and run it once. Use the same
   `MONITOR_FUNCTION_SECRET` value in the SQL script and the function secret.
   The script stores scheduler values in Vault and schedules a check every five
   minutes.
5. Confirm new rows appear in `monitor_logs`. Cloud accounts read their latest
   checks from this table; without the migration, function deployment, and
   schedule, the dashboard will show a setup error or wait for its first log.

Use a unique random `MONITOR_FUNCTION_SECRET` of at least 32 bytes. Keep it only
in Supabase secrets/Vault; do not send it in chat or commit it.

The function rejects local/private IP addresses, local hostnames, and redirects
to avoid probing internal services. It resolves DNS again immediately before
the request and blocks changed answers, but the Edge Runtime's `fetch` performs
its own DNS resolution, so this does not completely prevent DNS rebinding.
Provider-level egress controls or a proxy that blocks private and metadata
address ranges are still required for a strong guarantee.
