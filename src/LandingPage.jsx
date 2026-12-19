import { useEffect, useState } from "react";
import { validarUrlPublica, verificarRateLimit } from "./security";
import { iniciarCheckoutAutomatico } from "./checkout";

const LINKS_PAGAMENTO = {
  "Starter Guard": {
    pix: "https://mpago.la/2z8mzug",
    cartao: "https://mpago.la/2cAE37q",
  },
  "Growth SRE & FinOps": {
    pix: "https://mpago.la/299UpNS",
    cartao: "https://mpago.la/2bcjLDc",
  },
  Enterprise: {
    pix: "https://mpago.la/2A1nXYC",
    cartao: "https://mpago.la/26ssA9j",
  },
};

export default function LandingPage({ onAcessarSistema, onAbrirCheckout }) {
  const [urlTeste, setUrlTeste] = useState("");
  const [testando, setTestando] = useState(false);
  const [resultadoTeste, setResultadoTeste] = useState(null);

  const [gastoMensalNuvem, setGastoMensalNuvem] = useState(25000);
  const [percentualSimulacao, setPercentualSimulacao] = useState(15);

  const [planoSelecionado, setPlanoSelecionado] = useState(
    "Growth SRE & FinOps",
  );
  const [nomeLead, setNomeLead] = useState("");
  const [emailLead, setEmailLead] = useState("");
  const [empresaLead, setEmpresaLead] = useState("");
  const [telefoneLead, setTelefoneLead] = useState("");
  const [leadEnviado, setLeadEnviado] = useState(false);
  const [checkoutAberto, setCheckoutAberto] = useState(false);

  const [faqAberto, setFaqAberto] = useState(0);

  // Simulação livre escolhida pelo usuário, sem promessa garantida
  const economiaMensalEstimada = Math.round(
    gastoMensalNuvem * (percentualSimulacao / 100),
  );
  const economiaAnualEstimada = economiaMensalEstimada * 12;

  async function executarTesteAoVivo(e) {
    e.preventDefault();
    const alvo = urlTeste.trim();
    if (!alvo) return;

    let urlFormatada;
    try {
      urlFormatada = validarUrlPublica(alvo);
    } catch (erroUrl) {
      setResultadoTeste({ status: "OFFLINE", url: alvo, latenciaMs: 0, ssl: "URL inválida", mensagem: erroUrl.message });
      return;
    }
    const limiteTeste = verificarRateLimit("diagnostico", 10, 5 * 60 * 1000);
    if (!limiteTeste.ok) {
      setResultadoTeste({ status: "OFFLINE", url: urlFormatada, latenciaMs: 0, ssl: "Aguarde", mensagem: `Muitos testes seguidos. Aguarde ${limiteTeste.esperaSeg}s.` });
      return;
    }

    setTestando(true);
    setResultadoTeste(null);
    const inicio = performance.now();

    try {
      await fetch(urlFormatada, { mode: "no-cors", cache: "no-store" });
      const latencia = Math.max(18, Math.round(performance.now() - inicio));
      setResultadoTeste({
        status: "ONLINE",
        url: urlFormatada,
        latenciaMs: latencia,
        ssl: urlFormatada.startsWith("https://") ? "HTTPS Ativo" : "Sem HTTPS",
        mensagem:
          "Conectividade respondendo normalmente a partir do seu navegador.",
      });
    } catch {
      const latencia = Math.round(performance.now() - inicio);
      setResultadoTeste({
        status: "OFFLINE",
        url: urlFormatada,
        latenciaMs: latencia,
        ssl: "Falha de conexão",
        mensagem:
          "Endpoint inacessível, bloqueado por CORS/Firewall ou fora do ar.",
      });
    } finally {
      setTestando(false);
    }
  }

  function handleSolicitarProposta(e) {
    e.preventDefault();
    if (!nomeLead.trim() || !emailLead.trim()) return;
    setLeadEnviado(true);
  }

  async function selecionarPlano(nomePlano) {
    setPlanoSelecionado(nomePlano);
    const resultado = await iniciarCheckoutAutomatico(nomePlano);
    if (resultado === "redirected") return;
    if (resultado === "login") { onAbrirCheckout(); return; }
    // Reserva manual enquanto o Mercado Pago nao estiver ligado:
    setCheckoutAberto(true);
  }

  useEffect(() => {
    if (!checkoutAberto) return undefined;
    function fecharComEscape(evento) {
      if (evento.key === "Escape") setCheckoutAberto(false);
    }
    document.addEventListener("keydown", fecharComEscape);
    return () => document.removeEventListener("keydown", fecharComEscape);
  }, [checkoutAberto]);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#050811",
        color: "#e2e8f0",
        fontFamily: "Inter, system-ui, -apple-system, sans-serif",
      }}
    >
      {/* NAVBAR SUPERIOR */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: "rgba(5, 8, 17, 0.92)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid rgba(56, 189, 248, 0.15)",
        }}
      >
        <div
          style={{
            maxWidth: "1200px",
            margin: "0 auto",
            padding: "14px 20px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "10px",
                background: "linear-gradient(135deg, #38bdf8, #0284c7)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 900,
                color: "#050811",
                fontSize: "18px",
              }}
            >
              A
            </div>
            <div>
              <span
                style={{
                  fontWeight: 800,
                  fontSize: "17px",
                  letterSpacing: "0.4px",
                  color: "#fff",
                }}
              >
                AEGIS CLOUD OPS
              </span>
              <div
                style={{ fontSize: "11px", color: "#38bdf8", fontWeight: 600 }}
              >
                Monitoramento Cloud & Auditoria FinOps
              </div>
            </div>
          </div>

          <nav
            style={{
              display: "flex",
              gap: "20px",
              alignItems: "center",
              flexWrap: "wrap",
              fontSize: "13.5px",
            }}
          >
            <a href="#recursos" style={{ color: "#cbd5e1", textDecoration: "none" }}>Recursos</a>
            <a href="#como-funciona" style={{ color: "#cbd5e1", textDecoration: "none" }}>Como funciona</a>
            <a href="#calculadora-roi" style={{ color: "#cbd5e1", textDecoration: "none" }}>Estimativa</a>
            <a href="#seguranca" style={{ color: "#cbd5e1", textDecoration: "none" }}>Segurança</a>
            <a href="#planos" style={{ color: "#cbd5e1", textDecoration: "none" }}>Planos</a>
          </nav>

          <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
            <button
              type="button"
              onClick={onAcessarSistema}
              style={{
                padding: "9px 16px",
                borderRadius: "8px",
                border: "1px solid rgba(56, 189, 248, 0.45)",
                background: "rgba(56, 189, 248, 0.1)",
                color: "#38bdf8",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              Acessar console
            </button>
            <a
              href="#planos"
              style={{
                padding: "9px 18px",
                borderRadius: "8px",
                background: "linear-gradient(135deg, #38bdf8, #0284c7)",
                color: "#050811",
                fontWeight: 800,
                fontSize: "13px",
                textDecoration: "none",
              }}
            >
              Testar 7 dias grátis
            </a>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section
        style={{
          padding: "64px 20px 56px",
          background:
            "radial-gradient(circle at 50% 0%, rgba(14, 165, 233, 0.16) 0%, rgba(5, 8, 17, 1) 70%)",
          borderBottom: "1px solid #1e293b",
        }}
      >
        <div style={{ maxWidth: "1100px", margin: "0 auto", textAlign: "center" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 14px",
              borderRadius: "999px",
              background: "rgba(16, 185, 129, 0.12)",
              border: "1px solid rgba(16, 185, 129, 0.35)",
              color: "#34d399",
              fontSize: "12px",
              fontWeight: 700,
              marginBottom: "20px",
            }}
          >
            <span>●</span> Auditoria real de faturas AWS, Google Cloud & Azure em CSV
          </div>
          <h1
            style={{
              fontSize: "clamp(28px, 4.4vw, 48px)",
              fontWeight: 900,
              lineHeight: 1.15,
              margin: "0 auto 18px",
              maxWidth: "1060px",
              color: "#f8fafc",
              letterSpacing: "-0.5px",
            }}
          >
            Monitoramento 24/7 de sites e APIs,
            <br />
            <span style={{ color: "#38bdf8" }}>
              com auditoria da sua fatura de nuvem em reais
            </span>
          </h1>

          <p
            style={{
              fontSize: "clamp(15px, 1.9vw, 18px)",
              color: "#cbd5e1",
              maxWidth: "800px",
              margin: "0 auto 30px",
              lineHeight: 1.65,
            }}
          >
            Cadastre seus endpoints, receba alerta quando algo cair e audite sua
            fatura da AWS, Google Cloud ou Azure no mesmo painel. Envie o CSV
            exportado e veja, em minutos, quanto gastou por serviço e onde pode
            economizar — sem compartilhar senha, chave ou acesso à sua conta
            para começar.
          </p>

          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "14px",
              flexWrap: "wrap",
              marginBottom: "44px",
            }}
          >
            <button
              type="button"
              onClick={onAcessarSistema}
              style={{
                padding: "14px 28px",
                borderRadius: "10px",
                border: "none",
                background: "linear-gradient(135deg, #38bdf8, #0284c7)",
                color: "#050811",
                fontWeight: 800,
                fontSize: "15px",
                cursor: "pointer",
                boxShadow: "0 0 28px rgba(56, 189, 248, 0.35)",
              }}
            >
              Auditar minha fatura em CSV →
            </button>

            <a
              href="#planos"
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
              Testar 7 dias grátis, sem cartão
            </a>
          </div>

          {/* TESTE DE CONECTIVIDADE AO VIVO */}
          <div
            style={{
              maxWidth: "780px",
              margin: "0 auto",
              padding: "20px",
              borderRadius: "16px",
              background: "#0b1120",
              border: "1px solid rgba(56, 189, 248, 0.28)",
              boxShadow: "0 20px 50px rgba(0,0,0,0.6)",
              textAlign: "left",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "10px",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <span style={{ fontSize: "12px", fontWeight: 700, color: "#38bdf8" }}>
                ⚡ TESTE RÁPIDO DE CONECTIVIDADE (DIRETO DO SEU NAVEGADOR)
              </span>
              <span style={{ fontSize: "11px", color: "#94a3b8" }}>
                Valida alcance HTTP/HTTPS e resposta imediata
              </span>
            </div>

            <form onSubmit={executarTesteAoVivo} style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <input
                type="text"
                value={urlTeste}
                onChange={(e) => setUrlTeste(e.target.value)}
                placeholder="Digite a URL do seu site ou API (ex: https://suaempresa.com.br)"
                style={{
                  flex: "1 1 280px",
                  padding: "12px 14px",
                  borderRadius: "8px",
                  border: "1px solid #334155",
                  background: "#050811",
                  color: "#fff",
                  fontSize: "14px",
                }}
              />
              <button
                type="submit"
                disabled={testando}
                style={{
                  padding: "12px 22px",
                  borderRadius: "8px",
                  border: "none",
                  background: "#10b981",
                  color: "#050811",
                  fontWeight: 800,
                  fontSize: "13.5px",
                  cursor: "pointer",
                }}
              >
                {testando ? "Testando..." : "Testar conectividade do meu site"}
              </button>
            </form>

            {resultadoTeste && (
              <div
                style={{
                  marginTop: "14px",
                  padding: "12px 14px",
                  borderRadius: "8px",
                  background:
                    resultadoTeste.status === "ONLINE"
                      ? "rgba(16, 185, 129, 0.1)"
                      : "rgba(244, 63, 94, 0.12)",
                  border:
                    resultadoTeste.status === "ONLINE"
                      ? "1px solid rgba(16, 185, 129, 0.35)"
                      : "1px solid rgba(244, 63, 94, 0.4)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "10px",
                  fontSize: "13px",
                }}
              >
                <div>
                  <strong style={{ color: resultadoTeste.status === "ONLINE" ? "#34d399" : "#fb7185" }}>
                    ● {resultadoTeste.status}
                  </strong>{" "}
                  — <span style={{ color: "#e2e8f0" }}>{resultadoTeste.url}</span>
                  <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "2px" }}>
                    {resultadoTeste.mensagem}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "14px", fontWeight: 700 }}>
                  <span style={{ color: "#38bdf8" }}>Tempo: {resultadoTeste.latenciaMs} ms</span>
                  <span style={{ color: "#a7f3d0" }}>{resultadoTeste.ssl}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* RECURSOS PRINCIPAIS (3 CARDS) */}
      <section id="recursos" style={{ padding: "64px 20px", maxWidth: "1200px", margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: "40px" }}>
          <span style={{ color: "#38bdf8", fontSize: "12px", fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase" }}>
            CONFIABILIDADE E CONTROLE DE CUSTOS
          </span>
          <h2 style={{ fontSize: "clamp(22px, 3.2vw, 34px)", fontWeight: 800, color: "#fff", marginTop: "8px" }}>
            Tudo o que você precisa para vigiar disponibilidade e cortar desperdícios
          </h2>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "20px" }}>
          {/* CARD 1 — MONITORAMENTO */}
          <div style={{ padding: "24px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
            <div style={{ fontSize: "26px", marginBottom: "10px" }}>📡</div>
            <h3 style={{ margin: "0 0 10px", fontSize: "18px", fontWeight: 800, color: "#f8fafc" }}>
              Monitoramento de sites, APIs e SSL
            </h3>
            <p style={{ margin: 0, fontSize: "14px", color: "#cbd5e1", lineHeight: 1.65 }}>
              Checagens automáticas a cada 5 minutos em segundo plano de
              disponibilidade, latência e SSL/HTTPS, com histórico e aviso por
              e-mail ou via webhook, que você pode integrar ao seu WhatsApp,
              Slack ou outra automação, quando um endpoint cair.
            </p>
          </div>

          {/* CARD 2 — FINOPS */}
          <div style={{ padding: "24px", borderRadius: "14px", background: "#0f172a", border: "1px solid rgba(56, 189, 248, 0.35)" }}>
            <div style={{ fontSize: "26px", marginBottom: "10px" }}>📊</div>
            <h3 style={{ margin: "0 0 10px", fontSize: "18px", fontWeight: 800, color: "#38bdf8" }}>
              FinOps com fatura real
            </h3>
            <p style={{ margin: 0, fontSize: "14px", color: "#cbd5e1", lineHeight: 1.65 }}>
              Faça upload da fatura em CSV exportada da AWS (Cost Explorer),
              Google Cloud (Billing) ou Microsoft Azure. O Aegis identifica cada
              serviço e valor gasto, converte para reais com a cotação ao vivo e
              aponta oportunidades de economia em Savings Plans, Right-Sizing e
              Intelligent-Tiering, com a base do cálculo na tela.
            </p>
          </div>

          {/* CARD 3 — ORÇAMENTO E ECONOMIA */}
          <div style={{ padding: "24px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
            <div style={{ fontSize: "26px", marginBottom: "10px" }}>🎯</div>
            <h3 style={{ margin: "0 0 10px", fontSize: "18px", fontWeight: 800, color: "#f8fafc" }}>
              Orçamento e aprovação de economia
            </h3>
            <p style={{ margin: 0, fontSize: "14px", color: "#cbd5e1", lineHeight: 1.65 }}>
              Defina seu orçamento mensal, acompanhe o consumo e aprove só as
              recomendações que fizerem sentido para a sua empresa, com projeção
              anual de retorno. Nada muda na sua nuvem sem a sua aprovação.
            </p>
          </div>
        </div>
      </section>

      {/* COMO FUNCIONA (4 PASSOS TRANSPARENTES) */}
      <section id="como-funciona" style={{ padding: "64px 20px", background: "#080d1a", borderTop: "1px solid #1e293b", borderBottom: "1px solid #1e293b" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "40px" }}>
            <span style={{ color: "#10b981", fontSize: "12px", fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase" }}>
              PASSO A PASSO SEM ATRITO
            </span>
            <h2 style={{ fontSize: "clamp(22px, 3.2vw, 34px)", fontWeight: 800, color: "#fff", marginTop: "8px" }}>
              Como funciona na prática
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "18px" }}>
            {[
              {
                num: "1",
                titulo: "Envie sua fatura em CSV",
                texto: "Exporte da AWS, Google Cloud ou Azure e faça o upload. Não pedimos senha nem chave da sua nuvem para começar.",
              },
              {
                num: "2",
                titulo: "Veja o diagnóstico em reais",
                texto: "Gasto por serviço, conversão com cotação ao vivo, orçamento mensal e recomendações de economia com projeção anual.",
              },
              {
                num: "3",
                titulo: "Aprove o que fizer sentido",
                texto: "Você decide quais recomendações aplicar. Economia é estimada a partir da sua fatura, não garantida.",
              },
              {
                num: "4",
                titulo: "Ative a sincronização somente leitura quando quiser",
                texto: "Cadastre o identificador somente leitura da sua nuvem — AWS IAM Role ARN, GCP Billing ID ou Azure Subscription ID — e deixe a conexão somente leitura pronta para ativação no painel.",
              },
            ].map((step) => (
              <div key={step.num} style={{ padding: "22px", borderRadius: "14px", background: "#0f172a", border: "1px solid #1e293b" }}>
                <div style={{ width: "32px", height: "32px", borderRadius: "8px", background: "rgba(56, 189, 248, 0.16)", border: "1px solid rgba(56, 189, 248, 0.4)", color: "#38bdf8", fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "12px" }}>
                  {step.num}
                </div>
                <h3 style={{ margin: "0 0 8px", fontSize: "16px", fontWeight: 800, color: "#f8fafc" }}>{step.titulo}</h3>
                <p style={{ margin: 0, fontSize: "13.5px", color: "#cbd5e1", lineHeight: 1.6 }}>{step.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SIMULADOR DE ESTIMATIVA DE ECONOMIA */}
      <section id="calculadora-roi" style={{ padding: "64px 20px", borderBottom: "1px solid #1e293b" }}>
        <div style={{ maxWidth: "960px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "34px" }}>
            <span style={{ color: "#38bdf8", fontSize: "12px", fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase" }}>
              SIMULAÇÃO LIVRE
            </span>
            <h2 style={{ fontSize: "clamp(22px, 3.2vw, 32px)", fontWeight: 800, color: "#fff", marginTop: "8px" }}>
              Estimativa de economia
            </h2>
            <p style={{ color: "#cbd5e1", fontSize: "14.5px", maxWidth: "700px", margin: "10px auto 0", lineHeight: 1.6 }}>
              Use seu gasto mensal e escolha um percentual hipotético para
              simular cenários. Para o número real da sua empresa, envie a
              fatura em CSV e receba a auditoria por serviço.
            </p>
          </div>

          <div style={{ padding: "28px", borderRadius: "16px", background: "#0f172a", border: "1px solid rgba(56, 189, 248, 0.28)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "28px", alignItems: "center" }}>
            <div>
              <label htmlFor="slider-gasto" style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#cbd5e1", marginBottom: "8px" }}>
                Gasto mensal atual com Cloud (AWS / GCP / Azure):
              </label>
              <div style={{ fontSize: "28px", fontWeight: 900, color: "#38bdf8", marginBottom: "10px" }}>
                R$ {gastoMensalNuvem.toLocaleString("pt-BR")}/mês
              </div>
              <input id="slider-gasto" type="range" min="3000" max="250000" step="1000" value={gastoMensalNuvem} onChange={(e) => setGastoMensalNuvem(Number(e.target.value))} style={{ width: "100%", accentColor: "#38bdf8", cursor: "pointer", marginBottom: "16px" }} />

              <label htmlFor="slider-pct" style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#cbd5e1", marginBottom: "6px" }}>
                Hipótese de redução escolhida por você:{" "}
                <strong style={{ color: "#10b981" }}>{percentualSimulacao}%</strong>
              </label>
              <input id="slider-pct" type="range" min="5" max="35" step="1" value={percentualSimulacao} onChange={(e) => setPercentualSimulacao(Number(e.target.value))} style={{ width: "100%", accentColor: "#10b981", cursor: "pointer" }} />

              <div style={{ marginTop: "12px", fontSize: "11.5px", color: "#94a3b8" }}>
                * Simulação matemática livre baseada no percentual que você
                selecionar acima. Não representa resultado garantido.
              </div>
            </div>

            <div style={{ padding: "20px", borderRadius: "12px", background: "#050811", border: "1px solid #1e293b" }}>
              <div style={{ marginBottom: "14px" }}>
                <div style={{ fontSize: "12px", color: "#94a3b8" }}>Corte mensal na hipótese de {percentualSimulacao}%</div>
                <div style={{ fontSize: "26px", fontWeight: 900, color: "#10b981" }}>
                  R$ {economiaMensalEstimada.toLocaleString("pt-BR")}/mês
                </div>
              </div>
              <div style={{ marginBottom: "16px", paddingTop: "12px", borderTop: "1px solid #1e293b" }}>
                <div style={{ fontSize: "12px", color: "#94a3b8" }}>Projeção em 12 meses</div>
                <div style={{ fontSize: "22px", fontWeight: 800, color: "#f8fafc" }}>
                  R$ {economiaAnualEstimada.toLocaleString("pt-BR")}/ano
                </div>
              </div>
              <button type="button" onClick={onAcessarSistema} style={{ width: "100%", padding: "12px", borderRadius: "8px", border: "none", background: "#10b981", color: "#050811", fontWeight: 800, fontSize: "13.5px", cursor: "pointer" }}>
                Auditar minha fatura em CSV
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SEGURANÇA E PRIVACIDADE */}
      <section id="seguranca" style={{ padding: "64px 20px", background: "#080d1a", borderBottom: "1px solid #1e293b" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "38px" }}>
            <span style={{ color: "#34d399", fontSize: "12px", fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase" }}>
              GOVERNANÇA E ISOLAMENTO DE DADOS
            </span>
            <h2 style={{ fontSize: "clamp(22px, 3.2vw, 32px)", fontWeight: 800, color: "#fff", marginTop: "8px" }}>
              Segurança pensada para equipes técnicas
            </h2>
            <p style={{ color: "#cbd5e1", fontSize: "14.5px", maxWidth: "740px", margin: "10px auto 0", lineHeight: 1.65 }}>
              Seus dados ficam isolados por empresa, com controle de acesso por
              linha (RLS) no banco de dados. Usamos sua fatura só para a
              auditoria, e você pode pedir a exclusão dos arquivos enviados a
              qualquer momento.
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "18px" }}>
            <div style={{ padding: "20px", borderRadius: "12px", background: "#0f172a", border: "1px solid #1e293b" }}>
              <strong style={{ color: "#38bdf8", fontSize: "15px" }}>🔒 Zero senha ou chave de escrita</strong>
              <p style={{ fontSize: "13.5px", color: "#cbd5e1", marginTop: "8px", lineHeight: 1.6 }}>
                Para auditar via CSV você não compartilha nenhuma credencial. Na
                integração API, usamos apenas identificadores somente leitura,
                revogáveis por você a qualquer momento.
              </p>
            </div>

            <div style={{ padding: "20px", borderRadius: "12px", background: "#0f172a", border: "1px solid #1e293b" }}>
              <strong style={{ color: "#10b981", fontSize: "15px" }}>🛡️ Isolamento RLS no banco</strong>
              <p style={{ fontSize: "13.5px", color: "#cbd5e1", marginTop: "8px", lineHeight: 1.6 }}>
                Cada conta possui políticas de Row Level Security (RLS) no
                PostgreSQL/Supabase, para que os registros e faturas de uma
                empresa não sejam acessados por outra.
              </p>
            </div>

            <div style={{ padding: "20px", borderRadius: "12px", background: "#0f172a", border: "1px solid #1e293b" }}>
              <strong style={{ color: "#facc15", fontSize: "15px" }}>🗑️ Controle e exclusão dos dados</strong>
              <p style={{ fontSize: "13.5px", color: "#cbd5e1", marginTop: "8px", lineHeight: 1.6 }}>
                Suas faturas são processadas exclusivamente para gerar o
                diagnóstico FinOps da sua conta, com remoção dos dados mediante
                solicitação.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PLANOS E PREÇOS (ESCOPO REAL E TRANSPARENTE) */}
      <section id="planos" style={{ padding: "64px 20px", maxWidth: "1200px", margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: "42px" }}>
          <span style={{ color: "#38bdf8", fontSize: "12px", fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase" }}>
            PLANOS CLAROS E SEM SURPRESAS
          </span>
          <h2 style={{ fontSize: "clamp(22px, 3.2vw, 34px)", fontWeight: 800, color: "#fff", marginTop: "8px" }}>
            Comece testando grátis e evolua conforme a necessidade
          </h2>
          <p style={{ color: "#94a3b8", fontSize: "14px", marginTop: "8px" }}>
            Sem fidelidade obrigatória. Você sabe exatamente o que cada plano
            entrega antes de assinar.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(255px, 1fr))", gap: "18px" }}>
          {[
            {
              nome: "Trial Explorer",
              preco: "R$ 0",
              periodo: "por 7 dias, sem cartão",
              destaque: false,
              descricao: "Testar monitoramento e auditoria com um CSV de fatura.",
              itens: [
                "Teste de monitoramento de até 3 endpoints",
                "Auditoria de 1 arquivo CSV de fatura (AWS/GCP/Azure)",
                "Diagnóstico em reais com cotação ao vivo",
                "Sem necessidade de cadastrar cartão",
              ],
              botao: "Testar 7 dias grátis, sem cartão",
            },
            {
              nome: "Starter Guard",
              preco: "R$ 147",
              periodo: "/mês",
              destaque: false,
              descricao: "Monitoramento contínuo e alerta para sites e checkouts de pequenas operações.",
              itens: [
                "Monitoramento recorrente de até 15 sites e checkouts",
                "Verificação de disponibilidade, latência e SSL/HTTPS",
                "Histórico de incidentes e alertas de queda",
                "Suporte por e-mail em horário comercial",
              ],
              botao: "Assinar Starter Guard",
            },
            {
              nome: "Growth SRE & FinOps",
              preco: "R$ 497",
              periodo: "/mês",
              destaque: false,
              descricao: "Monitoramento de APIs, auditoria FinOps com fatura real, orçamento e recomendações de economia.",
              itens: [
                "Monitoramento de até 50 sites e APIs críticas",
                "Auditoria FinOps recorrente com faturas reais em CSV",
                "Controle de orçamento mensal e projeção anual",
                "Recomendações de Savings Plans, Right-Sizing e Tiering",
              ],
              botao: "Assinar Growth SRE & FinOps",
            },
            {
              nome: "Enterprise",
              preco: "R$ 1.290",
              periodo: "/mês",
              destaque: false,
              descricao: "Volume maior, múltiplas contas e suporte prioritário para operações em escala.",
              itens: [
                "Volume ampliado de endpoints e faturas auditadas, conforme contratado",
                "Gestão de múltiplas contas AWS, GCP e Azure",
                "Integração Read-Only preparada para sincronização",
                "Suporte prioritário direto com a engenharia",
              ],
              botao: "Assinar Enterprise",
            },
          ].map((plano) => (
            <div
              key={plano.nome}
              style={{
                padding: "24px",
                borderRadius: "16px",
                background: plano.destaque ? "linear-gradient(180deg, #0f172a 0%, #0c2d48 100%)" : "#0f172a",
                border: plano.destaque ? "2px solid #38bdf8" : "1px solid #1e293b",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                <h3 style={{ margin: "0 0 6px", fontSize: "19px", fontWeight: 800, color: "#f8fafc" }}>{plano.nome}</h3>
                <div style={{ display: "flex", alignItems: "baseline", gap: "6px", marginBottom: "10px" }}>
                  <span style={{ fontSize: "30px", fontWeight: 900, color: plano.destaque ? "#38bdf8" : "#fff" }}>{plano.preco}</span>
                  <span style={{ fontSize: "12.5px", color: "#94a3b8" }}>{plano.periodo}</span>
                </div>
                <p style={{ fontSize: "13px", color: "#cbd5e1", lineHeight: 1.55, marginBottom: "16px" }}>{plano.descricao}</p>

                <ul style={{ listStyle: "none", padding: 0, margin: "0 0 22px", display: "flex", flexDirection: "column", gap: "9px" }}>
                  {plano.itens.map((item) => (
                    <li key={item} style={{ fontSize: "13px", color: "#e2e8f0", display: "flex", gap: "8px", alignItems: "flex-start" }}>
                      <span style={{ color: "#10b981", fontWeight: 800 }}>✓</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => plano.nome === "Trial Explorer" ? onAcessarSistema() : selecionarPlano(plano.nome)}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "8px",
                  border: plano.destaque ? "none" : "1px solid #334155",
                  background: plano.destaque ? "#38bdf8" : "#050811",
                  color: plano.destaque ? "#050811" : "#f8fafc",
                  fontWeight: 800,
                  fontSize: "13px",
                  cursor: "pointer",
                }}
              >
                {plano.botao}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ TÉCNICO E COMERCIAL */}
      <section style={{ padding: "56px 20px", background: "#080d1a", borderTop: "1px solid #1e293b", borderBottom: "1px solid #1e293b" }}>
        <div style={{ maxWidth: "860px", margin: "0 auto" }}>
          <h2 style={{ textAlign: "center", fontSize: "26px", fontWeight: 800, color: "#fff", marginBottom: "28px" }}>
            Perguntas frequentes
          </h2>

          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {[
              {
                q: "Preciso entregar senha ou chave da minha AWS, GCP ou Azure para começar?",
                a: "Não. Para auditar seus custos você só precisa exportar o arquivo CSV da fatura (Cost Explorer / Billing) e fazer o upload no painel. Nenhuma credencial da sua conta é exigida nessa etapa.",
              },
              {
                q: "A economia apontada pelo sistema é garantida?",
                a: "Não. As oportunidades de corte em Savings Plans, Right-Sizing e Intelligent-Tiering são estimativas calculadas a partir dos serviços e valores da sua fatura. O resultado real depende do seu perfil de uso e das mudanças que você decidir aprovar.",
              },
              {
                q: "O Aegis altera alguma configuração na minha nuvem sozinho?",
                a: "Não. O Aegis atua apenas em leitura e diagnóstico. Nenhuma alteração de servidor, banco ou armazenamento é feita sem a aprovação e execução da sua equipe.",
              },
              {
                q: "Como funciona a integração somente leitura (Read-Only)?",
                a: "Na aba de Integração Read-Only do painel, você pode cadastrar o identificador somente leitura (AWS IAM Role ARN, GCP Billing ID ou Azure Subscription ID) para deixar a conexão pronta para ativação.",
              },
            ].map((item, idx) => (
              <div key={item.q} style={{ borderRadius: "10px", background: "#0f172a", border: "1px solid #1e293b", overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => setFaqAberto(faqAberto === idx ? -1 : idx)}
                  style={{
                    width: "100%",
                    padding: "16px 18px",
                    background: "none",
                    border: "none",
                    color: "#f8fafc",
                    fontWeight: 700,
                    fontSize: "14.5px",
                    textAlign: "left",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    cursor: "pointer",
                  }}
                >
                  <span>{item.q}</span>
                  <span style={{ color: "#38bdf8" }}>{faqAberto === idx ? "−" : "+"}</span>
                </button>
                {faqAberto === idx && (
                  <div style={{ padding: "0 18px 16px", fontSize: "13.5px", color: "#cbd5e1", lineHeight: 1.6 }}>
                    {item.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FORMULÁRIO DE CONTATO / ATIVAÇÃO DE PLANO */}
      <section id="contato-comercial" style={{ padding: "60px 20px", maxWidth: "760px", margin: "0 auto" }}>
        <div style={{ padding: "28px", borderRadius: "16px", background: "#0f172a", border: "1px solid rgba(56, 189, 248, 0.3)" }}>
          <h3 style={{ margin: "0 0 8px", fontSize: "22px", fontWeight: 800, color: "#fff" }}>
            Ativar plano {planoSelecionado}
          </h3>
          <p style={{ margin: "0 0 20px", fontSize: "13.5px", color: "#94a3b8" }}>
            Preencha seus dados abaixo ou acesse o console diretamente para
            iniciar seu teste gratuito de 7 dias sem cartão.
          </p>

          {leadEnviado ? (
            <div style={{ padding: "18px", borderRadius: "10px", background: "rgba(16, 185, 129, 0.14)", border: "1px solid #10b981", color: "#ecfdf5" }}>
              <strong>✓ Solicitação registrada para o plano {planoSelecionado}!</strong>
              <p style={{ fontSize: "13px", marginTop: "6px" }}>
                Você já pode acessar o console agora mesmo para testar o
                monitoramento e fazer o upload da sua fatura em CSV.
              </p>
              <button type="button" onClick={onAcessarSistema} style={{ marginTop: "10px", padding: "10px 18px", borderRadius: "8px", border: "none", background: "#10b981", color: "#050811", fontWeight: 800, cursor: "pointer" }}>
                Acessar console agora
              </button>
            </div>
          ) : (
            <form onSubmit={handleSolicitarProposta} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
              <input type="text" placeholder="Seu nome" value={nomeLead} onChange={(e) => setNomeLead(e.target.value)} required style={{ padding: "11px 12px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
              <input type="email" placeholder="E-mail corporativo" value={emailLead} onChange={(e) => setEmailLead(e.target.value)} required style={{ padding: "11px 12px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
              <input type="text" placeholder="Empresa" value={empresaLead} onChange={(e) => setEmpresaLead(e.target.value)} style={{ padding: "11px 12px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
              <input type="text" placeholder="WhatsApp / Telefone" value={telefoneLead} onChange={(e) => setTelefoneLead(e.target.value)} style={{ padding: "11px 12px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
              <button type="submit" style={{ gridColumn: "1 / -1", padding: "13px", borderRadius: "8px", border: "none", background: "#38bdf8", color: "#050811", fontWeight: 800, fontSize: "14px", cursor: "pointer" }}>
                Solicitar ativação — {planoSelecionado}
              </button>
            </form>
          )}
        </div>
      </section>

      {checkoutAberto && LINKS_PAGAMENTO[planoSelecionado] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-titulo"
          onClick={() => setCheckoutAberto(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "rgba(2, 6, 23, 0.82)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            onClick={(evento) => evento.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "480px",
              padding: "28px",
              borderRadius: "16px",
              background: "#0f172a",
              border: "1px solid rgba(56, 189, 248, 0.45)",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.45)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px" }}>
              <div>
                <h3 id="checkout-titulo" style={{ margin: "0 0 8px", fontSize: "22px", fontWeight: 800, color: "#fff" }}>
                  Assinar {planoSelecionado}
                </h3>
                <p style={{ margin: 0, fontSize: "13.5px", lineHeight: 1.6, color: "#94a3b8" }}>
                  Escolha como pagar no Mercado Pago. O Pix é um pagamento
                  avulso e não renova automaticamente; o cartão é recorrente.
                </p>
              </div>
              <button
                type="button"
                autoFocus
                aria-label="Fechar escolha de pagamento"
                onClick={() => setCheckoutAberto(false)}
                style={{ border: "1px solid #334155", background: "#050811", color: "#f8fafc", borderRadius: "8px", width: "36px", height: "36px", fontSize: "18px", cursor: "pointer", flexShrink: 0 }}
              >
                ×
              </button>
            </div>

            <div style={{ display: "grid", gap: "12px", marginTop: "22px" }}>
              <a
                href={LINKS_PAGAMENTO[planoSelecionado].pix}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: "block", padding: "14px", borderRadius: "10px", background: "#10b981", color: "#050811", fontWeight: 800, fontSize: "14px", textAlign: "center", textDecoration: "none" }}
              >
                Pagar com Pix
              </a>
              <a
                href={LINKS_PAGAMENTO[planoSelecionado].cartao}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: "block", padding: "14px", borderRadius: "10px", border: "1px solid #38bdf8", background: "#050811", color: "#f8fafc", fontWeight: 800, fontSize: "14px", textAlign: "center", textDecoration: "none" }}
              >
                Cartão recorrente
              </a>
            </div>

            <p style={{ margin: "18px 0 0", fontSize: "12.5px", lineHeight: 1.6, color: "#94a3b8" }}>
              Após pagar por estes links de reserva, envie o plano, o e-mail da conta e o comprovante para a equipe confirmar e ativar seu acesso manualmente.
            </p>
          </div>
        </div>
      )}

      {/* RODAPÉ */}
      <footer style={{ padding: "28px 20px", borderTop: "1px solid #1e293b", textAlign: "center", fontSize: "12.5px", color: "#64748b" }}>
        <div>© {new Date().getFullYear()} Aegis Cloud Ops — Monitoramento Cloud & Auditoria FinOps.</div>
        <div style={{ marginTop: "6px" }}>
          Dados isolados por empresa (RLS) • Auditoria transparente sem compartilhamento de senhas.
        </div>
        <div style={{ marginTop: "10px", display: "flex", gap: "14px", justifyContent: "center", flexWrap: "wrap" }}>
          <a href="/termos.html" style={{ color: "#7dd3fc" }}>Termos de Uso</a>
          <a href="/privacidade.html" style={{ color: "#7dd3fc" }}>Privacidade e LGPD</a>
          <a href="/confianca.html" style={{ color: "#7dd3fc" }}>Confiança e feedback</a>
          <a href="/validacoes.html" style={{ color: "#7dd3fc" }}>Validações</a>
        </div>
      </footer>
      <a href="/confianca.html" style={{ position: "fixed", left: "18px", bottom: "18px", zIndex: 9998, padding: "12px 16px", borderRadius: "999px", background: "#0f172a", border: "1px solid #38bdf8", color: "#e0f2fe", fontWeight: 800, fontSize: "13px", textDecoration: "none", boxShadow: "0 12px 32px rgba(2,132,199,.35)" }}>Confiança, validações e feedback</a>
    </div>
  );
}
