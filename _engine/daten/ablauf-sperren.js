// ablauf-sperren.js - Ablauf „Sperren und Entsperren Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau und
// Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 2, Kap. 3.5 (Unterbrechung und Wiederherstellung der
// Anschlussnutzung auf Anweisung des LF, Stornierung, Wiederherstellung bei Lieferbeginn).
//
// `vorgang` nennt den Anlass: Sperrauftrag des LF, Entsperrauftrag des LF oder Lieferbeginn an einer gesperrten Marktlokation.
//   - Haken: termingebundener Auftrag (12 statt 6 Werktage Vorlauf), generelle Zustimmung des MSB, Mitwirkung des MSB beim
//     Entsperren, Stornierung vor der Ausführung, Entsperrauftrag nach der Sperrung, Ergebnis auch an den ÜNB.
//   - 21039 geht an bis zu drei Empfänger; „21039_2“ usw. sind dieselbe Prüf-ID an einen anderen Empfänger oder in einem anderen SD.
var ablaufSperren = (function (L) {
  "use strict";
  var GRUND = "Bitte den Grund hier beschreiben.";
  var NICHT_SP = ["!sperren", "Es geht nicht um eine Sperrung."], ABGELEHNT = ["!zugestimmt", "Der NB hat den Sperrauftrag abgelehnt."], STORNIERT = ["stornoBestaetigt", "Der Auftrag ist storniert."];
  var MSB_NEIN = ["!sperrungFrei", "Der MSB hat die Sperrung abgelehnt."], KEINE_ENTSP = ["!entsperrung", "Der LF gibt keinen Entsperrauftrag."], ENT_NEIN = ["!entsperrZugestimmt", "Der NB hat den Entsperrauftrag abgelehnt."];
  var OHNE_UENB = "Für den ÜNB nicht relevant.", KEIN_STORNO = ["!storno", "Der LF storniert den Auftrag nicht."], KEIN_LB = ["!lieferbeginn", "Es geht nicht um einen Lieferbeginn."];
  var AUFTRAG = "spätestens 1. Werktag nach dem Abschluss des Auftrags";
  var aktionen = [
    { teil: "U", nr: "1", titel: "Sperrauftrag", von: "LFN", an: "NB", pids: ["17115"], wenn: "sperren", ohne: NICHT_SP[1], hinweis: "Mit dem frühestmöglichen oder dem vom Gerichtsvollzieher vorgegebenen Sperrtermin." },
    { teil: "U", nr: "2", titel: "Antwort auf Sperrauftrag", von: "NB", an: "LFN", pids: ["19116", "19117"], wenn: "sperren", ohne: NICHT_SP[1], frist: { art: "ÜT", nach: "17115", wt: 1 } },
    { teil: "U", nr: "3", titel: "Anfrage", von: "NB", an: "MSB", pids: ["17116"], wenn: ["sperren", "zugestimmt", "!msbGenerell"], ohne: [NICHT_SP, ["msbGenerell", "Der MSB hat dem Sperren und Entsperren generell zugestimmt."], ABGELEHNT[1]], frist: { art: "ÜT", vor: "ausfuehrung", wt: 3 } },
    { teil: "U", nr: "4", titel: "Antwort auf Anfrage", von: "MSB", an: "NB", pids: ["19118", "19119"], wenn: ["sperren", "zugestimmt", "!msbGenerell", "msbAntwortet"], ohne: [NICHT_SP, ["msbGenerell", "Der MSB hat dem Sperren und Entsperren generell zugestimmt."], ABGELEHNT, "Der MSB antwortet nicht. Das gilt als Zustimmung."], frist: { art: "ÜT", nach: "17116", wt: 3 } },
    { teil: "U", nr: "5", titel: "Ergebnis des Sperrauftrags", von: "NB", an: "LFN", pids: ["21039", "21039_4"], wenn: ["sperren", "zugestimmt", "~stornoBestaetigt"], ohne: [NICHT_SP, STORNIERT, ABGELEHNT[1]], fristText: AUFTRAG, hinweis: "Auch dann, wenn der MSB die Sperrung abgelehnt hat (E_0501)." },
    { teil: "U", nr: "6", titel: "Ergebnis des Sperrauftrags", von: "NB", an: "MSB", pids: ["21039_2"], wenn: "gesperrt", ohne: [NICHT_SP, "Nur nach einer erfolgreichen Sperrung."], fristText: "parallel zu Nr. 5" },
    { teil: "U", nr: "7", titel: "Ergebnis des Sperrauftrags", von: "NB", an: "UENB", pids: ["21039_3"], wenn: ["gesperrt", "uenb"], ohne: [NICHT_SP, ["!gesperrt", "Nur nach einer erfolgreichen Sperrung."], OHNE_UENB], fristText: "parallel zu Nr. 5" },
    { teil: "U", nr: "8", titel: "ref Übermittlung von Zählerständen vom NB", von: "NB", ref: true, pids: [], wenn: "gesperrt", ohne: [NICHT_SP, "Nur nach einer erfolgreichen Sperrung."], hinweis: "Bei Zählern ohne Lastgang, wenn der MSB nicht dabei war." },
    { teil: "U", nr: "9", titel: "ref Abrechnung einer sonstigen Leistung", von: "NB", ref: true, pids: [], wenn: ["sperren", "zugestimmt"], ohne: [NICHT_SP, ABGELEHNT[1]], hinweis: "Auch für erfolglose Versuche und bis zur Stornierung angefallene Kosten." },
    { teil: "W", nr: "1", titel: "Entsperrauftrag", von: "LFN", an: "NB", pids: ["17117"], wenn: "entsperrung", ohne: KEINE_ENTSP[1], fristText: "unverzüglich" },
    { teil: "W", nr: "2", titel: "Antwort auf Entsperrauftrag", von: "NB", an: "LFN", pids: ["19116_2", "19117_2"], wenn: "entsperrung", ohne: KEINE_ENTSP[1], frist: { art: "ÜT", nach: "17117", wt: 1 } },
    { teil: "W", nr: "3", titel: "Information über Entsperrauftrag", von: "NB", an: "MSB", pids: ["21040"], wenn: ["entsperrung", "entsperrZugestimmt", "mitwirkt"], ohne: [KEINE_ENTSP, ENT_NEIN, "Der NB entsperrt ohne den MSB."], fristText: "parallel zu Nr. 2" },
    { teil: "W", nr: "4", titel: "Ergebnis des Entsperrauftrags", von: "NB", an: "LFN", pids: ["21039_5"], wenn: "entsperrLauf", ohne: [KEINE_ENTSP, ENT_NEIN, STORNIERT[1]], fristText: AUFTRAG },
    { teil: "W", nr: "5", titel: "Ergebnis des Entsperrauftrags", von: "NB", an: "MSB", pids: ["21039_6"], wenn: ["entsperrLauf", "entsperrt"], ohne: [KEINE_ENTSP, "Nur nach einer erfolgreichen Entsperrung."], fristText: "parallel zu Nr. 4" },
    { teil: "W", nr: "6", titel: "Ergebnis des Entsperrauftrags", von: "NB", an: "UENB", pids: ["21039_7"], wenn: ["entsperrLauf", "entsperrt", "uenb"], ohne: [KEINE_ENTSP, ["!uenb", OHNE_UENB], "Nur nach einer erfolgreichen Entsperrung."], fristText: "parallel zu Nr. 4" },
    { teil: "T", nr: "1", titel: "Stornierung", von: "LFN", an: "NB", pids: ["39000"], wenn: "stornoLauf", ohne: [KEIN_STORNO, "Es gibt keinen laufenden Auftrag mehr."], fristText: "unverzüglich, wenn der Grund entfallen ist" },
    { teil: "T", nr: "2", titel: "Antwort auf Stornierung", von: "NB", an: "LFN", pids: ["19128", "19129"], wenn: "stornoLauf", ohne: [KEIN_STORNO, "Es gibt keinen laufenden Auftrag mehr."], frist: { art: "ÜT", nach: "39000", wt: 1 } },
    { teil: "T", nr: "3", titel: "Weiterleitung der Stornierung", von: "NB", an: "MSB", pids: ["39001"], wenn: ["stornoLauf", "stornoBestaetigt", "msbEingebunden"], ohne: [KEIN_STORNO, ["!stornoLauf", "Es gibt keinen laufenden Auftrag mehr."], ["!msbEingebunden", "Der MSB war nicht eingebunden."], "Der NB hat die Stornierung abgelehnt."], fristText: "unverzüglich" },
    { teil: "B", nr: "1", titel: "Information über Entsperrauftrag", von: "NB", an: "MSB", pids: ["21040_2"], wenn: ["lieferbeginn", "mitwirkt"], ohne: [KEIN_LB, "Der NB entsperrt ohne den MSB."], fristText: "unverzüglich", hinweis: "Erster Versuch zum Zuordnungsbeginn des LFN oder am nächsten Werktag." },
    { teil: "B", nr: "2", titel: "Ergebnis des Entsperrauftrags", von: "NB", an: "MSB", pids: ["21039_8"], wenn: ["lieferbeginn", "entsperrt"], ohne: [KEIN_LB, "Nur nach einer erfolgreichen Entsperrung."], fristText: AUFTRAG },
    { teil: "B", nr: "3", titel: "Ergebnis des Entsperrauftrags", von: "NB", an: "UENB", pids: ["21039_9"], wenn: ["lieferbeginn", "entsperrt", "uenb"], ohne: [KEIN_LB, ["!uenb", OHNE_UENB], "Nur nach einer erfolgreichen Entsperrung."], fristText: "parallel zu Nr. 2" }
  ];

  // ---- Aufgaben ----
  // Erfolg geht an MSB und, wenn relevant, ÜNB, ein Fehlschlag nur an den LF
  var erfolg = function (codes, pids, setzt) { return [{ id: "ja", text: "Ergebnis melden", wenn: "!uenb", codes: codes, nachrichten: pids.slice(0, -1), setzt: setzt }, { id: "jaUenb", text: "Ergebnis melden, auch dem ÜNB", wenn: "uenb", codes: codes, nachrichten: pids, setzt: setzt }]; };
  var antwort = function (ja, nein, jaCodes, neinCodes, setztJa, setztNein, bemerkung) { return [
    { id: "ja", text: "Zustimmen", codes: jaCodes, nachrichten: [ja], bemerkung: bemerkung.ja, setzt: setztJa }, { id: "nein", text: "Ablehnen", codes: neinCodes, nachrichten: [nein], bemerkung: bemerkung.nein, setzt: setztNein }]; };
  var aufgaben = [
    { id: "auftrag", rolle: "LFN", wenn: "sperren", titel: "Sperrung beauftragen", hinweis: "Der LF kündigt die Sperrung dem Kunden selbst an.", optionen: [{ id: "senden", text: "Sperrauftrag senden", nachrichten: ["17115"] }] },
    { id: "auftragPruefen", rolle: "NB", wenn: "sperren", titel: "Sperrauftrag prüfen", auf: "17115", baeume: [{ ebd: "E_0470" }], optionen: antwort("19116", "19117", ["A08", "A09"], ["A01", "A02", "A03", "A04", "A05", "A06", "A07", "A10", "A11", "A12", "A99"], { zugestimmt: true }, { zugestimmt: false },
      { ja: { A09: "Dachständersperrung, Abrechnung bilateral, etwa 250 bis 400 EUR netto." }, nein: { A05: GRUND, A99: GRUND } }) },
    { id: "anfragen", rolle: "NB", wenn: ["zugestimmt", "!msbGenerell"], titel: "Zustimmung des MSB einholen", hinweis: "Die Zustimmung gilt für das Sperren und das spätere Entsperren.", optionen: [{ id: "senden", text: "Anfrage senden", nachrichten: ["17116"] }] },
    { id: "anfragePruefen", rolle: "MSB", wenn: ["zugestimmt", "!msbGenerell"], titel: "Anfrage zur Sperrung prüfen", auf: "17116", baeume: [{ ebd: "E_0488" }], optionen: [
      { id: "mit", text: "Zustimmen, MSB wirkt mit", codes: ["A04"], nachrichten: ["19118"], setzt: { msbAntwortet: true, msbZustimmung: true, msbMitwirkung: true } },
      { id: "ohne", text: "Zustimmen, NB handelt allein", codes: ["A05"], nachrichten: ["19118"], setzt: { msbAntwortet: true, msbZustimmung: true, msbMitwirkung: false } },
      { id: "nein", text: "Ablehnen", codes: ["A02", "A03"], nachrichten: ["19119"], bemerkung: { A02: "Lebenserhaltendes medizinisches Gerät am Zähler gemeldet.", A03: "Trennvorrichtung am Zähler defekt." }, setzt: { msbAntwortet: true, msbZustimmung: false } },
      { id: "schweigt", text: "Nicht antworten", nachrichten: [], setzt: { msbAntwortet: false, msbZustimmung: true, msbMitwirkung: false } }] },
    { id: "ablehnungPruefen", rolle: "NB", wenn: ["zugestimmt", "!msbGenerell", "!msbZustimmung"], titel: "Ablehnung des MSB prüfen", auf: "19119", baeume: [{ ebd: "E_0501" }], hinweis: "Bei Bedarf klären NB und MSB den Fall vorher miteinander.", optionen: [
      { id: "folgt", text: "Dem LF absagen", codes: ["A01"], nachrichten: ["21039_4"], bemerkung: { A01: "Der MSB hat die Sperrung abgelehnt: Verhinderungsgrund oder technischer Grund." }, setzt: { nbFolgtMsb: true } }, { id: "sperrt", text: "Trotzdem sperren", codes: [""], nachrichten: [], setzt: { nbFolgtMsb: false, msbMitwirkung: false } }] },
    { id: "entsperrAuftrag", rolle: "LFN", wenn: "entsperren", titel: "Entsperrung beauftragen", optionen: [{ id: "senden", text: "Entsperrauftrag senden", nachrichten: ["17117"] }] },
    { id: "entsperrPruefen", rolle: "NB", wenn: "entsperren", titel: "Entsperrauftrag prüfen", auf: "17117", baeume: [{ ebd: "E_0497" }], optionen: [] },
    { id: "stornieren", rolle: "LFN", wenn: "stornoLauf", titel: "Auftrag stornieren", hinweis: "Der Grund ist entfallen, etwa weil der Kunde gezahlt hat.", optionen: [{ id: "senden", text: "Stornierung senden", nachrichten: ["39000"] }] },
    { id: "stornoPruefen", rolle: "NB", wenn: "stornoLauf", titel: "Stornierung prüfen", auf: "39000", baeume: [{ ebd: "E_0468" }], optionen: [
      { id: "ja", text: "Stornierung bestätigen", wenn: "!msbEingebunden", codes: ["A01", "A03", "A04"], nachrichten: ["19128"], setzt: { stornoBestaetigt: true } }, { id: "jaMsb", text: "Bestätigen und an den MSB weiterleiten", wenn: "msbEingebunden", codes: ["A01", "A03", "A04"], nachrichten: ["19128", "39001"], setzt: { stornoBestaetigt: true } },
      { id: "nein", text: "Stornierung ablehnen", codes: ["A02", "A05"], nachrichten: ["19129"], setzt: { stornoBestaetigt: false } }] },
    { id: "sperrErgebnis", rolle: "NB", wenn: "sperrLauf", titel: "Sperrung vor Ort durchführen", baeume: [{ ebd: "E_0472" }], hinweis: "Je Auftrag sind bis zu zwei Versuche üblich. Gemeldet wird das Ergebnis des letzten.", optionen: erfolg(["A07"], ["21039", "21039_2", "21039_3"], { sperrErfolg: true }).concat([
      { id: "nein", text: "Gescheitert, dem LF melden", codes: ["A01", "A02", "A03", "A04", "A05", "A06", "A08"], nachrichten: ["21039"], bemerkung: { A04: "Lebenserhaltendes medizinisches Gerät in Betrieb.", A05: "Zähler vor Ort nicht zugänglich.", A06: "Eine weitere Marktlokation wäre betroffen." }, setzt: { sperrErfolg: false } }]) },
    { id: "entsperrAuftragDanach", rolle: "LFN", wenn: ["danach", "gesperrt"], titel: "Entsperrung beauftragen", hinweis: "Der Kunde hat gezahlt, die Marktlokation soll wieder ans Netz.", optionen: [{ id: "senden", text: "Entsperrauftrag senden", nachrichten: ["17117"] }] },
    { id: "entsperrPruefenDanach", rolle: "NB", wenn: ["danach", "gesperrt"], titel: "Entsperrauftrag prüfen", auf: "17117", baeume: [{ ebd: "E_0497" }], optionen: [] },
    { id: "entsperrErgebnis", rolle: "NB", wenn: "entsperrLauf", titel: "Entsperrung vor Ort durchführen", baeume: [{ ebd: "E_0499" }], optionen: erfolg(["A01"], ["21039_5", "21039_6", "21039_7"], { entsperrt: true }).concat([
      { id: "nein", text: "Gescheitert, dem LF melden", codes: ["A02"], nachrichten: ["21039_5"], bemerkung: { A02: "Kein Zutritt zur Marktlokation, Kontaktkarte hinterlassen." }, setzt: { entsperrt: false } }]) },
    { id: "informieren", rolle: "NB", wenn: ["lieferbeginn", "mitwirkt"], titel: "Dem MSB die Entsperrung ankündigen", hinweis: "Die Anmeldung des LFN betrifft eine gesperrte Marktlokation.", optionen: [{ id: "senden", text: "Information senden", nachrichten: ["21040_2"] }] },
    { id: "lieferbeginnErgebnis", rolle: "NB", wenn: "lieferbeginn", titel: "Entsperrung zum Lieferbeginn durchführen", baeume: [{ ebd: "E_0487" }], optionen: erfolg(["A01"], ["21039_8", "21039_9"], { entsperrt: true }).concat([
      { id: "nein", text: "Gescheitert, bilateral klären", codes: [""], nachrichten: [], setzt: { entsperrt: false } }]) }
  ];
  // Der Entsperrauftrag steht für sich oder folgt auf die Sperrung; geprüft wird er gleich
  aufgaben.filter(function (a) { return /^entsperrPruefen/.test(a.id); }).forEach(function (a) {
    a.optionen = [{ id: "ja", text: "Zustimmen", wenn: "!mitwirkt", codes: ["A03"], nachrichten: ["19116_2"], setzt: { entsperrZugestimmt: true } }, { id: "jaMsb", text: "Zustimmen und den MSB informieren", wenn: "mitwirkt", codes: ["A03"], nachrichten: ["19116_2", "21040"], setzt: { entsperrZugestimmt: true } },
      { id: "nein", text: "Ablehnen", codes: ["A01", "A04", "A05", "A06", "A99"], nachrichten: ["19117_2"], bemerkung: { A99: GRUND }, setzt: { entsperrZugestimmt: false } }];
  });

  // ---- Nachrichten ----
  var OHNE_PREIS = [["CUX+2", "6347", "-"]];   // die Preisspanne ist freiwillig, der Text der Zustimmung nennt sie
  var AJT = "Einzelheiten zu einer Anpassung/Änderung";
  var orders = function (zeit, von, an, bgm, felder, bei) { return { format: "ORDERS", von: von, an: an, zeit: zeit, felder: [["BGM+" + bgm, "1001", "=" + bgm], ["LOC+172", "3225", "malo"]].concat(felder), felderBei: bei || [] }; };
  var treffpunkt = [["NAD+Z24", "3042", "strasse"], ["NAD+Z24", "3164", "ort"], ["NAD+Z24", "3251", "plz"], ["NAD+Z24", "3207", "=DE"]];
  var ordrsp = function (zeit, von, an, bezug, bgm, feld, bei) { return { format: "ORDRSP", von: von, an: an, zeit: zeit, bezug: bezug, bezugFeld: feld || "RFF+ON", felder: [["BGM+Z51", "1001", bgm], ["AJT", "1082", "ebd", "", AJT], ["AJT", "4465", "antwortcode", "", AJT]], felderBei: bei || [] }; };
  var ordchg = function (zeit, an, bezug) { return { format: "ORDCHG", von: an === "NB" ? "LFN" : "NB", an: an, zeit: zeit, bezug: bezug, bezugFeld: "RFF+ON", felder: [["BGM+Z51", "1001", "stornoArt"], ["BGM+Z51", "1225", "=1"]] }; };
  var text = function (codes) { return [{ codes: codes, felder: [["FTX+AAP", "4440", "bemerkung"]] }]; };
  // Auftragsstatus: q = Z37 Sperren oder Z38 Entsperren; `gut` Codes für Erfolg
  var status = function (an, zeit, q, gut, tag, mitText) {
    var weg = q === "Z37" ? "Z38" : "Z37", stand = function (c, w) { return { codes: c, felder: [["STS+" + q, "4405", "=" + w]] }; };
    return { format: "IFTSTA", von: "NB", an: an, zeit: zeit, felder: [["LOC+172", "3225", "malo"], ["STS+" + q, "9013", "antwortcode"], ["STS+" + q, "1131", "ebd"], ["STS+" + weg, "9013", "-"]].concat(["Z37", "Z38"].reduce(function (r, x) { return r.concat([["GID", "1496", "-", "STS+" + x, "Sendungspositionseinzelheiten"], ["FTX+ACB", "4440", "-", "STS+" + x]]); }, [])),
      felderBei: [{ codes: gut, felder: [["STS+" + q, "4405", "=Z14"], ["DTM+293", "2380", tag, "STS+" + q]] }].concat(mitText ? [stand(mitText.nein, mitText.wert), { codes: mitText.text, felder: [["GID", "1496", "=1", "STS+" + q, "Sendungspositionseinzelheiten"], ["FTX+ACB", "4440", "bemerkung", "STS+" + q]] }] : []) }; };
  var nachrichten = {
    "17115": orders(["A", 0, "10:00"], "LFN", "NB", "Z51", [], [{ wenn: "termingebunden", felder: [["DTM+203", "2380", "terminUhr"]].concat(treffpunkt) }, { wenn: "!termingebunden", felder: [["DTM+469", "2380", "termin"]] }]),
    "19116": ordrsp(["A", 1, "10:00"], "NB", "LFN", "17115", "=Z51", null, [{ felder: OHNE_PREIS }, { codes: ["A09"], felder: [["LIN", "1082", "=1", "", "Positionsdaten"], ["FTX+ABO", "4440", "bemerkung"]] }]),
    "19117": ordrsp(["A", 1, "10:00"], "NB", "LFN", "17115", "=Z51", null, text(["A05", "A99"])),
    "17116": orders(["A", 1, "11:00"], "NB", "MSB", "Z51", [["DTM+203", "2380", "ausfuehrungUhr"]]),
    "19118": ordrsp(["A", 3, "10:00"], "MSB", "NB", "17116", "=Z51"),
    "19119": ordrsp(["A", 3, "10:00"], "MSB", "NB", "17116", "=Z51", null, text(["A02", "A03"])),
    "21039_4": status("LFN", ["A", 4, "10:00"], "Z37", [], "ausfuehrungTag", { nein: ["A01"], wert: "Z32", text: ["A01"] }),
    "39000": ordchg(["S", 0, "13:00"], "NB", ["17115", "17117"]),
    "19128": ordrsp(["S", 0, "15:00"], "NB", "LFN", "39000", "stornoArt", "RFF+ACW"),
    "19129": ordrsp(["S", 0, "15:00"], "NB", "LFN", "39000", "stornoArt", "RFF+ACW"),
    "39001": Object.assign(ordchg(["S", 0, "15:05"], "MSB", ["17116", "21040"]), { felderBei: [{ wenn: "entsperren", felder: [["RFF+TN", "1154", "=1"]] }] }),   // Vorgangsnummer aus CNI der 21040
    "21039": status("LFN", ["T", 0, "16:00"], "Z37", ["A07"], "ausfuehrungTag", { nein: ["A01", "A02", "A03", "A04", "A05", "A06", "A08"], wert: "Z13", text: ["A04", "A05", "A06"] }),
    "21039_2": status("MSB", ["T", 0, "16:05"], "Z37", ["A07"], "ausfuehrungTag"),
    "21039_3": status("UENB", ["T", 0, "16:10"], "Z37", ["A07"], "ausfuehrungTag"),
    "17117": orders(["E", 0, "10:00"], "LFN", "NB", "Z52", [["IMD+Z53", "7081", "arbeitszeit"]]),
    "19116_2": ordrsp(["E", 1, "10:00"], "NB", "LFN", "17117", "=Z52", null, [{ felder: OHNE_PREIS }]),
    "19117_2": ordrsp(["E", 1, "10:00"], "NB", "LFN", "17117", "=Z52", null, text(["A99"])),
    "21040": { format: "IFTSTA", von: "NB", an: "MSB", zeit: ["E", 1, "10:05"], felder: [["LOC+172", "3225", "malo"], ["DTM+293", "2380", "entsperrUhr"]] },
    "21039_5": status("LFN", ["E", 2, "16:00"], "Z38", ["A01"], "entsperrUhr", { nein: ["A02"], wert: "Z13", text: ["A02"] }),
    "21039_6": status("MSB", ["E", 2, "16:05"], "Z38", ["A01"], "entsperrUhr"),
    "21039_7": status("UENB", ["E", 2, "16:10"], "Z38", ["A01"], "entsperrUhr"),
    "21040_2": { format: "IFTSTA", von: "NB", an: "MSB", zeit: ["V", -2, "10:00"], felder: [["LOC+172", "3225", "malo"], ["DTM+293", "2380", "versuchUhr"]] },
    "21039_8": status("MSB", ["V", 0, "16:00"], "Z38", ["A01"], "versuchUhr"),
    "21039_9": status("UENB", ["V", 0, "16:05"], "Z38", ["A01"], "versuchUhr")
  };

  var opt = function (wenn) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: [].slice.call(arguments, 1) }] }; };
  // Erster Werktag ab einem Tag
  var werktagAb = function (F, t) { return F.istWerktag(t) ? t : F.werktag(t, 1); };
  return {
    id: "sperren",
    titel: "Sperren und Entsperren Strom",
    umfang: "Marktlokation in der Niederspannung: Auftrag, Zustimmung des MSB, Ergebnis und Stornierung",
    seite: L.seite,
    kurz: { LFN: "LF", UENB: "ÜNB" },
    rollen: { LFN: "Lieferant des Kunden", NB: "Netzbetreiber", MSB: "Messstellenbetreiber", UENB: "Übertragungsnetzbetreiber" },
    ohneRolle: { UENB: { wenn: "!uenb", text: "Für den ÜNB ist die Sperrung nicht relevant. Er erhält das Ergebnis nur, wenn der Haken dazu in der Ausgangslage gesetzt ist." },
      LFN: { wenn: "lieferbeginn", text: "Bei einem Lieferbeginn stößt der NB die Entsperrung selbst an, der LF erhält hier keine Nachricht." } },
    faelle: [{ id: "sperren", text: "Sperrauftrag" }, { id: "termin", text: "Termin mit Gerichtsvollzieher" }, { id: "danach", text: "Sperren und wieder entsperren" }, { id: "storno", text: "Sperrauftrag stornieren" }, { id: "entsperren", text: "Entsperrauftrag" }, { id: "lieferbeginn", text: "Entsperren bei Lieferbeginn" }],
    lage: {
      termine: function (beginn, F, fall) {
        var termin = F.werktag(beginn, 5), tg = fall === "termin", vorgang = fall === "entsperren" || fall === "lieferbeginn" ? fall : "sperren";
        return { vorgang: vorgang, auftrag: F.werktag(termin, tg ? -13 : -8), termin: termin, stornoAm: F.werktag(termin, -1), entsperrAuftrag: F.werktag(termin, 5), lieferbeginn: F.plusTage(beginn, 9), termingebunden: tg, msbGenerell: false, storno: fall === "storno", danach: fall === "danach", mitwirkung: true, uenbRelevant: false, arbeitszeit: "Z53", UENB: "9900000000909" };
      },
      merkmale: function (l, F) {
        var sp = l.vorgang === "sperren";
        return { sperren: sp, entsperren: l.vorgang === "entsperren", lieferbeginn: l.vorgang === "lieferbeginn", termingebunden: sp && !!l.termingebunden, msbGenerell: sp && !!l.msbGenerell, uenb: !!l.uenbRelevant, storno: l.vorgang !== "lieferbeginn" && !!l.storno, danach: sp && !!l.danach, mitVorgabe: !sp && !!l.mitwirkung,
          frist12: l.auftrag <= F.werktag(l.termin, -12), frist6: l.auftrag <= F.werktag(l.termin, -6), vorDemTag: l.stornoAm < werktagAb(F, l.termin) };
      },
      laufend: function (l, m, angaben, F) { return { ausfuehrung: werktagAb(F, l.termin) }; },
      // A = Sperrauftrag, S = Stornierung, T = Sperrung, E = Entsperrauftrag, V = Entsperrung zum Lieferbeginn
      anker: function (l, F) { var E = werktagAb(F, l.entsperrAuftrag); return { A: l.auftrag, S: l.vorgang === "entsperren" ? F.werktag(E, 1) : l.stornoAm, T: werktagAb(F, l.termin), E: E, V: werktagAb(F, l.lieferbeginn) }; },
      frist: function (l, F, aktion) { return aktion.teil + aktion.nr === "U1" ? { art: "ÜT", bis: F.werktag(l.termin, l.termingebunden ? -12 : -6) } : null; },
      werte: function (l, alle, F) {
        var a = this.anker(l, F), uhr = function (t, u) { return F.datum(t) + " " + u; };
        return { termin: F.datum(l.termin), terminUhr: uhr(l.termin, "10:00"), ausfuehrungUhr: uhr(a.T, "10:00"), ausfuehrungTag: uhr(a.T, "10:00"), entsperrUhr: uhr(F.werktag(a.E, 2), "10:00"), versuchUhr: uhr(a.V, "10:00"), arbeitszeit: l.arbeitszeit, stornoArt: l.vorgang === "entsperren" ? "Z52" : "Z51", UENB: l.UENB };
      },
      angaben: function (l) {
        var sp = l.vorgang === "sperren", lb = l.vorgang === "lieferbeginn";
        return { rollen: ["LFN", "NB", "MSB"].concat(l.uenbRelevant ? ["UENB"] : []), verschieden: [["LFN", "NB"], ["LFN", "MSB"]].concat(l.uenbRelevant ? [["NB", "UENB"]] : []), bilanzkreise: [], anker: sp ? ["A", "T"].concat(l.storno ? ["S"] : [], l.danach ? ["E"] : []) : lb ? ["V"] : ["E"],
          termine: sp ? [["auftrag", "Sperrauftrag"], ["termin", "Sperrtermin"]].concat(l.storno ? [["stornoAm", "Stornierung"]] : [], l.danach ? [["entsperrAuftrag", "Entsperrauftrag"]] : []) : lb ? [["lieferbeginn", "Zuordnungsbeginn"]] : [["entsperrAuftrag", "Entsperrauftrag"]] };
      },
      einwaende: function (l, feld, F) {
        if (l.vorgang !== "sperren") return;
        var tag = werktagAb(F, l.termin);
        feld("termin", F.werktag(l.auftrag, l.msbGenerell ? 1 : 4) < tag, "Der Sperrtermin lässt dem NB und dem MSB keine Zeit für ihre Antworten.");   // Kürzere Vorläufe als in der GPKE lehnt der NB ab
        if (l.termingebunden) feld("termin", F.istWerktag(l.termin), "Der Termin mit dem Gerichtsvollzieher muss ein Werktag sein.");
        if (l.storno) feld("stornoAm", l.stornoAm <= tag && l.stornoAm > F.werktag(l.auftrag, l.msbGenerell ? 1 : 4), "Die Stornierung kommt nach den Antworten von NB und MSB und spätestens am Tag der Sperrung (" + F.datum(tag) + ").");
        if (l.danach) feld("entsperrAuftrag", l.entsperrAuftrag > tag, "Der Entsperrauftrag folgt auf die Sperrung.");
      },
      kurz: function (l, F) { return l.vorgang === "sperren" ? "Sperrung ab " + F.datumMitTag(l.termin) + (l.termingebunden ? ", fester Termin" : "") + (l.storno ? ", wird storniert" : l.danach ? ", danach Entsperrung" : "") : l.vorgang === "entsperren" ? "Entsperrauftrag vom " + F.datumMitTag(l.entsperrAuftrag) + (l.storno ? ", wird storniert" : "") : "Lieferbeginn am " + F.datumMitTag(l.lieferbeginn) + ", Marktlokation gesperrt"; },
      felder: [
        ["Vorgang"], ["stand", "Formatstand"], ["vorgang", "Vorgang", "breit"], ["auftrag", "Sperrauftrag am"], ["termin", "Frühester oder fester Sperrtermin"], ["entsperrAuftrag", "Entsperrauftrag am"], ["arbeitszeit", "Entsperrung"], ["lieferbeginn", "Zuordnungsbeginn des LFN"],
        ["termingebunden", "Termin fest vorgegeben, etwa vom Gerichtsvollzieher"], ["msbGenerell", "MSB hat dem Sperren und Entsperren generell zugestimmt"], ["mitwirkung", "MSB wirkt beim Entsperren mit"], ["uenbRelevant", "Ergebnis ist auch für den ÜNB relevant"], ["danach", "LF beauftragt nach der Sperrung die Entsperrung"], ["storno", "LF storniert den Auftrag vor der Ausführung"], ["stornoAm", "Stornierung des Sperrauftrags am"],
        ["Marktpartner (MP-ID)"], ["LFN", "LF"], ["NB", "NB"], ["MSB", "MSB"], ["UENB", "ÜNB"],
        ["Lieferstelle"], ["malo", "Marktlokation"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: { termingebunden: [], msbGenerell: [], mitwirkung: [], uenbRelevant: ["UENB"], danach: ["entsperrAuftrag"], storno: ["stornoAm"] },
      auswahl: { vorgang: [["sperren", "Sperrauftrag des LF (17115)", ["auftrag", "termin", "termingebunden", "msbGenerell", "danach", "storno", "stornoAm"]], ["entsperren", "Entsperrauftrag des LF (17117)", ["entsperrAuftrag", "arbeitszeit", "mitwirkung", "storno"]], ["lieferbeginn", "Lieferbeginn an einer gesperrten Marktlokation", ["lieferbeginn", "mitwirkung"]]],
        arbeitszeit: [["Z53", "innerhalb der Arbeitszeit", []], ["Z54", "auch außerhalb der Arbeitszeit", []]] }
    },
    start: {},
    abgeleitet: {
      mitwirkt: ["mitVorgabe", ["sperren", "!msbGenerell", "msbMitwirkung"]],
      sperrungFrei: [["sperren", "zugestimmt", "msbGenerell"], ["sperren", "zugestimmt", "msbZustimmung"], ["sperren", "zugestimmt", "!msbZustimmung", "!nbFolgtMsb"]],
      msbEingebunden: [["sperren", "zugestimmt", "!msbGenerell"], ["entsperren", "mitwirkt"]],
      stornoLauf: [["storno", "sperren", "sperrungFrei"], ["storno", "entsperren", "entsperrZugestimmt"]],
      sperrLauf: [["sperrungFrei", "!storno"], ["sperrungFrei", "!stornoBestaetigt"]],
      gesperrt: [["sperrLauf", "sperrErfolg"]],
      entsperrung: ["entsperren", ["danach", "gesperrt"]],
      entsperrLauf: [["entsperren", "entsperrZugestimmt", "!storno"], ["entsperren", "entsperrZugestimmt", "!stornoBestaetigt"], ["danach", "gesperrt", "entsperrZugestimmt"]]
    },
    reihenfolge: [["lieferbeginn", ["B"]], [["entsperren", "storno"], ["W", "T"]], ["entsperren", ["W"]], [["storno", "danach"], ["U", "T", "W"]], ["storno", ["U", "T"]], ["danach", ["U", "W"]], ["sperren", ["U"]]],
    weichen: {},
    schluss: [
      { wenn: "stornoBestaetigt", gut: true, titel: "Der Auftrag ist storniert", text: "Die Marktlokation bleibt, wie sie ist. Bis dahin angefallene Kosten rechnet der NB als sonstige Leistung ab." },
      { wenn: ["entsperrZugestimmt", "entsperrt"], gut: true, titel: "Die Marktlokation ist entsperrt", text: "Die Anschlussnutzung ist wieder möglich." },
      { wenn: ["lieferbeginn", "entsperrt"], gut: true, titel: "Die Marktlokation ist zum Lieferbeginn entsperrt", text: "Der neue Kunde kann das Netz nutzen." },
      { wenn: ["lieferbeginn", "!entsperrt"], titel: "Die Entsperrung ist gescheitert", text: "Die Beteiligten klären das weitere Vorgehen bilateral." },
      { wenn: "!entsperrZugestimmt", titel: "Der NB hat den Entsperrauftrag abgelehnt", text: "Die Marktlokation bleibt gesperrt oder war es nicht. LF und NB klären das weitere Vorgehen." },
      { wenn: "!entsperrt", titel: "Die Entsperrung ist gescheitert", text: "LF und NB klären das weitere Vorgehen. Bei Bedarf gibt der LF einen neuen Entsperrauftrag." },
      { wenn: "gesperrt", gut: true, titel: "Die Marktlokation ist gesperrt", text: "Sie bleibt in der Bilanzierung, der MSB übermittelt weiter Werte. Die Kosten rechnet der NB als sonstige Leistung ab." },
      { wenn: "!zugestimmt", titel: "Der NB hat den Sperrauftrag abgelehnt", text: "Der LF kann den Grund beheben und den Auftrag neu erteilen." },
      { wenn: "!sperrungFrei", titel: "Der MSB hat die Sperrung verhindert", text: "Der NB teilt die Ansicht des MSB und nennt dem LF den Grund. Die Marktlokation bleibt am Netz." },
      { titel: "Die Sperrung ist gescheitert", text: "Die Marktlokation bleibt am Netz. Der LF kann den Sperrauftrag neu erteilen, auch mit einem Gerichtsvollzieher." }],
    hauptteil: "U",
    teile: [
      { id: "U", titel: "Sperren", quelle: "GPKE Teil 2, Kap. 3.5.1", diagramm: { rollen: ["LFN", "NB", "MSB", "UENB"], start: ["1"], antwort: ["2"], inhalt: ["1", "2", opt("bei Zustimmung zum Sperrauftrag", opt("wenn der MSB dem NB keine generelle Zustimmung erteilt hat", "3", "4"), "5", opt("wenn die Sperrung erfolgreich war", "6"), opt("wenn die Sperrung erfolgreich und für den ÜNB relevant ist", "7"),
        opt("nach der Sperrung bei Zählern ohne Lastgang, ohne Beisein des MSB", "8"), opt("wenn Kosten laut Preisblatt Sperrkosten angefallen sind", "9"))] } },
      { id: "W", titel: "Entsperren", quelle: "GPKE Teil 2, Kap. 3.5.2", diagramm: { rollen: ["LFN", "NB", "MSB", "UENB"], start: ["1"], antwort: ["2"], inhalt: ["1", "2", opt("bei Zustimmung zum Entsperrauftrag", opt("wenn der MSB beim Entsperren mitwirkt", "3"), "4", opt("wenn die Entsperrung erfolgreich war", "5"), opt("wenn die Entsperrung erfolgreich und für den ÜNB relevant ist", "6"))] } },
      { id: "T", titel: "Stornieren", quelle: "GPKE Teil 2, Kap. 3.5.3", diagramm: { rollen: ["LFN", "NB", "MSB"], start: ["1"], antwort: ["2"], inhalt: ["1", "2", opt("bei Zustimmung, wenn der MSB eingebunden war", "3")] } },
      { id: "B", titel: "Entsperren bei Lieferbeginn", quelle: "GPKE Teil 2, Kap. 3.5.4", diagramm: { rollen: ["NB", "MSB", "UENB"], start: [], antwort: [], inhalt: [opt("wenn der MSB beim Entsperren mitwirkt", "1"), opt("wenn die Entsperrung erfolgreich war", "2"), opt("wenn die Entsperrung erfolgreich und für den ÜNB relevant ist", "3")] } }],
    aktionen: aktionen,
    ebd: {
      E_0470: { fest: { "90": ["termingebunden", "Steht im Sperrauftrag."], "100": ["frist12", "Ergibt sich aus Eingang und Sperrtermin."], "110": ["frist6", "Ergibt sich aus Eingang und Sperrtermin."] },
        normal: { "10": false, "20": false, "30": true, "40": true, "50": true, "60": false, "65": true, "70": false, "80": false, "120": false, "130": true } },
      E_0488: { fest: { "1": [false, "Sonst hätte der NB nicht angefragt."] }, normal: { "2": false, "3": false, "4": true } },
      E_0501: { fest: {}, normal: { "10": true } },
      E_0472: { fest: {}, normal: { "1": false, "2": true, "3": false, "4": false, "5": false, "6": false, "7": false } },
      E_0497: { fest: {}, normal: { "1": true, "2": false, "3": false, "4": false, "5": false } },
      E_0499: { fest: {}, normal: { "1": true } },
      E_0468: { fest: { "1": [false, "Der NB hat dem Auftrag zugestimmt."], "2": ["entsperren", "Steht in der Stornierung."], "4": ["vorDemTag", "Ergibt sich aus Eingang und Sperrtermin."] }, normal: { "3": true, "5": true } },
      E_0487: { fest: {}, normal: { "1": true } }
    },
    wege: [
      { id: "ueblich", text: "Üblicher Weg", wahl: {} },
      { id: "schweigt", text: "MSB antwortet nicht", wenn: ["sperren", "!msbGenerell"], wahl: { anfragePruefen: { option: "schweigt" } } },
      { id: "msbNein", text: "MSB lehnt die Sperrung ab", wenn: ["sperren", "!msbGenerell"], wahl: { anfragePruefen: { option: "nein", antworten: { E_0488: { "2": false, "3": true } } } } },
      { id: "zutritt", text: "Kunde verweigert den Zutritt", wenn: "sperren", wahl: { sperrErgebnis: { option: "nein", antworten: { E_0472: { "1": false, "2": true, "3": true } } } } },
      { id: "stornoNein", text: "NB lehnt die Stornierung ab", wenn: ["storno", "entsperren"], wahl: { stornoPruefen: { option: "nein", antworten: { E_0468: { "3": false } } } } },
      { id: "scheitert", text: "Entsperrung scheitert", wenn: ["!sperren"], wahl: { entsperrErgebnis: { option: "nein", antworten: { E_0499: { "1": false } } }, lieferbeginnErgebnis: { option: "nein", antworten: { E_0487: { "1": false } } } } }
    ],
    aufgaben: aufgaben,
    nachrichten: nachrichten,
    namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufSperren);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufSperren;
