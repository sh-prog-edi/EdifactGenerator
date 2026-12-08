// test_proto_schluessel.js — Werte wie „toString", „__proto__" oder „constructor" aus
// fremden Nachrichten bringen die Auswertung nicht zum Absturz, und kein altes Ergebnis
// bleibt stehen (Sicherheitsaudit SEC-03, 07.12.2026).
//
// Vorher: Nachschlagetabellen waren normale Objektliterale. DTM-Format „toString"
// lieferte Object.prototype.toString statt undefined, „.test" warf eine Ausnahme, die
// niemand abfing — der Validator zeigte weiter „fehlerfrei" einer anderen Nachricht,
// der Ablehnungs-Abgleich blieb bis zum Neuladen kaputt.
// Aufruf: node scripts/test_proto_schluessel.js
const { chromium } = require('playwright');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { ladeGenerator } = require('../_engine/tests/harness');

const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const BOESE = ['toString', '__proto__', 'constructor', 'hasOwnProperty', 'valueOf'];

// ---- 1. Validator (Node): kein Wurf, Object.prototype unverändert ------------------
const G = ladeGenerator(path.join(ROOT, '_engine'), path.join(ROOT, '202610/Stammdaten/UTILMD/Strom'),
                        { fixedNow: Date.UTC(2026, 9, 1, 8, 0, 0) });
const basis = G.generiere('55001').replace(/\n/g, '');
for (const w of BOESE) {
  const varianten = [
    basis.replace(/DTM\+137:(\d+)\?\+00:303/, `DTM+137:$1?+00:${w}`),   // Formatcode DE2379
    basis.replace(/STS\+7\+\+/, `STS+${w}++`),                          // Qualifier
    basis.replace(/IDE\+24\+/, `${w}+24+`),                              // Segmentname
  ];
  let geworfen = null;
  varianten.forEach(m => { try { G.validiere(m, '55001'); } catch (e) { geworfen = e.message; } });
  ok(!geworfen, `Validator mit „${w}" als Formatcode/Qualifier/Segmentname wirft nicht${geworfen ? ' — ' + geworfen : ''}`);
}
ok(Object.keys(Object.prototype).length === 0 && ({}).toString === Object.prototype.toString,
   'Object.prototype unverändert');
{
  const r = G.validiere(basis.replace(/DTM\+137:(\d+)\?\+00:303/, 'DTM+137:$1?+00:toString'), '55001');
  ok(r.findings.some(f => f.seg === 'DTM'), 'unbekannter Formatcode „toString" wird als Befund gemeldet');
}

// ---- 2./3. Browser: keine stehengebliebenen Ergebnisse --------------------------------
const quelle = fs.readFileSync(path.join(__dirname, 'test_ablehnung_abgleich.js'), 'utf8');
const ctx = {}; vm.createContext(ctx);
quelle.split(/\n(?=const )/).filter(b => /^const (KAPUTT|CONTRL_TREFFER|CONTRL_OK) =/.test(b))
  .forEach(b => vm.runInContext(b.replace(/^const /, 'globalThis.').split(/;\s*\n/)[0] + ';', ctx));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const fehlerSeite = [];
  page.on('pageerror', e => fehlerSeite.push(e.message));

  // Validator: erst eine Nachricht, dann eine präparierte mit anderer BGM-Nummer
  await page.goto('file://' + path.join(ROOT, 'validator.html'));
  const lauf = edi => page.evaluate(async e => {
    document.getElementById('eingabe').value = e; await starte();
    return { ampel: document.getElementById('ampel').innerText,
             liste: document.getElementById('segmentListe').innerText,
             global: document.getElementById('globalMeldungen').innerText };
  }, edi);
  await lauf(basis);
  const boese = basis.replace(/DTM\+137:(\d+)\?\+00:303/, 'DTM+137:$1?+00:toString')
                     .replace(/BGM\+E01\+[^+']*/, 'BGM+E01+GANZANDERE');
  const r = await lauf(boese);
  ok(/GANZANDERE/.test(r.liste) || /abgebrochen/.test(r.global),
     'Validator zeigt die NEUE Nachricht (oder „abgebrochen"), nicht das alte Ergebnis');
  ok(!/fehlerfrei/.test(r.ampel), 'präparierte Nachricht wird nicht als „fehlerfrei" angezeigt');

  // Ablehnungs-Abgleich: CONTRL mit UCD+toString, danach eine gültige CONTRL
  await page.goto('file://' + path.join(ROOT, 'ablehnung-abgleich.html'));
  const abgleich = (l, rr) => page.evaluate(async ([l, rr]) => {
    document.getElementById('eingabeLinks').value = l; document.getElementById('eingabeRechts').value = rr;
    await pruefeAlles();
    return document.getElementById('rechtsErgebnis').innerText.replace(/\s+/g, ' ');
  }, [l, rr]);
  await abgleich(ctx.KAPUTT, ctx.CONTRL_TREFFER.replace('UCD+13+', 'UCD+toString+'));
  const danach = await abgleich(ctx.KAPUTT, ctx.CONTRL_OK);
  ok(/angenommen/.test(danach), 'Ablehnungs-Abgleich wertet danach eine gültige CONTRL wieder aus');
  ok(fehlerSeite.length === 0, 'keine unbehandelten Seitenfehler' + (fehlerSeite.length ? ': ' + fehlerSeite[0] : ''));

  await browser.close();
  console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
  process.exit(fails ? 1 : 0);
})();
