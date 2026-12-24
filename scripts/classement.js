// The members who shared the most papers, this month or since the beginning (public.classement).
import { sb, requireProfile, esc, errorText } from "./app.js";
import { monthStart, plural } from "./rangs.js";

const TOP = 10;
const $ = (id) => document.getElementById(id);
const sujets = (n) => plural(n, "sujet");

await requireProfile();

async function charger() {
  const mois = $("mois").checked;
  const { data, error } = await sb.rpc("classement", { depuis: mois ? monthStart() : null, limite: TOP });
  if (mois !== $("mois").checked) return; // the other period was chosen meanwhile
  $("etat").textContent = error ? errorText(error) : "";
  if (error) return;
  const premiers = data.filter((r) => r.rang <= TOP).slice(0, TOP), moi = data.find((r) => r.moi);
  $("rangs").innerHTML = premiers.map((r) => `<li${r.moi ? ' class="moi"' : ""}><b class="chiffres">${r.rang}</b>
    <strong>${esc(r.nom)}${r.moi ? " (vous)" : ""}</strong><span class="petit doux">${sujets(r.documents)}</span></li>`).join("");
  $("moi").textContent = !premiers.length ? (mois ? "Personne n’a encore partagé de sujet ce mois-ci." : "Personne n’a encore partagé de sujet.")
    : moi && moi.rang > TOP ? `Vous en avez partagé ${moi.documents}. Vous êtes ${moi.rang}e.`
    : moi ? "" : mois ? "Vous n’en avez pas encore partagé ce mois-ci." : "Vous n’en avez pas encore partagé.";
}

document.querySelectorAll("[name=periode]").forEach((i) => i.addEventListener("change", charger));
await charger();
