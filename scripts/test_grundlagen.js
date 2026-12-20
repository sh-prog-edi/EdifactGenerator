// test_grundlagen.js — gemeinsame Grundfunktionen (_engine/grundlagen.js) und Wächter,
// dass Zerlegen und HTML-Escaping nicht wieder an mehreren Stellen eigen entstehen.
'use strict';
const fs = require('fs');
const path = require('path');
const G = require('../_engine/grundlagen.js');

const wurzel = path.join(__dirname, '..');
let fehler = 0, gesamt = 0;
function ok(bed, text) {
  gesamt++;
  if (!bed) { fehler++; console.log('FEHLER ' + text); }
}
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Standard-Servicezeichen
let z = G.zerlege("UNB+UNOC:3+9900000000001:500'UNH+1+UTILMD:D:11A:UN:S2.2'");
ok(z.sz.una === null && z.sz.ende === "'", 'ohne UNA: Standardzeichen');
ok(z.segmente.length === 2 && z.segmente[1].tag === 'UNH', 'zwei Segmente');
ok(gleich(z.segmente[0].elemente[1], ['9900000000001', '500']), 'Komponenten');

// UNA mit eigenen Zeichen (AF Kap. 2.18): Komponente |, Element *, Dezimal ,, Freigabe #, Ende !
z = G.zerlege('UNA|*,# !UNB*UNOC|3!FTX*AAI***Preis 1#!5!');
ok(z.sz.komponente === '|' && z.sz.element === '*' && z.sz.dezimal === ',' && z.sz.frei === '#' && z.sz.ende === '!',
   'UNA: alle Servicezeichen');
ok(z.segmente[1].elemente[3][0] === 'Preis 1!5', 'UNA: freigestelltes Segmentende im Wert');

// „??'" ist ein freigestelltes „?" und danach ein echtes Segmentende (Audit 4, BSEC-05)
z = G.zerlege("FTX+AAI+++A??'UNT+2+1'");
ok(z.segmente.length === 2 && z.segmente[0].elemente[3][0] === 'A?', '„??\'" trennt');
ok(z.segmente[0].roh === 'FTX+AAI+++A??', 'roh behält die Freigabe');

// Zeilenumbrüche: nicht freigestellt = Lesehilfe, freigestellt = Wert (Audit 5, CSEC-03)
z = G.zerlege("UNB+UNOC:3'\nUNH+1+X'\r\n");
ok(z.segmente.length === 2 && z.rest === '', 'Umbrüche zwischen Segmenten');
z = G.zerlege("FTX+AAI+++A?\nB'");
ok(z.segmente[0].elemente[3][0] === 'A\nB', 'freigestellter Umbruch bleibt im Wert');

// unvollständiges Segment am Ende
z = G.zerlege("UNH+1+X'UNT+2");
ok(z.rest === 'UNT+2' && z.segmente.length === 1, 'Rest ohne Segmentende');

// Generator-Abschlussprüfung
ok(G.genauEinEnde("FTX+AAI+++A?'B'"), 'ein Ende, freigestellter Apostroph im Wert');
ok(!G.genauEinEnde("FTX+AAI+++A'B'"), 'eingeschleustes Segmentende');
ok(!G.genauEinEnde("FTX+AAI+++A"), 'kein Ende');

// HTML-Escaping
ok(G.esc('<a href="x">&\'</a>') === '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;', 'esc');
ok(G.esc(null) === '' && G.esc(0) === '0', 'esc: null und Zahl');

// Wächter: keine eigenen Implementierungen außerhalb von grundlagen.js
const dateien = [];
(function sammle(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', '.git', 'daten', 'docs'].includes(e.name) || /^20\d{4}$/.test(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) sammle(p);
    else if (/\.(js|html)$/.test(e.name) && !p.includes(`${path.sep}scripts${path.sep}`)) dateien.push(p);
  }
})(wurzel);
const eigenesEscaping = /\.replace\(\s*\/&\/g\s*,\s*["']&amp;["']\s*\)|\[&<>"\]\/g/;
for (const p of dateien) {
  if (p.endsWith(`${path.sep}grundlagen.js`)) continue;
  const s = fs.readFileSync(p, 'utf8');
  const rel = path.relative(wurzel, p);
  ok(!eigenesEscaping.test(s), `${rel}: eigenes HTML-Escaping — EdiGrund.esc benutzen`);
}
// Zerlegen: die bekannten Module benutzen EdiGrund (Freigabe-Schleife nur in grundlagen.js)
for (const rel of ['_engine/ahb-validator.js', '_engine/umbau.js', '_engine/nachricht-speichern.js',
                   '_engine/folgenachrichten.js', '_engine/ahb-form-engine.js']) {
  const s = fs.readFileSync(path.join(wurzel, rel), 'utf8');
  ok(/EdiGrund|grundlagen\.js/.test(s), `${rel}: benutzt die gemeinsame Zerlegung`);
}

console.log(fehler ? `GRUNDLAGEN: ${fehler}/${gesamt} FEHLER` : `GRUNDLAGEN: ${gesamt}/${gesamt} OK`);
process.exit(fehler ? 1 : 0);
