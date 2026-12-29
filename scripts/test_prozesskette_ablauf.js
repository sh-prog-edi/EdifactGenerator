// test_prozesskette_ablauf.js — Fristenrechnung (_engine/fristen.js) und Ablaufdaten der Prozesskette
// (_engine/daten/ablauf-*.js):
//   - Feiertage und Werktage nach GPKE Teil 1, Kap. 7; Beispiele der Anwendungshilfe zum Lieferantenwechsel in 24 Stunden
//   - Zeitumrechnung unabhängig von der Zeitzone des Rechners
//   - jede Aktion mit eigener Nachricht steht so in der Anwendungsübersicht (Prüf-ID, Richtung, Sequenzdiagramm, Schritt)
//   - Entscheidungsbäume: Jeder freie Prüfschritt hat eine übliche Antwort, jedes erreichbare Ergebnis eine Option, und der
//     Antwortcode passt zur Nachricht (Zustimmung oder Ablehnung)
//   - jede Nachricht hält in den Beispieldaten ihre Frist ein
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { spawnSync } = require('child_process');
const wurzel = path.join(__dirname, '..');
const F = require('../_engine/fristen.js'), LW = require('../_engine/daten/ablauf-lieferbeginn.js'), UMZUG = require('../_engine/daten/ablauf-einauszug.js'),
  NEU = require('../_engine/daten/ablauf-neuanlage.js'), ENDE = require('../_engine/daten/ablauf-lieferende.js'),
  ABR = require('../_engine/daten/ablauf-abrechnungsdaten.js'), NNA = require('../_engine/daten/ablauf-netznutzung.js'), SP = require('../_engine/daten/ablauf-sperren.js'),
  KON = require('../_engine/daten/ablauf-konfigurationen.js'), STE = require('../_engine/daten/ablauf-steuerung.js'),
  STA = require('../_engine/daten/ablauf-stammdaten.js'), BKT = require('../_engine/daten/ablauf-bilanzkreistreue.js'), GDA = require('../_engine/daten/ablauf-geschaeftsdaten.js'),
  ERZ = require('../_engine/daten/ablauf-erzeugung.js'), NEZ = require('../_engine/daten/ablauf-neuanlage-erzeugung.js'), ZUO = require('../_engine/daten/ablauf-zuordnung.js'),
  MW = require('../_engine/daten/ablauf-msb-wechsel.js'), ME = require('../_engine/daten/ablauf-msb-ende.js'),
  MA = require('../_engine/daten/ablauf-melo-aenderung.js'), EE = require('../_engine/daten/ablauf-ersteinbau.js'), RA = require('../_engine/daten/ablauf-rechnungsabwicklung.js'), MR = require('../_engine/daten/ablauf-msb-abrechnung.js'),
  ST = require('../_engine/daten/ablauf-stoerung.js'), BF = require('../_engine/daten/ablauf-berechnungsformel.js'),
  WE = require('../_engine/daten/ablauf-werte.js'), WA = require('../_engine/daten/ablauf-werte-anforderung.js'), WR = require('../_engine/daten/ablauf-werte-reklamation.js'), WERTE = [WE, WA, WR],
  T2 = require('../_engine/daten/ablauf-werte-typ2.js');
let gesamt = 0, fehler = 0;
function gleich(ist, soll, text) {
  gesamt++;
  if (JSON.stringify(ist) !== JSON.stringify(soll)) { fehler++; console.log(` FAIL ${text}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); }
}

// ---- Kalender ----
gleich(Object.keys(F.feiertage(2026)).sort(), ['2026-01-01', '2026-01-06', '2026-03-08', '2026-04-03', '2026-04-05', '2026-04-06',
  '2026-05-01', '2026-05-14', '2026-05-24', '2026-05-25', '2026-06-04', '2026-08-15', '2026-09-20', '2026-10-03', '2026-10-31',
  '2026-11-01', '2026-11-18', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-31'], 'Feiertage 2026');
gleich([2024, 2025, 2027, 2038].map(j => Object.keys(F.feiertage(j)).find(t => F.feiertage(j)[t] === 'Ostersonntag')),
  ['2024-03-31', '2025-04-20', '2027-03-28', '2038-04-25'], 'Ostersonntage');
gleich(['2026-08-08', '2026-08-10', '2026-12-24', '2026-12-28'].map(F.istWerktag), [false, true, false, true], 'Werktage');
gleich(F.tagVorLetztemWerktag('2025-10-07'), '2025-10-05', 'Anmeldefrist für den 07.10.2025');
gleich(F.tagVorLetztemWerktag('2025-10-05'), '2025-10-01', 'Anmeldefrist für den 05.10.2025 (03.10. Feiertag)');
gleich([F.werktag('2027-02-01', -13), F.werktag('2026-12-23', 1), F.werktag('2026-12-23', 0)], ['2027-01-13', '2026-12-28', '2026-12-23'], 'n-ter Werktag');
gleich([F.ausDatum('1.2.2027'), F.ausDatum('30.02.2027'), F.ausDatum('')], ['2027-02-01', null, null], 'Datum lesen');

// ---- Zeitumrechnung, in fremden Zeitzonen ----
if (!process.env.KETTE_TZ) for (const tz of ['UTC', 'Europe/Berlin', 'America/New_York', 'Asia/Tokyo']) {
  const r = spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { TZ: tz, KETTE_TZ: '1' }), encoding: 'utf8' });
  gleich(r.status, 0, `Lauf mit TZ=${tz}${r.status ? '\n' + r.stdout : ''}`);
}
gleich([F.zeitpunkt('2026-10-01'), F.zeitpunkt('2027-02-01'), F.zeitpunkt('2027-03-28', '03:00'), F.zeitpunkt('2027-10-31'), F.zeitpunkt('2027-10-31', '06:00')]
  .map(d => d.toISOString().slice(0, 16)), ['2026-09-30T22:00', '2027-01-31T23:00', '2027-03-28T01:00', '2027-10-30T22:00', '2027-10-31T05:00'], 'deutsche Zeit in UTC');
gleich(F.deutsch(new Date('2026-07-01T05:00:00Z')), { tag: '2026-07-01', uhr: '07:00' }, 'UTC in deutsche Zeit');

// ---- Ablaufdaten gegen Anwendungsübersicht, Formular-Meta und EBD ----
const w = { console }; w.window = w; w.globalThis = w; vm.createContext(w);
const lade = f => vm.runInContext(fs.readFileSync(path.join(wurzel, f), 'utf8'), w, { filename: f });
['stand.js', 'fristen.js', 'prozesskette.js', 'daten/prozessketten.js', 'daten/ebd-pfade.js', 'daten/ebd-antwortcodes.js'].forEach(f => lade('_engine/' + f));
const P = w.EdiProzesskette;
for (const A of [LW, UMZUG, NEU, ENDE, ABR, NNA, SP, KON, STE, STA, BKT, GDA, ERZ, NEZ, ZUO, MW, ME, MA, EE, RA, MR, ST, BF, ...WERTE, T2]) {
const alle = Object.keys(A.nachrichten);
if (A === NEU || A === NEZ) gleich(A.aktionen.filter(a => a.teil === 'N' && !a.zusatz).map(a => a.nr), Array.from({ length: 10 }, (_, i) => String(i + 1)), 'SD Neuanlage: 10 Aktionen');
else if (A === ENDE) gleich(A.aktionen.filter(a => a.teil === 'L').map(a => a.nr), Array.from({ length: 14 }, (_, i) => String(i + 1)), 'SD Lieferende von NB an LF: 14 Aktionen');
else if (A === SP) gleich(['U', 'W', 'T', 'B'].map(t => A.aktionen.filter(a => a.teil === t).map(a => a.nr).join('')), ['123456789', '123456', '123', '123'], 'SDs von Sperren, Entsperren, Stornieren und Lieferbeginn: 9, 6, 3 und 3 Aktionen');
else if (A === KON) gleich(['N', 'M', 'L', 'W', 'E'].map(t => A.aktionen.filter(a => a.teil === t).length), [8, 13, 13, 8, 6], 'SDs der Bestellung und Beendigung einer Konfiguration: 8, 13, 13, 8 und 6 Aktionen');
else if (A === STE) gleich(['L', 'M', 'R', 'Q', 'D', 'F', 'E'].map(t => A.aktionen.filter(a => a.teil === t).length), [13, 13, 2, 2, 6, 6, 6], 'SDs der Steuerung: Bestellung 13, Reklamation 2, Beendigung 6 Aktionen');
else if (A === STA) gleich(['BN', 'BL', 'BM', 'SN', 'SL', 'SM'].map(t => A.aktionen.filter(a => a.teil === t).length), [7, 7, 9, 10, 10, 15], 'SDs der Stammdatenänderung: Bestellung 7, 7 und 9, Änderung 10, 10 und 15 Aktionen');
else if (A === BKT) gleich(A.aktionen.map(a => a.nr), ['1', '2', '3'], 'SD Stammdaten zur Bilanzkreistreue: 3 Aktionen');
else if (A === GDA) gleich(['S', 'M', 'G', 'W'].map(t => A.aktionen.filter(a => a.teil === t).map(a => a.nr).join('')), ['12', '12', '12', '34'], 'SD Geschäftsdatenanfrage: Aktionen 1 und 2 beim NB, 3 und 4 beim MSB');
else if (A === ZUO) gleich(['F1', 'F2', 'F3', 'F4'].map(t => A.aktionen.filter(a => a.teil === t).length), [8, 10, 10, 10], 'SDs der 100-%-LF-Zuordnung: Fall 1 mit 8, die übrigen mit 10 Aktionen');
else if (A === MW) gleich(['K', 'E', 'B', 'W', 'U'].map(t => A.aktionen.filter(a => a.teil === t && !a.zusatz).length), [4, 10, 18, 8, 7], 'SDs des MSB-Wechsels: Kündigung 4, Ende 10, Beginn 18, Gerätewechsel 8, Geräteübernahme 7 Aktionen');
else if (A === ME) gleich(['E', 'V', 'W', 'U'].map(t => A.aktionen.filter(a => a.teil === t && !a.zusatz).length), [10, 9, 8, 7], 'SDs vom Ende des Messstellenbetriebs: Ende 10, Verpflichtung gMSB 9, Gerätewechsel 8, Geräteübernahme 7 Aktionen');
else if (A === MA) gleich(['N', 'L'].map(t => A.aktionen.filter(a => a.teil === t).map(a => a.nr).join('')), ['12345', '12345'], 'SDs der Messlokationsänderung: je 5 Aktionen');
else if (A === EE) gleich(['M', 'I'].map(t => A.aktionen.filter(a => a.teil === t && !a.zusatz).length), [1, 10], 'SDs des Ersteinbaus: mME 1, iMS 10 Aktionen');
else if (A === RA) gleich(['A', 'F', 'M', 'L'].map(t => A.aktionen.filter(a => a.teil === t).length), [3, 3, 2, 2], 'SDs der Rechnungsabwicklung: Angebot 3, Anfrage 3, Beendigungen je 2 Aktionen');
else if (A === MR) gleich(['PL', 'PN', 'L', 'N', 'D', 'E'].map(t => A.aktionen.filter(a => a.teil === t && !a.zusatz).length), [1, 1, 4, 6, 4, 6], 'SDs der Abrechnung: Preisblätter je 1, an LF 4, an NB 6, Dienstleistungen 4, an ESA 6 Aktionen');
else if (A === T2) gleich(['B', 'U', 'E', 'M', 'T'].map(t => A.aktionen.filter(a => a.teil === t).length), [6, 1, 2, 1, 2], 'SDs zum ESA: Bestellung 6, Übermittlung 1, Beendigung 2 und 1, Werte an NB und LF 2 Aktionen');
else if (A === ST) gleich(A.aktionen.map(a => a.nr), Array.from({ length: 11 }, (_, i) => String(i + 1)), 'SD Störungsbehebung: 11 Aktionen');
else if (A === BF) gleich(A.aktionen.filter(a => !a.zusatz).map(a => a.nr), ['1', '2', '3', '4'], 'SD Berechnungsformel: 4 Aktionen');
else if (A === WE) gleich(['ZL', 'XL', 'ZN', 'XN', 'E', 'A'].map(t => A.aktionen.filter(a => a.teil === t && !a.zusatz).length), [2, 2, 2, 2, 2, 3], 'SDs der Werte: Zählerstand und Stornierung vom LF und NB je 2, vom MSB der Messlokation 2, der Marktlokation 3 Aktionen');
else if (A === WA) gleich(['RN', 'RL', 'RM', 'E', 'A'].map(t => A.aktionen.filter(a => a.teil === t).length), [7, 7, 3, 2, 3], 'SDs der Anforderung: NB und LF je 7, MSB 3 Aktionen');
else if (A === WR) gleich(['RN', 'RL', 'RU', 'RM', 'RE', 'X', 'Y'].map(t => A.aktionen.filter(a => a.teil === t).length), [9, 9, 9, 6, 2, 2, 3], 'SDs der Reklamation: NB, LF und ÜNB je 9, MSB 6 und 2, Stornierungen 2 und 3 Aktionen');
else if (A === NNA) gleich(['M', 'S', 'R'].map(t => A.aktionen.filter(a => a.teil === t && !a.zusatz).map(a => a.nr).join('')), ['1', '12345', '1234567'], 'SDs von Lieferschein und Netznutzungsabrechnung: 1, 5 und 7 Aktionen');
else if (A === ABR) gleich(['O', 'U', 'W', 'Q'].map(t => A.aktionen.filter(a => a.teil === t).map(a => a.nr).join('')), ['1234', '123', '1234', '12345678'], 'SDs der Abrechnungsdaten: 4, 3, 4 und 8 Aktionen');
else gleich(A.aktionen.filter(a => a.teil === 'B' && !a.zusatz).map(a => a.nr), Array.from({ length: 21 }, (_, i) => String(i + 1)), 'SD Lieferbeginn: 21 Aktionen');
if ([UMZUG, NEU, ENDE].includes(A)) gleich(A.aktionen.filter(a => a.teil === 'G').map(a => a.nr), Array.from({ length: 9 }, (_, i) => String(i + 1)), 'SD Beginn der Ersatz-/Grundversorgung: 9 Aktionen');
A.aktionen.forEach(a => { if (a.wenn) gleich(!!a.ohne, true, `Aktion ${a.teil}${a.nr}: Grund für „entfällt“`); });
// Das Diagramm führt jede Aktion genau einmal, in der Reihenfolge der GPKE, und nur mit gezeichneten Rollen
A.teile.forEach(t => {
  const nummern = [], sammle = e => typeof e === 'string' ? nummern.push(e) : e.zweige.forEach(z => z.inhalt.forEach(sammle));
  t.diagramm.inhalt.forEach(sammle);
  const eigene = A.aktionen.filter(a => a.teil === t.id && !a.zusatz);
  gleich(nummern, eigene.map(a => a.nr), `Diagramm ${t.titel}: Aktionen`);
  gleich(eigene.filter(a => !a.ref).every(a => [a.von, a.an].every(r => t.diagramm.rollen.includes(r))), true, `Diagramm ${t.titel}: Rollen`);
});
const doppelt = A.aufgaben.map(a => a.id).filter((x, i, l) => l.indexOf(x) !== i);
gleich(doppelt, [], 'eindeutige Aufgaben');
const erzeugt = A.aufgaben.flatMap(a => a.optionen.flatMap(o => o.nachrichten || []));
gleich([...new Set(erzeugt)].sort(), [...alle].sort(), 'jede Nachricht entsteht in einer Aufgabe');

const SD = { K: ['Kündigung'], E: ['Lieferende von LF an NB'], B: ['Lieferbeginn'], G: ['Beginn der Ersatz-/Grundversorgung'], N: ['Neuanlage'], L: ['Lieferende von NB an LF'],
  O: ['Bestellung einer Änderung von Abrechnungsdaten von LF an NB'], U: ['Bestellung einer Änderung von Abrechnungsdaten zur Bilanzkreisabrechnung von ÜNB an NB'],
  W: ['Abrechnungsdaten Netznutzungsabrechnung'], Q: ['Abrechnungsdaten Bilanzkreisabrechnung'],
  M: ['Übermittlung der bisher gemessenen Arbeits- und Leistungswerte'], S: ['Übermittlung des Lieferscheins zur Netznutzungsabrechnung'], R: ['Netznutzungsabrechnung'] };
if (A === SP) Object.assign(SD, { U: ['Unterbrechung der Anschlussnutzung (Sperren) auf Anweisung des LF'], W: ['Wiederherstellung der Anschlussnutzung (Entsperren) auf Anweisung des LF'],
  T: ['Stornieren der Unterbrechung und Wiederherstellung der Anschlussnutzung auf Anweisung des LF'], B: ['Wiederherstellung der Anschlussnutzung bei Lieferbeginn'] });
const BESTELLUNG = { L: ['Bestellung einer Konfiguration vom LF an MSB'], M: ['Bestellung einer Konfiguration vom NB an MSB'], E: ['Beendigung einer Konfiguration vom MSB'] };
if (A === KON) Object.assign(SD, BESTELLUNG, { N: ['Bestellung einer Konfiguration vom LF an NB'], W: ['Bestellung Beendigung einer Konfiguration vom weiteren MSB an MSB'] });
if (A === STE) Object.assign(SD, BESTELLUNG, { R: ['Reklamation einer Konfiguration vom LF an MSB'], Q: ['Reklamation einer Konfiguration vom NB an MSB'], D: ['Bestellung Beendigung einer Konfiguration vom LF an MSB'], F: ['Bestellung Beendigung einer Konfiguration vom NB an MSB'] });
const an = r => 'Bestellung zur Stammdatenänderung an ' + r + ' (verantwortlich)', vom = r => 'Stammdatenänderung vom ' + r + ' (verantwortlich) ausgehend';
if (A === STA) Object.assign(SD, { BN: [an('NB')], BL: [an('LF')], BM: [an('MSB')], SN: [vom('NB')], SL: [vom('LF')], SM: [vom('MSB')] });
if (A === BKT) Object.assign(SD, { T: ['Stammdaten zur Bilanzkreistreue'] });
if (A === GDA) ['S', 'M', 'G', 'W'].forEach(t => { SD[t] = ['Geschäftsdatenanfrage']; });
if (A === ZUO) Object.assign(SD, { F1: ['Fall 1: LF-Zuordnung bei EEG-Marktlokation ohne DV-Pflicht bzw. KWKG-Marktlokation ohne DV-Pflicht'], F2: ['Fall 2: LF-Zuordnung bei EEG-Marktlokation mit DV-Pflicht'],
  F3: ['Fall 3: LF-Zuordnung bei KWKG-Marktlokation mit DV-Pflicht bzw. Nicht-EEG-/Nicht-KWKG-Marktlokation und Marktlokation wird nicht-tranchiert abgebildet'],
  F4: ['Fall 4: LF-Zuordnung bei KWKG-Marktlokation mit DV-Pflicht bzw. Nicht-EEG-/Nicht-KWKG-Marktlokation und Marktlokation wird tranchiert abgebildet'] });
if (A === MW || A === ME) Object.assign(SD, { K: ['Kündigung Messstellenbetrieb'], E: ['Ende Messstellenbetrieb'], B: ['Beginn Messstellenbetrieb'], V: ['Verpflichtung gMSB'], W: ['Gerätewechsel'], U: ['Geräteübernahme'] });
if (A === MA) Object.assign(SD, { N: ['Messlokationsänderung vom NB an MSB'], L: ['Messlokationsänderung vom LF an MSB'] });
if (A === EE) Object.assign(SD, { M: ['Ersteinbau einer mME in eine bestehende Messlokation'], I: ['Ersteinbau eines iMS in eine bestehende Messlokation'] });
const abwicklung = (was, wer) => [`${was} Rechnungsabwicklung des Messstellenbetriebes über den LF durch den ${wer}`];
if (A === RA) Object.assign(SD, { A: abwicklung('Angebot zur', 'MSB'), F: abwicklung('Anfrage zur', 'LF'), M: abwicklung('Beendigung', 'MSB'), L: abwicklung('Beendigung', 'LF') });
if (A === MR) Object.assign(SD, { PL: ['Übermittlung Preisblatt MSB an LF'], PN: ['Übermittlung Preisblatt „Messstellenbetrieb mit iMS gegenüber dem NB“ vom MSB an NB'], L: ['Abrechnung Messstellenbetrieb gegenüber dem LF'],
  N: ['Abrechnung Messstellenbetrieb mit iMS gegenüber dem NB'], D: ['Abrechnung von Dienstleistungen'], E: ['Abrechnung einer für den ESA erbrachten Leistung'] });
if (A === T2) Object.assign(SD, { B: ['Anfrage und Bestellung von Werten durch den ESA'], E: ['Beendigung der Übermittlung von Werten an ESA durch ESA'] });
if (A === ST) Object.assign(SD, { S: ['Störungsbehebung in der Messlokation'] });
if (A === BF) Object.assign(SD, { F: ['Übermittlung der Berechnungsformel'] });
if (WERTE.includes(A)) {
  Object.assign(SD, { E: ['Aufbereitung und Übermittlung von Werten vom MSB der Messlokation'], A: ['Aufbereitung und Übermittlung von Werten vom MSB der Marktlokation'], X: ['Stornierung Werte vom MSB der Messlokation'], Y: ['Stornierung Werte vom MSB der Marktlokation'] });
  [['N', 'NB'], ['L', 'LF'], ['U', 'ÜNB']].forEach(([k, r]) => Object.assign(SD, { ['Z' + k]: ['Übermittlung von Zählerständen vom ' + r], ['X' + k]: ['Stornierung von Zählerständen vom ' + r], ['R' + k]: [(A === WA ? 'Anforderung Wert vom ' : 'Reklamation vom ') + r] }));
  SD.RM = [A === WA ? 'Anforderung Wert vom MSB der Marktlokation' : 'MSB der Marktlokation stellt selbst Reklamationsbedarf fest'];
}
// WiM: Die Anwendungsübersicht nennt die Rolle des MSB am Objekt Messlokation. Beim Gerätewechsel steht der gMSB dort als MSBN
const alsMsb = (r, a) => (r === 'GMSB' ? 'WU'.includes(a.teil) ? /MSBN/ : /gMSB/ : new RegExp(r));
const STOERUNG = { MELD: /^Störungsmelder/, MSB: /Objekt Messlokation|^MSB \(Messlokation\)$/, MSBM: /Objekt Marktlokation/ };
const passt = (rolle, r, a) => ((A === ST || WERTE.includes(A)) && STOERUNG[r] ? STOERUNG[r].test(rolle) : A === EE && r === 'GMSB' ? /gMSB/.test(rolle) : A === EE && r === 'MSB' ? /wMSB/.test(rolle) : /^(MSBN|MSBA|GMSB)$/.test(r) && (A === MW || A === ME) ? alsMsb(r, a).test(rolle) : rolle.startsWith(partei(r)));
const partei = r => (r === 'WMSB' ? 'weiterer MSB' : r === 'EG' ? 'LF' : r === 'UENB' ? 'ÜNB' : r.slice(0, 2));   // die Anwendungsübersicht führt den E/G als LF
for (const stand of w.EdiStand.staende()) {
  lade(`${stand}/Berichte/IFTSTA/pruef-ids/_form-meta.js`);
  const iftsta = w.formMeta;
  const bestellung = ['ORDERS', 'ORDRSP', 'ORDCHG', 'REQOTE', 'QUOTES'].map(f => { lade(`${stand}/Bestellvorgang/${f}/pruef-ids/_form-meta.js`); return w.formMeta; });
  const abrechnung = ['INVOIC', 'REMADV', 'COMDIS'].map(f => { lade(`${stand}/Rechnungsstellung/${f}/pruef-ids/_form-meta.js`); return w.formMeta; });
  lade(`${stand}/Bewegungsdaten/MSCONS/pruef-ids/_form-meta.js`); abrechnung.push(w.msconsFormMeta);
  ['Berichte/INSRPT', 'Stammdaten/UTILTS'].forEach(f => { lade(`${stand}/${f}/pruef-ids/_form-meta.js`); abrechnung.push(w.formMeta); });
  lade(`${stand}/${A.seite}/pruef-ids/_form-meta.js`);
  w.formMeta = Object.assign({}, w.formMeta, ...abrechnung, { 21047: iftsta['21047'], 21035: iftsta['21035'], 21039: iftsta['21039'], 21040: iftsta['21040'], ...([SP, KON, STE, GDA, MW, ME, MA, EE, RA, ...WERTE, T2].includes(A) ? Object.assign({}, ...bestellung, Object.fromEntries(['21033', '21043', '21044', '21007', '21009', '21010', '21011', '21012', '21013', '21018', '21036', '21025', '21027', '21029', '21030', '21031', '21032'].map(x => [x, iftsta[x]]))) : {}), 17133: bestellung[0]['17133'], 19133: bestellung[1]['19133'] });
  alle.filter(p => p !== P.pruefId(p)).forEach(p => { w.formMeta[p] = w.formMeta[P.pruefId(p)]; });   // „55013_3“: dieselbe Prüf-ID in einem anderen Schritt
  // Sequenzdiagramme der Anwendungsübersicht: alle Schritte, die eine Prüf-ID führen
  const schritte = {};
  Object.values(w.prozessketten[stand]).forEach(q => (q.ablaeufe || []).forEach(ab => ab.schritte.forEach(s =>
    (schritte[s.pid] = schritte[s.pid] || []).push({ sd: ab.seq, schritt: s.schritt, von: s.vonRolle, an: s.anRolle }))));
  A.aktionen.forEach(a => a.pids.forEach(pid => {
    if (a.ref || ['55016', '55004', '55001', '55600', '55013', '55013_3', '55007', '55007_3',
      '17133', '55220_1', '55156_1', '55614_1', '55218', '55126',
      '13015', '13016', '13016_2', '13019', '13019_2', '31001', '31001_2', '31002', '31002_2', '17115', '17117', '39000', '21040_2', '17120', '17123', '35004', '35004_nb', '17128', '17128_nb', '17129_nb', '17118_3', '21044_nb', '21044_2',
      '55622_1', '55137_1', '55645_1', '55648_1', '55616', '55109', '55640', '55643', '55670', '17132', '17132_2', '17104', '55077', '55601'].includes(pid) || /^55607/.test(pid) || A === STE && ['17129', '21044'].includes(pid)) return;   // Auslöser stehen als Quelle, nicht als Schritt
    // Die Daten führen eine Prüf-ID je Sequenzdiagramm einmal: Schritt 13 (55611 an den MSBZ) steht nur in der PDF der Anwendungsübersicht
    // ebenso das Ergebnis der Sperrung und Entsperrung an MSB und ÜNB (21039)
    // und 21043 und 21044 im weiteren Verlauf. Schritt 8 der Bestellung des NB steht dort als „MSB an weiterer MSB“, laut GPKE antwortet der weitere MSB.
    // Messstellenbetrieb: Auslöser, dazu die zweite und dritte Fassung derselben Information an MSBA und LF (Beginn, Schritte 4, 15, 17 und 18)
    if ((A === MW || A === ME) && (['55039', '55051', '55042', '17009', '35001', '21007_L', '21011_L', '21013_A', '21013_L'].includes(pid) || A === ME && pid === '21010')) return;
    // Auslöser; die Absage an LF und NB (Schritte 9 und 10) und die Vorabinformationen führt sie je Prüf-ID einmal
    if (A === MA && /^17011/.test(pid) || A === EE && /^(21029|21027_N)/.test(pid) || A === RA && ['15002', '35002', '17006', '17006_L'].includes(pid) || A === MR && /^(27002|31009|31003)/.test(pid)) return;
    // Auslöser; dieselbe Information an LF und ÜNB (Schritte 5, 6, 10 und 11) führt sie nur für den NB
    if (A === ST && /^23001|^2301[12]_[LU]/.test(pid) || A === BF && /^25001(_2)?$/.test(pid)) return;
    // Auslöser, jede Stornierung (13006) und die weitergereichte Ablehnung (Anforderung Schritt 6, Reklamation Schritt 7) führt sie nicht als Schritt
    if (WERTE.includes(A) && (a.nr === '1' || a.teil === 'Y' || pid === '17113_MM' || /^19(007|114)_[NLU]2$/.test(pid))) return;
    if (A === T2 && ['35003', '17008', '21042', '13027', '13027_N', '13027_L'].includes(pid)) return;   // Auslöser
    if (A === KON && ['N5', 'M8', 'M10', 'L10', 'W4'].includes(a.teil + a.nr)) return;
    if (a.teil === 'L' && a.nr === '13' || A === SP && ['U6', 'U7', 'W5', 'W6', 'B3'].includes(a.teil + a.nr)) return;
    gleich((schritte[P.pruefId(pid)] || []).some(s => SD[a.teil].includes(s.sd) && s.schritt === a.nr && passt(s.von, a.von, a) && passt(s.an, a.an, a)),
      true, `${stand} ${pid}: ${SD[a.teil]}, Schritt ${a.nr}, ${a.von} an ${a.an} laut Anwendungsübersicht`);
  }));
  A.aktionen.forEach(a => a.pids.filter(p => /^55/.test(p)).forEach(p => gleich(!!w.formMeta[p], true, `${stand} ${p} im AHB`)));
  alle.forEach(pid => gleich(!!P.aktionZu(A, pid), true, `${pid}: Aktion in der Zeitleiste`));

  for (const fall of A.faelle ? A.faelle.map(f => f.id) : [undefined]) {
  const lage = P.beispiellage(stand, '2026-12-28', A, fall);
  gleich(P.pruefeLage(lage, A, stand), [], `${stand} ${A.id} ${fall}: Beispieldaten ohne Einwand`);
  const feste = A.lage.angaben(lage).anker;   // ohne die Nachrichten, deren Zeit erst der Lauf ergibt
  alle.filter(pid => ![NNA, SP, KON, STE, MW, ME, EE, RA, MR].includes(A) || feste.includes(A.nachrichten[pid].zeit[0])).forEach(pid => {
    if (A === ERZ && /einspeise|ausfall/.test(lage.form) && /^550(04|05|06)/.test(pid)) return;   // der LF des Netzbetreibers meldet nicht ab
    if ('AP'.includes(A.nachrichten[pid].zeit[0]) && (lage.mitEinzug === false || lage.mitAnmeldung === false)) return;
    if (A.nachrichten[pid].zeit[0] === 'G' && lage.mitAnlage === false) return;
    if (A === MA && fall === 'spaet' && /^17011/.test(pid)) return;   // Auftrag kommt zu spät, der MSB lehnt ab
    if (fall === 'verspaetet' && pid === '55051') return;   // zu spät abgemeldet, der NB verschiebt das Ende
    const z = P.planzeit(A, lage, pid), f = P.frist(A, lage, P.aktionZu(A, pid));
    gleich(P.fristGehalten(f, z) !== false, true, `${stand} ${pid}: Frist ${f && f.text}, gesendet ${z.toISOString()}`);
    const b = A.nachrichten[pid].bezug;
    if (b && !([SP, KON, STE].includes(A) && Array.isArray(b)) && !(A === STE && !lage.angebot && /^(15004|17131)/.test(pid))) [].concat(b).forEach(x => gleich(P.planzeit(A, lage, x) < z, true, `${stand} ${pid}: nach ${x}`));
  });
  }
  const lage = P.beispiellage(stand, '2026-12-28', A);

  // Entscheidungsbäume: alle Antworten auf die freien Prüfschritte durchgehen
  const lauf = P.neu(A, stand, lage), codes = w.ebdAntwortcodes[stand].ebds;
  Object.keys(A.ebd).forEach(e => ['fest', 'normal'].forEach(art => Object.keys(A.ebd[e][art]).forEach(nr =>
    gleich(w.EdiStand.staende().some(s => !!w.ebdPfade[s][e].verzweigungen[nr]), true, `${stand} ${e} ${nr}: Prüfschritt vorhanden`))));
  A.aufgaben.filter(a => a.baeume).forEach(a => {
    const erreicht = new Set(), wo = `${stand} ${a.id}`;
    // Neuanlage: Die erste Prüfung findet die Marktlokation oder nicht, die tägliche endet mit Fund oder Fristablauf
    if (A === NEU) [true, false].forEach(rechtzeitig => [true, false].forEach(gefunden => {
      if (a.id === 'pruefenTaeglich' && !rechtzeitig) return;
      durchgehen({ anmeldung: true, anmeldungRechtzeitig: rechtzeitig, gefunden, abgelaufen: a.id === 'pruefenTaeglich' && !gefunden, zugeordnet: true, eg: true });
    }));
    // Lieferende: Grund, Vorlauffrist, Monatserster und 5. Werktag stehen mit der Ausgangslage fest
    else if (A === ENDE) ['stilllegung', 'zeitreihentyp', 'ermaechtigung'].forEach(grund => [0, 1, 2, 3, 4, 5, 6, 7].forEach(n => durchgehen(
      { [grund]: true, stilllegung: grund === 'stilllegung', vorlauf: !(n & 1), monatserster: !(n & 2), nachFuenftem: !!(n & 4), eg: true })));
    // Sperren: Vorlauf, fester Termin, Zeitpunkt und Art der Stornierung stehen mit der Ausgangslage fest
    else if (A === SP) [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].forEach(n => durchgehen({ termingebunden: !!(n & 1), frist12: !(n & 2), frist6: !(n & 2), entsperren: !!(n & 4), vorDemTag: !!(n & 8) }));
    else if (A === MA) Array.from({ length: 8 }, (_, n) => n).forEach(n => durchgehen({ nbRechtzeitig: !(n & 1), lfRechtzeitig: !(n & 1), lfZugeordnet: !(n & 2), steuerung: !!(n & 4) }));
    else if (A === RA) [0, 1, 2, 3, 4, 5, 6, 7].forEach(n => durchgehen({ preisblatt: !(n & 1), naechst: !!(n & 2), inFrist: !(n & 4), vomMsb: true, angebotDa: true }));
    else if (A === MR) durchgehen({ bezahlt: true });
    else if (A === T2) Array.from({ length: 16 }, (_, n) => n).forEach(n => durchgehen({ pflicht: !(n & 8), malo: !(n & 1), abo: !(n & 2) || a.id === 'beendigungPruefen', zuSpaet: !!(n & 4) }));
    else if (A === BF) ['formel', 'eine', 'bilateral'].forEach(m => durchgehen({ [m]: true }));
    else if (A === NNA) ['turnus', 'monat', 'abschlag'].forEach(art => [true, false].forEach(m => { if (a.id === 'stornoPruefen' || art !== 'abschlag') durchgehen({ [art]: true, mengeStimmt: m }); }));
    // Konfigurationen: Vorgang, Vorlauf, Gerätetechnik und Angebot stehen mit der Ausgangslage fest
    else if (A === KON || A === STE) Array.from({ length: 32 }, (_, n) => n).forEach(n => { const x = !!(n & 16); durchgehen({ prognose: !!(n & 1), imVorlauf: !(n & 2), ims: !!(n & 4), imsFuerLf: !(n & 4), profil: !!(n & 8), eintarif: !!(n & 8), angebot: !!(n & 8), kostenfrei: !(n & 8), vomNb: x, direkt: !x, vomLf: !x }); });
    else if (A === GDA) durchgehen({ smgw: a.id === 'pruefenGas' });
    else if (A === ZUO) durchgehen({});
    else if (A === NEZ) [true, false].forEach(rechtzeitig => [true, false].forEach(gefunden => { if (a.id === 'pruefen' || rechtzeitig) durchgehen({ anmeldungRechtzeitig: rechtzeitig, gefunden, abgelaufen: a.id === 'pruefenTaeglich' && !gefunden }); }));
    // Erzeugung: Geschäftsvorfall, Veräußerungsform und alle Vorlauffristen stehen mit der Ausgangslage fest
    else if (A === ERZ) ['1', '2', '3'].forEach(gv => ['praemie', 'einspeise', 'ausfall', 'andere'].forEach(form => ['ja', 'nein', 'A30', 'schweigt'].forEach(lfa => Array.from({ length: 16 }, (_, n) => n).forEach(n => {
      const direkt = gv === '3' && /einspeise|ausfall/.test(form);
      durchgehen({ kuendigung: true, gv1: gv === '1', gv2: gv === '2', neueTranche: gv === '3', rest: gv === '3', direkt, formwechsel: /einspeise|ausfall/.test(form), andere: form === 'andere', verkuerzt: form === 'ausfall', dvPflicht: form !== 'einspeise',
        monatserster: !(n & 1), monatVorlauf: !(n & 2), fuenfWerktage: !(n & 2), anmeldungRechtzeitig: !(n & 2), abmeldungMonat: !(n & 2), frei: direkt || !!(n & 4), angefragt: !direkt && !(n & 4),
        lfaSchweigt: lfa === 'schweigt', lfaWiderspruch: lfa === 'nein' || lfa === 'A30', lfaA30: lfa === 'A30' });
    }))));
    // Abrechnungsdaten: Art der Bestellung oder Meldung und Vorlauf stehen mit der Ausgangslage fest
    else if (A === ABR) [{ bestellung: true, modul1: true }, { bestellung: true }, { bestellung: true, bkBestellung: true }, { bestellung: true, bkBestellung: true, neuerBilanzkreis: true }, {}].filter(m => a.id === 'bestellungPruefen' ? m.bestellung : !m.bestellung).forEach(m =>
      [true, false].forEach(frist => durchgehen(Object.assign({ frist2: frist, frist7: frist }, m))));
    else [true, false].forEach(rechtzeitig => [true, false].forEach(frei => ['ja', 'nein', 'A30', 'schweigt'].forEach(lfa => durchgehen(
      { kuendigung: true, einzug: true, leerstand: true, eg: true, abmeldungRechtzeitig: rechtzeitig, anmeldungRechtzeitig: rechtzeitig, frei, angefragt: !frei,
        lfaSchweigt: lfa === 'schweigt', lfaWiderspruch: lfa === 'nein' || lfa === 'A30', lfaA30: lfa === 'A30' }))));
    function durchgehen(merkmale) {
      lauf.merkmale = merkmale;
      const geh = antworten => {
        const erg = P.pruefe(lauf, a, antworten, false);
        if (!erg.offen) { erreicht.add(erg.code); gleich(P.moeglich(a, erg).some(o => o.codes), true, `${wo}: Option zu ${erg.ebd} ${erg.code || 'ohne Code'}`); return; }
        gleich(erg.offen.nr in A.ebd[erg.offen.ebd].normal, true, `${wo}: übliche Antwort auf ${erg.offen.ebd} ${erg.offen.nr}`);
        [true, false].forEach(v => geh(Object.assign({}, antworten, { [erg.offen.ebd]: Object.assign({}, antworten[erg.offen.ebd], { [erg.offen.nr]: v }) })));
      };
      geh({});
      gleich(P.pruefe(lauf, a, null, true).offen, null, `${wo}: mit den üblichen Antworten vollständig`);
    }
    gleich([...new Set(a.optionen.flatMap(o => o.codes || []))].sort(), [...erreicht].sort(), `${wo}: genau die erreichbaren Codes`);
    a.optionen.forEach(o => (o.codes || []).filter(Boolean).forEach(c => {
      const ebd = a.baeume.map(b => b.ebd).find(e => codes[e].codes[c]), meta = pid => w.formMeta[pid].beschreibung;
      if (![NNA, MR, KON, STE, GDA, BF].includes(A)) o.nachrichten.filter(pid => !/^(21039|21040|39001|2102|2103)/.test(pid)).forEach(pid => gleich((codes[ebd].codes[c].cluster === 'Ablehnung') === /Ableh/.test(meta(pid)), true, `${wo} ${c}: ${pid} ${meta(pid)}`));
    }));
  });
}
}

// ---- Ein- und Auszug: Einwände und Reihenfolge ----
const umzug = P.beispiellage('202610', '2026-12-28', UMZUG), einwandU = aend => P.pruefeLage(Object.assign({}, umzug, aend), UMZUG, '202610').map(e => e.feld);
gleich([umzug.abmeldung, umzug.auszug, umzug.anmeldung, umzug.beginn], ['2027-01-04', '2027-01-18', '2027-01-08', '2027-02-01'], 'Beispieltermine Leerstand');
gleich(einwandU({ auszug: '2027-02-02' }), ['beginn'], 'Einzug vor dem Auszug');
gleich(einwandU({ anmeldung: '2027-01-04' }), ['anmeldung'], 'Anmeldung vor der Antwort auf die Abmeldung');
gleich(einwandU({ mitEinzug: false, anmeldung: '', beginn: '', LFN: '' }), [], 'ohne Einzug zählen dessen Angaben nicht');
gleich(einwandU({ EG: umzug.NB }), ['EG'], 'E/G und NB gleich');
gleich((() => { try { return F.werktag('', 1); } catch (e) { return e.message; } })(), 'Kein Datum: ', 'Werktag ohne Datum bricht ab');
const vorher = aend => P.neu(UMZUG, '202610', Object.assign({}, umzug, aend)).merkmale.egVorher;
gleich([vorher({ anmeldung: '2027-01-14' }), vorher({ anmeldung: '2027-01-15' }), vorher({ mitEinzug: false })], [false, true, true], 'Einzug bekannt, bevor der E/G angekündigt wird');
const endeU = P.fruehesEnde(P.neu(UMZUG, '202610', umzug));
gleich([endeU.von, endeU.bis, endeU.vorschlag], ['2027-01-12', '2027-01-31', '2027-01-18'], 'früheres Ende: ab zwei Werktagen, Vorschlag ist der Auszug');
const frE = P.frist(UMZUG, umzug, P.aktionZu(UMZUG, '55013'));
gleich([frE.fruehestens, frE.spaetestens].map(d => d.toISOString().slice(0, 16)), ['2027-01-14T23:00', '2027-01-15T12:00'], 'Ankündigung beim E/G: letzter Werktag vor dem Beginn, bis 13:00 Uhr');

// ---- Neuanlage: Antworttag, rückwirkender Beginn und Ankündigung beim E/G ----
const neu = (fall, aend) => { const l = Object.assign(P.beispiellage('202610', '2026-12-28', NEU, fall), aend); return P.neu(NEU, '202610', l); };
const einwandN = aend => P.pruefeLage(Object.assign(P.beispiellage('202610', '2026-12-28', NEU), aend), NEU, '202610').map(e => e.feld);
const tagVon = (l, pid) => F.deutsch(P.planzeit(NEU, P.stichtage(l), pid)).tag, fristVon = (l, pid) => P.frist(NEU, P.stichtage(l), P.aktionZu(NEU, pid));
gleich(['anmeldung', 'beginn', 'angelegt', 'inbetriebnahme'].map(k => neu('spaeter').lage[k]), ['2027-01-18', '2027-02-01', '2027-02-05', '2027-02-03'], 'Beispieltermine: später angelegt');
gleich([tagVon(neu('sofort'), '55602'), tagVon(neu('spaeter'), '55602'), tagVon(neu('nichtGefunden'), '55604')], ['2027-01-19', '2027-02-05', '2027-04-15'], 'Antwort: am nächsten Werktag, bei Anlage, am 60. Werktag');
gleich(tagVon(neu('spaeter', { angelegt: '2027-02-06' }), '55602'), '2027-02-08', 'am Samstag angelegt: Antwort am Montag');
gleich(fristVon(neu('nichtGefunden'), '55604').spaetestens.toISOString().slice(0, 16), '2027-04-15T22:00', 'Ablehnung bis 0 Uhr des 61. Werktags');
gleich([tagVon(neu('ohneLieferant'), '55013'), fristVon(neu('ohneLieferant'), '55014').spaetestens.toISOString().slice(0, 16)], ['2027-01-29', '2027-01-29T14:00'], 'E/G, Frist I: Antwort bis 15 Uhr am selben Tag');
const rueckN = neu('ohneLieferant', { angelegt: '2027-02-05', inbetriebnahme: '2027-02-03' });
gleich([tagVon(rueckN, '55013'), fristVon(rueckN, '55014').spaetestens.toISOString().slice(0, 16), P.planzeit(NEU, P.stichtage(rueckN), '55013_3').toISOString().slice(0, 16)],
  ['2027-02-05', '2027-02-08T14:00', '2027-02-08T14:30'], 'E/G, Frist II: Ankündigung bei Anlage, Antwort bis 15 Uhr des nächsten Werktags');
gleich(fristVon(rueckN, '55013').text, 'unverzüglich, der Beginn liegt nicht in der Zukunft', 'E/G, Frist II: Ankündigung unverzüglich');
gleich([neu('sofort'), neu('sofort', { anmeldung: '2027-01-28' }), neu('sofort', { anmeldung: '2027-01-29' })].map(l => l.merkmale.anmeldungRechtzeitig), [true, true, false], 'Neuanlage: Vorlauffrist zum voraussichtlichen Beginn');
gleich([einwandN({ mitAnmeldung: false, mitAnlage: false }), einwandN({ anmeldung: '2027-02-01' }), einwandN({ zaehler: 'A|B' }), einwandN({ NBN: '9900000000303' }), einwandN({ mitAnlage: false, angelegt: '', inbetriebnahme: '' }),
  einwandN({ mitAnmeldung: false, anmeldung: '', beginn: '', zaehler: '' })], [['mitAnlage'], ['anmeldung'], ['zaehler'], ['NB'], [], []], 'Neuanlage: Einwände');

// ---- Lieferende von NB an LF: Fristen je Grund, Antwort des LF, Einwände ----
const lagE = (fall, aend) => P.neu(ENDE, '202610', Object.assign(P.beispiellage('202610', '2026-12-29', ENDE, fall), aend));
const fristE = (l, pid) => { const f = P.frist(ENDE, P.stichtage(l), P.aktionZu(ENDE, pid)); return [f.fruehestens, f.spaetestens].map(d => d ? d.toISOString().slice(0, 16) : ''); };
const codeE = (fall, aend) => { const l = lagE(fall, aend); return P.pruefe(l, ENDE.aufgaben.find(a => a.id === 'antworten'), {}, true).code; };
const einwandE = (fall, aend) => P.pruefeLage(lagE(fall, aend).lage, ENDE, '202610').map(e => e.feld);
gleich(['ankuendigung', 'ende', 'ausbau', 'deaktivierung'].map(k => lagE('ermaechtigung').lage[k]), ['2027-02-03', '2027-03-01', '2027-02-26', '2027-01-22'], 'Beispieltermine: Zuordnungsermächtigung');
gleich(fristE(lagE('stilllegung'), '55007'), ['', '2027-02-25T23:00'], 'Stilllegung: bis zum Tag vor dem letzten Werktag vor dem Ende');
gleich(fristE(lagE('ermaechtigung'), '55007'), ['2027-01-31T23:00', '2027-02-05T23:00'], 'Deaktivierung in mehr als einem Monat: vom 1. bis zum 5. Werktag des letzten Monats');
gleich(fristE(lagE('ermaechtigung', { deaktivierung: '2027-02-01' }), '55007'), ['', '2027-02-02T23:00'], 'Deaktivierung in höchstens einem Monat: 1. Werktag nach der Meldung');
gleich([fristE(lagE('stilllegung'), '55008'), fristE(lagE('stilllegung'), '55007_3'), fristE(lagE('stilllegung'), '55611')],
  [['', '2027-02-18T04:00'], ['2027-02-18T04:00', '2027-02-18T05:00'], ['', '2027-02-18T06:00']], 'Antwort bis 5 Uhr, Beendigung bis 6 Uhr, MSB bis 7 Uhr');
gleich(P.frist(ENDE, lagE('stilllegung', { lfAktiv: false }).lage, P.aktionZu(ENDE, '55611')).text, 'unverzüglich', 'ohne LF: MSB unverzüglich');
gleich([codeE('stilllegung'), codeE('stilllegung', { ankuendigung: '2027-02-26' }), codeE('ermaechtigung', { ankuendigung: '2027-01-29' }), codeE('ermaechtigung', { ankuendigung: '2027-02-08' }), codeE('ermaechtigung', { ende: '2027-02-16' }), codeE('zeitreihentyp')],
  ['A10', 'A03', 'A03', 'A09', 'A05', 'A10'], 'E_0609: Codes aus den Terminen');
gleich([einwandE('stilllegungKuenftig', { lfzBeginn: '2027-02-15', msbzBeginn: '2027-02-15' }), einwandE('stilllegung', { ausbau: '2027-03-02' }), einwandE('ermaechtigung', { deaktivierung: '2027-02-04' }), einwandE('zeitreihentyp', { ankuendigung: '2027-03-01' }),
  einwandE('stilllegung', { EG: '', bilanzkreisEG: '', deaktivierung: '' }), einwandE('ermaechtigung', { ausbau: '', MSBZ: '' }), einwandE('zeitreihentyp', { EG: '9900000000202' })],
  [['lfzBeginn', 'msbzBeginn'], ['ausbau'], ['deaktivierung'], ['ankuendigung'], [], [], ['EG']], 'Lieferende: Einwände');

// ---- Lieferantenwechsel: Einwände ----
const A = LW, gut = P.beispiellage('202610', '2026-12-28', A), einwand = aend => P.pruefeLage(Object.assign({}, gut, aend), A, '202610').map(e => e.feld);
gleich(einwand({ anmeldung: '2027-02-01' }), ['anmeldung'], 'Anmeldung am Tag des Lieferbeginns');
const rechtzeitig = tag => P.neu(A, '202610', Object.assign({}, gut, { anmeldung: tag })).merkmale.anmeldungRechtzeitig;
gleich([rechtzeitig('2027-01-28'), rechtzeitig('2027-01-29')], [true, false], 'Vorlauffrist: letzter Tag und ein Tag danach');
const ende = P.fruehesEnde(P.neu(A, '202610', gut));
gleich([ende.von, ende.bis, ende.vorschlag], ['2027-01-19', '2027-01-31', '2027-01-22'], 'früheres Zuordnungsende');
gleich(einwand({ anmeldung: '2027-01-14' }), ['anmeldung'], 'Anmeldung vor der Antwort auf die Abmeldung');
gleich(einwand({ anmeldung: '2027-01-14', mitKuendigung: false }), [], 'ohne Kündigung ist derselbe Tag möglich');
gleich(einwand({ LFA: gut.LFN }), ['LFA'], 'LFA und LFN gleich');
gleich(einwand({ malo: '51238696782' }), ['malo'], 'Prüfziffer der Marktlokation');
gleich(einwand({ bilanzkreis: '11XMUSTER-LFN--9' }), ['bilanzkreis'], 'Prüfzeichen des Bilanzkreises');
gleich(einwand({ nachname: 'A|B' }), ['nachname'], 'Trennzeichen im Namen');
gleich(einwand({ beginn: '' }), ['beginn'], 'fehlendes Datum');
gleich(einwand({ beginn: '2026-07-01', anmeldung: '2026-06-15', kuendigung: '2026-06-10' }), ['beginn'], 'Termine außerhalb des Formatstands');

if (!process.env.KETTE_TZ || fehler) console.log(fehler ? `PROZESSKETTE-ABLAUF: ${fehler} von ${gesamt} FEHLER` : `PROZESSKETTE-ABLAUF: ALLE ${gesamt} TESTS OK`);
process.exit(fehler ? 1 : 0);
