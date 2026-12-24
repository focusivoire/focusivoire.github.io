// "Votre compte": what is done and kept, reminders, uploads and requests, profile.
import { connecte, lireSuivi, garderSuivi, suiviDe, lireOuvert, lireNiveau, garderNiveau, lireListe } from "./memoire.js";
import { publies, completer } from "./series.js";

const C = globalThis.CATALOGUE;
const $ = (id) => document.getElementById(id);
const dire = (id, texte, bien = false) => { $(id).textContent = texte; $(id).classList.toggle("bien", bien); };

import("./alertes.js").catch(() => {});
completer(lireListe(), true); // the papers this device already knows
if (connecte()) await membre();
else visiteur();

function visiteur() {
  import("./entrer.js").then(({ entrer }) => entrer($("entrer")).commencer())
    .catch(() => dire("etat", "Connexion au serveur impossible. Vérifiez votre réseau."));
}

/** How many papers are done, and which one comes next: the one left open, else at the member's level. */
function bilan(suivi, niveau) {
  const faits = suivi.faits.filter((id) => C.sujet(id)), n = faits.length, o = lireOuvert();
  const s = C.sujet(o) && !faits.includes(o) ? C.sujet(o)
    : C.sujet(o) ? C.suivant(o, faits, niveau) : C.sujets.find((x) => C.pour(x).includes(niveau) && !faits.includes(x.id));
  const fort = (t) => Object.assign(document.createElement("strong"), { textContent: t });
  $("intro").replaceChildren(...(n ? ["Vous avez fait ", fort(`${n}\u00a0sujet${n > 1 ? "s" : ""}`), ". "] : []),
    ...(s ? [s.id === o ? "Vous en êtes à : " : n ? "Le prochain : " : "Le premier sujet à lire : ", fort(C.nom(s)), "."]
      : n ? [] : ["Vous retrouverez ici les sujets que vous avez faits ou gardés."]));
  $("reprendre").href = s ? `lire.html?doc=${s.id}` : `index.html${niveau ? `#${niveau}` : ""}`;
  $("reprendre").textContent = s ? "Lire ce sujet" : "Voir les sujets";
  $("suite").hidden = false;
}

function gardes(suivi, titres = {}) {
  const l = suivi.gardes.filter((id) => C.sujet(id) || titres[id]);
  $("gardes-vide").hidden = l.length > 0;
  $("gardes-liste").hidden = !l.length;
  $("gardes-liste").replaceChildren(...l.map((id) => {
    const s = C.sujet(id), li = document.createElement("li"), a = document.createElement("a"), mot = document.createElement("small");
    a.href = `lire.html?doc=${id}`;
    mot.textContent = suivi.faits.includes(id) ? "Fait" : s?.pages ? C.pagesText(s.pages) : "";
    a.append(s ? C.nom(s) : titres[id], " ", mot);
    li.append(a);
    return li;
  }));
}

async function membre() {
  if (lireSuivi().faits.length || lireOuvert()) bilan(lireSuivi(), lireNiveau()); // the copy kept on this device, before the server answers
  gardes(lireSuivi());
  let app, user, profile;
  try {
    app = await import("./app.js");
    if (!navigator.onLine) return void location.replace("hors-ligne.html");
    user = await app.currentUser();
    if (!user) {
      $("suite").hidden = true;
      $("intro").textContent = "Votre connexion a expiré. Reconnectez-vous pour continuer.";
      return visiteur();
    }
    ({ profile } = await app.requireProfile());
  } catch (err) {
    return dire("etat", app ? app.errorText(err) : "Connexion au serveur impossible. Vérifiez votre réseau.");
  }
  const { sb, esc, formatDate, errorText } = app;
  document.querySelectorAll(".membre").forEach((e) => { e.hidden = false; });
  if (["moderator", "admin"].includes(profile.role)) {
    $("equipe").hidden = false;
    document.querySelectorAll("#equipe .admin").forEach((e) => { e.hidden = profile.role !== "admin"; });
  }

  /* profile */
  const { LEVELS } = await import("./catalog.js");
  const form = $("profil-form"), f = form.elements;
  f.niveau.replaceChildren(...Object.entries(LEVELS).map(([k, v]) => new Option(v.label, k)));
  f.nom.value = profile.display_name;
  $("profil-nom").textContent = profile.display_name;
  f.niveau.value = profile.level;
  f.ecole.value = profile.school || "";
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await sb.from("profiles")
      .update({ display_name: f.nom.value.trim(), level: f.niveau.value, school: f.ecole.value.trim() }).eq("id", user.id);
    dire("profil-etat", error ? errorText(error) : "C’est enregistré.", !error);
    if (error) return;
    $("profil-nom").textContent = f.nom.value.trim();
    garderNiveau(f.niveau.value); // the home page opens on this shelf
  });

  /* leaving */
  $("sortir").addEventListener("click", app.logout);
  $("supprimer").addEventListener("click", async () => {
    if (!confirm("Supprimer définitivement votre compte ? Vos dépôts en attente seront effacés.")) return;
    dire("supprimer-etat", "Suppression en cours…", true);
    try {
      await app.call("delete-account");
      await app.logout();
    } catch (err) { dire("supprimer-etat", errorText(err)); }
  });

  /* what is done and kept, then uploads and requests */
  const [docs, marques, depots, demandes] = await Promise.all([
    publies(),
    sb.from("suivi").select("document_id, favori, a_faire, travaille_le, updated_at, documents(id, title, status)").order("updated_at", { ascending: false }),
    sb.from("documents").select("id, title, status, reject_reason, reviewed_by, created_at").eq("author_id", user.id).order("created_at", { ascending: false }),
    sb.rpc("demandes_liste"),
  ]);
  if (docs?.length) completer(docs);
  const attente = (demandes.data || []).filter((r) => r.statut === "ouverte").length, nombre = $("demandes-nombre");
  if (nombre && !demandes.error) nombre.textContent = attente ? `${attente} en attente` : "Aucun en attente";
  let suivi = lireSuivi(), titres = {};
  if (!marques.error) {
    const vus = marques.data.filter((r) => r.documents?.status === "published");
    garderSuivi(suivi = suiviDe(vus));
    titres = Object.fromEntries(vus.map((r) => [r.document_id, r.documents.title]));
  }
  bilan(suivi, lireNiveau() || profile.level);
  gardes(suivi, titres);

  const { titreDemande } = await import("./demandes.js");
  const ETATS = { pending: "En attente de vérification", published: "En ligne", rejected: "Refusé", removed: "Retiré" };
  const lignes = [
    // What somebody of the team took down themself is not news to them.
    ...(depots.data || []).filter((x) => x.status !== "removed" || x.reviewed_by !== user.id).map((x) => ({
      quand: x.created_at,
      html: `<strong>${x.status === "published" ? `<a href="lire.html?doc=${x.id}">${esc(x.title)}</a>` : esc(x.title)}</strong>
        <p>Déposé le ${formatDate(x.created_at)}. ${ETATS[x.status] || x.status}${x.status === "rejected" && x.reject_reason ? ` : ${esc(x.reject_reason)}` : "."}</p>`,
    })),
    ...(demandes.data || []).filter((r) => r.mienne).map((r) => ({
      quand: r.created_at,
      html: `<strong>${esc(titreDemande(r))}</strong><p>Demandé le ${formatDate(r.created_at)}. ${r.statut === "trouvee"
        ? r.document_id ? `<a href="lire.html?doc=${r.document_id}">Trouvé, lire le sujet</a>` : "Trouvé, puis retiré du site."
        : `<a href="deposer.html?je=cherche#d-${r.id}">Toujours recherché</a>`}</p>`,
    })),
  ].sort((a, b) => b.quand.localeCompare(a.quand));
  $("depots-vide").hidden = lignes.length > 0;
  $("depots-liste").hidden = !lignes.length;
  // The latest five, then the others on request: whoever shares a lot still reaches the settings below.
  const liste = $("depots-liste"), html = lignes.map((l) => `<li>${l.html}</li>`), reste = html.length - 5;
  liste.innerHTML = (reste > 1 ? html.slice(0, 5) : html).join("");
  if (reste > 1) {
    const plus = Object.assign(document.createElement("button"), { type: "button", className: "lien", textContent: `Voir les ${reste} autres` });
    plus.addEventListener("click", () => {
      liste.innerHTML = html.join("");
      plus.remove();
      liste.querySelector("li:nth-child(n+6) a")?.focus();
    });
    liste.after(plus);
  }
  const erreur = marques.error || depots.error || demandes.error;
  if (erreur) dire("etat", errorText(erreur));
}
