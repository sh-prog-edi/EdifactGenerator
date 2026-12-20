// test_werkzeug_inventar.js — keine verwaisten Werkzeuge, Skripte oder Tests.
//
// • Jede Datei in werkzeuge/ ist in werkzeuge/LIESMICH.md beschrieben.
// • Jede Datei in scripts/ ist in scripts/LIESMICH.md beschrieben (test_*.js als Gruppe).
// • Jeder Test scripts/test_*.js wird von regression_alle.js gestartet.
// Wer ein Werkzeug anlegt, beschreibt es; wer eines nicht mehr braucht, löscht es.
'use strict';
const fs = require('fs');
const path = require('path');

const wurzel = path.join(__dirname, '..');
let fehler = 0;
function ok(bed, text) {
  if (!bed) { fehler++; console.log('FEHLER ' + text); }
}

function beschrieben(liesmich, name) {
  return liesmich.includes('`' + name + '`') || liesmich.includes('/' + name + '`');
}

const wLies = fs.readFileSync(path.join(wurzel, 'werkzeuge', 'LIESMICH.md'), 'utf8');
for (const f of fs.readdirSync(path.join(wurzel, 'werkzeuge')).sort()) {
  if (f === 'LIESMICH.md' || f.startsWith('.') || f === '__pycache__') continue;
  ok(beschrieben(wLies, f), `werkzeuge/${f} fehlt in werkzeuge/LIESMICH.md`);
}

const sLies = fs.readFileSync(path.join(wurzel, 'scripts', 'LIESMICH.md'), 'utf8');
const regression = fs.readFileSync(path.join(wurzel, 'scripts', 'regression_alle.js'), 'utf8');
for (const f of fs.readdirSync(path.join(wurzel, 'scripts')).sort()) {
  if (f === 'LIESMICH.md' || f.startsWith('.') || f === '__pycache__') continue;
  if (/^test_.*\.js$/.test(f)) {
    ok(regression.includes(`scripts/${f}`), `scripts/${f} wird von regression_alle.js nicht gestartet`);
    continue;
  }
  ok(beschrieben(sLies, f), `scripts/${f} fehlt in scripts/LIESMICH.md`);
}

console.log(fehler ? `WERKZEUG-INVENTAR: ${fehler} FEHLER` : 'WERKZEUG-INVENTAR: ALLE TESTS OK');
process.exit(fehler ? 1 : 0);
