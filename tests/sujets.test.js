// The board of the home page, scripts/sujets.js and the ENSEA page must list the same papers. No database needed.
import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import "../scripts/sujets.js";
import { rangeeDe, entreeDe, completer } from "../scripts/series.js";
import { LEVELS, groupeLabel } from "../scripts/catalog.js";
import { joursText } from "../scripts/dates.js";
import { reste, limite } from "../scripts/enigme.js";
import { suiviDe } from "../scripts/memoire.js";

const C = globalThis.CATALOGUE, racine = new URL("../", import.meta.url);
const page = (f) => readFileSync(new URL(f, racine), "utf8");

test("index.html shows every paper of scripts/sujets.js, under the right year", () => {
  const cases = [...page("index.html").matchAll(/<li[^>]*data-id="([^"]+)"[^>]*>.*?<b>(\d{4})<\/b>/gs)].map((m) => [m[1], Number(m[2])]);
  assert.deepEqual(new Map(cases), new Map(C.sujets.map((s) => [s.id, s.an])));
  assert.equal(cases.length, C.sujets.length);
});

test("the home page opens on a shelf that has papers", () => {
  const ecrits = new RegExp(page("index.html").match(/ecrits = \/(.+?)\/;/)[1]);
  for (const n of Object.keys(LEVELS)) {
    assert.equal(ecrits.test(n), C.sujets.some((s) => C.serie(s.serie).pour.split(" ").includes(n)), n);
  }
});

test("the ENSEA page lists the same ENSEA papers", () => {
  const liens = [...page("anciens-sujets-ensea.html").matchAll(/lire\.html\?doc=([\w-]+)/g)].map((m) => m[1]).sort();
  assert.deepEqual(liens, C.sujets.filter((s) => C.serie(s.serie).ecole === "ENSEA").map((s) => s.id).sort());
});

test("page 1 only: the pictures exist, and no other page of a paper is public", () => {
  for (const s of C.sujets.filter((x) => x.image)) {
    for (const l of [600, 900]) assert.ok(existsSync(new URL(`images/${s.serie}-${s.an}-${l}.webp`, racine)), C.nom(s));
  }
  assert.deepEqual(readdirSync(new URL("images/", racine)).filter((f) => !/^(logo\.webp|mot\.svg|cv-exemple\.webp|livre-couverture\.webp|[a-z0-9-]+-\d{4}-(600|900)\.webp)$/.test(f)), []);
});

test("the deposit list offers every class and every contest of scripts/catalog.js", () => {
  const liste = page("deposer.html").match(/<select[^>]*name="rayon">(.*?)<\/select>/s)[1];
  const dite = [...liste.matchAll(/<option value="([^"]+)">([^<]+)</g)].map((m) => [m[1], m[2]]);
  const classes = ["lycee", "prepa", "universite"].flatMap((level) => Object.keys(LEVELS[level].classes).map((classe) => [`${level}/${classe}`, groupeLabel({ level, classe })]));
  const concours = Object.keys(LEVELS.concours.subjects).map((s) => `concours/${s}`);
  assert.deepEqual(dite.filter(([v]) => !v.startsWith("concours")), classes);
  assert.deepEqual(dite.map(([v]) => v).filter((v) => v.startsWith("concours")), [...concours, "concours/autre"]);
});

test("a hatched class of the home page goes away when its first paper arrives", () => {
  const cases = [...page("index.html").matchAll(/data-groupe="([^"]+)"><a href="deposer\.html\?niveau=(\w+)&amp;(classe|matiere)=(\w+)"/g)];
  assert.ok(cases.length >= 10);
  for (const [, groupes, level, quoi, cle] of cases) {
    assert.ok(groupes.split("|").includes(groupeLabel({ level, [quoi === "classe" ? "classe" : "subject"]: cle })), `${groupes}: ${cle}`);
  }
});

test("every file the service worker saves exists", () => {
  const liste = page("sw.js").match(/const PAGES = \[(.*?)\];/s)[1];
  for (const [, f] of liste.matchAll(/"([^"]+)"/g)) assert.ok(existsSync(new URL(f, racine)), f);
});

test("a published paper goes to its row", () => {
  const cle = (title, subject = "ensea", plus = {}) => rangeeDe({ title, subject, level: "concours", classe: "entree", kind: "examen", year: 2024, ...plus }).cle;
  assert.equal(cle("Présélection ENSEA AS 2024 – Mathématiques"), "preselection");
  assert.equal(cle("Présélection AS 2022 – Maths"), "preselection");
  assert.equal(cle("Concours AS 2021"), "as");
  assert.equal(cle("Concours ISE Cycle long et Analyste statisticien (CL/AS) 2024"), "as");
  assert.equal(cle("Concours ISE option Mathématiques 2024"), "ise-maths");
  assert.equal(cle("ISE maths 2021"), "ise-maths");
  assert.equal(cle("ISE économie 2021"), "ise-eco");
  assert.equal(cle("Présélection AS 2020", "ensea", { kind: "corrige" }), "preselection-corrige");
});

test("papers of lycée, prépa and university: a cell per year for exams, a line per paper for class tests", () => {
  const de = (title, level, classe, subject, kind = "examen", year = 2025, school = "") => entreeDe({ id: "x", title, level, classe, subject, kind, year, school, page_count: 2 });
  const vu = (s) => [s.ecole, s.nomSerie, Boolean(s.liste), s.texte, C.nom(s)];
  assert.deepEqual(vu(de("BAC D 2005 – Mathématiques", "lycee", "terminale", "maths", "examen", 2005)), ["Terminale", "BAC D, maths", false, "", "BAC D, maths 2005"]);
  assert.equal(de("Bac D 2024 – Maths", "lycee", "terminale", "maths", "examen", 2024).serie, de("BAC D 2005 – Mathématiques", "lycee", "terminale", "maths", "examen", 2005).serie);
  assert.deepEqual(vu(de("BEPC 2025 – Physique-chimie", "lycee", "3e", "physique-chimie")).slice(0, 2), ["Troisième", "BEPC, physique-chimie"]);
  assert.deepEqual(vu(de("DS n° 3 2025 – Chimie, Prépa 1re année", "prepa", "prepa1", "chimie", "devoir", 2025, "Lycée X")), ["Prépa 1re année", "Devoirs de chimie", true, "DS n° 3, Lycée X", "DS n° 3, chimie 2025"]);
  assert.deepEqual(vu(de("Concours blanc 2025 – Maths, Prépa 2e année", "prepa", "prepa2", "maths")).slice(0, 3), ["Prépa 2e année", "Concours blanc, maths", false]);
  assert.deepEqual(vu(de("Partiel d’algèbre 2025 – Licence 1", "universite", "l1", "maths")).slice(0, 3), ["Licence 1", "Partiel d’algèbre", false]);
  assert.deepEqual(vu(de("Corrigé du bac D 2025 – Maths", "lycee", "terminale", "maths", "corrige")).slice(1, 4), ["Corrigés de maths", true, "Corrigé du bac D"]);
  assert.deepEqual(vu(de("Concours INP-HB 2025 – Physique", "concours", "entree", "inphb")), ["INP-HB", "Physique", false, "", "Concours INP-HB, physique 2025"]);
  assert.equal(de("Concours d’entrée à l’INP-HB 2024 – Physique", "concours", "entree", "inphb", "examen", 2024).nomSerie, "Physique");
  assert.deepEqual(vu(de("Concours d’entrée 2025 – Maths, INP-HB", "concours", "entree", "inphb")), ["INP-HB", "Concours d’entrée, maths", false, "", "Concours d’entrée, maths 2025"]);
  assert.deepEqual(vu(de("Concours ESATIC 2025", "concours", "entree", "esatic")), ["ESATIC", "Concours ESATIC", false, "", "Concours ESATIC 2025"]);
  assert.deepEqual(vu(de("Concours CAFOP 2025 – Français", "concours", "entree", "Concours CAFOP")), ["Concours CAFOP", "Français", false, "", "Concours CAFOP, français 2025"]);
  assert.equal(vu(de("2025", "lycee", "à préciser", "à préciser"))[0], "Autres classes");
  assert.equal(C.detail(de("DS n° 3 2025 – Chimie", "prepa", "prepa1", "chimie", "devoir", 2025, "Lycée X")), "Prépa 1re année, Lycée X, 2\u00a0pages.");
});

test("the board follows what is published", () => {
  const avant = C.sujets, docs = avant.slice(1).map((s) => ({ id: s.id }));
  const nouveau = { id: "x", title: "Présélection AS 2022 – Maths", subject: "ensea", level: "concours", classe: "entree", kind: "examen", year: 2022, page_count: 3 };
  const { ajoutes, retires } = completer([...docs, nouveau]);
  assert.deepEqual([ajoutes.map((s) => [s.serie, s.an]), retires], [[["preselection", 2022]], [avant[0]]]);
  assert.equal(C.nom(C.sujet("x")), "Présélection AS 2022");
  C.sujets = avant;
});

test("next paper: older years first, then the other rows, then nothing", () => {
  const [a, b] = C.sujets;
  assert.equal(C.suivant(a.id, []).id, b.id);
  assert.equal(C.suivant(a.id, [b.id]).id, C.sujets[2].id);
  assert.notEqual(C.suivant(a.id, C.sujets.filter((s) => s.serie === a.serie).map((s) => s.id)).serie, a.serie);
  assert.equal(C.suivant(a.id, C.sujets.map((s) => s.id)), undefined);
  // From the lycée shelf, a contest open to lycée never leads to the ENSEA papers.
  const avant = C.sujets, deux = { id: "y", serie: "z", an: 2024, ecole: "École Z", nomSerie: "Terminale C", pour: "concours lycee" };
  C.sujets = [...avant, deux];
  assert.equal(C.suivant("y", ["y"], "lycee"), undefined);
  assert.equal(C.ecole(C.suivant("y", ["y"], "concours")), "ENSEA");
  C.sujets = avant;
});

test("countdowns", () => {
  const jour = new Date(2026, 11, 24, 23, 30);
  assert.deepEqual(["2026-12-23", "2026-12-24", "2026-12-25", "2027-02-05"].map((d) => joursText(d, jour)), ["passé", "aujourd’hui", "demain", "dans 43\u00a0jours"]);
  const h = new Date(Date.UTC(2026, 11, 24, 12));
  assert.match(reste("2026-12-25T07:00:00Z", h), /19\u00a0h/);
  assert.equal(reste("2026-12-24T11:00:00Z", h), "");
  assert.deepEqual(["2026-12-24T18:00:00Z", "2026-12-25T07:00:00Z", "2026-12-28T07:30:00Z"].map((f) => limite(f, h)), ["aujourd’hui, 18\u00a0h", "demain, 7\u00a0h", "lundi 28 décembre, 7\u00a0h\u00a030"]);
});

test("marks of the member: done, and kept (favourites and the older to-do list together)", () => {
  assert.deepEqual(suiviDe([{ document_id: "a", travaille_le: "2026-12-20" }, { document_id: "b", favori: true }, { document_id: "c", a_faire: true, travaille_le: "2026-12-21" }]), { faits: ["a", "c"], gardes: ["b", "c"] });
  assert.deepEqual(suiviDe(null), { faits: [], gardes: [] });
});
