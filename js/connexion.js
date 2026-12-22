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

document.getElementById("email-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = new FormData(e.target).get("email").trim();
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: back } });
  if (error) return say(errorText(error));
  say(`Un lien de connexion a été envoyé à ${email}. Ouvrez-le dans ce même navigateur. Pensez à vérifier les courriers indésirables.`);
});
