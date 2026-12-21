// test_reihenfolge_kalender.js — Validator: Segmentreihenfolge und Kalendergültigkeit
// (Fachaudit 21.12.2026, H-03 und M-01).
//
// Reihenfolge: Die Instanzen der Prüfgrundlage stehen in AHB-/MIG-Reihenfolge. Rücksprünge
// sind nur als Gruppenwiederholung (eröffnendes Segment, dazwischen nur Segmentgruppen) oder
// zwischen Qualifier-Varianten derselben MIG-Stelle erlaubt.
// Kalender: Monat, Tag (Monatslänge, Schaltjahr), Stunde, Minute, Sekunde.
// Synthetische Prüfgrundlage nach dem Muster MSCONS; läuft ohne Browser.
const V = require("../_engine/ahb-validator.js");

let fails = 0;
const ok = (b, t) => { console.log((b ? "  OK  " : " FAIL ") + t); if (!b) fails++; };

const dtm = (q, fmt, sg, sgExpr) => ({ sg, seg: "DTM", expr: "Muss", section: "Datum " + q, ...(sgExpr ? { sgExpr } : {}),
  des: [{ de: "2005", expr: "", codes: [[q, "", "X"]] }, { de: "2380", expr: "X", codes: [] },
        { de: "2379", expr: "", codes: [[fmt, "", "X"]] }] });
const meta = { instanzen: [
  { sg: null, seg: "BGM", expr: "Muss", section: "Beginn der Nachricht", des: [{ de: "1001", expr: "", codes: [["7", "", "X"]] }] },
  dtm("137", "303", null),
  { sg: "SG1", sgExpr: "Muss", seg: "RFF", expr: "Muss", section: "Prüfidentifikator", des: [{ de: "1153", expr: "", codes: [["Z13", "", "X"]] }] },
  { sg: "SG2", sgExpr: "Muss", seg: "NAD", expr: "Muss", section: "MP-ID Absender", des: [{ de: "3035", expr: "", codes: [["MS", "", "X"]] }] },
  { sg: "SG2", sgExpr: "Muss", seg: "NAD", expr: "Muss", section: "MP-ID Empfänger", des: [{ de: "3035", expr: "", codes: [["MR", "", "X"]] }] },
  { sg: null, seg: "UNS", expr: "Muss", section: "Abschnitts-Kontrollsegment", des: [{ de: "0081", expr: "", codes: [["D", "", "X"]] }] },
  { sg: "SG5", sgExpr: "Muss", seg: "NAD", expr: "Muss", section: "Name und Adresse", des: [{ de: "3035", expr: "", codes: [["DP", "", "X"]] }] },
  { sg: "SG6", sgExpr: "Muss", seg: "LOC", expr: "Muss", section: "Identifikationsangabe", des: [{ de: "3227", expr: "", codes: [["172", "", "X"]] }] },
  { sg: "SG9", sgExpr: "Muss", seg: "LIN", expr: "Muss", section: "lfd. Position", des: [] },
  { sg: "SG10", sgExpr: "Muss", seg: "QTY", expr: "Muss", section: "Mengenangaben", des: [{ de: "6063", expr: "", codes: [["220", "", "X"]] }] },
  dtm("163", "303", "SG10"),
  dtm("164", "303", "SG10"),
  dtm("293", "304", "SG10"),
  dtm("Z36", "610", "SG10"),
  dtm("Z37", "501", "SG10"),
]};
const ctx = { meta, pruefi: "13002" };

function baue(segmente) {
  return [
    "UNB+UNOC:3+9900000000001:500+9900000000002:500+261001:0800+REF++++++1'",
    "UNH+REF+MSCONS:D:04B:UN:2.5'",
    ...segmente,
    "UNT+" + (segmente.length + 2) + "+REF'",
    "UNZ+1+REF'",
  ].join("\n");
}
const meldungen = txt => {
  const r = V.validiere(V.parse(txt), ctx);
  return (r.zeilen || []).flatMap(z => z.meldungen.map(m => (typeof m === "string" ? m : m.msg || "")));
};
const reihenfolge = txt => meldungen(txt).filter(m => /^Reihenfolge/.test(m));
const kalender = txt => meldungen(txt).filter(m => /kein gültiger Zeitpunkt/.test(m));

const KOPF = ["BGM+7+REF'", "DTM+137:202610010600?+00:303'", "RFF+Z13:13002'",
              "NAD+MS+9900000000001::293'", "NAD+MR+9900000000002::293'"];
const POS = ["LIN+1'", "QTY+220:1'", "DTM+163:202609302200?+00:303'", "DTM+164:202610012200?+00:303'"];
const RICHTIG = [...KOPF, "UNS+D'", "NAD+DP'", "LOC+172+DE0001'", ...POS];

// --- Reihenfolge ---------------------------------------------------------------
ok(reihenfolge(baue(RICHTIG)).length === 0, "richtige Reihenfolge: keine Meldung");
let r = reihenfolge(baue([...KOPF.slice(1), "UNS+D'", "NAD+DP'", "LOC+172+DE0001'", ...POS, "BGM+7+REF'"]));
ok(r.length === 1 && /BGM/.test(r[0]), "BGM am Ende: Reihenfolge-Fehler (ist " + JSON.stringify(r) + ")");
r = reihenfolge(baue([...KOPF, "NAD+DP'", "LOC+172+DE0001'", "UNS+D'", ...POS]));
ok(r.length === 1 && /UNS\+D/.test(r[0]), "UNS+D hinter SG5/SG6 (MSCONS-Fehler bis 21.12.2026): erkannt (ist " + JSON.stringify(r) + ")");
r = reihenfolge(baue([KOPF[0], KOPF[1], KOPF[2], KOPF[4], KOPF[3], "UNS+D'", "NAD+DP'", "LOC+172+DE0001'", ...POS]));
ok(r.length === 0, "SG2-Wiederholung in anderer Reihenfolge (NAD+MR vor NAD+MS): erlaubt");
r = reihenfolge(baue([...RICHTIG, ...POS, "LOC+172+DE0002'", ...POS]));
ok(r.length === 0, "Wiederholung von SG9/SG10 und SG6: erlaubt (ist " + JSON.stringify(r) + ")");
r = reihenfolge(baue([...KOPF, "UNS+D'", "NAD+DP'", "LOC+172+DE0001'", "LIN+1'", "QTY+220:1'",
  "DTM+164:202610012200?+00:303'", "DTM+163:202609302200?+00:303'"]));
ok(r.length === 0, "Qualifier-Varianten derselben MIG-Stelle (DTM+164 vor DTM+163): erlaubt");
r = reihenfolge(baue([...KOPF, "UNS+D'", "NAD+DP'", "LOC+172+DE0001'", "LIN+1'", "QTY+220:1'", "FTX+ZZZ+++X'", "RFF+Z13:13002'"]));
ok(r.length === 0, "nach einem Segment ohne AHB-Instanz keine Folgemeldung zur Reihenfolge");
r = reihenfolge(baue([...KOPF, "UNS+D'", "NAD+DP'", "LOC+172+DE0001'", "LIN+1'", "QTY+220:1'", "RFF+Z13:13002'"]));
ok(r.length === 1, "Kopfsegment (SG1 RFF) im Positionsteil: Reihenfolge-Fehler (über das UNS hinweg)");

// --- Kalender ------------------------------------------------------------------
const mitDtm = d => baue([...KOPF.slice(0, 1), d, ...KOPF.slice(2), "UNS+D'", "NAD+DP'", "LOC+172+DE0001'", ...POS]);
const mitPosDtm = d => baue([...RICHTIG, d]);
ok(kalender(baue(RICHTIG)).length === 0, "gültige Zeitpunkte: keine Meldung");
ok(kalender(mitDtm("DTM+137:202613010600?+00:303'")).length === 1, "Monat 13: gemeldet");
ok(kalender(mitDtm("DTM+137:202602290600?+00:303'")).length === 1, "29.02.2026 (kein Schaltjahr): gemeldet");
ok(kalender(mitDtm("DTM+137:202402290600?+00:303'")).length === 0, "29.02.2024 (Schaltjahr): gültig");
ok(kalender(mitDtm("DTM+137:202604310600?+00:303'")).length === 1, "31.04.: gemeldet");
ok(kalender(mitDtm("DTM+137:202610012400?+00:303'")).length === 1, "Stunde 24: gemeldet");
ok(kalender(mitDtm("DTM+137:202610010660?+00:303'")).length === 1, "Minute 60: gemeldet");
ok(kalender(mitPosDtm("DTM+293:20261001060060?+00:304'")).length === 1, "Format 304, Sekunde 60: gemeldet");
ok(kalender(mitPosDtm("DTM+293:20261001060000?+00:304'")).length === 0, "Format 304 mit Sekunden 00: gültig");
ok(kalender(mitPosDtm("DTM+Z36:202600:610'")).length === 1, "Format 610, Monat 00: gemeldet");
// Format 501 (HHMMHHMM, gesetzliche deutsche Zeit, Fachaudit M-07)
const fmt501 = d => meldungen(mitPosDtm(d)).filter(m => /Formatcode 501|kein gültiger Zeitpunkt/.test(m));
ok(fmt501("DTM+Z37:08001700:501'").length === 0, "Format 501 „08001700“: gültig");
ok(fmt501("DTM+Z37:08001700?+00:501'").length === 1, "Format 501 mit Zonenanhang „+00“: gemeldet");
ok(fmt501("DTM+Z37:08002560:501'").length === 1, "Format 501 mit Stunde 25: gemeldet");

console.log("\nREIHENFOLGE/KALENDER: " + (fails ? fails + " FAIL" : "alle OK"));
process.exit(fails ? 1 : 0);
