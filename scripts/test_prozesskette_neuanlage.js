// test_prozesskette_neuanlage.js — Prozesskette „Neuanlage Strom“ (prozesskette.html?kette=neuanlage) im Browser:
//   - die vier fertigen Ausgangslagen: Reihenfolge, Absender und Empfänger der Nachrichten, jede fehlerfrei auf der Validatorseite
//   - Inhalt: Anmeldung ohne ID der Marktlokation, voraussichtlicher Beginn in der 55600, Inbetriebnahme in der 55602, Grund Z37 beim E/G
//   - täglicher Prüflauf: keine Ablehnung wegen Nichtidentifikation vor Ablauf der 60 Werktage
//   - alle Verläufe je Ausgangslage: ohne Fehler im Validator, Fristen gehalten, keine Aktion bleibt offen
//   - Brille beim Fall ohne Lieferanten, Diagramm, abgeschaltete Felder dürfen leer sein
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const verlaeufe = require('./kette_verlaeufe.js');
const ROOT = 'file://' + path.join(__dirname, '..') + '/';
let gesamt = 0, fehler = 0;
function gleich(ist, soll, text) {
  gesamt++;
  if (JSON.stringify(ist) !== JSON.stringify(soll)) { fehler++; console.log(` FAIL ${text}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); }
}
const ZUORDNUNG = ['55600 LFN NB', '55602 NB LFN', '55616 NB LFN', '55175 NB LFN', '55620 NB LFN', '55622 LFN NB', '55180 LFN NB', '55626 LFN NB'];
const FAELLE = {
  sofort: { weg: 'zugeordnet', folge: ZUORDNUNG, codes: '55602A09 55604A02 55604A03 55604A04 55604A05 55604A06 55604A99' },
  spaeter: { weg: 'zugeordnet', folge: ZUORDNUNG, codes: '55602A09 55604A02 55604A03 55604A04 55604A05 55604A06 55604A08 55604A99' },
  nichtGefunden: { weg: 'nichtGefunden', folge: ['55600 LFN NB', '55604 NB LFN'], codes: '55604A07 55604A08' },
  ohneLieferant: { weg: 'versorgt', folge: ['55013 NB EG', '55014 EG NB'], codes: '' }
};

(async () => {
  const browser = await chromium.launch();
  const validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  for (const stand of ['202604', '202610']) {
    const p = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 } })).newPage();
    p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
    p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
    await p.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=neuanlage`);
    await p.waitForSelector('[data-weg]');
    const fertig = () => p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
    const spiele = async weg => {
      await p.click(`[data-weg="${weg}"]`); await fertig();
      return p.evaluate(() => lauf.nachrichten.map(n => ({ pid: n.pid, weg: [nummer(n.pid), n.von, n.an].join(' '), text: n.text.replace(/\n/g, ''), vorgang: n.vorgang, fehler: n.pruefung.res.zusammenfassung.fehler, tag: F.deutsch(n.zeit).tag })));
    };
    gleich(await p.textContent('#untertitel'), 'Neuanlage Strom, neue verbrauchende Marktlokation, mit Ersatz-/Grundversorgung ohne Lieferanten.', `${stand}: Untertitel`);

    for (const [fall, soll] of Object.entries(FAELLE)) {
      const wo = `${stand} ${fall}`;
      await p.click(`[data-fall="${fall}"]`);
      gleich(await p.$$eval('#faelle [aria-pressed="true"]', b => b.map(x => x.dataset.fall)), [fall], `${wo}: Fall markiert`);
      gleich(await p.$eval('#brillen [aria-pressed="true"]', b => b.dataset.brille), fall === 'ohneLieferant' ? 'NB' : 'LFN', `${wo}: Brille mit einer Rolle in diesem Fall`);
      const n = await spiele(soll.weg), t = Object.fromEntries(n.map(x => [x.pid, x.text]));
      gleich(n.map(x => x.weg), soll.folge, `${wo}: Reihenfolge`);
      const z = await p.evaluate(() => Object.fromEntries(['beginn', 'inbetriebnahme'].map(k => [k, F.zeitpunkt(lauf.lage[k]).toISOString().replace(/\D/g, '').slice(0, 12) + '?+00:303\''])));
      const hat = (pid, ...teile) => gleich(teile.filter(x => !(t[pid] || '').includes(x)), [], `${wo} ${pid}: Inhalt`);
      if (t['55600']) {
        hat('55600', `DTM+92:${z.beginn}`, "STS+7++E02+ZW4'", "CAV+Z30:::1MUS0012345678'", 'NAD+Z60++++Musterweg::12+Musterstadt++12345+DE', "NAD+Z09+++Mustermann:Erika::::Z01'");
        gleich(/LOC\+Z16|51238696781/.test(t['55600']), false, `${wo} 55600: ohne ID der Marktlokation`);
      }
      if (t['55602']) {
        hat('55602', `DTM+92:${z.inbetriebnahme}`, "STS+7++E02+ZW7'", "STS+E01++A09:E_0608'", "LOC+Z16+51238696781'", `RFF+TN:${n[0].vorgang}'`);
        // Zurückliegender Beginn: nur ein Zeitraum mit Daten ab der Inbetriebnahme
        gleich([t['55616'].includes(`DTM+Z25:${z.inbetriebnahme}`), /RFF\+Z53/.test(t['55616'])], [true, fall === 'sofort'], `${wo} 55616: Zeiträume`);
      }
      if (fall === 'nichtGefunden') {
        hat('55604', "STS+E01++A07:E_0608'", `RFF+TN:${n[0].vorgang}'`);
        gleich(await p.evaluate(tag => F.werktag(lauf.lage.anmeldung, 60) === tag, n[1].tag), true, `${wo}: Ablehnung am 60. Werktag`);
        gleich(await p.evaluate(() => P.schluss(lauf).titel), 'Die Marktlokation wurde nicht gefunden', `${wo}: Schluss`);
      }
      if (t['55013']) { hat('55013', "STS+7++Z37+ZW7'", `DTM+92:${z.inbetriebnahme}`); hat('55014', "STS+7++Z37+ZW4'", "STS+E01++A09:E_0615'"); }
      for (const x of n) {
        const val = await validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent; }, x.text);
        gleich([x.fehler, /^fehlerfrei/.test(val)], [0, true], `${wo} ${x.pid}: Validatorseite „${val}“`);
      }
      // Ohne anstehende Aktion zeigt die Seite das Diagramm der Neuanlage, ohne Lieferanten das des E/G
      gleich(await p.$$eval('#rechts [data-teil][aria-pressed="true"]', b => b.map(x => x.dataset.teil)), [fall === 'ohneLieferant' ? 'G' : 'N'], `${wo}: Diagramm`);

      const r = await verlaeufe(p, m => m.anlage && !m.zugeordnet && !m.egZugeordnet);
      gleich(r.maengel, [], `${wo}: ${r.verlaeufe} Verläufe`);
      gleich(r.codes.filter(c => /^5560/.test(c)).join(' '), soll.codes, `${wo}: Antwortcodes`);
      gleich(r.codes.filter(c => /^55015/.test(c)).length, fall === 'nichtGefunden' ? 0 : 4, `${wo}: Ablehnungen des E/G`);
    }

    // Täglicher Prüflauf: Beim ersten Mal bietet die Seite keine Ablehnung wegen Nichtidentifikation an
    await p.click('[data-fall="nichtGefunden"]');
    await p.click('[data-brille="LFN"]'); await p.click('[data-option="senden"]'); await p.waitForFunction(() => !beschaeftigt);
    await p.click('[data-brille="NB"]');
    gleich(await p.$$eval('.wahl [data-option]', b => b.map(x => x.textContent)), ['Täglich weiter suchen'], `${stand}: erste Prüfung`);
    await p.click('[data-option="weiter"]'); await p.waitForFunction(() => !beschaeftigt);
    gleich(await p.$$eval('.wahl [data-option]', b => b.map(x => x.textContent)), ['Ablehnen (A07)'], `${stand}: nach 60 Werktagen`);

    // Verspätete Anmeldung: Ablehnung A01, die angelegte Marktlokation fällt dem E/G zu
    await p.click('[data-fall="sofort"]'); await p.click('details.lage summary');
    await p.fill('#l_anmeldung', await p.evaluate(() => F.datum(F.werktag(lauf.lage.beginn, -1)))); await p.click('#uebernehmen');
    gleich((await spiele('verspaetet')).map(x => x.weg), ['55600 LFN NB', '55604 NB LFN', '55013 NB EG', '55014 EG NB'], `${stand}: verspätete Anmeldung`);
    gleich(await p.evaluate(() => P.nachricht(lauf, '55604').code), 'A01', `${stand}: Code der verspäteten Anmeldung`);

    // Leere, abgeschaltete Felder stören nicht; ganz ohne Anlass gibt es einen Einwand
    await p.click('details.lage summary');
    await p.uncheck('#l_mitAnlage'); await p.uncheck('#l_mitAnmeldung'); await p.click('#uebernehmen');
    gleich(/nichts zu tun/.test(await p.textContent('#lageFehler')), true, `${stand}: Einwand ohne Anmeldung und Anlage`);
    await p.check('#l_mitAnmeldung');
    for (const f of ['anmeldung', 'beginn', 'zaehler', 'LFN']) await p.fill('#l_' + f, '');
    await p.uncheck('#l_mitAnmeldung'); await p.check('#l_mitAnlage'); await p.click('#uebernehmen');
    gleich([await p.isVisible('#lageFehler'), await p.evaluate(() => P.naechste(lauf).id)], [false, 'ankuendigen'], `${stand}: leere Felder ohne Anmeldung`);
    await p.close();
  }
  await browser.close();
  console.log(fehler ? `PROZESSKETTE-NEUANLAGE: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `PROZESSKETTE-NEUANLAGE: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})();
