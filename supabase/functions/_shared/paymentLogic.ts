export const PLANS = {
  starter: { name: "Starter Guard", amount: 147 },
  growth: { name: "Growth SRE & FinOps", amount: 497 },
  enterprise: { name: "Enterprise", amount: 1290 },
} as const;
export type PlanId = keyof typeof PLANS;
export function planByName(name: string): PlanId | null {
  const e = Object.entries(PLANS).find(([,p]) => p.name === name);
  return e ? e[0] as PlanId : null;
}
export function makeExternalReference(userId: string, plan: PlanId) {
  return `aegis:${userId}:${plan}`;
}
export function parseExternalReference(ref: unknown): {userId:string, plan:PlanId} | null {
  if (typeof ref !== "string") return null;
  const m = ref.match(/^aegis:([0-9a-f-]{36}):(starter|growth|enterprise)$/i);
  return m ? { userId: m[1], plan: m[2] as PlanId } : null;
}
export function paymentDecision(payment: any) {
  const parsed = parseExternalReference(payment?.external_reference);
  if (!parsed) return { activate:false, reason:"invalid_external_reference" };
  if (payment.status !== "approved") return { activate:false, reason:`status_${payment.status || "unknown"}` };
  if (payment.currency_id !== "BRL") return { activate:false, reason:"invalid_currency" };
  if (Number(payment.transaction_amount) !== PLANS[parsed.plan].amount)
    return { activate:false, reason:"amount_mismatch" };
  return { activate:true, ...parsed };
}
export function nextExpiry(currentExpiry: string | null, now = new Date()) {
  const base = currentExpiry && new Date(currentExpiry) > now ? new Date(currentExpiry) : now;
  return new Date(base.getTime() + 30*24*60*60*1000).toISOString();
}
export function buildManifest(dataId: string|null, requestId: string|null, ts: string) {
  let s = "";
  if (dataId) s += `id:${dataId.toLowerCase()};`;
  if (requestId) s += `request-id:${requestId};`;
  s += `ts:${ts};`;
  return s;
}
