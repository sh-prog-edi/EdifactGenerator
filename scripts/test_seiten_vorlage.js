#!/usr/bin/env node
// Generatorseiten aus der Vorlage (Audit CQ-03): die vierzehn Generatorseiten und die
// UTILMD-Vollformulare müssen dem entsprechen, was werkzeuge/baue_seiten.py aus
// _vorlagen/ erzeugt. Änderungen an diesen Seiten gehören in die Vorlage.
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');

const py = spawnSync(process.platform === 'win32' ? 'python' : 'python3',
  [path.join(__dirname, '..', 'werkzeuge', 'baue_seiten.py'), '--pruefen'], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
if (py.error) {
  console.log('Hinweis: Python nicht verfügbar — Vorlagenprüfung übersprungen');
  process.exit(0);
}
process.stdout.write(py.stdout);
process.stderr.write(py.stderr);
process.exit(py.status === 0 ? 0 : 1);
