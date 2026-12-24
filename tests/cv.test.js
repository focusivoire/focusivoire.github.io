// ENSEA CV: one page whatever the student writes, and a well-formed PDF. No Supabase needed.
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { MoteurCV } from "../scripts/cv-moteur.js";
import { EXEMPLE_CV } from "../scripts/cv-exemple.js";

const police = (f) => new Uint8Array(readFileSync(new URL(`../fonts/cv/${f}.bin`, import.meta.url)));
const polices = { n: police("n"), g: police("g"), t: police("t") };

test("the example fits on one page and the PDF opens", async () => {
  const page = MoteurCV.composer(EXEMPLE_CV);
  assert.strictEqual(page.deborde, false);
  const doc = await PDFDocument.load(MoteurCV.pdf(page, "CV Awa Marie Koné", polices));
  assert.strictEqual(doc.getPageCount(), 1);
  assert.strictEqual(doc.getTitle(), "CV Awa Marie Koné");
});

test("the xref table points at the objects (strict readers need it)", () => {
  const s = Buffer.from(MoteurCV.pdf(MoteurCV.composer(EXEMPLE_CV), "CV", polices)).toString("latin1");
  const xref = Number(s.match(/startxref\n(\d+)/)[1]);
  assert.ok(s.startsWith("xref", xref));
  s.slice(xref).match(/\d{10} 00000 n/g).forEach((l, i) => assert.ok(s.startsWith(`${i + 1} 0 obj`, parseInt(l, 10))));
});

test("a CV that is too long is reported, an empty one does not crash", () => {
  const experiences = Array(18).fill(EXEMPLE_CV.experiences[0]);
  assert.strictEqual(MoteurCV.composer({ ...EXEMPLE_CV, experiences }).deborde, true);
  assert.strictEqual(MoteurCV.composer({}).deborde, false);
});

test("letters the fonts do not have never break the file", async () => {
  const d = { ...EXEMPLE_CV, prenoms: "Akɔua Šárka 😀", nom: "N'Dri (\\)" };
  await PDFDocument.load(MoteurCV.pdf(MoteurCV.composer(d), "CV", polices));
});
