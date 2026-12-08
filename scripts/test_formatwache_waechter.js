// test_formatwache_waechter.js — Gegenproben für die Wächter der Formatwache
// (Sicherheitsaudit 2, NSEC-01/NSEC-02/NSEC-06).
//
// Baut für jeden Fall eine frische Kopie des Repositorys (git clone --shared), bringt eine
// präparierte Änderung in den Index und führt die Wächter genau wie der Job
// „vorschlagen“ aus: Pfadwächter, Strukturwächter, Datenwächter. Harmlose Datenänderungen
// müssen durchgehen, jeder Angriff muss abgelehnt werden.
// Aufruf: node scripts/test_formatwache_waechter.js
'use strict';
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const WAECHTER = ['pruefe_aenderungspfade.js', 'pruefe_datenstruktur.js', 'pruefe_daten_html.js']
  .map(f => path.join(ROOT, 'scripts', f));

// Ohne Git-Checkout (z. B. ZIP-Download) lässt sich nichts nachstellen.
if (spawnSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: ROOT }).status !== 0) {
  console.log('Kein Git-Checkout — Test übersprungen.');
  process.exit(0);
}

// Aktueller Arbeitsstand als Basis (auch ungespeicherte Änderungen): Index + Arbeitsordner
// werden über einen temporären Commit in einem Klon abgebildet.
const basis = fs.mkdtempSync(path.join(os.tmpdir(), 'fw-basis-'));
const git = (cwd, args, opt = {}) => execFileSync('git', ['-c', 'core.quotepath=off', '-c', 'user.name=t',
  '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
git(ROOT, ['clone', '-q', '--shared', '--no-checkout', ROOT, basis]);
git(basis, ['checkout', '-q', 'HEAD']);
// Wächter selbst immer im Arbeitsstand verwenden (sie werden in diesem Commit entwickelt)

function fall(name, erwartet, aendere) {
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'fw-fall-'));
  git(basis, ['worktree', 'add', '-q', '--detach', ziel, 'HEAD']);
  try {
    aendere(ziel);
    git(ziel, ['add', '-A']);
    // Wächter im Arbeitsstand verwenden (wie im Workflow: Stand main, außerhalb des
    // Patches). Kopie NACH git add — sie gehört nicht zu den geprüften Änderungen.
    const wd = fs.mkdtempSync(path.join(os.tmpdir(), 'fw-waechter-'));
    WAECHTER.forEach(w => fs.copyFileSync(w, path.join(wd, path.basename(w))));
    fs.copyFileSync(path.join(wd, 'pruefe_daten_html.js'), path.join(ziel, 'scripts', 'pruefe_daten_html.js'));
    fs.copyFileSync(path.join(wd, 'pruefe_datenstruktur.js'), path.join(ziel, 'scripts', 'pruefe_datenstruktur.js'));
    const ergebnisse = [
      spawnSync(process.execPath, [path.join(wd, 'pruefe_aenderungspfade.js')], { cwd: ziel, encoding: 'utf8' }),
      spawnSync(process.execPath, [path.join(wd, 'pruefe_datenstruktur.js')], { cwd: ziel, encoding: 'utf8' }),
      spawnSync(process.execPath, [path.join(ziel, 'scripts', 'pruefe_daten_html.js')], { cwd: ziel, encoding: 'utf8' }),
    ];
    fs.rmSync(wd, { recursive: true, force: true });
    const bestanden = ergebnisse.every(r => r.status === 0);
    // Zuständiger Wächter muss selbst anschlagen (nicht nur irgendeiner):
    // NSEC-01 → Strukturwächter, NSEC-02/Pfade → Pfadwächter.
    const zustaendig = /^NSEC-01/.test(name) ? 1 : /^(NSEC-02|Pfad)/.test(name) ? 0 : -1;
    const ok = erwartet === 'durch' ? bestanden
      : !bestanden && (zustaendig < 0 || ergebnisse[zustaendig].status !== 0);
    console.log(`${ok ? 'ok  ' : 'FEHL'}  ${name}: ${bestanden ? 'durchgelassen' : 'abgelehnt'}`);
    if (!ok) ergebnisse.forEach((r, k) => console.log(`      ${path.basename(WAECHTER[k])}: ${(r.stdout + r.stderr).trim().split('\n').slice(-3).join(' | ')}`));
    return ok;
  } finally {
    git(basis, ['worktree', 'remove', '--force', ziel]);
  }
}

const CODELISTEN = '_engine/daten/codelisten.js';
const BEDINGUNGEN = '202610/Bestellvorgang/ORDERS/pruef-ids/_bedingungen.js';
const PRODUKTPAKET = '202610/Stammdaten/UTILMD/Strom/pruef-ids/_produktpaket.js';
const GOLDEN = (() => {
  const g = git(ROOT, ['ls-files', '*/golden/messages.json']).trim().split('\n')[0];
  return g;
})();
const lies = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
const schreibe = (d, f, t) => fs.writeFileSync(path.join(d, f), t);

const faelle = [
  ['harmlos: Text in codelisten.js geändert', 'durch', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', '"Leistung (pauschal)"'))],
  ['harmlos: neuer Eintrag in codelisten.js', 'durch', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"9990001000053":"Leistung"', '"9990001000053":"Leistung","9990001000999":"Neu, korrigiert"'))],
  ['harmlos: Golden-Snapshot geändert (gültiges JSON)', 'durch', d => {
    const j = JSON.parse(lies(d, GOLDEN)); j.__test = 'x'; schreibe(d, GOLDEN, JSON.stringify(j, null, 2));
  }],
  ['NSEC-01: Code am Ende von codelisten.js', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN) + '\n;(function(){window.__x&&__x(4712)})();\n')],
  ['NSEC-01: Wert durch Funktionsaufruf ersetzt', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', '(function(){return "x"})()'))],
  ['NSEC-01: Template-Literal als Wert', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', '`${alert(1)}`'))],
  ['NSEC-01: \\x-maskierter Attribut-Ausbruch in _bedingungen.js', 'ab', d =>
    schreibe(d, BEDINGUNGEN, lies(d, BEDINGUNGEN).replace(/art: "[a-z]+"/, 'art: "x\\x22\\x3e\\x3cimg src\\x3dx onerror\\x3d__x(4711)\\x3e"'))],
  ['NSEC-01: \\u-maskiertes HTML in codelisten.js', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', '"\\u003cimg src=x onerror=alert(1)\\u003e"'))],
  ['NSEC-01: Code in handgeschriebenem _produktpaket.js', 'ab', d =>
    schreibe(d, PRODUKTPAKET, lies(d, PRODUKTPAKET) + '\n;document.body.innerHTML="<b>x</b>";\n')],
  ['NSEC-01: Schlüssel __proto__ in Daten', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"9990001000053":"Leistung"', '"__proto__":{"x":1},"9990001000053":"Leistung"'))],
  ['NSEC-01: Kommentar-Trick (Blockkommentar öffnet Code)', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace(/^\/\/ codelisten\.js/, '/* */ alert(1); // codelisten.js'))],
  ['NSEC-01: Golden kein gültiges JSON', 'ab', d =>
    schreibe(d, GOLDEN, lies(d, GOLDEN) + ';alert(1)')],
  ['NSEC-02: Umbenennung Test → pruef-ids', 'ab', d =>
    git(d, ['mv', 'scripts/regression_alle.js', '202610/Stammdaten/UTILMD/Strom/pruef-ids/zz.js'])],
  ['NSEC-02: Umbenennung Workflow → _engine/daten', 'ab', d =>
    git(d, ['mv', '.github/workflows/ci.yml', '_engine/daten/ci-umbenannt.js'])],
  ['NSEC-02: neue Datei in _engine/daten', 'ab', d =>
    schreibe(d, '_engine/daten/neu.js', 'var neu = {"a": "b"};\n')],
  ['NSEC-02: Datei gelöscht', 'ab', d => fs.unlinkSync(path.join(d, CODELISTEN))],
  ['NSEC-02: Symlink in _engine/daten', 'ab', d => {
    fs.unlinkSync(path.join(d, CODELISTEN));
    fs.symlinkSync('../../.github/workflows/ci.yml', path.join(d, CODELISTEN));
  }],
  ['NSEC-02: Modusänderung (ausführbar)', 'ab', d => fs.chmodSync(path.join(d, CODELISTEN), 0o755)],
  ['Pfad außerhalb der Positivliste', 'ab', d =>
    schreibe(d, 'validator.html', lies(d, 'validator.html') + '\n<!-- x -->\n')],
];

// Symlinks und Dateimodi lassen sich unter Windows nicht zuverlässig nachstellen.
const nurUnix = new Set(['NSEC-02: Symlink in _engine/daten', 'NSEC-02: Modusänderung (ausführbar)']);
let fehler = 0;
for (const [name, erwartet, aendere] of faelle) {
  if (process.platform === 'win32' && nurUnix.has(name)) { console.log(`--    ${name}: unter Windows übersprungen`); continue; }
  if (!fall(name, erwartet, aendere)) fehler++;
}
fs.rmSync(basis, { recursive: true, force: true });
console.log(`${faelle.length} Fälle, ${fehler} Fehler.`);
process.exit(fehler ? 1 : 0);
