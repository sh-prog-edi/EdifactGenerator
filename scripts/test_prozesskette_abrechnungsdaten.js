// test_prozesskette_abrechnungsdaten.js — „Abrechnungsdaten Strom“: alle neun Auslöser in beiden Formatständen, jeder Verlauf,
// Zeiträume und Gruppen in den Nachrichten, zu späte Bestellung, ruhende Rolle ÜNB, Ausgangslage. Aufruf: node scripts/test_prozesskette_abrechnungsdaten.js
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
const BESTELLUNG = ['17133 LFN NB', '19133 NB LFN'], NNA = ['55218 NB LFN', '55220 LFN NB'], BK = ['55126 NB LFN', '55156 LFN NB'], MIT = ['55126 NB LFN', '55613 NB UENB', '55156 LFN NB', '55614 UENB NB'];
const CB = '19133A20 19133A99', CV = '19133A20 19133A28 19133A29 19133A99', CD = '21047_1A02 21047_1A03 21047_1A05 21047_1A06', CU = '21047_2A02 21047_2A03 21047_2A05 21047_2A06';
const FAELLE = {   // Auslöser, Haken „ÜNB aggregiert“: Folge des üblichen Wegs und Codes, die die Prüfungen ergeben
  modul1: { folge: BESTELLUNG.concat(NNA), codes: CB }, zahlung: { folge: BESTELLUNG.concat(NNA), codes: CB },
  clearingNna: { folge: ['55220 LFN NB', '21047 NB LFN'].concat(NNA), codes: CD }, nbNna: { folge: NNA, codes: '' },
  verbrauch: { folge: BESTELLUNG.concat(BK), codes: CB }, bilanzkreis: { folge: BESTELLUNG.concat(BK), codes: CV }, bilanzkreisUenb: { fall: 'bilanzkreis', folge: BESTELLUNG.concat(MIT), codes: CV },
  clearingBk: { folge: ['55156 LFN NB', '21047 NB LFN'].concat(BK), codes: CD }, nbBk: { folge: BK, codes: '' }, uenb: { folge: ['55614 UENB NB', '21047 NB UENB'].concat(MIT), codes: CU }
};

(async () => {
  const browser = await chromium.launch();
  const validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  for (const stand of ['202604', '202610']) {
    const p = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 } })).newPage();
    p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
    p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
    await p.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=abrechnungsdaten`);
    await p.waitForSelector('[data-weg]');
    const spiele = async weg => {
      await p.click(`[data-weg="${weg}"]`);
      await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
      return p.evaluate(() => lauf.nachrichten.map(n => ({ pid: n.pid, weg: [nummer(n.pid), n.von, n.an].join(' '), text: n.text.replace(/\n/g, ''), fehler: n.pruefung.res.zusammenfassung.fehler })));
    };
    // Ausgangslage über die Maske setzen
    const setze = async (anlass, mehr) => {
      if (!await p.isVisible('#l_anlass')) await p.click('details.lage summary');
      await p.selectOption('#l_anlass', anlass);
      for (const [k, v] of Object.entries(mehr || {})) await (typeof v === 'boolean' ? p.setChecked('#l_' + k, v) : p.fill('#l_' + k, v));
      await p.click('#uebernehmen');
    };
    const dtm = (q, tag) => p.evaluate(([q, tag]) => `DTM+${q}:${F.zeitpunkt(tag).toISOString().replace(/\D/g, '').slice(0, 12)}?+00:303'`, [q, tag]);
    const zahl = (t, teil) => t.split(teil).length - 1;

    for (const [name, soll] of Object.entries(FAELLE)) {
      const wo = `${stand} ${name}`, bk = soll.folge.includes(BK[0]);
      await setze(soll.fall || name, name === 'bilanzkreisUenb' ? { uenbAggregiert: true } : name === 'bilanzkreis' ? { uenbAggregiert: false } : {});
      gleich([await p.isVisible('#lageFehler'), await p.evaluate(() => lauf.lage.anlass)], [false, soll.fall || name], `${wo}: Ausgangslage übernommen`);
      const n = await spiele('ueblich'), t = Object.fromEntries(n.map(x => [x.pid, x.text]));
      gleich(n.map(x => x.weg), soll.folge, `${wo}: Reihenfolge`);
      for (const x of n) {
        const val = await validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent; }, x.text);
        gleich([x.fehler, /^fehlerfrei/.test(val)], [0, true], `${wo} ${x.pid}: Validatorseite „${val}“`);
      }
      const hat = (pid, ...teile) => gleich(teile.filter(x => !(t[pid] || '').includes(x)), [], `${wo} ${pid}: Inhalt`);
      const l = await p.evaluate(() => Object.assign({ morgen: F.plusTage(F.deutsch(lauf.nachrichten.find(n => /^55(218|126)$/.test(n.pid)).zeit).tag, 1) }, lauf.lage));
      const d = bk ? '55126' : '55218', ab = await dtm('Z25', l.aenderung), vor = `${await dtm('Z25', l.morgen)}${await dtm('Z26', l.aenderung)}`;
      // Neue Daten: bisherige bis zum Änderungsdatum, danach die geänderten
      hat(d, `RFF+${name === 'zahlung' ? 'Z53' : 'Z49'}::1'${vor}RFF+Z49::2'${ab}`, bk ? "STS+7++ZX3'" : "STS+7++ZX4'");
      if (!bk) {
        const z = i => (t[d].split(`SEQ+Z45+${i}'`).slice(1).join('').match(/1-02-0-0\d\d/g) || []);
        gleich([1, 2].map(i => zahl(t[d], `SEQ+Z01+${i}'`)), name === 'zahlung' ? [0, 1] : [1, 1], `${wo}: Daten der Marktlokation je Zeitraum`);
        const modul = [1, 2].map(i => zahl(t[d], `SEQ+Z45+${i}'PIA+Z02+1-02-0-015`));
        gleich(modul, { modul1: [0, 1], clearingNna: [0, 1], nbNna: [1, 0], zahlung: [0, 0] }[name], `${wo}: Artikel-ID zu Modul 1`);
        gleich(z(1).length > 0, name !== 'zahlung', `${wo}: Netznutzungsdaten vor der Änderung`);
        hat(d, `CAV+Z74:::${name === 'zahlung' ? 'Z08' : 'Z09'}'`, "DTM+Z21:1231:106'");
      } else {
        const neu = ['bilanzkreis', 'bilanzkreisUenb', 'uenb'].includes(name), uenb = !!t['55613'], teil = i => t[d].split(`SEQ+Z01+${i}'`)[1].split("SEQ+")[0];
        const merkmal = neu ? [l.bilanzkreis, l.bilanzkreisNeu].map(x => `CCI+Z19++${x}'`) : [l.verbrauch, l.verbrauchNeu].map(x => `QTY+31:${x}:KWH'`);
        gleich([1, 2].map(i => merkmal.map(x => teil(i).includes(x))), [[true, false], [false, true]], `${wo}: bisherige und neue Daten je Zeitraum`);
        gleich([zahl(t[d], 'QTY+31:'), zahl(t[d], 'SEQ+Z21+')], uenb ? [0, 0] : [2, 2], `${wo}: Prognose und Profil nur, wenn der NB aggregiert`);
        if (uenb) hat('55613', "SEQ+Z98'", 'CAV+Z91:9900000000505', 'NAD+MR+9900000000909');
      }
      const bestellt = { modul1: '9991000002496|9991000002579', zahlung: '9991000002537|9991000002694', verbrauch: '9991000002561', bilanzkreis: '9991000002553', bilanzkreisUenb: '9991000002553' }[name];
      if (bestellt) { gleich(new RegExp(`PIA\\+5\\+(${bestellt}):Z11'`).test(t['17133']), true, `${wo}: Produkt der Bestellung`); hat('17133', await dtm('203', l.aenderung)); hat('19133', "AJT+A20+E_0595'", 'RFF+ON:'); }
      const meldung = { clearingNna: '55220_1', clearingBk: '55156_1', uenb: '55614_1' }[name];
      if (meldung) {
        hat(meldung, 'BGM+Z88+', "RFF+Z47::1'", `RFF+Z48::2'${ab}`, 'SEQ+Z81+1', 'SEQ+Z80+2');
        gleich(/STS\+E01|RFF\+TN/.test(t[meldung]), false, `${wo}: Meldung ist keine Antwort`);
        const bezug = /BGM\+Z88\+(\w+)/.exec(t[meldung])[1];
        hat(meldung === '55614_1' ? '21047_2' : '21047_1', `STS+Z43+Z47+A02:${meldung === '55614_1' ? 'E_0613' : 'E_0595'}'`, `RFF+ACW:${bezug}'`);
      }
      const r = await verlaeufe(p, () => false);
      gleich(r.maengel, [], `${wo}: ${r.verlaeufe} Verläufe`);
      gleich(r.codes.filter(c => /^(19133|21047_[12])/.test(c)).join(' '), soll.codes, `${wo}: Antwortcodes der Bestellung`);
      gleich([...new Set(Object.keys(r.enden).map(k => JSON.parse(k)[1]))].length, !soll.codes ? 2 : /^21047/.test(soll.codes) ? 4 : 3, `${wo}: Schlüsse`);
      // A06: Der NB ändert nichts, schickt aber seine bisherigen Daten noch einmal
      if (/^21047/.test(soll.codes)) {
        const e = await spiele('eigene'), stand1 = e.find(x => /^21047/.test(x.pid)).text, daten = e.find(x => /^55(218|126)$/.test(x.pid)).text;
        gleich([/STS\+Z43\+Z47\+A06:E_0(595|613)'/.test(stand1), zahl(daten, 'RFF+Z49'), zahl(daten, 'DTM+Z26'), daten.includes(bk ? (name === 'uenb' ? '11XMUSTER-NEU--A' : ':4200') : '1-02-0-015')], [true, 1, 0, false], `${wo}: eigene Daten erneut`);
        gleich((await spiele('unveraendert')).length, 2, `${wo}: NB ändert nichts`);
      }
    }

    // Abweichende Rückmeldung: je Zeitraum ein Code, dazu die erwarteten Daten
    await setze('verbrauch');
    const ab = await spiele('abweichung'), r = ab.find(x => x.pid === '55156').text;
    gleich(["STS+E01++A01:E_0611::1'STS+E01++A02:E_0611::2'", 'RFF+Z47', 'RFF+Z48', "SEQ+Z80+"].map(x => r.includes(x)), [true, false, true, true], `${stand}: Rückmeldung mit erwarteten Daten`);
    gleich(ab.map(x => x.weg).slice(-1), ['21047 NB LFN'], `${stand}: Bearbeitungsstand zur Rückmeldung`);
    // Der ÜNB ruht, solange der NB aggregiert
    gleich(await p.evaluate(() => [ruhe('UENB'), ruhe('LFN')].map(x => !!x)), [true, false], `${stand}: ÜNB ruht`);

    // Zu späte Bestellung: Der NB lehnt sie ab
    for (const [anlass, wt, code] of [['modul1', 1, 'A21'], ['verbrauch', 6, 'A22'], ['bilanzkreis', 7, 'A20']]) {
      await p.click('[data-fall="modul1"]');
      const tag = await p.evaluate(wt => F.datum(F.werktag(lauf.lage.aenderung, -wt)), wt);
      await setze(anlass, { ausloesung: tag });
      const n = await spiele('ueblich');
      gleich(/AJT\+(A\d\d)\+/.exec(n[1].text)[1], code, `${stand}: ${anlass}, ${wt} Werktage vorher`);
    }

    // Auswahlliste „Auslöser“ gibt nur die Felder frei, die zählen; Angaben ohne Feld überstehen den Wechsel des Anwendungsfalls
    await p.click('[data-fall="modul1"]');
    if (!await p.isVisible('#l_anlass')) await p.click('details.lage summary');
    const aus = () => p.$$eval('#lageFelder :disabled', e => e.map(x => x.id.slice(2)));
    gleich(await aus(), ['verbrauchNeu', 'bilanzkreisNeu', 'uenbAggregiert'], `${stand}: Felder bei Modul 1`);
    await p.selectOption('#l_anlass', 'verbrauch');
    gleich(await aus(), ['bilanzkreisNeu', 'uenbAggregiert'], `${stand}: Felder bei der Verbrauchsprognose`);
    await p.fill('#l_verbrauchNeu', '3500'); await p.click('#uebernehmen');
    gleich(/anders als die bisherige/.test(await p.textContent('#lageFehler')), true, `${stand}: Prognose muss sich ändern`);
    await p.selectOption('#kette', 'lieferbeginn'); await p.waitForFunction(() => typeof A !== 'undefined' && A.id === 'lieferbeginn' && document.querySelector('[data-weg]'));
    if (!await p.isVisible('#l_nachname')) await p.click('details.lage summary');
    await p.fill('#l_nachname', 'Beispiel'); await p.click('#uebernehmen');
    for (const k of ['abrechnungsdaten', 'lieferbeginn']) { await p.selectOption('#kette', k); await p.waitForFunction(k => typeof A !== 'undefined' && A.id === k && document.querySelector('[data-weg]'), k); }
    gleich(await p.evaluate(() => lauf.lage.nachname), 'Beispiel', `${stand}: Kundenname nach dem Wechsel`);
    await p.close();
  }
  await browser.close();
  console.log(fehler ? `PROZESSKETTE-ABRECHNUNGSDATEN: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `PROZESSKETTE-ABRECHNUNGSDATEN: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})();
