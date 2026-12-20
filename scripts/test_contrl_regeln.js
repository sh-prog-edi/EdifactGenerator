// test_contrl_regeln.js — Die CONTRL-Regeldateien (pruef-ids/CONTRL_*.js beider
// Formatstände) entsprechen dem, was werkzeuge/baue_contrl_regeln.py aus
// _engine/daten/contrl-ahb.js erzeugt (Pipeline-Schritt contrl_regeln).
// Ohne Python wird der Test übersprungen.
// Aufruf: node scripts/test_contrl_regeln.js
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');

const skript = path.join(__dirname, '..', 'werkzeuge', 'baue_contrl_regeln.py');
const kandidaten = process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python'];
for (const py of kandidaten) {
  const r = spawnSync(py, ['-I', skript, '--pruefen'], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (r.error && r.error.code === 'ENOENT') continue;
  if (r.status === null && r.error) continue;
  // Windows-Platzhalter „python“ aus dem Store meldet sich mit Exit 9009 ohne Ausgabe
  if (r.status === 9009) continue;
  process.stdout.write(r.stdout + r.stderr);
  process.exit(r.status === 0 ? 0 : 1);
}
console.log('Kein Python gefunden — Prüfung übersprungen.');
process.exit(0);
