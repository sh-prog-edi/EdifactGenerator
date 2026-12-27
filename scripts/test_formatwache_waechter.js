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

function fall(name, erwartet, aendere, befund) {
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
    // befund: gemeldete Fehlerkorrekturen wie im Job „vorschlagen“ — als Job-Ausgabe
    // (--korrekturen, Audit 5, CSEC-01); Text = Liste unverändert übergeben; Objekt
    // {datei: [...]} = alter Weg über befund.json (--befund, BSEC-03)
    const befundArg = [];
    if (typeof befund === 'string') befundArg.push('--korrekturen', befund);
    else if (befund && befund.datei) {
      const bf = path.join(wd, 'befund.json');
      fs.writeFileSync(bf, JSON.stringify({ korrekturen: befund.datei.map(fileId => ({ fileId })) }));
      befundArg.push('--befund', bf);
    } else if (befund) befundArg.push('--korrekturen', befund.join(','));
    const ergebnisse = [
      spawnSync(process.execPath, [path.join(wd, 'pruefe_aenderungspfade.js')], { cwd: ziel, encoding: 'utf8' }),
      spawnSync(process.execPath, [path.join(wd, 'pruefe_datenstruktur.js'), ...befundArg], { cwd: ziel, encoding: 'utf8' }),
      spawnSync(process.execPath, [path.join(ziel, 'scripts', 'pruefe_daten_html.js')], { cwd: ziel, encoding: 'utf8' }),
    ];
    fs.rmSync(wd, { recursive: true, force: true });
    const bestanden = ergebnisse.every(r => r.status === 0);
    // Zuständiger Wächter muss selbst anschlagen (nicht nur irgendeiner):
    // NSEC-01 → Strukturwächter, NSEC-02/Pfade → Pfadwächter.
    const zustaendig = /^(NSEC-01|ASEC-01|ASEC-04|BSEC-02|BSEC-03|CSEC-0[12]|DSEC-0[12])/.test(name) ? 1 : /^(NSEC-02|Pfad)/.test(name) ? 0
      : /^Datenwächter/.test(name) ? 2 : -1;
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
const FORMAT_IFTSTA = '202604/Berichte/IFTSTA/pruef-ids/_format.js';
const LOCK = 'werkzeuge/quellen.lock.json';
const DOKSTAND = '_engine/daten/dokumentenstand.js';
const REGISTRY = '_engine/daten/validator-registry.js';
const MIG = '_engine/daten/mig-formate.js';
const GOLDEN = (() => {
  const g = git(ROOT, ['ls-files', '*/golden/messages.json']).trim().split('\n')[0];
  return g;
})();
const VERGLEICH = '_engine/daten/vergleich/202610_CODELISTEN.js';
const lies = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
const schreibe = (d, f, t) => fs.writeFileSync(path.join(d, f), t);

const faelle = [
  ['harmlos: Text in codelisten.js geändert', 'durch', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', '"Leistung (pauschal)"'))],
  ['harmlos: neuer Eintrag in codelisten.js', 'durch', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"9990001000053":"Leistung"', '"9990001000053":"Leistung","9990001000999":"Neu, korrigiert"'))],
  // Bedingungstexte einer Fehlerkorrektur stehen als Daten auf oberster Ebene (24.12.2026); in einem
  // Codeblock lehnte der Strukturwächter jede Korrektur mit geändertem Wortlaut ab
  ['harmlos: Bedingungstext geändert, Bedingung nachgetragen, Paket neu', 'durch', d => {
    const t = lies(d, BEDINGUNGEN), neu = t
      .replace(/var _ahbAktualisierung = \{/, 'var _ahbAktualisierung = {\n  "9901": "Wenn SG2 NAD+MR vorhanden",')
      .replace(/var _ahbNachtrag = \{/, 'var _ahbNachtrag = {\n  "9902": { "text": "Wenn vorhanden", "art": "voraussetzung" }')
      .replace(/var _ahbPakete = \{/, 'var _ahbPakete = {\n  "99": { "voraussetzung": "[1]", "text": "[1] Wenn vorhanden" },');
    if (['9901', '9902', '"99"'].some(x => !neu.includes(x))) throw new Error('Block fehlt in ' + BEDINGUNGEN);
    schreibe(d, BEDINGUNGEN, neu);
  }],
  ['NSEC-01: Code im Block der Bedingungstexte', 'ab', d =>
    schreibe(d, BEDINGUNGEN, lies(d, BEDINGUNGEN).replace('// --- Ende Aktualisierung ---', 'alert(1);\n// --- Ende Aktualisierung ---'))],
  ['harmlos: Text in den Vergleichsdaten geändert', 'durch', d =>
    schreibe(d, VERGLEICH, lies(d, VERGLEICH).replace('"Einleitung"', '"Einleitung, geändert"'))],
  ['NSEC-01: Code in den Vergleichsdaten', 'ab', d =>
    schreibe(d, VERGLEICH, lies(d, VERGLEICH) + '\n;alert(1);\n')],
  ['Datenwächter: HTML in den Vergleichsdaten', 'ab', d =>
    schreibe(d, VERGLEICH, lies(d, VERGLEICH).replace('"Einleitung"', '"<img src=x onerror=alert(1)>"'))],
  ['Pfad: neue Datei unter _engine/daten/vergleich', 'ab', d =>
    schreibe(d, '_engine/daten/vergleich/neu.js', 'var neu = {"a": "b"};\n')],
  ['Pfad: Unterordner von _engine/daten/vergleich', 'ab', d => {
    fs.mkdirSync(path.join(d, '_engine/daten/vergleich/x')); schreibe(d, '_engine/daten/vergleich/x/neu.js', 'var neu = 1;\n');
  }],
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
  // ASEC-01 (Sicherheitsaudit 3): Escapes, die der Browser anders liest als eine eigene
  // Dekodierung — nur JSON-Escapes sind erlaubt
  ['ASEC-01: Oktal-Escape \\74 (wird „<“)', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', String.raw`"\74img src\75x onerror\75alert(1)\76"`))],
  ['ASEC-01: Oktal-Escape \\074', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', String.raw`"\074svg/onload\075alert(1)\076"`))],
  ['ASEC-01: Escape \\8 / \\0', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', String.raw`"a\8b\0"`))],
  ['ASEC-01: Oktal-Escape in einfachen Anführungszeichen', 'ab', d =>
    schreibe(d, FORMAT_IFTSTA, lies(d, FORMAT_IFTSTA).replace("'99'", String.raw`'\74b\76'`))],
  ['harmlos: JSON-Escapes (\\u00e4, \\", \\n)', 'durch', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', String.raw`"Leistung \u00e4 \"pauschal\"\n"`))],
  ['Datenwächter: HTML in Datenwert (Positivprobe)', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', '"<img src=x onerror=alert(1)>"'))],
  // ASEC-04: quellen.lock.json — nur neue Einträge mit plausibler fileId anhängen
  ['harmlos: Lock-Eintrag für neue Fassung angehängt', 'durch', d => {
    const l = JSON.parse(lies(d, LOCK)); const max = Math.max(...l.dateien.map(e => e.fileId));
    l.dateien.push({ ordner: 'eem/edi_energy_de/FV2610', datei: `AHB_TEST_1.0_${max + 1}.pdf`, fileId: max + 1,
                     sha256: 'a'.repeat(64), uebernommen: '2026-12-08' });
    schreibe(d, LOCK, JSON.stringify(l, null, 1) + '\n');
  }],
  ['ASEC-04: Lock-Eintrag mit fileId 999999999', 'ab', d => {
    const l = JSON.parse(lies(d, LOCK));
    l.dateien.push({ ordner: 'eem/edi_energy_de/FV2610', datei: 'x_999999999.pdf', fileId: 999999999, sha256: 'a'.repeat(64) });
    schreibe(d, LOCK, JSON.stringify(l, null, 1) + '\n');
  }],
  ['Lock-Eintrag für ein Archiv (XLSX)', 'ab', d => {
    const l = JSON.parse(lies(d, LOCK)); const max = Math.max(...l.dateien.map(e => e.fileId));
    l.dateien.push({ ordner: 'eem/edi_energy_de/FV2610', datei: `AHB_TEST_1.0_${max + 1}.xlsx`, fileId: max + 1,
                     sha256: 'a'.repeat(64), uebernommen: '2026-12-26' });
    schreibe(d, LOCK, JSON.stringify(l, null, 1) + '\n');
  }],
  ['ASEC-04: bestehender Lock-Eintrag geändert', 'ab', d => {
    const l = JSON.parse(lies(d, LOCK)); l.dateien[0].datei = '../../x.js';
    schreibe(d, LOCK, JSON.stringify(l, null, 1) + '\n');
  }],
  ['ASEC-04: Lock-Eintrag entfernt', 'ab', d => {
    const l = JSON.parse(lies(d, LOCK)); l.dateien.shift();
    schreibe(d, LOCK, JSON.stringify(l, null, 1) + '\n');
  }],
  // BSEC-02 (Audit 4): URL-Schemata, auch mit Tabulator/unsichtbaren Zeichen dazwischen
  ['BSEC-02: javascript: in Datenwert', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', '"javascript:alert(1)//"'))],
  ['BSEC-02: java<TAB>script: (JSON-Escape \\t)', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', String.raw`"java\tscript:alert(1)//"`))],
  ['BSEC-02: java<U+200B>script:', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', '"java\u200bscript:alert(1)//"'))],
  // BSEC-03 (Audit 4): mit befund.json nur gemeldete Fehlerkorrekturen ins Lock
  ['harmlos: Lock-Eintrag für gemeldete Korrektur (befund)', 'durch', d => {
    const l = JSON.parse(lies(d, LOCK)); const max = Math.max(...l.dateien.map(e => e.fileId));
    l.dateien.push({ ordner: 'eem/edi_energy_de/FV2610', datei: `AHB_TEST_1.0_${max + 7}.pdf`, fileId: max + 7,
                     sha256: 'a'.repeat(64), uebernommen: '2026-12-09' });
    schreibe(d, LOCK, JSON.stringify(l, null, 1) + '\n');
    schreibe(d, DOKSTAND, lies(d, DOKSTAND).replace(/hoechsteMakoFileId: \d+/, `hoechsteMakoFileId: ${max + 7}`));
  }, 'lockMax+7'],
  ['BSEC-03: Lock-Eintrag ohne Meldung im befund', 'ab', d => {
    const l = JSON.parse(lies(d, LOCK)); const max = Math.max(...l.dateien.map(e => e.fileId));
    l.dateien.push({ ordner: 'eem/edi_energy_de/FV2610', datei: `AHB_TEST_1.0_${max + 400}.pdf`, fileId: max + 400,
                     sha256: 'a'.repeat(64) });
    schreibe(d, LOCK, JSON.stringify(l, null, 1) + '\n');
  }, 'lockMax+7'],
  ['BSEC-03: Dateiname passt nicht zur fileId', 'ab', d => {
    const l = JSON.parse(lies(d, LOCK)); const max = Math.max(...l.dateien.map(e => e.fileId));
    l.dateien.push({ ordner: 'eem/edi_energy_de/FV2610', datei: 'AHB_TEST_1.0_1.pdf', fileId: max + 7,
                     sha256: 'a'.repeat(64) });
    schreibe(d, LOCK, JSON.stringify(l, null, 1) + '\n');
  }, 'lockMax+7'],
  // CSEC-01 (Audit 5): Liste aus der Job-Ausgabe; ungültige Liste bricht ab
  ['BSEC-03: Lock-Eintrag für gemeldete Korrektur (alter Weg befund.json)', 'durch', d => {
    const l = JSON.parse(lies(d, LOCK)); const max = Math.max(...l.dateien.map(e => e.fileId));
    l.dateien.push({ ordner: 'eem/edi_energy_de/FV2610', datei: `AHB_TEST_1.0_${max + 7}.pdf`, fileId: max + 7,
                     sha256: 'a'.repeat(64), uebernommen: '2026-12-09' });
    schreibe(d, LOCK, JSON.stringify(l, null, 1) + '\n');
  }, 'befund:lockMax+7'],
  ['CSEC-01: ungültige Liste --korrekturen', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', '"Leistung pauschal 2"')),
  '1;2'],
  ['CSEC-01: leere Liste — kein neuer Lock-Eintrag', 'ab', d => {
    const l = JSON.parse(lies(d, LOCK)); const max = Math.max(...l.dateien.map(e => e.fileId));
    l.dateien.push({ ordner: 'eem/edi_energy_de/FV2610', datei: `AHB_TEST_1.0_${max + 7}.pdf`, fileId: max + 7,
                     sha256: 'a'.repeat(64) });
    schreibe(d, LOCK, JSON.stringify(l, null, 1) + '\n');
  }, ''],
  ['BSEC-03: hoechsteMakoFileId ohne Meldung angehoben', 'ab', d =>
    schreibe(d, DOKSTAND, lies(d, DOKSTAND).replace(/hoechsteMakoFileId: (\d+)/, (m, n) => `hoechsteMakoFileId: ${Number(n) + 400}`)),
  'lockMax+7'],
  // DSEC-01/02 (Audit 6): Zahl-Schreibweise und doppelte Schlüssel. Jeder Fall ändert den
  // Wert nur über die Schreibweise — Regex/Number() sähen keinen oder einen anderen Wert.
  ['DSEC-01: hoechsteMakoFileId mit Exponent (12370e3)', 'ab', d =>
    schreibe(d, DOKSTAND, lies(d, DOKSTAND).replace(/hoechsteMakoFileId: (\d+)/, 'hoechsteMakoFileId: $1e3')),
  'lockMax+7'],
  ['DSEC-01: hoechsteMakoFileId mit führender Null (oktal)', 'ab', d =>
    schreibe(d, DOKSTAND, lies(d, DOKSTAND).replace(/hoechsteMakoFileId: (\d+)/, 'hoechsteMakoFileId: 0$1')),
  'lockMax+7'],
  ['DSEC-01: hoechsteMakoFileId doppelt', 'ab', d =>
    schreibe(d, DOKSTAND, lies(d, DOKSTAND).replace(/hoechsteMakoFileId: (\d+)/, 'hoechsteMakoFileId: $1, hoechsteMakoFileId: 99999')),
  'lockMax+7'],
  ['DSEC-01: Lock-fileId als Kommazahl (12371.0)', 'ab', d => {
    const l = JSON.parse(lies(d, LOCK)); const max = Math.max(...l.dateien.map(e => e.fileId));
    l.dateien.push({ ordner: 'eem/edi_energy_de/FV2610', datei: `AHB_TEST_1.0_${max + 7}.pdf`, fileId: max + 7,
                     sha256: 'a'.repeat(64), uebernommen: '2026-12-09' });
    schreibe(d, LOCK, JSON.stringify(l, null, 1).replace(`"fileId": ${max + 7}`, `"fileId": ${max + 7}.0`) + '\n');
  }, 'lockMax+7'],
  ['DSEC-02: Zahl in Oktalschreibweise (maxWdh 10 → 010)', 'ab', d =>
    schreibe(d, MIG, lies(d, MIG).replace('"GEI":10', '"GEI":010'))],
  ['DSEC-02: doppelter Schlüssel in Datendatei', 'ab', d =>
    schreibe(d, MIG, lies(d, MIG).replace('"GEI":10', '"GEI":10,"GEI":99'))],
  ['harmlos: Zahl normal geändert (maxWdh 10 → 11)', 'durch', d =>
    schreibe(d, MIG, lies(d, MIG).replace('"GEI":10', '"GEI":11'))],
  // CSEC-02 (Audit 5): Seitenpfade auf fremde Rechner — protokollrelativ, mit Schema, UNC
  ['CSEC-02: protokollrelativer Seitenpfad in der Registry', 'ab', d =>
    schreibe(d, REGISTRY, lies(d, REGISTRY).replace('"seite":"', '"seite":"//angreifer.example/'))],
  ['CSEC-02: Seitenpfad mit https:// in der Registry', 'ab', d =>
    schreibe(d, REGISTRY, lies(d, REGISTRY).replace('"seite":"', '"seite":"https://angreifer.example/'))],
  ['CSEC-02: UNC-Pfad in der Registry', 'ab', d =>
    schreibe(d, REGISTRY, lies(d, REGISTRY).replace('"seite":"', String.raw`"seite":"\\\\angreifer\\`))],
  ['CSEC-02: //<U+200B>/ in Datenwert', 'ab', d =>
    schreibe(d, CODELISTEN, lies(d, CODELISTEN).replace('"Leistung pauschal"', '"/\u200b/angreifer.example/x.html"'))],
  ['Pfad außerhalb der Positivliste', 'ab', d =>
    schreibe(d, 'validator.html', lies(d, 'validator.html') + '\n<!-- x -->\n')],
];

// Symlinks und Dateimodi lassen sich unter Windows nicht zuverlässig nachstellen.
const nurUnix = new Set(['NSEC-02: Symlink in _engine/daten', 'NSEC-02: Modusänderung (ausführbar)']);
let fehler = 0;
const lockMax = Math.max(...JSON.parse(fs.readFileSync(path.join(basis, LOCK), 'utf8')).dateien.map(e => e.fileId));
for (const [name, erwartet, aendere, befund] of faelle) {
  if (process.platform === 'win32' && nurUnix.has(name)) { console.log(`--    ${name}: unter Windows übersprungen`); continue; }
  const b = befund === 'lockMax+7' ? [lockMax + 7] : befund === 'befund:lockMax+7' ? { datei: [lockMax + 7] } : befund;
  if (!fall(name, erwartet, aendere, b)) fehler++;
}
// Muster des Pfadwächters für sich: Im Patch fallen neue Dateien schon wegen ihres Status auf,
// ein zu weites Muster bliebe dort unbemerkt (Sicherheitsaudit 7, ESEC-06).
const listenpfad = path.join(basis, 'liste.txt');
const PFADE = [['_engine/daten/codelisten.js', 0], ['_engine/daten/vergleich/202610_ORDERS.js', 0],
  ['202610/Bestellvorgang/ORDERS/pruef-ids/_form-meta.js', 0], ['202610/Bestellvorgang/ORDERS/golden/messages.json', 0],
  ['werkzeuge/quellen.lock.json', 0], ['_engine/daten/x/neu.js', 1], ['_engine/daten/vergleich/x/neu.js', 1], ['_engine/ahb-validator.js', 1],
  ['_engine/daten/x.html', 1], ['werkzeuge/pipeline.py', 1], ['.github/workflows/ci.yml', 1], ['x/_engine/daten/codelisten.js', 1]];
for (const [pfad, soll] of PFADE) {
  fs.writeFileSync(listenpfad, pfad + '\n');
  const ist = spawnSync(process.execPath, [WAECHTER[0], '--liste', listenpfad], { cwd: basis, encoding: 'utf8' }).status;
  if (ist !== soll) { fehler++; console.log(`FEHL  Muster: ${pfad} ${ist ? 'abgelehnt' : 'durchgelassen'}`); }
}
fs.rmSync(basis, { recursive: true, force: true });
console.log(`${faelle.length} Fälle und ${PFADE.length} Pfade, ${fehler} Fehler.`);
process.exit(fehler ? 1 : 0);
