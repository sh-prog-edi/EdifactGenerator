// test_pflicht_hinweis.js — Validator: Lücken aus Fachaudit 3 (26.12.2026)
//   F3-02 „Muss [2061]“ (Wiederholbarkeit) und „Muss [567]“ (Hinweis) sind Pflicht
//   F3-03 fehlendes NAD+MS/NAD+MR auch bei mehreren Vorgängen
//   F3-04 Segment vor dem ersten Segment seiner Gruppe (DTM vor IDE, CAV vor CCI)
//   F3-29 Codevergabestelle im NAD passend zum UNB
// Synthetische Prüfgrundlage nach dem Muster UTILMD; läuft ohne Browser.
const V = require("../_engine/ahb-validator.js");

let fails = 0;
const ok = (b, t) => { console.log((b ? "  OK  " : " FAIL ") + t); if (!b) fails++; };

const QUAL = { NAD: "3035", LOC: "3227", RFF: "1153", SEQ: "1229", CCI: "7059", CAV: "7111", DTM: "2005", IDE: "7495", TAX: "5283", MOA: "5025" };
const inst = (sg, sgExpr, seg, q, expr = "Muss") => ({ sg, ...(sgExpr ? { sgExpr } : {}), seg, expr, section: `${seg} ${q}`,
  des: [{ de: QUAL[seg], expr: "", codes: [[q, "", "X"]] }] });
const bedingungen = {
  "1": { text: "Wenn RFF+Z20 vorhanden", art: "voraussetzung", check: { tag: "RFF", qual: "Z20" } },
  "2": { text: "Wenn etwas Unbekanntes zutrifft", art: "voraussetzung" },
  "500": { text: "Hinweis: Neulieferant" },
  "501": { text: "Hinweis: Wenn ein Zähler an einen Mengenumwerter angeschlossen ist werden an dem Zähler keine OBIS-Kennzahlen angegeben" },
  "502": { text: "Hinweis: Wenn keine Korrespondenzanschrift vorliegt, ist die Anschrift der Marktlokation zu übermitteln" },
  "950": { text: "Format: Marktlokations-ID" },
  "2004": { text: "Segmentgruppe ist genau einmal für jede Zeitraum-ID aus dem DE1156 der SG6 RFF+Z49 (Gültige Daten) anzugeben" },
  "2006": { text: "Segmentgruppe ist genau einmal für jede SG8 SEQ+Z01 anzugeben, bei der die Bedingung [199] erfüllt ist" },
  "2061": { text: "Segment bzw. Segmentgruppe ist genau einmal je SG4 IDE (Vorgang) anzugeben", check: { maxProVorgang: 1 } },
  "2284": { text: "Für jede Messlokations-ID im SG5 LOC+Z17 (Messlokation) DE3225 genau einmal anzugeben" },
  "2317": { text: "Wenn in derselben SG8 SEQ+Z04 das SG10 CCI+++Z25 vorhanden, ist das Segment genau einmal anzugeben" },
};
const gruppen = { SG2: { ebene: 1 }, SG4: { ebene: 1 }, SG5: { ebene: 2 }, SG6: { ebene: 2 }, SG8: { ebene: 2 }, SG10: { ebene: 3 }, SG12: { ebene: 2 } };
const kopf = [inst("SG2", "Muss", "NAD", "MS"), inst("SG2", "Muss", "NAD", "MR"), inst("SG4", "Muss", "IDE", "24"), inst("SG4", null, "DTM", "92", "Kann")];
const pruefe = (instanzen, segmente, unb = ["500", "500"]) => {
  const txt = [`UNB+UNOC:3+9900000000001:${unb[0]}+9900000000002:${unb[1]}+261001:0800+REF`, "UNH+REF+UTILMD:D:11A:UN:S2.2", ...segmente,
    `UNT+${segmente.length + 2}+REF`, "UNZ+1+REF"].join("'") + "'";
  const r = V.validiere(V.parse(txt), { meta: { instanzen }, pruefi: "55001", bedingungen, condTree: {}, migFormat: { felder: {}, maxWdh: {}, gruppen } });
  return { muss: r.fehlendeMuss, zeilen: r.zeilen.flatMap(z => z.meldungen) };
};
const NAD = ["NAD+MS+9900000000001::293", "NAD+MR+9900000000002::293"];

// F3-02
const fehlt = (sgExpr, extra = []) => pruefe([...kopf, inst("SG5", "Kann", "LOC", "Z17"), inst("SG6", "Kann", "RFF", "Z49"), inst("SG6", "Kann", "RFF", "Z20"),
  inst("SG12", sgExpr, "NAD", "VY")], [...NAD, "IDE+24+V1", ...extra]).muss.some(m => /^NAD\+VY/.test(m));
for (const [ausdruck, extra, soll, warum] of [
  ["Muss [2061]", [], true, "Wiederholbarkeit"], ["Muss [500]", [], true, "Hinweis"], ["Muss [2061] ∧ [500]", [], true, "beides"],
  ["Muss [500] ⊻ [502]", [], true, "Alternative aus Hinweisen"], ["Muss [502]", [], true, "Hinweis mit „wenn“, der nur den Inhalt regelt"],
  ["Muss [501]", [], false, "Hinweis, der die Pflicht einschränkt"], ["Muss [2]", [], false, "Voraussetzung nicht auswertbar"],
  ["Muss [1] ∧ [500]", [], false, "Voraussetzung nicht erfüllt"], ["Muss [1] ∧ [500]", ["RFF+Z20:1"], true, "Voraussetzung erfüllt, Hinweis zählt nicht"],
  ["Muss [2] ∧ [2061]", [], false, "Voraussetzung nicht auswertbar, Wiederholbarkeit zählt nicht"],
  ["Muss [2284]", [], false, "für jede Messlokation, keine vorhanden"], ["Muss [2284]", ["LOC+Z17+DE1"], true, "für jede Messlokation, eine vorhanden"],
  ["Muss [2004]", ["RFF+Z49::1"], true, "je Zeitraum-ID, eine vorhanden"], ["Muss [2004]", [], false, "je Zeitraum-ID, keine vorhanden"],
  ["Muss [2006]", [], false, "verweist auf eine Bedingung"], ["Muss [2317]", [], false, "Wiederholbarkeit mit „wenn“"],
  ["Soll [2061]", [], false, "Soll"]])
  ok(fehlt(ausdruck, extra) === soll, `${ausdruck}: ${soll ? "Pflicht" : "keine Meldung"} (${warum})`);
ok(V.istUnbedingtesMuss("Muss [2061]", bedingungen) && !V.istUnbedingtesMuss("Muss [2284]", bedingungen) && !V.istUnbedingtesMuss("Muss [1]", bedingungen),
  "istUnbedingtesMuss für die UTILMD-Maske");

// F3-03
for (const q of ["MS", "MR"])
  for (const n of [1, 2, 3]) {
    const r = pruefe(kopf, [...NAD.filter(s => !s.startsWith("NAD+" + q)), ...Array.from({ length: n }, (_, i) => `IDE+24+V${i}`)]);
    ok(r.muss.filter(m => m.startsWith("NAD+" + q)).length === 1, `${n} Vorgänge ohne NAD+${q}: genau eine Meldung`);
  }
const liste = [kopf[0], kopf[1], inst("SG4", "Muss [500]", "IDE", "Z01"), inst("SG4", "Muss [500]", "IDE", "24"), inst("SG5", "Muss [2061]", "LOC", "Z17")];
ok(!pruefe(liste, [...NAD, "IDE+Z01+L1", "IDE+24+V1", "LOC+Z17+DE1", "IDE+24+V2", "LOC+Z17+DE2"]).muss.length, "Liste mit einem IDE+Z01 und mehreren IDE+24: keine Meldung");
ok(pruefe(liste, [...NAD, "IDE+Z01+L1", "IDE+24+V1", "LOC+Z17+DE1", "IDE+24+V2"]).muss.length === 1, "Liste: fehlendes LOC im zweiten Eintrag wird gemeldet");
const je = [...kopf, inst("SG5", "Kann", "LOC", "Z17"), inst("SG8", "Muss [2284]", "SEQ", "Z18")];
ok(pruefe(je, [...NAD, "IDE+24+V1", "LOC+Z17+DE1", "SEQ+Z18", "IDE+24+V2"]).muss.length === 0, "„für jede Messlokation“ gilt je Vorgang");

// F3-04
const seq = [...kopf, inst("SG8", "Muss", "SEQ", "Z01"), inst("SG10", "Muss", "CCI", "Z61"), inst("SG10", null, "CAV", "ZF1")];
const folge = (...s) => pruefe(seq, [...NAD, ...s]).zeilen.filter(m => /^Reihenfolge/.test(m)).length;
ok(folge("IDE+24+V1", "DTM+92:202610312300?+00:303", "SEQ+Z01", "CCI+Z61", "CAV+ZF1") === 0, "richtige Reihenfolge");
ok(folge("DTM+92:202610312300?+00:303", "IDE+24+V1", "SEQ+Z01", "CCI+Z61", "CAV+ZF1") === 1, "DTM vor dem IDE");
ok(folge("IDE+24+V1", "SEQ+Z01", "CAV+ZF1", "CCI+Z61") === 1, "CAV vor dem CCI");
ok(folge("IDE+24+V1", "SEQ+Z01", "CCI+Z61", "CAV+ZF1", "SEQ+Z01", "CAV+ZF1") === 1, "CAV in der nächsten SEQ ohne eigenes CCI");
ok(folge("IDE+24+V1", "SEQ+Z01", "CCI+Z61", "CAV+ZF1", "CAV+ZF1", "CCI+Z61", "CAV+ZF1") === 0, "mehrere CAV je CCI");
// INVOIC: MOA+113 eröffnet die SG50 und steht auch in der SG52 hinter dem TAX
const summe = [inst("SG50", "Muss", "MOA", "77"), inst("SG50", "Kann", "MOA", "113"), inst("SG52", "Muss", "TAX", "7"), inst("SG52", null, "MOA", "125"),
  inst("SG52", null, "MOA", "113", "Kann"), inst("SG52", null, "MOA", "115", "Kann")];
const re = s => V.validiere(V.parse(["UNH+R+INVOIC:D:06A:UN:2.8e", ...s, "UNT+9+R"].join("'") + "'"), { meta: { instanzen: summe }, pruefi: "31001", bedingungen: {}, condTree: {},
  migFormat: { felder: {}, maxWdh: {}, gruppen: { SG50: { ebene: 1 }, SG52: { ebene: 1 } } } }).zeilen.flatMap(z => z.meldungen).filter(m => /^Reihenfolge/.test(m)).length;
ok(re(["MOA+77:1", "MOA+113:1", "TAX+7", "MOA+125:1", "MOA+113:1", "MOA+115:1"]) === 0, "Segment, das eine Gruppe eröffnet und in einer anderen folgt");
ok(re(["MOA+77:1", "MOA+125:1", "TAX+7"]) === 1, "MOA+125 vor dem TAX");

// F3-29
const stelle = (unb, nad) => pruefe(kopf, [`NAD+MS+9900000000001::${nad}`, NAD[1], "IDE+24+V1"], [unb, "500"]).zeilen.filter(m => /Codevergabestelle/.test(m)).length;
ok(stelle("500", "293") === 0 && stelle("14", "9") === 0 && stelle("502", "332") === 0, "UNB 500/14/502 zu NAD 293/9/332");
ok(stelle("502", "293") === 1 && stelle("500", "332") === 1 && stelle("500", "9") === 1, "abweichende Stelle wird gemeldet");

console.log(fails ? `\n${fails} FEHLER` : "\nPFLICHT-HINWEIS: alle OK");
process.exit(fails ? 1 : 0);
