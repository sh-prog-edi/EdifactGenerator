// test_prozesskette_technik.js — „Messlokationsänderung“ und „Ersteinbau mME und iMS“ (Strom, WiM Teil 1, Kap. 3.3 bis 3.5):
// jede Ausgangslage in beiden Formatständen, jeder Verlauf. Dazu Inhalte, Reihenfolgen, Fristen und Einwände.
// Aufruf: node scripts/test_prozesskette_technik.js
'use strict';
const pruefeKetten = require('./kette_pruefung.js');
const VORAB = ['21029 GMSB LFN', '21029 GMSB NB'], ABSAGE = ['21025 GMSB LFN', '21027 GMSB NB'], MELO = "LOC+172+DE0001454576800000000000000003054'";
// [Kette, Fall, geänderte Angaben, Weg, Folge „PID VON AN“, [Schlüssel der Nachricht, Teile darin, Muster, das fehlt] …]
const FAELLE = [
  ['meloAenderung', 'nbWandler', {}, 'ueblich', ['17011 NB MSB', '19005 MSB NB'], ['17011', ['BGM+Z12+', MELO, "LIN+1+Z19'PIA+5+9991000002313:Z11'LIN+2+Z19'PIA+5+9991000002321:Z11'"], /RFF\+Z18|NAD\+DEB|DTM\+469|Z93/], ['19005', ["AJT+A02+E_0249'", 'RFF+ON:', 'BGM+Z12+']]],
  ['meloAenderung', 'nbWandler', {}, 'zugang', ['17011 NB MSB', '19005 MSB NB', '21027 MSB NB'], ['21027', [MELO, "STS+Z15+Z13+A01:E_0286'"], /FTX|GID/]],
  ['meloAenderung', 'nbEnergie', {}, 'spaeter', ['17011 NB MSB', '19005 MSB NB'], ['17011', ["RFF+Z18:51238696781'", "NAD+DEB+9900000000606::293'", 'PIA+5+9991000002339:Z11']]],
  ['meloAenderung', 'nbSteuerbox', {}, 'ueblich', ['17011 NB MSB', '19005 MSB NB'], ['17011', ["LOC+172+C1234567893'", "LIN+1+Z56'PIA+5+9991000002363:Z11'"], /\+Z19'|\+Z55'/]],
  ['meloAenderung', 'nbSteuerbox', { umfang: 'tr' }, 'ueblich', ['17011 NB MSB', '19005 MSB NB'], ['17011', ["RFF+Z37:D417MLM8164'", 'PIA+5+9991000002371:Z11']]],
  ['meloAenderung', 'nbSteuerbox', { umfang: 'steuerboxNelo' }, 'ueblich', ['17011 NB MSB', '19005 MSB NB'], ['17011', ["LOC+172+E1234567892'", "LIN+1+Z55'PIA+5+9991000002389:Z11'"]]],
  ['meloAenderung', 'lfIms', {}, 'ueblich', ['17011 LFN MSB', '19005 MSB LFN'], ['17011_L', [MELO, "PIA+5+9991000002305:Z11'"], /NAD\+DP'LOC[^']*'CTA/], ['19005_L', ["AJT+A02+E_0250'"]]],
  ['meloAenderung', 'lfIms', {}, 'zugang', ['17011 LFN MSB', '19005 MSB LFN', '21025 MSB LFN'], ['21025_L', ["STS+Z15+Z13+A01:E_0286'"]]],
  ['meloAenderung', 'lfVollmacht', {}, 'vollmacht', ['17011 LFN MSB', '19006 MSB LFN'], ['19006_L', ["AJT+A03+E_0250'", 'DTM+203:']]],
  ['meloAenderung', 'spaet', {}, 'ueblich', ['17011 NB MSB', '19006 MSB NB'], ['19006', ["AJT+A01+E_0249'"]]],
  ['ersteinbau', 'wmsb', {}, 'ueblich', ['21029 GMSB MSB', '21031 MSB GMSB', ...VORAB], ['21029', ["STS+Z19+Z17'", 'DTM+76:'], /STS\+Z24|RFF\+AVE/], ['21031', ["STS+Z19+Z31+A02:E_0233'", 'RFF+ACW:', "RFF+ADY:1'"], /DTM\+76/],
    ['21029_L', ["RFF+AVE:51238696781'RFF+Z45:4-02-0-024'"], /RFF\+Z17/], ['21029_N', ["STS+Z19+Z17'"], /RFF\+AVE|RFF\+Z45/]],
  ['ersteinbau', 'wmsb', {}, 'schutz', ['21029 GMSB MSB', '21031 MSB GMSB'], ['21031', ['+A01:E_0233']]],
  ['ersteinbau', 'wmsb', {}, 'verzicht', ['21029 GMSB MSB', '21030 MSB GMSB', ...VORAB], ['21030', ["STS+Z19+Z30+A03:E_0233'", 'DTM+76:']]],
  ['ersteinbau', 'wmsb', {}, 'scheitert', ['21029 GMSB MSB', '21031 MSB GMSB', ...VORAB, '21027 MSB GMSB'], ['21027', ["STS+Z15+Z13+Z74'"]]],
  ['ersteinbau', 'wmsb', {}, 'spaeter', ['21029 GMSB MSB', '21031 MSB GMSB', ...VORAB, '21027 MSB GMSB', ...VORAB]],
  ['ersteinbau', 'wmsb', {}, 'kein', ['21029 GMSB MSB', '21031 MSB GMSB', ...VORAB, '21027 MSB GMSB', ...ABSAGE], ['21025', ["STS+Z15+Z13+Z75'"], /E_0286/], ['21027_N', ["STS+Z15+Z13+Z75'"]]],
  ['ersteinbau', 'ims', { verbrauch: '12000' }, 'ueblich', VORAB, ['21029_L', ["RFF+Z45:4-02-0-004'"]]], ['ersteinbau', 'ims', {}, 'spaeter', [...VORAB, ...VORAB]], ['ersteinbau', 'ims', {}, 'kein', [...VORAB, ...ABSAGE]],
  ['ersteinbau', 'mme', {}, 'lfWechsel', ['21029 GMSB LFN', '21029 GMSB LFZ'], ['21029_M', ["STS+Z24+Z17'", "RFF+AVE:51238696781'DTM+469:", 'DTM+472:'], /STS\+Z19|DTM\+76/]]
];

pruefeKetten({
  name: 'PROZESSKETTE-TECHNIK', faelle: FAELLE, auswahl: /^(besteller|umfang|art)$/,
  lagen: { meloAenderung: ['nbWandler', 'nbEnergie', 'nbSteuerbox', 'lfIms', 'lfVollmacht', 'spaet'], ersteinbau: ['wmsb', 'ims', 'mme'] },
  erlaubt: (kette, fall, mangel) => fall === 'spaet' && /^17011: Frist/.test(mangel),
  je: async ({ stand, seiten, setze, spiele, gleich }) => {
  // Bestätigter Termin: DTM+203 der Antwort und die Meldung über das Scheitern richten sich danach
  const A = seiten.meloAenderung, E = seiten.ersteinbau, tag = (p, feld, n) => p.evaluate(([v, n]) => EdiFristen.datum(EdiFristen.werktag(lauf.lage[v], n)), [feld, n]);
  await A.click('[data-fall="nbWandler"]'); const spaeter = await spiele(A, 'spaeter'), termin = x => /DTM\+203:(\d{8})/.exec(x.text)[1];
  gleich(termin(spaeter[0]) < termin(spaeter[1]), true, `${stand}: MSB bestätigt einen späteren Termin`);
  const fristen = () => A.evaluate(() => { const m = teil => [false, true].map(s => { const l = P.stichtage(Object.assign({}, lauf, { merkmale: { spaeter: s } })); return P.frist(lauf.ablauf, l, lauf.ablauf.aktionen.find(a => a.teil === teil && a.nr === '5')).text; }); return [m('N'), ['beginn', 'moeglich'].map(k => 'spätestens ' + EdiFristen.datumMitTag(EdiFristen.werktag(lauf.lage[k], 3)))]; });
  const [ist, soll] = await fristen(); gleich(ist, soll, `${stand}: Scheitern bis zum 3. Werktag nach dem bestätigten Termin`);
  // 20 Werktage vorher ist rechtzeitig, 19 nicht mehr
  for (const [n, code] of [[-20, 'A02'], [-19, 'A01']]) { await A.click('[data-fall="nbWandler"]'); await setze(A, { auftrag: await tag(A, 'beginn', n) }); gleich((await spiele(A, 'ueblich'))[1].code, code, `${stand}: Auftrag ${-n} Werktage vorher`); }
  await A.click('[data-fall="lfIms"]'); gleich(/Das kann nur der NB bestellen/.test(await setze(A, { umfang: 'vergleich' })), true, `${stand}: Vergleichsmessung durch den LF`);
  // Vorabinformation: drei Monate, beim wMSB drei Werktage mehr
  const monate = (p, n, wt) => p.evaluate(([n, wt]) => { const t = ablaufMessstelle.monate(EdiFristen, lauf.lage.beginn, n); return EdiFristen.datum(wt ? EdiFristen.werktag(t, wt) : t); }, [n, wt]);
  await E.click('[data-fall="wmsb"]'); gleich([await setze(E, { info: await monate(E, -3, -4) }), /drei Werktage früher/.test(await setze(E, { info: await monate(E, -3, -3) }))], ['', true], `${stand}: Vorabinformation an den wMSB`);
  await E.click('[data-fall="ims"]'); gleich(/drei Monate/.test(await setze(E, { info: await monate(E, -3, 1) })), true, `${stand}: Vorabinformation zu spät`);
  await E.click('[data-fall="mme"]'); gleich([await setze(E, { fensterBis: await monate(E, 12) }), /zwölf Monate/.test(await setze(E, { fensterBis: await monate(E, 13) }))], ['', true], `${stand}: Zeitfenster der mME`);
  },
  danach: async (browser, ROOT, gleich) => {
    // Maske 17011: Ohne den Kunden des Lieferanten steht auch dessen Ansprechpartner nicht in der Nachricht
    const f = await browser.newPage();
    await f.goto(ROOT + 'Bestellvorgang/ORDERS/index.html?stand=202610');
    const text = await f.evaluate(() => { document.getElementById('pruefi').value = '17011'; onPruefi(); document.querySelectorAll('.field input').forEach(e => { const t = (e.closest('.segblock') || e).textContent; if (!e.value) e.value = /Meldepunkt/.test(t) ? 'DE0001454576800000000000000003054' : ''; }); erzeuge(); return document.getElementById('ediOut').value.replace(/\n/g, ''); });
    gleich([/UNH/.test(text), /NAD\+Z09/.test(text), /LOC\+172[^']*'(RFF[^']*')?CTA/.test(text)], [true, false, false], 'Maske 17011: kein Ansprechpartner ohne Beteiligten');
  }
});
