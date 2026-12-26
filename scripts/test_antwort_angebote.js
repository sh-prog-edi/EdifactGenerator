// test_antwort_angebote.js — „Antwort erzeugen“ im Validator: Angebote nach Sparte, Vorzeichen des
// Überweisungsbetrags, Verweise auf eine IFTSTA, Antwort ohne Positionsteil (Fachaudit 3: F3-10, F3-13, F3-21, F3-26).
// Aufruf: node scripts/test_antwort_angebote.js
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const nachricht = (kennung, mp, rest) => {
  const [unb, nad] = mp === '98' ? ['502', '332'] : ['500', '293'];
  return `UNA:+.? 'UNB+UNOC:3+${mp}00000000001:${unb}+${mp}00000000002:${unb}+261226:1000+1'UNH+1+${kennung}'${rest[0]}'DTM+137:202612260900?+00:303'`
    + `NAD+MS+${mp}00000000001::${nad}'NAD+MR+${mp}00000000002::${nad}'${rest[1]}'UNT+9+1'UNZ+1+1'`;
};
const REMADV = 'REMADV:D:05A:UN:2.9e', INVOIC = 'INVOIC:D:06A:UN:2.8e';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', e => ok(false, 'JS-Fehler ' + e.message));
  await page.goto('file://' + path.join(ROOT, 'validator.html'), { waitUntil: 'load' });
  const links = text => page.evaluate(async t => {
    document.getElementById('eingabe').value = t;
    document.getElementById('antwortListe').innerHTML = '';
    await starte();
    return [...document.querySelectorAll('#antwortListe a')].map(a => a.href);
  }, text);
  const pid = l => (JSON.parse(decodeURIComponent((/#antwort=(.*)$/.exec(l) || [0, '{}'])[1])) || {}).pruefi;
  const felder = async href => {
    const seite = await browser.newPage();
    seite.on('pageerror', e => ok(false, 'JS-Fehler ' + e.message));
    await seite.goto(href, { waitUntil: 'load', timeout: 15000 });
    const f = await seite.evaluate(() => [...document.querySelectorAll('#kopfFelder input, #posListe input')].filter(e => e.value)
      .map(e => [(e.closest('.segblock').querySelector('h3') || {}).textContent || '', e.value]));
    await seite.close();
    return f;
  };
  const wert = (f, teil) => (f.find(([t]) => t.includes(teil)) || [])[1];

  // F3-26: 33003/33004 nur Strom, 33002 zu 31001-31003 nur Gas, zu 31009 nie
  const rechnung = (mp, pruefi, bgm = '380') => nachricht(INVOIC, mp, [`BGM+${bgm}+RE1`, `RFF+Z13:${pruefi}'UNS+S'MOA+77:33'MOA+9:33`]);
  for (const [mp, pruefi, soll] of [['99', '31001', '33001 33003 33004'], ['98', '31001', '33001 33002'], ['99', '31009', '33001 33003 33004'],
    ['99', '31005', '33001 33002'], ['98', '31011', '33001 33002'], ['99', '31004', '33001 33002']]) {
    const ist = (await links(rechnung(mp, pruefi))).map(pid).filter(p => /^330/.test(p)).sort().join(' ');
    ok(ist === soll, `${pruefi} ${mp === '98' ? 'Gas' : 'Strom'}: ${soll}${ist === soll ? '' : ` (ist ${ist})`}`);
  }
  const werte = mp => links(nachricht('ORDERS:D:09B:UN:1.4c', mp, ['BGM+7+ANFRAGE1', "RFF+Z13:17102'UNS+S"]));
  ok(!(await werte('99')).map(pid).includes('13008') && (await werte('98')).map(pid).includes('13008'), '17102 → 13008 (Lastgang Gas) nur in der Sparte Gas');

  // F3-10: selbst ausgestellte Rechnung → negativer Überweisungsbetrag, sonst unverändert
  for (const [bgm, soll] of [['380', '33'], ['457', '33'], ['389', '-33'], ['Z25', '-33']]) {
    const f = await felder((await links(rechnung('99', '31006', bgm))).find(l => pid(l) === '33001'));
    ok(wert(f, 'Geforderter Rechnungsbetrag') === '33' && wert(f, 'Überweisungsbetrag') === soll && wert(f, 'Summenbetrag') === soll, `BGM+${bgm}: Überweisungsbetrag ${soll}`);
  }
  const befunde = (doc, betrag) => page.evaluate(async t => {
    document.getElementById('eingabe').value = t; await starte();
    return document.getElementById('segmentListe').textContent.includes('ist der Betrag aus MOA+9');
  }, nachricht(REMADV, '99', ['BGM+481+AV1', `RFF+Z13:33001'CUX+2:EUR:11'DOC+${doc}+RE1'MOA+9:33'MOA+12:${betrag}'DTM+137:202612260900?+00:303'UNS+S'MOA+12:${betrag}`]));
  for (const [doc, betrag, soll] of [['380', '33', false], ['380', '-33', true], ['389', '-33', false], ['389', '-33.00', false], ['Z25', '33', true], ['389', '0', true]])
    ok(await befunde(doc, betrag) === soll, `Validator: DOC+${doc}, MOA+9:33, MOA+12:${betrag} ${soll ? 'wird gemeldet' : 'ist richtig'}`);

  // F3-13: RFF+ACW aus BGM DE1004, RFF+ADY aus CNI DE1490
  const status = await links(nachricht('IFTSTA:D:18A:UN:2.1', '98', ['BGM+Z10+MELDUNG1', "CNI+7'STS+Z20++Z01'RFF+Z13:21009"]));
  const f = await felder(status.find(l => pid(l) === '21011'));
  ok(wert(f, 'Referenz Nachrichtennummer') === 'MELDUNG1' && wert(f, 'Referenz Vorgangsnummer') === '7', '21009 → 21011: Nachrichtennummer und Vorgangsnummer');

  // F3-21: Ziel ohne Positionsteil — die Seite blieb hängen
  const angebot = await links(nachricht('QUOTES:D:10A:UN:1.3b', '99', ['BGM+Z29+ANGEBOT1', "RFF+Z13:15002'LIN+1++9990001000649:Z01'UNS+S"]));
  ok(wert(await felder(angebot.find(l => pid(l) === '17005')), 'Angebotsnummer') === 'ANGEBOT1', '15002 → 17005: Formular öffnet mit der Angebotsnummer');

  await browser.close();
  console.log(fails ? `\n${fails} FEHLER` : '\nANTWORT-ANGEBOTE: alle OK');
  process.exit(fails ? 1 : 0);
})();
