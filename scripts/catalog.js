// Levels, classes and subjects, in the order used everywhere on the site.
// Keys are stored on documents; labels can change freely.
export const LEVELS = {
  lycee: {
    label: "Lycée",
    classes: { terminale: "Terminale", premiere: "Première", seconde: "Seconde", troisieme: "Troisième" },
    subjects: {
      maths: "Mathématiques",
      "physique-chimie": "Physique-Chimie",
      svt: "SVT",
      francais: "Français",
    },
  },
  prepa: {
    label: "Prépa",
    classes: { prepa1: "1re année", prepa2: "2e année" },
    subjects: {
      maths: "Mathématiques",
      physique: "Physique",
      chimie: "Chimie",
      "physique-chimie": "Physique-Chimie",
      informatique: "Informatique",
      francais: "Français",
    },
  },
  universite: {
    label: "Université",
    classes: { bts: "BTS", l1: "Licence 1", l2: "Licence 2", l3: "Licence 3", m1: "Master 1", m2: "Master 2" },
    subjects: {
      economie: "Économie",
      informatique: "Informatique",
      maths: "Mathématiques",
      autre: "Autre",
    },
  },
  concours: {
    label: "Concours",
    classes: { entree: "Concours d’entrée", terminale: "Terminale", troisieme: "Troisième" },
    subjects: {
      ensea: "ENSEA",
      inphb: "INP-HB",
      esatic: "ESATIC",
      olympiade: "Olympiade",
    },
  },
};

export const KINDS = {
  examen: "Examen",
  devoir: "Devoir",
  corrige: "Corrigé",
  cours: "Cours",
};

export const INCONNU = "à préciser"; // the team fills it in when checking

export function levelLabel(level) {
  return LEVELS[level]?.label ?? level;
}
export function subjectLabel(level, subject) {
  return LEVELS[level]?.subjects[subject] ?? subject;
}
export function classeLabel(level, classe) {
  return LEVELS[level]?.classes[classe === "3e" ? "troisieme" : classe] ?? classe; // "3e": the key of older papers and requests
}

/** The class or the school as written alone on the page: « Terminale », « Prépa 1re année », « ENSEA ». */
export function groupeLabel({ level, classe, subject }) {
  if (level === "concours") return subject === "olympiade" ? "Olympiades" : subjectLabel(level, subject);
  if (classe === INCONNU || !classe) return { lycee: "Autres classes", prepa: "Prépa", universite: "Autres années" }[level] || "Autres sujets";
  return `${level === "prepa" && LEVELS.prepa.classes[classe] ? "Prépa " : ""}${classeLabel(level, classe)}`;
}
