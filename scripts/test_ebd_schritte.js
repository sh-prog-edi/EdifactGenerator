// test_ebd_schritte.js — mehrere EBD an einer Stelle: Nachrichteninhalt und Prozessschritt.
//
//  - Bedingungen am Verweis (STS DE1131, AJT DE1082): Sparte des Empfängers, BGM, IMD und
//    Transaktionsgrundergänzung ausgewertet, Marktrollen offen gelassen; Paketverweise aufgelöst;
//  - Validator (EG-S07): nur, was der Nachrichteninhalt sicher ausschließt;
//  - Daten und Formular in beiden Formatständen: jeder Prozessschritt jeder Prüf-ID stellt sein EBD ein oder nennt den Grund;
//  - Antwort auf eine Nachricht: Schritt vorgewählt, wenn nur ein EBD in Frage kommt, sonst
//    stehen die möglichen Schritte vorn und nichts ist gewählt.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const A = require('../_engine/antwortcode-auswahl.js');
const S = require('../_engine/daten/ebd-schritte.js');
const EBDS = require('../_engine/daten/ebd-antwortcodes.js');
const STAENDE = ['202604', '202610'];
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
REG.forEach(r => { const m = require(path.join('..', r.metaPfad)); r.pruefis.forEach(p => { (meta[r.stand] = meta[r.stand] || {})[p] = m[p]; }); });
const verweise = (p, stand = '202610') => new Set(meta[stand][p].instanzen.flatMap(i => i.des.filter(d => ['1131', '1082'].includes(d.de)).flatMap(d => d.codes.map(c => c[0]).filter(c => NR.test(c)))));
const paareJe = {};
for (const stand of STAENDE) {
const D = S[stand];
ok(Object.keys(D).length >= 60 && Object.entries(D).every(([p, l]) => l.every(s => s.length === 6 && s[5].length && s[5].every(e => verweise(p, stand).has(e)))),
   `${stand}: ${Object.keys(D).length} Prüf-IDs, ${Object.values(D).flat().length} Prozessschritte, jeder Verweis steht im AHB`);

const paare = paareJe[stand] = Object.entries(S.antwortAuf[stand]).flatMap(([z, q]) => Object.entries(q).map(([p, l]) => [p, z, l]));
ok(paare.length >= 130 && paare.every(([p, z, l]) => /^\d{5}$/.test(p) && l.every(([sp, wo]) => /^(S|G|SG)$/.test(sp) && (typeof wo === 'string' || D[z][wo]))),
   `${stand}: ${paare.length} Paare Ausgangsnachricht/Antwort verweisen auf vorhandene Schritte`);
}
const D = S['202610'], AUF = S.antwortAuf['202610'];
ok(JSON.stringify(AUF['33002']['31001'].map(([sp, n]) => [sp, D['33002'][n][5]])) === '[["G",["G_0081"]]]' && AUF['19011']['17008'].length === 1
  && AUF['33002']['31005'].some(x => typeof x[1] === 'string'), 'INVOIC 31001 → 33002 nur Gas; ORDERS 17008 → 19011 ein Schritt; 31005 mit Schritt ohne EBD');
const seg = t => t.split("'").filter(Boolean).map(s => { const [tag, ...e] = s.split('+'); return { tag, elemente: e.map(x => x.split(':')) }; });
ok(JSON.stringify(A.ausgangsnachricht(seg("BGM+Z52+1'IMD++Z02'AJT+A03+E_0497'IDE+24+1'STS+7++E03+ZX0'STS+E01++A01:E_0604'IDE+24+2'STS+7++E01+ZW4'"), '55607'))
  === '{"pruefi":"55607","ebd":["E_0497","E_0604"],"bgm":"Z52","imd":"Z02","grund":[["E03","ZX0"],["E01","ZW4"]]}', 'Merkmale der Ausgangsnachricht je Vorgang');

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
  const oeffne = async (pruefi, stand) => {
    const e = REG.find(r => r.stand === stand && r.pruefis.includes(pruefi));
    const ordner = e.metaPfad.replace(/^\d{6}\//, '').replace(/\/pruef-ids.*/, '');
    const url = `file://${ROOT}/${ordner}/${/UTILMD/.test(ordner) ? 'vollformular' : 'index'}.html?stand=${stand}`;
    if (page.url().split('#')[0] !== url) await page.goto(url);
  };
  const zeige = async (pruefi, stand) => { await oeffne(pruefi, stand); await page.selectOption('#pruefi', pruefi); };
  // Antwortstellen: gewählter Code, dessen EBD, EBD-Nummer, wählbare EBD
  const stellen = () => page.evaluate(() => [...document.querySelectorAll('select')].filter(s => s.querySelector('[data-ebd]')).map(s => {
    const block = s.closest('.segblock'), nr = [...block.querySelectorAll('select')].find(x => x !== s && [...x.options].some(o => /^(E|S|G|GS)_\d+$/.test(o.value)));
    const g = s.selectedOptions[0];
    return { code: g.value, ebd: g.dataset.ebd || '', nummer: nr ? nr.value : '', frei: nr ? [...nr.options].filter(o => !o.disabled && o.value).map(o => o.value) : [] };
  }));
  const hinweis = () => page.textContent('#prozessschrittHinweis');
  for (const stand of STAENDE) {
  const D = S[stand], EBD = EBDS[stand].ebds;
  let n = 0, gesperrt = 0;
  for (const [pruefi, liste] of Object.entries(D)) {
    await zeige(pruefi, stand);
    if (liste.length < 2) { if (await page.locator('#prozessschritt').count()) probleme.push(`${pruefi}: Auswahl trotz nur eines Schritts`); continue; }
    for (let i = 0; i < liste.length; i++) {
      await page.selectOption('#prozessschritt', String(i));
      n++;
      const st = await stellen(), h = await hinweis(), da = st.filter(x => liste[i][5].some(v => x.ebd === v || x.ebd === (EBD[v] || {}).verweistAuf));
      if (st.some(x => x.nummer && x.ebd !== x.nummer)) probleme.push(`${stand} ${pruefi} Schritt ${i}: Code und EBD-Nummer verschieden`);
      // IFTSTA 21000 und 21005: Das EBD passt an zwei Stellen, von denen laut AHB nur eine entsteht.
      const waehlbar = /an der zutreffenden Stelle/.test(h) && st.length === 2 && st.every(x => !x.code);
      if (/eingestellt/.test(h) ? !da.length : !/gilt laut AHB nur: \[\d+\]|beim gewählten Status keinen/.test(h) && !waehlbar) probleme.push(`${pruefi} Schritt ${i} (${liste[i][5]}): ${h}`);
      if (!/eingestellt/.test(h)) gesperrt++;
    }
  }
  ok(n > 250 && !probleme.length, `${stand}: ${n} Prozessschritte gewählt: EBD eingestellt (${n - gesperrt}) oder Grund genannt (${gesperrt})`
    + (probleme.length ? '\n   ' + probleme.slice(0, 12).join('\n   ') : ''));
  }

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
  ok((await stellen())[0].frei.every(e => !/^G_/.test(e)), 'Formatstand 202604, REMADV 33002, Empfänger Strom: keine Gas-Codelisten wählbar');

  // Antwort auf eine Nachricht (#antwort= mit `quelle`)
  const antworte = async (quelle, ziel, sparte, mehr = {}, stand = '202610') => {
    await oeffne(ziel, stand);
    const mp = sparte === 'G' ? '980000000000' : '990000000000';
    const v = { pruefi: ziel, absender: mp + '2', empfaenger: mp + '1', felder: [], positionen: [], quelle: Object.assign({ pruefi: quelle, ebd: [], bgm: '', imd: '', grund: [] }, mehr) };
    await page.evaluate(h => { history.replaceState(null, '', location.pathname + location.search); location.hash = h; }, 'antwort=' + encodeURIComponent(JSON.stringify(v)));
    await page.waitForFunction(([z, q]) => document.getElementById('pruefi').value === z
      && (!document.getElementById('prozessschrittHinweis') || document.getElementById('prozessschrittHinweis').textContent.includes(q)), [ziel, quelle]);
    if (!await page.locator('#prozessschritt').count()) return null;
    return page.evaluate(() => ({ wahl: prozessschritt.value, gruppe: prozessschritt.querySelector('optgroup').label, vorn: [...prozessschritt.querySelector('optgroup').children].map(o => +o.value), hinweis: prozessschrittHinweis.textContent }));
  };
  for (const stand of STAENDE) {
  const D = S[stand], paare = paareJe[stand];
  let vor = 0, ein = 0, rest = 0;
  const falsch = [];
  // Paare mit derselben Antwort und denselben Schritten (IFTSTA 21047: 45) einmal
  const verschieden = [...new Map(paare.map(x => [x[1] + JSON.stringify(x[2]), x])).values()];
  for (const [q, z, l] of verschieden) for (const sp of ['S', 'G']) {
    const r = await antworte(q, z, sp, {}, stand), nummern = l.map(x => x[1]);
    if (r.wahl !== '') { vor++; if (!nummern.includes(+r.wahl) || !/^Vorgewählt als Antwort auf \d{5}.*(eingestellt|an der zutreffenden Stelle)/.test(r.hinweis)) falsch.push(`${q}→${z} ${sp}: ${r.hinweis}`); }
    else if (/Bitte wählen/.test(r.hinweis)) { ein++; if (r.gruppe !== `Antwort auf ${q}` || !r.vorn.every(n => nummern.includes(n)) || new Set(r.vorn.map(n => String(D[z][n][5]))).size < 2 && !/weiteren? Prozess/.test(r.hinweis)) falsch.push(`${q}→${z} ${sp}: ${r.gruppe} ${r.vorn}`); }
    else { rest++; if (!/kein passendes EBD|nur in der Sparte/.test(r.hinweis)) falsch.push(`${q}→${z} ${sp}: ${r.hinweis}`); }
  }
  ok(vor > 50 && ein > 50 && !falsch.length, `${stand}: ${verschieden.length} Paare in beiden Sparten: ${vor} vorgewählt, ${ein} eingegrenzt, ${rest} ohne passenden Schritt` + (falsch.length ? '\n   ' + falsch.slice(0, 12).join('\n   ') : ''));
  }
  const wird = async (t, ebd, ...a) => { const r = await antworte(...a), st = await stellen(); ok(r.wahl !== '' && st[0].ebd === ebd && (!st[0].nummer || st[0].nummer === ebd), `${t}: ${ebd}`); };
  await wird('INVOIC 31001 Gas → REMADV 33002', 'G_0081', '31001', '33002', 'G');
  await wird('INVOIC 31001 Strom → REMADV 33003', 'E_0406', '31001', '33003', 'S');
  await wird('ORDERS 17001 Strom → ORDRSP 19001', 'S_0067', '17001', '19001', 'S');
  await wird('ORDERS 17001 Gas → ORDRSP 19001', 'G_0061', '17001', '19001', 'G');
  await wird('ORDERS 17008 mit IMD++Z02 → ORDRSP 19011', 'E_0254', '17008', '19011', 'S', { imd: 'Z02' });
  await wird('ORDERS 17117 mit BGM+Z52 → ORDRSP 19116', 'E_0497', '17117', '19116', 'S', { bgm: 'Z52' });
  await wird('UTILMD 55607 mit Transaktionsgrund ZX0 → 55608', 'E_0605', '55607', '55608', 'S', { grund: [['E03', 'ZX0']] });
  await wird('ORDERS 17132 an MSB Gas → ORDRSP 19101 (Übersicht: Strom)', 'E_0443', '17132', '19101', 'G');
  await zeige('55607', '202610');
  const folge = await page.evaluate(n => EdiFolgenachrichten.baueEintraege('202610', '55607', n).eintraege.filter(e => /^5560[89]$/.test(e.pid)).map(e => JSON.parse(decodeURIComponent(e.href.split('#antwort=')[1])).quelle),
    "UNB+UNOC:3+9900000000001:500+9900000000002:500+261214:0800+R'UNH+1+UTILMD:D:11A:UN:S2.1'BGM+E01+1'NAD+MS+9900000000001::293'NAD+MR+9900000000002::293'IDE+24+V1'STS+7++E03+ZX0'RFF+Z13:55607'UNT+8+1'UNZ+1+R'");
  ok(folge.length === 2 && folge.every(q => q && q.pruefi === '55607' && String(q.grund) === 'E03,ZX0'), 'Folgenachrichten 55608/55609 erhalten die Merkmale der 55607');
  const eigen = await antworte('33003', '29001', 'S', { ebd: [D['33003'][2][5][0]] });
  ok(eigen.wahl !== '' && D['29001'][+eigen.wahl][0] === D['33003'][2][0], 'REMADV 33003 → COMDIS: das EBD der REMADV bestimmt den Prozess');
  let r = await antworte('31001', '33003', 'G');
  ok(r.wahl === '' && /nur in der Sparte Strom/.test(r.hinweis), 'INVOIC 31001 Gas → 33003: nicht vorgesehen, obwohl E_0406 keine Bedingung trägt');
  r = await antworte('31001', '33002', 'S');
  ok(r.wahl === '' && /nur in der Sparte Gas/.test(r.hinweis), 'INVOIC 31001 Strom → 33002: nicht vorgesehen, Hinweis statt Vorwahl');
  await page.fill('#empfaenger', '9800000000001');
  await page.locator('#empfaenger').blur();
  ok((await stellen())[0].ebd === 'G_0081' && await page.inputValue('#prozessschritt') !== '', 'Empfänger auf Gas geändert: Schritt wird vorgewählt');
  await page.selectOption('#prozessschritt', '');
  await page.fill('#empfaenger', '9800000000002');
  await page.locator('#empfaenger').blur();
  ok(await page.inputValue('#prozessschritt') === '', 'von Hand abgewählt: bleibt so');
  await wird('202604: INVOIC 31001 Gas → REMADV 33002', 'G_0081', '31001', '33002', 'G', {}, '202604');
  await wird('202604: INVOIC 31001 Strom → REMADV 33003', 'E_0406', '31001', '33003', 'S', {}, '202604');
  await wird('202604: ORDERS 17008 mit IMD++Z02 → ORDRSP 19011', 'E_0254', '17008', '19011', 'S', { imd: 'Z02' }, '202604');
  ok(await antworte('17001', '19001', 'G', {}, '202604') === null && (await stellen())[0].ebd === 'G_0061', '202604: ORDRSP 19001 mit nur einem Schritt: kein Auswahlfeld, EBD nach Sparte');
  await browser.close();
  ok(!skript.length, 'keine Skriptfehler' + (skript.length ? ': ' + [...new Set(skript)].slice(0, 3).join('; ') : ''));
  console.log(fails ? `EBD-SCHRITTE: ${fails} FEHLER` : 'EBD-SCHRITTE: ALLE TESTS OK');
  process.exit(fails ? 1 : 0);
})();
