// test_marktabgleich.js — Befunde aus dem Abgleich mit pseudonymisierten Marktnachrichten
// (14.12.2026). Die Testnachrichten selbst bleiben lokal; die Fälle hier sind von Hand
// gebaut und bilden nur den AUFBAU der beanstandeten Segmente nach.
//
//   V1  Dezimalzeichen laut UNA (AF 6.1d Kap. 2.18/5): „UNA:+,? '“ mit „1100,574“ ist
//       korrekt; ohne UNA gilt der Punkt. Keine Meldung „UNA weicht vom Standard ab“.
//   V2  PRI: C509 ist eine Gruppe 5125:5118:5375:5387:5284:6411 — „PRI+CAL::::1:H87“
//       trägt DE6411; ein Code außerhalb der AHB-Liste fällt an DE6411 auf.
//   V3  PIA: „DE7140 fehlt“ nur, wo das AHB DE7140 führt (UTILMD 55073: nein, 55001: ja).
//
// Aufruf: node scripts/test_marktabgleich.js
'use strict';
const path = require('path');
const { ladeGenerator } = require('../_engine/tests/harness.js');

const ROOT = path.join(__dirname, '..');
const ENGINE = path.join(ROOT, '_engine');
let fehler = 0, n = 0;
const ok = (b, text) => { n++; console.log((b ? '  OK  ' : ' FAIL ') + text); if (!b) fehler++; };
const lade = rel => ladeGenerator(ENGINE, path.join(ROOT, rel));
const meldungen = (G, text, pid, muster) =>
  G.validiere(text, pid).findings.filter(f => muster.test(f.msg)).map(f => `${f.level} ${f.msg}`);

// ---- V1: Dezimalzeichen -------------------------------------------------------------
{
  const G = lade('202610/Bewegungsdaten/MSCONS');
  const rumpf = (una, w1, w2) => `${una}UNB+UNOC:3+9900000000003:500+9900000000010:500+261213:0600+T1++++++1'` +
    `UNH+1+MSCONS:D:04B:UN:2.5'BGM+7+DOK1+9'DTM+137:202612130600?+00:303'` +
    `NAD+MS+9900000000003::293'NAD+MR+9900000000010::293'UNS+D'NAD+DP'` +
    `LOC+172+DE0001234567890123456789012345678'DTM+163:202612122300?+00:303'DTM+164:202612132300?+00:303'` +
    `LIN+1'PIA+5+1-1?:1.29.0:SRW'QTY+220:${w1}'DTM+163:202612122300?+00:303'DTM+164:202612122315?+00:303'` +
    `QTY+220:${w2}'DTM+163:202612122315?+00:303'DTM+164:202612122330?+00:303'UNT+18+1'UNZ+1+T1'`;
  const dez = /DE6060|Dezimal|UNA weicht/;
  const komma = meldungen(G, rumpf("UNA:+,? '", '1100,574', '-0,5'), '13008', dez);
  ok(komma.length === 0, `UNA mit Komma: Werte „1100,574“/„-0,5“ ohne Befund (${komma.slice(0, 2).join(' | ') || 'keiner'})`);
  const punkt = meldungen(G, rumpf('', '1100.574', '948'), '13008', dez);
  ok(punkt.length === 0, `ohne UNA: Werte mit Punkt ohne Befund (${punkt.slice(0, 2).join(' | ') || 'keiner'})`);
  const falsch = meldungen(G, rumpf('', '1100,574', '948'), '13008', /DE6060/);
  ok(falsch.length === 1 && /Dezimalzeichen „\.“/.test(falsch[0]),
    `ohne UNA: Komma-Wert ist ein Fehler mit Angabe des geltenden Zeichens (${falsch.join(' | ')})`);
  // Zerlegen in Einheiten (Validator-Seite, Referenzlauf) behält das Dezimalzeichen
  const U = require('../_engine/umbau.js');
  const zerlegt = U.zerlege(rumpf("UNA:+,? '", '1100,574', '-0,5'));
  const neu = U.serialisiere(zerlegt, zerlegt.dezimal);
  ok(zerlegt.dezimal === ',' && neu.startsWith("UNA:+,? '"), `Zerlegen/Zusammensetzen behält „UNA:+,? '“ (${neu.slice(0, 9)})`);
  const nachZerlegung = meldungen(G, neu, '13008', dez);
  ok(nachZerlegung.length === 0, `nach dem Zerlegen kein DE6060-Befund (${nachZerlegung.slice(0, 1).join('') || 'keiner'})`);
  const ohne = U.zerlege(rumpf('', '1', '2'));
  ok(ohne.dezimal === '.' && U.serialisiere(ohne, ohne.dezimal).startsWith("UNA:+.? '"), 'ohne UNA bleibt der Punkt');
  const gemischt = meldungen(G, rumpf("UNA:+,? '", '1100.574', '948'), '13008', /DE6060/);
  ok(gemischt.length === 1 && /Dezimalzeichen „,“/.test(gemischt[0]),
    `UNA mit Komma: Punkt-Wert ist ein Fehler (${gemischt.join(' | ')})`);
}

// ---- V2: PRI-Positionen ---------------------------------------------------------------
{
  const G = lade('202610/Bestellvorgang/QUOTES');
  const rumpf = pri => `UNA:+.? 'UNB+UNOC:3+9900000000003:500+9900000000010:500+261213:0600+T2++++++1'` +
    `UNH+1+QUOTES:D:10A:UN:1.3c'BGM+Z43+DOK2+9'DTM+137:202612130600?+00:303'RFF+Z13:15002'` +
    `NAD+MS+9900000000003::293'NAD+MR+9900000000010::293'LIN+1++4-02-0-011:Z09'IMD++Z33'${pri}` +
    `UNS+S'UNT+12+1'UNZ+1+T2'`;
  const pri = /PRI|DE6411|DE5284/;
  const richtig = meldungen(G, rumpf("PRI+CAL::::1:H87'"), '15002', pri);
  ok(richtig.length === 0, `„PRI+CAL::::1:H87“ ohne PRI-Befund (${richtig.slice(0, 2).join(' | ') || 'keiner'})`);
  const code = meldungen(G, rumpf("PRI+CAL::::1:XYZ'"), '15002', /DE6411/);
  ok(code.length >= 1, `unbekannter Einheitencode an DE6411 wird geprüft (${code.slice(0, 1).join('') || 'kein Befund'})`);
  const alt = meldungen(G, rumpf("PRI+CAL:12::+1+H87'"), '15002', pri);
  ok(alt.length >= 1, `alter Generator-Aufbau „PRI+CAL:12::+1+H87“ fällt auf (${alt.slice(0, 1).join('') || 'kein Befund'})`);
}

// ---- V3: PIA DE7140 -------------------------------------------------------------------
{
  const G = lade('202610/Stammdaten/UTILMD/Strom');
  const rumpf = (pid, pia) => `UNA:+.? 'UNB+UNOC:3+9900000000003:500+9900000000010:500+261213:0600+T3++++++1'` +
    `UNH+1+UTILMD:D:11A:UN:S2.2'BGM+E03+DOK3'DTM+137:202612130600?+00:303'` +
    `NAD+MS+9900000000003::293'NAD+MR+9900000000010::293'IDE+24+VG1'RFF+Z13:${pid}'` +
    `SEQ+Z08'${pia}UNT+11+1'UNZ+1+T3'`;
  const r55073 = meldungen(G, rumpf('55073', "PIA+Z01+:Z04'"), '55073', /DE7140 fehlt/);
  ok(r55073.length === 0, `55073 „PIA+Z01+:Z04“: kein „DE7140 fehlt“ (AHB führt DE7140 nicht) (${r55073.join(' | ') || 'keiner'})`);
  const r55001 = meldungen(G, rumpf('55001', "PIA+5+:SRW'"), '55001', /DE7140 fehlt/);
  ok(r55001.length === 1, `55001 „PIA+5+:SRW“: „DE7140 fehlt“ bleibt (AHB führt DE7140) (${r55001.length})`);
}

console.log(`\nMARKTABGLEICH: ${n - fehler}/${n}`);
process.exit(fehler ? 1 : 0);
