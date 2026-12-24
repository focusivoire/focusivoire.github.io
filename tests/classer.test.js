// From the words of a student to the shelf of the library (scripts/classer.js). No database needed.
import { test } from "node:test";
import assert from "node:assert";
import { lire, classer, deviner, rangerDemande, titreDe, detailsDe, decrireDemande } from "../scripts/classer.js";

const rayon = (lequel, matiere, choisi) => {
  const { level, classe, subject, kind } = classer({ lequel, matiere, rayon: choisi });
  return [level, classe, subject, kind].join("/");
};

test("the words fill in the class or the contest", () => {
  for (const [mots, attendu] of Object.entries({
    "Bac D": "lycee/terminale", "bac blanc": "lycee/terminale", "Devoir de Terminale": "lycee/terminale", "devoir 1ère C": "lycee/premiere",
    "Seconde C": "lycee/seconde", "BEPC": "lycee/troisieme", "Devoir de 3e": "lycee/troisieme",
    "DS de MPSI": "prepa/prepa1", "Prépa 1re année": "prepa/prepa1", "Prépa 2e année": "prepa/prepa2", "Concours blanc MP": "prepa/prepa2", "BCPST 2": "prepa/prepa2",
    "BTS blanc": "universite/bts", "Licence 2": "universite/l2", "L3": "universite/l3", "Master 1": "universite/m1",
    "Présélection AS": "concours/ensea", "ISE maths": "concours/ensea", "Concours INP-HB": "concours/inphb", "Esatic": "concours/esatic",
    "DS n° 3": "", "Devoir de classe": "", "Concours de la police": "", "Classe prépa": "", "": "",
  })) assert.equal(deviner(mots), attendu, mots);
});

test("contests go to their school", () => {
  assert.equal(rayon("Présélection AS", "Maths"), "concours/entree/ensea/examen");
  assert.equal(rayon("concours as", "maths"), "concours/entree/ensea/examen");
  assert.equal(rayon("Concours d’entrée", "Physique", "concours/inphb"), "concours/entree/inphb/examen");
  assert.equal(rayon("Corrigé présélection AS", "Maths"), "concours/entree/ensea/corrige");
  assert.equal(rayon("Concours de la police", "Français", "concours/autre"), "concours/entree/Concours de la police/examen");
});

test("school papers go to their class and subject", () => {
  assert.equal(rayon("Bac D", "maths"), "lycee/terminale/maths/examen");
  assert.equal(rayon("Bac C", "Physique-chimie"), "lycee/terminale/physique-chimie/examen");
  assert.equal(rayon("Bac C", "Chimie"), "lycee/terminale/physique-chimie/examen"); // one subject at lycée
  assert.equal(rayon("Bac A1", "philosophie"), "lycee/terminale/Philosophie/examen");
  assert.equal(rayon("Devoir n° 2", "SVT", "lycee/premiere"), "lycee/premiere/svt/devoir");
  assert.equal(rayon("Cours sur les suites", "maths", "lycee/terminale"), "lycee/terminale/maths/cours");
  assert.equal(rayon("DS n° 3", "chimie", "prepa/prepa1"), "prepa/prepa1/chimie/devoir");
  assert.equal(rayon("Concours blanc", "info", "prepa/prepa2"), "prepa/prepa2/informatique/examen");
  assert.equal(rayon("Partiel d’algèbre", "", "universite/l1"), "universite/l1/maths/examen");
  assert.equal(rayon("Examen", "Droit", "universite/l3"), "universite/l3/Droit/examen");
  assert.equal(rayon("Bac blanc", "maths", "lycee/premiere"), "lycee/premiere/maths/examen"); // the list wins over the words
});

test("every shelf fits the limits of the database", () => {
  const long = "Un très long nom de concours que personne n’écrira jamais en entier, sauf ici";
  for (const choisi of [undefined, "", "lycee/seconde", "prepa/prepa1", "universite/m2", "concours/autre", "n’importe/quoi"]) {
    for (const mot of ["", "x", long]) {
      const r = classer({ lequel: mot, matiere: mot, rayon: choisi });
      assert.ok(["lycee", "concours", "prepa", "universite"].includes(r.level));
      assert.ok(["devoir", "examen", "cours", "corrige"].includes(r.kind));
      for (const k of ["classe", "subject"]) assert.ok(r[k].length >= 1 && r[k].length <= 40, `${k}: ${r[k]}`);
      assert.ok(titreDe({ lequel: mot || "x", matiere: mot, rayon: choisi, annee: 2025 }).length <= 140);
    }
  }
});

test("the year typed with the name is understood, and never written twice", () => {
  assert.deepEqual(lire({ lequel: " bac d  2005 ", matiere: " maths ", annee: "" }), { lequel: "Bac D", matiere: "maths", annee: 2005 });
  assert.deepEqual(lire({ lequel: "Présélection AS", annee: "2022" }), { lequel: "Présélection AS", matiere: "", annee: 2022 });
  assert.equal(lire({ lequel: "Bac C", matiere: "Physique chimie" }).matiere, "physique-chimie");
  assert.equal(lire({ lequel: "Bac A", matiere: "Histoire-Géo" }).matiere, "histoire-géographie");
});

test("the title says the class only when the words do not", () => {
  assert.equal(titreDe({ lequel: "Bac D", matiere: "maths", annee: 2005, rayon: "lycee/terminale" }), "Bac D 2005 – Maths");
  assert.equal(titreDe({ lequel: "ISE maths", matiere: "Maths", annee: 2021, rayon: "concours/ensea" }), "ISE maths 2021");
  assert.equal(titreDe({ lequel: "DS n° 3", matiere: "chimie", annee: 2026, rayon: "prepa/prepa1" }), "DS n° 3 2026 – Chimie, Prépa 1re année");
  assert.equal(titreDe({ lequel: "Concours d’entrée", matiere: "maths", annee: 2025, rayon: "concours/inphb" }), "Concours d’entrée 2025 – Maths, INP-HB");
  assert.equal(detailsDe({ lequel: "Bac D", matiere: "maths", rayon: "lycee/terminale" }), "Bac D, maths");
  assert.equal(detailsDe({ lequel: "DS n° 3", matiere: "chimie", rayon: "prepa/prepa1" }), "DS n° 3, chimie, Prépa 1re année");
});

test("a paper sent for a request goes to the class of the request", () => {
  const r = { level: "prepa", subject: "chimie", kind: "devoir", details: "DS n° 3, chimie, Prépa 1re année" };
  assert.equal(rangerDemande({ ...r, classe: "prepa1" }).classe, "prepa1");
  assert.equal(rangerDemande({ ...r, classe: "DS n° 3" }).classe, "prepa1"); // two requests of one shelf, kept apart by their words
  assert.equal(rangerDemande({ ...r, classe: "DS n° 3", details: "DS n° 3" }).classe, "à préciser");
  assert.deepEqual(rangerDemande({ level: "concours", classe: "Présélection AS", subject: "ensea", kind: "examen" }), { level: "concours", classe: "Présélection AS", subject: "ensea", kind: "examen" });
});

test("a request is shown in full, whatever the student typed beside the lists", () => {
  const lycee = { level: "lycee", classe: "terminale", subject: "maths", kind: "examen", year: null, details: "" };
  const dit = (x) => { const { titre, mots } = decrireDemande({ ...lycee, ...x }); return mots ? `${titre} | ${mots}` : titre; };
  assert.equal(dit({ details: "D" }), "Mathématiques, Terminale D, examen");
  assert.equal(dit({ details: "D", year: 2005 }), "Mathématiques, Terminale D, examen 2005");
  assert.equal(dit({ details: "Bac D, maths", year: 2005 }), "Mathématiques, Terminale D, examen 2005");
  assert.equal(dit({ details: "Bac C, maths", classe: "Bac C" }), "Mathématiques, Terminale C, examen");
  assert.equal(dit({ details: "BAC série D, session normale", year: 2019 }), "Mathématiques, Terminale D, examen 2019 | session normale");
  assert.equal(dit({}), "Mathématiques, Terminale, examen");
  const prepa = { level: "prepa", classe: "prepa1", subject: "chimie", kind: "devoir", year: 2009 };
  assert.equal(dit({ ...prepa, details: "DS n° 5, chimie, Prépa 1re année" }), "Chimie, Prépa 1re année, devoir 2009 | DS n° 5");
  const ensea = { level: "concours", classe: "entree", subject: "ensea" };
  assert.equal(dit({ ...ensea, kind: "corrige", year: 2020, details: "Présélection AS 2020" }), "ENSEA, Présélection AS, corrigé 2020");
  assert.equal(dit({ ...ensea, subject: "Police nationale", details: "Police nationale, français" }), "Police nationale, français, examen");
});
