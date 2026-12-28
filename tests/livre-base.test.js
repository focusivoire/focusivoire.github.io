// The ENSEA book: the clock, the codes and who may call what, on a local Supabase.
import { test } from "node:test";
import assert from "node:assert";
import { createClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_URL || "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const serveur = createClient(URL, SERVICE, { auth: { persistSession: false } });
const visiteur = createClient(URL, ANON, { auth: { persistSession: false } });

test("a visitor cannot reach the clock, the codes or the files directly", async () => {
  for (const [f, p] of [["essai_livre", { p_jeton: null, p_nombre: 1 }], ["utiliser_code_livre", { p_code: "X" }],
    ["creer_code_livre", { p_note: "X" }], ["liste_codes_livre", {}], ["modifier_code_livre", { p_code: "X", p_action: "liberer" }]]) {
    assert.ok((await visiteur.rpc(f, p)).error, f);
  }
  for (const t of ["codes_livre", "essais_livre"]) assert.ok((await visiteur.from(t).select("*")).error, t);
  assert.ok((await visiteur.storage.from("livre").download("livre.pdf")).error);
});

test("a trial keeps its clock from one call to the next, and stops at 150 pages", async () => {
  const essai = async (jeton, n) => (await serveur.rpc("essai_livre", { p_jeton: jeton, p_nombre: n })).data;
  const a = await essai(null, 4);
  assert.ok(a.ok && a.reste > 295 && a.reste <= 300);
  assert.strictEqual((await essai(a.jeton, 146)).jeton, a.jeton);
  assert.strictEqual((await essai(a.jeton, 1)).raison, "fini");
});

test("only an admin creates a code; it works, then can be blocked", async () => {
  const email = `livre-${Date.now()}@example.com`;
  const { data } = await serveur.auth.admin.createUser({ email, password: "secret-123", email_confirm: true });
  const chef = createClient(URL, ANON, { auth: { persistSession: false } });
  await chef.auth.signInWithPassword({ email, password: "secret-123" });
  await chef.from("profiles").insert({ id: data.user.id, display_name: "Chef", email, school: "", level: "lycee" });
  assert.ok((await chef.rpc("creer_code_livre", { p_note: "Awa" })).error);
  await serveur.from("profiles").update({ role: "admin" }).eq("id", data.user.id);
  const { data: code, error } = await chef.rpc("creer_code_livre", { p_note: "Awa Koné" });
  assert.ifError(error);
  const utiliser = async (c) => (await serveur.rpc("utiliser_code_livre", { p_code: c })).data;
  assert.deepStrictEqual(await utiliser(`livre-${code.slice(0, 4)}-${code.slice(4)}`), { ok: true, code, note: "Awa Koné" });
  assert.strictEqual((await utiliser(code)).ok, true); // a cut download, within the hour
  assert.ifError((await chef.rpc("modifier_code_livre", { p_code: code, p_action: "bloquer" })).error);
  assert.strictEqual((await utiliser(code)).raison, "bloque");
  assert.strictEqual((await utiliser("LIVRE-0000-0000")).raison, "inconnu");
});
