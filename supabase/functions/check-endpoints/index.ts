import { createClient } from "jsr:@supabase/supabase-js@2";
import { montarEmailAlerta, transicaoAlerta } from "../_shared/emailAlert.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

type Endpoint = {
  id: string;
  user_id: string;
  nome: string;
  url: string;
  limite_ms: number | null;
  alert_webhook_url: string | null;
  alert_email_enabled?: boolean | null;
};


// Anti-SSRF: só URL pública http(s), sem credencial, sem localhost/IP privado.
function urlPublicaSegura(entrada: string, somenteHttps = false): string | null {
  try {
    const url = new URL(String(entrada || "").trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (somenteHttps && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (!host.includes(".") || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
    const m = host.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
    if (m) {
      const a = Number(m[1]); const b = Number(m[2]);
      if (a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) ||
          (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127)) return null;
    }
    if (host === "::1" || host.startsWith("fe80:")) return null;
    return url.toString();
  } catch { return null; }
}

async function enviarAlerta(endpoint: Endpoint, payload: Record<string, unknown>) {
  const webhook = String(endpoint.alert_webhook_url || "").trim();
  if (!webhook) return { enviado: false, motivo: "sem_webhook" };
  const webhookSeguro = urlPublicaSegura(webhook, true);
  if (!webhookSeguro) {
    return { enviado: false, motivo: "webhook_invalido" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const resposta = await fetch(webhookSeguro, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "manual",
      signal: controller.signal,
    });
    return { enviado: resposta.ok, status: resposta.status };
  } catch (error) {
    return {
      enviado: false,
      motivo: error instanceof Error ? error.message : "falha_webhook",
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function enviarEmailAlerta(endpoint: Endpoint, payload: Record<string, unknown>) {
  if (endpoint.alert_email_enabled === false) return { enviado: false, motivo: "email_desativado" };
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("ALERT_EMAIL_FROM");
  if (!apiKey || !from) return { enviado: false, motivo: "email_nao_configurado" };
  const { data, error } = await supabase.auth.admin.getUserById(endpoint.user_id);
  const to = data?.user?.email;
  if (error || !to) return { enviado: false, motivo: "email_dono_nao_encontrado" };
  const { subject, text } = montarEmailAlerta(payload as never);
  try {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, to: [to], subject, text }) });
    return { enviado: r.ok, status: r.status };
  } catch (e) { return { enviado: false, motivo: e instanceof Error ? e.message : "falha_email" }; }
}

Deno.serve(async () => {
  const { data: endpoints, error } = await supabase
    .from("endpoints")
    .select("id,user_id,nome,url,limite_ms,alert_webhook_url,alert_email_enabled")
    .limit(500);

  if (error) {
    console.error("Erro ao ler endpoints:", error.message);
    return Response.json({ ok: false, erro: error.message }, { status: 500 });
  }

  const resultados = [];

  for (const endpoint of (endpoints || []) as Endpoint[]) {
    const { data: ultimoLog } = await supabase
      .from("monitor_logs")
      .select("online,verificado_em")
      .eq("endpoint_id", endpoint.id)
      .order("verificado_em", { ascending: false })
      .limit(1)
      .maybeSingle();

    const inicio = performance.now();
    let statusCode = 0;
    let online = false;
    let erroDetalhe: string | null = null;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const urlSegura = urlPublicaSegura(endpoint.url);
      if (!urlSegura) throw new Error("URL bloqueada por segurança (endereço não público)");
      const resposta = await fetch(urlSegura, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
      });
      statusCode = resposta.status;
      online = statusCode >= 200 && statusCode <= 399;
      if (!online) erroDetalhe = `HTTP ${statusCode}`;
    } catch (error) {
      erroDetalhe = error instanceof Error
        ? error.message
        : "Timeout / Falha DNS";
    } finally {
      clearTimeout(timeout);
    }

    const latenciaMs = Math.max(0, Math.round(performance.now() - inicio));
    const verificadoEm = new Date().toISOString();

    const { error: erroInsert } = await supabase.from("monitor_logs").insert({
      endpoint_id: endpoint.id,
      status_code: statusCode,
      latencia_ms: latenciaMs,
      online,
      erro_detalhe: erroDetalhe,
      verificado_em: verificadoEm,
    });

    if (erroInsert) {
      console.error("Erro ao gravar monitor_logs:", erroInsert.message);
      resultados.push({
        endpoint_id: endpoint.id,
        nome: endpoint.nome,
        online,
        status_code: statusCode,
        latencia_ms: latenciaMs,
        erro_log: erroInsert.message,
        alerta: { enviado: false, motivo: "erro_ao_gravar_log" },
      });
      continue;
    }

    const estadoAnterior = ultimoLog ? Boolean(ultimoLog.online) : null;
    const eventoTransicao = transicaoAlerta(estadoAnterior, online);
    const caiu = eventoTransicao === "endpoint_down";
    const voltou = eventoTransicao === "endpoint_recovered";
    let alerta: Record<string, unknown> = {
      enviado: false,
      motivo: "sem_transicao",
    };

    if (caiu || voltou) {
      const evento = caiu ? "endpoint_down" : "endpoint_recovered";
      const mensagem = caiu
        ? `🚨 Aegis: ${endpoint.nome} caiu (${endpoint.url}) — HTTP ${statusCode || "sem resposta"}.`
        : `✅ Aegis: ${endpoint.nome} voltou (${endpoint.url}) — HTTP ${statusCode}.`;
      const payloadAlerta = {
        evento,
        endpoint_id: endpoint.id,
        nome: endpoint.nome,
        url: endpoint.url,
        status_code: statusCode,
        latencia_ms: latenciaMs,
        online,
        verificado_em: verificadoEm,
        mensagem,
      };
      const [webhook, email] = await Promise.all([enviarAlerta(endpoint, payloadAlerta), enviarEmailAlerta(endpoint, payloadAlerta)]);
      alerta = { enviado: Boolean(webhook.enviado || email.enviado), webhook, email };
    }

    resultados.push({
      endpoint_id: endpoint.id,
      nome: endpoint.nome,
      online,
      status_code: statusCode,
      latencia_ms: latenciaMs,
      alerta,
    });
  }

  return Response.json({
    ok: true,
    verificados: resultados.length,
    verificado_em: new Date().toISOString(),
    resultados,
  });
});
