import { useState, useEffect, useCallback } from "react"
import { supabase, supabaseConfigurado } from "./supabaseClient"
import { limparTexto, validarUrlPublica } from "./security"

const CHAVE_STORAGE = "aegis_cloud_ops_monitors_v1"
const URL_AWESOMEAPI_ANTIGA = "https://awesomeapi.com.br"
const URL_AWESOMEAPI_PTAX = "https://economia.awesomeapi.com.br/json/last/USD-BRL"

const MONITORES_PADRAO = [
  {
    id: "MON-101",
    nome: "API Banco Central (PTAX / Câmbio)",
    url: URL_AWESOMEAPI_PTAX,
    categoria: "API Financeira",
    slaAlvo: 99.95,
    limiteMs: 600,
    sslValido: true,
    status: "PENDING",
    latenciaAtual: 0,
    checksTotais: 0,
    checksSucesso: 0,
    historico: [],
    ultimaVerificacao: "Aguardando verificação",
  },
  {
    id: "MON-102",
    nome: "Gateway Pagamentos & Checkout Web",
    url: "https://github.com",
    categoria: "Checkout / Webhook",
    slaAlvo: 99.9,
    limiteMs: 500,
    sslValido: true,
    status: "PENDING",
    latenciaAtual: 0,
    checksTotais: 0,
    checksSucesso: 0,
    historico: [],
    ultimaVerificacao: "Aguardando verificação",
  },
]

export function useEndpointMonitor(usuario = null) {
    const [monitores, setMonitores] = useState(MONITORES_PADRAO)
    const [incidentes, setIncidentes] = useState([])
    const [auditando, setAuditando] = useState(false)
    const [autoScan, setAutoScan] = useState(true)
    const [monitorError, setMonitorError] = useState("")
    const cloudUser = Boolean(supabaseConfigurado && usuario?.id && usuario.id !== "demo-local")

    const testarEndpointReal = useCallback(async (monitor) => {
        const inicio = performance.now()
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 8000)

        try {
            await fetch(monitor.url, {
                method: "GET",
                mode: "no-cors",
                cache: "no-store",
                signal: controller.signal,
            })
            clearTimeout(timeout)
            const fim = performance.now()
            const latenciaMs = Math.max(12, Math.round(fim - inicio))
            const isLento = latenciaMs > monitor.limiteMs
            const isHttps = monitor.url.trim().toLowerCase().startsWith("https://")

            return {
                ...monitor,
                status: isLento ? "DEGRADED" : "ONLINE",
                sslValido: isHttps,
                latenciaAtual: latenciaMs,
                checksTotais: (monitor.checksTotais || 0) + 1,
                checksSucesso: (monitor.checksSucesso || 0) + 1,
                historico: [...(monitor.historico || []).slice(-7), latenciaMs],
                ultimaVerificacao: new Date().toLocaleTimeString("pt-BR"),
            }
        } catch {
            clearTimeout(timeout)
            return {
                ...monitor,
                status: "OFFLINE",
                latenciaAtual: 0,
                checksTotais: (monitor.checksTotais || 0) + 1,
                historico: [...(monitor.historico || []).slice(-7), 0],
                ultimaVerificacao: new Date().toLocaleTimeString("pt-BR"),
            }
        }
    }, [])

    const aplicarLogsCloud = useCallback(async (endpoints) => {
        if (endpoints.length === 0) return []

        const { data: logs, error } = await supabase
            .from("monitor_logs")
            .select("endpoint_id, status_code, latencia_ms, online, erro_detalhe, verificado_em")
            .in("endpoint_id", endpoints.map((endpoint) => endpoint.id))
            .order("verificado_em", { ascending: false })
            .limit(Math.min(endpoints.length * 8, 1000))

        if (error) throw error

        const logsPorEndpoint = new Map()
        for (const log of logs || []) {
            const registros = logsPorEndpoint.get(log.endpoint_id) || []
            if (registros.length < 8) registros.push(log)
            logsPorEndpoint.set(log.endpoint_id, registros)
        }

        return endpoints.map((endpoint) => {
            const registrosRecentes = logsPorEndpoint.get(endpoint.id) || []
            const ultimoLog = registrosRecentes[0]
            if (!ultimoLog) {
                return {
                    ...endpoint,
                    status: "PENDING",
                    statusCode: null,
                    errorDetail: null,
                    latenciaAtual: 0,
                    checksTotais: 0,
                    checksSucesso: 0,
                    historico: [],
                    ultimaVerificacao: "Aguardando primeira verificação",
                }
            }

            const latenciaAtual = Number(ultimoLog.latencia_ms || 0)
            const limiteMs = Number(endpoint.limiteMs || 700)
            const status = !ultimoLog.online
                ? "OFFLINE"
                : latenciaAtual > limiteMs
                  ? "DEGRADED"
                  : "ONLINE"

            return {
                ...endpoint,
                status,
                statusCode: ultimoLog.status_code,
                errorDetail: ultimoLog.erro_detalhe,
                latenciaAtual,
                checksTotais: registrosRecentes.length,
                checksSucesso: registrosRecentes.filter((log) => log.online).length,
                historico: registrosRecentes
                    .slice()
                    .reverse()
                    .map((log) => Number(log.online ? log.latencia_ms || 0 : 0)),
                ultimaVerificacao: new Date(ultimoLog.verificado_em).toLocaleString("pt-BR"),
            }
        })
    }, [])

    const sincronizarIncidentes = useCallback((resultados) => {
        resultados.forEach((monitor) => {
            if (monitor.status === "OFFLINE" || monitor.status === "DEGRADED") {
                setIncidentes((prev) => {
                    const jaExiste = prev.some((incidente) => incidente.monitorId === monitor.id && !incidente.resolvido)
                    if (jaExiste) return prev
                    return [
                        {
                            id: `INC-${monitor.id}-${Date.now().toString().slice(-5)}`,
                            monitorId: monitor.id,
                            nome: monitor.nome,
                            url: monitor.url,
                            tipo: monitor.status === "OFFLINE"
                                ? `Indisponibilidade HTTP${monitor.statusCode ? ` (${monitor.statusCode})` : ""}`
                                : `Latência Alta (${monitor.latenciaAtual}ms > ${monitor.limiteMs}ms)`,
                            hora: monitor.ultimaVerificacao,
                            resolvido: false,
                        },
                        ...prev,
                    ]
                })
            } else if (monitor.status === "ONLINE") {
                setIncidentes((prev) =>
                    prev.map((incidente) =>
                        incidente.monitorId === monitor.id && !incidente.resolvido
                            ? { ...incidente, resolvido: true }
                            : incidente
                    )
                )
            }
        })
    }, [])

    useEffect(() => {
        async function carregarDoBanco() {
            if (cloudUser) {
                setMonitores([])
                const { data, error } = await supabase
                    .from("endpoints")
                    .select("*")
                    .order("criado_em", { ascending: false })

                if (error) {
                    setMonitorError(`Não foi possível carregar endpoints do Supabase: ${error.message}`)
                    return
                }

                const mapeados = (data || []).map((row) => ({
                        id: row.id,
                        nome: row.nome,
                        url: row.url === URL_AWESOMEAPI_ANTIGA ? URL_AWESOMEAPI_PTAX : row.url,
                        categoria: row.categoria,
                        slaAlvo: Number(row.sla_alvo || 99.9),
                        limiteMs: Number(row.limite_ms || 700),
                        alertWebhookUrl: row.alert_webhook_url || "",
                        alertEmailEnabled: row.alert_email_enabled !== false,
                        sslValido: row.url.startsWith("https://"),
                        status: "ONLINE",
                        latenciaAtual: 120,
                        checksTotais: 1,
                        checksSucesso: 1,
                        historico: row.historico || [],
                        ultimaVerificacao: "Sincronizado Nuvem",
                }))
                try {
                    const atualizados = await aplicarLogsCloud(mapeados)
                    setMonitores(atualizados)
                    setMonitorError("")
                    sincronizarIncidentes(atualizados)
                } catch (logError) {
                    setMonitores(mapeados.map((monitor) => ({
                        ...monitor,
                        status: "PENDING",
                        latenciaAtual: 0,
                        checksTotais: 0,
                        checksSucesso: 0,
                        historico: [],
                        ultimaVerificacao: "Aguardando logs do monitor",
                    })))
                    setMonitorError(`Não foi possível carregar monitor_logs. Aplique a migração SQL e confira o acesso: ${logError.message}`)
                }
                return
            }
            try {
                const salvo = localStorage.getItem(CHAVE_STORAGE)
                if (salvo) {
                  const monitoresSalvos = JSON.parse(salvo)
                  const migracaoNecessaria = monitoresSalvos.some(
                    (monitor) => monitor.url === URL_AWESOMEAPI_ANTIGA
                  )
                  const monitoresCarregados = migracaoNecessaria
                    ? await Promise.all(
                        monitoresSalvos.map((monitor) =>
                          monitor.url === URL_AWESOMEAPI_ANTIGA
                            ? testarEndpointReal({ ...monitor, url: URL_AWESOMEAPI_PTAX })
                            : monitor
                        )
                      )
                    : monitoresSalvos

                  setMonitores(monitoresCarregados)
                  setMonitorError("")
                  if (migracaoNecessaria) {
                    localStorage.setItem(CHAVE_STORAGE, JSON.stringify(monitoresCarregados))
                  }
                }
            } catch {
                // fallback
            }
        }
        carregarDoBanco()
    }, [usuario, cloudUser, testarEndpointReal, aplicarLogsCloud, sincronizarIncidentes])

    const auditarTodos = useCallback(async () => {
        setAuditando(true)
        if (cloudUser) {
            try {
                const atualizados = await aplicarLogsCloud(monitores)
                setMonitores(atualizados)
                setMonitorError("")
                sincronizarIncidentes(atualizados)
            } catch (error) {
                setMonitorError(`Não foi possível atualizar os logs do monitor: ${error.message}`)
            } finally {
                setAuditando(false)
            }
            return
        }

        const atualizados = await Promise.all(monitores.map((m) => testarEndpointReal(m)))

        sincronizarIncidentes(atualizados)
        setMonitores(atualizados)
        setAuditando(false)
    }, [monitores, testarEndpointReal, cloudUser, aplicarLogsCloud, sincronizarIncidentes])

    useEffect(() => {
        if (!autoScan) return
        const interval = setInterval(() => auditarTodos(), 30000)
        return () => clearInterval(interval)
    }, [autoScan, auditarTodos])

    async function adicionarMonitor({ nome, url, categoria, limiteMs, slaAlvo, alertWebhookUrl, alertEmailEnabled = true }) {
        const urlFormatada = validarUrlPublica(url)
        const webhookBruto = String(alertWebhookUrl || "").trim()
        const webhook = webhookBruto ? validarUrlPublica(webhookBruto, { somenteHttps: true }) : ""
        const nomeLimpo = limparTexto(nome, 120)
        if (!nomeLimpo) throw new Error("Informe o nome do monitor.")
        const limiteSeguro = Math.min(30000, Math.max(100, Number(limiteMs) || 700))
        const slaSeguro = Math.min(100, Math.max(90, Number(slaAlvo) || 99.9))

        let idGerado = `MON-${Math.floor(100 + Math.random() * 899)}`

        if (cloudUser) {
            const { data, error } = await supabase
                .from("endpoints")
                .insert({
                    user_id: usuario.id,
                    nome: nomeLimpo,
                    url: urlFormatada,
                    categoria: limparTexto(categoria, 60) || "Site / Checkout",
                    sla_alvo: slaSeguro,
                    limite_ms: limiteSeguro,
                    alert_webhook_url: webhook || null,
                    alert_email_enabled: alertEmailEnabled !== false,
                })
                .select()
                .single()

            if (error && /alert_email_enabled/.test(error.message || "")) {
                const retry = await supabase.from("endpoints").insert({ user_id: usuario.id, nome: nomeLimpo, url: urlFormatada, categoria: limparTexto(categoria, 60) || "Site / Checkout", sla_alvo: slaSeguro, limite_ms: limiteSeguro, alert_webhook_url: webhook || null }).select().single()
                if (retry.error) throw retry.error
                if (retry.data?.id) idGerado = retry.data.id
            } else if (error) throw error
            if (data?.id) idGerado = data.id
        }

        const novoBase = {
            id: idGerado,
            nome: nomeLimpo,
            url: urlFormatada,
            categoria: limparTexto(categoria, 60) || "Site / Checkout",
            slaAlvo: slaSeguro,
            limiteMs: limiteSeguro,
            alertWebhookUrl: webhook,
            alertEmailEnabled: alertEmailEnabled !== false,
            sslValido: urlFormatada.startsWith("https://"),
            status: "ONLINE",
            latenciaAtual: 0,
            checksTotais: 0,
            checksSucesso: 0,
            historico: [],
            ultimaVerificacao: cloudUser ? "Aguardando verificação na nuvem" : "Testando...",
        }

        if (cloudUser) {
            const pendente = { ...novoBase, status: "PENDING" }
            setMonitores((prev) => [pendente, ...prev])
            return pendente
        }

        const testado = await testarEndpointReal(novoBase)
        setMonitores((prev) => {
            const lista = [testado, ...prev]
            try {
                localStorage.setItem(CHAVE_STORAGE, JSON.stringify(lista))
            } catch {
                // ignora
            }
            return lista
        })
        return testado
    }

    async function removerMonitor(id) {
        if (cloudUser) {
            const { error } = await supabase.from("endpoints").delete().eq("id", id)
            if (error && /alert_email_enabled/.test(error.message || "")) {
                const retry = await supabase.from("endpoints").insert({ user_id: usuario.id, nome: nomeLimpo, url: urlFormatada, categoria: limparTexto(categoria, 60) || "Site / Checkout", sla_alvo: slaSeguro, limite_ms: limiteSeguro, alert_webhook_url: webhook || null }).select().single()
                if (retry.error) throw retry.error
                if (retry.data?.id) idGerado = retry.data.id
            } else if (error) throw error
        }
        setMonitores((prev) => {
            const lista = prev.filter((m) => m.id !== id)
            try {
                localStorage.setItem(CHAVE_STORAGE, JSON.stringify(lista))
            } catch {
                // ignora
            }
            return lista
        })
    }

    function resolverIncidente(idInc) {
        setIncidentes((prev) =>
            prev.map((inc) => (inc.id === idInc ? { ...inc, resolvido: true } : inc))
        )
    }

    const totalMonitores = monitores.length
    const onlineCount = monitores.filter((m) => m.status === "ONLINE").length
    const degradadosCount = monitores.filter((m) => m.status === "DEGRADED").length
    const offlineCount = monitores.filter((m) => m.status === "OFFLINE").length

    const latenciaMediaGlobal =
        totalMonitores > 0
            ? Math.round(monitores.reduce((acc, m) => acc + (m.latenciaAtual || 0), 0) / totalMonitores)
            : 0

    const slaMedioGlobal =
        totalMonitores > 0
            ? (
                monitores.reduce((acc, m) => {
                    const pct = m.checksTotais > 0 ? (m.checksSucesso / m.checksTotais) * 100 : 0
                    return acc + pct
                }, 0) / totalMonitores
            ).toFixed(3)
            : "0.000"

    return {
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
    }
}
