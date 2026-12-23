// seitenhilfe.js - gemeinsame Bausteine der Werkzeugseiten (global EdiSeite).
//
// Vorher standen diese Funktionen wortgleich in mehreren Seiten (Code-Qualitäts-Audit
// N-03, 21.12.2026):
//   - Nachladen der Prüfgrundlagen je Registry-Eintrag (validator.html,
//     ablehnung-abgleich.html): Pfadprüfung, Skript-Cache, Formular-Meta, Bedingungen;
//   - AHB-Regeltabelle der Servicenachrichten (APERAK, CONTRL);
//   - dieselbe Ladelogik nutzt _engine/import-pruefung.js (UTILMD-Masken).
// Benötigt _engine/grundlagen.js (EdiGrund.esc) und wird nach ihm geladen.
(function (global) {
  "use strict";

  // Registry-Einträge steuern, welches Skript geladen wird (Audit 4, BSEC-02): nur
  // Prüfgrundlagen unter <Formatstand>/…/pruef-ids/_name.js und schlichte Variablennamen.
  var REGISTRY_PFAD = /^20\d{4}\/[A-Za-z]+(\/[A-Za-z]+){1,2}\/pruef-ids\/_[a-z-]+\.js$/;
  var REGISTRY_VAR = /^[A-Za-z][A-Za-z0-9]{0,40}$/;

  function pruefeRegistryPfad(pfad, variable) {
    if (!REGISTRY_PFAD.test(String(pfad)) || (variable !== undefined && !REGISTRY_VAR.test(String(variable))))
      throw new Error("Registry-Eintrag ungültig: " + String(pfad).slice(0, 80));
  }

  var skriptCache = {};   // Pfad -> Promise
  var metaCache = {};     // Pfad -> Meta-Objekt (Momentaufnahme)
  var bedCache = {};      // Pfad -> Bedingungen ({nn: {text, art, check}})

  function ladeSkript(pfad) {
    if (!skriptCache[pfad]) skriptCache[pfad] = new Promise(function (res, rej) {
      var s = global.document.createElement("script");
      s.src = pfad;
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error("Skript nicht ladbar: " + pfad)); };
      global.document.body.appendChild(s);
    });
    return skriptCache[pfad];
  }

  // Formular-Meta eines Registry-Eintrags; Momentaufnahme sichern, weil die nächste
  // Ladung dieselbe globale Variable überschreiben kann. `praefix`: Weg von der Seite
  // zur Projektwurzel (Generatorseiten in Unterordnern, _engine/import-pruefung.js).
  // praefix: Weg von der Seite zur Projektwurzel ("" oder "../…/") — nichts anderes.
  // Ein fremder zweiter Wert (früher: die Prüf-ID) ergäbe einen falschen Pfad und eine
  // still leere Prüfgrundlage; deshalb wird er abgewiesen.
  function ladeMeta(eintrag, praefix) {
    if (praefix != null && praefix !== "" && !/^(\.\.\/)+$|^\.\/$/.test(String(praefix)))
      return Promise.reject(new Error("ladeMeta: ungültiges Pfadpräfix " + String(praefix).slice(0, 40)));
    var key = eintrag.metaPfad;
    pruefeRegistryPfad(eintrag.metaPfad, eintrag.metaVar);
    if (metaCache[key]) return Promise.resolve({ alle: metaCache[key] });
    return ladeSkript((praefix || "") + eintrag.metaPfad).then(function () {
      metaCache[key] = global[eintrag.metaVar];
      return { alle: metaCache[key] };
    });
  }

  // Bedingungsdatei des Typs laden (Momentaufnahme, da EdiBedingungen global akkumuliert).
  // Pfad aus metaPfad ableiten (enthält den Formatstand).
  function ladeBedingungen(metaPfad) {
    var pfad = String(metaPfad).replace(/[^/]*$/, "_bedingungen.js");
    pruefeRegistryPfad(pfad);
    if (pfad in bedCache) return Promise.resolve(bedCache[pfad]);
    var vorher = global.EdiBedingungen, paketeVorher = global.EdiPakete;
    global.EdiBedingungen = {};
    global.EdiPakete = {};
    return ladeSkript(pfad).then(
      function () { bedCache[pfad] = global.EdiBedingungen || {}; },
      function () { bedCache[pfad] = {}; }
    ).then(function () {
      // Paketdefinitionen [nP] desselben AHB mitführen (nicht aufzählbar): Die Nummern
      // wiederholen sich je Format, die globale Liste mischte sie bis 23.12.2026.
      Object.defineProperty(bedCache[pfad], "pakete", { value: global.EdiPakete || {}, configurable: true });
      global.EdiBedingungen = vorher || {};
      global.EdiPakete = paketeVorher || {};
      return bedCache[pfad];
    });
  }

  // AHB-Regeltabelle (Segment, Status, Regel) einer Meldungsart; alle Texte kodiert
  // (Sicherheitsaudit 3, ASEC-02).
  function ahbTabelle(box, rules) {
    if (!box) return;
    if (!rules) { box.innerHTML = "<em>Keine AHB-Daten geladen.</em>"; return; }
    var esc = global.EdiGrund.esc;
    var html = '<table class="ahb"><tr><th>Segment</th><th>Status</th><th>Regel</th></tr>';
    rules.segments.forEach(function (s) {
      html += "<tr><td>" + esc(s.name) + '</td><td class="status-' + String(s.status || "").replace(/[^A-Za-z-]/g, "") + '">'
        + esc(s.status) + '</td><td class="expr">' + esc(s.rule) + "</td></tr>";
    });
    box.innerHTML = html + "</table>";
  }

  var api = { REGISTRY_PFAD: REGISTRY_PFAD, REGISTRY_VAR: REGISTRY_VAR, pruefeRegistryPfad: pruefeRegistryPfad,
    ladeSkript: ladeSkript, ladeMeta: ladeMeta, ladeBedingungen: ladeBedingungen, ahbTabelle: ahbTabelle };
  global.EdiSeite = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
