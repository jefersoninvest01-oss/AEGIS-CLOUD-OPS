import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  avaliarAlertas, montarEmailAlerta, enviarEmailResend,
  periodoDe, periodoAnterior, validarConfigAlerta,
} from "./alerts.js";

// Alertas FinOps por e-mail: orçamento 50/80/100%, previsão de fim de mês
// e anomalia por serviço vs mês anterior. Dedupe por mês em
// finops_alert_log — o mesmo alerta nunca é reenviado.
//
// Secrets (Supabase Edge Function secrets, nunca no navegador):
//   RESEND_API_KEY, ALERT_FROM_EMAIL (remetente de domínio verificado
//   no Resend; sem domínio verificado o Resend só entrega ao dono da
//   conta — o erro real é devolvido, nunca sucesso simulado).
//
// POST {}  -> avalia o usuário logado, envia se houver alerta novo.
// POST { teste: true } -> envia e-mail de teste p/ o e-mail configurado.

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

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: request.headers.get("Authorization") || "" } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData?.user;
  if (userError || !user) return json({ error: "Faça login para avaliar alertas.", code: "UNAUTHORIZED" }, 401);

  let teste = false;
  try { teste = Boolean((await request.json())?.teste); } catch { /* corpo vazio ok */ }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: cfgRow } = await admin
    .from("finops_alert_settings").select("*").eq("user_id", user.id).maybeSingle();
  if (!cfgRow || !cfgRow.enabled) {
    return json({ ok: true, alertas: [], aviso: "Alertas desativados ou não configurados para este usuário." });
  }
  const config = {
    email: cfgRow.email,
    orcamentoUsd: Number(cfgRow.orcamento_usd),
    limiares: cfgRow.limiares || [50, 80, 100],
    anomaliaPct: Number(cfgRow.anomalia_pct ?? 30),
    anomaliaMinUsd: Number(cfgRow.anomalia_min_usd ?? 50),
  };
  const validacao = validarConfigAlerta(config);
  if (!validacao.ok) return json({ error: validacao.erros.join(" "), code: "INVALID_CONFIG" }, 422);

  const emailCfg = {
    apiKey: Deno.env.get("RESEND_API_KEY") || "",
    from: Deno.env.get("ALERT_FROM_EMAIL") || "",
  };

  if (teste) {
    try {
      const { id } = await enviarEmailResend({
        ...emailCfg, to: config.email,
        subject: "✅ Aegis: e-mail de teste de alertas FinOps",
        text: "Se você recebeu este e-mail, os alertas de orçamento/anomalia do Aegis estão chegando neste endereço.\n— Soluções Digitais Dev1",
        html: "<p>Se você recebeu este e-mail, os alertas de orçamento/anomalia do <strong>Aegis Cloud Ops</strong> estão chegando neste endereço.</p><p>— Soluções Digitais Dev1</p>",
      });
      return json({ ok: true, teste: true, email_id: id, para: config.email });
    } catch (error) {
      const code = (error as { code?: string }).code || "EMAIL_SEND_FAILED";
      return json({ error: error instanceof Error ? error.message : "Falha no envio.", code },
        code === "SERVER_NOT_CONFIGURED" ? 503 : 502);
    }
  }

  const periodo = periodoDe();
  const [{ data: recursos }, { data: snapshotAnterior }, { data: log }] = await Promise.all([
    admin.from("finops_resources").select("*").eq("user_id", user.id),
    admin.from("finops_cost_snapshots").select("*")
      .eq("user_id", user.id).eq("periodo", periodoAnterior(periodo)),
    admin.from("finops_alert_log").select("dedupe_key").eq("user_id", user.id),
  ]);

  // Snapshot do mês corrente (base da anomalia do mês que vem).
  const reais = (recursos || []).filter((r: { origem: string }) => r.origem !== "DEMO");
  if (reais.length > 0) {
    await admin.from("finops_cost_snapshots").upsert(
      reais.map((r: Record<string, unknown>) => ({
        user_id: user.id, periodo,
        provedor: r.provedor, servico: r.servico,
        custo_usd: Number(r.custo_mensal_usd) || 0,
        atualizado_em: new Date().toISOString(),
      })),
      { onConflict: "user_id,periodo,provedor,servico" },
    );
  }

  const { totalUsd, alertas, semBaseAnomalia, previsao } = avaliarAlertas({
    recursos: recursos || [],
    anterior: (snapshotAnterior || []).map((s: Record<string, unknown>) => ({
      provedor: s.provedor, servico: s.servico, custoUsd: Number(s.custo_usd),
    })),
    config, periodo,
    jaEnviados: (log || []).map((l: { dedupe_key: string }) => l.dedupe_key),
  });

  if (alertas.length === 0) {
    return json({ ok: true, total_usd: totalUsd, previsao_usd: previsao.previsaoUsd,
      alertas: [], sem_base_anomalia: semBaseAnomalia,
      aviso: semBaseAnomalia ? "Sem snapshot do mês anterior: anomalia ativa a partir do próximo mês." : undefined });
  }

  const email = montarEmailAlerta({
    alertas, totalUsd, orcamentoUsd: config.orcamentoUsd, periodo,
    empresa: user.user_metadata?.empresa_nome || user.email,
  });

  try {
    const { id } = await enviarEmailResend({ ...emailCfg, to: config.email, ...email });
    await admin.from("finops_alert_log").insert(alertas.map((a) => ({
      user_id: user.id, dedupe_key: a.dedupeKey, tipo: a.tipo,
      titulo: a.titulo, detalhe: a.detalhe, email_para: config.email,
      email_id: id, status: "ENVIADO",
    })));
    return json({ ok: true, total_usd: totalUsd, previsao_usd: previsao.previsaoUsd,
      alertas, email_id: id, para: config.email });
  } catch (error) {
    // Não grava dedupe: quando o e-mail for configurado, o alerta sai.
    const code = (error as { code?: string }).code || "EMAIL_SEND_FAILED";
    return json({ error: error instanceof Error ? error.message : "Falha no envio.",
      code, alertas_pendentes: alertas }, code === "SERVER_NOT_CONFIGURED" ? 503 : 502);
  }
});
