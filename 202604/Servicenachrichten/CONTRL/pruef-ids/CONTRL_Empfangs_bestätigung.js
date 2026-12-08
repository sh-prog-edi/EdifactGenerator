// CONTRL_Empfangs_bestätigung.js - Empfangsbestätigung
// Segmentregeln für Prüf-ID CONTRL_Empfangs_bestätigung (CONTRL AHB, Formatstand 202604).
// MASCHINELL ERZEUGT durch werkzeuge/baue_contrl_regeln.py aus
// _engine/daten/contrl-ahb.js (werkzeuge/lies_contrl_ahb.py; Quelle: AHB_CONTRL_1.0_20251001_99991231_20251211_oxox_12004.docx).
// Nicht von Hand pflegen.
const ahbRulesCONTRL_Empfangs_bestätigung = {
    pruefidentifikator: "CONTRL_Empfangs_bestätigung",
    bezeichnung: "Empfangsbestätigung",
    segments: [
        {"id": "UNH", "name": "UNH", "status": "Muss"},
        {"id": "UNH_0051", "name": "UNH DE0051", "status": "X"},
        {"id": "UNH_0052", "name": "UNH DE0052", "status": "X"},
        {"id": "UNH_0057", "name": "UNH DE0057", "status": "X"},
        {"id": "UNH_0062", "name": "UNH DE0062", "status": "X"},
        {"id": "UCI", "name": "UCI", "status": "Muss"},
        {"id": "UCI_0004", "name": "UCI DE0004", "status": "X"},
        {"id": "UCI_0010", "name": "UCI DE0010", "status": "X"},
        {"id": "UCI_0020", "name": "UCI DE0020", "status": "X"},
        {"id": "UNT", "name": "UNT", "status": "Muss"},
        {"id": "UNT_0062", "name": "UNT DE0062", "status": "X"},
        {"id": "UNT_0074", "name": "UNT DE0074", "status": "X"}
    ]
};

if (typeof module !== 'undefined') module.exports = ahbRulesCONTRL_Empfangs_bestätigung;
