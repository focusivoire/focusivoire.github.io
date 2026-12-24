import { sb, currentUser, safeNext, errorText } from "./app.js";

const params = new URLSearchParams(location.search);
const next = safeNext(params.get("next"));
const status = document.getElementById("status");
const say = (t) => { status.textContent = t; };
// Where Google brings the visitor back: this page, which then forwards.
const back = `${location.origin}${location.pathname}?next=${encodeURIComponent(next)}`;

if (params.get("error_description")) say("Cette connexion a expiré. Recommencez.");
const signedIn = await currentUser();
if (signedIn) location.replace(next);
// Links sent before the codes (and Google) only finish in the browser that asked: say so instead of staying silent.
else if (params.get("code")) say("Ce lien s'est ouvert dans un autre navigateur que celui de votre demande. Recevez un code ici : il fonctionnera.");

// Inside TikTok, Instagram or Facebook, Google refuses to sign people in (error 403).
const ua = navigator.userAgent;
const inApp = /musical_ly|bytedance|tiktok|trill/i.test(ua) ? "TikTok"
  : /instagram/i.test(ua) ? "Instagram"
  : /FBAN|FBAV|FB_IAB/.test(ua) ? "Facebook"
  : /; wv\)/.test(ua) ? "l'application" : "";
if (inApp && !signedIn) {
  document.getElementById("in-app-name").textContent = inApp;
  document.getElementById("in-app").hidden = false;
  document.getElementById("google").hidden = true;
  document.querySelector("#signin h2").textContent = "Recevoir un code par e-mail";
  if (/android/i.test(ua)) {
    const open = document.getElementById("in-app-open");
    const page = `${location.host}${location.pathname}?next=${encodeURIComponent(next)}`;
    open.href = `intent://${page}#Intent;scheme=https;package=com.android.chrome;end`;
    open.hidden = false;
  }
}

document.getElementById("google").addEventListener("click", async () => {
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: back } });
  if (error) say(errorText(error));
});

// E-mail sign-in: the message holds a code to type here, so it works whatever app opens the message.
const SAVED = "focusivoire-code"; // address waiting for its code, kept if the phone reloads the page
const VALID = 60 * 60 * 1000; // a code lives one hour
const form = document.getElementById("email-form");
const send = form.querySelector("button");
const codeStep = document.getElementById("code-step");
const codeForm = document.getElementById("code-form");
const enter = codeForm.querySelector("button");
const resend = document.getElementById("resend");
let pending = null; // { email, next: time from which another code can be asked }
let countdown;

function remember(value) {
  pending = value;
  try {
    if (value) localStorage.setItem(SAVED, JSON.stringify(value));
    else localStorage.removeItem(SAVED);
  } catch { /* private browsing: the page still works, without the reminder */ }
}

function showCodeStep() {
  document.getElementById("signin").hidden = true;
  codeStep.hidden = false;
  document.getElementById("code-email").textContent = pending.email;
  const tick = () => {
    const left = Math.ceil((pending.next - Date.now()) / 1000);
    resend.disabled = left > 0;
    resend.textContent = left > 0 ? `Renvoyer un code dans ${left} s` : "Renvoyer un code";
    if (left <= 0) clearInterval(countdown);
  };
  clearInterval(countdown);
  countdown = setInterval(tick, 1000);
  tick();
}

/** Asks for a code. The server sends one per minute and per address: asking sooner means one has already left. */
async function askCode(email) {
  say("");
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: back } })
    .catch((err) => ({ error: err }));
  const wait = Number(/after (\d+) seconds?/i.exec(error?.message || "")?.[1]);
  if (error && !wait) {
    if (error.code === "over_email_send_rate_limit") {
      return say(`Trop de codes demandés en ce moment. ${pending ? "Utilisez le dernier reçu, ou réessayez dans une heure."
        : inApp ? "Réessayez dans une heure." : "Utilisez « Continuer avec Google », ou réessayez dans une heure."}`);
    }
    return say(errorText(error));
  }
  remember({ email, next: Date.now() + (wait || 60) * 1000 });
  showCodeStep();
  codeForm.elements.code.focus();
  say(wait ? "Un code est déjà parti. Utilisez le dernier reçu." : "Code envoyé.");
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (send.disabled) return;
  const label = send.textContent;
  send.disabled = true;
  send.textContent = "Envoi en cours…";
  await askCode(form.elements.email.value.trim());
  send.disabled = false;
  send.textContent = label;
});

resend.addEventListener("click", () => {
  resend.disabled = true;
  askCode(pending.email).finally(() => { resend.disabled = pending?.next > Date.now(); });
});

document.getElementById("other-email").addEventListener("click", () => {
  clearInterval(countdown);
  remember(null);
  codeForm.reset();
  codeStep.hidden = true;
  document.getElementById("signin").hidden = false;
  say("");
  form.elements.email.focus();
});

codeForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (enter.disabled) return;
  const token = codeForm.elements.code.value.replace(/\D/g, "");
  if (token.length < 6) return say("Le code est incomplet. Recopiez tous les chiffres.");
  enter.disabled = true;
  say("Vérification…");
  const { error } = await sb.auth.verifyOtp({ email: pending.email, token, type: "email" })
    .catch((err) => ({ error: err }));
  if (!error) {
    remember(null);
    return location.replace(next);
  }
  enter.disabled = false;
  say(error.code === "otp_expired" ? "Ce code est faux ou a expiré. Vérifiez les chiffres, ou demandez-en un nouveau." : errorText(error));
});

// Back from the mail app: some phones reload the page, so the code step reopens by itself.
if (!signedIn) {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED));
    if (saved?.email && Date.now() < saved.next + VALID) {
      pending = saved;
      showCodeStep();
    }
  } catch { /* nothing saved */ }
}
