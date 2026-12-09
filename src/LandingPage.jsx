import { useState } from "react"

const CHECKOUT_MERCADO_PAGO = {
    starter: {
        cartaoRecorrente: "https://mpago.la/2cAE37q",
        pixAvulso: "https://mpago.la/2z8mzug",
    },
    growth: {
        cartaoRecorrente: "https://mpago.la/2bcjLDc",
        pixAvulso: "https://mpago.la/299UpNS",
    },
    enterprise: {
        cartaoRecorrente: "https://mpago.la/26ssA9j",
        pixAvulso: "https://mpago.la/2A1nXYC",
    },
}

export default function LandingPage({ onAbrirLogin }) {
    // Simulador de ROI FinOps
    const [gastoMensalBrl, setGastoMensalBrl] = useState(8500)
    const economiaEstimadaAno = Math.round(gastoMensalBrl * 0.28 * 12)

    // Scanner Técnico Instantâneo na Home (Lead Magnet Self-Service)
    const [urlTeste, setUrlTeste] = useState("")
    const [testandoUrl, setTestandoUrl] = useState(false)
    const [resultadoScan, setResultadoScan] = useState(null)
    const [planoSelecionado, setPlanoSelecionado] = useState("growth")
    const fmtBrl = (v) =>
        Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

    async function executarRaioXGratuito(e) {
        e.preventDefault()
        if (!urlTeste.trim()) return

        let alvo = urlTeste.trim()
        if (!/^https?:\/\//i.test(alvo)) alvo = `https://${alvo}`

        setTestandoUrl(true)
        setResultadoScan(null)
        const inicio = performance.now()
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 8000)

        try {
            await fetch(alvo, {
                method: "GET",
                mode: "no-cors",
                cache: "no-store",
                signal: controller.signal,
            })
            clearTimeout(timeout)
            const ms = Math.max(18, Math.round(performance.now() - inicio))
            const temHttps = alvo.toLowerCase().startsWith("https://")
            const nota = ms < 250 && temHttps ? "Resposta rápida" : ms < 600 && temHttps ? "Resposta moderada" : "Resposta lenta"

            setResultadoScan({
                url: alvo,
                online: true,
                latenciaMs: ms,
                https: temHttps,
                nota,
                diagnostico:
                    `A solicitação do navegador levou ${ms}ms. Este teste básico não valida o status HTTP nem a validade ou expiração do certificado TLS.`,
            })
        } catch {
            clearTimeout(timeout)
            setResultadoScan({
                url: alvo,
                online: false,
                latenciaMs: 0,
                https: alvo.toLowerCase().startsWith("https://"),
                nota: "CRÍTICO (Inacessível)",
                diagnostico:
                    "O navegador não conseguiu concluir a solicitação. Isso pode ocorrer por falha de rede ou política CORS e não confirma, por si só, que o site está fora do ar.",
            })
        } finally {
            setTestandoUrl(false)
        }
    }

    return (
        <div style={{ minHeight: "100vh", background: "#050811", color: "#f8fafc", fontFamily: "Inter, system-ui, sans-serif", fontVariantNumeric: "tabular-nums" }}>
            {/* NAVBAR INSTITUCIONAL */}
            <header style={{ maxWidth: "1200px", margin: "0 auto", padding: "20px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "14px", borderBottom: "1px solid #1e293b" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div style={{ width: "42px", height: "42px", borderRadius: "10px", background: "linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)", color: "#050811", fontWeight: 900, fontSize: "22px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        A
                    </div>
                    <div>
                        <div style={{ fontWeight: 700, fontSize: "17px", letterSpacing: "0.6px" }}>AEGIS CLOUD OPS</div>
                        <div style={{ fontSize: "10.5px", color: "#38bdf8", fontWeight: 700 }}>OBSERVABILITY • SECURITY • FINOPS FOCUS™</div>
                    </div>
                </div>

                <nav style={{ display: "flex", gap: "18px", alignItems: "center", flexWrap: "wrap" }}>
                    <a href="#scanner" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "13.5px", fontWeight: 600 }}>
                        Raio-X Gratuito
                    </a>
                    <a href="#comparativo" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "13.5px", fontWeight: 600 }}>
                        Por que Aegis?
                    </a>
                    <a href="#planos" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "13.5px", fontWeight: 600 }}>
                        Planos SaaS
                    </a>
                    <button
                        type="button"
                        onClick={onAbrirLogin}
                        style={{
                            padding: "10px 20px",
                            borderRadius: "8px",
                            border: "none",
                            background: "#38bdf8",
                            color: "#050811",
                            fontWeight: 800,
                            fontSize: "13px",
                            cursor: "pointer",
                            boxShadow: "0 0 20px rgba(56, 189, 248, 0.35)",
                        }}
                    >
                        Acessar Console
                    </button>
                </nav>
            </header>

            {/* HERO DE ALTA CONVERSÃO */}
            <section style={{ maxWidth: "1040px", margin: "0 auto", padding: "58px 24px 36px", textAlign: "center" }}>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "6px 14px", borderRadius: "20px", background: "rgba(56, 189, 248, 0.12)", border: "1px solid rgba(56, 189, 248, 0.35)", color: "#7dd3fc", fontSize: "12px", fontWeight: 700 }}>
                    <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#10b981" }} />
                    MONITORAMENTO DE ENDPOINTS • HISTÓRICO • VISIBILIDADE OPERACIONAL
                </div>

                <h1 style={{ fontSize: "clamp(28px, 4.6vw, 50px)", fontWeight: 700, lineHeight: 1.14, margin: "20px 0 16px" }}>
                    Mais visibilidade para seus serviços digitais e sua operação cloud
                </h1>

                <p style={{ maxWidth: "760px", margin: "0 auto 28px", fontSize: "16px", color: "#94a3b8", lineHeight: 1.65 }}>
                    Cadastre endpoints, acompanhe os resultados e consulte o histórico de verificações. As checagens server-side dependem da configuração da Edge Function e do agendamento no Supabase; o painel FinOps ainda é demonstrativo e não se conecta às contas cloud.
                </p>

                <div style={{ display: "flex", justifyContent: "center", gap: "14px", flexWrap: "wrap" }}>
                    <button
                        type="button"
                        onClick={onAbrirLogin}
                        style={{
                            padding: "14px 28px",
                            borderRadius: "10px",
                            border: "none",
                            background: "#10b981",
                            color: "#050811",
                            fontWeight: 800,
                            fontSize: "15px",
                            cursor: "pointer",
                            boxShadow: "0 0 24px rgba(16, 185, 129, 0.4)",
                        }}
                    >
                        Testar 7 Dias Grátis (Sem Cartão)
                    </button>
                    <a
                        href="#scanner"
                        style={{
                            padding: "14px 26px",
                            borderRadius: "10px",
                            border: "1px solid #334155",
                            background: "#0f172a",
                            color: "#f8fafc",
                            fontWeight: 700,
                            fontSize: "15px",
                            textDecoration: "none",
                        }}
                    >
                        Testar Velocidade do Meu Site Agora
                    </a>
                </div>
            </section>

            {/* FERRAMENTA INTERATIVA 1: SCANNER INSTANTÂNEO DE URL (ESTILO CLOUDFLARE / GTMETRIX) */}
            <section id="scanner" style={{ maxWidth: "920px", margin: "0 auto 56px", padding: "0 24px" }}>
                <div style={{ padding: "26px", borderRadius: "18px", background: "#0f172a", border: "1px solid #1e293b", boxShadow: "0 16px 40px rgba(0,0,0,0.45)" }}>
                    <div style={{ fontSize: "11.5px", fontWeight: 800, color: "#38bdf8", marginBottom: "6px" }}>
                        TESTE BÁSICO DE CONECTIVIDADE NO NAVEGADOR
                    </div>
                    <h2 style={{ margin: "0 0 14px", fontSize: "20px" }}>
                        Faça uma tentativa de conexão com seu site ou checkout
                    </h2>

                    <form onSubmit={executarRaioXGratuito} style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                        <input
                            type="text"
                            placeholder="Digite o endereço do seu site (ex: suaempresa.com.br)"
                            value={urlTeste}
                            onChange={(e) => setUrlTeste(e.target.value)}
                            required
                            style={{ flex: 1, minWidth: "240px", padding: "13px 16px", borderRadius: "10px", border: "1px solid #334155", background: "#050811", color: "#fff", fontSize: "14px" }}
                        />
                        <button
                            type="submit"
                            disabled={testandoUrl}
                            style={{ padding: "13px 24px", borderRadius: "10px", border: "none", background: "#38bdf8", color: "#050811", fontWeight: 800, fontSize: "14px", cursor: "pointer" }}
                        >
                            {testandoUrl ? "Auditando Servidor..." : "Executar Raio-X Agora"}
                        </button>
                    </form>

                    {resultadoScan && (
                        <div style={{ marginTop: "18px", padding: "18px", borderRadius: "12px", background: "#050811", border: resultadoScan.online ? "1px solid #10b981" : "1px solid #f43f5e" }}>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "12px", marginBottom: "12px" }}>
                                <div>
                                    <span style={{ fontSize: "11px", color: "#94a3b8", display: "block" }}>RESULTADO DA TENTATIVA</span>
                                    <strong style={{ color: resultadoScan.online ? "#34d399" : "#f43f5e", fontSize: "15px" }}>
                                        {resultadoScan.online ? "● REQUISIÇÃO CONCLUÍDA" : "● SEM RESPOSTA DO NAVEGADOR"}
                                    </strong>
                                </div>
                                <div>
                                    <span style={{ fontSize: "11px", color: "#94a3b8", display: "block" }}>DURAÇÃO DA REQUISIÇÃO</span>
                                    <strong style={{ color: "#38bdf8", fontSize: "15px" }}>{resultadoScan.latenciaMs} ms</strong>
                                </div>
                                <div>
                                    <span style={{ fontSize: "11px", color: "#94a3b8", display: "block" }}>ESQUEMA DA URL</span>
                                    <strong style={{ color: resultadoScan.https ? "#34d399" : "#f43f5e", fontSize: "15px" }}>
                                        {resultadoScan.https ? "HTTPS" : "HTTP"}
                                    </strong>
                                </div>
                                <div>
                                    <span style={{ fontSize: "11px", color: "#94a3b8", display: "block" }}>NOTA TÉCNICA</span>
                                    <strong style={{ color: "#facc15", fontSize: "15px" }}>{resultadoScan.nota}</strong>
                                </div>
                            </div>
                            <p style={{ margin: 0, color: "#cbd5e1", fontSize: "13px", lineHeight: 1.6 }}>
                                {resultadoScan.diagnostico}
                            </p>
                        </div>
                    )}
                </div>
            </section>

            <section id="comparativo" style={{ maxWidth: "1100px", margin: "0 auto 56px", padding: "0 24px" }}>
                <div style={{ textAlign: "center", marginBottom: "24px" }}>
                    <h2 style={{ margin: "0 0 8px", fontSize: "28px" }}>Operação digital protegida em um só lugar</h2>
                    <p style={{ margin: 0, color: "#94a3b8" }}>Da disponibilidade dos endpoints ao controle dos custos de cloud.</p>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
                    {[
                        ["Monitoramento SRE", "Acompanhe sites, APIs e checkouts com verificações recorrentes e histórico de latência."],
                        ["FinOps demonstrativo", "Explore exemplos de custos e cenários hipotéticos; integrações de cobrança ainda não estão conectadas."],
                        ["Relatórios operacionais", "Consulte verificações recentes e exporte os dados disponíveis no console."],
                    ].map(([titulo, descricao]) => (
                        <article key={titulo} style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
                            <h3 style={{ margin: "0 0 8px", color: "#7dd3fc", fontSize: "16px" }}>{titulo}</h3>
                            <p style={{ margin: 0, color: "#cbd5e1", fontSize: "13px", lineHeight: 1.6 }}>{descricao}</p>
                        </article>
                    ))}
                </div>
            </section>

            <section id="roi" style={{ maxWidth: "900px", margin: "0 auto 56px", padding: "0 24px" }}>
                <div style={{ padding: "24px", borderRadius: "16px", background: "#0f172a", border: "1px solid #1e293b" }}>
                    <h2 style={{ margin: "0 0 8px", fontSize: "22px" }}>Simulador de economia FinOps</h2>
                    <p style={{ color: "#94a3b8", fontSize: "13px" }}>Simulação hipotética com 28% de economia; não é uma auditoria nem uma economia comprovada.</p>
                    <label htmlFor="gasto-mensal" style={{ display: "block", marginBottom: "8px", color: "#cbd5e1" }}>
                        Gasto mensal atual: <strong style={{ color: "#38bdf8" }}>{fmtBrl(gastoMensalBrl)}</strong>
                    </label>
                    <input
                        id="gasto-mensal"
                        type="range"
                        min="1500"
                        max="100000"
                        step="500"
                        value={gastoMensalBrl}
                        onChange={(e) => setGastoMensalBrl(Number(e.target.value))}
                        style={{ width: "100%", accentColor: "#38bdf8" }}
                    />
                    <div style={{ marginTop: "12px", color: "#34d399", fontSize: "20px", fontWeight: 800 }}>
                        Economia anual estimada: {fmtBrl(economiaEstimadaAno)}
                    </div>
                </div>
            </section>

            <section id="planos" style={{ maxWidth: "1220px", margin: "0 auto", padding: "0 24px 84px" }}>
                <div style={{ textAlign: "center", marginBottom: "36px" }}>
                    <span style={{ padding: "5px 12px", borderRadius: "20px", background: "rgba(56, 189, 248, 0.12)", border: "1px solid rgba(56, 189, 248, 0.3)", color: "#7dd3fc", fontSize: "11.5px", fontWeight: 600 }}>
                        LICENCIAMENTO FLEXÍVEL EM REAIS • SEM FIDELIDADE
                    </span>
                    <h2 style={{ fontSize: "28px", fontWeight: 700, margin: "12px 0 8px" }}>
                        Escolha o nível de cobertura ideal para a sua operação
                    </h2>
                    <p style={{ margin: 0, color: "#94a3b8", fontSize: "14px" }}>
                        Clique em um plano para comparar recursos • Comece grátis e faça upgrade a qualquer momento
                    </p>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(265px, 1fr))", gap: "20px" }}>
                    {[
                        {
                            chave: "trial",
                            nome: "Trial Explorer",
                            preco: "R$ 0",
                            periodo: "por 7 dias • sem cartão",
                            badge: null,
                            resumo: "Para validar a velocidade e a disponibilidade do seu site principal.",
                            recursos: [
                                { texto: "Até 2 URLs monitoradas", ativo: true },
                                { texto: "Checagem de latência e status HTTP", ativo: true },
                                { texto: "Verificação de Certificado SSL/HTTPS", ativo: true },
                                { texto: "Status Page Pública personalizada", ativo: false },
                                { texto: "Auditoria FinOps USD/BRL & Budget Cap", ativo: false },
                                { texto: "Copiloto AIOps & Laudos Timbrados", ativo: false },
                                { texto: "Governança IA & Semantic Cache", ativo: false },
                            ],
                            botao: "Testar 7 Dias Grátis",
                        },
                        {
                            chave: "starter",
                            nome: "Starter Guard",
                            preco: "R$ 147,00",
                            periodo: "/mês • ideal para clínicas e lojas",
                            badge: null,
                            resumo: "Proteção contínua para sites institucionais, agendamentos e checkouts.",
                            recursos: [
                                { texto: "Até 5 URLs e checkouts monitorados", ativo: true },
                                { texto: "Checagem contínua + Vigília SSL/HTTPS", ativo: true },
                                { texto: "Status Page Pública para seus clientes", ativo: true },
                                { texto: "Escalonamento de incidentes WhatsApp", ativo: true },
                                { texto: "Auditoria FinOps USD/BRL & Budget Cap", ativo: false },
                                { texto: "Copiloto AIOps & Laudos Timbrados", ativo: false },
                                { texto: "Governança IA & Semantic Cache", ativo: false },
                            ],
                            botao: "Selecionar Starter",
                        },
                        {
                            chave: "growth",
                            nome: "Growth SRE & FinOps",
                            preco: "R$ 497,00",
                            periodo: "/mês • mais escolhido",
                            badge: "MAIS ESCOLHIDO",
                            resumo: "Observabilidade completa de APIs + controle financeiro Cloud em Reais.",
                            recursos: [
                                { texto: "Até 20 Endpoints, APIs REST e Webhooks", ativo: true },
                                { texto: "Checagem contínua + Vigília SSL/HTTPS", ativo: true },
                                { texto: "Status Page Pública & Exportação CSV", ativo: true },
                                { texto: "Escalonamento prioritário WhatsApp", ativo: true },
                                { texto: "Auditoria FinOps USD/BRL & Budget Cap", ativo: true },
                                { texto: "Copiloto AIOps & Laudos Timbrados", ativo: true },
                                { texto: "Governança IA & Semantic Cache", ativo: false },
                            ],
                            botao: "Selecionar Growth",
                        },
                        {
                            chave: "enterprise",
                            nome: "Enterprise Full Stack",
                            preco: "R$ 1.297,00",
                            periodo: "/mês • capacidade máxima",
                            badge: "RECURSOS MÁXIMOS",
                            resumo: "Tudo liberado no limite máximo da plataforma para operações críticas e IA.",
                            recursos: [
                                { texto: "Endpoints, APIs e Domínios ILIMITADOS", ativo: true },
                                { texto: "Histórico completo e Auditoria SLA 99.99%", ativo: true },
                                { texto: "Status Page Multi-Serviço & Relatórios CFO", ativo: true },
                                { texto: "Alertas multicanal e Plantão Dedicado", ativo: true },
                                { texto: "FinOps Multi-Cloud AWS / GCP / Azure", ativo: true },
                                { texto: "Copiloto AIOps & Propostas Ilimitadas", ativo: true },
                                { texto: "Governança de Tokens IA & Semantic Cache", ativo: true },
                            ],
                            botao: "Contratar Enterprise",
                        },
                    ].map((plano) => {
                        const isSelected = planoSelecionado === plano.chave
                        return (
                            <div
                                key={plano.chave}
                                onClick={() => setPlanoSelecionado(plano.chave)}
                                className={`plan-card ${isSelected ? "selected" : ""}`}
                            >
                                <div>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: "26px", marginBottom: "10px" }}>
                                        {plano.badge ? (
                                            <span style={{ padding: "4px 10px", borderRadius: "20px", background: plano.chave === "enterprise" ? "#10b981" : "#38bdf8", color: "#030712", fontSize: "10.5px", fontWeight: 700 }}>
                                                {plano.badge}
                                            </span>
                                        ) : (
                                            <span style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                                                {isSelected ? "● PLANO SELECIONADO" : "CLIQUE PARA COMPARAR"}
                                            </span>
                                        )}
                                    </div>

                                    <h3 style={{ margin: "0 0 6px", fontSize: "19px", fontWeight: 600 }}>{plano.nome}</h3>
                                    <div style={{ display: "flex", alignItems: "baseline", gap: "6px", marginBottom: "4px" }}>
                                        <span className="mono-metric" style={{ fontSize: "30px", fontWeight: 700, color: "#f8fafc" }}>
                                            {plano.preco}
                                        </span>
                                        <span style={{ fontSize: "12px", color: "#38bdf8", fontWeight: 500 }}>{plano.periodo}</span>
                                    </div>
                                    <p style={{ fontSize: "12.5px", color: "#94a3b8", margin: "8px 0 18px", lineHeight: 1.5 }}>
                                        {plano.resumo}
                                    </p>

                                    <div style={{ height: "1px", background: "rgba(148, 163, 184, 0.14)", marginBottom: "16px" }} />

                                    <ul style={{ listStyle: "none", padding: 0, margin: "0 0 24px", display: "flex", flexDirection: "column", gap: "10px", fontSize: "12.5px" }}>
                                        {plano.recursos.map((rec) => (
                                            <li
                                                key={rec.texto}
                                                style={{
                                                    display: "flex",
                                                    alignItems: "flex-start",
                                                    gap: "8px",
                                                    color: rec.ativo ? "#e2e8f0" : "#475569",
                                                    textDecoration: rec.ativo ? "none" : "line-through",
                                                }}
                                            >
                                                <span style={{ color: rec.ativo ? "#10b981" : "#475569", fontWeight: 700 }}>
                                                    {rec.ativo ? "✓" : "—"}
                                                </span>
                                                <span>{rec.texto}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                {plano.chave === "trial" ? (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation()
                                            setPlanoSelecionado(plano.chave)
                                            onAbrirLogin()
                                        }}
                                        style={{
                                            width: "100%",
                                            padding: "12px",
                                            borderRadius: "10px",
                                            border: "none",
                                            background: "#10b981",
                                            color: "#030712",
                                            fontWeight: 700,
                                            fontSize: "13px",
                                            cursor: "pointer",
                                        }}
                                    >
                                        {plano.botao}
                                    </button>
                                ) : (
                                    <div style={{ display: "grid", gap: "8px" }}>
                                        <a
                                            href={CHECKOUT_MERCADO_PAGO[plano.chave].cartaoRecorrente}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                setPlanoSelecionado(plano.chave)
                                            }}
                                            style={{
                                                display: "block",
                                                width: "100%",
                                                boxSizing: "border-box",
                                                padding: "12px",
                                                borderRadius: "10px",
                                                background: "linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)",
                                                color: "#030712",
                                                fontWeight: 700,
                                                fontSize: "13px",
                                                textAlign: "center",
                                                textDecoration: "none",
                                            }}
                                        >
                                            Cartão de crédito • recorrente
                                        </a>
                                        <a
                                            href={CHECKOUT_MERCADO_PAGO[plano.chave].pixAvulso}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                setPlanoSelecionado(plano.chave)
                                            }}
                                        
                                            style={{
                                                display: "block",
                                                width: "100%",
                                                boxSizing: "border-box",
                                                padding: "12px",
                                                borderRadius: "10px",
                                                border: "1px solid #334155",
                                                background: "rgba(30, 41, 59, 0.65)",
                                                color: "#f8fafc",
                                                fontWeight: 700,
                                                fontSize: "13px",
                                                textAlign: "center",
                                                textDecoration: "none",
                                            }}
                                        >
                                            Pix • pagamento avulso
                                        </a>
                                        <span style={{ color: "#94a3b8", fontSize: "11px", textAlign: "center" }}>
                                            O Pix é avulso e não renova automaticamente.
                                        </span>
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>
            </section>
            {/* RODAPÉ INSTITUCIONAL & CONFORMIDADE JURÍDICA */}
      <footer
        style={{
          borderTop: "1px solid #1e293b",
          background: "#030712",
          padding: "42px 24px 36px",
          color: "#94a3b8",
          fontSize: "13px",
        }}
      >
        <div
          style={{
            maxWidth: "1200px",
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: "24px",
            paddingBottom: "24px",
            borderBottom: "1px solid rgba(30, 41, 59, 0.7)",
          }}
        >
          <div style={{ maxWidth: "420px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
              <div
                style={{
                  width: "30px",
                  height: "30px",
                  borderRadius: "8px",
                  background: "linear-gradient(135deg, #38bdf8 0%, #10b981 100%)",
                  color: "#030712",
                  fontWeight: 800,
                  fontSize: "15px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                A
              </div>
              <strong style={{ color: "#f8fafc", fontSize: "15px" }}>AEGIS CLOUD OPS</strong>
            </div>
            <p style={{ margin: 0, lineHeight: 1.6, fontSize: "12.5px" }}>
              Observabilidade SRE 24/7, vigília de certificados SSL/HTTPS e governança financeira Cloud em Reais para operações digitais de alta disponibilidade.
            </p>
          </div>

          <div style={{ display: "flex", gap: "28px", flexWrap: "wrap" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <strong style={{ color: "#f8fafc", fontSize: "12.5px" }}>Plataforma</strong>
              <a href="#scanner" style={{ color: "#94a3b8", textDecoration: "none", fontSize: "12.5px" }}>
                Raio-X Gratuito de URL
              </a>
              <a href="#comparativo" style={{ color: "#94a3b8", textDecoration: "none", fontSize: "12.5px" }}>
                Comparativo de Mercado
              </a>
              <a href="#planos" style={{ color: "#94a3b8", textDecoration: "none", fontSize: "12.5px" }}>
                Planos & Licenciamento
              </a>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <strong style={{ color: "#f8fafc", fontSize: "12.5px" }}>Atendimento & Comercial</strong>
              <a
                href={"https://wa.me" + "5571984765758?text=Quero%20saber%20mais%20sobre%20os%20servi%C3%A7os%20!"}
                target="_blank"
                rel="noreferrer"
                style={{ color: "#34d399", textDecoration: "none", fontWeight: 600, fontSize: "12.5px" }}
              >
                WhatsApp Comercial Oficial →
              </a>
              <button
                type="button"
                onClick={onAbrirLogin}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  textAlign: "left",
                  color: "#38bdf8",
                  fontWeight: 600,
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Acessar Console SaaS
              </button>
            </div>
          </div>
        </div>

        <div
          style={{
            maxWidth: "1200px",
            margin: "18px auto 0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            fontSize: "11.5px",
            color: "#64748b",
          }}
        >                                                                         
          <span>© 2026 Aegis Cloud Ops • Salvador / Lauro de Freitas — BA • Todos os direitos reservados.</span>
          <span>
            Ao criar sua conta ou contratar um plano, você concorda com os{" "}
            <strong style={{ color: "#94a3b8" }}>Termos de Uso SaaS B2B</strong> e a{" "}
            <strong style={{ color: "#94a3b8" }}>Política de Privacidade & Isolamento LGPD</strong>.
          </span>
               </div>
      </footer>
    </div> // Esta div fecha a tag principal que abriu no início do return
  );       // <-- AQUI ESTAVA FALTANDO O ')' DO return (
}          // <-- E AQUI A CHAVE '}' QUE FECHA A FUNÇÃO DO COMPONENTE