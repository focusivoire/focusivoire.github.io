// Small things kept on this device, readable without loading the Supabase library.
function lire(cle, sinon) {
  try { return JSON.parse(localStorage.getItem(cle)) ?? sinon; } catch { return sinon; }
}
function ecrire(cle, valeur) {
  try {
    if (valeur === null) localStorage.removeItem(cle);
    else localStorage.setItem(cle, JSON.stringify(valeur));
  } catch { /* private browsing: the page works without its memory */ }
}

/** Is somebody signed in on this browser? The server still checks: this only decides what to show first. */
export function connecte() {
  try { return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k)); } catch { return false; }
}

// Copy of the member's own marks, so that the board is coloured before the server answers.
const SUIVI = "focusivoire-suivi";
export const lireSuivi = () => lire(SUIVI, { faits: [], gardes: [] });
export const garderSuivi = (suivi) => ecrire(SUIVI, suivi);

/** From the rows of public.suivi: what is done, and what is kept (favourites and the older to-do list). */
export function suiviDe(rows) {
  return {
    faits: (rows || []).filter((r) => r.travaille_le).map((r) => r.document_id),
    gardes: (rows || []).filter((r) => r.favori || r.a_faire).map((r) => r.document_id),
  };
}

// The last paper opened: it stays in white on the board until it is done.
const OUVERT = "focusivoire-ouvert";
export const lireOuvert = () => lire(OUVERT, "");
export const garderOuvert = (id) => ecrire(OUVERT, id);

// The level whose papers were read last on this device: the home page opens on its shelf.
const NIVEAU = "focusivoire-niveau";
export const lireNiveau = () => lire(NIVEAU, "");
export const garderNiveau = (niveau) => ecrire(NIVEAU, niveau);

// The papers published since the page was written: next time, the board is complete at once.
const LISTE = "focusivoire-liste";
export const lireListe = () => lire(LISTE, []);
export const garderListe = (docs) => ecrire(LISTE, docs);

export function oublierSuivi() {
  ecrire(SUIVI, null);
  ecrire(OUVERT, null);
}

// The paper just marked as done: its cell fills up on the next visit to the board, once.
const NOUVEAU = "focusivoire-nouveau";
export function noterNouveau(id) {
  try { sessionStorage.setItem(NOUVEAU, id); } catch { /* no animation */ }
}
export function prendreNouveau() {
  try {
    const id = sessionStorage.getItem(NOUVEAU) || "";
    sessionStorage.removeItem(NOUVEAU);
    return id;
  } catch { return ""; }
}

// The answer to the problem of the day given without an account. Sent once the visitor signs in.
const REPONSE = "focusivoire-reponse";
export const lireReponse = (id) => { const r = lire(REPONSE, null); return r?.id === id ? r.choix : 0; };
export const garderReponse = (id, choix) => ecrire(REPONSE, id ? { id, choix } : null);
