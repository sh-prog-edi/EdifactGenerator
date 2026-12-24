// test_codeauswahl.js — Auswahl der zulässigen Codes im Formular (_engine/codeauswahl.js).
//
//  - Angaben: Klartext zu jedem Code; jeder fertige Code, den das Formular anbietet, ist auch für
//    den Validator zulässig; Artikelnummer und Artikel-ID getrennt nach DE7143.
//  - Oberfläche: Suche, Tastatur, Klartextzeile, Platzhalter, Art der Nummer, erzeugte Nachricht;
//    Vollformular; beide Formatstände.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const Grund = require('../_engine/grundlagen.js');
const E = require('../_engine/daten/erlaubte-codes.js');
const REG = require('../_engine/daten/validator-registry.js');
globalThis.erlaubteCodes = E;
const A = require('../_engine/codeauswahl.js');

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const STAND = '202610';
let meta, felder;

// ---- Angaben -------------------------------------------------------------
for (const [STAND, mindestens, vorgaben] of [['202604', 120, 10], ['202610', 250, 20]]) {
const D = E[STAND];
meta = {};
REG.filter(r => r.stand === STAND).forEach(r => {
  const m = require(path.join('..', r.metaPfad));
  r.pruefis.forEach(p => { meta[p] = m[p]; });
});
felder = [];
for (const p of Object.keys(D.pruefis)) for (const inst of meta[p].instanzen) for (const d of inst.des) {
  const a = A.angaben(STAND, p, inst, d);
  if (a) felder.push({ p, inst, d, a });
}
ok(felder.length > mindestens, `${STAND}: ${felder.length} Felder mit Auswahl in ${new Set(felder.map(f => f.p)).size} Prüf-IDs`);
ok(!felder.some(f => (f.d.codes || []).length), 'nur Felder, zu denen das AHB selbst keine Codes nennt');
const alle = felder.flatMap(f => f.a.eintraege.map(e => ({ ...e, f })));
ok(alle.every(e => e.text && e.f.a.gruppen[e.gruppe]), 'jeder Code mit Klartext und Kapitel');
const regelMenge = f => D.mengen[D.pruefis[f.p].find(r => r.seg === f.inst.seg && r.de === f.d.de && r.expr === f.d.expr).menge];
ok(alle.filter(e => !e.vorlage).every(e => Grund.codeErlaubt(e.code, regelMenge(e.f)) && A.urteil(e.f.a, e.code).art === 'ok'),
   'jeder angebotene fertige Code ist laut Validator zulässig');
const vorlagen = [...new Set(alle.filter(e => e.vorlage).map(e => e.code))];
ok(vorlagen.length > vorgaben && vorlagen.every(c => A.platzhalter(c).length && !Grund.codeErlaubt(c, [c])),
   `${vorlagen.length} Bildungsvorschriften: Platzhalter erkannt, unausgefüllt nicht zulässig`);
}

const lin = p => felder.find(f => f.p === p && f.inst.seg === 'LIN').a;
ok(lin('31001').eintraege.every(e => /^\d{13}$/.test(e.code)), 'INVOIC 31001 (nur Z01): keine Artikel-ID in der Auswahl');
ok(lin('27003').eintraege.every(e => !/^\d{13}$/.test(e.code)), 'PRICAT 27003 (nur Z09): keine Artikelnummer in der Auswahl');
const r = lin('31002');
ok(A.filtere(r, '9990001 00061 5').map(e => e.code).join() === '9990001000615', 'Suche nach gegliederter Nummer');
ok(A.filtere(r, 'messung ablesung').some(e => e.code === '9990001000615'), 'Suche nach Wörtern des Klartexts');
ok(A.urteil(r, '9990001000764').art === 'warnung' && A.urteil(r, '9990001 00061 5').text.includes('9990001000615'),
   'Klartextzeile: unzulässiger Code und Schreibweise mit Leerzeichen');
ok(A.urteil(r, '1-08-1-AGS-KG').art === 'offen' && A.urteil(r, '1-08-1-09162000-03').art === 'ok', 'Klartextzeile: Platzhalter offen bzw. ersetzt');
ok(/nur bis 31\.12\.2022/.test(A.urteil(r, '9990001000417').text), 'Klartextzeile nennt die Befristung');
ok(A.angaben('209904', '31002', meta['31002'].instanzen[0], {}) === null, 'ohne Angaben zum Formatstand keine Auswahl');

// ---- Oberfläche ----------------------------------------------------------
(async () => {
  const browser = await chromium.launch();
  const fehler = [];
  const oeffne = async (seite, stand, pruefi) => {
    const page = await browser.newPage({ viewport: { width: 1300, height: 800 } });
    page.on('pageerror', e => fehler.push(`${seite}: ${e.message}`));
    await page.goto('file://' + path.join(ROOT, seite) + '?stand=' + stand);
    await page.selectOption('#pruefi', pruefi);
    await page.waitForSelector('#posListe input, #kopfFelder input');
    return page;
  };
  const knopf = (page, n) => page.locator('[data-code-knopf]').nth(n || 0);
  const feld = async (page, n) => '#' + await knopf(page, n).getAttribute('data-code-knopf');

  let page = await oeffne('Rechnungsstellung/INVOIC/index.html', STAND, '31002');
  let id = await feld(page);
  await knopf(page).click();
  ok(await page.locator('.edi-code-eintrag').count() === r.eintraege.length, 'INVOIC 31002: Blatt zeigt alle zulässigen Codes');
  const lage = await page.locator('.edi-code').boundingBox();
  ok(lage.y >= 0 && lage.x >= 0 && lage.y + lage.height <= 800 && lage.x + lage.width <= 1300, 'Blatt vollständig im Fenster');
  await page.keyboard.type('blindarbeit');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  ok(await page.inputValue(id) === '3-02-0-001' && /Blindarbeit 1/.test(await page.textContent(id + '_klartext')),
     'Suche, Pfeiltaste, Eingabetaste: Code übernommen, Klartext darunter');
  const art = await page.locator('.segblock', { has: page.locator(id) }).locator('select').inputValue();
  ok(art === 'Z09', 'Artikel-ID gewählt: DE7143 steht auf Z09');
  await knopf(page).click();
  await page.fill('.edi-code input', '1-08-1-AGS');
  await page.keyboard.press('Enter');
  await page.keyboard.type('09162000');
  ok(/^1-08-1-09162000/.test(await page.inputValue(id)), 'Bildungsvorschrift: Platzhalter ist markiert und wird überschrieben');
  await knopf(page).click();
  await page.keyboard.press('Escape');
  ok(await page.locator('.edi-code').count() === 0
     && await page.evaluate(() => document.activeElement.matches('[data-code-knopf]')), 'Esc schließt, Fokus zurück auf dem Knopf');
  await page.fill(id, '9990001000764');
  ok(/nicht zulässig/.test(await page.textContent(id + '_klartext')), 'Eingabe eines unzulässigen Codes wird gemeldet');
  await page.close();

  page = await oeffne('Bestellvorgang/ORDERS/index.html', STAND, '17134');
  const anzahl = await page.locator('[data-code-knopf]').count();
  for (let n = 0; n < anzahl; n++) { await knopf(page, n).click(); await page.keyboard.press('Enter'); }
  await page.evaluate(() => document.querySelectorAll('#kopfFelder input, #posListe input').forEach(el => {
    if (!el.value) el.value = /TT\.MM\.JJJJ/.test(el.placeholder) ? (/HH/.test(el.placeholder) ? '15.11.2026 00:00' : '15.11.2026') : '1';
  }));
  await page.evaluate(() => document.querySelectorAll('#posListe select').forEach(el => {
    if (!el.value && el.options.length > 1) el.selectedIndex = 1;
  }));
  await page.locator('button', { hasText: 'generieren' }).first().click();
  const nachricht = await page.evaluate(() => [...document.querySelectorAll('textarea')].map(t => t.value).join(''));
  ok(/PIA\+5\+9991\d{9}:Z11\+:V\d\d:Z16/.test(nachricht), 'ORDERS 17134: Messprodukt und Verwendungszweck stehen in der Nachricht');
  await page.close();

  page = await oeffne('Bestellvorgang/ORDERS/index.html', STAND, '17128');
  ok(/derzeit keinen Code/.test(await page.locator('#posListe').textContent()), 'ORDERS 17128: Kapitel ohne Codes — Hinweis statt Knopf');
  await page.close();

  page = await oeffne('Stammdaten/UTILMD/Strom/vollformular.html', STAND, '55001');
  id = await feld(page);
  await knopf(page).click();
  await page.locator('.edi-code-eintrag').nth(1).click();
  ok(/^9991\d{9}$/.test(await page.inputValue(id)), 'UTILMD-Vollformular 55001: Auswahl mit der Maus');
  await page.close();

  page = await oeffne('Rechnungsstellung/INVOIC/index.html', '202604', '31002');
  id = await feld(page);
  await knopf(page).click();
  await page.locator('.edi-code-eintrag').nth(0).click();
  ok(/^9990001\d{6}$/.test(await page.inputValue(id)), 'Formatstand 202604, INVOIC 31002: Auswahl mit der Maus');
  await page.close();
  await browser.close();
  ok(!fehler.length, 'keine Skriptfehler' + (fehler.length ? ': ' + fehler.join('; ') : ''));
  console.log(fails ? `CODEAUSWAHL: ${fails} FEHLER` : 'CODEAUSWAHL: ALLE TESTS OK');
  process.exit(fails ? 1 : 0);
})();
