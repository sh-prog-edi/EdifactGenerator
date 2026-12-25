// test_ebd_codelisten.js — Codelisten-Kapitel (S_/G_/GS_) in ebd-antwortcodes.js.
// Sie stammen aus dem EBD-Dokument (werkzeuge/baue_ebd_daten.py). Geprüft wird am
// Formatstand 202610 (EBD 4.3, Fehlerkorrektur 19.11.2026):
//   - numerische Antwortcodes (5, 9, 14, 28, 53) sind enthalten,
//   - über einen Seitenumbruch geteilte Tabellen sind vollständig (G_0005),
//   - Verweis-Kapitel („Es ist die Codeliste G_0079 zu nutzen.") lösen auf,
//   - keine Seitenkopf-Reste im Text, Cluster aus dem Codenamen,
//   - jede S_/G_-Nummer, die ein AHB im STS/AJT nennt, ist vorhanden.
// Aufruf: node scripts/test_ebd_codelisten.js
const fs = require('fs');
const path = require('path');
const E = require('../_engine/daten/ebd-antwortcodes.js');

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const ebds = E['202610'].ebds;
const codes = k => Object.keys((ebds[k] || {}).codes || {});
const aufgeloest = k => { let e = ebds[k]; if (e && e.alias) e = ebds[e.alias]; return e; };

ok(['202604', '202610'].every(s => /^EBD_\d.*\.pdf\b/.test(E[s].quelle)), 'Quelle beider Formatstände ist das PDF');
ok(['14', '28', '5', '53', '9'].every(c => codes('G_0080').includes(c)), 'G_0080 enthält 5, 9, 14, 28, 53');
ok(['28', '5', '9'].every(c => codes('S_0103').includes(c)), 'S_0103 enthält 5, 9, 28');
ok(['E14', 'Z12', 'Z29', 'Z34', 'A03', 'A04'].every(c => codes('G_0005').includes(c)),
   'G_0005 über Seitenumbruch vollständig (E14 … A04)');
ok(/zuerst durchzuführen/.test(ebds.G_0005.hinweis || ''), 'G_0005: Hinweis unter der Tabelle übernommen');
ok(codes('S_0109').join(',') === 'Z58,Z59,Z60,Z61,Z62,A99', 'S_0109 genau wie im Dokument (Z58 … A99)');
ok(ebds.G_0088 && ebds.G_0088.alias === 'G_0079' && codes('G_0079').includes('28'),
   'G_0088 verweist auf G_0079 (Code 28)');
ok(/^X \[7\]$/.test(ebds.G_0057.codes.E17.nutzung || '') && /^\[7\]/.test(ebds.G_0057.codes.E17.bedingung || ''),
   'G_0057 E17: Nutzung „X [7]" und Bedingung [7]');
// Kapitel, die die neue Fassung nicht mehr führt, stammen aus der vorigen Auswertung
// (Quelle: „nicht mehr im Dokument: …") — sie bleiben außen vor.
const alt = new Set(((/nicht mehr im Dokument: ([^)]*)/.exec(E['202610'].quelle) || [])[1] || '').split(/,\s*/));
const texte = Object.entries(ebds).filter(([k]) => /^(S|G|GS)_/.test(k) && !alt.has(k))
  .flatMap(([, e]) => Object.values(e.codes).map(c => c.text));
ok(!texte.some(t => /Codelisten für die Antwortnachrichten/.test(t)), 'keine Seitenkopf-Reste in den Codetexten');
const clusterFalsch = Object.entries(ebds).filter(([k]) => /^(S|G|GS)_/.test(k))
  .flatMap(([k, e]) => Object.entries(e.codes).filter(([, c]) =>
    (/^Zustimmung/.test(c.text) && c.cluster !== 'Zustimmung') || (/^Ablehnung/.test(c.text) && c.cluster !== 'Ablehnung'))
    .map(([c]) => k + ' ' + c));
ok(!clusterFalsch.length, 'Cluster folgt dem Codenamen' + (clusterFalsch.length ? ': ' + clusterFalsch.slice(0, 5).join(', ') : ''));

// Jede S_/G_/GS_-Nummer aus STS/AJT DE1131 der 202610-Formulare ist vorhanden.
const ROOT = path.join(__dirname, '..');
const fehlt = new Set();
(function lauf(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) { lauf(p); continue; }
    if (f !== '_form-meta.js') continue;
    const meta = require(p);
    for (const e of Object.values(meta))
      for (const inst of e.instanzen || [])
        if (inst.seg === 'STS' || inst.seg === 'AJT')
          for (const de of inst.des || [])
            if (de.de === '1131')
              for (const c of de.codes || [])
                if (/^(S|G)_\d{4}$|^GS_\d{3}$/.test(c[0]) && !aufgeloest(c[0])) fehlt.add(c[0]);
  }
})(path.join(ROOT, '202610'));
ok(!fehlt.size, 'alle vom AHB genannten Codelisten vorhanden' + (fehlt.size ? ': fehlt ' + [...fehlt].join(', ') : ''));

// Schritt mit Stern: mehrere Prüfungen, ein Schritt, jedes „nein" führt zu demselben Code
const pfade = require('../_engine/daten/ebd-pfade.js');
for (const stand of ['202604', '202610']) {
  const p = pfade[stand].E_0004;
  ok(p && Object.keys(p.schritte).join() === '1,2,3,4,5,6*' && /Bilanzierungsgebiet\?.*Zeitreihentyp/.test(p.schritte['6*'])
     && JSON.stringify(p.verzweigungen['5']) === '[[false,"","A05"],[true,"6*",""]]'
     && JSON.stringify(p.verzweigungen['6*']) === '[[false,"","A06"]]', `${stand} E_0004: Schritt 6* wie im Dokument`);
}

// Prüfschritte der Netznutzungsrechnung (E_0406/E_0407, REMADV AJT DE1082)
const P = pfade['202610'];
for (const [k, n] of [['E_0406', 211], ['E_0407', 212]]) {
  const p = P[k];
  ok(p && Object.keys(p.schritte).length === n, `${k}: ${n} Prüfschritte`);
  if (!p) continue;
  const fehltZiel = Object.values(p.verzweigungen).flat().filter(([, w]) => w && w !== 'Ende' && !p.schritte[w]);
  ok(!fehltZiel.length, `${k}: jeder Folgeschritt existiert`);
  ok(JSON.stringify(p.bedingungen.A46 || []).includes('["405",false]'),
     `${k}: A46 nur über Prüfschritt 405 = nein`);
  ok(Object.keys(ebds[k].codes).every(c => p.bedingungen[c] && p.bedingungen[c].length),
     `${k}: jeder Antwortcode erreichbar und mit notwendigen Antworten`);
}

console.log(`\n${fails === 0 ? 'ALLE TESTS OK' : fails + ' FEHLER'}`);
process.exit(fails ? 1 : 0);
