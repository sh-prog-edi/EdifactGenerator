// pruefe_daten_html.js — Wächter für die generierten Datendateien (Sicherheitsaudit
// SEC-01/SEC-02, 07.12.2026).
//
// Die Datendateien entstehen maschinell aus BDEW-Dokumenten, auch automatisch durch die
// Formatwache. Die Seiten geben ihre Texte kodiert aus; zusätzlich soll ein Dokument mit
// HTML- oder Skript-Mustern gar nicht erst unbemerkt ins Repository gelangen. Der Lauf
// ist Teil der Regression — die Formatwache bricht damit ab, statt einen PR anzulegen
// oder ihn automatisch zusammenzuführen.
//
// Gesucht wird in jedem String-Literal: „<" gefolgt von Buchstabe, „/", „!" oder „?",
// „javascript:", „data:text/html" und Ereignis-Attribute wie „onerror=".
// Aufruf: node scripts/pruefe_daten_html.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MUSTER = /<[a-z!\/?]|javascript\s*:|data\s*:\s*text\/html|\bon[a-z]{3,}\s*=/i;
const STR = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g;

function dateien() {
  const liste = fs.readdirSync(path.join(ROOT, '_engine/daten'))
    .filter(f => f.endsWith('.js')).map(f => path.join(ROOT, '_engine/daten', f));
  const laufe = dir => fs.readdirSync(dir, { withFileTypes: true }).forEach(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) laufe(p);
    // maschinell erzeugte Dateien je Prüf-ID-Ordner (handgeschriebene Module wie
    // _produktpaket.js oder _nutzdaten-katalog.js enthalten bewusst HTML-Vorlagen)
    else if (/[\\/]pruef-ids[\\/]_(form-meta|bedingungen|mig-codelisten|prozess-meta|regeln)\.js$/.test(p)) liste.push(p);
  });
  fs.readdirSync(ROOT).filter(d => /^20\d{4}$/.test(d)).forEach(d => laufe(path.join(ROOT, d)));
  return liste;
}

let funde = 0, geprueft = 0;
for (const f of dateien()) {
  const text = fs.readFileSync(f, 'utf8');
  geprueft++;
  let m;
  STR.lastIndex = 0;
  while ((m = STR.exec(text))) {
    let wert;
    try { wert = JSON.parse(m[0][0] === '"' ? m[0] : '"' + m[0].slice(1, -1).replace(/"/g, '\\"') + '"'); }
    catch (e) { wert = m[0]; }
    if (MUSTER.test(wert)) {
      funde++;
      if (funde <= 20) console.log(`FUND  ${path.relative(ROOT, f)}: ${JSON.stringify(wert).slice(0, 160)}`);
    }
  }
}
console.log(`${geprueft} Datendateien geprüft, ${funde} Texte mit HTML-/Skriptmustern.`);
process.exit(funde ? 1 : 0);
