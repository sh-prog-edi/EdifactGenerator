// test_versionsvergleich.js — Vergleich zweier Formatstände (_engine/versionsvergleich*.js).
//
//  - Regeln an kleinen Beispielen: Status, Bedingungstext, neue Nummer, Paket, Schreibweise,
//    neue/entfallene Codes und Segmente, geänderte Reihenfolge;
//  - alle Formate: Jedes Segment beider Fassungen kommt genau einmal vor, ein Stand gegen sich
//    selbst ergibt nichts, Daten passen zur Registry;
//  - bekannte Änderungen 202604 -> 202610 aus den Dokumenten;
//  - Oberfläche: Ansichten, Schalter, Suche, Sprung, Adresse, gespeicherter Bericht.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const V = require('../_engine/versionsvergleich.js');
const A = require('../_engine/versionsvergleich-ansicht.js');
const VERZEICHNIS = require('../_engine/daten/vergleich/verzeichnis.js');
const REG = require('../_engine/daten/validator-registry.js');

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const lade = n => JSON.parse(JSON.stringify(require(`../_engine/daten/vergleich/${n}.js`)));

// ---- Regeln ----------------------------------------------------------------
const seg = (sg, tag, name, q, status, mehr = {}) => [sg, tag, mehr.nr || '00001', name, mehr.gruppe || '', status, 'M', mehr.wdh || 1,
  [['1001', '0.0', 'Qualifier', '', 'an..3', q.map(c => Array.isArray(c) ? c : [c, 'Code ' + c, 'X'])], ['1002', '1.0', 'Wert', mehr.wert || 'X', mehr.format || 'an..35', []]]];
const fassung = (segmente, bedingungen = {}, pakete = {}, schritte = []) => ({ quellen: {}, bedingungen, pakete, segmente,
  pruefis: { 10001: ['Test', 'A an B', segmente.map((_, i) => i), segmente.map((_, i) => i + 1), schritte] } });
const vergleiche = (a, b) => V.vergleichePruefi(a, b, '10001');
const arten = (a, b) => JSON.stringify(vergleiche(a, b).zahl);
const mit = (status, bed, pak) => fassung([seg('SG1', 'RFF', 'Referenz', ['AA'], status)], bed, pak);
ok(arten(mit('Muss [1]', { 1: 'Wenn A' }), mit('Muss [1]', { 1: 'Wenn A' })) === '{}', 'gleicher Ausdruck, gleicher Text: keine Änderung');
ok(arten(mit('Muss [1]', { 1: 'Wenn A' }), mit('Muss [2]', { 2: 'Wenn A' })) === '{"nummer":1}', 'Bedingung nur umnummeriert: redaktionell');
ok(arten(mit('Muss [1]', { 1: 'Wenn A' }), mit('Muss [1]', { 1: 'Wenn B' })) === '{"text":1}', 'gleiche Nummer, anderer Text: Bedingungstext geändert');
ok(arten(mit('Muss [1]', { 1: 'wenn A vorhanden' }), mit('Muss [1]', { 1: 'Wenn A vorhanden.' })) === '{"wortlaut":1}', 'nur Schreibweise: redaktionell');
ok(arten(mit('Muss [1]', { 1: 'Wert > 1,5' }), mit('Muss [1]', { 1: 'Wert > 15' })) === '{"text":1}', 'Komma in einer Zahl ist keine Schreibweise');
ok(arten(mit('Muss [1]', { 1: 'Wenn A' }), mit('Muss [1P0..1]', { 1: 'Wenn A' }, { '1P': '[1]' })) === '{"paket":1}', 'dieselbe Bedingung als Paket');
ok(arten(mit('Muss [1P0..1]', { 1: 'Wenn A' }, { '1P': '[1]' }), mit('Muss [1P0..1]', { 1: 'Wenn B' }, { '1P': '[1]' })) === '{"text":1}', 'Text hinter einem Paket geändert');
ok(arten(mit('X ([1] ∧ [2])', { 1: 'a', 2: 'b' }), mit('X [1] ∧ [2]', { 1: 'a', 2: 'b' })) === '{"nummer":1}', 'überflüssige Klammer: redaktionell');
ok(arten(mit('Muss [1] ∨ [2]', { 1: 'a', 2: 'b' }), mit('Muss [1] ⊻ [2]', { 1: 'a', 2: 'b' })) === '{"status":1}', '∨ zu ⊻: Status geändert');
const grund = [seg('', 'BGM', 'Beginn', ['E01'], 'Muss'), seg('SG1', 'RFF', 'Referenz A', ['AA'], 'Muss'), seg('SG1', 'RFF', 'Referenz B', ['BB'], 'Muss'), seg('SG2', 'NAD', 'Partner', ['MS'], 'Muss')];
ok(arten(fassung(grund), fassung([grund[0], grund[1], grund[3]])) === '{"segment_entfallen":1}', 'Segment entfallen');
ok(arten(fassung(grund), fassung([...grund, seg('SG2', 'NAD', 'Kunde', ['UD'], 'Kann')])) === '{"segment_neu":1}', 'Segment neu');
ok(arten(fassung(grund), fassung([grund[0], seg('SG1', 'RFF', 'Referenz A', ['AA', 'AC'], 'Muss', { format: 'an..70', wdh: 9 }), grund[2], grund[3]])) === '{"wiederholung":1,"code_neu":1,"format":1}',
   'Code neu, Format und Wiederholbarkeit geändert');
let e = vergleiche(fassung(grund), fassung([grund[0], grund[2], grund[1], grund[3]]));
ok(e.fachlich === 0 && e.zahl.verschoben === 1 && e.segmente.length === 4, 'Reihenfolge geändert: weder neu noch entfallen');
ok(arten(fassung([seg('SG8', 'RFF', 'Referenz auf die Netzlokation', ['Z32'], 'Muss')]), fassung([seg('SG8', 'RFF', 'Referenz auf die Tranche', ['Z20'], 'Muss')])) === '{"segment_entfallen":1,"segment_neu":1}',
   'anderer Qualifier und anderer Name: zwei Segmente');
const schritt = (d, n, akt, zo = '') => [d, n, akt, 'LF', 'NB', 'Strom', '', zo, '', '', ''];
let s = V.vergleicheSchritte([schritt('Lieferbeginn', '1', 'Anmeldung'), schritt('', '', 'Meldung')], [schritt('Lieferbeginn', '1', 'Anmeldung', 'ZO-T1'), schritt('Ende', '3', 'Meldung neu')]);
ok(s.map(x => x.art + ':' + x.felder).join(' ') === 'geaendert:7 geaendert:0,1,2', 'Prozessschritte: Zuordnung geändert, Schritt ohne Sequenzdiagramm wiedergefunden');
ok(JSON.stringify(V.wortDiff('Wenn A vorhanden', 'Wenn B vorhanden').map(x => x[0]).join('')) === '"=-+="', 'Wortvergleich');
const texte = V.vergleicheTexte({ 1: 'a', 2: 'b', 3: 'c' }, { 1: 'a', 3: 'd', 4: 'b' });
ok(texte.map(x => x.nr + x.art).join() === '2nummer,3geaendert,4nummer', 'Bedingungskatalog: umnummeriert, geändert');

// ---- alle Formate ---------------------------------------------------------------
const STAENDE = Object.keys(VERZEICHNIS).sort(), [ALT, NEU] = STAENDE.slice(-2), ergebnis = {};
let segmente = 0, verloren = [], selbst = [], registry = [];
for (const f of Object.keys(VERZEICHNIS[NEU].formate)) {
  const a = lade(`${ALT}_${f}`), b = lade(`${NEU}_${f}`), kopie = lade(`${NEU}_${f}`);
  const liste = ergebnis[f] = V.pruefisVon(a, b).map(p => V.vergleichePruefi(a, b, p));
  for (const x of liste) {
    const nummern = i => x.segmente.map(y => y.schluessel.split('/')[i]).filter(Boolean).map(Number);
    if (x.art) continue;
    segmente += x.segmente.length;
    if (JSON.stringify(nummern(1)) !== JSON.stringify(b.pruefis[x.pruefi][2])
        || JSON.stringify(nummern(0).sort((m, n) => m - n)) !== JSON.stringify([...a.pruefis[x.pruefi][2]].sort((m, n) => m - n))) verloren.push(x.pruefi);
  }
  for (const p of Object.keys(b.pruefis)) { const x = V.vergleichePruefi(b, kopie, p); if (Object.keys(x.zahl).length || x.schritteGeaendert) selbst.push(p); }
  for (const [stand, d] of [[ALT, a], [NEU, b]]) {
    const soll = REG.filter(r => r.stand === stand && Object.keys(d.pruefis).some(p => r.pruefis.includes(p))).flatMap(r => r.pruefis).sort().join();
    if (soll !== Object.keys(d.pruefis).sort().join()) registry.push(`${stand} ${f}`);
  }
}
ok(segmente > 10000 && !verloren.length, `${segmente} Segmentpaare: jedes Segment beider Fassungen genau einmal, Reihenfolge der neuen` + (verloren.length ? ': ' + verloren.slice(0, 9) : ''));
ok(!selbst.length, 'ein Stand gegen sich selbst: keine Änderung' + (selbst.length ? ': ' + selbst.slice(0, 9) : ''));
ok(!registry.length, 'Prüf-IDs stimmen mit der Registry überein' + (registry.length ? ': ' + registry : ''));

// ---- bekannte Änderungen 202604 -> 202610 ------------------------------------------
if (ALT === '202604' && NEU === '202610') {
  const pid = p => Object.values(ergebnis).flat().find(x => x.pruefi === p);
  const nach = art => Object.values(ergebnis).flat().filter(x => x.art === art).map(x => x.pruefi).sort().join();
  ok(nach('neu').includes('55693,55694') && /21015,21024,21026/.test(nach('entfallen')), `Prüf-IDs neu: ${nach('neu')}; entfallen: ${nach('entfallen')}`);
  const namen = x => x.segmente.filter(y => y.art === 'entfallen').map(y => y.zeilen[0].alt[1] + ' ' + y.zeilen[0].alt[2]);
  ok(namen(pid('55002')).join() === 'CTA Ansprechpartner,COM Kommunikationsverbindung', 'UTILMD 55002: nur Ansprechpartner und Kommunikationsverbindung entfallen');
  ok(pid('55018').fachlich === 2 && pid('55018').zahl.nummer === 1, 'UTILMD 55018: [158] heißt jetzt [272] — redaktionell');
  ok(pid('29001').fachlich === 0 && pid('29001').redaktionell === 0, 'COMDIS: dasselbe Dokument, keine Änderung');
  const t = V.vergleicheTexte(lade('202604_UTILMD_STROM').bedingungen, lade('202610_UTILMD_STROM').bedingungen).find(x => x.nr === '215');
  ok(t && t.art === 'geaendert' && /MRL/.test(t.neu) && !/MRL/.test(t.alt), 'UTILMD Strom: Bedingung [215] nennt jetzt auch MRL');
  const ebd = V.vergleicheEbd(lade('202604_EBD'), lade('202610_EBD')), von = c => ebd.find(x => x.code === c);
  const anders = von('E_0070').schritte.filter(x => x.art);
  ok(anders.length === 1 && /NB und LF/.test(anders[0].alt[1]) && /NB und ÜNB/.test(anders[0].neu[1]), 'EBD E_0070: ein Prüfschritt geändert (LF → ÜNB)');
}
const boese = fassung([seg('SG1', '<b>', '<img src=x onerror=1>', ['"><i>'], 'Muss <u>')], { 1: '<s>' });
ok(!/<(b|img|i|u|s)>|<img/.test(A.pruefi(vergleiche(boese, fassung(grund)), boese, fassung(grund), { nurAenderungen: true, redaktionell: true }).replace(/<small[^>]*>|<\/?span[^>]*>/g, '')), 'Texte der Daten werden maskiert');

// ---- Oberfläche --------------------------------------------------------------------
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const skript = [];
  page.on('pageerror', x => skript.push(x.message));
  const url = 'file://' + path.join(ROOT, 'versionsvergleich.html');
  const text = () => page.textContent('#inhalt');
  await page.goto(url + '#format=IFTSTA');
  await page.waitForSelector('#inhalt table');
  ok(/entfallen: 21015, 21024, 21026/.test(await text()) && await page.locator('#inhalt tbody tr').count() === ergebnis.IFTSTA.length, 'Übersicht IFTSTA: alle Prüf-IDs');
  await page.click('#inhalt a[data-pruefi="21007"]');
  ok(await page.getAttribute('[data-ansicht=pruefi]', 'aria-selected') === 'true' && /MSB-Wechselstatus/.test(await text()), 'Klick auf die Prüf-ID öffnet den Vergleich');
  const nur = await page.locator('.vv-seg').count();
  await page.uncheck('#nurAenderungen');
  ok(await page.locator('.vv-seg').count() > nur * 2, 'ohne „nur Änderungen“ stehen alle Segmente da');
  await page.check('#nurAenderungen');
  await page.click('#naechster'); await page.click('#naechster');
  ok(/^2 von/.test(await page.textContent('#stelle')) && await page.locator('.vv-seg.aktiv').count() === 1, 'Sprung zur nächsten Änderung');
  await page.click('#pidVor');
  ok(await page.inputValue('#pruefi') === '21009' && /pruefi=21009/.test(page.url()), 'nächste geänderte Prüf-ID, Adresse folgt');
  await page.reload();
  await page.waitForSelector('.vv-seg');
  ok(await page.inputValue('#format') === 'IFTSTA' && await page.inputValue('#pruefi') === '21009', 'Adresse stellt die Ansicht wieder her');
  await page.selectOption('#format', 'REQOTE');
  await page.waitForFunction(() => document.querySelector('#quellen').textContent.includes('REQOTE'));
  await page.click('[data-ansicht=bedingungen]');
  const ohne = await page.locator('#inhalt tbody tr').count();
  await page.check('#redaktionell');
  ok(await page.locator('#inhalt tbody tr').count() > ohne, 'redaktionelle Änderungen auf Wunsch');
  await page.fill('#suche', 'schaltzeitdefinitionen einmal');
  ok(await page.locator('#inhalt tbody tr:visible').count() === 1, 'Suche nach mehreren Wörtern');
  await page.fill('#suche', '');
  for (const a of ['aenderungen', 'schritte', 'ebd']) { await page.click(`[data-ansicht=${a}]`); ok((await text()).length > 100, `Ansicht „${a}“`); }
  const speichere = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('#speichern')]); return [d.suggestedFilename(), fs.readFileSync(await d.path(), 'utf8')]; };
  let [name, html] = await speichere();
  ok(name === `Versionsvergleich_REQOTE_${ALT}-${NEU}.html` && !/<script/i.test(html) && /default-src 'none'/.test(html) && ['35001', '35005'].every(p => html.includes(`id="pid-${p}"`)), 'Bericht über das Format: alle Prüf-IDs, ohne Skript');
  await page.click('[data-ansicht=pruefi]');
  [name, html] = await speichere();
  ok(/^Versionsvergleich_REQOTE_35\d{3}_/.test(name) && (html.match(/<h2/g) || []).length === 1, 'Bericht über eine Prüf-ID');
  await page.selectOption('#neu', ALT);
  ok(/zwei verschiedene Formatstände/.test(await text()) && await page.isDisabled('#speichern'), 'gleicher Stand auf beiden Seiten: Hinweis');
  await browser.close();
  ok(!skript.length, 'keine Skriptfehler' + (skript.length ? ': ' + skript.join('; ') : ''));
  console.log(fails ? `VERSIONSVERGLEICH: ${fails} FEHLER` : 'VERSIONSVERGLEICH: ALLE TESTS OK');
  process.exit(fails ? 1 : 0);
})();
