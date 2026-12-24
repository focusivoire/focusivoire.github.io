// Which group and which row of the board a published document belongs to (scripts/sujets.js holds the known rows).
import { fold } from "./search.js";
import { LEVELS, KINDS, INCONNU, groupeLabel, subjectLabel, classeLabel } from "./catalog.js";
import { rpcPublic } from "./supabase-config.js";

/** « BAC D 2005 – Mathématiques » → ["BAC D", "Mathématiques"]: the year is already in the cell. */
function parties(titre, an) {
  const l = String(titre).replace(new RegExp(`\\b${an}\\b`, "g"), "").replace(/\s+/g, " ").split(/ [–-] |,/)
    .map((m) => m.replace(/^[\s–-]+|[\s–-]+$/g, "")).filter(Boolean);
  return l.length ? l : [String(titre)];
}

function connue(doc) {
  const t = fold(doc.title);
  if (doc.level !== "concours" || doc.kind === "cours") return "";
  if (doc.subject === "olympiade" && /miss mathematique/.test(t)) {
    return doc.classe === "troisieme" || /\b3e\b|troisieme/.test(t) ? "miss-3e" : "miss-tle";
  }
  if (doc.subject !== "ensea") return "";
  if (/preselection/.test(t)) return "preselection";
  if (/economie/.test(t)) return "ise-eco";
  if (/option math|ise maths?\b/.test(t)) return "ise-maths";
  return /analyste statisticien|cycle long|concours as\b/.test(t) ? "as" : "";
}

const COURTES = { maths: "maths", svt: "SVT", francais: "français", economie: "économie" };
/** « maths », « SVT », « philosophie »: the subject inside a sentence. A contest has a school there, not a subject. */
function matiere({ level, subject }) {
  if (level === "concours" || !subject || subject === INCONNU || subject === "autre") return "";
  const t = COURTES[subject] || subjectLabel(level, subject);
  return t === t.toUpperCase() ? t : t.charAt(0).toLowerCase() + t.slice(1).replace("-Ch", "-ch");
}
// « Mathématiques », « Maths », « maths » → « maths », wherever it is written
const CONNUES = new Map(Object.entries(LEVELS).flatMap(([level, { subjects }]) => Object.entries(subjects)
  .map(([subject, label]) => [matiere({ level, subject }), subject, label]).filter(([m]) => m)
  .flatMap(([m, subject, label]) => [m, subject, label].map((x) => [fold(x), m]))));
const de = (mot) => (/^[aeiouyhéèê]/i.test(mot) ? `d’${mot}` : `de ${mot}`);
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);

const PLURIELS = { devoir: "Devoirs", corrige: "Corrigés", cours: "Cours" };
const rang = (liste, cle) => String(1 + liste.indexOf(cle) || 50).padStart(2, "0");

/**
 * The row: { cle, ecole, nom, pour, ordre, court }, plus `liste` and `texte` when it holds one line per paper.
 * An exam comes back every year: one cell per year. Class tests, lessons and corrections do not: one line each.
 * `court` is the title of the paper alone, « Bac D, maths »; `texte` what a line adds to its row, « DS n° 3 ».
 */
export function rangeeDe(doc) {
  const cle = connue(doc), corrige = doc.kind === "corrige";
  if (cle) {
    const { ecole, nom, pour } = globalThis.CATALOGUE.serie(cle);
    return corrige ? { cle: `${cle}-corrige`, ecole, nom: `${nom}, corrigé`, pour, apres: cle } : { cle, ecole, nom, pour };
  }
  const ecole = groupeLabel(doc), m = matiere(doc), liste = Boolean(PLURIELS[doc.kind]) && !(corrige && doc.level === "concours");
  const tous = parties(doc.title, doc.year).map((x) => CONNUES.get(fold(x)) || (m && fold(x) === fold(m) ? m : x));
  // « Concours INP-HB, physique » is the row « Physique » of the group INP-HB
  const redite = new RegExp(`^(concours )?(d.entree )?((a|au|de|du) )?(l.)?${fold(ecole).replace(/[^a-z0-9]+/g, ".?")}$`);
  const mots = tous.filter((x) => !redite.test(fold(x)));
  const court = majuscule((redite.test(fold(tous[0])) ? tous : mots).join(", "));
  const nom = liste ? `${PLURIELS[doc.kind]}${m && ` ${de(m)}`}` : majuscule(mots.join(", ")) || court;
  const r = {
    cle: fold(`${ecole} ${nom}`).replace(/[^a-z0-9]+/g, "-"), ecole, nom, court, pour: LEVELS[doc.level] ? doc.level : "concours",
    // exams, then the mock ones, then class tests; the subjects in the order of the catalogue
    ordre: `${rang(Object.keys(KINDS), doc.kind)}${/blanc/i.test(nom) ? 1 : 0}${rang(Object.keys(LEVELS[doc.level]?.subjects || {}), doc.subject)}${fold(nom)}`,
  };
  if (corrige && !liste) return { ...r, cle: `${r.cle}-corrige`, nom: /corrig/i.test(nom) ? nom : `${nom}, corrigé` };
  return liste ? { ...r, liste, texte: majuscule(mots.filter((x) => x !== m).join(", ")) || doc.school || nom } : r;
}

/** Groups in the order of the board: the classes, then the schools; anything new comes before the olympiads. */
const GROUPES = ["lycee", "prepa", "universite"].flatMap((level) => Object.keys(LEVELS[level].classes).map((classe) => groupeLabel({ level, classe })))
  .concat(["ensea", "inphb", "esatic"].map((subject) => groupeLabel({ level: "concours", subject })));
const DERNIERS = ["Miss Mathématique", "Olympiades"];
export const placeDe = (groupe) => (DERNIERS.includes(groupe) ? 90 + DERNIERS.indexOf(groupe) : GROUPES.indexOf(groupe) + 1 || 50);

/** Every published paper, or null when the list cannot be read. */
export async function publies() {
  try { return await rpcPublic("catalogue"); } catch { return null; }
}

/** One published document, in the form of scripts/sujets.js. */
export function entreeDe(d) {
  const r = rangeeDe(d), connu = globalThis.CATALOGUE.serie(r.apres || r.cle);
  return {
    id: d.id, serie: r.cle, an: d.year, pages: d.page_count, ecole: r.ecole, nomSerie: r.nom, pour: r.pour, ordre: r.ordre,
    apres: r.apres, liste: r.liste, court: r.court, quoi: r.texte, lieu: d.school || "", nom: connu && !r.apres ? "" : `${r.court || r.nom} ${d.year}`,
    texte: [r.texte, d.school !== r.texte && d.school].filter(Boolean).join(", "), // « DS n° 3, Lycée X »
    mots: [d.title, classeLabel(d.level, d.classe), d.classe, subjectLabel(d.level, d.subject), KINDS[d.kind], d.school].join(" "),
  };
}

/**
 * Brings the list of scripts/sujets.js up to date with what is published. Returns what changed.
 * `copie`: the list kept on this device, maybe an old one, only adds papers.
 */
export function completer(docs, copie = false) {
  const C = globalThis.CATALOGUE, la = new Set(docs.map((d) => d.id));
  const retires = copie ? [] : C.sujets.filter((s) => !la.has(s.id));
  C.sujets = C.sujets.filter((s) => !retires.includes(s));
  const ajoutes = docs.filter((d) => !C.sujet(d.id)).map(entreeDe);
  C.sujets.push(...ajoutes);
  return { ajoutes, retires };
}
