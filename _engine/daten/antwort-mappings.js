// antwort-mappings.js - Kuratierte Zuordnung: eingehende Nachricht -> mögliche
// Antwortnachrichten (vorbefülltes Generator-Formular). Belege je Zuordnung:
// die Ziel-Prüf-IDs führen RFF+AAG (Angebotsnummer) bzw. DOC/MOA/DTM. RFF+ACW der REMADV
// verweist auf eine abgelehnte COMDIS ([510]), nicht auf die Rechnung — sie bleibt leer.
//
// Feldadressierung Ziel: seg + optional qualDe/qual (Qualifier-DE und -Code der
// Ziel-Instanz) + de (zu setzendes DE). bereich: kopf | pos | schluss.
// Quelle: seg/qual/de wie im Validator-Decoder;
// konv: 'datum303' wandelt CCYYMMDDHHMM+00 in das Formularformat TT.MM.JJJJ HH:MM.
// minusBei: BGM-Codes der Quelle, bei denen der Betrag mit (-1) multipliziert wird (REMADV-AHB [3]).
// sparten: Quell-Prüf-IDs, zu denen die Antwort laut Anwendungsübersicht nur in dieser Sparte gehört.
var antwortMappings = [
  {
    quelleFormat: "QUOTES",
    ziele: [{
      label: "Bestellung (ORDERS) zum Angebot erzeugen",
      zielFormat: "ORDERS",
      // Angebots-Prüf-ID -> Bestell-Prüf-ID (AHB-Paare, je mit RFF+AAG belegt)
      pruefiMap: { "15001": "17001", "15002": "17005", "15003": "17007",
                   "15004": "17131", "15005": "17011" },
      tauscheRichtung: true,
      felder: [
        { seg: "RFF", qualDe: "1153", qual: "AAG", de: "1154", bereich: "kopf",
          quelle: { seg: "BGM", de: "1004" } },
        { seg: "RFF", qualDe: "1153", qual: "ACW", de: "1154", bereich: "kopf",
          quelle: { seg: "RFF", qual: "ACW", de: "1154" } },   // PRICAT, auf der das Angebot beruht ([578])
      ],
      positionen: {
        quelleSeg: "LIN",
        felder: [
          { seg: "RFF", qualDe: "1153", qual: "Z03", de: "1154",
            quelle: { de: "1082" } },
          { seg: "PIA", de: "7140", quelle: { de: "7140" } },
        ],
      },
    }],
  },
  {
    quelleFormat: "INVOIC",
    ziele: [
      {
        label: "Zahlungsavis (REMADV 33001 – Bestätigung) erzeugen",
        zielFormat: "REMADV",
        pruefiFest: "33001",
        tauscheRichtung: true,
        felder: [
          { seg: "BGM", de: "1001", bereich: "kopf", wertFest: "481" },
          { seg: "MOA", qualDe: "5025", qual: "12", de: "5004", bereich: "schluss",
            quelle: { seg: "MOA", qual: "9", de: "5004", minusBei: ["389", "Z25"] } },
        ],
        positionen: {
          einzeln: true,  // eine Position (SG5) je Quellrechnung
          felder: [
            { seg: "DOC", qualDe: "1001", de: "1001", quelle: { seg: "BGM", de: "1001" } },
            { seg: "DOC", de: "1004", quelle: { seg: "BGM", de: "1004" } },
            { seg: "MOA", qualDe: "5025", qual: "9", de: "5004",
              quelle: { seg: "MOA", qual: "9", de: "5004" } },
            { seg: "MOA", qualDe: "5025", qual: "12", de: "5004",
              quelle: { seg: "MOA", qual: "9", de: "5004", minusBei: ["389", "Z25"] } },
            { seg: "DTM", qualDe: "2005", qual: "137", de: "2380",
              quelle: { seg: "DTM", qual: "137", de: "2380", konv: "datum303" } },
          ],
        },
      },
      {
        label: "Abweisung (REMADV 33002) erzeugen",
        zielFormat: "REMADV",
        // Rechnungen, auf die laut Anwendungsübersicht 33002 antwortet (31001-31003 in Strom: 33003/33004)
        pruefiMap: { "31001": "33002", "31002": "33002", "31003": "33002", "31004": "33002", "31005": "33002",
                     "31006": "33002", "31007": "33002", "31008": "33002", "31010": "33002", "31011": "33002" },
        sparten: { "31001": "Gas", "31002": "Gas", "31003": "Gas" },
        tauscheRichtung: true,
        hinweis: "Antwortcode (AJT) im Formular wählen.",
        felder: [
          { seg: "BGM", de: "1001", bereich: "kopf", wertFest: "239" },
          { seg: "MOA", qualDe: "5025", qual: "12", de: "5004", bereich: "schluss",
            wertFest: "0" },
        ],
        positionen: {
          einzeln: true,
          felder: [
            { seg: "DOC", qualDe: "1001", de: "1001", quelle: { seg: "BGM", de: "1001" } },
            { seg: "DOC", de: "1004", quelle: { seg: "BGM", de: "1004" } },
            { seg: "MOA", qualDe: "5025", qual: "9", de: "5004",
              quelle: { seg: "MOA", qual: "9", de: "5004" } },
            { seg: "MOA", qualDe: "5025", qual: "12", de: "5004", wertFest: "0" },
            { seg: "DTM", qualDe: "2005", qual: "137", de: "2380",
              quelle: { seg: "DTM", qual: "137", de: "2380", konv: "datum303" } },
          ],
        },
      },
      {
        label: "Abweisung Strom, Kopf und Summe (REMADV 33003) erzeugen",
        zielFormat: "REMADV",
        // Rechnungen, auf die laut Anwendungsübersicht 33003 antwortet
        pruefiMap: { "31001": "33003", "31002": "33003", "31003": "33003", "31009": "33003" },
        sparten: { "31001": "Strom", "31002": "Strom", "31003": "Strom" },
        tauscheRichtung: true,
        hinweis: "Antwortcode (AJT) im Formular wählen.",
        felder: [
          { seg: "BGM", de: "1001", bereich: "kopf", wertFest: "239" },
          { seg: "MOA", qualDe: "5025", qual: "12", de: "5004", bereich: "schluss",
            wertFest: "0" },
        ],
        positionen: {
          einzeln: true,
          felder: [
            { seg: "DOC", qualDe: "1001", de: "1001", quelle: { seg: "BGM", de: "1001" } },
            { seg: "DOC", de: "1004", quelle: { seg: "BGM", de: "1004" } },
            { seg: "MOA", qualDe: "5025", qual: "9", de: "5004",
              quelle: { seg: "MOA", qual: "9", de: "5004" } },
            { seg: "MOA", qualDe: "5025", qual: "12", de: "5004", wertFest: "0" },
            { seg: "DTM", qualDe: "2005", qual: "137", de: "2380",
              quelle: { seg: "DTM", qual: "137", de: "2380", konv: "datum303" } },
          ],
        },
      },
      {
        label: "Abweisung Strom, Position (REMADV 33004) erzeugen",
        zielFormat: "REMADV",
        // Rechnungen, auf die laut Anwendungsübersicht 33004 antwortet
        pruefiMap: { "31001": "33004", "31002": "33004", "31003": "33004", "31009": "33004" },
        sparten: { "31001": "Strom", "31002": "Strom", "31003": "Strom" },
        tauscheRichtung: true,
        hinweis: "Antwortcode (AJT) im Formular wählen.",
        felder: [
          { seg: "BGM", de: "1001", bereich: "kopf", wertFest: "239" },
          { seg: "MOA", qualDe: "5025", qual: "12", de: "5004", bereich: "schluss",
            wertFest: "0" },
        ],
        positionen: {
          einzeln: true,
          felder: [
            { seg: "DOC", qualDe: "1001", de: "1001", quelle: { seg: "BGM", de: "1001" } },
            { seg: "DOC", de: "1004", quelle: { seg: "BGM", de: "1004" } },
            { seg: "MOA", qualDe: "5025", qual: "9", de: "5004",
              quelle: { seg: "MOA", qual: "9", de: "5004" } },
            { seg: "MOA", qualDe: "5025", qual: "12", de: "5004", wertFest: "0" },
            { seg: "DTM", qualDe: "2005", qual: "137", de: "2380",
              quelle: { seg: "DTM", qual: "137", de: "2380", konv: "datum303" } },
          ],
        },
      },
    ],
  },
];
if (typeof module !== 'undefined') module.exports = antwortMappings;
