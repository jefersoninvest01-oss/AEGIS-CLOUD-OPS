import { useState, useEffect } from "react"

const RECURSOS_ENTERPRISE = [
  {
    id: "FIN-801",
    provedor: "AWS",
    servico: "Amazon EKS Production Cluster (sa-east-1)",
    squad: "Core Infrastructure",
    categoria: "Compute & Containers",
    modeloCobranca: "On-Demand (t3.xlarge x12)",
    custoMensalUsd: 2480.0,
    economiaPotencialUsd: 690.0,
    recomendacao: "Migrar 8 nós estáveis para Compute Savings Plans (1-Yr No Upfront) + Karpenter Auto-Scaling.",
    otimizado: false,
  },
  {
    id: "FIN-802",
    provedor: "OpenAI / Gemini",
    servico: "Enterprise LLM Inference Gateway (GPT-4o / Gemini Pro)",
    squad: "AI & Automation",
    categoria: "AI & Token Governance",
    modeloCobranca: "Pay-As-You-Go (142M tokens/mês)",
    custoMensalUsd: 1640.0,
    economiaPotencialUsd: 656.0,
    recomendacao: "Habilitar Semantic Prompt Caching (Redis Vector) + Model Routing para queries simples (-40% custo).",
    otimizado: false,
  },
  {
    id: "FIN-803",
    provedor: "AWS",
    servico: "Amazon RDS PostgreSQL Multi-AZ (db.r6g.4xlarge)",
    squad: "Data & Ledger",
    categoria: "Managed Databases",
    modeloCobranca: "Provisioned IOPS (12.000 IOPS)",
    custoMensalUsd: 1320.0,
    economiaPotencialUsd: 380.0,
    recomendacao: "Right-sizing para db.r6g.2xlarge (CPU média 22%) e conversão de volumes io1 para gp3.",
    otimizado: false,
  },
  {
    id: "FIN-804",
    provedor: "Cloudflare / GCP",
    servico: "Global Edge WAF, CDN & BigQuery Analytics",
    squad: "Security & BI",
    categoria: "Network & Observability",
    modeloCobranca: "Enterprise Bandwidth + Slot Reservation",
    custoMensalUsd: 590.0,
    economiaPotencialUsd: 145.0,
    recomendacao: "Aplicar particionamento de tabelas BigQuery e política S3 Intelligent-Tiering para logs > 30d.",
    otimizado: false,
  },
]

export default function FinOpsPanel() {
  const [recursos, setRecursos] = useState(RECURSOS_ENTERPRISE)
  const [filtroProvedor, setFiltroProvedor] = useState("TODOS")
  const [orcamentoMensalUsd, setOrcamentoMensalUsd] = useState(6500)
  const [cotacaoUsd, setCotacaoUsd] = useState(5.75)
  const [statusCambio, setStatusCambio] = useState("Cotação ilustrativa")

  // Formulário para auditar novo recurso cloud/IA
  const [provedorNovo, setProvedorNovo] = useState("AWS")
  const [servicoNovo, setServicoNovo] = useState("")
  const [squadNovo, setSquadNovo] = useState("Core Infrastructure")
  const [custoNovoUsd, setCustoNovoUsd] = useState("")

  useEffect(() => {
    fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((json) => {
        if (json?.USDBRL?.bid) {
          setCotacaoUsd(parseFloat(json.USDBRL.bid))
          setStatusCambio("Referencial ao vivo")
        }
      })
      .catch(() => setStatusCambio("Cotação indisponível; valor ilustrativo"))
  }, [])

  const fmtUsd = (val) =>
    Number(val || 0).toLocaleString("en-US", { style: "currency", currency: "USD" })

  const fmtBrl = (val) =>
    Number((val || 0) * cotacaoUsd).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

  const custoBrutoUsd = recursos.reduce((acc, item) => acc + item.custoMensalUsd, 0)
  const economiaRealizadaUsd = recursos
    .filter((item) => item.otimizado)
    .reduce((acc, item) => acc + item.economiaPotencialUsd, 0)
  const economiaPendenteUsd = recursos
    .filter((item) => !item.otimizado)
    .reduce((acc, item) => acc + item.economiaPotencialUsd, 0)

  const custoLiquidoUsd = Math.max(0, custoBrutoUsd - economiaRealizadaUsd)
  const roiAnualUsd = economiaRealizadaUsd * 12
  const percentualBudget = orcamentoMensalUsd > 0 ? Math.min(100, (custoLiquidoUsd / orcamentoMensalUsd) * 100) : 0
  const budgetExcedido = custoLiquidoUsd > orcamentoMensalUsd

  const recursosFiltrados = recursos.filter(
    (r) => filtroProvedor === "TODOS" || r.provedor === filtroProvedor
  )

  function aplicarOtimizacao(id) {
    setRecursos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, otimizado: true } : item))
    )
  }

  function otimizarTodos() {
    setRecursos((prev) => prev.map((item) => ({ ...item, otimizado: true })))
  }

  function handleAdicionarRecurso(e) {
    e.preventDefault()
    const valor = parseFloat(String(custoNovoUsd).replace(",", "."))
    if (!servicoNovo.trim() || isNaN(valor) || valor <= 0) return

    const novoItem = {
      id: `FIN-${Math.floor(805 + Math.random() * 190)}`,
      provedor: provedorNovo,
      servico: servicoNovo.trim(),
      squad: squadNovo,
      categoria: provedorNovo.includes("OpenAI") ? "AI & Token Governance" : "Cloud Infrastructure",
      modeloCobranca: "On-Demand Auditado",
      custoMensalUsd: valor,
      economiaPotencialUsd: Number((valor * 0.22).toFixed(2)),
      recomendacao: "Estimativa demonstrativa calculada sobre 22% do valor informado; validar com dados reais antes de qualquer decisão.",
      otimizado: false,
    }

    setRecursos((prev) => [novoItem, ...prev])
    setServicoNovo("")
    setCustoNovoUsd("")
  }

  function exportarRelatorioFocusCSV() {
    const cabecalho =
      "ResourceID;CloudProvider;ServiceName;Squad;BillingModel;ExampleCost_USD;SimulatedSavings_USD;SimulatedNetCost_USD;SimulatedNetCost_BRL;ExampleStatus\n"
    const linhas = recursos
      .map((r) => {
        const netUsd = r.otimizado ? r.custoMensalUsd - r.economiaPotencialUsd : r.custoMensalUsd
        const savings = r.otimizado ? r.economiaPotencialUsd : 0
        return `${r.id};"${r.provedor}";"${r.servico}";"${r.squad}";"${r.modeloCobranca}";${r.custoMensalUsd.toFixed(2)};${savings.toFixed(2)};${netUsd.toFixed(2)};${(netUsd * cotacaoUsd).toFixed(2)};${r.otimizado ? "SIMULATED" : "EXAMPLE"}`
      })
      .join("\n")

    const blob = new Blob(["\uFEFF" + cabecalho + linhas], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `Aegis_FinOps_Example_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div style={{ fontVariantNumeric: "tabular-nums" }}>
      {/* BARRA SUPERIOR DE GOVERNANÇA FINOPS & CÂMBIO */}
      <div
        style={{
          padding: "20px 24px",
          borderRadius: "16px",
          background: "linear-gradient(135deg, #0b1120 0%, #0f172a 60%, #0c4a6e 100%)",
          border: "1px solid rgba(56, 189, 248, 0.35)",
          marginBottom: "22px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "14px",
        }}
      >
        <div>
          <div style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "1px", color: "#38bdf8", textTransform: "uppercase" }}>
            DEMONSTRAÇÃO • SEM CONEXÃO COM CONTAS AWS/GCP/IA
          </div>
          <h2 style={{ margin: "4px 0 0 0", fontSize: "20px", fontWeight: 800, color: "#f8fafc" }}>
            Exemplo de custos, orçamento e oportunidades FinOps
          </h2>
          <div style={{ marginTop: "8px", color: "#facc15", fontSize: "12px" }}>
            Valores, economias e recomendações abaixo são dados de demonstração. Nenhuma otimização é aplicada nos provedores.
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ padding: "8px 12px", borderRadius: "8px", background: "rgba(5, 8, 17, 0.7)", border: "1px solid #1e293b", fontSize: "12px" }}>
            <span style={{ color: "#94a3b8" }}>USD/BRL ({statusCambio}): </span>
            <strong style={{ color: "#34d399" }}>R$ {cotacaoUsd.toFixed(4)}</strong>
          </div>

          <button
            type="button"
            onClick={exportarRelatorioFocusCSV}
            style={{
              padding: "10px 14px",
              borderRadius: "8px",
              border: "1px solid #38bdf8",
              background: "rgba(56, 189, 248, 0.14)",
              color: "#7dd3fc",
              fontWeight: 700,
              fontSize: "12.5px",
              cursor: "pointer",
            }}
          >
            Exportar relatório de exemplo (.CSV)
          </button>

          {economiaPendenteUsd > 0 && (
            <button
              type="button"
              onClick={otimizarTodos}
              style={{
                padding: "10px 16px",
                borderRadius: "8px",
                border: "none",
                background: "#10b981",
                color: "#050811",
                fontWeight: 800,
                fontSize: "12.5px",
                cursor: "pointer",
                boxShadow: "0 0 18px rgba(16, 185, 129, 0.35)",
              }}
            >
              Simular tudo ({fmtUsd(economiaPendenteUsd)}/mês)
            </button>
          )}
        </div>
      </div>

      {/* KPI CARDS DE ALTA PRECISÃO */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px", marginBottom: "22px" }}>
        <div style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
          <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700, letterSpacing: "0.5px" }}>NET MONTHLY RUN-RATE</div>
          <div style={{ fontSize: "26px", fontWeight: 800, color: "#38bdf8", marginTop: "4px" }}>{fmtUsd(custoLiquidoUsd)}</div>
          <div style={{ fontSize: "12.5px", color: "#cbd5e1", marginTop: "2px" }}>Equivalente: <strong>{fmtBrl(custoLiquidoUsd)}</strong>/mês</div>
        </div>

        <div style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
          <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700, letterSpacing: "0.5px" }}>ECONOMIA SIMULADA</div>
          <div style={{ fontSize: "26px", fontWeight: 800, color: "#10b981", marginTop: "4px" }}>{fmtUsd(economiaRealizadaUsd)}/mês</div>
          <div style={{ fontSize: "12.5px", color: "#6ee7b7", marginTop: "2px" }}>Projeção Anual: <strong>{fmtUsd(roiAnualUsd)}</strong> ({fmtBrl(roiAnualUsd)})</div>
        </div>

        <div style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
          <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700, letterSpacing: "0.5px" }}>ECONOMIA POTENCIAL (EXEMPLO)</div>
          <div style={{ fontSize: "26px", fontWeight: 800, color: "#facc15", marginTop: "4px" }}>{fmtUsd(economiaPendenteUsd)}</div>
          <div style={{ fontSize: "12.5px", color: "#fde047", marginTop: "2px" }}>Oportunidades ainda não aplicadas</div>
        </div>

        <div style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: budgetExcedido ? "1px solid #f43f5e" : "1px solid #1e293b" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#94a3b8", fontWeight: 700 }}>
            <label htmlFor="finops-budget">MONTHLY BUDGET (USD)</label>
            <span style={{ color: budgetExcedido ? "#fda4af" : "#cbd5e1" }}>{percentualBudget.toFixed(0)}%</span>
          </div>
          <input
            id="finops-budget"
            type="number"
            min="0"
            step="100"
            value={orcamentoMensalUsd}
            onChange={(e) => setOrcamentoMensalUsd(Number(e.target.value))}
            style={{ width: "100%", marginTop: "6px", padding: "6px 8px", borderRadius: "6px", border: "1px solid #334155", background: "#050811", color: "#fff", fontWeight: 700 }}
          />
          <div style={{ height: "6px", background: "#1e293b", borderRadius: "4px", marginTop: "8px", overflow: "hidden" }}>
            <div style={{ width: `${percentualBudget}%`, height: "100%", background: budgetExcedido ? "#f43f5e" : "#10b981" }} />
          </div>
          {budgetExcedido && <div style={{ marginTop: "6px", color: "#fda4af", fontSize: "12px" }}>Orçamento mensal excedido</div>}
        </div>
      </div>

      <section style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b", marginBottom: "22px" }}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15px" }}>Adicionar item de demonstração</h3>
        <form onSubmit={handleAdicionarRecurso} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}>
          <select
            value={provedorNovo}
            onChange={(e) => setProvedorNovo(e.target.value)}
            aria-label="Provedor do recurso"
            style={{ padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }}
          >
            <option>AWS</option>
            <option>OpenAI / Gemini</option>
          </select>
          <input
            type="text"
            placeholder="Squad responsável"
            value={squadNovo}
            onChange={(e) => setSquadNovo(e.target.value)}
            required
            style={{ padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }}
          />
          <input
            type="text"
            placeholder="Nome do serviço"
            value={servicoNovo}
            onChange={(e) => setServicoNovo(e.target.value)}
            required
            style={{ padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }}
          />
          <input
            type="number"
            min="0.01"
            step="0.01"
            placeholder="Custo mensal (USD)"
            value={custoNovoUsd}
            onChange={(e) => setCustoNovoUsd(e.target.value)}
            required
            style={{ padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }}
          />
          <button
            type="submit"
            style={{ padding: "10px 16px", borderRadius: "8px", border: "none", background: "#38bdf8", color: "#050811", fontWeight: 800, cursor: "pointer" }}
          >
            + Adicionar exemplo
          </button>
        </form>
      </section>

      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
        {["TODOS", "AWS", "OpenAI / Gemini", "Cloudflare / GCP"].map((prov) => (
          <button
            key={prov}
            type="button"
            onClick={() => setFiltroProvedor(prov)}
            style={{
              padding: "6px 12px",
              borderRadius: "20px",
              border: filtroProvedor === prov ? "1px solid #38bdf8" : "1px solid #334155",
              background: filtroProvedor === prov ? "rgba(56, 189, 248, 0.16)" : "#0f172a",
              color: filtroProvedor === prov ? "#ffffff" : "#94a3b8",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {prov}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {recursosFiltrados.map((r) => {
          const custoExibidoUsd = r.otimizado ? r.custoMensalUsd - r.economiaPotencialUsd : r.custoMensalUsd
          return (
            <div
              key={r.id}
              style={{
                padding: "18px 20px",
                borderRadius: "14px",
                background: "#0f172a",
                border: r.otimizado ? "1px solid #10b981" : "1px solid #1e293b",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "14px",
              }}
            >
              <div style={{ maxWidth: "720px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "11px", fontWeight: 800, padding: "3px 8px", borderRadius: "6px", background: "#050811", color: "#38bdf8", border: "1px solid #1e293b" }}>
                    {r.provedor}
                  </span>
                  <strong style={{ fontSize: "15px", color: "#f8fafc" }}>{r.servico}</strong>
                  <span style={{ fontSize: "11px", color: "#94a3b8" }}>• {r.modeloCobranca}</span>
                </div>

                <div style={{ fontSize: "12.5px", color: "#cbd5e1", marginTop: "6px", lineHeight: 1.5 }}>
                  <strong style={{ color: "#38bdf8" }}>Recomendação:</strong> {r.recomendacao}
                </div>

                <div style={{ fontSize: "12.5px", marginTop: "6px", color: "#94a3b8" }}>
                  Custo demonstrativo: <strong style={{ color: "#f8fafc" }}>{fmtUsd(custoExibidoUsd)}</strong> ({fmtBrl(custoExibidoUsd)}) •{" "}
                  <span style={{ color: "#10b981", fontWeight: 700 }}>
                    {r.otimizado
                      ? `✓ Economia simulada: ${fmtUsd(r.economiaPotencialUsd)}/mês`
                      : `Economia potencial de exemplo: ${fmtUsd(r.economiaPotencialUsd)}/mês (${fmtBrl(r.economiaPotencialUsd)})`}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={r.otimizado}
                onClick={() => aplicarOtimizacao(r.id)}
                style={{
                  padding: "10px 18px",
                  borderRadius: "8px",
                  border: "none",
                  background: r.otimizado ? "rgba(16, 185, 129, 0.16)" : "#10b981",
                  color: r.otimizado ? "#34d399" : "#050811",
                  fontWeight: 800,
                  fontSize: "12.5px",
                  cursor: r.otimizado ? "default" : "pointer",
                }}
              >
                {r.otimizado ? "✓ Simulação aplicada" : "Simular otimização"}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
