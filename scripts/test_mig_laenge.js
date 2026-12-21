// test_mig_laenge.js — Validator: Feldformate je Qualifier und je Wiederholung
// (Fachaudit 21.12.2026, N-03).
//
//  - Format je Qualifier auch für Qualifier, die nicht im MIG-Beispiel stehen
//    (PARTIN SG4 NAD: ein Layout für SU, DDM, DEB …; NAD+DEB DE3036 an..35 statt an..70).
//  - Formatprüfung jeder Wiederholung einer Datenelementgruppe (C059 DE3042 ×4,
//    C080 DE3036 ×5, FTX C108 DE4440 ×5, FII C078 DE3192 ×2), nicht nur der ersten.
//  - CAV C889 DE1131 (MP-ID) und FTX C107 DE4441 nach Format, ohne Einfluss auf die
//    Muss-Präsenz (FTX DE4441: Fachaudit 2, F2-06).
// Prüfgrundlage: die MIG-Feldformate des Repos (PARTIN, INVOIC, UTILMD Strom 202610).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const V = require("../_engine/ahb-validator.js");

const sb = {};
vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../_engine/daten/mig-formate.js"), "utf8") + "\nthis.migFormate = migFormate;", sb);
const MF = sb.migFormate["202610"];

let fails = 0;
const ok = (b, t) => { console.log((b ? "  OK  " : " FAIL ") + t); if (!b) fails++; };

const baue = (typ, segs) => ["UNB+UNOC:3+9900000000001:500+9900000000002:500+261001:0800+REF++++++1'",
  `UNH+REF+${typ}'`, ...segs, "UNT+" + (segs.length + 2) + "+REF'", "UNZ+1+REF'"].join("\n");
const meldungen = (fmt, typ, segs) => {
  const r = V.validiere(V.parse(baue(typ, segs)), { meta: { instanzen: [] }, pruefi: "99999", migFormat: MF[fmt] });
  return (r.zeilen || []).flatMap(z => z.meldungen.map(m => (typeof m === "string" ? m : m.msg || "")));
};
const laenge = (fmt, typ, segs, de) => meldungen(fmt, typ, segs).filter(m => new RegExp(`DE${de} .*Länge`).test(m));
const X = n => "X".repeat(n);

// Daten: Qualifier außerhalb des MIG-Beispiels haben ein eigenes Format
ok(MF.PARTIN.felderQ["NAD DEB 3036"] && MF.PARTIN.felderQ["NAD DEB 3036"].fmt === "an..35",
   "Daten: PARTIN NAD+DEB DE3036 an..35 (bisher nur NAD+SU aus dem Beispiel)");
ok(MF.UTILMD_STROM.felderQ["RFF Z32 1154"].fmt === "an11",
   "Daten: UTILMD RFF+Z32 behält das eigene Format an11 (nicht das gemeinsame an..33)");

const P = "PARTIN:D:20B:UN:1.1f";
ok(laenge("PARTIN", P, [`NAD+DEB+++${X(36)}'`], "3036").length === 1, "PARTIN NAD+DEB Name 36 Zeichen: gemeldet");
ok(laenge("PARTIN", P, [`NAD+DEB+++${X(35)}'`], "3036").length === 0, "PARTIN NAD+DEB Name 35 Zeichen: zulässig");

const I = "INVOIC:D:06A:UN:2.8e";
const nad = str2 => `NAD+MS+9900000000003::293++Firma+Straße 1:${str2}+Ort++12345+DE'`;
ok(laenge("INVOIC", I, [nad(X(36))], "3042").length === 1, "INVOIC NAD 2. Straßenzeile 36 Zeichen: gemeldet");
ok(laenge("INVOIC", I, [nad(X(35))], "3042").length === 0, "INVOIC NAD 2. Straßenzeile 35 Zeichen: zulässig");
ok(meldungen("INVOIC", I, [nad(X(36))]).some(m => /Element 5, Komponente 2/.test(m)),
   "Meldung nennt die Stelle der Wiederholung");

const U = "UTILMD:D:11A:UN:S2.2";
ok(laenge("UTILMD_STROM", U, [`CAV+Z91:${X(18)}'`], "1131").length === 1, "UTILMD CAV+Z91 MP-ID 18 Zeichen: gemeldet");
ok(meldungen("UTILMD_STROM", U, ["CAV+:::7:3'"]).every(m => !/DE1131/.test(m)),
   "CAV ohne DE1131: keine Meldung zu DE1131");

// FTX C107 DE4441 (an..17), Fachaudit 2, F2-06
const O = "ORDERS:D:09B:UN:1.4c";
ok(laenge("ORDERS", O, [`FTX+AAI++${X(18)}'`], "4441").length === 1, "ORDERS FTX DE4441 18 Zeichen: gemeldet");
ok(laenge("ORDERS", O, [`FTX+AAI++${X(17)}'`], "4441").length === 0, "ORDERS FTX DE4441 17 Zeichen: zulässig");

// Unterscheider (Fachaudit 2, F2-05): PIA DE7143 und PRI DE5387 bestimmen das Format
const Q = "QUOTES:D:10A:UN:1.3c";
const fehlerDe = (fmt, typ, segs, de) => meldungen(fmt, typ, segs).filter(m => new RegExp(`DE${de} `).test(m));
ok(fehlerDe("QUOTES", Q, ["PIA+5+ABCDEFGHIJKLM:Z11'"], "7140").length === 1, "QUOTES PIA+5 mit Z11: DE7140 nicht numerisch gemeldet (n13)");
ok(fehlerDe("QUOTES", Q, ["PIA+5+1234567890123:Z11'"], "7140").length === 0, "QUOTES PIA+5 mit Z11: 13 Ziffern zulässig");
ok(fehlerDe("QUOTES", Q, ["PRI+CAL:5.12::Z01:12:H87'"], "5284").length === 1, "QUOTES PRI+CAL mit Z01: DE5284 zweistellig gemeldet (n1)");
ok(fehlerDe("QUOTES", Q, ["PRI+CAL:5.12:::12:H87'"], "5284").length === 0, "QUOTES PRI+CAL ohne DE5387: DE5284 n..9");

console.log("\nMIG-LÄNGE: " + (fails ? fails + " FAIL" : "alle OK"));
process.exit(fails ? 1 : 0);
