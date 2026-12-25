// CONTRL_Syntaxfehlermeldung_in_der_Nachricht.js - Syntaxfehlermeldung in der Nachricht
// Segmentregeln für Prüf-ID CONTRL_Syntaxfehlermeldung_in_der_Nachricht (CONTRL AHB, Formatstand 202610).
// MASCHINELL ERZEUGT durch werkzeuge/baue_contrl_regeln.py aus
// _engine/daten/contrl-ahb.js (werkzeuge/lies_contrl_ahb.py; Quelle: CONTRL AHB 1.0 außerordentliche Veröffentlichung Stand 11.12.2025).
// Nicht von Hand pflegen.
const ahbRulesCONTRL_Syntaxfehlermeldung_in_der_Nachricht = {
    pruefidentifikator: "CONTRL_Syntaxfehlermeldung_in_der_Nachricht",
    bezeichnung: "Syntaxfehlermeldung in der Nachricht",
    segments: [
        {"id": "UNH", "name": "UNH", "status": "Muss"},
        {"id": "UNH_0051", "name": "UNH DE0051", "status": "X"},
        {"id": "UNH_0052", "name": "UNH DE0052", "status": "X"},
        {"id": "UNH_0054", "name": "UNH DE0054", "status": "X"},
        {"id": "UNH_0057", "name": "UNH DE0057", "status": "X"},
        {"id": "UNH_0062", "name": "UNH DE0062", "status": "X"},
        {"id": "UNH_0065", "name": "UNH DE0065", "status": "X"},
        {"id": "UCI", "name": "UCI", "status": "Muss"},
        {"id": "UCI_0004", "name": "UCI DE0004", "status": "X"},
        {"id": "UCI_0007", "name": "UCI DE0007", "status": "X"},
        {"id": "UCI_0010", "name": "UCI DE0010", "status": "X"},
        {"id": "UCI_0020", "name": "UCI DE0020", "status": "X"},
        {"id": "UCI_0083", "name": "UCI DE0083", "status": "X"},
        {"id": "SG1", "name": "SG1", "status": "Muss"},
        {"id": "SG1_UCM", "name": "SG1 UCM", "status": "Muss"},
        {"id": "SG1_UCM_0013", "name": "SG1 UCM DE0013", "status": "X", "rule": "X [2] ∨ [3]", "bedingungen": ["2", "3"]},
        {"id": "SG1_UCM_0051", "name": "SG1 UCM DE0051", "status": "X"},
        {"id": "SG1_UCM_0052", "name": "SG1 UCM DE0052", "status": "X"},
        {"id": "SG1_UCM_0054", "name": "SG1 UCM DE0054", "status": "X"},
        {"id": "SG1_UCM_0057", "name": "SG1 UCM DE0057", "status": "X"},
        {"id": "SG1_UCM_0062", "name": "SG1 UCM DE0062", "status": "X"},
        {"id": "SG1_UCM_0065", "name": "SG1 UCM DE0065", "status": "X"},
        {"id": "SG1_UCM_0083", "name": "SG1 UCM DE0083", "status": "X"},
        {"id": "SG1_UCM_0085", "name": "SG1 UCM DE0085", "status": "S", "rule": "S [2] ∨ [3]", "bedingungen": ["2", "3"]},
        {"id": "SG1_UCM_0098", "name": "SG1 UCM DE0098", "status": "S", "rule": "S [8] ∧ [1]", "bedingungen": ["8", "1"]},
        {"id": "SG1_UCM_0104", "name": "SG1 UCM DE0104", "status": "S", "rule": "S [8] ∧ [1]", "bedingungen": ["8", "1"]},
        {"id": "SG2", "name": "SG2", "status": "Muss", "rule": "Muss [9]", "bedingungen": ["9"]},
        {"id": "SG2_UCS", "name": "SG2 UCS", "status": "Muss"},
        {"id": "SG2_UCS_0085", "name": "SG2 UCS DE0085", "status": "X", "rule": "X [5]", "bedingungen": ["5"]},
        {"id": "SG2_UCS_0096", "name": "SG2 UCS DE0096", "status": "X"},
        {"id": "SG2_UCD", "name": "SG2 UCD", "status": "Soll", "rule": "Soll [6]", "bedingungen": ["6"]},
        {"id": "SG2_UCD_0085", "name": "SG2 UCD DE0085", "status": "X"},
        {"id": "SG2_UCD_0098", "name": "SG2 UCD DE0098", "status": "M"},
        {"id": "SG2_UCD_0104", "name": "SG2 UCD DE0104", "status": "S", "rule": "S [1]", "bedingungen": ["1"]},
        {"id": "UNT", "name": "UNT", "status": "Muss"},
        {"id": "UNT_0062", "name": "UNT DE0062", "status": "X"},
        {"id": "UNT_0074", "name": "UNT DE0074", "status": "X"}
    ]
};

if (typeof module !== 'undefined') module.exports = ahbRulesCONTRL_Syntaxfehlermeldung_in_der_Nachricht;
