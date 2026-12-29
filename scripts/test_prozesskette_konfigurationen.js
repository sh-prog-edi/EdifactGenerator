// test_prozesskette_konfigurationen.js — „Konfiguration bestellen Strom“ und „Steuerung bestellen und beenden Strom“: jeder Fall in
// beiden Formatständen, jeder Verlauf. Dazu Inhalte, Vorläufe, Ausgangslage und das Formular der ORDERS 17118 und 17123.
// Aufruf: node scripts/test_prozesskette_konfigurationen.js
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
const WEITERER = ['17118 MSB WMSB', '19127 WMSB MSB', '21043 WMSB MSB'], DANACH = ['21043 MSB WMSB'];
const vomNb = w => ['17121 NB MSB', '19120 MSB NB', ...(w ? WEITERER : []), '21043 MSB NB', ...(w ? DANACH : [])];
const vomLf = w => ['17123 LFN MSB', '19124 MSB LFN', ...(w ? WEITERER : []), '21043 MSB LFN', ...(w ? DANACH : [])];
const frei = r => [`17130 ${r} MSB`, `19132 MSB ${r}`, `21043 MSB ${r}`];
const M = '19120A01 19120A05 19120A06 19120A07 19120A99', LM = '19124_2A01 19124_2A05 19124_2A06 19124_2A07 19124_2A99', W = '17118A07 19127A01 19127A02 19127A03 19127A99 21043_3A01 21043_3A02 21043_3A99 21043_5A01 21043_5A02 21043_5A99', E4 = '21043_4A01 21043_4A02 21043_4A99', E7 = '21043_7A01 21043_7A02 21043_7A99',
  LW = '17118_2A07 19127_2A01 19127_2A02 19127_2A03 19127_2A99 21043_6A01 21043_6A02 21043_6A99 21043_8A01 21043_8A02 21043_8A99', S = x => ['A01', 'A05', 'A06', 'A07', 'A99'].map(c => `19132${x}${c}`).concat(['A01', 'A02', 'A99'].map(c => `21043${x}${c}`)).join(' ');
// [Kette, Fall, geänderte Angaben, Weg, Folge, Codes aller Verläufe]
const FAELLE = [
  ['konfigurationen', 'prognose', {}, 'ueblich', ['17120 LFN NB', '19121 NB LFN', ...vomNb(true), '21043 NB LFN'], `19121A02 19121A05 19121A08 19121A17 19121A99 ${M} ${W} ${E4}`],
  ['konfigurationen', 'prognose', { ziel: 'Z38', weiterer: false }, 'ueblich', ['17120 LFN NB', '19121 NB LFN', ...vomNb(false), '21043 NB LFN'], `19121A02 19121A05 19121A06 19121A08 19121A17 19121A99 ${M} ${E4}`],
  ['konfigurationen', 'prognose', { ims: true }, 'ueblich', ['17120 LFN NB', '19121 NB LFN'], '19121A02 19121A05 19121A18'],
  ['konfigurationen', 'prognose', {}, 'schon', ['17120 LFN NB', '19121 NB LFN', '17121 NB MSB', '19120 MSB NB', '21043 NB LFN']],
  ['konfigurationen', 'prognose', {}, 'scheitert', ['17120 LFN NB', '19121 NB LFN', ...vomNb(true), '21043 NB LFN']],
  ['konfigurationen', 'nbzeit', {}, 'ueblich', ['17123 LFN NB', '19124 NB LFN', ...vomNb(false), '21043 NB LFN'], `19124A11 19124A12 19124A13 19124A14 19124A15 19124A17 19124A99 ${M} ${E4}`],
  ['konfigurationen', 'nbzeit', { eintarif: true, ims: true, auftrag: -10 }, 'ueblich', ['17123 LFN NB', '19124 NB LFN', ...vomNb(false), '21043 NB LFN']],
  ['konfigurationen', 'nbselbst', {}, 'ueblich', vomNb(true), `${M} ${W} ${E4}`],
  ['konfigurationen', 'lfzeit', {}, 'ueblich', vomLf(true), `${LM} ${LW} ${E7}`],
  ['konfigurationen', 'lfzeitWeg', { weiterer: true }, 'ueblich', vomLf(true)],
  ['konfigurationen', 'msbEnde', {}, 'ueblich', [...vomLf(true), '21044 MSB LFN', '17129 MSB WMSB', '19131 WMSB MSB'], `${LM} ${LW} ${E7} 19131A02 19131A03 19131A99`],
  ['konfigurationen', 'weitererEnde', {}, 'ueblich', [...vomLf(true), '17118 WMSB MSB', '19127 MSB WMSB', '21044 MSB LFN', '17118 MSB WMSB', '19127 WMSB MSB'], `${LM} ${LW} ${E7} 19127_3A02 19127_3A03 19127_3A99 21044A03 17118_4A03 19127_4A02 19127_4A03 19127_4A99`],
  ['steuerung', 'bestellen', {}, 'ueblich', frei('LFN'), S('')],
  ['steuerung', 'bestellen', { produkt: 'Z65' }, 'scheitert', frei('LFN')],
  ['steuerung', 'angebot', {}, 'ueblich', ['35004 LFN MSB', '15004 MSB LFN', '17131 LFN MSB', '19132 MSB LFN', '21043 MSB LFN'], `${S('')} 19132A02 19132A04 21033A01 21033A03 21033A04 21033A06 21033A99`],
  ['steuerung', 'angebot', { besteller: 'NB', produkt: 'Z66' }, 'ueblich', ['35004 NB MSB', '15004 MSB NB', '17131 NB MSB', '19132 MSB NB', '21043 MSB NB']],
  ['steuerung', 'angebot', {}, 'keinAngebot', ['35004 LFN MSB', '21033 MSB LFN']],
  ['steuerung', 'nb', {}, 'ueblich', frei('NB'), S('_nb')],
  ['steuerung', 'reklamation', { wirkung: 'Z20' }, 'spaeter', [...frei('LFN'), '17128 LFN MSB', '19130 MSB LFN'], `${S('')} 19130A03 19130A04 19130A05 19130A06`],
  ['steuerung', 'reklamation', { besteller: 'NB', produkt: 'Z66' }, 'ueblich', [...frei('NB'), '17128 NB MSB', '19130 MSB NB']],
  ['steuerung', 'beenden', {}, 'ueblich', [...frei('LFN'), '17129 LFN MSB', '19131 MSB LFN'], `${S('')} 19131A02 19131A03 19131A99`],
  ['steuerung', 'msbEnde', { besteller: 'NB' }, 'ueblich', [...frei('NB'), '21044 MSB NB']]
];
const bgm = t => /BGM\+\w+\+(\w+)/.exec(t || 'BGM+x+y')[1];

(async () => {
  const browser = await chromium.launch();
  const validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  const pruefe = s => validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent + ' ' + document.body.textContent; }, s);
  for (const stand of ['202604', '202610']) {
    const seiten = {};
    for (const k of ['konfigurationen', 'steuerung']) {
      const p = seiten[k] = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 } })).newPage();
      p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
      p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
      await p.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=${k}`);
      await p.waitForSelector('[data-weg]');
    }
    const oeffne = async p => { if (!await p.isVisible('#l_auftrag')) await p.click('details.lage summary'); };
    const spiele = async (p, weg) => {
      await p.click(`[data-weg="${weg}"]`);
      await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
      return p.evaluate(() => lauf.nachrichten.map(n => ({ pid: n.pid, weg: [nummer(n.pid), n.von, n.an].join(' '), text: n.text.replace(/\n/g, ''), fehler: n.pruefung.res.zusammenfassung.fehler })));
    };
    const setze = async (p, mehr) => { await oeffne(p); for (const [k, v] of Object.entries(mehr)) await (typeof v === 'boolean' ? p.setChecked('#l_' + k, v) : /^(ziel|besteller|produkt|wirkung|danach|vorgang)$/.test(k) ? p.selectOption('#l_' + k, v) : p.fill('#l_' + k, v)); await p.click('#uebernehmen'); };
    for (const [kette, fall, mehr, weg, folge, codes] of FAELLE) {
      const p = seiten[kette], wo = `${stand} ${kette} ${fall}${Object.entries(mehr).map(x => ' ' + x.join('=')).join('')} ${weg}`;
      await p.click(`[data-fall="${fall}"]`);
      if (Object.keys(mehr).length) await setze(p, Object.assign({}, mehr, mehr.auftrag ? { auftrag: await p.evaluate(wt => F.datum(F.werktag(lauf.lage.beginn, wt)), mehr.auftrag) } : {}));
      const n = await spiele(p, weg), t = Object.fromEntries(n.map(x => [x.pid.replace('_nb', ''), x.text])), l = await p.evaluate(() => lauf.lage);
      const zeit = (q, tag) => p.evaluate(([q, tag]) => `DTM+${q}:${F.zeitpunkt(tag).toISOString().replace(/\D/g, '').slice(0, 12)}`, [q, tag]);
      gleich(n.map(x => x.weg), folge, `${wo}: Reihenfolge`);
      for (const x of n) gleich([x.fehler, /^fehlerfrei/.test(await pruefe(x.text))], [0, true], `${wo} ${x.pid}: Validatorseite`);
      const hat = (pid, ...teile) => t[pid] && gleich(teile.filter(x => !t[pid].includes(x)), [], `${wo} ${pid}: Inhalt`), ohne = (pid, re) => t[pid] && gleich(re.test(t[pid]), false, `${wo} ${pid}: ohne ${re}`);
      const beginn = await zeit(203, l.beginn), wirkt = await zeit(334, l.beginn);
      if (kette === 'konfigurationen') {
        const werte = fall === 'prognose' || fall === 'nbselbst' ? l.ziel === 'Z39' : false;
        hat('17120', beginn, `CCI+++Z77'CAV+${l.ziel}'`);
        // Bestellung des NB: alle Produkte, je Messlokation mit ihrer ID; Zwecke ab 202610 im PIA, vorher als CAV
        const lin = (t['17121'] || '').split("LIN+").slice(1), malo = werte ? l.ims ? 3 : 1 : 1, melo = (werte && l.ims ? 2 : 1) * (l.weiterer ? 2 : 1);
        if (t['17121']) gleich([lin.length, lin.filter(x => /^\d\+Z54/.test(x)).length, lin.map(x => x[0]).join(''), lin.filter(x => x.includes(`RFF+Z19:${l.melo2}'`)).length], [malo + melo, malo, '12345678'.slice(0, malo + melo), l.weiterer ? melo / 2 : 0], `${wo} 17121: Positionen`);
        if (werte && t['17121']) hat('17121', stand < '202610' ? "PIA+5+9991000000078:Z11'CCI+++ZA8'CAV+Z84'CAV+Z85'CCI+++ZA7'CAV+Z47'CAV+Z84'CAV+Z85'CCI+++ZA9'CAV+ZB5'" : "PIA+5+9991000000078:Z11+:V03:Z16+:V04:Z16+:V16:Z16'", '9991000000218:Z11');
        if (fall === 'nbzeit') { hat('17123', "IMD++Z55'", l.eintarif ? "CCI+Z41'" : "CCI+Z39++T01'"); hat('17121', l.eintarif ? "CCI+Z41'" : "CCI+Z39++T01'", l.ims ? '9991000000060' : '9991000000044'); }
        if (fall === 'lfzeit') hat('17123_2', '9991000001498:Z11', "CCI+Z39++T01'");
        if (fall === 'lfzeitWeg') { hat('17123_2', "IMD++Z60'", "CCI+Z39++T01'"); hat('17118_2', "IMD++Z60'", `NAD+VY+${l.LFN}::293'UNS`); ohne('17118_2', /LIN|CCI|CAV/); }
        else { hat('17118_2', `LOC+172+${l.melo2}'`, `NAD+VY+${l.LFN}`, "LIN+1+Z19'PIA+5+9991000000193:Z11'", "CCI+Z39++T01'"); ohne('17118_2', /IMD/); }
        hat('17118', beginn, `NAD+VY+${l.NB}`, "+Z19'PIA+5+9991000000218:Z11'");
        hat('17118_4', await zeit(203, l.ende || l.beginn), "CCI+Z41'"); hat('17129', `RFF+Z42:${bgm(t['21043_6'])}'`, "RFF+Z43:1'");
        hat('21044', `RFF+AGI:${bgm(t['17123_2'])}'`, await zeit(334, l.ende || l.beginn)); hat('21044_2', `RFF+AGI:${bgm(t['17123_2'])}'`);
        hat('21043', `RFF+AGI:${bgm(t['17120'])}'`, "STS+Z21+Z44+A01:E_0526'");
        if (weg === 'ueblich') { hat('21043_2', "STS+Z21+Z43+A02:E_0529'", wirkt); hat('21043_5', "STS+Z21+Z14+A02:E_0529'"); hat('21043_7', "STS+Z21+Z43+A02:E_0536'"); hat('21043_6', "STS+Z21+Z43+A02:E_0528'"); }
        if (weg === 'scheitert') { hat('21043_4', "STS+Z21+Z32+A01:E_0529'"); hat('21043_5', "STS+Z21+Z13+A01:E_0529'"); hat('21043_2', "STS+Z21+Z32+A01:E_0529'"); ohne('21043_2', new RegExp(wirkt.replace('+', '\\+'))); }
      } else {
        const nb = l.besteller === 'NB', code = { Z64: '9991000000713', Z65: '9991000000721', Z66: '9991000000739' }[l.produkt], ebd = ['E_0533', 'E_0536', 'E_0553', 'E_0540'].map((x, i) => nb ? ['E_0526', 'E_0529', 'E_0552', 'E_0538'][i] : x);
        const produkt = [`LIN+1+${l.produkt}'PIA+5+${code}:Z11'`].concat({ Z64: ["CCI+Z52++S01'"], Z65: ["CCI+Z53++S01'"], Z66: [] }[l.produkt]);
        hat('35004', `BGM+${nb ? 'Z74' : 'Z82'}+`, await zeit(76, l.beginn), `LOC+172+${l.sr}'`, ...produkt); hat('15004', `RFF+AAV:${bgm(t['35004'])}'`, `PIA+Z02+${code}-01:Z09'`);
        hat('17131', `RFF+AAG:${bgm(t['15004'])}'`); hat('17130', beginn, `LOC+172+${l.sr}'`, ...produkt); ohne('17130', /Z41|DDM/);
        hat('19132', `BGM+${l.angebot ? 'Z74' : 'Z73'}+`, `RFF+ON:${bgm(t['17131'] || t['17130'])}'`, `AJT+A07+${ebd[0]}'`); hat('21043', `:${ebd[1]}'`, `RFF+AGI:${bgm(t['17131'] || t['17130'])}'`);
        hat('17128', `RFF+Z42:${bgm(t['21043'])}'`, `FTX+${l.wirkung}+++`, `LIN+1+${l.produkt}'`); hat('19130', weg === 'spaeter' ? `AJT+A06+${ebd[2]}'` : `AJT+A05+${ebd[2]}'`);
        if (t['19130']) gleich(/DTM\+292/.test(t['19130']), weg === 'spaeter', `${wo}: Behebungszeitpunkt nur bei A06`);
        hat('17129', await zeit(203, l.ende), `RFF+Z42:${bgm(t['21043'])}'`); hat('19131', `AJT+A03+${ebd[3]}'`); hat('21044', await zeit(334, l.ende));
      }
      if (!codes) continue;
      const r = await verlaeufe(p, () => false, true);
      gleich(r.maengel, [], `${wo}: ${r.verlaeufe} Verläufe`);
      gleich(r.codes.join(' '), [...new Set(codes.split(' '))].sort().join(' '), `${wo}: Antwortcodes`);
    }

    // Vorlauf zu kurz oder zu lang: [Kette, Fall, Werktage vorher, Code]
    for (const [kette, fall, wt, code] of [['konfigurationen', 'prognose', 11, 'A03'], ['konfigurationen', 'prognose', 23, 'A03'], ['konfigurationen', 'nbzeit', 31, 'A16'], ['konfigurationen', 'nbselbst', 10, 'A08'], ['konfigurationen', 'lfzeit', 5, 'A08'], ['steuerung', 'bestellen', 5, 'A08'], ['steuerung', 'angebot', 8, 'A07']]) {
      const p = seiten[kette];
      await p.click(`[data-fall="${fall}"]`); await setze(p, { auftrag: await p.evaluate(wt => F.datum(F.werktag(lauf.lage.beginn, -wt)), wt) });
      const n = await spiele(p, 'ueblich');
      gleich([n.length, n.some(x => new RegExp(`[+]${code}[:+]E_`).test(x.text))], [2, true], `${stand}: ${fall}, ${wt} Werktage vorher`);
    }

    // Ausgangslage: freigegebene Felder, Einwände, ruhende Rollen
    const K = seiten.konfigurationen, T = seiten.steuerung;
    const an = p => p.$$eval('#lageFelder input:not(:disabled), #lageFelder select:not(:disabled)', e => e.map(x => x.id.slice(2)).slice(1).filter(x => !/^(LFN|NB|MSB|malo|melo|sr)$/.test(x)));
    await K.click('[data-fall="nbzeit"]'); await oeffne(K);
    gleich(await an(K), ['vorgang', 'auftrag', 'beginn', 'zaehlzeit', 'eintarif', 'ims', 'weiterer'], `${stand}: Felder bei der Zählzeit des NB`);
    await K.click('[data-fall="weitererEnde"]'); await oeffne(K);
    gleich(await an(K), ['vorgang', 'auftrag', 'beginn', 'zaehlzeit', 'ims', 'weiterer', 'danach', 'ende', 'WMSB', 'melo2'], `${stand}: Felder bei der Beendigung`);
    gleich(await K.evaluate(() => ['LFN', 'NB', 'MSB', 'WMSB'].map(x => !!ruhe(x))), [false, true, false, false], `${stand}: NB ruht bei der Zählzeit des LF`);
    await setze(K, { zaehlzeit: 't1' }); gleich(/drei Zeichen/.test(await K.textContent('#lageFehler')), true, `${stand}: Code der Zählzeitdefinition`);
    await T.click('[data-fall="nb"]'); await oeffne(T);
    gleich(await an(T), ['besteller', 'produkt', 'auftrag', 'beginn', 'angebot', 'danach'], `${stand}: Felder beim Ad-hoc-Steuerkanal`);
    await setze(T, { sr: 'E1234567893' }); gleich(/beginnt mit C/.test(await T.textContent('#lageFehler')), true, `${stand}: ID der Steuerbaren Ressource`);

    // Formular: IMD+Z60 der 17118 lässt sich wählen; ohne den Haken stehen die Produkte zur Wahl, CCI+Z41 braucht keinen Code
    const f = await browser.newPage(); await f.goto(`${ROOT}Bestellvorgang/ORDERS/index.html?stand=${stand}`); await f.waitForFunction(() => document.querySelectorAll('#pruefi option').length > 5);
    await f.selectOption('#pruefi', '17118');
    const sichtbar = () => f.$$eval('.segblock', b => b.filter(x => x.offsetParent && /^SG(29|30)/.test(x.textContent)).length);
    gleich([await f.isChecked('input[id$="_mit"]'), await sichtbar()], [false, 6], `${stand} 17118: Produkte ohne Abbestellung`);
    await f.check('input[id$="_mit"]'); gleich(await sichtbar(), 0, `${stand} 17118: mit Abbestellung keine Produkte`);
    await f.close();
    // Validator: fehlendes LIN und verwaiste Untergruppe
    const text = (await (async () => { await K.click('[data-fall="lfzeit"]'); return spiele(K, 'ueblich'); })()).find(x => x.pid === '17118_2').text;
    const ohneLin = text.replace(/LIN\+1\+Z19'PIA\+5[^']*'/, '').replace(/UNT\+(\d+)/, (_, z) => 'UNT+' + (z - 2)), m = await pruefe(ohneLin);
    gleich([/^fehlerfrei/.test(m), /LIN\+Z19 \(Erforderliches Produkt der Messlokation\) — die Segmentgruppe SG29 fehlt/.test(m), /Segmentgruppe SG30 steht ohne die übergeordnete Segmentgruppe SG29/.test(m)], [false, true, true], `${stand}: fehlendes Produkt wird gemeldet`);
    for (const p of Object.values(seiten)) await p.close();
  }
  await browser.close();
  console.log(fehler ? `PROZESSKETTE-KONFIGURATIONEN: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `PROZESSKETTE-KONFIGURATIONEN: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})();
