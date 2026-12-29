// The mock exam, on a local Supabase: nobody reads the paper before its time, nor the answers before theirs.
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
const dans = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const ID = "2099-01-01", fichiers = serveur.storage.from("concours-blanc");

test("the paper, then its answers, open at their own time", async () => {
  for (const n of ["sujet.pdf", "corrige.pdf"]) {
    assert.ifError((await fichiers.upload(`${ID}/${n}`, new Blob(["%PDF-1.4"]), { contentType: "application/pdf", upsert: true })).error);
  }
  // The way the page asks: several files at once, without an account.
  const lisibles = async () => {
    const res = await fetch(`${URL}/storage/v1/object/sign/concours-blanc`, {
      method: "POST",
      headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 60, paths: [`${ID}/sujet.pdf`, `${ID}/corrige.pdf`] }),
    });
    return (await res.json()).map((f) => Boolean(f.signedURL));
  };
  const regler = async (ouvre, corrige) => assert.ifError((await serveur.from("concours_blancs")
    .upsert({ id: ID, ouvre_le: dans(ouvre), corrige_le: corrige === null ? null : dans(corrige), parties: { sujet: [], corrige: [] } })).error);

  assert.deepEqual(await lisibles(), [false, false]); // no date yet
  await regler(1, 9);
  assert.deepEqual(await lisibles(), [false, false]);
  await regler(-1, null);
  assert.deepEqual(await lisibles(), [true, false]); // the answers have no date
  await regler(-1, 9);
  assert.deepEqual(await lisibles(), [true, false]);
  await regler(-9, -1);
  assert.deepEqual(await lisibles(), [true, true]);

  const { data, error } = await visiteur.rpc("concours_blanc");
  assert.ifError(error);
  assert.ok(data.id && data.maintenant && data.ouvre_le);
  assert.ok((await visiteur.from("concours_blancs").select("*")).error); // the table itself stays closed
  assert.ok((await visiteur.storage.from("concours-blanc").upload(`${ID}/sujet.pdf`, new Blob(["x"]), { upsert: true })).error);
  await fichiers.remove([`${ID}/sujet.pdf`, `${ID}/corrige.pdf`]);
  await serveur.from("concours_blancs").delete().eq("id", ID);
});
