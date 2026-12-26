// Prova local do sync AWS somente leitura — sem credencial real.
// Mocka STS AssumeRole + Cost Explorer e valida o fluxo inteiro.
import assert from "node:assert";
import {
  validateRoleArn, validateExternalId, signAwsRequest, syncAwsCosts,
  normalizeCostGroups, currentMonthPeriod, AWS_SYNC_PERMISSION_POLICY, awsTrustPolicy,
} from "../supabase/functions/sync-cloud-costs/awsSync.js";

let pass = 0;
const ok = (nome, fn) => Promise.resolve().then(fn).then(() => { pass++; console.log("PASS", nome); });

const EXT = "aegis-123e4567-e89b-12d3-a456-426614174000";
const ARN = "arn:aws:iam::123456789012:role/AegisFinOpsReadOnly";
const SERVER = { accessKeyId: "AKIAEXAMPLE", secretAccessKey: "segredo-de-teste" };
const NOW = new Date("2026-12-26T12:00:00Z");

await ok("ARN válido aceito, chave/lixo recusado", () => {
  assert.equal(validateRoleArn(ARN).accountId, "123456789012");
  assert.equal(validateRoleArn("AKIAIOSFODNN7EXAMPLE").ok, false);
  assert.equal(validateRoleArn("arn:aws:iam::123:role/X").ok, false);
  assert.equal(validateExternalId(EXT).ok, true);
  assert.equal(validateExternalId("qualquer").ok, false);
});

await ok("política mínima só leitura de custos + trust com ExternalId", () => {
  assert.deepEqual(AWS_SYNC_PERMISSION_POLICY.Statement[0].Action,
    ["ce:GetCostAndUsage", "ce:GetDimensionValues"]);
  const trust = awsTrustPolicy("999988887777", EXT);
  assert.equal(trust.Statement[0].Condition.StringEquals["sts:ExternalId"], EXT);
});

await ok("SigV4 determinístico e bem formado", async () => {
  const h = await signAwsRequest({
    method: "POST", url: "https://ce.us-east-1.amazonaws.com/",
    headers: { "content-type": "application/x-amz-json-1.1" }, body: "{}",
    region: "us-east-1", service: "ce", credentials: SERVER, now: NOW,
  });
  assert.match(h.authorization, /^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE\/20261226\/us-east-1\/ce\/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=[0-9a-f]{64}$/);
  const h2 = await signAwsRequest({
    method: "POST", url: "https://ce.us-east-1.amazonaws.com/",
    headers: { "content-type": "application/x-amz-json-1.1" }, body: "{}",
    region: "us-east-1", service: "ce", credentials: SERVER, now: NOW,
  });
  assert.equal(h.authorization, h2.authorization);
});

await ok("período mês corrente, End exclusivo", () => {
  assert.deepEqual(currentMonthPeriod(NOW), { Start: "2026-12-01", End: "2026-12-27" });
});

await ok("normalização soma serviço, filtra zero, ordena, economia estimada", () => {
  const rows = normalizeCostGroups([
    { Keys: ["Amazon Elastic Compute Cloud - Compute"], Metrics: { UnblendedCost: { Amount: "1000.00" } } },
    { Keys: ["Amazon Elastic Compute Cloud - Compute"], Metrics: { UnblendedCost: { Amount: "500.00" } } },
    { Keys: ["Amazon Simple Storage Service"], Metrics: { UnblendedCost: { Amount: "200.00" } } },
    { Keys: ["AWS Cost Explorer"], Metrics: { UnblendedCost: { Amount: "0.00" } } },
  ], { Start: "2026-12-01", End: "2026-12-27" });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].custo_mensal_usd, 1500);
  assert.equal(rows[0].economia_potencial_usd, 420); // 28%
  assert.equal(rows[1].economia_potencial_usd, 70); // 35% S3
  assert.equal(rows[0].origem, "AWS_SYNC");
});

function mockAws({ stsOk = true, ceOk = true } = {}) {
  const calls = [];
  return {
    calls,
    fetchImpl: async (url, opts) => {
      calls.push({ url, headers: opts.headers, body: opts.body });
      if (url.includes("sts.amazonaws.com")) {
        if (!stsOk) return new Response(
          "<Error><Code>AccessDenied</Code><Message>not authorized to perform sts:AssumeRole</Message></Error>",
          { status: 403 });
        assert.match(opts.body, /Action=AssumeRole/);
        assert.match(opts.body, new RegExp(`ExternalId=${encodeURIComponent(EXT)}`));
        assert.match(opts.headers.authorization, /\/sts\/aws4_request/);
        return new Response(`<AssumeRoleResponse><AssumeRoleResult><Credentials>
          <AccessKeyId>ASIATEMP</AccessKeyId><SecretAccessKey>tempsecret</SecretAccessKey>
          <SessionToken>tempsession</SessionToken><Expiration>2026-12-26T12:15:00Z</Expiration>
          </Credentials></AssumeRoleResult></AssumeRoleResponse>`, { status: 200 });
      }
      // Cost Explorer: precisa vir assinado com a credencial TEMPORÁRIA do cliente
      assert.match(opts.headers.authorization, /^AWS4-HMAC-SHA256 Credential=ASIATEMP\//);
      assert.equal(opts.headers["x-amz-security-token"], "tempsession");
      const payload = JSON.parse(opts.body);
      assert.deepEqual(payload.GroupBy, [{ Type: "DIMENSION", Key: "SERVICE" }]);
      if (!ceOk) return new Response(JSON.stringify({ message: "Access denied" }), { status: 403 });
      return new Response(JSON.stringify({
        ResultsByTime: [{ Groups: [
          { Keys: ["Amazon Relational Database Service"], Metrics: { UnblendedCost: { Amount: "940.00", Unit: "USD" } } },
          { Keys: ["Amazon Elastic Compute Cloud - Compute"], Metrics: { UnblendedCost: { Amount: "1850.50", Unit: "USD" } } },
        ] }],
      }), { status: 200 });
    },
  };
}

await ok("fluxo completo STS->Cost Explorer com credencial temporária", async () => {
  const { fetchImpl, calls } = mockAws();
  const r = await syncAwsCosts({ roleArn: ARN, externalId: EXT, serverCredentials: SERVER, fetchImpl, now: NOW });
  assert.equal(calls.length, 2);
  assert.equal(r.rows.length, 2);
  assert.equal(r.totalUsd, 2790.5);
  assert.equal(r.rows[0].servico, "Amazon Elastic Compute Cloud - Compute");
});

await ok("sem credencial do servidor: erro honesto, nenhuma chamada AWS", async () => {
  const { fetchImpl, calls } = mockAws();
  await assert.rejects(
    syncAwsCosts({ roleArn: ARN, externalId: EXT, serverCredentials: {}, fetchImpl, now: NOW }),
    (e) => e.code === "SERVER_NOT_CONFIGURED");
  assert.equal(calls.length, 0);
});

await ok("STS negado vira erro claro (role/trust errada)", async () => {
  const { fetchImpl } = mockAws({ stsOk: false });
  await assert.rejects(
    syncAwsCosts({ roleArn: ARN, externalId: EXT, serverCredentials: SERVER, fetchImpl, now: NOW }),
    (e) => e.code === "STS_DENIED" && /AccessDenied/.test(e.message));
});

await ok("Cost Explorer negado vira erro claro (permissão ce faltando)", async () => {
  const { fetchImpl } = mockAws({ ceOk: false });
  await assert.rejects(
    syncAwsCosts({ roleArn: ARN, externalId: EXT, serverCredentials: SERVER, fetchImpl, now: NOW }),
    (e) => e.code === "CE_DENIED");
});

console.log(`\n${pass}/9 PASS`);
