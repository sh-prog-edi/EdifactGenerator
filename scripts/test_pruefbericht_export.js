// test_pruefbericht_export.js — validator.html: Befundkennungen in der Anzeige und
// Export des Prüfberichts (CSV/JSON), Einzel- und Mehrfachansicht.
// Ausschließlich synthetische Daten. Ohne Browser geprüft wird der Aufbau in
// test_befund_ids.js; hier geht es um Anzeige und Download.
const { chromium } = require('playwright');
const ROOT = require('path').join(__dirname, '..');

// INVOIC 31001 mit absichtlich falscher UNT-Segmentzahl (-> EG-R15)
const EINZEL =
  "UNA:+.? 'UNB+UNOC:3+9900000000001:500+9900000000002:500+260801:0800+SREF03'" +
  "UNH+E1+INVOIC:D:06A:UN:2.8e'BGM+380+RE-0003+9'DTM+137:202608010800?+00:303'" +
  "RFF+Z13:31001'NAD+MS+9900000000001::293'NAD+MR+9900000000002::293'" +
  "UNS+S'MOA+77:30.00'UNT+7+E1'UNZ+1+SREF03'";
const SAMMEL =
  "UNA:+.? 'UNB+UNOC:3+9900000000001:500+9900000000002:500+260801:0800+SREF01'" +
  "UNH+M1+INVOIC:D:06A:UN:2.8e'BGM+380+RE-0001+9'DTM+137:202608010800?+00:303'" +
  "RFF+Z13:31001'NAD+MS+9900000000001::293'NAD+MR+9900000000002::293'" +
  "UNS+S'MOA+77:10.00'UNT+9+M1'" +
  "UNH+M2+INVOIC:D:06A:UN:2.8e'BGM+380+RE-0002+9'DTM+137:202608010800?+00:303'" +
  "RFF+Z13:31006'NAD+MS+9900000000001::293'NAD+MR+9900000000002::293'" +
  "UNS+S'MOA+77:20.00'UNT+9+M2'" +
  "UNZ+2+SREF01'";

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const jsFehler = [];
  page.on('pageerror', e => jsFehler.push(e.message));
  await page.goto('file://' + ROOT + '/validator.html', { waitUntil: 'load' });

  let fails = 0;
  const pruefe = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
  const lauf = async (text) => page.evaluate(async (t) => {
    document.getElementById('eingabe').value = t;
    await starte();
    return {
      kennungen: Array.from(document.querySelectorAll('.bid')).map(e => e.textContent.trim()),
      knoepfe: Array.from(document.querySelectorAll('.exportnav button')).map(b => b.textContent.trim()),
    };
  }, text);
  const lade = async (art) => {
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.evaluate(a => exportiereBericht(a), art),
    ]);
    const datei = await dl.path();
    return { name: dl.suggestedFilename(), inhalt: require('fs').readFileSync(datei, 'utf8') };
  };

  // 1) Einzelnachricht: Kennung EG-R15 an der UNT-Meldung, Export-Knöpfe da
  const r1 = await lauf(EINZEL);
  pruefe(r1.kennungen.includes('EG-R15'), 'Einzel: Kennung EG-R15 (UNT-Segmentzahl) angezeigt');
  pruefe(r1.kennungen.every(k => /^EG-[A-Z]\d{2}$/.test(k)), 'Einzel: alle Kennungen im Format EG-X00');
  pruefe(r1.knoepfe.join(',') === 'CSV,JSON', 'Einzel: Export-Knöpfe CSV und JSON');
  const csv = await lade('csv');
  pruefe(/^Pruefbericht_31001_\d{8}_\d{4}\.csv$/.test(csv.name), 'CSV-Dateiname ' + csv.name);
  pruefe(/^﻿?Nachricht;Format;Prüf-ID;/.test(csv.inhalt), 'CSV-Kopfzeile');
  pruefe(/;EG-R15;UNT Segmentzahl;Fehler;/.test(csv.inhalt), 'CSV enthält EG-R15');
  const json = await lade('json');
  let j = null; try { j = JSON.parse(json.inhalt); } catch (e) { /* unten FAIL */ }
  pruefe(j && Array.isArray(j.befunde) && j.befunde.some(b => b.id === 'EG-R15' && b.pruefi === '31001'),
         'JSON enthält EG-R15 zur Prüf-ID 31001');

  // 2) Mehrfachansicht: Export über beide Nachrichten
  const r2 = await lauf(SAMMEL);
  pruefe(r2.knoepfe.join(',') === 'CSV,JSON', 'Mehrfach: Export-Knöpfe CSV und JSON');
  const csv2 = await lade('csv');
  pruefe(/^Pruefbericht_Datei_/.test(csv2.name), 'Mehrfach: Dateiname Pruefbericht_Datei_… (' + csv2.name + ')');
  const pids = new Set(csv2.inhalt.split('\r\n').slice(1).filter(Boolean).map(z => z.split(';')[2]));
  pruefe(pids.size === 0 || [...pids].every(p => p === '31001' || p === '31006'),
         'Mehrfach: Zeilen nur zu 31001/31006');

  pruefe(jsFehler.length === 0, 'keine JavaScript-Fehler' + (jsFehler.length ? ': ' + jsFehler.join(' | ') : ''));
  await browser.close();
  console.log(`\nPRUEFBERICHT-EXPORT: ${fails === 0 ? 'alle Prüfungen OK' : fails + ' FEHLER'}`);
  process.exit(fails ? 1 : 0);
})();
