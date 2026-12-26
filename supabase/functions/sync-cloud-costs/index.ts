import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { syncAwsCosts } from "./awsSync.js";

// Sincronização de custos somente leitura. Hoje: AWS (IAM Role + ExternalId
// -> STS AssumeRole -> Cost Explorer). GCP/Azure retornam erro honesto até
// a fase deles — nunca sucesso simulado.
//
// Secrets necessários (Supabase Edge Function secrets, nunca no navegador):
//   AEGIS_AWS_ACCESS_KEY_ID / AEGIS_AWS_SECRET_ACCESS_KEY
//   (credencial da conta AWS do Aegis, só com sts:AssumeRole nas roles
//    dos clientes). Sem isso a função responde 503 SERVER_NOT_CONFIGURED.

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return json({ ok: true });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return json({ error: "Supabase não configurado no servidor.", code: "SERVER_NOT_CONFIGURED" }, 500);
  }

  const authHeader = request.headers.get("Authorization") || "";
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData?.user;
  if (userError || !user) return json({ error: "Faça login para sincronizar.", code: "UNAUTHORIZED" }, 401);

  let connectionId: string | undefined;
  try {
    connectionId = (await request.json())?.connection_id;
  } catch { /* corpo inválido cai na validação abaixo */ }
  if (!connectionId) return json({ error: "connection_id ausente.", code: "INVALID_INPUT" }, 400);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: conn, error: connError } = await admin
    .from("cloud_connections")
    .select("*")
    .eq("id", connectionId)
    .eq("user_id", user.id)
    .single();
  if (connError || !conn) return json({ error: "Conexão não encontrada para este usuário.", code: "NOT_FOUND" }, 404);

  if (conn.provider !== "AWS") {
    return json({
      error: `Sincronização automática de ${conn.provider} ainda não ativada. AWS é a primeira; use o CSV para ${conn.provider} enquanto isso.`,
      code: "PROVIDER_NOT_SUPPORTED",
    }, 422);
  }

  const serverCredentials = {
    accessKeyId: Deno.env.get("AEGIS_AWS_ACCESS_KEY_ID") || "",
    secretAccessKey: Deno.env.get("AEGIS_AWS_SECRET_ACCESS_KEY") || "",
  };

  try {
    const { period, rows, totalUsd } = await syncAwsCosts({
      roleArn: conn.account_identifier,
      externalId: conn.external_id,
      serverCredentials,
    });

    // Substitui só as linhas desta conexão; CSV/manual do usuário ficam.
    const { error: delError } = await admin
      .from("finops_resources")
      .delete()
      .eq("user_id", user.id)
      .eq("connection_id", conn.id)
      .eq("origem", "AWS_SYNC");
    if (delError) throw new Error(`Falha ao limpar sincronização anterior: ${delError.message}`);

    if (rows.length > 0) {
      const { error: insError } = await admin.from("finops_resources").insert(
        rows.map((r) => ({ ...r, user_id: user.id, connection_id: conn.id })),
      );
      if (insError) throw new Error(`Falha ao gravar custos sincronizados: ${insError.message}`);
    }

    const syncedAt = new Date().toISOString();
    await admin.from("cloud_connections").update({
      last_synced_at: syncedAt,
      sync_status: "OK",
      last_sync_error: null,
    }).eq("id", conn.id);

    return json({ ok: true, period, servicos: rows.length, total_usd: totalUsd, synced_at: syncedAt });
  } catch (error) {
    const code = (error as { code?: string }).code || "SYNC_FAILED";
    const message = error instanceof Error ? error.message : "Falha na sincronização AWS.";
    await admin.from("cloud_connections").update({
      sync_status: code === "SERVER_NOT_CONFIGURED" ? "PENDING_ACTIVATION" : "ERROR",
      last_sync_error: message.slice(0, 500),
    }).eq("id", conn.id);
    const status = code === "SERVER_NOT_CONFIGURED" ? 503 : code.startsWith("INVALID") ? 422 : 502;
    return json({ error: message, code }, status);
  }
});
