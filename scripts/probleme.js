// Problem of the day: the puzzle, its choices, the ranking of the week and the previous days with their answers.
// Anyone can read and answer; an account is needed to be ranked; the Supabase library is only loaded for members.
import { paragraphs, reste, lettre } from "./enigme.js";
import { plural } from "./rangs.js";
import { rpcPublic } from "./supabase-config.js";
import { connecte, lireReponse, garderReponse } from "./memoire.js";
import { whatsappLink } from "./share.js";
import { classement, monter } from "./probleme-classement.js";

const $ = (id) => document.getElementById(id);
const form = $("qcm"), etat = $("qcm-etat"), bouton = form.querySelector("button");
const dire = (texte, alerte = false) => { etat.textContent = texte; etat.classList.toggle("alerte", alerte); };
const el = (balise, texte, classe) => {
  const e = document.createElement(balise);
  if (texte) e.textContent = texte;
  if (classe) e.className = classe;
  return e;
};
const jour = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
const nomme = (p, n) => `${lettre(n)}. ${p.choix[n - 1]}`;

let ouvert = null; // the problem open now
let app, membre; // { user, profile, isMod }
let miennes = new Map(); // problem → my choice

/** My answer to a problem: the one the server kept, else the one waiting on this device. */
const mienne = (p) => miennes.get(p.id) || lireReponse(p.id);

/** What became of a closed problem: its answer, mine, then the explanation. */
function reponse(p) {
  const bloc = document.createDocumentFragment();
  const rep = el("div"), n = p.choix && mienne(p);
  rep.innerHTML = paragraphs(p.solution || "La réponse arrive bientôt.");
  bloc.append(el("h3", "La réponse"));
  if (p.bonne) {
    const ligne = el("p");
    ligne.append(el("strong", nomme(p, p.bonne)));
    if (n) ligne.append(n === p.bonne ? ". C’était votre réponse." : `. Vous aviez répondu ${nomme(p, n)}.`);
    bloc.append(ligne);
  }
  bloc.append(rep);
  if (p.gagnant_nom) {
    const g = el("p", "Meilleure solution : ");
    g.append(el("strong", p.gagnant_nom));
    bloc.append(g);
  }
  return bloc;
}

/* ---------------------------------------------------------------- the choices */
function montrerChoix(p) {
  form.hidden = false;
  form.querySelector("fieldset").append(...p.choix.map((texte, i) => {
    const label = el("label"), radio = el("input");
    Object.assign(radio, { type: "radio", name: "choix", value: i + 1, required: true });
    label.append(radio, el("b", lettre(i + 1)), el("span", texte));
    return label;
  }));
  dire("Une seule réponse par personne. Les premiers à trouver gagnent plus de points.");
}

/** The answer is given: nothing can be changed any more. */
function repondu(n) {
  form.elements.choix[n - 1].checked = true;
  form.querySelector("fieldset").disabled = true;
  bouton.hidden = true;
  dire(membre ? "Votre réponse est enregistrée." : "Votre réponse n’est pas encore comptée. Elle part dès que vous êtes connecté.");
}

const e = (n) => (n === 1 ? "1re" : `${n}e`);

/** Members who have answered see at once whether it was right, what it was worth and why. */
async function montrerResultat() {
  const { data, error } = await app.sb.rpc("resultat_probleme", { p_probleme: ouvert.id });
  const r = data?.[0];
  if (error || !r) return ""; // the answer is saved all the same
  form.elements.choix[r.bonne - 1].closest("label").classList.add("juste");
  const details = el("details", "", "explication");
  details.append(el("summary", "Lire l’explication"), reponse({ ...ouvert, bonne: r.bonne, solution: r.solution }));
  form.after(details);
  const texte = r.choix !== r.bonne ? `Ce n’est pas ça. La bonne réponse était ${nomme(ouvert, r.bonne)}.`
    : membre.isMod ? "Bonne réponse. L’équipe n’est pas classée."
    : `Bonne réponse ! Vous êtes la ${e(r.place)} personne à trouver : ${plural(r.points, "point")}.`;
  dire(texte);
  etat.classList.add("resultat");
  return texte;
}

/** Without an account the answer stays on this device; signing in sends it. */
async function proposerCompte() {
  if (!$("entrer").hidden) return;
  $("entrer").hidden = false;
  $("entrer").replaceChildren(el("h2", "Entrez dans le classement"),
    el("p", "Il faut un compte, il est gratuit. Vous saurez aussitôt si votre réponse est juste.", "doux"), el("div"));
  const { entrer } = await import("./entrer.js");
  entrer($("entrer").lastChild).commencer();
}

async function envoyer(n) {
  const { data, error } = await app.sb.rpc("repondre_probleme", { p_probleme: ouvert.id, p_choix: n });
  if (error) throw error;
  garderReponse(null);
  miennes.set(ouvert.id, data);
  repondu(data);
  const texte = await montrerResultat().catch(() => "");
  const place = await monter().catch(() => null);
  if (texte && place?.rang) dire(`${texte} ${place.avant > place.rang ? `Vous passez de la ${e(place.avant)} à la ${e(place.rang)} place.`
    : `Vous êtes à la ${e(place.rang)} place cette semaine.`}`);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const n = Number(form.elements.choix.value);
  bouton.disabled = true;
  await pret;
  try {
    if (membre) await envoyer(n);
    else {
      garderReponse(ouvert.id, n);
      repondu(n);
      proposerCompte();
    }
  } catch (err) {
    dire(err?.code === "P0002" ? "Ce problème vient de se terminer. Rechargez la page pour voir le nouveau." : app.errorText(err), true);
  } finally {
    bouton.disabled = false;
  }
});

/* ---------------------------------------------------------------- the page */
function montrer(p) {
  $("titre").textContent = p.titre;
  $("enonce").innerHTML = paragraphs(p.enonce) + paragraphs(p.question);
  $("partager").href = whatsappLink(p.ouvert
    ? `Le problème du jour sur FocusIvoire : « ${p.titre} ». Tu trouves la réponse ?`
    : `Un problème de logique sur FocusIvoire : « ${p.titre} »`, "probleme.html");
  $("partage").hidden = false;
  const intro = $("intro");
  if (!p.ouvert) {
    intro.textContent = "Le prochain problème arrive bientôt. Voici le dernier, avec sa réponse.";
    $("enigme").after(Object.assign(el("section", "", "bloc apres-feuille prose"), { id: "reponse" }));
    $("reponse").append(reponse(p));
    return;
  }
  let avant = "";
  const minuterie = () => {
    const r = reste(p.fin);
    if (!r && avant) return location.reload(); // the next one is out
    avant = r;
    intro.textContent = `Un nouveau problème chaque matin à 7\u00a0h.${r ? " Pour celui-ci, il vous reste " : ""}`;
    if (r) intro.append(el("strong", r), "."); // nothing when the clock of this device is wrong
  };
  minuterie();
  setInterval(minuterie, 30000);
  if (p.choix) montrerChoix(p);
}

/** Yesterday’s result, for visitors who answered: members saw theirs at once. */
function montrerHier(p) {
  const n = p?.bonne && mienne(p);
  if (!n) return;
  const lien = el("a", "Lire l’explication");
  lien.href = "#passes";
  lien.addEventListener("click", () => { $("passes-liste").querySelector("details").open = true; });
  $("hier").append(`« ${p.titre} » : `, el("strong", n === p.bonne ? "vous aviez la bonne réponse" : `la bonne réponse était ${nomme(p, p.bonne)}`), ". ", lien);
  $("hier").hidden = false;
}

function montrerPasses(liste, combien = 6) {
  $("passes").hidden = !liste.length;
  $("passes-liste").replaceChildren(...liste.slice(0, combien).map((p) => {
    const d = el("details"), s = el("summary", p.titre), corps = el("div"), texte = el("div");
    s.append(" ", el("small", jour(p.debut)));
    texte.innerHTML = paragraphs(p.enonce) + paragraphs(p.question);
    corps.append(...texte.children, reponse(p));
    d.append(s, corps);
    return d;
  }));
  $("passes-plus").hidden = liste.length <= combien;
  $("passes-plus").onclick = () => montrerPasses(liste, liste.length);
}

/* ---------------------------------------------------------------- start */
const pret = connecte() ? import("./app.js").then(async (m) => {
  app = m;
  const user = await app.currentUser();
  const profile = await app.getProfile(user);
  if (!profile) return;
  membre = { user, profile, isMod: ["moderator", "admin"].includes(profile.role) };
  const { data } = await app.sb.from("reponses_probleme").select("probleme_id, choix").eq("author_id", user.id)
    .order("envoye_le", { ascending: false }).limit(40);
  miennes = new Map((data || []).map((r) => [r.probleme_id, r.choix]));
}).catch(() => {}) : Promise.resolve();

let tous = null;
try {
  tous = await rpcPublic("problemes_du_jour");
} catch {
  $("titre").textContent = navigator.onLine ? "Le problème ne s’affiche pas" : "Vous êtes hors connexion";
  $("enonce").innerHTML = "<p>Vérifiez votre réseau, puis rechargez la page.</p>";
}
if (tous) {
  ouvert = tous.find((p) => p.ouvert) || null;
  const passes = tous.filter((p) => !p.ouvert), premier = ouvert || passes[0];
  if (ouvert) montrer(ouvert); // at once; the rest needs to know who is reading
  await pret;
  if (!ouvert && premier) montrer(premier);
  if (!premier) {
    $("titre").textContent = "Le premier problème arrive bientôt";
    $("enonce").innerHTML = "<p>Revenez demain matin.</p>";
  }
  const rangs = classement(app, membre);
  if (ouvert && !membre) montrerHier(passes[0]);
  montrerPasses(ouvert ? passes : passes.slice(1));
  if (ouvert?.choix) {
    const n = mienne(ouvert);
    if (membre && n && !miennes.has(ouvert.id)) await rangs.then(() => envoyer(n)).catch((err) => dire(app.errorText(err), true));
    else if (n) {
      repondu(n);
      if (membre) montrerResultat().catch(() => {});
    }
    if (n && !membre) proposerCompte();
  }
  import("./alertes.js").catch(() => {});
}
await pret;
if (membre?.isMod) (await import("./probleme-equipe.js")).equipe(app);
