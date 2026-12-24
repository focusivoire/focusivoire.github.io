// Reading a paper. Everybody sees the title and the first page (drawn by lire.html itself);
// members get the whole paper, watermarked with their name by the server.
import { getCopy, saveCopy, deleteCopy, clearCopies } from "./offline.js";
import { dessiner, chargerLecteur } from "./pages.js";
import { connecte, lireSuivi, garderSuivi, suiviDe, garderOuvert, noterNouveau, lireNiveau, garderNiveau, lireListe } from "./memoire.js";
import { entreeDe, publies, completer } from "./series.js";
import { whatsappLink } from "./share.js";

const C = globalThis.CATALOGUE;
const $ = (id) => document.getElementById(id);
const docId = new URLSearchParams(location.search).get("doc") || "";
const dire = (texte, bien = false) => { $("etat").textContent = texte; $("etat").classList.toggle("bien", bien); };

function entete(titre, ligne) {
  document.title = `${titre} – FocusIvoire`;
  $("titre").textContent = titre;
  $("chapitres").textContent = ligne || "";
}

function introuvable() {
  entete("Sujet introuvable", "Ce sujet n’existe pas ou a été retiré.");
  $("pages").replaceChildren();
  $("entrer").hidden = true;
  dire("");
}

/** The title and the first sheet. The way back leads to the shelf this paper came from. */
function presenter(s) {
  const niveaux = C.pour(s);
  if (!niveaux.includes(lireNiveau())) garderNiveau(niveaux[0]);
  $("retour").href = `index.html#${niveaux.includes(lireNiveau()) ? lireNiveau() : niveaux[0]}`;
  entete(C.nom(s), C.detail(s));
  if (!$("pages").querySelector(".feuille")) $("pages").replaceChildren(C.feuille(s, "750px"));
}

const connu = Boolean(C.sujet(docId)); // written in scripts/sujets.js: lire.html has already drawn it
if (!connu) completer(lireListe(), true); // the list kept by the home page of this device
if (C.sujet(docId)) presenter(C.sujet(docId));

if (!/^[0-9a-f-]{36}$/i.test(docId)) introuvable();
else if (connecte()) await membre();
else await visiteur();

/* ---------------------------------------------------------------- without an account: the first page, then the way in */
async function visiteur() {
  $("entrer").hidden = false;
  $("titre-entrer").textContent = C.sujet(docId)?.image ? "La suite est gratuite, avec un compte." : "Ce sujet est gratuit, avec un compte.";
  if (!C.sujet(docId)) entete("Un sujet à lire", "");
  import("./entrer.js").then(({ entrer }) => entrer($("entrer-bloc")).commencer())
    .catch(() => dire("Connexion au serveur impossible. Vérifiez votre réseau."));
  if (connu) return;
  // Published after scripts/sujets.js was written: ask the server what it is, and if it is still there.
  const docs = await publies();
  if (!docs) return;
  completer(docs);
  if (C.sujet(docId)) presenter(C.sujet(docId));
  else introuvable();
}

/* ---------------------------------------------------------------- members */
async function membre() {
  let copie = await getCopy(docId);
  if (copie && !navigator.onLine) return horsLigne(copie);
  chargerLecteur().catch(() => {}); // starts now, so it is ready when the paper arrives
  dire("Ouverture du sujet…", true);
  let app;
  try {
    app = await import("./app.js");
    const user = await app.currentUser();
    if (!user) {
      if (copie && !navigator.onLine) return horsLigne(copie);
      dire("");
      return visiteur();
    }
    if (copie && copie.info.userId !== user.id) { // another member's copies are not shown
      await clearCopies();
      copie = null;
    }
    const { isMod } = await app.requireProfile();
    const { data: x, error } = await app.sb.from("documents").select("*").eq("id", docId).eq("status", "published").maybeSingle();
    if (error) throw error;
    if (!x) {
      if (copie) await deleteCopy(docId); // withdrawn: the saved copy goes too
      return introuvable();
    }

    if (!connu) C.sujets = [...C.sujets.filter((y) => y.id !== docId), entreeDe(x)]; // the title may have been corrected
    const s = C.sujet(docId), nom = C.nom(s);
    presenter(s);
    $("partage-par").textContent = `Partagé par ${x.author_name}. Votre copie porte votre nom.`;
    garderOuvert(docId);

    const blob = await app.call("open", { docId });
    try {
      await dessiner(blob, $("pages"), nom);
    } catch (err) {
      console.error(err);
      return dire("Le sujet n’a pas pu s’afficher. Rechargez la page, ou essayez avec un autre navigateur (Chrome, Safari).");
    }
    dire("");
    $("astuce").hidden = false;
    apres(app, s, x);
    import("./discussions.js").then(({ showDiscussions }) => showDiscussions(app, docId, { id: user.id, isMod })).catch(console.error);
    saveCopy(docId, user.id, { title: nom, line: $("chapitres").textContent }, blob);
  } catch (err) {
    if (copie) return horsLigne(copie);
    dire(app ? app.errorText(err) : "Connexion au serveur impossible. Vérifiez votre réseau.");
  }
}

/** No network: the copy kept on this device the last time the paper was opened. */
async function horsLigne({ info, blob }) {
  entete(info.title, info.line);
  $("retour").href = "hors-ligne.html";
  $("retour").lastChild.textContent = "Mes sujets hors connexion";
  const jour = new Date(info.savedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  try {
    await dessiner(blob, $("pages"), info.title);
    $("astuce").hidden = false;
    dire(`Vous êtes hors connexion. Voici la copie gardée ici, ouverte le ${jour}.`, true);
  } catch {
    dire("Impossible d’afficher la copie gardée sur cet appareil.");
  }
}

/** Below the paper (beside it on a computer): done, next, other years, keep, share. */
async function apres(app, s, x) {
  let suivi = lireSuivi();
  const fait = () => suivi.faits.includes(docId);
  const garde = () => suivi.gardes.includes(docId);
  const serie = C.serie(s.serie);
  const mot = (y) => (y.quoi && y.lieu === s.lieu ? y.quoi : y.texte); // the school is said only when it is another one

  /** The same row as on the home page: a cell per year, or a line per paper for class tests. */
  function dessinerAutres() {
    const la = C.sujets.filter((y) => y.serie === s.serie).sort(C.tri), nomSerie = serie?.nom || s.nomSerie;
    const lignes = s.liste || new Set(la.map((y) => y.an)).size < la.length;
    const absents = (serie?.manque || []).filter((an) => !la.some((y) => y.an === an)); // found since then: not missing any more
    const debut = Math.max(0, Math.min(la.indexOf(s) - 2, la.length - 6)); // six lines around this one
    const rang = [...(lignes ? la.slice(debut, debut + 6) : la).map((y) => [y.an, y]), ...absents.map((an) => [an])];
    if (!lignes) rang.sort((a, b) => b[0] - a[0]);
    $("suite").classList.toggle("lignes", lignes);
    $("suite").replaceChildren(...rang.map(([an, y]) => {
      const li = document.createElement("li"), a = document.createElement("a"), b = document.createElement("b"), i = document.createElement("i");
      const ici = y?.id === docId, vu = y && suivi.faits.includes(y.id);
      li.className = !y ? "manque" : [ici && "ici", vu && "fait"].filter(Boolean).join(" ");
      a.href = y ? `lire.html?doc=${y.id}` : `deposer.html?epreuve=${s.serie}&annee=${an}`;
      if (ici) a.setAttribute("aria-current", "page");
      i.className = "cache";
      i.textContent = `${nomSerie}${y ? "" : ", il manque"} `;
      b.textContent = an;
      a.append(i, b);
      if (lignes) a.append(" ", Object.assign(document.createElement("span"), { textContent: (y && mot(y)) || nomSerie }));
      if (vu) a.insertAdjacentHTML("beforeend", '<i class="cache">, fait</i>');
      li.append(a);
      return li;
    }));
    if (!lignes) C.caler($("suite"));
    $("titre-autres").textContent = lignes ? nomSerie : "Les autres années";
    $("toutes").hidden = !lignes || la.length <= 6;
    $("toutes").firstElementChild.href = `index.html#${s.serie}`;
    $("autres").hidden = rang.length < 2;
  }

  function dessinerEtat(vientDe = false) {
    const f = fait(), b = $("fini");
    const reste = C.sujets.filter((y) => y.serie === s.serie && !suivi.faits.includes(y.id)).length;
    b.classList.toggle("fait", f);
    b.setAttribute("aria-pressed", String(f));
    b.querySelector("span").textContent = f ? "Fait" : "J’ai fini ce sujet";
    $("fini-note").textContent = !f ? "Il passera en vert dans la liste des sujets."
      : reste ? `${vientDe ? "C’est noté. " : ""}Encore ${reste}\u00a0sujet${reste > 1 ? "s" : ""} dans cette série.` : "Vous avez fait toute la série.";
    const n = f && C.suivant(docId, suivi.faits, lireNiveau());
    $("suivant").hidden = !n;
    if (n) {
      $("suivant").href = `lire.html?doc=${n.id}`;
      $("suivant").textContent = `Sujet suivant : ${n.serie !== s.serie ? C.nom(n) : s.liste ? mot(n) : n.an}`;
    }
    $("garder").setAttribute("aria-pressed", String(garde()));
    $("garder").querySelector("small").textContent = garde() ? "Gardé" : "Dans votre compte";
    dessinerAutres();
  }

  dessinerEtat();
  const quoi = C.nom(s).includes(C.ecole(s)) ? C.nom(s) : `${C.nom(s)}, ${C.ecole(s)}`; // « DS n° 3, maths 2026, Prépa 1re année »
  $("partager").href = whatsappLink(`${quoi} : le sujet est gratuit sur FocusIvoire`, `lire.html?doc=${docId}`);
  $("apres").hidden = false;
  if ($("carte-cv")) $("carte-cv").hidden = C.ecole(C.sujet(docId)) !== "ENSEA";

  const { data } = await app.sb.from("suivi").select("document_id, favori, a_faire, travaille_le");
  let ligne = data?.find((r) => r.document_id === docId) || {};
  if (data) {
    suivi = suiviDe(data);
    garderSuivi(suivi);
    dessinerEtat();
  }

  /** Turns one mark on or off on the server, then everywhere on the page. */
  async function marquer(bouton, quoi, oui) {
    bouton.disabled = true;
    const { data: r, error } = await app.sb.rpc("suivre", { doc: docId, quoi, oui }).then((v) => v, (err) => ({ error: err }));
    bouton.disabled = false;
    if (error) {
      $("fini-note").textContent = app.errorText(error);
      return false;
    }
    ligne = r || {};
    const autres = (l) => l.filter((id) => id !== docId);
    suivi = {
      faits: [...autres(suivi.faits), ...(ligne.travaille_le ? [docId] : [])],
      gardes: [...autres(suivi.gardes), ...(ligne.favori || ligne.a_faire ? [docId] : [])],
    };
    garderSuivi(suivi);
    return true;
  }
  $("fini").addEventListener("click", async () => {
    const oui = !fait();
    if (!(await marquer($("fini"), "travaille", oui))) return;
    noterNouveau(oui ? docId : "");
    dessinerEtat(true);
  });
  $("garder").addEventListener("click", async () => {
    // "Kept" also covers the older "to do later" list: letting go of a paper takes it off both.
    if (!garde()) await marquer($("garder"), "favori", true);
    else for (const quoi of ["favori", "a_faire"]) if (ligne[quoi]) await marquer($("garder"), quoi, false);
    dessinerEtat();
  });

  const docs = await publies();
  if (docs?.length) {
    completer(docs);
    dessinerEtat();
  }
}

// Discourage casual saving. This is not protection; the watermark is.
$("pages").addEventListener("contextmenu", (e) => e.preventDefault());
