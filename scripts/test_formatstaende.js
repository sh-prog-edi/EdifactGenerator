// test_formatstaende.js — die Formatstände stehen an EINER Stelle.
//
// werkzeuge/formatstaende.json ist die Quelle (Python über spiegel.py, Node über
// scripts/formatstaende.js). Der Browser braucht sie in _engine/stand.js; beide müssen
// gleich sein. Werkzeuge und Skripte zählen Formatstände nicht selbst auf — ein neuer
// Formatstand soll ein Eintrag in der JSON-Datei sein, nicht eine Suche durch 60 Dateien.
'use strict';
const fs = require('fs');
const path = require('path');
const F = require('./formatstaende.js');

const wurzel = path.join(__dirname, '..');
let fehler = 0, gesamt = 0;
function ok(bed, text) {
  gesamt++;
  if (!bed) { fehler++; console.log('FEHLER ' + text); }
}

// 1. Browser-Tabelle = JSON
global.window = { location: { search: '' } };
global.document = undefined;
const standJs = fs.readFileSync(path.join(wurzel, '_engine', 'stand.js'), 'utf8');
const imBrowser = [...standJs.matchAll(/\{\s*stand:\s*"(\d{6})",\s*ab:\s*"([\d-]+)"\s*\}/g)].map(m => [m[1], m[2]]);
ok(JSON.stringify(imBrowser) === JSON.stringify(F.EINTRAEGE.map(e => [e.stand, e.ab])),
   `_engine/stand.js (${JSON.stringify(imBrowser)}) entspricht werkzeuge/formatstaende.json`);

// 2. Jeder Formatstand hat seinen Datenordner
for (const st of F.STAENDE) ok(fs.existsSync(path.join(wurzel, st)), `Datenordner ${st}/ vorhanden`);

// 3. Keine eigenen Aufzählungen in Werkzeugen, Skripten und Engine
const AUFZAEHLUNG = [
  /(['"])20\d{4}\1\s*,\s*(['"])20\d{4}\2/,                  // ("202604", "202610")
  /(['"])FV\d{4}\1\s*,\s*(['"])FV\d{4}\2/,                  // ("FV2604", "FV2610")
  /(['"])20\d{4}\/Stammdaten\/UTILMD\/(Strom|Gas)\1/,        // '202604/Stammdaten/UTILMD/Strom'
  /(['"])20\d{4}\1\s*:\s*(['"])FV\d{4}\2/,                  // {"202604": "FV2604"}
];
const dateien = [];
for (const ordner of ['werkzeuge', 'scripts', '_engine']) {
  for (const f of fs.readdirSync(path.join(wurzel, ordner))) {
    if (!/\.(py|js)$/.test(f) || /^test_/.test(f)) continue;
    if (['stand.js', 'formatstaende.js'].includes(f)) continue;
    dateien.push(path.join(ordner, f));
  }
}
for (const rel of dateien) {
  const zeilen = fs.readFileSync(path.join(wurzel, rel), 'utf8').split('\n');
  const treffer = [];
  zeilen.forEach((z, i) => {
    // Kommentarzeilen und ausgewiesene Testdaten eines Selbsttests zählen nicht
    if (/^\s*(#|\/\/|\*)/.test(z) || /(#|\/\/)\s*Testdaten\b/.test(z)) return;
    if (AUFZAEHLUNG.some(re => re.test(z))) treffer.push(i + 1);
  });
  ok(!treffer.length, `${rel}: Formatstände selbst aufgezählt (Zeile ${treffer.join(', ')}) — werkzeuge/formatstaende.json benutzen`);
}

console.log(fehler ? `FORMATSTÄNDE: ${fehler}/${gesamt} FEHLER` : `FORMATSTÄNDE: ${gesamt}/${gesamt} OK`);
process.exit(fehler ? 1 : 0);
