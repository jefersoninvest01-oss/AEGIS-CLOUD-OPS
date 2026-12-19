import { useState, useEffect } from "react"
import LandingPage from "./LandingPage"
import AegisMasterAgent from "./AegisMasterAgent"
import { supabase, supabaseConfigurado } from "./supabaseClient"
import AuthScreen from "./AuthScreen"
import { useEndpointMonitor } from "./useEndpointMonitor"
import FinOpsPanel from "./FinOpsPanel"
import { iniciarCheckoutAutomatico } from "./checkout"
import AIOpsCopilotPanel from "./AIOpsCopilotPanel"

export default function App() {
  const [usuario, setUsuario] = useState(null)
  const [verificandoSessao, setVerificandoSessao] = useState(supabaseConfigurado)
  const [mostrarLogin, setMostrarLogin] = useState(false)
  const [assinatura, setAssinatura] = useState(null)
  const [checkoutCarregando, setCheckoutCarregando] = useState(null)
  const [erroCheckout, setErroCheckout] = useState("")

  async function assinarPlano(nomePlano) {
    setErroCheckout("")
    setCheckoutCarregando(nomePlano)
    try {
      const resultado = await iniciarCheckoutAutomatico(nomePlano)
      if (resultado === "redirected") return
      setErroCheckout("Nao foi possivel abrir o checkout automatico agora. Tente novamente ou fale com a equipe para ativar manualmente apos o pagamento.")
    } catch {
      setErroCheckout("Nao foi possivel abrir o checkout automatico agora. Tente novamente ou fale com a equipe para ativar manualmente apos o pagamento.")
    } finally {
      setCheckoutCarregando(null)
    }
  }

  useEffect(() => {
    if (!usuario || !supabaseConfigurado) return
    const pendente = localStorage.getItem("aegis_plano_pendente")
    if (pendente) {
      localStorage.removeItem("aegis_plano_pendente")
      iniciarCheckoutAutomatico(pendente)
    }
    supabase.from("aegis_subscriptions").select("plan,status,current_period_end")
      .eq("user_id", usuario.id).maybeSingle()
      .then(({ data }) => setAssinatura(data || null))
  }, [usuario])

  useEffect(() => {
    if (!supabaseConfigurado) return
    supabase.auth.getSession().then(({ data }) => {
      if (data?.session?.user) {
        const u = data.session.user
        setUsuario({
          id: u.id,
          email: u.email,
          empresa: u.user_metadata?.empresa_nome || u.email,
        })
      }
      setVerificandoSessao(false)
    })
  }, [])

  const {
    monitores,
    incidentes,
    auditando,
    monitorError,
    autoScan,
    setAutoScan,
    totalMonitores,
    onlineCount,
    degradadosCount,
    offlineCount,
    latenciaMediaGlobal,
    slaMedioGlobal,
    auditarTodos,
    adicionarMonitor,
    removerMonitor,
    resolverIncidente,
  } = useEndpointMonitor(usuario)

  const [aba, setAba] = useState("war-room")
  const [nomeUrl, setNomeUrl] = useState("")
  const [urlAlvo, setUrlAlvo] = useState("")
  const [categoriaUrl, setCategoriaUrl] = useState("Site / Checkout")
  const [limiteMs, setLimiteMs] = useState(700)
  const [alertWebhookUrl, setAlertWebhookUrl] = useState("")
  const [alertEmailEnabled, setAlertEmailEnabled] = useState(true)
  const [whatsAlerta, setWhatsAlerta] = useState("")
  const [cadastrando, setCadastrando] = useState(false)
  const [erroAcaoMonitor, setErroAcaoMonitor] = useState("")

  if (verificandoSessao) {
    return (
      <div style={{ minHeight: "100vh", background: "#050811", color: "#38bdf8", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Inter, sans-serif", fontWeight: 700 }}>
        Conectando ao Aegis Cloud Core...
      </div>
    )
  }

  if (!usuario) {
    if (!mostrarLogin) {
      return (
        <>
          <LandingPage
            onAcessarSistema={() => setMostrarLogin(true)}
            onAbrirCheckout={() => setMostrarLogin(true)}
          />
          <AegisMasterAgent onAbrirLogin={() => setMostrarLogin(true)} />
        </>
      )
    }
    return <AuthScreen onAutenticado={(u) => setUsuario(u)} onVoltar={() => setMostrarLogin(false)} />
  }

  async function handleSair() {
    if (supabaseConfigurado) await supabase.auth.signOut()
    setUsuario(null)
    setMostrarLogin(false)
  }

  async function handleCadastrarEndpoint(e) {
    e.preventDefault()
    if (!nomeUrl.trim() || !urlAlvo.trim()) return
    if (alertWebhookUrl.trim() && !/^https:\/\//i.test(alertWebhookUrl.trim())) {
      setErroAcaoMonitor("A URL de alerta precisa começar com https://")
      return
    }
    setCadastrando(true)
    setErroAcaoMonitor("")
    try {
      await adicionarMonitor({
        nome: nomeUrl,
        url: urlAlvo,
        categoria: categoriaUrl,
        limiteMs: Number(limiteMs) || 700,
        slaAlvo: 99.9,
        alertWebhookUrl: alertWebhookUrl.trim(),
        alertEmailEnabled,
      })
      setNomeUrl("")
      setUrlAlvo("")
      setAlertWebhookUrl("")
    } catch (error) {
      setErroAcaoMonitor(`Não foi possível cadastrar o endpoint: ${error.message}`)
    } finally {
      setCadastrando(false)
    }
  }

  function dispararAlertaWhatsApp(incidente) {
    const digitos = whatsAlerta.replace(/\D/g, "")
    if (!digitos) {
      setErroAcaoMonitor("Informe o WhatsApp de plantão antes de notificar o incidente.")
      return
    }
    const numero = digitos.startsWith("55") ? digitos : `55${digitos}`
    const texto =
      `🚨 ALERTA CRÍTICO - AEGIS CLOUD OPS\n` +
      `Empresa: ${usuario.empresa}\n` +
      `Protocolo: ${incidente.id}\n` +
      `Serviço Afetado: ${incidente.nome}\n` +
      `Endpoint: ${incidente.url}\n` +
      `Diagnóstico: ${incidente.tipo}\n` +
      `Horário Detecção: ${incidente.hora}`
    window.open("https://wa.me/" + numero + "?text=" + encodeURIComponent(texto), "_blank", "noopener,noreferrer")
  }

  function exportarRelatorioSLA() {
    const cabecalho = "ID;Servico;Endpoint;Categoria;Status;HTTP_Status;Latencia_ms;HTTPS;Disponibilidade_Amostras_Pct;Ultima_Verificacao\n"
    const linhas = monitores
      .map((m) => {
        const disponibilidade = m.checksTotais > 0 ? ((m.checksSucesso / m.checksTotais) * 100).toFixed(2) : "N/A"
        return `${m.id};"${m.nome}";${m.url};"${m.categoria}";${m.status};${m.statusCode ?? "N/A"};${m.latenciaAtual};${m.sslValido ? "ATIVO" : "AUSENTE"};${disponibilidade};${m.ultimaVerificacao}`
      })
      .join("\n")

    const blob = new Blob(["\uFEFF" + cabecalho + linhas], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `Relatorio_SLA_Aegis_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(link.href)
  }

  const incidentesAbertos = incidentes.filter((i) => !i.resolvido)

  return (
    <div className="aegis-shell">
      <aside className="aegis-sidebar">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "24px", padding: "0 8px" }}>
            <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)", color: "#050811", fontWeight: 900, fontSize: "21px", display: "flex", alignItems: "center", justifyContent: "center" }}>
              A
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "16px" }}>AEGIS CLOUD OPS</div>
              <div style={{ fontSize: "10.5px", color: "#38bdf8", fontWeight: 700 }}>{usuario.empresa}</div>
            </div>
          </div>

          <nav className="aegis-nav">
            {[
              { id: "war-room", label: "Monitores & Verificações" },
              { id: "finops", label: "FinOps & Custos Cloud / IA" },
              { id: "aiops", label: "Copiloto AIOps & Propostas" },
              { id: "incidentes", label: `Incidentes & Alertas (${incidentesAbertos.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAba(item.id)}
                style={{
                  textAlign: "left",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  border: aba === item.id ? "1px solid #38bdf8" : "1px solid transparent",
                  background: aba === item.id ? "rgba(56, 189, 248, 0.14)" : "transparent",
                  color: aba === item.id ? "#ffffff" : "#94a3b8",
                  fontWeight: 600,
                  fontSize: "13.5px",
                  cursor: "pointer",
                }}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div style={{ padding: "12px", borderRadius: "12px", background: "#0f172a", border: "1px solid #1e293b", fontSize: "11.5px" }}>
            <div style={{ color: "#34d399", fontWeight: 700, marginBottom: "3px" }}>
              ● {supabaseConfigurado ? "POSTGRESQL CLOUD ATIVO" : "MODO LOCAL"}
            </div>
            <div style={{ color: "#94a3b8", wordBreak: "break-all" }}>{usuario.email}</div>
            <div style={{ color: "#7dd3fc", marginTop: "4px" }}>
              {assinatura ? `Plano ${assinatura.plan} ativo até ${new Date(assinatura.current_period_end).toLocaleDateString("pt-BR")}` : "Plano: Trial / sem assinatura ativa"}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "10px" }}>
              {[
                { nome: "Starter Guard", rotulo: "Starter Guard — R$ 147/mês" },
                { nome: "Growth SRE & FinOps", rotulo: "Growth SRE & FinOps — R$ 497/mês" },
                { nome: "Enterprise", rotulo: "Enterprise — R$ 1.290/mês" },
              ].map((plano) => (
                <button
                  key={plano.nome}
                  type="button"
                  disabled={checkoutCarregando !== null}
                  onClick={() => assinarPlano(plano.nome)}
                  style={{ padding: "8px", borderRadius: "8px", border: "1px solid #38bdf8", background: "rgba(56, 189, 248, 0.12)", color: "#7dd3fc", fontWeight: 700, fontSize: "11.5px", cursor: checkoutCarregando ? "wait" : "pointer", opacity: checkoutCarregando && checkoutCarregando !== plano.nome ? 0.55 : 1 }}
                >
                  {checkoutCarregando === plano.nome ? "Abrindo checkout..." : `Assinar ${plano.rotulo}`}
                </button>
              ))}
              {erroCheckout && (
                <div role="alert" style={{ color: "#fecdd3", fontSize: "11px", lineHeight: 1.4 }}>{erroCheckout}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSair}
            style={{ padding: "9px", borderRadius: "8px", border: "1px solid #334155", background: "transparent", color: "#fda4af", fontWeight: 700, fontSize: "12px", cursor: "pointer" }}
          >
            Encerrar Sessão
          </button>
        </div>
      </aside>

      <main className="aegis-main">
        <header className="aegis-console-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "24px", paddingBottom: "16px", borderBottom: "1px solid #1e293b" }}>
          <div>
            <h1 style={{ margin: 0, fontSize: "21px", fontWeight: 700 }}>Command Center — {usuario.empresa}</h1>
            <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "#94a3b8" }}>
              Acompanhamento de endpoints e visibilidade operacional
            </p>
          </div>

          <div className="aegis-header-actions" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setAutoScan(!autoScan)}
              style={{ padding: "9px 14px", borderRadius: "8px", border: "1px solid #334155", background: "#0f172a", color: autoScan ? "#34d399" : "#94a3b8", fontWeight: 700, fontSize: "12px", cursor: "pointer" }}
            >
              {autoScan ? "Atualização do painel: ON (30s)" : "Atualização do painel: OFF"}
            </button>
            <button
              type="button"
              onClick={exportarRelatorioSLA}
              style={{ padding: "9px 14px", borderRadius: "8px", border: "1px solid #38bdf8", background: "rgba(56, 189, 248, 0.12)", color: "#7dd3fc", fontWeight: 700, fontSize: "12px", cursor: "pointer" }}
            >
              Exportar verificações (.CSV)
            </button>
            <button
              type="button"
              onClick={auditarTodos}
              disabled={auditando}
              style={{ padding: "9px 16px", borderRadius: "8px", border: "none", background: "#38bdf8", color: "#050811", fontWeight: 800, fontSize: "12.5px", cursor: "pointer" }}
            >
              {auditando ? "Atualizando resultados..." : "Atualizar resultados"}
            </button>
          </div>
        </header>

        {erroAcaoMonitor && (
          <div role="alert" style={{ padding: "12px 14px", marginBottom: "18px", borderRadius: "10px", background: "rgba(244, 63, 94, 0.12)", border: "1px solid #f43f5e", color: "#fecdd3", fontSize: "13px" }}>
            {erroAcaoMonitor}
          </div>
        )}

        {!supabaseConfigurado && (
          <div role="note" style={{ padding: "12px 14px", marginBottom: "18px", borderRadius: "10px", background: "rgba(250, 204, 21, 0.08)", border: "1px solid rgba(250, 204, 21, 0.4)", color: "#fde68a", fontSize: "13px" }}>
            Modo local: as verificações ocorrem no navegador e não continuam quando o console é fechado.
          </div>
        )}
        {supabaseConfigurado && usuario.id !== "demo-local" && (
          <div role="note" style={{ padding: "12px 14px", marginBottom: "18px", borderRadius: "10px", background: "rgba(56, 189, 248, 0.08)", border: "1px solid rgba(56, 189, 248, 0.35)", color: "#bae6fd", fontSize: "13px" }}>
            O painel atualiza os logs periodicamente. As verificações em segundo plano dependem da Edge Function e do agendamento do Supabase estarem ativos.
          </div>
        )}

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px", marginBottom: "24px" }}>
          <div style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
            <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700 }}>DISPONIBILIDADE DAS AMOSTRAS</div>
            <div style={{ fontSize: "22px", fontWeight: 800, color: "#34d399" }}>
              {monitores.some((monitor) => monitor.checksTotais > 0) ? `${Number(slaMedioGlobal).toFixed(2)}%` : "—"}
            </div>
          </div>
          <div style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
            <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700 }}>LATÊNCIA MÉDIA DAS AMOSTRAS</div>
            <div style={{ fontSize: "22px", fontWeight: 800, color: "#38bdf8" }}>
              {monitores.some((monitor) => monitor.checksTotais > 0) ? `${latenciaMediaGlobal.toFixed(0)} ms` : "—"}
            </div>
          </div>
          <div style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
            <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700 }}>SAÚDE DOS ENDPOINTS</div>
            <div style={{ fontSize: "16px", fontWeight: 800, marginTop: "8px" }}>
              <span style={{ color: "#34d399" }}>{onlineCount} ON</span> •{" "}
              <span style={{ color: "#facc15" }}>{degradadosCount} LENTO</span> •{" "}
              <span style={{ color: "#f43f5e" }}>{offlineCount} OFF</span>
            </div>
          </div>
          <div style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
            <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700 }}>ATIVOS MONITORADOS</div>
            <div style={{ fontSize: "22px", fontWeight: 800, color: "#f8fafc" }}>{totalMonitores} URLs</div>
          </div>
        </section>

        {aba === "war-room" && (
          <div>
            {monitorError && (
              <div role="alert" style={{ padding: "12px 16px", borderRadius: "10px", background: "rgba(244, 63, 94, 0.14)", border: "1px solid rgba(244, 63, 94, 0.4)", color: "#fda4af", fontSize: "12.5px", marginBottom: "16px" }}>
                ⚠ {monitorError}
              </div>
            )}
            <form
              onSubmit={handleCadastrarEndpoint}
              style={{ padding: "18px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b", marginBottom: "22px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px", alignItems: "end" }}
            >
              <div>
                <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", marginBottom: "5px" }}>Nome do Serviço / Cliente</label>
                <input type="text" placeholder="Ex: Loja Cliente Salvador" value={nomeUrl} onChange={(e) => setNomeUrl(e.target.value)} required style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", marginBottom: "5px" }}>URL pública (HTTP / HTTPS)</label>
                <input type="text" placeholder="https://sitecliente.com.br" value={urlAlvo} onChange={(e) => setUrlAlvo(e.target.value)} required style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", marginBottom: "5px" }}>Categoria</label>
                <select value={categoriaUrl} onChange={(e) => setCategoriaUrl(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }}>
                  <option>Site / Checkout</option>
                  <option>API REST / Microsserviço</option>
                  <option>Webhook Pagamento / Pix</option>
                  <option>Painel Administrativo</option>
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", marginBottom: "5px" }}>Alerta Latência Máx (ms)</label>
                <input type="number" min="100" max="5000" value={limiteMs} onChange={(e) => setLimiteMs(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", marginBottom: "5px" }}>URL de alerta (webhook, opcional)</label>
                <input type="url" placeholder="https://sua-automacao.com/alerta" value={alertWebhookUrl} onChange={(e) => setAlertWebhookUrl(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
                <div style={{ fontSize: "11px", color: "#64748b", marginTop: "5px", lineHeight: 1.4 }}>Recebe aviso automático quando cair ou voltar. Pode integrar WhatsApp, Slack ou outra automação.</div>
              </div>
              <label style={{ display: "flex", gap: "8px", alignItems: "center", color: "#cbd5e1", fontSize: "12.5px" }}><input type="checkbox" checked={alertEmailEnabled} onChange={(e) => setAlertEmailEnabled(e.target.checked)} /> Avisar por e-mail quando cair ou voltar</label>
              <button type="submit" disabled={cadastrando} style={{ padding: "11px 16px", borderRadius: "8px", border: "none", background: "#10b981", color: "#050811", fontWeight: 800, cursor: "pointer" }}>
                {cadastrando ? "Salvando na Nuvem..." : "+ Monitorar Endpoint"}
              </button>
            </form>

            <div className="aegis-monitor-grid">
              {monitores.map((m) => {
                const isOnline = m.status === "ONLINE"
                const isDegraded = m.status === "DEGRADED"
                const isPending = m.status === "PENDING"
                const corStatus = isOnline ? "#34d399" : isDegraded ? "#facc15" : isPending ? "#94a3b8" : "#f43f5e"
                const slaReal = m.checksTotais > 0 ? `${((m.checksSucesso / m.checksTotais) * 100).toFixed(2)}%` : "—"

                return (
                  <div key={m.id} style={{ padding: "20px", borderRadius: "16px", background: "#0f172a", border: isOnline ? "1px solid #1e293b" : `1px solid ${corStatus}` }}>
                    <div className="aegis-monitor-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px", marginBottom: "10px" }}>
                      <div className="aegis-monitor-title">
                        <strong style={{ fontSize: "15.5px", display: "block" }}>{m.nome}</strong>
                        <a href={m.url} target="_blank" rel="noreferrer" style={{ fontSize: "12px", color: "#38bdf8", textDecoration: "none", wordBreak: "break-all" }}>
                          {m.url}
                        </a>
                        {m.statusCode > 0 && (
                          <span style={{ display: "inline-block", marginTop: "4px", fontSize: "11px", color: m.status === "ONLINE" ? "#34d399" : "#facc15", fontFamily: "JetBrains Mono, monospace" }}>
                            HTTP {m.statusCode} {m.errorDetail ? `• ${m.errorDetail}` : "• Resposta Validada"}
                          </span>
                        )}
                      </div>
                      <span style={{ padding: "4px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: 800, background: "rgba(255,255,255,0.08)", color: corStatus }}>
                        ● {isPending ? "AGUARDANDO" : m.status}
                      </span>
                    </div>

                    <div className="aegis-monitor-metrics" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px", margin: "14px 0", fontSize: "12px" }}>
                      <div style={{ padding: "10px", borderRadius: "8px", background: "#050811" }}>
                        <span style={{ color: "#94a3b8", display: "block", fontSize: "10.5px" }}>Latência da verificação</span>
                        <strong style={{ color: corStatus, fontSize: "14px" }}>{m.checksTotais > 0 ? `${m.latenciaAtual} ms` : "—"}</strong>
                      </div>
                      <div style={{ padding: "10px", borderRadius: "8px", background: "#050811" }}>
                        <span style={{ color: "#94a3b8", display: "block", fontSize: "10.5px" }}>Checks recentes</span>
                        <strong style={{ fontSize: "14px" }}>{slaReal}</strong>
                      </div>
                      <div style={{ padding: "10px", borderRadius: "8px", background: "#050811" }}>
                        <span style={{ color: "#94a3b8", display: "block", fontSize: "10.5px" }}>HTTPS</span>
                        <strong style={{ color: m.sslValido ? "#34d399" : "#f43f5e", fontSize: "12.5px" }}>
                          {m.sslValido ? "Ativo" : "Ausente"}
                        </strong>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "flex-end", gap: "4px", height: "34px", padding: "6px", background: "#050811", borderRadius: "8px", marginBottom: "12px" }}>
                      {(m.historico || []).map((val, i) => {
                        const altura = val === 0 ? 100 : Math.min(100, Math.max(18, Math.round((val / m.limiteMs) * 75)))
                        const corBarra = val === 0 ? "#f43f5e" : val > m.limiteMs ? "#facc15" : "#38bdf8"
                        return <div key={i} title={`${val} ms`} style={{ flex: 1, height: `${altura}%`, background: corBarra, borderRadius: "3px" }} />
                      })}
                    </div>

                    <div className="aegis-monitor-footer" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11.5px", color: "#94a3b8" }}>
                      <span>Última verificação: {m.ultimaVerificacao}{m.statusCode ? ` • HTTP ${m.statusCode}` : ""}</span>
                      <button type="button" onClick={() => removerMonitor(m.id).catch((error) => setErroAcaoMonitor(`Não foi possível remover o endpoint: ${error.message}`))} style={{ background: "transparent", border: "none", color: "#fda4af", cursor: "pointer", fontSize: "11.5px" }}>
                        Remover
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {aba === "finops" && <FinOpsPanel />}

        {aba === "aiops" && (
          <AIOpsCopilotPanel
            monitores={monitores}
            slaMedioGlobal={slaMedioGlobal}
            latenciaMediaGlobal={latenciaMediaGlobal}
          />
        )}

        {aba === "incidentes" && (
          <div style={{ padding: "20px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
            <div className="aegis-incident-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
              <h3 style={{ margin: 0 }}>Central de Incidentes & Escalonamento WhatsApp</h3>
              <div className="aegis-incident-contact" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "12px", color: "#94a3b8" }}>WhatsApp Plantão SRE:</span>
                <input type="text" placeholder="DDD + número" value={whatsAlerta} onChange={(e) => setWhatsAlerta(e.target.value)} style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #334155", background: "#050811", color: "#fff", width: "140px", fontSize: "12.5px" }} />
              </div>
            </div>

            {incidentes.length === 0 ? (
              <div style={{ padding: "18px", borderRadius: "10px", background: "#050811", color: "#34d399", fontSize: "13.5px" }}>
                Nenhum incidente foi registrado no painel até o momento.
              </div>
            ) : (
              incidentes.map((inc) => (
                <div key={inc.id} style={{ padding: "14px", borderRadius: "10px", background: "#050811", border: "1px solid #334155", marginBottom: "10px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <strong style={{ color: inc.resolvido ? "#34d399" : "#fda4af" }}>
                      [{inc.id}] {inc.nome} — {inc.tipo}
                    </strong>
                    <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "3px" }}>
                      URL: {inc.url} • Detectado às {inc.hora}
                    </div>
                  </div>
                  <div className="aegis-incident-actions" style={{ display: "flex", gap: "8px" }}>
                    <button type="button" onClick={() => dispararAlertaWhatsApp(inc)} style={{ padding: "8px 12px", borderRadius: "6px", border: "none", background: "#10b981", color: "#050811", fontWeight: 700, fontSize: "12px", cursor: "pointer" }}>
                      Notificar no WhatsApp
                    </button>
                    {!inc.resolvido && (
                      <button type="button" onClick={() => resolverIncidente(inc.id)} style={{ padding: "8px 12px", borderRadius: "6px", border: "1px solid #38bdf8", background: "transparent", color: "#38bdf8", fontWeight: 700, fontSize: "12px", cursor: "pointer" }}>
                        Marcar Resolvido
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  )
}
