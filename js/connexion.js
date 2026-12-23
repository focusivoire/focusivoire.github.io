import { sb, currentUser, safeNext, errorText } from "./app.js";

const params = new URLSearchParams(location.search);
const next = safeNext(params.get("next"));
const status = document.getElementById("status");
const say = (t) => { status.textContent = t; };
// Where Google or the e-mail link brings the visitor back: this page, which then forwards.
const back = `${location.origin}${location.pathname}?next=${encodeURIComponent(next)}`;

if (params.get("error_description")) say("Le lien a expiré ou a déjà servi. Demandez-en un nouveau.");
const signedIn = await currentUser();
if (signedIn) location.replace(next);
// The e-mail link only works in the browser that asked for it: say so instead of staying silent.
else if (params.get("code")) say("Ce lien s'est ouvert dans un autre navigateur que celui de votre demande. Redemandez-en un ici : il fonctionnera.");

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
  document.querySelector("#signin h2").textContent = "Recevoir un lien par e-mail";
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

// The server sends one link per minute and per address. The button waits with it: a second tap
// only brought back an error, although the first link had already left.
const form = document.getElementById("email-form");
const send = form.querySelector("button");
const sendLabel = send.textContent;
let countdown;
function pause(seconds) {
  const end = Date.now() + seconds * 1000;
  const tick = () => {
    const left = Math.ceil((end - Date.now()) / 1000);
    send.disabled = left > 0;
    send.textContent = left > 0 ? `Nouveau lien possible dans ${left} s` : sendLabel;
    if (left <= 0) clearInterval(countdown);
  };
  clearInterval(countdown);
  countdown = setInterval(tick, 1000);
  tick();
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (send.disabled) return;
  const email = new FormData(form).get("email").trim();
  send.disabled = true;
  send.textContent = "Envoi en cours…";
  say("");
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: back } })
    .catch((err) => ({ error: err }));
  const wait = Number(/after (\d+) seconds?/i.exec(error?.message || "")?.[1]);
  if (error && !wait) {
    send.disabled = false;
    send.textContent = sendLabel;
    if (error.code === "over_email_send_rate_limit") {
      return say(`Le site a envoyé trop de liens pour le moment. ${inApp ? "Réessayez dans une heure." : "Touchez « Continuer avec Google », ou réessayez dans une heure."}`);
    }
    return say(errorText(error));
  }
  pause(wait || 60);
  say(`${wait ? "Un lien est déjà parti" : "Un lien de connexion a été envoyé"} à ${email}. Le message vient de noreply@mail.app.supabase.io : regardez aussi dans les courriers indésirables. Ouvrez le lien dans ce même navigateur.`);
});
