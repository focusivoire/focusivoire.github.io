// For the team: the copies of the mock exam, their marks, and the results.
// The database refuses anyone else; hiding the page is only a courtesy.
import { sb, requireProfile, errorText } from "./app.js";

const $ = (id) => document.getElementById(id);
const dire = (t) => { $("status").textContent = t; };
const el = (balise, texte = "", classe = "") => Object.assign(document.createElement(balise), { textContent: texte, className: classe });
const nombre = (n) => Number(n).toLocaleString("fr-FR");
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const heure = (iso) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

let role = "", concours, tri = "reste";
const gardees = () => concours.copies.filter((k) => !k.retiree);
const notees = () => gardees().filter((k) => k.note !== null).sort((a, b) => b.note - a.note || a.numero - b.numero);

async function appel(nom, params) {
  const { data, error } = await sb.rpc(nom, params);
  if (error) throw error;
  return data;
}

/** Runs what a button does, with the button off meanwhile. */
const action = (bouton, faire) => async () => {
  bouton.disabled = true;
  dire("");
  try { await faire(); } catch (err) { dire(errorText(err)); } finally { bouton.disabled = false; }
};
function bouton(texte, faire) {
  const b = el("button", texte, "lien");
  b.type = "button";
  b.addEventListener("click", action(b, faire));
  return b;
}

async function ouvrir(chemin) {
  const onglet = window.open("", "_blank"); // before the wait, or the browser blocks it
  const { data, error } = await sb.storage.from("copies").createSignedUrl(chemin, 3600);
  if (error) { onglet?.close(); throw error; }
  if (onglet) onglet.location = data.signedUrl; else location.href = data.signedUrl;
}

function carte(k) {
  const li = el("li"), tete = el("div"), liens = el("div", "", "ligne");
  tete.append(el("strong", `${k.numero}. ${k.nom}`));
  li.append(tete, el("p", k.retiree ? "Écartée des résultats" : `Envoyée le ${heure(k.envoye_le)}`), liens);
  const dernier = k.fichiers.at(-1);
  liens.append(dernier ? bouton("Ouvrir la copie", () => ouvrir(dernier)) : el("span", "Fichier effacé", "doux"));
  liens.append(bouton(k.retiree ? "Remettre" : "Écarter", async () => {
    await appel("retirer_copie", { p_copie: k.id, p_retiree: !k.retiree });
    await charger();
  }));
  if (k.retiree) return li;
  const form = el("form", "", "noter"), note = el("input", "", "champ"), mot = el("input", "", "champ"), ok = el("button", "Enregistrer", "bouton second");
  Object.assign(note, { type: "text", inputMode: "decimal", placeholder: "Note", value: k.note === null ? "" : nombre(k.note) });
  note.setAttribute("aria-label", `Note de la copie ${k.numero}, sur 20`);
  Object.assign(mot, { placeholder: "Un mot pour l’élève (facultatif)", maxLength: 300, value: k.mot || "" });
  mot.setAttribute("aria-label", `Mot pour la copie ${k.numero}`);
  form.append(note, el("span", "/ 20"), mot, ok);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const n = note.value.trim() === "" ? null : Number(note.value.trim().replace(",", "."));
    if (n !== null && !(n >= 0 && n <= 20)) return dire("Une note va de 0 à 20.");
    return action(ok, async () => {
      await appel("noter_copie", { p_copie: k.id, p_note: n, p_mot: mot.value });
      await charger();
      dire(n === null ? `Note de ${k.nom} enlevée.` : `${k.nom} : ${nombre(n)} / 20, enregistré.`);
    })();
  });
  li.append(form);
  return li;
}

function afficher() {
  const n = notees(), reste = gardees().length - n.length;
  $("compte").textContent = !concours.copies.length ? "Aucune copie pour l’instant."
    : `${pluriel(gardees().length, "copie")}, ${reste ? `${reste} à noter` : "toutes notées"}.`;
  const vues = tri === "notees" ? n : concours.copies.filter((k) => k.retiree || k.note === null);
  $("copies").replaceChildren(...(vues.length ? vues.map(carte) : [el("li", tri === "notees" ? "Aucune copie notée." : "Rien à noter.", "doux")]));
  $("annonce-resultats").hidden = !n.length;
  $("publication").hidden = role !== "admin";
  $("publier").textContent = concours.resultats_le ? "Retirer les résultats du site" : "Afficher les résultats sur le site";
  $("aide-publier").textContent = concours.resultats_le
    ? "Ils sont visibles sur la page du concours blanc. On y lit les noms à partir de 10, et chaque élève y voit sa note."
    : "Personne ne voit les notes tant que vous n’avez pas touché ce bouton.";
  $("menage").hidden = !concours.resultats_le || !concours.copies.some((k) => k.fichiers.length);
}

async function charger() {
  concours = await appel("liste_copies");
  afficher();
}

for (const r of document.querySelectorAll('[name="tri"]')) r.addEventListener("change", () => { tri = r.value; afficher(); });

$("copier").addEventListener("click", async () => {
  const n = notees();
  const texte = ["Résultats du concours blanc ENSEA", `${pluriel(n.length, "copie")} ${n.length > 1 ? "corrigées" : "corrigée"}`, "",
    ...n.filter((k) => k.note >= 10).map((k) => `${n.filter((x) => x.note > k.note).length + 1}. ${k.nom} : ${nombre(k.note)}/20`)].join("\n");
  try { await navigator.clipboard.writeText(texte); dire("Liste copiée : les notes à partir de 10."); } catch { dire("Copie impossible sur cet appareil."); }
});

$("publier").addEventListener("click", action($("publier"), async () => {
  const publier = !concours.resultats_le, reste = gardees().length - notees().length;
  if (publier && !confirm(`Afficher les résultats sur le site ?${reste ? ` ${pluriel(reste, "copie")} sans note n’y seront pas.` : ""}`)) return;
  await appel("publier_resultats", { p_publier: publier });
  await charger();
}));

$("effacer").addEventListener("click", action($("effacer"), async () => {
  const fichiers = concours.copies.flatMap((k) => k.fichiers);
  if (!confirm(`Effacer définitivement ${pluriel(fichiers.length, "fichier")} ? Les notes restent.`)) return;
  for (let i = 0; i < fichiers.length; i += 100) {
    const { error } = await sb.storage.from("copies").remove(fichiers.slice(i, i + 100));
    if (error) throw error;
  }
  await charger();
}));

const membre = await requireProfile();
role = membre.role;
if (!membre.isMod) dire("Cette page est réservée à l’équipe.");
else {
  try { await charger(); dire(""); $("zone").hidden = false; } catch (err) { dire(errorText(err)); }
}
