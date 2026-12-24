// The Supabase project the pages talk to. The URL and publishable key are public by
// design: what a visitor can do is decided by the security rules in supabase/migrations.
export const SUPABASE_URL = "https://myvlcfeltesdfvmfavot.supabase.co";
export const SUPABASE_KEY = "sb_publishable_ZsxBgtRpuQxjr_DkNQUCQA_XtW63EkG";

// On localhost the pages talk to a local Supabase (`supabase start`), with its fixed demo key.
export const LOCAL = ["localhost", "127.0.0.1"].includes(globalThis.location?.hostname);
export const API_URL = LOCAL ? "http://127.0.0.1:54321" : SUPABASE_URL;
export const API_KEY = LOCAL
  ? "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0"
  : SUPABASE_KEY;

/** Calls a public database function without loading the Supabase library (62 KB): for pages visitors read. */
export async function rpcPublic(nom, params = {}, requete = "") {
  const res = await fetch(`${API_URL}/rest/v1/rpc/${nom}${requete}`, {
    method: "POST",
    headers: { apikey: API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(`${nom}: ${res.status}`);
  return res.status === 204 ? null : res.json(); // 204: the function returns nothing
}
