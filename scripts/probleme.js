// Problem of the day: the puzzle, sending a solution, and the previous days with their answers.
// Anyone can read it; the Supabase library is only loaded for members.
import { paragraphs, reste, limite } from "./enigme.js";
import { rpcPublic } from "./supabase-config.js";
import { connecte } from "./memoire.js";
import { whatsappLink } from "./share.js";

const MAX = 10 * 1024 * 1024;
const $ = (id) => document.getElementById(id);
const form = $("envoi"), etat = $("envoi-etat"), repondre = $("repondre");
const dire = (texte, bien = false) => { etat.textContent = texte; etat.classList.toggle("bien", bien); };
const el = (balise, texte, classe) => {
  const e = document.createElement(balise);
  if (texte) e.textContent = texte;
  if (classe) e.className = classe;
  return e;
};
const jour = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

let ouvert = null; // the problem open now

/** What became of a closed problem: its answer, then whose solution was kept. */
function reponse(p) {
  const bloc = document.createDocumentFragment();
  const rep = el("div");
  rep.innerHTML = paragraphs(p.solution || "La réponse arrive bientôt.");
  bloc.append(el("h3", "La réponse"), rep);
  if (p.gagnant_nom) {
    const g = el("p", "Meilleure solution : ");
    g.append(el("strong", p.gagnant_nom));
    bloc.append(g);
  } else if (p.participants) bloc.append(el("p", "L’équipe lit encore les solutions reçues."));
  return bloc;
}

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
  $("participer").hidden = false;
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

/* ---------------------------------------------------------------- the member's solution */
let app, membre; // { user, profile, isMod }
const pret = connecte() ? import("./app.js").then(async (m) => {
  app = m;
  const user = await app.currentUser();
  const profile = await app.getProfile(user);
  if (!profile) return null;
  membre = { user, profile, isMod: ["moderator", "admin"].includes(profile.role) };
  return membre;
}).catch(() => null) : Promise.resolve(null);

function dejaEnvoyee(mine) {
  if (!mine) return;
  dire(`Votre solution est bien arrivée. Vous pouvez la remplacer jusqu’à ${limite(ouvert.fin)}.`, true);
  repondre.textContent = "Remplacer ma solution";
  repondre.classList.add("second");
}

repondre.addEventListener("click", async () => {
  repondre.disabled = true;
  await pret;
  repondre.disabled = false;
  $("consigne").parentElement.hidden = true;
  if (membre) {
    form.hidden = false;
    form.elements.file.focus();
    return;
  }
  $("entrer").hidden = false;
  $("entrer").replaceChildren(el("p", "Il faut un compte pour envoyer une solution. Il est gratuit.", "lead"), el("div"));
  const { entrer } = await import("./entrer.js");
  entrer($("entrer").lastChild).commencer();
});

form.elements.file.addEventListener("change", () => {
  const files = [...form.elements.file.files];
  $("choisi").textContent = !files.length ? "Choisir mes photos ou un PDF" : files.length > 1 ? `${files.length} photos choisies` : files[0].name;
  dire("");
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const { isPdf, isPhoto, photosToPdf, MAX_PHOTOS } = await import("./photos.js");
  const files = [...form.elements.file.files], pdfs = files.filter(isPdf);
  if (!files.length) return dire("Choisissez vos photos ou votre PDF.");
  if (pdfs.length && files.length > 1) return dire("Envoyez un seul PDF, ou bien des photos.");
  if (!pdfs.length && !files.every(isPhoto)) return dire("Seuls les photos et les PDF sont acceptés.");
  if (!pdfs.length && files.length > MAX_PHOTOS) return dire(`${MAX_PHOTOS} photos au maximum.`);
  if (pdfs.length && files[0].size > MAX) return dire("Le fichier dépasse 10 Mo.");
  if (!form.elements.nom.checked) return dire("Cochez la case pour que votre nom puisse être affiché.");
  const bouton = form.querySelector("[type=submit]");
  bouton.disabled = true;
  $("progres").hidden = false;
  try {
    // Photos become one PDF here, so moderators open it like any other solution.
    const file = pdfs.length ? files[0] : await photosToPdf(files, MAX, (t) => dire(t, true));
    dire("Envoi du fichier…", true);
    const { sb } = app, { user, profile } = membre;
    const { error: upErr } = await sb.storage.from("solutions")
      .upload(`${user.id}/${ouvert.id}.pdf`, file, { contentType: "application/pdf", upsert: true });
    if (upErr) throw upErr;
    const row = { probleme_id: ouvert.id, author_id: user.id, author_name: profile.display_name, envoye_le: new Date().toISOString() };
    const { data: mine, error } = await sb.from("solutions")
      .upsert(row, { onConflict: "probleme_id,author_id" }).select("envoye_le").single();
    if (error) throw error;
    form.reset();
    form.hidden = true;
    $("choisi").textContent = "Choisir mes photos ou un PDF";
    $("consigne").parentElement.hidden = false;
    $("consigne").hidden = true;
    dejaEnvoyee(mine);
  } catch (err) {
    // photosToPdf throws sentences written for the reader.
    dire(/^(La photo|Trop de photos|\d+ photos)/.test(err?.message || "") ? err.message : app.errorText(err));
  } finally {
    bouton.disabled = false;
    $("progres").hidden = true;
  }
});

/* ---------------------------------------------------------------- start */
let tous = null;
try {
  tous = await rpcPublic("problemes_publics");
} catch {
  $("titre").textContent = navigator.onLine ? "Le problème ne s’affiche pas" : "Vous êtes hors connexion";
  $("enonce").innerHTML = "<p>Vérifiez votre réseau, puis rechargez la page.</p>";
}
if (tous) {
  ouvert = tous.find((p) => p.ouvert) || null;
  const passes = tous.filter((p) => !p.ouvert), premier = ouvert || passes[0];
  if (premier) montrer(premier);
  else {
    $("titre").textContent = "Le premier problème arrive bientôt";
    $("enonce").innerHTML = "<p>Revenez demain matin.</p>";
  }
  montrerPasses(ouvert ? passes : passes.slice(1));
  import("./alertes.js").catch(() => {});
}
if (await pret) {
  if (ouvert) {
    const { data } = await app.sb.from("solutions").select("envoye_le")
      .eq("probleme_id", ouvert.id).eq("author_id", membre.user.id).maybeSingle();
    dejaEnvoyee(data);
  }
  if (membre.isMod) (await import("./probleme-equipe.js")).equipe(app);
}
