#!/usr/bin/env node
// test_stellenquote.js — jede Formular-Meta führt für (fast) alle Datenelemente die Stelle
// im Segment (Audit N-01). Die Stellen kommen aus den Zwischendaten oder, ohne diese,
// aus dem MIG-Aufbau (_engine/daten/mig-aufbau.js). Fällt die Quote, hat ein Lauf die
// Stellen verloren (z. B. Formatwache ohne Zwischendaten) — der Validator prüfte dann
// nur noch über den Decoder statt positionsgenau.
'use strict';
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
const MIN = 99.0;
const staende = JSON.parse(fs.readFileSync(path.join(wurzel, 'werkzeuge', 'formatstaende.json'), 'utf8')).staende.map(s => s.stand);
let gesamt = 0, fehler = 0;
function suche(dir, erg = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) suche(p, erg); else if (e.name === '_form-meta.js') erg.push(p);
  }
  return erg;
}
for (const stand of staende) {
  for (const datei of suche(path.join(wurzel, stand))) {
    const meta = require(datei);
    let alle = 0, mit = 0;
    for (const p in meta) for (const i of meta[p].instanzen || []) for (const d of i.des) {
      if (d.ergaenzt) continue;
      alle++; if (d.pos != null) mit++;
    }
    if (!alle) continue;
    const quote = 100 * mit / alle;
    gesamt++;
    const rel = path.relative(wurzel, datei);
    if (quote < MIN) { fehler++; console.log(` FAIL ${rel}: ${quote.toFixed(1)} % mit Stelle (${mit}/${alle}, mindestens ${MIN} %)`); }
    else console.log(`  OK  ${rel}: ${quote.toFixed(1)} %`);
  }
}
console.log(fehler ? `STELLENQUOTE: ${fehler}/${gesamt} FEHLER` : `STELLENQUOTE: ${gesamt}/${gesamt} OK`);
process.exit(fehler ? 1 : 0);
