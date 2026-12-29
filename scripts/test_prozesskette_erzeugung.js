// test_prozesskette_erzeugung.js — „Lieferantenwechsel“, „Neuanlage“ und „100-%-LF-Zuordnung“ für erzeugende Marktlokationen (Strom):
// jede Ausgangslage in beiden Formatständen, jeder Verlauf. Dazu Inhalte, Reihenfolgen, Fristen und Einwände.
// Aufruf: node scripts/test_prozesskette_erzeugung.js
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const verlaeufe = require('./kette_verlaeufe.js');
const ROOT = 'file://' + path.join(__dirname, '..') + '/';
let gesamt = 0, fehler = 0;
function gleich(ist, soll, text) {
  gesamt++;
  if (JSON.stringify(ist) !== JSON.stringify(soll)) { fehler++; console.log(` FAIL ${text}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); }
}
const STAMM = ['55616 NB LFN', '55175 NB LFN', '55617 NB LFN', '55620 NB LFN'], RUECK = ['55622 LFN NB', '55180 LFN NB', '55623 LFN NB', '55626 LFN NB'];
const mitTranche = [...STAMM, '55619 NB LFN', ...RUECK, '55625 LFN NB'], ohneTranche = [...STAMM, ...RUECK];
const KUENDIGUNG = ['55016 LFN LFA', '55017 LFA LFN'], ANFRAGE = ['55077 LFN NB', '55036 NB LFN', '55010 NB LFA'];
// [Kette, Fall, geänderte Angaben, Weg, Folge „PID VON AN“, letzter Antwortcode des NB]
const FAELLE = [
  ['erzeugung', 'praemie', {}, 'abgemeldet', [...KUENDIGUNG, '55004 LFA NB', '55005 NB LFA', '55077 LFN NB', '55078 NB LFN', ...ohneTranche], '55078 A58'],
  ['erzeugung', 'praemie', {}, 'angefragt', [...KUENDIGUNG, ...ANFRAGE, '55011 LFA NB', '55078 NB LFN', '55037 NB LFA', ...ohneTranche], '55078 A58'],
  ['erzeugung', 'praemie', {}, 'schweigt', [...KUENDIGUNG, ...ANFRAGE, '55078 NB LFN', '55037 NB LFA', ...ohneTranche], '55078 A58'],
  ['erzeugung', 'praemie', {}, 'widerspricht', [...KUENDIGUNG, ...ANFRAGE, '55012 LFA NB', '55080 NB LFN'], '55080 A57'],
  ['erzeugung', 'praemie', { mitLFZ: true }, 'angefragt', [...KUENDIGUNG, ...ANFRAGE, '55011 LFA NB', '55078 NB LFN', '55037 NB LFA', '55038 NB LFZ', ...ohneTranche], '55078 A58'],
  ['erzeugung', 'einspeise', {}, 'angefragt', [...ANFRAGE, '55011 LFA NB', '55078 NB LFN', '55037 NB LFA', ...ohneTranche], '55078 A58'],
  ['erzeugung', 'ausfall', {}, 'angefragt', [...ANFRAGE, '55011 LFA NB', '55078 NB LFN', '55037 NB LFA', ...ohneTranche], '55078 A58'],
  ['erzeugung', 'tranche', {}, 'angefragt', [...KUENDIGUNG, ...ANFRAGE, '55011 LFA NB', '55078 NB LFN', '55037 NB LFA', ...mitTranche], '55078 A58'],
  ['erzeugung', 'anteil', {}, 'angefragt', [...KUENDIGUNG, ...ANFRAGE, '55011 LFA NB', '55078 NB LFN', '55037 NB LFA', ...mitTranche], '55078 A55'],
  ['erzeugung', 'anteil', {}, 'widerspricht', [...KUENDIGUNG, ...ANFRAGE, '55012 LFA NB', '55080 NB LFN'], '55080 A53'],
  ['erzeugung', 'anteil', { mitKuendigung: false, form: 'einspeise' }, 'direkt', ['55077 LFN NB', '55078 NB LFN', ...mitTranche], '55078 A56'],
  ['erzeugung', 'andere', {}, 'messung', [...KUENDIGUNG, '55004 LFA NB', '55005 NB LFA', '55077 LFN NB', '55080 NB LFN'], '55080 A24'],
  ['neuanlageErzeugung', 'sofort', {}, 'zugeordnet', ['55601 LFN NB', '55603 NB LFN', ...ohneTranche], '55603 A18'],
  ['neuanlageErzeugung', 'anteil', {}, 'zugeordnet', ['55601 LFN NB', '55603 NB LFN', ...mitTranche], '55603 A18'],
  ['neuanlageErzeugung', 'spaeter', {}, 'zugeordnet', ['55601 LFN NB', '55603 NB LFN', ...ohneTranche], '55603 A18'],
  ['neuanlageErzeugung', 'sofort', { form: 'andere' }, 'messung', ['55601 LFN NB', '55605 NB LFN'], '55605 A19'],
  ['neuanlageErzeugung', 'nichtGefunden', {}, 'nichtGefunden', ['55601 LFN NB', '55605 NB LFN'], '55605 A16'],
  ['zuordnung', 'ohnePflicht', {}, 'zugeordnet', ['55607 NB LFN', '55608 LFN NB'], '55608 A01'],
  ['zuordnung', 'rest', {}, 'schweigt', ['55607 NB LFN', '55607 NB LFN'], '55607 '],
  ['zuordnung', 'mitPflicht', {}, 'schweigt', ['55607 NB LFN', '55607 NB LFN', '55037 NB LFA'], '55607 '],
  ['zuordnung', 'ganz', {}, 'zugeordnet', ['55607 NB LFN', '55608 LFN NB', '55037 NB LFA'], '55608 A01'],
  ['zuordnung', 'ganz', { mitLFA: false }, 'abgelehnt', ['55607 NB LFN', '55609 LFN NB'], '55609 A99'],
  ['zuordnung', 'tranchiert', { mitLFA: true }, 'zugeordnet', ['55607 NB LFN', '55608 LFN NB', '55037 NB LFA'], '55608 A01'],
  ['zuordnung', 'rueckwirkend', {}, 'schweigt', ['55607 NB LFN', '55607 NB LFN'], '55607 ']
];
const INHALT = {   // je Kette und Fall: [Prüf-ID, Teile, die darin stehen, Muster, das fehlt]
  'erzeugung praemie': [['55016', ["STS+7++E03+ZW3'", "LOC+Z16+51238696781'"]], ['55077', ["STS+7++E03+ZW0'", "PIA+5+9991000002404:Z11'CCI+Z66'CAV+ZH9:::9991000002420'", "PIA+5+9991000002066:Z11'", "CCI+Z23++DE:LAND:293'"], /9991000002090/],
    ['55078', ["LOC+Z20+D417MLM8164'"], /LOC\+Z21|SEQ\+Z15/], ['55616', ["CCI+++Z34'CAV+Z37'", "CCI+++Z89'CAV+:::Z10'", "CCI+Z22++Z91'", "CCI+Z24++Z98'", "SEQ+Z40+2'"]], ['55175', ["RFF+Z31:9992000000034'", "RFF+Z37:D417MLM8164'RFF+Z33:9992000001058'"]], ['55617', ["QTY+Z44:750:KWT'CCI+Z50'CAV+ZF5'"]]],
  'erzeugung einspeise': [['55010', ["STS+7++E03+ZW3'"]], ['55616', ["CCI+++Z34'CAV+Z33'", "CCI+Z22++Z91'"]]],
  'erzeugung tranche': [['55010', ["STS+7++E03+ZW5'", "LOC+Z21+51238696806'"], /LOC\+Z16/], ['55077', ["STS+7++E03+ZW1'", "LOC+Z21+51238696806'"], /LOC\+Z16|9991000002090/], ['55078', ["LOC+Z16+51238696781'", "LOC+Z21+51238696806'", "SEQ+Z15'QTY+11:60:P1'CCI+Z37++ZD1'"]], ['55619', ["LOC+Z21+51238696806'", "SEQ+Z15+2'"]]],
  'erzeugung anteil': [['55077', ["STS+7++E03+ZW2'", "LOC+Z16+51238696781'", "PIA+5+9991000002090:Z11'CCI+Z66'CAV+ZH9:::9991000003014'CAV+ZV4:::60'"], /LOC\+Z21/]],
  'erzeugung andere': [['55077', ["CAV+ZH9:::9991000002446'"], /9991000002066|CCI\+Z23/]],
  'neuanlageErzeugung sofort': [['55601', ["STS+7++E02+ZW0'", "CCI+++E13'CAV+Z30:::1MUS0012345678'", "NAD+Z60++++Musterweg::12+Musterstadt++12345+DE'"], /LOC\+/]],
  'neuanlageErzeugung anteil': [['55601', ["STS+7++E02+ZW2'", "CAV+ZV4:::60'"]], ['55603', ["LOC+Z21+51238696806'"]]],
  'zuordnung ohnePflicht': [['55607', ["BGM+E01+", "STS+7++E03+ZW8'", "CCI+++Z34'CAV+Z33'"], /LOC\+Z21/], ['55608', [":E_0603'", "CAV+ZV4:::11XMUSTER-LFN--8'"]]],
  'zuordnung rest': [['55607', ["BGM+Z89+", "LOC+Z21+51238696806'", "QTY+11:40:P1'"]]],
  'zuordnung mitPflicht': [['55607', ["STS+7++E03+ZW9'"], /LOC\+Z21/], ['55037', ["LOC+Z21+51238696905'", "STS+7++ZC8+ZW3'"], /LOC\+Z16/]],
  'zuordnung ganz': [['55607', ["STS+7++E03+ZX0'", "CCI+Z22++Z92'"]]], 'zuordnung tranchiert': [['55607', ["STS+7++E03+ZX1'", "LOC+Z21+51238696806'"]]]
};

(async () => {
  const browser = await chromium.launch();
  const validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  const pruefe = s => validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent; }, s);
  for (const stand of ['202604', '202610']) {
    const seiten = {};
    for (const k of ['erzeugung', 'neuanlageErzeugung', 'zuordnung']) {
      const p = seiten[k] = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 } })).newPage();
      p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
      p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
      await p.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=${k}`);
      await p.waitForSelector('[data-weg]');
    }
    const setze = async (p, mehr) => {
      if (!await p.isVisible('#lageFelder')) await p.click('details.lage summary');
      for (const [k, v] of Object.entries(mehr)) await (typeof v === 'boolean' ? p.setChecked('#l_' + k, v) : /^(gv|form|fallNr)$/.test(k) ? p.selectOption('#l_' + k, v) : p.fill('#l_' + k, v));
      await p.click('#uebernehmen');
      return p.isVisible('#lageFehler').then(x => x ? p.textContent('#lageFehler') : '');
    };
    const spiele = async (p, weg) => {
      await p.click(`[data-weg="${weg}"]`);
      await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
      return p.evaluate(() => lauf.nachrichten.map(n => ({ pid: P.pruefId(n.pid), code: n.code, weg: [P.pruefId(n.pid), n.von, n.an].join(' '), text: n.text.replace(/\n/g, ''), zeit: n.zeit.toISOString(), fehler: n.pruefung.res.zusammenfassung.fehler })));
    };
    for (const [kette, fall, mehr, weg, folge, ende] of FAELLE) {
      const p = seiten[kette], wo = `${stand} ${kette} ${fall} ${JSON.stringify(mehr)} ${weg}`;
      await p.click(`[data-fall="${fall}"]`);
      if (Object.keys(mehr).length) gleich(await setze(p, mehr), '', `${wo}: ohne Einwand`);
      const n = await spiele(p, weg);
      gleich(n.map(x => x.weg), folge, `${wo}: Reihenfolge`);
      gleich(n.some(x => `${x.pid} ${x.code || ''}` === ende), true, `${wo}: Antwort ${ende}`);
      for (const x of n) gleich([x.fehler, /^fehlerfrei/.test(await pruefe(x.text))], [0, true], `${wo} ${x.pid}: Validatorseite`);
      if (!Object.keys(mehr).length) for (const [pid, da, weg2] of INHALT[`${kette} ${fall}`] || []) {
        const x = n.filter(y => y.pid === pid).pop();
        if (!x) continue;
        gleich(da.filter(y => !x.text.includes(y)), [], `${wo} ${pid}: Inhalt`);
        if (weg2) gleich(weg2.test(x.text), false, `${wo} ${pid}: ohne ${weg2}`);
      }
      // Rückwirkend: Die Zuordnung ohne Antwort folgt erst am nächsten Werktag
      if (fall === 'rueckwirkend') gleich(n[0].zeit.slice(0, 10) < n[1].zeit.slice(0, 10), true, `${wo}: Frist II`);
    }
    // Jeder Verlauf je Ausgangslage
    for (const [k, liste] of [['erzeugung', ['praemie', 'einspeise', 'ausfall', 'tranche', 'anteil', 'andere']], ['neuanlageErzeugung', ['sofort', 'anteil', 'spaeter', 'nichtGefunden']], ['zuordnung', ['ohnePflicht', 'rest', 'mitPflicht', 'ganz', 'tranchiert', 'rueckwirkend']]])
      for (const f of liste) { await seiten[k].click(`[data-fall="${f}"]`); const r = await verlaeufe(seiten[k], () => false, true); gleich(r.maengel, [], `${stand} ${k} ${f}: ${r.verlaeufe} Verläufe`); }

    // Kurze Fristen: Der Entscheidungsbaum lehnt ab, obwohl die Meldung selbst möglich ist
    const E = seiten.erzeugung;
    for (const [fall, code] of [['praemie', 'A28'], ['tranche', '55078'], ['anteil', 'A44']]) {
      await E.click(`[data-fall="${fall}"]`);
      const l = await E.evaluate(() => { const F = EdiFristen, a = F.werktag(lauf.lage.beginn, -4); return { mitKuendigung: false, anmeldung: F.datum(a) }; });
      await setze(E, l);
      const n = await spiele(E, 'angefragt'), letzte = n.find(x => /^55(078|080)$/.test(x.pid));
      gleich(code === '55078' ? letzte.pid : letzte.code, code, `${stand} ${fall}: Anmeldung vier Werktage vorher`);
    }
    // Einwände und freigegebene Felder
    await E.click('[data-fall="einspeise"]'); gleich(/keinen Stromabnahmevertrag/.test(await setze(E, { mitKuendigung: true })), true, `${stand}: Kündigung beim LF des Netzbetreibers`);
    await E.click('[data-fall="ausfall"]'); gleich(/nur für die ganze Marktlokation/.test(await setze(E, { gv: '2' })), true, `${stand}: Tranche in der Ausfallvergütung`);
    await E.click('[data-fall="praemie"]'); gleich([await E.isDisabled('#l_tranche'), await E.isDisabled('#l_anteil')], [true, true], `${stand}: ohne Tranche`);
    gleich(/größer als 0 und kleiner als 100/.test(await setze(E, { gv: '3', anteil: '100' })), true, `${stand}: Anteil`);
    const Z = seiten.zuordnung;
    await Z.click('[data-fall="ganz"]'); gleich(/Restmenge gibt es nur im Fall 1/.test(await setze(Z, { mitLFA: false, restmenge: true })), true, `${stand}: Restmenge`);
    await Z.click('[data-fall="ohnePflicht"]'); gleich(/letzten Werktag vor dem Beginn/.test(await setze(Z, { ankuendigung: await Z.evaluate(() => EdiFristen.datum(EdiFristen.werktag(lauf.lage.beginn, -3))) })), true, `${stand}: zu früh angekündigt`);
    for (const p of Object.values(seiten)) await p.close();
  }

  // Vollformular 55080: Ohne Antwortcode des LFA entsteht kein STS+Z35, obwohl die Lokationsart vorausgewählt ist
  const f = await browser.newPage();
  await f.goto(ROOT + 'Stammdaten/UTILMD/Strom/vollformular.html?stand=202610');
  const z35 = await f.evaluate(() => { document.getElementById('pruefi').value = '55080'; onPruefi(); document.querySelectorAll('.field input').forEach(e => { if (!e.value && /TN|Vorgang/.test((e.closest('.segblock') || e).textContent)) e.value = 'V1'; }); erzeuge(); return document.getElementById('ediOut').value; });
  gleich([/RFF\+TN/.test(z35), /STS\+Z35/.test(z35)], [true, false], 'Vollformular 55080 ohne STS+Z35');
  await browser.close();
  console.log(fehler ? `PROZESSKETTE-ERZEUGUNG: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `PROZESSKETTE-ERZEUGUNG: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
