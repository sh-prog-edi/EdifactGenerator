// test_mako_wache.js — Selbsttests der Formatwache in der Regression: werkzeuge/mako_wache.py
// (Namensschema, Einordnung, Lock-Prüfung; Sicherheitsaudit 2/3, NSEC-08, ASEC-04/07) und
// werkzeuge/lies_aenderungshistorie.py (Auswahl der Änd-IDs). Ohne Python wird der Test übersprungen.
// Aufruf: node scripts/test_mako_wache.js
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');

const skripte = ['mako_wache.py', 'lies_aenderungshistorie.py'].map(n => path.join(__dirname, '..', 'werkzeuge', n));
const kandidaten = process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python'];
const starte = (py, skript) => spawnSync(py, ['-I', '-X', 'utf8', skript, '--selbsttest'], { encoding: 'utf8' });
for (const py of kandidaten) {
  const r = starte(py, skripte[0]);
  if (r.error && r.error.code === 'ENOENT') continue;
  if (r.status === null && r.error) continue;
  // Windows-Platzhalter „python“ aus dem Store meldet sich mit Exit 9009 ohne Ausgabe
  if (r.status === 9009) continue;
  const h = starte(py, skripte[1]);
  process.stdout.write(r.stdout + r.stderr + h.stdout + h.stderr);
  process.exit(r.status === 0 && h.status === 0 ? 0 : 1);
}
console.log('Kein Python gefunden — Selbsttest übersprungen.');
process.exit(0);
