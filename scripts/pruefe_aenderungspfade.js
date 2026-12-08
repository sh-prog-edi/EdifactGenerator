// pruefe_aenderungspfade.js — Wächter der Formatwache (Sicherheitsaudit SEC-02,
// 08.12.2026): Ein Vorschlag der Formatwache darf nur Dateien ändern, die die Pipeline
// tatsächlich erzeugt. Ein manipuliertes BDEW-Dokument könnte sonst über eine Lücke in
// einem Leser beliebige Dateien (Engine-Code, Workflows) in den Pull Request bringen.
//
// Erlaubt:  _engine/daten/*.js                       (abgeleitete Daten, dokumentenstand.js)
//           <Formatstand>/**/pruef-ids/*.js          (Formular-Meta, Bedingungen, …)
//           <Formatstand>/**/golden/messages.json    (Golden-Snapshots)
//           werkzeuge/quellen.lock.json               (Quellenstand)
// Geprüft werden die bereitgestellten Änderungen (git diff --cached), auf Wunsch auch
// eine Liste aus einer Datei (--liste <datei>).
// Aufruf: node scripts/pruefe_aenderungspfade.js [--liste datei]
const { execFileSync } = require('child_process');
const fs = require('fs');

const ERLAUBT = [
  /^_engine\/daten\/[^/]+\.js$/,
  /^20\d{4}\/(?:[^/]+\/)+pruef-ids\/[^/]+\.js$/,
  /^20\d{4}\/(?:[^/]+\/)+golden\/messages\.json$/,
  /^werkzeuge\/quellen\.lock\.json$/,
];

const i = process.argv.indexOf('--liste');
const pfade = (i > 0
  ? fs.readFileSync(process.argv[i + 1], 'utf8')
  : execFileSync('git', ['-c', 'core.quotepath=off', 'diff', '--cached', '--name-only'], { encoding: 'utf8' }))
  .split('\n').map(s => s.trim()).filter(Boolean);

const fremd = pfade.filter(p => !ERLAUBT.some(re => re.test(p)));
fremd.forEach(p => console.log(`NICHT ERLAUBT  ${p}`));
console.log(`${pfade.length} geänderte Datei(en), ${fremd.length} außerhalb der erlaubten Pfade.`);
process.exit(fremd.length ? 1 : 0);
