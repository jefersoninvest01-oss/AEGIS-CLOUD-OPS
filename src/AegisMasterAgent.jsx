import { useState } from "react";
import { limparTexto, verificarRateLimit } from "./security";

const WEB3FORMS_KEY = "47b2d5b5-74e0-4f42-8499-b7408c00efed";
const WHATSAPP_GESTOR = "5571984765758";

function normalizarTexto(texto) {
  return texto
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const BASE_CONHECIMENTO = [
  {
    chaves: [
      "preco",
      "valor",
      "plano",
      "quanto custa",
      "mensalidade",
      "assinar",
      "gratis",
      "trial",
      "pix",
      "cartao",
      "pagamento",
      "recorrente",
    ],
    resposta:
      "Planos e pagamentos via Mercado Pago. O cartão é recorrente; o Pix é avulso e não renova automaticamente:\n\n" +
      "• Trial Explorer: R$ 0 por 7 dias, sem cartão. Clique em Acessar Console para criar uma conta.\n" +
      "• Starter Guard: R$ 147,00/mês — Pix https://mpago.la/2z8mzug | Cartão recorrente https://mpago.la/2cAE37q\n" +
      "• Growth SRE & FinOps: R$ 497,00/mês — Pix https://mpago.la/299UpNS | Cartão recorrente https://mpago.la/2bcjLDc\n" +
      "• Enterprise: R$ 1.290,00/mês — Pix https://mpago.la/2A1nXYC | Cartão recorrente https://mpago.la/26ssA9j\n\n" +
      "Os links levam ao checkout do Mercado Pago. O site não confirma pagamentos nem ativa planos automaticamente; a ativação é confirmada pela equipe após o pagamento.",
  },
  {
    chaves: [
      "entrega",
      "ativacao",
      "ativar",
      "liberar acesso",
      "acesso liberado",
      "paguei",
      "pagamento aprovado",
      "comprovante",
      "nao recebi",
      "pedido",
    ],
    resposta:
      "A confirmação do pagamento e a ativação do plano ainda são manuais; não consigo consultar pedidos ou pagamentos no Mercado Pago. Para solicitar a liberação, use Falar com Gestor e informe o plano, o e-mail da conta e o identificador/comprovante da transação. Não envie senha, número completo do cartão ou código de segurança.",
  },
  {
    chaves: [
      "scanner",
      "raio-x",
      "teste de velocidade",
      "velocidade do site",
      "conectividade",
    ],
    resposta:
      "O teste rápido de conectividade tenta acessar a URL pelo seu navegador e estima o tempo de resposta. Por limitações de CORS, ele não valida o código HTTP real nem a validade/expiração do certificado TLS. Um erro pode ser causado pela política CORS e não prova, sozinho, que o site está fora do ar. Para monitoramento recorrente, cadastre o endpoint no console.",
  },
  {
    chaves: [
      "monitoramento",
      "endpoint",
      "url monitorada",
      "war room",
      "latencia",
      "status http",
      "verificacao",
      "incidente",
      "alerta",
      "relatorio",
    ],
    resposta:
      "No console, a área Monitores permite cadastrar e remover URLs, consultar status, latência e histórico, atualizar verificações e exportar um relatório CSV. As checagens automáticas rodam a cada 5 minutos em segundo plano, com aviso por e-mail ou via webhook, que você pode integrar ao seu WhatsApp, Slack ou outra automação, quando um endpoint cair.",
  },
  {
    chaves: [
      "finops",
      "aws",
      "gcp",
      "azure",
      "cloud",
      "dolar",
      "economizar",
      "orcamento",
      "custo cloud",
      "custos",
      "fatura",
      "csv",
    ],
    resposta:
      "A auditoria FinOps funciona com a fatura real em CSV exportada da AWS (Cost Explorer), Google Cloud (Billing) ou Microsoft Azure. Você faz o upload no painel, sem compartilhar senha, chave ou acesso à sua conta. O Aegis identifica cada serviço e valor gasto, converte para reais com a cotação ao vivo, mostra o orçamento mensal e aponta oportunidades de economia em Savings Plans, Right-Sizing e Intelligent-Tiering, com a base do cálculo na tela. A economia é estimada a partir da sua fatura, não garantida. Depois, se quiser, você pode cadastrar o identificador somente leitura da sua nuvem para deixar a conexão pronta para ativação.",
  },
  {
    chaves: ["aiops", "copiloto", "proposta", "laudo", "auditoria", "sla"],
    resposta:
      "O painel AIOps gera rascunhos de propostas, checklists e resumos usando dados exibidos no console. Os documentos precisam ser revisados antes do envio e não são uma certificação. A auditoria FinOps é feita a partir da fatura em CSV que você enviar; recomendações de economia são estimativas e só são aplicadas se a sua equipe aprovar e executar.",
  },
  {
    chaves: [
      "seguranca",
      "dados",
      "lgpd",
      "privacidade",
      "isolamento",
      "banco",
      "ssl",
      "certificado",
    ],
    resposta:
      "Seus dados ficam isolados por empresa, com controle de acesso por linha (RLS) no PostgreSQL/Supabase. Para auditar via CSV você não compartilha senha nem chave da sua nuvem, e pode pedir a exclusão dos arquivos enviados. O monitoramento não é uma auditoria de segurança nem uma certificação LGPD/ISO 27001, e a indicação HTTPS, sozinha, não confirma a validade ou a expiração do certificado TLS.",
  },
  {
    chaves: [
      "cadastro",
      "criar conta",
      "login",
      "entrar",
      "acessar console",
      "teste gratis",
      "7 dias",
    ],
    resposta:
      "Para acessar, clique em Acessar Console. Você pode entrar com uma conta existente ou escolher Cadastrar Empresa. O Trial Explorer é um teste de 7 dias sem cartão, para testar o monitoramento e auditar um CSV de fatura. Dúvidas sobre elegibilidade ou ativação devem ser confirmadas com a equipe.",
  },
  {
    chaves: ["suporte", "atendimento", "contato", "gestor", "falar com"],
    resposta:
      "Para falar com a equipe, use o botão Falar com Gestor no assistente. Informe seu nome, um contato e um resumo da dúvida. Se o envio por formulário não puder ser confirmado, o assistente mostrará a opção de contato por WhatsApp.",
  },
  {
    chaves: [
      "como funciona",
      "o que faz",
      "para que serve",
      "ajuda",
      "comecar",
      "site",
      "aegis",
      "funcionalidades",
    ],
    resposta:
      "O Aegis Cloud Ops monitora sites e APIs, avisa quando algo cair e audita sua fatura de nuvem em reais. Você envia o CSV da AWS, Google Cloud ou Azure, sem compartilhar senha ou acesso, e vê quanto gastou por serviço e onde pode economizar. No console também há incidentes, relatórios, orçamento mensal e aprovação de recomendações de economia. Pagamentos e ativação de planos ainda são confirmados manualmente pela equipe.",
  },
];

export default function AegisMasterAgent({ onAbrirLogin }) {
  const [aberto, setAberto] = useState(false);
  const [mensagens, setMensagens] = useState([
    {
      autor: "ia",
      texto:
        "Olá! Posso explicar os planos, o teste de conectividade, o monitoramento, a auditoria FinOps com fatura em CSV e o processo de pagamento/ativação. Sou um assistente baseado em respostas cadastradas: não consulto pedidos, não confirmo pagamentos e não libero planos automaticamente. Como posso ajudar?",
    },
  ]);
  const [pergunta, setPergunta] = useState("");
  const [modoEscalonamento, setModoEscalonamento] = useState(false);
  const [nomeCliente, setNomeCliente] = useState("");
  const [contatoCliente, setContatoCliente] = useState("");
  const [duvidaEscalonada, setDuvidaEscalonada] = useState("");
  const [respostaPreviaIa, setRespostaPreviaIa] = useState("");
  const [enviandoGestor, setEnviandoGestor] = useState(false);
  const [statusEscalonamento, setStatusEscalonamento] = useState("");

  function responderAutomaticamente(textoUsuario) {
    const clean = textoUsuario.trim();
    if (!clean) return;
    const lower = normalizarTexto(clean);

    const querHumano =
      lower.includes("humano") ||
      lower.includes("atendente") ||
      lower.includes("pessoa") ||
      lower.includes("falar com") ||
      lower.includes("especialista real") ||
      lower.includes("suporte") ||
      lower.includes("gestor") ||
      lower.includes("atendimento");

    let respostaEncontrada = null;
    const itemEntrega = BASE_CONHECIMENTO.find((item) =>
      item.chaves.includes("entrega"),
    );
    if (itemEntrega?.chaves.some((k) => lower.includes(normalizarTexto(k)))) {
      respostaEncontrada = itemEntrega.resposta;
    } else {
      for (const item of BASE_CONHECIMENTO) {
        if (item.chaves.some((k) => lower.includes(normalizarTexto(k)))) {
          respostaEncontrada = item.resposta;
          break;
        }
      }
    }

    if (querHumano || !respostaEncontrada) {
      const respostaIaFallback =
        respostaEncontrada ||
        "Não encontrei essa informação na minha base cadastrada. Posso encaminhar sua pergunta ao gestor para que a equipe confirme a resposta.";

      setDuvidaEscalonada(clean);
      setRespostaPreviaIa(respostaIaFallback);
      setModoEscalonamento(true);

      setMensagens((prev) => [
        ...prev,
        { autor: "user", texto: clean },
        {
          autor: "ia",
          texto:
            `${respostaIaFallback}\n\n` +
            "Preencha seu nome e WhatsApp/e-mail para tentar encaminhar a dúvida ao gestor. Não envie senhas nem dados de cartão.",
        },
      ]);
    } else {
      setMensagens((prev) => [
        ...prev,
        { autor: "user", texto: clean },
        { autor: "ia", texto: respostaEncontrada },
      ]);
    }
    setPergunta("");
  }

  async function encaminharParaGestor(e) {
    e.preventDefault();
    if (!nomeCliente.trim() || !contatoCliente.trim()) return;

    const limiteGestor = verificarRateLimit("formulario-gestor", 5, 10 * 60 * 1000);
    if (!limiteGestor.ok) { setStatusEscalonamento(`Muitos envios seguidos. Aguarde ${limiteGestor.esperaSeg}s.`); return; }
    setEnviandoGestor(true);
    const protocolo = `ESC-${Date.now().toString().slice(-6)}`;
    const dossie =
      `🚨 ESCALONAMENTO INTELIGENTE — AEGIS AI MASTER\n` +
      `Protocolo: ${protocolo}\n` +
      `Lead / Empresa: ${nomeCliente}\n` +
      `Contato do Cliente: ${contatoCliente}\n` +
      `-----------------------------------------\n` +
      `DÚVIDA DO CLIENTE:\n"${duvidaEscalonada}"\n\n` +
      `RESPOSTA PRÉVIA DADA PELA IA:\n"${respostaPreviaIa}"\n` +
      `-----------------------------------------\n` +
      `Status: Cliente aguardando retorno executivo.`;

    try {
      const formData = new FormData();
      formData.append("botcheck", "");
      formData.append("access_key", WEB3FORMS_KEY);
      formData.append(
        "subject",
        `[Aegis AI Master] Escalonamento ${protocolo} - ${nomeCliente}`,
      );
      formData.append("name", limparTexto(nomeCliente, 120));
      formData.append("message", dossie);

      const response = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: formData,
      });
      const resultado = await response.json();
      if (!response.ok || !resultado.success) {
        throw new Error(resultado.message || `HTTP ${response.status}`);
      }

      setStatusEscalonamento(
        `✓ Protocolo ${protocolo} enviado ao gestor. Se precisar de atendimento imediato, use o WhatsApp abaixo.`,
      );
      setMensagens((prev) => [
        ...prev,
        {
          autor: "ia",
          texto: `✓ Obrigado, ${nomeCliente}. O formulário confirmou o envio do protocolo ${protocolo} ao gestor.`,
        },
      ]);
    } catch (error) {
      setStatusEscalonamento(
        `Não foi possível confirmar o envio do protocolo ${protocolo}${error.message ? `: ${error.message}` : "."} Use o WhatsApp abaixo para falar com o gestor.`,
      );
      setMensagens((prev) => [
        ...prev,
        {
          autor: "ia",
          texto:
            "Não consegui confirmar o envio pelo formulário. Use o link do WhatsApp abaixo para falar com o gestor.",
        },
      ]);
    } finally {
      setEnviandoGestor(false);
      setModoEscalonamento(false);
    }
  }

  return (
    <div
      style={{
        position: "fixed",
        bottom: "22px",
        right: "22px",
        zIndex: 9999,
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      {!aberto ? (
        <button
          type="button"
          onClick={() => setAberto(true)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "14px 20px",
            borderRadius: "999px",
            border: "1px solid rgba(56, 189, 248, 0.5)",
            background: "linear-gradient(135deg, #0f172a 0%, #0284c7 100%)",
            color: "#ffffff",
            fontWeight: 800,
            fontSize: "13.5px",
            cursor: "pointer",
            boxShadow: "0 12px 32px rgba(2, 132, 199, 0.45)",
          }}
        >
          <span
            style={{
              width: "10px",
              height: "10px",
              borderRadius: "50%",
              background: "#34d399",
            }}
          />
          Assistente Aegis
        </button>
      ) : (
        <div
          style={{
            width: "370px",
            maxWidth: "calc(100vw - 32px)",
            borderRadius: "18px",
            background: "#0f172a",
            border: "1px solid #38bdf8",
            boxShadow: "0 24px 60px rgba(0, 0, 0, 0.75)",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              padding: "14px 16px",
              background: "linear-gradient(135deg, #090f1e 0%, #0c4a6e 100%)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderBottom: "1px solid #1e293b",
            }}
          >
            <div>
              <div style={{ fontWeight: 800, fontSize: "14px", color: "#f8fafc" }}>
                Aegis AI Master Concierge
              </div>
              <div style={{ fontSize: "11px", color: "#34d399", fontWeight: 700 }}>
                ● Informações do produto e contato
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAberto(false)}
              style={{
                background: "transparent",
                border: "none",
                color: "#94a3b8",
                fontSize: "18px",
                cursor: "pointer",
                fontWeight: 800,
              }}
            >
              ✕
            </button>
          </div>

          <div
            style={{
              padding: "8px 12px",
              background: "#090f1e",
              display: "flex",
              gap: "6px",
              flexWrap: "wrap",
              borderBottom: "1px solid #1e293b",
            }}
          >
            {[
              "Planos e Preços",
              "Como funciona?",
              "Teste de conectividade",
              "Monitoramento",
              "FinOps",
              "Entrega e ativação",
              "Segurança e dados",
              "Falar com Gestor",
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => responderAutomaticamente(chip)}
                style={{
                  padding: "4px 9px",
                  borderRadius: "12px",
                  border: "1px solid #334155",
                  background: "#0f172a",
                  color: "#7dd3fc",
                  fontSize: "11px",
                  cursor: "pointer",
                }}
              >
                {chip}
              </button>
            ))}
          </div>

          <div
            style={{
              maxHeight: "280px",
              overflowY: "auto",
              padding: "14px",
              background: "#050811",
            }}
          >
            {mensagens.map((mensagem, index) => (
              <div
                key={`${mensagem.autor}-${index}`}
                style={{
                  marginBottom: "10px",
                  textAlign: mensagem.autor === "user" ? "right" : "left",
                }}
              >
                <div
                  style={{
                    display: "inline-block",
                    maxWidth: "90%",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    background: mensagem.autor === "user" ? "#075985" : "#0f172a",
                    color: "#f8fafc",
                    fontSize: "12.5px",
                    lineHeight: 1.5,
                    whiteSpace: "pre-line",
                  }}
                >
                  {mensagem.texto}
                </div>
              </div>
            ))}
          </div>

          {modoEscalonamento && (
            <form
              onSubmit={encaminharParaGestor}
              style={{
                display: "grid",
                gap: "8px",
                padding: "12px",
                borderTop: "1px solid #1e293b",
              }}
            >
              <input
                type="text"
                value={nomeCliente}
                onChange={(e) => setNomeCliente(e.target.value)}
                placeholder="Seu nome ou empresa"
                required
                style={{
                  padding: "9px",
                  borderRadius: "7px",
                  border: "1px solid #334155",
                  background: "#050811",
                  color: "#fff",
                }}
              />
              <input
                type="text"
                value={contatoCliente}
                onChange={(e) => setContatoCliente(e.target.value)}
                placeholder="WhatsApp ou e-mail para retorno"
                required
                style={{
                  padding: "9px",
                  borderRadius: "7px",
                  border: "1px solid #334155",
                  background: "#050811",
                  color: "#fff",
                }}
              />
              <button
                type="submit"
                disabled={enviandoGestor}
                style={{
                  padding: "9px",
                  border: "none",
                  borderRadius: "7px",
                  background: "#10b981",
                  color: "#050811",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                {enviandoGestor ? "Enviando..." : "Encaminhar ao gestor"}
              </button>
            </form>
          )}

          {statusEscalonamento && (
            <div
              style={{
                padding: "12px",
                color: "#cbd5e1",
                fontSize: "12px",
                borderTop: "1px solid #1e293b",
              }}
            >
              <p style={{ margin: "0 0 8px" }}>{statusEscalonamento}</p>
              <a
                href={`https://wa.me/${WHATSAPP_GESTOR}?text=${encodeURIComponent(`Olá, preciso de atendimento Aegis. Minha dúvida: ${duvidaEscalonada}`)}`}
                target="_blank"
                rel="noreferrer"
                style={{ color: "#34d399", fontWeight: 700 }}
              >
                Abrir WhatsApp do gestor
              </a>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              responderAutomaticamente(pergunta);
            }}
            style={{
              display: "flex",
              gap: "8px",
              padding: "12px",
              borderTop: "1px solid #1e293b",
            }}
          >
            <input
              type="text"
              value={pergunta}
              onChange={(e) => setPergunta(e.target.value)}
              placeholder="Escreva sua dúvida..."
              style={{
                minWidth: 0,
                flex: 1,
                padding: "9px",
                borderRadius: "7px",
                border: "1px solid #334155",
                background: "#050811",
                color: "#fff",
              }}
            />
            <button
              type="submit"
              style={{
                padding: "9px 12px",
                border: "none",
                borderRadius: "7px",
                background: "#38bdf8",
                color: "#050811",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              Enviar
            </button>
          </form>

          <button
            type="button"
            onClick={() => onAbrirLogin?.()}
            style={{
              margin: "0 12px 12px",
              padding: "9px",
              border: "1px solid #334155",
              borderRadius: "7px",
              background: "transparent",
              color: "#7dd3fc",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Acessar Console SaaS
          </button>
        </div>
      )}
    </div>
  );
}
