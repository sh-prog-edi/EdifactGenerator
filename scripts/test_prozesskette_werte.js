// test_prozesskette_werte.js — „Werte übermitteln“, „Werte anfordern“ und „Werte reklamieren Strom“ (WiM Teil 2, Kap. 2.4 bis 2.9):
// jede Ausgangslage in beiden Formatständen, jeder Verlauf. Dazu Inhalte, Summen, Verweise, Fristen und Einwände.
// Aufruf: node scripts/test_prozesskette_werte.js
'use strict';
const pruefeKetten = require('./kette_pruefung.js');
const MALO = "LOC+172+51238696781'", MELO = "LOC+172+DE0001454576800000000000000003054'", MELO2 = "LOC+172+DE0001454576800000000000000003055'";
const an = (r, ...pids) => pids.map(p => `${p} MSBM ${r}`), je = (...pids) => [...an('NB', ...pids), ...an('LFN', ...pids)];
const FAELLE = [
  ['werte', 'turnus', {}, 'ueblich', je('13019', '13017'), ['13019_N', [MALO, "QTY+220:276'", "STS+10+Z36'STS+10+Z37'"], /RFF\+AGI|STS\+Z3/], ['13017_N', [MELO, "RFF+MG:1ESY1160987654'", "QTY+220:12310'DTM+9:"]]],
  ['werte', 'turnus', {}, 'ersatz', je('13019', '13017'), ['13017_N', ["QTY+67:12310'DTM+7:", "STS+Z32++Z92'STS+Z40++Z74'"], /DTM\+9/]],
  ['werte', 'lf', {}, 'dreher', ['13017 LFN MSBM', '13006 LFN MSBM', '13017 LFN MSBM', ...je('13019', '13017')], ['13017_ZL', ["QTY+220:12301'", "STS+Z33++Z83'"]], ['13006_ZL', ['++VL++', "+1'", 'RFF+ACW:', MELO]], ['13017_ZL2', ["QTY+220:12310'"]]],
  ['werte', 'nb', {}, 'ersatzZwei', ['13017 NB MSB', '13017 MSB MSBM', ...je('13019', '13017', '13017')], ['13017_ZN', [MELO2], /Z83/], ['13019_L', ["QTY+67:200'"]], ['13017_L', [MELO, "QTY+220:12310'"]], ['13017_L2', [MELO2, "QTY+67:4176'"]]],
  ['werte', 'tag', {}, 'vorlaeufig', ['13025 MSBM UENB', ...je('13025'), '13025 MSBM UENB', ...je('13025')], ['13025_N', ['BGM+Z48+', 'QTY+Z18:0.12', 'PIA+5+1-1?:1.29.0:SRW']], ['13025_N_2', ['QTY+220:0.21'], /Z18/]],
  ['werte', 'tag', { uenb: false, technik: 'rlm' }, 'ueblich', je('13025')],
  ['werte', 'tagGetrennt', {}, 'ueblich', ['13018 MSB MSBM', '13025 MSBM UENB', ...je('13025', '13018', '13018')]],
  ['werte', 'monat', {}, 'ueblich', je('13016', '13017'), ['13016_N', ['BGM+Z28+', "QTY+220:276'", "PIA+5+1-1?:1.6.0:SRW'QTY+220:3.2'DTM+306:", ":610'"]]],
  ['werte', 'beginn', {}, 'ueblich', je('13017')],
  ['werte', 'ende', {}, 'ueblich', je('13016', '13017')],
  ['werteAnforderung', 'nb', {}, 'ueblich', ['17004 NB MSBM', ...je('13019')], ['17004_N', [MALO, "IMD++Z46'"]], ['13019_N', ['RFF+AGI:', "STS+10+Z36'STS+10+Z39'LIN+2'", "STS+10+Z38'STS+10+Z37'"]], ['13019_L', ["STS+10+Z39'"], /RFF\+AGI/]],
  ['werteAnforderung', 'nbZwei', {}, 'ueblich', ['17004 NB MSBM', '17004 MSBM MSB', '13017 MSB MSBM', ...je('13019', '13017')], ['17004_MN', [MELO2, "IMD++Z47'"]], ['13017_M', ['RFF+AGI:', MELO2]]],
  ['werteAnforderung', 'nb', {}, 'abgelehntN', ['17004 NB MSBM', '19007 MSBM NB'], ['19007_N', ["AJT+Z19+S_0073'", 'RFF+ON:']]],
  ['werteAnforderung', 'lf', {}, 'ersatz', ['17004 LFN MSBM', ...je('13019', '13017')], ['17004_L', [MELO, "IMD++Z49'"]], ['13017_L', ['RFF+AGI:', 'QTY+67:']]],
  ['werteAnforderung', 'lfZwei', {}, 'abgelehntMelo', ['17004 LFN MSBM', '17004 MSBM MSB', '19007 MSB MSBM', '19007 MSBM LFN'], ['19007_ML', ["AJT+Z19+S_0074'"]], ['19007_L2', ["AJT+Z19+S_0075'"]]],
  ['werteAnforderung', 'msbm', {}, 'ueblich', ['17004 MSBM MSB', '13017 MSB MSBM', ...je('13019', '13017', '13017')], ['13019_N', [], /RFF\+AGI/]],
  ['werteReklamation', 'lf', {}, 'ueblich', ['17113 LFN MSBM', '13006 MSBM NB', '13006 MSBM LFN', '13006 MSBM NB', '13006 MSBM LFN', ...je('13019', '13017')], ['17113_L', ['BGM+Z34+', "IMD++Z12'", "RFF+ACW:WERTE0001LS'", MELO, 'DTM+7:', 'FTX+Z04+++Zählerstand 13310 kWh'], /DTM\+163/],
    ['13006_LS', ['++VL++', "RFF+ACW:WERTE0001LS'"]], ['13006_NE', ['++EM++', "RFF+ACW:WERTE0001NE'", MALO]], ['13017_L', ['RFF+AGI:', "STS+Z34++ZA4'"]], ['13017_N', ["STS+Z34++ZA4'"], /RFF\+AGI/]],
  // Messlokation 2 wird abgezogen: zu hohe Menge der Marktlokation, zu niedriger Zählerstand
  ['werteReklamation', 'nb', {}, 'ersatzZwei', ['17113 NB MSBM', '17113 MSBM MSB', '13006 MSB MSBM', '13017 MSB MSBM', '13006 MSBM NB', '13006 MSBM LFN', '13006 MSBM NB', '13006 MSBM LFN', ...je('13019', '13017')], ['17113_N', ["IMD++Z35'", 'FTX+Z04+++Menge 256 kWh, erwartet etwa 200 kWh.']], ['17113_MN', ["IMD++Z12'", MELO2, 'FTX+Z05+++Zählerstand 4120 kWh']], ['13017_N2', [MELO2, "STS+Z32++Z92'STS+Z34++Z81'STS+Z40++Z81'"]]],
  ['werteReklamation', 'uenb', {}, 'ueblich', ['17113 UENB MSBM', '13025 MSBM UENB'], ['17113_U', ["IMD++Z11'", 'FTX+Z06+'], /RFF\+ACW/], ['13025_U', ['RFF+AGI:'], /STS\+Z34/]],
  ['werteReklamation', 'uenb', {}, 'abgelehntU', ['17113 UENB MSBM', '19114 MSBM UENB'], ['19114_U', ["AJT+Z54+S_0079'"]]],
  ['werteReklamation', 'gang', {}, 'ueblich', ['17113 NB MSBM', '17113 MSBM MSB', '13018 MSB MSBM', '13025 MSBM UENB', ...je('13025', '13018')], ['17113_MN', ["IMD++Z11'", 'FTX+Z04+']], ['13025_N', ["STS+Z34++ZA1'"]]],
  ['werteReklamation', 'gang', {}, 'klaerungN', ['17113 NB MSBM', '17113 MSBM MSB', '19114 MSB MSBM', '19114 MSBM NB'], ['19114_MN', ["AJT+Z55+S_0077'"]], ['19114_N2', ["AJT+Z55+S_0076'"]]],
  ['werteReklamation', 'msbm', {}, 'klaerungM', ['17113 MSBM MSB', '19114 MSB MSBM']],
  ['werteReklamation', 'msb', {}, 'ueblich', ['13006 MSB MSBM', '13017 MSB MSBM', '13006 MSBM NB', '13006 MSBM LFN', '13006 MSBM NB', '13006 MSBM LFN', ...je('13019', '13017')]]
];

pruefeKetten({
  name: 'PROZESSKETTE-WERTE', faelle: FAELLE, auswahl: /^(anlass|technik|ablesung|grund|wertart|fehler)$/,
  lagen: { werte: ['turnus', 'lf', 'nb', 'tag', 'tagGetrennt', 'monat', 'beginn', 'ende'], werteAnforderung: ['nb', 'nbZwei', 'lf', 'lfZwei', 'msbm'], werteReklamation: ['lf', 'nb', 'uenb', 'gang', 'msbm', 'msb'] },
  je: async ({ stand, seiten, setze, spiele, gleich }) => {
    const { werte: E, werteAnforderung: A, werteReklamation: R } = seiten, text = (n, k) => n.find(x => x.schluessel === k).text, mengen = t => [...t.matchAll(/QTY\+(?:220|67|Z18):([\d.]+)/g)].map(m => Math.round(m[1] * 100));
    // Ein Tag hat 96 Viertelstunden, vorläufig sind acht. Je Viertelstunde ist die Marktlokation Messlokation 1 abzüglich Messlokation 2.
    await E.click('[data-fall="tagGetrennt"]');
    const g = await spiele(E, 'vorlaeufigZwei'), [malo, m1, m2] = ['13025_N', '13018_N', '13018_N2'].map(k => mengen(text(g, k)));
    gleich([malo.length, (text(g, '13025_N').match(/QTY\+Z18/g) || []).length, malo.every((x, i) => x === m1[i] - m2[i])], [96, 8, true], `${stand}: Lastgang der Marktlokation aus zwei Messlokationen`);
    gleich(mengen(text(g, '13025_N_2')).every((x, i) => x === mengen(text(g, '13018_N_2'))[i] - mengen(text(g, '13018_N2_2'))[i]), true, `${stand}: auch nach den endgültigen Werten`);
    // Abgrenzung: Beide Teilmengen ergeben die ganze, sie schließen lückenlos an
    for (const [fall, summe] of [['nb', 276], ['nbZwei', 200]]) {
      await A.click(`[data-fall="${fall}"]`);
      const t = text(await spiele(A, 'ueblich'), '13019_N'), [a, b] = mengen(t), ende = /DTM\+164:(\d+)/.exec(t)[1], beginn = [...t.matchAll(/DTM\+163:(\d+)/g)][1][1];
      gleich([(a + b) / 100, ende === beginn], [summe, true], `${stand} ${fall}: Teilmengen der Abgrenzung`);
    }
    // Werte an den Besteller nennen die Nummer seiner ORDERS
    await A.click('[data-fall="lfZwei"]');
    const n = await spiele(A, 'ueblich'), bgm = k => /BGM\+[^+]+\+([^+']+)/.exec(text(n, k))[1], agi = k => /RFF\+AGI:([^']+)'/.exec(text(n, k))[1];
    gleich([agi('13017_M'), agi('13017_L2'), agi('13019_L')], [bgm('17004_ML'), bgm('17004_L'), bgm('17004_L')], `${stand}: Verweis auf die Anforderung`);
    // Fristen nach Kap. 2.5.5: 28. Tag und der zweite Werktag davor, Uhrzeiten am selben Tag, 4., 5., 7. und 8. Tag
    const fristen = await E.evaluate(() => { const l = { stichtag: '2027-03-01', von: '2027-02-01' }, F = EdiFristen, W = ablaufMesswerte, f = (fall, teil, ende) => { const x = W.frist(l, F, fall, teil, ende); return x.bis + (x.um ? ' ' + x.um : ''); };
      return [f('slp', 'E'), f('slp', 'A'), f('ims', 'E'), f('ims', 'A'), f('monat', 'E'), f('monat', 'A'), f('tag', 'E'), f('tag', 'A'), f('tag', 'E', true), f('tag', 'A', true)]; });
    gleich(fristen, ['2027-03-24', '2027-03-29', '2027-03-05', '2027-03-06', '2027-03-01 10:00', '2027-03-01 12:00', '2027-03-01 09:30', '2027-03-01 11:00', '2027-03-07', '2027-03-08'], `${stand}: Fristen der Tabelle`);
    // Einwände
    await E.click('[data-fall="turnus"]'); gleich(/Turnusablesung gibt es bei/.test(await setze(E, { technik: 'ims' })), true, `${stand}: keine Turnusablesung mit iMS`);
    await A.click('[data-fall="lf"]'); gleich(/bestellt nur der NB/.test(await setze(A, { grund: 'abgrenzung' })), true, `${stand}: der LF bestellt keine Abgrenzung`);
    await R.click('[data-fall="uenb"]'); gleich(/nur Lastgänge/.test(await setze(R, { wertart: 'stand' })), true, `${stand}: der ÜNB reklamiert nur Lastgänge`);
    await R.click('[data-fall="nb"]'); gleich(/erst, wenn die Frist vorbei ist/.test(await setze(R, { fehler: 'fehlt' })), true, `${stand}: Fehlende Werte erst nach der Frist reklamieren`);
  }
});
