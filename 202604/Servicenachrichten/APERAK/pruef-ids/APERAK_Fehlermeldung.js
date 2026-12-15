// APERAK_Fehlermeldung.js - Fehlermeldung
// Segmentregeln für Prüf-ID APERAK_Fehlermeldung (APERAK AHB, Formatstand 202604).
// MASCHINELL ERZEUGT durch werkzeuge/baue_aperak_regeln.py (Quelle: AHB_APERAK_1.0_20251001_20260930_20250930_xoxx_11886.docx).
// Spalte „Fehlermeldung“ des AHB; nicht von Hand pflegen.
const ahbRulesAPERAK_Fehlermeldung = {
    pruefidentifikator: "APERAK_Fehlermeldung",
    bezeichnung: "Fehlermeldung",
    segments: [
        {"id": "UNH_APERAK", "name": "UNH+APERAK: Nachrichten-Kopfsegment", "status": "Muss"},
        {"id": "BGM_313", "name": "BGM+313: Beginn der Nachricht", "status": "Muss"},
        {"id": "DTM_137", "name": "DTM+137: Dokumentendatum", "status": "Muss"},
        {"id": "RFF_ACE", "name": "SG2 RFF+ACE: Referenzangaben", "status": "Muss"},
        {"id": "DTM_171", "name": "SG2 DTM+171: Referenzdatum", "status": "Muss"},
        {"id": "NAD_MS", "name": "SG3 NAD+MS: MP-ID Absender", "status": "Muss"},
        {"id": "CTA", "name": "SG3 CTA: Ansprechpartner", "status": "Kann", "rule": "Kann"},
        {"id": "COM", "name": "SG3 COM: Kommunikationsverbindung", "status": "Muss-bedingt", "rule": "Muss [1]", "bedingungen": ["1"]},
        {"id": "NAD_MR", "name": "SG3 NAD+MR: MP-ID Empfänger", "status": "Muss"},
        {"id": "ERC", "name": "SG4 ERC: Fehlercode", "status": "Muss"},
        {"id": "FTX_ABO", "name": "SG4 FTX+ABO: Freier Text", "status": "Bedingt", "rule": "Soll [2]", "bedingungen": ["2"]},
        {"id": "RFF_ACW", "name": "SG5 RFF+ACW: Referenznummer der Nachricht", "status": "Muss"},
        {"id": "RFF_AGO", "name": "SG5 RFF+AGO: Dokumentennummer der referenzierten Nachricht", "status": "Muss"},
        {"id": "FTX_AAO", "name": "SG5 FTX+AAO: Fehlerbeschreibung", "status": "Bedingt", "rule": "Soll [3] ∧ [4]", "bedingungen": ["3", "4"]},
        {"id": "FTX_Z02", "name": "SG5 FTX+Z02: Ortsangabe des AHB- Fehlers", "status": "Muss-bedingt", "rule": "Muss [4] ∧ ([5] ∨ [9] ∨ [10] ∨ [11] ∨ [12] ∨ [13])", "bedingungen": ["4", "5", "9", "10", "11", "12", "13"]},
        {"id": "RFF_TN", "name": "SG5 RFF+TN: Referenznummer des Vorgangs", "status": "Bedingt", "rule": "Soll [6]", "bedingungen": ["6"]},
        {"id": "FTX_AAO_2", "name": "SG5 FTX+AAO: Fehlerbeschreibung", "status": "Kann", "rule": "Kann"},
        {"id": "FTX_Z02_2", "name": "SG5 FTX+Z02: Ortsangabe des AHB- Fehlers", "status": "Muss-bedingt", "rule": "Muss [5] ∨ [7] ∨ [9] ∨ [10] ∨ [11] ∨ [12] ∨ [13]", "bedingungen": ["5", "7", "9", "10", "11", "12", "13"]},
        {"id": "RFF_Z08", "name": "SG5 RFF+Z08: Netzbetreiber", "status": "Muss-bedingt", "rule": "Muss [8]", "bedingungen": ["8"]},
        {"id": "UNT", "name": "UNT: Nachrichten-Endesegment", "status": "Muss"}
    ]
};

if (typeof module !== 'undefined') module.exports = ahbRulesAPERAK_Fehlermeldung;
