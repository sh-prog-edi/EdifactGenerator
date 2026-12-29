// test_prozesskette_lieferende.js — Prozesskette „Lieferende von NB an LF Strom“ (prozesskette.html?kette=lieferende) im Browser:
//   - die vier fertigen Ausgangslagen: Reihenfolge, Absender und Empfänger der Nachrichten, jede fehlerfrei auf der Validatorseite
//   - Inhalt: Grund, Zuordnungsende, Geräteausbau, zweite 55007 ohne Antwort, 55611 je Lokation und für den MSBZ, Grund ZC7 beim E/G
//   - alle Verläufe je Ausgangslage, dazu ohne LF, mit nahtlosem und mit späterem LFZ: ohne Fehler im Validator, Fristen gehalten
//   - Auswahlliste „Grund“: schaltet Felder frei und ab; ZIP mit den angezeigten Rollennamen; Hinweis auf die Abfrage der ID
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
const FAELLE = {
  stilllegung: { folge: ['55007 NB LFA', '55008 LFA NB', '55611 NB MSB', '55611 NB MSB'], grund: 'Z33', codes: '55008A10 55009A02 55009A04 55009A99' },
  stilllegungKuenftig: { folge: ['55007 NB LFA', '55008 LFA NB', '55038 NB LFZ', '55611 NB MSB', '55611 NB MSB', '55611 NB MSBZ', '55611 NB MSBZ'], grund: 'Z33', codes: '55008A10 55009A02 55009A04 55009A99' },
  ermaechtigung: { folge: ['55007 NB LFA', '55008 LFA NB', '55013 NB EG', '55014 EG NB'], grund: 'ZQ7', codes: '55008A10 55009A02 55009A07 55009A99' },
  zeitreihentyp: { folge: ['55007 NB LFA', '55008 LFA NB', '55013 NB EG', '55014 EG NB'], grund: 'ZT0', codes: '55008A10 55009A02 55009A06 55009A99' }
};
const LUECKE = m => !m.stilllegung && m.beendet && m.luecke && !m.egZugeordnet;

(async () => {
  const browser = await chromium.launch();
  const validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  for (const stand of ['202604', '202610']) {
    const p = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 }, acceptDownloads: true })).newPage();
    p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
    p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
    await p.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=lieferende`);
    await p.waitForSelector('[data-weg]');
    const spiele = async weg => {
      await p.click(`[data-weg="${weg}"]`);
      await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
      return p.evaluate(() => lauf.nachrichten.map(n => ({ pid: n.pid, weg: [nummer(n.pid), n.von, n.an].join(' '), text: n.text.replace(/\n/g, ''), vorgang: n.vorgang, fehler: n.pruefung.res.zusammenfassung.fehler })));
    };
    const pruefeAlle = async (n, wo) => { for (const x of n) {
      const val = await validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent; }, x.text);
      gleich([x.fehler, /^fehlerfrei/.test(val)], [0, true], `${wo} ${x.pid}: Validatorseite „${val}“`);
    } };
    const dtm = (q, k) => p.evaluate(([q, k]) => `DTM+${q}:${F.zeitpunkt(lauf.lage[k]).toISOString().replace(/\D/g, '').slice(0, 12)}?+00:303'`, [q, k]);

    for (const [fall, soll] of Object.entries(FAELLE)) {
      const wo = `${stand} ${fall}`;
      await p.click(`[data-fall="${fall}"]`);
      gleich(await p.$$eval('#faelle [aria-pressed="true"]', b => b.map(x => x.dataset.fall)), [fall], `${wo}: Fall markiert`);
      const n = await spiele('zustimmung'), t = Object.fromEntries(n.map(x => [x.pid, x.text]));
      gleich(n.map(x => x.weg), soll.folge, `${wo}: Reihenfolge`);
      const hat = (pid, ...teile) => gleich(teile.filter(x => !(t[pid] || '').includes(x)), [], `${wo} ${pid}: Inhalt`);
      const still = soll.grund === 'Z33', endeDtm = await dtm(93, 'ende'), ausbau = await dtm(206, 'ausbau');
      hat('55007', "BGM+E02+", endeDtm, `STS+7++${soll.grund}+ZW4'`, "LOC+Z16+51238696781'");
      hat('55008', endeDtm, `STS+7++${soll.grund}'`, "STS+E01++A10:E_0609'", `RFF+TN:${n[0].vorgang}'`);
      gleich(['55007', '55008'].map(x => t[x].includes(still ? ausbau : 'DTM+206')), [still, still], `${wo}: Geräteausbau nur bei Stilllegung`);
      if (still) { hat('55611', "STS+7++ZC8'", endeDtm, "LOC+Z16+51238696781'"); hat('55611_2', "STS+7++ZC8'", "LOC+Z17+DE00014545768"); }
      else hat('55013', "STS+7++ZC7+ZW7'", await dtm(92, 'ende'));
      if (t['55038']) { hat('55038', "STS+7++ZH1+ZW4'", await dtm(92, 'lfzBeginn'), 'NAD+VY+9900000000303'); hat('55611_3', "STS+7++ZH1'", await dtm(92, 'msbzBeginn'), 'NAD+MR+9900000000808'); hat('55611_4', 'LOC+Z17+'); }
      await pruefeAlle(n, wo);

      const r = await verlaeufe(p, LUECKE);
      gleich(r.maengel, [], `${wo}: ${r.verlaeufe} Verläufe`);
      gleich(r.codes.filter(c => /^5500/.test(c)).join(' '), soll.codes, `${wo}: Antwortcodes`);
    }

    // Ohne Antwort: zweite 55007 mit der Kategorie Z90 und Bezug auf die Ankündigung
    await p.click('[data-fall="stilllegung"]');
    const ohne = await spiele('schweigt');
    gleich(ohne.map(x => x.weg), ['55007 NB LFA', '55007 NB LFA', '55611 NB MSB', '55611 NB MSB'], `${stand}: ohne Antwort`);
    gleich([/BGM\+Z90\+/.test(ohne[1].text), ohne[1].text.includes(`RFF+TN:${ohne[0].vorgang}'`), /RFF\+TN/.test(ohne[0].text)], [true, true, false], `${stand}: Beendigung aufgrund fehlender Antwort`);
    await pruefeAlle(ohne, `${stand} ohne Antwort`);
    await p.click('[data-brille="MSB"]');
    gleich(await p.$$eval('.panel strong', b => b.filter(x => x.textContent === '55611').map(x => x.parentNode.textContent)), ['55611 Beendigung der Zuordnung, Marktlokation', '55611 Beendigung der Zuordnung, Messlokation'], `${stand}: Postfach MSB`);
    gleich(await p.evaluate(() => P.dateien(lauf, lauf.nachrichten, name).map(d => d.name.split('/')[0])), ['Uebersicht.csv', '01_55007_NB_an_LF', '02_55007_NB_an_LF', '03_55611_NB_an_MSB', '04_55611_NB_an_MSB'], `${stand}: Ordner im ZIP`);

    // Weitere Ausgangslagen: ohne LF, mit späterem und mit nahtlosem LFZ
    const mitLage = (fall, aend) => p.evaluate(([fall, aend]) => { const l = Object.assign(P.beispiellage(STAND, heute, A, fall), aend); if (aend.lfzBeginn === 'ende') l.lfzBeginn = l.ende; const e = P.pruefeLage(l, A, STAND); lauf = P.neu(A, STAND, l); return e; }, [fall, aend]);
    for (const [name, fall, aend, folge] of [
      ['ohne LF', 'stilllegungKuenftig', { lfAktiv: false }, ['55038 NB LFZ', '55611 NB MSB', '55611 NB MSB', '55611 NB MSBZ', '55611 NB MSBZ']],
      ['LFZ später', 'ermaechtigung', { mitLFZ: true }, FAELLE.ermaechtigung.folge], ['LFZ nahtlos', 'zeitreihentyp', { mitLFZ: true, lfzBeginn: 'ende' }, ['55007 NB LFA', '55008 LFA NB']]]) {
      const wo = `${stand} ${name}`;
      gleich(await mitLage(fall, aend), [], `${wo}: ohne Einwand`);
      const r = await verlaeufe(p, LUECKE);
      gleich(r.maengel, [], `${wo}: ${r.verlaeufe} Verläufe`);
      await mitLage(fall, aend); await p.evaluate(() => zeige());
      const n = await spiele(aend.lfAktiv === false ? 'ohneLf' : 'zustimmung');
      gleich(n.map(x => x.weg), folge, `${wo}: Reihenfolge`);
      if (name === 'LFZ später') gleich([n[2].text.includes("STS+7++ZC7+ZW7+E03'"), n[2].text.includes(await dtm(93, 'lfzBeginn'))], [true, true], `${wo}: E/G befristet`);
      if (name === 'LFZ nahtlos') gleich(await p.evaluate(() => P.schluss(lauf).titel), 'Der LFZ schließt nahtlos an', `${wo}: Schluss`);
      await pruefeAlle(n, wo);
    }

    // Auswahlliste „Grund“
    await p.click('[data-fall="stilllegung"]'); await p.click('details.lage summary');
    const aus = () => p.$$eval('#lageFelder :disabled', e => e.map(x => x.id.slice(2)));
    gleich(await aus(), ['deaktivierung', 'LFZ', 'lfzBeginn', 'MSBZ', 'msbzBeginn', 'EG', 'bilanzkreisEG'], `${stand}: Felder bei Stilllegung`);
    await p.check('#l_mitMSBZ'); await p.selectOption('#l_grund', 'ZQ7');
    gleich(await aus(), ['ausbau', 'lfAktiv', 'LFZ', 'lfzBeginn', 'mitMSBZ', 'MSBZ', 'msbzBeginn'], `${stand}: Felder bei deaktivierter Zuordnungsermächtigung`);
    await p.click('#uebernehmen');
    gleich([await p.isVisible('#lageFehler'), await p.evaluate(() => lauf.merkmale.nachFuenftem && lauf.lage.grund)], [false, 'ZQ7'], `${stand}: Grund übernommen`);
    await p.click('[data-brille="NB"]'); await p.click('[data-option="senden"]'); await p.waitForFunction(() => !beschaeftigt); await p.click('[data-brille="LFA"]');
    gleich(await p.$$eval('.wahl [data-option]', b => b.map(x => x.textContent)), ['Ablehnen (A09)', 'Nicht antworten'], `${stand}: Ankündigung nach dem 5. Werktag`);
    // Wechsel des Anwendungsfalls: Stammdaten bleiben, Haken nicht
    await p.click('details.lage summary'); await p.check('#l_mitLFZ'); await p.fill('#l_nachname', 'Beispiel'); await p.click('#uebernehmen');
    await p.selectOption('#kette', 'lieferbeginn'); await p.waitForFunction(() => typeof A !== 'undefined' && A.id !== 'lieferende' && document.querySelector('[data-weg]'));
    gleich(await p.evaluate(() => [lauf.lage.mitLFZ, lauf.lage.nachname]), [false, 'Beispiel'], `${stand}: Lage nach dem Wechsel`);
    gleich(/API-Webdienst/.test(await p.textContent('#lageFelder')), true, `${stand}: Hinweis auf die Ermittlung der ID`);
    await p.close();
  }
  await browser.close();
  console.log(fehler ? `PROZESSKETTE-LIEFERENDE: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `PROZESSKETTE-LIEFERENDE: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})();
