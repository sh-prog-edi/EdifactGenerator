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
  // Fachaudit 3: Die UTILMD-Maske bietet auch Gruppen an, deren „Muss“ nur einen Hinweis oder eine
  // Wiederholbarkeit trägt; bliebe eine Gruppe ohne Feld, verweist sie auf das Vollformular.
  const maske = async pid => page.evaluate(p => {
    document.getElementById('prufId').value = p; renderForm(); generateEdifact();
    return { gruppen: [...document.querySelectorAll('.pflichtgruppe h4')].map(h => h.textContent).join(' | '),
             link: (document.querySelector('#errorBox a[href^="vollformular.html"]') || { href: '' }).href };
  }, pid);
  await page.goto('file://' + path.join(ROOT, 'Stammdaten/UTILMD/Strom/index.html') + '?stand=202610', { waitUntil: 'load' });
  for (const [pid, gruppe] of [['55001', 'NAD+Z04'], ['55062', 'SEQ+Z22'], ['55043', 'NAD+Z07']]) {
    const m = await maske(pid);
    ok(m.gruppen.includes(gruppe), `UTILMD-Maske ${pid}: Felder für ${gruppe}`);
  }
  await page.evaluate(() => {        // Rückfall: Der Validator nennt eine Stelle, zu der die Maske nichts kennt
    const pruefe = AhbValidator.validiere;
    AhbValidator.validiere = (...a) => { const r = pruefe(...a); r.fehlendeStellen.push({ inst: {}, text: 'XYZ', gruppe: true }); return r; };
  });
  const { link } = await maske('55126');
  ok(/stand=202610#antwort=/.test(link), 'UTILMD-Maske 55126: Verweis auf das Vollformular');
  await page.goto(link, { waitUntil: 'load' });
  ok(await page.evaluate(() => document.getElementById('pruefi').value) === '55126', 'Vollformular öffnet mit derselben Prüf-ID');
  // Beispiel-MP-IDs passend zur Sparte auch ohne UNB-Angabe im AHB
  for (const [seite, pid, soll] of [['Stammdaten/UTILMD/Gas/vollformular.html', '44001', '98 98'], ['Bestellvorgang/ORDERS/index.html', '17103', '98 98'],
    ['Bestellvorgang/ORDERS/index.html', '17001', '99 99'], ['Stammdaten/UTILMD/Strom/vollformular.html', '55194', '99 98']]) {
    await page.goto('file://' + path.join(ROOT, seite) + '?stand=202610', { waitUntil: 'load' });
    const ist = await page.evaluate(p => { const e = document.getElementById('pruefi'); e.value = p; e.onchange();
      return ['absender', 'empfaenger'].map(id => document.getElementById(id).value.slice(0, 2)).join(' '); }, pid);
    ok(ist === soll, `${pid}: Beispiel-MP-IDs ${soll} (ist ${ist})`);
  }
  await browser.close();
  console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
  process.exit(fails ? 1 : 0);
})();
