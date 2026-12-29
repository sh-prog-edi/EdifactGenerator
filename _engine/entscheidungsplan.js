// entscheidungsplan.js - Prozessablauf-Entscheidungsplan als SVG (global EdiEntscheidungsplan).
//
// Zwei Quellen, ein Bild: der Ablauf einer Prozesskette (EdiProzesskette.ablaufgraph) und ein einzelner
// Entscheidungsbaum aus ebd-pfade.js. Beide werden zu einem Plan aus Kästen und Pfeilen:
//   { knoten: [{ id, art, text, zusatz, rolle, stand, tipp, ebd }], kanten: [{ von, nach, text, stand }] }
//   art:   start | frage | schritt | gut | schlecht | ende | zurueck (Verweis auf einen Prüfschritt weiter oben)
//   stand: "fertig" (gegangener Weg) | "aktuell" | "fern" (von hier nicht mehr erreichbar) | "" (noch möglich)
//
//   kette(graph) / baum(ebdDaten, codes, weg) -> Plan;   zeichne(plan, { export, titel }) -> { svg, breite, hoehe }
// Anordnung: Ebenen von oben nach unten, kein fremdes Zeichenprogramm. Ein Ende neben einer weiterführenden Frage
// steht rechts daneben. Farben stehen hier, damit ein gespeichertes Bild ohne die Seite gleich aussieht.
(function (global) {
  "use strict";
  var Grund = global.EdiGrund || (typeof require === "function" ? require("./grundlagen.js") : null);
  function esc(s) { return Grund.esc(s); }
  var ZEILE = 16, SPALTE = 26, LUECKE = 19;
  // Name -> [Variable der Seite, Farbe im gespeicherten Bild]
  var FARBEN = { text: ["--text", "#2a3138"], leise: ["--muted", "#5f6b78"], flaeche: ["--panel", "#ffffff"], akzent: ["--accent-bg", "#e3eef4"],
    kopf: ["--heading", "#004b6c"], gut: ["--ok", "#1a7f37"], gutbg: ["--ok-bg", "#e6f5ea"], schlecht: ["--warn", "#a94442"], schlechtbg: ["--warn-bg", "#f2dede"],
    LFN: ["--r-LFN", "#0f6e84"], NB: ["--r-NB", "#6a4c9c"], LFA: ["--r-LFA", "#a35200"], LFZ: ["--r-LFZ", "#6b7280"], EG: ["--r-EG", "#2f7d3b"], MSB: ["--r-MSB", "#9c3a5f"], MSBZ: ["--r-MSBZ", "#6b7280"], UENB: ["--r-UENB", "#a35200"], WMSB: ["--r-WMSB", "#7a5c00"], MSBG: ["--r-WMSB", "#7a5c00"], GMSB: ["--r-WMSB", "#7a5c00"], MSBM: ["--r-WMSB", "#7a5c00"], MELD: ["--r-LFZ", "#6b7280"], ESA: ["--r-EG", "#2f7d3b"], MSBN: ["--r-MSB", "#9c3a5f"], MSBA: ["--r-LFA", "#a35200"] };
  var STIL = ".plan text{font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12.5px;fill:{text}}"
    + ".plan .z{font-size:11px;fill:{leise}}.plan .fett{font-weight:700}"
    + ".plan .form{fill:{flaeche};stroke:{leise};stroke-width:1.4}.plan .schritt .form,.plan .start .form{fill:{akzent}}"
    + ".plan .gut .form{fill:{gutbg};stroke:{gut}}.plan .schlecht .form{fill:{schlechtbg};stroke:{schlecht}}"
    + ".plan .zurueck .form{stroke-dasharray:4 3}"
    + ["LFN", "NB", "LFA", "LFZ", "EG", "MSB", "MSBZ", "UENB", "WMSB", "MSBG", "GMSB", "MSBN", "MSBA", "MSBM", "MELD", "ESA"].map(function (r) { return ".plan ." + r + " .form{stroke:{" + r + "}}.plan ." + r + " .r{fill:{" + r + "};font-weight:700}"; }).join("")
    + ".plan .linie{fill:none;stroke:{leise};stroke-width:1.3}.plan .spitze{fill:{leise}}.plan .schild{fill:{flaeche}}"
    + ".plan .fertig .linie{stroke:{gut};stroke-width:2.6}.plan .fertig .spitze{fill:{gut}}.plan .k.fertig .form{stroke:{gut};stroke-width:2.6}"
    + ".plan .fertig .schild+text{font-weight:600}"
    + ".plan .k.aktuell .form{fill:{akzent};stroke-width:3.4}.plan .jetzt path{fill:{kopf}}.plan .jetzt text{fill:{flaeche};font-weight:700}"
    + ".plan .fern{opacity:.38}.plan .haken{fill:none;stroke:{gut};stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}"
    + ".plan .k[data-ebd]{cursor:pointer;outline:none}.plan .k[data-ebd]:hover .form,.plan .k[data-ebd]:focus-visible .form{stroke:{kopf};stroke-width:3}"
    + ".plan .titel{font-size:19px;font-weight:700;fill:{kopf}}.plan .unter{font-size:13px;fill:{leise}}";
  function stil(fest) { return STIL.replace(/\{(\w+)\}/g, function (g, n) { return fest ? FARBEN[n][1] : "var(" + FARBEN[n][0] + "," + FARBEN[n][1] + ")"; }); }

  // ---- Text ----------------------------------------------------------------
  // Zeichenbreite geschätzt (Mittelwert der Systemschriften), damit das Bild ohne Messung im Browser entsteht
  function breite(text, groesse) {
    var b = 0;
    for (var i = 0; i < text.length; i++) b += /[ilj.,;:|!()\[\]\/ft-]/.test(text[i]) ? 0.34 : /[mwMW%≥≤]/.test(text[i]) ? 0.9 : /[A-ZÄÖÜ0-9]/.test(text[i]) ? 0.64 : 0.54;
    return b * groesse;
  }
  function umbruch(text, platz, groesse) {
    var zeilen = [""];
    String(text).split(/\s+/).forEach(function (w) {
      // Überlange Wörter (Segmentangaben ohne Leerzeichen) teilen, statt über den Rand zu schreiben
      while (breite(w, groesse) > platz) {
        var n = w.length - 1;
        while (n > 1 && breite(w.slice(0, n), groesse) > platz) n--;
        if (zeilen[zeilen.length - 1]) zeilen.push("");
        zeilen[zeilen.length - 1] = w.slice(0, n); zeilen.push(""); w = w.slice(n);
      }
      var z = zeilen[zeilen.length - 1], neu = z ? z + " " + w : w;
      if (z && breite(neu, groesse) > platz) zeilen.push(w); else zeilen[zeilen.length - 1] = neu;
    });
    return zeilen.filter(function (z, i) { return z || !i; });
  }
  function kuerze(zeilen, n) {
    return zeilen.length <= n ? zeilen : zeilen.slice(0, n - 1).concat(zeilen[n - 1].replace(/\s*\S*$/, "") + " …"); }

  // ---- Pläne ---------------------------------------------------------------
  // Ablaufgraph einer Prozesskette
  function kette(graph) {
    var knoten = [{ id: "start", art: "start", text: "Start", stand: graph.weg ? "fertig" : "" }];
    graph.knoten.forEach(function (k) {
      if (k.schluss) return knoten.push({ id: k.id, art: k.gut ? "gut" : "schlecht", text: k.schluss, stand: k.stand });
      var a = k.aufgabe, frage = graph.kanten.filter(function (x) { return x.von === k.id; }).some(function (x, i, alle) { return x.option !== alle[0].option; });
      var ebd = (a.baeume || a.optionen.reduce(function (l, o) { return l.concat((o.pruefung || []).slice(0, 1)); }, [])).map(function (b) { return b.ebd; })
        .filter(function (e, i, l) { return l.indexOf(e) === i; });
      knoten.push({ id: k.id, art: frage ? "frage" : "schritt", rolle: k.rollen[0], rollentext: k.rollen.map(function (r) { return (graph.kurz || {})[r] || r; }).join(" oder "), text: a.titel, stand: k.stand, ebd: ebd[ebd.length - 1],
        zusatz: ebd.length ? "Prüfschritte: " + ebd.join(" und ") : "", tipp: a.hinweis || "" });
    });
    var kanten = [{ von: "start", nach: graph.anfang, text: [], stand: graph.weg ? "fertig" : "" }];
    graph.kanten.forEach(function (x) {
      var zeilen = umbruch(x.option.text, 170, 12.5);
      if (x.wenn) zeilen = zeilen.concat(umbruch("[" + x.wenn + "]", 170, 12.5));
      if (x.option.nachrichten.length) zeilen = zeilen.concat(umbruch(x.option.nachrichten.map(function (p) { return p.split("_")[0]; }).join(", "), 170, 12.5));
      var je = x.option.codeJe || {}, anders = Object.keys(je), codes = x.codes.join(", ");
      if (anders.length) codes = anders.map(function (p) { return p + ": " + je[p]; }).join(", ") + ", sonst " + codes;
      if (codes) zeilen = zeilen.concat(umbruch("(" + codes + ")", 170, 12.5));
      kanten.push({ von: x.von, nach: x.nach, text: zeilen, stand: x.stand });
    });
    return { knoten: knoten, kanten: kanten };
  }

  // Entscheidungsbaum. codes: { Code: { cluster, text } }, weg: { schritte: [{ nr, antwort }], offen } oder null
  function baum(daten, codes, weg) {
    var V = daten.verzweigungen, nummern = Object.keys(daten.schritte), ziel = {}, knoten = [], kanten = [], stand = {}, tiefe = {};
    nummern.forEach(function (n) { (V[n] || []).forEach(function (z) { if (z[1] !== n) ziel[z[1]] = true; }); });
    var anfang = nummern.find(function (n) { return !ziel[n]; }) || nummern[0];
    // Rücksprünge erkennen (Tiefensuche): Sie werden ein Verweis statt eines Pfeils quer durch das Bild
    var zurueck = {}, lauf = [[anfang, 0]];
    tiefe[anfang] = 1;
    while (lauf.length) {
      var l = lauf[lauf.length - 1], z = (V[l[0]] || [])[l[1]++];
      if (!z) { tiefe[l[0]] = 2; lauf.pop(); }
      else if (daten.schritte[z[1]] !== undefined) {
        if (tiefe[z[1]] === 1) zurueck[l[0] + ">" + z[1]] = true;
        else if (!tiefe[z[1]]) { tiefe[z[1]] = 1; lauf.push([z[1], 0]); }
      }
    }
    var gegangen = {};
    if (weg) weg.schritte.forEach(function (s) { gegangen[s.nr] = s.antwort; });
    if (weg) {
      // Was von hier aus noch erreichbar ist
      var offen = weg.offen ? [weg.offen] : [];
      while (offen.length) { var n = offen.pop(); if (stand[n] !== undefined) continue; stand[n] = ""; (V[n] || []).forEach(function (x) { offen.push(x[1]); }); }
    }
    var standVon = function (n) { return !weg ? "" : n === weg.offen ? "aktuell" : n in gegangen ? "fertig" : stand[n] === undefined ? "fern" : ""; };
    knoten.push({ id: "start", art: "start", text: "Start", stand: weg ? "fertig" : "" });
    kanten.push({ von: "start", nach: anfang, text: [], stand: weg ? "fertig" : "" });
    nummern.filter(function (n) { return tiefe[n]; }).forEach(function (n) {
      var frage = daten.schritte[n].split(/\s+Hinweis:\s*/), hier = standVon(n);
      knoten.push({ id: n, art: "frage", nr: n, text: frage[0], stand: hier, tipp: frage.length > 1 ? "Hinweis: " + frage.slice(1).join(" ") : "" });
      var gruppen = [];
      (V[n] || []).forEach(function (z) {
        var g = gruppen.find(function (x) { return x.antwort === z[0] && x.nach === z[1]; });
        if (!g) gruppen.push(g = { antwort: z[0], nach: z[1], codes: [] });
        if (z[2]) g.codes.push(z[2]);
      });
      gruppen.forEach(function (g, i) {
        var s = hier === "fertig" ? (gegangen[n] === g.antwort ? "fertig" : "fern") : hier === "aktuell" ? "" : hier, id = g.nach, text = [g.antwort ? "ja" : "nein"];
        var klartext = g.codes.map(function (c) { var x = (codes || {})[c] || {}; return c + ": " + (x.text || x.cluster || ""); }).join("\n");
        if (daten.schritte[g.nach] === undefined || zurueck[n + ">" + g.nach]) {
          id = n + "/" + i;
          var erster = (codes || {})[g.codes[0]] || {}, rueck = daten.schritte[g.nach] !== undefined;
          knoten.push({ id: id, stand: s, tipp: klartext, art: rueck ? "zurueck" : /^Zustimmung/.test(erster.cluster) ? "gut" : /^Ablehnung/.test(erster.cluster) ? "schlecht" : "ende",
            kopf: rueck ? "" : g.codes.join(" oder "), text: rueck ? "zurück zu " + g.nach : g.codes.length === 1 ? erster.text || erster.cluster || "" : g.codes.length ? "" : "Ende ohne Code" });
        }
        if (id === g.nach || zurueck[n + ">" + g.nach]) text = text.concat(g.codes.length ? [g.codes.join(" oder ")] : []);
        kanten.push({ von: n, nach: id, text: text, stand: s, tipp: klartext });
      });
    });
    return { knoten: knoten, kanten: kanten };
  }

  // ---- Anordnung -----------------------------------------------------------
  // Größe und Zeilen eines Kastens: [Klasse, Text] je Zeile
  function messe(k) {
    var n = k.text.length, innen = k.art === "start" ? 50 : k.art === "frage" || k.art === "schritt" ? (n > 260 ? 360 : n > 110 ? 270 : 206) : k.art === "zurueck" ? 84 : 150;
    var z = [];
    if (k.kopf) umbruch(k.kopf, innen, 13.5).forEach(function (t) { z.push(["fett", t]); });
    if (k.rolle) z.push(["r", k.rollentext]);
    if (k.nr) z.push(["z fett", k.nr]);
    if (k.text) {
      var t = umbruch(k.text, innen, 12.7);
      (k.kopf ? kuerze(t, 4) : t).forEach(function (x) { z.push(["", x]); });
    }
    if (k.zusatz) z.push(["z", k.zusatz]);
    k.zeilen = z;
    k.w = Math.max(innen, k.zusatz ? breite(k.zusatz, 11) : 0) + (k.art === "frage" ? 44 : 22);
    k.h = z.length * ZEILE + 14;
  }
  // Positionen mit Mindestabstand, möglichst nah an den Wünschen (kleinste Quadrate, benachbarte Blöcke zusammenfassen)
  function ruecke(reihe, wunsch, gewicht) {
    var c = 0, bloecke = [];
    reihe.forEach(function (k, i) {
      if (i) c += reihe[i - 1].r + SPALTE + k.l;
      k.c = c;
      var b = { s: (wunsch[i] - c) * gewicht[i], g: gewicht[i], n: 1 };
      bloecke.push(b);
      while (bloecke.length > 1 && bloecke[bloecke.length - 2].s / bloecke[bloecke.length - 2].g >= b.s / b.g) {
        bloecke.pop(); var a = bloecke[bloecke.length - 1]; a.s += b.s; a.g += b.g; a.n += b.n; b = a;
      }
    });
    var i = 0;
    bloecke.forEach(function (b) { for (var j = 0; j < b.n; j++, i++) reihe[i].x = b.s / b.g + reihe[i].c; });
  }

  function ordne(plan) {
    var nach = {}, K = {}, knoten = plan.knoten.map(function (k) { return Object.assign({}, k); });
    knoten.forEach(function (k) { K[k.id] = k; k.aus = []; k.ein = []; messe(k); });
    var kanten = plan.kanten.map(function (e) { var x = Object.assign({}, e, { a: K[e.von], b: K[e.nach] }); x.a.aus.push(x); x.b.ein.push(x); return x; });
    // Ein Ende neben einer weiterführenden Frage: rechts neben den Kasten, wenn die Beschriftung in eine Zeile passt
    knoten.forEach(function (k) {
      var enden = k.aus.filter(function (e) { return !e.b.aus.length && e.b.ein.length === 1 && e.text.length === 1; });
      if (k.art === "frage" && enden.length && k.aus.some(function (e) { return e.b.aus.length; })) { k.neben = enden[0]; enden[0].b.beistand = k; }
    });
    var haupt = knoten.filter(function (k) { return !k.beistand; });
    kanten = kanten.filter(function (e) { return !e.b.beistand; });
    haupt.forEach(function (k) {
      k.l = k.r = k.w / 2;
      if (k.neben) { k.lage = Math.max(30, Math.max.apply(null, k.neben.text.map(function (t) { return breite(t, 12.5); })) + 16); k.r += k.lage + k.neben.b.w; k.hoch = Math.max(k.h, k.neben.b.h); }
      else k.hoch = k.h;
    });
    // Ebenen: längster Weg von oben. Gerade Ebenen tragen Kästen, ungerade die Beschriftung der Pfeile.
    var ebene = function (k) {
      if (k.e !== undefined) return k.e;
      k.e = 0; k.ein.filter(function (e) { return !e.b.beistand; }).forEach(function (e) { k.e = Math.max(k.e, ebene(e.a) + 2); });
      return k.e;
    };
    // Vorwärts in der Reihenfolge der Liste, damit lange Bäume nicht tief schachteln
    haupt.forEach(ebene);
    var reihen = [];
    var stelle = function (k, e) { k.e = e; (reihen[e] = reihen[e] || []).push(k); return k; };
    var gesehen = {}, folge = [];
    (function besuche(anfang) {
      var stapel = [anfang];
      while (stapel.length) { var k = stapel.pop(); if (gesehen[k.id]) continue; gesehen[k.id] = true; folge.push(k);
        k.aus.filter(function (e) { return !e.b.beistand; }).slice().reverse().forEach(function (e) { stapel.push(e.b); }); }
    })(haupt[0]);
    folge.forEach(function (k) { stelle(k, k.e); k.auf = []; k.ab = []; });
    kanten.forEach(function (e) {
      e.punkte = [];
      for (var i = e.a.e + 1, vor = e.a; i <= e.b.e; i++) {
        var p = e.b;
        if (i < e.b.e) {
          p = stelle({ auf: [], ab: [], l: 4, r: 4, w: 8, h: 0, hoch: 0, frei: true }, i);
          if (i === e.a.e + 1 && e.text.length) {
            p.schild = e.text; p.w = Math.max.apply(null, e.text.map(function (t) { return breite(t, 12.5); })) + 10; p.l = p.r = p.w / 2; p.hoch = p.h = e.text.length * ZEILE + 2;
          }
          e.punkte.push(p);
        }
        vor.ab.push(p); p.auf.push(vor); vor = p;
      }
    });
    // Reihenfolge je Ebene: Schwerpunkt der Nachbarn, behalten wird die Fassung mit den wenigsten Kreuzungen
    var nummeriere = function () { reihen.forEach(function (r) { r.forEach(function (k, i) { k.i = i; }); }); };
    var kreuzungen = function () {
      return reihen.reduce(function (s, r) {
        var l = [];
        r.forEach(function (k) { k.ab.map(function (n) { return n.i; }).sort(function (x, y) { return x - y; }).forEach(function (n) { l.push(n); }); });
        for (var i = 0; i < l.length; i++) for (var j = i + 1; j < l.length; j++) if (l[i] > l[j]) s++;
        return s;
      }, 0);
    };
    nummeriere();
    var beste = reihen.map(function (r) { return r.slice(); }), wenigste = kreuzungen();
    for (var runde = 0; runde < 16 && wenigste; runde++) {
      var feld = runde % 2 ? "ab" : "auf", liste = runde % 2 ? reihen.slice().reverse() : reihen;
      liste.forEach(function (r) {
        r.forEach(function (k) { k.m = k[feld].length ? k[feld].reduce(function (s, n) { return s + n.i; }, 0) / k[feld].length : k.i; });
        r.sort(function (x, y) { return x.m - y.m || x.i - y.i; }).forEach(function (k, i) { k.i = i; });
      });
      var jetzt = kreuzungen();
      if (jetzt < wenigste) { wenigste = jetzt; beste = reihen.map(function (r) { return r.slice(); }); }
    }
    reihen = beste; nummeriere();
    // Waagerecht: Kästen nahe an ihre Nachbarn, lange Pfeile möglichst gerade
    reihen.forEach(function (r) { ruecke(r, r.map(function () { return 0; }), r.map(function () { return 1; })); });
    for (runde = 0; runde < 40; runde++) {
      var beide = runde > 29;
      (runde % 2 ? reihen.slice().reverse() : reihen).forEach(function (r) {
        var g = [];
        ruecke(r, r.map(function (k) {
          var nb = beide ? k.auf.concat(k.ab) : k[runde % 2 ? "ab" : "auf"], s = 0, w = 0;
          nb.forEach(function (n) { var x = k.frei && n.frei ? 60 : k.frei || n.frei ? 2 : 1; s += n.x * x; w += x; });
          g.push(w || 0.1);
          return w ? s / w : k.x;
        }), g);
      });
    }
    // Senkrecht
    var y = 0, links = Infinity, rechts = -Infinity;
    reihen.forEach(function (r) {
      var h = Math.max.apply(null, r.map(function (k) { return k.hoch; }));
      r.forEach(function (k) { k.y = y + h / 2; k.oben = y; k.unten = y + h; links = Math.min(links, k.x - k.l); rechts = Math.max(rechts, k.x + k.r); });
      y += h + LUECKE;
    });
    haupt.forEach(function (k) { if (k.neben) { k.neben.b.x = k.x + k.w / 2 + k.lage + k.neben.b.w / 2; k.neben.b.y = k.y; } });
    return { knoten: knoten, kanten: kanten, links: links, breite: rechts - links, hoehe: y - LUECKE, kreuzungen: wenigste };
  }

  // ---- Zeichnen ------------------------------------------------------------
  function zeichne(plan, o) {
    o = o || {};
    var g = ordne(plan), rand = 16, kopf = o.titel ? 26 + (o.unter ? 20 : 0) + 14 : 0, titelBreite = o.titel ? Math.max(breite(o.titel, 20), breite(o.unter || "", 13)) : 0;
    var B = Math.ceil(Math.max(g.breite, titelBreite) + 2 * rand), H = Math.ceil(g.hoehe + 2 * rand + kopf), dx = rand - g.links + (B - 2 * rand - g.breite) / 2, dy = rand + kopf;
    var r = function (n) { return Math.round(n * 10) / 10; };
    var zeilen = function (l, x, y) {   // l: [[Klasse, Text]], mittig um (x, y)
      return l.map(function (z, i) { return "<text" + (z[0] ? ' class="' + z[0] + '"' : "") + ' x="' + r(x) + '" y="' + r(y + (i - (l.length - 1) / 2) * ZEILE + 4.4) + '" text-anchor="middle">' + esc(z[1]) + "</text>"; }).join("");
    };
    var klasse = function (s) { return s ? " " + s : ""; };
    // Anschlüsse nebeneinander, in der Reihenfolge der Gegenseite
    g.knoten.forEach(function (k) {
      if (k.beistand) return;
      [["aus", "pa", function (e) { return (e.punkte[0] || e.b).x; }], ["ein", "pb", function (e) { return (e.punkte[e.punkte.length - 1] || e.a).x; }]].forEach(function (s) {
        var l = k[s[0]].filter(function (e) { return !e.b.beistand; }).sort(function (x, y) { return s[2](x) - s[2](y); });
        var a = Math.min(26, (k.w - 50) / Math.max(1, l.length));
        l.forEach(function (e, i) { e[s[1]] = k.x + (i - (l.length - 1) / 2) * a; });
      });
    });
    var linien = g.kanten.map(function (e) {
      var x = e.pa, y = e.a.y + e.a.h / 2, d = "M" + r(x + dx) + " " + r(y + dy), schild = "";
      var bogen = function (nx, ny) { var m = (y + ny) / 2; d += Math.abs(nx - x) < 0.5 ? "V" + r(ny + dy) : "C" + r(x + dx) + " " + r(m + dy) + " " + r(nx + dx) + " " + r(m + dy) + " " + r(nx + dx) + " " + r(ny + dy); x = nx; y = ny; };
      if (e.a.unten > y) { d += "V" + r(e.a.unten + dy); y = e.a.unten; }
      e.punkte.forEach(function (p) {
        bogen(p.x, p.oben); if (p.unten > p.oben) { d += "V" + r(p.unten + dy); y = p.unten; }
        if (p.schild) schild = '<rect class="schild" x="' + r(p.x - p.w / 2 + dx) + '" y="' + r(p.y - p.h / 2 + dy) + '" width="' + r(p.w) + '" height="' + p.h + '"/>'
          + zeilen(p.schild.map(function (t) { return ["", t]; }), p.x + dx, p.y + dy);
      });
      var ende = e.b.y - e.b.h / 2;
      bogen(e.pb, Math.min(e.b.oben, ende - 9));
      if (ende > y) d += "V" + r(ende + dy);
      return '<g class="p' + klasse(e.stand) + '">' + (e.tipp ? "<title>" + esc(e.tipp) + "</title>" : "") + '<path class="linie" d="' + d + '"/>' + spitze(e.pb + dx, ende + dy, 0) + schild + "</g>";
    });
    function spitze(x, y, quer) {
      return '<path class="spitze" d="M' + r(x) + " " + r(y) + (quer ? "l-9 -4.5v9z" : "l-4.5 -9h9z") + '"/>'; }
    var kaesten = g.knoten.map(function (k) {
      var x = k.x + dx, y = k.y + dy, w = k.w / 2, h = k.h / 2, form, vor = "";
      if (k.art === "frage") { var s = Math.min(22, h); form = '<path class="form" d="M' + r(x - w) + " " + r(y) + "L" + r(x - w + s) + " " + r(y - h) + "H" + r(x + w - s) + "L" + r(x + w) + " " + r(y) + "L" + r(x + w - s) + " " + r(y + h) + "H" + r(x - w + s) + 'Z"/>'; }
      else form = '<rect class="form" x="' + r(x - w) + '" y="' + r(y - h) + '" width="' + r(k.w) + '" height="' + r(k.h) + '" rx="' + (k.art === "schritt" ? 3 : Math.min(15, h)) + '"/>';
      if (k.neben) {
        var n = k.neben, x1 = x + w, x2 = n.b.x - n.b.w / 2 + dx;
        vor = '<g class="p' + klasse(n.stand) + '">' + (n.tipp ? "<title>" + esc(n.tipp) + "</title>" : "") + '<path class="linie" d="M' + r(x1) + " " + r(y) + "H" + r(x2) + '"/>' + spitze(x2, y, 1)
          + zeilen(n.text.map(function (t) { return ["", t]; }), (x1 + x2) / 2 - 3, y - 4 - n.text.length * ZEILE / 2) + "</g>";
      }
      var marke = k.stand === "aktuell" ? '<g class="jetzt"><path d="M' + r(x - w + 8) + " " + r(y - h - 9) + 'h44v17h-44z"/><text x="' + r(x - w + 30) + '" y="' + r(y - h + 4) + '" text-anchor="middle">jetzt</text></g>'
        : k.stand === "fertig" && k.art !== "start" ? '<path class="haken" d="M' + r(x + w - 34) + " " + r(y - h + 10) + 'l4 4l7 -8"/>' : "";
      return vor + '<g class="k ' + k.art + klasse(k.rolle) + klasse(k.stand) + '" data-knoten="' + esc(k.id) + '"' + (k.stand === "aktuell" ? ' data-aktuell="1"' : "")
        + (k.ebd && !o.fest ? ' data-ebd="' + esc(k.ebd) + '" role="button" tabindex="0" aria-label="' + esc(k.text) + ", Prüfschritte " + esc(k.ebd) + ' anzeigen"' : "") + ">"
        + (k.tipp ? "<title>" + esc(k.tipp) + "</title>" : "") + form + zeilen(k.zeilen, x, y) + marke + "</g>";
    });
    var kopfzeilen = o.titel ? '<text class="titel" x="' + rand + '" y="' + (rand + 18) + '">' + esc(o.titel) + "</text>" + (o.unter ? '<text class="unter" x="' + rand + '" y="' + (rand + 40) + '">' + esc(o.unter) + "</text>" : "") : "";
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" class="plan" viewBox="0 0 ' + B + " " + H + '" width="' + B + '" height="' + H + '" role="group" aria-label="' + esc(o.titel || o.name || "Entscheidungsplan") + '">'
      + "<style>" + stil(o.fest) + "</style>" + (o.fest ? '<rect width="100%" height="100%" fill="#ffffff"/>' : "") + kopfzeilen + linien.join("") + kaesten.join("") + "</svg>";
    return { svg: svg, breite: B, hoehe: H, kreuzungen: g.kreuzungen, lage: g };
  }

  var api = { kette: kette, baum: baum, zeichne: zeichne };
  global.EdiEntscheidungsplan = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
