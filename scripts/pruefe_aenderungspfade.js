// pruefe_aenderungspfade.js — Wächter der Formatwache (Sicherheitsaudit SEC-02,
// 08.12.2026): Ein Vorschlag der Formatwache darf nur Dateien ändern, die die Pipeline
// tatsächlich erzeugt. Ein manipuliertes BDEW-Dokument könnte sonst über eine Lücke in
// einem Leser beliebige Dateien (Engine-Code, Workflows) in den Pull Request bringen.
//
// Erlaubt:  _engine/daten/*.js                       (abgeleitete Daten, dokumentenstand.js)
//           _engine/daten/vergleich/*.js             (Inhalt der Dokumente, Versionsvergleich)
//           <Formatstand>/**/pruef-ids/*.js          (Formular-Meta, Bedingungen, …)
//           <Formatstand>/**/golden/messages.json    (Golden-Snapshots)
//           werkzeuge/quellen.lock.json               (Quellenstand)
// Geprüft werden die bereitgestellten Änderungen (git diff --cached): nur Status M
// (keine neuen, gelöschten, umbenannten Dateien) und Modus 100644 (keine Symlinks,
// keine ausführbaren Dateien). Auf Wunsch auch eine Pfadliste aus einer Datei
// (--liste <datei>). Den Inhalt prüft scripts/pruefe_datenstruktur.js.
// Aufruf: node scripts/pruefe_aenderungspfade.js [--liste datei]
const { execFileSync } = require('child_process');
const fs = require('fs');

const ERLAUBT = [
  /^_engine\/daten\/(?:vergleich\/)?[^/]+\.js$/,
  /^20\d{4}\/(?:[^/]+\/)+pruef-ids\/[^/]+\.js$/,
  /^20\d{4}\/(?:[^/]+\/)+golden\/messages\.json$/,
  /^werkzeuge\/quellen\.lock\.json$/,
];

// Bereitgestellte Änderungen mit Status und Modus. --no-renames: eine Umbenennung
// erscheint als Löschung + neue Datei (NSEC-02, Sicherheitsaudit 2) — mit --name-only
// war nur das Ziel sichtbar, die Quelle wurde unbemerkt gelöscht.
function ausIndex() {
  const roh = execFileSync('git', ['-c', 'core.quotepath=off', 'diff', '--cached', '--raw',
    '--no-renames', '--no-ext-diff', '-z'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const teile = roh.split('\0');
  const liste = [];
  for (let k = 0; k + 1 < teile.length; k += 2) {
    if (!teile[k]) break;
    const m = /^:(\d{6}) (\d{6}) [0-9a-f]+ [0-9a-f]+ ([A-Z])\d*$/.exec(teile[k]);
    if (!m) throw new Error(`unerwartete git-Ausgabe: ${teile[k]}`);
    liste.push({ pfad: teile[k + 1], status: m[3], altModus: m[1], neuModus: m[2] });
  }
  return liste;
}

const i = process.argv.indexOf('--liste');
// --liste: nur Pfade (Vorprüfung der Dateiliste aus dem Artefakt, je Zeile ein Pfad)
const eintraege = i > 0
  ? fs.readFileSync(process.argv[i + 1], 'utf8').split('\n').map(s => s.replace(/\r$/, '')).filter(Boolean)
      .map(pfad => ({ pfad, status: 'M', altModus: '100644', neuModus: '100644' }))
  : ausIndex();

let fremd = 0;
for (const e of eintraege) {
  let grund = null;
  if (!ERLAUBT.some(re => re.test(e.pfad))) grund = 'außerhalb der erlaubten Pfade';
  else if (e.status !== 'M') grund = `Status ${e.status} (nur Änderungen bestehender Dateien)`;
  else if (e.altModus !== '100644' || e.neuModus !== '100644') grund = `Modus ${e.altModus} → ${e.neuModus}`;
  if (grund) { fremd++; console.log(`NICHT ERLAUBT  ${e.pfad}: ${grund}`); }
}
console.log(`${eintraege.length} geänderte Datei(en), ${fremd} nicht erlaubt.`);
process.exit(fremd ? 1 : 0);
