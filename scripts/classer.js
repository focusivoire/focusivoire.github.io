// From what a student types and picks to the shelf of the library.
// The team still checks each paper before it goes online. Pure functions, tested in tests/classer.test.js.
import { fold } from "./search.js";
import { LEVELS, KINDS, INCONNU, groupeLabel, subjectLabel } from "./catalog.js";

const MATIERES = [
  [/\bmaths?\b|mathemat|algebre|geometrie|arithmeti|probabilit/, "maths"],
  [/physi.*chimi|^pc$/, "physique-chimie"],
  [/physi/, "physique"],
  [/chimi/, "chimie"],
  [/\bsvt\b|biolog|sciences? de la vie/, "svt"],
  [/francais|dissertation/, "francais"],
  [/\binfos?\b|informat|algorithm|programmation/, "informatique"],
  [/econom/, "economie"],
];
// The same subject written in ten ways gives one row on the board.
const ECRITURES = {
  math: "maths", mathematique: "maths", mathematiques: "maths", info: "informatique", pc: "physique-chimie", "physique chimie": "physique-chimie",
  "sciences physiques": "physique-chimie", eco: "économie", economie: "économie", francais: "français", philo: "philosophie", svt: "SVT",
  "histoire geo": "histoire-géographie", "histoire geographie": "histoire-géographie", hg: "histoire-géographie",
};
const propre = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const ANNEE = /\b(19|20)\d\d\b/;

/** « Bac D 2005 » typed in the first field, the year left empty: the year is taken from there. */
export function lire({ lequel, matiere = "", annee = "" }) {
  const brut = propre(lequel), dedans = brut.match(ANNEE)?.[0] || "";
  const an = Number(propre(annee) || dedans) || null;
  const nom = propre(brut.replace(ANNEE, " ")).replace(/^[\s,–-]+|[\s,–-]+$/g, "");
  const serie = (t) => t.replace(/^(bac|terminale|tle) ([a-h]\d?)\b/i, (m, mot, lettre) => `${mot} ${lettre.toUpperCase()}`); // "bac d" → "Bac D"
  const m = propre(matiere);
  return { lequel: majuscule(serie(nom || brut)), matiere: ECRITURES[fold(m).replace(/[ -]+/g, " ")] || m, annee: an };
}

/** The class or the contest the words name for sure: « Bac D » → "lycee/terminale", « DS de MPSI » → "prepa/prepa1", else "". */
export function deviner(mots) {
  const t = fold(mots), est = (re) => re.test(t);
  if (est(/preselection|\bensea\b|\bise\b|\bas\b|statisticien/)) return "concours/ensea";
  if (est(/inphb|\binp\b/)) return "concours/inphb";
  if (est(/esatic/)) return "concours/esatic";

  const premiere = est(/\b1 ?(re|ere)\b|premiere/), deuxieme = est(/\b2 ?e(me)?\b|deuxieme/);
  const chiffre = t.match(/(?:prepa|bcpst|ecg?|cpge) ?([12])\b/)?.[1];
  if (est(/mpsi|pcsi|mp2i|ptsi|math ?sup/) || (est(/prepa|cpge|bcpst|\becg?\b/) && (premiere || chiffre === "1"))) return "prepa/prepa1";
  if (est(/\bmpi?\b|\bpsi\b|math ?spe/) || (est(/prepa|cpge|bcpst|\becg?\b/) && (deuxieme || chiffre === "2"))) return "prepa/prepa2";
  if (est(/prepa|cpge/)) return "";
  if (est(/\bbts\b/)) return "universite/bts";
  const licence = t.match(/(?:licence|\bl) ?([123])\b/)?.[1], master = t.match(/(?:master|\bm) ?([12])\b/)?.[1];
  if (licence || master) return `universite/${licence ? `l${licence}` : `m${master}`}`;
  if (est(/licence|master|universite|\bfac\b/)) return "";

  return est(/\bbac\b|baccalaureat|terminale|\btle\b/) ? "lycee/terminale" : premiere ? "lycee/premiere"
    : est(/seconde|\b2n?de\b/) ? "lycee/seconde" : est(/bepc|brevet|troisieme|\b3 ?e(me)?\b/) ? "lycee/troisieme" : "";
}

/** { level, classe, subject, kind }, the four fields of public.documents and public.demandes. `rayon` is what the list says. */
export function classer({ lequel, matiere = "", rayon = "" }) {
  const t = fold(lequel), tout = fold(`${lequel} ${matiere}`);
  const type = (sinon) => (/corrig/.test(tout) ? "corrige" : /\bcours\b|\bfiches?\b|resume|\btd\b/.test(tout) ? "cours" : sinon);
  const [level, cle] = (LEVELS[rayon.split("/")[0]] && rayon.split("/")[1] ? rayon : deviner(lequel) || "concours/autre").split("/");

  if (level === "concours") {
    return { level, classe: "entree", subject: LEVELS.concours.subjects[cle] ? cle : propre(lequel).slice(0, 40) || INCONNU, kind: type("examen") };
  }
  const { subjects } = LEVELS[level], trouve = MATIERES.find(([re]) => re.test(fold(matiere || lequel)))?.[1];
  const subject = subjects[trouve] ? trouve : /^(physique|chimie)$/.test(trouve) && subjects["physique-chimie"] ? "physique-chimie" // one subject at lycée
    : majuscule(propre(matiere)).slice(0, 40) || INCONNU;
  return { level, classe: cle, subject, kind: type(/devoir|interro|composition|controle|\bd[sm]t?\b|\bcolles?\b/.test(t) ? "devoir" : "examen") };
}

/**
 * The shelf of a request somebody answers. `classe` may hold the words of the student instead: that is how two
 * requests of one shelf stay apart in the database. The class is then read in the words themselves.
 */
export function rangerDemande({ level, classe, subject, kind, details = "" }) {
  if (level === "concours" || LEVELS[level].classes[classe]) return { level, classe, subject, kind };
  const [n, cle] = deviner(details).split("/");
  return { level, classe: n === level ? cle : INCONNU, subject, kind };
}

const SERIE = /^(?:(?:bac|baccalaureat|terminale|tle|premiere|1re|1ere) ?)?(?:serie ?)?([a-h]\d?)$/; // « D », « Bac D », « série D »

/**
 * A request in full: { titre, mots, serie }. « D » typed beside the lists gives « Mathématiques, Terminale D, examen 2005 ».
 * `mots` is what the student added and the title does not say. At a contest the words name the paper: they are in the title.
 */
export function decrireDemande(r) {
  const { level, classe, subject, kind } = { ...rangerDemande(r), details: undefined };
  const concours = level === "concours", type = (KINDS[kind] || "").toLowerCase();
  const matiere = subject === INCONNU ? "" : subjectLabel(level, subject);
  const groupe = concours || classe === INCONNU ? "" : groupeLabel({ level, classe, subject });
  let serie = "";
  const mots = propre(r.details).split(",").map((p) => {
    const sansAnnee = r.year ? p.replace(new RegExp(`\\b${r.year}\\b`), " ") : p;
    return propre(kind === "corrige" ? sansAnnee.replace(/^\s*corrig\S*\s*:?\s*(du |de la |de l[’']|de |d[’'])?/i, "") : sansAnnee);
  }).filter((p) => {
    const f = fold(p), lettre = level === "lycee" && f.match(SERIE)?.[1];
    if (lettre && !serie) { serie = lettre.toUpperCase(); return false; }
    return f && ![matiere, subject, groupe].some((x) => x && fold(x) === fold(ECRITURES[f] || p));
  }).join(", ");
  const dedans = concours ? [fold(mots).startsWith(fold(matiere)) && mots ? "" : matiere, mots] : [matiere, `${groupe} ${serie}`.trim() && `${groupe || "Série"} ${serie}`.trim()];
  return { titre: `${majuscule([...dedans, type].filter(Boolean).join(", "))}${r.year ? ` ${r.year}` : ""}`, mots: concours ? "" : mots, serie };
}

/** « , Terminale »: the class or the school, when the words do not say it themselves. */
const enPlus = (x) => (x.rayon && x.rayon !== deviner(x.lequel) && !/^concours\/autre/.test(x.rayon) ? groupeLabel(classer(x)) : "");
const sansRepeter = ({ lequel, matiere = "" }) => (fold(matiere) && !fold(lequel).includes(fold(matiere)) ? matiere : "");

/** « Présélection AS 2022 – Maths », « DS n° 3 2026 – Chimie, Prépa 1re année » */
export function titreDe(x) {
  const suite = [sansRepeter(x), enPlus(x)].filter(Boolean).join(", ");
  return `${x.lequel}${x.annee ? ` ${x.annee}` : ""}${suite ? ` – ${majuscule(suite)}` : ""}`.slice(0, 140);
}

/** What the request says in words, kept with it: « Présélection AS, maths ». */
export function detailsDe(x) {
  return [x.lequel, sansRepeter(x), enPlus(x)].filter(Boolean).join(", ").slice(0, 200);
}
