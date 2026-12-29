// The copies of the mock exam, on a local Supabase: who may send, when, who reads, and what the results show.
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
const ID = "copies-essai";

async function rpc(qui, nom, params) {
  const { data, error } = await qui.rpc(nom, params);
  assert.ifError(error);
  return data;
}
// The way the page sends: a plain request, without an account.
const envoyer = async (fichier) => (await fetch(`${URL}/storage/v1/object/copies/${fichier}`, {
  method: "POST",
  headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/pdf" },
  body: "%PDF-1.4",
})).ok;
async function membre(role) {
  const email = `copies-${role}-${Date.now()}@example.com`;
  const { data } = await serveur.auth.admin.createUser({ email, password: "secret-123", email_confirm: true });
  const m = createClient(URL, ANON, { auth: { persistSession: false } });
  await m.auth.signInWithPassword({ email, password: "secret-123" });
  await m.from("profiles").insert({ id: data.user.id, display_name: role, email, school: "", level: "lycee" });
  if (role !== "reader") assert.ifError((await serveur.from("profiles").update({ role }).eq("id", data.user.id)).error);
  return m;
}

test("a copy is sent without an account, marked by the team, then its mark goes online", async () => {
  // Far in the future compared with the other exams, so that it is the latest one: opened by hand below.
  const regler = async (ouvre, fin) => assert.ifError((await serveur.from("concours_blancs")
    .upsert({ id: ID, ouvre_le: ouvre, envoi_fin: fin, resultats_le: null, parties: {} })).error);
  await serveur.from("concours_blancs").delete().neq("id", ID);

  await regler(dans(1), dans(5));
  assert.strictEqual((await rpc(visiteur, "deposer_copie", { p_nom: "Awa" })).raison, "ferme");
  await regler(dans(-5), null);
  assert.strictEqual((await rpc(visiteur, "deposer_copie", { p_nom: "Awa" })).raison, "fini"); // copies are not collected
  await regler(dans(-5), dans(-1));
  assert.strictEqual((await rpc(visiteur, "deposer_copie", { p_nom: "Awa" })).raison, "fini");
  await regler(dans(-5), dans(1));
  assert.strictEqual((await rpc(visiteur, "deposer_copie", { p_nom: " A " })).raison, "nom");

  const a = await rpc(visiteur, "deposer_copie", { p_nom: "  Awa   Koné " });
  assert.strictEqual(a.fichier, `${ID}/${a.copie}-1.pdf`);
  assert.strictEqual(await rpc(visiteur, "copie_recue", { p_copie: a.copie }), null); // nothing sent yet
  assert.ok(!await envoyer(`${ID}/n-importe-quoi.pdf`));
  assert.ok(!await envoyer(`${ID}/${a.copie}-2.pdf`));
  assert.ok(await envoyer(a.fichier));
  const recue = await rpc(visiteur, "copie_recue", { p_copie: a.copie });
  assert.deepEqual([recue.numero, recue.nom, recue.envois], [1, "Awa Koné", 1]);
  assert.strictEqual((await rpc(visiteur, "copie_recue", { p_copie: a.copie })).envois, 1); // called twice: counted once

  // Sent again: same copy, same number, new file. Three times at most.
  for (const n of [2, 3]) {
    const suite = await rpc(visiteur, "deposer_copie", { p_nom: "Awa Koné", p_copie: a.copie });
    assert.strictEqual(suite.fichier, `${ID}/${a.copie}-${n}.pdf`);
    assert.ok(await envoyer(suite.fichier));
    assert.strictEqual((await rpc(visiteur, "copie_recue", { p_copie: a.copie })).numero, 1);
  }
  assert.strictEqual((await rpc(visiteur, "deposer_copie", { p_nom: "Awa Koné", p_copie: a.copie })).raison, "assez");

  const autres = {};
  for (const nom of ["Yao", "Sans note", "Hors jeu"]) {
    autres[nom] = await rpc(visiteur, "deposer_copie", { p_nom: nom });
    assert.ok(await envoyer(autres[nom].fichier));
    await rpc(visiteur, "copie_recue", { p_copie: autres[nom].copie });
  }

  // A visitor and an ordinary member read nothing and mark nothing.
  const lecteur = await membre("reader"), prof = await membre("moderator"), chef = await membre("admin");
  for (const qui of [visiteur, lecteur]) {
    assert.ok((await qui.from("concours_copies").select("*")).error);
    assert.ok((await qui.storage.from("copies").download(a.fichier)).error);
    assert.ok((await qui.rpc("liste_copies")).error);
    assert.ok((await qui.rpc("noter_copie", { p_copie: a.copie, p_note: 20 })).error);
    assert.ok((await qui.rpc("retirer_copie", { p_copie: a.copie, p_retiree: true })).error);
    assert.ok((await qui.rpc("publier_resultats", { p_publier: true })).error);
  }

  const liste = await rpc(prof, "liste_copies");
  assert.deepEqual(liste.copies.map((k) => [k.numero, k.nom, k.fichiers.length]), [[1, "Awa Koné", 3], [2, "Yao", 1], [3, "Sans note", 1], [4, "Hors jeu", 1]]);
  assert.ok(liste.copies[0].fichiers.at(-1).endsWith("-3.pdf"));
  assert.ok((await prof.storage.from("copies").createSignedUrl(liste.copies[0].fichiers.at(-1), 60)).data.signedUrl);
  await rpc(prof, "noter_copie", { p_copie: a.copie, p_note: 14.5, p_mot: "Bien rédigé." });
  await rpc(prof, "noter_copie", { p_copie: autres.Yao.copie, p_note: 6 });
  await rpc(prof, "noter_copie", { p_copie: autres["Hors jeu"].copie, p_note: 19 });
  await rpc(prof, "retirer_copie", { p_copie: autres["Hors jeu"].copie, p_retiree: true });
  assert.ok((await prof.rpc("noter_copie", { p_copie: a.copie, p_note: 21 })).error);

  // Before the announcement, nobody sees a mark, not even their own.
  const avant = await rpc(visiteur, "resultats_concours", { p_copie: a.copie });
  assert.deepEqual([avant.publie, avant.corriges, avant.liste, avant.moi.note], [false, 0, [], null]);

  assert.ok((await prof.rpc("publier_resultats", { p_publier: true })).error); // the admin only
  await rpc(chef, "publier_resultats", { p_publier: true });
  const apres = await rpc(visiteur, "resultats_concours", { p_copie: autres.Yao.copie });
  assert.deepEqual([apres.publie, apres.corriges, apres.liste], [true, 2, [{ rang: 1, nom: "Awa Koné", note: 14.5 }]]); // below 10: no name
  assert.deepEqual([apres.moi.note, apres.moi.rang], [6, 2]);
  assert.strictEqual((await rpc(visiteur, "resultats_concours", {})).moi, null);
  await rpc(chef, "publier_resultats", { p_publier: false });
  assert.strictEqual((await rpc(visiteur, "resultats_concours", {})).publie, false);

  await prof.storage.from("copies").remove((await rpc(prof, "liste_copies")).copies.flatMap((k) => k.fichiers));
  assert.deepEqual((await rpc(prof, "liste_copies")).copies.map((k) => k.fichiers.length), [0, 0, 0, 0]);
  await serveur.from("concours_copies").delete().eq("concours_id", ID);
  await serveur.from("concours_blancs").delete().eq("id", ID);
});
