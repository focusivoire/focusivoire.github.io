// Papers members are looking for: the list, "me too", and for moderators "already on the site".
import { KINDS, subjectLabel, classeLabel } from "./catalog.js";
import { fold, wordFilters } from "./search.js";
import { rangeeDe } from "./series.js";

/** « Bac D, maths 2005 »: the words of the student when there are some, else the shelf. */
export function titreDemande(r) {
  const mots = r.details || [subjectLabel(r.level, r.subject), classeLabel(r.level, r.classe)].join(", ");
  const type = ["corrige", "cours"].includes(r.kind) && !/corrig|\bcours\b/.test(fold(mots)) ? `${KINDS[r.kind]} : ` : "";
  return `${type}${mots}${r.year && !mots.includes(r.year) ? ` ${r.year}` : ""}`;
}

/** What the title does not say yet: « Mathématiques, Terminale ». */
export function precision(r) {
  if (!r.details) return "";
  const dit = fold(r.details);
  return [subjectLabel(r.level, r.subject), classeLabel(r.level, r.classe)]
    .filter((x) => x && !dit.includes(fold(x)) && !(r.level === "concours" && x === "Concours d’entrée")).join(", ");
}

/** The database functions raise short French sentences; anything else gets the usual wording. */
export const texteServeur = (app, error) =>
  (["22023", "P0002", "42501"].includes(error.code) && !/permission denied/i.test(error.message)
    ? error.message : app.errorText(error));

const COLONNES = "id,title,level,subject,classe,kind,year";
const memeType = (a, b) => a === b || (["devoir", "examen"].includes(a) && ["devoir", "examen"].includes(b));

/** Published papers that may already answer: same row of the board when it is a known one, else same shelf and year. */
export async function dejaLa(app, d, titre) {
  const { data, error } = await app.sb.from("documents").select(COLONNES).eq("status", "published")
    .eq("level", d.level).eq("subject", d.subject).order("year", { ascending: false }).limit(200);
  if (error) throw error;
  const { cle } = rangeeDe({ ...d, title: titre }), connue = Boolean(globalThis.CATALOGUE.serie(cle));
  return data.filter((x) => (!d.year || !x.year || x.year === d.year)
    && (connue ? rangeeDe(x).cle === cle : x.classe === d.classe && memeType(x.kind, d.kind)));
}

const motsDe = (t) => fold(t).split(/[^a-z0-9]+/).filter((w) => w.length > 1);

/** For moderators: papers that could answer the request, closest first; or the ones matching a search. */
async function proches(app, r, recherche) {
  let q = app.sb.from("documents").select(COLONNES).eq("status", "published");
  if (recherche) for (const filtre of wordFilters(recherche)) q = q.or(filtre);
  else q = q.eq("level", r.level).eq("subject", r.subject);
  const { data, error } = await q.order("year", { ascending: false, nullsFirst: false }).limit(200);
  if (error) throw error;
  const voulus = new Set(motsDe(r.details));
  const note = (x) => (r.year && x.year === r.year ? 8 : 0) + (x.kind === r.kind ? 4 : 0) + (x.classe === r.classe ? 4 : 0)
    + Math.min(3, motsDe(x.title).filter((w) => voulus.has(w)).length);
  return data.sort((a, b) => note(b) - note(a)).slice(0, 8);
}

/** Draws the open requests, then the ones found lately, in the page's #recherches. Returns { charger }. */
export function montrerDemandes(app, { isMod }) {
  const { sb, esc } = app;
  const $ = (id) => document.getElementById(id);
  const etat = $("recherches-etat"), liste = $("recherches-liste"), trouves = $("trouves-liste");
  const dire = (t, bien = false) => { etat.textContent = t; etat.classList.toggle("bien", bien); };
  const actions = (l) => `<p class="ligne">${l.filter(Boolean).join("")}</p>`;
  const bouton = (cle, id, texte, plus = "") => `<button type="button" class="lien" data-${cle}="${id}"${plus}>${texte}</button>`;

  function ligne(r) {
    const n = r.soutiens + 1, plus = precision(r); // the requester and everyone who said "me too"
    const qui = r.mienne ? "Demandé par vous" : `Demandé par ${esc(r.auteur)}`;
    return `<li id="d-${r.id}"><strong>${esc(titreDemande(r))}</strong>
      <p>${plus ? `${esc(plus)}. ` : ""}${qui}${n > 1 ? `, ${n}\u00a0élèves le cherchent` : ""}.</p>
      ${actions([
        `<a href="deposer.html?demande=${r.id}">Je l’ai</a>`,
        !r.mienne && bouton("soutien", r.id, r.moi_aussi ? "Je ne le cherche plus" : "Je le cherche aussi", ` data-oui="${!r.moi_aussi}"`),
        isMod && bouton("deja", r.id, "Déjà sur le site", ' aria-expanded="false"'),
        (r.mienne || isMod) && bouton("retirer", r.id, r.mienne ? "Retirer ma demande" : "Retirer"),
      ])}</li>`;
  }

  let lignes = [];
  async function charger() {
    const { data, error } = await sb.rpc("demandes_liste");
    if (error) return void dire(app.errorText(error));
    lignes = data;
    const ouvertes = data.filter((r) => r.statut === "ouverte"), finies = data.filter((r) => r.statut === "trouvee");
    $("recherches").hidden = !ouvertes.length;
    const vers = $("vers-recherches");
    if (vers) {
      vers.hidden = !ouvertes.length;
      vers.firstElementChild.textContent = ouvertes.length > 1 ? `Voir les ${ouvertes.length} sujets demandés` : "Voir le sujet demandé";
    }
    liste.innerHTML = ouvertes.map(ligne).join("");
    $("trouves").hidden = !finies.length;
    trouves.innerHTML = finies.map((r) => `<li id="d-${r.id}"><strong>${esc(titreDemande(r))}</strong>${r.document_id
      ? actions([`<a href="lire.html?doc=${r.document_id}">Lire le sujet</a>`, isMod && bouton("rouvrir", r.id, "Remettre en recherche")])
      : "<p>Le sujet a été retiré du site.</p>"}</li>`).join("");
    return data;
  }

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-soutien], [data-retirer], [data-rouvrir], [data-deja]");
    if (!b) return;
    const { soutien, retirer, rouvrir, deja } = b.dataset;
    if (deja) return choisir(lignes.find((r) => r.id === deja), b);
    b.disabled = true;
    const { error } = soutien ? await sb.rpc("soutenir_demande", { demande: soutien, oui: b.dataset.oui === "true" })
      : retirer ? await sb.rpc("retirer_demande", { demande: retirer })
      : await sb.rpc("demande_deja_la", { demande: rouvrir, sujet: null });
    if (error) {
      b.disabled = false;
      return dire(texteServeur(app, error));
    }
    dire("");
    return charger();
  });

  /* Moderators: which paper of the site answers this request? */
  function choisir(r, b) {
    const li = b.closest("li"), ancien = li.querySelector(".formulaire");
    b.setAttribute("aria-expanded", String(!ancien));
    if (ancien) return ancien.remove();
    li.insertAdjacentHTML("beforeend", `<div class="formulaire"><div><label class="nom" for="c-${r.id}">Quel sujet du site répond à cette demande ?</label>
      <input class="champ" id="c-${r.id}" type="search" placeholder="Chercher un autre sujet" autocomplete="off" maxlength="80"></div>
      <p class="petit doux" role="status"></p><ul class="liste"></ul></div>`);
    const zone = li.querySelector(".formulaire"), champ = zone.querySelector("input"), note = zone.querySelector("p"), ul = zone.querySelector("ul");
    let tour = 0, minuterie;
    const montrer = async () => {
      const moi = ++tour, mots = champ.value.trim();
      note.textContent = "Recherche…";
      try {
        const vus = await proches(app, r, mots);
        if (moi !== tour) return; // a newer search is running
        note.textContent = vus.length ? "" : mots ? "Aucun sujet trouvé. Essayez un autre mot." : "Aucun sujet dans cette matière. Cherchez avec un mot du titre.";
        ul.innerHTML = vus.map((x) => `<li><strong>${esc(x.title)}</strong>${actions([
          bouton("choix", x.id, "C’est celui-ci"), `<a href="lire.html?doc=${x.id}" target="_blank" rel="noopener">Vérifier</a>`])}</li>`).join("");
      } catch (err) {
        if (moi === tour) note.textContent = app.errorText(err);
      }
    };
    champ.addEventListener("input", () => { clearTimeout(minuterie); minuterie = setTimeout(montrer, 300); });
    ul.addEventListener("click", async (e) => {
      const c = e.target.closest("[data-choix]");
      if (!c) return;
      c.disabled = true;
      const { error } = await sb.rpc("demande_deja_la", { demande: r.id, sujet: c.dataset.choix });
      if (error) {
        c.disabled = false;
        note.textContent = texteServeur(app, error);
        return;
      }
      await charger();
      $(`d-${r.id}`)?.scrollIntoView({ block: "center" }); // it moved to the papers found
      dire("C’est fait. Les élèves voient maintenant « Lire le sujet ».", true);
    });
    return montrer();
  }

  return { charger };
}
