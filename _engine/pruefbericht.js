// _engine/pruefbericht.js
// ---------------------------------------------------------------------------
// Prüfbericht des Validators als Datei: CSV (für Tabellenkalkulation, Ticket,
// Rückfrage beim Marktpartner) oder JSON (für Werkzeuge). Jede Zeile ist ein Befund
// mit fester Kennung (EG-…, siehe BEFUND_KATALOG in ahb-validator.js und
// docs/BEFUNDKENNUNGEN.md), Stufe, Segmentnummer und Text.
//
// berichte: [{ label, format, pruefi, stand, res }]  (res = Ergebnis von validiere)
// ---------------------------------------------------------------------------
(function (global) {
  "use strict";

  function zeilen(berichte, befundListe) {
    var out = [];
    (berichte || []).forEach(function (b, n) {
      if (!b.res) {
        out.push({ nachricht: b.label || "Nachricht " + (n + 1), format: b.format || "",
                   pruefi: b.pruefi || "", stand: b.stand || "", id: "EG-R00",
                   titel: "Nachricht nicht erkannt", stufe: "Fehler", segment: "", roh: "",
                   text: b.fehler || "" });
        return;
      }
      befundListe(b.res).forEach(function (x) {
        out.push({ nachricht: b.label || "Nachricht " + (n + 1), format: b.format || "",
                   pruefi: b.pruefi || "", stand: b.stand || "", id: x.id, titel: x.titel,
                   stufe: x.stufe, segment: x.segment == null ? "" : x.segment,
                   roh: x.roh || "", text: x.text });
      });
    });
    return out;
  }

  // CSV nach RFC 4180 mit Semikolon (deutsches Excel) und BOM, damit Umlaute stimmen.
  function alsCsv(berichte, befundListe) {
    var kopf = ["Nachricht", "Format", "Prüf-ID", "Formatstand", "Kennung", "Befundart",
                "Stufe", "Segment-Nr.", "Segment", "Befund"];
    var feld = function (v) {
      v = String(v == null ? "" : v);
      // Schutz vor Formel-Injection (OWASP „CSV Injection"): Segmente und Befundtexte
      // stammen aus fremden Dateien. Beginnt ein Wert mit = + - @ oder Tab/CR, wertet
      // Excel ihn als Formel (z. B. =HYPERLINK(...)) — ein vorangestelltes Apostroph
      // macht ihn zu Text (Audit W6, 07.12.2026).
      if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
      return /[";\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    var z = zeilen(berichte, befundListe).map(function (r) {
      return [r.nachricht, r.format, r.pruefi, r.stand, r.id, r.titel, r.stufe, r.segment,
              r.roh, r.text].map(feld).join(";");
    });
    return "﻿" + [kopf.join(";")].concat(z).join("\r\n") + "\r\n";
  }

  function alsJson(berichte, befundListe, erstellt) {
    return JSON.stringify({
      erstellt: erstellt || new Date().toISOString(),
      werkzeug: "EdifactGenerator-Validator",
      befunde: zeilen(berichte, befundListe),
    }, null, 2);
  }

  // Pruefbericht_<Prüf-ID oder "Datei">_<JJJJMMTT_hhmm>.<endung>
  function dateiname(berichte, endung, jetzt) {
    var d = jetzt || new Date();
    var p = function (n) { return String(n).padStart(2, "0"); };
    var pids = (berichte || []).map(function (b) { return b.pruefi; }).filter(Boolean);
    // Prüf-ID stammt aus der geprüften Datei (RFF+Z13): im Dateinamen nur Buchstaben,
    // Ziffern, _ und - (Sicherheitsaudit 3, ASEC-09)
    var teil = pids.length === 1 ? String(pids[0]).replace(/[^A-Za-z0-9ÄÖÜäöüß_-]/g, "_").slice(0, 40)
      : (pids.length ? "Datei" : "unbekannt");
    return "Pruefbericht_" + teil + "_" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate())
      + "_" + p(d.getHours()) + p(d.getMinutes()) + "." + endung;
  }

  function herunterladen(inhalt, name, typ) {
    var blob = new Blob([inhalt], { type: typ });
    var url = global.URL.createObjectURL(blob);
    var a = global.document.createElement("a");
    a.href = url; a.download = name;
    global.document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { global.URL.revokeObjectURL(url); }, 1000);
  }

  var api = { zeilen: zeilen, alsCsv: alsCsv, alsJson: alsJson, dateiname: dateiname,
              herunterladen: herunterladen };
  global.EdiPruefbericht = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
