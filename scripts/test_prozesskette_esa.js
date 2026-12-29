// test_prozesskette_esa.js — „Werte nach Typ 2 und ESA Strom“ (WiM Teil 2, Kap. 3.2 und 4.1 bis 4.4) und die Abrechnung an den ESA
// (Kap. 4.5): jede Ausgangslage in beiden Formatständen, jeder Verlauf. Dazu Inhalte, Verweise, Bindungsfrist, Zeitspannen und Einwände.
// Aufruf: node scripts/test_prozesskette_esa.js
'use strict';
const pruefeKetten = require('./kette_pruefung.js');
const MALO = "LOC+172+51238696781'", MELO = "LOC+172+DE0001454576800000000000000003054'", BESTELLT = ['35003 ESA MSB', '15003 MSB ESA', '17007 ESA MSB', '19011 MSB ESA'], WERTE = [...BESTELLT, '13027 MSB ESA'];
const FAELLE = [
  ['werteTyp2', 'abo', {}, 'ueblich', WERTE, ['35003', ['BGM+Z57+', 'DTM+76:', MALO, "LIN+1+Z67'PIA+5+9991000003056:Z11'"], /FTX|LIN\+1\+Z68/], ['17007', ["IMD++Z01'", 'RFF+AAG:', 'DTM+203:'], /LIN|LOC/], ['19011', ["AJT+A11+E_0256'", "IMD++Z01'", 'RFF+ON:'], /FTX\+Z27/],
    ['15003', ["DTM+273:2:803'", 'RFF+AAV:', "CUX+2:EUR:4'", "PIA+Z02+9991000003056-01:Z09'PIA+Z02+9991000003056-02:Z09'PIA+5+1-1?:1.29.0:SRW'PRI+CAL:25.00::Z01:1:H87'PRI+CAL:0.05::Z03:1:DAY'"]], ['13027', ['++TL++', 'BGM+Z83+', 'RFF+AGI:', MALO, "PIA+5+1-1?:1.29.0:SRW'QTY+220:"]]],
  ['werteTyp2', 'einmalig', {}, 'ueblich', WERTE, ['35003', [MELO, '9991000000771:Z11']], ['15003', ["PIA+Z02+9991000000771-03:Z09'", "PRI+CAL:4.50::Z02:1:H87'"], /-0[12]:Z09|:DAY/], ['17007', ["IMD++Z03'"]], ['19011', ["IMD++Z03'"]], ['13027', [MELO]]],
  ['werteTyp2', 'smgw', {}, 'ueblich', BESTELLT, ['35003', ["LIN+1+Z68'PIA+5+9991000003121:Z11'FTX+Z17+++https?://", "'FTX+Z24+++", "'FTX+Z23+++"], /Z67/], ['15003', ["LIN+1+Z68'", "PRI+CAL:25.00::Z01:1:H87'PRI+CAL:0.05::Z03:1:DAY'UNS"], /SRW/], ['19011', ["LIN+1'FTX+Z27+++192.0.2.20'"]]],
  ['werteTyp2', 'storno', {}, 'ueblich', [...BESTELLT, '39002 ESA MSB', '19013 MSB ESA'], ['39002', ['BGM+Z57+', "+1'DTM", 'RFF+ON:']], ['19013', ['RFF+ACW:', "AJT+A04+E_0257'"], /RFF\+ON/]],
  ['werteTyp2', 'esa', {}, 'ueblich', [...WERTE, '17008 ESA MSB', '19011 MSB ESA'], ['17008', ["IMD++Z02'", 'RFF+ACW:', 'DTM+203:']], ['19011_E', ["IMD++Z02'", "AJT+A05+E_0254'", 'RFF+ON:']]],
  ['werteTyp2', 'msb', {}, 'ueblich', [...WERTE, '21042 MSB ESA'], ['21042', ["STS+Z21+105'", 'RFF+AGI:', 'DTM+93:']]],
  ['werteTyp2', 'nb', {}, 'ueblich', ['13027 MSB NB'], ['13027_N', ["RFF+AGI:BESTELLUNG0001'", MALO]]],
  ['werteTyp2', 'lf', { produkt: 'meloPflicht' }, 'ueblich', ['13027 MSB LFN'], ['13027_L', ["RFF+AGI:BESTELLUNG0001'", MELO]]],
  ['werteTyp2', 'abo', {}, 'technik', ['35003 ESA MSB', '21033 MSB ESA'], ['21033', ["STS+Z20+Z32+A06:E_0252'", 'RFF+AAV:', MALO]]],
  ['werteTyp2', 'abo', {}, 'nichtBestellt', BESTELLT.slice(0, 2)],
  ['werteTyp2', 'abo', {}, 'widerrufen', [...BESTELLT.slice(0, 3), '19012 MSB ESA'], ['19012', ["AJT+A08+E_0256'"]]],
  ['msbAbrechnung', 'esa', {}, 'ueblich', ['31009 MSB ESA', '33001 ESA MSB'], ['31009_E', ["IMD++KON'", "RFF+ACE:BESTELLUNG0001'", MALO, "LIN+1++9991000003056-02:Z09'QTY+47:1:H87'QTY+136:31:DAY'", "PRI+CAL:0.05::::DAY'"]]],
  ['msbAbrechnung', 'esaEinmalig', {}, 'ueblich', ['31009 MSB ESA', '33001 ESA MSB'], ['31009_E', ["LIN+1++9991000003056-03:Z09'QTY+47:1:H87'DTM+203:", "PRI+CAL:4.50'"], /QTY\+136/]],
  ['msbAbrechnung', 'esa', {}, 'widerspruch', ['31009 MSB ESA', '33003 ESA MSB', '29001 MSB ESA', '33001 ESA MSB'], ['33003_E', ["AJT+A04+E_0264'"]], ['29001_E', ["AJT+A99+E_0265'FTX+ACB+++"]]],
  ['msbAbrechnung', 'esaPreis', {}, 'abgelehnt', ['31009 MSB ESA', '33004 ESA MSB', '31004 MSB ESA', '31009 MSB ESA', '33001 ESA MSB'], ['33004_E', ["DLI+1+1'AJT+A11+E_0264'"]], ['31004_E', ["IMD++KON'", 'RFF+OI:']]],
  ['msbAbrechnung', 'esaPreis', {}, 'nachZahlung', ['31009 MSB ESA', '33001 ESA MSB', '31004 MSB ESA', '33001 ESA MSB', '31009 MSB ESA', '33001 ESA MSB']]
];

pruefeKetten({
  name: 'PROZESSKETTE-ESA', faelle: FAELLE, auswahl: /^(anlass|art|danach|produkt|leistung|fehler|angebot)$/,
  lagen: { werteTyp2: ['abo', 'einmalig', 'smgw', 'storno', 'esa', 'msb', 'nb', 'lf'], msbAbrechnung: ['esa', 'esaEinmalig', 'esaPreis'] },
  je: async ({ stand, seiten, setze, spiele, gleich }) => {
    const E = seiten.werteTyp2, text = (n, k) => n.find(x => x.schluessel === k).text, bgm = (n, k) => /BGM\+[^+]+\+([^+']+)/.exec(text(n, k))[1], ref = (n, k, q) => new RegExp(`RFF\\+${q}:([^']+)'`).exec(text(n, k))[1];
    // Verweise: Angebot auf die Anfrage, Bestellung auf das Angebot, alles Weitere auf die Bestellung oder deren Folge
    await E.click('[data-fall="esa"]'); let n = await spiele(E, 'ueblich');
    gleich([ref(n, '15003', 'AAV'), ref(n, '17007', 'AAG'), ref(n, '19011', 'ON'), ref(n, '13027', 'AGI'), ref(n, '17008', 'ACW'), ref(n, '19011_E', 'ON')], ['35003', '15003', '17007', '17007', '17007', '17008'].map(k => bgm(n, k)), `${stand}: Verweise bis zur Beendigung`);
    gleich((text(n, '13027').match(/QTY\+/g) || []).length, 96, `${stand}: ein Tag mit 96 Viertelstunden`);
    await E.click('[data-fall="storno"]'); n = await spiele(E, 'ueblich');
    gleich([ref(n, '39002', 'ON'), ref(n, '19013', 'ACW')], [bgm(n, '17007'), bgm(n, '39002')], `${stand}: Verweise der Stornierung`);
    // Bindungsfrist: am letzten Tag gilt das Angebot noch, danach lehnt der MSB ab (A01)
    for (const [mehr, code] of [[0, 'A11'], [1, 'A01']]) {
      await E.click('[data-fall="abo"]');
      const l = await E.evaluate(m => { const F = EdiFristen, b = F.plusTage(F.werktag(lauf.lage.anfrage, 3), 14 + m); return { bestellung: F.datum(b), beginn: F.datum(F.plusTage(b, 14)) }; }, mehr);
      gleich(await setze(E, l), '', `${stand}: Bestellung ${14 + mehr} Tage nach dem Angebot`); gleich((await spiele(E, 'ueblich')).find(x => x.pid === (mehr ? '19012' : '19011')).code, code, `${stand}: Bindungsfrist ${mehr ? 'abgelaufen' : 'gehalten'}`);
    }
    // Einwände
    await E.click('[data-fall="einmalig"]'); gleich(/Nur ein Abo/.test(await setze(E, { danach: 'esa' })), true, `${stand}: einmalige Übermittlung endet nicht durch Beendigung`);
    await E.click('[data-fall="nb"]'); gleich(/nicht per EDIFACT/.test(await setze(E, { produkt: 'meloSmgw' })), true, `${stand}: keine 13027 aus dem SMGW`);
    await seiten.msbAbrechnung.click('[data-fall="esa"]'); gleich(await setze(seiten.msbAbrechnung, { leistung: '01', preis: '25.00' }), '', `${stand}: Einrichtung ohne Einwand`);
    gleich(/9991000003056-01:Z09'QTY\+47:1:H87'DTM\+203:/.test(text(await spiele(seiten.msbAbrechnung, 'ueblich'), '31009_E')), true, `${stand}: Einrichtung je Auftrag`);
  },
  // Maske 15003: Zeitspanne mit Einheit, ohne führende Null (MIG QUOTES: DTM+273:1:802)
  danach: async (browser, wurzel, gleich) => {
    const p = await browser.newPage(); await p.goto(`${wurzel}Bestellvorgang/QUOTES/index.html?stand=202610`);
    await p.selectOption('#pruefi', '15003');
    const feld = p.locator('input[placeholder="z. B. 2 Wochen"]'); gleich(await feld.count(), 2, 'Maske 15003: zwei Zeitspannen');
    for (const [beginn, wert] of [['Datum oder Uhrzeit oder Zeitspanne, Wert X [UB1]', '01.02.2027 00:00'], ['DE1154', '4711'], ['DE3225', '51238696781']]) await p.locator('.field', { has: p.locator('label', { hasText: beginn }) }).locator('input').first().fill(wert);
    for (const [ein, aus] of [['1 Monat', '1:802'], ['2 Wochen', '2:803'], ['10 Tage', '10:804'], ['3', '3:802'], ['02', '2:802']]) {
      await feld.nth(1).fill(ein); await p.evaluate(() => erzeuge());
      gleich(await p.evaluate(() => (/DTM\+273:([^']+)'/.exec(document.getElementById('ediOut').value) || [])[1]), aus, `Bindungsfrist „${ein}“`);
    }
  }
});
