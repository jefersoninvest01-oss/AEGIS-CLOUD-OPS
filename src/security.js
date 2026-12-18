// Camada de segurança do front-end (defesa em profundidade).
// NÃO substitui RLS/validação no servidor: Supabase Auth + RLS continuam
// sendo a barreira real. Aqui bloqueamos entrada inválida/abusiva cedo.

const HOSTS_BLOQUEADOS = new Set(["localhost", "metadata.google.internal"])

function ipPrivado(host) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!m) return host === "::1" || host.startsWith("[::1") || host.startsWith("fe80:") || host.startsWith("fc") && host.includes(":")
  const [a, b] = [Number(m[1]), Number(m[2])]
  return (
    a === 10 || a === 127 || a === 0 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) || // link-local / metadata cloud
    (a === 100 && b >= 64 && b <= 127)
  )
}

// Valida URL de endpoint/webhook: só http(s) público, sem credencial embutida,
// sem localhost/IP privado (anti-SSRF no cadastro e no diagnóstico).
export function validarUrlPublica(entrada, { somenteHttps = false } = {}) {
  let texto = String(entrada || "").trim()
  if (!texto) throw new Error("Informe a URL.")
  if (texto.length > 2048) throw new Error("URL muito longa.")
  if (!/^https?:\/\//i.test(texto)) texto = `https://${texto}`
  let url
  try { url = new URL(texto) } catch { throw new Error("URL inválida. Confira o endereço e tente de novo.") }
  if (somenteHttps && url.protocol !== "https:") throw new Error("A URL de alerta precisa começar com https://")
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Use uma URL http:// ou https://")
  if (url.username || url.password) throw new Error("Não inclua usuário/senha na URL.")
  const host = url.hostname.toLowerCase()
  if (!host.includes(".") || HOSTS_BLOQUEADOS.has(host) || host.endsWith(".local") || host.endsWith(".internal") || ipPrivado(host)) {
    throw new Error("Use um endereço público válido (sem localhost ou IP interno).")
  }
  return url.toString()
}

export function limparTexto(valor, max = 200) {
  return String(valor || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max)
}

export function emailValido(email) {
  const e = String(email || "").trim()
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)
}

// Rate-limit local complementar (o limite real é do Supabase Auth/servidor).
// Trava rajadas no mesmo navegador: login/cadastro e formulários públicos.
export function verificarRateLimit(chave, maxTentativas, janelaMs) {
  try {
    const agora = Date.now()
    const bruto = JSON.parse(localStorage.getItem(`aegis_rl_${chave}`) || "[]")
    const recentes = bruto.filter((t) => agora - t < janelaMs)
    if (recentes.length >= maxTentativas) {
      const esperaSeg = Math.ceil((janelaMs - (agora - recentes[0])) / 1000)
      return { ok: false, esperaSeg }
    }
    recentes.push(agora)
    localStorage.setItem(`aegis_rl_${chave}`, JSON.stringify(recentes))
    return { ok: true, esperaSeg: 0 }
  } catch {
    return { ok: true, esperaSeg: 0 }
  }
}
