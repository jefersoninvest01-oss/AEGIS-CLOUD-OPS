# Ativacao automatica Aegis — Mercado Pago
Precos inalterados: Starter R$147, Growth R$497, Enterprise R$1.290.
Recebedor: mesma conta Mercado Pago do Access Token (SOLUCOES DIGITAIS DEV1).
Mudanca: botao logado cria preferencia identificada
(external_reference aegis:<user_id>:<plano>); link generico nao identifica
a conta. Links antigos = reserva manual. Preferencia = pagamento unico
30 dias (Pix/cartao), nao assinatura recorrente.
## Passos do Jeffer (segredos nunca no chat)
1. Mercado Pago Developers > Suas integracoes > aplicacao Aegis (producao).
2. Copiar Access Token de producao.
3. Webhooks > Configurar: URL
   https://<PROJECT_REF>.supabase.co/functions/v1/mercadopago-webhook
   Evento Pagamentos. Salvar, revelar assinatura secreta.
4. Supabase aegis-cloud-ops > Edge Functions > Secrets:
   MP_ACCESS_TOKEN e MP_WEBHOOK_SECRET (colar no painel).
5. Aplicar migration 20261219_aegis_subscriptions.sql e publicar
   create-aegis-checkout + mercadopago-webhook.
6. Simular notificacao no painel MP (esperado 200) e acompanhar 1a venda.
## Seguranca
x-signature HMAC validada; pagamento reconsultado; so approved;
valor/moeda/plano conferidos; payment_id unico; RLS leitura propria.
