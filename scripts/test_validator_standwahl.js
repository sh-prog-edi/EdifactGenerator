// test_validator_standwahl.js — validator.html: Formatstand nach Nachrichtendatum
// (Fachaudit 21.12.2026, M-02).
//
// Bei gleicher UNH-Kennung in beiden Formatständen (hier UTILTS 1.1e) gilt der Stand, dessen
// Geltungsbeginn am Nachrichtendatum (DTM+137, deutsche Zeit) erreicht ist. UTILTS 25004
// führt CTA/COM in SG2 nur in FV2604; ab FV2610 sind sie entfallen. Bisher wählte der
// Validator den Stand mit den wenigsten Fehlern und meldete CTA/COM in einer Nachricht vom
// Dezember 2026 nicht. Synthetische Nachricht.
const { chromium } = require('playwright');
const ROOT = require('path').join(__dirname, '..');

const nachricht = dtm137 =>
  "UNA:+.? 'UNB+UNOC:3+9900000000001:500+9900000000002:500+261221:0912+TEST1++++++1'" +
  "UNH+TEST1+UTILTS:D:18A:UN:1.1e'BGM+Z60+TEST1'DTM+137:" + dtm137 + "?+00:303'" +
  "NAD+MS+9900000000001::293'CTA+IC+:Ansprechpartner'COM+mako@beispiel.de:EM'" +
  "NAD+MR+9900000000002::293'IDE+24+VG1'DTM+157:202609302200?+00:303'" +
  "DTM+293:20260930220000?+00:304'STS+Z36+Z45'RFF+Z13:25004'SEQ+Z42'" +
  "UNT+14+TEST1'UNZ+1+TEST1'";

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const jsFehler = [];
  page.on('pageerror', e => jsFehler.push(e.message));
  await page.goto('file://' + ROOT + '/validator.html', { waitUntil: 'load' });
  let fails = 0;
  const pruefe = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
  const lauf = t => page.evaluate(async t => {
    const r = await pruefeEinText(t);
    const m = [];
    for (const z of r.res.zeilen) for (const x of z.meldungen) m.push(z.tag + ': ' + (typeof x === 'string' ? x : x.msg));
    return { stand: r.e.stand, erk: r.erkennungHtml, m };
  }, t);

  let r = await lauf(nachricht('202612210912'));
  pruefe(r.stand === '202610', `Nachricht vom 21.12.2026: Stand 202610 (ist ${r.stand})`);
  pruefe(/gültig am Nachrichtendatum 21\.12\.2026/.test(r.erk), 'Erkennung nennt die Stand-Wahl nach Nachrichtendatum');
  pruefe(r.m.some(x => /^CTA: .*nicht vorgesehen/.test(x)) && r.m.some(x => /^COM: .*nicht vorgesehen/.test(x)),
    'FV2610: CTA/COM in 25004 als nicht vorgesehen gemeldet');

  r = await lauf(nachricht('202608010800'));
  pruefe(r.stand === '202604', `Nachricht vom 01.08.2026: Stand 202604 (ist ${r.stand})`);
  pruefe(!r.m.some(x => /^(CTA|COM): .*nicht vorgesehen/.test(x)), 'FV2604: CTA/COM in 25004 zulässig');

  // Grenze: 30.09.2026 22:00 UTC = 01.10.2026 00:00 deutscher Zeit (MESZ)
  r = await lauf(nachricht('202609302200'));
  pruefe(r.stand === '202610', `30.09.2026 22:00 UTC (= 01.10. 00:00 MESZ): Stand 202610 (ist ${r.stand})`);
  r = await lauf(nachricht('202609302159'));
  pruefe(r.stand === '202604', `30.09.2026 21:59 UTC: Stand 202604 (ist ${r.stand})`);

  pruefe(jsFehler.length === 0, 'keine JS-Fehler (' + jsFehler.join(' | ') + ')');
  await browser.close();
  console.log('\nVALIDATOR-STANDWAHL: ' + (fails ? fails + ' FAIL' : 'alle OK'));
  process.exit(fails ? 1 : 0);
})();
