// test_antwortregeln.js — Antwortcodes in STS, AJT und FTX nach den Bedingungen des AHB.
//
//  - jede Bedingung an einem Antwortcode, die ein Cluster oder einzelne Codes nennt, wird erkannt
//    (beide Formatstände);
//  - Formulare: jede Prüf-ID mit EBD oder Codeliste bietet eine Auswahl, bei jedem Status nur
//    zulässige Codes; Vorgabe, EBD-Nummer und erzeugtes Segment passen dazu;
//  - Validator: unbekannter Code (auch AJT, G_, S_, FTX), Widerspruch zum Status, ausgenommener Code.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = require('../_engine/antwortcode-auswahl.js');
const EBD = require('../_engine/daten/ebd-antwortcodes.js');
const REG = require('../_engine/daten/validator-registry.js');
const { ladeGenerator } = require('../_engine/tests/harness.js');

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const NR = /^(E|S|G|GS)_\d{3,4}$/;
const CODE_DE = { STS: ['9013', '4405'], AJT: ['4465'], FTX: ['4441'] };

// Antwortstellen je Formatstand: { stand, eintrag, pruefi, inst, de }
const stellen = [];
const texte = {};                  // metaPfad -> Bedingungstexte
for (const r of REG) {
  if (!['202604', '202610'].includes(r.stand)) continue;
  const meta = require(path.join('..', r.metaPfad));
  const datei = path.join(ROOT, path.dirname(r.metaPfad), '_bedingungen.js');
  if (!fs.existsSync(datei)) continue;
  const fenster = { window: {}, module: undefined };
  vm.createContext(fenster);
  vm.runInContext(fs.readFileSync(datei, 'utf8'), fenster);
  texte[r.metaPfad] = fenster.window.EdiBedingungen;
  for (const p of r.pruefis) for (const inst of (meta[p] || {}).instanzen || []) {
    if (!CODE_DE[inst.seg] || !inst.des.some(d => ['1131', '1082'].includes(d.de) && d.codes.some(c => NR.test(c[0])))) continue;
    const d = CODE_DE[inst.seg].map(de => inst.des.find(x => x.de === de && (x.pos || 0) < 3)).find(Boolean);
    if (d && !d.codes.length) stellen.push({ stand: r.stand, eintrag: r, pruefi: p, inst, d });
  }
}
const offen = new Set();
let regeln = 0;
for (const s of stellen) {
  const t = texte[s.eintrag.metaPfad], erkannt = A.regelnAus(s.d.expr, t);
  regeln += erkannt.length;
  for (const nr of (s.d.expr.match(/\d+/g) || []))
    if (/Cluster|Möglicher Wert|nur der Code/.test((t[nr] || {}).text || '') && !erkannt.some(x => x.nr === nr)) offen.add(`${s.pruefi}[${nr}]`);
}
ok(stellen.length > 350 && regeln > 100 && !offen.size, `${stellen.length} Antwortstellen, ${regeln} Regeln, keine unerkannt` + (offen.size ? ': ' + [...offen] : ''));

// ---- Validator ------------------------------------------------------------
const gen = {};
const befunde = (pruefi, segs, stand = '202610') => {
  const e = REG.find(r => r.stand === stand && r.pruefis.includes(pruefi));
  const g = gen[e.metaPfad] = gen[e.metaPfad] || ladeGenerator(path.join(ROOT, '_engine'), path.join(ROOT, path.dirname(path.dirname(e.metaPfad))));
  const n = `UNB+UNOC:3+9900000000001:500+9900000000002:500+261214:0800+REF'UNH+1+${e.unh}'${segs.join('')}UNT+${segs.length + 2}+1'UNZ+1+REF'`;
  return g.validiere(n, pruefi).findings.map(f => f.msg).filter(m => /^Antwortcode/.test(m));
};
const einer = (p, segs, muster, text) => { const b = befunde(p, segs); ok(b.length === 1 && muster.test(b[0]), text + (b.length === 1 ? '' : ` (${b.length} Befunde)`)); };
const keiner = (p, segs, text) => ok(!befunde(p, segs).length, text);
einer('21030', ["STS+Z19+Z30+A01:E_0233'"], /passt hier nicht — laut AHB \[48\] nur Cluster Zustimmung\. Zulässig: A03\./, 'IFTSTA 21030: Ablehnungscode bei Zustimmung');
keiner('21030', ["STS+Z19+Z30+A03:E_0233'"], 'IFTSTA 21030: Zustimmungscode');
einer('21047', ["STS+Z43+Z47+A01:E_0573'"], /Cluster keine Änderung der Daten/, 'IFTSTA 21047: „keine Änderung“ beim Status „Änderung“');
keiner('21047', ["STS+Z43+Z48+A01:E_0573'"], 'IFTSTA 21047: derselbe Code beim Status „keine Änderung“');
einer('21039', ["STS+Z37+Z14+A01:E_0472'"], /nur Cluster erfolgreich/, 'IFTSTA 21039: „gescheitert“ beim Status „erfolgreich“');
einer('21003', ["STS+Z04+A77:E_0026'"], /nicht vorgesehen/, 'IFTSTA 21003: unbekannter Code in DE4405');
einer('33003', ["AJT+X77+E_0406'"], /im EBD E_0406 .* nicht vorgesehen/, 'REMADV 33003: unbekannter Code im AJT');
einer('33004', ["AJT+A01+E_0406'"], /auf Positionsebene/, 'REMADV 33004: Code der Kopfebene auf Positionsebene');
keiner('33003', ["AJT+A01+E_0406'"], 'REMADV 33003: Code der Kopfebene');
keiner('33004', ["AJT+28+S_0103'"], 'REMADV 33004: Codeliste ohne Cluster');
einer('19006', ["AJT+A02+E_0249'"], /nur Cluster Ablehnung/, 'ORDRSP 19006: Zustimmungscode in der Ablehnung');
einer('19016', ["AJT+ZB4+G_0059'"], /nur E17 oder Z07/, 'ORDRSP 19016: nur die im AHB genannten Codes');
einer('55003', ["STS+Z35++A30:E_0624'"], /ohne A30/, 'UTILMD 55003: ausgenommener Code A30');
einer('44003', ["STS+E01++X99:G_0011'"], /in der Codeliste G_0011/, 'UTILMD Gas 44003: unbekannter Code einer G_-Codeliste');
einer('17211', ["FTX+AFH++A77:E_0100'"], /im EBD E_0100/, 'ORDERS 17211: unbekannter Code im FTX');

// ---- Formulare ------------------------------------------------------------
(async () => {
  const browser = await chromium.launch();
  const probleme = [], skript = [];
  let felder = 0, zustaende = 0, ajt = 0;
  for (const stand of ['202604', '202610']) {
    for (const eintrag of new Set(stellen.filter(s => s.stand === stand).map(s => s.eintrag))) {
      const ordner = eintrag.metaPfad.replace(/^\d{6}\//, '').replace(/\/pruef-ids.*/, '');
      const page = await browser.newPage();
      page.on('pageerror', e => skript.push(`${ordner}: ${e.message}`));
      await page.goto(`file://${ROOT}/${ordner}/${/UTILMD/.test(ordner) ? 'vollformular' : 'index'}.html?stand=${stand}`);
      for (const pruefi of new Set(stellen.filter(s => s.eintrag === eintrag).map(s => s.pruefi))) {
        const r = await page.evaluate(p => {
          const sel = document.getElementById('pruefi');
          sel.value = p; sel.dispatchEvent(new Event('change'));
          const NR = /^(E|S|G|GS)_\d{3,4}$/, aus = [];
          const bloecke = () => [...document.querySelectorAll('.segblock')].filter(b => /\b(STS|AJT|FTX)\b/.test(b.querySelector('h3').textContent));
          const label = f => (/DE(\d{4})/.exec((f.querySelector('label') || f).textContent) || [])[1];
          bloecke().forEach((b, i) => {
            const lies = () => {
              const o = { frei: [] };
              bloecke()[i].querySelectorAll('.field,.fix').forEach(f => {
                const el = f.querySelector('select,input'), de = label(f);
                if (de === '9015') o.kategorie = (f.querySelector('code') || {}).textContent;
                if (el && el.tagName === 'SELECT' && el.querySelector('[data-ebd]')) {
                  o.codes = [...el.options].filter(x => x.dataset.ebd).map(x => [x.value, x.dataset.ebd]);
                  const g = el.selectedOptions[0]; o.wahl = g && [g.value, g.dataset.ebd || '']; o.de = de;
                } else if (de === '4405') { o.status = el ? el.value : (f.querySelector('code') || {}).textContent; o.statusEl = el; }
                else if (['1131', '1082'].includes(de)) o.ebd = el ? el.value : (f.querySelector('code') || {}).textContent;
                else if (el && el.tagName === 'INPUT') o.frei.push(de);
              });
              return o;
            };
            const erst = lies();
            const merke = o => aus.push({ i, seg: b.querySelector('h3').textContent.match(/\b(STS|AJT|FTX)\b/)[1], kategorie: o.kategorie, status: o.status, codes: o.codes, wahl: o.wahl, ebd: o.ebd, frei: o.frei });
            merke(erst);
            if (erst.codes && erst.statusEl && erst.statusEl.tagName === 'SELECT')
              [...erst.statusEl.options].map(x => x.value).filter(Boolean).forEach(v => {
                const el = lies().statusEl; el.value = v; el.dispatchEvent(new Event('change', { bubbles: true }));
                merke(lies());
              });
          });
          return aus;
        }, pruefi);
        for (const s of stellen.filter(x => x.eintrag === eintrag && x.pruefi === pruefi)) {
          const kat = s.inst.seg === 'STS' ? s.inst.des.find(d => d.de === '9015').codes[0][0] : undefined;
          const treffer = r.filter(x => x.seg === s.inst.seg && x.kategorie === kat);
          const wo = `${stand} ${pruefi} ${s.inst.seg}${kat ? '+' + kat : ''}`;
          if (!treffer.some(x => x.codes)) { probleme.push(`${wo}: keine Auswahl`); continue; }
          felder++;
          const rs = A.regelnAus(s.d.expr, texte[eintrag.metaPfad]);
          for (const x of treffer.filter(t => t.codes)) {
            zustaende++;
            const erlaubt = ([c, k]) => !A.verstoss(rs, c, EBD[stand].ebds[k].codes[c], { kategorie: kat, status: x.status, ebd: k });
            const schlecht = x.codes.filter(c => !erlaubt(c));
            if (schlecht.length) probleme.push(`${wo} ${x.status || ''}: ${schlecht.length} unzulässige Codes angeboten`);
            if (x.wahl && x.wahl[0] && (!erlaubt(x.wahl) || x.wahl[1] !== x.ebd)) probleme.push(`${wo} ${x.status || ''}: Vorgabe ${x.wahl} bei ${x.ebd}`);
            if (s.inst.seg === 'AJT') { ajt++; if (!x.wahl || !x.wahl[0]) probleme.push(`${wo}: AJT ohne Vorgabe`); }
          }
        }
      }
      await page.close();
    }
  }
  ok(!probleme.length, `${felder} Felder mit Auswahl, ${zustaende} Zustände (davon ${ajt} AJT): nur zulässige Codes, passende Vorgabe`
    + (probleme.length ? `\n   ${probleme.length}: ` + probleme.slice(0, 15).join('\n   ') : ''));

  // erzeugte Segmente und Wahl der EBD-Nummer
  const page = await browser.newPage();
  page.on('pageerror', e => skript.push(e.message));
  const erzeuge = async (ordner, pruefi, vorher) => {
    await page.goto(`file://${ROOT}/${ordner}/index.html?stand=202610`);
    await page.selectOption('#pruefi', pruefi);
    if (vorher) await vorher();
    await page.evaluate(() => document.querySelectorAll('#kopfFelder input, #posListe input').forEach(el => {
      if (!el.value) el.value = /TT\.MM\.JJJJ/.test(el.placeholder) ? (/HH/.test(el.placeholder) ? '15.11.2026 00:00' : '15.11.2026')
        : /MM\.JJJJ/.test(el.placeholder) ? '11.2026' : '1';
    }));
    await page.locator('button', { hasText: 'generieren' }).first().click();
    return page.evaluate(() => [...document.querySelectorAll('textarea')].map(t => t.value).join(''));
  };
  let n = await erzeuge('Rechnungsstellung/REMADV', '33003');
  ok(/AJT\+[A-Z0-9]{2,3}\+E_\d{4}'/.test(n) && !/AJT\+E_/.test(n), 'REMADV 33003: AJT mit Code und EBD-Nummer');
  n = await erzeuge('Rechnungsstellung/REMADV', '33003', async () => {
    const id = await page.evaluate(() => [...document.querySelectorAll('select')].find(s => [...s.options].some(o => o.value === 'E_0407') && !s.querySelector('[data-ebd]')).id);
    await page.selectOption('#' + id, 'E_0407');
  });
  ok(/AJT\+\w+\+E_0407'/.test(n), 'REMADV 33003: EBD-Nummer gewählt — der Code folgt');
  n = await erzeuge('Berichte/IFTSTA', '21030');
  ok(/STS\+Z19\+Z30\+A03:E_0233'/.test(n), 'IFTSTA 21030: Vorgabe aus dem Cluster Zustimmung');
  await browser.close();
  ok(!skript.length, 'keine Skriptfehler' + (skript.length ? ': ' + skript.slice(0, 3).join('; ') : ''));
  console.log(fails ? `ANTWORTREGELN: ${fails} FEHLER` : 'ANTWORTREGELN: ALLE TESTS OK');
  process.exit(fails ? 1 : 0);
})();
