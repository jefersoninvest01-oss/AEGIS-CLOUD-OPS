// Aegis — GCP/Azure sync somente leitura, WhatsApp alerta, IA fatura PT
// Módulos puros, sem dependências. Nunca executam ação de escrita na nuvem do cliente.

// ---------- GCP: Cloud Billing (somente leitura) ----------
// Requer service account do cliente com papel de leitura de billing
// (ex.: roles/billing.viewer) e token OAuth obtido no servidor.
// Sem token configurado = erro honesto, nunca sucesso fingido.
export function validarContaGcp({ billingAccountId, accessToken } = {}) {
  if (!billingAccountId || !/^billingAccounts\/[\w-]+$/.test(billingAccountId))
    return { ok: false, erro: 'billingAccountId inválido (formato billingAccounts/XXXXXX-XXXXXX-XXXXXX)' };
  if (!accessToken) return { ok: false, erro: 'Token GCP não configurado no servidor — sync não executado' };
  return { ok: true };
}
export async function syncGcp({ billingAccountId, accessToken, fetchFn = fetch } = {}) {
  const v = validarContaGcp({ billingAccountId, accessToken });
  if (!v.ok) return { ok: false, erro: v.erro, linhas: [] };
  // SKUs/preços públicos + custo real vem do Billing Export (BigQuery) do cliente;
  // aqui validamos acesso read-only à conta de faturamento.
  const r = await fetchFn(`https://cloudbilling.googleapis.com/v1/${billingAccountId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!r.ok) return { ok: false, erro: `GCP recusou leitura (HTTP ${r.status})`, linhas: [] };
  const conta = await r.json();
  return { ok: true, provedor: 'GCP', conta: conta.displayName || billingAccountId, linhas: [],
    nota: 'Acesso read-only confirmado. Custos por serviço vêm do Billing Export (BigQuery) do cliente — próximo passo da integração.' };
}
export function normalizarLinhasGcp(rows = []) {
  return rows.filter(r => r && Number(r.cost) > 0).map(r => ({
    provedor: 'GCP', servico: String(r.service || 'GCP'), custoUsd: Number(r.cost),
    projeto: r.project || null, origem: 'GCP_SYNC',
  }));
}

// ---------- Azure: Cost Management (somente leitura) ----------
// Requer service principal do cliente com papel Cost Management Reader
// no escopo da assinatura e token OAuth obtido no servidor.
export function validarContaAzure({ subscriptionId, accessToken } = {}) {
  if (!subscriptionId || !/^[0-9a-f-]{36}$/i.test(subscriptionId))
    return { ok: false, erro: 'subscriptionId Azure inválido (GUID)' };
  if (!accessToken) return { ok: false, erro: 'Token Azure não configurado no servidor — sync não executado' };
  return { ok: true };
}
export async function syncAzure({ subscriptionId, accessToken, fetchFn = fetch } = {}) {
  const v = validarContaAzure({ subscriptionId, accessToken });
  if (!v.ok) return { ok: false, erro: v.erro, linhas: [] };
  const url = `https://management.azure.com/subscriptions/${subscriptionId}/providers/Microsoft.CostManagement/query?api-version=2023-11-01`;
  const r = await fetchFn(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'ActualCost', timeframe: 'MonthToDate',
      dataset: { granularity: 'None', aggregation: { totalCost: { name: 'Cost', function: 'Sum' } },
        grouping: [{ type: 'Dimension', name: 'ServiceName' }] } }),
  });
  if (!r.ok) return { ok: false, erro: `Azure recusou leitura (HTTP ${r.status})`, linhas: [] };
  const data = await r.json();
  const cols = (data.properties?.columns || []).map(c => c.name);
  const iCusto = cols.indexOf('Cost'), iServ = cols.indexOf('ServiceName');
  const linhas = (data.properties?.rows || []).map(row => ({
    provedor: 'Azure', servico: String(row[iServ] || 'Azure'),
    custoUsd: Number(row[iCusto] || 0), origem: 'AZURE_SYNC',
  })).filter(l => l.custoUsd > 0);
  return { ok: true, provedor: 'Azure', linhas, totalUsd: linhas.reduce((s, l) => s + l.custoUsd, 0) };
}

// ---------- WhatsApp alerta (base honesta) ----------
// Meta WhatsApp Cloud API: exige WABA + número verificado + template aprovado
// + opt-in do cliente. Sem isso, NÃO envia e diz o motivo.
export function montarAlertaWhatsApp({ telefone, nome, alerta, percentual, totalBrl } = {}) {
  if (!/^\+55\d{10,11}$/.test(telefone || '')) return { ok: false, erro: 'Telefone WhatsApp inválido (use +55DDDnumero)' };
  return { ok: true, payload: {
    messaging_product: 'whatsapp', to: telefone.replace('+', ''), type: 'template',
    template: { name: 'aegis_alerta_custo', language: { code: 'pt_BR' },
      components: [{ type: 'body', parameters: [
        { type: 'text', text: nome || 'cliente' },
        { type: 'text', text: alerta || 'orçamento' },
        { type: 'text', text: `${percentual ?? 0}%` },
        { type: 'text', text: `R$ ${Number(totalBrl || 0).toFixed(2)}` },
      ] }] },
  } };
}
export async function enviarAlertaWhatsApp({ telefone, nome, alerta, percentual, totalBrl, token, phoneNumberId, fetchFn = fetch } = {}) {
  if (!token || !phoneNumberId)
    return { ok: false, enviado: false, erro: 'WhatsApp não configurado (falta WABA/token/template aprovado) — alerta NÃO enviado' };
  const m = montarAlertaWhatsApp({ telefone, nome, alerta, percentual, totalBrl });
  if (!m.ok) return { ok: false, enviado: false, erro: m.erro };
  const r = await fetchFn(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(m.payload),
  });
  if (!r.ok) return { ok: false, enviado: false, erro: `Meta recusou envio (HTTP ${r.status})` };
  return { ok: true, enviado: true };
}

// ---------- IA explicando a fatura em português ----------
// Explicador programado sobre os dados reais (sem fingir IA externa):
// resume total, maiores serviços, variação e câmbio/IOF em linguagem simples.
export function explicarFaturaPt({ linhas = [], cotacao = 5.4, iofPct = 3.5, mesAnteriorUsd = null } = {}) {
  const reais = linhas.filter(l => l && Number(l.custoUsd) > 0 && l.origem !== 'DEMO');
  if (!reais.length) return 'Ainda não há custo real importado/sincronizado para explicar. Importe a fatura CSV ou conecte a nuvem somente leitura.';
  const total = reais.reduce((s, l) => s + Number(l.custoUsd), 0);
  const porServico = {};
  for (const l of reais) porServico[l.servico] = (porServico[l.servico] || 0) + Number(l.custoUsd);
  const top = Object.entries(porServico).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const brl = total * cotacao, comIof = brl * (1 + iofPct / 100);
  const fmt = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let txt = `Sua fatura de nuvem está em US$ ${fmt(total)} (cerca de R$ ${fmt(brl)}; no cartão internacional, com IOF de ${iofPct}%, cerca de R$ ${fmt(comIof)}). `;
  txt += 'Quem mais pesa: ' + top.map(([s, v]) => `${s} (US$ ${fmt(v)}, ${Math.round(v / total * 100)}%)`).join(', ') + '. ';
  if (mesAnteriorUsd > 0) {
    const varPct = Math.round((total - mesAnteriorUsd) / mesAnteriorUsd * 100);
    txt += varPct > 0 ? `Isso é ${varPct}% acima do mês anterior — vale olhar o serviço que mais cresceu. `
      : varPct < 0 ? `Isso é ${Math.abs(varPct)}% abaixo do mês anterior — economia real, parabéns. `
      : 'Mesmo nível do mês anterior. ';
  }
  txt += 'Estimativa sobre os dados importados/sincronizados; a fatura oficial do provedor é a referência final.';
  return txt;
}
