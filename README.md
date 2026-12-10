# 🛡️ Aegis Cloud Ops — Observabilidade SRE, Segurança & Governança FinOps

<img width="864" height="1152" alt="image_8ebe9e20 (1)" src="https://github.com/user-attachments/assets/2ef7790a-a80f-41c4-9dbf-1d31ac2992d9" />


🌐 **Acesse a Plataforma Oficial em Produção:**https://aegis-cloud-ops.vercel.app/#

Plataforma SaaS B2B desenvolvida para proteger a disponibilidade de operações digitais, monitorar APIs e checkouts em tempo real e trazer clareza financeira sobre custos de infraestrutura Cloud e Inteligência Artificial.

Construído com arquitetura moderna, isolamento multi-empresa em banco de dados e automação nativa em nuvem, o **Aegis Cloud Ops** reúne em um único painel executivo tudo o que empresas, e-commerces e agências de TI precisam para detectar falhas antes que impactem o faturamento.

---

## 🚀 Principais Capacidades do Ecossistema

* **Monitoramento 24/7 na Nuvem (Worker & Cron):** Verificação automatizada de disponibilidade HTTP, tempo de resposta em milissegundos (ms) e validade de certificados SSL/HTTPS diretamente via servidor (Supabase Edge Functions + `pg_cron`), operando continuamente mesmo com o navegador fechado.
* **War Room & Telemetria em Tempo Real:** Painel visual de alta precisão com histórico de latência, cálculo automático de SLA, detecção de degradação e central de incidentes com escalonamento imediato via WhatsApp.
* **FinOps & Visibilidade de Custos Cloud / IA:** Auditoria financeira com conversão Dólar/Real (USD/BRL), controle de teto de orçamento (*Budget Cap*) e projeção de economia em infraestrutura e consumo de tokens de IA.
* **Copiloto AIOps & Relatórios Executivos:** Exportação instantânea de auditorias de SLA (`.CSV`), geração de laudos técnicos e Status Page pública para transparência total com clientes finais.
* **Concierge IA Master Integrado:** Assistente autônomo embarcado na vitrine e no console para esclarecimento técnico, orientação comercial e triagem inteligente de atendimento.
* **Segurança & Isolamento Multi-Tenant:** Autenticação corporativa e proteção estrita a nível de linha (*PostgreSQL Row Level Security — RLS*), garantindo que cada organização acesse exclusivamente os seus próprios dados e métricas.

---

## 🛠️ Stack Tecnológica

* **Frontend:** React 19, Vite, CSS3 Custom Design System (*Responsive Cyber-Glass UI*)
* **Backend & Banco de Dados:** Supabase (PostgreSQL, Auth, Row Level Security)
* **Automação & Serverless:** Supabase Edge Functions (Deno / TypeScript) + `pg_cron` & `pg_net`
* **Pagamentos & Licenciamento:** Checkout integrado via Mercado Pago (Pix & Assinatura Recorrente)
* **Deploy & Infraestrutura:** Vercel Edge Network

---

## ⚙️ Configuração Local

1. **Instale as dependências:**

   ```bash
   npm install
   ```

2. **Configure as variáveis de ambiente:**
   Crie um arquivo `.env` na raiz do projeto com as credenciais públicas do seu projeto Supabase:

   ```env
   VITE_SUPABASE_URL=sua_url_do_projeto_supabase
   VITE_SUPABASE_ANON_KEY=sua_chave_publica_supabase
   ```

3. **Execute o ambiente de desenvolvimento:**

   ```bash
   npm run dev
   ```

4. **Gere o build de produção:**

   ```bash
   npm run build
   ```

---

## 📦 Estrutura do Projeto

```text
├── src/
│   ├── App.jsx                  # Command Center operacional e roteamento de módulos
│   ├── LandingPage.jsx          # Vitrine comercial, scanner gratuito e escada de planos
│   ├── AuthScreen.jsx           # Autenticação multi-empresa (Login / Cadastro)
│   ├── AegisMasterAgent.jsx     # Assistente IA autônomo com triagem e escalonamento
│   ├── FinOpsPanel.jsx          # Governança financeira Cloud & IA (USD/BRL)
│   ├── AIOpsCopilotPanel.jsx    # Geração de laudos técnicos e propostas B2B
│   ├── useEndpointMonitor.js    # Motor híbrido de telemetria (Cloud Logs + Ping real)
│   └── supabaseClient.js        # Conexão segura com o Supabase
└── supabase/
    └── functions/
        └── check-endpoints/     # Worker serverless de verificação HTTP 24/7
```

---
Desenvolvido por **Jeferson** • Engenharia de Software, Observabilidade & Cloud Operations.
