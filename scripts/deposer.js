// « Je l’ai » sends a paper of any level, « Je le cherche » asks for one. The team checks how it is filed.
import { connecte } from "./memoire.js";
import { lire, classer, deviner, rangerDemande, decrireDemande, titreDe, detailsDe } from "./classer.js";
import { LEVELS, subjectLabel, classeLabel } from "./catalog.js";
import { isPdf, isPhoto, photosToPdf, MAX_PHOTOS } from "./photos.js";

const MAX = 10 * 1024 * 1024;
const C = globalThis.CATALOGUE;
const $ = (id) => document.getElementById(id);
const form = $("depot"), f = form.elements, etat = $("depot-etat"), q = new URLSearchParams(location.search);
const dire = (texte, bien = false) => { etat.textContent = texte; etat.classList.toggle("bien", bien); };
const cherche = () => $("choix-cherche").checked;

function choix() {
  const c = cherche();
  document.querySelectorAll("[data-choix]").forEach((e) => { e.hidden = (e.dataset.choix === "cherche") !== c; });
  $("deja-la").hidden = true;
  rayon();
  dire("");
}

/* The class or the contest: one list for the four levels. The words typed below it fill it in, until it is chosen by hand. */
const EXEMPLES = {
  "": ["Bac D, DS n° 3, présélection AS"],
  lycee: ["Bac D, devoir n° 2", "Bac A", "Bac C", "Bac D", "Bac blanc", "Devoir de niveau", "BEPC", "BEPC blanc"],
  prepa: ["DS n° 3, concours blanc", "DS n° 1", "DS n° 2", "DS n° 3", "Concours blanc"],
  universite: ["Partiel d’algèbre", "Partiel", "Examen de fin de semestre", "Session de rattrapage", "BTS blanc"],
  concours: ["Présélection AS, concours d’entrée", "Présélection AS", "Concours AS", "ISE maths", "ISE économie", "Concours d’entrée"],
};
let choisie = false; // by hand
let gardee = ""; // the class of the address, then the one of the paper just sent
let demande = null;
const depart = LEVELS[q.get("niveau")] ? q.get("niveau") : ""; // the shelf the visitor comes from
function rayon(valeur) {
  if (valeur !== undefined) f.rayon.value = valeur;
  if (f.rayon.selectedIndex < 0) f.rayon.value = "";
  const niveau = demande?.level || f.rayon.value.split("/")[0] || depart, [exemple, ...mots] = EXEMPLES[niveau];
  f.lequel.placeholder = exemple;
  $("connus").replaceChildren(...mots.map((m) => new Option(m)));
  $("zone-ecole").hidden = cherche() || !niveau || niveau === "concours"; // a contest is the same paper for everybody
}
f.rayon.addEventListener("change", () => { choisie = Boolean(f.rayon.value); rayon(); });
f.lequel.addEventListener("input", () => { if (!choisie) rayon(deviner(f.lequel.value) || gardee); });

/* What the address already says: a missing year, a class without papers, a search that found nothing, or an older link. */
function remplir() {
  const serie = C.serie(q.get("epreuve") || ""), classe = q.get("classe") || "", matiere = q.get("matiere") || "";
  if (serie) {
    f.lequel.value = serie.nom;
    f.matiere.value = serie.cle === "ise-eco" ? "Économie" : "Maths";
  }
  f.annee.value = q.get("annee") || "";
  if (q.get("quoi") || q.get("details")) f.lequel.value = (q.get("quoi") || q.get("details")).slice(0, 80);
  if (depart && depart !== "concours" && matiere) f.matiere.value = subjectLabel(depart, matiere);
  const dite = depart === "concours" ? matiere : classe;
  rayon((depart && dite && `${depart}/${dite}`) || deviner(f.lequel.value));
  gardee = f.rayon.value;
  if (depart) f.rayon.insertBefore(f.rayon.querySelector(`[data-niveau="${depart}"]`), f.rayon.querySelector("optgroup")); // its classes come first
  $(q.get("je") === "cherche" ? "choix-cherche" : "choix-ai").checked = true;
}
remplir();
choix();
document.querySelectorAll("[name=choix]").forEach((i) => i.addEventListener("change", choix));

const vers = $("vers-recherches"); // members only: the requests carry names
if (vers) vers.hidden = !connecte();
if (connecte()) await membre();
else visiteur();

function visiteur() {
  if (vers) vers.hidden = true;
  $("membre").hidden = true;
  $("visiteur").hidden = false;
  import("./entrer.js").then(({ entrer }) => entrer($("entrer")).commencer())
    .catch(() => dire("Connexion au serveur impossible. Vérifiez votre réseau."));
}

async function membre() {
  let app, user, profile, isMod;
  try {
    app = await import("./app.js");
    if (!(await app.currentUser())) return visiteur();
    ({ user, profile, isMod } = await app.requireProfile());
  } catch (err) {
    return dire(app ? app.errorText(err) : "Connexion au serveur impossible. Vérifiez votre réseau.");
  }
  const { sb, esc } = app;
  const { montrerDemandes, titreDemande, dejaLa, texteServeur } = await import("./demandes.js");
  const { charger } = montrerDemandes(app, { isMod });

  f.ecole.value ||= profile.school || "";

  /* Answering somebody's request: same shelf as the request, which is closed once the paper is online. */
  if (q.get("demande")) {
    const { data } = await sb.rpc("demande_ouverte", { demande: q.get("demande") });
    demande = data?.[0] || null;
    const note = $("demande-note");
    note.hidden = false;
    if (demande) {
      note.replaceChildren("Un élève cherche ce sujet : ", Object.assign(document.createElement("strong"), { textContent: titreDemande(demande) }), ". Il le verra dès sa mise en ligne.");
      const m = subjectLabel(demande.level, demande.subject);
      const { serie } = decrireDemande(demande), classe = classeLabel(demande.level, demande.classe);
      // « D » alone says little as the name of a paper: « Terminale D »
      f.lequel.value = (serie && demande.details.trim().length < 3 ? `${classe} ${serie}` : demande.details || classe).slice(0, 80);
      f.matiere.value = demande.level === "concours" ? f.matiere.value || "Maths" : m;
      f.annee.value = demande.year || "";
      $("choix").hidden = $("rayon").hidden = true;
      rayon();
    } else note.textContent = "Ce sujet a déjà été trouvé, ou la demande a été retirée. Vous pouvez quand même envoyer le vôtre.";
  }

  f.file.addEventListener("change", () => {
    const files = [...f.file.files];
    $("choisi").textContent = !files.length ? "Choisir les photos ou le PDF" : files.length > 1 ? `${files.length} photos choisies` : files[0].name;
    $("choisi-note").textContent = files.length > 1 ? "Une page par photo, dans cet ordre"
      : files.length && isPhoto(files[0]) ? "Il y a d’autres pages ? Choisissez toutes les photos ensemble" : "20 photos ou 10 Mo au maximum";
    dire("");
  });
  form.addEventListener("input", () => { $("deja-la").hidden = true; });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const x = { ...lire({ lequel: f.lequel.value, matiere: f.matiere.value, annee: f.annee.value }), rayon: f.rayon.value };
    if (!demande && !x.rayon) return dire("Choisissez la classe ou le concours.");
    if (x.lequel.length < 2) return dire("Écrivez le nom du sujet : « Bac D », « DS n° 3 »…");
    if (x.annee && (x.annee < 1990 || x.annee > new Date().getFullYear() + 1)) return dire("Vérifiez l’année.");
    const bouton = form.querySelector("[type=submit]");
    bouton.disabled = true;
    try {
      await (cherche() ? demander(x) : deposer(x));
    } catch (err) {
      // photosToPdf throws sentences written for the reader.
      dire(/^(La photo|Trop de photos|\d+ photos)/.test(err?.message || "") ? err.message : texteServeur(app, err));
    } finally {
      bouton.disabled = false;
      $("progres").hidden = true;
    }
  });

  async function deposer(x) {
    const files = [...f.file.files], pdfs = files.filter(isPdf);
    if (!files.length) return dire("Choisissez les photos ou le PDF.");
    if (pdfs.length && files.length > 1) return dire("Envoyez un seul PDF, ou bien des photos.");
    if (!pdfs.length && !files.every(isPhoto)) return dire("Seuls les photos et les PDF sont acceptés.");
    if (!pdfs.length && files.length > MAX_PHOTOS) return dire(`${MAX_PHOTOS} photos au maximum.`);
    if (pdfs.length && files[0].size > MAX) return dire("Le fichier dépasse 10 Mo.");
    if (!x.annee) return dire("Écrivez l’année du sujet.");
    if (!f.droit.checked) return dire("Cochez la case pour confirmer que vous pouvez partager ce sujet.");
    $("progres").hidden = false;
    // Photos become one PDF here, so the rest is the same as for a scanned PDF.
    const file = pdfs.length ? files[0] : await photosToPdf(files, MAX, (t) => dire(t, true));
    dire("Envoi du fichier…", true);
    const rangement = demande ? { ...rangerDemande(demande), demande_id: demande.id } : classer(x);
    // 1. The pending record, 2. the file under the same id, 3. the server checks it.
    const { data: doc, error } = await sb.from("documents").insert({
      title: titreDe(x), ...rangement, year: x.annee, school: $("zone-ecole").hidden ? "" : f.ecole.value.replace(/\s+/g, " ").trim(),
      author_id: user.id, author_name: profile.display_name, rights_confirmed: true,
    }).select("id").single();
    if (error) throw error;
    const { error: upErr } = await sb.storage.from("incoming")
      .upload(`${user.id}/${doc.id}.pdf`, file, { contentType: "application/pdf" });
    if (upErr) throw upErr;
    dire("Vérification du fichier…", true);
    const r = await app.call("check", { docId: doc.id });
    if (!r.ok) return dire(`Ce fichier ne peut pas être gardé. ${r.reason}`);
    return merci("Merci. Nous relisons votre sujet, puis il sera mis en ligne.", "Suivre mon dépôt", "Envoyer un autre sujet");
  }

  async function demander(x) {
    const d = { ...classer(x), year: x.annee, details: detailsDe(x) };
    const zone = $("deja-la");
    if (zone.hidden) {
      dire("Un instant…", true);
      const vus = await dejaLa(app, d, titreDe(x)).catch(() => []); // a failed check never blocks the request
      dire("");
      if (vus.length) {
        $("deja-la-liste").innerHTML = vus.slice(0, 6).map((v) => `<li><a href="lire.html?doc=${v.id}">${esc(v.title)}</a></li>`).join("");
        zone.hidden = false;
        zone.scrollIntoView({ block: "nearest" });
        return undefined; // sent again, the form asks for the paper anyway
      }
    }
    // The database joins requests with the same shelf and year. Two papers of one school must stay apart.
    const lignes = await charger();
    const memes = (r) => r.statut === "ouverte" && ["level", "classe", "subject", "kind"].every((k) => r[k] === d[k]) && (r.year || null) === d.year;
    if (lignes?.some((r) => memes(r) && titreDemande(r).toLowerCase() !== titreDemande(d).toLowerCase())) d.classe = x.lequel.slice(0, 40);
    const { data: id, error } = await sb.rpc("demander", d);
    if (error) throw error;
    const mienne = (await charger())?.find((r) => r.id === id)?.mienne;
    return merci(mienne === false ? "Ce sujet était déjà demandé. Nous avons ajouté votre voix." : "C’est noté. Quand le sujet arrivera, vous le trouverez dans votre compte.",
      "Voir mes demandes", "Demander un autre sujet");
  }

  function merci(texte, suivre, encore) {
    dire("");
    // The next paper is often of the same class: these three stay.
    const memes = ["rayon", "matiere", "ecole"].map((nom) => [f[nom], demande ? "" : f[nom].value]);
    form.reset();
    memes.forEach(([champ, valeur]) => { champ.value = valeur; });
    demande = null;
    choisie = false;
    gardee = f.rayon.value;
    rayon();
    $("rayon").hidden = false;
    $("choisi").textContent = "Choisir les photos ou le PDF";
    $("deja-la").hidden = true;
    form.hidden = true;
    $("choix").hidden = true;
    $("demande-note").hidden = true;
    $("merci-texte").textContent = texte;
    $("merci-lien").textContent = suivre;
    $("merci-encore").textContent = encore;
    $("merci").hidden = false;
    $("merci").focus();
  }
  $("merci-encore").addEventListener("click", () => {
    $("merci").hidden = true;
    form.hidden = false;
    $("choix").hidden = false;
    f.lequel.focus();
  });

  await charger();
  if (/^#(recherches|d-[\w-]+)$/.test(location.hash)) document.querySelector(location.hash)?.scrollIntoView({ block: location.hash === "#recherches" ? "start" : "center" });
}
