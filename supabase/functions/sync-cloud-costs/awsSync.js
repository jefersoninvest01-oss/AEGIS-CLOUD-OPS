// Aegis Cloud Ops — sincronização AWS somente leitura (base Fase 2 do estudo
// de concorrentes 26/12/2026).
//
// Modelo de confiança (igual ao dos concorrentes sérios, sem pedir chave):
// o cliente cria na conta AWS dele uma IAM Role com permissão mínima
// (ce:GetCostAndUsage) e trust para a conta AWS do Aegis + ExternalId único
// da conexão. O servidor do Aegis assume essa role via STS (credenciais
// temporárias de 15 min) e lê o Cost Explorer. Nenhuma chave do cliente é
// pedida, guardada ou trafega pelo navegador.
//
// Este módulo é puro (sem Supabase) para ser testável localmente com fetch
// mockado. A prova com conta AWS real depende de: (1) conta AWS do Aegis com
// credencial de servidor configurada nos secrets da Edge Function e
// (2) uma role de cliente/teste criada com o ExternalId da conexão.

export const AWS_SYNC_PERMISSION_POLICY = {
  Version: "2012-10-17",
  Statement: [
    {
      Sid: "AegisFinOpsReadOnly",
      Effect: "Allow",
      Action: ["ce:GetCostAndUsage", "ce:GetDimensionValues"],
      Resource: "*",
    },
  ],
};

export function awsTrustPolicy(aegisAwsAccountId, externalId) {
  return {
    Version: "2012-10-17",
    Statement: [
      {
        Sid: "AegisAssumeRole",
        Effect: "Allow",
        Principal: { AWS: `arn:aws:iam::${aegisAwsAccountId}:root` },
        Action: "sts:AssumeRole",
        Condition: { StringEquals: { "sts:ExternalId": externalId } },
      },
    ],
  };
}

const ROLE_ARN_RE =
  /^arn:aws(?:-cn|-us-gov)?:iam::(\d{12}):role\/[\w+=,.@/-]{1,512}$/;

export function validateRoleArn(arn) {
  if (typeof arn !== "string") return { ok: false, erro: "Role ARN ausente." };
  const m = arn.trim().match(ROLE_ARN_RE);
  if (!m) {
    return {
      ok: false,
      erro: "Informe o ARN da IAM Role somente leitura (arn:aws:iam::123456789012:role/NomeDaRole). Não envie chave de acesso.",
    };
  }
  return { ok: true, arn: arn.trim(), accountId: m[1] };
}

export function validateExternalId(externalId) {
  if (typeof externalId !== "string" || !/^aegis-[0-9a-f-]{36}$/.test(externalId)) {
    return { ok: false, erro: "ExternalId da conexão inválido; recadastre a conexão AWS." };
  }
  return { ok: true, externalId };
}

// ---------- SigV4 (WebCrypto: roda em Deno/Edge e Node 18+) ----------
const enc = new TextEncoder();
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hmac(key, text) {
  const k = await crypto.subtle.importKey(
    "raw",
    typeof key === "string" ? enc.encode(key) : key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(text)));
}
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function signAwsRequest({ method, url, headers = {}, body = "", region, service, credentials, now = new Date() }) {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const u = new URL(url);
  const allHeaders = {
    ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()])),
    host: u.host,
    "x-amz-date": amzDate,
  };
  if (credentials.sessionToken) allHeaders["x-amz-security-token"] = credentials.sessionToken;
  const signedHeaders = Object.keys(allHeaders).sort().join(";");
  const canonicalHeaders = Object.keys(allHeaders).sort().map((k) => `${k}:${allHeaders[k]}\n`).join("");
  const canonicalRequest = [
    method.toUpperCase(),
    u.pathname || "/",
    u.searchParams.toString(),
    canonicalHeaders,
    signedHeaders,
    await sha256Hex(body),
  ].join("\n");
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256Hex(canonicalRequest)].join("\n");
  let key = await hmac(`AWS4${credentials.secretAccessKey}`, dateStamp);
  key = await hmac(key, region);
  key = await hmac(key, service);
  key = await hmac(key, "aws4_request");
  const signature = hex(await hmac(key, stringToSign));
  return {
    ...allHeaders,
    authorization:
      `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

// ---------- STS AssumeRole ----------
function xmlTag(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}>([^<]+)</${tag}>`));
  return m ? m[1] : null;
}

export async function assumeCustomerRole({ roleArn, externalId, serverCredentials, fetchImpl = fetch, now }) {
  const body = new URLSearchParams({
    Action: "AssumeRole",
    Version: "2011-06-15",
    RoleArn: roleArn,
    RoleSessionName: "aegis-finops-readonly",
    ExternalId: externalId,
    DurationSeconds: "900",
  }).toString();
  const headers = await signAwsRequest({
    method: "POST",
    url: "https://sts.amazonaws.com/",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    region: "us-east-1",
    service: "sts",
    credentials: serverCredentials,
    now,
  });
  const res = await fetchImpl("https://sts.amazonaws.com/", { method: "POST", headers, body });
  const text = await res.text();
  if (!res.ok) {
    const code = xmlTag(text, "Code") || `HTTP ${res.status}`;
    const msg = xmlTag(text, "Message") || "STS recusou assumir a role.";
    throw Object.assign(new Error(`AWS STS (${code}): ${msg}`), { code: "STS_DENIED" });
  }
  const credentials = {
    accessKeyId: xmlTag(text, "AccessKeyId"),
    secretAccessKey: xmlTag(text, "SecretAccessKey"),
    sessionToken: xmlTag(text, "SessionToken"),
    expiration: xmlTag(text, "Expiration"),
  };
  if (!credentials.accessKeyId || !credentials.secretAccessKey || !credentials.sessionToken) {
    throw Object.assign(new Error("AWS STS respondeu sem credenciais temporárias."), { code: "STS_EMPTY" });
  }
  return credentials;
}

// ---------- Cost Explorer ----------
export function currentMonthPeriod(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const fmt = (d) => d.toISOString().slice(0, 10);
  return { Start: fmt(start), End: fmt(end) }; // End é exclusivo na API
}

export async function fetchCostByService({ credentials, fetchImpl = fetch, now = new Date() }) {
  const period = currentMonthPeriod(now);
  const groups = [];
  let nextPageToken;
  do {
    const payload = {
      TimePeriod: period,
      Granularity: "MONTHLY",
      Metrics: ["UnblendedCost"],
      GroupBy: [{ Type: "DIMENSION", Key: "SERVICE" }],
      ...(nextPageToken ? { NextPageToken: nextPageToken } : {}),
    };
    const body = JSON.stringify(payload);
    const headers = await signAwsRequest({
      method: "POST",
      url: "https://ce.us-east-1.amazonaws.com/",
      headers: {
        "content-type": "application/x-amz-json-1.1",
        "x-amz-target": "AWSInsightsIndexService.GetCostAndUsage",
      },
      body,
      region: "us-east-1",
      service: "ce",
      credentials,
      now,
    });
    const res = await fetchImpl("https://ce.us-east-1.amazonaws.com/", { method: "POST", headers, body });
    const text = await res.text();
    if (!res.ok) {
      let detail = text.slice(0, 300);
      try { detail = JSON.parse(text).message || detail; } catch { /* mantém texto */ }
      throw Object.assign(new Error(`AWS Cost Explorer (HTTP ${res.status}): ${detail}`), { code: "CE_DENIED" });
    }
    const json = JSON.parse(text);
    for (const result of json.ResultsByTime || []) groups.push(...(result.Groups || []));
    nextPageToken = json.NextPageToken;
  } while (nextPageToken);
  return { period, groups };
}

// Mesma régua de economia estimada do CSV (finopsService.analisarRecomendacao),
// duplicada no servidor para a linha sincronizada nascer igual à importada.
export function economiaEstimada(servico) {
  const s = servico.toLowerCase();
  if (/(ec2|compute|eks|elastic compute)/.test(s)) return { pct: 0.28, texto: "Economia estimada de 28% (base: benchmark AWS Compute Savings Plans 1-Yr No Upfront vs. On-Demand e agendamento de ociosidade)." };
  if (/(rds|database|aurora|dynamodb|elasticache)/.test(s)) return { pct: 0.24, texto: "Economia estimada de 24% (base: benchmark Right-Sizing de instância e migração de volumes provisionados para GP3/Auto-scaling)." };
  if (/(s3|storage|glacier|backup)/.test(s)) return { pct: 0.35, texto: "Economia estimada de 35% (base: benchmark Intelligent-Tiering / Lifecycle Policy para acesso infrequente e remoção de snapshots órfãos)." };
  return { pct: 0.18, texto: "Economia estimada de 18% (base: benchmark de alocação de tags FinOps, eliminação de recursos ociosos e reservas de capacidade)." };
}

export function normalizeCostGroups(groups, period) {
  const porServico = new Map();
  for (const g of groups) {
    const servico = (g.Keys && g.Keys[0]) || "Serviço AWS";
    const valor = Number(g.Metrics?.UnblendedCost?.Amount || 0);
    if (!Number.isFinite(valor) || valor <= 0) continue;
    porServico.set(servico, (porServico.get(servico) || 0) + valor);
  }
  return [...porServico.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([servico, valor]) => {
      const an = economiaEstimada(servico);
      return {
        resource_code: `AWS-SYNC-${servico.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}`,
        provedor: "AWS",
        servico,
        squad: "Sincronizado AWS",
        modelo_cobranca: `Cost Explorer ${period.Start} a ${period.End} (somente leitura)`,
        custo_mensal_usd: Number(valor.toFixed(2)),
        economia_potencial_usd: Number((valor * an.pct).toFixed(2)),
        recomendacao: an.texto,
        origem: "AWS_SYNC",
      };
    });
}

export async function syncAwsCosts({ roleArn, externalId, serverCredentials, fetchImpl = fetch, now = new Date() }) {
  const arn = validateRoleArn(roleArn);
  if (!arn.ok) throw Object.assign(new Error(arn.erro), { code: "INVALID_ARN" });
  const ext = validateExternalId(externalId);
  if (!ext.ok) throw Object.assign(new Error(ext.erro), { code: "INVALID_EXTERNAL_ID" });
  if (!serverCredentials?.accessKeyId || !serverCredentials?.secretAccessKey) {
    throw Object.assign(
      new Error("Sincronização AWS ainda não ativada no servidor do Aegis (credencial da conta Aegis pendente). Use o CSV enquanto isso."),
      { code: "SERVER_NOT_CONFIGURED" },
    );
  }
  const temp = await assumeCustomerRole({ roleArn: arn.arn, externalId, serverCredentials, fetchImpl, now });
  const { period, groups } = await fetchCostByService({ credentials: temp, fetchImpl, now });
  const rows = normalizeCostGroups(groups, period);
  return {
    period,
    rows,
    totalUsd: Number(rows.reduce((a, r) => a + r.custo_mensal_usd, 0).toFixed(2)),
  };
}
