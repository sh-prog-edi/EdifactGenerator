// test_seiten_pflichtgruppen.js — Regression: Die Generatorseiten (Vollformular über die
// zentrale Engine) lassen keine AHB-Pflichtsegmente stillschweigend weg.
//
// Anlass (06.12.2026): Nach der Ketten-Aktivierung im Validator wurden alle Prüf-IDs aller
// Engine-Seiten befüllt, erzeugt und gegengeprüft (scripts/analyse_seiten_pflichtgruppen.js).
// Gefunden und behoben wurden drei Lücken der Engine:
//   - COMDIS 29001/29002: CTA/COM (Ansprechpartner) fehlten — der Gruppenstatus „Muss"
//     steht am NAD+MS, nicht am CTA.
//   - MSCONS 13006 (Storno, ohne Positionsgruppe): „UNS+S" statt „UNS+D".
//   - UTILMD: CAV ohne DE7111 (nur Wert im DE7110, z. B. Gas „Zählergröße") fielen weg.
// Aufruf: node scripts/test_seiten_pflichtgruppen.js
const { chromium } = require('playwright');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };

async function erzeuge(page, seite, pruefi, stand) {
  await page.goto('file://' + path.join(ROOT, seite) + '?stand=' + stand);
  await page.selectOption('#pruefi', pruefi);
  await page.evaluate(() => onPruefi());
  // Pflichtfelder mit einfachen Werten füllen (wie test_engine_pages.js, verkürzt)
  await page.evaluate(() => {
    document.querySelectorAll('#kopfFelder input, #posListe input').forEach(el => {
      if (el.value) return;
      const p = (el.placeholder || '') + ' ' + ((el.closest('.field') || {}).textContent || '');
      el.value = /z\. B\. 8:3/.test(p) ? '8:3'
        : /TT\.MM\.JJJJ HH:MM/.test(p) ? '15.06.2026 00:00'
        : /TT\.MM\.JJJJ/.test(p) ? '15.06.2026'
        : /Betrag|Preis|Menge|satz/i.test(p) ? '100.00' : 'REF001';
    });
    document.querySelectorAll('#kopfFelder select, #posListe select').forEach(el => {
      if (el.multiple) { if (el.options.length) el.options[0].selected = true; return; }
      const o = Array.from(el.options).find(x => x.value); if (o) el.value = o.value;
    });
  });
  await page.evaluate(() => erzeuge());
  return page.evaluate(() => document.getElementById('ediOut').value.split('\n').filter(Boolean));
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const stand of ['202604', '202610']) {
    const comdis = await erzeuge(page, 'Rechnungsstellung/COMDIS/index.html', '29001', stand);
    const iMs = comdis.findIndex(z => /^NAD\+MS\+/.test(z));
    ok(/^CTA\+IC\+/.test(comdis[iMs + 1] || '') && /^COM\+/.test(comdis[iMs + 2] || ''),
       `${stand} COMDIS 29001: CTA+IC und COM direkt nach NAD+MS`);

    const mscons = await erzeuge(page, 'Bewegungsdaten/MSCONS/index.html', '13006', stand);
    ok(mscons.includes("UNS+D'") && !mscons.includes("UNS+S'"), `${stand} MSCONS 13006: UNS+D (Storno ohne Positionen)`);
    const iUns = mscons.indexOf("UNS+D'");
    ok(iUns > 0 && mscons.slice(iUns + 1).some(z => /^NAD\+DP/.test(z)), `${stand} MSCONS 13006: NAD+DP nach dem UNS+D`);

    const gas = await erzeuge(page, 'Stammdaten/UTILMD/Gas/vollformular.html', '44043', stand);
    const iE13 = gas.findIndex(z => z === "CCI+++E13'");
    ok(gas.includes("CAV+:::8:3'"), `${stand} UTILMD Gas 44043: Vor- und Nachkommastellen als zwei DE7110 (CAV+:::8:3)`);
    ok(iE13 >= 0 && gas.slice(iE13 + 1, iE13 + 4).some(z => /^CAV\+:::G\d/.test(z)),
       `${stand} UTILMD Gas 44043: CAV „Zählergröße" (nur DE7110) unter CCI+++E13`);
  }
  await browser.close();
  console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
  process.exit(fails ? 1 : 0);
})();
