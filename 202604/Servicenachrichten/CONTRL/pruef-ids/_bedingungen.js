// _bedingungen.js (CONTRL) - Bedingungen des AHB, Quelle: CONTRL AHB 1.0 außerordentliche Veröffentlichung Stand 11.12.2025.
// Texte und Nummern durch werkzeuge/korrigiere_service_bedingungen.py; Prüflogik (check) von Hand.
var contrlBedingungen = {
  "1": { text: "Wenn Angabe möglich.", art: "voraussetzung" },
  "2": { text: "Wenn Syntaxfehler in UNH vorhanden.", art: "voraussetzung" },
  "3": { text: "Wenn Syntaxfehler in UNT vorhanden.", art: "voraussetzung" },
  "5": { text: "Wenn Fehler auf Segment(gruppen)ebene vorhanden.", art: "voraussetzung" },
  "6": { text: "Wenn Fehler auf Datenelement-, Gruppendatenelement- oder Datengruppenebene vorhanden.", art: "voraussetzung" },
  "8": { text: "Wenn SG1 UCM DE0013 vorhanden.", art: "voraussetzung" },
  "9": { text: "Wenn SG1 UCM DE0013 nicht vorhanden.", art: "voraussetzung" },
};
if (typeof window!=='undefined') window.EdiBedingungen = Object.assign(window.EdiBedingungen||{}, contrlBedingungen);
if (typeof module!=='undefined') module.exports = contrlBedingungen;

// --- Aktualisierung aus der AHB-Extraktion (maschinell, nicht von Hand pflegen) ---
// Texte aus der AHB-Extraktion desselben Formatstands. _ahbNachtrag: Bedingungen, die ein Formular
// nennt, die oben aber fehlen. _ahbAktualisierung: Bedingungen, deren Wortlaut von oben abweicht;
// ersetzt nur den Text, Art und Prüflogik bleiben.
var _ahbNachtrag = {};
var _ahbAktualisierung = {};
if (typeof window !== 'undefined') {
    window.EdiBedingungen = window.EdiBedingungen || {};
    Object.keys(_ahbNachtrag).forEach(function (nr) {
        if (!window.EdiBedingungen[nr]) window.EdiBedingungen[nr] = _ahbNachtrag[nr];
    });
    Object.keys(_ahbAktualisierung).forEach(function (nr) {
        var alt = window.EdiBedingungen[nr] || {};
        var neu = {}; Object.keys(alt).forEach(function (k) { neu[k] = alt[k]; });
        neu.text = _ahbAktualisierung[nr];
        window.EdiBedingungen[nr] = neu;
    });
}
// --- Ende Aktualisierung ---
