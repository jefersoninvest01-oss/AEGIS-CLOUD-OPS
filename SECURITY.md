# Segurança — Aegis Cloud Ops

Camada aplicada (defesa em profundidade):
- Headers via `vercel.json`: HSTS, CSP, X-Frame-Options DENY, nosniff,
  Referrer-Policy, Permissions-Policy, COOP/CORP.
- Validação de entrada no front (`src/security.js`): URL pública anti-SSRF
  (sem localhost/IP privado/credencial embutida), e-mail, limites de texto,
  rate-limit local complementar em login/cadastro, diagnóstico e formulários.
- CSV FinOps com limite de tamanho/linhas e valores finitos.
- Edge Function `check-endpoints`: mesma validação anti-SSRF no servidor,
  webhook só HTTPS público, sem seguir redirects.
- Banco: RLS do Supabase permanece ativo (não desativar); service_role só na
  Edge Function, nunca no front. Chave anon é pública por design e depende do RLS.
- Dependências: Dependabot semanal (`.github/dependabot.yml`); revisar PRs
  antes de mesclar e rodar `npm audit` localmente a cada release.

Pendências operacionais (painéis, sem código):
- Supabase Auth: ativar CAPTCHA (hCaptcha/Turnstile) e revisar rate limits.
- Web3Forms: restringir a chave do formulário ao domínio do site no painel.
- Domínio próprio: aí sim avaliar Cloudflare/WAF na frente da Vercel.
- Backups: conferir retenção/PITR do plano Supabase.

Não se aplica: SSH/UFW (sem VPS; Vercel + Supabase gerenciados).
