// _bedingungen.js (ORDCHG) - Bedingungen des AHB; der Wortlaut entspricht dem PDF (Abgleich 27.12.2026).
// Erste Fassung mit kohlrahbi (Hochfrequenz) gelesen; Änderungen trägt die Pipeline im Block unten nach.
var ordchgBedingungen = {
  "1": { text: "MP-ID nur aus Sparte Strom", art: "voraussetzung" },
  "2": { text: "Wenn BGM+Z51 (Sperrung) vorhanden", art: "voraussetzung" },
  "3": { text: "Wenn BGM+Z52 (Entsperrung) vorhanden", art: "voraussetzung" },
  "4": { text: "wenn im DE3155 in demselben COM der Code EM vorhanden ist", art: "voraussetzung" },
  "5": { text: "wenn im DE3155 in demselben COM der Code TE / FX / AJ / AL vorhanden ist", art: "voraussetzung" },
  "490": { text: "wenn Wert in diesem DE, an der Stelle CCYYMMDDHHMM ein Zeitpunkt aus dem angegeben Zeitraum der Tabelle Kapitel 3.5 „Übersicht gesetzliche deutsche Sommerzeit (MESZ)“ der Spalten:\n›\t„Sommerzeit (MESZ) von“ Darstellung in UTC und\n›\t„Sommerzeit (MESZ) bis“ Darstellung in UTC ist.", art: "voraussetzung" },
  "491": { text: "wenn Wert in diesem DE, an der Stelle CCYYMMDDHHMM ein Zeitpunkt aus dem angegeben Zeitraum der Tabelle Kapitel 3.6 „Übersicht gesetzliche deutsche Zeit (MEZ)“ der Spalten: \n›\t„Winterzeit (MEZ) von“ Darstellung in UTC und\n›\t„Winterzeit (MEZ) bis“ Darstellung in UTC ist.", art: "voraussetzung" },
  "492": { text: "wenn MP-ID in NAD+MR aus Sparte Strom", art: "voraussetzung" },
  "493": { text: "wenn MP-ID in NAD+MR aus Sparte Gas", art: "voraussetzung" },
  "494": { text: "Das hier genannte Datum muss der Zeitpunkt sein, zu dem das Dokument erstellt wurde, oder ein Zeitpunkt, der davor liegt.", art: "voraussetzung" },
  "500": { text: "Hinweis: Dokumentennummer aus BGM DE1004 der ORDERS", art: "hinweis" },
  "501": { text: "Hinweis: Wert aus BGM+Z33 DE1004 der IFTSTA mit der die Information über den Entsperrauftrag übermittelt wurde", art: "hinweis" },
  "502": { text: "Hinweis: Vorgangsnummer aus CNI DE1490 der IFTSTA mit BGM+Z33 mit der die Information über den Entsperrauftrag übermittelt wurde", art: "hinweis" },
  "503": { text: "Hinweis: Es darf nur eine Information im DE3148 übermittelt werden", art: "hinweis" },
  "931": { text: "Format: ZZZ = +00", art: "format" },
  "932": { text: "Format: HHMM = 2200", art: "format" },
  "933": { text: "Format: HHMM = 2300", art: "format" },
  "934": { text: "Format: HHMM = 0400", art: "format" },
  "935": { text: "Format: HHMM = 0500", art: "format" },
  "939": { text: "Format: Die Zeichenkette muss die Zeichen @ und . enthalten", art: "format" },
  "940": { text: "Format: Die Zeichenkette muss mit dem Zeichen + beginnen und danach dürfen nur noch Ziffern folgen", art: "format" },
};
if (typeof window!=='undefined') window.EdiBedingungen = Object.assign(window.EdiBedingungen||{}, ordchgBedingungen);
if (typeof module!=='undefined') module.exports = ordchgBedingungen;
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

// --- Paketdefinitionen aus der AHB-Pakettabelle (maschinell, nicht von Hand pflegen) ---
// Quelle: Pakettabelle im AHB ORDCHG 1.0a. Je Paket die Voraussetzung (Ausdruck)
// und die Texte der darin verwendeten Bedingungen.
var _ahbPakete = {
  "1": {
    "voraussetzung": "",
    "text": "Hinweis: Das ist das Standardpaket, wenn keine Bedingung zum Tragen kommt, z. B. im COM-Segment."
  }
};
if (typeof window !== 'undefined') window.EdiPakete = Object.assign(window.EdiPakete || {}, _ahbPakete);
// --- Ende Paketdefinitionen ---
