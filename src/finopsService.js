import { supabase } from "./supabaseClient"

export const RECURSOS_SANDBOX = [
  {
    id: "FIN-801",
    provedor: "AWS",
    servico: "Amazon EKS Production Cluster (sa-east-1)",
    squad: "Core Infrastructure",
    modeloCobranca: "On-Demand (t3.xlarge x12)",
    custoMensalUsd: 2480.0,
    economiaPotencialUsd: 690.0,
    recomendacao: "Migrar 8 nós estáveis para Compute Savings Plans (1-Yr) + Karpenter Auto-Scaling.",
    otimizado: false,
    origem: "DEMO",
  },
  {
    id: "FIN-802",
    provedor: "OpenAI / Gemini",
    servico: "Enterprise LLM Inference Gateway (GPT-4o / Gemini Pro)",
    squad: "AI & Automation",
    modeloCobranca: "Pay-As-You-Go (142M tokens/mês)",
    custoMensalUsd: 1640.0,
    economiaPotencialUsd: 656.0,
    recomendacao: "Habilitar Semantic Prompt Caching + Model Routing para queries simples (-40% custo).",
    otimizado: false,
    origem: "DEMO",
  },
]

export function analisarRecomendacao(provedor, servico) {
  const s = servico.toLowerCase()
  if (s.includes("ec2") || s.includes("compute") || s.includes("vm") || s.includes("eks")) {
    return {
      pct: 0.28,
      texto: "Economia estimada de 28% (base: benchmark AWS Compute Savings Plans 1-Yr No Upfront vs. On-Demand e agendamento de ociosidade).",
    }
  }
  if (s.includes("rds") || s.includes("sql") || s.includes("database") || s.includes("bigquery")) {
    return {
      pct: 0.24,
      texto: "Economia estimada de 24% (base: benchmark Right-Sizing de instância e migração de volumes provisionados para GP3/Auto-scaling).",
    }
  }
  if (s.includes("s3") || s.includes("storage") || s.includes("blob")) {
    return {
      pct: 0.35,
      texto: "Economia estimada de 35% (base: benchmark Intelligent-Tiering / Lifecycle Policy para acesso infrequênte e remoção de snapshots órfãos).",
    }
  }
  if (provedor.includes("OpenAI") || s.includes("gpt") || s.includes("gemini")) {
    return {
      pct: 0.38,
      texto: "Economia estimada de 38% (base: benchmark Semantic Prompt Caching e roteamento de modelos para requisições de baixa complexidade).",
    }
  }
  return {
    pct: 0.18,
    texto: "Economia estimada de 18% (base: benchmark de alocação de tags FinOps, eliminação de recursos ociosos e reservas de capacidade).",
  }
}

export function parseFaturaCSV(texto, fileName, provedorPadrao) {
  // Limites anti-abuso/DoS no navegador: fatura legítima fica bem abaixo disso.
  if (typeof texto !== "string" || texto.length > 5 * 1024 * 1024) {
    return { erro: "Arquivo muito grande. Envie um CSV de até 5 MB." }
  }
  const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 5001)
  if (linhas.length < 2) return { erro: "O CSV precisa ter cabeçalho e pelo menos uma linha de custo." }

  const sep = linhas[0].includes(";") ? ";" : ","
  const headers = linhas[0].split(sep).map((h) => h.replace(/"/g, "").trim().toLowerCase())

  const idxServico = headers.findIndex((h) => ["service", "servicename", "product", "produto", "servico"].some((k) => h.includes(k)))
  const idxCusto = headers.findIndex((h) => ["cost", "unblendedcost", "custo", "amount", "valor", "price"].some((k) => h.includes(k)))
  const idxProvedor = headers.findIndex((h) => ["provider", "cloud", "provedor"].some((k) => h.includes(k)))

  if (idxServico === -1 || idxCusto === -1) {
    return { erro: "Colunas não reconhecidas. O CSV precisa ter Serviço (ServiceName) e Custo (Cost/UnblendedCost)." }
  }

  const itens = []
  for (let i = 1; i < linhas.length; i++) {
    const cols = linhas[i].split(sep).map((c) => c.replace(/"/g, "").trim())
    const servico = String(cols[idxServico] || "").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 200)
    const valor = parseFloat(String(cols[idxCusto] || "0").replace("$", "").replace(",", "."))
    const prov = idxProvedor !== -1 && cols[idxProvedor] ? cols[idxProvedor] : provedorPadrao

    if (servico && Number.isFinite(valor) && valor > 0 && valor <= 100000000) {
      const analise = analisarRecomendacao(prov, servico)
      itens.push({
        id: `CSV-${Date.now()}-${i}`,
        code: `FIN-${100 + i}`,
        provedor: prov,
        servico,
        squad: "Fatura Importada",
        modeloCobranca: `Fatura Real (${fileName})`,
        custoMensalUsd: Number(valor.toFixed(2)),
        economiaPotencialUsd: Number((valor * analise.pct).toFixed(2)),
        recomendacao: analise.texto,
        otimizado: false,
        origem: "CSV_IMPORT",
      })
    }
  }
  return { itens }
}

export async function carregarDadosFinOps(userId) {
  const [{ data: conns }, { data: resDb }] = await Promise.all([
    supabase.from("cloud_connections").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    supabase.from("finops_resources").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
  ])
  return { conns: conns || [], resDb: resDb || [] }
}
export async function alternarModoAutomatico(connectionId, ativar) {
  const { data, error } = await supabase
    .from("cloud_connections")
    .update({
      auto_sync_enabled: ativar,
      // last_synced_at NÃO muda aqui: só a Edge Function grava, após sync real.
    })
    .eq("id", connectionId)
    .select()
    .single()

  return { data, error }
}

export async function dispararSincronizacaoAgora(connectionId) {
  const { data, error } = await supabase.functions.invoke("sync-cloud-costs", {
    body: { connection_id: connectionId },
  })
  return { data, error }
}

// --- Alertas FinOps (orçamento/anomalia por e-mail) ---
export async function carregarConfigAlerta(userId) {
  const { data, error } = await supabase
    .from("finops_alert_settings").select("*").eq("user_id", userId).maybeSingle();
  return { data, error };
}

export async function salvarConfigAlerta(userId, cfg) {
  const { data, error } = await supabase
    .from("finops_alert_settings")
    .upsert({
      user_id: userId,
      email: cfg.email.trim(),
      orcamento_usd: Number(cfg.orcamentoUsd),
      limiares: cfg.limiares,
      anomalia_pct: Number(cfg.anomaliaPct),
      anomalia_min_usd: Number(cfg.anomaliaMinUsd),
      enabled: cfg.enabled,
      atualizado_em: new Date().toISOString(),
    }, { onConflict: "user_id" })
    .select().single();
  return { data, error };
}

export async function dispararAlertasFinOps({ teste = false } = {}) {
  const { data, error } = await supabase.functions.invoke("finops-alerts", {
    body: { teste },
  });
  return { data, error };
}
