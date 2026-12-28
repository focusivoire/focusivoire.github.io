// The ENSEA book (livre.html), without an account:
//   lire         five free minutes: the addresses of a few pages, valid one minute
//   telecharger  a code against the whole PDF, with the buyer's name on every page
// The rules (time, number of pages, codes) are in supabase/migrations/20261228190000_livre.sql.
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { marquer } from "./marque.ts";

const PAGES = 776;
const PAR_APPEL = 4;
const JETON = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

const admin: SupabaseClient = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

async function lire(body: Record<string, unknown>) {
  const pages = [...new Set(Array.isArray(body.pages) ? body.pages : [])]
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= PAGES).slice(0, PAR_APPEL) as number[];
  if (!pages.length) return json({ ok: false, raison: "page" }, 400);
  const jeton = JETON.test(String(body.jeton)) ? body.jeton : null;
  const { data: essai, error } = await admin.rpc("essai_livre", { p_jeton: jeton, p_nombre: pages.length });
  if (error) throw error;
  if (!essai.ok) return json(essai);
  const { data, error: e2 } = await admin.storage.from("livre").createSignedUrls(pages.map((n) => `pages/${n}.webp`), 60);
  if (e2 || !data || data.some((d) => !d.signedUrl)) throw e2 || new Error("missing page");
  return json({ ...essai, adresses: Object.fromEntries(pages.map((n, i) => [n, data[i].signedUrl])) });
}

async function telecharger(body: Record<string, unknown>) {
  const { data: achat, error } = await admin.rpc("utiliser_code_livre", { p_code: String(body.code || "") });
  if (error) throw error;
  if (!achat.ok) return json(achat);
  const { data, error: e2 } = await admin.storage.from("livre").download("livre.pdf");
  if (e2 || !data) throw e2 || new Error("missing book");
  const pdf = marquer(new Uint8Array(await data.arrayBuffer()), achat.note, `${achat.code.slice(0, 4)}-${achat.code.slice(4)}`);
  return new Response(pdf, {
    headers: { ...CORS, "Content-Type": "application/pdf", "Content-Length": String(pdf.length), "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    if (body.action === "lire") return await lire(body);
    if (body.action === "telecharger") return await telecharger(body);
    return json({ ok: false, raison: "action" }, 400);
  } catch (err) {
    console.error(err);
    return json({ ok: false, raison: "panne" }, 500);
  }
});
