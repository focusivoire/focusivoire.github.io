// FocusIvoire service worker: lets the site install as an app and open without data.
// Pages and scripts: network first (always the latest when online), saved copy when offline.
// Versioned libraries from the CDN and Google Fonts: saved copy first.
// Supabase calls are never touched. Saved subjects live in their own store (scripts/offline.js).
const SHELL = "focusivoire-site-v2"; // v2: the December 2026 design; bump it when files are renamed or removed
const LIBS = "focusivoire-libs-v3"; // v3: PDF reader 3.11, the one that works on older phones
const KEEP = [SHELL, LIBS, "focusivoire-sujets"];

const PAGES = [
  "./", "index.html", "lire.html", "concours.html", "probleme.html", "compte.html", "deposer.html", "connexion.html",
  "hors-ligne.html", "anciens-sujets-ensea.html", "classement.html", "cv.html", "livre.html", "liens.html", "concours-blanc.html", "copies.html",
  "mentions-legales.html", "confidentialite.html", "moderation.html", "statistiques.html", "codes-cv.html",
  "site.css", "page-cv.css", "page-livre.css", "page-concours-blanc.css", "admin.css", "fonts/texte.woff2", "fonts/titres.woff2", "fonts/chiffres.woff2",
  "logo.png", "images/logo.webp", "images/mot.svg", "images/cv-exemple.webp", "images/livre-couverture.webp", "manifest.webmanifest", "icons/icon-192.png", "icons/apple-touch-icon.png",
  "scripts/supabase-config.js", "scripts/vendor/supabase.js", "scripts/app.js", "scripts/adresses.js", "scripts/memoire.js", "scripts/offline.js", "scripts/pwa.js",
  "scripts/sujets.js", "scripts/series.js", "scripts/search.js", "scripts/catalog.js", "scripts/dates.js", "scripts/rangs.js", "scripts/share.js", "scripts/photos.js",
  "scripts/accueil.js", "scripts/lire.js", "scripts/pages.js", "scripts/discussions.js", "scripts/entrer.js", "scripts/connexion.js", "scripts/compte.js", "scripts/alertes.js",
  "scripts/probleme.js", "scripts/probleme-equipe.js", "scripts/probleme-classement.js", "scripts/enigme.js", "scripts/deposer.js", "scripts/demandes.js", "scripts/classer.js",
  "scripts/classement.js", "scripts/hors-ligne.js", "scripts/moderation.js", "scripts/statistiques.js", "scripts/codes-cv.js",
  "scripts/livre.js", "scripts/concours-blanc.js", "scripts/concours-copie.js", "scripts/copies.js", "scripts/cv.js", "scripts/enregistrer.js", "scripts/cv-moteur.js", "scripts/cv-exemple.js",
];
// The PDF reader is needed to show a saved subject offline.
const READER = [
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.min.js",
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.worker.min.js",
];
const NETWORK_WAIT = 3000; // on a very slow connection, fall back to the saved page after 3 s

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL);
    const libs = await caches.open(LIBS);
    // One by one, so a single failure does not block the install.
    await Promise.all([
      ...PAGES.map((p) => shell.add(new Request(p, { cache: "reload" })).catch(() => {})),
      ...READER.map((u) => libs.add(new Request(u, { mode: "cors" })).catch(() => {})),
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (!KEEP.includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

// The page sends the library URLs it already loaded, so they are saved from the first visit.
self.addEventListener("message", (event) => {
  const urls = event.data?.type === "save-libs" ? event.data.urls : [];
  event.waitUntil?.((async () => {
    const libs = await caches.open(LIBS);
    for (const u of urls.filter(isLib)) {
      if (!(await libs.match(u))) await libs.add(new Request(u, { mode: "cors" })).catch(() => {});
    }
  })());
});

function isLib(url) {
  const { hostname } = new URL(url);
  return ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"].includes(hostname);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (isLib(req.url)) {
    event.respondWith(savedFirst(req));
  } else if (url.origin === location.origin && !url.pathname.endsWith("/sw.js")) {
    event.respondWith(networkFirst(event, req, url));
  }
});

async function networkFirst(event, req, url) {
  const shell = await caches.open(SHELL);
  // lire.html?doc=… and deposer.html?… share one saved page each.
  const key = req.mode === "navigate" ? url.origin + url.pathname : req;
  const fromNetwork = fetch(req).then((res) => {
    if (res.ok && res.type === "basic") event.waitUntil(shell.put(key, res.clone()));
    return res;
  });
  fromNetwork.catch(() => {}); // handled below; avoids a stray error after the timeout
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT));
  try {
    const res = await Promise.race([fromNetwork, timeout.then(() => shell.match(key))]);
    if (res) return res;
    return await fromNetwork;
  } catch {
    const saved = await shell.match(key, { ignoreSearch: true });
    if (saved) return saved;
    if (req.mode === "navigate") return (await shell.match("hors-ligne.html")) || Response.error();
    return Response.error();
  }
}

async function savedFirst(req) {
  const libs = await caches.open(LIBS);
  const saved = await libs.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res.ok) libs.put(req, res.clone()).catch(() => {});
  return res;
}

// Phone alerts (scripts/alertes.js, supabase/functions/alertes): new subjects, new problem of the day.
self.addEventListener("push", (event) => {
  let m = {};
  try { m = event.data?.json() || {}; } catch { m = { body: event.data?.text() }; }
  event.waitUntil(self.registration.showNotification(m.title || "FocusIvoire", {
    body: m.body || "Du nouveau sur FocusIvoire.",
    icon: "icons/icon-192.png",
    badge: "icons/icon-192.png",
    tag: m.tag,
    data: { url: m.url || "./" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "./", self.location.href).href;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const same = open.find((c) => c.url === url);
    if (same) return same.focus();
    return self.clients.openWindow(url);
  })());
});
