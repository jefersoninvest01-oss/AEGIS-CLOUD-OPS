import { useState, useEffect, useRef } from "react";
import { supabase } from "./supabaseClient";
import {
  analisarRecomendacao,
  parseFaturaCSV,
  carregarDadosFinOps,
  alternarModoAutomatico,
  dispararSincronizacaoAgora,
} from "./finopsService";

export default function FinOpsPanel() {
  const [user, setUser] = useState(null);
  const [recursos, setRecursos] = useState([]);
  const [conexoes, setConexoes] = useState([]);
  const [mensagem, setMensagem] = useState(null);
  const [filtro, setFiltro] = useState("TODOS");
  const [orcamento, setOrcamento] = useState(6500);
  const [cotacao, setCotacao] = useState(5.75);
  const [aba, setAba] = useState("CSV");
  const [sincronizandoId, setSincronizandoId] = useState(null);
  const fileRef = useRef(null);

  const [provider, setProvider] = useState("AWS");
  const [alias, setAlias] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [region, setRegion] = useState("sa-east-1");
  const [ativarAutoNoCadastro, setAtivarAutoNoCadastro] = useState(true);

  const [provManual, setProvManual] = useState("AWS");
  const [servManual, setServManual] = useState("");
  const [custoManual, setCustoManual] = useState("");

  useEffect(() => {
    fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => j?.USDBRL?.bid && setCotacao(parseFloat(j.USDBRL.bid)))
      .catch(() => {});

    supabase.auth.getUser().then(async ({ data }) => {
      const u = data?.user || null;
      setUser(u);
      if (u) {
        const { conns, resDb } = await carregarDadosFinOps(u.id);
        setConexoes(conns);
        if (resDb.length > 0) {
          setRecursos(
            resDb.map((r) => ({
              id: r.id,
              provedor: r.provedor,
              servico: r.servico,
              squad: r.squad,
              modeloCobranca: r.modelo_cobranca,
              custoMensalUsd: Number(r.custo_mensal_usd),
              economiaPotencialUsd: Number(r.economia_potencial_usd),
              recomendacao: r.recomendacao,
              otimizado: r.otimizado,
              origem: r.origem,
            })),
          );
        }
      }
    });
  }, []);

  const usd = (v) =>
    Number(v || 0).toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
    });
  const brl = (v) =>
    Number((v || 0) * cotacao).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });

  const bruto = recursos.reduce((a, i) => a + i.custoMensalUsd, 0);
  const econReal = recursos
    .filter((i) => i.otimizado)
    .reduce((a, i) => a + i.economiaPotencialUsd, 0);
  const econPend = recursos
    .filter((i) => !i.otimizado)
    .reduce((a, i) => a + i.economiaPotencialUsd, 0);
  const liquido = Math.max(0, bruto - econReal);
  const pctBudget =
    orcamento > 0 ? Math.min(100, (liquido / orcamento) * 100) : 0;
  const conexoesAutoAtivas = conexoes.filter((c) => c.auto_sync_enabled).length;
  async function conectarCloud(e) {
    e.preventDefault();
    if (!user)
      return setMensagem({
        tipo: "warn",
        texto:
          "Faça login para salvar credenciais Read-Only de AWS, GCP ou Azure.",
      });
    const { data, error } = await supabase
      .from("cloud_connections")
      .insert({
        user_id: user.id,
        provider,
        account_alias: alias.trim(),
        account_identifier: identifier.trim(),
        region,
        status: "ACTIVE",
        auto_sync_enabled: ativarAutoNoCadastro,
      })
      .select()
      .single();

    if (error) return setMensagem({ tipo: "err", texto: error.message });
    setConexoes([data, ...conexoes]);
    setAlias("");
    setIdentifier("");
    setMensagem({
      tipo: "ok",
      texto: `Credencial ${provider} salva! Status: ${ativarAutoNoCadastro ? "Pronta para ativar a sincronização somente leitura" : "Modo manual (CSV)"}.`,
    });
  }

  async function handleToggleAutomatico(conn) {
    const novoEstado = !conn.auto_sync_enabled;
    setSincronizandoId(conn.id);
    const { data, error } = await alternarModoAutomatico(conn.id, novoEstado);
    setSincronizandoId(null);

    if (error)
      return setMensagem({
        tipo: "err",
        texto: "Erro ao alterar configuração: " + error.message,
      });

    setConexoes((prev) => prev.map((c) => (c.id === conn.id ? data : c)));
    setMensagem({
      tipo: "ok",
      texto: novoEstado
        ? `● Credencial de ${conn.account_alias} (${conn.provider}) marcada como PRONTA PARA ATIVAR A SINCRONIZAÇÃO SOMENTE LEITURA.`
        : `○ Integração API desativada para ${conn.account_alias}. Operando via upload CSV.`,
    });
  }

  async function handleSincronizarAgora(conn) {
    setSincronizandoId(conn.id);
    const { error } = await dispararSincronizacaoAgora(conn.id);
    setSincronizandoId(null);

    if (error) {
      return setMensagem({
        tipo: "warn",
        texto:
          "Credencial Read-Only salva. Para auditar custos agora, utilize a aba '1. Importar Fatura Real (.CSV)'.",
      });
    }
    const { resDb } = await carregarDadosFinOps(user.id);
    if (resDb.length > 0) {
      setRecursos(
        resDb.map((r) => ({
          id: r.id,
          provedor: r.provedor,
          servico: r.servico,
          squad: r.squad,
          modeloCobranca: r.modelo_cobranca,
          custoMensalUsd: Number(r.custo_mensal_usd),
          economiaPotencialUsd: Number(r.economia_potencial_usd),
          recomendacao: r.recomendacao,
          otimizado: r.otimizado,
          origem: r.origem,
        })),
      );
    }
    setMensagem({
      tipo: "ok",
      texto: `Sincronização concluída para ${conn.account_alias}!`,
    });
  }

  async function importarCSV(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const { itens, erro } = parseFaturaCSV(
      await file.text(),
      file.name,
      provider,
    );
    if (erro) return setMensagem({ tipo: "err", texto: erro });
    if (!itens?.length)
      return setMensagem({
        tipo: "warn",
        texto: "Nenhum custo válido encontrado no CSV.",
      });

    const totalAuditado = itens.reduce((a, i) => a + i.custoMensalUsd, 0);

    // Mostra imediatamente a fatura importada: o total exibido é o total
    // deste arquivo, sem itens de demonstração e sem somar faturas antigas.
    setRecursos(itens);
    setFiltro("TODOS");
    if (fileRef.current) fileRef.current.value = "";

    if (!user) {
      return setMensagem({
        tipo: "warn",
        texto: `${itens.length} itens auditados de "${file.name}" — total ${usd(totalAuditado)}. Faça login para salvar esta auditoria.`,
      });
    }

    // Substitui a auditoria CSV anterior salva, para recarregar a página
    // não somar esta fatura com importações antigas.
    const { error: erroLimpeza } = await supabase
      .from("finops_resources")
      .delete()
      .eq("user_id", user.id)
      .eq("origem", "CSV_IMPORT");
    if (erroLimpeza) {
      return setMensagem({
        tipo: "warn",
        texto: `${itens.length} itens auditados de "${file.name}" — total ${usd(totalAuditado)}. A auditoria está na tela, mas não foi salva: ${erroLimpeza.message}`,
      });
    }

    const rows = itens.map((i) => ({
      user_id: user.id,
      resource_code: i.code,
      provedor: i.provedor,
      servico: i.servico,
      squad: i.squad,
      modelo_cobranca: i.modeloCobranca,
      custo_mensal_usd: i.custoMensalUsd,
      economia_potencial_usd: i.economiaPotencialUsd,
      recomendacao: i.recomendacao,
      origem: "CSV_IMPORT",
    }));
    const { data, error: erroInsert } = await supabase
      .from("finops_resources")
      .insert(rows)
      .select();
    if (erroInsert) {
      return setMensagem({
        tipo: "warn",
        texto: `${itens.length} itens auditados de "${file.name}" — total ${usd(totalAuditado)}. A auditoria está na tela, mas não foi salva: ${erroInsert.message}`,
      });
    }

    if (data?.length) {
      setRecursos(
        data.map((r) => ({
          id: r.id,
          provedor: r.provedor,
          servico: r.servico,
          squad: r.squad,
          modeloCobranca: r.modelo_cobranca,
          custoMensalUsd: Number(r.custo_mensal_usd),
          economiaPotencialUsd: Number(r.economia_potencial_usd),
          recomendacao: r.recomendacao,
          otimizado: r.otimizado,
          origem: r.origem,
        })),
      );
    }
    setMensagem({
      tipo: "ok",
      texto: `${itens.length} itens importados e auditados de "${file.name}" — total ${usd(totalAuditado)}.`,
    });
  }

  function baixarExemploCSV() {
    const csv =
      "CloudProvider;ServiceName;UnblendedCost\nAWS;Amazon EC2 Production;1850.50\nAWS;Amazon RDS Postgres;940.00\nGCP;BigQuery Analytics;620.00\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }),
    );
    a.download = "Modelo_Fatura_Aegis.csv";
    a.click();
  }

  async function adicionarManual(e) {
    e.preventDefault();
    const val = parseFloat(String(custoManual).replace(",", "."));
    if (!servManual.trim() || isNaN(val) || val <= 0) return;
    const an = analisarRecomendacao(provManual, servManual);
    const novo = {
      id: `FIN-${Date.now()}`,
      provedor: provManual,
      servico: servManual.trim(),
      squad: "Cloud Ops",
      modeloCobranca: "Auditado Manualmente",
      custoMensalUsd: val,
      economiaPotencialUsd: Number((val * an.pct).toFixed(2)),
      recomendacao: an.texto,
      otimizado: false,
      origem: "MANUAL",
    };
    if (user) {
      const { data } = await supabase
        .from("finops_resources")
        .insert({
          user_id: user.id,
          resource_code: novo.id,
          provedor: novo.provedor,
          servico: novo.servico,
          squad: novo.squad,
          modelo_cobranca: novo.modeloCobranca,
          custo_mensal_usd: novo.custoMensalUsd,
          economia_potencial_usd: novo.economiaPotencialUsd,
          recomendacao: novo.recomendacao,
          origem: "MANUAL",
        })
        .select()
        .single();
      if (data) novo.id = data.id;
    }
    setRecursos((prev) => [novo, ...prev.filter((p) => p.origem !== "DEMO")]);
    setServManual("");
    setCustoManual("");
  }

  async function aprovar(id) {
    setRecursos((prev) =>
      prev.map((i) => (i.id === id ? { ...i, otimizado: true } : i)),
    );
    if (
      user &&
      !String(id).startsWith("FIN-") &&
      !String(id).startsWith("CSV-")
    ) {
      await supabase
        .from("finops_resources")
        .update({ otimizado: true })
        .eq("id", id);
    }
  }
  const box = {
    padding: "18px",
    borderRadius: "14px",
    background: "#0f172a",
    border: "1px solid #1e293b",
  };
  const inp = {
    padding: "10px",
    borderRadius: "8px",
    border: "1px solid #334155",
    background: "#050811",
    color: "#fff",
  };

  return (
    <div style={{ fontVariantNumeric: "tabular-nums" }}>
      <div
        style={{
          ...box,
          background:
            "linear-gradient(135deg, #0b1120 0%, #0f172a 60%, #0c4a6e 100%)",
          marginBottom: "20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 800,
              padding: "4px 10px",
              borderRadius: "999px",
              background:
                conexoesAutoAtivas > 0
                  ? "rgba(16, 185, 129, 0.18)"
                  : "rgba(56, 189, 248, 0.15)",
              color: conexoesAutoAtivas > 0 ? "#34d399" : "#38bdf8",
              border:
                conexoesAutoAtivas > 0
                  ? "1px solid #10b981"
                  : "1px solid #38bdf8",
            }}
          >
            {conexoesAutoAtivas > 0
              ? `● PRONTO PARA ATIVAR SINCRONIZAÇÃO SOMENTE LEITURA (${conexoesAutoAtivas})`
              : "○ AUDITORIA VIA FATURA (.CSV) • INTEGRAÇÃO READ-ONLY DISPONÍVEL"}
          </span>
          <h2
            style={{
              margin: "6px 0 2px",
              fontSize: "20px",
              fontWeight: 800,
              color: "#f8fafc",
            }}
          >
            Governança FinOps & Otimização Multi-Cloud
          </h2>
          <div style={{ fontSize: "12px", color: "#cbd5e1" }}>
            {user
              ? `Workspace ativo: ${user.email}`
              : "Modo visitante (faça login para salvar faturas e credenciais Read-Only)"}
          </div>
        </div>

        <div
          style={{
            padding: "8px 12px",
            borderRadius: "8px",
            background: "#050811",
            border: "1px solid #1e293b",
            fontSize: "12px",
          }}
        >
          USD/BRL:{" "}
          <strong style={{ color: "#34d399" }}>R$ {cotacao.toFixed(4)}</strong>
        </div>
      </div>

      {mensagem && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: "10px",
            marginBottom: "16px",
            background: "#0f172a",
            border: "1px solid #38bdf8",
            color: "#f8fafc",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: "13px" }}>{mensagem.texto}</span>
          <button
            type="button"
            onClick={() => setMensagem(null)}
            style={{
              background: "none",
              border: "none",
              color: "#94a3b8",
              cursor: "pointer",
              fontWeight: 700,
            }}
          >
            ✕
          </button>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "14px",
          marginBottom: "20px",
        }}
      >
        <div style={box}>
          <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700 }}>
            RUN-RATE MENSAL
          </div>
          <div
            style={{
              fontSize: "24px",
              fontWeight: 800,
              color: "#38bdf8",
              marginTop: "4px",
            }}
          >
            {usd(liquido)}
          </div>
          <div style={{ fontSize: "12px", color: "#cbd5e1" }}>
            {brl(liquido)}/mês
          </div>
        </div>
        <div style={box}>
          <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700 }}>
            ECONOMIA ESTIMADA (APROVADA)
          </div>
          <div
            style={{
              fontSize: "24px",
              fontWeight: 800,
              color: "#10b981",
              marginTop: "4px",
            }}
          >
            {usd(econReal)}/mês
          </div>
          <div style={{ fontSize: "12px", color: "#6ee7b7" }}>
            Projeção anual estimada: {usd(econReal * 12)}
          </div>
        </div>
        <div style={box}>
          <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700 }}>
            ECONOMIA ESTIMADA (EM ABERTO)
          </div>
          <div
            style={{
              fontSize: "24px",
              fontWeight: 800,
              color: "#facc15",
              marginTop: "4px",
            }}
          >
            {usd(econPend)}
          </div>
          <div style={{ fontSize: "12px", color: "#fde047" }}>
            Baseado em benchmarks FinOps
          </div>
        </div>
        <div style={box}>
          <div style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700 }}>
            ORÇAMENTO ({pctBudget.toFixed(0)}%)
          </div>
          <input
            type="number"
            value={orcamento}
            onChange={(e) => setOrcamento(Number(e.target.value))}
            style={{ ...inp, width: "100%", marginTop: "6px", padding: "6px" }}
          />
        </div>
      </div>

      <section style={{ ...box, marginBottom: "20px" }}>
        <div
          style={{
            display: "flex",
            gap: "8px",
            flexWrap: "wrap",
            borderBottom: "1px solid #1e293b",
            paddingBottom: "12px",
            marginBottom: "16px",
          }}
        >
          {[
            { id: "CSV", label: "1. Importar Fatura Real (.CSV)" },
            {
              id: "CLOUD",
              label: "2. Integração Read-Only (Pronta para Ativar)",
            },
            { id: "MANUAL", label: "3. Lançamento Manual" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAba(t.id)}
              style={{
                padding: "8px 14px",
                borderRadius: "8px",
                border: "none",
                background: aba === t.id ? "#38bdf8" : "#1e293b",
                color: aba === t.id ? "#050811" : "#cbd5e1",
                fontWeight: 800,
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {aba === "CSV" && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <div>
              <div
                style={{
                  fontSize: "13.5px",
                  fontWeight: 700,
                  color: "#f8fafc",
                }}
              >
                Auditoria Real Imediata via Fatura (.CSV)
              </div>
              <div style={{ fontSize: "12px", color: "#94a3b8" }}>
                Importe relatórios AWS Cost Explorer, GCP Billing ou Azure para
                calcular oportunidades estimadas na hora.
              </div>
            </div>
            <div style={{ display: "flex", gap: "10px" }}>
              <button
                type="button"
                onClick={baixarExemploCSV}
                style={{
                  ...inp,
                  cursor: "pointer",
                  fontWeight: 700,
                  fontSize: "12px",
                }}
              >
                Baixar CSV Exemplo
              </button>
              <label
                style={{
                  padding: "10px 16px",
                  borderRadius: "8px",
                  background: "#10b981",
                  color: "#050811",
                  fontWeight: 800,
                  fontSize: "12.5px",
                  cursor: "pointer",
                }}
              >
                Selecionar .CSV
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv"
                  onChange={importarCSV}
                  style={{ display: "none" }}
                />
              </label>
            </div>
          </div>
        )}
        {aba === "CLOUD" && (
          <div>
            <div
              style={{
                padding: "14px",
                borderRadius: "10px",
                background: "#050811",
                border: "1px solid rgba(56, 189, 248, 0.25)",
                marginBottom: "14px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: "13px",
                    fontWeight: 800,
                    color: "#38bdf8",
                  }}
                >
                  Credencial Somente Leitura (Read-Only) Pronta para Ativação
                </div>
                <div style={{ fontSize: "12px", color: "#94a3b8" }}>
                  Cadastre o identificador Read-Only da AWS, GCP ou Azure. A
                  estrutura já fica salva e pronta para ativar a sincronização
                  automática via API.
                </div>
              </div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  cursor: "pointer",
                  fontSize: "12.5px",
                  fontWeight: 700,
                  color: ativarAutoNoCadastro ? "#34d399" : "#94a3b8",
                }}
              >
                <input
                  type="checkbox"
                  checked={ativarAutoNoCadastro}
                  onChange={(e) => setAtivarAutoNoCadastro(e.target.checked)}
                  style={{
                    width: "16px",
                    height: "16px",
                    accentColor: "#10b981",
                  }}
                />
                Deixar pronta para ativar sincronização
              </label>
            </div>

            <form
              onSubmit={conectarCloud}
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                gap: "10px",
              }}
            >
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                style={inp}
              >
                <option value="AWS">AWS (IAM Role ARN Read-Only)</option>
                <option value="GCP">Google Cloud (Billing ID)</option>
                <option value="Azure">Azure (Subscription ID)</option>
                <option value="OpenAI / Gemini">
                  OpenAI / Gemini (Org ID)
                </option>
              </select>
              <input
                type="text"
                placeholder="Nome da Conta / Empresa"
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                required
                style={inp}
              />
              <input
                type="text"
                placeholder="ARN / ID Somente Leitura"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                style={inp}
              />
              <input
                type="text"
                placeholder="Região (sa-east-1)"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                style={inp}
              />
              <button
                type="submit"
                style={{
                  padding: "10px 16px",
                  borderRadius: "8px",
                  border: "none",
                  background: "#38bdf8",
                  color: "#050811",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                + Salvar Credencial Read-Only
              </button>
            </form>

            {conexoes.length > 0 && (
              <div
                style={{
                  marginTop: "16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                {conexoes.map((c) => {
                  const ativo = Boolean(c.auto_sync_enabled);
                  const carregando = sincronizandoId === c.id;
                  return (
                    <div
                      key={c.id}
                      style={{
                        padding: "14px 16px",
                        borderRadius: "10px",
                        background: "#050811",
                        border: ativo
                          ? "1px solid #10b981"
                          : "1px solid #1e293b",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "12px",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          <strong
                            style={{ color: "#38bdf8", fontSize: "13px" }}
                          >
                            [{c.provider}]
                          </strong>
                          <strong
                            style={{ color: "#f8fafc", fontSize: "14px" }}
                          >
                            {c.account_alias}
                          </strong>
                          <span
                            style={{
                              fontSize: "10.5px",
                              fontWeight: 800,
                              padding: "2px 8px",
                              borderRadius: "999px",
                              background: ativo
                                ? "rgba(16, 185, 129, 0.18)"
                                : "rgba(148, 163, 184, 0.15)",
                              color: ativo ? "#34d399" : "#94a3b8",
                            }}
                          >
                            {ativo
                              ? "● PRONTO PARA ATIVAR SINCRONIZAÇÃO SOMENTE LEITURA"
                              : "○ SINCRONIZAÇÃO DESATIVADA (USANDO CSV)"}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: "11.5px",
                            color: "#94a3b8",
                            marginTop: "4px",
                            fontFamily: "monospace",
                          }}
                        >
                          {c.account_identifier} • Região: {c.region}
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: "8px",
                          alignItems: "center",
                          flexWrap: "wrap",
                        }}
                      >
                        {ativo && (
                          <button
                            type="button"
                            disabled={carregando}
                            onClick={() => handleSincronizarAgora(c)}
                            style={{
                              padding: "7px 12px",
                              borderRadius: "8px",
                              border: "1px solid #38bdf8",
                              background: "rgba(56, 189, 248, 0.14)",
                              color: "#7dd3fc",
                              fontSize: "11.5px",
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            {carregando
                              ? "Verificando..."
                              : "↻ Testar Endpoint API"}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={carregando}
                          onClick={() => handleToggleAutomatico(c)}
                          style={{
                            padding: "7px 14px",
                            borderRadius: "8px",
                            border: "none",
                            background: ativo
                              ? "rgba(244, 63, 94, 0.18)"
                              : "#10b981",
                            color: ativo ? "#fda4af" : "#050811",
                            fontSize: "11.5px",
                            fontWeight: 800,
                            cursor: "pointer",
                          }}
                        >
                          {ativo
                            ? "Desativar Sync"
                            : "⚡ Preparar Sync Read-Only"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await supabase
                              .from("cloud_connections")
                              .delete()
                              .eq("id", c.id);
                            setConexoes(conexoes.filter((x) => x.id !== c.id));
                          }}
                          style={{
                            color: "#94a3b8",
                            background: "none",
                            border: "1px solid #334155",
                            padding: "7px 10px",
                            borderRadius: "8px",
                            fontSize: "11.5px",
                            cursor: "pointer",
                          }}
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {aba === "MANUAL" && (
          <form
            onSubmit={adicionarManual}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "10px",
            }}
          >
            <select
              value={provManual}
              onChange={(e) => setProvManual(e.target.value)}
              style={inp}
            >
              <option>AWS</option>
              <option>GCP</option>
              <option>Azure</option>
              <option>OpenAI / Gemini</option>
            </select>
            <input
              type="text"
              placeholder="Nome do serviço"
              value={servManual}
              onChange={(e) => setServManual(e.target.value)}
              required
              style={inp}
            />
            <input
              type="number"
              step="0.01"
              placeholder="Custo mensal (USD)"
              value={custoManual}
              onChange={(e) => setCustoManual(e.target.value)}
              required
              style={inp}
            />
            <button
              type="submit"
              style={{
                padding: "10px 16px",
                borderRadius: "8px",
                border: "none",
                background: "#38bdf8",
                color: "#050811",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              + Auditar
            </button>
          </form>
        )}
      </section>

      <div
        style={{
          display: "flex",
          gap: "8px",
          flexWrap: "wrap",
          marginBottom: "14px",
        }}
      >
        {["TODOS", ...new Set(recursos.map((r) => r.provedor))].map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setFiltro(p)}
            style={{
              padding: "6px 12px",
              borderRadius: "20px",
              border: filtro === p ? "1px solid #38bdf8" : "1px solid #334155",
              background: "#0f172a",
              color: filtro === p ? "#fff" : "#94a3b8",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {p}
          </button>
        ))}
      </div>

      {recursos.length === 0 && (
        <div
          style={{
            ...box,
            marginBottom: "12px",
            textAlign: "center",
            color: "#94a3b8",
            fontSize: "13px",
          }}
        >
          Nenhuma fatura importada ainda. Importe um CSV da AWS, Google Cloud
          ou Azure para auditar o custo real em reais.
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {recursos
          .filter((r) => filtro === "TODOS" || r.provedor === filtro)
          .map((r) => {
            const val = r.otimizado
              ? r.custoMensalUsd - r.economiaPotencialUsd
              : r.custoMensalUsd;
            return (
              <div
                key={r.id}
                style={{
                  ...box,
                  borderColor: r.otimizado ? "#10b981" : "#1e293b",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                }}
              >
                <div style={{ maxWidth: "700px" }}>
                  <div>
                    <strong style={{ color: "#38bdf8" }}>[{r.provedor}]</strong>{" "}
                    <strong style={{ color: "#f8fafc" }}>{r.servico}</strong>
                  </div>
                  <div
                    style={{
                      fontSize: "12.5px",
                      color: "#cbd5e1",
                      marginTop: "4px",
                    }}
                  >
                    {r.recomendacao}
                  </div>
                  <div
                    style={{
                      fontSize: "12px",
                      color: "#94a3b8",
                      marginTop: "4px",
                    }}
                  >
                    Custo apurado:{" "}
                    <strong style={{ color: "#fff" }}>{usd(val)}</strong> (
                    {brl(val)}) •{" "}
                    <span style={{ color: "#10b981" }}>
                      Economia estimada: {usd(r.economiaPotencialUsd)}/mês
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={r.otimizado}
                  onClick={() => aprovar(r.id)}
                  style={{
                    padding: "10px 16px",
                    borderRadius: "8px",
                    border: "none",
                    background: r.otimizado ? "#1e293b" : "#10b981",
                    color: r.otimizado ? "#34d399" : "#050811",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {r.otimizado ? "✓ Plano Aprovado" : "Aprovar Estimativa"}
                </button>
              </div>
            );
          })}
      </div>
    </div>
  );
}
