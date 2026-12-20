#!/usr/bin/env node
// test_mig_aufbau.js — Segmentaufbau aus einer Quelle (Audit CQ-01).
//
// Die Stellen [Element, Komponente] der Datenelemente stehen nur noch in
// _engine/daten/mig-aufbau.js (werkzeuge/baue_mig_aufbau.py). Geprüft wird:
//   1. Der Decoder des Validators leitet sich vollständig daraus ab (jedes ausgewertete
//      DE hat eine Stelle) und trifft die bekannten Ankerstellen der MIG.
//   2. Composite-Wiederholungen (2. DE7110 im CAV) sind abgeleitet.
//   3. Keine Positionstabellen mehr von Hand: Validator, ahb_form_meta und
//      baue_contrl_regeln führen keine eigenen Stellenlisten.
'use strict';
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const V = require(path.join(wurzel, '_engine', 'ahb-validator.js'));
const aufbau = require(path.join(wurzel, '_engine', 'daten', 'mig-aufbau.js'));

let gesamt = 0, fehler = 0;
function ok(b, text) { gesamt++; if (!b) { fehler++; console.log(' FAIL ' + text); } else console.log('  OK  ' + text); }

// 1. Decoder
ok(aufbau && aufbau.segmente && Object.keys(aufbau.segmente).length >= 40,
   `mig-aufbau.js mit Segmenten (${Object.keys((aufbau || {}).segmente || {}).length})`);
const D = V.DECODER;
const anker = [
  ['CAV', '7110', [0, 3]], ['CAV', '7111', [0, 0]], ['STS', '9013', [2, 0]], ['STS', '1131', [2, 1]],
  ['STS', '9012', [2, 3]], ['NAD', '3251', [7, 0]], ['NAD', '3055', [1, 2]], ['PRI', '6411', [0, 5]],
  ['FTX', '1131', [2, 1]], ['IMD', '7008', [2, 3]], ['RFF', '1156', [0, 2]], ['TAX', '5278', [4, 3]],
  ['UCI', '0083', [3, 0]], ['UNH', '0057', [1, 4]], ['FII', '3432', [2, 6]],
];
for (const [tag, de, st] of anker)
  ok(JSON.stringify((D[tag] || {})[de]) === JSON.stringify(st), `Decoder ${tag} DE${de} = [${st}] (ist ${JSON.stringify((D[tag] || {})[de])})`);
const quelle = fs.readFileSync(path.join(wurzel, '_engine', 'ahb-validator.js'), 'utf8');
const ausgewertet = quelle.slice(quelle.indexOf('const AUSGEWERTET'), quelle.indexOf('const VORKOMMEN'));
const ohneStelle = [];
for (const m of ausgewertet.matchAll(/^\s*([A-Z]{3}): "([\d ]+)"/gm))
  for (const de of m[2].split(' ')) if (!(D[m[1]] || {})[de]) ohneStelle.push(m[1] + ' ' + de);
ok(!ohneStelle.length, 'jedes ausgewertete Datenelement hat eine Stelle im MIG-Aufbau' + (ohneStelle.length ? ': ' + ohneStelle.join(', ') : ''));

// 2. abgeleitete Composite-Wiederholung
ok(/"CAV 7110":\["Z19","Z20"\]/.test(fs.readFileSync(path.join(wurzel, '_engine', 'daten', 'mig-aufbau.js'), 'utf8')),
   'CAV+Z91: Codes des zweiten DE7110 (Z19/Z20) aus dem MIG abgeleitet');

// 3. keine Stellenlisten von Hand
ok(!/const DECODER = ohneProto\(\{/.test(quelle), 'Validator: kein handgeschriebener DECODER');
const meta = fs.readFileSync(path.join(wurzel, 'scripts', 'ahb_form_meta.py'), 'utf8');
ok(!/def _c\(|"PIA": _c\(/.test(meta) && !/\{\("CAV", "7110"\): \{"Z19"/.test(meta),
   'ahb_form_meta.py: AUFBAU/ZWEITES_VORKOMMEN aus mig-aufbau.js');
const contrl = fs.readFileSync(path.join(wurzel, 'werkzeuge', 'baue_contrl_regeln.py'), 'utf8');
ok(!/\("0062", 0, 0\)/.test(contrl), 'baue_contrl_regeln.py: AUFBAU aus mig-aufbau.js');
ok(!fs.existsSync(path.join(wurzel, '_engine', '_segment-struktur.js')), '_segment-struktur.js (ungenutzt) entfernt');

console.log(fehler ? `MIG-AUFBAU: ${fehler}/${gesamt} FEHLER` : `MIG-AUFBAU: ${gesamt}/${gesamt} OK`);
process.exit(fehler ? 1 : 0);
