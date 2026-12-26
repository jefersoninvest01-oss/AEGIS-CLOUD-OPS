import { useMemo, useState } from "react";
import {
  agruparCustos, custoPorUnidade, gerarRecomendacoes,
  montarRelatorioMensal, gerarPdfRelatorio, custoBrasil, notaRegiaoBrasil,
} from "./finopsExtras";

// Painel das 4 funções: alocação, recomendações, relatório PDF e BR câmbio/IOF.
// recursos: mesmo formato do FinOpsPanel (+ projeto, cliente, utilizacaoPct, ociosoDias).
export default function FinOpsExtrasPanel({ recursos = [], anterior = [], cotacao = 5.75, orcamentoUsd = 0, periodo = "" }) {
  const [dimensao, setDimensao] = useState("equipe");
  const [clientes, setClientes] = useState("");
  const alocacao = useMemo(() => agruparCustos(recursos, dimensao), [recursos, dimensao]);
  const rec = useMemo(() => gerarRecomendacoes(recursos, { cotacao }), [recursos, cotacao]);
  const rel = useMemo(
    () => montarRelatorioMensal({ recursos, anterior, periodo, cotacao, orcamentoUsd }),
    [recursos, anterior, periodo, cotacao, orcamentoUsd],
  );
  const br = useMemo(() => custoBrasil({ totalUsd: rel.totalUsd, cotacao }), [rel.totalUsd, cotacao]);
  const unit = custoPorUnidade(rel.totalUsd, clientes);
  const usd = (v) => Number(v || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  function baixarPdf() {
    const blob = new Blob([gerarPdfRelatorio(rel)], { type: "application/pdf" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `aegis-relatorio-finops-${(periodo || "mensal").replace(/[^\w-]+/g, "-")}.pdf`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <section>
      <h3>👥 Custo por {dimensao}</h3>
      {["equipe", "projeto", "cliente", "provedor"].map((d) => (
        <button key={d} type="button" onClick={() => setDimensao(d)} aria-pressed={dimensao === d}>{d}</button>
      ))}
      <ul>
        {alocacao.grupos.map((g) => (
          <li key={g.nome}>{g.nome}: {usd(g.custoUsd)} ({g.pctDoTotal}%) — {g.recursos} recurso(s)</li>
        ))}
      </ul>
      {alocacao.aviso && <p>⚠️ {alocacao.aviso}</p>}
      <label>Clientes atendidos no mês{" "}
        <input inputMode="numeric" value={clientes} onChange={(e) => setClientes(e.target.value)} />
      </label>
      {clientes && (unit.ok
        ? <p>Custo de nuvem por cliente: <strong>{usd(unit.custoPorUnidadeUsd)}/mês</strong></p>
        : <p>{unit.erro}</p>)}

      <h3>💡 Recomendações (estimativa — aprovar antes de executar)</h3>
      <ul>
        {rec.recomendacoes.map((x, i) => (
          <li key={i}>[{x.tipo}] {x.servico}: {x.acao} — até {usd(x.economiaUsd)} ({brl(x.economiaBrl)})/mês. Risco: {x.risco}.</li>
        ))}
      </ul>
      <p>Economia potencial total: <strong>{usd(rec.economiaTotalUsd)} ({brl(rec.economiaTotalBrl)})/mês</strong>. {rec.aviso}</p>

      <h3>📄 Relatório mensal</h3>
      <p>Total {usd(rel.totalUsd)} ({brl(rel.totalBrl)})
        {rel.variacaoPct != null && <> — variação {rel.variacaoPct}% vs mês anterior</>}
        {rel.pctOrcamento != null && <> — {rel.pctOrcamento}% do orçamento</>}</p>
      <button type="button" onClick={baixarPdf}>Baixar relatório PDF</button>

      <h3>🇧🇷 Câmbio e IOF</h3>
      {br.ok ? <><p>{br.explicacao}</p><p>{br.aviso}</p></> : <p>{br.erro}</p>}
      <p>{notaRegiaoBrasil("sa-east-1")}</p>
    </section>
  );
}
