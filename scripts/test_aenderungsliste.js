// test_aenderungsliste.js — Änderungsliste für Formatwache-Vorschläge (Sicherheitsaudit 5,
// CSEC-04): Jede geänderte, neue oder entfernte Angabe in einer Datendatei muss mit Pfad
// und Wert in der Liste stehen, auch in einzeiligen Dateien; die Ausgabe ist ein
// Codeblock, den kein Wert verlassen kann.
// Aufruf: node scripts/test_aenderungsliste.js
'use strict';
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let fehler = 0, n = 0;
const ok = (b, text) => { n++; if (!b) { fehler++; console.log('  FEHL ' + text); } };

if (spawnSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: ROOT }).status !== 0) {
  console.log('Kein Git-Checkout — Test übersprungen.');
  process.exit(0);
}

const REGISTRY = '_engine/daten/validator-registry.js';
const LOCK = 'werkzeuge/quellen.lock.json';
const GOLDEN = '202610/Stammdaten/UTILMD/Strom/golden/messages.json';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aend-'));
const git = (args, opt = {}) => execFileSync('git', ['-c', 'core.quotepath=off', '-c', 'user.name=t', '-c', 'user.email=t@t',
  '-c', 'commit.gpgsign=false', ...args], { cwd: tmp, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
try {
  // Nur die drei Dateien in ein frisches Repository (schnell, unabhängig vom Arbeitsstand)
  for (const f of [REGISTRY, LOCK, GOLDEN]) {
    fs.mkdirSync(path.join(tmp, path.dirname(f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(tmp, f));
  }
  git(['init', '-q']); git(['add', '-A']); git(['commit', '-q', '-m', 'basis']);

  // 1. einzeilige Registry: ein Wert geändert, unauffällig mitten in der Zeile
  let reg = fs.readFileSync(path.join(tmp, REGISTRY), 'utf8');
  const alt = /"seite":"(Rechnungsstellung\/INVOIC\/index\.html\?stand=202604)"/.exec(reg)[1];
  reg = reg.replace(`"seite":"${alt}"`, '"seite":"//angreifer.example/x.html"');
  fs.writeFileSync(path.join(tmp, REGISTRY), reg);
  // 2. Lock: Eintrag angehängt
  const lock = JSON.parse(fs.readFileSync(path.join(tmp, LOCK), 'utf8'));
  lock.dateien.push({ ordner: 'eem/edi_energy_de/FV2610', datei: 'AHB_TEST_1.0_99999.docx', fileId: 99999,
                      sha256: 'b'.repeat(64) });
  fs.writeFileSync(path.join(tmp, LOCK), JSON.stringify(lock, null, 1) + '\n');
  // 3. Golden: eine lange Nachricht an einer Stelle geändert; Backticks und @ im Wert
  const golden = JSON.parse(fs.readFileSync(path.join(tmp, GOLDEN), 'utf8'));
  const k = Object.keys(golden)[0];
  golden[k] = golden[k].replace(/BGM\+([^']*)'/, "BGM+$1````@jemand'");
  fs.writeFileSync(path.join(tmp, GOLDEN), JSON.stringify(golden, null, 1) + '\n');
  git(['add', '-A']);

  const aus = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'aenderungsliste.js')],
    { cwd: tmp, encoding: 'utf8' });
  ok(/^Geänderte Werte: 2 geändert, 4 neu, 0 entfernt \(3 Datei/.test(aus), `Kopfzeile mit Summen (${aus.split('\n')[0]})`);
  ok(aus.includes(`alt: "${alt}"`) && aus.includes('neu: "//angreifer.example/x.html"') && /validatorRegistry\[\d+\]\.seite/.test(aus),
    'Registry: Pfad und beide Werte der geänderten Seite');
  ok(/\+ dateien\[\d+\]\.fileId = 99999/.test(aus) && aus.includes('AHB_TEST_1.0_99999.docx'),
    'Lock: angehängter Eintrag mit fileId und Dateiname');
  ok(/\[Zeichen \d+\]/.test(aus) && aus.includes('@​jemand') && !/@jemand/.test(aus),
    'Golden: geänderte Stelle mit Position, @ entschärft');
  const zeilen = aus.split('\n');
  const zaun = zeilen.find(z => /^`{4,}text$/.test(z));
  ok(zaun && zaun.length - 4 > 4 && zeilen[zeilen.length - 2] === zaun.slice(0, -4) &&
    zeilen.filter(z => z.startsWith(zaun.slice(0, -4))).length === 2,
    'Codeblock: Zaun länger als jede Backtick-Folge im Inhalt, genau ein Block');

  // 4. Gekürzt: Obergrenze wird eingehalten
  const kurz = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'aenderungsliste.js'), '--max-zeichen', '200'],
    { cwd: tmp, encoding: 'utf8' });
  ok(kurz.length < 600 && /gekürzt/.test(kurz), 'Obergrenze --max-zeichen');

  // 6. Audit 6: Zahl-Schreibweise (DSEC-02), doppelte Schlüssel, Kürzung (DSEC-04)
  const lauf = () => execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'aenderungsliste.js'), '--max-zeichen', '25000'],
    { cwd: tmp, encoding: 'utf8' });
  const zurueck = () => { git(['reset', '-q', '--hard', 'HEAD']); };
  zurueck();
  const MIG = '_engine/daten/mig-formate.js';
  fs.mkdirSync(path.join(tmp, '_engine/daten'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, MIG), path.join(tmp, MIG));
  git(['add', '-A']); git(['commit', '-q', '-m', 'mig']);
  const mig = fs.readFileSync(path.join(tmp, MIG), 'utf8');
  const setze = (datei, text) => { fs.writeFileSync(path.join(tmp, datei), text); git(['add', '-A']); };

  setze(MIG, mig.replace('"GEI":10', '"GEI":010'));
  let a6 = lauf();
  ok(/maxWdh\.GEI\n\s+alt: 10\n\s+neu: "⚠ Zahl-Schreibweise 010"/.test(a6), 'DSEC-02: „010“ erscheint als Änderung mit Warnzeichen');
  zurueck();
  setze(MIG, mig.replace('"GEI":10', '"GEI":10,"GEI":99'));
  a6 = lauf();
  ok(/\["GEI ⚠doppelt#2"\] = 99/.test(a6), 'DSEC-01: doppelter Schlüssel erscheint als eigener Eintrag');
  zurueck();
  setze(MIG, mig.replace('"GEI":10', '"GEI" : 10'));
  a6 = lauf();
  ok(/Datei geändert, aber kein Wert verschieden/.test(a6) && /⚠ 1 Datei\(en\) geändert ohne erkennbare Wertänderung/.test(a6),
    'Datei ohne Wertänderung wird gemeldet');
  zurueck();
  // DSEC-04, Variante A: viele Änderungen in einer Datei verdrängen eine andere Datei nicht
  let n6 = 0;
  setze(MIG, mig.replace(/("maxWdh":\{[^}]*\})/g, b => b.replace(/:(\d+)/g, (m, z) => (n6 < 450 ? (n6++, ':' + (Number(z) + 1)) : m))));
  const reg0 = fs.readFileSync(path.join(tmp, REGISTRY), 'utf8');
  const s6 = /"seite":"(Stammdaten\/UTILMD\/Strom\/[^"]+)"/.exec(reg0);
  setze(REGISTRY, reg0.replace(s6[0], '"seite":"Rechnungsstellung/INVOIC/index.html?stand=202604"'));
  a6 = lauf();
  ok(n6 === 450 && a6.includes('neu: "Rechnungsstellung/INVOIC/index.html?stand=202604"') && /⚠ Liste gekürzt/.test(a6),
    `DSEC-04: Änderung in zweiter Datei trotz ${n6} Änderungen in der ersten sichtbar, Kürzung angezeigt`);
  zurueck();
  // DSEC-04, Variante B: 450 neue Werte vor einer Änderung in derselben Datei
  const extra = Array.from({ length: 450 }, (_, i) => `"${29000 + i}"`).join(',');
  let reg6 = reg0.replace('"21047"]', '"21047",' + extra + ']');
  const s7 = /"seite":"(Stammdaten\/UTILMD\/Strom\/[^"]+)"/.exec(reg6);
  setze(REGISTRY, reg6.replace(s7[0], '"seite":"Rechnungsstellung/INVOIC/index.html?stand=202604"'));
  a6 = lauf();
  ok(reg6 !== reg0 && a6.includes('neu: "Rechnungsstellung/INVOIC/index.html?stand=202604"'),
    'DSEC-04: Änderung vor 450 neuen Werten derselben Datei gelistet');
  zurueck();

  // 5. Deckungsgleich mit dem Strukturwächter: alle Texte aller Datendateien erfasst
  const { datenAusJs } = require('./aenderungsliste.js');
  const { analysiere } = require('./pruefe_datenstruktur.js');
  const zaehle = w => Array.isArray(w) ? w.reduce((s, x) => s + zaehle(x), 0)
    : (w && typeof w === 'object') ? Object.keys(w).reduce((s, x) => s + 1 + zaehle(w[x]), 0) : (typeof w === 'string' ? 1 : 0);
  const dateien = execFileSync('git', ['-c', 'core.quotepath=off', 'ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n')
    .filter(f => /^(_engine\/daten\/[^/]+\.js|20\d{4}\/.*pruef-ids\/[^/]+\.js)$/.test(f));
  const abw = dateien.filter(f => {
    const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
    return analysiere(t).texte.length !== Object.values(datenAusJs(t)).reduce((s, w) => s + zaehle(w), 0);
  });
  ok(dateien.length > 100 && abw.length === 0, `alle ${dateien.length} Datendateien wie im Strukturwächter zerlegt (${abw.slice(0, 3).join(', ')})`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`ÄNDERUNGSLISTE: ${n - fehler}/${n}`);
process.exit(fehler ? 1 : 0);
