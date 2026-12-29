// Ranking of the week under the problem of the day (public.classement_problemes). Members only.
import { plural } from "./rangs.js";

const $ = (id) => document.getElementById(id);
const JOUR = 864e5;

/** app: the library when a member is signed in. equipe: a moderator, who is not ranked. */
export async function classement(app, equipe) {
  const zone = $("classement"), etat = $("classement-etat"), semaines = zone.querySelector("fieldset");
  if (!app) {
    etat.textContent = "Connectez-vous pour voir le classement et y entrer. ";
    const lien = document.createElement("a");
    lien.href = "connexion.html?next=probleme.html";
    lien.textContent = "Me connecter";
    etat.append(lien);
    zone.hidden = false;
    return;
  }
  const lire = async (recul) => {
    const { data, error } = await app.sb.rpc("classement_problemes", { p_jour: new Date(Date.now() - recul * JOUR).toISOString().slice(0, 10) });
    if (error) throw error;
    return data;
  };
  const [courante, derniere] = await Promise.all([lire(0), lire(7)]);
  function montrer() {
    const passee = $("s-derniere").checked, rows = passee ? derniere : courante, moi = rows.find((r) => r.moi);
    $("rangs").innerHTML = rows.filter((r) => r.rang <= 10).map((r) => `<li${r.moi ? ' class="moi"' : ""}><b class="chiffres">${r.rang}</b>
      <strong>${app.esc(r.nom)}${r.moi ? " (vous)" : ""}</strong><span class="petit doux">${plural(r.justes, "point")}</span></li>`).join("");
    etat.textContent = !rows.length ? "Les premiers points arrivent demain à 7\u00a0h, avec la bonne réponse."
      : moi?.rang > 10 ? `Vous êtes ${moi.rang}e avec ${plural(moi.justes, "point")}.`
      : equipe ? "Vous n’êtes pas classé : l’équipe voit les réponses à l’avance." : "";
  }
  semaines.hidden = !derniere.length;
  if (!courante.length && derniere.length) $("s-derniere").checked = true; // Monday: the final ranking of the week before
  semaines.addEventListener("change", montrer);
  montrer();
  zone.hidden = false;
}
