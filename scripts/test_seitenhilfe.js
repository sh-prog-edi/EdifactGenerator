#!/usr/bin/env node
// test_seitenhilfe.js — gemeinsame Bausteine der Werkzeugseiten (Audit N-03):
// _engine/seitenhilfe.js (EdiSeite) und EdiGrund.codevergabe, dazu ein Wächter gegen
// erneute Kopien dieser Funktionen in den Seiten.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const wurzel = path.join(__dirname, '..');
let gesamt = 0, fehler = 0;
function ok(b, text) { gesamt++; if (!b) { fehler++; console.log(' FAIL ' + text); } else console.log('  OK  ' + text); }

// Sandbox mit minimalem document: geladene Skripte führen wir selbst aus
const dateien = {};
const sandbox = { console, Promise };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
sandbox.document = {
  createElement: () => ({}),
  body: { appendChild(s) {
    setTimeout(() => { if (s.src in dateien) { vm.runInContext(dateien[s.src], sandbox); s.onload(); } else s.onerror(); }, 0);
  } },
};
vm.createContext(sandbox);
for (const f of ['grundlagen.js', 'seitenhilfe.js'])
  vm.runInContext(fs.readFileSync(path.join(wurzel, '_engine', f), 'utf8'), sandbox, { filename: f });
const S = sandbox.EdiSeite, G = sandbox.EdiGrund;

(async () => {
  const wirft = (p, v) => { try { S.pruefeRegistryPfad(p, v); return false; } catch (e) { return true; } };
  ok(!wirft('202610/Rechnungsstellung/REMADV/pruef-ids/_form-meta.js', 'formMeta'), 'Registry-Pfad aus der Positivliste');
  ok(['../x/pruef-ids/_a.js', 'https://x/_a.js', '202610/x/../y/pruef-ids/_a.js'].every(p => wirft(p, 'formMeta'))
     && wirft('202610/Rechnungsstellung/REMADV/pruef-ids/_form-meta.js', 'alert(1)'), 'fremde Pfade und Variablen abgewiesen');

  const meta = '202610/Rechnungsstellung/REMADV/pruef-ids/_form-meta.js';
  dateien[meta] = 'var formMeta = {"33001": {"beschreibung": "x"}};';
  const m1 = await S.ladeMeta({ metaPfad: meta, metaVar: 'formMeta' });
  sandbox.formMeta = { anders: 1 };
  const m2 = await S.ladeMeta({ metaPfad: meta, metaVar: 'formMeta' });
  ok(m1.alle['33001'] && m2.alle === m1.alle, 'Formular-Meta geladen und als Momentaufnahme zwischengespeichert');
  // Ein zweiter Wert, der kein Pfadpräfix ist (früher übergab der Validator die Prüf-ID),
  // muss abgewiesen werden statt still eine leere Prüfgrundlage zu liefern.
  const abgewiesen = await S.ladeMeta({ metaPfad: meta, metaVar: 'formMeta' }, '55001').then(() => false, () => true);
  const praefixOk = await S.ladeMeta({ metaPfad: meta, metaVar: 'formMeta' }, '../../').then(() => true, () => false);
  ok(abgewiesen && praefixOk, 'ladeMeta: nur ein echtes Pfadpräfix als zweiter Wert');

  const bed = '202610/Rechnungsstellung/REMADV/pruef-ids/_bedingungen.js';
  dateien[bed] = 'window.EdiBedingungen["1"] = {text: "Wenn x"};';
  sandbox.EdiBedingungen = { alt: 1 };
  const b = await S.ladeBedingungen(meta);
  ok(b['1'] && !b.alt && sandbox.EdiBedingungen.alt === 1, 'Bedingungen als Momentaufnahme, globale Liste unverändert');
  const leer = await S.ladeBedingungen('202610/Rechnungsstellung/INVOIC/pruef-ids/_form-meta.js');
  ok(leer && Object.keys(leer).length === 0, 'fehlende Bedingungsdatei: leere Liste');

  const box = {};
  S.ahbTabelle(box, { segments: [{ name: '<b>', status: 'Muss"x', rule: "a'b" }] });
  ok(!/<b>/.test(box.innerHTML) && /&lt;b&gt;/.test(box.innerHTML) && /status-Mussx/.test(box.innerHTML),
     'AHB-Tabelle kodiert alle Texte');
  S.ahbTabelle(box, null);
  ok(/Keine AHB-Daten/.test(box.innerHTML), 'AHB-Tabelle ohne Regeln: Hinweis');

  const gas = [{ prefix: '98', unb: '502', nad: '332', name: 'DVGW' }, { prefix: '4', unb: '14', nad: '9', name: 'GS1' }];
  ok(G.codevergabe('9812345678901', gas).unb === '502' && G.codevergabe('4012345678901', gas).unb === '14',
     'Codevergabe: DVGW 502, GS1 14');
  ok(G.codevergabe('9912345678901', gas).unb === '500' && G.codevergabe('x', gas, gas[0]).name === 'DVGW',
     'Codevergabe ohne Treffer: BDEW bzw. angegebener Ersatz');

  // Wächter: keine eigenen Kopien in Seiten und Vorlagen
  const muster = [/function\s+(ladeSkript|pruefeRegistryPfad|ladeBedingungen|ladeMeta)\s*\(/,
                  /REGISTRY_PFAD\s*=/, /for\s*\(const c of [^)]*codevergabe/];
  const funde = [];
  (function suche(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', 'docs'].includes(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) suche(p);
      else if (/\.(html|vorlage)$/.test(e.name) || (/\.js$/.test(e.name) && p.includes(`${path.sep}_engine${path.sep}`)
               && !p.endsWith('seitenhilfe.js') && !p.endsWith('grundlagen.js'))) {
        const t = fs.readFileSync(p, 'utf8');
        if (muster.some(m => m.test(t))) funde.push(path.relative(wurzel, p));
      }
    }
  })(wurzel);
  ok(!funde.length, 'keine eigenen Lade-/Codevergabe-Funktionen in Seiten und Engine' + (funde.length ? ': ' + funde.join(', ') : ''));

  console.log(fehler ? `SEITENHILFE: ${fehler}/${gesamt} FEHLER` : `SEITENHILFE: ${gesamt}/${gesamt} OK`);
  process.exit(fehler ? 1 : 0);
})();
