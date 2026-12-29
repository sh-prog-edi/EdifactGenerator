// test_prozesskette_abrechnung.js — „Rechnungsabwicklung Messstellenbetrieb“ und „Abrechnung Messstellenbetrieb“ (Strom, WiM Teil 1,
// Kap. 3.6, 3.7, 5 und 6): jede Ausgangslage in beiden Formatständen, jeder Verlauf. Dazu Inhalte, Reihenfolgen, Fristen und Einwände.
// Aufruf: node scripts/test_prozesskette_abrechnung.js
'use strict';
const pruefeKetten = require('./kette_pruefung.js');
const ANGEBOT = ['15002 MSB LFN', '17005 LFN MSB'], ANFRAGE = ['35002 LFN MSB', ...ANGEBOT], MALO = "LOC+172+51238696781'";
const FAELLE = [
  ['rechnungsabwicklung', 'angebot', {}, 'ueblich', ANGEBOT, ['15002', ['BGM+Z29+', "IMD++Z33'", MALO, "LIN+1++4-02-0-024:Z09'PRI+CAL::::1:H87'", 'DTM+203:'], /CUX|DTM\+469|RFF\+AAV/], ['17005', ["IMD++Z01'", 'RFF+AAG:', MALO]]],
  ['rechnungsabwicklung', 'angebot', { verbrauch: '60000' }, 'lfNein', ['15002 MSB LFN', '21032 LFN MSB'], ['15002', ['4-02-0-002:Z09']], ['21032', ["STS+Z20+Z32+A06:E_0205'", 'RFF+AAG:']]],
  ['rechnungsabwicklung', 'individuell', {}, 'ueblich', ANGEBOT, ['15002', ["IMD++Z34'", "CUX+2:EUR:4'", "LIN+1++4-02-0-021:Z09'PRI+CAL:0.0685:::1:H87'PRI+CAL:0.0685:::1:DAY'"]]],
  ['rechnungsabwicklung', 'geaendert', {}, 'lfNein', ['15002 MSB LFN', '21032 LFN MSB', '17006 MSB LFN', '19009 LFN MSB'], ['17006', ["IMD++Z02'", MALO, "LIN+1'IMD++Z61'"]], ['19009', ["AJT+A02+E_0206'", "IMD++Z02'", 'RFF+ON:']]],
  ['rechnungsabwicklung', 'anfrage', {}, 'ueblich', ANFRAGE, ['35002', ['BGM+Z29+', 'DTM+203:', MALO, "LIN+1'"], /DTM\+469/], ['15002_F', ['RFF+AAV:']]],
  ['rechnungsabwicklung', 'anfrage', { naechst: true }, 'ueblich', ANFRAGE, ['35002', ['DTM+469:'], /DTM\+203/], ['15002_F', ['DTM+469:'], /DTM\+203/]],
  ['rechnungsabwicklung', 'anfrage', {}, 'abgerechnet', ['35002 LFN MSB', '21033 MSB LFN'], ['21033', ["STS+Z20+Z32+A07:E_0207'", 'RFF+AAV:', 'DTM+469:']]],
  ['rechnungsabwicklung', 'anfrage', {}, 'keinVertrag', ['35002 LFN MSB', '21033 MSB LFN'], ['21033', ["+A01:E_0207'"], /DTM\+469/]],
  ['rechnungsabwicklung', 'anfrage', {}, 'lfNein', ['35002 LFN MSB', '15002 MSB LFN', '21032 LFN MSB'], ['21032_F', ["+A03:E_0208'"]]],
  ['rechnungsabwicklung', 'msbEnde', {}, 'ueblich', [...ANGEBOT, '17006 MSB LFN', '19009 LFN MSB']],
  ['rechnungsabwicklung', 'lfEnde', {}, 'ueblich', [...ANFRAGE, '17006 LFN MSB', '19009 MSB LFN'], ['17006_L', ["IMD++Z02'"], /LIN|Z6[123]/], ['19009_L', ["AJT+A02+E_0209'"]]],
  ['msbAbrechnung', 'lf', {}, 'ueblich', ['27002 MSB LFN', '31009 MSB LFN', '33001 LFN MSB'], ['27002_L', ['BGM+Z32+', 'DTM+157:', "LIN+1++4-02-0-024:Z09'PRI+CAL:0.0691'LIN+2++4-02-0-011:Z09'"], /ANN/], ['31009_L', ["IMD++MSB'", "RFF+ACE:ANGEBOT0001'", MALO, "LIN+1++4-02-0-024:Z09'QTY+47:1:H87'QTY+136:31:DAY'", "MOA+203:2.14'PRI+CAL:0.0691::::DAY'", "MOA+77:2.55'"], /DTM\+203/]],
  ['msbAbrechnung', 'lf', {}, 'widerspruch', ['27002 MSB LFN', '31009 MSB LFN', '33003 LFN MSB'], ['33003_L', ["MOA+12:0'", "AJT+A13+E_0210'"], /FTX/]],
  ['msbAbrechnung', 'lfPreis', {}, 'abgelehnt', ['27002 MSB LFN', '31009 MSB LFN', '33004 LFN MSB', '31004 MSB LFN', '31009 MSB LFN', '33001 LFN MSB'], ['31009_L', ["PRI+CAL:0.0791::::DAY'"]], ['33004_L', ["DLI+1+1'AJT+A28+E_0210'"]], ['31004_L', ['BGM+457+', 'RFF+OI:', "MOA+77:-2.92'"], /LIN/], ['31009_L2', ["PRI+CAL:0.0691::::DAY'"]]],
  ['msbAbrechnung', 'lfPreis', {}, 'nachZahlung', ['27002 MSB LFN', '31009 MSB LFN', '33001 LFN MSB', '31004 MSB LFN', '33001 LFN MSB', '31009 MSB LFN', '33001 LFN MSB'], ['33001_L3', ["DOC+457+", "MOA+9:-2.92'MOA+12:-2.92'"]]],
  ['msbAbrechnung', 'individuell', {}, 'ueblich', ['31009 MSB LFN', '33001 LFN MSB'], ['31009_L', ["LIN+1++4-02-0-021:Z09'"]]],
  ['msbAbrechnung', 'nb', {}, 'widerspruch', ['27002 MSB NB', '31009 MSB NB', '33003 NB MSB', '29001 MSB NB', '33001 NB MSB'], ['27002_N', ["LIN+1++4-03-0-015:Z09'"]], ['31009_N', ["IMD++MSB'", "LIN+1++4-03-0-015:Z09'"], /RFF\+ACE/], ['33003_N', ["AJT+AF0+E_0566'"]], ['29001_N', ["AJT+A99+E_0567'FTX+ACB+++"]]],
  ['msbAbrechnung', 'nbPreis', {}, 'abgelehnt', ['27002 MSB NB', '31009 MSB NB', '33004 NB MSB', '31004 MSB NB', '31009 MSB NB', '33001 NB MSB'], ['33004_N', ["AJT+A28+E_0566'"]]],
  ['msbAbrechnung', 'kauf', {}, 'ueblich', ['31003 MSBA MSBN', '33001 MSBN MSBA'], ['31003_G', ["IMD++WIM'", 'DTM+203:', "RFF+ACE:BESTELLUNG0001'", 'LOC+172+DE0001454576800000000000000003054', "LIN+1++9990001000649:Z01'QTY+47:1:H87'DTM+203:", "PRI+CAL:48.50'"], /DTM\+155|QTY\+136/]],
  ['msbAbrechnung', 'nutzung', {}, 'widerspruch', ['31003 MSBA MSBN', '33003 MSBN MSBA'], ['31003_G', ['DTM+155:', 'DTM+156:', "PRI+CAL:0.03::::DAY'"], /DTM\+203/], ['33003_G', ["AJT+A05+E_0259'FTX+ABO+++Erwartet?: Abrechnungszeitraum ab"]]]
];

pruefeKetten({
  name: 'PROZESSKETTE-ABRECHNUNG', faelle: FAELLE, auswahl: /^(anlass|basis|danach|art|angebot|fehler)$/,
  lagen: { rechnungsabwicklung: ['angebot', 'individuell', 'geaendert', 'anfrage', 'msbEnde', 'lfEnde'], msbAbrechnung: ['lf', 'lfPreis', 'individuell', 'nb', 'nbPreis', 'kauf', 'nutzung'] },
  je: async ({ stand, seiten, setze, spiele, gleich }) => {
    const R = seiten.rechnungsabwicklung;
    // Lehnt der LF ein geändertes Angebot ab, endet die Abwicklung zu dessen Termin
    await R.click('[data-fall="geaendert"]'); const n = await spiele(R, 'lfNein'), termin = x => /DTM\+203:(\d{8})/.exec(x.text)[1];
    gleich(termin(n[2]), termin(n[0]), `${stand}: Beendigung zum Termin des Angebots`);
    // Rückwirkend höchstens sechs Wochen und fünf Werktage
    const versand = t => R.evaluate(([t]) => EdiFristen.datum(EdiFristen.plusTage(EdiFristen.werktag(lauf.lage.ende, 5), 42 + t)), [t]);
    for (const [t, code] of [[-7, 'A02'], [4, 'A04']]) { await R.click('[data-fall="lfEnde"]'); await setze(R, { beendigung: await versand(t) }); gleich((await spiele(R, 'ueblich')).pop().code, code, `${stand}: Beendigung ${42 + t} Tage und fünf Werktage danach`); }
    await R.click('[data-fall="msbEnde"]'); gleich(/Der MSB beendet vor dem Ende/.test(await setze(R, { beendigung: await R.evaluate(() => EdiFristen.datum(EdiFristen.werktag(lauf.lage.ende, 2))) })), true, `${stand}: MSB beendet nicht rückwirkend`);
    // Geänderte Preise: drei Monate vorher an den LF, 20 Werktage vorher an den NB
    const M = seiten.msbAbrechnung, blatt = async (fall, js) => { await M.click(`[data-fall="${fall}"]`); return setze(M, { blatt: await M.evaluate(js) }); };
    gleich([await blatt('lf', () => EdiFristen.datum(ablaufMessstelle.monate(EdiFristen, lauf.lage.beginn, -3))), /Vorlauffrist/.test(await blatt('lf', () => EdiFristen.datum(EdiFristen.plusTage(ablaufMessstelle.monate(EdiFristen, lauf.lage.beginn, -3), 1))))], ['', true], `${stand}: Preisblatt an den LF`);
    gleich([await blatt('nb', () => EdiFristen.datum(EdiFristen.werktag(lauf.lage.beginn, -20))), /Vorlauffrist/.test(await blatt('nb', () => EdiFristen.datum(EdiFristen.werktag(lauf.lage.beginn, -19))))], ['', true], `${stand}: Preisblatt an den NB`);
    // Netto, Steuer und Brutto passen in jeder Rechnung zusammen, der Storno hebt sie auf
    await M.click('[data-fall="kauf"]'); await setze(M, { fehler: 'preis' }); const r = await spiele(M, 'abgelehnt'), summe = x => ['125', '161', '77'].map(q => Number(new RegExp(`MOA\\+${q}:(-?[\\d.]+)`).exec(x.text)[1]));
    const [erste, storno, neu] = ['31003_G', '31004_G', '31003_G2'].map(k => summe(r.find(x => x.schluessel === k)));
    gleich([erste, storno, neu], [[58.5, 11.12, 69.62], [-58.5, -11.12, -69.62], [48.5, 9.22, 57.72]], `${stand}: Beträge der Rechnungen`);
  }
});
