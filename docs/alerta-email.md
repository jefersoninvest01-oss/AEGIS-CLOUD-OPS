# Alerta por e-mail Aegis

Quando endpoint cai/volta, check-endpoints envia e-mail ao dono da conta (Supabase Auth) via Resend, se alert_email_enabled=true.

## Ligar (Jeffer, chaves nunca no chat)
1. Criar conta gratuita em resend.com com solucoesdigitaisdev1@gmail.com.
2. API Keys > Create API Key.
3. Supabase aegis-cloud-ops > Edge Functions > Secrets: RESEND_API_KEY=<chave>, ALERT_EMAIL_FROM=Aegis Cloud Ops <onboarding@resend.dev> (teste; produção exige domínio verificado no Resend).
4. Aplicar migration 20261219_alert_email.sql e publicar check-endpoints atualizada.
Sem chave, sistema registra email_nao_configurado e webhook continua funcionando. Não anunciar e-mail ativo antes de teste real de queda/volta.
