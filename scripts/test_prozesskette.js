// test_prozesskette.js — Seite prozesskette.html im Browser: beide Wege in beiden Formatständen, in fremden Zeitzonen.
//   - jede Nachricht ist im Validator fehlerfrei, auch auf der Validatorseite selbst
//   - Absender, Empfänger, Bezug (RFF+TN), Termine, Nachrichtenzeitpunkt und Referenzen stimmen
//   - Wiederholungen: drei Produkte in der 55001, zwei Lokationen in der 55175, Rückmeldung je Verwendungszeitraum
//   - Prozessdiagramm: Aufbau wie in der GPKE, folgt dem aktuellen Schritt
//   - Brillen: jede Rolle sieht nur ihre Nachrichten; Zurücksetzen entfernt alles Spätere
//   - die Vorgabe wirkt nur in der Prozesskette; befristete Anmeldung im Vollformular ohne Vorauswahl
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const ROOT = 'file://' + path.join(__dirname, '..') + '/';
let gesamt = 0, fehler = 0;
function gleich(ist, soll, text) {
  gesamt++;
  if (JSON.stringify(ist) !== JSON.stringify(soll)) { fehler++; console.log(` FAIL ${text}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); }
}
const alle = (t, muster) => (t.match(muster) || []).length;
const wert = (t, muster) => ((muster.exec(t) || [])[1] || '').replace(/\?(.)/g, '$1');

const WEGE = {
  abgemeldet: ['55016', '55017', '55004', '55005', '55001', '55002', '55616', '55175', '55620', '55622', '55180', '55626'],
  angefragt: ['55016', '55017', '55001', '55036', '55010', '55011', '55002', '55037', '55616', '55175', '55620', '55622', '55180', '55626']
};
const BEZUG = { 55017: '55016', 55005: '55004', 55036: '55001', 55011: '55010', 55002: '55001', 55622: '55616', 55180: '55175', 55626: '55620' };

(async () => {
  const browser = await chromium.launch();
  async function oeffne(stand, timezoneId) {
    const kontext = await browser.newContext({ timezoneId, viewport: { width: 1400, height: 900 } });
    const page = await kontext.newPage();
    page.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
    page.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
    await page.goto(`${ROOT}prozesskette.html?stand=${stand}`);
    await page.waitForSelector('[data-weg]');
    return page;
  }
  const spiele = async (page, weg) => {
    await page.click(`[data-weg="${weg}"]`);
    await page.waitForFunction(() => /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
    return page.evaluate(() => lauf.nachrichten.map(n => ({ pid: n.pid, von: n.von, an: n.an, zeit: n.zeit.toISOString(), text: n.text,
      vorgang: n.vorgang, fehler: n.pruefung.res ? n.pruefung.res.zusammenfassung.fehler : -1 })));
  };

  const validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  for (const stand of ['202604', '202610']) for (const [i, weg] of Object.keys(WEGE).entries()) {
    const tz = ['Europe/Berlin', 'America/New_York', 'UTC', 'Asia/Tokyo'][i + (stand === '202610' ? 2 : 0)], wo = `${stand} ${weg}`;
    const page = await oeffne(stand, tz);
    const n = await spiele(page, weg), nach = Object.fromEntries(n.map(x => [x.pid, x]));
    const lage = await page.evaluate(() => lauf.lage);
    gleich(n.map(x => x.pid), WEGE[weg], `${wo}: Reihenfolge`);
    const beginn = await page.evaluate(() => F.zeitpunkt(lauf.lage.beginn).toISOString().replace(/\D/g, '').slice(0, 12));
    for (const x of n) {
      gleich(x.fehler, 0, `${wo} ${x.pid}: Fehler`);
      gleich([wert(x.text, /UNB\+UNOC:3\+(\d+)/), wert(x.text, /NAD\+MR\+(\d+)/)], [lage[x.von], lage[x.an]], `${wo} ${x.pid}: Marktpartner`);
      gleich(wert(x.text, /RFF\+Z13:(\d+)/), x.pid, `${wo}: Prüf-ID`);
      gleich(wert(x.text, /DTM\+137:(\d{12})/), x.zeit.replace(/\D/g, '').slice(0, 12), `${wo} ${x.pid}: Nachrichtendatum in ${tz}`);
      gleich(wert(x.text, /RFF\+TN:([^']+)'/), BEZUG[x.pid] ? nach[BEZUG[x.pid]].vorgang : '', `${wo} ${x.pid}: Bezug`);
      gleich([...x.text.matchAll(/DTM\+9[23]:(\d{12})/g)].every(m => m[1] === beginn), true, `${wo} ${x.pid}: Termin zum Lieferbeginn`);
      const val = await validator.evaluate(async t => { document.getElementById('eingabe').value = t; await starte(); return document.getElementById('ampel').textContent; }, x.text);
      gleich(/^fehlerfrei/.test(val), true, `${wo} ${x.pid}: Validatorseite „${val}“`);
    }
    gleich(new Set(n.map(x => wert(x.text, /UNZ\+1\+(\d+)/))).size, n.length, `${wo}: eigene Datenaustauschreferenz`);
    gleich(alle(nach['55001'].text, /SEQ\+Z79\+1'/g), 3, `${wo}: drei Produkte`);
    gleich(alle(nach['55001'].text, /CAV\+(ZH9|ZV4):::/g), alle(nach['55001'].text, /CAV\+/g), `${wo}: kein leeres CAV`);
    gleich(/STS\+7\+\+E03\+ZW4'/.test(nach['55001'].text), true, `${wo}: Anmeldung nicht befristet`);
    gleich(alle(nach['55001'].text, /\+Mustermann:Erika::::Z01/g), 2, `${wo}: Name in seinen Teilen`);
    gleich(/\+Musterweg::12\+Musterstadt\+\+12345\+DE'/.test(nach['55616'].text), true, `${wo}: Anschrift in ihren Teilen`);
    gleich([alle(nach['55175'].text, /SEQ\+Z58\+2'/g), alle(nach['55175'].text, /RFF\+Z33:\d+'/g)], [2, 2], `${wo}: zwei Lokationen`);
    ['55622', '55180', '55626'].forEach(p => gleich([...nach[p].text.matchAll(/STS\+E01\+\+A01:E_0408::(\d)'/g)].map(m => m[1]), ['1', '2'], `${wo} ${p}: je Zeitraum`));
    gleich(alle(nach['55616'].text, /CCI\+Z69/g), 0, `${wo}: ohne technische Einrichtung keine Nutzung`);

    // Brillen
    for (const r of ['LFN', 'NB', 'LFA', 'LFZ']) {
      await page.click(`[data-brille="${r}"]`);
      gleich(await page.$$eval('ol.post [data-pid]', b => b.map(x => x.dataset.pid)), n.filter(x => x.von === r || x.an === r).map(x => x.pid), `${wo}: Postfach ${r}`);
    }
    await page.click('[data-brille="ALLE"]');
    gleich(await page.$$eval('table.zl button.pid', b => b.map(x => x.dataset.pid).sort()), [...WEGE[weg]].sort(), `${wo}: Zeitleiste`);
    await page.click('table.zl [data-pid="55002"]');
    gleich(/A51.*E_0623.*01\.02\.|A51.*E_0623/s.test(await page.textContent('#rechts')), true, `${wo}: Detail der 55002`);
    // Prozessdiagramm: alle 21 Aktionen, erzeugte Nachrichten lassen sich öffnen, am Ende kein aktueller Schritt
    await page.click('[data-ansicht="diagramm"]');
    gleich(await page.$$eval('#rechts [data-aktion]', g => g.map(x => x.dataset.aktion)), Array.from({ length: 21 }, (_, k) => 'B' + (k + 1)), `${wo}: Aktionen im Diagramm`);
    gleich(await page.$$eval('#rechts [data-aktuell]', g => g.length), 0, `${wo}: abgeschlossen, kein aktueller Schritt`);
    gleich(await page.$$eval('#rechts .dakt.fertig', g => g.map(x => x.dataset.aktion)), weg === 'angefragt' ? ['B1', 'B2', 'B3', 'B4', 'B5', 'B9', 'B10'] : ['B1', 'B5', 'B9'], `${wo}: erledigte Aktionen`);
    await page.focus('#rechts g[data-pid="55001"]'); await page.keyboard.press('Enter');
    gleich((await page.textContent('#rechts h2')).slice(0, 5), '55001', `${wo}: Nachricht aus dem Diagramm geöffnet`);
    // Zurück vor die Anmeldung: nur Kündigung und Abmeldung bleiben
    await page.click('[data-zurueck="anmelden"]');
    gleich(await page.evaluate(() => lauf.nachrichten.map(x => x.pid)), WEGE[weg].slice(0, WEGE[weg].indexOf('55001')), `${wo}: zurückgesetzt`);
    await page.close();
  }

  // Diagramm folgt dem aktuellen Schritt: Teil und Aktionsnummern je Aufgabe, in der Farbe der Rolle am Zug
  const folge = await oeffne('202610', 'Europe/Berlin');
  const schritte = await folge.evaluate(async () => {
    const o = [];
    for (let a; (a = P.naechste(lauf));) {
      const g = Array.from(document.querySelectorAll('#rechts [data-aktuell]')), r = g.length ? g[0].getBoundingClientRect() : null, k = document.querySelector('.diagrammrahmen').getBoundingClientRect();
      o.push([a.id, g.map(x => x.dataset.aktion).join(), g.every(x => x.classList.contains(a.rolle)), !!r && r.top >= k.top && r.bottom <= k.bottom]);
      await entscheide(a.id, a.id === 'abmelden' ? 'nein' : a.optionen[0].id);
    }
    return o;
  });
  gleich(schritte, [['kuendigen', 'K1'], ['kuendigungAntwort', 'K2'], ['abmelden', 'E1'], ['anmelden', 'B1'], ['anfragen', 'B2,B3'], ['anfrageAntwort', 'B4'],
    ['anmeldungAntwort', 'B5'], ['beenden', 'B10'], ['stammdaten', 'B9'], ['rueckmelden', 'B9']].map(x => x.concat(true, true)), 'aktueller Schritt im Diagramm, sichtbar im Ausschnitt');
  await folge.click('[data-brille="LFA"]');
  gleich(await folge.$$eval('#rechts g[data-pid]', g => g.map(x => x.dataset.pid)), ['55010', '55011', '55037'], 'Diagramm mit Brille LFA: nur eigene Nachrichten zu öffnen');
  await folge.click('[data-teil="K"]');
  gleich(await folge.$$eval('#rechts [data-aktion]', g => g.map(x => x.dataset.aktion)), ['K1', 'K2', 'K3'], 'anderer Teil wählbar');
  await folge.close();

  // Von Hand: Brille wechseln, entscheiden, ohne Kündigung, Lieferbeginn ohne Zeitraum „keine Daten“, Sonderzeichen
  const page = await oeffne('202610', 'Europe/Berlin');
  await page.click('details.lage summary');
  await page.uncheck('#l_mitKuendigung');
  const setze = (id, v) => page.fill('#l_' + id, v);
  await setze('beginn', '02.02.2027'); await setze('anmeldung', '31.01.2027'); await setze('vorname', "D'Arc+Ann:a?"); await setze('nachname', '<b>Müller</b>');
  await page.click('#uebernehmen');
  gleich(await page.evaluate(() => [P.naechste(lauf).id, lauf.lage.mitKuendigung]), ['abmelden', false], 'ohne Kündigung beginnt der LFA');
  const text = await page.textContent('#links');
  gleich(/LFN wartet/.test(text) && /Brille wechseln: LFA/.test(text), true, 'LFN wartet');
  await page.click('#links [data-brille="LFA"]');
  await page.click('[data-option="nein"]');
  await page.waitForFunction(() => P.naechste(lauf).id === 'anmelden' && !beschaeftigt);
  await page.click('[data-weg]');
  await page.waitForFunction(() => /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
  const rest = await page.evaluate(() => lauf.nachrichten.map(n => [n.pid, n.pruefung.res.zusammenfassung.fehler, n.text]));
  gleich(rest.filter(r => r[1]).map(r => r[0]), [], 'Beginn am Tag nach der Zuordnung, Sonderzeichen: fehlerfrei');
  const t = Object.fromEntries(rest.map(r => [r[0], r[2]]));
  gleich([alle(t['55616'], /RFF\+Z53/g), alle(t['55616'], /RFF\+Z49::1'/g), alle(t['55622'], /STS\+E01/g)], [0, 1, 1], 'nur ein Verwendungszeitraum');
  gleich(t['55010'].includes("NAD+Z09+++<b>Müller</b>:D?'Arc?+Ann?:a??::::Z01'"), true, 'Sonderzeichen freigestellt');
  await page.click('[data-brille="NB"]'); await page.click('ol.post [data-pid="55001"]');
  gleich([await page.$$eval('#rechts table b', b => b.length), (await page.textContent('#rechts')).includes("<b>Müller</b> D'Arc+Ann:a?")], [0, true], 'Eingaben erscheinen als Text');
  await page.click('details.lage summary').catch(() => {});
  await page.evaluate(() => { document.getElementById('lage').open = true; });
  await setze('anmeldung', '01.02.2027'); await page.click('#uebernehmen');
  gleich([await page.isVisible('#lageFehler'), await page.evaluate(() => lauf.nachrichten.length)], [true, rest.length], 'Einwand lässt den Lauf stehen');
  await page.close();

  // Generatorseite unverändert, ohne Vorauswahl der befristeten Anmeldung
  const voll = await browser.newPage();
  await voll.goto(ROOT + 'Stammdaten/UTILMD/Strom/vollformular.html?stand=202610');
  const r = await voll.evaluate(() => {
    const sts = pid => { document.getElementById('pruefi').value = pid; onPruefi();
      const j = AhbFormEngine.teile(formMeta[pid]).pos.findIndex(i => i.seg === 'STS');
      return Array.from(document.querySelectorAll(`[id^="f_p1_${j}_"]`)).filter(e => e.tagName === 'SELECT').map(e => e.value); };
    return [sts('55001'), sts('55002'), sts('55010'), sts('55607')];
  });
  gleich(r.map(x => x[x.length - 1]), ['', '', 'ZW4', ''], 'Transaktionsgrund für befristete Anmeldung ohne Vorauswahl');
  await browser.close();
  console.log(fehler ? `PROZESSKETTE: ${fehler} von ${gesamt} FEHLER` : `PROZESSKETTE: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
