// test_befund_ids.js — feste Befundkennungen (EG-…) und Prüfbericht-Export.
// Je Katalogeintrag ein Beispieltext im Wortlaut des Validators: Jeder Text muss
// genau seine Kennung bekommen (die Reihenfolge des Katalogs entscheidet bei
// Überschneidungen). Dazu: Kennungen eindeutig, Doku vollständig, CSV/JSON-Aufbau.
// Aufruf: node scripts/test_befund_ids.js
const fs = require('fs');
const path = require('path');
const V = require('../_engine/ahb-validator.js');
const B = require('../_engine/pruefbericht.js');

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };

const BEISPIELE = {
  R01: 'Unvollständiges Segment am Ende (fehlendes "\'"): "UNT+5+1"',
  R02: 'UNA weicht vom Standard "UNA:+.? \'" ab: "UNA:+,? \'"',
  R03: 'UNB DE0001/0002: erwartet UNOC:3, gefunden UNOB:2',
  R04: 'MP-ID Absender "99001": MP-IDs sind 13-stellig numerisch (Allg. Festlegungen Kap. 2.13).',
  R05: 'MP-ID Empfänger "4400321000005": GS1/GLN-Prüfziffer falsch (erwartet 4).',
  R06: 'UNB: unübliche Codevergabestelle "293" für Absender (14=GS1, 500=BDEW, 502=DVGW).',
  R07: 'UNB S004: Datum/Zeit erwartet als JJMMTT:HHMM, gefunden "2610:08"',
  R08: 'UNB DE0020: Datenaustauschreferenz fehlt.',
  R09: 'Kein UNB-Segment (Nutzdaten-Kopf) gefunden.',
  R10: 'UNZ DE0036: 2 gemeldet, aber 1 Nachricht(en) (UNH) enthalten.',
  R11: 'UNZ DE0020 "A1" ≠ UNB-Referenz "A2".',
  R12: 'Kein UNZ-Segment (Nutzdaten-Ende) gefunden.',
  R13: 'UNH ohne abschließendes UNT.',
  R14: 'UNH-Kennung "UTILMD:D:11A:UN:S2.1" ≠ erwartet "UTILMD:D:11A:UN:S2.2" (UTILMD 202610).',
  R15: 'UNT DE0074: 12 gemeldet, tatsächlich 14 Segmente (UNH bis UNT).',
  R16: 'UNT DE0062 "X" ≠ UNH-Referenz "Y".',
  R17: 'NAD+MS "9900000000001" ≠ UNB-Absender "9900000000002" (Allg. Festlegungen Kap. 2.13).',
  R18: 'NAD+MS: 2× in der Nachricht — laut Allg. Festlegungen genau einmal.',
  R19: 'Übertragungsdatei: UNG/UNE gefunden — die Segmente UNG..UNE finden im deutschen Energiemarkt keine Verwendung (Allg. Festlegungen Kap. 2.9 und 5).',
  R20: 'Übertragungsdatei mit verschiedenen Nachrichtentypen (UTILMD, MSCONS) — eine Übertragungsdatei enthält nur Nachrichten des gleichen Typs (Allg. Festlegungen Kap. 2.9).',
  R21: 'Übertragungsdatei mit 2 UTILMD-Nachrichten — eine UTILMD-Übertragungsdatei enthält genau eine UTILMD-Nachricht.',
  R22: 'UNB DE0026 (Anwendungsreferenz) "XX": laut AHB der Prüf-ID 13006 zulässig sind EM, VL.',
  R23: 'UNB DE0007 (Codevergabestelle Empfänger) "500": laut AHB der Prüf-ID 13007 zulässig sind 14, 502.',
  R24: 'NAD+MS DE3055 "332" passt nicht zur Codevergabestelle "500" des Absenders im UNB — dieselbe MP-ID, erwartet 293 (Allg. Festlegungen Kap. 2.13).',
  R25: 'MOA+12 "33": bei DOC+389 ist der Betrag aus MOA+9 ("33") mit (-1) multipliziert anzugeben.',
  C10: 'DE7111 "QQQ": kein Code der Codeliste der Zeitreihentypen.',
  C11: 'DE7111 "E12": kein zulässiger Code für ein netzbetreiberindividuelles Lastprofil — laut Codeliste …',
  A15: 'UCM: Fehlerebene falsch — DE0085 „12“ steht hier laut AHB nur bei Syntaxfehlern in UNH oder UNT ([2]/[3], DE0013).',
  R26: 'IDE+24 "A1": dieselbe Nummer steht schon im IDE+Z01 — laut MIG ist sie je Liste und Vorgang eindeutig.',
  M01: 'CCI DE7059 (Klassentyp): Wert "Z05" steht in Wiederholung 2, laut MIG gehört er in Wiederholung 1.',
  M02: 'RFF: Wert "Z13" steht an Komponente 2 von Element 1, laut MIG gehört er an Komponente 1.',
  M03: 'NAD+MS: Element 4 ist laut MIG bei diesem Qualifier nicht vorgesehen.',
  M04: 'NAD+Z09: Straße (C059) ist laut MIG bei diesem Qualifier nicht benutzt.',
  M05: 'NAD+Z09: Name — Komponente 6 übersteigt die im MIG vorgesehenen 5 Angaben.',
  M06: 'NAD+Z09: Name — DE3036 (Komponente 4) ist laut MIG nicht benutzt.',
  M07: 'NAD+Z09 DE3036 (Name): Wiederholung 1 ist leer, obwohl die Gruppe C080 belegt ist.',
  M08: 'DE3055 "293": laut MIG "Nicht benutzt".',
  M09: 'RFF+Z13: 2× in der Nachricht, laut MIG ist an dieser Stelle nur 1 Wiederholung vorgesehen.',
  M10: 'DE1154 "ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJ": länger als an..35.',
  S01: 'STS+7: Element 6 ("ZW4") — das MIG sieht hier nur 3 Statusanlass-Gruppe(n) vor.',
  S02: 'STS+7: Code "ZW4" steht in Element 3, gehört laut MIG aber als Transaktionsgrundergänzung in Element 4.',
  S03: 'STS+7: Code "ZZ9" ist in Element 4 (Transaktionsgrundergänzung) nicht vorgesehen.',
  S04: 'Antwortcode "A99" ist im EBD E_0401 (Prüfen) nicht vorgesehen. Zulässig: A01, A02.',
  S05: 'Antwortcode "A01" gehört im EBD E_0401 zum Cluster Ablehnung, die Prüf-ID ist eine Zustimmung.',
  S07: 'EBD-Verweis "E_0243" passt nicht zum Inhalt der Nachricht — laut AHB nur [492] Wenn MP-ID in NAD+MR (Nachrichtenempfänger) aus Sparte Strom. Danach möglich: E_0804.',
  S06: 'Antwortcode "A01" (im EBD E_0233: Cluster Ablehnung) passt hier nicht — laut AHB [48] nur Cluster Zustimmung. Zulässig: A03.',
  C01: 'NAD DE3207 "XX": kein Code der Codeliste europäischer Ländercodes.',
  C02: 'DE7140 fehlt, obwohl DE7143 "SRW" (OBIS-Kennzahl) angegeben ist.',
  C03: 'DE7140 "1-1:9.9.9": OBIS-Kennzahl nicht in der Codeliste 2.5c (ggf. gerätespezifisch zulässig).',
  C04: 'DE7140 "ABC": nicht in den hinterlegten Codelisten (Konfigurationen, Artikelnummern).',
  C05: 'DE7140 "9-99-9": Artikel-ID nicht in der Codeliste der Artikelnummern und Artikel-ID 5.6.',
  C06: 'DE7140 "X": kein Code der Codeliste der Verwendungszwecke (DE7143=Z16).',
  C07: 'DE7140 "9990001000764": bei Prüf-ID 31002 nicht zulässig — laut AHB [67] Codeliste der Artikelnummern und Artikel-ID 5.6, Kap. 2. Zulässig: 1-01-1-001, … (266 Codes).',
  C08: 'DE7140 "9990001000417": laut Codeliste befristet — in der GPKE nur für Zeiträume bis einschließlich 31.12.2022 anzuwenden.',
  C09: 'DE7140 "9990001 00005 3": enthält Leerzeichen — in der Nachricht steht der Code zusammengeschrieben: 9990001000053.',
  A01: 'PIA+5: Produktpaket — nicht in der Prüf-ID-Tabelle, belegt durch AHB Kap. 8.2.',
  A02: 'CCI+++ZA8: unter SEQ+Z27 (Erforderliches Messprodukt) sieht der AHB der Prüf-ID 55043 dieses Segment nicht vor.',
  A03: 'RFF+ZZZ: Qualifier ist im AHB der Prüf-ID 55001 nicht vorgesehen.',
  A04: 'Segment GIS ist im AHB der Prüf-ID 55001 nicht vorgesehen.',
  A05: 'RFF+Z13: Prüf-ID "55002" ≠ erkannte Prüf-ID "55001".',
  A06: 'DE9015 "Z99": laut AHB zulässig sind 7, E01.',
  A07: 'STS+7: Pflichtangabe DE9013 (Transaktionsgrundergänzung) fehlt (Prüf-ID 55017).',
  A08: 'DTM+92 — Bedingung erfüllt ([12] ∧ [13])',
  A09: 'DTM+93 — bedingtes Muss, abhängig von: [44] Wenn …',
  A11: 'NAD+Z09 (Kunde des Lieferanten) — die Segmentgruppe SG12 fehlt vollständig (AHB: Muss)',
  A12: 'RFF+AGO steht vor dem ersten ERC (SG2) — im AHB der Prüf-ID APERAK_Fehlermeldung nur in SG5 vorgesehen.',
  A13: 'RFF+Z08 zu ERC Z29: laut AHB nur bei ERC+Z16 vorgesehen ([8]).',
  A14: 'ERC Z29: Pflichtreferenz SG5 RFF+AGO fehlt (AHB der Prüf-ID APERAK_Fehlermeldung).',
  A16: 'Segmentgruppe SG30 steht ohne die übergeordnete Segmentgruppe SG29 in der Nachricht.',
  A17: 'Nach diesem Segment fehlt RFF+Z46 (Referenz auf Zeitraum.ID): laut AHB in jeder Wiederholung der Segmentgruppe SG12 Muss.',
  Z01: 'DTM: Wert "2026123123" passt nicht zum Formatcode 303 (CCYYMMDDHHMM+00, UTC).',
  Z02: 'DTM: Format 303 verlangt UTC-Angabe mit Suffix "+00".',
  Z03: 'DTM+93: Zeitpunkt muss der Strom-Tagesbeginn 00:00 Uhr deutscher Zeit sein [UB1] — …',
  Z04: 'DTM+Z10: Wert muss identisch mit DTM+157 des Vorgangs sein [88] — angegeben 1, DTM+157 2.',
};

const ids = V.BEFUND_KATALOG.map(k => k[0]);
ok(new Set(ids).size === ids.length, `Kennungen eindeutig (${ids.length})`);
for (const id of ids) {
  const text = BEISPIELE[id];
  if (!text) { ok(false, `Beispieltext für ${id} fehlt`); continue; }
  const ist = V.befundId(text).id;
  ok(ist === 'EG-' + id, `${id}: ${ist}`);
}
ok(V.befundId('DTM+137', 'fehlendeMuss').id === 'EG-A10', 'fehlendes Muss-Segment -> EG-A10');
ok(V.befundId('QTY+Z09 (Vorjahresverbrauch) — die Segmentgruppe SG9 fehlt vollständig (AHB: Muss)', 'fehlendeMuss').id === 'EG-A11',
   'ganz fehlende Muss-Gruppe -> EG-A11');
ok(V.befundId('etwas ganz anderes').id === 'EG-X00', 'unbekannter Text -> EG-X00');

// Übertragungsdatei (Allg. Festlegungen Kap. 2.9/5): UNG/UNE, gemischte Typen, mehrere UTILMD
{
  const u = "UNA:+.? 'UNB+UNOC:3+9900000000001:500+9900000000002:500+260801:0800+R1'";
  const m = (r, typ) => `UNH+${r}+${typ}:D:11A:UN:S2.2'BGM+E01+X'UNT+3+${r}'`;
  const ids = txt => V.dateiBefunde(V.parse(txt)).map(x => V.befundId(x).id).join(',');
  ok(ids(u + "UNG+UTILMD+A+B+260801:0800+1+UN+D:11A'" + m('M1', 'UTILMD') + "UNE+1+1'UNZ+1+R1'") === 'EG-R19',
     'Datei mit UNG/UNE -> EG-R19');
  ok(ids(u + m('M1', 'UTILMD') + m('M2', 'MSCONS') + "UNZ+2+R1'") === 'EG-R20', 'gemischte Nachrichtentypen -> EG-R20');
  ok(ids(u + m('M1', 'UTILMD') + m('M2', 'UTILMD') + "UNZ+2+R1'") === 'EG-R21', 'zwei UTILMD-Nachrichten -> EG-R21');
  ok(ids(u + m('M1', 'INVOIC') + m('M2', 'INVOIC') + "UNZ+2+R1'") === '', 'zwei INVOIC (Sammelrechnung) -> kein Befund');
}

// Doku vollständig: jede Kennung steht in docs/BEFUNDKENNUNGEN.md
const doku = fs.readFileSync(path.join(__dirname, '..', 'docs', 'BEFUNDKENNUNGEN.md'), 'utf8');
const fehlt = ids.map(i => 'EG-' + i).concat(['EG-A10', 'EG-X00', 'EG-R00']).filter(i => !doku.includes('`' + i + '`'));
ok(!fehlt.length, 'docs/BEFUNDKENNUNGEN.md führt alle Kennungen' + (fehlt.length ? ': fehlt ' + fehlt.join(', ') : ''));
// … und ist genau die aus dem Katalog erzeugte Fassung (keine Handpflege, die abdriftet)
ok(require('child_process').spawnSync(process.execPath,
   [path.join(__dirname, 'baue_befundkennungen.js'), '--pruefen']).status === 0,
   'docs/BEFUNDKENNUNGEN.md entspricht baue_befundkennungen.js');

// Prüfbericht: CSV und JSON aus einem Ergebnis
const res = { global: { meldungen: ['UNH ohne abschließendes UNT.'], hinweise: [] },
  zeilen: [{ index: 3, raw: "DTM+93:202612311230?+00:303'", meldungen: [BEISPIELE.Z03], hinweise: [] }],
  fehlendeMuss: ['BGM'], bedingteMuss: [] };
const berichte = [{ label: 'Nachricht 1', format: 'UTILMD Strom', pruefi: '55001', stand: '202610', res },
                  { label: 'Nachricht 2', fehler: 'UNH-Typ unbekannt', res: null }];
const csv = B.alsCsv(berichte, V.befundListe);
const zeilen = csv.replace(/^﻿/, '').trim().split('\r\n');
ok(csv.charCodeAt(0) === 0xFEFF, 'CSV mit BOM (Umlaute in Excel)');
ok(zeilen[0].startsWith('Nachricht;Format;Prüf-ID;Formatstand;Kennung;'), 'CSV-Kopfzeile');
ok(zeilen.length === 5, `CSV: Kopf + 4 Befunde (${zeilen.length})`);
ok(zeilen.some(z => /;EG-Z03;Tagesgrenze verletzt;Fehler;4;/.test(z)), 'CSV: Z03 mit Segment-Nr. 4');
ok(zeilen.some(z => /;EG-A10;Muss-Segment fehlt;/.test(z)), 'CSV: fehlendes Muss-Segment');
ok(zeilen.some(z => /^Nachricht 2;.*;EG-R00;/.test(z)), 'CSV: nicht erkannte Nachricht');
ok(zeilen.some(z => /"DTM\+93:202612311230\?\+00:303'"/.test(z) || /DTM\+93:202612311230\?\+00:303'/.test(z)), 'CSV: Rohsegment enthalten');
const json = JSON.parse(B.alsJson(berichte, V.befundListe, '2026-12-06T12:00:00Z'));
ok(json.befunde.length === 4 && json.befunde[0].id === 'EG-R13', 'JSON: 4 Befunde, erster EG-R13');
ok(B.dateiname([{ pruefi: '55001' }], 'csv', new Date(2026, 11, 6, 9, 5)) === 'Pruefbericht_55001_20261206_0905.csv',
   'Dateiname Pruefbericht_<Prüf-ID>_<Datum>_<Zeit>');

console.log(`\n${fails === 0 ? 'ALLE TESTS OK' : fails + ' FEHLER'}`);
process.exit(fails ? 1 : 0);
