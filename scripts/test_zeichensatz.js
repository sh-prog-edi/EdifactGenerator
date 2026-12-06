// test_zeichensatz.js — Regression: Wandlung der Nachricht nach ISO 8859-1 beim Speichern
// (UNB DE0001 = UNOC). Ohne Browser; die Browser-Stufen stehen in test_nachricht_speichern.js.
//
// EDIFACT kennt zwei Steuerzeichen, die in Daten nur freigestellt vorkommen dürfen:
// „?" (Freistellungszeichen) und „'" (Segmentende). Die Wandlung darf keines davon roh
// erzeugen — sonst verschiebt sich die Nachricht, ohne dass es im Editor auffällt.
// Aufruf: node scripts/test_zeichensatz.js
const path = require('path');
const S = require(path.join(__dirname, '..', '_engine/nachricht-speichern.js'));

let fails = 0;
const ok = (b, t) => { console.log((b ? '  OK  ' : ' FAIL ') + t); if (!b) fails++; };
const latin1 = s => Buffer.from(S.alsLatin1(s)).toString('latin1');

ok(latin1('FTX+ABO+++Begründung')[14] === 'ü' && S.alsLatin1('ü')[0] === 0xFC, 'Umlaut als Latin-1-Byte (0xFC)');
ok(!latin1('Zeichen 中').includes('?'), 'unbekanntes Zeichen wird nicht zu „?"');
ok(latin1('Zeichen 中') === 'Zeichen -', 'unbekanntes Zeichen wird zu „-"');
ok(latin1('a – b … c') === 'a - b ... c', 'Gedankenstrich und Auslassung als ASCII');

// Typografischer Apostroph in einem Freitext: muss freigestellt ankommen.
const roh = "FTX+ACB+++Müller’s Anschluss'UNT+5+1'";
const aus = latin1(roh);
ok(aus === "FTX+ACB+++Müller?'s Anschluss'UNT+5+1'", '„’" wird zu „?\'" (freigestellter Apostroph)');
// Zählung der Segmentenden: rohe „'" (nicht hinter „?")
const enden = s => (s.match(/(^|[^?])'/g) || []).length;
ok(enden(aus) === 2, 'Segmentzahl bleibt 2 (kein zusätzliches Segmentende)');
ok(latin1('‘x‚') === "?'x?'", '„‘" und „‚" ebenfalls freigestellt');
ok(latin1('“x„”') === '"x""', 'typografische Anführungszeichen als „"" (kein Steuerzeichen)');

console.log(`\n${fails === 0 ? 'ALLE TESTS OK' : fails + ' FEHLER'}`);
process.exit(fails ? 1 : 0);
