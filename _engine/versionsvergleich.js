// _engine/versionsvergleich.js
// ---------------------------------------------------------------------------
// Vergleich zweier Formatstände: AHB je Prüf-ID, Bedingungen und Pakete, Prozessschritte, EBD.
// Reine Rechenlogik ohne DOM; die Anzeige liegt in versionsvergleich-ansicht.js.
//
// Eingabe sind die Dateien aus _engine/daten/vergleich/ (Aufbau: werkzeuge/baue_vergleichsdaten.py).
//
// Zuordnung: Die laufende Nummer eines Segments ändert sich von Fassung zu Fassung. Segmente
// werden deshalb nach Gruppe, Segment, Qualifier, Abschnittsname und übergeordnetem Segment
// einander zugeordnet, unter Beibehaltung der Reihenfolge; was danach übrig ist und eindeutig
// zusammengehört, gilt als verschoben.
//
// Bedingungen: „[37]“ kann in der neuen Fassung etwas anderes bedeuten, und eine Bedingung kann
// eine neue Nummer erhalten haben. Verglichen wird deshalb der Ausdruck mit den Texten:
//   status  – anderer Status oder andere Bedingung
//   text    – gleicher Ausdruck, aber der Text einer Bedingung hat sich geändert
//   wortlaut – wie text, aber nur Satzzeichen, Klammern oder Groß-/Kleinschreibung (redaktionell)
//   nummer  – nur Nummer oder Klammerung sind anders, der Inhalt ist gleich (redaktionell)
//   paket   – dieselbe Bedingung steht jetzt in einem Paket „[4P0..1]“ oder umgekehrt (redaktionell)
// ---------------------------------------------------------------------------
(function (global) {
  "use strict";

  var SG = 0, SEG = 1, NR = 2, ABSCHNITT = 3, SG_STATUS = 4, STATUS = 5, MIG = 6, WDH = 7, DES = 8;

  // Fachliche Änderungen; alles andere ist redaktionell (Bezeichnung, Nummer, Reihenfolge)
  var FACHLICH = { segment_neu: 1, segment_entfallen: 1, de_neu: 1, de_entfallen: 1, code_neu: 1,
                   code_entfallen: 1, status: 1, text: 1, format: 1, wiederholung: 1 };
  var ARTEN = {
    segment_neu: "Segment neu", segment_entfallen: "Segment entfallen", de_neu: "Datenelement neu",
    de_entfallen: "Datenelement entfallen", code_neu: "Code neu", code_entfallen: "Code entfallen",
    status: "Status geändert", text: "Bedingungstext geändert", wortlaut: "Bedingungstext: nur Schreibweise", format: "Format geändert",
    wiederholung: "Wiederholbarkeit geändert", nummer: "nur Schreibweise der Bedingung geändert", paket: "gleiche Bedingung, jetzt als Paket",
    name: "Bezeichnung geändert", verschoben: "Reihenfolge geändert", version: "Nachrichtenversion",
  };

  // Für den Vergleich zählen Leerraum und die Form der Anführungszeichen nicht: Beides
  // unterscheidet sich im PDF schon zwischen zwei Fundstellen derselben Bedingung.
  function norm(t) {
    return String(t == null ? "" : t).replace(/[„“”‟"]/g, '"').replace(/[‚‘’']/g, "'").replace(/\s+/g, "");
  }
  function gleich(a, b) { return a === b || norm(a) === norm(b); }

  // Gleich bis auf Satzzeichen, Klammern, Bindestriche und Groß-/Kleinschreibung
  function lose(t) { return norm(t).toLowerCase().replace(/[.,;](?!\d)|[()"'\-–\u27E8\u27E9]/g, ""); }

  var RE_VERWEIS = /\[(\d+P|UB\d+|\d+)([^\]]*)\]/g;

  // Alle Bedingungen und Pakete eines Ausdrucks, Pakete und UB aufgelöst: [{nr, text, paket}]
  function verweise(ausdruck, daten, gesehen) {
    var liste = [];
    gesehen = gesehen || Object.create(null);
    String(ausdruck || "").replace(RE_VERWEIS, function (_, nr) {
      if (gesehen[nr]) return "";
      gesehen[nr] = true;
      var paket = /P$/.test(nr);
      var text = paket ? daten.pakete[nr] : daten.bedingungen[nr];
      liste.push({ nr: nr, text: text || "", paket: paket });
      if ((paket || /^UB/.test(nr)) && text) liste = liste.concat(verweise(text, daten, gesehen));
      return "";
    });
    return liste;
  }

  // Äußere Klammer um den ganzen Ausdruck entfernen: „([31] ∧ [6])“ = „[31] ∧ [6]“
  function ohneKlammer(t) {
    var tiefe = 0;
    if (t[0] !== "(") return t;
    for (var i = 0; i < t.length; i++) {
      if (t[i] === "(") tiefe++;
      else if (t[i] === ")" && !--tiefe) return i === t.length - 1 ? ohneKlammer(t.slice(1, -1).trim()) : t;
    }
    return t;
  }
  function vereinheitlicht(ausdruck) {
    var t = String(ausdruck || "").replace(/^Mus(?=\s|$)/, "Muss"), m = /^([A-Za-z]+)\s+(\(.*)$/.exec(t);   // „Mus“: Satzfehler im REQOTE AHB 1.1
    return m ? m[1] + " " + ohneKlammer(m[2]) : t;
  }

  // Ausdruck mit eingesetzten Texten statt Nummern
  function aufgeloest(ausdruck, daten, tiefe) {
    var zwischen = daten.zwischen || (daten.zwischen = Object.create(null));
    if (!tiefe && zwischen[ausdruck] !== undefined) return zwischen[ausdruck];
    var t = (tiefe ? ohneKlammer(ausdruck) : vereinheitlicht(ausdruck)).replace(RE_VERWEIS, function (ganz, nr, rest) {
      var paket = /P$/.test(nr), text = paket ? daten.pakete[nr] : daten.bedingungen[nr];
      if (!text) return ganz;
      if ((paket || /^UB/.test(nr)) && (tiefe || 0) < 4) text = aufgeloest(text, daten, (tiefe || 0) + 1);
      return "\u27E8" + text + (paket ? "|" + rest : "") + "\u27E9";
    });
    t = norm(t);
    if (!tiefe) zwischen[ausdruck] = t;
    return t;
  }

  // „X [4P0..1]“ mit 4P = „[492]“ -> „X [492]“
  function paketeEingesetzt(ausdruck, daten) {
    var allein = /^\s*\S+\s*\[[^\]]*\]\s*$/.test(ausdruck);
    return String(ausdruck || "").replace(/\[(\d+P)[^\]]*\]/g, function (ganz, nr) {
      var t = daten.pakete[nr];
      return !t || t === "--" ? ganz : allein ? t : "(" + t + ")";
    });
  }

  // "" | status | text | nummer | paket
  function vergleicheAusdruck(a, b, alt, neu) {
    var gleicherText = gleich(a, b), gleicherInhalt = aufgeloest(a, alt) === aufgeloest(b, neu);
    if (gleicherText) return gleicherInhalt ? "" : lose(aufgeloest(a, alt)) === lose(aufgeloest(b, neu)) ? "wortlaut" : "text";
    if (gleicherInhalt) return "nummer";
    var ohnePaket = function (x, d) { return aufgeloest(paketeEingesetzt(x, d), d); };
    return /\dP/.test(a + b) && ohnePaket(a, alt) === ohnePaket(b, neu) ? "paket" : "status";
  }

  // ---- Zuordnung ----------------------------------------------------------
  function woerter(t) {
    return String(t || "").toLowerCase().split(/[^a-z0-9äöüß]+/).filter(function (w) { return w.length > 1; });
  }
  function aehnlich(a, b) {
    if (gleich(a, b)) return 1;
    var x = woerter(a), y = woerter(b);
    if (!x.length || !y.length) return 0;
    var rest = y.slice(), n = 0;
    x.forEach(function (w) { var i = rest.indexOf(w); if (i >= 0) { rest.splice(i, 1); n++; } });
    return Math.min(0.99, 2 * n / (x.length + y.length));      // 1 nur bei wirklich gleichem Text
  }

  // Codes des ersten Datenelements mit Codes: der Qualifier des Segments
  function qualifier(s) {
    for (var i = 0; i < s[DES].length; i++)
      if (s[DES][i][5].length) return s[DES][i][5].map(function (c) { return c[0]; });
    return [];
  }

  // Je Segment das erste Segment seiner Gruppe und der übergeordneten Gruppen („SEQ+Z79“)
  function zusammenhang(liste) {
    var kopf = {}, erstes = {};
    return liste.map(function (s) {
      var g = parseInt(s[SG].slice(2), 10) || 0, q = s[SEG] + "+" + qualifier(s).join("/");
      if (!(g in erstes)) erstes[g] = s[SEG];
      if (s[SEG] === erstes[g] && g) {
        Object.keys(kopf).forEach(function (k) { if (+k > g) delete kopf[k]; });
        kopf[g] = q;
        return Object.keys(kopf).filter(function (k) { return +k < g; }).map(function (k) { return kopf[k]; }).join(" ");
      }
      return Object.keys(kopf).filter(function (k) { return +k <= g; }).map(function (k) { return kopf[k]; }).join(" ");
    });
  }

  // 0 = gehört nicht zusammen
  function naehe(a, b) {
    if (a[SEG] !== b[SEG]) return 0;
    var qa = qualifier(a), qb = qualifier(b);
    var gemeinsam = qa.filter(function (c) { return qb.indexOf(c) >= 0; }).length;
    var q = qa.length || qb.length ? gemeinsam / Math.max(qa.length, qb.length, 1) : 1;
    var name = aehnlich(a[ABSCHNITT], b[ABSCHNITT]);
    // anderer Qualifier: nur bei gleichem Abschnittsnamen dasselbe Segment („Referenz auf die … zugeordnete
    // Netzlokation“ und „… Tranche“ sind zwei verschiedene)
    if (!gemeinsam && (qa.length || qb.length) && name < 1) return 0;
    if (gemeinsam && name < 0.2 && a[SG] !== b[SG]) return 0;
    var wert = 1 + 4 * q + 3 * name + (a[SG] === b[SG] ? 1 : 0);
    // Aufbau: dieselben Datenelemente
    var da = a[DES].map(function (d) { return d[0] + d[1]; }), db = b[DES].map(function (d) { return d[0] + d[1]; });
    var gem = da.filter(function (d) { return db.indexOf(d) >= 0; }).length;
    return wert + 2 * gem / Math.max(da.length, db.length, 1);
  }

  function ordneZu(la, lb, ka, kb, naeheVon) {
    var n = la.length, m = lb.length, i, j;
    var wert = function (x, y) {
      var w = naeheVon(x, y);
      return w ? w + (ka[x] === kb[y] ? 3 : 0) : 0;
    };
    var T = new Array(n + 1);
    for (i = 0; i <= n; i++) T[i] = new Float64Array(m + 1);
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) {
      var w = wert(i, j);
      T[i][j] = Math.max(T[i + 1][j], T[i][j + 1], w ? w + T[i + 1][j + 1] : 0);
    }
    var paare = [], restA = [], restB = [];
    i = 0; j = 0;
    while (i < n || j < m) {
      var g = i < n && j < m ? wert(i, j) : 0;
      if (g && T[i][j] === g + T[i + 1][j + 1]) paare.push([i++, j++]);
      else if (j >= m || (i < n && T[i][j] === T[i + 1][j])) { restA.push(i); paare.push([i++, -1]); }
      else { restB.push(j); paare.push([-1, j++]); }
    }
    // Verschoben: übrig, gleicher Qualifier, Abschnitt und Zusammenhang
    restA.forEach(function (x) {
      var treffer = restB.filter(function (y) { return wert(x, y) >= 12; });
      if (treffer.length !== 1) return;
      restB.splice(restB.indexOf(treffer[0]), 1);
      paare = paare.filter(function (p) { return !(p[0] === x && p[1] === -1); });
      paare.forEach(function (p) { if (p[1] === treffer[0]) { p[0] = x; p[2] = true; } });
    });
    return paare;
  }

  // ---- ein Segment ----------------------------------------------------------
  // Zeilen: {art: "segment"|"de"|"code", alt, neu, aend: [Art, …]}; alt/neu: [Struktur, Code, Name, Status]
  function segmentzeile(s) { return [s[SG], s[SEG], s[ABSCHNITT], s[STATUS], s[SG_STATUS], s[NR], s[MIG], s[WDH]]; }

  function alleinstehend(s, seite) {
    var zeilen = [{ art: "segment", alt: null, neu: null, aend: [seite === "neu" ? "segment_neu" : "segment_entfallen"] }];
    zeilen[0][seite] = segmentzeile(s);
    s[DES].forEach(function (d) {
      var z = { art: "de", alt: null, neu: null, aend: [] };
      z[seite] = d;
      zeilen.push(z);
      d[5].forEach(function (c) { var y = { art: "code", alt: null, neu: null, aend: [], de: d[0] }; y[seite] = c; zeilen.push(y); });
    });
    return zeilen;
  }

  function paareDes(a, b) {
    var frei = b.slice(), paare = [], schluessel = function (d) { return d[0] + "|" + d[1]; };
    a.forEach(function (d) {
      var k = frei.filter(function (x) { return x && schluessel(x) === schluessel(d); });
      // dieselbe Stelle mehrfach (Verwendungszweck NB, LF, …): Name entscheidet, sonst Reihenfolge
      var t = k.filter(function (x) { return gleich(x[2], d[2]); })[0] || k[0];
      if (!t) t = frei.filter(function (x) { return x && !x[1] && x[0] === d[0]; })[0];
      if (t) frei[frei.indexOf(t)] = null;
      paare.push([d, t || null, t ? b.indexOf(t) : -1]);
    });
    // Neue an der Stelle einreihen, an der sie in der neuen Fassung stehen
    b.forEach(function (d, i) {
      if (frei[i] !== d) return;
      var p = 0;
      paare.forEach(function (x, n) { if (x[2] >= 0 && x[2] < i) p = n + 1; });
      paare.splice(p, 0, [null, d, i]);
    });
    return paare;
  }

  function vergleicheSegment(a, b, alt, neu) {
    var zeilen = [], kopf = { art: "segment", alt: segmentzeile(a), neu: segmentzeile(b), aend: [] };
    zeilen.push(kopf);
    [[STATUS, STATUS], [SG_STATUS, SG_STATUS]].forEach(function (k) {
      var v = vergleicheAusdruck(a[k[0]], b[k[1]], alt, neu);
      if (v && kopf.aend.indexOf(v) < 0) kopf.aend.push(v);
    });
    if (!gleich(a[ABSCHNITT], b[ABSCHNITT])) kopf.aend.push("name");
    if (a[WDH] !== b[WDH]) kopf.aend.push("wiederholung");
    paareDes(a[DES], b[DES]).forEach(function (p) {
      var x = p[0], y = p[1], z = { art: "de", alt: x, neu: y, aend: [] };
      zeilen.push(z);
      if (!x || !y) z.aend.push(x ? "de_entfallen" : "de_neu");
      else {
        var v = x[5].length || y[5].length ? "" : vergleicheAusdruck(x[3], y[3], alt, neu);
        if (v) z.aend.push(v);
        if (!gleich(x[2], y[2])) z.aend.push("name");
        if (x[4] !== y[4] && x[4] && y[4]) z.aend.push("format");
      }
      var ca = x ? x[5] : [], cb = y ? y[5] : [];
      // UNH DE0057 trägt die Version der Nachrichtenbeschreibung; sie wechselt mit jeder Fassung
      if (x && y && a[SEG] === "UNH" && x[0] === "0057" && ca.length === 1 && cb.length === 1) {
        zeilen.push({ art: "code", de: x[0], alt: ca[0], neu: cb[0], aend: ca[0][0] === cb[0][0] ? [] : ["version"] });
        return;
      }
      var nurHier = function (l, c) { return !l.some(function (e) { return e[0] === c[0]; }); };
      ca.forEach(function (c) {
        var e = cb.filter(function (q) { return q[0] === c[0]; })[0], k = { art: "code", de: (x || y)[0], alt: c, neu: e || null, aend: [] };
        if (!e) { if (y) k.aend.push("code_entfallen"); }
        else {
          var u = vergleicheAusdruck(c[2], e[2], alt, neu);
          if (u) k.aend.push(u);
          if (!gleich(c[1], e[1])) k.aend.push("name");
        }
        zeilen.push(k);
      });
      cb.forEach(function (c) { if (nurHier(ca, c)) zeilen.push({ art: "code", de: (x || y)[0], alt: null, neu: c, aend: x ? ["code_neu"] : [] }); });
    });
    return zeilen;
  }

  // Bedingungen eines Segmentpaars mit altem und neuem Text; nur, was sich unterscheidet, ist markiert
  function bedingungenZu(zeilen, alt, neu) {
    var a = Object.create(null), b = Object.create(null), reihe = [];
    zeilen.forEach(function (z) {
      var ausdruecke = z.art === "segment" ? [3, 4] : z.art === "de" ? [3] : [2];
      ausdruecke.forEach(function (i) {
        if (z.alt) verweise(z.alt[i], alt).forEach(function (v) { if (!a[v.nr]) { a[v.nr] = v; reihe.push(v.nr); } });
        if (z.neu) verweise(z.neu[i], neu).forEach(function (v) { if (!b[v.nr]) { b[v.nr] = v; if (!a[v.nr]) reihe.push(v.nr); } });
      });
    });
    return reihe.filter(function (n, i) { return reihe.indexOf(n) === i; }).map(function (n) {
      var x = a[n] ? a[n].text : null, y = b[n] ? b[n].text : null;
      return { nr: n, alt: x, neu: y, geaendert: x !== null && y !== null && !gleich(x, y),
               wortlaut: x !== null && y !== null && lose(x) === lose(y) };
    });
  }

  // ---- Prüf-ID ----------------------------------------------------------------
  function zaehle(zeilen, zahl) {
    zeilen.forEach(function (z) { z.aend.forEach(function (a) { zahl[a] = (zahl[a] || 0) + 1; }); });
    return zahl;
  }
  function summe(zahl, fachlich) {
    return Object.keys(zahl).reduce(function (n, k) { return n + (k !== "version" && !!FACHLICH[k] === fachlich ? zahl[k] : 0); }, 0);
  }

  function vergleichePruefi(alt, neu, pruefi) {
    var pa = alt.pruefis[pruefi], pb = neu.pruefis[pruefi];
    var erg = { pruefi: pruefi, name: (pb || pa)[0], nameAlt: pa ? pa[0] : null, richtung: (pb || pa)[1],
                art: !pa ? "neu" : !pb ? "entfallen" : "", segmente: [], schritte: [], zahl: {} };
    erg.schritte = vergleicheSchritte(pa ? pa[4] : [], pb ? pb[4] : []);
    erg.schritteGeaendert = erg.schritte.filter(function (s) { return s.art; }).length;
    var la = pa ? pa[2] : [], lb = pb ? pb[2] : [];
    if (erg.art) {
      var d = pa ? alt : neu, seite = pa ? "alt" : "neu", p = pa || pb;
      p[2].forEach(function (nr, i) {
        var s = { art: erg.art, zeilen: alleinstehend(d.segmente[nr], seite), seiteAlt: pa ? p[3][i] : null, seiteNeu: pa ? null : p[3][i], schluessel: "" };
        erg.segmente.push(s);
      });
      return erg;
    }
    var merker = alt.paare && alt.paareMit === neu ? alt.paare : (alt.paareMit = neu, alt.paare = Object.create(null));
    var paar = function (x, y) {
      var k = la[x] + "/" + lb[y];
      return merker[k] || (merker[k] = { naehe: naehe(alt.segmente[la[x]], neu.segmente[lb[y]]) });
    };
    var sa = la.map(function (i) { return alt.segmente[i]; }), sb = lb.map(function (i) { return neu.segmente[i]; });
    ordneZu(la, lb, zusammenhang(sa), zusammenhang(sb), function (x, y) { return paar(x, y).naehe; }).forEach(function (p) {
      var i = p[0], j = p[1], s;
      if (i >= 0 && j >= 0) {
        var m = paar(i, j);
        if (!m.zeilen) {
          m.zeilen = vergleicheSegment(sa[i], sb[j], alt, neu);
          m.art = m.zeilen.some(function (z) { return z.aend.length; }) ? "geaendert" : "gleich";
        }
        s = { art: m.art, zeilen: m.zeilen, verschoben: !!p[2], schluessel: la[i] + "/" + lb[j] };
      } else {
        s = i >= 0 ? { art: "entfallen", zeilen: alleinstehend(sa[i], "alt"), schluessel: la[i] + "/" }
                   : { art: "neu", zeilen: alleinstehend(sb[j], "neu"), schluessel: "/" + lb[j] };
      }
      s.seiteAlt = i >= 0 ? pa[3][i] : null;
      s.seiteNeu = j >= 0 ? pb[3][j] : null;
      zaehle(s.zeilen, erg.zahl);
      if (s.verschoben) erg.zahl.verschoben = (erg.zahl.verschoben || 0) + 1;
      erg.segmente.push(s);
    });
    if (!gleich(pa[0], pb[0])) erg.zahl.name = (erg.zahl.name || 0) + 1;
    erg.fachlich = summe(erg.zahl, true);
    erg.redaktionell = summe(erg.zahl, false);
    return erg;
  }

  // ---- Prozessschritte -----------------------------------------------------------
  // Schritt: [Sequenzdiagramm, Schritt, Aktion, von, an, Sparte, Reaktion auf, Zuordnungen …]
  function vergleicheSchritte(a, b) {
    var frei = b.slice(), erg = [];
    var nimm = function (s, felder) {
      for (var i = 0; i < frei.length; i++)
        if (frei[i] && felder.every(function (k) { return gleich(s[k], frei[i][k]); })) { var t = frei[i]; frei[i] = null; return t; }
      return null;
    };
    var alle = a.length ? a[0].map(function (_, k) { return k; }) : [];
    var paare = a.map(function (s) { return [s, nimm(s, alle)]; });
    [[0, 1, 3, 4], [0, 2, 3, 4], [0, 1], [0, 2], [2, 3, 4]].forEach(function (felder) {
      paare.forEach(function (p) { if (!p[1] && p[0][felder[0]]) p[1] = nimm(p[0], felder); });
    });
    // Übersicht 3.3 nennt zu vielen Gas-Schritten kein Sequenzdiagramm: Rollen und Sparte entscheiden
    paare.forEach(function (p) { if (!p[1] && !p[0][0]) p[1] = nimm(p[0], [3, 4, 5]); });
    paare.forEach(function (p) {
      var felder = p[1] ? p[0].map(function (v, k) { return gleich(v, p[1][k]) ? -1 : k; }).filter(function (k) { return k >= 0; }) : [];
      erg.push({ art: !p[1] ? "entfallen" : felder.length ? "geaendert" : "", alt: p[0], neu: p[1], felder: felder });
    });
    frei.forEach(function (s) { if (s) erg.push({ art: "neu", alt: null, neu: s, felder: [] }); });
    return erg;
  }

  // ---- ganzes Format ---------------------------------------------------------------
  function pruefisVon(alt, neu) {
    var alle = Object.create(null);
    [alt, neu].forEach(function (d) { Object.keys(d.pruefis).forEach(function (p) { alle[p] = true; }); });
    return Object.keys(alle).sort();
  }

  function kurz(s) { return (s[SG] ? s[SG] + " " : "") + s[SEG] + (qualifier(s).length ? "+" + qualifier(s).slice(0, 3).join("/") + (qualifier(s).length > 3 ? "/…" : "") : ""); }

  // Dieselbe Änderung in mehreren Prüf-IDs nur einmal: [{segment, abschnitt, art, zeile, pruefis}]
  function buendle(ergebnisse) {
    var merker = Object.create(null), liste = [];
    ergebnisse.forEach(function (e) {
      if (e.art) return;
      e.segmente.forEach(function (s) {
        var kopf = s.zeilen[0], q = null;
        s.zeilen.forEach(function (z) {
          z.aend.forEach(function (art) {
            var k = [art, kopf.alt ? kopf.alt.slice(0, 3).join("|") : "", kopf.neu ? kopf.neu.slice(0, 3).join("|") : "", z.de || "",
                     z.alt ? JSON.stringify(z.art === "segment" ? z.alt.slice(2, 5) : z.alt.slice(0, 4)) : "",
                     z.neu ? JSON.stringify(z.art === "segment" ? z.neu.slice(2, 5) : z.neu.slice(0, 4)) : ""].join("\u0001");
            var x = merker[k];
            if (!x) {
              q = q || s.zeilen.filter(function (y) { return y.art === "code"; }).slice(0, 1).map(function (y) { return (y.neu || y.alt)[0]; })[0] || "";
              x = merker[k] = { art: art, kopf: kopf, qualifier: q, zeile: z, pruefis: [], seiteAlt: s.seiteAlt, seiteNeu: s.seiteNeu };
              liste.push(x);
            }
            if (x.pruefis[x.pruefis.length - 1] !== e.pruefi) x.pruefis.push(e.pruefi);
          });
        });
      });
    });
    return liste;
  }

  // Bedingungen und Pakete des ganzen AHB
  function vergleicheTexte(a, b) {
    var alle = Object.create(null);
    Object.keys(a).concat(Object.keys(b)).forEach(function (n) { alle[n] = true; });
    var wert = function (n) { var m = /^(\D*)(\d+)/.exec(n) || [0, "", 0]; return (m[1] ? 1e6 : 0) + +m[2]; };
    var erg = [];
    Object.keys(alle).sort(function (x, y) { return wert(x) - wert(y); }).forEach(function (n) {
      var x = a[n], y = b[n];
      if (x !== undefined && y !== undefined && gleich(x, y)) return;
      erg.push({ nr: n, alt: x === undefined ? null : x, neu: y === undefined ? null : y,
                 art: x === undefined ? "neu" : y === undefined ? "entfallen" : lose(x) === lose(y) ? "wortlaut" : "geaendert" });
    });
    // Gleicher Text unter neuer Nummer: kein Wegfall
    var nachText = Object.create(null);
    erg.forEach(function (e) { if (e.art === "neu") nachText[norm(e.neu)] = e; });
    erg.forEach(function (e) {
      var t = e.art === "entfallen" ? nachText[norm(e.alt)] : null;
      if (t && t !== e && !t.vorher && e.alt) { t.vorher = e.nr; t.art = "nummer"; e.jetzt = t.nr; e.art = "nummer"; }
    });
    return erg;
  }

  // ---- EBD ------------------------------------------------------------------------
  function vergleicheEbd(alt, neu) {
    var erg = [];
    var codes = function (x, y) { return Object.keys(Object.assign({}, x, y)).sort(); };
    codes(alt.ebd, neu.ebd).forEach(function (c) {
      var a = alt.ebd[c], b = neu.ebd[c], e = { code: c, typ: "ebd", name: (b || a)[0], alt: a || null, neu: b || null, kopf: [], schritte: [] };
      if (!a || !b) { e.art = a ? "entfallen" : "neu"; erg.push(e); return; }
      if (!gleich(a[0], b[0])) e.kopf.push(["Name", a[0], b[0]]);
      if (!gleich(a[1], b[1])) e.kopf.push(["Abschnitt", a[1], b[1]]);
      if (!gleich(a[2], b[2])) e.kopf.push(["Prüfende Rolle", a[2], b[2]]);
      if (!gleich(a[4].join(" "), b[4].join(" "))) e.kopf.push(["Text", a[4].join("\n"), b[4].join("\n")]);
      e.schritte = vergleichePruefschritte(a[5], b[5]);
      e.art = e.kopf.length || e.schritte.some(function (s) { return s.art; }) ? "geaendert" : "";
      if (e.art && !e.schritte.some(function (s) { return s.art; }) && e.kopf.every(function (k) { return k[0] === "Name" || k[0] === "Abschnitt"; })) e.redaktionell = true;
      erg.push(e);
    });
    codes(alt.codelisten, neu.codelisten).forEach(function (c) {
      var a = alt.codelisten[c], b = neu.codelisten[c], e = { code: c, typ: "codeliste", name: (b || a)[0], alt: a || null, neu: b || null, kopf: [], schritte: [] };
      if (!a || !b) { e.art = a ? "entfallen" : "neu"; erg.push(e); return; }
      if (!gleich(a[0], b[0])) e.kopf.push(["Name", a[0], b[0]]);
      e.schritte = nachSchluessel(a[2], b[2], function (z) { return z[0]; }, function (x, y) { return gleich(x.join("|"), y.join("|")); });
      e.art = e.kopf.length || e.schritte.some(function (s) { return s.art; }) ? "geaendert" : "";
      erg.push(e);
    });
    return erg;
  }

  function nachSchluessel(a, b, schluessel, istGleich) {
    var frei = b.slice(), erg = [];
    a.forEach(function (x) {
      var i = -1;
      frei.some(function (y, k) { if (y && schluessel(y) === schluessel(x) && istGleich(x, y)) { i = k; return true; } return false; });
      if (i < 0) frei.some(function (y, k) { if (y && schluessel(y) === schluessel(x)) { i = k; return true; } return false; });
      var y = i >= 0 ? frei[i] : null;
      if (i >= 0) frei[i] = null;
      erg.push({ art: !y ? "entfallen" : istGleich(x, y) ? "" : "geaendert", alt: x, neu: y, i: i });
    });
    frei.forEach(function (y, i) {
      if (!y) return;
      var p = 0;
      erg.forEach(function (e, n) { if (e.i >= 0 && e.i < i) p = n + 1; });
      erg.splice(p, 0, { art: "neu", alt: null, neu: y, i: i });
    });
    return erg;
  }

  // Prüfschritt: [Nr, Frage, [[Ergebnis, Folgeschritt, Code, Hinweis], …]]
  function vergleichePruefschritte(a, b) {
    var ergebnisText = function (s) { return s[2].map(function (r) { return r.join("|"); }).join("\n"); };
    return nachSchluessel(a, b, function (s) { return s[0].replace(/\*/g, ""); },
      function (x, y) { return gleich(x[1], y[1]) && gleich(ergebnisText(x), ergebnisText(y)); });
  }

  // ---- Wortvergleich zweier Texte: [["=", Text], ["-", Text], ["+", Text]] -----------
  function wortDiff(a, b) {
    var x = String(a || "").match(/\S+\s*/g) || [], y = String(b || "").match(/\S+\s*/g) || [];
    var n = x.length, m = y.length, i, j;
    if (n * m > 4e6) return [["-", a], ["+", b]];
    var kx = x.map(norm), ky = y.map(norm);
    var T = [];
    for (i = 0; i <= n; i++) T.push(new Uint32Array(m + 1));
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--)
      T[i][j] = kx[i] === ky[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
    var erg = [];
    var dazu = function (art, t) { var l = erg[erg.length - 1]; if (l && l[0] === art) l[1] += t; else erg.push([art, t]); };
    i = 0; j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && kx[i] === ky[j]) { dazu("=", y[j]); i++; j++; }
      else if (j >= m || (i < n && T[i + 1][j] >= T[i][j + 1])) dazu("-", x[i++]);
      else dazu("+", y[j++]);
    }
    return erg;
  }

  var api = { ARTEN: ARTEN, FACHLICH: FACHLICH, norm: norm, gleich: gleich, verweise: verweise,
              vergleicheAusdruck: vergleicheAusdruck, vergleichePruefi: vergleichePruefi, bedingungenZu: bedingungenZu,
              vergleicheSchritte: vergleicheSchritte, vergleicheTexte: vergleicheTexte, vergleicheEbd: vergleicheEbd,
              pruefisVon: pruefisVon, buendle: buendle, kurz: kurz, qualifier: qualifier, wortDiff: wortDiff };
  global.EdiVersionsvergleich = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
