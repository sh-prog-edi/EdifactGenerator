// _engine/versionsvergleich-ansicht.js
// ---------------------------------------------------------------------------
// Anzeige des Versionsvergleichs: baut HTML aus den Ergebnissen von versionsvergleich.js.
// Dieselben Bausteine tragen die Seite versionsvergleich.html und den gespeicherten Bericht.
// Alle Texte stammen aus den Datendateien und gehen durch esc().
// ---------------------------------------------------------------------------
(function (global) {
  "use strict";
  var V = global.EdiVersionsvergleich || (typeof require !== "undefined" ? require("./versionsvergleich.js") : null);

  var esc = (global.EdiGrund || require("./grundlagen.js")).esc;
  var FARBE = { segment_neu: "neu", de_neu: "neu", code_neu: "neu", segment_entfallen: "weg", de_entfallen: "weg", code_entfallen: "weg",
                neu: "neu", entfallen: "weg", geaendert: "anders" };
  function klasse(art) { return FARBE[art] || (V.FACHLICH[art] ? "anders" : "form"); }
  var WORT = { neu: "neu", entfallen: "entfallen", geaendert: "geändert", nummer: "neue Nummer", wortlaut: "nur Schreibweise" };
  function marke(art, text) { return '<span class="vv-marke ' + klasse(art) + '">' + esc(text || WORT[art] || V.ARTEN[art] || art) + "</span>"; }

  // [„alt“, „neu“] mit hervorgehobenen Wörtern
  function gegenueber(alt, neu) {
    if (alt === null || neu === null || V.gleich(alt, neu)) return [esc(alt), esc(neu)];
    var d = V.wortDiff(alt, neu);
    var seite = function (art) { return d.map(function (x) { return x[0] === "=" ? esc(x[1]) : x[0] === art ? "<mark>" + esc(x[1].trimEnd()) + "</mark>" + esc(x[1].slice(x[1].trimEnd().length)) : ""; }).join(""); };
    return [seite("-"), seite("+")];
  }

  // Vier Zellen einer Hälfte: Struktur | Code bzw. Nr. | Beschreibung | Status
  function zellen(z, seite) {
    var x = z[seite], mitte = seite === "neu" ? "mitte " : "";
    if (!x) return leer(seite);
    var erste = function (k, text) { return '<td class="' + mitte + k + '">' + esc(text) + "</td>"; };
    if (z.art === "segment")
      return erste("", (x[0] ? x[0] + " " : "") + x[1]) + '<td class="nr">' + esc(x[5]) + "</td><td>" + esc(x[2]) + "</td><td>" + esc(x[3]) + "</td>";
    if (z.art === "de")
      return erste("de", x[0]) + "<td></td><td>" + esc(x[2]) + (x[4] ? " <small>" + esc(x[4]) + "</small>" : "") + "</td><td>" + (x[5].length ? "" : esc(x[3])) + "</td>";
    return erste("", "") + '<td class="code">' + esc(x[0]) + "</td><td>" + esc(x[1]) + "</td><td>" + esc(x[2]) + "</td>";
  }
  function leer(seite) { return '<td colspan="4" class="' + (seite === "neu" ? "mitte " : "") + 'leer"></td>'; }

  function hatFachlich(zeilen) { return zeilen.some(function (z) { return z.aend.some(function (a) { return V.FACHLICH[a]; }); }); }
  function sichtbar(s, wahl) {
    if (!wahl.nurAenderungen) return true;
    if (s.art === "neu" || s.art === "entfallen") return true;
    return hatFachlich(s.zeilen) || (wahl.redaktionell && (s.art === "geaendert" || s.verschoben));
  }

  function bedingungsliste(s, alt, neu, wahl) {
    var liste = V.bedingungenZu(s.zeilen, alt, neu);
    if (!liste.length) return "";
    var wichtig = liste.filter(function (b) {
      if (b.geaendert) return wahl.redaktionell || !b.wortlaut;
      return s.art === "geaendert" && (b.alt === null || b.neu === null);
    });
    var zeile = function (b) {
      var g = gegenueber(b.alt, b.neu), art = b.alt === null ? "neu" : b.neu === null ? "entfallen" : b.geaendert ? "geaendert" : "";
      var still = s.art !== "geaendert" || !art;
      return '<tr class="' + (still ? "" : klasse(b.wortlaut ? "wortlaut" : art)) + '"><td class="code">[' + esc(b.nr) + "]</td><td>" + (b.alt === null ? "" : g[0]) + "</td><td>" + (b.neu === null ? "" : g[1]) + "</td></tr>";
    };
    var rest = liste.filter(function (b) { return wichtig.indexOf(b) < 0; });
    var tabelle = function (l) { return '<table class="vv-bed"><colgroup><col class="n"><col><col></colgroup>' + l.map(zeile).join("") + "</table>"; };
    return '<div class="vv-bedingungen">' + (wichtig.length ? tabelle(wichtig) : "")
      + (rest.length ? "<details><summary>" + rest.length + (wichtig.length ? " weitere" : "") + (rest.length === 1 ? " Bedingung" : " Bedingungen") + "</summary>" + tabelle(rest) + "</details>" : "") + "</div>";
  }

  function segment(s, alt, neu, wahl) {
    var zeilen = s.zeilen.map(function (z) {
      var arten = z.aend.filter(function (a) { return wahl.redaktionell || V.FACHLICH[a] || a === "version"; });
      var k = !z.alt ? "neu" : !z.neu ? "weg" : arten.length ? klasse(arten.filter(function (a) { return V.FACHLICH[a]; })[0] || arten[0]) : "";
      var gruppe = "";
      if (z.art === "segment" && ((z.alt && z.alt[4]) || (z.neu && z.neu[4]))) {
        var ga = z.alt ? z.alt[4] : "", gn = z.neu ? z.neu[4] : "";
        var teil = function (x, g, seite) { return x ? '<td class="' + (seite === "neu" ? "mitte" : "") + '">' + esc(x[0]) + '</td><td></td><td class="grau">Segmentgruppe</td><td>' + esc(g) + "</td>" : leer(seite); };
        gruppe = '<tr class="gruppe ' + (z.alt && z.neu && !V.gleich(ga, gn) ? k : !z.alt || !z.neu ? k : "") + '">' + teil(z.alt, ga, "alt") + teil(z.neu, gn, "neu") + "</tr>";
      }
      var eigen = z.art === "segment" && z.alt && z.neu && V.gleich(z.alt[3], z.neu[3]) && V.gleich(z.alt[2], z.neu[2]) && arten.every(function (a) { return a === "status" || a === "nummer" || a === "paket"; }) ? "" : k;
      return gruppe + '<tr class="' + z.art + " " + eigen + '">' + zellen(z, "alt") + zellen(z, "neu") + "</tr>";
    }).join("");
    var kopf = s.zeilen[0].neu || s.zeilen[0].alt, arten = {};
    s.zeilen.forEach(function (z) { z.aend.forEach(function (a) { if (wahl.redaktionell || V.FACHLICH[a] || a === "version") arten[a] = (arten[a] || 0) + 1; }); });
    if (s.verschoben) arten.verschoben = 1;
    var seiten = [s.seiteAlt ? "alt S. " + s.seiteAlt : "", s.seiteNeu ? "neu S. " + s.seiteNeu : ""].filter(Boolean).join(" · ");
    return '<section class="vv-seg vv-filter' + (Object.keys(arten).length ? " vv-diff" : "") + '"><h4><span>' + esc((kopf[0] ? kopf[0] + " " : "") + kopf[1]) + " " + esc(kopf[2]) + "</span> "
      + Object.keys(arten).map(function (a) { return marke(a, V.ARTEN[a] + (arten[a] > 1 ? " (" + arten[a] + ")" : "")); }).join(" ") + ' <small class="grau">' + seiten + "</small></h4>"
      + '<table class="vv-tab"><colgroup><col class="s"><col class="c"><col class="b"><col class="x"><col class="s"><col class="c"><col class="b"><col class="x"></colgroup>' + zeilen + "</table>"
      + bedingungsliste(s, alt, neu, wahl) + "</section>";
  }

  // ---- Prozessschritte ---------------------------------------------------------
  function schritttabelle(liste, mitPruefi) {
    if (!liste.length) return "";
    var feld = function (s, i) {
      var a = s.alt ? s.alt[i] : null, b = s.neu ? s.neu[i] : null;
      if (a === null || b === null || V.gleich(a, b)) return esc(b === null ? a : b);
      return "<del>" + (esc(a) || "–") + "</del> <ins>" + (esc(b) || "–") + "</ins>";
    };
    return '<table class="vv-liste"><thead><tr>' + (mitPruefi ? "<th>Prüf-ID</th>" : "") + "<th></th><th>Sequenzdiagramm</th><th>Schritt</th><th>Aktion</th><th>von</th><th>an</th><th>Sparte</th><th>Reaktion auf</th><th>Zuordnung</th></tr></thead><tbody>"
      + liste.map(function (s) {
        var zuordnung = [7, 8, 9, 10].map(function (i) { return feld(s, i); }).filter(Boolean).join(" ");
        return '<tr class="vv-filter ' + (s.art === "geaendert" ? "" : klasse(s.art)) + '">' + (mitPruefi ? "<td>" + verweis(s.pruefi) + "</td>" : "") + "<td>" + (s.art ? marke(s.art) : "") + "</td>"
          + [0, 1, 2, 3, 4, 5, 6].map(function (i) { return "<td>" + feld(s, i) + "</td>"; }).join("") + "<td>" + zuordnung + "</td></tr>";
      }).join("") + "</tbody></table>";
  }

  function verweis(p) { return '<a href="#pid-' + esc(p) + '" data-pruefi="' + esc(p) + '">' + esc(p) + "</a>"; }

  // ---- Prüf-ID --------------------------------------------------------------------
  function pruefi(e, alt, neu, wahl) {
    var teile = [];
    if (e.art) teile.push('<p class="vv-hinweis ' + klasse(e.art) + '">Die Prüf-ID ' + (e.art === "neu" ? "gibt es erst in der neuen Fassung." : "gibt es in der neuen Fassung nicht mehr.") + "</p>");
    if (!e.art && !V.gleich(e.nameAlt, e.name)) teile.push('<p class="vv-hinweis form">Bezeichnung bisher: ' + esc(e.nameAlt) + "</p>");
    var liste = e.segmente.filter(function (s) { return e.art || sichtbar(s, wahl); });
    if (!liste.length) teile.push('<p class="vv-hinweis">' + (wahl.redaktionell || !e.redaktionell ? "Keine Änderungen" : "Keine fachlichen Änderungen") + " an Segmenten, Codes und Bedingungen.</p>");
    if (!wahl.redaktionell && e.redaktionell) teile.push('<p class="vv-hinweis form">' + e.redaktionell + " redaktionelle " + (e.redaktionell === 1 ? "Änderung" : "Änderungen") + " ausgeblendet.</p>");
    teile.push(liste.map(function (s) { return segment(s, alt, neu, wahl); }).join(""));
    var schritte = e.schritte.filter(function (s) { return !wahl.nurAenderungen || s.art; });
    if (schritte.length) teile.push('<h3>Prozessschritte der Anwendungsübersicht</h3><div class="vv-breit">' + schritttabelle(schritte) + "</div>");
    return teile.join("");
  }

  // ---- Übersicht ----------------------------------------------------------------------
  // Änderungen, die (fast) jede Prüf-ID betreffen, einmal vorweg: Sonst wirkt jede gleich stark geändert
  function gemeinsame(ergebnisse) {
    var n = ergebnisse.filter(function (e) { return !e.art; }).length;
    var liste = n < 4 ? [] : V.buendle(ergebnisse).filter(function (b) { return V.FACHLICH[b.art] && b.pruefis.length >= 0.9 * n; });
    var zahl = Object.create(null);
    liste.forEach(function (b) { b.pruefis.forEach(function (p) { zahl[p] = (zahl[p] || 0) + 1; }); });
    return { liste: liste, zahl: zahl, von: n };
  }
  function uebersicht(ergebnisse) {
    var alle = gemeinsame(ergebnisse), vorweg = "";
    if (alle.liste.length) vorweg = "<p>In " + (alle.liste.every(function (b) { return b.pruefis.length === alle.von; }) ? "allen" : "fast allen") + " Prüf-IDs: "
      + alle.liste.map(function (b) { var k = b.kopf.neu || b.kopf.alt; return marke(b.art) + " " + esc((k[0] ? k[0] + " " : "") + k[1] + " " + k[2] + (b.zeile.art === "segment" ? "" : " DE" + (b.zeile.de || (b.zeile.neu || b.zeile.alt)[0]))); }).join(", ")
      + ". Prüf-IDs ohne weitere Änderung sind grau.</p>";
    var spalte = function (e, arten) { return arten.reduce(function (n, a) { return n + (e.zahl[a] || 0); }, 0); };
    var SPALTEN = [["Segmente neu", ["segment_neu"]], ["Segmente entfallen", ["segment_entfallen"]], ["Codes neu", ["code_neu"]], ["Codes entfallen", ["code_entfallen"]],
                   ["Datenelemente", ["de_neu", "de_entfallen", "format", "wiederholung"]], ["Status", ["status"]], ["Bedingungstext", ["text"]]];
    var zeilen = ergebnisse.map(function (e) {
      var still = !e.art && !e.schritteGeaendert && (e.fachlich || 0) <= (alle.zahl[e.pruefi] || 0);
      return '<tr class="vv-filter' + (still ? " still" : "") + '"><td>' + verweis(e.pruefi) + "</td><td>" + esc(e.name) + (e.art ? " " + marke(e.art) : "") + "</td>"
        + (e.art ? '<td colspan="' + (SPALTEN.length + 2) + '" class="grau">' + e.segmente.length + " Segmente</td>"
          : SPALTEN.map(function (s) { var n = spalte(e, s[1]); return '<td class="z">' + (n || "") + "</td>"; }).join("")
            + '<td class="z">' + (e.schritteGeaendert || "") + '</td><td class="z grau">' + (e.redaktionell || "") + "</td>") + "</tr>";
    }).join("");
    return vorweg + '<div class="vv-breit"><table class="vv-liste"><thead><tr><th>Prüf-ID</th><th>Bezeichnung</th>' + SPALTEN.map(function (s) { return '<th class="z">' + s[0] + "</th>"; }).join("")
      + '<th class="z">Prozessschritte</th><th class="z">redaktionell</th></tr></thead><tbody>' + zeilen + "</tbody></table></div>";
  }

  function zusammenfassung(ergebnisse) {
    var z = { neu: [], entfallen: [], geaendert: 0, gleich: 0 };
    ergebnisse.forEach(function (e) { if (e.art) z[e.art].push(e.pruefi); else if (e.fachlich || e.schritteGeaendert) z.geaendert++; else z.gleich++; });
    var satz = [z.geaendert + " von " + ergebnisse.length + " Prüf-IDs fachlich geändert", z.gleich + " ohne fachliche Änderung"];
    if (z.neu.length) satz.push("neu: " + z.neu.join(", "));
    if (z.entfallen.length) satz.push("entfallen: " + z.entfallen.join(", "));
    return satz.join(" · ");
  }

  // ---- Änderungen, je Änderung einmal ----------------------------------------------------
  function pruefiListe(p) {
    var kurz = p.slice(0, 8).map(verweis).join(", ");
    return p.length <= 8 ? kurz : "<details><summary>" + p.length + " Prüf-IDs</summary>" + p.map(verweis).join(", ") + "</details>";
  }
  function wertVon(b, seite) {
    var z = b.zeile, x = z[seite];
    if (!x) return "";
    if (z.art === "segment") {
      if (b.art === "name") return x[2];
      if (b.art === "wiederholung") return "max. " + x[7] + "×";
      return (x[4] ? x[0] + " " + x[4] + " / " : "") + x[1] + " " + x[3];
    }
    if (z.art === "de") return b.art === "name" ? x[2] : b.art === "format" ? x[4] : [x[2], x[5].length ? "" : x[3]].filter(Boolean).join(" · ");
    return b.art === "name" ? x[0] + " " + x[1] : [x[0], x[1], x[2]].filter(Boolean).join(" · ");
  }
  function aenderungen(ergebnisse, alt, neu, wahl) {
    var liste = V.buendle(ergebnisse).filter(function (b) { return wahl.redaktionell || V.FACHLICH[b.art] || b.art === "version"; });
    if (!liste.length) return '<p class="vv-hinweis">Keine ' + (wahl.redaktionell ? "" : "fachlichen ") + "Änderungen.</p>";
    return '<div class="vv-breit"><table class="vv-liste"><thead><tr><th>Art</th><th>Segment</th><th>DE</th><th>bisher</th><th>neu</th><th>Prüf-IDs</th></tr></thead><tbody>'
      + liste.map(function (b) {
        var k = b.kopf.neu || b.kopf.alt, g = gegenueber(b.zeile.alt ? wertVon(b, "alt") : null, b.zeile.neu ? wertVon(b, "neu") : null);
        var texte = "";
        if (b.art === "text" || b.art === "wortlaut" || b.art === "status") {
          var nur = { zeilen: [b.zeile], art: "geaendert" };
          texte = bedingungsliste(nur, alt, neu, { redaktionell: true });
        }
        return '<tr class="vv-filter"><td>' + marke(b.art) + "</td><td><b>" + esc((k[0] ? k[0] + " " : "") + k[1] + (b.qualifier ? "+" + b.qualifier : "")) + "</b><br>" + esc(k[2])
          + '<br><small class="grau">' + [b.seiteAlt ? "alt S. " + b.seiteAlt : "", b.seiteNeu ? "neu S. " + b.seiteNeu : ""].filter(Boolean).join(" · ") + "</small></td><td>"
          + esc(b.zeile.art === "de" ? (b.zeile.neu || b.zeile.alt)[0] : b.zeile.de || "") + "</td>"
          + (texte ? '<td colspan="2"><div class="vv-zwei"><div>' + g[0] + "</div><div>" + g[1] + "</div></div>" + texte + "</td>" : "<td>" + g[0] + "</td><td>" + g[1] + "</td>")
          + "<td>" + pruefiListe(b.pruefis) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  // ---- Bedingungen und Pakete ---------------------------------------------------------------
  function bedingungen(alt, neu, wahl) {
    var tabelle = function (titel, liste, vor, nach) {
      liste = liste.filter(function (b) { return wahl.redaktionell || (b.art !== "wortlaut" && b.art !== "nummer"); });
      if (!liste.length) return "";
      return "<h3>" + titel + '</h3><div class="vv-breit"><table class="vv-liste vv-texte"><thead><tr><th>Nr.</th><th></th><th>bisher</th><th>neu</th></tr></thead><tbody>'
        + liste.map(function (b) {
          var g = gegenueber(b.alt, b.neu), hinweis = b.vorher ? "bisher [" + b.vorher + "]" : b.jetzt ? "jetzt [" + b.jetzt + "]" : "";
          return '<tr class="vv-filter"><td class="code">[' + esc(b.nr) + "]</td><td>" + marke(b.art) + (hinweis ? '<br><small class="grau">' + hinweis + "</small>" : "") + "</td><td>" + g[0] + "</td><td>" + g[1] + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    };
    var t = tabelle("Bedingungen", V.vergleicheTexte(alt.bedingungen, neu.bedingungen)) + tabelle("Pakete", V.vergleicheTexte(alt.pakete, neu.pakete));
    return t || '<p class="vv-hinweis">Keine ' + (wahl.redaktionell ? "" : "fachlichen ") + "Änderungen an Bedingungen und Paketen.</p>";
  }

  function prozessschritte(ergebnisse) {
    var liste = [];
    ergebnisse.forEach(function (e) { e.schritte.forEach(function (s) { if (s.art) liste.push(Object.assign({ pruefi: e.pruefi }, s)); }); });
    return liste.length ? '<div class="vv-breit">' + schritttabelle(liste, true) + "</div>" : '<p class="vv-hinweis">Keine Änderungen an den Prozessschritten.</p>';
  }

  // ---- EBD -----------------------------------------------------------------------------------
  function ergebnisse(s) {
    return s[2].map(function (r) { return [r[0], r[2], r[1] ? "weiter " + r[1] : "", r[3]].filter(Boolean).join(" · "); }).join("\n");
  }
  function mehrzeilig(paar) { return paar.map(function (t) { return t.replace(/\n/g, "<br>"); }); }
  function ebdEintrag(e, wahl) {
    var zeilen = e.kopf.map(function (k) { var g = mehrzeilig(gegenueber(k[1], k[2])); return '<tr class="anders"><td>' + esc(k[0]) + "</td><td>" + g[0] + "</td><td>" + g[1] + "</td></tr>"; });
    e.schritte.forEach(function (s) {
      if (wahl.nurAenderungen && !s.art) return;
      var text = function (x) { return x === null ? null : e.typ === "ebd" ? x[1] + "\n" + ergebnisse(x) : x.slice(1).join(" · "); };
      var g = mehrzeilig(gegenueber(text(s.alt), text(s.neu)));
      zeilen.push('<tr class="' + (s.art ? klasse(s.art) : "") + '"><td class="code">' + esc((s.neu || s.alt)[0]) + "</td><td>" + g[0] + "</td><td>" + g[1] + "</td></tr>");
    });
    if (!e.alt || !e.neu) {
      var x = e.alt || e.neu, liste = e.typ === "ebd" ? x[5] : x[2];
      zeilen = liste.map(function (s) {
        var t = "<td>" + esc(e.typ === "ebd" ? s[1] + "\n" + ergebnisse(s) : s.slice(1).join(" · ")).replace(/\n/g, "<br>") + "</td>";
        return '<tr class="' + klasse(e.art) + '"><td class="code">' + esc(s[0]) + "</td>" + (e.alt ? t + "<td></td>" : "<td></td>" + t) + "</tr>";
      });
    }
    var geaendert = e.schritte.filter(function (s) { return s.art; }).length;
    var rolle = (e.neu || e.alt)[2];
    return '<details class="vv-ebd vv-filter" id="ebd-' + esc(e.code) + '"><summary><b>' + esc(e.code) + "</b> " + esc(e.name) + " " + (e.art ? marke(e.redaktionell ? "name" : e.art, e.redaktionell ? "nur Bezeichnung" : "") : "")
      + (geaendert ? ' <small class="grau">' + geaendert + (e.typ === "ebd" ? (geaendert === 1 ? " Prüfschritt" : " Prüfschritte") : (geaendert === 1 ? " Code" : " Codes")) + "</small>" : "")
      + (e.typ === "ebd" && rolle ? ' <small class="grau">Prüfende Rolle: ' + esc(rolle) + "</small>" : "") + '</summary><div class="vv-breit"><table class="vv-liste vv-texte"><thead><tr><th>' + (e.typ === "ebd" ? "Schritt" : "Code") + "</th><th>bisher</th><th>neu</th></tr></thead><tbody>"
      + (zeilen.join("") || '<tr><td colspan="3" class="grau">Das Dokument führt hierzu keine Prüfschritte.</td></tr>') + "</tbody></table></div></details>";
  }
  function ebd(liste, wahl, nurCodes) {
    var l = liste.filter(function (e) { return (!nurCodes || nurCodes[e.code]) && (!wahl.nurAenderungen || (e.art && (wahl.redaktionell || !e.redaktionell))); });
    if (!l.length) return '<p class="vv-hinweis">Keine Änderungen.</p>';
    var zahl = function (typ, art) { return l.filter(function (e) { return e.typ === typ && e.art === art; }).length; };
    var satz = function (typ, name) { return ["geaendert", "neu", "entfallen"].map(function (a) { var n = zahl(typ, a); return n ? n + " " + WORT[a] : ""; }).filter(Boolean).join(", ") || "keine Änderung"; };
    return "<p>EBD: " + satz("ebd") + " · Codelisten: " + satz("codeliste") + "</p>" + l.map(function (e) { return ebdEintrag(e, wahl); }).join("");
  }

  // EBD und Codelisten, die das AHB einer Prüf-ID nennt
  function ebdCodes(e) {
    var codes = Object.create(null);
    e.segmente.forEach(function (s) { s.zeilen.forEach(function (z) { if (z.art === "code") [z.alt, z.neu].forEach(function (c) { if (c && /^(E|S|G|GS)_\d+$/.test(c[0])) codes[c[0]] = true; }); }); });
    return codes;
  }

  // ---- gespeicherter Bericht --------------------------------------------------------------------
  var STIL = [
    ".vv-tab,.vv-liste,.vv-bed{border-collapse:collapse;width:100%;font-size:13px}",
    ".vv-seg{overflow-x:auto}.vv-tab{table-layout:fixed;min-width:940px}.vv-tab td{padding:2px 6px;vertical-align:top;border-bottom:1px solid var(--border);overflow-wrap:anywhere}",
    ".vv-tab td.mitte{border-left:2px solid var(--border)}",
    ".vv-tab col.s{width:7%}.vv-tab col.c{width:7%}.vv-tab col.b{width:20%}.vv-tab col.x{width:16%}",
    ".vv-tab tr.segment td{font-weight:600}.vv-tab td.de{padding-left:18px}.vv-tab td.nr{font-weight:400;color:var(--muted);font-size:11.5px}",
    "td.code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12.5px;white-space:nowrap}.vv-tab td.code{white-space:normal}",
    ".vv-liste th{text-align:left;font-size:12px;color:var(--muted);padding:6px 8px;border-bottom:2px solid var(--border);vertical-align:bottom}",
    ".vv-liste td{padding:5px 8px;border-bottom:1px solid var(--border);vertical-align:top}.vv-liste .z{text-align:right;font-variant-numeric:tabular-nums}",
    ".vv-texte{table-layout:fixed}.vv-texte th:first-child{width:76px}.vv-texte th:nth-child(2):empty{width:130px}.vv-texte td{overflow-wrap:anywhere}",
    ".vv-liste a{color:var(--heading)}.vv-breit{overflow-x:auto}tr.still td{color:var(--muted)}",
    "tr.neu td:not(.leer){background:var(--vv-neu)}tr.weg td:not(.leer){background:var(--vv-weg)}tr.anders td{background:var(--vv-anders)}tr.form td{background:var(--vv-form)}",
    "mark{background:var(--vv-wort);color:inherit;padding:0 1px;border-radius:2px}del{color:var(--muted)}ins{text-decoration:none;background:var(--vv-wort)}",
    ".vv-marke{display:inline-block;font-size:11.5px;font-weight:600;padding:1px 8px;border-radius:9px;white-space:nowrap;color:var(--text);background:var(--vv-anders)}",
    ".vv-marke.neu{background:var(--vv-neu)}.vv-marke.weg{background:var(--vv-weg)}.vv-marke.form{background:var(--vv-form)}",
    ".vv-seg{margin:0 0 20px;scroll-margin-top:130px}.vv-seg h4{margin:0 0 5px;font-size:14px;color:var(--heading)}.vv-seg.aktiv{outline:2px solid var(--accent);outline-offset:5px;border-radius:4px}",
    ".vv-bedingungen{margin:5px 0 0;font-size:12.5px}.vv-bed{table-layout:fixed;font-size:12.5px}.vv-bed col.n{width:62px}.vv-bed td{padding:3px 6px;vertical-align:top;border-bottom:1px dotted var(--border);overflow-wrap:anywhere}",
    ".vv-bedingungen summary,.vv-liste summary{cursor:pointer;color:var(--muted)}.vv-zwei{display:grid;grid-template-columns:1fr 1fr;gap:12px}",
    ".vv-ebd{border-bottom:1px solid var(--border);padding:7px 0}.vv-ebd summary{cursor:pointer;font-size:13.5px}.grau{color:var(--muted);font-weight:400}",
    ".vv-hinweis{padding:8px 12px;border-radius:8px;background:var(--accent-bg);font-size:13.5px}.vv-hinweis.neu{background:var(--vv-neu)}.vv-hinweis.weg{background:var(--vv-weg)}.vv-hinweis.form{background:var(--vv-form)}",
  ].join("\n");
  var FARBEN = "--vv-neu:#dff3e4;--vv-weg:#fbe0de;--vv-anders:#fff2c4;--vv-form:#e9edf2;--vv-wort:#ffd34d;";

  // inhalt: [{titel, html, id}]
  function bericht(titel, unterzeilen, inhalt) {
    return '<!DOCTYPE html>\n<html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">'
      + "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'\"><title>" + esc(titel) + "</title><style>"
      + ":root{--border:#ccd3db;--text:#2a3138;--muted:#5f6b78;--heading:#004b6c;--accent:#004b6c;--accent-bg:#e3eef4;" + FARBEN + "}"
      + "body{font-family:'Segoe UI',-apple-system,Roboto,Helvetica,Arial,sans-serif;color:var(--text);line-height:1.45;margin:0;padding:24px;font-size:14px}h1{font-size:22px;color:var(--heading);margin:0 0 4px}h2{font-size:18px;color:var(--heading);margin:34px 0 10px;border-bottom:2px solid var(--heading);padding-bottom:4px}h3{font-size:15px;color:var(--heading);margin:18px 0 8px}p{margin:4px 0 10px}a{color:var(--accent)}"
      + "details.pid{border-bottom:1px solid var(--border);padding:8px 0}details.pid>summary{cursor:pointer;font-weight:600}@media print{body{padding:0}.vv-seg{break-inside:avoid}}" + STIL + "</style></head><body>"
      + "<h1>" + esc(titel) + "</h1>" + unterzeilen.map(function (u) { return '<p class="grau">' + esc(u) + "</p>"; }).join("")
      + (inhalt.length > 2 ? "<p>" + inhalt.map(function (i) { return '<a href="#' + i.id + '">' + esc(i.titel) + "</a>"; }).join(" · ") + "</p>" : "")
      + inhalt.map(function (i) { return '<h2 id="' + i.id + '">' + esc(i.titel) + "</h2>" + i.html; }).join("") + "</body></html>\n";
  }

  function quellenzeile(name, alt, neu) { return name + ": " + (alt === neu ? alt + " (in beiden Ständen)" : alt + " → " + neu); }

  // Bericht über ein ganzes Format
  function berichtFormat(name, staende, ergebnisListe, alt, neu, ebdListe, wahl) {
    var codes = Object.create(null);
    ergebnisListe.forEach(function (e) { Object.keys(ebdCodes(e)).forEach(function (c) { codes[c] = true; }); });
    var inhalt = [{ id: "uebersicht", titel: "Übersicht", html: "<p>" + esc(zusammenfassung(ergebnisListe)) + "</p>" + uebersicht(ergebnisListe) },
                  { id: "aenderungen", titel: "Änderungen", html: aenderungen(ergebnisListe, alt, neu, wahl) },
                  { id: "bedingungen", titel: "Bedingungen und Pakete", html: bedingungen(alt, neu, wahl) },
                  { id: "schritte", titel: "Prozessschritte", html: prozessschritte(ergebnisListe) }];
    if (ebdListe) inhalt.push({ id: "ebd", titel: "EBD und Codelisten dieser Nachrichten", html: ebd(ebdListe, wahl, codes) });
    inhalt.push({ id: "pruefis", titel: "Prüf-IDs im Einzelnen", html: ergebnisListe.map(function (e) {
      // Sprungziel im Inneren: Der Browser klappt den Abschnitt beim Anspringen auf
      return '<details class="pid"><summary>' + esc(e.pruefi + " " + e.name) + '</summary><div id="pid-' + esc(e.pruefi) + '">' + pruefi(e, alt, neu, wahl) + "</div></details>";
    }).join("") });
    return bericht(name + ": " + staende[0] + " → " + staende[1], [quellenzeile("AHB", alt.quellen.ahb, neu.quellen.ahb), quellenzeile("MIG", alt.quellen.mig, neu.quellen.mig),
      quellenzeile("Prozessschritte", alt.quellen.pid, neu.quellen.pid)], inhalt);
  }
  function berichtPruefi(name, staende, e, alt, neu, wahl) {
    return bericht(name + " " + e.pruefi + " " + e.name + ": " + staende[0] + " → " + staende[1], [quellenzeile("AHB", alt.quellen.ahb, neu.quellen.ahb)],
      [{ id: "pid-" + e.pruefi, titel: e.pruefi + " " + e.name, html: pruefi(e, alt, neu, wahl) }]);
  }

  var api = { esc: esc, STIL: STIL, pruefi: pruefi, uebersicht: uebersicht, zusammenfassung: zusammenfassung, aenderungen: aenderungen, bedingungen: bedingungen,
              prozessschritte: prozessschritte, ebd: ebd, ebdCodes: ebdCodes, berichtFormat: berichtFormat, berichtPruefi: berichtPruefi, quellenzeile: quellenzeile };
  global.EdiVergleichAnsicht = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
