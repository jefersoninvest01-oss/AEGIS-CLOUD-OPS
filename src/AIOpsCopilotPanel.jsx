import { useState } from "react"
import { limparTexto, verificarRateLimit } from "./security"

const WEB3FORMS_KEY = "47b2d5b5-74e0-4f42-8499-b7408c00efed"

export default function AIOpsCopilotPanel({
  monitores = [],
  slaMedioGlobal = "99.900",
  latenciaMediaGlobal = 120,
}) {
  const [mensagens, setMensagens] = useState([
    {
      autor: "ia",
      texto:
        "Olá! Sou o Assistente Aegis . Posso montar rascunhos a partir dos dados exibidos no console. As recomendações FinOps são exemplos e não substituem uma análise conectada às suas contas cloud.",
    },
  ])
  const [inputCmd, setInputCmd] = useState("")
  const [documento, setDocumento] = useState(null)
  const [nomeEmpresaCliente, setNomeEmpresaCliente] = useState("")
  const [canalEnvio, setCanalEnvio] = useState("whatsapp")
  const [destinoContato, setDestinoContato] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [feedbackEnvio, setFeedbackEnvio] = useState("")

  const offlineList = monitores.filter((m) => m.status === "OFFLINE")
  const lentosList = monitores.filter((m) => m.status === "DEGRADED")

  function gerarDocumentoTimbrado(titulo, corpo) {
    setDocumento({
      protocolo: `AEGIS-RPT-${Date.now().toString().slice(-7)}`,
      data: new Date().toLocaleString("pt-BR"),
      titulo,
      corpo,
    })
    setFeedbackEnvio("")
  }

  function processarPrompt(texto) {
    const msg = texto.trim()
    if (!msg) return
    const lower = msg.toLowerCase()
    let resposta = ""

    if (lower.includes("auditoria") || lower.includes("sla") || lower.includes("laudo")) {
      const resumo =
        `AUDITORIA TÉCNICA DE DISPONIBILIDADE & PERFORMANCE (SRE)\n` +
        `• Ativos Monitorados: ${monitores.length} endpoints críticos\n` +
        `• Disponibilidade das amostras carregadas: ${slaMedioGlobal}%\n` +
        `• Latência Média de Resposta: ${latenciaMediaGlobal} ms\n` +
        `• Endpoints Offline: ${offlineList.length} | Degradados: ${lentosList.length}\n\n` +
        `PONTOS PARA REVISÃO (não são auditoria ou certificação):\n` +
        `1. Investigar os endpoints que aparecem como offline ou degradados no console.\n` +
        `2. Para verificações server-side, configurar a Edge Function e o agendamento no Supabase.\n` +
        `3. Validar validade e expiração dos certificados TLS em uma ferramenta própria; o console indica apenas se a URL usa HTTPS.`

      gerarDocumentoTimbrado("Resumo Operacional de Verificações", resumo)
      resposta = `${resumo}\n\n✓ Rascunho gerado com base nas amostras carregadas no console.`
    } else if (lower.includes("proposta") || lower.includes("comercial") || lower.includes("plano")) {
      const proposta =
        `RASCUNHO DE PROPOSTA — AEGIS CLOUD OPS\n` +
        `• Escopo atual: cadastro de endpoints, consulta de verificações e exportação de relatórios.\n` +
        `• Monitoramento server-side depende do deploy da Edge Function e do agendamento no Supabase.\n` +
        `• O painel FinOps é demonstrativo e ainda não está integrado às contas dos provedores.\n\n` +
        `Defina preço, limites, SLA e alertas somente após validar o serviço e sua operação com o cliente.`

      gerarDocumentoTimbrado("Rascunho de Proposta (Aegis Cloud Ops)", proposta)
      resposta = `${proposta}\n\n✓ Rascunho gerado; revise escopo e preço antes de enviar.`
    } else {
      const planoFinops =
        `CHECKLIST INICIAL DE FINOPS (exemplos, não calculados sobre sua fatura)\n` +
        `• Revisar utilização e dimensionamento de recursos de computação.\n` +
        `• Verificar políticas de retenção e armazenamento.\n` +
        `• Medir uso e custo por modelo de IA antes de considerar cache ou roteamento.\n\n` +
        `Para estimar economia real, conecte os dados de cobrança do provedor e valide cada recomendação.`

      gerarDocumentoTimbrado("Checklist Inicial FinOps (Demonstrativo)", planoFinops)
      resposta = `${planoFinops}\n\n✓ Checklist demonstrativo gerado; não representa auditoria dos seus custos.`
    }

    setMensagens((prev) => [...prev, { autor: "user", texto: msg }, { autor: "ia", texto: resposta }])
    setInputCmd("")
  }

  async function handleEnviarDocumento(e) {
    e.preventDefault()
    if (!documento || !nomeEmpresaCliente.trim() || !destinoContato.trim()) {
      setFeedbackEnvio("Informe o nome da empresa cliente e o contato de destino.")
      return
    }

    const textoFormatado =
      `AEGIS CLOUD OPS • DOCUMENTO OFICIAL\n` +
      `Protocolo: ${documento.protocolo} | Emissão: ${documento.data}\n` +
      `Cliente: ${nomeEmpresaCliente.toUpperCase()}\n` +
      `Assunto: ${documento.titulo}\n\n` +
      `${documento.corpo}`

    if (canalEnvio === "whatsapp") {
      const digitos = destinoContato.replace(/\D/g, "")
      const numFinal = digitos.startsWith("55") ? digitos : `55${digitos}`
      window.open("https://wa.me/" + numFinal + "?text=" + encodeURIComponent(textoFormatado), "_blank", "noopener,noreferrer")
      setFeedbackEnvio(`✓ Documento aberto no WhatsApp para ${nomeEmpresaCliente}!`)
      return
    }

    const limiteEnvio = verificarRateLimit("formulario-email", 5, 10 * 60 * 1000)
    if (!limiteEnvio.ok) { setFeedbackEnvio(`Muitos envios seguidos. Aguarde ${limiteEnvio.esperaSeg}s.`); return }
    setEnviando(true)
    try {
      const formData = new FormData()
      formData.append("botcheck", "")
      formData.append("access_key", WEB3FORMS_KEY)
      formData.append("subject", `[Aegis Cloud Ops] ${documento.titulo} - ${nomeEmpresaCliente}`)
      formData.append("name", limparTexto(nomeEmpresaCliente, 120))
      formData.append("email", destinoContato.trim())
      formData.append("message", textoFormatado)

      const res = await fetch("https://web3forms.com", { method: "POST", body: formData })
      const data = await res.json()
      setFeedbackEnvio(data.success ? `✓ Enviado por e-mail para ${destinoContato}!` : "Erro ao enviar e-mail.")
    } catch {
      setFeedbackEnvio("Falha de rede ao enviar o e-mail.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div>
      <div style={{ padding: "20px", borderRadius: "16px", background: "#0f172a", border: "1px solid #1e293b", marginBottom: "22px" }}>
        <h3 style={{ margin: "0 0 12px 0", fontSize: "18px" }}>Assistente AIOps & Gerador de Propostas B2B</h3>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
          {["Resumir verificações atuais", "Montar rascunho de proposta", "Checklist FinOps demonstrativo"].map((sug) => (
            <button key={sug} type="button" onClick={() => processarPrompt(sug)} style={{ padding: "7px 12px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#7dd3fc", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
              {sug}
            </button>
          ))}
        </div>

        <div style={{ maxHeight: "240px", overflowY: "auto", padding: "14px", borderRadius: "12px", background: "#050811", border: "1px solid #1e293b", marginBottom: "12px" }}>
          {mensagens.map((m, idx) => (
            <div key={idx} style={{ marginBottom: "10px", textAlign: m.autor === "user" ? "right" : "left" }}>
              <div style={{ display: "inline-block", padding: "10px 14px", borderRadius: "10px", maxWidth: "85%", whiteSpace: "pre-line", fontSize: "13px", background: m.autor === "user" ? "#0284c7" : "#0f172a", color: "#f8fafc" }}>
                {m.texto}
              </div>
            </div>
          ))}
        </div>

        <div className="aegis-aiops-command" style={{ display: "flex", gap: "8px" }}>
          <input type="text" value={inputCmd} onChange={(e) => setInputCmd(e.target.value)} onKeyDown={(e) => e.key === "Enter" && processarPrompt(inputCmd)} placeholder="Digite sua solicitação..." style={{ flex: 1, padding: "11px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
          <button type="button" onClick={() => processarPrompt(inputCmd)} style={{ padding: "11px 20px", borderRadius: "8px", border: "none", background: "#38bdf8", color: "#050811", fontWeight: 800, cursor: "pointer" }}>
            Executar
          </button>
        </div>
      </div>

      {documento && (
        <div style={{ padding: "22px", borderRadius: "16px", background: "#0f172a", border: "2px solid #38bdf8" }}>
          <strong style={{ fontSize: "16px", color: "#38bdf8", display: "block", marginBottom: "10px" }}>
            AEGIS CLOUD OPS — {documento.titulo} ({documento.protocolo})
          </strong>
          <div style={{ padding: "16px", borderRadius: "10px", background: "#050811", whiteSpace: "pre-line", fontSize: "13px", lineHeight: 1.6, marginBottom: "16px" }}>
            {documento.corpo}
          </div>
          <form onSubmit={handleEnviarDocumento} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}>
            <input type="text" placeholder="Nome da Empresa Cliente" value={nomeEmpresaCliente} onChange={(e) => setNomeEmpresaCliente(e.target.value)} required style={{ padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
            <select value={canalEnvio} onChange={(e) => setCanalEnvio(e.target.value)} style={{ padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }}>
              <option value="whatsapp">WhatsApp</option>
              <option value="email">E-mail</option>
            </select>
            <input type="text" placeholder={canalEnvio === "whatsapp" ? "71984765758" : "cliente@empresa.com.br"} value={destinoContato} onChange={(e) => setDestinoContato(e.target.value)} required style={{ padding: "10px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
            <button type="submit" disabled={enviando} style={{ padding: "10px", borderRadius: "8px", border: "none", background: "#10b981", color: "#050811", fontWeight: 800, cursor: "pointer" }}>
              {enviando ? "Enviando..." : "Enviar Documento"}
            </button>
          </form>
          {feedbackEnvio && <div style={{ marginTop: "10px", color: "#34d399", fontWeight: 700, fontSize: "12.5px" }}>{feedbackEnvio}</div>}
        </div>
      )}
    </div>
  )
}
