// Home page: one shelf of papers per level, the preview, the search, the problem of the day.
// The known papers are plain HTML in index.html and can be read without this file.
import { fold } from "./search.js";
import { rpcPublic } from "./supabase-config.js";
import { publies, completer, placeDe } from "./series.js";
import { connecte, lireSuivi, garderSuivi, suiviDe, lireOuvert, garderNiveau, lireListe, garderListe, prendreNouveau } from "./memoire.js";
import "./dates.js";

const C = globalThis.CATALOGUE;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const grandEcran = matchMedia("(min-width: 900px)");
const lien = (id) => `lire.html?doc=${id}`;
const page = $(".accueil"), tableau = $(".tableau"), champ = $("#q"), resultat = $(".resultat");
const cases = () => $$(".tableau li[data-id]");

/* ---------------------------------------------------------------- the levels */
const DU = { lycee: "de lycée", prepa: "de prépa", universite: "d’université", concours: "de concours" };
let niveau = page.dataset.niveau || "concours"; // chosen by the small script written in index.html
const duNiveau = () => cases().filter((li) => li.closest(".ecole").dataset.pour.split(" ").includes(niveau)).map((li) => li.dataset.id);

function choisir(n) {
  niveau = n;
  page.dataset.niveau = n;
  champ.value = "";
  filtrer();
  if (duNiveau().length) garderNiveau(n); // nobody is brought back to an empty shelf
  colorier();
}
$(".niveaux").addEventListener("click", (ev) => {
  const a = ev.target.closest("a");
  if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
  ev.preventDefault();
  history.replaceState(null, "", a.hash);
  choisir(a.hash.slice(1));
});
/** #prepa opens a shelf, #ise-maths opens the shelf of this row and goes to it. False: no such row (yet). */
function suivreAdresse() {
  const cle = location.hash.slice(1);
  if (DU[cle]) choisir(cle);
  if (!cle || DU[cle]) return true;
  const rang = $(`.epreuve[data-serie="${CSS.escape(cle)}"]`);
  if (!rang) return false;
  const pour = rang.closest(".ecole").dataset.pour.split(" ");
  if (!pour.includes(niveau)) choisir(pour[0]);
  montrer(rang.querySelector("[data-id]")?.dataset.id);
  rang.scrollIntoView({ block: rang.offsetHeight < innerHeight / 2 ? "center" : "start" });
  return true;
}
addEventListener("hashchange", suivreAdresse);

/* ---------------------------------------------------------------- the sheet beside the board (computers) */
const pile = $(".pile"), legende = $(".apercu .petit"), ouvrir = $(".apercu .bouton");
let montre = "";

function poser(id, feuille, texte, adresse, mot) {
  const premiere = !pile.children.length;
  if (montre === id && !premiere) return;
  montre = id;
  $$(".tableau .ici").forEach((li) => li.classList.remove("ici"));
  const li = $(`.tableau [data-id="${id}"], .tableau [data-manque="${id}"]`);
  li?.classList.add("ici");
  if (li?.matches(".plie li:nth-child(n + 6)")) deplier(li.closest(".epreuve"));
  if (!grandEcran.matches) return; // on a phone the white line is enough: no picture to download
  if (!premiere) feuille.classList.add("arrive");
  pile.append(feuille);
  while (pile.children.length > 2) pile.firstChild.remove();
  setTimeout(() => { while (pile.children.length > 1) pile.firstChild.remove(); }, 460);
  legende.textContent = texte;
  ouvrir.hidden = !mot;
  ouvrir.href = adresse;
  pile.href = adresse;
  ouvrir.textContent = mot;
}

function montrer(id) {
  const s = C.sujet(id);
  if (!s) return;
  const texte = [s.ch, s.pages && C.pagesText(s.pages)].filter(Boolean).join(". ");
  poser(id, grandEcran.matches ? C.feuille(s) : null, texte && `${texte}.`, lien(id), "Lire ce sujet");
}

/** The hatched sheet: a paper, or a whole shelf, that we do not have. */
function absente(classe, titre, texte) {
  const f = document.createElement("div"), gros = document.createElement("p"), petit = document.createElement("p");
  f.className = "feuille absente";
  gros.className = classe;
  gros.textContent = titre;
  petit.textContent = texte;
  f.append(gros, petit);
  return f;
}
function montrerManque(li) {
  poser(li.dataset.manque, absente("chiffres", li.dataset.manque.split("-").pop(), "Ce sujet nous manque."),
    "Vous étiez à cette présélection ? Une photo nette de chaque page suffit.", $("a", li).href, "J’ai ce sujet");
}
function montrerVide() {
  poser(`vide-${niveau}`, absente("titre", "Votre sujet ici", ""), "", `deposer.html?niveau=${niveau}`, "");
}

let survol;
function viser(ev) {
  const li = ev.target.closest?.(".tableau li:not(.libre)");
  if (!li || !grandEcran.matches) return;
  clearTimeout(survol);
  survol = setTimeout(() => (li.dataset.id ? montrer(li.dataset.id) : montrerManque(li)), ev.type === "focusin" ? 0 : 70);
}
tableau.addEventListener("pointerover", (ev) => { if (ev.pointerType === "mouse") viser(ev); });
tableau.addEventListener("focusin", viser);
tableau.addEventListener("pointerleave", () => clearTimeout(survol));
grandEcran.addEventListener?.("change", () => montrer(montre));

/* ---------------------------------------------------------------- what the member has done */
const etat = $("#etat-accueil"), accroche = etat.textContent;
let suivi = connecte() ? lireSuivi() : { faits: [], gardes: [] };

/** The next paper of this shelf: the one left open, else the one after it, else the first one not done. */
function prochain() {
  const ids = duNiveau(), o = lireOuvert(), reste = (id) => ids.includes(id) && !suivi.faits.includes(id);
  if (reste(o)) return o;
  const apres = ids.includes(o) && C.suivant(o, suivi.faits, niveau)?.id;
  return reste(apres) ? apres : ids.find(reste) || ids[0];
}

function colorier(nouveau = "") {
  const ids = duNiveau(), n = ids.filter((id) => suivi.faits.includes(id)).length;
  etat.textContent = !n ? accroche : n === ids.length ? `Vous avez fait tous les sujets ${DU[niveau]}.`
    : `Vous avez fait ${n}\u00a0sujet${n > 1 ? "s" : ""} ${DU[niveau]} sur ${ids.length}. Le prochain est en blanc.`;
  cases().forEach((li) => {
    const fait = suivi.faits.includes(li.dataset.id);
    li.classList.toggle("fait", fait);
    li.classList.toggle("vient", fait && li.dataset.id === nouveau);
    let mot = $("i.dit", li);
    if (fait && !mot) {
      mot = document.createElement("i");
      mot.className = "cache dit";
      mot.textContent = ", fait";
      $("a", li).append(mot);
    } else if (!fait) mot?.remove();
  });
  if (ids.length) montrer(prochain());
  else montrerVide();
  const rempli = nouveau && !grandEcran.matches && $(".tableau .vient"); // back on the cell that fills up
  if (rempli) scrollTo({ top: rempli.getBoundingClientRect().top + scrollY - innerHeight * 0.3 });
}
addEventListener("pageshow", (ev) => { // "back" can show this page again without running it
  if (!ev.persisted) return;
  suivi = connecte() ? lireSuivi() : { faits: [], gardes: [] };
  colorier(prendreNouveau());
});

/* ---------------------------------------------------------------- search: every level at once, in place */
const SYNONYMES = {
  ln: "logarithme", "3e": "troisieme", "3eme": "troisieme", "2nde": "seconde", "2de": "seconde", "1re": "premiere", "1ere": "premiere",
  "2e": "deuxieme", "2eme": "deuxieme", tle: "terminale", term: "terminale", cpge: "prepa", preparatoire: "prepa", fac: "universite",
  math: "maths", mathematique: "maths",
};
const VIDES = new Set(["sujet", "sujets", "ancien", "anciens", "de", "du", "des", "la", "le", "les", "et", "en", "au", "aux", "un", "une", "pour"]);
const simple = (m) => SYNONYMES[m] || SYNONYMES[m.replace(/s$/, "")] || m.replace(/(.{4,})s$/, "$1");
const mots = (t) => fold(t).replace(/\b[dl][’']/g, " ").replace(/inp[ -]hb/g, "inphb").split(/[^a-z0-9]+/)
  .filter((m) => m && !VIDES.has(m)).map(simple);
const phrase = (...textes) => ` ${mots(textes.filter(Boolean).join(" ")).join(" ")} `;

function texteDe(li) {
  const s = C.sujet(li.dataset.id), e = C.serie(li.closest(".epreuve").dataset.serie);
  const commun = [li.closest(".ecole").querySelector("h2").textContent, li.closest(".epreuve").querySelector("h3").textContent,
    e && (e.cle === "ise-eco" ? "économie" : "maths")];
  if (!s) return phrase(...commun, "concours", $("b", li).textContent); // a paper we do not have
  return phrase(...commun, C.nom(s), s.ch, s.mots, ...C.pour(s).map((n) => DU[n]));
}

function filtrer() {
  const cherches = mots(champ.value), actif = cherches.length > 0;
  page.classList.toggle("tous", actif);
  $$(".niveaux a").forEach((a) => {
    if (!actif && a.hash === `#${niveau}`) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  });
  const lignes = $$(".tableau li:not(.libre)"), textes = actif ? lignes.map(texteDe) : [];
  // « bac d »: a letter alone is a whole word first, then the beginning of one
  const trier = (large) => textes.map((t) => cherches.every((m) => t.includes(m.length > 1 || large ? ` ${m}` : ` ${m} `)));
  let oui = trier(false);
  if (!oui.includes(true)) oui = trier(true);
  lignes.forEach((li, i) => li.classList.toggle("eteint", actif && !oui[i]));
  $$(".epreuve").forEach((e) => e.classList.toggle("vide", actif && !$("li:not(.eteint, .libre)", e)));
  $$(".ecole").forEach((e) => e.classList.toggle("vide", actif && !$(".epreuve:not(.vide)", e)));
  resultat.textContent = "";
  if (!actif) return [];
  const trouves = lignes.filter((li, i) => oui[i] && li.dataset.id).map((li) => li.dataset.id);
  if (trouves.length) {
    resultat.textContent = trouves.length > 1 ? `${trouves.length}\u00a0sujets trouvés.` : "1\u00a0sujet trouvé.";
    if (grandEcran.matches) montrer(trouves[0]);
  } else {
    const a = document.createElement("a");
    a.href = `deposer.html?je=cherche&quoi=${encodeURIComponent(champ.value.trim().slice(0, 80))}`;
    a.textContent = "Demandez-le";
    resultat.append("Aucun sujet ne correspond. ", a);
  }
  return trouves;
}
champ.addEventListener("input", () => { if (!filtrer().length && !champ.value.trim()) colorier(); });
$(".cherche").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const t = filtrer();
  if (t.length === 1) location.href = lien(t[0]);
  else champ.blur();
});

/* ---------------------------------------------------------------- papers published since index.html was written */
const titre = (el) => $("h2, h3", el).textContent;

function groupeDe(s) {
  let g = $$(".ecole").find((e) => titre(e) === C.ecole(s));
  if (g) return g;
  g = document.createElement("section");
  g.className = "ecole";
  g.dataset.pour = s.pour;
  g.setAttribute("aria-label", s.ecole);
  g.innerHTML = "<header><h2></h2></header>";
  $("h2", g).textContent = s.ecole;
  tableau.insertBefore(g, $$(".ecole").find((e) => placeDe(titre(e)) > placeDe(s.ecole)) || null);
  return g;
}

function rangDe(s) {
  let r = $(`.epreuve[data-serie="${CSS.escape(s.serie)}"]`);
  if (r) return r;
  const g = groupeDe(s), avant = s.apres && $(`.epreuve[data-serie="${CSS.escape(s.apres)}"]`, g);
  r = document.createElement("div");
  r.className = "epreuve";
  r.dataset.serie = s.serie;
  r.dataset.ordre = s.ordre || "";
  r.innerHTML = `<h3></h3><ol class="annees${s.liste ? " lignes" : ""}"></ol>`;
  $("h3", r).textContent = s.nomSerie;
  g.insertBefore(r, avant ? avant.nextSibling : $$(".epreuve[data-ordre]", g).find((e) => e.dataset.ordre > r.dataset.ordre) || null);
  return r;
}

function ajouterCase(s) {
  const ol = $("ol", rangDe(s)), li = document.createElement("li");
  li.dataset.id = s.id;
  li.innerHTML = '<a><i class="cache"></i> <b></b></a>';
  $("a", li).href = lien(s.id);
  $("i", li).textContent = s.nomSerie;
  $("b", li).textContent = s.an;
  if (ol.classList.contains("detail")) $("a", li).insertAdjacentHTML("beforeend", " <span>Nouveau</span> <em>Lire ce sujet</em>");
  const sujetDe = (el) => C.sujet(el.dataset.id) || { an: Number($("b", el).textContent) };
  $$(".manque", ol).find((el) => sujetDe(el).an === s.an)?.remove(); // found at last
  ol.insertBefore(li, $$("li:not(.libre)", ol).find((el) => C.tri(sujetDe(el), s) > 0) || $(".libre", ol));
}

/** Class tests, and two papers of the same year: one line each, with the words that tell them apart. */
function ranger(r) {
  const ol = $("ol", r), annees = $$("li:not(.libre) b", ol).map((b) => b.textContent);
  if (!ol.classList.contains("detail") && new Set(annees).size < annees.length) ol.classList.add("lignes");
  if (!ol.classList.contains("lignes")) return C.caler(ol, 5);
  r.classList.add("longue");
  $(".libre", ol)?.remove();
  $$("li[data-id]", ol).forEach((li) => {
    if ($("span", li)) return;
    const s = C.sujet(li.dataset.id), mot = document.createElement("span");
    mot.textContent = s.texte || titre(r);
    $("a", li).insertBefore(mot, $("i.dit", li));
  });
  const reste = $$("li", ol).length - 5;
  $(".plus", r)?.remove();
  r.classList.toggle("plie", reste > 1 && !r.classList.contains("ouvert"));
  if (!r.classList.contains("plie")) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "lien plus";
  b.textContent = `Voir les ${reste} autres`;
  b.addEventListener("click", () => { deplier(r); $("li:nth-child(6) a", r).focus(); });
  r.append(b);
}
function deplier(r) {
  r.classList.add("ouvert");
  r.classList.remove("plie");
  $(".plus", r)?.remove();
}

/** What is missing at each level: the classes and the schools that have no paper yet. */
function manques() {
  const la = new Set($$(".ecole").map(titre));
  $$(".manque-un").forEach((m) => {
    const vide = !$(`.ecole[data-pour~="${m.dataset.pour}"]`), ul = $(".rayons", m);
    m.classList.toggle("vide", vide);
    $$(".ligne a", m).slice(0, 2).forEach((a, i) => { a.classList.toggle("bouton", vide); a.classList.toggle("second", vide && i === 1); });
    $$("li", ul).forEach((li) => { li.hidden = li.dataset.groupe.split("|").some((g) => la.has(g)); });
    const n = $$("li:not([hidden])", ul).length;
    ul.hidden = !n;
    ul.style.setProperty("--n", n);
  });
}

function mettreAJour(docs, copie = false) {
  if (!docs?.length) return;
  const { ajoutes, retires } = completer(docs, copie);
  if (!copie) garderListe(docs.filter((d) => !connus.has(d.id)).slice(0, 600));
  if (!ajoutes.length && !retires.length) return;
  retires.forEach((s) => $(`.tableau [data-id="${s.id}"]`)?.remove());
  ajoutes.forEach(ajouterCase);
  $$(".tableau .epreuve").forEach((e) => ($("li:not(.libre)", e) ? ranger(e) : e.remove()));
  $$(".tableau .ecole").forEach((e) => { if (!$(".epreuve", e)) e.remove(); });
  manques();
  if (champ.value) filtrer();
  colorier();
}

/* ---------------------------------------------------------------- the problem of the day */
async function probleme() {
  const [p] = await rpcPublic("problemes_publics", {}, "?select=titre,enonce&ouvert=is.true&limit=1");
  if (!p) return;
  $("#probleme .titre").textContent = p.titre;
  $("#probleme p").textContent = p.enonce.trim().split(/\n\s*\n/)[0];
}

/* ---------------------------------------------------------------- at once, what this device knows */
const connus = new Set(C.sujets.map((s) => s.id)), copie = lireListe();
if (copie.length) mettreAJour(copie, true);
else page.classList.add("attend"); // « Aucun sujet » is not said before the list has been read
colorier(prendreNouveau());
const arrive = suivreAdresse();
const demande = new URLSearchParams(location.search).get("q");
if (demande) { champ.value = demande; filtrer(); }

/* ---------------------------------------------------------------- then what the server knows */
probleme().catch(() => { /* the sentence written in the page stays */ });
const docs = await publies();
mettreAJour(docs);
if (docs || !connecte()) page.classList.remove("attend");
if (!arrive) suivreAdresse(); // the row of the address may be one of the papers just added
if (connecte()) {
  try {
    const { sb, currentUser } = await import("./app.js");
    if (await currentUser()) {
      const [{ data, error }, { data: vus }] = await Promise.all([
        sb.from("suivi").select("document_id, favori, a_faire, travaille_le"),
        // Without public.catalogue(), only members see at once the papers added since this page was written.
        docs ? {} : sb.from("documents").select("id,title,level,classe,subject,kind,year,school,page_count").eq("status", "published").limit(1000),
      ]);
      mettreAJour(vus);
      if (!error) {
        suivi = suiviDe(data);
        garderSuivi(suivi);
        if (!champ.value) colorier();
      }
    }
  } catch { /* no network: the copy kept on this device is shown */ }
}
page.classList.remove("attend");
