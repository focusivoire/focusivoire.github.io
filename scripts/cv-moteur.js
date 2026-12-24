/* Mise en page du CV : une seule description, dessinée soit dans l'aperçu (canvas),
   soit dans le PDF. Pas de bibliothèque, syntaxe ancienne exprès : beaucoup d'élèves
   ont un vieux téléphone. Rien n'est envoyé sur Internet par ce fichier. */
export const MoteurCV = (function () {

  // Mesures des polices du site (fonts/cv/*.bin, codage WinAnsi à partir de 32) :
  // n = Inter normal, g = Inter demi-gras, t = Bricolage gras (le nom).
  var POLICES = {
    n: { l: [281,288,466,633,642,982,644,300,365,365,501,662,288,460,288,360,631,407,610,618,646,593,620,566,619,620,288,302,662,662,662,511,966,690,654,730,722,601,590,746,743,269,571,672,565,903,753,765,639,765,644,642,646,744,690,985,682,679,629,365,360,365,471,456,323,562,612,571,612,583,370,613,591,242,242,549,242,876,591,600,612,612,376,528,327,591,562,818,546,562,552,426,333,426,662,0,667,0,241,0,421,864,0,0,413,0,0,384,1005,0,0,0,0,261,261,440,440,562,500,1000,505,611,0,384,1000,0,0,0,281,288,571,611,725,550,270,568,591,914,454,583,662,0,666,478,456,662,442,446,323,586,603,288,268,304,482,583,802,847,882,511,690,690,690,690,690,690,994,730,601,601,601,601,269,269,269,269,735,753,765,765,765,765,765,662,765,744,744,744,744,679,636,616,562,562,562,562,562,562,917,571,583,583,583,583,242,242,242,242,583,591,600,600,600,600,600,662,600,591,591,591,591,562,612,562], asc: 969, desc: -241, cap: 728, boite: [-195,-234,1000,997] },
    g: { l: [252,321,523,644,650,1004,663,326,373,373,540,673,319,465,319,379,660,423,623,636,666,612,640,576,640,640,319,329,673,673,673,543,999,728,659,737,722,605,588,749,746,277,580,703,565,922,759,769,645,773,652,650,660,736,728,1020,720,713,652,373,379,373,481,469,351,574,624,583,624,591,389,625,612,262,262,569,262,900,612,609,624,624,397,549,353,612,587,839,569,588,566,455,359,455,673,0,679,0,272,0,480,956,0,0,444,0,0,416,1014,0,0,0,0,294,294,507,501,503,500,1000,503,630,0,416,992,0,0,0,252,321,583,629,749,563,316,568,612,914,460,634,673,0,664,452,458,673,454,463,351,614,600,319,332,324,487,634,831,870,907,543,728,728,728,728,728,728,1013,737,605,605,605,605,277,277,277,277,751,759,769,769,769,769,769,673,769,736,736,736,736,713,658,644,574,574,574,574,574,574,913,583,591,591,591,591,262,262,262,262,594,612,609,609,609,609,609,673,609,612,612,612,612,588,624,588], asc: 969, desc: -241, cap: 728, boite: [-195,-234,1000,995] },
    t: { l: [231,291,360,626,641,977,755,177,321,316,436,528,196,352,233,361,665,347,603,606,623,610,657,509,656,652,244,220,528,528,528,421,987,698,683,680,700,621,593,721,723,294,374,687,509,939,776,722,646,723,678,652,570,728,674,986,697,641,570,324,357,319,572,555,283,586,638,565,638,581,398,601,631,277,281,590,274,946,631,609,638,638,434,544,397,622,572,863,569,602,525,349,271,342,528,0,745,0,196,0,390,765,0,0,368,0,0,242,997,0,0,0,0,204,204,399,399,327,537,803,382,1005,0,237,964,0,0,0,231,291,565,718,0,629,271,567,387,959,430,463,528,0,686,338,359,528,431,420,283,639,698,233,299,259,423,463,938,940,1084,418,698,698,698,698,698,698,953,680,621,621,621,621,294,294,294,294,748,776,722,722,722,722,722,528,731,728,728,728,728,641,646,682,586,586,586,586,586,586,927,565,581,581,581,581,277,277,277,277,612,631,609,609,609,609,609,528,609,622,622,622,622,602,638,602], asc: 930, desc: -270, cap: 660, boite: [-111,-234,1051,912] }
  };
  var FAMILLES = { n: ["400", "Inter"], g: ["600", "Inter"], t: ["700", '"Bricolage Grotesque"'] };
  var TAILLES = { n: 17704, g: 17820, t: 18720 }; // taille de chaque police une fois décompressée

  var PAGE_L = 595.28, PAGE_H = 841.89;
  var ENCRE = [0.09, 0.12, 0.11], GRIS = [0.36, 0.41, 0.39], VERT = [0.02, 0.36, 0.23], TRAIT = [0.80, 0.84, 0.82];

  // Caractères de 0x80 à 0x9F en WinAnsi, sauf ceux que les polices n'ont pas.
  var SPECIAUX = { "€": 128, "‚": 130, "„": 132, "…": 133, "ˆ": 136, "‹": 139, "Œ": 140, "‘": 145, "’": 146, "“": 147,
    "”": 148, "•": 149, "–": 150, "—": 151, "˜": 152, "™": 153, "›": 155, "œ": 156 };
  var PROCHES = { "ɔ": "o", "Ɔ": "O", "ɛ": "e", "Ɛ": "E", "ŋ": "n", "Ŋ": "N", "\u202f": " ", "\u00a0": " ", "\u2009": " ", "\u2011": "-", "\u2212": "-", "ʼ": "’", "'": "’" };

  /** Texte -> octets WinAnsi. Un caractère inconnu est remplacé par sa lettre de base, ou retiré. */
  function octets(texte) {
    var res = [], t = String(texte == null ? "" : texte), i, j, c, code, base;
    if (t.normalize) t = t.normalize("NFC");
    for (i = 0; i < t.length; i++) {
      c = PROCHES[t.charAt(i)] || t.charAt(i);
      code = c.charCodeAt(0);
      if (code === 9 || code === 10 || code === 13) code = 32;
      if ((code >= 32 && code < 127) || (code >= 160 && code < 256 && code !== 164 && code !== 173)) { res.push(code); continue; }
      if (SPECIAUX[c]) { res.push(SPECIAUX[c]); continue; }
      base = c.normalize ? c.normalize("NFD") : "";
      for (j = 0; j < base.length; j++) if (base.charCodeAt(j) >= 32 && base.charCodeAt(j) < 127) res.push(base.charCodeAt(j));
    }
    return res;
  }

  function largeur(texte, taille, police, espace) {
    var o = octets(texte), table = POLICES[police || "n"].l, total = 0, i;
    for (i = 0; i < o.length; i++) total += table[o[i] - 32] || 0;
    return total * taille / 1000 + (espace || 0) * o.length;
  }

  function net(v) { return String(v == null ? "" : v).replace(/\s+/g, " ").replace(/^ | $/g, ""); }

  /** Coupe un texte en lignes ; un mot trop long (adresse, lien) est coupé aussi. */
  function lignes(texte, max, taille, police) {
    var mots = net(texte).split(" "), res = [], ligne = "", i, essai, mot, n;
    for (i = 0; i < mots.length; i++) {
      mot = mots[i];
      essai = ligne ? ligne + " " + mot : mot;
      if (largeur(essai, taille, police) <= max) { ligne = essai; continue; }
      if (ligne) res.push(ligne);
      while (largeur(mot, taille, police) > max) {
        n = mot.length - 1;
        while (n > 1 && largeur(mot.slice(0, n), taille, police) > max) n--;
        res.push(mot.slice(0, n));
        mot = mot.slice(n);
      }
      ligne = mot;
    }
    if (ligne) res.push(ligne);
    return res;
  }

  function pleines(liste) {
    return (liste || []).filter(function (e) { return net(e.quand) || net(e.titre) || net(e.lieu) || net(e.detail); });
  }
  function nomComplet(d) { return net(net(d.prenoms) + " " + net(d.nom).toUpperCase()); }
  var BUTS = { AS: ["Concours d’Analyste Statisticien (AS)", "ENSEA, session 2027"], ISE: ["Concours d’Ingénieur Statisticien Économiste (ISE)", "ENSEA, session 2027"] };

  /** Crayon : garde les opérations et la hauteur courante. */
  function crayon(k) {
    var c = { ops: [], y: 0, k: k };
    c.texte = function (t, x, y, s, f, coul, opt) {
      opt = opt || {};
      if (opt.droite) x -= largeur(t, s, f, opt.ls);
      c.ops.push({ t: t, x: x, y: y, s: s, f: f, c: coul || ENCRE, ls: opt.ls || 0 });
    };
    c.boite = function (x, y, l, h, coul) { c.ops.push({ r: true, x: x, y: y, l: l, h: h, c: coul }); };
    c.bloc = function (t, x, max, s, f, coul, inter) {
      if (!net(t)) return;
      lignes(t, max, s, f).forEach(function (l) { c.y += inter; c.texte(l, x, c.y, s, f, coul); });
    };
    /** Une entrée : titre en demi-gras, date à droite sur la même ligne. */
    c.entree = function (e, x, l) {
      var q = net(e.quand), s = 10 * k, i = 14.2 * k, lq = 0, ql, dep = c.y;
      if (q) {
        ql = lignes(q, 110 * k, 9.4 * k, "n");
        ql.forEach(function (t, n) { lq = Math.max(lq, largeur(t, 9.4 * k, "n")); c.texte(t, x + l, dep + i * (n + 1), 9.4 * k, "n", GRIS, { droite: true }); });
      }
      c.bloc(e.titre, x, l - (lq ? lq + 14 : 0), 10.4 * k, "g", ENCRE, i);
      c.bloc(e.lieu, x, l - (net(e.titre) ? 0 : lq ? lq + 14 : 0), s, "n", ENCRE, i);
      c.bloc(e.detail, x, l - (net(e.titre) || net(e.lieu) ? 0 : lq ? lq + 14 : 0), s, "n", GRIS, i);
      if (ql) c.y = Math.max(c.y, dep + i * ql.length);
    };
    return c;
  }

  function sections(d) {
    var r = [], comp = [["Matières fortes", d.matieres], ["Langues", d.langues], ["Informatique", d.informatique]].filter(function (p) { return net(p[1]); });
    [["Formation", d.formation], ["Résultats et distinctions", d.resultats], ["Expériences et engagements", d.experiences]].forEach(function (s) {
      var l = pleines(s[1]);
      if (l.length) r.push({ nom: s[0], entrees: l });
    });
    if (comp.length) r.push({ nom: "Compétences", couples: comp });
    if (net(d.loisirs)) r.push({ nom: "Centres d’intérêt", libre: d.loisirs });
    return r;
  }
  function contenu(c, s, x, l, air) {
    var k = c.k, i = 14.2 * k, dep;
    if (s.entrees) s.entrees.forEach(function (e, n) { if (n) c.y += 7 * k * air; c.entree(e, x, l); });
    if (s.couples) s.couples.forEach(function (p, n) {
      if (n) c.y += 4 * k * air;
      dep = c.y;
      c.texte(p[0], x, c.y + i, 10 * k, "g", ENCRE);
      c.bloc(p[1], x + 96 * k, l - 96 * k, 10 * k, "n", ENCRE, i);
      c.y = Math.max(c.y, dep + i);
    });
    if (s.libre) c.bloc(s.libre, x, l, 10 * k, "n", ENCRE, i);
  }
  function identite(d) {
    return [net(d.telephone), net(d.email), net(d.ville)].filter(Boolean)
      .concat([net(d.naissance) ? "Naissance : " + net(d.naissance) : "", net(d.nationalite) ? "Nationalité : " + net(d.nationalite) : ""].filter(Boolean));
  }
  /** Le nom, le plus grand possible sans dépasser ; coupé en deux lignes s'il est très long. */
  function nom(c, d, x, max, grand, coul) {
    var t = nomComplet(d), s = grand;
    if (!t) return;
    while (s > grand * 0.72 && largeur(t, s, "t") > max) s -= 0.5;
    c.bloc(t, x, max, s, "t", coul, s * 1.08);
  }

  /** Intitulés dans la marge, filets fins, tout sur blanc : lisible et économe à l'impression. */
  function mettreEnPage(d, k, air) {
    var c = crayon(k), M = 54, L = PAGE_L - 2 * M, COL = 132, but = BUTS[d.concours], ids = identite(d), lid = 0, hy;
    ids.forEach(function (t) { lid = Math.max(lid, Math.min(200, largeur(t, 9.2 * k, "n"))); });
    c.y = 48;
    nom(c, d, M, L - (lid ? lid + 24 : 0), 31 * k, ENCRE);
    if (but) { c.y += 6 * k; c.bloc(but[0], M, L - (lid ? lid + 24 : 0), 11 * k, "g", VERT, 15 * k); c.bloc(but[1], M, L - lid - 24, 10 * k, "n", GRIS, 14 * k); }
    hy = 57;
    ids.forEach(function (t) { lignes(t, 200, 9.2 * k, "n").forEach(function (l) { hy += 13.6 * k; c.texte(l, PAGE_L - M, hy, 9.2 * k, "n", GRIS, { droite: true }); }); });
    c.y = Math.max(c.y, hy) + 17 * k * air;
    sections(d).forEach(function (s, n) {
      var dep;
      if (n) c.y += 15 * k * air;
      c.boite(M, c.y, L, n ? 0.6 : 1.4, n ? TRAIT : VERT);
      c.y += 7 * k * air;
      dep = c.y;
      c.bloc(s.nom, M, COL - 18, 10 * k, "g", VERT, 14.2 * k);
      var bas = c.y;
      c.y = dep;
      contenu(c, s, M + COL, L - COL, air);
      c.y = Math.max(c.y, bas);
    });
    return c;
  }

  /** Une page, toujours : CV court = plus d'air ; CV long = on resserre ; sinon on signale. */
  function composer(d) {
    var essais = [[1.08, 1.7], [1.08, 1.45], [1.06, 1.25], [1.03, 1.1], [1, 1], [0.97, 0.95], [0.94, 0.9], [0.91, 0.85], [0.88, 0.8], [0.86, 0.7]], i, c;
    for (i = 0; i < essais.length; i++) {
      c = mettreEnPage(d, essais[i][0], essais[i][1]);
      if (c.y <= PAGE_H - 50) return { ops: c.ops, deborde: false, bas: c.y, echelle: essais[i][0] };
    }
    return { ops: c.ops, deborde: true, bas: c.y, echelle: 0 };
  }

  function rgb(c) { return "rgb(" + Math.round(c[0] * 255) + "," + Math.round(c[1] * 255) + "," + Math.round(c[2] * 255) + ")"; }
  function visible(t) { return String(t).replace(/'/g, "’"); }

  /** Dessine la page dans un canvas. `marque` est écrite en travers, dans l'image elle-même. */
  function dessiner(canvas, page, pixels, marque) {
    var z = pixels / PAGE_L, ctx = canvas.getContext("2d"), i, o, t, vraie, voulue;
    canvas.width = Math.round(pixels);
    canvas.height = Math.round(PAGE_H * z);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = "alphabetic";
    for (i = 0; i < page.ops.length; i++) {
      o = page.ops[i];
      ctx.fillStyle = rgb(o.c);
      if (o.r) { ctx.fillRect(o.x * z, o.y * z, o.l * z, Math.max(1, o.h * z)); continue; }
      t = visible(o.t);
      ctx.save();
      ctx.font = FAMILLES[o.f][0] + " " + (o.s * z) + "px " + FAMILLES[o.f][1] + ", Helvetica, Arial, sans-serif";
      vraie = ctx.measureText(t).width;
      voulue = largeur(o.t, o.s, o.f, o.ls) * z;
      ctx.translate(o.x * z, o.y * z);
      if (vraie) ctx.scale(voulue / vraie, 1); // même largeur que dans le PDF, même si la police n'est pas chargée
      ctx.fillText(t, 0, 0);
      ctx.restore();
    }
    if (!marque) return;
    ctx.font = "bold " + (46 * z) + "px Helvetica, Arial, sans-serif";
    ctx.fillStyle = "rgba(150,60,0,.17)";
    ctx.textAlign = "center";
    for (i = 0; i < 5; i++) {
      ctx.save();
      ctx.translate(PAGE_L * z * (i % 2 ? 0.62 : 0.4), PAGE_H * z * (0.13 + i * 0.19));
      ctx.rotate(-0.42);
      ctx.fillText(marque, 0, 0);
      ctx.restore();
    }
  }

  function nb(v) { return (Math.round(v * 100) / 100).toString(); }
  function chaine(texte) {
    var o = octets(texte), s = "", i, c;
    for (i = 0; i < o.length; i++) {
      c = String.fromCharCode(o[i]);
      s += c === "(" || c === ")" || c === "\\" ? "\\" + c : c;
    }
    return "(" + s + ")";
  }
  function unicode(texte) {
    var s = "FEFF", i, h;
    for (i = 0; i < texte.length; i++) { h = texte.charCodeAt(i).toString(16).toUpperCase(); s += "0000".slice(h.length) + h; }
    return "<" + s + ">";
  }

  /** Le fichier PDF, en octets. `fichiers` = { n, g, t } : contenu de fonts/cv/*.bin (Uint8Array). */
  function pdf(page, titreDoc, fichiers) {
    var flux = "", morceaux = [], taille = 0, positions = [], num = 0, i, o, debut, fin, sortie, p;
    var noms = { n: "Inter-Regular", g: "Inter-SemiBold", t: "Bricolage-Bold" };
    function ecrire(v) {
      if (typeof v === "string") { var u = new Uint8Array(v.length), j; for (j = 0; j < v.length; j++) u[j] = v.charCodeAt(j) & 255; v = u; }
      morceaux.push(v); taille += v.length;
    }
    function objet(texte, octetsFlux) {
      positions.push(taille); num++;
      ecrire(num + " 0 obj\n" + texte + "\n");
      if (octetsFlux) { ecrire("stream\n"); ecrire(octetsFlux); ecrire("\nendstream\n"); }
      ecrire("endobj\n");
    }
    for (i = 0; i < page.ops.length; i++) {
      o = page.ops[i];
      flux += nb(o.c[0]) + " " + nb(o.c[1]) + " " + nb(o.c[2]) + " rg ";
      if (o.r) flux += nb(o.x) + " " + nb(PAGE_H - o.y - o.h) + " " + nb(o.l) + " " + nb(o.h) + " re f\n";
      else flux += "BT /" + o.f + " " + nb(o.s) + " Tf " + nb(o.ls) + " Tc " + nb(o.x) + " " + nb(PAGE_H - o.y) + " Td " + chaine(o.t) + " Tj ET\n";
    }
    ecrire("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
    objet("<< /Type /Catalog /Pages 2 0 R /Lang (fr) >>");
    objet("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
    objet("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + PAGE_L + " " + PAGE_H + "] /Resources << /Font << /n 6 0 R /g 9 0 R /t 12 0 R >> >> /Contents 4 0 R >>");
    objet("<< /Length " + flux.length + " >>", flux);
    objet("<< /Title " + unicode(titreDoc) + " /Creator (FocusIvoire) >>");
    ["n", "g", "t"].forEach(function (f) {
      var m = POLICES[f], n = num;
      objet("<< /Type /Font /Subtype /TrueType /BaseFont /FOCUSI+" + noms[f] + " /Encoding /WinAnsiEncoding /FirstChar 32 /LastChar 255 /Widths [" + m.l.join(" ") + "] /FontDescriptor " + (n + 2) + " 0 R >>");
      objet("<< /Type /FontDescriptor /FontName /FOCUSI+" + noms[f] + " /Flags 32 /FontBBox [" + m.boite.join(" ") + "] /ItalicAngle 0 /Ascent " + m.asc + " /Descent " + m.desc + " /CapHeight " + m.cap + " /StemV 90 /FontFile2 " + (n + 3) + " 0 R >>");
      objet("<< /Length " + fichiers[f].length + " /Length1 " + TAILLES[f] + " /Filter /FlateDecode >>", fichiers[f]);
    });
    debut = taille;
    fin = "xref\n0 " + (num + 1) + "\n0000000000 65535 f \n";
    for (i = 0; i < positions.length; i++) fin += ("0000000000" + positions[i]).slice(-10) + " 00000 n \n";
    ecrire(fin + "trailer\n<< /Size " + (num + 1) + " /Root 1 0 R /Info 5 0 R >>\nstartxref\n" + debut + "\n%%EOF\n");
    sortie = new Uint8Array(taille);
    for (i = 0, p = 0; i < morceaux.length; i++) { sortie.set(morceaux[i], p); p += morceaux[i].length; }
    return sortie;
  }

  return { composer: composer, dessiner: dessiner, pdf: pdf, largeur: largeur, net: net };
})();
