// The sign-in block, the same on every page: Google, or a code by e-mail, then the name and the level the first time.
// entrer(el) draws it inside el; once signed in, the visitor is back where they were.
import { safeNext } from "./adresses.js";
import { LEVELS } from "./catalog.js";
import { lireNiveau, garderNiveau } from "./memoire.js";

const SAVED = "focusivoire-code"; // address waiting for its code, kept if the phone reloads the page
const VALID = 60 * 60 * 1000; // a code lives one hour

// Inside TikTok, Instagram or Facebook, Google refuses to sign people in (error 403).
const ua = navigator.userAgent;
const inApp = /musical_ly|bytedance|tiktok|trill/i.test(ua) ? "TikTok"
  : /instagram/i.test(ua) ? "Instagram"
  : /FBAN|FBAV|FB_IAB/.test(ua) ? "Facebook"
  : /; wv\)/.test(ua) ? "cette application" : "";

let lib;
const app = () => (lib ??= import("./app.js")); // the Supabase library, only when it is needed

function remember(value) {
  try {
    if (value) localStorage.setItem(SAVED, JSON.stringify(value));
    else localStorage.removeItem(SAVED);
  } catch { /* private browsing: the page still works, without the reminder */ }
}
function remembered() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED));
    return saved?.email && Date.now() < saved.next + VALID ? saved : null;
  } catch { return null; }
}

/**
 * el: where to draw the block. next: page to open once signed in (this one by default).
 * erreur: a sentence to show first.
 */
export function entrer(el, { next, erreur = "" } = {}) {
  const ici = location.pathname.split("/").pop() + location.search;
  const suite = safeNext(next ?? ici);
  let pending = remembered(); // { email, next: time from which another code can be asked }
  let countdown;

  el.innerHTML = '<div></div><p class="etat" role="status"></p>';
  const [zone, etat] = el.children;
  const dire = (texte, bien = false) => { etat.textContent = texte; etat.classList.toggle("bien", bien); };
  const $ = (s) => zone.querySelector(s);
  /** One step of the block at a time; what happens is written right under its button. */
  const dessiner = (html) => { zone.innerHTML = html; ($("form") || zone.lastElementChild).after(etat); };
  // Where Google brings the visitor back: the sign-in page, which then forwards.
  const retour = () => new URL(`connexion.html?next=${encodeURIComponent(suite)}`, location.href).href;
  const finir = () => (suite === ici ? location.reload() : location.replace(suite));

  /** Locks a button while its action runs. */
  async function pendant(bouton, texte, action) {
    if (bouton.disabled) return;
    const avant = bouton.textContent;
    bouton.disabled = true;
    bouton.textContent = texte;
    try { await action(); } finally {
      if (bouton.isConnected) { bouton.disabled = false; bouton.textContent = avant; }
    }
  }
  const rate = async (err) => dire((await app().catch(() => null))?.errorText(err) || "Connexion au serveur impossible. Vérifiez votre réseau.");

  function choisir() {
    clearInterval(countdown);
    dessiner(`<div class="agir">
      <button class="bouton" type="button" data-google>Continuer avec Google</button>
      <button class="bouton second" type="button" data-email>Recevoir un code par e-mail</button>
      <p class="petit">Aucun mot de passe à retenir. <a href="confidentialite.html">Ce que nous gardons</a></p>
    </div>`);
    if (inApp) {
      $("[data-google]").remove();
      $("[data-email]").classList.remove("second");
      const note = document.createElement("p");
      note.className = "petit";
      note.textContent = `Google refuse la connexion depuis ${inApp}. Le code par e-mail, lui, marche ici.`;
      if (/android/i.test(ua)) {
        const a = document.createElement("a");
        a.href = `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end`;
        a.textContent = "Ouvrir la page dans Chrome";
        note.append(" ", a);
      }
      $(".agir").append(note);
    }
    $("[data-google]")?.addEventListener("click", (e) => pendant(e.currentTarget, "Ouverture de Google…", async () => {
      dire("");
      try {
        const { sb } = await app();
        const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: retour() } });
        if (error) throw error;
        await new Promise((r) => { setTimeout(r, 4000); }); // the browser is leaving for Google
      } catch (err) { await rate(err); }
    }));
    $("[data-email]").addEventListener("click", () => { dire(""); adresse(); });
  }

  function adresse() {
    clearInterval(countdown);
    dessiner(`<form class="formulaire">
      <div><label class="nom" for="entrer-email">Votre adresse e-mail</label><input class="champ" id="entrer-email" type="email" name="email" required autocomplete="email" inputmode="email"></div>
      <button class="bouton" type="submit">Recevoir le code</button>
    </form>${inApp ? "" : '<p><button class="lien" type="button" data-retour>Revenir à Google</button></p>'}`);
    const form = $("form");
    form.elements.email.focus({ preventScroll: true });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      pendant($(".bouton"), "Envoi en cours…", () => demander(form.elements.email.value.trim()));
    });
    $("[data-retour]")?.addEventListener("click", () => { dire(""); choisir(); });
  }

  /** Asks for a code. The server sends one per minute and per address: asking sooner means one has already left. */
  async function demander(email) {
    dire("");
    let error;
    try {
      const { sb } = await app();
      ({ error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: retour() } }));
    } catch (err) { error = err; }
    const wait = Number(/after (\d+) seconds?/i.exec(error?.message || "")?.[1]);
    if (error && !wait) {
      if (error.code !== "over_email_send_rate_limit") return rate(error);
      return dire(`Trop de codes demandés en ce moment. ${pending ? "Utilisez le dernier reçu, ou réessayez dans une heure."
        : inApp ? "Réessayez dans une heure." : "Passez par Google, ou réessayez dans une heure."}`);
    }
    pending = { email, next: Date.now() + (wait || 60) * 1000 };
    remember(pending);
    code();
    $("input").focus({ preventScroll: true });
    if (wait) dire("Un code est déjà parti. Utilisez le dernier reçu.", true);
  }

  function code() {
    dessiner(`<form class="formulaire">
      <p>Nous avons envoyé un code à <strong></strong>. S’il n’arrive pas, regardez dans les courriers indésirables.</p>
      <div><label class="nom" for="entrer-code">Le code reçu</label><input class="champ code" id="entrer-code" type="text" name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="14"></div>
      <button class="bouton" type="submit">Me connecter</button>
    </form><p class="ligne"><button class="lien" type="button" data-renvoyer></button><button class="lien" type="button" data-autre>Changer d’adresse</button></p>`);
    $("strong").textContent = pending.email;
    const renvoyer = $("[data-renvoyer]"), form = $("form");
    const tick = () => {
      const left = Math.ceil((pending.next - Date.now()) / 1000);
      renvoyer.disabled = left > 0;
      renvoyer.textContent = left > 0 ? `Renvoyer un code dans ${left}\u00a0s` : "Renvoyer un code";
      if (left <= 0) clearInterval(countdown);
    };
    clearInterval(countdown);
    countdown = setInterval(tick, 1000);
    tick();
    renvoyer.addEventListener("click", () => { renvoyer.disabled = true; demander(pending.email); });
    $("[data-autre]").addEventListener("click", () => { pending = null; remember(null); dire(""); adresse(); });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const token = form.elements.code.value.replace(/\D/g, "");
      if (token.length < 6) return dire("Le code est incomplet. Recopiez tous les chiffres.");
      dire("");
      return pendant($(".bouton"), "Vérification…", async () => {
        let error;
        try {
          const { sb } = await app();
          ({ error } = await sb.auth.verifyOtp({ email: pending.email, token, type: "email" }));
        } catch (err) { error = err; }
        if (error?.code === "otp_expired") return dire("Ce code est faux ou a expiré. Vérifiez les chiffres, ou demandez-en un nouveau.");
        if (error) return rate(error);
        clearInterval(countdown);
        remember(null);
        return connu();
      });
    });
  }

  /** Signed in: straight on when the member is known, else two questions, the name and the level. */
  async function connu() {
    try {
      const { currentUser, getProfile } = await app();
      const user = await currentUser();
      if (await getProfile(user)) return finir();
      return nom(user);
    } catch (err) { return rate(err); }
  }

  function nom(user) {
    dessiner(`<form class="formulaire">
      <div><label class="nom" for="entrer-nom">Votre nom</label><input class="champ" id="entrer-nom" name="nom" required minlength="2" maxlength="60" autocomplete="name">
      <p class="petit doux">Il est écrit en filigrane sur les pages que vous lisez, et à côté des sujets que vous partagez.</p></div>
      <fieldset><legend class="nom">Quels sujets cherchez-vous ?</legend><div class="choix quatre">${Object.entries(LEVELS).map(([cle, { label }]) => `
        <input type="radio" name="niveau" id="entrer-${cle}" value="${cle}"${cle === lireNiveau() ? " checked" : ""}><label for="entrer-${cle}">${label}</label>`).join("")}
      </div></fieldset>
      <button class="bouton" type="submit">Continuer</button>
    </form>`);
    const form = $("form");
    form.elements.nom.value = (user.user_metadata?.full_name || user.user_metadata?.name || "").slice(0, 60);
    form.elements.nom.focus({ preventScroll: true });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const display_name = form.elements.nom.value.trim();
      const level = form.elements.niveau.value;
      if (display_name.length < 2) return dire("Écrivez votre nom, en entier.");
      if (!level) return dire("Touchez Lycée, Prépa, Université ou Concours.");
      return pendant($(".bouton"), "Un instant…", async () => {
        try {
          const { sb } = await app();
          const { error } = await sb.from("profiles").insert({ id: user.id, email: user.email, display_name, level });
          if (error && error.code !== "23505") throw error; // 23505: already created in another tab
          garderNiveau(level); // the home page opens on this shelf
          finir();
        } catch (err) { await rate(err); }
      });
    });
  }

  if (erreur) dire(erreur);
  return { choisir, connu, commencer: () => (pending ? code() : choisir()) };
}
