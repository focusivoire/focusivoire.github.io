// The ENSEA book (livre.html). Five free minutes, counted by the server, page by page; then a code against the PDF.
// The pages and the PDF are never on this site: the function supabase/functions/livre hands them out.
import { API_URL, API_KEY } from "./supabase-config.js";

const WHATSAPP = "2250574828808", NUMERO = "0574828808", PAGES = 776, FICHIER = "Reussir-ENSEA-AS-2027.pdf";
const PANNE = "Connexion au serveur impossible. Vérifiez votre réseau et réessayez.";
const CLE = "livre-essai"; // { jeton, fin, page }
const $ = (id) => document.getElementById(id);
const couverture = $("page").getAttribute("src");

let essai = {};
try { essai = JSON.parse(localStorage.getItem(CLE)) || {}; } catch { /* private browsing: the trial lives with the page */ }
const garder = (v) => { Object.assign(essai, v); try { localStorage.setItem(CLE, JSON.stringify(essai)); } catch { /* idem */ } };

// --- Reading ------------------------------------------------------------------
const pages = new Map(); // number -> promise of its image, once asked for
let page = 0, voulue = 0, horloge = 0;
const etat = (v) => { $("lecteur").dataset.etat = v; };
const enLecture = () => $("lecteur").dataset.etat === "lecture";
const alerte = (t) => { $("message-lecture").textContent = t; };

async function adresses(numeros) {
  let r;
  try {
    const res = await fetch(`${API_URL}/functions/v1/livre`, {
      method: "POST",
      headers: { apikey: API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "lire", jeton: essai.jeton, pages: numeros }),
    });
    r = await res.json();
  } catch { throw new Error("panne"); }
  if (!r.ok) throw new Error(r.raison || "panne");
  const fin = Date.now() + r.reste * 1000;
  // The end never moves back during a trial.
  garder({ jeton: r.jeton, fin: r.jeton === essai.jeton && essai.fin ? Math.min(essai.fin, fin) : fin });
  return r.adresses;
}

/** Asks for pages and notes them as asked for. Resolves when the first one is on the device. */
function demander(numeros) {
  const reponse = adresses(numeros);
  for (const n of numeros) {
    const p = reponse.then((a) => new Promise((oui, non) => {
      const i = new Image();
      i.onload = () => oui(i.src);
      i.onerror = () => non(new Error("panne"));
      i.src = a[n];
    }));
    p.catch(() => pages.delete(n)); // it can be asked for again
    pages.set(n, p);
  }
  return pages.get(numeros[0]);
}

/** Two pages ahead, so that turning a page is immediate. */
function avancer(n) {
  if (pages.has(n + 1) && pages.has(n + 2)) return;
  const suite = [n + 1, n + 2, n + 3].filter((x) => x <= PAGES && !pages.has(x));
  if (suite.length) demander(suite).catch(() => {});
}

async function aller(n) {
  n = Math.min(PAGES, Math.max(1, n));
  if (n === voulue && n === page) return;
  voulue = n;
  alerte("");
  $("cadre").classList.add("attend");
  try {
    const src = await (pages.get(n) || demander([n, n + 1, n + 2].filter((x) => x === n || (x <= PAGES && !pages.has(x)))));
    if (voulue !== n) return;
    if (!enLecture()) commencer();
    page = n;
    $("page").src = src;
    $("page").alt = `Page ${n} du livre`;
    $("numero").textContent = `Page ${n} sur ${PAGES}`;
    $("avant").disabled = n === 1;
    $("suivante").disabled = n === PAGES;
    garder({ page: n });
    // The chapter being read, in the list above the page.
    const c = [...$("aller").options].filter((o) => o.value && Number(o.value) <= n).pop();
    $("aller").value = c ? c.value : "";
    avancer(n);
  } catch (err) {
    if (err.message === "fini") return finir(true);
    if (voulue === n) voulue = page;
    alerte(err.message === "complet"
      ? "Trop de lecteurs aujourd’hui : la lecture gratuite revient demain. Le livre complet, lui, est toujours là."
      : PANNE);
  } finally { $("cadre").classList.remove("attend"); }
}

function commencer() {
  etat("lecture");
  $("legende-temps").textContent = "restantes";
  clearInterval(horloge);
  horloge = setInterval(battre, 250);
  battre();
}

function battre() {
  const s = Math.max(0, Math.ceil((essai.fin - Date.now()) / 1000));
  $("minutes").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  $("minutes").closest(".temps").classList.toggle("presque", s <= 30);
  if (!s) finir(true);
}

/** `vient`: the time has just run out, as opposed to somebody coming back later. */
function finir(vient) {
  clearInterval(horloge);
  pages.clear();
  garder({ fin: 1 });
  etat("fini");
  $("page").src = couverture;
  $("page").alt = "Couverture du livre Réussir l’ENSEA";
  $("minutes").textContent = "0:00";
  $("legende-temps").textContent = "vos 5 minutes sont finies";
  $("titre-achat").textContent = "Continuer avec le livre complet";
  $("prix").textContent = essai.page > 1
    ? `Vos 5 minutes sont finies, et vous étiez à la page ${essai.page} sur ${PAGES}. Le livre coûte 5 000 F CFA, une seule fois.`
    : "Vos 5 minutes sont finies. Le livre coûte 5 000 F CFA, une seule fois.";
  if (vient) { $("achat").scrollIntoView(); $("titre-achat").focus({ preventScroll: true }); }
}

const ouvrir = async (n) => {
  if ($("lecteur").dataset.etat === "fini") return finir(true);
  $("commencer").disabled = true;
  $("lecteur").scrollIntoView();
  await aller(n);
  $("commencer").disabled = false;
};
$("commencer").onclick = () => ouvrir(essai.page || 1);
$("avant").onclick = () => aller(voulue - 1);
$("suivante").onclick = () => aller(voulue + 1);
for (const b of document.querySelectorAll("[data-page]")) {
  const o = document.createElement("option");
  o.value = b.dataset.page;
  o.textContent = b.firstChild.textContent.trim();
  $("aller").append(o);
  b.onclick = () => ouvrir(Number(b.dataset.page));
}
$("aller").onchange = () => { if ($("aller").value) aller(Number($("aller").value)); };
document.addEventListener("keydown", (e) => {
  if (!enLecture() || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === "ArrowRight") aller(voulue + 1);
  if (e.key === "ArrowLeft") aller(voulue - 1);
});
// A finger from right to left turns the page, except when the page is zoomed: the finger is then moving around it.
let doigt = null;
$("cadre").addEventListener("touchstart", (e) => { doigt = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
$("cadre").addEventListener("touchend", (e) => {
  if (!doigt || !enLecture() || (globalThis.visualViewport?.scale || 1) > 1.05) return;
  const dx = e.changedTouches[0].clientX - doigt.clientX, dy = e.changedTouches[0].clientY - doigt.clientY;
  if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) aller(voulue + (dx < 0 ? 1 : -1));
}, { passive: true });
$("page").addEventListener("contextmenu", (e) => e.preventDefault());

if (essai.fin && essai.fin <= Date.now()) finir(false);
else if (essai.fin) $("commencer").textContent = "Reprendre la lecture";

// --- Buying -------------------------------------------------------------------
$("demander").href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Bonjour, voici la capture de mon paiement Wave de 5 000 F CFA pour le livre Réussir l’ENSEA. Nom à écrire sur mon exemplaire : ")}`;
$("copier-numero").onclick = async () => {
  try { await navigator.clipboard.writeText(NUMERO); $("copier-numero").textContent = "Numéro copié"; }
  catch { $("copier-numero").textContent = NUMERO; }
};

const REFUS = {
  inconnu: "Ce code n’existe pas. Vérifiez chaque lettre.",
  bloque: "Ce code a été désactivé. Écrivez-nous sur WhatsApp.",
  epuise: "Ce code a déjà servi. Vous avez perdu le fichier ? Écrivez-nous sur WhatsApp.",
};
const dire = (t, bien) => { $("message").textContent = t; $("message").classList.toggle("bien", Boolean(bien)); };

/** The whole PDF, with its progress: 3 MB take a while on a weak network. */
const chercher = (code) => new Promise((oui, non) => {
  const x = new XMLHttpRequest();
  x.open("POST", `${API_URL}/functions/v1/livre`);
  x.setRequestHeader("Content-Type", "application/json");
  x.setRequestHeader("apikey", API_KEY);
  x.responseType = "arraybuffer";
  x.onprogress = (e) => {
    if (e.loaded < 20000) return; // an answer without a book
    const p = Math.min(99, Math.round((e.loaded / (e.lengthComputable ? e.total : 3.4e6)) * 100));
    $("avance").hidden = false;
    $("avance").value = p;
    dire(`Téléchargement : ${p} %`, true);
  };
  x.onload = () => {
    if ((x.getResponseHeader("Content-Type") || "").includes("pdf")) return oui(new Blob([x.response], { type: "application/pdf" }));
    let r = {};
    try { r = JSON.parse(new TextDecoder().decode(x.response)); } catch { /* not our server */ }
    non(new Error(REFUS[r.raison] || PANNE));
  };
  x.onerror = x.onabort = () => non(new Error("La connexion a coupé. Réessayez : votre code marche encore pendant une heure."));
  x.send(JSON.stringify({ action: "telecharger", code }));
});

let livre = null; // already paid on this page: saving it again needs nothing
function enregistrer() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(livre);
  a.download = FICHIER;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  dire(`Le livre est dans vos téléchargements : ${FICHIER}. Bon courage pour le concours.`, true);
  $("telecharger").textContent = "Enregistrer encore";
}

// Inside TikTok, Instagram or Facebook, downloads are blocked: the code must not be spent there.
const ua = navigator.userAgent;
const app = /musical_ly|bytedance|tiktok|trill/i.test(ua) ? "TikTok" : /instagram/i.test(ua) ? "Instagram"
  : /FBAN|FBAV|FB_IAB/.test(ua) ? "Facebook" : /; wv\)/.test(ua) ? "une application" : "";
if (app) {
  $("dans-app-nom").textContent = app;
  $("dans-app").hidden = false;
  if (/android/i.test(ua)) {
    $("dans-app-ouvrir").href = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
    $("dans-app-ouvrir").hidden = false;
  }
}

$("deblocage").onsubmit = async (e) => {
  e.preventDefault();
  if (livre) return enregistrer();
  const code = $("code").value.trim();
  if (!code) { dire("Entrez le code reçu sur WhatsApp."); $("code").focus(); return; }
  if (/^CV/i.test(code) && code.replace(/[^a-z0-9]/gi, "").length === 10) return dire("Ce code est celui d’un CV. Le code du livre commence par LIVRE.");
  if (app) return dire(`Ouvrez d’abord cette page dans votre navigateur : ${app} bloque les téléchargements. Votre code n’a pas été utilisé.`);
  $("telecharger").disabled = true;
  dire("Vérification du code…", true);
  try { livre = await chercher(code); enregistrer(); }
  catch (err) { dire(err.message); }
  $("telecharger").disabled = false;
  $("avance").hidden = true;
};
