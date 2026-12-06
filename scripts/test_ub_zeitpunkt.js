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

console.log(`\n${fails === 0 ? "ALLE TESTS OK" : fails + " FEHLER"}`);
process.exit(fails ? 1 : 0);
