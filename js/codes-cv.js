// Admin page: creates the codes that unlock the CV download (cv.html).
// The database functions refuse anyone but an admin; hiding the page is only a courtesy.
import { sb, requireProfile, formatDate, errorText } from "./app.js";

const $ = (id) => document.getElementById(id);
const say = (t) => { $("status").textContent = t; };
const lisible = (code) => `CV-${code.slice(0, 4)}-${code.slice(4)}`;
let dernier = "";

async function appel(nom, params) {
  const { data, error } = await sb.rpc(nom, params);
  if (error) throw error;
  return data;
}

function etat(c) {
  if (c.bloque) return "Désactivé";
  if (!c.utilisations) return `Créé le ${formatDate(c.cree_le)}, pas encore utilisé`;
  return `${c.utilisations} téléchargement${c.utilisations > 1 ? "s" : ""} sur 20, dernier le ${formatDate(c.dernier_le)}`;
}

function bouton(texte, code, action, question) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "link";
  b.textContent = texte;
  b.addEventListener("click", async () => {
    if (question && !confirm(question)) return;
    b.disabled = true;
    try {
      await appel("modifier_code_cv", { p_code: code, p_action: action });
      await afficher();
      say("");
    } catch (err) { say(errorText(err)); b.disabled = false; }
  });
  return b;
}

async function afficher() {
  const codes = await appel("liste_codes_cv");
  $("total").textContent = codes.length ? `${codes.length} code${codes.length > 1 ? "s" : ""}` : "Aucun code pour l'instant";
  $("codes").replaceChildren(...codes.map((c) => {
    const li = document.createElement("li");
    const infos = document.createElement("div");
    const actions = document.createElement("div");
    const code = document.createElement("strong");
    const note = document.createElement("span");
    const detail = document.createElement("span");
    code.textContent = lisible(c.code);
    note.textContent = c.note;
    detail.textContent = etat(c);
    detail.className = "small";
    infos.append(code, note, detail);
    actions.className = "actions";
    if (c.lie) actions.append(bouton("Libérer le nom", c.code, "liberer", "Le code acceptera un nouveau nom et repartira à zéro. Continuer ?"));
    actions.append(c.bloque ? bouton("Réactiver", c.code, "reactiver") : bouton("Désactiver", c.code, "bloquer"));
    li.append(infos, actions);
    return li;
  }));
}

$("creer").addEventListener("submit", async (e) => {
  e.preventDefault();
  const note = $("note").value.trim();
  if (!note) return;
  const b = e.target.querySelector("button");
  b.disabled = true;
  try {
    dernier = lisible(await appel("creer_code_cv", { p_note: note }));
    $("note").value = "";
    $("copie").textContent = "";
    $("gros-code").textContent = dernier;
    $("nouveau").hidden = false;
    say("");
    await afficher();
  } catch (err) { say(errorText(err)); }
  b.disabled = false;
});

$("copier").addEventListener("click", async () => {
  const message = `Bonjour, paiement reçu, merci. Voici votre code : ${dernier}\nOuvrez https://focusivoire.com/cv.html, entrez le code et touchez « Télécharger ». Il marche pour un seul nom, le vôtre.`;
  try { await navigator.clipboard.writeText(message); $("copie").textContent = "Message copié."; }
  catch { $("copie").textContent = "Copie impossible : recopiez le code."; }
});

const { role } = await requireProfile();
if (role !== "admin") say("Cette page est réservée à l'administrateur.");
else {
  try { await afficher(); $("zone").hidden = false; say(""); }
  catch (err) { say(errorText(err)); }
}
