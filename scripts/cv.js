// ENSEA CV maker (cv.html). Everything stays in the browser; only the name and the code are sent,
// at download time, to public.utiliser_code_cv(). No supabase.js here: this page must stay light.
import { MoteurCV as M } from "./cv-moteur.js";
import { EXEMPLE_CV } from "./cv-exemple.js";
import { surIphone, partager, telecharger } from "./enregistrer.js";
import { SUPABASE_URL, SUPABASE_KEY } from "./supabase-config.js";

(function () {
  var WHATSAPP = "2250574828808", NUMERO = "0574828808";
  var LOCAL = ["localhost", "127.0.0.1"].indexOf(location.hostname) >= 0;

  var IPHONE = surIphone(navigator);

  var CLE = "cv-brouillon";
  var $ = function (id) { return document.getElementById(id); };
  var form = $("cv"), listes = {}, attente = null, vides = { formation: 3, resultats: 1, experiences: 1 };
  var CHAMPS = ["prenoms", "nom", "telephone", "email", "ville", "naissance", "nationalite", "matieres", "langues", "informatique", "loisirs"];

  // --- Rubriques répétées -------------------------------------------------
  function champ(cle, etiquette, exemple, valeur) {
    var l = document.createElement("label"), i = document.createElement("input");
    l.className = "c-" + cle;
    l.appendChild(document.createTextNode(etiquette));
    i.className = "champ"; i.setAttribute("data-cle", cle); i.placeholder = exemple || ""; i.value = valeur || ""; i.maxLength = cle === "detail" ? 220 : 90;
    l.appendChild(i);
    return l;
  }
  function ajouter(nom, v) {
    var zone = listes[nom], d = zone.dataset, bloc = document.createElement("div"), b = document.createElement("button");
    v = v || {};
    bloc.className = "entree";
    bloc.appendChild(champ("quand", "Quand", d.exQuand, v.quand));
    bloc.appendChild(champ("titre", d.titre, d.exTitre, v.titre));
    if (d.lieu) bloc.appendChild(champ("lieu", d.lieu, d.exLieu, v.lieu));
    bloc.appendChild(champ("detail", d.detail, d.exDetail, v.detail));
    b.type = "button"; b.className = "lien retirer"; b.textContent = "Retirer";
    b.onclick = function () { zone.removeChild(bloc); change(); };
    bloc.appendChild(b);
    zone.appendChild(bloc);
    return bloc;
  }

  // --- Lire et remplir le formulaire ---------------------------------------
  function lire() {
    var d = {}, i, r = form.querySelector('input[name="concours"]:checked');
    for (i = 0; i < CHAMPS.length; i++) d[CHAMPS[i]] = form.elements[CHAMPS[i]].value;
    d.concours = r ? r.value : "";
    Object.keys(listes).forEach(function (nom) {
      d[nom] = [].map.call(listes[nom].children, function (bloc) {
        var e = {};
        [].forEach.call(bloc.querySelectorAll("input"), function (c) { e[c.getAttribute("data-cle")] = c.value; });
        return e;
      });
    });
    return d;
  }
  function remplir(d) {
    var i;
    for (i = 0; i < CHAMPS.length; i++) form.elements[CHAMPS[i]].value = d[CHAMPS[i]] || "";
    [].forEach.call(form.querySelectorAll('input[name="concours"]'), function (r) { r.checked = r.value === d.concours; });
    Object.keys(listes).forEach(function (nom) {
      var l = d[nom] && d[nom].length ? d[nom] : [], n = Math.max(l.length, d[nom] ? 0 : vides[nom]), j;
      listes[nom].textContent = "";
      for (j = 0; j < n; j++) ajouter(nom, l[j]);
    });
  }
  function commence(d) {
    if (CHAMPS.some(function (c) { return M.net(d[c]); })) return true;
    return Object.keys(listes).some(function (nom) { return d[nom].some(function (e) { return Object.keys(e).some(function (k) { return M.net(e[k]); }); }); });
  }

  // --- Aperçu ---------------------------------------------------------------
  function apercu() {
    var d = lire(), a = commence(d), page = M.composer(a ? d : EXEMPLE_CV);
    // Largeur fixe et assez basse : lisible à l'écran, inutilisable comme fichier à déposer.
    M.dessiner($("feuille"), page, 900, a ? "APERÇU" : "EXEMPLE");
    $("legende").textContent = !a ? "Exemple avec une élève inventée. Votre CV s’affichera ici dès que vous écrirez."
      : page.deborde ? "Votre CV dépasse une page. Raccourcissez une rubrique ou retirez la moins importante."
      : page.bas < 420 ? "Votre CV est encore court. Pensez à vos résultats, à vos langues, aux clubs et à l’aide que vous donnez autour de vous." : "Votre CV tient sur une page.";
    $("legende").className = a && page.deborde ? "petit alerte" : "petit doux";
    var nom = M.net(d.prenoms + " " + d.nom);
    var t = "Bonjour, voici la capture de mon paiement Wave de 1 000 F CFA pour le CV ENSEA." + (nom ? " Je m’appelle " + nom + "." : "");
    $("demander").href = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(t);
    // Sur iPhone, le CV payé attend qu'on l'enregistre. Il change ? Il faut un autre code, comme ailleurs.
    var pret = IPHONE && paye !== null && JSON.stringify(d) === paye;
    $("pret").hidden = !pret; $("achat").hidden = pret;
    return { donnees: d, page: page, commence: a, nom: nom };
  }
  function change() {
    clearTimeout(attente);
    attente = setTimeout(function () {
      var d = apercu();
      try { localStorage.setItem(CLE, JSON.stringify(d.donnees)); }
      catch (e) { $("etat-brouillon").textContent = "Ce navigateur ne garde pas le brouillon : finissez sans fermer la page."; }
    }, 200);
  }

  // --- Code et téléchargement ------------------------------------------------
  var REFUS = {
    nom: "Écrivez d’abord vos prénoms et votre nom : ils sont obligatoires sur le CV.",
    inconnu: "Ce code n’existe pas. Vérifiez chaque lettre.",
    bloque: "Ce code a été désactivé. Écrivez-nous sur WhatsApp.",
    epuise: "Ce code a déjà servi. Un code ne marche qu’une seule fois. Un problème ? Écrivez-nous sur WhatsApp."
  };
  // « Koné Awa » et « awa kone » sont la même personne.
  function nomSimple(nom) {
    var t = nom.toLowerCase();
    if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return t.replace(/[^a-z0-9]+/g, " ").replace(/^ | $/g, "").split(" ").sort().join(" ");
  }
  /** Rappelle avec "" si le code est accepté, sinon avec la phrase à afficher. */
  function utiliserCode(code, nom, cb) {
    var x = new XMLHttpRequest(), panne = "Connexion au serveur impossible. Vérifiez votre réseau et réessayez.";
    x.open("POST", (LOCAL ? "http://127.0.0.1:54321" : SUPABASE_URL) + "/rest/v1/rpc/utiliser_code_cv");
    x.setRequestHeader("Content-Type", "application/json");
    x.setRequestHeader("apikey", SUPABASE_KEY);
    x.timeout = 25000;
    x.onload = function () {
      var r = null;
      try { r = JSON.parse(x.responseText); } catch (e) {}
      if (x.status !== 200 || !r) return cb(panne);
      cb(r.ok ? "" : REFUS[r.raison] || panne);
    };
    x.onerror = x.ontimeout = function () { cb(panne); };
    x.send(JSON.stringify({ p_code: code, p_nom: nomSimple(nom) }));
  }
  // Les polices du PDF (36 Ko en tout) ne sont chargées qu'une fois, au premier téléchargement.
  var polices = null;
  function chargerPolices(cb) {
    if (polices) return cb(polices);
    var lues = {}, reste = 3, rate = false;
    function fini(ok) { if (!ok) rate = true; if (--reste) return; if (!rate) polices = lues; cb(polices); }
    ["n", "g", "t"].forEach(function (f) {
      var x = new XMLHttpRequest();
      x.open("GET", "fonts/cv/" + f + ".bin"); x.responseType = "arraybuffer";
      x.onload = function () { var ok = x.status === 200 && x.response; if (ok) lues[f] = new Uint8Array(x.response); fini(ok); };
      x.onerror = function () { fini(false); };
      x.send();
    });
  }
  function dire(texte, bien) { $("message").textContent = texte; $("message").className = "message" + (bien ? " bien" : ""); }
  function fichierDe(page, nom) {
    var base = nom.replace(/[œŒ]/g, "oe");
    if (base.normalize) base = base.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    var fichier = "CV-" + base.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".pdf";
    return { nom: fichier, blob: new Blob([M.pdf(page, "CV " + nom, polices)], { type: "application/pdf" }) };
  }
  function enregistrer(page, nom) {
    var f = fichierDe(page, nom);
    telecharger(f.blob, f.nom);
    return f.nom;
  }
  // Le CV déjà payé sur cette page : si le fichier n'est pas arrivé, le même se télécharge encore sans nouveau code.
  // Sur iPhone, l'affichage du PDF peut remplacer la page : l'onglet s'en souvient quand on revient en arrière.
  var paye = null, PAYE = "cv-paye";
  function retenir(contenu) {
    paye = contenu;
    if (IPHONE) try { sessionStorage.setItem(PAYE, contenu); } catch (e) {}
  }
  function direPret(texte, bien) { $("message-pret").textContent = texte; $("message-pret").className = "message" + (bien ? " bien" : ""); }
  $("enregistrer").onclick = function () {
    var e = apercu(), b = $("enregistrer");
    // Déjà chargées, sauf après un retour en arrière. Le menu Partager doit s'ouvrir dans l'élan de l'appui.
    if (!polices) return chargerPolices(function (ok) { direPret(ok ? "Appuyez encore une fois sur le bouton." : "Connexion trop faible. Réessayez."); });
    var f = fichierDe(e.page, e.nom), envoi;
    try { envoi = partager(navigator, new File([f.blob], f.nom, { type: "application/pdf" })); }
    catch (err) { envoi = Promise.resolve("impossible"); }
    b.disabled = true; direPret("");
    envoi.then(function (r) {
      b.disabled = false;
      if (r === "partage") direPret("Ouvrez l’app Fichiers et vérifiez que " + f.nom + " y est. Sinon, appuyez encore sur le bouton.", true);
      else if (r === "annule") direPret("Votre CV n’est pas encore enregistré. Appuyez encore sur le bouton.");
      else {
        direPret("Si votre CV s’affiche, appuyez sur Partager (le carré avec une flèche vers le haut), puis sur «\u00a0Enregistrer dans Fichiers\u00a0».");
        telecharger(f.blob, f.nom, true);
      }
    });
  };
  $("deblocage").onsubmit = function (ev) {
    ev.preventDefault();
    var e = apercu(), b = $("telecharger");
    if (!M.net(e.donnees.prenoms) || !M.net(e.donnees.nom)) return dire(REFUS.nom);
    if (e.page.deborde) return dire("Votre CV dépasse une page. Raccourcissez-le avant d’utiliser le code.");
    var contenu = JSON.stringify(e.donnees);
    if (contenu === paye) return dire("Téléchargé : " + enregistrer(e.page, e.nom), true);
    if (!M.net($("code").value)) { dire("Entrez le code reçu sur WhatsApp."); $("code").focus(); return; }
    if (!window.confirm("Votre code ne sert qu’une seule fois. Après le téléchargement, vous ne pourrez plus corriger ce CV avec ce code. Avez-vous bien tout relu ?")) return;
    b.disabled = true; dire("Vérification du code…", true);
    // Les polices d'abord : si le réseau coupe, le code n'est pas consommé.
    chargerPolices(function (ok) {
      if (!ok) { b.disabled = false; return dire("Connexion trop faible. Réessayez, votre code n’a pas été utilisé."); }
      utiliserCode($("code").value, e.nom, function (refus) {
        b.disabled = false;
        if (refus) return dire(refus);
        retenir(contenu);
        $("apres").hidden = false;
        if (!IPHONE) return dire("Téléchargé : " + enregistrer(e.page, e.nom), true);
        remplir(e.donnees); change(); // le CV payé, même si un champ a bougé pendant la vérification
        dire(""); apercu(); $("enregistrer").focus();
      });
    });
  };

  // --- Démarrage ---------------------------------------------------------------
  [].forEach.call(document.querySelectorAll("[data-liste]"), function (z) { listes[z.getAttribute("data-liste")] = z; });
  [].forEach.call(document.querySelectorAll("[data-ajout]"), function (b) {
    b.onclick = function () { ajouter(b.getAttribute("data-ajout")).querySelector("input").focus(); };
  });
  $("effacer").onclick = function () {
    if (!window.confirm("Effacer tout ce que vous avez écrit ?")) return;
    try { localStorage.removeItem(CLE); sessionStorage.removeItem(PAYE); } catch (e) {}
    direPret("");
    remplir({}); $("code").value = ""; dire(""); $("apres").hidden = true; apercu(); window.scrollTo(0, 0);
  };
  $("copier-numero").onclick = function () {
    var z = document.createElement("textarea"), ok = false;
    z.value = NUMERO; z.setAttribute("readonly", ""); z.style.position = "fixed"; z.style.opacity = "0";
    document.body.appendChild(z); z.select(); z.setSelectionRange(0, 20);
    try { ok = document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(z);
    $("copier-numero").textContent = ok ? "Numéro copié" : NUMERO;
  };
  // Dans TikTok, Instagram ou Facebook, les téléchargements sont bloqués : le dire avant de remplir.
  var ua = navigator.userAgent;
  var app = /musical_ly|bytedance|tiktok|trill/i.test(ua) ? "TikTok" : /instagram/i.test(ua) ? "Instagram"
    : /FBAN|FBAV|FB_IAB/.test(ua) ? "Facebook" : /; wv\)/.test(ua) ? "une application" : "";
  if (app) {
    $("dans-app-nom").textContent = app;
    $("dans-app").hidden = false;
    if (/android/i.test(ua)) {
      $("dans-app-ouvrir").href = "intent://" + location.host + location.pathname + "#Intent;scheme=https;package=com.android.chrome;end";
      $("dans-app-ouvrir").hidden = false;
    }
  }
  // Sur téléphone, la barre du bas disparaît quand l'aperçu est à l'écran.
  if ("IntersectionObserver" in window) new IntersectionObserver(function (l) { $("barre").classList.toggle("cachee", l[0].isIntersecting); }).observe($("apercu"));
  var garde = null;
  try { garde = JSON.parse(localStorage.getItem(CLE)); } catch (e) {}
  remplir(garde || {});
  form.addEventListener("input", change);
  form.addEventListener("change", change);
  form.onsubmit = function (ev) { ev.preventDefault(); };
  if (IPHONE) try { paye = sessionStorage.getItem(PAYE); } catch (e) {}
  apercu();
  if (!$("pret").hidden) { $("apres").hidden = false; chargerPolices(function () {}); }
  // L'aperçu est redessiné quand les polices du site sont arrivées.
  if (document.fonts && document.fonts.load) {
    Promise.all(["400 16px Inter", "600 16px Inter", '700 16px "Bricolage Grotesque"'].map(function (f) { return document.fonts.load(f); })).then(apercu, function () {});
  }
})();
