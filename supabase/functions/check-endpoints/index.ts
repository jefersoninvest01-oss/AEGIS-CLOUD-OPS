import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_CONCURRENCY = 10;

type Endpoint = {
  id: string;
  nome: string;
  url: string;
  limite_ms: number | null;
};

type CheckResult = {
  id: string;
  status_code: number | null;
  latencia_ms: number;
  online: boolean;
  erro_detalhe: string | null;
  erro_gravacao?: string;
};

type ValidatedEndpointUrl = {
  url: URL;
  addresses: string[];
};

function isPublicAddress(address: string): boolean {
  const ipv4Parts = address.split(".");
  if (
    ipv4Parts.length === 4 &&
    ipv4Parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
  ) {
    const [a, b, c] = ipv4Parts.map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && c === 0) ||
      (a === 192 && b === 0 && c === 2) ||
      (a === 192 && b === 88 && c === 99) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113) ||
      a >= 224
    );
  }

  const normalized = address.toLowerCase();
  return (
    /^[23][0-9a-f]{3}:/i.test(normalized) &&
    !/^2001:db8:/i.test(normalized)
  );
}

async function resolvePublicAddresses(hostname: string): Promise<string[]> {
  const dnsResults = await Promise.allSettled([
    Deno.resolveDns(hostname, "A"),
    Deno.resolveDns(hostname, "AAAA"),
  ]);
  const addresses = Array.from(
    new Set(
      dnsResults
        .flatMap((result) => result.status === "fulfilled" ? result.value : [])
        .map((address) => address.toLowerCase()),
    ),
  ).sort();

  if (addresses.length === 0) {
    throw new Error("O domínio não resolveu para um endereço público.");
  }
  if (addresses.some((address) => !isPublicAddress(address))) {
    throw new Error("O domínio resolve para um endereço não público.");
  }

  return addresses;
}

async function validateEndpointUrl(rawUrl: string): Promise<ValidatedEndpointUrl> {
  const url = new URL(rawUrl);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.port && url.port !== "80" && url.port !== "443")
  ) {
    throw new Error("URL deve usar HTTP/HTTPS público, sem credenciais ou porta não padrão.");
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".test") ||
    hostname.endsWith(".invalid") ||
    hostname.includes(":") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)
  ) {
    throw new Error("Endereços locais ou IPs literais não são permitidos.");
  }

  const addresses = await resolvePublicAddresses(hostname);

  return { url, addresses };
}

async function ensureDnsUnchanged(target: ValidatedEndpointUrl): Promise<void> {
  const hostname = target.url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const currentAddresses = await resolvePublicAddresses(hostname);
  if (
    currentAddresses.length !== target.addresses.length ||
    currentAddresses.some((address, index) => address !== target.addresses[index])
  ) {
    throw new Error("As respostas DNS mudaram durante a validação; verificação bloqueada.");
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Use POST." }, 405);
  }

  const expectedSecret = Deno.env.get("MONITOR_FUNCTION_SECRET");
  if (!expectedSecret) {
    return jsonResponse({ error: "MONITOR_FUNCTION_SECRET não está configurado." }, 500);
  }
  if (new TextEncoder().encode(expectedSecret).byteLength < 32) {
    return jsonResponse(
      { error: "MONITOR_FUNCTION_SECRET deve ter pelo menos 32 bytes aleatórios." },
      500,
    );
  }
  if (request.headers.get("x-monitor-secret") !== expectedSecret) {
    return jsonResponse({ error: "Não autorizado." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Credenciais internas do Supabase não configuradas." }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: endpoints, error: endpointError } = await supabase
    .from("endpoints")
    .select("id, nome, url, limite_ms");

  if (endpointError) {
    return jsonResponse({ error: endpointError.message }, 500);
  }

  const targets = (endpoints ?? []) as Endpoint[];
  const resultados: CheckResult[] = new Array(targets.length);
  let nextIndex = 0;

  async function checkAndLog(endpoint: Endpoint): Promise<CheckResult> {
    const startedAt = performance.now();
    let statusCode: number | null = null;
    let online = false;
    let errorDetail: string | null = null;
    let latencyMs = 0;

    try {
      const target = await validateEndpointUrl(endpoint.url);
      await ensureDnsUnchanged(target);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(target.url, {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          headers: { "User-Agent": "AegisCloudOps-Monitor/1.0" },
        });
        statusCode = response.status;
        online = statusCode >= 200 && statusCode < 400;
        if (!online) errorDetail = `HTTP ${statusCode}`;
        await response.body?.cancel();
      } finally {
        clearTimeout(timeout);
      }
    } catch (error) {
      errorDetail = error instanceof Error ? error.message.slice(0, 1000) : "Falha de rede.";
    } finally {
      latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    }

    const result: CheckResult = {
      id: endpoint.id,
      status_code: statusCode,
      latencia_ms: latencyMs,
      online,
      erro_detalhe: errorDetail,
    };
    const { error: logError } = await supabase.from("monitor_logs").insert({
      endpoint_id: endpoint.id,
      status_code: statusCode,
      latencia_ms: latencyMs,
      online,
      erro_detalhe: errorDetail,
    });

    if (logError) result.erro_gravacao = logError.message;
    return result;
  }

  async function worker(): Promise<void> {
    while (nextIndex < targets.length) {
      const index = nextIndex++;
      resultados[index] = await checkAndLog(targets[index]);
    }
  }

  const workerCount = Math.min(MAX_CONCURRENCY, targets.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const hasLogErrors = resultados.some((result) => result.erro_gravacao);
  return jsonResponse(
    {
      verificado_em: new Date().toISOString(),
      total: resultados.length,
      resultados,
    },
    hasLogErrors ? 500 : 200,
  );
});
