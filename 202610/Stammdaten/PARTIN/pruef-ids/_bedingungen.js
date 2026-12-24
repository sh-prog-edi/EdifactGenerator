// _bedingungen.js (PARTIN) - AHB-Bedingungen via kohlrahbi-Parser (an unser docx-Layout adaptiert).
// parse_conditions_from_string (kohlrahbi/Hochfrequenz), Quelle AHB_PARTIN_1.0f_20260401_20260930_20260401_ooox_11943.docx.
var partinBedingungen = {
  "1": { text: "Nur MP-ID aus Sparte Strom", art: "voraussetzung" },
  "2": { text: "Wenn der Code im DE3207 in der \"EDI@Energy Codeliste der europäischen Ländercodes\" in der Spalte \"PLZ vorhanden\" ein \"X\" enthält", art: "voraussetzung" },
  "3": { text: "wenn vorhanden", art: "voraussetzung" },
  "4": { text: "Wenn Vorgängerversion vorhanden", art: "voraussetzung" },
  "5": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF", art: "voraussetzung" },
  "6": { text: "wenn im DE3155 im demselben COM der Code EM vorhanden ist", art: "voraussetzung" },
  "7": { text: "wenn im DE3155 im demselben COM der Code TE / FX / AJ / AL vorhanden ist", art: "voraussetzung" },
  "8": { text: "wenn im DE3155 im demselben COM der Code TE / FX vorhanden ist", art: "voraussetzung" },
  "9": { text: "Wenn die Kommunikationsdaten vom Absender nicht mehr aktiv sind.", art: "voraussetzung" },
  "10": { text: "Wenn BGM DE1373 = 11 (Dokument nicht verfügbar) nicht vorhanden", art: "voraussetzung" },
  "11": { text: "Wenn SG4 NAD+SU (Lieferant) DE3207 mit Code „DE“ vorhanden", art: "voraussetzung" },
  "12": { text: "Wenn SG4 NAD+DDM (Netzbetreiber) DE3207 mit Code „DE“ vorhanden", art: "voraussetzung" },
  "13": { text: "Wenn SG4 NAD+DEB (Messstellenbetreiber) DE3207 mit Code „DE“ vorhanden", art: "voraussetzung" },
  "14": { text: "Wenn SG4 NAD+SU (Lieferant) DE3207 der Code „DE“ nicht vorhanden ist", art: "voraussetzung" },
  "15": { text: "Wenn SG4 NAD+DDM (Netzbetreiber) DE3207 der Code „DE“ nicht vorhanden ist", art: "voraussetzung" },
  "16": { text: "Wenn SG4 NAD+DEB (Messstellenbetreiber) DE3207 der Code „DE“ nicht vorhanden ist", art: "voraussetzung" },
  "17": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF/NB/MSB", art: "voraussetzung" },
  "18": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF/MSB", art: "voraussetzung" },
  "19": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF/MSB/NB/ÜNB", art: "voraussetzung" },
  "20": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF/MSB/ÜNB", art: "voraussetzung" },
  "21": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF/NB/ESA", art: "voraussetzung" },
  "22": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle MSB", art: "voraussetzung" },
  "23": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle NB/ÜNB", art: "voraussetzung" },
  "24": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle NB/LF/MSB/ESA", art: "voraussetzung" },
  "25": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle NB", art: "voraussetzung" },
  "26": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle NB/LF/BKV/BIKO", art: "voraussetzung" },
  "27": { text: "Wenn SG4 NAD+Z31 (Übertragungsnetzbetreiber) DE3207 mit Code „DE“ vorhanden", art: "voraussetzung" },
  "28": { text: "Wenn SG4 NAD+Z34 (Bilanzkoordinator) DE3207 mit Code „DE“ vorhanden", art: "voraussetzung" },
  "29": { text: "Wenn SG4 NAD+Z35 (Bilanzkreisverantwortlicher) DE3207 mit Code „DE“ vorhanden", art: "voraussetzung" },
  "30": { text: "Wenn SG4 NAD+Z36 (Energieserviceanbieter) DE3207 mit Code „DE“ vorhanden", art: "voraussetzung" },
  "31": { text: "Wenn SG4 NAD+Z31 (Übertragungsnetzbetreiber) DE3207 mit Code „DE“ nicht vorhanden", art: "voraussetzung" },
  "32": { text: "Wenn SG4 NAD+Z34 (Bilanzkoordinator) DE3207 mit Code „DE“ nicht vorhanden", art: "voraussetzung" },
  "33": { text: "Wenn SG4 NAD+Z35 (Bilanzkreisverantwortlicher) DE3207 mit Code „DE“ nicht vorhanden", art: "voraussetzung" },
  "34": { text: "Wenn SG4 NAD+Z36 (Energieserviceanbieter) DE3207 mit Code „DE“ nicht vorhanden", art: "voraussetzung" },
  "35": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle ÜNB", art: "voraussetzung" },
  "36": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle BKV", art: "voraussetzung" },
  "41": { text: "Nur MP-ID aus Sparte Gas", art: "voraussetzung" },
  "43": { text: "Wenn SG4 NAD+Z71 (Marktgebietsverantwortlicher) DE3207 mit Code „DE“ vorhanden", art: "voraussetzung" },
  "44": { text: "Wenn SG4 NAD+Z71 (Marktgebietsverantwortlicher) DE3207 mit Code „DE“ nicht vorhanden", art: "voraussetzung" },
  "45": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF/NB", art: "voraussetzung" },
  "46": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF/MSB/MGV", art: "voraussetzung" },
  "49": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF/MGV", art: "voraussetzung" },
  "50": { text: "Wenn MP-ID in SG2 NAD+MR (Nachrichtenempfänger) in der Rolle LF/MGV/NB", art: "voraussetzung" },
  "494": { text: "Das hier genannte Datum muss der Zeitpunkt sein, zu dem das Dokument erstellt wurde, oder ein Zeitpunkt, der davor liegt.", art: "voraussetzung" },
  "500": { text: "Hinweis: Es kann der Firmenname eines Dienstleisters oder die identische Firmenbezeichnung aus SG4 NAD+SU / DDM / DEB / Z31 / Z34 / Z35 / Z36 / Z71 eingetragen werden.", art: "hinweis" },
  "501": { text: "Hinweis: Es darf kein Name einer natürlichen Person übermittelt werden, stattdessen ist die organisatorische Einheit im Unternehmen zu nennen.", art: "hinweis" },
  "502": { text: "Hinweis: Es darf nur eine Information im DE3148 übermittelt werden", art: "hinweis" },
  "503": { text: "Hinweis: Angabe erfolgt in gesetzlicher deutscher Zeit", art: "hinweis" },
  "504": { text: "Hinweis: Es ist mindestens die Umsatzsteuer- bzw. Steuernummer zu nennen, die in der INVOIC genutzt wird.", art: "hinweis" },
  "505": { text: "Wenn eine Vorgängerversion (RFF+ACW) angegeben ist, so muss der Wert in diesem DE1056 mindestens um 1 höher sein, als der Wert aus DE1056 der Vorgängerversion (RFF+ACW).", art: "hinweis" },
  "506": { text: "Hinweis: Das Datenelement ist so zu füllen, dass sein Inhalt den Vorgaben des USt.-Gesetzes genügt, so dass der Empfänger diese Daten in einer INVOIC nutzen kann.", art: "hinweis" },
  "508": { text: "Hinweis: Der LF in seiner Funktion als Grund- und Ersatzversorger muss den NB, in deren Netzgebiet der LF als Grund- und Ersatzversorger ist, einen Bilanzkreis für verbrauchende Marktlokationen übermitteln, um dem NB die Möglichkeit zu geben, eine Zuordnung bei fehlender Antwort auf die EoG Anmeldung durchführen zu können.", art: "hinweis" },
  "908": { text: "Format: Mögliche Werte: 1 bis n", art: "format" },
  "931": { text: "Format: ZZZ = +00", art: "format" },
  "939": { text: "Format: Die Zeichenkette muss die Zeichen @ und . enthalten", art: "format" },
  "940": { text: "Format: Die Zeichenkette muss mit dem Zeichen + beginnen und danach dürfen nur noch Ziffern folgen", art: "format" },
};
if (typeof window!=='undefined') window.EdiBedingungen = Object.assign(window.EdiBedingungen||{}, partinBedingungen);
if (typeof module!=='undefined') module.exports = partinBedingungen;

// --- Nachtrag 28.07.2026 -------------------------------------------------
// Diese Bedingungen werden in den Formularen referenziert, fehlten aber in der
// Bedingungsdatei; die Texte stammen aus der AHB-Extraktion desselben Stands.
if (typeof window !== 'undefined') {
    window.EdiBedingungen = window.EdiBedingungen || {};
    var _nachtrag = {
        "51": { text: "Wenn DTM+137 (Nachrichtendatum) im DE2380 ≤ 202812312300?+00", art: "voraussetzung" },
        "509": { text: "Hinweis: Falls die Umsatzsteuer- bzw. Steuernummer in einem bilateral ausgetauschten Dokument (z.B. Wiederverkäufernachweis eines LF) ausgetauscht wurde, ist zwingend diese ohne Veränderungen (z.B. Umrechnung auf die bundeseinheitliche Steuernummer) zu nutzen.", art: "voraussetzung" },
    };
    Object.keys(_nachtrag).forEach(function (nr) {
        if (!window.EdiBedingungen[nr]) window.EdiBedingungen[nr] = _nachtrag[nr];
    });
}
// --- Nachtrag 20.12.2026 -------------------------------------------------
// Diese Bedingungen werden in den Formularen referenziert, fehlten aber in der
// Bedingungsdatei; die Texte stammen aus der AHB-Extraktion desselben Stands.
if (typeof window !== 'undefined') {
    window.EdiBedingungen = window.EdiBedingungen || {};
    var _nachtrag = {
        "UB1": { text: "([931] ∧ [932] [490]) ⊻ ([931] ∧ [933] [491])", art: "zeitpunkt" },
    };
    Object.keys(_nachtrag).forEach(function (nr) {
        if (!window.EdiBedingungen[nr]) window.EdiBedingungen[nr] = _nachtrag[nr];
    });
}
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
// Quelle: Pakettabelle im AHB PARTIN 1.1. Je Paket die Voraussetzung (Ausdruck)
// und die Texte der darin verwendeten Bedingungen.
var _ahbPakete = {
  "1": {
    "voraussetzung": "",
    "text": "Hinweis: Das ist das Standardpaket, wenn keine Bedingung zum Tragen kommt, z. B. im COM-Segment."
  },
  "2": {
    "voraussetzung": "[11] ⊻ [12] ⊻ [13] ⊻ [27] ⊻ [28] ⊻ [29] ⊻ [30] ⊻ [43]",
    "text": "[11] Wenn SG4 NAD+SU (Lieferant) DE3207 mit Code „DE“ vorhanden\n[12] Wenn SG4 NAD+DDM (Netzbetreiber) DE3207 mit Code „DE“ vorhanden\n[13] Wenn SG4 NAD+DEB (Messstellenbetreiber) DE3207 mit Code „DE“ vorhanden\n[27] Wenn SG4 NAD+Z31 (Übertragungsnetzbetreiber) DE3207 mit Code „DE“ vorhanden\n[28] Wenn SG4 NAD+Z34 (Bilanzkoordinator) DE3207 mit Code „DE“ vorhanden\n[29] Wenn SG4 NAD+Z35 (Bilanzkreisverantwortlicher) DE3207 mit Code „DE“ vorhanden\n[30] Wenn SG4 NAD+Z36 (Energieserviceanbieter) DE3207 mit Code „DE“ vorhanden\n[43] Wenn SG4 NAD+Z71 (Marktgebietsverantwortlicher) DE3207 mit Code „DE“ vorhanden"
  },
  "3": {
    "voraussetzung": "[14] ⊻ [15] ⊻ [16] ⊻ [31] ⊻ [32] ⊻ [33] ⊻ [34] ⊻ [44]",
    "text": "[14] Wenn SG4 NAD+SU (Lieferant) DE3207 der Code „DE“ nicht vorhanden ist\n[15] Wenn SG4 NAD+DDM (Netzbetreiber) DE3207 der Code „DE“ nicht vorhanden ist\n[16] Wenn SG4 NAD+DEB (Messstellenbetreiber) DE3207 der Code „DE“ nicht vorhanden ist\n[31] Wenn SG4 NAD+Z31 (Übertragungsnetzbetreiber) DE3207 mit Code „DE“ nicht vorhanden\n[32] Wenn SG4 NAD+Z34 (Bilanzkoordinator) DE3207 mit Code „DE“ nicht vorhanden\n[33] Wenn SG4 NAD+Z35 (Bilanzkreisverantwortlicher) DE3207 mit Code „DE“ nicht vorhanden\n[34] Wenn SG4 NAD+Z36 (Energieserviceanbieter) DE3207 mit Code „DE“ nicht vorhanden\n[44] Wenn SG4 NAD+Z71 (Marktgebietsverantwortlicher) DE3207 mit Code „DE“ nicht vorhanden"
  },
  "4": {
    "voraussetzung": "[508]",
    "text": "[508] Hinweis: Der LF in seiner Funktion als Grund- und Ersatzversorger muss den NB, in deren Netzgebiet der LF als Grund- und Ersatzversorger ist, einen Bilanzkreis für verbrauchende Marktlokationen übermitteln, um dem NB die Möglichkeit zu geben, eine Zuordnung bei fehlender Antwort auf die EoG Anmeldung durchführen zu können."
  }
};
if (typeof window !== 'undefined') window.EdiPakete = Object.assign(window.EdiPakete || {}, _ahbPakete);
// --- Ende Paketdefinitionen ---
