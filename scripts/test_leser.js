#!/usr/bin/env node
// Lesertests (Audit CQ-05): ruft scripts/test_leser.py auf. Ohne Python oder
// python-docx wird der Test übersprungen (Hinweis), sonst zählt der Exit-Code.
'use strict';
const path = require('path');
const { spawnSync } = require('child_process');

const py = spawnSync(process.platform === 'win32' ? 'python' : 'python3',
  [path.join(__dirname, 'test_leser.py')], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
if (py.error) {
  // In CI muss Python da sein (Audit N-02); lokal ohne Python nur ein Hinweis.
  console.log('Python nicht verfügbar — Lesertests ' + (process.env.CI ? 'nicht ausführbar' : 'übersprungen'));
  process.exit(process.env.CI ? 1 : 0);
}
process.stdout.write(py.stdout);
process.stderr.write(py.stderr);
process.exit(py.status === 0 ? 0 : 1);
