// Countdowns: « dans 65 jours » for every element with data-jours="2027-02-27".
const JOUR = 864e5;

export function joursText(iso, maintenant = new Date()) {
  const [a, m, j] = iso.split("-").map(Number);
  const jour = Date.UTC(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  const n = Math.round((Date.UTC(a, m - 1, j) - jour) / JOUR);
  return n < 0 ? "passé" : n === 0 ? "aujourd’hui" : n === 1 ? "demain" : `dans ${n}\u00a0jours`;
}

globalThis.document?.querySelectorAll("[data-jours]").forEach((el) => {
  const t = joursText(el.dataset.jours);
  el.textContent = (el.dataset.texte || "{}").replace("{}", t);
  if (t === "passé") el.closest("li")?.classList.add("passe");
});
