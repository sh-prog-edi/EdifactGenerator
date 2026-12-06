// test_ub_zeitpunkt.js — Regression für die übergreifenden Zeitpunktbedingungen
// UB1 (Strom 00:00), UB2 (Gas 06:00), UB3 (nach Sparte) im Validator.
// Allgemeine Festlegungen Kap. 3.8: prozessuale Termine sind der Tagesbeginn
// gesetzlicher deutscher Zeit, in EDIFACT (Format 303) in UTC angegeben.
// Aufruf: node scripts/test_ub_zeitpunkt.js
const V = require("../_engine/ahb-validator.js");
const { deutscheZeit, ubPflicht, pruefeUb } = V.ub;

let fails = 0;
const ok = (b, t) => { console.log((b ? "  OK  " : " FAIL ") + t); if (!b) fails++; };

// ---- Umrechnung UTC -> deutsche Zeit, Umstellungstage ----------------------
ok(deutscheZeit("202607312200+00").lokal === "0000", "31.07. 22:00 UTC = 00:00 MESZ");
ok(deutscheZeit("202612312300+00").lokal === "0000", "31.12. 23:00 UTC = 00:00 MEZ");
// Umstellung 2026: 29.03. und 25.10., jeweils 01:00 UTC
ok(deutscheZeit("202603282300+00").lokal === "0000" && !deutscheZeit("202603282300+00").mesz,
   "Tagesbeginn 29.03.2026 (Umstellungstag) noch MEZ -> 2300");
ok(deutscheZeit("202610242200+00").lokal === "0000" && deutscheZeit("202610242200+00").mesz,
   "Tagesbeginn 25.10.2026 (Umstellungstag) noch MESZ -> 2200");
ok(deutscheZeit("202603290100+00").mesz && !deutscheZeit("202603290059+00").mesz,
   "MESZ beginnt am 29.03.2026 um 01:00 UTC");
ok(!deutscheZeit("202610250100+00").mesz && deutscheZeit("202610250059+00").mesz,
   "MESZ endet am 25.10.2026 um 01:00 UTC");
ok(deutscheZeit("202703272300+00").lokal === "0000" && !deutscheZeit("202703272300+00").mesz,
   "Tagesbeginn 28.03.2027 (Umstellungstag) -> 2300");
ok(deutscheZeit("2026103122") === null, "kein Format 303 -> keine Aussage");

// ---- Wann gilt die UB-Bedingung? -------------------------------------------
ok(ubPflicht("X [UB1]") === "1", '"X [UB1]" -> UB1 gilt');
ok(ubPflicht("X [UB2] ∧ [528]") === "2", '"X [UB2] ∧ [528]" -> UB2 gilt');
ok(ubPflicht("X [UB1] [545]") === "1", '"X [UB1] [545]" (Hinweis) -> UB1 gilt');
ok(ubPflicht("X ([UB2] ∧ [209]) ⊻ [44]") === null, "Alternative mit ⊻ -> keine Prüfung");
ok(ubPflicht("X [931] [506] ∧ [UB1]") === null, "UB nicht an erster Stelle -> keine Prüfung");
ok(ubPflicht("X [931] [494]") === null, "ohne UB -> keine Prüfung");

// ---- Prüfung ----------------------------------------------------------------
ok(pruefeUb("1", "202607312200+00") === null, "UB1: 2200 im Sommer korrekt");
ok(pruefeUb("1", "202612312300+00") === null, "UB1: 2300 im Winter korrekt");
ok(/2300 \(MEZ\)/.test(pruefeUb("1", "202610272200+00") || ""),
   "UB1: 2200 nach der Umstellung (27.10.) ist falsch, verlangt 2300");
ok(pruefeUb("2", "202612310500+00") === null, "UB2: Gas-Tag 0500 im Winter korrekt");
ok(/0500/.test(pruefeUb("2", "202612312300+00") || ""), "UB2: Strom-Tagesgrenze bei Gas ist falsch");
ok(pruefeUb("3", "202612312300+00") === null && pruefeUb("3", "202612310500+00") === null,
   "UB3: Strom- oder Gas-Tagesgrenze zulässig");
ok(pruefeUb("3", "202607241231+00") !== null, "UB3: 12:31 UTC ist keine Tagesgrenze");

// ---- Ausdrücke mit Alternativen (Kleene-Auswertung) ---------------------------
const { ubBaum, kleene } = V.ub;
// Blätter: UB aus dem Wert, sonst feste Annahmen je Fall
const werte = (expr, v, annahmen) => kleene(ubBaum(expr), n => n.ub ? !pruefeUb(n.ub, v) : (n.c in annahmen ? annahmen[n.c] : null));
const FALSCH = "202612311230+00", RICHTIG = "202612312300+00";
ok(werte("X [UB1]", FALSCH, {}) === false, "einfach: Tagesgrenze verletzt -> falsch");
ok(werte("X [931] [506] ∧ [UB1]", FALSCH, { 931: true, 506: true }) === false,
   '"X [931] [506] ∧ [UB1]": UB an letzter Stelle -> falsch');
ok(werte("X ([UB2] ∧ [209]) ⊻ [44]", FALSCH, { 209: true, 44: false }) === false,
   "Gas 44018, Format 303 ([209] wahr, [44] falsch): Tagesgrenze verletzt -> falsch");
ok(werte("X ([UB2] ∧ [209]) ⊻ [44]", "202612310500+00", { 209: true, 44: false }) === true,
   "Gas 44018, Format 303, 0500 im Winter -> erfüllt");
ok(werte("X ([UB1] ∧ [88] ∧ [209]) ⊻ [272]", FALSCH, { 209: true }) === null,
   "55018: [88]/[272] nicht auswertbar -> offen, keine Meldung");
ok(werte("X ((([UB1] ∧ [119]) ⊻ ([931] [38]) ⊻ ([931] [144])) ∧ [495])", FALSCH,
         { 119: false, 38: true, 931: true, 144: false }) !== false,
   "MSCONS 13019 mit Messlokation: Tagesgrenze gilt nicht -> keine Meldung");
ok(werte("X ((([UB1] ∧ [119]) ⊻ ([931] [38]) ⊻ ([931] [144])) ∧ [495])", FALSCH,
         { 119: true, 38: false, 931: true, 144: false }) === false,
   "MSCONS 13019 mit Marktlokation: Tagesgrenze verletzt -> falsch");
ok(werte("X (([UB1] ∧ [20] ∧ [24]) ⊻ ([UB1] ∧ [21] ∧ [25]))", FALSCH, {}) === false,
   "INVOIC 31005: UB in jeder Alternative -> falsch, auch ohne [20]..[25]");
ok(werte("X ([UB3] [26] ∧ ([521] ⊻ [522])) ⊻ ([931] [117])", FALSCH, { 931: true, 521: true, 522: false }) === null,
   "IFTSTA 21010: Rolle NB/MSB nicht auswertbar -> offen");

// ---- Ende-zu-Ende: UTILMD Gas 44018, DTM+Z10 „X ([UB2] ∧ [209]) ⊻ [44]" ----------
// [209]/[44] werten den Formatcode im selben Segment aus (303 bzw. 106).
{
  const path = require("path");
  const { ladeGenerator } = require("../_engine/tests/harness");
  const ROOT = path.resolve(__dirname, "..");
  const G = ladeGenerator(path.join(ROOT, "_engine"), path.join(ROOT, "202610/Stammdaten/UTILMD/Gas"),
                          { fixedNow: Date.UTC(2026, 9, 1, 8, 0, 0) });
  const basis = G.generiere("44018").replace(/\n/g, "");
  const mit = dtm => basis.replace(/(IDE\+24\+[^']*')/, "$1" + dtm + "'");
  const ubBefund = dtm => G.validiere(mit(dtm), "44018").findings.some(f => /\[UB2\]/.test(f.msg));
  ok(ubBefund("DTM+Z10:202612311230?+00:303"), "44018 DTM+Z10 12:30 UTC (Format 303) -> UB2-Befund");
  ok(!ubBefund("DTM+Z10:202612310500?+00:303"), "44018 DTM+Z10 05:00 UTC im Winter -> kein Befund");
  ok(!ubBefund("DTM+Z10:20261231:102"), "44018 DTM+Z10 Format 102 (Datum) -> Tagesgrenze entfällt");
}

// ---- Ende-zu-Ende: UTILMD Strom 55018, DTM+Z10 „X ([UB1] ∧ [88] ∧ [209]) ⊻ [272]" ----
// [88] „Wert muss identisch mit DE2380 aus dem SG4 DTM+157", [272]/[158] „Code 106".
{
  const path = require("path");
  const { ladeGenerator } = require("../_engine/tests/harness");
  const ROOT = path.resolve(__dirname, "..");
  for (const stand of ["202604", "202610"]) {
    const G = ladeGenerator(path.join(ROOT, "_engine"), path.join(ROOT, stand + "/Stammdaten/UTILMD/Strom"),
                            { fixedNow: Date.UTC(2026, 9, 1, 8, 0, 0) });
    const basis = G.generiere("55018").replace(/\n/g, "");
    const befunde = dtm => G.validiere(basis.replace(/(IDE\+24\+[^']*')/, "$1" + dtm), "55018")
      .findings.filter(f => /^DTM\+Z10/.test(f.msg)).map(f => f.msg);
    ok(befunde("DTM+Z10:202612311230?+00:303'").some(m => /\[UB1\]/.test(m)),
       `${stand} 55018: 12:30 UTC -> UB1-Befund`);
    ok(!befunde("DTM+157:202612312300?+00:303'DTM+Z10:202612312300?+00:303'").length,
       `${stand} 55018: Tagesgrenze und gleich DTM+157 -> kein Befund`);
    ok(befunde("DTM+157:202611302300?+00:303'DTM+Z10:202612312300?+00:303'").some(m => /identisch mit DTM\+157.*\[88\]/.test(m)),
       `${stand} 55018: abweichend von DTM+157 -> Befund [88]`);
    ok(!befunde("DTM+157:202611302300?+00:303'DTM+Z10:20261231:106'").length,
       `${stand} 55018: Format 106 -> weder Tagesgrenze noch [88]`);
  }
}

console.log(`\n${fails === 0 ? "ALLE TESTS OK" : fails + " FEHLER"}`);
process.exit(fails ? 1 : 0);
