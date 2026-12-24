import { sb, requireProfile, esc, errorText, formatDate } from "./app.js";
import { LEVELS, KINDS, levelLabel, subjectLabel, classeLabel, subjectIcon } from "./catalog.js";
import { plural } from "./rangs.js";
import { wordFilters } from "./search.js";

const form = document.getElementById("ask-form");
const f = form.elements;
const askStatus = document.getElementById("ask-status");
const status = document.getElementById("status");
const openList = document.getElementById("open-list");
const foundList = document.getElementById("found-list");
const foundSection = document.getElementById("found-section");

const { profile, isMod } = await requireProfile();

// The database functions raise short French sentences; anything else gets the usual wording.
const serverText = (error) =>
  ["22023", "P0002", "42501"].includes(error.code) && !/permission denied/i.test(error.message)
    ? error.message : errorText(error);

// ---------------------------------------------------------------- form

const options = (entries) =>
  `<option value="">Choisir…</option>` + entries.map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
function fillDependent() {
  const lvl = LEVELS[f.level.value];
  f.classe.innerHTML = options(lvl ? Object.entries(lvl.classes) : []);
  f.subject.innerHTML = options(lvl ? Object.entries(lvl.subjects) : []);
}
f.level.innerHTML = options(Object.entries(LEVELS).map(([k, v]) => [k, v.label]));
f.kind.innerHTML = options(Object.entries(KINDS));
f.kind.value = "examen";

// From the library's "nothing found": the same filters come prefilled.
const params = new URLSearchParams(location.search);
f.level.value = params.get("niveau") || profile.level || "";
fillDependent();
f.classe.value = params.get("classe") || "";
f.subject.value = params.get("matiere") || "";
if (KINDS[params.get("type")]) f.kind.value = params.get("type");
f.details.value = (params.get("details") || "").slice(0, 200);
f.level.addEventListener("change", fillDependent);

// Before sending: subjects already on the site that look like the request.
const askFound = document.getElementById("ask-found");
const hideFound = () => { askFound.hidden = true; askFound.innerHTML = ""; };
form.addEventListener("input", hideFound);

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  hideFound();
  askStatus.textContent = "On regarde si le sujet est déjà sur le site…";
  const asked = { level: f.level.value, classe: f.classe.value, subject: f.subject.value, kind: f.kind.value,
    year: f.year.value ? Number(f.year.value) : null, details: f.details.value };
  const found = await alreadyThere(asked).catch(() => []); // a failed check never blocks the request
  if (!found.length) return send();
  button.disabled = false;
  askStatus.textContent = "";
  const all = new URLSearchParams({ niveau: asked.level, matiere: asked.subject, classe: asked.classe });
  askFound.innerHTML = `<h3>Votre sujet est peut-être déjà là</h3>
    <ul>${found.slice(0, 5).map((x) => `<li><a href="lire.html?doc=${x.id}"><strong>${esc(x.title)}</strong><span>Lire</span></a></li>`).join("")}</ul>
    ${found.length > 5 ? `<p><a href="bibliotheque.html?${esc(all.toString())}">Voir tous les sujets de cette matière</a></p>` : ""}
    <button type="button" class="cta ghost">Non, envoyer ma demande</button>`;
  askFound.hidden = false;
  askFound.querySelector("button").addEventListener("click", () => { hideFound(); send(); });
  askFound.scrollIntoView({ block: "nearest" });
});

async function send() {
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  askStatus.textContent = "Envoi…";
  const { data: id, error } = await sb.rpc("demander", {
    level: f.level.value,
    classe: f.classe.value,
    subject: f.subject.value,
    kind: f.kind.value,
    year: f.year.value ? Number(f.year.value) : null,
    details: f.details.value.trim(),
  });
  button.disabled = false;
  if (error) {
    askStatus.textContent = serverText(error);
    return;
  }
  f.year.value = "";
  f.details.value = "";
  const rows = await load();
  const mine = rows?.find((r) => r.id === id);
  askStatus.textContent = mine && !mine.mienne
    ? "Ce sujet était déjà demandé : on a ajouté votre voix. Vous serez plus nombreux à l'attendre !"
    : "Demande envoyée. Les autres membres sont invités à déposer ce sujet.";
  document.getElementById(`d-${id}`)?.classList.add("flash");
}

// ---------------------------------------------------------------- list

function title(r) {
  return [KINDS[r.kind], subjectLabel(r.level, r.subject), classeLabel(r.level, r.classe), r.year]
    .filter(Boolean).map(esc).join(" · ");
}

function item(r) {
  const who = r.mienne ? "vous" : esc(r.auteur);
  const meta = `<span class="small">${esc(levelLabel(r.level))} · demandé par ${who} le ${formatDate(r.created_at)}</span>`;
  const details = r.details ? `<span class="details">« ${esc(r.details)} »</span>` : "";
  if (r.statut === "trouvee") {
    return `<li id="d-${r.id}" class="demande found">
      <strong>${subjectIcon(r.subject)} ${title(r)}</strong>${details}${meta}
      <div class="actions">${r.document_id
        ? `<a class="cta" href="lire.html?doc=${r.document_id}">Lire le sujet</a>`
        : `<span class="small">Le document n'est plus disponible.</span>`}${isMod
        ? `<button type="button" class="cta ghost" data-rouvrir="${r.id}">Remettre en attente</button>` : ""}</div></li>`;
  }
  const waiting = r.soutiens + 1; // the requester and everyone who said "moi aussi"
  const actions = [
    `<a class="cta sun" href="deposer.html?demande=${r.id}">Je l'ai, je le dépose</a>`,
    r.mienne ? "" : `<button type="button" class="cta ghost" data-soutien="${r.id}" data-oui="${!r.moi_aussi}"
      aria-pressed="${r.moi_aussi}">${r.moi_aussi ? "✓ Je le cherche aussi" : "Moi aussi"}</button>`,
    isMod ? `<button type="button" class="cta ghost" data-deja="${r.id}" aria-expanded="false">Déjà sur le site</button>` : "",
    r.mienne || isMod ? `<button type="button" class="cta danger" data-retirer="${r.id}">${r.mienne ? "Je l'ai trouvé / retirer" : "Retirer"}</button>` : "",
  ].join("");
  return `<li id="d-${r.id}" class="demande">
    <strong>${subjectIcon(r.subject)} ${title(r)}</strong>${details}${meta}
    <span class="wanted">👥 ${esc(plural(waiting, "élève"))} ${waiting > 1 ? "le cherchent" : "le cherche"}</span>
    <div class="actions">${actions}</div></li>`;
}

let rows = []; // the requests on screen

async function load() {
  const { data, error } = await sb.rpc("demandes_liste");
  if (error) {
    status.textContent = errorText(error);
    return null;
  }
  rows = data;
  const open = data.filter((r) => r.statut === "ouverte");
  const found = data.filter((r) => r.statut === "trouvee");
  status.textContent = open.length ? "" : "Aucune demande en cours. Un sujet vous manque ? Demandez-le ci-dessus.";
  openList.innerHTML = open.map(item).join("");
  foundList.innerHTML = found.map(item).join("");
  foundSection.hidden = !found.length;
  return data;
}

openList.addEventListener("click", async (e) => {
  const soutien = e.target.closest("[data-soutien]");
  const retirer = e.target.closest("[data-retirer]");
  if (!soutien && !retirer) return;
  const button = soutien || retirer;
  button.disabled = true;
  const { error } = soutien
    ? await sb.rpc("soutenir_demande", { demande: soutien.dataset.soutien, oui: soutien.dataset.oui === "true" })
    : await sb.rpc("retirer_demande", { demande: retirer.dataset.retirer });
  if (error) {
    button.disabled = false;
    status.textContent = serverText(error);
    return;
  }
  await load();
});

// ---------------------------------------------------------------- subjects that could answer a request

const wordsOf = (text) => text.toLowerCase().split(/[^\p{L}\d]+/u).filter((w) => w.length > 1);

/** Published subjects that could answer the request, the closest first; or the ones matching a search. */
async function candidates(r, query) {
  let q = sb.from("documents").select("id,title,level,subject,classe,kind,year").eq("status", "published");
  if (query) for (const filter of wordFilters(query)) q = q.or(filter);
  else q = q.eq("level", r.level).eq("subject", r.subject);
  const { data, error } = await q.order("year", { ascending: false, nullsFirst: false }).limit(200);
  if (error) throw error;
  return closest(r, data).slice(0, 8);
}

/** The most likely subjects first: same year, type and class, then words of the title in the details. */
function closest(r, docs) {
  const wanted = new Set(wordsOf(r.details));
  const score = (x) => (r.year && x.year === r.year ? 8 : 0) + (x.kind === r.kind ? 4 : 0) + (x.classe === r.classe ? 4 : 0)
    + Math.min(3, wordsOf(x.title).filter((w) => wanted.has(w)).length);
  return docs.sort((a, b) => score(b) - score(a));
}

/**
 * What the student may have missed: same level, subject and class, same year if they gave one
 * (or no year on the document).
 * "Devoir" and "Examen" are often mixed up, so one matches the other; a course or a solution does not.
 */
async function alreadyThere(r) {
  const kinds = ["devoir", "examen"].includes(r.kind) ? ["devoir", "examen"] : [r.kind];
  let q = sb.from("documents").select("id,title,level,subject,classe,kind,year").eq("status", "published")
    .eq("level", r.level).eq("subject", r.subject).eq("classe", r.classe).in("kind", kinds);
  if (r.year) q = q.or(`year.eq.${r.year},year.is.null`);
  const { data, error } = await q.order("year", { ascending: false, nullsFirst: false }).limit(200);
  if (error) throw error;
  return closest(r, data);
}

// ---------------------------------------------------------------- "déjà sur le site" (moderators)

function openPicker(r, button) {
  const card = button.closest("li");
  const old = card.querySelector(".choix");
  button.setAttribute("aria-expanded", String(!old));
  if (old) return old.remove();
  card.insertAdjacentHTML("beforeend", `<div class="choix">
    <label>Quel sujet du site répond à cette demande ?
      <input type="search" placeholder="Chercher un autre sujet" autocomplete="off" maxlength="80"></label>
    <p class="small" role="status"></p><ul></ul></div>`);
  const box = card.querySelector(".choix");
  const input = box.querySelector("input");
  const note = box.querySelector("p");
  const list = box.querySelector("ul");
  let turn = 0;
  const show = async () => {
    const mine = ++turn;
    const query = input.value.trim();
    note.textContent = "Recherche…";
    try {
      const found = await candidates(r, query);
      if (mine !== turn) return; // a newer search is running
      note.textContent = found.length ? "" : query ? "Aucun sujet trouvé. Essayez un autre mot."
        : "Aucun sujet publié dans cette matière. Cherchez avec un mot du titre.";
      list.innerHTML = found.map((x) => `<li><span><strong>${esc(x.title)}</strong>
        <span class="small">${title(x)} · <a href="lire.html?doc=${x.id}" target="_blank" rel="noopener">Vérifier</a></span></span>
        <button type="button" class="cta" data-choisir="${x.id}">C'est celui-ci</button></li>`).join("");
    } catch (err) {
      if (mine === turn) note.textContent = errorText(err);
    }
  };
  let timer;
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(show, 300); });
  list.addEventListener("click", async (e) => {
    const pick = e.target.closest("[data-choisir]");
    if (!pick) return;
    pick.disabled = true;
    const { error } = await sb.rpc("demande_deja_la", { demande: r.id, sujet: pick.dataset.choisir });
    if (error) {
      pick.disabled = false;
      note.textContent = serverText(error);
      return;
    }
    await load();
    const done = document.getElementById(`d-${r.id}`);
    done?.classList.add("flash");
    done?.scrollIntoView({ block: "center" }); // it moved to "Trouvés récemment"
    status.textContent = "C'est fait. Les élèves voient maintenant le bouton « Lire le sujet ».";
  });
  show();
}

openList.addEventListener("click", (e) => {
  const button = e.target.closest("[data-deja]");
  if (button) openPicker(rows.find((r) => r.id === button.dataset.deja), button);
});

foundList.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-rouvrir]");
  if (!button) return;
  button.disabled = true;
  const { error } = await sb.rpc("demande_deja_la", { demande: button.dataset.rouvrir, sujet: null });
  if (error) {
    button.disabled = false;
    status.textContent = serverText(error);
    return;
  }
  await load();
});

load();
