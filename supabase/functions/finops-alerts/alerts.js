// Aegis FinOps — alertas de orçamento e anomalia (lógica pura, testável).
// Usado pela Edge Function finops-alerts e pelos testes locais.
// Regras honestas: alerta só com custo real apurado (CSV/sync/manual),
// nunca com dado DEMO; cada limiar dispara 1x por mês (dedupe_key);
// anomalia compara com o snapshot do mês anterior — sem base, sem alerta
// de anomalia (só registra a base para o mês seguinte).

export const LIMIARES_PADRAO = [50, 80, 100];

export function validarEmail(email) {
  return typeof email === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validarConfigAlerta(cfg = {}) {
  const erros = [];
  if (!validarEmail(cfg.email || "")) erros.push("E-mail de alerta inválido.");
  const orc = Number(cfg.orcamentoUsd);
  if (!Number.isFinite(orc) || orc <= 0) erros.push("Orçamento mensal (USD) deve ser maior que zero.");
  const limiares = cfg.limiares ?? LIMIARES_PADRAO;
  if (!Array.isArray(limiares) || limiares.length === 0 ||
      limiares.some((l) => !Number.isFinite(l) || l <= 0 || l > 200)) {
    erros.push("Limiares devem ser percentuais entre 1 e 200 (ex.: 50, 80, 100).");
  }
  const pct = Number(cfg.anomaliaPct ?? 30);
  if (!Number.isFinite(pct) || pct < 5 || pct > 500) erros.push("Sensibilidade de anomalia entre 5% e 500%.");
  const min = Number(cfg.anomaliaMinUsd ?? 50);
  if (!Number.isFinite(min) || min < 0) erros.push("Valor mínimo de anomalia inválido.");
  return { ok: erros.length === 0, erros };
}

const round2 = (v) => Math.round(v * 100) / 100;

export function periodoDe(data = new Date()) {
  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function periodoAnterior(periodo) {
  const [a, m] = periodo.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 2, 1));
  return periodoDe(d);
}

// Custo real apurado: soma recursos, ignorando DEMO. Otimizado desconta
// a economia aprovada (mesma regra do painel: run-rate líquido).
export function totalRealUsd(recursos = []) {
  return round2(recursos
    .filter((r) => r.origem !== "DEMO")
    .reduce((s, r) => s + Number(r.custoMensalUsd ?? r.custo_mensal_usd ?? 0)
      - (r.otimizado ? Number(r.economiaPotencialUsd ?? r.economia_potencial_usd ?? 0) : 0), 0));
}

export function avaliarOrcamento({ totalUsd, orcamentoUsd, limiares = LIMIARES_PADRAO, periodo, jaEnviados = [] }) {
  if (!(orcamentoUsd > 0)) return [];
  const pct = (totalUsd / orcamentoUsd) * 100;
  const enviados = new Set(jaEnviados);
  return [...limiares].sort((a, b) => a - b)
    .filter((l) => pct >= l)
    .map((l) => ({
      tipo: "ORCAMENTO",
      limiar: l,
      dedupeKey: `orcamento:${periodo}:${l}`,
      titulo: l >= 100
        ? `Orçamento estourado: ${pct.toFixed(0)}% de US$ ${orcamentoUsd.toFixed(2)}`
        : `Orçamento em ${pct.toFixed(0)}% (limiar de ${l}%)`,
      detalhe: `Custo apurado no mês: US$ ${totalUsd.toFixed(2)} de US$ ${orcamentoUsd.toFixed(2)} (${pct.toFixed(1)}%).`,
      totalUsd: round2(totalUsd), orcamentoUsd, pct: round2(pct),
    }))
    .filter((a) => !enviados.has(a.dedupeKey));
}

// Forecast simples e rotulado como estimativa: ritmo diário até hoje.
export function preverFimDeMes({ totalUsd, agora = new Date() }) {
  const dia = agora.getUTCDate();
  const diasNoMes = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() + 1, 0)).getUTCDate();
  if (dia <= 0 || totalUsd <= 0) return { previsaoUsd: round2(totalUsd), diasNoMes, dia };
  return { previsaoUsd: round2((totalUsd / dia) * diasNoMes), diasNoMes, dia };
}

export function avaliarForecast({ totalUsd, orcamentoUsd, periodo, agora = new Date(), jaEnviados = [] }) {
  if (!(orcamentoUsd > 0)) return [];
  const { previsaoUsd, dia, diasNoMes } = preverFimDeMes({ totalUsd, agora });
  const dedupeKey = `forecast:${periodo}`;
  if (previsaoUsd <= orcamentoUsd || jaEnviados.includes(dedupeKey)) return [];
  // Só avisa a partir do dia 5: antes o ritmo é ruído.
  if (dia < 5) return [];
  return [{
    tipo: "FORECAST", dedupeKey,
    titulo: `Previsão de estourar o orçamento: US$ ${previsaoUsd.toFixed(2)} no fim do mês`,
    detalhe: `No ritmo atual (dia ${dia} de ${diasNoMes}, US$ ${totalUsd.toFixed(2)} apurados), a estimativa de fechamento é US$ ${previsaoUsd.toFixed(2)}, acima do orçamento de US$ ${orcamentoUsd.toFixed(2)}. Estimativa linear — não é garantia.`,
    previsaoUsd, totalUsd: round2(totalUsd), orcamentoUsd,
  }];
}

// Anomalia por serviço vs snapshot do mês anterior.
// atual/anterior: [{provedor, servico, custoUsd}]
export function detectarAnomalias({ atual = [], anterior = [], periodo, anomaliaPct = 30, anomaliaMinUsd = 50, jaEnviados = [] }) {
  if (!anterior.length) return { anomalias: [], semBase: true };
  const base = new Map(anterior.map((r) => [`${r.provedor}|${r.servico}`, Number(r.custoUsd) || 0]));
  const enviados = new Set(jaEnviados);
  const anomalias = [];
  for (const r of atual) {
    const custo = Number(r.custoUsd) || 0;
    const antes = base.get(`${r.provedor}|${r.servico}`);
    let alerta = null;
    if (antes === undefined) {
      if (custo >= Math.max(anomaliaMinUsd, 100)) {
        alerta = {
          tipo: "ANOMALIA_NOVO_SERVICO",
          titulo: `Serviço novo com custo relevante: ${r.servico} (US$ ${custo.toFixed(2)})`,
          detalhe: `${r.provedor} • ${r.servico} não existia no mês anterior e já soma US$ ${custo.toFixed(2)} neste mês.`,
        };
      }
    } else if (antes > 0) {
      const delta = custo - antes;
      const pct = (delta / antes) * 100;
      if (pct >= anomaliaPct && delta >= anomaliaMinUsd) {
        alerta = {
          tipo: "ANOMALIA_ALTA",
          titulo: `Alta de ${pct.toFixed(0)}% em ${r.servico}: US$ ${antes.toFixed(2)} → US$ ${custo.toFixed(2)}`,
          detalhe: `${r.provedor} • ${r.servico} subiu US$ ${delta.toFixed(2)} (+${pct.toFixed(1)}%) vs mês anterior. Confira se foi crescimento esperado ou vazamento (recurso esquecido, log, tráfego).`,
        };
      }
    }
    if (alerta) {
      alerta.dedupeKey = `anomalia:${periodo}:${r.provedor}|${r.servico}`;
      alerta.provedor = r.provedor; alerta.servico = r.servico;
      alerta.custoUsd = round2(custo); alerta.custoAnteriorUsd = antes ?? null;
      if (!enviados.has(alerta.dedupeKey)) anomalias.push(alerta);
    }
  }
  anomalias.sort((a, b) => b.custoUsd - a.custoUsd);
  return { anomalias, semBase: false };
}

export function avaliarAlertas({ recursos = [], anterior = [], config, periodo, agora = new Date(), jaEnviados = [] }) {
  const totalUsd = totalRealUsd(recursos);
  const atual = recursos.filter((r) => r.origem !== "DEMO").map((r) => ({
    provedor: r.provedor, servico: r.servico,
    custoUsd: Number(r.custoMensalUsd ?? r.custo_mensal_usd ?? 0),
  }));
  const { anomalias, semBase } = detectarAnomalias({
    atual, anterior, periodo,
    anomaliaPct: config.anomaliaPct, anomaliaMinUsd: config.anomaliaMinUsd, jaEnviados,
  });
  const alertas = [
    ...avaliarOrcamento({ totalUsd, orcamentoUsd: config.orcamentoUsd, limiares: config.limiares, periodo, jaEnviados }),
    ...avaliarForecast({ totalUsd, orcamentoUsd: config.orcamentoUsd, periodo, agora, jaEnviados }),
    ...anomalias,
  ];
  return { totalUsd, alertas, semBaseAnomalia: semBase, previsao: preverFimDeMes({ totalUsd, agora }) };
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function montarEmailAlerta({ alertas, totalUsd, orcamentoUsd, periodo, empresa = "sua operação" }) {
  const critico = alertas.some((a) => a.tipo === "ORCAMENTO" && a.limiar >= 100);
  const subject = critico
    ? `🚨 Aegis: orçamento de cloud estourado (${periodo})`
    : `⚠️ Aegis: ${alertas.length} alerta(s) de custo cloud (${periodo})`;
  const linhas = alertas.map((a) => `- ${a.titulo}\n  ${a.detalhe}`).join("\n");
  const text =
`Aegis Cloud Ops — alertas FinOps de ${empresa} (${periodo})

Custo apurado no mês: US$ ${Number(totalUsd).toFixed(2)} | Orçamento: US$ ${Number(orcamentoUsd).toFixed(2)}

${linhas}

Valores apurados da sua fatura/sincronização no Aegis. Previsões são estimativas.
Abra o painel FinOps para ver o detalhe por serviço e aprovar economias.
— Soluções Digitais Dev1`;
  const itens = alertas.map((a) =>
    `<li style="margin-bottom:12px"><strong>${esc(a.titulo)}</strong><br><span style="color:#475569">${esc(a.detalhe)}</span></li>`).join("");
  const html =
`<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a">
  <div style="background:#030712;color:#38bdf8;padding:18px 22px;border-radius:12px 12px 0 0">
    <strong style="font-size:18px">Aegis Cloud Ops</strong>
    <div style="color:#cbd5e1;font-size:13px">Alertas FinOps — ${esc(empresa)} • ${esc(periodo)}</div>
  </div>
  <div style="border:1px solid #e2e8f0;border-top:none;padding:20px 22px;border-radius:0 0 12px 12px">
    <p>Custo apurado no mês: <strong>US$ ${Number(totalUsd).toFixed(2)}</strong> &nbsp;|&nbsp; Orçamento: <strong>US$ ${Number(orcamentoUsd).toFixed(2)}</strong></p>
    <ul style="padding-left:18px">${itens}</ul>
    <p style="color:#64748b;font-size:12px">Valores apurados da sua fatura/sincronização no Aegis. Previsões são estimativas lineares, não garantia. Abra o painel FinOps para o detalhe por serviço.</p>
    <p style="font-size:12px">— Soluções Digitais Dev1</p>
  </div>
</div>`;
  return { subject, text, html };
}

// Envio via Resend. fetch injetável p/ teste. Sem chave/remetente =
// erro honesto SERVER_NOT_CONFIGURED, nunca "enviado" simulado.
export async function enviarEmailResend({ apiKey, from, to, subject, text, html, fetchImpl = fetch }) {
  if (!apiKey || !from) {
    const e = new Error("Envio de e-mail ainda não configurado no servidor (RESEND_API_KEY/ALERT_FROM_EMAIL). Alerta registrado, mas NÃO enviado.");
    e.code = "SERVER_NOT_CONFIGURED";
    throw e;
  }
  if (!validarEmail(to)) {
    const e = new Error(`E-mail de destino inválido: ${to}`);
    e.code = "INVALID_INPUT";
    throw e;
  }
  const resp = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
  });
  const corpo = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const e = new Error(`Resend recusou o envio (${resp.status}): ${corpo?.message || corpo?.name || "erro desconhecido"}. Se for domínio não verificado, verifique o domínio no Resend (DKIM/SPF).`);
    e.code = "EMAIL_SEND_FAILED";
    throw e;
  }
  return { id: corpo.id };
}
