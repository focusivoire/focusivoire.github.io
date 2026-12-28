// Admin page: creates the codes that unlock the book (livre.html) and the CV (cv.html). They are not interchangeable.
// The database functions refuse anyone but an admin; hiding the page is only a courtesy.
import { sb, requireProfile, formatDate, errorText } from "./app.js";

const $ = (id) => document.getElementById(id);
const say = (t) => { $("status").textContent = t; };
const PRODUITS = {
  livre: {
    prefixe: "LIVRE", somme: "5 000",
    aide: "Écrivez le nom de l’acheteur : il sera imprimé en bas de chaque page de son livre.",
    message: (code) => `Bonjour, paiement reçu, merci. Voici votre code : ${code}\nOuvrez https://focusivoire.com/livre.html dans votre navigateur (pas dans TikTok), entrez le code et touchez « Télécharger ». Il donne un seul exemplaire, à votre nom.`,
  },
  cv: {
    prefixe: "CV", somme: "1 000",
    aide: "Un nom ou un numéro, pour retrouver le paiement.",
    message: (code) => `Bonjour, paiement reçu, merci. Voici votre code : ${code}\nOuvrez https://focusivoire.com/cv.html, entrez le code et touchez « Télécharger ». Il ne sert qu’une seule fois : relisez bien votre CV avant.`,
  },
};
let produit = "livre", dernier = "";
const lisible = (code) => `${PRODUITS[produit].prefixe}-${code.slice(0, 4)}-${code.slice(4)}`;

async function appel(nom, params) {
  const { data, error } = await sb.rpc(nom, params);
  if (error) throw error;
  return data;
}

function etat(c) {
  if (c.bloque) return "Désactivé";
  if (!c.utilisations) return `Créé le ${formatDate(c.cree_le)}, pas encore utilisé`;
  return `Utilisé le ${formatDate(c.dernier_le)}`;
}

function bouton(texte, code, action, question) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "lien";
  b.textContent = texte;
  b.addEventListener("click", async () => {
    if (question && !confirm(question)) return;
    b.disabled = true;
    try {
      await appel(`modifier_code_${produit}`, { p_code: code, p_action: action });
      await afficher();
      say("");
    } catch (err) { say(errorText(err)); b.disabled = false; }
  });
  return b;
}

async function afficher() {
  const demande = produit;
  const codes = await appel(`liste_codes_${demande}`);
  if (demande !== produit) return; // the other list was chosen meanwhile
  $("total").textContent = codes.length ? `${codes.length} code${codes.length > 1 ? "s" : ""}` : "Aucun code pour l’instant";
  $("codes").replaceChildren(...codes.map((c) => {
    const li = document.createElement("li");
    const infos = document.createElement("div");
    const actions = document.createElement("div");
    const code = document.createElement("strong");
    const detail = document.createElement("p");
    code.textContent = lisible(c.code);
    detail.textContent = etat(c);
    infos.append(code, ` ${c.note}`);
    actions.className = "ligne";
    if (c.utilisations) actions.append(bouton("Redonner un téléchargement", c.code, "liberer", "Ce code pourra servir encore une fois. Continuer ?"));
    actions.append(c.bloque ? bouton("Réactiver", c.code, "reactiver") : bouton("Désactiver", c.code, "bloquer"));
    li.append(infos, detail, actions);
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
    dernier = lisible(await appel(`creer_code_${produit}`, { p_note: note }));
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
  const message = PRODUITS[produit].message(dernier);
  try { await navigator.clipboard.writeText(message); $("copie").textContent = "Message copié."; }
  catch { $("copie").textContent = "Copie impossible : recopiez le code."; }
});

async function choisir(p) {
  produit = p;
  $("somme").textContent = PRODUITS[p].somme;
  $("aide-note").textContent = PRODUITS[p].aide;
  $("nouveau").hidden = true;
  $("codes").replaceChildren();
  $("total").textContent = "";
  try { await afficher(); say(""); } catch (err) { say(errorText(err)); }
}
for (const r of document.querySelectorAll('[name="produit"]')) r.addEventListener("change", () => choisir(r.value));

const { role } = await requireProfile();
if (role !== "admin") say("Cette page est réservée à l’administrateur.");
else {
  await choisir(document.querySelector('[name="produit"]:checked').value);
  $("zone").hidden = false;
}
