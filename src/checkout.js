import { supabase, supabaseConfigurado } from "./supabaseClient";
export const PLAN_IDS = {
  "Starter Guard": "starter",
  "Growth SRE & FinOps": "growth",
  Enterprise: "enterprise",
};
// Returns "redirected" | "login" | "fallback"
export async function iniciarCheckoutAutomatico(nomePlano) {
  const plan = PLAN_IDS[nomePlano];
  if (!plan || !supabaseConfigurado) return "fallback";
  const { data } = await supabase.auth.getSession();
  if (!data?.session?.user) {
    localStorage.setItem("aegis_plano_pendente", nomePlano);
    return "login";
  }
  const { data: resp, error } = await supabase.functions.invoke(
    "create-aegis-checkout",
    { body: { plan } },
  );
  if (error || !resp?.init_point) return "fallback";
  window.location.href = resp.init_point;
  return "redirected";
}
