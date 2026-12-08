// test_mako_wache.js — Selbsttest der Formatwache (werkzeuge/mako_wache.py --selbsttest)
// in der Regression: Namensschema, Einordnung, Lock-Prüfung (Sicherheitsaudit 2/3,
// NSEC-08, ASEC-04/07). Ohne Python wird der Test übersprungen.
// Aufruf: node scripts/test_mako_wache.js
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');

const skript = path.join(__dirname, '..', 'werkzeuge', 'mako_wache.py');
const kandidaten = process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python'];
for (const py of kandidaten) {
  const r = spawnSync(py, ['-I', skript, '--selbsttest'], { encoding: 'utf8' });
  if (r.error && r.error.code === 'ENOENT') continue;
  if (r.status === null && r.error) continue;
  // Windows-Platzhalter „python“ aus dem Store meldet sich mit Exit 9009 ohne Ausgabe
  if (r.status === 9009) continue;
  process.stdout.write(r.stdout + r.stderr);
  process.exit(r.status === 0 ? 0 : 1);
}
console.log('Kein Python gefunden — Selbsttest übersprungen.');
process.exit(0);
