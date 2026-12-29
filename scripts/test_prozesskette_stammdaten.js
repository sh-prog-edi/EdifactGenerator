// test_prozesskette_stammdaten.js — „Stammdatenänderung Strom“, „Stammdaten zur Bilanzkreistreue Strom“ und „Geschäftsdatenanfrage
// Strom“: jede Ausgangslage in beiden Formatständen, jeder Verlauf. Dazu Inhalte, Zeiträume, Einwände und die Validatorprüfung je
// Wiederholung einer Gruppe.
// Aufruf: node scripts/test_prozesskette_stammdaten.js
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
// Stammdatum: [Verantwortlicher, { Berechtigter: [Änderung, Rückmeldung, EBD Änderung, EBD Rückmeldung, EBD Bestellung] }]
const DATEN = {
  msb: ['NB', { LFN: ['55616', '55622', 'E_0408', 'E_0626', 'E_0573'], MSB: ['55628', '55634', 'E_0409', 'E_0627', 'E_0576'], UENB: ['55688', '55689', 'E_0572', 'E_0628', 'E_0577'] }],
  anschrift: ['NB', { LFN: ['55616', '55622', 'E_0408', 'E_0626', 'E_0573'] }], prognose: ['NB', { MSB: ['55628', '55634', 'E_0409', 'E_0627', 'E_0576'] }],
  kunde: ['LFN', { NB: ['55109', '55137', 'E_0410', 'E_0629', 'E_0588'], MSB: ['55110', '55136', 'E_0578', 'E_0630', 'E_0589'] }],
  zaehler: ['MSB', { NB: ['55643', '55648', 'E_0415', 'E_0632', 'E_0586'], LFN: ['55653', '55658', 'E_0412', 'E_0633', 'E_0585'], WMSB: ['55663', '55669', 'E_0583', 'E_0634', 'E_0584'] }],
  obis: ['MSB', { NB: ['55640', '55645', 'E_0415', 'E_0632', 'E_0586'], LFN: ['55650', '55655', 'E_0412', 'E_0633', 'E_0585'], WMSB: ['55660', '55665', 'E_0583', 'E_0634', 'E_0584'], UENB: ['55684', '55685', 'E_0639', 'E_0635', 'E_0587'] }]
};
const WERTE = [['energie', '13019', "BGM+7+", "IMD++Z35'"], ['leistung', '13016', 'BGM+Z28+'], ['lastgang', '13025', 'BGM+Z48+'], ['stand', '13017', 'BGM+7+', "IMD++Z12'"], ['messlastgang', '13018', 'BGM+7+', "IMD++Z11'"]];

(async () => {
  const browser = await chromium.launch();
  const validator = await browser.newPage();
  await validator.goto(ROOT + 'validator.html');
  const pruefe = s => validator.evaluate(async s => { document.getElementById('eingabe').value = s; await starte(); return document.getElementById('ampel').textContent + ' ' + document.body.textContent; }, s);
  for (const stand of ['202604', '202610']) {
    const seiten = {};
    for (const k of ['stammdaten', 'bilanzkreistreue', 'geschaeftsdaten']) {
      const p = seiten[k] = await (await browser.newContext({ timezoneId: 'Europe/Berlin', viewport: { width: 1400, height: 900 } })).newPage();
      p.on('pageerror', e => gleich('JS-Fehler ' + e.message, '', stand));
      p.on('console', m => { if (m.type() === 'error') gleich('Konsole ' + m.text().slice(0, 200), '', stand); });
      await p.goto(`${ROOT}prozesskette.html?stand=${stand}&kette=${k}`);
      await p.waitForSelector('[data-weg]');
    }
    const oeffne = async p => { if (!await p.isVisible('#lageFelder')) await p.click('details.lage summary'); };
    const setze = async (p, mehr) => {
      await oeffne(p);
      for (const [k, v] of Object.entries(mehr)) await (typeof v === 'boolean' ? p.setChecked('#l_' + k, v) : /^(anlass|melder|werteart)$/.test(k) ? p.selectOption('#l_' + k, v) : p.fill('#l_' + k, v));
      await p.click('#uebernehmen');
    };
    const spiele = async (p, weg) => {
      await p.click(`[data-weg="${weg}"]`);
      await p.waitForFunction(() => !beschaeftigt && /^(Durchgespielt|Nicht möglich)/.test(document.getElementById('meldung').textContent));
      return p.evaluate(() => lauf.nachrichten.map(n => ({ pid: n.pid, nummer: n.nummer, vorgang: n.vorgang, weg: [nummer(n.pid), n.von, n.an].join(' '), text: n.text.replace(/\n/g, ''), fehler: n.pruefung.res.zusammenfassung.fehler })));
    };
    const geprueft = async (n, wo) => { for (const x of n) gleich([x.fehler, /^fehlerfrei/.test(await pruefe(x.text))], [0, true], `${wo} ${x.pid}: Validatorseite`); return Object.fromEntries(n.map(x => [x.pid, x])); };
    const hat = (t, wo, ...teile) => gleich(teile.filter(x => !(t || { text: '' }).text.includes(x)), [], wo), ohne = (t, wo, re) => gleich(re.test((t || { text: '' }).text), false, wo);

    // ---- Stammdatenänderung: jedes Stammdatum, jeder mögliche Besteller, jeder Weg ----
    const S = seiten.stammdaten;
    for (const [anlass, [V, an]] of Object.entries(DATEN)) for (const melder of ['selbst', ...Object.keys(an)]) {
      const basis = { anlass, melder }, kurz = `${stand} ${anlass} ${melder}`;
      await S.click('[data-fall="msb"]'); await oeffne(S); await S.selectOption('#l_anlass', anlass);
      if (V === 'MSB') basis.weiterer = true;
      if (anlass === 'msb') basis.uenbAggregiert = true;
      await setze(S, basis);
      const l = await S.evaluate(() => lauf.lage), alle = Object.keys(an), ebd = an[melder] || [];
      gleich([l.anlass, l.melder, await S.isVisible('#lageFehler') && await S.textContent('#lageFehler')].slice(0, 2), [anlass, melder], `${kurz}: übernommen`);
      const bestellung = melder === 'selbst' ? [] : [`${ebd[1]} ${melder} ${V}`, `21047 ${V} ${melder}`];
      const senden = r => r.map(x => `${an[x][0]} ${V} ${x}`), melden = r => r.map(x => `${an[x][1]} ${x} ${V}`);
      for (const weg of melder === 'selbst' ? ['ueblich', 'abweichung', 'still'] : ['ueblich', 'unveraendert', 'eigene', 'still']) {
        const n = await spiele(S, weg), wo = `${kurz} ${weg}`, t = await geprueft(n, wo);
        gleich(n.map(x => x.weg), [...bestellung, ...(weg === 'unveraendert' ? [] : weg === 'eigene' ? [...senden([melder]), ...melden([melder])] : [...senden(alle), ...(weg === 'still' ? [] : melden(alle))]),
          ...(weg === 'abweichung' ? alle.map(x => `21047 ${V} ${x}`) : [])], `${wo}: Reihenfolge`);
        const v = { NB: 'N', LFN: 'L', MSB: 'M' }[V];
        if (melder !== 'selbst') {
          const b = t[ebd[1] + '_1'], a = t[`21047_${v}_${melder}1`];
          hat(b, `${wo}: Bestellung mit Ist und Soll`, 'BGM+Z88+', anlass === 'obis' && melder === 'UENB' ? "RFF+Z54::1'" : "RFF+Z47::1'", "RFF+Z48::2'"); ohne(b, `${wo}: Bestellung ohne Antwortstatus`, /STS\+E01/);
          hat(a, `${wo}: Bearbeitungsstand`, `RFF+ACW:${b.nummer}'`, `STS+Z43+${weg === 'unveraendert' ? 'Z48+A03' : weg === 'eigene' ? 'Z47+A06' : 'Z47+A02'}:${ebd[4]}'`);
        }
        for (const x of alle) {
          const [pa, pr, ea, er] = an[x], d = t[pa], r = t[pr];
          if (d) gleich((d.text.match(/RFF\+Z(49|53)::\d/g) || []).length, weg === 'eigene' ? 1 : 2, `${wo} ${pa}: Verwendungszeiträume`);
          if (r) hat(r, `${wo} ${pr}: Bezug und Status`, `RFF+TN:${d.vorgang.replace(/[{]/g, '{')}'`, `STS+E01++${weg === 'abweichung' ? 'A02' : 'A01'}:${ea}::${weg === 'eigene' ? 1 : 2}'`);
          if (weg === 'abweichung') hat(t[`21047_${v}_${x}`], `${wo}: Bearbeitungsstand an ${x}`, `RFF+ACW:${r.nummer}'`, `STS+Z43+Z48+A02:${er}'`);
        }
        // Jede NAD-Gruppe trägt ihren eigenen Verweis auf den Zeitraum
        for (const x of n.filter(y => /NAD\+(DP|Z\d\d)\+/.test(y.text))) gleich([(x.text.match(/NAD\+(DP|Z\d\d)\+/g) || []).length], [(x.text.match(/RFF\+Z46:\d/g) || []).length], `${wo} ${x.pid}: RFF+Z46 je NAD`);
        if (weg !== 'ueblich') continue;
        if (anlass === 'msb') { hat(t['55616'], `${wo}: MSB je Zeitraum`, `SEQ+Z01+1'CCI+++ZB3'CAV+Z91:${l.MSBA}`, `SEQ+Z01+2'CCI+++ZB3'CAV+Z91:${l.MSB}`); hat(t['55628'], `${wo}: Werte`, "CCI+++ZC0'"); ohne(t['55628'], `${wo}: ohne Profil`, /SEQ\+Z21|QTY/); }
        if (anlass === 'anschrift') hat(t['55616'], `${wo}: Anschrift je Zeitraum`, "NAD+DP++++Musterweg::12+Musterstadt++12345+DE'RFF+Z46:1'NAD+DP++++Musterweg::12a+Musterstadt++12345+DE'RFF+Z46:2'");
        if (anlass === 'prognose') hat(t['55628'], `${wo}: Prognose je Zeitraum`, "SEQ+Z01+1'QTY+31:3500:KWH'", "SEQ+Z01+2'QTY+31:4200:KWH'", "SEQ+Z21+2'CCI+Z02++E01'CAV+H0'");
        if (anlass === 'kunde') hat(t['55109'], `${wo}: Name je Zeitraum`, "NAD+Z09+++Mustermann:Erika::::Z01'RFF+Z46:1'NAD+Z09+++Beispiel:Erika::::Z01'RFF+Z46:2'");
        if (anlass === 'zaehler') { hat(t['55643'], `${wo}: Zähler je Zeitraum`, "CAV+AHZ'CAV+Z30:::1EMH0012345678'", "CAV+MME:::Z04'CAV+Z30:::1ESY1160987654'", "SEQ+Z20+2'RFF+MG:1ESY1160987654'"); ohne(t['55653'], `${wo}: Daten nur für NB und MSB`, /CAV\+Z58|NAD\+Z0[378]/); }
        if (anlass === 'obis') {
          hat(t['55640'], `${wo}: OBIS je Zeitraum`, stand < '202610' ? "PIA+5+1-1?:1.9.0:SRW'CCI+++ZE4'CAV+ZD9'CCI+++ZA8'CAV+Z84'CAV+Z86'" : "PIA+5+1-1?:1.9.0:SRW+:V05:Z16+:V06:Z16+:V15:Z16'", stand < '202610' ? "PIA+5+1-1?:1.29.0:SRW'CCI+++ZA8'CAV+Z84'CAV+Z85'" : "PIA+5+1-1?:1.29.0:SRW+:V03:Z16+:V04:Z16+:V16:Z16'");
          hat(t['55684'], `${wo}: der ÜNB hat vorher keine Daten`, "RFF+Z53::1'", "RFF+Z49::2'"); ohne(t['55684'], `${wo}: ohne Jahreswerte`, /1\.9\.0/);
          if (stand < '202610') hat(t['55660'], `${wo}: Zwecke aller Marktrollen`, "CCI+++ZA7'CAV+Z47'CAV+Z84'CAV+Z85'CCI+++ZA9'CAV+ZB5'", "SEQ+Z59+2'CCI+11++ZF6'CCI+++ZA8'CCI+++ZA7'");
        }
      }
      if (anlass === 'prognose' || melder !== 'selbst') { const r = await verlaeufe(S, () => false, true); gleich(r.maengel, [], `${kurz}: ${r.verlaeufe} Verläufe`); }
    }
    for (const fall of ['msb', 'anschrift', 'kunde', 'kundeNb', 'zaehler', 'obis']) { await S.click(`[data-fall="${fall}"]`); const r = await verlaeufe(S, () => false, true); gleich(r.maengel, [], `${stand} ${fall}: ${r.verlaeufe} Verläufe`); }
    // Rückwirkende Änderung: ein einziger Zeitraum ab dem Änderungsdatum. Einwände und Felder
    await S.click('[data-fall="zaehler"]');
    const rueck = (await spiele(S, 'ueblich')).find(x => x.pid === '55643').text;
    gleich([(rueck.match(/RFF\+Z49/g) || []).length, /1EMH0012345678/.test(rueck), await S.evaluate(() => lauf.lage.aenderung < lauf.lage.ausloesung)], [1, false, true], `${stand}: rückwirkender Zählerwechsel`);
    const frei = p => p.$$eval('#lageFelder input:not(:disabled), #lageFelder select:not(:disabled)', e => e.map(x => x.id.slice(2)).filter(x => !/^(LFN|NB|MSB|UENB|malo|melo|nachname|vorname|strasse|hausnummer|plz|ort|stand|lageStand)$/.test(x)));
    await oeffne(S); gleich((await frei(S)).filter(x => /zaehler|weiterer|WMSB|Neu|MSBA/.test(x)), ['zaehler', 'zaehlerNeu', 'weiterer', 'WMSB'], `${stand}: Felder beim Zählerwechsel`);
    await setze(S, { melder: 'UENB' }); gleich(/Bestellen kann nur ein Berechtigter, hier NB, LF oder weiterer MSB/.test(await S.textContent('#lageFehler')), true, `${stand}: Besteller ohne Berechtigung`);
    await setze(S, { melder: 'selbst', zaehlerNeu: '1EMH0012345678' }); gleich(/anders als bisher/.test(await S.textContent('#lageFehler')), true, `${stand}: gleicher Zähler`);
    await S.click('[data-fall="anschrift"]'); gleich(await S.evaluate(() => ['LFN', 'NB', 'MSB', 'WMSB', 'UENB'].map(x => !!ruhe(x))), [false, false, true, true, true], `${stand}: ruhende Rollen`);

    // Validator: Muss-Segment fehlt nur in einer von zwei Wiederholungen
    const zwei = (await spiele(S, 'ueblich')).find(x => x.pid === '55616').text, ohneErstes = zwei.replace("RFF+Z46:1'", '').replace(/UNT\+(\d+)/, (_, z) => 'UNT+' + (z - 1)), m = await pruefe(ohneErstes);
    gleich([/^fehlerfrei/.test(m), /EG-A17/.test(m), /Nach diesem Segment fehlt RFF\+Z46/.test(m)], [false, true, true], `${stand}: RFF+Z46 fehlt nach dem ersten NAD+DP`);

    // ---- Bilanzkreistreue ----
    const B = seiten.bilanzkreistreue;
    for (const [fall, zeiten, codes] of [['bilanzkreis', 'Z49 Z49', 'A13 A13'], ['neuanlage', 'Z53 Z49', 'A13 A13'], ['werte', 'Z53 Z49', 'A13 A13'], ['profil', 'Z49 Z53', 'A13 A13'], ['stilllegung', 'Z49 Z53', 'A13 A13']]) {
      await B.click(`[data-fall="${fall}"]`);
      const ende = /profil|stilllegung/.test(fall), wo = `${stand} Bilanzkreistreue ${fall}`, l = await B.evaluate(() => lauf.lage), t = await geprueft(await spiele(B, 'ueblich'), wo);
      gleich([(t['55670'].text.match(/RFF\+(Z49|Z53)/g) || []).map(x => x.slice(4)).join(' '), (t['55671'].text.match(/E01\+\+(\w+)/g) || []).map(x => x.slice(5)).join(' ')], [zeiten, codes], `${wo}: Zeiträume und Antworten`);
      gleich([t['55670'].text.includes(`SEQ+Z98'CCI+++ZB3'CAV+Z91:${l.MSB}'`), t['55670'].text.includes("STS+7++ZAM+ZZB'")], [!ende, fall === 'stilllegung'], `${wo}: MSB informativ, Stilllegung`);
      if (!ende) {
        const x = await geprueft(await spiele(B, 'befund'), wo + ' Befund');
        gleich([/STS\+E01\+\+A05:E_0574::2'/.test(x['55671'].text), /STS\+Z43\+Z47\+A01:E_0616'/.test(x['21047'].text), x['21047'].text.includes(`RFF+ACW:${x['55671'].nummer}'`)], [true, true, true], `${wo}: Bilanzkreis nicht gültig`);
      }
      const r = await verlaeufe(B, () => false, true);
      gleich([r.maengel, r.codes.join(' ')], [[], ende ? '55671A13' : '21047A01 21047A02 55671A05 55671A13 55671A15'], `${wo}: Verläufe`);
    }

    // ---- Geschäftsdatenanfrage ----
    const G = seiten.geschaeftsdaten;
    for (const [fall, frage, antwort, nein] of [['stammLf', '17132 LFN NB', '55035 NB LFN', '19101 NB LFN'], ['stammMsb', '17132 MSB NB', '55060 NB MSB', ''], ['smgw', '17104 MSBG NB', '55194 NB MSBG', '19104 NB MSBG'], ['werte', '17102 LFN MSB', '13019 MSB LFN', '19102 MSB LFN']]) {
      await G.click(`[data-fall="${fall}"]`);
      const wo = `${stand} Anfrage ${fall}`, a = await spiele(G, 'ueblich'), b = await spiele(G, fall === 'smgw' ? 'keins' : 'abgelehnt');
      gleich([a.map(x => x.weg), b.map(x => x.weg)], [[frage, antwort], [frage, nein].filter(Boolean)], `${wo}: Reihenfolge`);
      // 19101 an den MSB Strom: das AHB lässt E_0443 nur für die Sparte Gas zu, die Kette erzeugt daher keine Nachricht
      if (!nein) gleich(await G.evaluate(() => [P.aktionsstand(lauf, lauf.ablauf.aktionen.find(x => x.teil === 'M' && x.nr === '2')), P.schluss(lauf).titel]), ['entfaellt', 'Die Anfrage ist abgelehnt'], `${wo}: Ablehnung ohne Nachricht`);
      await geprueft(a, wo); await geprueft(b, wo);
      gleich([fall === 'werte' || a[1].text.includes(`RFF+AAV:${a[0].nummer}'`), !nein || b[1].text.includes(`RFF+ON:${b[0].nummer}'`)], [true, true], `${wo}: Bezug auf die Anfrage`);
      const r = await verlaeufe(G, () => false, true); gleich(r.maengel, [], `${wo}: Verläufe`);
    }
    await G.click('[data-fall="smgw"]'); const gas = await spiele(G, 'ueblich');
    gleich([gas[0].text.includes('+9870000000806:502+'), gas[1].text.includes("NAD+MR+9870000000806::332'")], [true, true], `${stand}: MP-ID des MSB Gas mit Codevergabestelle DVGW`);
    for (const [art, pid, bgm, imd] of WERTE) {
      await G.click(`[data-fall="${/lastgang/.test(art) ? 'lastgang' : 'werte'}"]`); await setze(G, { werteart: art });
      const n = await spiele(G, 'ueblich'), wo = `${stand} Werte ${art}`; await geprueft(n, wo);
      gleich([n[1].pid, n[0].text.includes(bgm), n[1].text.includes(bgm), !imd || n[0].text.includes(imd)], [pid, true, true, true], `${wo}: Kategorie`);
      if (art === 'energie') gleich(n[1].text.includes("STS+10+Z36'STS+10+Z37'"), true, `${wo}: Zählerstände zu Beginn und Ende`);
      if (/lastgang/.test(art)) gleich([(n[1].text.match(/LIN\+/g) || []).length, (n[1].text.match(/QTY\+220/g) || []).length, (n[1].text.match(/DTM\+163/g) || []).length], [1, 96, 97], `${wo}: ein Tag in Viertelstunden`);
    }
    await setze(G, { bis: await G.evaluate(() => F.datum(F.plusTage(lauf.lage.von, 5))) }); gleich(/zeigt die Kette einen Tag/.test(await G.textContent('#lageFehler')), true, `${stand}: Lastgang nur für einen Tag`);
    for (const p of Object.values(seiten)) await p.close();
  }
  await browser.close();
  console.log(fehler ? `PROZESSKETTE-STAMMDATEN: ${fehler} VON ${gesamt} FEHLGESCHLAGEN` : `PROZESSKETTE-STAMMDATEN: ALLE ${gesamt} TESTS OK`);
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
