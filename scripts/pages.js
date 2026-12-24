// Draws a paper page by page, only near the screen: a 29-page paper does not fit in an old phone's memory.

// PDF reader 3.11, "legacy" build, on purpose: from 6.x on, even the legacy build fails on
// iPhones before iOS 17.4 and on Chrome before 119. Test on an old Safari before upgrading.
const READER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/";
let reader = null;
export function chargerLecteur() {
  reader ??= import(`${READER}pdf.min.js`).then(() => {
    const { pdfjsLib } = globalThis; // this version is a classic script, not a module
    pdfjsLib.GlobalWorkerOptions.workerSrc = `${READER}pdf.worker.min.js`;
    return pdfjsLib;
  });
  reader.catch(() => { reader = null; }); // network cut: the next try starts again
  return reader;
}

const ZOOM = 2.1; // same as .grand in site.css
const MAX = 16e6; // iPhones refuse a canvas above 16.7 million pixels
const grandEcran = matchMedia("(min-width: 900px)");

/** Replaces the content of el by the pages of the PDF. Resolves once the first page is on screen. */
export async function dessiner(blob, el, nom) {
  const pdfjs = await chargerLecteur();
  const data = new Uint8Array(await blob.arrayBuffer());
  // isEvalSupported: false closes CVE-2024-4367 (a booby-trapped font running code) in this version.
  const pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  const forme = (await pdf.getPage(1)).getViewport({ scale: 1 });
  const total = pdf.numPages;

  const feuilles = Array.from({ length: total }, (_, i) => {
    const f = document.createElement("div");
    f.className = "feuille";
    f.setAttribute("role", "img");
    f.setAttribute("aria-label", `${nom}, page ${i + 1} sur ${total}`);
    f.style.aspectRatio = `${forme.width} / ${forme.height}`;
    return { n: i + 1, el: f, pres: i === 0, largeur: 0, tache: null };
  });

  async function peindre(f, largeurLibre) {
    const largeur = Math.round((f.el.clientWidth || largeurLibre) * (f.el.classList.contains("grand") ? ZOOM : 1));
    if (!f.pres || f.largeur === largeur) return;
    f.largeur = largeur;
    const page = await pdf.getPage(f.n);
    const { width, height } = page.getViewport({ scale: 1 });
    const net = Math.min((largeur / width) * Math.min(devicePixelRatio || 1, 2), Math.sqrt(MAX / (width * height)));
    const viewport = page.getViewport({ scale: net });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    f.tache = page.render({ canvasContext: canvas.getContext("2d"), viewport });
    try {
      await f.tache.promise;
    } catch (err) {
      f.largeur = 0;
      if (err?.name === "RenderingCancelledException") return; // scrolled past it
      throw err;
    }
    if (!f.pres) return vider(f);
    f.el.style.aspectRatio = `${width} / ${height}`;
    f.el.replaceChildren(canvas);
    f.el.style.minHeight = "";
  }
  function vider(f) {
    f.tache?.cancel();
    f.largeur = 0;
    const c = f.el.firstChild;
    if (!c) return;
    f.el.style.minHeight = `${f.el.offsetHeight}px`; // an enlarged page keeps its height: nothing jumps
    c.width = 0; // frees the memory at once on iPhones
    c.remove();
  }

  let file = Promise.resolve(); // one page at a time
  const demander = (f) => { file = file.then(() => peindre(f)).catch((err) => console.error(err)); };

  await peindre(feuilles[0], el.clientWidth || 780);
  el.replaceChildren(...feuilles.map((f) => f.el));

  const parElement = new Map(feuilles.map((f) => [f.el, f]));
  const observateur = new IntersectionObserver((entrees) => {
    for (const e of entrees) {
      const f = parElement.get(e.target);
      f.pres = e.isIntersecting;
      if (f.pres) demander(f);
      else vider(f);
    }
  }, { rootMargin: "100% 0px" });
  feuilles.forEach((f) => observateur.observe(f.el));
  addEventListener("resize", () => feuilles.filter((f) => f.pres).forEach(demander)); // phone turned round

  // On a phone, touching a page opens it larger, right where it was touched.
  el.addEventListener("click", (ev) => {
    const f = parElement.get(ev.target.closest(".feuille"));
    if (!f || grandEcran.matches || !f.el.firstChild) return;
    const r = f.el.getBoundingClientRect();
    const x = (ev.clientX - r.left + f.el.scrollLeft) / f.el.scrollWidth, y = (ev.clientY - r.top) / r.height;
    f.el.classList.toggle("grand");
    f.el.scrollLeft = x * f.el.scrollWidth - f.el.clientWidth / 2;
    scrollBy(0, y * (f.el.getBoundingClientRect().height - r.height));
    demander(f); // drawn again, sharp at this size
  });
  return total;
}
