// Writes the buyer's name at the foot of every page of the book. The PDF was prepared for it: all its pages
// show the same small object, uncompressed, that holds PLACE "~" characters. They are replaced by the same number
// of bytes, so nothing else moves and the 776 pages are never parsed (the server allows very little computing time).
export const PLACE = 160;

// WinAnsi, the encoding of the font used there. What it does not have becomes the plain letter, or "?".
const HORS_LATIN: Record<string, number> = { "’": 0x92, "‘": 0x91, "“": 0x93, "”": 0x94, "–": 0x96, "—": 0x97, "Œ": 0x8c, "œ": 0x9c };
function octets(texte: string): number[] {
  const sortie: number[] = [];
  for (const c of texte.normalize("NFC")) {
    let n = HORS_LATIN[c] ?? c.codePointAt(0)!;
    if (n > 255 && !HORS_LATIN[c]) n = c.normalize("NFD").codePointAt(0)!;
    if (n < 32 || n > 255 || (n > 126 && n < 160 && !HORS_LATIN[c])) n = 63;
    if (n === 40 || n === 41 || n === 92) sortie.push(92); // ( ) \ are escaped inside a PDF string
    sortie.push(n);
  }
  return sortie;
}

export function marquer(pdf: Uint8Array, nom: string, code: string): Uint8Array {
  const ligne = (n: string) => octets(`Exemplaire vendu à ${n}, code ${code}. focusivoire.com`);
  let court = [...nom.trim()].slice(0, 60), o = ligne(court.join(""));
  while (o.length > PLACE) o = ligne((court = court.slice(0, -1)).join("")); // escaped characters count twice
  let debut = -1;
  for (let i = PLACE - 1; i < pdf.length; i += PLACE) { // one byte in PLACE is enough to land inside the run
    if (pdf[i] !== 126) continue;
    let a = i, b = i;
    while (a > 0 && pdf[a - 1] === 126) a--;
    while (b < pdf.length && pdf[b] === 126) b++;
    if (b - a === PLACE) { debut = a; break; }
  }
  if (debut < 0) throw new Error("no room for the name in this PDF");
  const copie = pdf.slice();
  copie.fill(32, debut, debut + PLACE);
  copie.set(o, debut);
  return copie;
}
