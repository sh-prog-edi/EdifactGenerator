// pruefe_daten_html.js — Wächter für die generierten Datendateien (Sicherheitsaudit
// SEC-01/SEC-02, 07.12.2026).
//
// Die Datendateien entstehen maschinell aus BDEW-Dokumenten, auch automatisch durch die
// Formatwache. Die Seiten geben ihre Texte kodiert aus; zusätzlich soll ein Dokument mit
// HTML- oder Skript-Mustern gar nicht erst unbemerkt ins Repository gelangen. Der Lauf
// ist Teil der Regression — die Formatwache bricht damit ab, statt einen PR anzulegen
// oder ihn automatisch zusammenzuführen.
//
// Gesucht wird in den DEKODIERTEN Werten aller Daten-Bereiche (Sicherheitsaudit 2,
// NSEC-01/NSEC-06): \x3c, \u003c usw. werden vor der Suche aufgelöst; geprüft werden
// alle Dateien unter _engine/daten/ und alle pruef-ids/*.js (nicht nur fünf Dateiarten).
// Muster: „<" gefolgt von Buchstabe, „/", „!" oder „?", „javascript:", „data:text/html",
// Ereignis-Attribute wie „onerror=" sowie Schlüssel __proto__. Die Zerlegung stammt aus
// pruefe_datenstruktur.js (gleicher Ordner — der Workflow kopiert beide Dateien).
// Aufruf: node scripts/pruefe_daten_html.js [--wurzel <Repository-Ordner>]
const fs = require('fs');
const path = require('path');
const { analysiere, gefaehrlich } = require('./pruefe_datenstruktur.js');

const iw = process.argv.indexOf('--wurzel');
const ROOT = iw > 0 ? path.resolve(process.argv[iw + 1]) : path.join(__dirname, '..');

function dateien() {
  const liste = ['_engine/daten', '_engine/daten/vergleich'].map(d => path.join(ROOT, d)).filter(d => fs.existsSync(d))
    .flatMap(d => fs.readdirSync(d).filter(f => f.endsWith('.js')).map(f => path.join(d, f)));
  const laufe = dir => fs.readdirSync(dir, { withFileTypes: true }).forEach(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) laufe(p);
    else if (/[\\/]pruef-ids[\\/][^\\/]+\.js$/.test(p)) liste.push(p);
  });
  fs.readdirSync(ROOT).filter(d => /^20\d{4}$/.test(d)).forEach(d => laufe(path.join(ROOT, d)));
  return liste;
}

let funde = 0, geprueft = 0;
const melde = (f, text) => {
  funde++;
  if (funde <= 20) console.log(`FUND  ${path.relative(ROOT, f)}: ${text}`);
};
for (const f of dateien()) {
  geprueft++;
  let r;
  try { r = analysiere(fs.readFileSync(f, 'utf8')); }
  catch (e) { melde(f, `nicht zerlegbar (${e.message})`); continue; }
  if (r.proto) melde(f, 'Schlüssel __proto__');
  for (const wert of r.texte) if (gefaehrlich(wert)) melde(f, JSON.stringify(wert).slice(0, 160));
}
console.log(`${geprueft} Datendateien geprüft, ${funde} Befund(e) (HTML-/Skriptmuster, __proto__).`);
process.exit(funde ? 1 : 0);
