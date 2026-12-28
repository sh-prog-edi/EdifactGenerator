// test_prozesskette.js — Seite prozesskette.html im Browser: beide Wege in beiden Formatständen, in fremden Zeitzonen.
//   - jede Nachricht ist im Validator fehlerfrei, auch auf der Validatorseite selbst
//   - Absender, Empfänger, Bezug (RFF+TN), Termine, Nachrichtenzeitpunkt und Referenzen stimmen
//   - Wiederholungen: drei Produkte in der 55001, zwei Lokationen in der 55175, Rückmeldung je Verwendungszeitraum
//   - alle Verläufe: jede Kombination freier Prüfschritte und Optionen, jede Nachricht fehlerfrei, keine Aktion bleibt offen
//   - Ablehnungen: Inhalt je Antwortcode; Prüfschritte von Hand beantworten
//   - Prozessdiagramm: Aufbau wie in der GPKE, folgt dem aktuellen Schritt
//   - Brillen: jede Rolle sieht nur ihre Nachrichten; Zurücksetzen entfernt alles Spätere
//   - LFZ: 55038 mit Beginn und Auslöser, eigenes Postfach; abweichende Stammdaten: 55622 mit A02, danach 21047 (IFTSTA)
//   - ZIP: Übertragungsdateien unverändert, Reihenfolge, Übersicht; Prüfsummen gegen Python (zipfile)
//   - die Vorgabe wirkt nur in der Prozesskette; befristete Anmeldung im Vollformular ohne Vorauswahl
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const { spawnSync } = require('child_process');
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
  await setze('anmeldung', '02.02.2027'); await page.click('#uebernehmen');
  gleich([await page.isVisible('#lageFehler'), await page.evaluate(() => lauf.nachrichten.length)], [true, rest.length], 'Einwand lässt den Lauf stehen');
  await page.close();

  // Alle Verläufe: rechtzeitig, zu spät und ohne Kündigung
  for (const stand of ['202604', '202610']) {
    const p = await oeffne(stand, 'Europe/Berlin');
    const erg = await p.evaluate(async () => {
      const aus = [];
      for (const [name, aend] of [['rechtzeitig', {}], ['Anmeldung zu spät', { anmeldung: F.werktag(lauf.lage.beginn, -1) }], ['ohne Kündigung', { mitKuendigung: false }], ['mit LFZ', { mitKuendigung: false, mitLFZ: true }],
        // Die Seite lässt diese Termine nicht zu; geprüft wird, dass auch die Abmeldung an ihrer Frist scheitert
        ['alles zu spät', { kuendigung: F.werktag(lauf.lage.beginn, -2), anmeldung: F.plusTage(lauf.lage.beginn, -1) }]]) {
        const l = Object.assign({}, lauf.lage, aend), fehler = new Set(name === 'alles zu spät' ? [] : P.pruefeLage(l, A, STAND).map(e => e.text)), codes = new Set();
        let verlaeufe = 0;
        const geh = async lf => {
          const a = P.naechste(lf);
          if (!a) {
            verlaeufe++;
            A.aktionen.filter(x => P.aktionsstand(lf, x) === 'offen').forEach(x => fehler.add(`Aktion ${x.teil}${x.nr} offen nach ${lf.entscheidungen.map(e => e.code || e.option).join(' ')}`));
            A.aktionen.filter(x => P.aktionsstand(lf, x) === 'entfaellt' && !P.grund(lf, x)).forEach(x => fehler.add(`Aktion ${x.teil}${x.nr}: kein Grund`));
            lf.nachrichten.filter(n => P.aktionsstand(lf, P.aktionZu(A, n.pid)) !== 'fertig').forEach(n => fehler.add(`${n.pid}: Aktion nicht erledigt`));
            if (!P.schluss(lf)) fehler.add('kein Schluss');
            return;
          }
          const gesehen = new Set(), wege = [];
          const frage = ant => { const e = P.pruefe(lf, a, ant, false); if (!e.offen) return wege.push([ant, e]);
            [true, false].forEach(v => frage(Object.assign({}, ant, { [e.offen.ebd]: Object.assign({}, ant[e.offen.ebd], { [e.offen.nr]: v }) }))); };
          frage({});
          for (const [antworten, e] of wege) for (const o of P.moeglich(a, e)) {
            if (gesehen.has(o.id + e.code) || (o.termin && !P.fruehesEnde(lf))) continue;
            gesehen.add(o.id + e.code);
            const k = Object.assign({}, lf, { entscheidungen: lf.entscheidungen.slice(), nachrichten: lf.nachrichten.slice() });
            const neu = await P.entscheide(k, a.id, { option: o.id, antworten }, umgebung).catch(x => { fehler.add(`${a.id}/${o.id} ${e.code}: ${x.message}`); return null; });
            if (!neu) continue;
            neu.forEach(n => { if (n.code) codes.add(n.pid + n.code); if (n.pruefung.res.zusammenfassung.fehler) fehler.add(`${n.pid} ${n.code}: ${n.pruefung.res.zusammenfassung.fehler} Fehler`); });
            await geh(k);
          }
        };
        await geh(P.neu(A, STAND, l));
        aus.push([name, verlaeufe, [...fehler], [...codes].sort().join(' ')]);
      }
      return aus;
    });
    erg.forEach(([name, n, f]) => { gleich(f, [], `${stand} ${name}: ${n} Verläufe`); gleich(n > 5, true, `${stand} ${name}: Verläufe durchlaufen`); });
    gleich(erg[0][3], '21047A01 21047A02 55002A51 55003A02 55003A04 55003A05 55003A06 55003A50 55003A99 55005A11 55006A09 55006A99 55011A31 55011A36 55011A38 55012A30 55012A35 '
      + '55017A03 55017A09 55018A04 55018A05 55018A06 55018A08 55018A99 55180A01 55622A01 55622A02 55626A01', `${stand}: Antwortcodes`);
    gleich([/55003A07/.test(erg[1][3]), /55002/.test(erg[1][3]), /55006A02/.test(erg[4][3]), /55005/.test(erg[4][3])], [true, false, true, false], `${stand}: versäumte Fristen führen zur Ablehnung`);

    // Inhalt der Ablehnungen, dazu ein früheres Zuordnungsende
    const inhalt = await p.evaluate(async () => {
      const spiele = async (...wahl) => { const l = P.neu(A, STAND, lauf.lage); for (const x of wahl) await P.entscheide(l, P.naechste(l).id, Object.assign({ ueblich: true }, x), umgebung); return l.nachrichten; };
      const E = (e, o) => ({ antworten: { [e]: o } }), nein = { option: 'nein' }, t = n => n.text.replace(/\n/g, '');
      const letzte = async (...w) => t((await spiele(...w)).pop());
      const frueher = await spiele({}, {}, nein, {}, {}, { option: 'frueher' }, {}, {});
      return { a04: await letzte({}, E('E_0614', { 50: true })), a05: await letzte({}, E('E_0614', { 70: false, 80: true })), a06: await letzte({}, E('E_0614', { 70: false })),
        a99: await letzte({}, Object.assign(E('E_0614', { 120: true }), { bemerkung: "Zähler d'accord?" })),
        n05: await letzte({}, {}, nein, {}, E('E_0622', { 60: false })), n06: await letzte({}, {}, nein, {}, E('E_0622', { 70: true })),
        n50: await letzte({}, {}, nein, {}, {}, E('E_0624', { 90: true }), {}), schweigt: (await spiele({}, {}, nein, {}, {}, { option: 'keine' }, {})).map(n => n.pid + n.code).join(' '),
        a30: (await spiele({}, {}, nein, {}, {}, E('E_0624', { 20: false, 30: true }), {})).map(n => n.pid + n.code).join(' '),
        frueher: frueher.filter(n => ['55011', '55037'].includes(n.pid)).map(n => (/DTM\+93:(\d+)/.exec(n.text) || [])[1]).join(), ende: F.zeitpunkt(P.fruehesEnde(lauf).vorschlag).toISOString().replace(/\D/g, '').slice(0, 12) };
    });
    const hat = (t, ...muster) => muster.map(m => t.includes(m));
    gleich(hat(inhalt.a04, 'DTM+Z05:', 'DTM+Z01:', 'FTX+'), [true, false, false], `${stand} 55018 A04: bestätigtes Vertragsende`);
    gleich(hat(inhalt.a05, 'DTM+Z05:', 'DTM+157:', "DTM+Z01:01MM:Z01'"), [true, true, true], `${stand} 55018 A05`);
    gleich(hat(inhalt.a06, 'DTM+Z05:', 'DTM+157:', "DTM+Z01:01MM:Z01'"), [false, true, true], `${stand} 55018 A06: Kündigungsfrist und nächster Termin`);
    gleich(hat(inhalt.a99, "FTX+ACB+++Zähler d?'accord??'"), [true], `${stand} 55018 A99: eigene Begründung`);
    gleich(hat(inhalt.n05, "SEQ+Z79+1'PIA+5+9991000002082:Z11'", 'FTX+ACB', 'STS+Z35'), [stand === '202610', stand === '202604', false], `${stand} 55003 A05`);
    gleich(hat(inhalt.n06, 'DTM+Z07:', 'DTM+Z08:', 'STS+Z35'), [true, true, false], `${stand} 55003 A06`);
    gleich(hat(inhalt.n50, "STS+E01++A50:E_0623'", "STS+Z35++A35:E_0624'", 'NAD+VY+9900000000202'), [true, true, true], `${stand} 55003 A50: Grund des LFA`);
    gleich(/55010 55002A51$/.test(inhalt.schweigt), true, `${stand}: Schweigen gilt als Bestätigung (${inhalt.schweigt})`);
    gleich(/55012A30 55002A51$/.test(inhalt.a30), true, `${stand}: A30 führt trotzdem zur Zuordnung (${inhalt.a30})`);
    gleich(inhalt.frueher, inhalt.ende + ',' + inhalt.ende, `${stand}: früheres Ende in 55011 und 55037`);
    await p.close();
  }

  // LFZ, abweichende Rückmeldung, Bearbeitungsstand; Rückmeldung nach einem Wochenende; ZIP
  for (const stand of ['202604', '202610']) {
    const p = await oeffne(stand, 'Europe/Berlin');
    await p.click('[data-brille="LFZ"]');
    gleich(/Keine Rolle/.test(await p.textContent('.aufgabe')), true, `${stand}: ohne LFZ keine Rolle`);
    await p.click('details.lage summary'); await p.check('#l_mitLFZ');
    await p.fill('#l_lfzBeginn', await p.inputValue('#l_beginn')); await p.click('#uebernehmen');
    gleich(/nach dem Lieferbeginn/.test(await p.textContent('#lageFehler')), true, `${stand}: Beginn des LFZ muss später liegen`);
    const lfz = await p.evaluate(() => { const t = P.beispiellage(STAND, heute, A).lfzBeginn; document.getElementById('l_lfzBeginn').value = F.datum(t); return F.zeitpunkt(t).toISOString().replace(/\D/g, '').slice(0, 12); });
    await p.click('#uebernehmen');
    await p.click('[data-weg="abweichung"]');
    await p.waitForFunction(() => /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
    const n = await p.evaluate(() => Object.fromEntries(lauf.nachrichten.map(x => [x.pid, { t: x.text, f: x.pruefung.res.zusammenfassung.fehler, nr: x.nummer }])));
    gleich(Object.values(n).map(x => x.f).filter(Boolean), [], `${stand}: LFZ und Abweichung fehlerfrei`);
    gleich([n['55038'].t.includes(`DTM+92:${lfz}?+00:303'`), n['55038'].t.includes("STS+7++ZH0+ZW4'"), n['55038'].t.includes('NAD+VY+9900000000101'), n['55038'].t.includes('NAD+MR+9900000000404')], [true, true, true, true], `${stand} 55038`);
    gleich([/STS\+E01\+\+A01:E_0408::1'\s*STS\+E01\+\+A02:E_0408::2'/, /RFF\+Z55::1'/, /RFF\+Z48::2'/, /NAD\+Z59\+\+\+\+Musterweg::12a\+Musterstadt\+\+12345\+DE'\s*RFF\+Z46:2'/].map(m => m.test(n['55622'].t)), [true, true, true, true], `${stand} 55622 mit A02`);
    gleich([/A02/.test(n['55180'].t + n['55626'].t), /RFF\+Z48/.test(n['55626'].t)], [false, false], `${stand}: übrige Rückmeldungen ohne Anmerkung`);
    gleich([/UNH\+\d+\+IFTSTA:D:18A:UN:2\.(0g|1)'/.test(n['21047'].t), n['21047'].t.includes("STS+Z43+Z47+A01:E_0626'"), n['21047'].t.includes(`RFF+ACW:${n['55622'].nr}'`)], [true, true, true], `${stand} 21047`);
    const val = await validator.evaluate(async t => { document.getElementById('eingabe').value = t; await starte(); return document.getElementById('ampel').textContent; }, n['21047'].t);
    gleich(/^fehlerfrei/.test(val), true, `${stand} 21047: Validatorseite „${val}“`);
    await p.click('[data-brille="LFZ"]');
    gleich(await p.$$eval('ol.post [data-pid]', b => b.map(x => x.dataset.pid)), ['55038'], `${stand}: Postfach LFZ`);

    await p.click('[data-brille="ALLE"]');
    const [ladung] = await Promise.all([p.waitForEvent('download'), p.click('[data-zip]')]);
    const zip = await ladung.path();
    const py = spawnSync('python3', ['-I', '-c', 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps([[i, z.read(i).decode("utf-8-sig" if i.endswith("csv") else "latin-1")] for i in z.namelist()]))', zip], { encoding: 'utf8' });
    const inhalt = py.status === 0 ? JSON.parse(py.stdout) : [];
    gleich(py.status, 0, `${stand}: ZIP lesbar ${py.stderr}`);
    gleich(inhalt.slice(1).map(x => x[0].slice(0, 8)), Object.keys(n).length ? await p.evaluate(() => lauf.nachrichten.map((x, i) => String(i + 1).padStart(2, '0') + '_' + x.pid)) : null, `${stand}: Reihenfolge im ZIP`);
    gleich(inhalt.slice(1).map(x => x[1]), await p.evaluate(() => lauf.nachrichten.map(x => EdiSpeichern.inhalt(x.text))), `${stand}: Inhalt im ZIP`);
    gleich(inhalt[0] && inhalt[0][1].trim().split('\r\n').length, inhalt.length, `${stand}: Übersicht mit einer Zeile je Nachricht`);

    // Anmeldung am letzten möglichen Tag: Die Rückmeldung geht am Tag des Lieferbeginns raus und beantwortet trotzdem beide Zeiträume
    const spaet = await p.evaluate(async () => {
      const l = P.neu(A, STAND, Object.assign({}, lauf.lage, { mitKuendigung: false, mitLFZ: false, anmeldung: F.tagVorLetztemWerktag(lauf.lage.beginn) }));
      for (let a; (a = P.naechste(l));) await P.entscheide(l, a.id, { ueblich: true, option: a.id === 'rueckmelden' ? 'nein' : undefined }, umgebung);
      const t = pid => P.nachricht(l, pid);
      return [(t('55616').text.match(/RFF\+Z(49|53)::/g) || []).length === (t('55622').text.match(/STS\+E01/g) || []).length, l.nachrichten.filter(x => x.pruefung.res.zusammenfassung.fehler).map(x => x.pid)];
    });
    gleich(spaet, [true, []], `${stand}: Rückmeldung zu jedem Zeitraum der 55616`);
    await p.close();
  }

  // Prüfschritte von Hand: Widerspruch des LFA, spätere Antworten verfallen bei einer Änderung
  const hand = await oeffne('202610', 'Europe/Berlin');
  await hand.evaluate(async () => { for (const o of ['senden', 'ja', 'nein', 'senden', 'senden']) await entscheide(P.naechste(lauf).id, o); });
  await hand.click('[data-brille="LFA"]'); await hand.click('[data-pruefen="1"]');
  gleich(await hand.$$eval('.wahl button', b => b.map(x => x.textContent)), ['Nicht antworten'], 'vor der Prüfung ist nur Schweigen möglich');
  await hand.click('[data-nr="20"][data-antwort="true"]'); await hand.click('[data-nr="70"][data-antwort="false"]'); await hand.click('[data-nr="90"][data-antwort="true"]');
  gleich([(await hand.textContent('.ergebnis')).slice(0, 12), await hand.textContent('.wahl button')], ['Ergebnis A35', 'Widersprechen (A35)'], 'Ergebnis der Prüfung');
  await hand.click('[data-nr="70"][data-antwort="true"]');
  gleich(await hand.$$eval('.handpruefung [data-antwort="true"]', b => b.map(x => x.dataset.nr + x.getAttribute('aria-pressed'))), ['20true', '70true', '80false'], 'geänderte Antwort');
  await hand.click('[data-nr="80"][data-antwort="false"]'); await hand.click('[data-nr="90"][data-antwort="true"]'); await hand.click('.wahl button');
  await hand.waitForFunction(() => P.naechste(lauf).id === 'anmeldungAntwort' && !beschaeftigt);
  await hand.click('[data-brille="NB"]');
  gleich(await hand.$$eval('.wahl button', b => b.map(x => x.textContent)), ['Ablehnen (A50)'], 'NB muss ablehnen');
  await hand.click('.wahl button'); await hand.waitForFunction(() => !P.naechste(lauf) && !beschaeftigt);
  gleich(await hand.textContent('.aufgabe h2'), 'Die Anmeldung ist abgelehnt', 'Schluss');
  await hand.close();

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
  // 55003: Code des LFA (STS+Z35) nur zu A50; 55616: CCI+Z69 nur mit technischer Einrichtung [82]
  const voll2 = await voll.evaluate(() => {
    const waehle = pid => { document.getElementById('pruefi').value = pid; onPruefi(); }, setze = (seg, code, de, w, unter) => {
      const pos = AhbFormEngine.teile(formMeta[document.getElementById('pruefi').value]).pos;
      const j = pos.findIndex(i => i.seg === seg && i.des.some(d => (d.codes || []).some(c => c[0] === code)));
      document.getElementById(`f_p1_${j}_${pos[j].des.findIndex(d => d.de === de)}`).value = w; };
    waehle('55003'); const z35 = Array.from(document.querySelectorAll('#posListe .segblock')).find(e => /dritten Marktbeteiligten/.test(e.textContent)).querySelector('select').value;
    return [z35, ...['ZH8', 'ZH7'].map(v => { waehle('55616'); setze('LOC', 'Z16', '3225', '51238696781'); setze('RFF', 'Z49', '1156', '1'); setze('DTM', 'Z25', '2380', '01.02.2027 00:00');
      setze('SEQ', 'ZH6', '1050', '1'); setze('CAV', v, '7111', v); erzeuge(); const t = document.getElementById('ediOut').value; return [t.includes('CAV+' + v), t.includes('CCI+Z69')]; })];
  });
  gleich(voll2, ['', [true, false], [true, true]], 'Vollformular 55003 und 55616');
  await browser.close();
  console.log(fehler ? `PROZESSKETTE: ${fehler} von ${gesamt} FEHLER` : `PROZESSKETTE: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
