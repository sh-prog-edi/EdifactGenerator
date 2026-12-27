// test_servicenachrichten.js — Regression zum Fachaudit 3 (F3-27, F3-28, F3-38):
//   - CONTRL: je Ebene (UCI, UCM, UCS, UCD) nur die Fehlercodes des AHB, DE0085 dort, wo der
//     Fehler liegt; der Validator meldet Codes auf der falschen Ebene.
//   - APERAK: Anerkennungsmeldung nur in der Sparte Strom.
//   - Auf eine APERAK folgt in der Sparte Gas eine CONTRL, nie eine APERAK.
// Aufruf: node scripts/test_servicenachrichten.js
const { chromium } = require('playwright');
const path = require('path');
const { contrlAhb } = require('../_engine/daten/contrl-ahb.js');

const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const kopf = (vs, ve, unh) => `UNA:+.? 'UNB+UNOC:3+${vs}+${ve}+261226:1200+REF1++++++1'UNH+1+${unh}'`;
const GAS = ['9800000000001:502', '9800000000002:502'], STROM = ['9900000000001:500', '9900000000002:500'];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ timezoneId: 'Europe/Berlin' }), val = await browser.newPage({ timezoneId: 'Europe/Berlin' });
  const jsFehler = [];
  [page, val].forEach(p => p.on('pageerror', e => jsFehler.push(e.message)));
  await val.goto('file://' + path.join(ROOT, 'validator.html'));
  const pruefe = async edi => {
    await val.evaluate(t => { document.getElementById('ampel').textContent = ''; document.getElementById('eingabe').value = t; starte(); }, edi);
    await val.waitForFunction(() => document.getElementById('ampel').textContent.trim());
    return val.evaluate(() => ({ ampel: document.getElementById('ampel').textContent, text: document.getElementById('segmentListe').innerText + document.getElementById('globalMeldungen').innerText,
      links: [...document.querySelectorAll('#antwortListe a')].map(a => a.textContent.trim()), antwort: document.getElementById('antwortListe').innerText }));
  };

  for (const stand of ['202604', '202610']) {
    await page.goto('file://' + path.join(ROOT, 'Servicenachrichten/CONTRL/index.html') + '?stand=' + stand);
    const alle = await page.evaluate(() => {
      const $ = id => document.getElementById(id), aus = [];
      const werte = id => [...$(id).options].map(o => o.value).filter(Boolean);
      const erzeuge = (ebene, code) => { $('ediOut').value = ''; generateContrl(); aus.push({ ebene, code, edi: $('ediOut').value, err: $('errorBox').innerText }); };
      $('refDar').value = 'DAR1';
      $('usecase').value = 'fehlerdatei'; onUsecase(); $('uciSegment').value = 'UNB';
      werte('uciFehler').forEach(c => { $('uciFehler').value = c; erzeuge('UCI', c); });
      $('usecase').value = 'fehlernachricht'; onUsecase();
      Object.entries({ ref: '1', ver: 'D:11A:UN:S2.2', pos: '7', depos: '2' }).forEach(([f, w]) => { $(`ucm1_${f}`).value = w; });
      werte('ucm1_ebene').forEach(e => { $('ucm1_ebene').value = e; onEbene(1); werte('ucm1_fehler').forEach(c => { $('ucm1_fehler').value = c; erzeuge(e, c); }); });
      return aus;
    });
    for (const [pfad, ebene] of [['UCI', 'UCI'], ['SG1 UCM', 'UCM'], ['SG2 UCS', 'UCS'], ['SG2 UCD', 'UCD']]) {
      const soll = contrlAhb.codes[pfad]['0085'].map(c => c[0]).join(), da = alle.filter(x => x.ebene === ebene);
      ok(da.map(x => x.code).join() === soll, `${stand} ${ebene}: genau die Codes des AHB (${soll})`);
      const orte = { UCI: /UCI\+[^']*\+4\+\d+\+UNB'/, UCM: /UCM\+[^']*\+4\+\d+\+UNH(\+2)?'(?!\s*UCS)/, UCS: /UCM\+[^+]*\+[^+]*\+4'\s*UCS\+7\+\d+'(?!\s*UCD)/, UCD: /UCM\+[^+]*\+[^+]*\+4'\s*UCS\+7'\s*UCD\+\d+\+2'/ };
      ok(da.every(x => orte[ebene].test(x.edi)), `${stand} ${ebene}: DE0085 steht auf dieser Ebene (${(da.find(x => !orte[ebene].test(x.edi)) || {}).err || 'ok'})`);
      const schlecht = [];
      for (const x of da) if (!/fehlerfrei/.test((await pruefe(x.edi)).ampel)) schlecht.push(x.code);
      ok(!schlecht.length, `${stand} ${ebene}: Validator ohne Fehler ${schlecht.join()}`);
    }
    // Falsche Ebene
    const contrl = rest => kopf(...GAS, 'CONTRL:D:3:UN:2.0b') + `UCI+DAR1+9800000000002:502+9800000000001:502+4'${rest}UNT+${3 + (rest.match(/'/g) || []).length}+1'UNZ+1+REF1'`;
    const faelle = { 'UCM DE0085 ohne UNH/UNT': "UCM+1+UTILMD:D:11A:UN:S2.2+4+12'UCS+7+13'", 'UCS trotz UCM DE0013': "UCM+1+UTILMD:D:11A:UN:S2.2+4+12+UNH'UCS+7+13'",
      'UCM allein': "UCM+1+UTILMD:D:11A:UN:S2.2+4'", 'UCS ohne Code': "UCM+1+UTILMD:D:11A:UN:S2.2+4'UCS+7'" };
    for (const [name, rest] of Object.entries(faelle))
      ok(/Fehlerebene (falsch|unklar)/.test((await pruefe(contrl(rest))).text), `${stand} Validator meldet: ${name}`);
  }

  // APERAK
  const aperak = (m, unh, stelle) => kopf(...m, unh) + `BGM+313+AP1'DTM+137:202612261200?+00:303'RFF+ACE:DAR1'DTM+171:202612261100?+00:303'NAD+MS+${m[0].slice(0, 13)}::${stelle}'NAD+MR+${m[1].slice(0, 13)}::${stelle}'ERC+Z19'RFF+ACW:1'RFF+AGO:B1'UNT+11+1'UNZ+1+REF1'`;
  for (const unh of ['APERAK:D:07B:UN:2.1i', 'APERAK:D:07B:UN:2.2']) {
    const g = await pruefe(aperak(GAS, unh, '332')), s = await pruefe(aperak(STROM, unh, '293'));
    ok(g.links.some(l => /CONTRL – Empfangsbestätigung/.test(l)) && !g.links.some(l => /APERAK/.test(l)), `Gas-${unh.slice(-4)}: CONTRL angeboten, keine APERAK`);
    ok(!s.links.length && /nur am Gasmarkt/.test(s.antwort), `Strom-${unh.slice(-4)} ohne Fehler: weder CONTRL noch APERAK`);
  }
  const quelle = (m, stelle) => kopf(...m, 'MSCONS:D:04B:UN:2.4c') + `BGM+7+D1+9'DTM+137:202612261200?+00:303'RFF+Z13:13002'NAD+MS+${m[0].slice(0, 13)}::${stelle}'NAD+MR+${m[1].slice(0, 13)}::${stelle}'UNT+7+1'UNZ+1+REF1'`;
  const mg = await pruefe(quelle(GAS, '332')), ms = await pruefe(quelle(STROM, '293'));
  ok(!mg.links.some(l => /Anerkennung/.test(l)) && mg.links.some(l => /BGM 313/.test(l)), 'MSCONS Gas: nur die Verarbeitbarkeitsfehlermeldung');
  ok(ms.links.some(l => /Anerkennung/.test(l)), 'MSCONS Strom: Anerkennungsmeldung weiterhin angeboten');
  await page.goto('file://' + path.join(ROOT, 'Servicenachrichten/APERAK/index.html') + '?stand=202610');
  const seite = await page.evaluate(() => {
    const $ = id => document.getElementById(id);
    Object.entries({ usecase: 'anerkennung', docnum: 'A1', refAce: 'D1', refAgo: 'B1', refDatum: '01.12.2026 10:00', refTyp: 'MSCONS' }).forEach(([k, w]) => { $(k).value = w; });
    return ['98', '99'].map(p => { $('absender').value = p + '00000000002'; $('empfaenger').value = p + '00000000001'; $('ediOut').value = ''; generateAperak(); return [$('ediOut').value, $('errorBox').innerText]; });
  });
  ok(!seite[0][0] && /nur in der Sparte Strom/.test(seite[0][1]) && /BGM\+312/.test(seite[1][0]), 'APERAK-Seite: Anerkennungsmeldung für Gas gesperrt, für Strom erzeugt');
  ok(!jsFehler.length, `keine Skriptfehler (${jsFehler.slice(0, 3).join('; ')})`);
  await browser.close();
  console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
  process.exit(fails ? 1 : 0);
})();
