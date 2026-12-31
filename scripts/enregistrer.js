// Saving a PDF made on the page. On iPhone and iPad, several browsers show the file instead of saving it:
// there, the share sheet of the system does it (« Enregistrer dans Fichiers »). Tested in tests/enregistrer.test.js.

/** iPhone, iPod, iPad. A recent iPad says it is a Mac: only the touch screen tells them apart. */
export function surIphone(nav) {
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
}

/**
 * Opens the share sheet with the file. Must be called straight from a tap.
 * → "partage" (sent or saved), "annule" (the sheet was closed) or "impossible" (this browser cannot: use telecharger).
 * Only `files`: a title or a text beside it would be saved as a second file.
 */
export function partager(nav, fichier) {
  var d = { files: [fichier] };
  try {
    if (!nav.share || !nav.canShare || !nav.canShare(d)) return Promise.resolve("impossible");
    return nav.share(d).then(function () { return "partage"; }, function (e) { return e && e.name === "AbortError" ? "annule" : "impossible"; });
  } catch (e) { return Promise.resolve("impossible"); }
}

var adresse = "";
/** The ordinary download. The address lives until the next one: an iPhone that shows the file reads it again when saving. */
export function telecharger(blob, nom, onglet) {
  if (adresse) URL.revokeObjectURL(adresse);
  adresse = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = adresse; a.download = nom;
  if (onglet) a.target = "_blank"; // the page stays open behind the file
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
}
