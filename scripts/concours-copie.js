// The mock exam: sending a copy, then reading its mark. No account: the number of the copy and its secret id stay on the device.
import { API_URL, API_KEY, rpcPublic } from "./supabase-config.js";

const $ = (id) => document.getElementById(id);
const MAX = 4 * 1048576, PAGES = 15;
const REFUS = {
  ferme: "L’épreuve n’est pas encore ouverte.",
  fini: "L’envoi des copies est terminé.",
  nom: "Écrivez votre nom : 2 lettres au moins, 40 au plus.",
  plein: "Nous recevons beaucoup de copies en ce moment. Réessayez dans quelques minutes.",
  assez: "Vous avez déjà envoyé votre copie 3 fois. Nous corrigeons la dernière.",
};
const el = (balise, texte = "", classe = "") => Object.assign(document.createElement(balise), { textContent: texte, className: classe });
const nombre = (n) => Number(n).toLocaleString("fr-FR");
/** "Les résultats seront annoncés le 1er janvier 2027." The team publishes them by hand: late, no date is promised. */
export function annonce(c, maintenant) {
  const jour = c.resultats_prevus && Date.parse(c.resultats_prevus);
  if (!jour || maintenant >= jour + 864e5) return "Les résultats seront annoncés bientôt.";
  const date = new Date(jour).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return `Les résultats seront annoncés le ${date.replace(/^1 /, "1er ")}.`;
}
const rang = (n) => `${n}${n === 1 ? "er" : "e"}`;

/** c: the exam, from the database. Returns what the page needs to know about the copy of this device. */
export function copies(c, { maintenant, avant, change }) {
  const cle = `concours-blanc-copie-${c.id}`, form = $("copie-form");
  let copie = {}, pages = []; // copie: { id, numero, nom, envois }, kept on the device
  try { copie = JSON.parse(localStorage.getItem(cle)) || {}; } catch { /* private browsing */ }
  const garder = (v) => { copie = { ...copie, ...v }; try { localStorage.setItem(cle, JSON.stringify(copie)); } catch { /* kept with the page */ } };
  const dire = (t, bien = false) => { $("copie-etat").textContent = t; $("copie-etat").classList.toggle("bien", bien); };
  const ouvert = () => Boolean(c.envoi_fin) && maintenant() <= Date.parse(c.envoi_fin);
  const attendue = () => ouvert() && !copie.numero;

  function montrer() {
    $("copie").hidden = !copie.numero && !ouvert();
    form.hidden = !attendue();
    $("copie-encore").hidden = !(copie.numero && ouvert() && copie.envois < 3);
    $("copie-texte").textContent = copie.numero
      ? `${copie.nom}, votre copie est bien arrivée. Elle porte le numéro ${copie.numero} : notez-le. ${c.resultats_le ? "" : annonce(c, maintenant())}`.trim()
      : ouvert() ? `Prenez chaque page en photo, bien à plat et en pleine lumière. Envoyez votre copie ${avant()}.` : "";
    $("copie").firstElementChild.textContent = copie.numero ? "Votre copie" : "Envoyer votre copie";
  }

  function lister() {
    $("copie-pages").hidden = !pages.length;
    $("copie-ajout").textContent = pages.length ? "Ajouter une autre page" : "Ajouter mes photos";
    $("copie-pages").replaceChildren(...pages.map((f, i) => {
      const li = el("li"), retirer = el("button", "Retirer", "lien");
      retirer.type = "button";
      retirer.setAttribute("aria-label", `Retirer la page ${i + 1}`);
      retirer.addEventListener("click", () => { pages.splice(i, 1); lister(); });
      li.append(el("span", f.type === "application/pdf" ? "PDF" : `Page ${i + 1}`), el("small", f.name), retirer);
      return li;
    }));
  }

  // A phone gives one photo at a time from its camera: each choice is added to the others.
  $("copie-fichiers").addEventListener("change", (e) => {
    pages.push(...e.target.files);
    e.target.value = "";
    dire("");
    lister();
  });

  $("copie-remplacer").addEventListener("click", () => {
    form.hidden = false;
    $("copie-encore").hidden = true;
    form.elements.nom.value = copie.nom;
    $("copie-texte").textContent = "Ajoutez toutes vos pages : ce nouvel envoi remplace le premier.";
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { isPdf, isPhoto, photosToPdf } = await import("./photos.js");
    const pdfs = pages.filter(isPdf);
    if (!pages.length) return dire("Ajoutez les photos de votre copie.");
    if (pdfs.length && pages.length > 1) return dire("Envoyez un seul PDF, ou bien des photos.");
    if (!pdfs.length && !pages.every(isPhoto)) return dire("Seuls les photos et les PDF sont acceptés.");
    if (pages.length > PAGES) return dire(`${PAGES} pages au maximum.`);
    if (pdfs.length && pdfs[0].size > MAX) return dire("Ce PDF dépasse 4 Mo. Envoyez plutôt des photos.");
    const bouton = form.querySelector("[type=submit]");
    bouton.disabled = true;
    try {
      const fichier = pdfs[0] || await photosToPdf(pages, MAX, (t) => dire(t, true), [[1700, 0.72], [1400, 0.62], [1100, 0.55]]);
      dire("Envoi de votre copie… Restez sur cette page.", true);
      const place = await rpcPublic("deposer_copie", { p_nom: form.elements.nom.value, p_copie: copie.id || null });
      if (place.raison) { dire(REFUS[place.raison]); return; }
      garder({ id: place.copie });
      const res = await fetch(`${API_URL}/storage/v1/object/copies/${place.fichier}`, {
        method: "POST",
        headers: { apikey: API_KEY, Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/pdf" },
        body: fichier,
      });
      if (!res.ok) throw new Error(`copie: ${res.status}`);
      const recue = await rpcPublic("copie_recue", { p_copie: place.copie });
      if (!recue) throw new Error("copie: absente");
      garder(recue);
      pages = [];
      lister();
      dire("");
      montrer();
      change();
      $("copie").scrollIntoView({ block: "center" });
    } catch (err) {
      // photosToPdf throws sentences written for the reader.
      dire(/^(La photo|Trop de photos)/.test(err?.message || "") ? err.message : "L’envoi n’a pas abouti. Vos pages sont toujours là : vérifiez votre réseau, puis touchez encore « Envoyer ma copie ».");
    } finally { bouton.disabled = false; }
  });

  /** The results, when they are published. */
  async function resultats() {
    if (!c.resultats_le) return;
    try {
      const r = await rpcPublic("resultats_concours", { p_copie: copie.id || null });
      if (!r.publie) return;
      $("bilan").textContent = r.liste.length
        ? `${r.corriges} copies corrigées, ${r.liste.length} admis au concours blanc, avec 10 sur 20 ou plus.`.replace(/^1 copies corrigées/, "1 copie corrigée")
        : `${r.corriges} copies corrigées.`;
      if (r.moi) {
        $("ma-note").hidden = false;
        $("ma-note").replaceChildren(...(r.moi.note === null ? [`Votre copie, numéro ${r.moi.numero}, n’est pas encore notée.`]
          : ["Votre note : ", el("strong", `${nombre(r.moi.note)} / 20`), `, ${rang(r.moi.rang)} sur ${r.corriges}.${r.moi.mot ? ` ${r.moi.mot}` : ""}`]));
      }
      $("classement").replaceChildren(...r.liste.map((x) => {
        const li = el("li");
        li.append(el("span", String(x.rang), "chiffres"), el("strong", x.nom), el("span", nombre(x.note)));
        return li;
      }));
      $("resultats").hidden = false;
    } catch { /* the rest of the page works without them */ }
  }

  return { attendue, montrer, resultats };
}
