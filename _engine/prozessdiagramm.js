// prozessdiagramm.js - Sequenzdiagramm der Prozesskette als SVG (global EdiProzessdiagramm).
//
// Zeichnet einen Teil des Ablaufs in der Form der GPKE: Rollen mit Lebenslinien, nummerierte Aktionen, „ref“ als
// Schleife an der Rolle, Rahmen opt/alt/par mit ihrer Bedingung. Den Aufbau nennt `teil.diagramm` in den Ablaufdaten.
//
//   zeichne({ teil, aktionen, zustand(aktion), namen, kurz }) -> SVG-Text
//   namen: { LFA: "E/G" } wer in diesem Lauf an einer Lebenslinie steht; kurz: Anzeigenamen der Rollen
//   zustand: { stand: "fertig"|"teil"|"offen"|"verweis"|"entfaellt", aktuell, rolle (am Zug), blass, pids: [{ pid, da, gewaehlt }], tipp }
// Farben und Schrift stehen als Klassen im CSS der Seite (prozesskette.html).
(function (global) {
  "use strict";
  var Grund = global.EdiGrund || (typeof require === "function" ? require("./grundlagen.js") : null);
  function esc(s) { return Grund.esc(s); }

  var BREITE = 700, RAND = 70, ZEILE = 15, LABEL = 196, SCHLEIFE = 36;
  var STELLEN = { 2: [150, 450], 3: [110, 350, 590], 4: [112, 352, 566, 650], 5: [288, 478, 540, 606, 668] };
  // Zeichenbreite geschätzt (Mittelwert der Systemschriften), damit das Diagramm ohne Messung im Browser entsteht
  function breite(text, groesse, fett) {
    var b = 0;
    for (var i = 0; i < text.length; i++) b += /[ilj.,;:|!()\[\]\/ft-]/.test(text[i]) ? 0.33 : /[mwMW%]/.test(text[i]) ? 0.88 : /[A-ZÄÖÜ]/.test(text[i]) ? 0.68 : 0.52;
    return b * groesse * (fett ? 1.06 : 1);
  }
  function umbruch(text, platz, groesse, fett) {
    var zeilen = [""];
    text.split(" ").forEach(function (w) {
      var z = zeilen[zeilen.length - 1], neu = z ? z + " " + w : w;
      if (z && breite(neu, groesse, fett) > platz) zeilen.push(w); else zeilen[zeilen.length - 1] = neu;
    });
    return zeilen;
  }

  function zeichne(o) {
    var d = o.teil.diagramm, xs = d.stellen || STELLEN[d.rollen.length], x = {}, baender = [], rahmen = [], oben = [], y = 10;
    d.rollen.forEach(function (r, i) { x[r] = xs[i]; });
    var aktion = function (nr) { return o.aktionen.find(function (a) { return a.teil === o.teil.id && a.nr === nr && !a.zusatz; }); };
    var text = function (zeilen, px, py, anker, klasse) {
      return '<text class="' + klasse + '" text-anchor="' + anker + '">' + zeilen.map(function (z, i) {
        return '<tspan x="' + px + '" y="' + (py + i * ZEILE) + '">' + esc(z) + "</tspan>"; }).join("") + "</text>";
    };

    // Waagerechte Ausdehnung eines Elements, vor dem Zeichnen: Rahmen umschließen ihren Inhalt
    function spanne(e) {
      if (typeof e === "string") {
        var a = aktion(e);
        if (!a.ref) return [Math.min(x[a.von], x[a.an]) - 8, Math.max(x[a.von], x[a.an]) + 8];
        return linksPlatz(a) ? [x[a.von] - LABEL - 8, x[a.von] + SCHLEIFE + 12 + 41 * Math.min(3, o.zustand(a).pids.length)] : [x[a.von] - 8, x[a.von] + SCHLEIFE + LABEL + 8];
      }
      var s = [BREITE, 0];
      e.zweige.forEach(function (z) { z.inhalt.forEach(function (k) { var t = spanne(k); s = [Math.min(s[0], t[0]), Math.max(s[1], t[1])]; }); });
      s = [s[0] - 9, s[1] + 9];
      if (s[1] - s[0] < 300) s[1] = s[0] + 300;
      return s;
    }
    function linksPlatz(a) { return x[a.von] - LABEL - 10 > RAND; }

    function pidReihe(pids, px, py, anker) {
      var b = 41, start = anker === "middle" ? px - pids.length * b / 2 : px;
      return pids.map(function (p, i) {
        var kx = start + i * b;
        return '<g class="dpid' + (p.da ? " da" : "") + (p.gewaehlt ? " gewaehlt" : "") + '"' + (p.da ? ' data-pid="' + esc(p.pid) + '" role="button" tabindex="0" aria-label="Nachricht ' + esc(p.pid.split("_")[0]) + ' öffnen"' : "") + ">"
          + '<rect x="' + (kx + 1) + '" y="' + (py - 11) + '" width="' + (b - 3) + '" height="15" rx="3"/>'
          + '<text x="' + (kx + b / 2 - 0.5) + '" y="' + py + '" text-anchor="middle">' + esc(p.pid.split("_")[0]) + "</text></g>";
      }).join("");
    }
    function male(nr) {
      var a = aktion(nr), z = o.zustand(a), start = y, s = "", von = x[a.von];
      var titel = a.nr + ". " + a.titel;
      if (a.ref) {
        var zeilen = umbruch(titel, LABEL - 6, 12), links = linksPlatz(a), h = Math.max(zeilen.length * ZEILE, 20);
        var ym = y + 6 + (h - 20) / 2;
        s += text(zeilen, links ? von - 7 : von + SCHLEIFE + 7, y + 16 + (h - zeilen.length * ZEILE) / 2, links ? "end" : "start", "dtext");
        s += '<path class="dpfeil" d="M' + von + " " + ym + "h" + (SCHLEIFE - 6) + "q6 0 6 6v8q0 6 -6 6h" + (6 - SCHLEIFE) + '"/>'
          + spitze(von, ym + 20, 1, false);
        // Prüf-IDs neben der Schleife, höchstens drei je Reihe
        var reihen = [];
        z.pids.forEach(function (p, i) { if (i % 3 === 0) reihen.push([]); reihen[reihen.length - 1].push(p); });
        var px = links ? von + SCHLEIFE + 8 : von + SCHLEIFE + 7;
        if (links) reihen.forEach(function (r, i) { s += pidReihe(r, px, ym + 15 + (i - (reihen.length - 1) / 2) * 18, "start"); });
        else { s += pidReihe(z.pids, px, y + 18 + zeilen.length * ZEILE, "start"); h += 18; }
        y += Math.max(h, reihen.length * 18) + 14;
      } else {
        var an = x[a.an], platz = Math.abs(an - von), mitte = (an + von) / 2, l = umbruch(titel, platz - 16, 12), yp = y + 10 + l.length * ZEILE;
        s += text(l, mitte, y + 16, "middle", "dtext");
        s += '<path class="dpfeil' + (d.antwort.indexOf(nr) >= 0 ? " antwort" : "") + '" d="M' + von + " " + yp + "H" + an + '"/>'
          + spitze(an, yp, an > von ? -1 : 1, d.start.indexOf(nr) >= 0);
        s += pidReihe(z.pids, mitte, yp + 16, "middle");
        y = yp + 28;
      }
      var klasse = "dakt " + z.stand + (z.aktuell ? " aktuell " + esc(z.rolle) : "") + (z.blass ? " blass" : "");
      if (z.aktuell) baender.push('<rect class="dband ' + esc(z.rolle) + '" x="2" y="' + start + '" width="' + (BREITE - 4) + '" height="' + (y - start - 2) + '" rx="5"/>');
      if (z.aktuell) s = '<g class="djetzt"><path d="M8 ' + (start + 8) + "h44l9 10l-9 10h-44z" + '"/><text x="31" y="' + (start + 22) + '" text-anchor="middle">jetzt</text></g>' + s;
      else if (z.stand === "fertig" || z.stand === "teil") s += '<path class="dhaken" d="M' + 24 + " " + ((start + y) / 2 - 3) + 'l5 5l9 -10"/>';
      oben.push('<g class="' + klasse + '"' + (z.aktuell ? ' data-aktuell="1"' : "") + ' data-aktion="' + esc(a.teil + a.nr) + '"><title>' + esc(z.tipp) + "</title>" + s + "</g>");
    }
    // Pfeilspitze: am Anfang des Diagramms gefüllt, sonst offen; richtung = Seite, zu der die Spitze ausläuft
    function spitze(px, py, richtung, voll) {
      var p = "M" + (px + richtung * 9) + " " + (py - 5) + "L" + px + " " + py + "L" + (px + richtung * 9) + " " + (py + 5);
      return '<path class="dspitze' + (voll ? " voll" : "") + '" d="' + p + (voll ? "Z" : "") + '"/>';
    }
    function maleRahmen(r) {
      var s = spanne(r), y0 = y, teile = "";
      var tot = r.zweige.every(function (z) { return entfaellt(z.inhalt); });
      r.zweige.forEach(function (z, i) {
        var links = s[0] + (i ? 12 : 46), l = umbruch("[" + z.wenn + "]", s[1] - links - 6, 11.5, true);
        if (i) teile += '<path class="dtrenner" d="M' + s[0] + " " + y + "H" + s[1] + '"/>';
        teile += '<g class="' + (entfaellt(z.inhalt) ? "entfaellt" : "") + '">' + text(l, links, y + 15, "start", "dwenn") + "</g>";
        y += l.length * ZEILE + 7;
        z.inhalt.forEach(male1);
        y += 4;
      });
      rahmen.push('<g class="drahmen' + (tot ? " entfaellt" : "") + '"><rect x="' + s[0] + '" y="' + y0 + '" width="' + (s[1] - s[0]) + '" height="' + (y - y0) + '" rx="2"/></g>');
      oben.push('<g class="drahmen marke' + (tot ? " entfaellt" : "") + '"><path d="M' + s[0] + " " + (y0 + 19) + "h30l8 -8v-11h-38z" + '"/><text x="' + (s[0] + 16) + '" y="' + (y0 + 14) + '" text-anchor="middle">' + esc(r.art) + "</text></g>");
      oben.push(teile);
      y += 8;
    }
    function entfaellt(inhalt) {
      return inhalt.every(function (e) { return typeof e === "string" ? o.zustand(aktion(e)).stand === "entfaellt"
        : e.zweige.every(function (z) { return entfaellt(z.inhalt); }); });
    }
    function male1(e) { if (typeof e === "string") male(e); else maleRahmen(e); }

    d.inhalt.forEach(male1);
    var linien = d.rollen.map(function (r) { return '<path class="dlinie" d="M' + x[r] + " 0V" + (y + 4) + '"/>'; }).join("");
    var kopf = d.rollen.map(function (r) {
      var n = (o.namen || {})[r] || (d.namen || {})[r], e = (o.kurz || {})[r] || r, b = n ? 82 : 58;
      return '<g class="drolle ' + esc(r) + '"><rect x="' + (x[r] - b / 2) + '" y="8" width="' + b + '" height="30" rx="3"/>'
        // Zwei Wörter stehen untereinander wie in der GPKE („weiterer MSB“)
        + (n || e.indexOf(" ") < 0 ? '<text x="' + x[r] + '" y="28" text-anchor="middle">' + esc(n ? n + " = " + e : e) + "</text>"
          : e.split(" ").map(function (w, i) { return '<text class="klein" x="' + x[r] + '" y="' + (21 + 12 * i) + '" text-anchor="middle">' + esc(w) + "</text>"; }).join("")) + "</g>";
    }).join("");
    // Zwei Bilder: Der Kopf mit den Rollen bleibt beim Blättern stehen. Bänder und Rahmen liegen unter den Lebenslinien.
    return '<svg class="diagramm kopf" viewBox="0 0 ' + BREITE + ' 39" aria-hidden="true">' + kopf + "</svg>"
      + '<svg class="diagramm" viewBox="0 0 ' + BREITE + " " + (y + 6) + '" role="group" aria-label="Sequenzdiagramm ' + esc(o.teil.titel) + '">'
      + baender.join("") + rahmen.reverse().join("") + linien + oben.join("") + "</svg>";
  }

  var api = { zeichne: zeichne };
  global.EdiProzessdiagramm = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
