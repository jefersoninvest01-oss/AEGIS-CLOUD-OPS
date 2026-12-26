// Prova local dos alertas FinOps — sem e-mail real (Resend mockado).
import assert from "node:assert";
import {
  validarConfigAlerta, totalRealUsd, avaliarOrcamento, avaliarForecast,
  detectarAnomalias, avaliarAlertas, montarEmailAlerta, enviarEmailResend,
  periodoAnterior,
} from "../supabase/functions/finops-alerts/alerts.js";

let pass = 0;
const ok = (nome, fn) => Promise.resolve().then(fn).then(() => { pass++; console.log("PASS", nome); });
const AGORA = new Date("2026-12-26T12:00:00Z");

await ok("config válida/inválida", () => {
  assert.equal(validarConfigAlerta({ email: "a@b.com.br", orcamentoUsd: 1000 }).ok, true);
  assert.equal(validarConfigAlerta({ email: "lixo", orcamentoUsd: 0 }).ok, false);
  assert.equal(validarConfigAlerta({ email: "a@b.com", orcamentoUsd: 10, limiares: [999] }).ok, false);
});

await ok("total real ignora DEMO e desconta economia aprovada", () => {
  assert.equal(totalRealUsd([
    { origem: "DEMO", custoMensalUsd: 9999 },
    { origem: "CSV_IMPORT", custoMensalUsd: 1000, otimizado: true, economiaPotencialUsd: 280 },
    { origem: "AWS_SYNC", custo_mensal_usd: 500 },
  ]), 1220);
});

await ok("orçamento 50/80/100 com dedupe por mês", () => {
  const a = avaliarOrcamento({ totalUsd: 850, orcamentoUsd: 1000, periodo: "2026-12" });
  assert.deepEqual(a.map((x) => x.limiar), [50, 80]);
  const b = avaliarOrcamento({ totalUsd: 1200, orcamentoUsd: 1000, periodo: "2026-12",
    jaEnviados: ["orcamento:2026-12:50", "orcamento:2026-12:80"] });
  assert.deepEqual(b.map((x) => x.limiar), [100]);
  assert.equal(avaliarOrcamento({ totalUsd: 400, orcamentoUsd: 1000, periodo: "2026-12" }).length, 0);
});

await ok("forecast só após dia 5 e só se estourar", () => {
  assert.equal(avaliarForecast({ totalUsd: 900, orcamentoUsd: 1000, periodo: "2026-12", agora: AGORA }).length, 1);
  assert.equal(avaliarForecast({ totalUsd: 100, orcamentoUsd: 1000, periodo: "2026-12", agora: AGORA }).length, 0);
  assert.equal(avaliarForecast({ totalUsd: 900, orcamentoUsd: 1000, periodo: "2026-12",
    agora: new Date("2026-12-03T12:00:00Z") }).length, 0);
});

await ok("anomalia: alta, serviço novo, sem base, dedupe, ruído ignorado", () => {
  const anterior = [
    { provedor: "AWS", servico: "Amazon EC2", custoUsd: 1000 },
    { provedor: "AWS", servico: "Amazon S3", custoUsd: 100 },
  ];
  const atual = [
    { provedor: "AWS", servico: "Amazon EC2", custoUsd: 1500 },   // +50%, +500 -> alerta
    { provedor: "AWS", servico: "Amazon S3", custoUsd: 120 },     // +20% -> ruído
    { provedor: "GCP", servico: "BigQuery", custoUsd: 300 },      // novo relevante
    { provedor: "GCP", servico: "Cloud Run", custoUsd: 20 },      // novo pequeno
  ];
  const { anomalias, semBase } = detectarAnomalias({ atual, anterior, periodo: "2026-12" });
  assert.equal(semBase, false);
  assert.deepEqual(anomalias.map((a) => a.tipo), ["ANOMALIA_ALTA", "ANOMALIA_NOVO_SERVICO"]);
  assert.equal(detectarAnomalias({ atual, anterior: [], periodo: "2026-12" }).semBase, true);
  const dedup = detectarAnomalias({ atual, anterior, periodo: "2026-12",
    jaEnviados: anomalias.map((a) => a.dedupeKey) });
  assert.equal(dedup.anomalias.length, 0);
});

await ok("avaliação completa junta orçamento+forecast+anomalia", () => {
  const r = avaliarAlertas({
    recursos: [{ origem: "AWS_SYNC", provedor: "AWS", servico: "Amazon EC2", custoMensalUsd: 1500 }],
    anterior: [{ provedor: "AWS", servico: "Amazon EC2", custoUsd: 1000 }],
    config: { orcamentoUsd: 1000, limiares: [50, 80, 100], anomaliaPct: 30, anomaliaMinUsd: 50 },
    periodo: "2026-12", agora: AGORA,
  });
  assert.equal(r.totalUsd, 1500);
  assert.deepEqual(r.alertas.map((a) => a.tipo),
    ["ORCAMENTO", "ORCAMENTO", "ORCAMENTO", "FORECAST", "ANOMALIA_ALTA"]);
});

await ok("e-mail pt-BR com escape de HTML e assunto crítico", () => {
  const { subject, text, html } = montarEmailAlerta({
    alertas: [{ tipo: "ORCAMENTO", limiar: 100, titulo: "<script>alert(1)</script>", detalhe: "detalhe" }],
    totalUsd: 1200, orcamentoUsd: 1000, periodo: "2026-12", empresa: "Empresa <X>",
  });
  assert.match(subject, /estourado/);
  assert.ok(!html.includes("<script>alert"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.match(text, /US\$ 1200\.00/);
});

await ok("Resend mockado: sucesso, sem config = erro honesto, recusa = erro real", async () => {
  let chamada;
  const fetchOk = async (url, opts) => { chamada = { url, opts };
    return new Response(JSON.stringify({ id: "email_123" }), { status: 200 }); };
  const r = await enviarEmailResend({ apiKey: "re_teste", from: "Aegis <alertas@exemplo.com.br>",
    to: "cliente@empresa.com.br", subject: "s", text: "t", html: "<p>t</p>", fetchImpl: fetchOk });
  assert.equal(r.id, "email_123");
  assert.equal(chamada.url, "https://api.resend.com/emails");
  assert.deepEqual(JSON.parse(chamada.opts.body).to, ["cliente@empresa.com.br"]);

  await assert.rejects(
    enviarEmailResend({ apiKey: "", from: "", to: "a@b.com", subject: "s", text: "t", html: "h" }),
    (e) => e.code === "SERVER_NOT_CONFIGURED" && /NÃO enviado/.test(e.message));

  const fetch403 = async () => new Response(
    JSON.stringify({ message: "You can only send testing emails to your own email address" }), { status: 403 });
  await assert.rejects(
    enviarEmailResend({ apiKey: "re_teste", from: "onboarding@resend.dev", to: "cliente@empresa.com.br",
      subject: "s", text: "t", html: "h", fetchImpl: fetch403 }),
    (e) => e.code === "EMAIL_SEND_FAILED" && /domínio/.test(e.message));
});

await ok("período anterior atravessa o ano", () => {
  assert.equal(periodoAnterior("2027-01"), "2026-12");
  assert.equal(periodoAnterior("2026-12"), "2026-11");
});

console.log(`\n${pass}/9 PASS`);
