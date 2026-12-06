// test_ketten_aktivierung.js — Regression: Fehlt eine Pflicht-Segmentgruppe vollständig,
// meldet der Validator das gruppeneröffnende Segment („Ketten-Aktivierung",
// OFFENE_ASPEKTE D). Die Schachtelung der Gruppen stammt aus dem MIG
// (mig-formate.js „gruppen": SGn -> Ebene).
//   - SG9 QTY+Z09 ist unter SEQ+Z01 „Muss" (55017): fehlt die ganze SG9 → Befund.
//   - Eine Gruppe, deren Elterngruppe fehlt, wird nicht gemeldet (keine Folgefehler).
//   - Ohne Gruppenschachtelung (alte mig-formate.js) bleibt alles wie bisher.
// Aufruf: node scripts/test_ketten_aktivierung.js
const path = require('path');
const { ladeGenerator } = require('../_engine/tests/harness');

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const ROOT = path.resolve(__dirname, '..');
const G = ladeGenerator(path.join(ROOT, '_engine'), path.join(ROOT, '202610/Stammdaten/UTILMD/Strom'),
                        { fixedNow: Date.UTC(2026, 9, 1, 8, 0, 0) });
const fehlend = (msg, pid) => G.validiere(msg, pid).res.fehlendeMuss;

// ---- 55017: SEQ+Z01 ohne die Pflichtgruppe SG9 QTY+Z09 ---------------------------
const basis = G.generiere('55017').replace(/\n/g, '');
ok(/SEQ\+Z01'/.test(basis) && !/QTY\+Z09/.test(basis), '55017 enthält SEQ+Z01, aber keine QTY+Z09');
ok(fehlend(basis, '55017').some(m => /^QTY\+Z09 .*Segmentgruppe SG9 fehlt vollständig/.test(m)),
   'fehlende SG9 QTY+Z09 unter SEQ+Z01 wird gemeldet');

const mitQty = basis.replace("SEQ+Z01'", "SEQ+Z01'QTY+Z09:1000:KWH'");
ok(!fehlend(mitQty, '55017').some(m => /QTY\+Z09/.test(m)), 'mit QTY+Z09 kein Gruppenbefund');

// Elterngruppe fehlt → Kindgruppe wird nicht gemeldet (sonst Folgefehler-Kaskade)
const ohneSeq = basis.replace("SEQ+Z01'", '');
ok(!fehlend(ohneSeq, '55017').some(m => /QTY\+Z09/.test(m)),
   'ohne SEQ+Z01 kein Befund zur Kindgruppe SG9');

// ---- 55001: Ebene-1/2-Gruppen unter vorhandener IDE ------------------------------
const f55001 = fehlend(G.generiere('55001').replace(/\n/g, ''), '55001');
ok(f55001.some(m => /^NAD\+Z09 .*SG12 fehlt vollständig/.test(m)), '55001: fehlende SG12 NAD+Z09 gemeldet');
ok(f55001.some(m => /^SEQ\+Z75 .*SG8 fehlt vollständig/.test(m)), '55001: fehlende SG8 SEQ+Z75 gemeldet');
// bedingte Gruppe SEQ+ZH0 („Muss [2002]") ist vorhanden; SG5 LOC (Muss [2061] ∧ …) nicht
// entscheidbar → kein harter Gruppenbefund
ok(!f55001.some(m => /^LOC\+/.test(m) && /fehlt vollständig/.test(m)),
   '55001: nicht entscheidbare SG5-Bedingung bleibt stumm');

// ---- Abwärtskompatibel: ohne „gruppen" im MIG keine Gruppenbefunde ---------------
const mf = G.sandbox.migFormate['202610'].UTILMD_STROM;
const gesichert = mf.gruppen;
delete mf.gruppen;
ok(!fehlend(basis, '55017').some(m => /fehlt vollständig/.test(m)), 'ohne MIG-Gruppen keine Gruppenbefunde');
mf.gruppen = gesichert;

console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
process.exit(fails ? 1 : 0);
