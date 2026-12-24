// The papers everybody can see on the home page, and the first page anybody can read.
// To add one: a line here and a year in index.html (tests/sujets.test.js checks that both agree).
// Papers published since then, at every level, are added to the board by scripts/accueil.js.
// `pour`: the levels whose shelf shows the row (lycee, prepa, universite, concours).
// `seul`: the name of the row when it is read away from the board.
// "image: true" means images/<serie>-<an>-600.webp and -900.webp exist: page 1 only, never the others,
// because everything in this folder is public.
//
// A classic script, not a module, so that lire.html can draw the first page before anything else loads.
globalThis.CATALOGUE = {
  series: [
    { cle: "preselection", pour: "concours", ecole: "ENSEA", nom: "Présélection AS", quand: "Abidjan, février", manque: [2022] },
    { cle: "as", pour: "concours", ecole: "ENSEA", nom: "Concours AS", quand: "et ISE cycle long, avril" },
    { cle: "ise-maths", pour: "concours", ecole: "ENSEA", nom: "ISE maths", quand: "avril" },
    { cle: "ise-eco", pour: "concours", ecole: "ENSEA", nom: "ISE économie", quand: "avril" },
    { cle: "miss-tle", pour: "concours lycee", ecole: "Miss Mathématique", nom: "Terminale C", seul: "Miss Mathématique, Terminale C" },
    { cle: "miss-3e", pour: "concours lycee", ecole: "Miss Mathématique", nom: "Troisième", seul: "Miss Mathématique, Troisième" },
  ],
  sujets: [
    // ENSEA, Présélection AS
    { id: "77a3deb9-5e38-434e-a561-5ec19a12ce0f", serie: "preselection", an: 2026, pages: 3, ch: "Probabilités conditionnelles, deux plans dans l’espace, suites de Fibonacci, fonction exponentielle", mots: "Probabilités, plans dans l’espace, suites, exponentielle géométrie fibonacci fonction", image: true },
    { id: "fd0cc14b-0614-460f-b039-49aa1836c71f", serie: "preselection", an: 2025, pages: 3, ch: "Un rectangle découpé en carrés, des tirs sur cible (probabilités et suites), complexes, une équation différentielle", mots: "Probabilités, suites, complexes, équation différentielle géométrie algèbre arbre fonction", image: true },
    { id: "117d7eb8-a9bf-49c9-887b-81f8ad7150a6", serie: "preselection", an: 2024, pages: 3, ch: "Racines cubiques, un capital à deux taux, deux urnes et un barycentre, une suite, une équation différentielle", mots: "Probabilités, barycentre, suite, équation différentielle racine cubique pourcentage pondéré fonction", image: true },
    { id: "af678ccc-20cb-45a6-8d63-fb1013e4b79e", serie: "preselection", an: 2023, pages: 4, ch: "Partage proportionnel et volumes, suite de solutions, lancers de pièces, prix d’équilibre, limite de somme", mots: "Suites, probabilités, exponentielle, intégrales aquarium bénéfice fonction limite volume", image: true },
    { id: "68386f10-702f-408e-8478-819d804cbed8", serie: "preselection", an: 2021, pages: 3, ch: "Deux grands calculs, divisibilité, probabilités, prix d’équilibre, complexes", mots: "Divisibilité, probabilités, complexes, exponentielle arithmétique fonction intégrale somme", image: true },
    { id: "dfa4f0cc-87be-4515-893a-35dd703a4876", serie: "preselection", an: 2020, pages: 2, ch: "Deux bassins d’eau (suites), un jeu de hasard, une fonction avec logarithme", mots: "Suites, probabilités, logarithme espérance fonction ln pourcentage", image: true },
    // ENSEA, Concours AS
    { id: "dd1fc5b5-3101-4107-8ebe-ebdd21865427", serie: "as", an: 2026, pages: 13 },
    { id: "7a092d25-c2dc-4dbb-9dac-ad25fe14e7bb", serie: "as", an: 2025, pages: 14 },
    { id: "56972eb5-5ee4-48a0-992c-831531bd259b", serie: "as", an: 2024, pages: 12 },
    { id: "2ea4b547-6b73-450c-99e3-e75c000729a4", serie: "as", an: 2023, pages: 12 },
    { id: "76d95478-af64-4ac6-bfe3-9d5f3e1ff8eb", serie: "as", an: 2022, pages: 13 },
    // ENSEA, ISE maths
    { id: "10a34cec-a6db-42e6-a27b-cd1c7d6f2a7d", serie: "ise-maths", an: 2026, pages: 29 },
    { id: "43f9c304-353b-44b1-bf07-6ddf61278877", serie: "ise-maths", an: 2025, pages: 15 },
    { id: "70f8e637-77ea-476e-91ff-94f033849196", serie: "ise-maths", an: 2024, pages: 16 },
    { id: "bca2aa9c-42b0-4f43-9cba-0bde1715bc0f", serie: "ise-maths", an: 2023, pages: 12 },
    { id: "46e5349a-6ef3-4ef3-ba3c-d51bc426c9a8", serie: "ise-maths", an: 2022, pages: 20 },
    // ENSEA, ISE économie
    { id: "d899bcd3-bf20-4195-888f-68c186cc8021", serie: "ise-eco", an: 2026, pages: 23 },
    { id: "aeb3d1be-9553-4995-b2d8-f1afe8dd335f", serie: "ise-eco", an: 2025, pages: 8 },
    { id: "097303f6-49de-4d2c-a39f-dfb2e6e6c2fb", serie: "ise-eco", an: 2024, pages: 8 },
    { id: "7be644dc-4b64-4271-bd3b-abce69912a79", serie: "ise-eco", an: 2023, pages: 8 },
    { id: "86732b03-c031-4914-a900-b625da7f7163", serie: "ise-eco", an: 2022, pages: 8 },
    // Miss Mathématique, Terminale C
    { id: "792d9885-b987-442c-a5a4-d1c2453b186a", serie: "miss-tle", an: 2022, pages: 2 },
    { id: "97d83993-8425-4c99-a693-816e3959b576", serie: "miss-tle", an: 2018, pages: 1 },
    { id: "28654f88-c3fb-4c60-82ac-a6cf848971ba", serie: "miss-tle", an: 2017, pages: 3 },
    { id: "92a91298-757f-48f0-b1bd-6b53aac1a7d6", serie: "miss-tle", an: 2016, pages: 3 },
    { id: "9e373a3d-ef7f-4eda-9b35-2eeda3d932d3", serie: "miss-tle", an: 2015, pages: 2 },
    // Miss Mathématique, Troisième
    { id: "81088d6c-2b41-4ab1-a4fd-7bc38793e755", serie: "miss-3e", an: 2022, pages: 2 },
    { id: "08d31e11-918c-4a31-9dc2-ff2d8f194d28", serie: "miss-3e", an: 2018, pages: 1 },
    { id: "3d633493-af8b-44ac-84d1-19e335c49e30", serie: "miss-3e", an: 2017, pages: 2 },
    { id: "48a9b6f6-387a-4ac7-99b8-bdacd0d8fae3", serie: "miss-3e", an: 2016, pages: 2 },
    { id: "e91e093a-5f03-4ec4-b79f-d9afcfa50c0e", serie: "miss-3e", an: 2015, pages: 2 },
  ],
};

(() => {
  const C = globalThis.CATALOGUE;
  C.serie = (cle) => C.series.find((s) => s.cle === cle);
  C.sujet = (id) => C.sujets.find((s) => s.id === id);
  /** « Présélection AS 2026 » */
  C.nom = (s) => s.nom || `${C.serie(s.serie).seul || C.serie(s.serie).nom} ${s.an}`;
  C.ecole = (s) => s.ecole || C.serie(s.serie).ecole;
  C.pour = (s) => (s.pour || C.serie(s.serie).pour).split(" ");
  /** The order inside a row: the latest year first, then « DS n° 1 » before « DS n° 2 ». */
  C.tri = (a, b) => b.an - a.an || (a.texte || "").localeCompare(b.texte || "", "fr", { numeric: true });
  C.pagesText = (n) => `${n}\u00a0page${n > 1 ? "s" : ""}`;
  /** Under the title: the chapters when we know them, else the class and the school. « Prépa 1re année, Lycée X, 4 pages. » */
  C.detail = (s) => {
    const nom = C.nom(s), pages = s.pages ? C.pagesText(s.pages) : "";
    if (s.ch) return `${s.ch}. ${pages}.`;
    const ligne = [C.ecole(s), s.lieu, pages].filter((x) => x && !nom.includes(x)).join(", ");
    return ligne && `${ligne}.`;
  };
  /** The next paper to do: the rest of the same row, then of the same class or school, then of the same level. */
  C.suivant = (id, faits, niveau) => {
    const s = C.sujet(id), reste = (x) => x.id !== id && !faits.includes(x.id);
    if (!s) return undefined;
    const rang = C.sujets.filter((x) => x.serie === s.serie).sort(C.tri), k = rang.indexOf(s);
    return [...rang.slice(k + 1), ...rang.slice(0, k)].find(reste)
      || C.sujets.find((x) => reste(x) && C.ecole(x) === C.ecole(s))
      || C.sujets.find((x) => reste(x) && C.pour(x).some((n) => (C.pour(s).includes(niveau) ? n === niveau : C.pour(s).includes(n))));
  };

  /** A row of years: `mini` to 7 on a line, then a second line. One empty cell fills what is left of a line. */
  C.caler = (ol, mini = 1) => {
    ol.querySelector(".libre")?.remove();
    const n = ol.children.length, cols = Math.min(Math.max(n, mini), 7), reste = (cols - (n % cols)) % cols;
    ol.style.setProperty("--n", cols);
    ol.classList.toggle("serre", cols > 5);
    if (!reste) return;
    const li = document.createElement("li");
    li.className = "libre";
    li.setAttribute("aria-hidden", "true");
    li.style.gridColumn = `span ${reste}`;
    ol.append(li);
  };

  /** The sheet of a paper: its real first page, or a title sheet when we do not have the picture. */
  C.feuille = (s) => {
    const f = document.createElement("div");
    f.className = "feuille";
    if (s.image) {
      const img = new Image(900, 1273), src = (l) => `images/${s.serie}-${s.an}-${l}.webp`;
      img.srcset = `${src(600)} 600w, ${src(900)} 900w`;
      img.sizes = "(min-width: 900px) 40vw, 100vw";
      img.src = src(900);
      img.alt = `${C.nom(s)}, page 1 sur ${s.pages}`;
      f.append(img);
      return f;
    }
    f.classList.add("vierge");
    const ligne = (classe, texte) => { const p = document.createElement("p"); p.className = classe; p.textContent = texte; f.append(p); };
    const titre = s.court || s.nomSerie || C.serie(s.serie).nom;
    if (!titre.includes(C.ecole(s))) ligne("", C.ecole(s));
    ligne("titre", titre);
    ligne("chiffres", s.an);
    if (s.lieu) ligne("", s.lieu);
    return f;
  };
})();
