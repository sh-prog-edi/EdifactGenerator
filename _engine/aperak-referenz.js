// _engine/aperak-referenz.js
// ------------------------------------------------------------------
// Vorgangsbezug der APERAK (RFF+TN) — eine Stelle für Generator, Validator-Übergabe und
// Ablehnungs-Abgleich (15.12.2026).
//
// AHB APERAK 1.0 (202604) und 1.1 (202610), Spalten getrennt:
//   Anerkennungsmeldung (BGM 312)  SG2 RFF+TN   Soll [16]
//   Fehlermeldung       (BGM 313)  SG5 RFF+TN   Soll [6]
//   [16] Wenn der referenzierte Nachrichtentyp IFTSTA, INSRPT, UTILMD oder UTILTS ist.
//   [6]  Wenn Fehler innerhalb der Vorgangsebene von IFTSTA, INSRPT, UTILMD oder UTILTS
//        vorhanden.
// MIG APERAK 2.1i/2.2, Bemerkung zu RFF+TN — Herkunft der Vorgangsnummer:
//   IFTSTA: SG4 EQD DE8260 bzw. SG14 CNI DE1490 (abhängig vom Anwendungsfall)
//   INSRPT: SG3 DOC DE1004
//   UTILMD: SG4 IDE DE7402
//   UTILTS: SG5 IDE DE7402
// „Tritt der Verarbeitbarkeitsfehler in einer dieser vier Nachrichtentypen oberhalb der
//  Vorgangsebene auf, ist kein RFF+TN anzugeben.“
// ------------------------------------------------------------------
(function (global) {
  "use strict";

  var TYPEN_MIT_VORGANG = ["IFTSTA", "INSRPT", "UTILMD", "UTILTS"];

  // [16]/[6]: Führt dieser Nachrichtentyp eine Vorgangsebene?
  function mitVorgang(typ) {
    return TYPEN_MIT_VORGANG.indexOf(String(typ || "").trim().toUpperCase()) >= 0;
  }

  // Alle Vorgangsnummern einer zerlegten Nachricht (segmente: [{tag, elemente}]), in der
  // Reihenfolge der Nachricht und ohne Dubletten; leer bei Typen ohne Vorgangsebene.
  function vorgangsnummern(segmente, typ) {
    var quellen = {
      UTILMD: [["IDE", 1]], UTILTS: [["IDE", 1]], INSRPT: [["DOC", 1]],
      IFTSTA: [["EQD", 1], ["CNI", 0]]
    }[String(typ || "").trim().toUpperCase()];
    if (!quellen) return [];
    var aus = [];
    (segmente || []).forEach(function (s) {
      quellen.forEach(function (q) {
        if (s.tag !== q[0]) return;
        var w = String(((s.elemente || [])[q[1]] || [])[0] || "").trim();
        if (w && aus.indexOf(w) < 0) aus.push(w);
      });
    });
    return aus;
  }

  var api = { TYPEN_MIT_VORGANG: TYPEN_MIT_VORGANG, mitVorgang: mitVorgang,
              vorgangsnummern: vorgangsnummern };
  global.AperakReferenz = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
