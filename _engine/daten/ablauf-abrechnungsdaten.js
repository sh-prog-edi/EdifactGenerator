// ablauf-abrechnungsdaten.js - Ablauf „Abrechnungsdaten Strom, verbrauchende Marktlokation“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 2, Kap. 3.1 (Abrechnungsdaten
// Netznutzungsabrechnung, Abrechnungsdaten Bilanzkreisabrechnung, Bestellung einer Änderung), Fall b „Änderung“.
//
// `anlass` nennt den Auslöser: Der LF (Schlüssel LFN) bestellt eine Änderung (ORDERS 17133) oder meldet einen Datenschiefstand
// (UTILMD, Kategorie Z88), der ÜNB (Schlüssel UENB) meldet einen Datenschiefstand, oder der NB ändert von sich aus. Danach schickt
// der NB die neuen Abrechnungsdaten; der Empfänger meldet zurück.
//   - Merkmale: `nna` Netznutzung, `bk` Bilanzkreisabrechnung, `uenb` der ÜNB aggregiert und erhält die Daten auch.
//   - Zeiträume: bisherige Daten ab morgen, neue ab dem Änderungsdatum. Je Zeitraum gibt es eigene Gruppen (`jeScheibe`).
var ablaufAbrechnungsdaten = (function (L) {
  "use strict";
  // Auslöser: Quelle, Gegenstand und bei Bestellungen Produkt, Eigenschaft oder Wert (Codeliste der Konfigurationen, Kap. 6.2)
  var ANLASS = {
    modul1: { von: "bestellung", nna: true, produkt: "9991000002496", eigenschaft: "9991000002579", text: "Netzentgelt nach Modul 1" },
    zahlung: { von: "bestellung", nna: true, produkt: "9991000002537", eigenschaft: "9991000002694", text: "Zahler der Netznutzung" },
    clearingNna: { von: "clearing", nna: true, text: "Datenschiefstand Netznutzung" },
    nbNna: { von: "nb", nna: true, text: "Netzentgelt ohne Modul 1" },
    verbrauch: { von: "bestellung", produkt: "9991000002561", wert: "verbrauchNeu", text: "Jahresverbrauchsprognose" },
    bilanzkreis: { von: "bestellung", produkt: "9991000002553", wert: "bilanzkreisNeu", text: "Bilanzkreis" },
    clearingBk: { von: "clearing", text: "Datenschiefstand Jahresverbrauchsprognose" },
    nbBk: { von: "nb", text: "Jahresverbrauchsprognose" },
    uenb: { von: "uenb", text: "Datenschiefstand Bilanzkreis" }
  };
  var mitUenb = function (l) { return l.anlass === "uenb" || l.anlass === "bilanzkreis" && !!l.uenbAggregiert; };
  var neuerBk = function (l) { return l.anlass === "bilanzkreis" || l.anlass === "uenb"; };
  var folgemonat = function (t, F) { return F.plusTage(t.slice(0, 8) + "28", 4).slice(0, 8) + "01"; };

  // ---- Zeitleiste ----
  var NICHTS = "Der NB ändert nichts.", NUR_NNA = ["!nna", "Betrifft nicht die Netznutzung."], NUR_BK = ["!bk", "Betrifft nicht die Bilanzkreisabrechnung."];
  var KEIN_LF = ["!vomLf", "Der LF hat die Änderung nicht angestoßen."], KEIN_UENB = ["!uenb", "Der NB aggregiert, der ÜNB erhält nichts."];
  var ZWEI_WT = function (nach) { return { art: "ÜT", nach: nach, wt: 2 }; };
  var KRITISCH = { art: "ÜT", vor: "aenderung", wt: 5 };
  var aktionen = [
    { teil: "O", nr: "1", titel: "Bestellung einer Änderung von Abrechnungsdaten", von: "LFN", an: "NB", pids: ["17133", "55220_1", "55156_1"], wenn: "vomLf", ohne: KEIN_LF[1],
      fristText: "unverzüglich", hinweis: "17133 bestellt eine Änderung. Bei einem Datenschiefstand schickt der LF die Daten in seinem System und die erwarteten (55220, 55156)." },
    { teil: "O", nr: "2", titel: "Bearbeitungsstand zur Bestellung", von: "NB", an: "LFN", pids: ["19133", "21047_1"], wenn: "vomLf", ohne: KEIN_LF[1], frist: { art: "ÜT", nach: "17133", wt: 2 },
      hinweis: "19133 auf die ORDERS, 21047 auf die UTILMD." },
    { teil: "O", nr: "3", titel: "ref Abrechnungsdaten Netznutzungsabrechnung", von: "NB", ref: true, pids: ["55218"], wenn: ["vomLf", "nna", "aenderung"], ohne: [KEIN_LF, NUR_NNA, NICHTS], verweis: "W1" },
    { teil: "O", nr: "4", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung", von: "NB", ref: true, pids: ["55126"], wenn: ["vomLf", "bk", "aenderung"], ohne: [KEIN_LF, NUR_BK, NICHTS], verweis: "Q1" },
    { teil: "U", nr: "1", titel: "Bestellung einer Änderung von Abrechnungsdaten zur Bilanzkreisabrechnung", von: "UENB", an: "NB", pids: ["55614_1"], wenn: "vomUenb", ohne: "Der ÜNB hat die Änderung nicht angestoßen.",
      frist: { art: "ÜT", vor: "aenderung", wt: 5 }, hinweis: "Mit den Daten im System des ÜNB und den erwarteten Daten." },
    { teil: "U", nr: "2", titel: "Bearbeitungsstand zur Bestellung", von: "NB", an: "UENB", pids: ["21047_2"], wenn: "vomUenb", ohne: "Der ÜNB hat die Änderung nicht angestoßen.", frist: ZWEI_WT("55614_1") },
    { teil: "U", nr: "3", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung", von: "NB", ref: true, pids: ["55613"], wenn: ["vomUenb", "aenderung"], ohne: NICHTS, verweis: "Q1" },
    { teil: "W", nr: "1", titel: "Abrechnungsdaten Netznutzungsabrechnung", von: "NB", an: "LFN", pids: ["55218"], wenn: ["nna", "aenderung"], ohne: [NUR_NNA, NICHTS],
      fristText: "unverzüglich nach Kenntnisnahme einer Änderung (Fall b)" },
    { teil: "W", nr: "2", titel: "Rückmeldung auf Abrechnungsdaten", von: "LFN", an: "NB", pids: ["55220"], wenn: ["nna", "aenderung", "rueckmeldung"], ohne: [NUR_NNA, ["!aenderung", NICHTS], "Der LF meldet nichts zurück. Das gilt nach zwei Werktagen als „ohne Anmerkung“."], frist: ZWEI_WT("55218") },
    { teil: "W", nr: "3", titel: "Bearbeitungsstand zur Rückmeldung", von: "NB", an: "LFN", pids: ["21047_3"], wenn: ["nna", "aenderung", "abweichung"], ohne: [NUR_NNA, ["!aenderung", NICHTS], "Der LF erwartet keine anderen Daten."], frist: ZWEI_WT("55220") },
    { teil: "W", nr: "4", titel: "ref Übermittlung der bisher gemessenen Arbeits- und Leistungswerte", von: "NB", ref: true, pids: ["13015"], wenn: "nie", ohne: "Nur bei einem Wechsel des Lieferanten im laufenden Jahr und Abrechnung mit Leistungspreis." },
    { teil: "Q", nr: "1", titel: "Abrechnungsdaten Bilanzkreisabrechnung vom NB an LF", von: "NB", an: "LFN", pids: ["55126"], wenn: ["bk", "aenderung"], ohne: [NUR_BK, NICHTS], frist: KRITISCH,
      hinweis: "Bilanzkreis und Jahresverbrauchsprognose sind kritische Daten." },
    { teil: "Q", nr: "2", titel: "Rückmeldung auf Abrechnungsdaten", von: "LFN", an: "NB", pids: ["55156"], wenn: ["bk", "aenderung", "rueckmeldung"], ohne: [NUR_BK, ["!aenderung", NICHTS], "Der LF meldet nichts zurück. Das gilt nach zwei Werktagen als „ohne Anmerkung“."], frist: ZWEI_WT("55126") },
    { teil: "Q", nr: "3", titel: "Bearbeitungsstand zur Rückmeldung", von: "NB", an: "LFN", pids: ["21047_4"], wenn: ["bk", "aenderung", "abweichung"], ohne: [NUR_BK, ["!aenderung", NICHTS], "Der LF erwartet keine anderen Daten."], frist: ZWEI_WT("55156") },
    { teil: "Q", nr: "4", titel: "Abrechnungsdaten Bilanzkreisabrechnung vom NB an ÜNB", von: "NB", an: "UENB", pids: ["55613"], wenn: ["bk", "aenderung", "uenb"], ohne: [NUR_BK, KEIN_UENB, NICHTS], frist: KRITISCH },
    { teil: "Q", nr: "5", titel: "Rückmeldung auf Abrechnungsdaten", von: "UENB", an: "NB", pids: ["55614"], wenn: ["bk", "aenderung", "uenb", "uenbRueckmeldung"], ohne: [NUR_BK, KEIN_UENB, ["!aenderung", NICHTS], "Der ÜNB meldet nichts zurück. Das gilt nach zwei Werktagen als „ohne Anmerkung“."], frist: ZWEI_WT("55613") },
    { teil: "Q", nr: "6", titel: "Bearbeitungsstand zur Rückmeldung", von: "NB", an: "UENB", pids: ["21047_5"], wenn: ["bk", "aenderung", "uenb", "uenbAbweichung"], ohne: [NUR_BK, KEIN_UENB, ["!aenderung", NICHTS], "Der ÜNB hat keinen Fehler gemeldet."], frist: ZWEI_WT("55614") },
    { teil: "Q", nr: "7", titel: "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", von: "NB", anText: "MSB", ref: true, pids: [], wenn: ["bk", "aenderung", "neuerVerbrauch"], ohne: [NUR_BK, ["!aenderung", NICHTS], "Der MSB braucht den Bilanzkreis nicht."],
      hinweis: "Der MSB braucht die Jahresverbrauchsprognose für Ersatzwerte." },
    { teil: "Q", nr: "8", titel: "ref Stammdaten zur Bilanzkreistreue", von: "NB", an: "UENB", ref: true, pids: ["55670"], wenn: ["bk", "aenderung", "uenb"], ohne: [NUR_BK, ["!aenderung", NICHTS], "Nur bei Bilanzierung mit Viertelstundenwerten."] }
  ];

  // ---- Aufgaben ----
  var KORREKTUR = ["korrektur", "NB hat eine Änderung angekündigt", "NB bleibt bei allen Daten"];
  var EIGEN = ["eigene", "NB hat nur seine Daten geschickt", "NB hat neue Daten geschickt"];
  var JA = { aenderung: true }, NEIN = { aenderung: false };
  // A06: Der NB ändert nichts, schickt aber seine Daten, weil sie von denen im System des Melders abweichen
  var EIGENE = function (pid) { return { id: "eigene", text: "Nicht ändern, eigene Daten erneut senden", codes: ["A06"], nachrichten: [pid], setzt: { aenderung: true, eigene: true } }; };
  var melden = function (id, pid, ebd, wenn, titel) {   // Rückmeldung des LF
    return { id: id, rolle: "LFN", wenn: wenn, titel: titel, auf: pid, hinweis: "Ohne Rückmeldung gelten die Daten nach zwei Werktagen als akzeptiert.", optionen: [
      { id: "ja", text: "Ohne Anmerkung übernommen", nachrichten: [pid === "55218" ? "55220" : "55156"], code: "A01", ebd: ebd, pruefung: [{ ebd: ebd, weg: "10n 30n", jeZeitraum: "10n 30j" }], setzt: { rueckmeldung: true, abweichung: false } },
      { id: "keine", text: "Keine Rückmeldung", nachrichten: [], setzt: { rueckmeldung: false, abweichung: false } },
      { id: "nein", text: "Änderung erst zum folgenden Monat erwartet", wenn: "!eigene", nachrichten: [pid === "55218" ? "55220" : "55156"], code: "A02", ebd: ebd, pruefung: [{ ebd: ebd, weg: "10j 30n", jeZeitraum: "10n 30j" }], setzt: { rueckmeldung: true, abweichung: true } }] };
  };
  var stand = function (id, ebd, auf, wenn, pid, hinweis) {   // Bearbeitungsstand des NB
    var merke = function (ja) { var s = {}; s[id === "uenbStand" ? "korrekturUenb" : "korrekturLf"] = ja; return s; };
    return { id: id, rolle: "NB", wenn: wenn, titel: "Abrechnungsdaten nach der Rückmeldung anpassen?", baeume: [{ ebd: ebd }], auf: auf, hinweis: hinweis, optionen: [
      { id: "aendern", text: "Änderung ankündigen", codes: ["A01"], nachrichten: [pid], setzt: merke(true) },
      { id: "bleiben", text: "Bei den Daten bleiben", codes: ["A02"], nachrichten: [pid], setzt: merke(false) }] };
  };
  var aufgaben = [
    { id: "bestellen", rolle: "LFN", wenn: "bestellung", titel: "Änderung der Abrechnungsdaten beim NB bestellen", hinweis: "Eine Bestellung enthält genau ein Produkt.", optionen: [{ id: "senden", text: "Bestellung senden", nachrichten: ["17133"] }] },
    { id: "schiefstand", rolle: "LFN", wenn: "clearing", titel: "Dem NB einen Datenschiefstand melden", hinweis: "Der LF schickt die Daten, die er im System hat, und die Daten, die er erwartet.", optionen: [
      { id: "netz", text: "Netznutzungsdaten senden", wenn: "nna", nachrichten: ["55220_1"] }, { id: "bilanz", text: "Bilanzierungsdaten senden", wenn: "bk", nachrichten: ["55156_1"] }] },
    { id: "schiefstandUenb", rolle: "UENB", wenn: "vomUenb", titel: "Dem NB einen Datenschiefstand melden", hinweis: "Der ÜNB schickt die Daten, die er im System hat, und die Daten, die er erwartet.", optionen: [{ id: "senden", text: "Bilanzierungsdaten senden", nachrichten: ["55614_1"] }] },
    { id: "bestellungPruefen", rolle: "NB", wenn: "bestellung", titel: "Bestellung prüfen", baeume: [{ ebd: "E_0595" }], auf: "17133", optionen: [
      { id: "ja", text: "Änderung zusagen", codes: ["A20"], nachrichten: ["19133"], setzt: JA },
      { id: "nein", text: "Nicht ändern", codes: ["A21", "A22", "A28", "A29", "A99"], nachrichten: ["19133"], bemerkung: { A99: "Bitte das Problem hier beschreiben." }, setzt: NEIN }] },
    { id: "schiefstandPruefen", rolle: "NB", wenn: "clearing", titel: "Gemeldeten Datenschiefstand prüfen", baeume: [{ ebd: "E_0595" }], hinweis: "Der NB vergleicht die Daten im System des LF mit seinen eigenen.", optionen: [
      { id: "ja", text: "Änderung zusagen", codes: ["A02", "A05"], nachrichten: ["21047_1"], setzt: JA }, { id: "nein", text: "Nicht ändern", codes: ["A03"], nachrichten: ["21047_1"], setzt: NEIN }, EIGENE("21047_1")] },
    { id: "uenbPruefen", rolle: "NB", wenn: "vomUenb", titel: "Gemeldeten Datenschiefstand prüfen", baeume: [{ ebd: "E_0613" }], auf: "55614_1", hinweis: "Der NB vergleicht die Daten im System des ÜNB mit seinen eigenen.", optionen: [
      { id: "ja", text: "Änderung zusagen", codes: ["A02", "A05"], nachrichten: ["21047_2"], setzt: JA }, { id: "nein", text: "Nicht ändern", codes: ["A03"], nachrichten: ["21047_2"], setzt: NEIN }, EIGENE("21047_2")] },
    { id: "netzDaten", rolle: "NB", wenn: ["nna", "aenderung"], titel: "Dem LF die neuen Abrechnungsdaten zur Netznutzung schicken", hinweis: "Bis zum Änderungsdatum stehen die bisherigen Daten darin, danach die neuen. Ändert der NB nichts (A06), schickt er nur seine bisherigen.", optionen: [{ id: "senden", text: "Abrechnungsdaten senden", nachrichten: ["55218"] }] },
    { id: "bilanzDaten", rolle: "NB", wenn: ["bk", "aenderung"], titel: "Die neuen Abrechnungsdaten zur Bilanzkreisabrechnung schicken", hinweis: "Bis zum Änderungsdatum stehen die bisherigen Daten darin, danach die neuen. Ändert der NB nichts (A06), schickt er nur seine bisherigen.", optionen: [
      { id: "lf", text: "An den LF senden", wenn: "!uenb", nachrichten: ["55126"] }, { id: "beide", text: "An LF und ÜNB senden", wenn: "uenb", nachrichten: ["55126", "55613"] }] },
    melden("netzMelden", "55218", "E_0610", ["nna", "aenderung"], "Auf die Abrechnungsdaten zurückmelden?"),
    stand("netzStand", "E_0620", "55220", ["nna", "abweichung"], "21047_3", "Der LF erwartet die Änderung erst später. Bis zu einer Änderung gelten die Daten der 55218."),
    melden("bilanzMelden", "55126", "E_0611", ["bk", "aenderung"], "Auf die Abrechnungsdaten zurückmelden?"),
    { id: "uenbMelden", rolle: "UENB", wenn: ["bk", "aenderung", "uenb"], titel: "Auf die Abrechnungsdaten zurückmelden?", auf: "55613", hinweis: "Ohne Rückmeldung gelten die Daten nach zwei Werktagen als akzeptiert.", optionen: [
      { id: "ja", text: "Widerspruchsfrei übernommen", nachrichten: ["55614"], code: "A16", ebd: "E_0612", setzt: { uenbRueckmeldung: true, uenbAbweichung: false },
        pruefung: [{ ebd: "E_0612", weg: "30n 55j 60j 70j 80j 90j 100j 110j 120j 130j 140j 150n 190n 200j 210n", jeZeitraum: "30n 55j 60j 70j 80j 90j 100j 110j 120j 130j 140j 150n 190n 200j 210j" }] },
      { id: "keine", text: "Keine Rückmeldung", nachrichten: [], setzt: { uenbRueckmeldung: false, uenbAbweichung: false } },
      { id: "nein", text: "Neuer Bilanzkreis ist nicht gültig", wenn: "!eigene", nachrichten: ["55614"], code: "A09", ebd: "E_0612", setzt: { uenbRueckmeldung: true, uenbAbweichung: true },
        pruefung: [{ ebd: "E_0612", weg: "30n 55j 60j 70j 80j 90j 100j 110n 120j 130j 140j 150n 190n 200n 210n", jeZeitraum: "30n 55j 60j 70j 80j 90j 100j 110j 120j 130j 140j 150n 190n 200j 210j" }] }] },
    stand("bilanzStand", "E_0619", "55156", ["bk", "abweichung"], "21047_4", "Der LF erwartet die Änderung erst später. Bis zu einer Änderung gelten die Daten der 55126."),
    stand("uenbStand", "E_0618", "55614", ["uenb", "uenbAbweichung"], "21047_5", "Der ÜNB kann den Bilanzkreis nicht zuordnen. Der NB klärt das unverzüglich.")
  ];

  // ---- Nachrichten ----
  // Gruppen je Verwendungszeitraum. Die Codes der Gruppen (`seq…`, `rff…`) hängen davon ab, ob es gültige, erwartete oder vorhandene Daten sind.
  var NETZ = function (mitteilung) {
    var q = function (a, b) { return mitteilung ? a : b; };
    return [
      { gruppe: "RFF+" + q("Z50", "Z51"), felder: [["RFF+" + q("Z50", "Z51"), "1153", "rffTermin"], ["RFF+" + q("Z50", "Z51"), "1154", "zeitraum"], ["DTM+Z21", "2380", "terminNna"], ["DTM+Z09", "2380", "naechsteNna"], ["DTM+Z22", "2380", "=12"]] },
      { gruppe: "SEQ+" + q("Z01", "Z80"), felder: [["SEQ+" + q("Z01", "Z80"), "1229", "seqMalo"], ["SEQ+" + q("Z01", "Z80"), "1050", "zeitraum"], ["CCI+Z88", "7037", "=Z88"], ["CAV+Z74", "7110", "vertrag"], ["CAV+Z73", "7110", "=Z11"], ["CAV+ZA7", "7110", "=Z12"]] },
      { gruppe: "SEQ+" + q("Z45", "Z82"), je: "artikel", felder: [["SEQ+" + q("Z45", "Z82"), "1229", "seqNetz"], ["SEQ+" + q("Z45", "Z82"), "1050", "zeitraum"], ["PIA+Z02", "7140", "artikel"], ["PIA+Z02", "7143", "=Z09"],
        ["QTY+Z16", "6060", "=0"], ["QTY+Z37", "6063", "=Z37"], ["QTY+Z37", "6060", "=0"], ["CCI+ZB3", "7037", "=ZB3"], ["CAV+Z88", "1131", "NB"]] }];
  };
  var BILANZ = function (mitteilung, uenb) {
    var m = mitteilung ? "SEQ+Z01" : "SEQ+Z80", p = mitteilung ? "SEQ+Z21" : "SEQ+Z85";
    return [
      { gruppe: m, felder: [[m, "1229", "seqMalo"], [m, "1050", "zeitraum"], ["QTY+31", "6060", "verbrauch"], ["CCI+ZB3", "7037", "=ZB3"]].concat(uenb
        ? [["CAV+Z89", "1131", "LFN"]].concat(mitteilung ? [["CAV+Z91", "1131", "-"]] : []) : [["CAV+Z90", "1131", "UENB"], ["CCI+Z18", "7037", "regelzone"]],
        [["CCI+Z19", "7037", "bilanzkreis"], ["CCI+Z20", "7037", "bilanzierungsgebiet"], ["CCI+15", "7037", "=Z21"], ["CAV", "7111", "zeitreihentyp", "", "Zeitreihentyp"]],
        uenb ? [["CCI+E03", "7037", "=E03"], ["CAV+E06", "7111", "=E06"]] : [["CCI+6", "7037", "aggregation"]], [["CCI+ZA6", "7037", "prognose"], ["CAV+E02", "7111", "standardlastprofil"]]) }
    ].concat(uenb ? [] : [{ gruppe: p, wenn: "profil", felder: [[p, "1229", "seqProfil"], [p, "1050", "zeitraum"], ["CCI+Z02", "7037", "=E01"], ["CAV", "7111", "=H0", p, "Normiertes Profil"]] }]);
  };
  // An den ÜNB einmal zusätzlich: informative Daten mit der MP-ID des MSB
  var INFORMATIV = { gruppe: "SEQ+Z01", einmal: true, felder: [["SEQ+Z01", "1229", "=Z98"], ["SEQ+Z01", "1050", "="], ["QTY+31", "6060", "-"], ["CAV+Z89", "1131", "-"], ["CCI+Z19", "7037", "-"], ["CCI+Z20", "7037", "-"], ["CCI+15", "7037", "-"],
    ["CAV", "7111", "-", "", "Zeitreihentyp"], ["CCI+E03", "7037", "-"], ["CAV+E06", "7111", "-"], ["CCI+ZA6", "7037", "-"], ["CAV+E02", "7111", "-"], ["CAV+Z91", "1131", "MSB"]] };
  var NNA = [["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=ZX4"]], BKA = [["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=ZX3"]], DATENCLEARING = [["BGM+Z88", "1001", "=Z88"], ["STS+E01", "9013", "-"]];
  var status = function (ebd, ja, nein) {
    return [{ codes: ja, felder: [["STS+Z43", "4405", "=Z47"]] }, { codes: nein, felder: [["STS+Z43", "4405", "=Z48"]] }].map(function (x) {
      return { codes: x.codes, felder: x.felder.concat([["STS+Z43", "9013", "antwortcode"], ["STS+Z43", "1131", "=" + ebd]]) }; });
  };
  var iftsta = function (an, zeit, bezug, ebd, ja, nein) { return { format: "IFTSTA", von: "NB", an: an, zeit: zeit, bezug: bezug, bezugFeld: "RFF+ACW", felder: [], felderBei: status(ebd, ja, nein) }; };
  var nachrichten = {
    "17133": { format: "ORDERS", von: "LFN", an: "NB", zeit: ["A", 0, "10:00"], felder: [["DTM+203", "2380", "aenderung"], ["LOC+172", "3225", "malo"], ["LIN+Z79", "1082", "=1"], ["PIA+5", "7140", "produkt"], ["CAV+ZH9", "7110", "eigenschaft"], ["CAV+ZV4", "7110", "wert"]] },
    "19133": { format: "ORDRSP", von: "NB", an: "LFN", zeit: ["A", 1, "10:00"], bezug: "17133", bezugFeld: "RFF+ON", felder: [["AJT", "1082", "=E_0595", "", "Einzelheiten zu einer Anpassung/Änderung"], ["AJT", "4465", "antwortcode", "", "Einzelheiten zu einer Anpassung/Änderung"]],
      felderBei: [{ codes: ["A99"], felder: [["FTX+AAP", "4440", "bemerkung"]] }] },
    "55220_1": { von: "LFN", an: "NB", zeit: ["A", 0, "10:00"], felder: DATENCLEARING.concat(NNA), zeitscheiben: { art: "clearing" }, jeScheibe: NETZ(false) },
    "55156_1": { von: "LFN", an: "NB", zeit: ["A", 0, "10:00"], felder: DATENCLEARING.concat(BKA), zeitscheiben: { art: "clearing" }, jeScheibe: BILANZ(false) },
    "55614_1": { von: "UENB", an: "NB", zeit: ["A", 0, "10:00"], felder: DATENCLEARING.concat(BKA), zeitscheiben: { art: "clearing" }, jeScheibe: BILANZ(false, true) },
    "21047_1": iftsta("LFN", ["A", 1, "10:00"], ["55220_1", "55156_1"], "E_0595", ["A02", "A05", "A06"], ["A03"]),
    "21047_2": iftsta("UENB", ["A", 1, "10:00"], "55614_1", "E_0613", ["A02", "A05", "A06"], ["A03"]),
    "55218": { von: "NB", an: "LFN", zeit: ["D", 0, "09:00"], felder: NNA, zeitscheiben: { art: "gueltig" }, jeScheibe: NETZ(true) },
    "55220": { von: "LFN", an: "NB", zeit: ["D", 1, "09:00"], bezug: "55218", antwort: true, jeZeitraum: "A01", felder: NNA, zeitscheiben: { art: "erwartet", codes: ["A02"] }, jeScheibe: NETZ(false) },
    "21047_3": iftsta("LFN", ["D", 3, "10:00"], "55220", "E_0620", ["A01"], ["A02"]),
    "55126": { von: "NB", an: "LFN", zeit: ["D", 0, "09:00"], felder: BKA, zeitscheiben: { art: "gueltig" }, jeScheibe: BILANZ(true) },
    "55156": { von: "LFN", an: "NB", zeit: ["D", 1, "09:00"], bezug: "55126", antwort: true, jeZeitraum: "A01", felder: BKA, zeitscheiben: { art: "erwartet", codes: ["A02"] }, jeScheibe: BILANZ(false) },
    "21047_4": iftsta("LFN", ["D", 3, "10:00"], "55156", "E_0619", ["A01"], ["A02"]),
    "55613": { von: "NB", an: "UENB", zeit: ["D", 0, "09:01"], felder: BKA, zeitscheiben: { art: "gueltig" }, jeScheibe: BILANZ(true, true).concat(INFORMATIV) },
    "55614": { von: "UENB", an: "NB", zeit: ["D", 1, "09:01"], bezug: "55613", antwort: true, jeZeitraum: "A16", felder: BKA },
    "21047_5": iftsta("UENB", ["D", 3, "10:01"], "55614", "E_0618", ["A01"], ["A02"])
  };

  return {
    id: "abrechnungsdaten",
    titel: "Abrechnungsdaten Strom",
    umfang: "verbrauchende Marktlokation: Änderung der Daten für Netznutzung und Bilanzkreis",
    seite: L.seite,
    kurz: { LFN: "LF", UENB: "ÜNB" },
    rollen: { LFN: "Lieferant des Kunden", NB: "Netzbetreiber", UENB: "Übertragungsnetzbetreiber" },
    ohneRolle: { UENB: { wenn: "!uenb", text: "Hier aggregiert der NB, der ÜNB erhält keine Abrechnungsdaten. Beteiligt ist er, wenn er mit Viertelstundenwerten aggregiert." } },
    faelle: [
      { id: "modul1", text: "LF bestellt Netzentgelt nach Modul 1" }, { id: "zahlung", text: "LF übernimmt die Netznutzung" }, { id: "verbrauch", text: "LF bestellt andere Verbrauchsprognose" },
      { id: "clearingBk", text: "LF meldet Datenschiefstand" }, { id: "nbBk", text: "NB ändert von sich aus" }, { id: "uenb", text: "ÜNB meldet Datenschiefstand" }],
    lage: {
      termine: function (beginn, F, fall) {
        return { anlass: fall || "modul1", aenderung: beginn, ausloesung: F.werktag(beginn, -9), verbrauchNeu: "4200", bilanzkreisNeu: "11XMUSTER-NEU--A", uenbAggregiert: false,
          UENB: "9900000000909", regelzone: "10YMUSTER-RZ---6", bilanzierungsgebiet: "11YMUSTER-BG---Y" };
      },
      merkmale: function (l, F) {
        var a = ANLASS[l.anlass], in2 = F.werktag(l.aenderung, -2), in7 = F.werktag(l.aenderung, -7), nb = a.von === "nb";
        return { bestellung: a.von === "bestellung", clearing: a.von === "clearing", vomUenb: a.von === "uenb", vomLf: a.von === "bestellung" || a.von === "clearing", nna: !!a.nna, bk: !a.nna, uenb: mitUenb(l),
          modul1: l.anlass === "modul1", bkBestellung: !a.nna && a.von === "bestellung", neuerBilanzkreis: neuerBk(l), neuerVerbrauch: !a.nna && !neuerBk(l), profil: !mitUenb(l),
          frist2: l.ausloesung <= in2, frist7: l.ausloesung <= in7, aenderung: nb ? true : undefined };
      },
      // A = Auslöser, D = neue Daten vom NB: am Werktag nach dem Bearbeitungsstand oder, wenn der NB selbst ändert, sofort
      anker: function (l, F) { return { A: l.ausloesung, D: ANLASS[l.anlass].von === "nb" ? l.ausloesung : F.werktag(l.ausloesung, 2) }; },
      // Vorlauf der Bestellung nach E_0595: 2 Werktage bei Modul 1, 7 bei Bilanzkreis und Verbrauchsprognose
      frist: function (l, F, aktion) {
        var a = ANLASS[l.anlass], wt = l.anlass === "modul1" ? 2 : !a.nna && a.von === "bestellung" ? 7 : 0;
        return aktion.teil + aktion.nr === "O1" && wt ? { art: "ÜT", bis: F.werktag(l.aenderung, -wt) } : null;
      },
      // Verwendungszeiträume: bisherige Daten ab morgen, neue ab dem Änderungsdatum; der LF erwartet sie einen Monat später
      zeitscheiben: function (l, F, morgen, spec, m) {
        var art = (spec || {}).art || "gueltig", ohne = l.anlass === "zahlung", z = [];
        var schneide = function (tag, mit, leer) {
          var n = 0;
          if (morgen < tag) z.push({ code: ohne ? leer : mit, leer: ohne, id: String(++n), ab: F.datum(morgen), bis: F.datum(tag), neu: false });
          z.push({ code: mit, id: String(n + 1), ab: F.datum(tag), neu: true });
        };
        if (m.eigene && art === "gueltig") return [{ code: "Z49", id: "1", ab: F.datum(morgen), neu: false }];
        if (art === "clearing") z.push({ code: "Z47", id: "1", ab: F.datum(morgen), neu: false });
        schneide(art === "erwartet" ? folgemonat(l.aenderung, F) : l.aenderung, art === "gueltig" ? "Z49" : "Z48", art === "gueltig" ? "Z53" : "Z55");
        return z;
      },
      werteJe: function (l, z) {
        var mit = l.anlass === "nbNna" ? !z.neu : z.neu && l.anlass !== "zahlung", art = { Z49: ["Z50", "Z01", "Z45", "Z21"], Z48: ["Z51", "Z80", "Z82", "Z85"], Z47: ["Z52", "Z81", "Z83", "Z86"] }[z.code];
        return { rffTermin: art[0], seqMalo: art[1], seqNetz: art[2], seqProfil: art[3], zeitraum: z.id, terminNna: "31.12." + z.ab.slice(-4), naechsteNna: z.bis ? null : z.ab.slice(-4),
          vertrag: l.anlass === "zahlung" ? "Z08" : "Z09", // Zahlt der LF nach Bestellung, hat der Kunde einen eigenen Netznutzungsvertrag
          artikel: ["1-02-0-001", "1-02-0-002"].concat(mit ? ["1-02-0-015"] : []),
          verbrauch: mitUenb(l) ? null : neuerBk(l) || !z.neu ? l.verbrauch : l.verbrauchNeu, bilanzkreis: neuerBk(l) && z.neu ? l.bilanzkreisNeu : l.bilanzkreis };
      },
      werte: function (l, alle, F) {
        var a = ANLASS[l.anlass], u = mitUenb(l);
        return { UENB: l.UENB, regelzone: l.regelzone, bilanzierungsgebiet: l.bilanzierungsgebiet, aenderung: F.datum(l.aenderung), produkt: a.produkt || "", eigenschaft: a.eigenschaft || null, wert: a.wert ? l[a.wert] : null,
          zeitreihentyp: u ? "LGS" : "SLS", aggregation: u ? "ZA9" : "ZA8", prognose: u ? "ZC0" : "ZA6", standardlastprofil: u ? null : "E02" };
      },
      angaben: function (l) {
        var bk = !ANLASS[l.anlass].nna, u = mitUenb(l);
        return { rollen: ["LFN", "NB"].concat(bk ? ["UENB"] : [], u ? ["MSB"] : []), verschieden: [["LFN", "NB"]].concat(bk ? [["NB", "UENB"], ["LFN", "UENB"]] : []), bilanzkreise: bk ? ["bilanzkreis", "regelzone", "bilanzierungsgebiet"].concat(neuerBk(l) ? ["bilanzkreisNeu"] : []) : [],
          termine: [["ausloesung", "Auslösung"], ["aenderung", "Änderungsdatum"]] };
      },
      einwaende: function (l, feld, F) {
        if (ANLASS[l.anlass].nna) return;
        // Eine zu späte Bestellung ist erlaubt: Der NB lehnt sie dann ab (E_0595)
        feld("aenderung", l.aenderung > l.ausloesung, "Bilanzkreis und Verbrauchsprognose sind kritische Daten: Das Änderungsdatum muss nach dem Auslöser liegen.");
        if (neuerBk(l)) feld("bilanzkreisNeu", l.bilanzkreisNeu !== l.bilanzkreis, "Der neue Bilanzkreis muss sich vom bisherigen unterscheiden.");
        else feld("verbrauchNeu", /^(0|[1-9]\d{0,8})$/.test(l.verbrauchNeu) && l.verbrauchNeu !== l.verbrauch, "Die neue Prognose als ganze Zahl in kWh angeben, anders als die bisherige.");
      },
      kurz: function (l, F) { return ANLASS[l.anlass].text + ", Änderung zum " + F.datumMitTag(l.aenderung); },
      felder: [
        ["Änderung"], ["stand", "Formatstand"], ["anlass", "Auslöser", "breit"], ["ausloesung", "Bestellt oder festgestellt am"], ["aenderung", "Änderungsdatum (0 Uhr)"],
        ["verbrauch", "Bisherige Prognose in kWh"], ["verbrauchNeu", "Neue Prognose in kWh"], ["bilanzkreis", "Bisheriger Bilanzkreis (EIC)"], ["bilanzkreisNeu", "Neuer Bilanzkreis (EIC)"],
        ["uenbAggregiert", "Bilanzierung mit Viertelstundenwerten, der ÜNB aggregiert"],
        ["Marktpartner (MP-ID)"], ["LFN", "LF"], ["NB", "NB"], ["UENB", "ÜNB"], ["MSB", "MSB (grundzuständig)"],
        ["Lieferstelle"], ["malo", "Marktlokation"], ["regelzone", "Regelzone (EIC)"], ["bilanzierungsgebiet", "Bilanzierungsgebiet (EIC)"]],
      schalter: { uenbAggregiert: [] },
      auswahl: { anlass: [
        ["modul1", "LF bestellt Netzentgelt nach Modul 1 (17133)", []], ["zahlung", "LF bestellt: Er zahlt künftig die Netznutzung statt des Kunden (17133)", []],
        ["clearingNna", "LF meldet Datenschiefstand Netznutzung: Modul 1 fehlt (55220)", []], ["nbNna", "NB ändert Netznutzung: Modul 1 entfällt (55218)", []],
        ["verbrauch", "LF bestellt andere Verbrauchsprognose (17133)", ["verbrauchNeu"]], ["bilanzkreis", "LF bestellt anderen Bilanzkreis (17133)", ["bilanzkreisNeu", "uenbAggregiert"]],
        ["clearingBk", "LF meldet Datenschiefstand Verbrauchsprognose (55156)", ["verbrauchNeu"]], ["nbBk", "NB ändert Verbrauchsprognose (55126)", ["verbrauchNeu"]],
        ["uenb", "ÜNB meldet Datenschiefstand Bilanzkreis (55614)", ["bilanzkreisNeu"]]] }
    },
    start: {},
    abgeleitet: { meldung: ["clearing", "vomUenb"], korrektur: ["korrekturLf", "korrekturUenb"] },
    reihenfolge: [[["vomLf", "nna"], ["O", "W"]], [["vomLf", "bk"], ["O", "Q"]], ["vomUenb", ["U", "Q"]], ["nna", ["W"]], ["bk", ["Q"]]],
    weichen: { netzMelden: [EIGEN], bilanzMelden: [EIGEN], uenbMelden: [EIGEN, ["abweichung", "LF hat Anmerkungen", "LF ohne Anmerkung"], KORREKTUR], bilanzStand: [["uenbAbweichung", "ÜNB hat einen Fehler gemeldet", "ÜNB hat keinen Fehler gemeldet"], KORREKTUR],
      uenbStand: [KORREKTUR] },
    schluss: [
      { wenn: "!aenderung", titel: "Die Abrechnungsdaten bleiben unverändert", text: "Die bisher übermittelten Daten gelten weiter. Wer die Änderung angestoßen hat, prüft den Grund und bestellt sie bei Bedarf erneut." },
      { wenn: "eigene", gut: true, titel: "Der NB bleibt bei seinen Daten", text: "Er hat sie noch einmal geschickt, damit der Empfänger den Datenschiefstand in seinem System beheben kann." },
      { wenn: "korrektur", gut: true, titel: "Der NB passt die Abrechnungsdaten noch einmal an", text: "Er schickt eine neue Nachricht mit Gültigkeit zum selben Termin. Bis dahin gelten die übermittelten Daten." },
      { gut: true, titel: "Die neuen Abrechnungsdaten gelten", text: "Ab dem Änderungsdatum rechnen alle Beteiligten mit den neuen Daten." }],
    teile: [
      { id: "O", titel: "Bestellung einer Änderung von LF an NB", quelle: "GPKE Teil 2, Kap. 3.1.3.2",
        diagramm: { rollen: ["LFN", "NB"], start: ["1"], antwort: ["2"], inhalt: ["1", "2",
          { art: "opt", zweige: [{ wenn: "wenn eine Änderung der Abrechnungsdaten vorzunehmen ist", inhalt: [
            { art: "alt", zweige: [{ wenn: "wenn es um Abrechnungsdaten zur Netznutzungsabrechnung geht", inhalt: ["3"] }, { wenn: "sonst", inhalt: ["4"] }] }] }] }] } },
      { id: "U", titel: "Bestellung einer Änderung von ÜNB an NB", quelle: "GPKE Teil 2, Kap. 3.1.3.3",
        diagramm: { rollen: ["UENB", "NB"], start: ["1"], antwort: ["2"], inhalt: ["1", "2", { art: "opt", zweige: [{ wenn: "wenn eine Änderung der Abrechnungsdaten vorzunehmen ist", inhalt: ["3"] }] }] } },
      { id: "W", titel: "Abrechnungsdaten Netznutzungsabrechnung", quelle: "GPKE Teil 2, Kap. 3.1.1",
        diagramm: { rollen: ["NB", "LFN"], start: [], antwort: [], inhalt: ["1", "2", { art: "opt", zweige: [{ wenn: "wenn der LF einen anderen Inhalt erwartet", inhalt: ["3"] }] },
          { art: "opt", zweige: [{ wenn: "bei unterjähriger Zuordnung des LF und Abrechnung mit Arbeits- und Leistungspreis", inhalt: ["4"] }] }] } },
      { id: "Q", titel: "Abrechnungsdaten Bilanzkreisabrechnung", quelle: "GPKE Teil 2, Kap. 3.1.2",
        diagramm: { rollen: ["NB", "LFN", "UENB"], start: [], antwort: [], inhalt: [
          { art: "par", zweige: [
            { wenn: "immer, gegenüber dem LF", inhalt: ["1", "2", { art: "opt", zweige: [{ wenn: "wenn der LF einen anderen Inhalt erwartet", inhalt: ["3"] }] }] },
            { wenn: "wenn für den ÜNB relevant, gegenüber dem ÜNB", inhalt: ["4", "5", { art: "opt", zweige: [{ wenn: "wenn der ÜNB einen anderen Inhalt erwartet", inhalt: ["6"] }] }] }] },
          { art: "opt", zweige: [{ wenn: "wenn sich Daten für die Ersatzwertbildung ändern, gegenüber dem MSB", inhalt: ["7"] }] },
          { art: "opt", zweige: [{ wenn: "bei Bilanzierung mit Viertelstundenwerten", inhalt: ["8"] }] }] } }],
    aktionen: aktionen,
    ebd: {
      E_0595: { fest: { "10": ["bestellung", "Ergibt sich aus der eingegangenen Nachricht."], "15": ["modul1", "Steht als Produkt in der Bestellung."], "17": ["frist2", "Ergibt sich aus Eingang und Änderungsdatum."], "30": [false, "Steht als Produkt in der Bestellung."],
          "90": ["bkBestellung", "Steht als Produkt in der Bestellung."], "100": ["frist7", "Ergibt sich aus Eingang und Änderungsdatum."], "105": ["neuerBilanzkreis", "Steht als Produkt in der Bestellung."],
          "220": [true, "Die Meldung nennt auch die erwarteten Daten."], "240": [true, "Die Meldung nennt auch die erwarteten Daten."] },
        normal: { "110": true, "120": true, "200": true, "210": true, "230": true, "250": true } },
      E_0613: { fest: { "20": [true, "Die Meldung nennt auch die erwarteten Daten."], "40": [true, "Die Meldung nennt auch die erwarteten Daten."] }, normal: { "10": true, "30": true, "50": true } },
      E_0618: { fest: { "10": [false, "Der ÜNB hat eine Anmerkung gemeldet."] }, normal: { "20": true } },
      E_0619: { fest: { "10": [false, "Der LF hat eine Anmerkung gemeldet."] }, normal: { "20": false } },
      E_0620: { fest: { "10": [false, "Der LF hat eine Anmerkung gemeldet."] }, normal: { "20": false } }
    },
    wege: [
      { id: "ueblich", text: "Neue Daten werden übernommen", wahl: {} },
      { id: "abgelehnt", text: "NB sagt die Bestellung ab", wenn: "bestellung", wahl: { bestellungPruefen: { option: "nein", antworten: { E_0595: { "200": false } } } } },
      { id: "unveraendert", text: "NB bleibt bei seinen Daten", wenn: "meldung", wahl: { schiefstandPruefen: { option: "nein", antworten: { E_0595: { "230": false } } }, uenbPruefen: { option: "nein", antworten: { E_0613: { "30": false } } } } },
      { id: "eigene", text: "NB schickt seine Daten erneut", wenn: "meldung", wahl: { schiefstandPruefen: { option: "eigene", antworten: { E_0595: { "210": false, "250": false } } }, uenbPruefen: { option: "eigene", antworten: { E_0613: { "10": false, "50": false } } } } },
      { id: "abweichung", text: "LF erwartet die Änderung später", wahl: { netzMelden: { option: "nein" }, bilanzMelden: { option: "nein" } } },
      { id: "uenbFehler", text: "ÜNB meldet einen ungültigen Bilanzkreis", wenn: "uenb", wahl: { uenbMelden: { option: "nein" } } }
    ],
    aufgaben: aufgaben,
    nachrichten: nachrichten,
    namen: Object.assign({}, L.namen, { "9991000002496": "Netzentgelte aufgrund netzorientierter Steuerung", "9991000002579": "pauschale Netzentgeltreduzierung (Modul 1)", "9991000002537": "Zahler der Netznutzung", "9991000002694": "Lieferant",
      "9991000002561": "Jahresverbrauchsprognose", "9991000002553": "Bilanzkreis", "1-02-0-001": "Grundpreis", "1-02-0-002": "Arbeitspreis", "1-02-0-015": "Pauschale Reduzierung nach Modul 1", SLS: "Standardlastprofile", LGS: "Lastgänge", H0: "Haushalt" })
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufAbrechnungsdaten);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufAbrechnungsdaten;
