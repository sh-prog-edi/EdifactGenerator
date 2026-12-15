// APERAK_Anerkennungsmeldung.js - Anerkennungsmeldung
// Segmentregeln für Prüf-ID APERAK_Anerkennungsmeldung (APERAK AHB, Formatstand 202610).
// MASCHINELL ERZEUGT durch werkzeuge/baue_aperak_regeln.py (Quelle: AHB_APERAK_1.1_20261001_99991231_20261001_ooox_12148.docx).
// Spalte „Anerkennungsmeldung“ des AHB; nicht von Hand pflegen.
const ahbRulesAPERAK_Anerkennungsmeldung = {
    pruefidentifikator: "APERAK_Anerkennungsmeldung",
    bezeichnung: "Anerkennungsmeldung",
    segments: [
        {"id": "UNH_APERAK", "name": "UNH+APERAK: Nachrichten-Kopfsegment", "status": "Muss"},
        {"id": "BGM_312", "name": "BGM+312: Beginn der Nachricht", "status": "Muss"},
        {"id": "DTM_137", "name": "DTM+137: Dokumentendatum", "status": "Muss"},
        {"id": "RFF_ACE", "name": "SG2 RFF+ACE: Referenzangaben", "status": "Muss"},
        {"id": "DTM_171", "name": "SG2 DTM+171: Referenzdatum", "status": "Muss"},
        {"id": "RFF_AGO", "name": "SG2 RFF+AGO: Dokumentennummer der referenzierten Nachricht", "status": "Muss"},
        {"id": "RFF_TN", "name": "SG2 RFF+TN: Referenznummer des Vorgangs", "status": "Bedingt", "rule": "Soll [16]", "bedingungen": ["16"]},
        {"id": "NAD_MS", "name": "SG3 NAD+MS: MP-ID Absender", "status": "Muss"},
        {"id": "NAD_MR", "name": "SG3 NAD+MR: MP-ID Empfänger", "status": "Muss"},
        {"id": "UNT", "name": "UNT: Nachrichten-Endesegment", "status": "Muss"}
    ]
};

if (typeof module !== 'undefined') module.exports = ahbRulesAPERAK_Anerkennungsmeldung;
