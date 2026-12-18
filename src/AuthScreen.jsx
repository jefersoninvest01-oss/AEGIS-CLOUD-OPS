import { useState } from "react"
import { supabase, supabaseConfigurado } from "./supabaseClient"
import { emailValido, limparTexto, verificarRateLimit } from "./security"

export default function AuthScreen({ onAutenticado, onVoltar }) {
  const [modo, setModo] = useState("login")
  const [empresa, setEmpresa] = useState("")
  const [email, setEmail] = useState("")
  const [senha, setSenha] = useState("")
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState("")
  const [aviso, setAviso] = useState("")

  async function handleSubmit(e) {
    e.preventDefault()
    setErro("")
    setAviso("")

    const emailLimpo = email.trim().toLowerCase()
    if (!emailValido(emailLimpo)) { setErro("Informe um e-mail válido."); return }
    if (senha.length < 6 || senha.length > 128) { setErro("A senha deve ter entre 6 e 128 caracteres."); return }
    const limite = verificarRateLimit(modo === "cadastro" ? "cadastro" : "login", modo === "cadastro" ? 3 : 8, 10 * 60 * 1000)
    if (!limite.ok) { setErro(`Muitas tentativas. Aguarde ${limite.esperaSeg}s e tente de novo.`); return }

    if (!supabaseConfigurado) {
      onAutenticado({
        id: "demo-local",
        email: email || "gestor@empresa.com.br",
        empresa: empresa || "Empresa Demonstração",
      })
      return
    }

    setCarregando(true)
    try {
      if (modo === "cadastro") {
        const { data, error } = await supabase.auth.signUp({
          email: emailLimpo,
          password: senha,
          options: { data: { empresa_nome: limparTexto(empresa, 120) } },
        })
        if (error) throw error
        if (data?.session) {
          onAutenticado({ id: data.user.id, email: data.user.email, empresa: limparTexto(empresa, 120) })
        } else {
          setAviso("Conta criada! Verifique seu e-mail para confirmar ou faça login.")
          setModo("login")
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: emailLimpo, password: senha })
        if (error) throw error
        onAutenticado({
          id: data.user.id,
          email: data.user.email,
          empresa: data.user.user_metadata?.empresa_nome || data.user.email,
        })
      }
    } catch (err) {
      setErro(
        err.message === "Failed to fetch"
          ? "Não foi possível conectar ao Supabase. Confira a Project URL no .env e a conexão do projeto."
          : err.message || "Falha na autenticação. Verifique e-mail e senha."
      )
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "#050811", color: "#f8fafc", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px", fontFamily: "Inter, system-ui, sans-serif" }}>
      <div style={{ width: "100%", maxWidth: "430px", padding: "32px", borderRadius: "18px", background: "#0f172a", border: "1px solid #1e293b", boxShadow: "0 20px 50px rgba(0,0,0,0.6)" }}>
        {onVoltar && (
          <button type="button" onClick={onVoltar} style={{ marginBottom: "20px", padding: 0, border: "none", background: "transparent", color: "#94a3b8", fontSize: "12.5px", cursor: "pointer" }}>
            ← Voltar para a página inicial
          </button>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "22px" }}>
          <div style={{ width: "42px", height: "42px", borderRadius: "10px", background: "linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)", color: "#050811", fontWeight: 900, fontSize: "22px", display: "flex", alignItems: "center", justifyContent: "center" }}>
            A
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: "18px" }}>AEGIS CLOUD OPS</div>
            <div style={{ fontSize: "11px", color: "#38bdf8", fontWeight: 700 }}>MULTI-TENANT SAAS CONSOLE</div>
          </div>
        </div>

        <h2 style={{ margin: "0 0 6px 0", fontSize: "20px" }}>
          {modo === "login" ? "Acessar Command Center" : "Cadastrar Nova Empresa"}
        </h2>
        <p style={{ margin: "0 0 18px 0", fontSize: "13px", color: "#94a3b8" }}>
          Autenticação segura PostgreSQL RLS • Dados isolados por organização
        </p>

        {erro && <div style={{ padding: "10px", borderRadius: "8px", background: "rgba(244, 63, 94, 0.16)", color: "#fda4af", fontSize: "12.5px", marginBottom: "14px" }}>{erro}</div>}
        {aviso && <div style={{ padding: "10px", borderRadius: "8px", background: "rgba(16, 185, 129, 0.16)", color: "#34d399", fontSize: "12.5px", marginBottom: "14px" }}>{aviso}</div>}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {modo === "cadastro" && (
            <div>
              <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", marginBottom: "4px" }}>Nome da Empresa / Organização</label>
              <input type="text" required maxLength={120} autoComplete="organization" value={empresa} onChange={(e) => setEmpresa(e.target.value)} placeholder="Ex: Tech Salvador Ltda" style={{ width: "100%", padding: "11px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
            </div>
          )}

          <div>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", marginBottom: "4px" }}>E-mail Corporativo</label>
            <input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@empresa.com.br" style={{ width: "100%", padding: "11px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", marginBottom: "4px" }}>Senha de Acesso</label>
            <input type="password" required minLength={6} maxLength={128} autoComplete={modo === "cadastro" ? "new-password" : "current-password"} value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="••••••••" style={{ width: "100%", padding: "11px", borderRadius: "8px", border: "1px solid #334155", background: "#050811", color: "#fff" }} />
          </div>

          <button type="submit" disabled={carregando} style={{ marginTop: "6px", padding: "12px", borderRadius: "8px", border: "none", background: "#38bdf8", color: "#050811", fontWeight: 800, fontSize: "14px", cursor: "pointer" }}>
            {carregando ? "Autenticando..." : modo === "login" ? "Entrar no Painel" : "Criar Conta Empresarial"}
          </button>
        </form>

        <div style={{ marginTop: "16px", textAlign: "center", fontSize: "12.5px", color: "#94a3b8" }}>
          {modo === "login" ? (
            <>
              Ainda não tem conta?{" "}
              <button type="button" onClick={() => setModo("cadastro")} style={{ background: "none", border: "none", color: "#38bdf8", fontWeight: 700, cursor: "pointer" }}>
                Cadastrar Empresa
              </button>
            </>
          ) : (
            <>
              Já possui acesso?{" "}
              <button type="button" onClick={() => setModo("login")} style={{ background: "none", border: "none", color: "#38bdf8", fontWeight: 700, cursor: "pointer" }}>
                Fazer Login
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
