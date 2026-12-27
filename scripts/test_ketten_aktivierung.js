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
// Ohne Feldeingaben: SEQ+Z75 (nur feste Codes) erzeugt die Maske selbst, NAD+Z09
// braucht den Namen — die Gruppe fehlt und wird gemeldet.
const m55001 = G.generiere('55001').replace(/\n/g, '');
const f55001 = fehlend(m55001, '55001');
ok(/SEQ\+Z75'/.test(m55001), '55001: Pflichtgruppe SEQ+Z75 wird ohne Eingabe erzeugt');
ok(f55001.some(m => /^NAD\+Z09 .*SG12 fehlt vollständig/.test(m)), '55001: fehlende SG12 NAD+Z09 gemeldet');
ok(!f55001.some(m => /^SEQ\+Z75 .*fehlt vollständig/.test(m)), '55001: kein Befund mehr zu SEQ+Z75');
// bedingte Gruppe SG5 LOC (Muss [2061] ∧ …) nicht entscheidbar → kein harter Gruppenbefund
ok(!f55001.some(m => /^LOC\+/.test(m) && /fehlt vollständig/.test(m)),
   '55001: nicht entscheidbare SG5-Bedingung bleibt stumm');
// Produktpaket: CCI+Z66 (Muss unter jedem SEQ+Z79) entsteht auch ohne gewählte Eigenschaft
ok(/SEQ\+Z79\+[^']*'PIA\+5\+[^']*'CCI\+Z66'/.test(m55001), '55001: CCI+Z66 unter SEQ+Z79 erzeugt');

// ---- Maske: Meldung und Speichersperre (Stufe 1), Felder der Pflichtgruppe (Stufe 2)
const box = () => (G.get('errorBox').innerHTML || '');
// Seit dem Fachaudit 3 nennt die Meldung das leere Feld der Gruppe statt der Gruppe
ok(/Pflichtangaben fehlen:<\/b>[^<]*NAD\+Z09/.test(box()), 'Maske 55001 meldet die Pflichtangabe zu NAD+Z09');
const nameFeld = Object.keys(G.store).find(k => /^pg_/.test(k) && /Name/.test(G.get('dynamicForm').innerHTML
  .split('id="' + k + '"')[0].split('<label').pop()));
ok(!!nameFeld, '55001: Eingabefeld für NAD+Z09 Name vorhanden');
if (nameFeld) {
  G.store[nameFeld].value = 'Mustermann';
  (G.sandbox.window.generateEdifact || G.sandbox.generateEdifact)();
  const neu = G.get('edifactOutput').value.replace(/\n/g, '');
  ok(/NAD\+Z09\+\+\+Mustermann:::::Z0[12]'/.test(neu), '55001: NAD+Z09 mit eingegebenem Namen erzeugt');
  ok(!fehlend(neu, '55001').some(m => /NAD\+Z09/.test(m)), '55001: danach kein Gruppenbefund zu NAD+Z09');
  ok(!/NAD\+Z09/.test(box()), 'Maske: Meldung zu NAD+Z09 verschwindet');
}

// 55017: QTY+Z09 bekommt ein Mengenfeld; ohne Eingabe bleibt die Gruppe gemeldet
G.generiere('55017');
ok(/Pflichtangaben fehlen:<\/b>[^<]*QTY\+Z09/.test(box()), 'Maske 55017 meldet die Pflichtangabe zu QTY+Z09');

// ---- Abwärtskompatibel: ohne „gruppen" im MIG keine Gruppenbefunde ---------------
const mf = G.sandbox.migFormate['202610'].UTILMD_STROM;
const gesichert = mf.gruppen;
delete mf.gruppen;
ok(!fehlend(basis, '55017').some(m => /fehlt vollständig/.test(m)), 'ohne MIG-Gruppen keine Gruppenbefunde');
mf.gruppen = gesichert;

console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
process.exit(fails ? 1 : 0);
