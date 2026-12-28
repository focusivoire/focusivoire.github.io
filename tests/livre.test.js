// The ENSEA book: what the Edge Function hands out, and the buyer's name in the PDF. No Supabase needed.
import { test, before } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { chargerFonctionLivre } from "./fonction-livre.js";
import { marquer, PLACE } from "../supabase/functions/livre/marque.ts";

const lettres = (o) => Buffer.from(o).toString("latin1");
const faux = (place = "~".repeat(PLACE)) => new Uint8Array(Buffer.from(`%PDF ~~~ stream (${place}) Tj endstream ~~`, "latin1"));

test("the name takes the place kept for it, and the file keeps its size", () => {
  const avant = faux();
  for (let decalage = 0; decalage < PLACE; decalage += 7) { // wherever the place falls in the file
    const pdf = new Uint8Array([...new Uint8Array(decalage), ...avant]);
    const apres = marquer(pdf, " Awa Koné ", "ABCD-EFGH");
    assert.strictEqual(apres.length, pdf.length);
    assert.ok(lettres(apres).includes("(Exemplaire vendu à Awa Koné, code ABCD-EFGH. focusivoire.com "));
    assert.ok(lettres(apres).endsWith(") Tj endstream ~~"));
  }
  assert.ok(lettres(avant).includes("~".repeat(PLACE)), "the original is left alone");
});

test("no name can break the PDF", () => {
  const texte = (nom) => lettres(marquer(faux(), nom, "ABCD-EFGH")).match(/vendu à (.*), code/s)[1];
  assert.strictEqual(texte("N'Dri (Paul) \\"), "N'Dri \\(Paul\\) \\\\");
  assert.strictEqual(texte("Akɔua Šárka 😀\n"), "Ak?ua Sárka ?");
  assert.match(texte("(".repeat(80)), /^(\\\(){40,}$/);
  assert.throws(() => marquer(faux("~".repeat(PLACE - 1)), "Awa", "ABCD-EFGH"));
});

const appels = [];
let reponse = { ok: true, jeton: "j", reste: 300 };
let repondre; // loaded in before(): with --test-force-exit, Node 22 leaves during a top-level await
before(async () => {
  repondre = await chargerFonctionLivre({
    rpc: async (nom, p) => { appels.push([nom, p]); return { data: reponse }; },
    storage: { from: () => ({
      createSignedUrls: async (f) => ({ data: f.map((x) => ({ signedUrl: `signe:${x}` })) }),
      download: async () => ({ data: new Blob([faux()]) }),
    }) },
  });
});
const appeler = (corps) => repondre(new Request("http://local/", { method: "POST", body: JSON.stringify(corps) }));

test("a trial gets the pages it asks for, four at a time, and nothing once it is over", async () => {
  const jeton = "11111111-2222-3333-4444-555555555555";
  const r = await (await appeler({ action: "lire", jeton, pages: [5, 5, 6, 0, 777, "8", 7, 9, 10] })).json();
  assert.deepStrictEqual(r.adresses, { 5: "signe:pages/5.webp", 6: "signe:pages/6.webp", 7: "signe:pages/7.webp", 9: "signe:pages/9.webp" });
  assert.deepStrictEqual(appels.pop(), ["essai_livre", { p_jeton: jeton, p_nombre: 4 }]);
  assert.strictEqual((await appeler({ action: "lire", jeton: "x' or 1=1", pages: [1] })).status, 200);
  assert.strictEqual(appels.pop()[1].p_jeton, null);
  assert.strictEqual((await appeler({ action: "lire", pages: ["../livre.pdf"] })).status, 400);
  reponse = { ok: false, raison: "fini" };
  assert.deepStrictEqual(await (await appeler({ action: "lire", jeton, pages: [1] })).json(), reponse);
});

test("the PDF comes only with a good code", async () => {
  reponse = { ok: false, raison: "inconnu" };
  assert.deepStrictEqual(await (await appeler({ action: "telecharger", code: "x" })).json(), reponse);
  reponse = { ok: true, code: "ABCDEFGH", note: "Awa Koné" };
  const r = await appeler({ action: "telecharger", code: "LIVRE-ABCD-EFGH" });
  assert.strictEqual(r.headers.get("Content-Type"), "application/pdf");
  assert.ok(lettres(await r.arrayBuffer()).includes("Awa Koné, code ABCD-EFGH"));
});

test("the page and the function agree on the number of pages, and no page of the book is in this repository", () => {
  const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const n = (f) => lire(f).match(/PAGES = (\d+)/)[1];
  assert.strictEqual(n("scripts/livre.js"), n("supabase/functions/livre/index.ts"));
  for (const [, p] of lire("livre.html").matchAll(/data-page="(\d+)"/g)) assert.ok(Number(p) <= Number(n("scripts/livre.js")));
});
