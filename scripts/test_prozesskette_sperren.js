// test_prozesskette_sperren.js — „Sperren und Entsperren Strom“: Sperrauftrag, fester Termin, Stornierung, Entsperrauftrag und
// Entsperren bei Lieferbeginn in beiden Formatständen, jeder Verlauf. Dazu Termine, Verweise und die Ausgangslage.
// Aufruf: node scripts/test_prozesskette_sperren.js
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
const NEIN = '19117A01 19117A02 19117A03 19117A04 19117A05 19117A10 19117A11 19117A12 19117A99', JA = `19116A08 19116A09 ${NEIN}`, MSB = '19118A04 19118A05 19119A02 19119A03 21039_4A01',
  ERG = '21039A01 21039A02 21039A03 21039A04 21039A05 21039A06 21039A07 21039A08 21039_2A07', ENT = '19116_2A03 19117_2A01 19117_2A04 19117_2A05 19117_2A06 19117_2A99 21039_5A01 21039_5A02 21039_6A01';
const S1 = ['17115 LFN NB', '19116 NB LFN'], ANFRAGE = ['17116 NB MSB', '19118 MSB NB'], E1 = ['17117 LFN NB', '19116 NB LFN', '21040 NB MSB', '21039 NB LFN', '21039 NB MSB'], UENB = '21039 NB UENB';
// [Fall, geänderte Angaben, Weg, Folge, Codes aller Verläufe]
const FAELLE = [
  ['sperren', {}, 'ueblich', [...S1, ...ANFRAGE, '21039 NB LFN', '21039 NB MSB'], `${JA} ${MSB} ${ERG}`],
  ['sperren', {}, 'schweigt', [...S1, '17116 NB MSB', '21039 NB LFN', '21039 NB MSB']],
  ['sperren', {}, 'msbNein', [...S1, '17116 NB MSB', '19119 MSB NB', '21039 NB LFN']],
  ['sperren', { msbGenerell: true, uenbRelevant: true }, 'ueblich', [...S1, '21039 NB LFN', '21039 NB MSB', UENB], `${JA} ${ERG} 21039_3A07`],
  ['termin', {}, 'zutritt', [...S1, ...ANFRAGE, '21039 NB LFN'], `${JA} ${MSB} ${ERG}`],
  ['danach', { uenbRelevant: true }, 'ueblich', [...S1, ...ANFRAGE, '21039 NB LFN', '21039 NB MSB', UENB, ...E1, UENB], `${JA} ${MSB} ${ERG} 21039_3A07 21040A03 ${ENT} 21039_7A01`],
  ['storno', {}, 'ueblich', [...S1, ...ANFRAGE, '39000 LFN NB', '19128 NB LFN', '39001 NB MSB'], `${JA} ${MSB} 19128A03 39001A03`],
  ['storno', { msbGenerell: true }, 'ueblich', [...S1, '39000 LFN NB', '19128 NB LFN'], `${JA} 19128A03`],
  ['entsperren', {}, 'ueblich', E1, `${ENT} 21040A03`], ['entsperren', { mitwirkung: false }, 'scheitert', ['17117 LFN NB', '19116 NB LFN', '21039 NB LFN'], ENT],
  ['entsperren', { storno: true }, 'ueblich', ['17117 LFN NB', '19116 NB LFN', '21040 NB MSB', '39000 LFN NB', '19128 NB LFN', '39001 NB MSB'], `${ENT} 21040A03 19128A01 19129A02 39001A01`],
  ['entsperren', { storno: true }, 'stornoNein', ['17117 LFN NB', '19116 NB LFN', '21040 NB MSB', '39000 LFN NB', '19129 NB LFN', '21039 NB LFN', '21039 NB MSB']],
  ['lieferbeginn', { uenbRelevant: true }, 'ueblich', ['21040 NB MSB', '21039 NB MSB', UENB], '21039_8A01 21039_9A01'], ['lieferbeginn', { mitwirkung: false }, 'scheitert', []]
];
const bgm = t => /BGM\+\w+\+(\w+)/.exec(t)[1];

(async () => {
  const browser = await chromium.launch();
  const validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  for (const stand of ['202604', '202610']) {
    const p = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 } })).newPage();
    p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
    p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
    await p.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=sperren`);
    await p.waitForSelector('[data-weg]');
    const oeffne = async () => { if (!await p.isVisible('#l_vorgang')) await p.click('details.lage summary'); };
    const spiele = async weg => {
      await p.click(`[data-weg="${weg}"]`);
      await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
      return p.evaluate(() => lauf.nachrichten.map(n => ({ pid: n.pid, weg: [nummer(n.pid), n.von, n.an].join(' '), text: n.text.replace(/\n/g, ''), fehler: n.pruefung.res.zusammenfassung.fehler })));
    };
    const zeit = (tag, uhr) => p.evaluate(([tag, uhr]) => F.zeitpunkt(tag, uhr).toISOString().replace(/\D/g, '').slice(0, 12), [tag, uhr]);
    for (const [fall, mehr, weg, folge, codes] of FAELLE) {
      const wo = `${stand} ${fall}${Object.entries(mehr).map(x => ' ' + x.join('=')).join('')} ${weg}`;
      await p.click(`[data-fall="${fall}"]`);
      if (Object.keys(mehr).length) { await oeffne(); for (const [k, v] of Object.entries(mehr)) await p.setChecked('#l_' + k, v); await p.click('#uebernehmen'); }
      const n = await spiele(weg), t = Object.fromEntries(n.map(x => [x.pid, x.text])), l = await p.evaluate(() => Object.assign({ tag: P.stichtage(lauf).ausfuehrung }, lauf.lage));
      gleich(n.map(x => x.weg), folge, `${wo}: Reihenfolge`);
      for (const x of n) {
        const val = await validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent; }, x.text);
        gleich([x.fehler, /^fehlerfrei/.test(val)], [0, true], `${wo} ${x.pid}: Validatorseite „${val}“`);
      }
      const hat = (pid, ...teile) => t[pid] && gleich(teile.filter(x => !t[pid].includes(x)), [], `${wo} ${pid}: Inhalt`);
      if (t['17115']) hat('17115', l.termingebunden ? `DTM+203:${await zeit(l.termin, '10:00')}` : `DTM+469:${await zeit(l.termin)}`, ...(l.termingebunden ? ['NAD+Z24++++Musterweg::12'] : []));
      if (t['17115'] && !l.termingebunden) gleich(/DTM\+203|NAD\+Z24/.test(t['17115']), false, `${wo}: ohne festen Termin und Treffpunkt`);
      hat('17116', `DTM+203:${await zeit(l.tag, '10:00')}`);
      hat('19116', `RFF+ON:${t['17115'] && bgm(t['17115'])}'`); hat('19118', `RFF+ON:${t['17116'] && bgm(t['17116'])}'`);
      if (weg === 'ueblich') { hat('21039', "STS+Z37+Z14+A07:E_0472'", `DTM+293:${await zeit(l.tag, '10:00')}`); hat('21039_5', "STS+Z38+Z14+A01:E_0499'"); hat('21039_8', "STS+Z38+Z14+A01:E_0487'"); }
      if (weg === 'zutritt') gleich([t['21039'].includes("STS+Z37+Z13+A02:E_0472'"), /DTM\+293|FTX/.test(t['21039'])], [true, false], `${wo}: gescheitert ohne Datum und Text`);
      if (weg === 'msbNein') hat('21039_4', "STS+Z37+Z32+A01:E_0501'", 'GID+1', 'FTX+ACB');
      if (weg === 'msbNein') {   // derselbe Code nach einem anderen Entscheidungsbaum braucht keinen Freitext, dieser schon
        const ohneText = t['21039_4'].replace(/GID\+1'FTX\+ACB[^']*(\?.[^']*)*'/, '').replace(/UNT\+(\d+)/, (_, z) => 'UNT+' + (z - 2));
        const m = await validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.body.textContent; }, ohneText);
        gleich([ohneText.includes('FTX'), /GID \(Sendungspositionseinzelheiten\) — die Segmentgruppe SG25 fehlt/.test(m)], [false, true], `${wo}: fehlender Freitext wird gemeldet`);
      }
      if (weg === 'scheitert') hat('21039_5', "STS+Z38+Z13+A02:E_0499'", 'FTX+ACB');
      hat('39000', `BGM+${fall === 'entsperren' ? 'Z52' : 'Z51'}+`, `RFF+ON:${bgm(t['17115'] || t['17117'] || 'BGM+x+y')}'`);
      hat('39001', `RFF+ON:${bgm(t['17116'] || t['21040'] || 'BGM+x+y')}'`, ...(fall === 'entsperren' ? ["RFF+TN:1'"] : []));
      hat(t['19128'] ? '19128' : '19129', `RFF+ACW:${bgm(t['39000'] || 'BGM+x+y')}'`);
      if (!codes) continue;
      const r = await verlaeufe(p, () => false, true);
      gleich(r.maengel, [], `${wo}: ${r.verlaeufe} Verläufe`);
      gleich(r.codes.join(' '), [...new Set(codes.split(' '))].sort().join(' '), `${wo}: Antwortcodes`);
    }

    // Zu kurzer Vorlauf: Der NB lehnt ab; Stornierung am Tag der Sperrung
    for (const [fall, wt, code] of [['sperren', 5, 'A07'], ['termin', 11, 'A06']]) {
      await p.click(`[data-fall="${fall}"]`); await oeffne();
      await p.fill('#l_auftrag', await p.evaluate(wt => F.datum(F.werktag(lauf.lage.termin, -wt)), wt)); await p.click('#uebernehmen');
      const n = await spiele('ueblich');
      gleich([n.length, /AJT\+(A\d\d)/.exec(n[1].text)[1]], [2, code], `${stand}: ${fall}, ${wt} Werktage vorher`);
    }
    await p.click('[data-fall="storno"]'); await oeffne(); await p.fill('#l_stornoAm', await p.evaluate(() => F.datum(P.stichtage(lauf).ausfuehrung))); await p.click('#uebernehmen');
    const r = await verlaeufe(p, () => false, true);
    gleich([r.maengel, r.codes.filter(c => /^191(28|29)|^39001/.test(c)).join(' '), r.codes.includes('21039A07')], [[], '19128A04 19129A05 39001A04', true], `${stand}: Stornierung am Tag der Sperrung`);

    // Ausgangslage: freigegebene Felder, Einwände, ruhende Rollen
    const an = () => p.$$eval('#lageFelder input:not(:disabled), #lageFelder select:not(:disabled)', e => e.map(x => x.id.slice(2)).slice(1).filter(x => !/^(LFN|NB|MSB|malo|strasse|hausnummer|plz|ort)$/.test(x)));
    await p.click('[data-fall="entsperren"]'); await oeffne();
    gleich(await an(), ['vorgang', 'entsperrAuftrag', 'arbeitszeit', 'mitwirkung', 'uenbRelevant', 'storno'], `${stand}: Felder beim Entsperrauftrag`);
    await p.selectOption('#l_vorgang', 'lieferbeginn');
    gleich(await an(), ['vorgang', 'lieferbeginn', 'mitwirkung', 'uenbRelevant'], `${stand}: Felder bei Lieferbeginn`);
    await p.click('#uebernehmen');
    gleich(await p.evaluate(() => ['LFN', 'NB', 'MSB', 'UENB'].map(x => !!ruhe(x))), [true, false, false, true], `${stand}: ruhende Rollen bei Lieferbeginn`);
    await p.click('[data-fall="sperren"]'); await oeffne(); await p.fill('#l_termin', await p.evaluate(() => F.datum(F.werktag(lauf.lage.auftrag, 2)))); await p.click('#uebernehmen');
    gleich(/keine Zeit für ihre Antworten/.test(await p.textContent('#lageFehler')), true, `${stand}: Sperrtermin zu früh`);
    await p.close();
  }
  await browser.close();
  console.log(fehler ? `PROZESSKETTE-SPERREN: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `PROZESSKETTE-SPERREN: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})();
