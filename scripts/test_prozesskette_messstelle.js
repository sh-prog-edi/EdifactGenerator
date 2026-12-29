// test_prozesskette_messstelle.js — „Messstellenbetreiberwechsel“ und „Ende des Messstellenbetriebs“ (Strom, WiM Teil 1):
// jede Ausgangslage in beiden Formatständen, jeder Verlauf. Dazu Inhalte, Reihenfolgen, Fristen und Einwände.
// Aufruf: node scripts/test_prozesskette_messstelle.js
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
const KUENDIGUNG = ['55039 MSBN MSBA', '55040 MSBA MSBN'], ABMELDUNG = ['55051 MSBA NB', '55052 NB MSBA'], ANMELDUNG = ['55042 MSBN NB', '55043 NB MSBN', '21007 NB MSBA', '21007 NB LFN'];
const wechsel = (n, mehr) => [`17009 ${n} MSBA`, `19015 MSBA ${n}`, `21010 ${n} MSBA`, ...mehr.map(p => `${p} ${n} MSBA`)], STAMM = ['55616 NB LFN', '55620 NB LFN'], RUECK = ['55622 LFN NB', '55626 LFN NB'], ENDE = ['21010 MSBN NB', '21012 NB MSBN', ...STAMM, ...RUECK], NICHT = ['21009 MSBN NB', '21011 NB MSBN', '21011 NB MSBA', '21011 NB LFN'];
const uebernahme = (n, letzte) => [`35001 ${n} MSBA`, `15001 MSBA ${n}`, `17001 ${n} MSBA`, `19001 MSBA ${n}`, ...letzte.map(p => `${p} MSBA ${n}`)];
const GMSB = ['21010 GMSB NB', '21018 NB MSBA'], ANFRAGE = ['55168 NB GMSB', '55169 GMSB NB'];
// Verschränkte Folgen werden in der zeitlichen Reihenfolge der Nachrichten verglichen
// [Kette, Fall, geänderte Angaben, Weg, Folge „PID VON AN“, Antwortcode]
const FAELLE = [
  ['msbWechsel', 'wechsel', {}, 'erfolgreich', [...KUENDIGUNG, ...ABMELDUNG, ...ANMELDUNG, ...wechsel('MSBN', ['13017']), ...ENDE], '19015 ZB5'],
  ['msbWechsel', 'wechsel', {}, 'eigenausbau', [...KUENDIGUNG, ...ABMELDUNG, ...ANMELDUNG, ...wechsel('MSBN', []), ...ENDE], '19015 ZB4'],
  ['msbWechsel', 'wechsel', {}, 'gescheitert', [...KUENDIGUNG, ...ABMELDUNG, ...ANMELDUNG, '17009 MSBN MSBA', '19016 MSBA MSBN', ...NICHT], '21011 Z66'],
  ['msbWechsel', 'wechsel', {}, 'abweichung', [...KUENDIGUNG, ...ABMELDUNG, ...ANMELDUNG, ...wechsel('MSBN', ['13017']), ...ENDE, '21047 NB LFN', '21047 NB LFN'], '55622 A02'],
  ['msbWechsel', 'wechsel', {}, 'stumm', [...KUENDIGUNG, ...ABMELDUNG, ...ANMELDUNG, ...wechsel('MSBN', ['13017']), '21013 NB MSBN', '21013 NB MSBA', '21013 NB LFN'], '55043 E15'],
  ['msbWechsel', 'wechsel', {}, 'gebunden', ['55039 MSBN MSBA', '55041 MSBA MSBN'], '55041 Z12'],
  ['msbWechsel', 'wechsel', { naechstmoeglich: true }, 'erfolgreich', [...KUENDIGUNG, ...ABMELDUNG, ...ANMELDUNG, ...wechsel('MSBN', ['13017']), ...ENDE], '55040 Z01'],
  ['msbWechsel', 'wechsel', { mitKuendigung: false }, 'abgelehnt', [...ABMELDUNG, '55042 MSBN NB', '55044 NB MSBN'], '55044 ZB6'],
  ['msbWechsel', 'uebernahme', {}, 'erfolgreich', [...KUENDIGUNG, ...ABMELDUNG, ...ANMELDUNG, ...uebernahme('MSBN', ['13017']), ...ENDE], '19001 Z13'],
  ['msbWechsel', 'uebernahme', { altgeraet: 'ims' }, 'erfolgreich', [...KUENDIGUNG, ...ABMELDUNG, ...ANMELDUNG, ...uebernahme('MSBN', []), ...ENDE], '19001 Z13'],
  ['msbWechsel', 'uebernahme', {}, 'keinAngebot', [...KUENDIGUNG, ...ABMELDUNG, ...ANMELDUNG, '35001 MSBN MSBA', '15001 MSBA MSBN', '17001 MSBN MSBA', '19002 MSBA MSBN', ...NICHT], '19002 Z32'],
  ['msbWechsel', 'beides', {}, 'erfolgreich', [...KUENDIGUNG, ...ABMELDUNG, ...ANMELDUNG, '17009 MSBN MSBA', '35001 MSBN MSBA', '19015 MSBA MSBN', '15001 MSBA MSBN', '17001 MSBN MSBA', '19001 MSBA MSBN', '21010 MSBN MSBA', '13017 MSBN MSBA', ...ENDE], '19001 Z13'],
  ['msbWechsel', 'einzug', {}, 'erfolgreich', [...ABMELDUNG, ...ANMELDUNG, ...wechsel('MSBN', ['21036']), ...ENDE], '55043 E15'],
  ['msbWechsel', 'erstmalig', {}, 'erfolgreich', ['55042 MSBN NB', '55043 NB MSBN', ...ENDE], '55043 E15'],
  ['msbWechsel', 'rollout', {}, 'erfolgreich', [...ANMELDUNG, ...wechsel('MSBN', ['13017']), ...ENDE], '55043 E15'],
  ['msbEnde', 'vertragsende', {}, 'selbst', [...ABMELDUNG, ...ANFRAGE, ...wechsel('GMSB', ['13017']), ...GMSB], '55169 E15'],
  ['msbEnde', 'vertragsende', {}, 'weiter', [...ABMELDUNG, '55168 NB GMSB', '55170 GMSB NB', '17002 NB MSBA', '19003 MSBA NB', '17002 NB MSBA', '19004 MSBA NB', '55168 NB GMSB', ...wechsel('GMSB', ['13017']), ...GMSB], '19004 Z22'],
  ['msbEnde', 'vertragsende', {}, 'keinTermin', [...ABMELDUNG, ...ANFRAGE, '17009 GMSB MSBA', '19016 MSBA GMSB', ...GMSB], '19016 Z07'],
  ['msbEnde', 'vertragsende', {}, 'neuer', ABMELDUNG, '55052 E15'],
  ['msbEnde', 'auszug', {}, 'selbst', [...ABMELDUNG, ...ANFRAGE, ...uebernahme('GMSB', ['13017']), ...GMSB], '19001 Z13'],
  ['msbEnde', 'verspaetet', {}, 'neuer', ABMELDUNG, '55052 Z01'],
  ['msbEnde', 'stilllegung', {}, 'bestaetigt', ABMELDUNG, '55052 E15'], ['msbEnde', 'stilllegungMalo', {}, 'bestaetigt', ABMELDUNG, '55052 E15'],
  ['msbEnde', 'aufhebung', {}, 'abgelehnt', ['55051 MSBA NB', '55053 NB MSBA'], '55053 Z09'], ['msbEnde', 'aufhebung', {}, 'bestaetigt', ABMELDUNG, '55052 E15']
];
const MSBN = '9900000000606', MSBA = '9900000000505', VOLL = ["SEQ+Z78'RFF+Z31:9992000000026'", "CCI+ZA2++ZE9'", "CCI+Z01++Z82'CCI+Z32++ZC3'", "CCI+11++Z33'CAV+:::6:4'"];
// je Kette, Fall und Weg: [Schlüssel der Nachricht, Teile, die darin stehen, Muster, das fehlt]
const INHALT = {
  'msbWechsel wechsel erfolgreich': [['55039', ["DTM+93:", "STS+7++E03'", "LOC+Z17+DE0001454576800000000000000003054'"], /DTM\+471/], ['55052', ["STS+7++E03'", 'DTM+93:'], /ZZB|ZZC/], ['55042', ["AGR+9:Z04'", "NAD+Z05+++Mustermann:Erika"]],
    ['55043', [...VOLL, `CAV+Z91:${MSBN}::Z40:Z19'`, `CAV+ZF0:${MSBA}'`, `CAV+ZB4:${MSBA}'`, "CAV+Z53'", ":S_0055'"], /SEQ\+Z13/], ['21007_A', [`NAD+DEB+${MSBN}::293'`], /RFF\+TN/], ['21007_L', [`NAD+DEB+${MSBN}::293'`, 'RFF+TN:']],
    ['17009', ["IMD++Z58'", "LIN+1'CCI+++ZD4'RFF+Z09:1ESY1160987654'"], /CCI\+\+\+Z75/], ['19015', ["AJT+ZB5+S_0066'", 'NAD+Z22+++']], ['13017_W', ["PIA+5+1-0?:1.8.0:SRW'QTY+220:18734'", 'DTM+60:']], ['21012', ["RFF+ADY:1'", 'RFF+ACW:']]],
  'msbWechsel wechsel abweichung': [['55616', ["STS+7++ZX6+ZW4'", "RFF+Z49::1'DTM+Z25:", `SEQ+Z01+1'CCI+++ZB3'CAV+Z91:${MSBN}::Z40:Z19'`], /DTM\+Z26|SEQ\+Z01\+2/], ['55620', ["STS+7++ZX7'", "RFF+Z05:NEIN'", `CAV+Z91:${MSBN}::Z40:Z19'CAV+ZF0:${MSBA}'`]],
    ['55622', ["STS+E01++A02:E_0408::1'", "RFF+Z48::1'", `SEQ+Z80+1'CCI+++ZB3'CAV+Z91:${MSBA}::Z39:Z19'`]], ['55626', ["STS+E01++A02:E_0408::1'", `CAV+Z91:${MSBA}::Z39:Z19'`]], ['21047', ["STS+Z43+Z48+A02:E_0626'"]]],
  'msbWechsel wechsel eigenausbau': [['19015', ["AJT+ZB4+S_0065'"], /NAD\+Z22/]],
  'msbWechsel wechsel gescheitert': [['19016', ["AJT+Z07+S_0066'", "NAD+VY+9900000001008::293'"]], ['21009', ["STS+Z10+Z13'"], /DTM\+293/], ['21011_A', ["STS+Z10+Z13+Z66:S_0057'"]]],
  'msbWechsel wechsel stumm': [['21013', ["STS+Z10+Z13+E17'"]]], 'msbWechsel wechsel gebunden': [['55041', ['DTM+157:', 'DTM+Z01:01MM:Z01', ":S_0054'"]]],
  'msbWechsel uebernahme erfolgreich': [['15001', ["IMD++Z07'", "LIN+1++9990001000649:Z01'", "CCI+++E13'CAV+MME:::Z04'", "PRI+CAL:48.5:::1:H87'"], /LIN\+2|CCI\+\+\+Z7/], ['17001', ["LIN+1'RFF+Z03:1'"]], ['19001', ["AJT+Z13+S_0067'"]]],
  'msbWechsel uebernahme keinAngebot': [['19002', ["AJT+Z32+S_0068'"]]],
  'msbWechsel beides erfolgreich': [['17009', ["IMD++Z59'", "CCI+++ZD4'"], /LIN\+2/], ['15001', ["LIN+2++9990001000673:Z01'DTM+94:", "CCI+++Z27'CAV+TSU'"]], ['17001', ["LIN+1'RFF+Z03:2'"], /LIN\+2/]],
  'msbWechsel einzug erfolgreich': [['55043', ["STS+7++E01'", "RFF+Z14:EPPC0212345678'", "SEQ+Z13'CCI+++Z75'CAV+Z30:::EPPC0212345678'", "CAV+Z52'"], /CAV\+MMR/], ['17009', ["LIN+2'CCI+++Z75'RFF+Z09:EPPC0212345678'"]]],
  'msbWechsel erstmalig erfolgreich': [['55042', ["STS+7++E02'", 'NAD+Z03++++Musterweg::12'], /LOC\+/], ['55043', ["STS+7++E02'", "SEQ+Z18'"], /SEQ\+Z03|SEQ\+Z20|CAV\+ZB4|DTM\+752/]],
  'msbWechsel rollout erfolgreich': [['55042', ["STS+7++ZJ4'"], /AGR/], ['55043', ["CAV+Z91:9900000000505::Z39:Z19'", "CAV+ZF0:9900000000505'", "CAV+ZB4:9900000000606'"]], ['55616', ["CAV+Z91:9900000000505::Z39:Z19'"]]],
  'msbEnde vertragsende selbst': [['55168', ['BGM+E01+', ...VOLL, "CAV+Z91:9900000000505::Z39:Z19'"]], ['55169', [...VOLL, ":S_0063'"]], ['21018', ["NAD+DEB+9900000000505::293'", 'DTM+293:']]],
  'msbEnde vertragsende weiter': [['55168_7', ['BGM+Z40+']], ['17002', ['DTM+Z02:', "RFF+Z18:51238696781'"]], ['19004', ["AJT+Z22+S_0062'"]]],
  'msbEnde stilllegung bestaetigt': [['55052', ["STS+7++Z33+ZZC'", 'DTM+93:']]], 'msbEnde stilllegungMalo bestaetigt': [['55052', ["STS+7++Z33+ZZB'"], /DTM\+93/]],
  'msbEnde aufhebung bestaetigt': [['55051', ["STS+7++ZH2'", 'DTM+92:'], /DTM\+93/], ['55052', ["STS+7++ZH2'", 'DTM+92:'], /DTM\+93|ZZ[BC]/]]
};

(async () => {
  const browser = await chromium.launch(), validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  const pruefe = s => validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent; }, s);
  for (const stand of ['202604', '202610']) {
    const seiten = {};
    for (const k of ['msbWechsel', 'msbEnde']) {
      const p = seiten[k] = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 } })).newPage();
      p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
      p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
      await p.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=${k}`);
      await p.waitForSelector('[data-weg]');
    }
    gleich(await seiten.msbEnde.evaluate(() => [...document.querySelectorAll('#kette optgroup')].map(g => [g.label, g.querySelectorAll('option').length])), [['GPKE', 15], ['WiM Strom', 12]], `${stand}: Auswahl nach Festlegung geordnet`);
    // Der LF erfährt auch bei einer neuen Messlokation vom MSB, dort ohne Vorankündigung
    gleich(await seiten.msbWechsel.evaluate(() => ['erstmalig', 'wechsel'].map(f => P.trifftZu(P.neu(A, STAND, P.beispiellage(STAND, heute, A, f)).merkmale, (A.ohneRolle.LFN || { wenn: 'nie' }).wenn))), [false, false], `${stand}: LF ist immer beteiligt`);
    const setze = async (p, mehr) => {
      if (!await p.isVisible('#lageFelder')) await p.click('details.lage summary');
      for (const [k, v] of Object.entries(mehr)) await (typeof v === 'boolean' ? p.setChecked('#l_' + k, v) : /^(grund|geraete|altgeraet)$/.test(k) ? p.selectOption('#l_' + k, v) : p.fill('#l_' + k, v));
      await p.click('#uebernehmen');
      return p.isVisible('#lageFehler').then(x => x ? p.textContent('#lageFehler') : '');
    };
    const spiele = async (p, weg) => {
      await p.click(`[data-weg="${weg}"]`);
      await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
      return p.evaluate(() => lauf.nachrichten.map(n => ({ schluessel: n.pid, pid: P.pruefId(n.pid), code: n.code, weg: [P.pruefId(n.pid), n.von, n.an].join(' '), text: n.text.replace(/\n/g, ''), tag: EdiFristen.deutsch(n.zeit).tag, fehler: n.pruefung.res.zusammenfassung.fehler })));
    };
    for (const [kette, fall, mehr, weg, folge, code] of FAELLE) {
      const p = seiten[kette], wo = `${stand} ${kette} ${fall} ${JSON.stringify(mehr)} ${weg}`;
      await p.click(`[data-fall="${fall}"]`);
      if (Object.keys(mehr).length) gleich(await setze(p, mehr), '', `${wo}: ohne Einwand`);
      const n = await spiele(p, weg);
      gleich(n.map(x => x.weg), folge, `${wo}: Reihenfolge`);
      gleich(n.some(x => `${x.pid} ${x.code || ''}` === code), true, `${wo}: Antwort ${code}`);
      gleich(n.filter(x => x.pid === '21007' && x.code).length, 0, `${wo}: 21007 ohne Antwortcode`);
      for (const x of n) gleich([x.fehler, /^fehlerfrei/.test(await pruefe(x.text))], [0, true], `${wo} ${x.schluessel}: Validatorseite`);
      if (!Object.keys(mehr).length) for (const [s, da, weg2] of INHALT[`${kette} ${fall} ${weg}`] || []) {
        const x = n.find(y => y.schluessel === s) || { text: '' };
        gleich(da.filter(y => !x.text.includes(y)), [], `${wo} ${s}: Inhalt`);
        if (weg2) gleich(weg2.test(x.text), false, `${wo} ${s}: ohne ${weg2}`);
      }
    }
    for (const [k, liste] of [['msbWechsel', ['wechsel', 'uebernahme', 'beides', 'einzug', 'erstmalig', 'rollout']], ['msbEnde', ['vertragsende', 'auszug', 'verspaetet', 'stilllegung', 'stilllegungMalo', 'aufhebung']]])
      for (const f of liste) { await seiten[k].click(`[data-fall="${f}"]`); const r = await verlaeufe(seiten[k], () => false, true);
        gleich(r.maengel.filter(m => !(f === 'verspaetet' && /^55051: Frist/.test(m))), [], `${stand} ${k} ${f}: ${r.verlaeufe} Verläufe`); }

    // Termine, die das Ergebnis bestimmen
    const W = seiten.msbWechsel, E = seiten.msbEnde, tag = (p, von, n) => p.evaluate(([v, n]) => EdiFristen.datum(EdiFristen.werktag(lauf.lage[v], n)), [von, n]);
    await W.click('[data-fall="einzug"]'); await setze(W, { anmeldung: await tag(W, 'beginn', -14), anzeige: await tag(W, 'beginn', -9) });
    gleich((await spiele(W, 'verspaetet')).pop().code, 'E17', `${stand}: Anmeldung 14 Werktage vorher`);
    await W.click('[data-fall="einzug"]'); await setze(W, { anmeldung: await tag(W, 'beginn', -15) });
    gleich((await spiele(W, 'erfolgreich')).find(x => x.pid === '55043').code, 'E15', `${stand}: Anmeldung 15 Werktage vorher`);
    await W.click('[data-fall="erstmalig"]'); await setze(W, { anmeldung: await tag(W, 'beginn', -7) });
    gleich((await spiele(W, 'erfolgreich')).length, 8, `${stand}: neue Messlokation, 7 Werktage vorher`);
    await W.click('[data-fall="erstmalig"]'); await setze(W, { inbetriebsetzung: await tag(W, 'beginn', 3), wechsel: await tag(W, 'beginn', 5) });
    gleich((await spiele(W, 'erfolgreich')).find(x => x.pid === '55043').code, 'Z01', `${stand}: Inbetriebsetzung später als gewünscht`);
    await W.click('[data-fall="einzug"]'); await setze(W, { anzeige: await tag(W, 'wechsel', -3) });
    gleich((await spiele(W, 'erfolgreich')).filter(x => /^(19016|21009)$/.test(x.pid)).map(x => x.pid + ' ' + x.code), ['19016 E17', '21009 '], `${stand}: Gerätewechsel drei Werktage vorher angezeigt`);
    gleich(/Realisierungskorridor/.test(await setze(W, { wechsel: await tag(W, 'beginn', 10) })), true, `${stand}: Wechsel außerhalb des Korridors`);
    await W.click('[data-fall="wechsel"]'); gleich([await W.isDisabled('#l_inbetriebsetzung'), await W.isDisabled('#l_kuendigung')], [true, false], `${stand}: freigegebene Felder`);
    // Weiterverpflichtung: höchstens einen Monat, beim Wechsel des Anschlussnutzers drei
    const lage = () => E.evaluate(() => [lauf.lage.beginn, lauf.lage.verschoben]), monate = async () => { const [a, b] = (await lage()).map(x => x.split('-').map(Number)); return (b[0] - a[0]) * 12 + b[1] - a[1]; };
    await E.click('[data-fall="vertragsende"]'); gleich(await monate(), 1, `${stand}: Vertragsende, ein Monat`);
    await setze(E, { verschoben: await E.evaluate(() => EdiFristen.datum(EdiFristen.plusTage(lauf.lage.verschoben, 1))), verlaengert: await E.evaluate(() => EdiFristen.datum(EdiFristen.plusTage(lauf.lage.verlaengert, 30))) });
    gleich((await spiele(E, 'weiter')).find(x => x.pid === '19003').code, 'Z14', `${stand}: länger als ein Monat verlangt`);
    await E.click('[data-fall="auszug"]'); gleich(await monate(), 3, `${stand}: Auszug, drei Monate`);
    await E.click('[data-fall="vertragsende"]'); gleich(/vier Werktage vor dem Wechsel/.test(await setze(E, { anzeige: await tag(E, 'wechsel', -3) })), true, `${stand}: Anzeige des gMSB zu spät`);
    for (const p of Object.values(seiten)) await p.close();
  }

  // Vollformular 55052: Die Ergänzung zur Stilllegung steht nur da, wenn sie gewählt ist
  const f = await browser.newPage();
  await f.goto(ROOT + 'Stammdaten/UTILMD/Strom/vollformular.html?stand=202610');
  const erg = wert => f.evaluate(wert => { document.getElementById('pruefi').value = '55052'; onPruefi(); document.querySelectorAll('.field input').forEach(e => { const t = (e.closest('.segblock') || e).textContent; if (!e.value) e.value = /Messlokation/.test(t) ? 'DE0001454576800000000000000003054' : /TN|Vorgang/.test(t) ? 'V1' : ''; });
    if (wert) document.querySelectorAll('select').forEach(s => { if ([...s.options].some(o => o.value === wert)) { s.value = wert; s.dispatchEvent(new Event('change', { bubbles: true })); } }); erzeuge(); return (/STS\+7[^']*'/.exec(document.getElementById('ediOut').value) || [''])[0]; }, wert);
  gleich([await erg(''), await erg('ZZC')], ["STS+7++E01'", "STS+7++E01+ZZC'"], 'Vollformular 55052: Ergänzung nur auf Wunsch');
  // Maske 55052: Die Ergänzung gehört zum Transaktionsgrund Z33
  await f.goto(ROOT + 'Stammdaten/UTILMD/Strom/index.html?stand=202610'); await f.waitForSelector('#prufId option[value="55052"]', { state: 'attached' });
  await f.evaluate(() => { const s = document.getElementById('prufId'); s.value = '55052'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  const maske = async grund => { await f.evaluate(grund => { const s = [...document.querySelectorAll('#dynamicForm select')].find(x => ['Z33', 'ZG9'].every(w => [...x.options].some(o => o.value === w))); s.value = grund; ['input', 'change'].forEach(e => s.dispatchEvent(new Event(e, { bubbles: true }))); }, grund);
    return f.evaluate(() => (/STS\+7[^']*'/.exec([...document.querySelectorAll('textarea, pre')].map(x => x.value || x.textContent).find(x => /UNH/.test(x)) || '') || [''])[0]); };
  gleich([await maske('E03'), await maske('Z33')], ["STS+7++E03'", "STS+7++Z33+ZZB'"], 'Maske 55052: Ergänzung nur bei Stilllegung');
  await browser.close();
  console.log(fehler ? `PROZESSKETTE-MESSSTELLE: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `PROZESSKETTE-MESSSTELLE: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
