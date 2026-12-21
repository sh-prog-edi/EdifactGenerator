// test_pflicht_de.js — Validator: leere Pflicht-Datenelemente (Fachaudit 21.12.2026, M-05).
//
//  - Stelle aus der Meta (pos/sub laut MIG) statt nur über den DECODER.
//  - Unbedingt ist auch „X [911]", „X [908][505]", „X [UB1]" (nur Hinweise/Formate/
//    Unterbedingungen); bedingt bleiben „X [12]", Paket- und Operator-Ausdrücke.
//  - Codestatus bleibt streng: „X [560]" an einem Code macht das DE nicht zur Pflicht.
//  - NAD-Anschrift nur, wenn der Anschriftblock genutzt wird.
//  - Ersatzzuordnung ohne passenden Qualifier: nur die bisherige, vorsichtige Prüfung.
// Synthetische Prüfgrundlage; läuft ohne Browser.
const V = require("../_engine/ahb-validator.js");

let fails = 0;
const ok = (b, t) => { console.log((b ? "  OK  " : " FAIL ") + t); if (!b) fails++; };

const de = (nr, expr, pos, sub, codes) => ({ de: nr, name: "DE" + nr, expr, pos, sub: sub || 0, codes: codes || [] });
const meta = { instanzen: [
  { sg: null, seg: "BGM", expr: "Muss", section: "Beginn", des: [de("1001", "", 0, 0, [["7", "", "X"]]), de("1004", "X", 1)] },
  { sg: "SG1", sgExpr: "Muss", seg: "RFF", expr: "Muss", section: "Referenz vorherige", des: [de("1153", "", 0, 0, [["ACW", "", "X"]]), de("1154", "X [908]", 0, 1)] },
  { sg: "SG1", sgExpr: "Muss", seg: "RFF", expr: "Muss", section: "Bedingte Referenz", des: [de("1153", "", 0, 0, [["Z99", "", "X"]]), de("1154", "X [12]", 0, 1)] },
  { sg: "SG2", sgExpr: "Muss", seg: "NAD", expr: "Muss", section: "Partner",
    des: [de("3035", "", 0, 0, [["Z10", "", "X"]]), de("3039", "X", 1, 0), de("3055", "", 1, 2, [["293", "", "X"]]),
          de("3042", "X", 4, 0), de("3164", "X", 5, 0), de("3251", "X", 7, 0)] },
  { sg: "SG4", sgExpr: "Muss", seg: "STS", expr: "Muss", section: "Status",
    des: [de("9015", "", 0, 0, [["7", "", "X"]]), de("9013", "X", 2, 0, [["E02", "", "X"]]),
          de("9013", "X [560]", 3, 0, [["ZW0", "", "X [560]"], ["ZW2", "", "X [561]"]])] },
  { sg: "SG9", sgExpr: "Muss", seg: "LIN", expr: "Muss", section: "Position", des: [de("1082", "X [911]", 0, 0)] },
  { sg: "SG10", sgExpr: "Muss", seg: "CAV", expr: "Muss", section: "Zugeordnete Marktpartner",
    des: [de("7111", "X", 0, 0, [["Z91", "", "X"]]), de("1131", "X", 0, 1), de("7110", "X", 0, 3, [["Z39", "", "X"]])] },
]};
const ctx = { meta, pruefi: "99999" };
const baue = segs => ["UNB+UNOC:3+9900000000001:500+9900000000002:500+261001:0800+REF++++++1'",
  "UNH+REF+ORDERS:D:09B:UN:1.4c'", ...segs, "UNT+" + (segs.length + 2) + "+REF'", "UNZ+1+REF'"].join("\n");
const pflicht = segs => {
  const r = V.validiere(V.parse(baue(segs)), ctx);
  return (r.zeilen || []).flatMap(z => z.meldungen.map(m => (typeof m === "string" ? m : m.msg || "")))
    .filter(m => /Pflichtangabe DE\d+/.test(m));
};
const BASIS = ["BGM+7+DOC1'", "RFF+ACW:REF1'", "NAD+Z10+9900000000003::293'", "STS+7++E02'", "LIN+1'"];
const mit = (i, s) => BASIS.map((x, k) => (k === i ? s : x));

ok(pflicht(BASIS).length === 0, "vollständige Nachricht: keine Pflichtmeldung (ist " + JSON.stringify(pflicht(BASIS)) + ")");
ok(pflicht(mit(4, "LIN+'")).some(m => /DE1082/.test(m)), "LIN ohne Positionsnummer („X [911]“): gemeldet");
ok(pflicht(mit(1, "RFF+ACW'")).some(m => /DE1154/.test(m)), "RFF+ACW ohne Referenz („X [908]“): gemeldet");
ok(pflicht([...BASIS, "RFF+Z99'"]).length === 0, "bedingte Referenz („X [12]“) leer: keine Meldung");
ok(pflicht(BASIS).every(m => !/DE9013/.test(m)), "STS-Ergänzung mit Codestatus „X [560]“: keine Pflicht");
ok(pflicht(mit(2, "NAD+Z10+9900000000003::293'")).length === 0, "NAD ohne Anschriftblock: Anschrift nicht verlangt");
ok(pflicht(mit(2, "NAD+Z10+9900000000003::293+++Teststraße'")).some(m => /DE3164/.test(m)),
   "NAD mit Straße, aber ohne Ort: Ort (DE3164) gemeldet");
ok(pflicht(mit(2, "NAD+Z10+9900000000003::293+++Teststraße+Ort++12345'")).length === 0, "vollständige Anschrift: keine Meldung");
ok(pflicht([...BASIS, "CAV+Z91:::Z39'"]).some(m => /DE1131/.test(m)), "CAV+Z91 ohne MP-ID: gemeldet");
ok(pflicht([...BASIS, "CAV+:::7:3'"]).every(m => !/DE1131/.test(m)),
   "Ersatzzuordnung ohne Qualifier („CAV+:::7:3“ auf CAV+Z91): keine positionsgenaue Pflichtmeldung");

console.log("\nPFLICHT-DE: " + (fails ? fails + " FAIL" : "alle OK"));
process.exit(fails ? 1 : 0);
