// Phone reminders: a notification when a new paper or a new problem of the day comes out.
// Draws one switch inside #alertes; the service worker (sw.js) shows the notifications.
import { connecte } from "./memoire.js";
import { rpcPublic } from "./supabase-config.js";

// Public half of the signing key; the other half stays on the server (supabase/functions/alertes).
const VAPID_PUBLIC = "BCW0pbUyJ5SuOk0YxBzBEudkoY_Hpq4NKXd_n0EjlXKk37QjlfXPqJ60koTEm6p1pqOdSJ5PCqF7rLU5xw6-d7o";
const SYNC_KEY = "focusivoire-alertes-sync";

const boite = document.getElementById("alertes");
const possible = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const installe = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function key() {
  const b64 = (VAPID_PUBLIC + "=".repeat((4 - (VAPID_PUBLIC.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function abonnement() {
  const reg = await navigator.serviceWorker.ready;
  return { reg, sub: await reg.pushManager.getSubscription() };
}

/** As the member when signed in, so the address follows the account; as a visitor otherwise. */
async function appeler(nom, params) {
  if (!connecte()) return rpcPublic(nom, params);
  const { sb } = await import("./app.js");
  const { error } = await sb.rpc(nom, params);
  if (error) throw error;
}

async function enregistrer(sub) {
  const { keys } = sub.toJSON();
  await appeler("sabonner_alertes", { endpoint: sub.endpoint, p256dh: keys.p256dh, auth_key: keys.auth });
  localStorage.setItem(SYNC_KEY, String(Date.now()));
}

function dessiner({ actif = false, bloque = false, note = "" } = {}) {
  boite.hidden = false;
  boite.innerHTML = `${boite.dataset.titre ? `<h2>${boite.dataset.titre}</h2>` : ""}<label class="reglage"><span>Me prévenir sur cet appareil<small></small></span><input type="checkbox" role="switch"></label>`;
  boite.querySelector("small").textContent = note || "À chaque problème du jour et à chaque nouveau sujet";
  const bouton = boite.querySelector("input");
  bouton.checked = actif;
  bouton.disabled = bloque;
  bouton.addEventListener("change", () => basculer(bouton));
}

async function basculer(bouton) {
  const oui = bouton.checked;
  bouton.disabled = true;
  try {
    const { reg, sub } = await abonnement();
    if (!oui) {
      if (sub) {
        await appeler("desabonner_alertes", { endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      localStorage.removeItem(SYNC_KEY);
      return dessiner();
    }
    const accord = await Notification.requestPermission();
    if (accord === "denied") return refuse();
    if (accord !== "granted") return dessiner();
    await enregistrer(sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key() }));
    return dessiner({ actif: true });
  } catch {
    return dessiner({ actif: !oui, note: "Impossible pour le moment. Vérifiez votre réseau, puis réessayez." });
  }
}
const refuse = () => dessiner({ bloque: true, note: "Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur, puis revenez ici." });

async function start() {
  if (!possible) {
    // On iPhone, notifications only work once the site is on the home screen.
    if (ios && !installe) dessiner({ bloque: true, note: "Sur iPhone, mettez d’abord FocusIvoire sur l’écran d’accueil : touchez Partager, puis « Sur l’écran d’accueil »." });
    return;
  }
  if (Notification.permission === "denied") return refuse();
  const accorde = Notification.permission === "granted", cru = accorde && Boolean(localStorage.getItem(SYNC_KEY));
  dessiner({ actif: cru }); // at once; corrected below once the service worker has started
  const { sub } = await abonnement();
  const actif = Boolean(sub) && accorde;
  if (actif !== cru) dessiner({ actif });
  // Keep the server's copy fresh (addresses can change); at most once a day.
  if (actif && Date.now() - Number(localStorage.getItem(SYNC_KEY) || 0) > 864e5) enregistrer(sub).catch(() => {});
}
if (boite) start().catch(() => {});
