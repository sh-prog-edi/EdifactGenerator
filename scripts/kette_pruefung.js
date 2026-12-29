// kette_pruefung.js — gemeinsamer Ablauf der Tests zu den Prozessketten: jede Ausgangslage in beiden Formatständen durchspielen,
// Reihenfolge und Inhalt der Nachrichten vergleichen, jede Nachricht auf der Validatorseite prüfen, alle Verläufe durchgehen.
// pruefeKetten({ name, faelle, lagen, auswahl, erlaubt, je, danach })
//   faelle   [Kette, Fall, geänderte Angaben, Weg, Folge „PID VON AN“, [Schlüssel der Nachricht, Teile darin, Muster, das fehlt] …]
//   lagen    { Kette: [Fälle] } für alle Verläufe      auswahl  Muster der Felder mit Auswahlliste
//   erlaubt  (Kette, Fall, Mangel) => true, wenn der Mangel zur Ausgangslage gehört
//   je       (Hilfen) => …, je Formatstand             danach   (Browser, Wurzel, gleich) => …, einmal am Schluss
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const verlaeufe = require('./kette_verlaeufe.js');
const { STAENDE } = require('./formatstaende.js');
const ROOT = 'file://' + path.join(__dirname, '..') + '/';
let gesamt = 0, fehler = 0;
function gleich(ist, soll, text) {
  gesamt++;
  if (JSON.stringify(ist) !== JSON.stringify(soll)) { fehler++; console.log(` FAIL ${text}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); }
}

async function laufe({ name, faelle, lagen, auswahl, erlaubt, je, danach }) {
  const browser = await chromium.launch(), validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  const pruefe = s => validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent; }, s);
  for (const stand of STAENDE) {
    const seiten = {};
    for (const k of Object.keys(lagen)) {
      const p = seiten[k] = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 } })).newPage();
      p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
      p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
      await p.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=${k}`);
      await p.waitForSelector('[data-weg]');
    }
    const setze = async (p, mehr) => {
      if (!await p.isVisible('#lageFelder')) await p.click('details.lage summary');
      for (const [k, v] of Object.entries(mehr)) await (typeof v === 'boolean' ? p.setChecked('#l_' + k, v) : auswahl.test(k) ? p.selectOption('#l_' + k, v) : p.fill('#l_' + k, v));
      await p.click('#uebernehmen');
      return p.isVisible('#lageFehler').then(x => x ? p.textContent('#lageFehler') : '');
    };
    const spiele = async (p, weg) => {
      await p.click(`[data-weg="${weg}"]`);
      await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
      return p.evaluate(() => lauf.nachrichten.map(n => ({ schluessel: n.pid, pid: P.pruefId(n.pid), code: n.code, weg: [P.pruefId(n.pid), n.von, n.an].join(' '), text: n.text.replace(/\n/g, ''), tag: EdiFristen.deutsch(n.zeit).tag, fehler: n.pruefung.res.zusammenfassung.fehler })));
    };
    for (const [kette, fall, mehr, weg, folge, ...inhalt] of faelle) {
      const p = seiten[kette], wo = `${stand} ${kette} ${fall} ${JSON.stringify(mehr)} ${weg}`;
      await p.click(`[data-fall="${fall}"]`);
      if (Object.keys(mehr).length) gleich(await setze(p, mehr), '', `${wo}: ohne Einwand`);
      const n = await spiele(p, weg);
      gleich(n.map(x => x.weg), folge, `${wo}: Reihenfolge`);
      for (const x of n) gleich([x.fehler, /^fehlerfrei/.test(await pruefe(x.text))], [0, true], `${wo} ${x.schluessel}: Validatorseite`);
      for (const [s, da, fehlt] of inhalt) {
        const x = n.find(y => y.schluessel === s) || { text: '' };
        gleich(da.filter(y => !x.text.includes(y)), [], `${wo} ${s}: Inhalt`);
        if (fehlt) gleich(fehlt.test(x.text), false, `${wo} ${s}: ohne ${fehlt}`);
      }
    }
    for (const [k, liste] of Object.entries(lagen))
      for (const f of liste) { await seiten[k].click(`[data-fall="${f}"]`); const r = await verlaeufe(seiten[k], () => false, true);
        gleich(r.maengel.filter(m => !(erlaubt && erlaubt(k, f, m))), [], `${stand} ${k} ${f}: ${r.verlaeufe} Verläufe`); }
    if (je) await je({ stand, seiten, setze, spiele, gleich });
    for (const p of Object.values(seiten)) await p.close();
  }
  if (danach) await danach(browser, ROOT, gleich);
  await browser.close();
  console.log(fehler ? `${name}: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `${name}: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
}
module.exports = o => laufe(o).catch(e => { console.log(e); process.exit(1); });
