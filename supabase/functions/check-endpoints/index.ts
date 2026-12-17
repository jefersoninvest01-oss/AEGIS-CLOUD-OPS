import { createClient } from "jsr:@supabase/supabase-js@2";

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
};

async function enviarAlerta(endpoint: Endpoint, payload: Record<string, unknown>) {
  const webhook = String(endpoint.alert_webhook_url || "").trim();
  if (!webhook) return { enviado: false, motivo: "sem_webhook" };
  if (!webhook.startsWith("https://")) {
    return { enviado: false, motivo: "webhook_invalido" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const resposta = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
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

Deno.serve(async () => {
  const { data: endpoints, error } = await supabase
    .from("endpoints")
    .select("id,user_id,nome,url,limite_ms,alert_webhook_url");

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
      const resposta = await fetch(endpoint.url, {
        method: "GET",
        redirect: "follow",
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
    const caiu = !online && estadoAnterior !== false;
    const voltou = online && estadoAnterior === false;
    let alerta: Record<string, unknown> = {
      enviado: false,
      motivo: "sem_transicao",
    };

    if (caiu || voltou) {
      const evento = caiu ? "endpoint_down" : "endpoint_recovered";
      const mensagem = caiu
        ? `🚨 Aegis: ${endpoint.nome} caiu (${endpoint.url}) — HTTP ${statusCode || "sem resposta"}.`
        : `✅ Aegis: ${endpoint.nome} voltou (${endpoint.url}) — HTTP ${statusCode}.`;
      alerta = await enviarAlerta(endpoint, {
        evento,
        endpoint_id: endpoint.id,
        nome: endpoint.nome,
        url: endpoint.url,
        status_code: statusCode,
        latencia_ms: latenciaMs,
        online,
        verificado_em: verificadoEm,
        mensagem,
      });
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
