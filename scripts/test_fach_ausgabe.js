// test_fach_ausgabe.js — fachliche Ausgabe-Regeln der Generatorseiten (Fachaudit 21.12.2026).
//
//  F2-07 Hinweis Tagesgrenze ([UB1]/[UB2]) an Datum-/Uhrzeitfeldern.
//  F2-05 Format nach Unterscheider-DE (PIA DE7143, PRI DE5387).
//  F2-04 UTILMD Gas 44001/44016: IMD+Z36 mit DE7009.
//  F2-03 IFTSTA 21025: DE1131 E_0286 nur mit EBD-Antwortcode.
//  F2-01 Formular: Feldformat auch bei mehreren Qualifier-Codes und STS/PRI/QTY …
//  F2-02 DVGW-MP-ID (98…) mit Codevergabestelle 502/332.
//  N-01  Formular: qualifierbezogenes MIG-Feldformat (Hinweis + maxlength).
//  N-02  MSCONS Gas: Beispiel-MP-IDs passend zur Codevergabestelle des UNB (14/502).
//  H-01  MSCONS: UNS+D steht an seiner AHB-Stelle — direkt nach dem Kopf (SG1/SG2) und VOR
//        SG5 NAD+DP / SG6 LOC / SG7 RFF / SG8 CCI, nicht erst vor den Positionen (SG9 LIN).
//  H-02  Datumsformat 304 (CCYYMMDDHHMMSSZZZ) mit Sekunden: IFTSTA DTM+334,
//        UTILTS / MSCONS DTM+293.
//  M-03  CONTRL „Syntaxfehlermeldung in der Nachricht": UCI DE0083 = 4 (AHB CONTRL 1.0).
//  M-04  Pflicht-Datenelemente, die der Segmentbau bisher wegließ: RFF DE1056 (PARTIN,
//        QUOTES 15001), FTX DE4441/DE1131 (ORDERS 17133/17211, UTILTS 25010), LOC DE3223
//        (MSCONS 13005), LIN C212 (INVOIC 31002, QUOTES 15002), UTILMD CCI+Z23 „:LAND:293",
//        CCI+Z19/Z20 mit DE7037 (55071), FTX DE4441 (55077).
//  M-06  UTILMD 55001: kein RFF+Z60 (gehört laut AHB zur Bestätigung 55002).
//  M-07  PARTIN DTM+Z36…Z41 (Format 501 HHMMHHMM): ohne Zonenanhang.
//
// Alle Felder werden formatgerecht befüllt (Datum mit Uhrzeit = Tagesbeginn), erzeugt und
// die Segmentfolge bzw. die Werte geprüft. Ausschließlich synthetische Daten.
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..');

async function befuelle(page) {
  await page.evaluate(() => {
    const wert = el => {
      const feld = el.closest('.field'); const lab = feld ? feld.textContent : '';
      const ph = el.placeholder || '';
      const de = (lab.match(/DE(\d{4})/) || [])[1] || '';
      const mig = ((feld && feld.querySelector('.mighint')) || {}).textContent || '';
      if (/z\. B\. 8:3/.test(ph)) return '8:3';
      if (/MM\.JJJJ/.test(ph) && !/TT/.test(ph)) return '10.2026';
      if (/TT\.MM\.JJJJ HH:MM/.test(ph)) return '01.10.2026 00:00';
      if (/TT\.MM\.JJJJ/.test(ph)) return '01.10.2026';
      if (/HH:MM-HH:MM/.test(ph)) return '08:00-17:00';
      if (/ZZRB/.test(ph)) return '30TM';
      if (/^ *JJJJ *$/.test(ph)) return '2026';
      if (/^ *MM *$/.test(ph)) return '06';
      if (de === '3207') return 'DE';
      if (/E-Mail|Mail/i.test(lab)) return 'mako@beispiel.de';
      const m = mig.match(/\b(an|a|n)(\.\.)?(\d+)/);
      if (m) {
        const n = parseInt(m[3], 10);
        const len = m[2] ? Math.min(n, 5) : n;
        return (m[1] === 'n' ? '1' : 'A').repeat(len);
      }
      return 'TEXT';
    };
    document.querySelectorAll('#kopfFelder input, #posListe input').forEach(el => { if (!el.value) el.value = wert(el); });
    document.querySelectorAll('#kopfFelder select, #posListe select').forEach(el => {
      if (el.multiple) { if (el.options.length) el.options[0].selected = true; }
      else { const o = Array.from(el.options).find(x => x.value); if (o) el.value = o.value; }
    });
  });
}

async function erzeugeAlle(page, rel) {
  await page.goto('file://' + path.join(ROOT, rel), { waitUntil: 'load' });
  const pruefis = await page.evaluate(() => Array.from(document.getElementById('pruefi').options).map(o => o.value));
  const erg = [];
  for (const p of pruefis) {
    await page.selectOption('#pruefi', p);
    await page.evaluate(() => onPruefi());
    await befuelle(page);
    await page.evaluate(() => erzeuge());
    const edi = await page.evaluate(() => document.getElementById('ediOut').value);
    erg.push({ p, zeilen: edi.split('\n').filter(Boolean) });
  }
  return erg;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const jsFehler = [];
  page.on('pageerror', e => jsFehler.push(e.message));
  let fails = 0;
  const pruefe = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };

  for (const stand of ['202604', '202610']) {
    // H-01: Zwischen UNH und UNS+D nur Kopfsegmente (BGM, DTM, SG1 RFF, SG2 NAD+MS/MR, SG4 CTA/COM)
    const ms = await erzeugeAlle(page, `Bewegungsdaten/MSCONS/index.html?stand=${stand}`);
    const falsch = [];
    let mitUns = 0;
    for (const { p, zeilen } of ms) {
      const iu = zeilen.findIndex(z => z.startsWith('UNS+D'));
      if (iu < 0) continue;
      mitUns++;
      const ih = zeilen.findIndex(z => z.startsWith('UNH+'));
      const vorher = zeilen.slice(ih + 1, iu);
      const fremd = vorher.filter(z => !/^(BGM|DTM|RFF|CTA|COM)\+/.test(z) && !/^NAD\+(MS|MR)\+/.test(z));
      if (fremd.length) falsch.push(`${p}: ${fremd[0]}`);
      // direkt nach UNS+D beginnt SG5 (NAD+DP) oder — ohne SG5 — der Positionsteil
      const nach = zeilen[iu + 1] || '';
      if (!/^(NAD|LIN|UNT)\+/.test(nach)) falsch.push(`${p}: nach UNS+D folgt ${nach}`);
    }
    pruefe(mitUns >= 20, `MSCONS ${stand}: ${mitUns} Nachrichten mit UNS+D erzeugt`);
    pruefe(!falsch.length, `MSCONS ${stand}: UNS+D vor SG5–SG8 (${falsch.slice(0, 2).join(' | ') || 'alle richtig'})`);

    // H-02: Code 304 nur mit Sekunden
    for (const rel of [`Berichte/IFTSTA/index.html?stand=${stand}`, `Stammdaten/UTILTS/index.html?stand=${stand}`]) {
      const n = rel === `Berichte/IFTSTA/index.html?stand=${stand}` ? 'IFTSTA' : 'UTILTS';
      const alle = await erzeugeAlle(page, rel);
      const d304 = alle.flatMap(({ p, zeilen }) => zeilen.filter(z => /:304'$/.test(z)).map(z => ({ p, z })));
      const bad = d304.filter(({ z }) => !/^DTM\+\d+:\d{14}\?\+00:304'$/.test(z));
      pruefe(d304.length > 0, `${n} ${stand}: ${d304.length} DTM mit Code 304 erzeugt`);
      pruefe(!bad.length, `${n} ${stand}: Code 304 mit Sekunden (${bad.slice(0, 2).map(x => x.p + ' ' + x.z).join(' | ') || 'alle richtig'})`);
    }
    const d304ms = ms.flatMap(({ p, zeilen }) => zeilen.filter(z => /:304'$/.test(z)).map(z => ({ p, z })));
    const badMs = d304ms.filter(({ z }) => !/^DTM\+\d+:\d{14}\?\+00:304'$/.test(z));
    pruefe(d304ms.length > 0 && !badMs.length, `MSCONS ${stand}: ${d304ms.length} DTM mit Code 304, alle mit Sekunden`);
    // 303 bleibt ohne Sekunden
    const d303 = ms.flatMap(({ zeilen }) => zeilen.filter(z => /:303'$/.test(z)));
    pruefe(d303.every(z => /^DTM\+\d+:\d{12}\?\+00:303'$/.test(z)), `MSCONS ${stand}: Code 303 unverändert ohne Sekunden`);

    // M-03: CONTRL „Syntaxfehlermeldung in der Nachricht": UCI DE0083 = 4
    await page.goto('file://' + path.join(ROOT, `Servicenachrichten/CONTRL/index.html?stand=${stand}`), { waitUntil: 'load' });
    const uci = await page.evaluate(() => {
      document.getElementById('usecase').value = 'fehlernachricht'; onUsecase();
      document.querySelectorAll('input').forEach(el => {
        if (el.value || el.type === 'checkbox' || el.type === 'file') return;
        const t = (el.placeholder || '') + ' ' + ((el.closest('.field') || {}).textContent || '');
        el.value = /TT\.MM\.JJJJ HH:MM/.test(t) ? '15.10.2026 10:30' : /TT\.MM\.JJJJ/.test(t) ? '15.10.2026'
          : /Versionskennung/.test(t) ? 'D:11A:UN:S2.2' : /position|Position|z\. B\. \d/.test(t) ? '2'
          : /Segment-Tag/.test(t) ? 'UNH' : /MP-ID|Absender|Empf/.test(t) ? '9800000000003' : 'REF0001';
      });
      document.querySelectorAll('select').forEach(el => {
        if (el.id === 'usecase' || el.value) return;
        const o = Array.from(el.options).find(x => x.value); if (o) el.value = o.value;
      });
      generateContrl();
      return document.getElementById('ediOut').value.split('\n').find(z => z.startsWith('UCI+')) || '';
    });
    pruefe(/\+4'$/.test(uci), `CONTRL ${stand} Syntaxfehlermeldung in der Nachricht: UCI DE0083 = 4 (${uci})`);
  }

  // ---- M-04 / M-07: Engine-Seiten (FV2610) ----
  const seg = (alle, p, re) => ((alle.find(x => x.p === p) || { zeilen: [] }).zeilen).filter(z => re.test(z));
  const partin = await erzeugeAlle(page, 'Stammdaten/PARTIN/index.html?stand=202610');
  const agk = partin.flatMap(x => x.zeilen.filter(z => /^RFF\+(AGK|ACW)/.test(z)));
  pruefe(agk.length > 0 && agk.every(z => /^RFF\+(AGK|ACW):[^:']*:[^:']*:\d+'$/.test(z)), `PARTIN RFF+AGK/ACW mit Versionsnummer DE1056 (${agk[0]})`);
  const d501 = partin.flatMap(x => x.zeilen.filter(z => /:501'$/.test(z)));
  pruefe(d501.length > 0 && d501.every(z => /:\d{8}:501'$/.test(z)), `PARTIN Format 501 ohne Zonenanhang (${d501[0]})`);
  const orders = await erzeugeAlle(page, 'Bestellvorgang/ORDERS/index.html?stand=202610');
  const afh = seg(orders, '17211', /^FTX\+AFH/)[0] || '';
  pruefe(/^FTX\+AFH\+\+[^+':]+:E_0100'$/.test(afh), `ORDERS 17211 FTX+AFH mit DE4441 und E_0100 in C107, ohne C108 (${afh})`);
  const z13 = seg(orders, '17133', /^FTX\+Z13/)[0] || '';
  pruefe(/^FTX\+Z13\+\+[^+']+\+[^+']+'$/.test(z13), `ORDERS 17133 FTX+Z13 mit Passwort (DE4441) und Link (${z13})`);
  const utilts = await erzeugeAlle(page, 'Stammdaten/UTILTS/index.html?stand=202610');
  const acb = seg(utilts, '25010', /^FTX\+ACB/)[0] || '';
  pruefe(/^FTX\+ACB\+\+[^+']+\+/.test(acb), `UTILTS 25010 FTX+ACB mit Zeitraum-ID (DE4441) (${acb})`);
  const ms10 = await erzeugeAlle(page, 'Bewegungsdaten/MSCONS/index.html?stand=202610');
  const l237 = seg(ms10, '13005', /^LOC\+237/)[0] || '';
  pruefe(/^LOC\+237\+[^+']+\+[^+']+'$/.test(l237), `MSCONS 13005 LOC+237 mit DE3223 (${l237})`);
  const quotes = await erzeugeAlle(page, 'Bestellvorgang/QUOTES/index.html?stand=202610');
  const apf = seg(quotes, '15001', /^RFF\+APF/)[0] || '';
  pruefe(/^RFF\+APF:[^:']+:[^:']+:[^:']+'$/.test(apf), `QUOTES 15001 RFF+APF mit DE1056 (${apf})`);
  const lin15002 = seg(quotes, '15002', /^LIN\+/)[0] || '';
  pruefe(/^LIN\+1\+\+[^:']+:Z0[19]'$/.test(lin15002), `QUOTES 15002 LIN mit Artikelangabe C212 (${lin15002})`);
  const invoic = await erzeugeAlle(page, 'Rechnungsstellung/INVOIC/index.html?stand=202610');
  const lin31002 = seg(invoic, '31002', /^LIN\+/)[0] || '';
  pruefe(/^LIN\+1\+\+[^:']+:Z0[19]'$/.test(lin31002), `INVOIC 31002 LIN mit Artikelangabe C212 (${lin31002})`);

  // ---- M-04 / M-06: UTILMD-Masken (FV2610) ----
  const maske = async (sparte, pid) => {
    await page.goto('file://' + path.join(ROOT, `Stammdaten/UTILMD/${sparte}/index.html?stand=202610`), { waitUntil: 'load' });
    return page.evaluate(pid => {
      document.getElementById('prufId').value = pid; renderForm();
      document.querySelectorAll('#dynamicForm .form-group').forEach(block => {
        if (block.style.display === 'none') return;
        block.querySelectorAll('input[type=text], input[type=number]').forEach(el => {
          if (el.readOnly || el.value) return;
          const ph = el.placeholder || '';
          el.value = (/TT\.MM\.JJJJ/.test(ph) || /^DTM_/.test(el.id)) ? '01.10.2026' : '1234567890123';
        });
      });
      generateEdifact();
      return document.getElementById('edifactOutput').value.split('\n').filter(Boolean);
    }, pid);
  };
  let z = await maske('Strom', '55001');
  pruefe(z.some(x => x.startsWith('SEQ+Z79')) && !z.some(x => x.startsWith('RFF+Z60')), 'UTILMD 55001: Produktpaket ohne RFF+Z60');
  z = await maske('Strom', '55077');
  const z23 = z.find(x => x.startsWith('CCI+Z23')) || '';
  pruefe(/^CCI\+Z23\+\+[^:']+:LAND:293'$/.test(z23), `UTILMD 55077 CCI+Z23 mit LAND:293 (${z23})`);
  const ftx77 = z.find(x => x.startsWith('FTX+Z13')) || '';
  pruefe(/^FTX\+Z13\+\+[^+']+\+[^+']+'$/.test(ftx77), `UTILMD 55077 FTX+Z13 mit DE4441 (${ftx77})`);
  z = await maske('Strom', '55071');
  pruefe(z.some(x => /^CCI\+Z19\+\+[^']+'$/.test(x)) && z.some(x => /^CCI\+Z20\+\+[^']+'$/.test(x)),
    'UTILMD 55071 CCI+Z19/Z20 mit DE7037 (Bilanzkreis, Bilanzierungsgebiet)');
  // F2-04: UTILMD Gas 44001 IMD+Z36 mit Identifikationslogik DE7009
  z = await maske('Gas', '44001');
  const imd = z.find(x => x.startsWith('IMD')) || '';
  pruefe(/^IMD\+\+Z36\+Z1[23]'$/.test(imd), `UTILMD Gas 44001 IMD+Z36 mit DE7009 (${imd})`);

  // N-01: Formularhinweis/maxlength nach dem qualifierbezogenen MIG-Format (RFF+Z30 an..35 statt an..70)
  // N-02: MSCONS Gas (UNB nur 14/502) mit DVGW-Beispielnummern 98…, MSCONS Strom wieder 99…
  await page.goto('file://' + path.join(ROOT, 'Bewegungsdaten/MSCONS/index.html?stand=202610'), { waitUntil: 'load' });
  const ms = async pid => page.evaluate(p => {
    document.getElementById('pruefi').value = p; onPruefi();
    const felder = [...document.querySelectorAll('.field')].filter(f => /DE1154/.test(f.textContent))
      .map(f => ({ t: f.textContent.replace(/\s+/g, ' '), max: (f.querySelector('input') || {}).maxLength }));
    return { abs: document.getElementById('absender').value, emp: document.getElementById('empfaenger').value, felder };
  }, pid);
  let m = await ms('13002');
  pruefe(m.felder.some(f => /Referenz, Identifikation/.test(f.t) && /an\.\.35/.test(f.t) && f.max === 35),
    'MSCONS 13002 RFF+Z30 DE1154: MIG an..35, maxlength 35');
  pruefe(m.abs === '9800000000001' && m.emp === '9800000000002', `MSCONS 13002 (Gas): Beispiel-MP-IDs 98… (${m.abs}/${m.emp})`);
  m = await ms('13025');
  pruefe(m.abs === '9900000000001' && m.emp === '9900000000002', `MSCONS 13025 (Strom): Beispiel-MP-IDs 99… (${m.abs}/${m.emp})`);
  await page.evaluate(() => { document.getElementById('absender').value = '9812345678901'; document.getElementById('pruefi').value = '13025'; onPruefi(); });
  pruefe(await page.evaluate(() => document.getElementById('absender').value) === '9812345678901', 'MSCONS: eigene MP-ID bleibt beim Prüf-ID-Wechsel unverändert');

  // F2-02: DVGW-MP-ID (98…) mit Codevergabestelle 502 im UNB und 332 im NAD
  await page.evaluate(() => { document.getElementById('pruefi').value = '13002'; onPruefi(); });
  await befuelle(page);
  await page.evaluate(() => erzeuge());
  const z13002 = (await page.evaluate(() => document.getElementById('ediOut').value)).split('\n');
  const unb13002 = z13002.find(z => z.startsWith('UNB')) || '';
  pruefe(/\+98\d{11}:502\+98\d{11}:502\+/.test(unb13002), `MSCONS 13002 UNB mit 98…:502 (${unb13002.slice(0, 60)})`);
  pruefe(z13002.some(z => /^NAD\+MS\+98\d{11}::332'/.test(z)), 'MSCONS 13002 NAD+MS mit 98…::332');

  // F2-01: Feldformat je Qualifier auch bei mehreren Qualifier-Codes und für STS
  const hinweis = async (rel, pid, de) => {
    await page.goto('file://' + path.join(ROOT, rel), { waitUntil: 'load' });
    return page.evaluate(([p, d]) => {
      document.getElementById('pruefi').value = p; onPruefi();
      return [...document.querySelectorAll('.field')].filter(f => f.textContent.includes('DE' + d + ':'))
        .map(f => ({ t: f.textContent.replace(/\s+/g, ' '), max: (f.querySelector('input') || {}).maxLength }));
    }, [pid, de]);
  };
  let h = await hinweis('Stammdaten/UTILTS/index.html?stand=202610', '25001', '9013');
  pruefe(h.some(f => /MIG: n1 /.test(f.t) && f.max === 1), 'UTILTS 25001 STS+Z23 DE9013: MIG n1');
  h = await hinweis('Bestellvorgang/ORDERS/index.html?stand=202610', '17118', '7037');
  pruefe(h.some(f => /MIG: an\.\.3 /.test(f.t) && f.max === 3), 'ORDERS 17118 CCI+Z39 DE7037: MIG an..3 (Codes Z39|Z41)');
  h = await hinweis('Bestellvorgang/QUOTES/index.html?stand=202610', '15001', '7110');
  pruefe(h.some(f => /MIG: n\.\.35 /.test(f.t)), 'QUOTES 15001 CAV MBW/MIW/MPW/MUW DE7110: MIG n..35');
  // F2-05: Format nach dem Unterscheider-DE (PRI DE5387 Z01/Z02/Z03 → DE5284 n1)
  h = await hinweis('Bestellvorgang/QUOTES/index.html?stand=202610', '15003', '5284');
  pruefe(h.length > 0 && h.every(f => /MIG: n1 /.test(f.t)), 'QUOTES 15003 PRI+CAL DE5284: MIG n1');
  // F2-07: Hinweis auf die Tagesgrenze an Datum-/Uhrzeitfeldern mit [UB2]/[UB1]
  await page.goto('file://' + path.join(ROOT, 'Bewegungsdaten/MSCONS/index.html?stand=202610'), { waitUntil: 'load' });
  const ubText = async pid => page.evaluate(p => {
    document.getElementById('pruefi').value = p; onPruefi();
    return [...document.querySelectorAll('.dtm-ub')].map(x => x.textContent);
  }, pid);
  pruefe((await ubText('13002')).some(t => /06:00/.test(t)), 'MSCONS 13002 (Gas): Hinweis Tagesgrenze 06:00');
  pruefe((await ubText('13025')).every(t => !/06:00/.test(t)), 'MSCONS 13025 (Strom): kein Gas-Hinweis');

  // F2-03: IFTSTA 21025 (202610) — mit DE1131 E_0286 ein EBD-Antwortcode, Z74/Z75 nur ohne DE1131
  await page.goto('file://' + path.join(ROOT, 'Berichte/IFTSTA/index.html?stand=202610'), { waitUntil: 'load' });
  await page.evaluate(() => { document.getElementById('pruefi').value = '21025'; onPruefi(); });
  await befuelle(page);
  const sts21025 = async wahl => page.evaluate(w => {
    const f = [...document.querySelectorAll('.field')].find(x => /DE9013/.test(x.textContent));
    const sel = f && f.querySelector('select');
    if (sel && w) sel.value = w;
    erzeuge();
    return (document.getElementById('ediOut').value.split('\n').find(z => z.startsWith('STS+Z15')) || '');
  }, wahl);
  let st = await sts21025('');
  pruefe(/^STS\+Z15\+Z13\+A0[1-3]:E_0286'$|^STS\+Z15\+Z13\+A99:E_0286'$/.test(st), `IFTSTA 21025 Vorgabe: EBD-Antwortcode mit E_0286 (${st})`);
  st = await sts21025('Z74');
  pruefe(st === "STS+Z15+Z13+Z74'", `IFTSTA 21025 Z74: ohne DE1131 (${st})`);

  pruefe(jsFehler.length === 0, 'keine JS-Fehler (' + jsFehler.slice(0, 2).join(' | ') + ')');
  await browser.close();
  console.log('\nFACH-AUSGABE: ' + (fails ? fails + ' FAIL' : 'alle OK'));
  process.exit(fails ? 1 : 0);
})();
