// Small helpers for the problem of the day (kept apart so the tests can import them).
// Abidjan is on UTC all year: hours are shown as they are there.

const escHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);

/** Plain text with blank lines between paragraphs → safe <p> elements (single line breaks kept). */
export function paragraphs(text) {
  return String(text ?? "").trim().split(/\n\s*\n/).filter(Boolean)
    .map((p) => `<p>${escHtml(p.trim()).replace(/\n/g, "<br>")}</p>`).join("");
}

/** What is left before the end: "3 jours", "5 h", "40 min", or "" when it is over. */
export function reste(fin, now = new Date()) {
  const min = Math.floor((new Date(fin) - now) / 60000);
  if (min < 0) return "";
  if (min >= 2 * 1440) return `${Math.floor(min / 1440)}\u00a0jours`;
  if (min >= 60) return `${Math.floor(min / 60)}\u00a0h`;
  return `${Math.max(min, 1)}\u00a0min`;
}

/** The closing time in words: "aujourd’hui, 18 h", "demain, 7 h", "lundi 28 décembre, 7 h". */
export function limite(fin, now = new Date()) {
  const f = new Date(fin), jour = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 864e5;
  const m = f.getUTCMinutes(), heure = `${f.getUTCHours()}\u00a0h${m ? `\u00a0${String(m).padStart(2, "0")}` : ""}`;
  const n = jour(f) - jour(now);
  if (n === 0) return `aujourd’hui, ${heure}`;
  if (n === 1) return `demain, ${heure}`;
  return `${f.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}, ${heure}`;
}

/** The letter of a choice: 1 → A, 2 → B… */
export const lettre = (n) => "ABCDEF"[n - 1];
