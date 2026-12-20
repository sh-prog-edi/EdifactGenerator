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


// Plattformunabhängige Python-Werkzeuge: unter Windows schreibt Python sonst CRLF und
// liest/dekodiert mit cp1252 (Umlaute verfälscht, jede Daten-Datei „geändert“).
// Geprüft: write_text mit newline, open(..., "w") mit encoding und newline,
// read_text mit encoding, subprocess mit text=True nur zusammen mit encoding.
function aufrufe(text, muster) {
  const treffer = [];
  for (const m of text.matchAll(muster)) {
    let i = m.index + m[0].length, tiefe = 1;
    while (tiefe && i < text.length) { const c = text[i++]; if (c === '(') tiefe++; else if (c === ')') tiefe--; }
    treffer.push({ zeile: text.slice(0, m.index).split('\n').length, inhalt: text.slice(m.index + m[0].length, i - 1) });
  }
  return treffer;
}
for (const ordner of ['werkzeuge', 'scripts']) {
  for (const f of fs.readdirSync(path.join(wurzel, ordner)).filter(f => f.endsWith('.py'))) {
    const text = fs.readFileSync(path.join(wurzel, ordner, f), 'utf8');
    const ort = z => `${ordner}/${f}:${z}`;
    for (const a of aufrufe(text, /\.write_text\(/g))
      ok(/newline=/.test(a.inhalt) && /encoding=/.test(a.inhalt), `${ort(a.zeile)}: write_text mit encoding="utf-8", newline="\\n"`);
    for (const a of aufrufe(text, /\.read_text\(/g))
      ok(/encoding=/.test(a.inhalt), `${ort(a.zeile)}: read_text mit encoding="utf-8"`);
    for (const a of aufrufe(text, /(?<![\w.])open\(/g)) {
      if (/['"][rw]b['"]/.test(a.inhalt)) continue;
      const schreibt = /,\s*['"][wa]['"]/.test(a.inhalt);
      ok(/encoding=/.test(a.inhalt) && (!schreibt || /newline=/.test(a.inhalt)),
         `${ort(a.zeile)}: open mit encoding="utf-8"${schreibt ? ', newline="\\n"' : ''}`);
    }
    for (const a of aufrufe(text, /subprocess\.(?:run|check_output|Popen)\(/g)) {
      if (/text=True|universal_newlines/.test(a.inhalt)) ok(/encoding=/.test(a.inhalt), `${ort(a.zeile)}: subprocess mit text=True braucht encoding="utf-8"`);
      if (/^\s*\[sys\.executable,/.test(a.inhalt)) ok(/\[sys\.executable, "-X", "utf8"/.test(a.inhalt), `${ort(a.zeile)}: Python-Unterprozess mit "-X", "utf8"`);
    }
  }
}

// Selbsttest des Daten-Moduls (ohne BDEW-Dokumente)
const py = spawnSync(process.platform === 'win32' ? 'python' : 'python3',
  [path.join(wurzel, 'werkzeuge', 'jsdaten.py')], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
if (py.error) console.log('Hinweis: Python nicht verfügbar — Selbsttest jsdaten.py übersprungen');
else ok(py.status === 0, 'werkzeuge/jsdaten.py Selbsttest: ' + (py.stdout + py.stderr).trim());

console.log(fehler ? `DATENFORMAT: ${fehler}/${gesamt} FEHLER` : `DATENFORMAT: ${gesamt}/${gesamt} OK`);
process.exit(fehler ? 1 : 0);
