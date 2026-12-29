// test_prozesskette_netznutzung.js — „Lieferschein und Netznutzungsabrechnung Strom“: Jahres-, Monats- und Abschlagsrechnung in beiden
// Formatständen, mit und ohne Fehler des NB, jeder Verlauf. Dazu Beträge, Verweise, Prüfwege durch E_0406/E_0407 und die Ausgangslage.
// Aufruf: node scripts/test_prozesskette_netznutzung.js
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
const LS_TURNUS = '21035A03 21035A04 21035A05 21035A07 21035A08 21035A10', LS_MONAT = '21035A03 21035A05 21035A12 21035A15 21035A16', NACH = '29001A99 29001Z58 29001Z62', STORNO = '33002A01 33002A02 33002A03 33002A04 33002A05 33002A06 33002A07';
// Folge der Prüf-IDs auf dem genannten Weg und alle Antwortcodes der Ausgangslage
const FAELLE = [
  ['turnus', {}, 'ueblich', '13019 21035 31002 33001', `${LS_TURNUS} ${NACH} 2900228 33003A02 33003_2AC1 33004A33 33004A35`],
  ['monat', {}, 'ueblich', '13015 13016 21035 31002 33001', `${LS_MONAT} ${NACH} 2900228 33003A02 33003_2AC1 33004A45 33004A47`],
  ['abschlag', {}, 'ueblich', '31001 33001', '29001A99 29001Z58 33003A02 33003_2AC1 33004A26'],
  ['menge', {}, 'ueblich', '13019 21035 13006 13019 21035 31002 33001', `${LS_TURNUS} 21035_2A05 ${NACH} 2900228 ${STORNO} 33002A99 33003A02 33003_2AC1 33004A33 33004A35`],
  ['menge', {}, 'nachZahlung', '13019 31002 33001 31004 33001 13006 13019 21035 31002 33001'],
  ['preis', {}, 'ueblich', '13019 21035 31002 33004 31004 31002 33001', `${LS_TURNUS} ${NACH} 2900228 ${STORNO} 33002A99 33003A02 33003_2AC1 33004A33 33004A35`],
  ['preis', {}, 'nachZahlungPreis', '13019 21035 31002 33001 31004 33001 31002 33001'],
  ['monat', { fehler: 'menge' }, 'ueblich', '13015 13016 21035 13006 13016 21035 31002 33001', `${LS_MONAT} 21035_2A05 ${NACH} 2900228 ${STORNO} 33002A99 33003A02 33003_2AC1 33004A45 33004A47`],
  ['abschlag', { fehler: 'preis' }, 'ueblich', '31001 33004 31004 31001 33001', `29001A99 29001Z58 ${STORNO} 33002A08 33002A99 33003A02 33003_2AC1 33004A26`],
  ['turnus', {}, 'genehmigt', '13019 31002 33001'], ['turnus', {}, 'entkraeftet', '13019 21035 31002 33003 29001 33001'], ['turnus', {}, 'klaerung', '13019 21035 31002 33003 29001 33003']
];
const zahl = (t, q) => Number((new RegExp(`MOA\\+${q}:(-?[\\d.]+)`).exec(t) || [])[1]), rund = x => Math.round(x * 100) / 100, bgm = t => /BGM\+\w+\+(\w+)/.exec(t)[1];

(async () => {
  const browser = await chromium.launch();
  const validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  for (const stand of ['202604', '202610']) {
    const p = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 } })).newPage();
    p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
    p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
    await p.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=netznutzung`);
    await p.waitForSelector('[data-weg]');
    const oeffne = async () => { if (!await p.isVisible('#l_art')) await p.click('details.lage summary'); };
    for (const [fall, mehr, weg, folge, codes] of FAELLE) {
      const wo = `${stand} ${fall}${mehr.fehler ? '+' + mehr.fehler : ''} ${weg}`;
      await p.click(`[data-fall="${fall}"]`);
      gleich(await p.$$eval('#faelle [aria-pressed="true"]', b => b.map(x => x.dataset.fall)), [fall], `${wo}: Fall markiert`);
      if (mehr.fehler) { await oeffne(); await p.selectOption('#l_fehler', mehr.fehler); await p.click('#uebernehmen'); }
      await p.click(`[data-weg="${weg}"]`);
      await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
      const { n, wege, l } = await p.evaluate(() => ({ l: lauf.lage, n: lauf.nachrichten.map(n => ({ pid: n.pid, nr: nummer(n.pid), text: n.text.replace(/\n/g, ''), fehler: n.pruefung.res.zusammenfassung.fehler })),
        wege: [].concat(...lauf.entscheidungen.map(e => P.pruefweg(lauf, P.bisherige(lauf, P.aufgabe(lauf, e.aufgabe))).map(w => ({ ebd: w.ebd, code: w.code, schritte: w.schritte.map(s => [s.nr, s.antwort, !!s.frage]) })))) }));
      gleich(n.map(x => x.nr).join(' '), folge, `${wo}: Reihenfolge`);
      for (const x of n) {
        const val = await validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent; }, x.text);
        gleich([x.fehler, /^fehlerfrei/.test(val)], [0, true], `${wo} ${x.pid}: Validatorseite „${val}“`);
      }
      // Rechnungen: Positionen, Summen, Verweis auf den gültigen Lieferschein, Menge wie dort
      const da = (...pids) => n.filter(x => pids.includes(x.pid)).pop(), alt = da('31001', '31002'), neu = da('31001_2', '31002_2'), storno = da('31004');
      const rechnungen = [alt, neu].filter(Boolean).map(r => {
        const teil = r.text.split("UNS+S'"), pos = teil[0].split("LIN+").slice(1).map(x => { const w = q => Number((q.exec(x) || [])[1]); return { netto: zahl(x, 203), soll: rund(w(/QTY\+47:([\d.]+)/) * (w(/QTY\+136:(\d+)/) || 1) * w(/PRI\+CAL:([\d.]+)/)), menge: w(/QTY\+47:([\d.]+):KWH/), preis: w(/PRI\+CAL:([\d.]+)/) }; });
        const netto = rund(pos.reduce((s, x) => s + x.netto, 0)), ust = rund(netto * 0.19), letzterLs = n.slice(0, n.indexOf(r)).filter(x => /^1301[69]/.test(x.nr)).pop();
        gleich(pos.map(x => x.netto), pos.map(x => x.soll), `${wo} ${r.pid}: Beträge der Positionen`);
        gleich([125, 161, 77, 9].map(q => zahl(teil[1], q)), [netto, ust, rund(netto + ust), rund(netto + ust)], `${wo} ${r.pid}: Summen`);
        if (letzterLs) gleich([(/RFF\+ACE:(\w+)/.exec(r.text) || [])[1], pos[pos.length - 1].menge], [bgm(letzterLs.text), Number(/QTY\+Z31:([\d.]+)/.exec(letzterLs.text)[1])], `${wo} ${r.pid}: Lieferschein`);
        return pos[pos.length - 1];
      });
      const falsch = { menge: 'mengeFalsch', preis: fall === 'abschlag' ? 'abschlagFalsch' : 'preisFalsch' }[l.fehler], letzte = rechnungen[rechnungen.length - 1], richtig = fall === 'abschlag' ? { preis: Number(l.abschlag) } : { menge: Number(l.menge), preis: Number(l.arbeitspreis) };
      gleich(Object.fromEntries(Object.keys(richtig).map(k => [k, letzte[k]])), richtig, `${wo}: am Ende stimmen Menge und Preis`);
      if (neu) gleich(l.fehler === 'menge' ? rechnungen[0].menge : rechnungen[0].preis, Number(l[falsch]), `${wo}: Fehler in der ersten Rechnung`);
      if (storno) gleich([[77, 9, 125, 161].map(q => zahl(storno.text, q)), /RFF\+OI:(\w+)/.exec(storno.text)[1], /IMD\+\+(\w+)/.exec(storno.text)[1]], [[77, 9, 125, 161].map(q => -zahl(alt.text, q)), bgm(alt.text), /IMD\+\+(\w+)/.exec(alt.text)[1]], `${wo}: Storno mit umgekehrten Beträgen`);
      n.filter(x => /^330/.test(x.nr)).forEach(x => {
        const auf = [alt, neu, storno].filter(Boolean).find(r => bgm(r.text) === /DOC\+\d+\+(\w+)/.exec(x.text)[1]), f = zahl(auf.text, 9);
        gleich([zahl(x.text, 9), zahl(x.text, 12)], [f, x.nr === '33001' ? f : 0], `${wo} ${x.pid}: Forderung und Zahlung`); });
      const grund = da('33004') || fall !== 'abschlag' && weg === 'entkraeftet' && da('33003');
      if (grund) gleich(/FTX\+ABO\+\+\+(Erwartete[^']*)'/.exec(grund.text)[1].replace(/\?(.)/g, '$1'), { turnus: `Erwarteter Abrechnungszeitraum: ${l.von.slice(8) === '01' ? '15' : ''}.${l.von.slice(5, 7)}.${l.von.slice(0, 4)} bis ${l.bis.split('-').reverse().join('.')}`, preis: `Erwarteter Preis: ${l.arbeitspreis} EUR/kWh`, abschlag: `Erwartete Abschlagshöhe: ${l.abschlag} EUR netto` }[fall], `${wo}: erwarteter Wert`);
      if (da('13006')) gleich(/RFF\+ACW:(\w+)/.exec(da('13006').text)[1], bgm(da('13019', '13016').text), `${wo}: Storno des Lieferscheins`);
      if (da('33003_2')) gleich(/RFF\+ACW:(\w+)/.exec(da('33003_2').text)[1], bgm(da('29001').text), `${wo}: Bezug auf die COMDIS`);
      if (da('13015')) gleich([/BGM\+Z27/.test(da('13015').text), (da('13015').text.match(/DTM\+306/g) || []).length <= 2, da('13015').text.includes('QTY+220:171000')], [true, true, true], `${wo}: Werte vor dem Lieferbeginn`);
      // Prüfwege: bekannte Prüfschritte, Folge laut Entscheidungsbaum, richtiges Ende
      gleich(await p.evaluate(wege => wege.filter(w => { const v = ebdPfade[STAND][w.ebd].verzweigungen; let code = '';
        const ok = w.schritte.every(([nr, a], i) => { const z = v[nr] && v[nr].find(x => x[0] === a); if (!z) return false; code = z[2] || code; const naechster = w.schritte[i + 1]; return naechster ? z[1] === naechster[0] : !v[z[1]]; });
        return !ok || code !== w.code; }).map(w => w.ebd + ' ' + w.code), wege.filter(w => w.schritte.every(s => s[2]))), [], `${wo}: Prüfwege`);
      gleich(wege.every(w => w.schritte.length > 0 && w.schritte.every(s => s[2])), true, `${wo}: Prüfschritte mit Text`);
      if (!codes) continue;
      const r = await verlaeufe(p, () => false, true);
      gleich(r.maengel, [], `${wo}: ${r.verlaeufe} Verläufe`);
      gleich(r.codes.join(' '), codes.split(' ').sort().join(' '), `${wo}: Antwortcodes`);
    }

    // Ausgangslage: freigegebene Felder und Einwände
    await p.click('[data-fall="turnus"]'); await oeffne();
    const an = () => p.$$eval('#lageFelder input:not(:disabled)', e => e.map(x => x.id.slice(2)).filter(x => /menge|preis|leistung|abschlag/i.test(x)));
    gleich(await an(), ['menge', 'grundpreis', 'arbeitspreis'], `${stand}: Felder der Jahresrechnung`);
    await p.selectOption('#l_art', 'monat'); await p.selectOption('#l_fehler', 'preis');
    gleich(await an(), ['menge', 'leistung', 'arbeitspreis', 'preisFalsch', 'leistungspreis', 'vorMenge', 'vorLeistung1', 'vorLeistung2'], `${stand}: Felder der Monatsrechnung`);
    await p.click('#uebernehmen');
    gleich(/genau einen Kalendermonat/.test(await p.textContent('#lageFehler')), true, `${stand}: Zeitraum der Monatsrechnung`);
    await p.click('[data-fall="abschlag"]'); await oeffne(); await p.selectOption('#l_fehler', 'menge'); await p.click('#uebernehmen');
    gleich(/keinen Lieferschein/.test(await p.textContent('#lageFehler')), true, `${stand}: Abschlag ohne Lieferschein`);
    // Das höchste Monatsmaximum des Jahres steht im Lieferschein, auch wenn es vor dem Lieferbeginn lag
    await p.click('[data-fall="monat"]'); await oeffne(); await p.fill('#l_vorLeistung1', '80.5'); await p.click('#uebernehmen'); await p.click('[data-weg="ueblich"]');
    await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
    const t = await p.evaluate(() => Object.fromEntries(lauf.nachrichten.map(n => [n.pid, n.text.replace(/\n/g, '')])));
    const vormonat = /QTY\+220:80\.5'DTM\+306:(\d{6}):610/.exec(t['13015'])[1];
    gleich([t['13016'].includes(`QTY+Z31:80.5'DTM+306:${vormonat}:610'`), t['31002'].includes('QTY+47:80.5:KWT')], [true, true], `${stand}: Jahresmaximum aus der Zeit vor dem Lieferbeginn`);
    await p.close();
  }
  await browser.close();
  console.log(fehler ? `PROZESSKETTE-NETZNUTZUNG: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `PROZESSKETTE-NETZNUTZUNG: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})();
