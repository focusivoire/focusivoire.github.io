// The mock exam (concours-blanc.html). The database says when the paper and its answers open, and hands out the files
// only from that time on (supabase/migrations/20261229210000_concours_blanc.sql). No account: the time they started stays on their
// device, and only those who send a copy give a name (supabase/migrations/20261229230000_concours_copies.sql).
import { API_URL, API_KEY, rpcPublic } from "./supabase-config.js";
import { limite } from "./enigme.js";
import { whatsappLink } from "./share.js";
import { annonce, copies } from "./concours-copie.js";

const $ = (id) => document.getElementById(id);
const PANNE = "Le sujet ne s’affiche pas. Vérifiez votre réseau, puis rechargez la page.";
const dire = (t) => { $("etat").textContent = t; };
const el = (balise, texte = "", classe = "") => Object.assign(document.createElement(balise), { textContent: texte, className: classe });

let c, envoi, decalage = 0, cle = "", horloge = 0, essai = {}; // essai: { debut, fin }, kept on the device
const maintenant = () => Date.now() + decalage;          // the server's time, whatever the clock of the phone says
const ouvert = () => maintenant() >= Date.parse(c.ouvre_le);
const corrige = () => Boolean(c.corrige_le) && maintenant() >= Date.parse(c.corrige_le); // no date: not announced yet
// Over once the copies are in, or the answers out: nobody starts any more, the paper and its answers stay to be read.
const termine = () => corrige() || (Boolean(c.envoi_fin) && maintenant() > Date.parse(c.envoi_fin));
const garder = (v) => { essai = v; try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* private browsing: kept with the page */ } };
/** "aujourd’hui à 18 h", "jeudi 31 décembre à 9 h" */
const moment = (iso, depuis = maintenant()) => limite(iso, new Date(depuis)).replace(", ", " à ");
const deux = (n) => String(n).padStart(2, "0");

/** "2 h 05 min", "40 min" */
function duree(ms) {
  const m = Math.max(1, Math.round(ms / 60000)), h = Math.floor(m / 60);
  return h ? `${h}\u00a0h${m % 60 ? `\u00a0${deux(m % 60)}\u00a0min` : ""}` : `${m}\u00a0min`;
}
/** Before the paper opens: "1 jour 12 h", "3 h 20 min", "45 s" */
function attente(ms) {
  const s = Math.max(1, Math.ceil(ms / 1000));
  if (s < 60) return `${s}\u00a0s`;
  if (s < 86400) return duree(Math.floor(s / 60) * 60000);
  const j = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600);
  return `${j}\u00a0jour${j > 1 ? "s" : ""}${h ? ` et ${h}\u00a0h` : ""}`;
}

/* ---------------------------------------------------------------- the files */
/** Temporary addresses of the images and the PDF: { "sujet-tel-1.webp": "https://…" } */
async function adresses(doc) {
  const noms = [`${doc}.pdf`, ...c.parties[doc].flatMap((_, i) => [`${doc}-tel-${i + 1}.webp`, `${doc}-pc-${i + 1}.webp`])];
  const res = await fetch(`${API_URL}/storage/v1/object/sign/concours-blanc`, {
    method: "POST",
    headers: { apikey: API_KEY, Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 6 * 3600, paths: noms.map((n) => `${c.id}/${n}`) }),
  });
  if (!res.ok) throw new Error(`${doc}: ${res.status}`);
  const liste = await res.json();
  if (liste.some((f) => !f.signedURL)) throw new Error(`${doc}: ${liste.find((f) => !f.signedURL).error}`);
  return Object.fromEntries(liste.map((f, i) => [noms[i], `${API_URL}/storage/v1${f.signedURL}`]));
}

const prets = {}; // doc -> its sheets, once loaded
let affiche = "";
async function montrer(doc) {
  affiche = doc;
  for (const a of $("onglets").children) {
    if (a.hash === `#${doc}`) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  }
  $("mode-corrige").hidden = doc !== "corrige";
  dire("");
  if (!prets[doc]) {
    $("feuilles").replaceChildren(el("p", "Un instant…", "doux"));
    $("pdf").hidden = true;
    try {
      const a = await adresses(doc);
      const feuilles = c.parties[doc].map((p, i) => {
        const s = el("section", "", "feuille copie"), tete = el("header"), image = el("picture"), grand = el("source"), petit = el("img");
        tete.append(el("h2", p.titre), el("span", p.points));
        Object.assign(grand, { media: "(min-width: 600px)", srcset: a[`${doc}-pc-${i + 1}.webp`], width: p.pc[0], height: p.pc[1] });
        // The whole paper is loaded at once: a network cut during the exam takes nothing away.
        Object.assign(petit, { width: p.tel[0], height: p.tel[1], alt: `${doc === "sujet" ? "Énoncé" : "Corrigé"} : ${p.titre}. Le même texte est dans le PDF, en bas de la page.`, src: a[`${doc}-tel-${i + 1}.webp`] });
        petit.onerror = () => dire(PANNE);
        image.append(grand, petit);
        s.append(tete, image);
        return s;
      });
      prets[doc] = { feuilles, pdf: `${a[`${doc}.pdf`]}&download=${doc === "sujet" ? "Concours-blanc" : "Corrige-concours-blanc"}-FocusIvoire-${c.id}.pdf` };
    } catch {
      if (affiche === doc) { $("feuilles").replaceChildren(); dire(PANNE); }
      return;
    }
  }
  if (affiche !== doc) return;
  $("feuilles").replaceChildren(...prets[doc].feuilles);
  $("pdf").firstElementChild.href = prets[doc].pdf;
  $("pdf").firstElementChild.textContent = doc === "sujet" ? "Télécharger le sujet en PDF" : "Télécharger le corrigé en PDF";
  $("pdf").hidden = false;
}

/* ---------------------------------------------------------------- the clock */
const total = () => c.minutes * 60000;
const suite = () => (envoi.attendue() ? `Envoyez votre copie ci-dessous, ${avant()}.` : corrige() ? "Le corrigé est en ligne." : c.corrige_le ? `Le corrigé arrive ${moment(c.corrige_le)}.` : "Le corrigé sera publié plus tard.");
const avant = () => { const m = moment(c.envoi_fin).replace("aujourd’hui à 23\u00a0h\u00a059", "avant minuit"); if (m === "avant minuit") return m; return m.startsWith("aujourd’hui") ? m.replace("aujourd’hui à", "avant") : `avant ${m}`; };

function battre() {
  if (!$("onglets").hidden !== corrige()) onglets();
  if (essai.fin) { if ($("finir").textContent === "Reprendre" && maintenant() >= essai.debut + total()) legendeFin(); return; }
  const s = Math.max(0, Math.ceil((essai.debut + total() - maintenant()) / 1000));
  $("temps").textContent = `${Math.floor(s / 3600)}:${deux(Math.floor(s / 60) % 60)}:${deux(s % 60)}`;
  $("chrono").classList.toggle("presque", s <= 600);
  if (!s) arreter(essai.debut + total());
}

function onglets() {
  $("onglets").hidden = !corrige();
  if (essai.fin) legendeFin();
}

function legendeFin() {
  const mis = essai.fin - essai.debut;
  $("chrono").classList.add("arrete");
  $("legende").textContent = `${mis >= total() ? "Le temps est écoulé, posez votre stylo." : `Vous avez composé en ${duree(mis)}.`} ${suite()}`;
  $("finir").textContent = maintenant() < essai.debut + total() ? "Reprendre" : "Refaire l’épreuve"; // « J’ai fini » touched by mistake
}

function arreter(fin) {
  garder({ debut: essai.debut, fin });
  legendeFin();
}

function epreuve() {
  $("avant").hidden = $("reviser").hidden = $("commencer").hidden = true;
  $("epreuve").hidden = false;
  $("partager").classList.add("second");
  $("chrono").classList.remove("arrete", "presque");
  $("legende").textContent = "restantes";
  $("finir").textContent = "J’ai fini";
  onglets();
  envoi.montrer();
  clearInterval(horloge);
  horloge = setInterval(battre, 500);
  battre();
  return montrer(location.hash === "#corrige" && corrige() ? "corrige" : "sujet");
}

function commencer() {
  garder({ debut: maintenant() });
  if (location.hash) history.replaceState(null, "", location.pathname);
  epreuve().then(() => $("epreuve").scrollIntoView()); // the page is long enough only once the sheets are there
}

$("commencer").addEventListener("click", commencer);
$("finir").addEventListener("click", () => {
  if (!essai.fin) {
    arreter(maintenant());
    if (envoi.attendue()) $("copie").scrollIntoView();
    return;
  }
  if (maintenant() >= essai.debut + total()) return commencer();
  garder({ debut: essai.debut }); // the time went on meanwhile
  epreuve();
});
$("onglets").addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a) return;
  e.preventDefault();
  history.replaceState(null, "", a.hash);
  montrer(a.hash.slice(1));
});

/* ---------------------------------------------------------------- the three moments: before, open, over */
function fini() {
  const jour = new Date(c.ouvre_le).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  $("quand").textContent = `L’épreuve du ${jour} est terminée. ${corrige() ? "Voici le sujet et le corrigé, avec les points de chaque question." : `Voici le sujet. ${c.corrige_le ? `Le corrigé arrive ${moment(c.corrige_le)}.` : "Le corrigé sera publié plus tard."}`} ${c.resultats_le ? "" : annonce(c, maintenant())}`.trim();
  $("partager").href = whatsappLink(corrige()
    ? "Le corrigé du concours blanc ENSEA est en ligne sur FocusIvoire, avec les points de chaque question."
    : "Le sujet du concours blanc ENSEA est en ligne sur FocusIvoire.", "concours-blanc.html");
  $("commencer").hidden = $("avant").hidden = $("chrono").hidden = true;
  $("epreuve").hidden = false;
  $("onglets").hidden = !corrige();
  envoi.montrer(); // those who sent a copy still see its number
  return montrer(corrige() && location.hash !== "#sujet" ? "corrige" : "sujet");
}

function accueil() {
  if (termine()) return fini();
  const heures = `une épreuve de maths comme à la présélection, à faire en ${duree(total())}`;
  const quand = $("quand"), jour = moment(c.ouvre_le, 0);
  $("partager").href = whatsappLink(ouvert()
    ? "Le concours blanc ENSEA est ouvert sur FocusIvoire. Une épreuve de maths comme à la présélection, en 3 heures. Tu composes ?"
    : `Concours blanc ENSEA ${moment(c.ouvre_le, 0)}, sur FocusIvoire. Une épreuve de maths comme à la présélection, en 3 heures. Tu composes ?`, "concours-blanc.html");
  if (c.corrige_le) $("regle-corrige").firstChild.textContent = `Le corrigé arrive ${moment(c.corrige_le)}, avec les points de chaque question. Vous notez vous-même votre copie sur 20.`;

  if (ouvert()) {
    quand.textContent = `Le sujet est ouvert : ${heures}.`;
    $("partager").classList.add("second");
    $("commencer").hidden = false;
    $("commencer").textContent = `Commencer (${duree(total())})`;
    if (essai.debut) epreuve();
    return;
  }
  const attendre = () => {
    const ms = Date.parse(c.ouvre_le) - maintenant();
    if (ms <= 0) { clearInterval(horloge); accueil(); return; }
    quand.replaceChildren(`${jour[0].toUpperCase()}${jour.slice(1)} : ${heures}. Le sujet s’ouvre ici dans `, el("strong", attente(ms)), ".");
  };
  horloge = setInterval(attendre, 1000);
  attendre();
}

try {
  c = await rpcPublic("concours_blanc");
} catch { dire(navigator.onLine ? "Le concours blanc ne répond pas. Rechargez la page dans un instant." : "Vous êtes hors connexion. Rechargez la page quand le réseau revient."); }
if (c) {
  decalage = Date.parse(c.maintenant) - Date.now();
  cle = `concours-blanc-${c.id}`;
  envoi = copies(c, { maintenant, avant, change: () => { if (essai.fin) legendeFin(); } });
  $("regle-envoi").hidden = !c.envoi_fin || maintenant() > Date.parse(c.envoi_fin);
  $("date-resultats").textContent = annonce(c, maintenant());
  envoi.resultats();
  try { essai = JSON.parse(localStorage.getItem(cle)) || {}; } catch { /* private browsing */ }
  accueil();
}
