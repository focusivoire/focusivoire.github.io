// Ranking of the week beside the problem of the day (public.classement_semaine). Everyone sees it.
import { plural } from "./rangs.js";
import { rpcPublic } from "./supabase-config.js";

const $ = (id) => document.getElementById(id);
const JOUR = 864e5;
const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;

let app, membre, courante = [], derniere = [];

async function lire(recul) {
  const params = { p_jour: new Date(Date.now() - recul * JOUR).toISOString().slice(0, 10) };
  if (!membre) return rpcPublic("classement_semaine", params);
  const { data, error } = await app.sb.rpc("classement_semaine", params);
  if (error) throw error;
  return data;
}

function ligne(r) {
  const li = document.createElement("li"), rang = document.createElement("b"), nom = document.createElement("strong"), points = document.createElement("span");
  rang.className = "chiffres";
  rang.textContent = r.rang ?? "–";
  nom.textContent = r.nom + (r.moi ? (r.rang ? " (vous)" : " (vous, hors classement)") : "");
  points.className = "petit doux";
  points.textContent = plural(r.points, "point");
  if (r.moi) li.className = "moi";
  li.dataset.qui = r.moi ? "moi" : r.nom;
  li.append(rang, nom, points);
  return li;
}

function montrer() {
  const passee = $("s-derniere").checked, rows = passee ? derniere : courante, etat = $("classement-etat");
  $("rangs").replaceChildren(...rows.map(ligne));
  etat.textContent = rows.length ? "" : "Personne n’a encore répondu cette semaine. La première place est à prendre.";
  if (!membre && !passee) {
    const invite = document.createElement("span"), lien = document.createElement("a");
    invite.className = "invite";
    lien.href = "connexion.html?next=probleme.html";
    lien.textContent = "Connectez-vous";
    invite.append(rows.length ? "" : " ", lien, " pour y entrer.");
    etat.append(invite);
  }
}

/** a: the library, m: the member; both empty for a visitor. */
export async function classement(a, m) {
  [app, membre] = [a, m];
  try {
    [courante, derniere] = await Promise.all([lire(0), lire(7)]);
  } catch {
    $("classement-etat").textContent = "Le classement ne s’affiche pas. Vérifiez votre réseau, puis rechargez la page.";
    return;
  }
  const semaines = $("classement").querySelector("fieldset");
  semaines.hidden = !derniere.length;
  if (!courante.length && derniere.length) $("s-derniere").checked = true; // Monday: the final ranking of the week before
  semaines.addEventListener("change", montrer);
  montrer();
}

/** After an answer: my line climbs to its new place. Returns { avant, rang }, or nothing when it could not be read. */
export async function monter() {
  const avant = courante.find((r) => r.moi)?.rang;
  $("s-courante").checked = true;
  montrer();
  const tops = new Map([...$("rangs").children].map((li) => [li.dataset.qui, li.offsetTop]));
  courante = await lire(0);
  montrer();
  const liste = $("rangs"), moi = liste.querySelector(".moi"), bas = liste.offsetTop + liste.offsetHeight;
  if (!moi) return null;
  const { top, bottom } = moi.getBoundingClientRect();
  const bouge = top < 20 ? top - 20 : Math.max(0, bottom - innerHeight + 120); // just enough: the result above stays in view
  if (bouge) scrollBy({ top: bouge, behavior: calme ? "auto" : "smooth" });
  if (!calme) for (const li of liste.children) {
    const ecart = (tops.get(li.dataset.qui) ?? (li === moi ? bas : li.offsetTop)) - li.offsetTop;
    if (ecart) li.animate([{ transform: `translateY(${ecart}px)` }, { transform: "none" }], { duration: 900, delay: 350, fill: "backwards", easing: "cubic-bezier(.16, 1, .3, 1)" });
  }
  return { avant, rang: courante.find((r) => r.moi).rang };
}
