// Aegis Cloud Ops — funções FinOps restantes (puro, sem dependências).
// Estimativas sempre rotuladas; nenhuma recomendação executa sem aprovação.

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r2 = (v) => Math.round(num(v) * 100) / 100;
const texto = (v, padrao) => {
  const s = String(v ?? "").trim().slice(0, 120);
  return s || padrao;
};
export const ehReal = (r) => String(r?.origem || "").toUpperCase() !== "DEMO";

// ---------- 1) Custo por equipe / projeto / cliente ----------
const DIMENSOES = {
  equipe: (r) => texto(r.equipe || r.squad, "Sem alocação"),
  projeto: (r) => texto(r.projeto, "Sem alocação"),
  cliente: (r) => texto(r.cliente, "Sem alocação"),
  provedor: (r) => texto(r.provedor, "Sem provedor"),
};

export function agruparCustos(recursos = [], dimensao = "equipe", { somenteReais = true } = {}) {
  const chave = DIMENSOES[dimensao] || DIMENSOES.equipe;
  const lista = (Array.isArray(recursos) ? recursos : []).filter(
    (r) => num(r?.custoMensalUsd) > 0 && (!somenteReais || ehReal(r)),
  );
  const totalUsd = r2(lista.reduce((a, r) => a + num(r.custoMensalUsd), 0));
  const mapa = new Map();
  for (const r of lista) {
    const nome = chave(r);
    const g = mapa.get(nome) || { nome, custoUsd: 0, economiaUsd: 0, recursos: 0 };
    g.custoUsd += num(r.custoMensalUsd);
    g.economiaUsd += Math.max(0, num(r.economiaPotencialUsd));
    g.recursos += 1;
    mapa.set(nome, g);
  }
  const grupos = [...mapa.values()]
    .map((g) => ({
      ...g,
      custoUsd: r2(g.custoUsd),
      economiaUsd: r2(g.economiaUsd),
      pctDoTotal: totalUsd > 0 ? r2((g.custoUsd / totalUsd) * 100) : 0,
    }))
    .sort((a, b) => b.custoUsd - a.custoUsd);
  const semAlocacao = grupos.find((g) => g.nome === "Sem alocação");
  return {
    dimensao,
    totalUsd,
    grupos,
    coberturaPct: totalUsd > 0 ? r2(100 - (semAlocacao?.pctDoTotal || 0)) : 0,
    aviso: semAlocacao
      ? `${semAlocacao.pctDoTotal}% do custo está sem ${dimensao} — cadastre a tag para alocar.`
      : null,
  };
}

export function custoPorUnidade(totalUsd, unidades, rotulo = "cliente") {
  const u = Math.floor(num(unidades));
  if (u <= 0) return { ok: false, erro: `Informe a quantidade de ${rotulo}s (maior que zero).` };
  return { ok: true, rotulo, unidades: u, totalUsd: r2(totalUsd), custoPorUnidadeUsd: r2(num(totalUsd) / u) };
}

// ---------- 2) Recomendações idle / rightsizing / reserva ----------
export function gerarRecomendacoes(recursos = [], { cotacao = 5.75 } = {}) {
  const recs = [];
  for (const r of Array.isArray(recursos) ? recursos : []) {
    const custo = num(r?.custoMensalUsd);
    if (custo <= 0 || !ehReal(r) || r.otimizado) continue;
    const servico = texto(r.servico, "Serviço");
    const s = servico.toLowerCase();
    const util = r.utilizacaoPct == null ? null : num(r.utilizacaoPct);
    const ociosoDias = num(r.ociosoDias);
    let rec = null;
    if ((util != null && util < 10) || ociosoDias >= 14) {
      rec = { tipo: "idle", acao: "Desligar ou agendar desligamento fora do horário de uso", pct: 0.7,
        base: util != null ? `utilização de ${util}%` : `${ociosoDias} dias ocioso`, risco: "médio — confirmar se não é ambiente de contingência" };
    } else if (util != null && util < 40) {
      rec = { tipo: "rightsizing", acao: "Reduzir o tamanho da instância (um nível abaixo)", pct: 0.3,
        base: `utilização de ${util}%`, risco: "baixo — monitorar CPU/memória por 7 dias após a mudança" };
    } else if (/s3|storage|blob|snapshot/.test(s)) {
      rec = { tipo: "lifecycle", acao: "Lifecycle/Intelligent-Tiering e remover snapshots órfãos", pct: 0.35,
        base: "benchmark de armazenamento frio", risco: "baixo" };
    } else if (/gpt|gemini|llm|openai|bedrock/.test(s) || /openai|gemini/i.test(String(r.provedor || ""))) {
      rec = { tipo: "ia", acao: "Cache de prompt e rotear pedidos simples para modelo menor", pct: 0.38,
        base: "benchmark de cache/roteamento de modelos", risco: "baixo — validar qualidade das respostas" };
    } else if (custo >= 500 && /on-demand|on demand/i.test(String(r.modeloCobranca || "On-Demand"))) {
      rec = { tipo: "reserva", acao: "Savings Plans / reserva de 1 ano para a parte estável", pct: 0.28,
        base: "benchmark Savings Plans 1 ano vs On-Demand", risco: "médio — compromisso de 12 meses" };
    } else if (num(r.economiaPotencialUsd) > 0) {
      rec = { tipo: "geral", acao: texto(r.recomendacao, "Revisar tags e recursos ociosos"), pct: Math.min(0.9, num(r.economiaPotencialUsd) / custo),
        base: "economia potencial já estimada na auditoria", risco: "a validar" };
    }
    if (!rec) continue;
    const economiaUsd = r2(custo * rec.pct);
    recs.push({
      servico, provedor: texto(r.provedor, "—"), equipe: texto(r.equipe || r.squad, "Sem alocação"),
      custoUsd: r2(custo), ...rec, economiaUsd, economiaBrl: r2(economiaUsd * num(cotacao)),
      estimativa: true, aprovacaoNecessaria: true, executarAutomatico: false,
    });
  }
  recs.sort((a, b) => b.economiaUsd - a.economiaUsd);
  return {
    recomendacoes: recs,
    economiaTotalUsd: r2(recs.reduce((a, x) => a + x.economiaUsd, 0)),
    economiaTotalBrl: r2(recs.reduce((a, x) => a + x.economiaBrl, 0)),
    aviso: "Economia estimada por benchmark/utilização — validar antes de executar. Nada é executado sem aprovação.",
  };
}

// ---------- 3) Relatório mensal executivo + PDF ----------
export function montarRelatorioMensal({ recursos = [], anterior = [], periodo = "", cotacao = 5.75, orcamentoUsd = 0 } = {}) {
  const reais = (l) => (Array.isArray(l) ? l : []).filter((r) => ehReal(r) && num(r.custoMensalUsd) > 0);
  const atual = reais(recursos), ant = reais(anterior);
  const totalUsd = r2(atual.reduce((a, r) => a + num(r.custoMensalUsd), 0));
  const totalAnteriorUsd = r2(ant.reduce((a, r) => a + num(r.custoMensalUsd), 0));
  const rec = gerarRecomendacoes(atual, { cotacao });
  return {
    periodo: texto(periodo, "mês corrente"), cotacao: num(cotacao),
    totalUsd, totalBrl: r2(totalUsd * num(cotacao)),
    totalAnteriorUsd,
    variacaoPct: totalAnteriorUsd > 0 ? r2(((totalUsd - totalAnteriorUsd) / totalAnteriorUsd) * 100) : null,
    orcamentoUsd: num(orcamentoUsd),
    pctOrcamento: num(orcamentoUsd) > 0 ? r2((totalUsd / num(orcamentoUsd)) * 100) : null,
    topServicos: [...atual].sort((a, b) => num(b.custoMensalUsd) - num(a.custoMensalUsd)).slice(0, 5)
      .map((r) => ({ servico: texto(r.servico, "Serviço"), provedor: texto(r.provedor, "—"), custoUsd: r2(r.custoMensalUsd) })),
    porEquipe: agruparCustos(atual, "equipe"),
    porProjeto: agruparCustos(atual, "projeto"),
    recomendacoes: rec.recomendacoes.slice(0, 5),
    economiaPotencialUsd: rec.economiaTotalUsd, economiaPotencialBrl: rec.economiaTotalBrl,
    aviso: "Valores de custo real importado/sincronizado; economia é estimativa a validar, não garantia.",
  };
}

const semAcento = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, "?");
const escPdf = (s) => semAcento(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
const fmtUsd = (v) => "US$ " + num(v).toFixed(2);
const fmtBrl = (v) => "R$ " + num(v).toFixed(2).replace(".", ",");

export function linhasRelatorio(rel) {
  const L = [
    "AEGIS CLOUD OPS - Relatorio mensal FinOps", `Periodo: ${rel.periodo}`, "",
    `Custo do mes: ${fmtUsd(rel.totalUsd)} (${fmtBrl(rel.totalBrl)} a cotacao ${rel.cotacao})`,
  ];
  if (rel.variacaoPct != null) L.push(`Mes anterior: ${fmtUsd(rel.totalAnteriorUsd)} (variacao ${rel.variacaoPct}%)`);
  if (rel.pctOrcamento != null) L.push(`Orcamento: ${fmtUsd(rel.orcamentoUsd)} - uso de ${rel.pctOrcamento}%`);
  L.push("", "Top servicos:");
  rel.topServicos.forEach((s, i) => L.push(`${i + 1}. ${s.servico} (${s.provedor}) - ${fmtUsd(s.custoUsd)}`));
  L.push("", "Custo por equipe:");
  rel.porEquipe.grupos.forEach((g) => L.push(`- ${g.nome}: ${fmtUsd(g.custoUsd)} (${g.pctDoTotal}%)`));
  L.push("", "Custo por projeto:");
  rel.porProjeto.grupos.forEach((g) => L.push(`- ${g.nome}: ${fmtUsd(g.custoUsd)} (${g.pctDoTotal}%)`));
  L.push("", `Economia potencial estimada: ${fmtUsd(rel.economiaPotencialUsd)} (${fmtBrl(rel.economiaPotencialBrl)})`, "Recomendacoes (validar e aprovar antes de executar):");
  rel.recomendacoes.forEach((x, i) => L.push(`${i + 1}. [${x.tipo}] ${x.servico}: ${x.acao} - ate ${fmtUsd(x.economiaUsd)}/mes`));
  L.push("", rel.aviso);
  return L.map((l) => l.slice(0, 110));
}

// PDF mínimo válido (sem biblioteca), paginado a 45 linhas.
export function gerarPdfRelatorio(rel) {
  const linhas = linhasRelatorio(rel);
  const paginas = [];
  for (let i = 0; i < linhas.length; i += 45) paginas.push(linhas.slice(i, i + 45));
  if (!paginas.length) paginas.push(["Sem dados."]);
  const objetos = [];
  const add = (s) => { objetos.push(s); return objetos.length; };
  const fonte = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const idsPaginas = [];
  for (const pagina of paginas) {
    const fluxo = "BT /F1 11 Tf 50 790 Td 16 TL " + pagina.map((l) => `(${escPdf(l)}) Tj T*`).join(" ") + " ET";
    const conteudo = add(`<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`);
    idsPaginas.push(add(`<< /Type /Page /Parent PAGINAS /MediaBox [0 0 595 842] /Contents ${conteudo} 0 R /Resources << /Font << /F1 ${fonte} 0 R >> >> >>`));
  }
  const paginasId = add(`<< /Type /Pages /Kids [${idsPaginas.map((i) => i + " 0 R").join(" ")}] /Count ${idsPaginas.length} >>`);
  const catalogo = add(`<< /Type /Catalog /Pages ${paginasId} 0 R >>`);
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objetos.forEach((corpo, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${corpo.replaceAll("PAGINAS", paginasId + " 0 R")}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objetos.length; i++) pdf += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root ${catalogo} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

// ---------- 4) Diferencial BR: câmbio + IOF ----------
// IOF padrão 3,5% (cartão internacional, Decreto 12.499/2025) — configurável,
// pois alíquota muda por decreto. Fatura em BRL de revendedor nacional pode
// não ter IOF de cartão; comparar antes de afirmar economia.
export const IOF_CARTAO_INTERNACIONAL_PCT = 3.5;

export function custoBrasil({ totalUsd = 0, cotacao = 5.75, iofPct = IOF_CARTAO_INTERNACIONAL_PCT, spreadPct = 0 } = {}) {
  const usd = Math.max(0, num(totalUsd)), cot = num(cotacao);
  if (cot <= 0) return { ok: false, erro: "Informe a cotação USD/BRL maior que zero." };
  const baseBrl = r2(usd * cot);
  const spreadBrl = r2(baseBrl * (Math.max(0, num(spreadPct)) / 100));
  const iofBrl = r2((baseBrl + spreadBrl) * (Math.max(0, num(iofPct)) / 100));
  const cartaoInternacionalBrl = r2(baseBrl + spreadBrl + iofBrl);
  return {
    ok: true, totalUsd: r2(usd), cotacao: cot, baseBrl, spreadPct: num(spreadPct), spreadBrl,
    iofPct: num(iofPct), iofBrl, cartaoInternacionalBrl,
    faturaBrlSemIof: baseBrl,
    economiaFaturaBrl: r2(cartaoInternacionalBrl - baseBrl),
    explicacao: `Sua fatura de ${fmtUsd(usd)} vira ${fmtBrl(baseBrl)} no câmbio. ` +
      `Pagando com cartão internacional entram spread (${fmtBrl(spreadBrl)}) e IOF de ${num(iofPct)}% (${fmtBrl(iofBrl)}): ` +
      `total ${fmtBrl(cartaoInternacionalBrl)}. Fatura em real de revendedor nacional, quando sem IOF de cartão, ` +
      `economizaria até ${fmtBrl(cartaoInternacionalBrl - baseBrl)}/mês — confirmar condições do revendedor.`,
    aviso: "Estimativa: câmbio do dia, spread do emissor e alíquota de IOF vigente podem mudar.",
  };
}

export function notaRegiaoBrasil(regiao = "") {
  const r = String(regiao).toLowerCase();
  if (r.includes("sa-east-1") || r.includes("brazil") || r.includes("sao paulo") || r.includes("são paulo"))
    return "Região São Paulo (sa-east-1): menor latência no Brasil, preço costuma ser maior que us-east-1 — vale para sistema sensível a atraso.";
  if (r.includes("us-east"))
    return "Região us-east: costuma ser a mais barata, com mais latência para o Brasil — vale para carga que não exige resposta imediata.";
  return "Compare preço e latência da região com sa-east-1 (São Paulo) e us-east-1 antes de migrar.";
}
