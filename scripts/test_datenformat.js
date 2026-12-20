// test_datenformat.js — erzeugte Daten-Dateien bleiben im Review lesbar.
//
// werkzeuge/jsdaten.py schreibt je Prüf-ID / Schlüssel eine Zeile. Eine Datei, die wieder
// als eine einzige Riesenzeile geschrieben wird, zeigt im Pull Request nur „1 Zeile
// geändert" — dann ist nicht nachvollziehbar, was sich geändert hat. Grenze je Zeile:
// 200 KB. Außerdem laufen die Selbsttests des gemeinsamen Daten-Moduls.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const wurzel = path.join(__dirname, '..');
const GRENZE = 200 * 1024;
let fehler = 0, gesamt = 0;
function ok(bed, text) {
  gesamt++;
  if (!bed) { fehler++; console.log('FEHLER ' + text); }
}

const dateien = [];
(function sammle(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', '.git', 'golden'].includes(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) sammle(p);
    else if (/\.js$/.test(e.name) && (/[\\/]_engine[\\/]daten[\\/]/.test(p) || /[\\/]pruef-ids[\\/]/.test(p))) dateien.push(p);
  }
})(wurzel);

for (const p of dateien) {
  const groesste = fs.readFileSync(p, 'utf8').split('\n').reduce((m, z) => Math.max(m, Buffer.byteLength(z)), 0);
  ok(groesste <= GRENZE, `${path.relative(wurzel, p)}: Zeile mit ${Math.round(groesste / 1024)} KB — `
     + 'mit werkzeuge/jsdaten.py (ein Eintrag je Zeile) schreiben');
}

// Selbsttest des Daten-Moduls (ohne BDEW-Dokumente)
const py = spawnSync(process.platform === 'win32' ? 'python' : 'python3',
  [path.join(wurzel, 'werkzeuge', 'jsdaten.py')], { encoding: 'utf8' });
if (py.error) console.log('Hinweis: Python nicht verfügbar — Selbsttest jsdaten.py übersprungen');
else ok(py.status === 0, 'werkzeuge/jsdaten.py Selbsttest: ' + (py.stdout + py.stderr).trim());

console.log(fehler ? `DATENFORMAT: ${fehler}/${gesamt} FEHLER` : `DATENFORMAT: ${gesamt}/${gesamt} OK`);
process.exit(fehler ? 1 : 0);
