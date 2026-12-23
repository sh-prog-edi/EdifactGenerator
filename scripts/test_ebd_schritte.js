// test_ebd_schritte.js — mehrere EBD an einer Stelle: Nachrichteninhalt und Prozessschritt.
//
//  - Bedingungen am Verweis (STS DE1131, AJT DE1082): Sparte des Empfängers, BGM, IMD und
//    Transaktionsgrundergänzung ausgewertet, Marktrollen offen gelassen; Paketverweise aufgelöst;
//  - Validator (EG-S07): nur, was der Nachrichteninhalt sicher ausschließt;
//  - Formular: jeder Prozessschritt jeder Prüf-ID stellt sein EBD ein oder nennt den Grund.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = require('../_engine/antwortcode-auswahl.js');
const S = require('../_engine/daten/ebd-schritte.js');
const EBD = require('../_engine/daten/ebd-antwortcodes.js')['202610'].ebds;
const REG = require('../_engine/daten/validator-registry.js');
const { ladeGenerator } = require('../_engine/tests/harness.js');

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const NR = /^(E|S|G|GS)_\d{3,4}$/;

// ---- Auswertung der Verweise ---------------------------------------------
const T = { 1: { text: 'Wenn MP-ID in NAD+MR (Nachrichtenempfänger) aus Sparte Strom' }, 2: { text: 'Wenn MP-ID in SG3 NAD+MR mit Rolle LF vorhanden' },
  3: { text: 'Wenn IMD++Z01 vorhanden' }, 4: { text: 'Wenn BGM+Z93 (Bestellung) vorhanden' }, 5: { text: 'Wenn SG4 STS+7++E03+ZW8 (Fall 1) vorhanden' } };
const P = { 1: { voraussetzung: '--' }, 7: { voraussetzung: '[1]' } };
const gilt = (x, sicht) => A.verweisGilt(x, Object.assign({ sparte: '', bgm: '', imd: [], grund: [] }, sicht), T, P).wert;
ok(gilt('X [1]', { sparte: 'Strom' }) === true && gilt('X [1]', { sparte: 'Gas' }) === false && gilt('X [1]') === null, 'Sparte: erfüllt, nicht erfüllt, unbekannt (GS1)');
ok(gilt('X [2]', { sparte: 'Gas' }) === null && gilt('X [2] ∧ [1]', { sparte: 'Gas' }) === false && gilt('X [2] ⊻ [1]', { sparte: 'Gas' }) === null, 'Marktrolle bleibt offen, entscheidet aber nicht mit');
ok(gilt('X [3]', { imd: ['Z02'] }) === false && gilt('X [3]') === null && gilt('X [4]', { bgm: 'Z93' }) && gilt('X [5]', { grund: ['E03+ZW9'] }) === false, 'IMD, BGM, Transaktionsgrund; fehlendes Segment entscheidet nichts');
ok(gilt('X') === true && gilt('X [1P0..1]') === true && gilt('X [7P0..1]', { sparte: 'Gas' }) === false && gilt('X [9P0..1]') === null, 'Pakete aufgelöst, unbekanntes Paket offen');

// ---- Daten ----------------------------------------------------------------
const meta = {};
REG.filter(r => r.stand === '202610').forEach(r => { const m = require(path.join('..', r.metaPfad)); r.pruefis.forEach(p => { meta[p] = m[p]; }); });
const verweise = p => new Set(meta[p].instanzen.flatMap(i => i.des.filter(d => ['1131', '1082'].includes(d.de)).flatMap(d => d.codes.map(c => c[0]).filter(c => NR.test(c)))));
const D = S['202610'];
ok(Object.keys(D).length >= 60 && Object.entries(D).every(([p, l]) => l.every(s => s.length === 6 && s[5].length && s[5].every(e => verweise(p).has(e)))),
   `${Object.keys(D).length} Prüf-IDs, ${Object.values(D).flat().length} Prozessschritte, jeder Verweis steht im AHB`);

// ---- Validator --------------------------------------------------------------
const befunde = (pruefi, segs) => {
  const e = REG.find(r => r.stand === '202610' && r.pruefis.includes(pruefi));
  const g = ladeGenerator(path.join(ROOT, '_engine'), path.join(ROOT, path.dirname(path.dirname(e.metaPfad))));
  const n = `UNB+UNOC:3+9900000000001:500+9900000000002:500+261214:0800+REF'UNH+1+${e.unh}'${segs.join('')}UNT+${segs.length + 2}+1'UNZ+1+REF'`;
  return g.validiere(n, pruefi).findings.map(f => f.msg).filter(m => /^EBD-Verweis/.test(m));
};
const STROM = "NAD+MR+9900000000002::293'", GAS = "NAD+MR+9800000000002::332'", GS1 = "NAD+MR+4500000000002::9'";
const fehler = (p, segs, muster, t) => { const b = befunde(p, segs); ok(b.length === 1 && muster.test(b[0]), t); };
const keiner = (p, segs, t) => ok(!befunde(p, segs).length, t);
fehler('33002', [GAS, "AJT+A01+E_0243'"], /\[492\].*Strom\. Danach möglich: .*G_0081/, 'REMADV 33002: Strom-EBD an Gas-Empfänger');
fehler('33002', [STROM, "AJT+Z01+G_0081'"], /\[493\]/, 'REMADV 33002: Gas-Codeliste an Strom-Empfänger');
keiner('33002', [STROM, "AJT+A01+E_0243'"], 'REMADV 33002: Strom-EBD an Strom-Empfänger');
keiner('33002', [GS1, "AJT+A01+E_0243'"], 'REMADV 33002: GS1-Nummer — Sparte unbekannt, keine Meldung');
keiner('33002', [GAS, "AJT+Z01+GS_002'"], 'REMADV 33002: Codeliste ohne Bedingung');
fehler('19011', ["BGM+7+1+9'", "IMD++Z01'", STROM, "AJT+A05+E_0254'"], /IMD\+\+Z02.*möglich: E_0256\./, 'ORDRSP 19011: EBD zu anderem IMD');
fehler('19015', [STROM, "AJT+ZB4+G_0059'"], /\[493\]/, 'ORDRSP 19015: Bedingung aus einem Paket');
fehler('55608', ["IDE+24+1'", "STS+7++E03+ZW8'", "STS+E01++A01:E_0604'"], /ZW9.*möglich: E_0603\./, 'UTILMD 55608: EBD zu anderer Transaktionsgrundergänzung');
keiner('55608', ["IDE+24+1'", "STS+7++E03+ZW9'", "STS+E01++A01:E_0604'"], 'UTILMD 55608: passendes EBD');
verweise('19009').forEach(v => keiner('19009', [STROM, `AJT+A01+${v}'`], `ORDRSP 19009 mit ${v}: Marktrolle nicht feststellbar, keine Meldung`));

// ---- Formular -----------------------------------------------------------------
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const skript = [], probleme = [];
  page.on('pageerror', e => skript.push(e.message));
  const zeige = async (pruefi, stand) => {
    const e = REG.find(r => r.stand === stand && r.pruefis.includes(pruefi));
    const ordner = e.metaPfad.replace(/^\d{6}\//, '').replace(/\/pruef-ids.*/, '');
    const url = `file://${ROOT}/${ordner}/${/UTILMD/.test(ordner) ? 'vollformular' : 'index'}.html?stand=${stand}`;
    if (page.url() !== url) await page.goto(url);
    await page.selectOption('#pruefi', pruefi);
  };
  // Antwortstellen: gewählter Code, dessen EBD, EBD-Nummer, wählbare EBD
  const stellen = () => page.evaluate(() => [...document.querySelectorAll('select')].filter(s => s.querySelector('[data-ebd]')).map(s => {
    const block = s.closest('.segblock'), nr = [...block.querySelectorAll('select')].find(x => x !== s && [...x.options].some(o => /^(E|S|G|GS)_\d+$/.test(o.value)));
    const g = s.selectedOptions[0];
    return { code: g.value, ebd: g.dataset.ebd || '', nummer: nr ? nr.value : '', frei: nr ? [...nr.options].filter(o => !o.disabled && o.value).map(o => o.value) : [] };
  }));
  const hinweis = () => page.textContent('#prozessschrittHinweis');
  let n = 0, gesperrt = 0;
  for (const [pruefi, liste] of Object.entries(D)) {
    await zeige(pruefi, '202610');
    if (liste.length < 2) { if (await page.locator('#prozessschritt').count()) probleme.push(`${pruefi}: Auswahl trotz nur eines Schritts`); continue; }
    for (let i = 0; i < liste.length; i++) {
      await page.selectOption('#prozessschritt', String(i));
      n++;
      const st = await stellen(), h = await hinweis(), da = st.filter(x => liste[i][5].some(v => x.ebd === v || x.ebd === (EBD[v] || {}).verweistAuf));
      if (st.some(x => x.nummer && x.ebd !== x.nummer)) probleme.push(`${pruefi} Schritt ${i}: Code und EBD-Nummer verschieden`);
      if (/eingestellt/.test(h) ? !da.length : !/gilt laut AHB nur: \[\d+\]|beim gewählten Status keinen/.test(h)) probleme.push(`${pruefi} Schritt ${i} (${liste[i][5]}): ${h}`);
      if (!/eingestellt/.test(h)) gesperrt++;
    }
  }
  ok(n > 250 && !probleme.length, `${n} Prozessschritte gewählt: EBD eingestellt (${n - gesperrt}) oder Grund genannt (${gesperrt})`
    + (probleme.length ? '\n   ' + probleme.slice(0, 12).join('\n   ') : ''));

  const schritt = t => page.$$eval('#prozessschritt option', (o, t) => o.find(x => x.textContent.includes(t)).value, t);
  await zeige('33002', '202610');
  ok((await stellen())[0].frei.every(e => !/^G_/.test(e)), 'REMADV 33002, Empfänger Strom: keine Gas-Codelisten wählbar');
  await page.selectOption('#prozessschritt', await schritt('G_0079'));
  ok(/G_0079 gilt laut AHB nur: \[493\].*Gas/.test(await hinweis()), 'Gas-Schritt bei Strom-Empfänger: Grund genannt');
  await page.fill('#empfaenger', '9800000000002');
  await page.locator('#empfaenger').blur();
  ok((await stellen())[0].ebd === 'G_0079' && /eingestellt/.test(await hinweis()), 'Empfänger auf Gas geändert: Schritt wird nachgeholt');
  const nr = await page.evaluate(() => [...document.querySelectorAll('select')].find(x => !x.querySelector('[data-ebd]') && [...x.options].some(o => o.value === 'G_0081')).id);
  await page.selectOption('#' + nr, 'G_0081');
  ok((await stellen())[0].ebd === 'G_0081' && await page.inputValue('#prozessschritt') === '' && /Zurückgesetzt/.test(await hinweis()), 'anderes EBD von Hand gewählt: es gilt, der Schritt wird zurückgenommen');
  await zeige('55608', '202610');
  await page.selectOption('#prozessschritt', '2');
  ok(/gilt laut AHB nur/.test(await hinweis()), 'UTILMD 55608, Fall 3: Transaktionsgrund passt noch nicht');
  await page.evaluate(() => { const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'ZX0')); s.value = 'ZX0'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  ok((await stellen())[0].ebd === 'E_0605' && await page.inputValue('#prozessschritt') === '2', 'UTILMD 55608: Transaktionsgrund ZX0 gewählt — E_0605 eingestellt, Schritt bleibt');
  await page.evaluate(() => AhbFormEngine.addPos());
  ok((await stellen()).length === 2, 'weitere Position mit eigener Antwortstelle');
  await zeige('21043', '202610');
  await page.selectOption('#prozessschritt', await schritt('E_0535'));
  ok((await stellen())[0].ebd === 'E_0528', 'IFTSTA 21043: E_0535 verweist im EBD-Dokument auf E_0528 — dieses wird eingestellt');
  await zeige('33002', '202604');
  ok(await page.locator('#prozessschritt').count() === 0 && (await stellen())[0].frei.every(e => !/^G_/.test(e)), 'Formatstand 202604: ohne Prozessschritte, Sparte wirkt trotzdem');
  await browser.close();
  ok(!skript.length, 'keine Skriptfehler' + (skript.length ? ': ' + [...new Set(skript)].slice(0, 3).join('; ') : ''));
  console.log(fails ? `EBD-SCHRITTE: ${fails} FEHLER` : 'EBD-SCHRITTE: ALLE TESTS OK');
  process.exit(fails ? 1 : 0);
})();
