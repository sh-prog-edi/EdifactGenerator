// test_marktabgleich_seiten.js — Generatorseiten nach dem Abgleich mit Marktnachrichten
// (14.12.2026). Die Testnachrichten selbst bleiben lokal; geprüft wird nur der Aufbau.
//
//   G1  PRI: C509 ist eine Gruppe 5125:5118:5375:5387:5284:6411. Der Generator schreibt
//       Basis und Einheit in dieselbe Gruppe („PRI+CAL::::1:H87“), nicht als eigene
//       Elemente; ohne Preis entsteht die Angabe, wenn das AHB den Preis nicht verlangt.
//   E1  LOC ohne Objekt-ID, wo das AHB keine führt (MSCONS 13006 „Messwert Storno“:
//       „LOC+172“). Die Formular-Meta markiert das ergänzte DE3225 als „ergaenzt“.
//
// Aufruf: node scripts/test_marktabgleich_seiten.js
'use strict';
const { chromium } = require('playwright');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const url = rel => 'file://' + path.join(ROOT, rel);
let fehler = 0, n = 0;
const ok = (b, text) => { n++; console.log((b ? '  OK  ' : ' FAIL ') + text); if (!b) fehler++; };

// Alle Felder plausibel befüllen (wie test_engine_pages.js)
async function befuelle(page) {
  // Alle sichtbaren Eingaben mit plausiblen Werten füllen, Selects: erste echte Option
  await page.evaluate(() => {
    const wert = (ph, label) => {
      const p = (ph || '') + ' ' + (label || '');
      if (/z\. B\. 8:3/.test(ph || '')) return '8:3';   // Vor-/Nachkommastellen (zwei DE7110)
      if (/MM\.JJJJ/.test(p) && !/TT/.test(p)) return '06.2026';
      if (/TT\.MM\.JJJJ HH:MM/.test(p)) return '15.06.2026 10:30';
      if (/TT\.MM\.JJJJ/.test(p)) return '15.06.2026';
      if (/HH:MM-HH:MM/.test(ph || '')) return '08:00-17:00';
      if (/ZZRB/.test(ph || '')) return '30TM';
      if (/^ *JJJJ *$/.test(ph || '')) return '2026';
      if (/^ *MM *$/.test(ph || '')) return '06';
      if (/IBAN/i.test(p)) return 'DE89370400440532013000';
      if (/BIC/i.test(p)) return 'MARKDEF1100';
      if (/E-Mail|Mail/i.test(p)) return 'mako@beispiel.de';
      if (/Prozent|rate/i.test(p)) return '19';
      if (/Betrag|Preis|Menge|satz/i.test(p)) return '100.00';
      if (/nummer|Referenz|ID\b|Id\b/i.test(p)) return 'REF001';
      return 'Testwert';
    };
    document.querySelectorAll('#kopfFelder input, #posListe input').forEach(el => {
      if (!el.value) {
        const lab = el.closest('.field');
        el.value = wert(el.placeholder, lab ? lab.textContent : '');
      }
    });
    document.querySelectorAll('#kopfFelder select, #posListe select').forEach(el => {
      if (el.multiple) {
        if (el.options.length) el.options[0].selected = true;
      } else {
        const o = Array.from(el.options).find(x => x.value);
        if (o) el.value = o.value;
      }
    });
  });
}

// Feld über die Bezeichnung „DE<nr>:“ in der Gruppe eines Segments finden und setzen
async function setze(page, de, wert, segmentText) {
  return page.evaluate(({ de, wert, segmentText }) => {
    const felder = Array.from(document.querySelectorAll('#kopfFelder .field, #posListe .field'));
    const f = felder.find(x => new RegExp('DE' + de + ':').test(x.textContent)
      && (!segmentText || (x.closest('[data-seg], .seg, fieldset, .gruppe') || document.body).textContent.includes(segmentText)));
    if (!f) return false;
    const el = f.querySelector('input, select');
    el.value = wert;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, { de, wert, segmentText });
}
async function erzeuge(page) {
  await page.evaluate(() => erzeuge());
  return page.evaluate(() => ({
    edi: document.getElementById('ediOut').value,
    err: document.getElementById('errorBox').style.display === 'block' ? document.getElementById('errorBox').textContent : '',
  }));
}
const segmente = (edi, tag) => edi.split(/'\s*/).filter(s => s.startsWith(tag + '+') || s === tag);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const jsFehler = [];
  page.on('pageerror', e => jsFehler.push(e.message));

  // ---- G1: QUOTES 15002 -------------------------------------------------------------
  await page.goto(url('Bestellvorgang/QUOTES/index.html?stand=202610'));
  await page.selectOption('#pruefi', '15002');
  await page.evaluate(() => onPruefi());
  await befuelle(page);
  await setze(page, '5118', '');
  const gesetzt = [await setze(page, '5284', '1'), await setze(page, '6411', 'H87')];
  let r = await erzeuge(page);
  let pri = segmente(r.edi, 'PRI');
  ok(gesetzt.every(Boolean) && pri.length === 1 && pri[0] === 'PRI+CAL::::1:H87',
    `QUOTES 15002 ohne Preis: ${pri.join(' ') || '(kein PRI)'} — erwartet PRI+CAL::::1:H87 ${r.err ? '| ' + r.err.slice(0, 80) : ''}`);
  await setze(page, '5118', '12.5');
  r = await erzeuge(page);
  pri = segmente(r.edi, 'PRI');
  ok(pri.length === 1 && pri[0] === 'PRI+CAL:12.5:::1:H87',
    `QUOTES 15002 mit Preis: ${pri.join(' ') || '(kein PRI)'} — erwartet PRI+CAL:12.5:::1:H87`);

  // ---- E1: MSCONS 13006 -------------------------------------------------------------
  await page.goto(url('Bewegungsdaten/MSCONS/index.html?stand=202610'));
  await page.selectOption('#pruefi', '13006');
  await page.evaluate(() => onPruefi());
  await befuelle(page);
  await setze(page, '3225', '');
  r = await erzeuge(page);
  const loc = segmente(r.edi, 'LOC');
  ok(loc.includes('LOC+172') && !/Objekt-ID \(DE3225\)/.test(r.err),
    `MSCONS 13006 ohne Objekt-ID: ${loc.join(' ') || '(kein LOC)'} ${r.err ? '| ' + r.err.slice(0, 80) : ''}`);

  ok(jsFehler.length === 0, `keine JS-Fehler (${jsFehler.slice(0, 2).join(' | ')})`);
  await browser.close();
  console.log(`\nMARKTABGLEICH-SEITEN: ${n - fehler}/${n}`);
  process.exit(fehler ? 1 : 0);
})();
