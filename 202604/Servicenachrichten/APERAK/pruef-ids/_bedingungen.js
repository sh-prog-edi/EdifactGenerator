// _bedingungen.js (APERAK) - Bedingungen des AHB, Quelle: APERAK AHB 1.0 Fehlerkorrektur Stand 30.09.2025.
// Texte und Nummern durch werkzeuge/korrigiere_service_bedingungen.py; Prüflogik (check) von Hand.
var aperakBedingungen = {
  "1": { text: "Wenn SG3 CTA+IC vorhanden.", art: "voraussetzung", check: {"tag": "CTA", "qual": "IC", "neg": false} },
  "2": { text: "Wenn fehlerhafter Inhalt vorhanden.", art: "voraussetzung" },
  "3": { text: "Wenn für weitere Fehlerangabe benötigt.", art: "voraussetzung" },
  "4": { text: "Wenn in dieser SG4, RFF+TN nicht vorhanden.", art: "voraussetzung" },
  "5": { text: "Wenn SG4 ERC+Z29 vorhanden.", art: "voraussetzung", check: {"tag": "ERC", "qual": "Z29", "neg": false} },
  "6": { text: "Wenn Fehler innerhalb der Vorgangsebene von IFTSTA, INSRPT, UTILMD oder UTILTS vorhanden.", art: "voraussetzung" },
  "7": { text: "Wenn SG4 ERC+Z21 vorhanden.", art: "voraussetzung", check: {"tag": "ERC", "qual": "Z21", "neg": false} },
  "8": { text: "Wenn SG4 ERC+Z16 vorhanden.", art: "voraussetzung" },
  "9": { text: "Wenn SG4 ERC+Z35 vorhanden.", art: "voraussetzung", check: {"tag": "ERC", "qual": "Z35", "neg": false} },
  "10": { text: "Wenn SG4 ERC+Z38 vorhanden.", art: "voraussetzung", check: {"tag": "ERC", "qual": "Z38", "neg": false} },
  "11": { text: "Wenn SG4 ERC+Z39 vorhanden.", art: "voraussetzung", check: {"tag": "ERC", "qual": "Z39", "neg": false} },
  "12": { text: "Wenn SG4 ERC+Z41 vorhanden.", art: "voraussetzung", check: {"tag": "ERC", "qual": "Z41", "neg": false} },
  "13": { text: "Wenn SG4 ERC+Z40 vorhanden.", art: "voraussetzung", check: {"tag": "ERC", "qual": "Z40", "neg": false} },
  "14": { text: "Wenn im DE3155 in demselben COM der Code EM vorhanden ist", art: "voraussetzung" },
  "15": { text: "Wenn im DE3155 in demselben COM der Code TE / FX / AJ / AL vorhanden ist", art: "voraussetzung" },
  "16": { text: "Wenn der referenzierte Nachrichtentyp IFTSTA, INSRPT, UTILMD oder UTILTS ist.", art: "voraussetzung" },
  "494": { text: "Das hier genannte Datum muss der Zeitpunkt sein, zu dem das Dokument erstellt wurde, oder ein Zeitpunkt, der davor liegt", art: "voraussetzung" },
  "500": { text: "Hinweis: Für Folgeprozesse.", art: "hinweis" },
  "501": { text: "Hinweis: Für Initialprozesse.", art: "hinweis" },
  "502": { text: "Hinweis: Es darf nur eine Information im DE3148 übermittelt werden", art: "hinweis" },
  "931": { text: "Format: ZZZ = +00", art: "format" },
  "939": { text: "Format: Die Zeichenkette muss die Zeichen @ und . enthalten", art: "format" },
  "940": { text: "Format: Die Zeichenkette muss mit dem Zeichen + beginnen und danach dürfen nur noch Ziffern folgen", art: "format" },
};
if (typeof window!=='undefined') window.EdiBedingungen = Object.assign(window.EdiBedingungen||{}, aperakBedingungen);
if (typeof module!=='undefined') module.exports = aperakBedingungen;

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
