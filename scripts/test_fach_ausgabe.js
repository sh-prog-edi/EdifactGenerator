// test_fach_ausgabe.js — fachliche Ausgabe-Regeln der Generatorseiten (Fachaudit 21.12.2026).
//
//  H-01  MSCONS: UNS+D steht an seiner AHB-Stelle — direkt nach dem Kopf (SG1/SG2) und VOR
//        SG5 NAD+DP / SG6 LOC / SG7 RFF / SG8 CCI, nicht erst vor den Positionen (SG9 LIN).
//  H-02  Datumsformat 304 (CCYYMMDDHHMMSSZZZ) mit Sekunden: IFTSTA DTM+334,
//        UTILTS / MSCONS DTM+293.
//  M-03  CONTRL „Syntaxfehlermeldung in der Nachricht": UCI DE0083 = 4 (AHB CONTRL 1.0).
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

  pruefe(jsFehler.length === 0, 'keine JS-Fehler (' + jsFehler.slice(0, 2).join(' | ') + ')');
  await browser.close();
  console.log('\nFACH-AUSGABE: ' + (fails ? fails + ' FAIL' : 'alle OK'));
  process.exit(fails ? 1 : 0);
})();
