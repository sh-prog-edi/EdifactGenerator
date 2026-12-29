// test_prozesskette_stoerung.js — „Störungsbehebung Strom“ und „Berechnungsformel Strom“ (WiM Teil 2, Kap. 1 und 2.3): jede
// Ausgangslage in beiden Formatständen, jeder Verlauf. Dazu Inhalte, Verweise zwischen den Meldungen, Fristen und Einwände.
// Aufruf: node scripts/test_prozesskette_stoerung.js
'use strict';
const pruefeKetten = require('./kette_pruefung.js');
const MELO = 'LOC+172+DE0001454576800000000000000003054', MALO = "LOC+172+51238696781'", MELO2 = 'DE0001454576800000000000000003055';
const info = (pid, ...an) => an.map(r => `${pid} MSBM ${r}`), WEITER = ['NB', 'LFN', 'UENB'], OHNE_UENB = ['NB', 'LFN'];
const kette = (von, an) => [`23001 ${von} MSB`, `23004 MSB ${von}`, '23005 MSB MSBM', ...info('23011', ...an), `23008 MSB ${von}`, '23009 MSB MSBM', ...info('23012', ...an)];
const ohneMelder = an => ['23005 MSB MSBM', ...info('23011', ...an), '23009 MSB MSBM', ...info('23012', ...an)];
const FORMEL = ['25001 NB MSB', '25001 NB LFN'], ANTWORT = '25010 MSB NB';
const FAELLE = [
  ['stoerung', 'lf', {}, 'ueblich', kette('LFN', OHNE_UENB), ['23001', ['BGM+4+', 'DOC+21+', "STS+Z06+Z12'", MELO], /RFF\+(AAV|TN)/], ['23004', ['DOC+22+', 'DTM+292:', "STS+Z06+Z10'", "STS+E01++E15'"]],
    ['23005', ['DOC+23+'], /STS\+E01|RFF\+TN/], ['23011_N', [MALO, 'RFF+Z21:DE000145']], ['23008', ['DOC+293+', "STS+Z06+Z10+Z81'", 'LIN+2', "STS+Z06+Z09+Z78'"]], ['23009', ["STS+Z06+Z09+Z78'"], /LIN\+2|Z81/], ['23012_L', ["STS+Z06+Z09+Z78'"]]],
  ['stoerung', 'lf', { uenb: true }, 'ueblich', kette('LFN', WEITER), ['23011_U', [MALO], /RFF\+Z21/], ['23012_U', [MALO], /RFF\+Z21/]],
  ['stoerung', 'nb', {}, 'reparatur', kette('NB', WEITER), ['23008', ["STS+Z06+Z09+ZS1'"]], ['23009', ["STS+Z06+Z09+Z81'"], /ZS1/], ['23012_N', ["STS+Z06+Z09+ZS1'"]]],
  ['stoerung', 'nb', { lf: false, uenb: false }, 'keine', kette('NB', ['NB']), ['23008', ['DTM+9:', "STS+Z06+Z09+ZB8'"], /LIN\+2|DTM\+164/]],
  ['stoerung', 'msbm', {}, 'unmoeglich', kette('MSBM', WEITER), ['23008', ["STS+Z06+Z10+ZC1'FTX+AAO+++", 'DTM+164:']], ['23012_U', ["STS+Z06+Z10+ZC1'FTX+AAO+++"]]],
  ['stoerung', 'lf', {}, 'abgelehnt', ['23001 LFN MSB', '23003 MSB LFN'], ['23003', ["STS+E01++ZB8'", 'RFF+AAV:'], /STS\+Z06/]],
  ['stoerung', 'kunde', {}, 'ueblich', ohneMelder(OHNE_UENB)],
  ['stoerung', 'selbst', {}, 'reparatur', ohneMelder(OHNE_UENB)],
  ['berechnungsformel', 'aenderung', {}, 'ueblich', [...FORMEL, ANTWORT], ['25001', ['BGM+Z36+', MALO, "STS+Z23+Z33+1'", "RFF+Z49::1'", 'DTM+Z25:', "SEQ+Z36'RFF+Z46:1'RFF+Z23:1'",
    "SEQ+Z37+1'RFF+Z46:1'RFF+Z19:DE0001454576800000000000000003054'CCI+++Z86'CAV+Z69'CCI+++Z87'CAV+Z71'SEQ+Z37", `RFF+Z19:${MELO2}'CCI+++Z86'CAV+Z70'CCI+++Z87'CAV+Z71'UNT`], /Z28/], ['25010', ["STS+E01++A12:E_0218::1'", 'RFF+TN:'], /FTX/]],
  ['berechnungsformel', 'aenderung', {}, 'falsch', [...FORMEL, ANTWORT, ...FORMEL, ANTWORT], ['25010', ['+A06:E_0218']], ['25010_2', ['+A12:E_0218']]],
  ['berechnungsformel', 'aenderung', {}, 'schweigt', FORMEL],
  ['berechnungsformel', 'aenderung', { formel: 'Z41' }, 'ueblich', [...FORMEL, ANTWORT], ['25001', ['STS+Z23+Z41+1'], /SEQ/]],
  ['berechnungsformel', 'eine', {}, 'ueblich', [...FORMEL, ANTWORT], ['25001', ['STS+Z23+Z40+1']], ['25010', ['+A11:E_0218']]],
  ['berechnungsformel', 'eine', {}, 'falschEine', [...FORMEL, ANTWORT, ...FORMEL, ANTWORT], ['25010', ['+A10:E_0218']]],
  ['berechnungsformel', 'msb', {}, 'ueblich', ['25001 NB MSB', ANTWORT], ['25001', ["CAV+Z71'CCI+++Z16'CAV+Z28:::1.02'SEQ+Z37", "CAV+Z70'CCI+++Z87'CAV+Z71'UNT"]]],
  ['berechnungsformel', 'lf', {}, 'ueblich', ['25001 NB LFN']],
  ['berechnungsformel', 'bilateral', {}, 'ueblich', [...FORMEL, ANTWORT], ['25001', ['STS+Z23+Z34+1', 'CTA+IC+'], /SEQ/], ['25010', ['+A09:E_0218']]]
];

pruefeKetten({
  name: 'PROZESSKETTE-STOERUNG', faelle: FAELLE, auswahl: /^(melder|technik|anlass|formel)$/,
  lagen: { stoerung: ['lf', 'nb', 'msbm', 'kunde', 'selbst'], berechnungsformel: ['aenderung', 'eine', 'msb', 'lf', 'bilateral'] },
  je: async ({ stand, seiten, setze, spiele, gleich }) => {
    // Jede Antwort und jedes Ergebnis nennt die Nummer der Meldung, auf die es sich bezieht. Keine Nummer kommt zweimal vor.
    const S = seiten.stoerung, B = seiten.berechnungsformel;
    await S.click('[data-fall="nb"]');
    const n = await spiele(S, 'ueblich'), nr = k => /DOC\+\d+\+([^'+]+)'/.exec(n.find(x => x.schluessel === k).text)[1], verweis = k => /RFF\+(?:AAV|TN):([^']+)'/.exec(n.find(x => x.schluessel === k).text)[1];
    gleich(new Set(n.map(x => nr(x.schluessel))).size, n.length, `${stand}: Vorgangsnummern je Meldung verschieden`);
    gleich([['23004', '23001'], ['23008', '23004'], ['23009', '23005'], ['23012_N', '23011_N'], ['23012_L', '23011_L'], ['23012_U', '23011_U']].filter(([a, b]) => verweis(a) !== nr(b)), [], `${stand}: Verweise auf die Meldung davor`);
    // Fristen je Messtechnik: Antwort nach 3 oder 1 Werktagen, Ergebnis nach 7, 7, 4 oder 2 Werktagen
    const fristen = await S.evaluate(() => { const F = EdiFristen; return ['mme', 'imsProfil', 'rlm', 'hoeher'].map(t => { const l = Object.assign({}, lauf.lage, { technik: t }), antwort = P.planzeit(A, l, '23004'); return ['2', '7'].map(x => A.lage.frist(l, F, { nr: x }).bis).map((b, i) => [...Array(12).keys()].find(w => F.werktag(i ? F.deutsch(antwort).tag : l.meldung, w) === b)); }); });
    gleich(fristen, [[3, 7], [1, 7], [1, 4], [1, 2]], `${stand}: Fristen für Antwort und Ergebnis`);
    gleich(/zugeordnet/.test(await (async () => { await S.click('[data-fall="lf"]'); return setze(S, { lf: false }); })()), true, `${stand}: Der meldende LF ist zugeordnet`);
    // Berechnungsformel: Einwände, und beim neuen LF frühestens 13 Werktage vorher
    await B.click('[data-fall="aenderung"]');
    gleich(/eigene ID/.test(await setze(B, { melo2: 'DE0001454576800000000000000003054' })), true, `${stand}: zwei verschiedene Messlokationen`);
    await B.click('[data-fall="msb"]');
    gleich(/Verlustfaktor/.test(await setze(B, { faktor: '1,02', melo2: MELO2 })), true, `${stand}: Verlustfaktor mit Punkt`);
    await setze(B, { faktor: '1.02', melo2: MELO2 }); await B.click('[data-fall="lf"]');
    const gehalten = await B.evaluate(() => [-14, -13, -1].map(w => { const l = Object.assign({}, lauf.lage, { versand: EdiFristen.werktag(lauf.lage.beginn, w) }); return P.fristGehalten(P.frist(A, l, P.aktionZu(A, '25001_L')), P.planzeit(A, l, '25001_L')); }));
    gleich(gehalten, [false, true, true], `${stand}: Formel an den neuen LF ab dem 13. Werktag vorher`);
  }
});
