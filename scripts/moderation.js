// For the team: open each upload, correct how it is filed, then put it online or refuse it.
import { sb, requireProfile, call, esc, formatDate, errorText } from "./app.js";
import { LEVELS, KINDS } from "./catalog.js";
import { plural } from "./rangs.js";

const $ = (id) => document.getElementById(id);
const dire = (texte, bien = false) => { $("status").textContent = texte; $("status").classList.toggle("bien", bien); };
const { role, isMod } = await requireProfile();

/** Options of a list. What the member typed freely ("Bac A1", "Philosophie") stays available. */
function opts(entries, value) {
  const l = value && !entries.some(([k]) => k === value) ? [[value, value], ...entries] : entries;
  return l.map(([k, v]) => `<option value="${esc(k)}"${k === value ? " selected" : ""}>${esc(v)}</option>`).join("");
}

function fiche(x) {
  const lvl = LEVELS[x.level] || { classes: {}, subjects: {} }, fermer = x.file_ready ? "" : " disabled";
  const champ = (nom, texte, balise) => `<div><label class="nom" for="${nom}-${x.id}">${texte}</label>${balise.replace("*", `class="champ" id="${nom}-${x.id}" name="${nom}"`)}</div>`;
  return `<li><form class="formulaire" data-id="${x.id}" data-author="${esc(x.author_id)}">
    <p>Envoyé le ${formatDate(x.created_at)} par ${esc(x.author_name)}. ${x.file_ready ? `${plural(x.page_count, "page")}.` : "Le fichier manque ou n’a pas été vérifié."}${x.demande_id ? " Répond à une demande." : ""}</p>
    ${champ("title", "Titre", `<input * value="${esc(x.title)}" maxlength="140">`)}
    <div class="grille">
      ${champ("level", "Niveau", `<select *>${opts(Object.entries(LEVELS).map(([k, v]) => [k, v.label]), x.level)}</select>`)}
      ${champ("classe", "Classe", `<select *>${opts(Object.entries(lvl.classes), x.classe)}</select>`)}
      ${champ("subject", "Matière ou école", `<select *>${opts(Object.entries(lvl.subjects), x.subject)}</select>`)}
      ${champ("kind", "Type", `<select *>${opts(Object.entries(KINDS), x.kind)}</select>`)}
      ${champ("year", "Année", `<input * type="number" value="${x.year}">`)}
      ${champ("school", "Établissement", `<input * value="${esc(x.school)}">`)}
    </div>
    <p class="ligne"><button class="lien" type="button" data-act="open"${fermer}>Ouvrir le fichier</button><button class="lien" type="button" data-act="save">Enregistrer les corrections</button></p>
    <button class="bouton" type="button" data-act="publish"${fermer}>Mettre en ligne</button>
    <details><summary>Refuser ce sujet</summary><div class="formulaire">
      ${champ("reason", "Raison, visible par la personne", '<input * maxlength="500" placeholder="Illisible, incomplet, nom d’élève visible">')}
      <button class="bouton second" type="button" data-act="reject">Refuser</button></div></details>
  </form></li>`;
}

async function charger() {
  const { data: attente, error } = await sb.from("documents").select("*")
    .eq("status", "pending").order("created_at", { ascending: true }).limit(50);
  if (error) return void dire(errorText(error));
  $("attente").textContent = attente.length ? `${plural(attente.length, "sujet")} à regarder.` : "Rien à vérifier pour le moment.";
  $("pending").innerHTML = attente.map(fiche).join("");
  $("pending").hidden = !attente.length;

  const { data: publies } = await sb.from("documents").select("id, title, published_at")
    .eq("status", "published").order("published_at", { ascending: false }).limit(500);
  montrerEnLigne(publies || []);
}

function montrerEnLigne(liste, combien = 8) {
  $("published-plus").hidden = liste.length <= combien;
  $("published-plus").onclick = () => montrerEnLigne(liste, liste.length);
  $("published").innerHTML = liste.slice(0, combien).map((x) => `<li data-id="${x.id}"><a href="lire.html?doc=${x.id}"><strong>${esc(x.title)}</strong></a>
    <p>En ligne depuis le ${formatDate(x.published_at)}</p><p class="ligne"><button class="lien" type="button" data-act="takedown">Retirer du site</button></p></li>`).join("");
}

if (!isMod) dire("Cette page est réservée à l’équipe.");
else {
  $("mod").hidden = false;
  $("roles").hidden = role !== "admin";
  $("admin").hidden = role !== "admin";
  charger().catch((err) => dire(errorText(err)));
}

$("pending").addEventListener("change", (e) => {
  if (e.target.name !== "level") return;
  const lvl = LEVELS[e.target.value], f = e.target.form.elements;
  f.classe.innerHTML = opts(Object.entries(lvl.classes));
  f.subject.innerHTML = opts(Object.entries(lvl.subjects));
});

const champs = (f) => ({
  title: f.title.value.trim(), level: f.level.value, classe: f.classe.value,
  subject: f.subject.value, kind: f.kind.value, year: Number(f.year.value), school: f.school.value.trim(),
});

$("pending").addEventListener("submit", (e) => e.preventDefault());
$("pending").addEventListener("click", async (e) => {
  const { act } = e.target.dataset;
  if (!act) return;
  const form = e.target.closest("form"), { id } = form.dataset, f = form.elements;
  e.target.disabled = true;
  try {
    if (act === "open") {
      // A short-lived link, readable by the team only: this upload is not online yet.
      const { data, error } = await sb.storage.from("incoming").createSignedUrl(`${form.dataset.author}/${id}.pdf`, 300);
      if (error) throw error;
      window.open(data.signedUrl, "_blank", "noopener");
    } else if (act === "save" || act === "publish") {
      // The corrections on screen always count, even when "Enregistrer" was not touched first.
      const { error } = await sb.from("documents").update(champs(f)).eq("id", id);
      if (error) throw error;
      if (act === "publish") {
        await call("publish", { docId: id });
        await charger();
      }
      dire(act === "publish" ? "Le sujet est en ligne." : "Corrections enregistrées.", true);
    } else if (act === "reject") {
      if (!f.reason.value.trim()) {
        dire("Écrivez la raison du refus.");
        return void f.reason.focus();
      }
      await call("reject", { docId: id, reason: f.reason.value.trim() });
      await charger();
      dire("Sujet refusé. La personne voit la raison dans son compte.", true);
    }
  } catch (err) {
    dire(errorText(err));
  } finally {
    e.target.disabled = false;
  }
});

$("published").addEventListener("click", async (e) => {
  if (e.target.dataset.act !== "takedown") return;
  const reason = prompt("Raison du retrait (demande de l’auteur, droits…) :");
  if (reason === null) return;
  try {
    await call("takedown", { docId: e.target.closest("li").dataset.id, reason });
    await charger();
    dire("Le sujet n’est plus en ligne.", true);
  } catch (err) { dire(errorText(err)); }
});

$("role-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  try {
    await call("set-role", { email: f.email.value.trim(), role: f.role.value });
    dire(`C’est fait : ${f.role.selectedOptions[0].textContent.toLowerCase()}.`, true);
  } catch (err) { dire(errorText(err)); }
});
