// ablauf-netznutzung.js - Ablauf „Lieferschein und Netznutzungsabrechnung Strom, verbrauchende Marktlokation“ für die Seite
// prozesskette.html. Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 2, Kap. 3.2.1
// (bisher gemessene Arbeits- und Leistungswerte), 3.2.3 (Lieferschein) und 3.3 (Netznutzungsabrechnung).
//
// `art` nennt die Rechnung: Jahresrechnung mit Grund- und Arbeitspreis, Monatsrechnung mit Leistungs- und Arbeitspreis nach einem
// Lieferbeginn im laufenden Jahr oder Abschlagsrechnung. `fehler` baut einen Fehler des NB ein: eine falsche Menge im Lieferschein
// oder einen falschen Preis in der Rechnung. Ohne Fehler ist jede Ablehnung des LF unberechtigt.
//   - Beträge und Verweise der Antworten kommen aus den Nachrichten, auf die sie sich beziehen.
//   - Zeiten: Jede Nachricht folgt auf die vorige (Anker L); die Rechnung wartet die Rückmeldefrist zum Lieferschein ab.
//   - Die Prüfung der Rechnung (E_0406, E_0407) hat über 200 Prüfschritte je Position. Statt sie abzufragen, zeigt der Ablauf
//     den Weg zur gewählten Antwort (`rechnungsweg`).
var ablaufNetznutzung = (function (L) {
  "use strict";
  var LS = ["13019", "13016"], LS2 = ["13019_2", "13016_2"], RE = ["31001", "31002"], RE2 = ["31001_2", "31002_2"], STORNO = ["31004"];
  var UST = 19, ZIEL_WT = 14;
  var runde = function (x) { return Math.round((x + (x < 0 ? -1e-9 : 1e-9)) * 100) / 100; };
  var tage = function (l) { return Math.round((Date.UTC.apply(null, teile(l.bis)) - Date.UTC.apply(null, teile(l.von))) / 864e5); };
  function teile(t) { return [+t.slice(0, 4), t.slice(5, 7) - 1, +t.slice(8, 10)]; }
  var spitze = function (l) { return Math.max.apply(null, [l.leistung, l.vorLeistung1].concat(vormonate(l) > 1 ? [l.vorLeistung2] : []).map(Number)); };
  var vormonate = function (l) { return Math.min(2, +l.von.slice(5, 7) - 1); };
  var monat = function (l, zurueck) { return ("0" + (l.von.slice(5, 7) - zurueck)).slice(-2) + "." + l.von.slice(0, 4); };

  // Positionen einer Rechnung mit Mengen, Preisen und Beträgen
  function rechnung(l, menge, preisFalsch) {
    var d = tage(l), p = function (artikel, art, menge, einheit, je, preis) {
      var netto = runde(menge * (je ? d : 1) * preis);
      return { artikel: artikel, artikelArt: art, menge: String(menge), einheit: einheit, tage: je ? String(d) : undefined, proTag: je ? "DAY" : undefined, preis: String(preis), netto: netto }; };
    var falsch = function (x) { return preisFalsch ? l.preisFalsch : x; };
    var liste = l.art === "abschlag" ? [p("9990001000376", "Z01", 1, "H87", false, preisFalsch ? l.abschlagFalsch : l.abschlag)]
      : l.art === "monat" ? [p("1-01-7-003", "Z09", spitze(l), "KWT", true, l.leistungspreis), p("1-01-7-004", "Z09", Number(menge), "KWH", false, falsch(l.arbeitspreis))]
      : [p("1-02-0-001", "Z09", 1, "H87", true, l.grundpreis), p("1-02-0-002", "Z09", Number(menge), "KWH", false, falsch(l.arbeitspreis))];
    var netto = runde(liste.reduce(function (s, x) { return s + x.netto; }, 0)), steuer = runde(netto * UST / 100);
    liste.forEach(function (x, i) { x.nr = String(i + 1); x.netto = x.netto.toFixed(2); });
    return { positionen: liste, netto: netto.toFixed(2), steuer: steuer.toFixed(2), brutto: runde(netto + steuer).toFixed(2) };
  }

  // ---- Prüfweg durch E_0406 und E_0407 ----
  // Prüfschritte, die eine richtige Rechnung mit „ja“ beantwortet; `je`: hängt von Rechnung und Position ab, alle übrigen „nein“
  var RICHTIG = "0 1 4 7 10 13 20 24 25 28 55 58 62 64 67 70 73 76 77 79 80 130 200 220 305 320 325 330 335 340 345 350 400 420 425 450 470 475 480 494 495 500 810 815 816 820 825 830 900 905 910 921 925 927 930".split(" ");
  var WEITERE = ["105", "230", "399", "599", "799"];   // „Sind noch weitere Rechnungspositionen zu prüfen?“
  function rechnungsweg(abweichung) {   // { nr: Prüfschritt mit anderer Antwort je Art, kopf: Abweichung im Kopfteil }
    return function (lauf, baum) {
      var l = lauf.lage, m = lauf.merkmale, abs = l.art === "abschlag", mon = l.art === "monat", n = abs ? 1 : 2, pos = 1, weg = [], anders = (abweichung || {})[l.art] || (abweichung || {}).alle;
      var nr = Object.keys(baum.verzweigungen).sort(function (x, y) { return x - y; })[0];
      var gestellt = lauf.nachrichten.filter(function (x) { return /^3100[12]/.test(x.pid); }).pop();   // die zuletzt gestellte Rechnung
      var je = { "22": abs && !!gestellt && new Date(gestellt.zeit) < Date.UTC.apply(null, teile(l.bis)), "23": abs, "52": abs, "75": abs, "140": abs, "61": !!m.lsAbgelehnt && !m.lsKorrigiert, "74": l.von >= "2026-01-01", "110": !abs, "145": !abs && !mon, "150": mon, "920": abs || mon };
      while (baum.verzweigungen[nr] && weg.length < 300) {
        var arbeit = pos === n, ja = nr in je ? je[nr] : nr === "427" || nr === "502" ? !arbeit : nr === "540" ? arbeit : WEITERE.indexOf(nr) >= 0 ? pos < n : nr === "800" ? !!anders : RICHTIG.indexOf(nr) >= 0;
        if (nr === anders && arbeit || nr === anders && Number(nr) < 100) ja = !ja;
        weg.push(nr + (ja ? "j" : "n"));
        if (WEITERE.indexOf(nr) >= 0 && ja) pos++;
        nr = baum.verzweigungen[nr].find(function (v) { return v[0] === ja; })[1];
      }
      return weg.join(" ");
    };
  }
  var geprueft = function (ebd, abweichung) { return [{ ebd: ebd, weg: rechnungsweg(abweichung) }]; };

  // ---- Zeitleiste ----
  var KEIN_LS = ["abschlag", "Eine Abschlagsrechnung braucht keinen Lieferschein."], KEIN_STORNO = "Der NB storniert keine Rechnung.", KEINE_NEUE = "Der NB korrigiert nichts.";
  var aktionen = [
    { teil: "M", nr: "1", titel: "Bisher gemessene Arbeits- und Leistungswerte", von: "NB", an: "LFN", pids: ["13015"], wenn: "monat", ohne: "Nur nach einem Lieferbeginn im laufenden Jahr und bei Abrechnung mit Leistungspreis.",
      hinweis: "Arbeit seit Jahresbeginn und die zwei höchsten Monatsmaxima vor dem Lieferbeginn." },
    { teil: "S", nr: "1", titel: "Lieferschein", von: "NB", an: "LFN", pids: LS, wenn: "lieferschein", ohne: [KEIN_LS], fristText: "vor dem Versand der Netznutzungsrechnung", hinweis: "13019 bei Grund- und Arbeitspreis, 13016 mit Leistungsmaximum." },
    { teil: "S", nr: "2", titel: "Rückmeldung auf Lieferschein", von: "LFN", an: "NB", pids: ["21035"], wenn: ["lieferschein", "lsRueckmeldung"], ohne: [KEIN_LS, "Der LF meldet nichts zurück. Mit Ablauf der Frist gilt der Lieferschein als genehmigt."],
      frist: { art: "ÜT", nach: LS, wt: 2 }, fristText: "spätestens 2. Werktag nach dem Lieferschein" },
    { teil: "S", nr: "3", titel: "Widerspruch gegen Ablehnung", von: "NB", an: "LFN", pids: ["29002"], wenn: ["lieferschein", "lsWidersprochen"], ohne: [KEIN_LS, ["!lsAbgelehnt", "Der LF hat den Lieferschein nicht abgelehnt."], "Der NB korrigiert den Lieferschein."], fristText: "unverzüglich nach der Ablehnung" },
    { teil: "S", nr: "4", titel: "Stornierung Lieferschein", von: "NB", an: "LFN", pids: ["13006"], wenn: ["lieferschein", "lsKorrigiert"], ohne: [KEIN_LS, "Der Lieferschein bleibt bestehen."], fristText: "unverzüglich nach Kenntnis von Fehlern" },
    { teil: "S", nr: "1", zusatz: "neu", titel: "Neuer Lieferschein", von: "NB", an: "LFN", pids: LS2, wenn: ["lieferschein", "lsKorrigiert"], ohne: [KEIN_LS, "Der Lieferschein bleibt bestehen."], fristText: "vor dem Versand der neuen Rechnung" },
    { teil: "S", nr: "2", zusatz: "neu", titel: "Rückmeldung auf den neuen Lieferschein", von: "LFN", an: "NB", pids: ["21035_2"], wenn: ["lieferschein", "lsKorrigiert", "lsNeuRueckmeldung"], ohne: [KEIN_LS, ["!lsKorrigiert", "Der Lieferschein bleibt bestehen."], "Der LF meldet nichts zurück. Mit Ablauf der Frist gilt der Lieferschein als genehmigt."],
      frist: { art: "ÜT", nach: LS2, wt: 2 }, fristText: "spätestens 2. Werktag nach dem Lieferschein" },
    { teil: "S", nr: "5", titel: "ref Netznutzungsabrechnung", von: "NB", ref: true, pids: ["31002"], wenn: "lieferschein", ohne: [KEIN_LS], verweis: "R1" },
    { teil: "R", nr: "1", titel: "Netznutzungsrechnung", von: "NB", an: "LFN", pids: RE, fristText: "unverzüglich, frühestens nach Genehmigung des Lieferscheins", hinweis: "Zahlungsziel mindestens 10 Werktage nach dem Empfang." },
    { teil: "R", nr: "2", titel: "Antwort", von: "LFN", an: "NB", pids: ["33001", "33003", "33004"], frist: { art: "ÜT", vor: "zahlungsziel", wt: 4 }, fristText: "spätestens 4. Werktag vor dem Zahlungsziel", hinweis: "33001 bestätigt die Zahlung, 33003 lehnt im Kopfteil ab, 33004 je Position." },
    { teil: "R", nr: "3", titel: "Mitteilung, dass die ursprüngliche Netznutzungsrechnung korrekt war", von: "NB", an: "LFN", pids: ["29001"], wenn: "widersprochen", ohne: [["!abgelehnt", "Der LF hat die Rechnung nicht abgelehnt."], "Der NB storniert die Rechnung."], frist: { art: "ÜT", vor: "zahlungsziel", wt: 2 }, fristText: "spätestens 2. Werktag vor dem Zahlungsziel" },
    { teil: "R", nr: "4", titel: "Antwort", von: "LFN", an: "NB", pids: ["33001_2", "33003_2"], wenn: "widersprochen", ohne: [["!abgelehnt", "Der LF hat die Rechnung nicht abgelehnt."], "Der NB storniert die Rechnung."], frist: { art: "ÜT", vor: "zahlungsziel", wt: 0 }, fristText: "spätestens zum Zahlungsziel" },
    { teil: "R", nr: "5", titel: "Storno der ursprünglichen Rechnung", von: "NB", an: "LFN", pids: STORNO, wenn: "storniert", ohne: KEIN_STORNO, fristText: "unverzüglich nach Feststellung" },
    { teil: "R", nr: "6", titel: "Antwort", von: "LFN", an: "NB", pids: ["33001_3", "33002"], wenn: ["storniert", "stornoNachZahlung"], ohne: [["!storniert", KEIN_STORNO], "Der LF hatte die Zahlung nicht bestätigt, er antwortet nicht."], fristText: "unverzüglich nach dem Storno" },
    { teil: "R", nr: "7", titel: "ref Übermittlung des Lieferscheins zur Netznutzungsabrechnung", von: "NB", ref: true, pids: [], wenn: ["storniert", "mengenfehler", "~stornoAbgelehnt"], ohne: [["!storniert", KEIN_STORNO], ["stornoAbgelehnt", "Der LF hat den Storno abgelehnt."], "Die Menge im Lieferschein stimmt."], verweis: "S4" },
    { teil: "R", nr: "1", zusatz: "neu", titel: "Neue Netznutzungsrechnung", von: "NB", an: "LFN", pids: RE2, wenn: ["storniert", "~stornoAbgelehnt"], ohne: [["stornoAbgelehnt", "Der LF hat den Storno abgelehnt."], KEINE_NEUE], fristText: "unverzüglich nach der Korrektur" },
    { teil: "R", nr: "2", zusatz: "neu", titel: "Antwort auf die neue Rechnung", von: "LFN", an: "NB", pids: ["33001_4"], wenn: ["storniert", "~stornoAbgelehnt"], ohne: [["stornoAbgelehnt", "Der LF hat den Storno abgelehnt."], KEINE_NEUE], frist: { art: "ÜT", vor: "zahlungszielNeu", wt: 4 }, fristText: "spätestens 4. Werktag vor dem Zahlungsziel" }
  ];

  // ---- Aufgaben ----
  var ENTKRAEFTET = "Der NB begründet, warum die Rechnung richtig ist, und entkräftet den Ablehnungsgrund.";
  var UNENTDECKT = [["fehlerOffen", "Fehler des NB ist unentdeckt", "Rechnung ist richtig"]];
  var ABGELEHNT = { abgelehnt: true, bezahlt: false };
  // Die Entscheidungsbäume verlangen den Wert, den der LF erwartet. Ohne Fehler des NB irrt sich der LF.
  var erwarteterPreis = function (l) { return "Erwarteter Preis: " + (l.fehler === "preis" ? l.arbeitspreis : (l.arbeitspreis * 0.9).toFixed(4)) + " EUR/kWh"; };
  var ablehnung = function (id, wenn, text, code, ebd, abweichung, grund, bemerkung) {
    var o = { id: id, wenn: wenn, text: text, nachrichten: [code === "A02" ? "33003" : "33004"], code: code, ebd: ebd, pruefung: geprueft(ebd, abweichung), setzt: Object.assign({ zuordnungStrittig: grund === "zuordnung", mengeStrittig: grund === "menge", preisStrittig: grund === "preis" }, ABGELEHNT) };
    if (bemerkung) o.bemerkung = { [code]: bemerkung };
    return o; };
  var neuerLieferschein = function (wenn, setzt) { return ["turnus", "monat"].map(function (a, i) {
    return { id: "korrigieren" + (i ? "Monat" : ""), text: "Stornieren und richtigen Lieferschein senden", wenn: [a].concat(wenn), nachrichten: ["13006", LS2[i]], setzt: setzt }; }); };
  var aufgaben = [
    { id: "werte", rolle: "NB", wenn: "monat", titel: "Bisher gemessene Arbeits- und Leistungswerte übermitteln", hinweis: "Der LF braucht das bisherige Jahresmaximum, um Lieferschein und Rechnung zu prüfen.", optionen: [{ id: "senden", text: "Werte senden", nachrichten: ["13015"] }] },
    { id: "lieferschein", rolle: "NB", wenn: "lieferschein", titel: "Lieferschein zur Rechnung übermitteln", hinweis: "Er enthält die Energiemenge des Abrechnungszeitraums, die danach auf der Rechnung steht.", optionen: [
      { id: "turnus", text: "Lieferschein senden", wenn: "turnus", nachrichten: ["13019"] }, { id: "monat", text: "Lieferschein mit Leistungsmaximum senden", wenn: "monat", nachrichten: ["13016"] }] },
    { id: "lieferscheinPruefen", rolle: "LFN", wenn: "lieferschein", titel: "Lieferschein prüfen", auf: LS, baeume: [{ ebd: "E_0456" }], hinweis: "Verglichen wird mit den Werten, die der MSB übermittelt hat.", optionen: [
      { id: "ja", text: "Zustimmen", codes: ["A05"], nachrichten: ["21035"], setzt: { lsRueckmeldung: true, lsAngenommen: true, lsAbgelehnt: false, lsWidersprochen: false, lsVorab: false } },
      { id: "nein", text: "Ablehnen", codes: ["A03", "A04", "A07", "A08", "A10", "A12", "A15", "A16"], nachrichten: ["21035"], setzt: { lsRueckmeldung: true, lsAngenommen: false, lsAbgelehnt: true } },
      { id: "schweigt", text: "Nicht antworten", nachrichten: [], setzt: { lsRueckmeldung: false, lsAngenommen: true, lsAbgelehnt: false, lsWidersprochen: false, lsVorab: false } }] },
    { id: "lieferscheinReklamation", rolle: "NB", wenn: "lsAbgelehnt", titel: "Ablehnung des Lieferscheins prüfen", auf: "21035", optionen: neuerLieferschein(["mengenfehler"], { lsVorab: true, lsWidersprochen: false }).concat([
      { id: "widersprechen", text: "Lieferschein ist richtig, widersprechen", nachrichten: ["29002"], code: "28", ebd: "S_0108", bemerkung: { "28": "Die Energiemenge entspricht den vom MSB übermittelten Werten." }, setzt: { lsWidersprochen: true, lsVorab: false } }]) },
    { id: "neuenLieferscheinPruefen", rolle: "LFN", wenn: "lsKorrigiert", titel: "Neuen Lieferschein prüfen", auf: LS2, optionen: [
      { id: "ja", text: "Zustimmen", nachrichten: ["21035_2"], code: "A05", ebd: "E_0456", setzt: { lsNeuRueckmeldung: true, lsNeuAngenommen: true } }, { id: "schweigt", text: "Nicht antworten", nachrichten: [], setzt: { lsNeuRueckmeldung: false, lsNeuAngenommen: true } }] },
    { id: "rechnung", rolle: "NB", wenn: "rechnungReif", titel: "Netznutzungsrechnung stellen", hinweis: "Das Zahlungsziel liegt 14 Werktage nach der Rechnung.", optionen: [
      { id: "abschlag", text: "Abschlagsrechnung senden", wenn: "abschlag", nachrichten: ["31001"], setzt: { gestellt: true } }, { id: "rechnung", text: "Rechnung senden", wenn: "!abschlag", nachrichten: ["31002"], setzt: { gestellt: true } }] },
    { id: "rechnungPruefen", rolle: "LFN", wenn: "gestellt", titel: "Netznutzungsrechnung prüfen", auf: RE, hinweis: "Eine Rechnung wird ganz bezahlt oder ganz abgelehnt.", optionen: [
      { id: "zahlen", text: "Zahlung bestätigen", wenn: "!preisfehler", nachrichten: ["33001"], pruefung: geprueft("E_0406"), setzt: { bezahlt: true, abgelehnt: false, widersprochen: false } },
      ablehnung("preisTurnus", "turnus", "Ablehnen: falscher Arbeitspreis", "A35", "E_0406", { turnus: "350" }, "preis", erwarteterPreis),
      ablehnung("preisMonat", "monat", "Ablehnen: falscher Arbeitspreis", "A47", "E_0406", { monat: "500" }, "preis", erwarteterPreis),
      ablehnung("hoehe", "abschlag", "Ablehnen: Höhe des Abschlags nicht plausibel", "A26", "E_0406", { abschlag: "200" }, "preis", function (l) { return "Erwartete Abschlagshöhe: " + (l.fehler === "preis" ? l.abschlag : runde(l.abschlag * 0.8).toFixed(2)) + " EUR netto"; }),
      ablehnung("mengeTurnus", "turnus", "Ablehnen: Menge weicht vom Lieferschein ab", "A33", "E_0406", { turnus: "330" }, "menge"),
      ablehnung("mengeMonat", "monat", "Ablehnen: Menge weicht vom Lieferschein ab", "A45", "E_0406", { monat: "475" }, "menge"),
      ablehnung("zuordnung", null, "Ablehnen: Marktlokation nicht im ganzen Zeitraum zugeordnet", "A02", "E_0406", { alle: "4" }, "zuordnung", function (l, F) { return "Erwarteter Abrechnungszeitraum: " + F.datum(F.plusTage(l.von, 14)) + " bis " + F.datum(l.bis); }),
      { id: "trotzdem", text: "Fehler übersehen, Zahlung bestätigen", wenn: "preisfehler", nachrichten: ["33001"], setzt: { bezahlt: true, abgelehnt: false, widersprochen: false } }] },
    { id: "nichtzahlung", rolle: "NB", wenn: "abgelehnt", titel: "Ablehnung der Rechnung prüfen", auf: ["33003", "33004"], optionen: [
      { id: "stornieren", text: "Fehler bestätigt, Rechnung stornieren", wenn: "fehlerOffen", nachrichten: ["31004"], setzt: { storno: true, stornoNachZahlung: false, stornoAbgelehnt: false, widersprochen: false } }].concat(
      [["zuordnungStrittig", "Z58", "Zuordnung wurde bestätigt, widersprechen"], ["mengeStrittig", "Z62", "Richtige Menge wurde übersendet, widersprechen"], ["preisStrittig", "A99", "Rechnung ist richtig, widersprechen"]].map(function (x) {
        var o = { id: "widersprechen" + x[1], text: x[2], wenn: x[0], nachrichten: ["29001"], code: x[1], ebd: "S_0109", setzt: { widersprochen: true, storno: false } };
        if (x[1] === "A99") o.bemerkung = { A99: "Der Preis entspricht dem gültigen Preisblatt." };
        return o; })), hinweis: ENTKRAEFTET },
    { id: "erneutPruefen", rolle: "LFN", wenn: "widersprochen", titel: "Rechnung erneut prüfen", auf: "29001", hinweis: "Lehnt der LF noch einmal ab, klären beide den Fall bilateral.", optionen: [
      { id: "zahlen", text: "Einwände entkräftet, Zahlung bestätigen", nachrichten: ["33001_2"], pruefung: geprueft("E_0407"), setzt: { bezahlt: true } },
      { id: "nein", text: "Erneut ablehnen", nachrichten: ["33003_2"], code: "AC1", ebd: "E_0407", pruefung: geprueft("E_0407", { alle: "0" }), bemerkung: { AC1: "Die Begründung entkräftet unseren Einwand nicht." }, setzt: { bezahlt: false, endgueltigAbgelehnt: true } }] },
    { id: "nachZahlung", rolle: "NB", wenn: ["bezahlt", "fehlerOffen"], titel: "Fehler in der bezahlten Rechnung bemerkt?", hinweis: "Eine Korrektur besteht immer aus Storno und neuer Rechnung.", optionen: [
      { id: "stornieren", text: "Rechnung stornieren", nachrichten: ["31004"], setzt: { storno: true, stornoNachZahlung: true } }, { id: "nein", text: "Fehler bleibt unbemerkt", nachrichten: [], setzt: { storno: false, stornoNachZahlung: false } }] },
    { id: "stornoPruefen", rolle: "LFN", wenn: "stornoNachZahlung", titel: "Stornorechnung prüfen", auf: "31004", baeume: [{ ebd: "E_0459" }], hinweis: "Der LF antwortet, weil er die Zahlung der Rechnung schon bestätigt hatte.", optionen: [
      { id: "ja", text: "Storno bestätigen", codes: [""], nachrichten: ["33001_3"], setzt: { stornoAngenommen: true, stornoAbgelehnt: false } },
      { id: "nein", text: "Storno ablehnen", codes: ["A01", "A02", "A03", "A04", "A05", "A06", "A07", "A08", "A99"], nachrichten: ["33002"], bemerkung: { A08: "Bereits abgerechnet mit Rechnungsnummer 4711", A99: "Bitte das Problem hier beschreiben." }, setzt: { stornoAngenommen: false, stornoAbgelehnt: true } }] },
    { id: "lieferscheinKorrektur", rolle: "NB", wenn: ["stornoWirksam", "mengeOffen"], titel: "Lieferschein berichtigen", hinweis: "Der richtige Lieferschein geht vor der neuen Rechnung raus.", optionen: neuerLieferschein([], { lsNach: true }) },
    { id: "neueRechnung", rolle: "NB", wenn: "neuReif", titel: "Neue Rechnung stellen", optionen: [
      { id: "abschlag", text: "Neue Abschlagsrechnung senden", wenn: "abschlag", nachrichten: ["31001_2"], setzt: { neuGestellt: true } }, { id: "rechnung", text: "Neue Rechnung senden", wenn: "!abschlag", nachrichten: ["31002_2"], setzt: { neuGestellt: true } }] },
    { id: "neueRechnungPruefen", rolle: "LFN", wenn: "neuGestellt", titel: "Neue Rechnung prüfen", auf: RE2, optionen: [{ id: "zahlen", text: "Zahlung bestätigen", nachrichten: ["33001_4"], pruefung: geprueft("E_0406"), setzt: { neuBezahlt: true } }] }
  ];

  // ---- Nachrichten ----
  var STEUER = [["TAX+7", "5278", "=" + UST, "", "Umsatzsteuer der Rechnung"], ["TAX+7", "5305", "=S", "", "Umsatzsteuer der Rechnung"]];
  var summen = function (v) { return [["MOA+77", "5004", v + "Brutto"], ["MOA+9", "5004", v + "Brutto"], ["MOA+125", "5004", v + "Netto"], ["MOA+161", "5004", v + "Steuer"]].concat(STEUER); };
  var kopf = [["BGM", "1225", "=9", "", "Rechnungsnummer"], ["DTM+9", "2380", "heute"]].concat([["RFF+VA", "1153", "=VA", "NAD+MS"], ["RFF+VA", "1154", "nbUst", "NAD+MS"],
    ["NAD+DP", "3042", "strasse"], ["NAD+DP", "3164", "ort"], ["NAD+DP", "3251", "plz"], ["NAD+DP", "3207", "=DE"], ["LOC+172", "3225", "malo"]]);
  var zeitraum = function (a, b) { return [["DTM+" + a, "2380", "von", "", a === "155" ? "Abrechnungszeitraum Beginn" : ""], ["DTM+" + b, "2380", "bis", "", b === "156" ? "Abrechnungszeitraum Ende" : ""]]; };
  var POSITION = [["LIN", "1082", "nr", "", "Positionsdaten"], ["LIN", "7140", "artikel", "", "Positionsdaten"], ["LIN", "7143", "artikelArt", "", "Positionsdaten"], ["QTY+47", "6060", "menge"], ["QTY+47", "6411", "einheit"], ["QTY+136", "6060", "tage"], ["QTY+136", "6411", "proTag"],
    ["DTM+155", "2380", "von"], ["DTM+156", "2380", "bis"], ["MOA+203", "5004", "netto"], ["PRI+CAL", "5118", "preis"], ["PRI+CAL", "6411", "proTag"], ["TAX+7", "5278", "=" + UST], ["TAX+7", "5305", "=S"]];
  var invoic = function (art, zeit, bezug) {
    var abs = art === "abschlag", n = { format: "INVOIC", von: "NB", an: "LFN", zeit: zeit, positionen: { aus: "positionen", felder: POSITION },
      felder: kopf.concat(abs ? zeitraum("Z42", "Z43") : zeitraum("155", "156"), abs ? [["IMD+ABS", "7081", "=ABS"]] : [["IMD+JVR", "7081", "rechnungstyp"], ["RFF+Z56", "1154", "preiseVon"]], [["DTM+265", "2380", "ziel"]], summen("")) };
    if (bezug) { n.bezug = bezug; n.bezugFeld = "RFF+ACE"; }
    return n; };
  var stornorechnung = function (zeit) { return { format: "INVOIC", von: "NB", an: "LFN", zeit: zeit, bezug: RE, bezugFeld: "RFF+OI", felderBei: [{ wenn: "!abschlag", felder: zeitraum("155", "156") }, { wenn: "abschlag", felder: zeitraum("Z42", "Z43") }],
    felder: [["BGM+457", "1001", "=457"], ["DTM+171", "2380", "rechnungsdatum"], ["IMD+JVR", "7081", "rechnungstyp"], ["DTM+265", "2380", "zielStorno"]].concat(kopf, summen("storno")) }; };
  var remadv = function (zeit, bezug, doc, v, mehr, bei) { return Object.assign({ format: "REMADV", von: "LFN", an: "NB", zeit: zeit, bezug: bezug, bezugFeld: ["DOC+" + doc, "1004"], felderBei: bei || [],
    felder: [["DOC+" + doc, "1001", "=" + doc], ["MOA+9", "5004", v + "Forderung"], ["DTM+137", "2380", v + "Datum", "", "Rechnungsdatum"]].concat(mehr) }); };
  var zahlt = function (v) { return [["MOA+12", "5004", v + "Forderung", "", "Überweisungsbetrag"], ["MOA+12", "5004", v + "Forderung", "", "Summenbetrag"]]; };
  var NICHTS = [["MOA+12", "5004", "=0", "", "Überweisungsbetrag"], ["MOA+12", "5004", "=0", "", "Summenbetrag"]], GRUND = [["AJT", "4465", "antwortcode", "", "Abweichungsgrund"], ["AJT", "1082", "ebd", "", "Abweichungsgrund"]];
  var FTX = function (codes, abschnitt) { return [{ codes: codes, felder: [["FTX+ABO", "4440", "bemerkung", "", abschnitt]] }]; };
  var arbeitszeit = [["DTM+163", "2380", "ab"], ["DTM+164", "2380", "ende"], ["DTM+306", "2380", "monat"], ["DTM+306", "2379", "monatsformat"]];
  var mscons = function (bgm, qty, zeit, aus, mehr) { return { format: "MSCONS", von: "NB", an: "LFN", zeit: zeit, felder: [["BGM+" + bgm, "1001", "=" + bgm], ["LOC+172", "3225", "malo"]].concat(mehr || []),
    positionen: { aus: aus, felder: [["LIN", "1082", "nr", "", "lfd. Position"], ["PIA+5", "7140", "obis"], ["QTY+" + qty, "6063", "=" + qty], ["QTY+" + qty, "6060", "wert"]].concat(arbeitszeit) } }; };
  var rueckmeldung = function (zeit, bezug) { return { format: "IFTSTA", von: "LFN", an: "NB", zeit: zeit, bezug: bezug, bezugFeld: "RFF+ACW", felder: [["STS+Z25", "9013", "antwortcode"], ["STS+Z25", "1131", "=E_0456"]], felderBei: [
    { codes: ["A05"], felder: [["STS+Z25", "4405", "=Z30"]] }, { codes: ["A03", "A04", "A07", "A08", "A10", "A12", "A15", "A16"], felder: [["STS+Z25", "4405", "=Z31"]] },
    { codes: ["A10", "A16"], felder: [["DTM+163", "2380", "von"], ["DTM+164", "2380", "bis"], ["QTY+Z20", "6063", "=Z20"], ["QTY+Z20", "6060", "mengeRichtig"], ["QTY+Z20", "6411", "=KWH"]] },
    { codes: ["A15"], felder: [["DTM+306", "2380", "spitzeMonat"], ["QTY+Z20", "6063", "=Z20"], ["QTY+Z20", "6060", "leistung"], ["QTY+Z20", "6411", "=KWT"]] }] }; };
  var beleg = function (art, v) { return [["FTX+ACD", "4441", "=" + art], ["FTX+ACD", "4440", v], ["FTX+ACD", "4440", v, "", "", 1], ["FTX+ACD", "4440", "aperak", "", "", 2], ["FTX+ACD", "4440", "aperak", "", "", 3]]; };
  var nachrichten = {
    "13015": mscons("Z27", "220", ["M", 0, "09:00"], "vorwerte", [["RFF+AGI", "1154", "zuordnungNr"]]),
    "13019": mscons("Z41", "Z31", ["S", 0, "09:00"], "lieferung"),
    "13016": mscons("Z42", "Z31", ["S", 0, "09:00"], "lieferung"),
    "21035": rueckmeldung(["L", 1, "10:00"], LS),
    "29002": { format: "COMDIS", von: "NB", an: "LFN", zeit: ["L", 1, "11:00"], bezug: "21035", felder: [["DOC", "1001", "lieferscheinArt", "", "Dokument-/Nachricht-Einzelheiten"], ["DOC", "1004", "lieferscheinNr", "", "Dokument-/Nachricht-Einzelheiten"], ["AJT", "4465", "antwortcode", "", "Begründung der Korrektheit"], ["AJT", "1082", "ebd", "", "Begründung der Korrektheit"], ["FTX+ACB", "4440", "bemerkung"]], bezugFeld: false },
    "13006": { format: "MSCONS", von: "NB", an: "LFN", zeit: ["L", 1, "11:00"], bezug: LS, bezugFeld: "RFF+ACW", felder: [["BGM", "1001", "lieferscheinBgm", "", "Beginn der Nachricht"], ["UNB", "0026", "=EM", "", "Nutzdaten-Kopfsegment"], ["LOC+172", "3225", "malo"]] },
    "13019_2": mscons("Z41", "Z31", ["L", 1, "11:05"], "lieferungNeu"),
    "13016_2": mscons("Z42", "Z31", ["L", 1, "11:05"], "lieferungNeu"),
    "21035_2": rueckmeldung(["L", 1, "10:00"], LS2),
    "31001": invoic("abschlag", ["S", 0, "09:00"]),
    "31002": invoic("rechnung", ["L", 3, "09:00"], LS2.concat(LS)),
    "33001": remadv(["L", 3, "10:00"], RE, "380", "alt", zahlt("alt")),
    "33003": remadv(["L", 3, "10:00"], RE, "380", "alt", NICHTS.concat(GRUND), FTX(["A02"], "Nähere Erläuterung des Abweichungsgrundes")),
    "33004": remadv(["L", 3, "10:00"], RE, "380", "alt", NICHTS.concat([["DLI", "1082", "strittigePosition", "", "Identifikation der Zeile/Position im Dokument"], ["AJT", "4465", "antwortcode", "", "Abweichungsgrund auf Positionsebene"], ["AJT", "1082", "ebd", "", "Abweichungsgrund auf Positionsebene"]]), FTX(["A26", "A35", "A47"], "Nähere Erläuterung des Abweichungsgrundes auf Positionsebene")),
    "29001": { format: "COMDIS", von: "NB", an: "LFN", zeit: ["L", 1, "11:00"], bezug: ["33003", "33004"], bezugFeld: false, felder: [["DOC", "1004", "rechnungsnr", "", "Dokument-/Nachricht-Einzelheiten"], ["MOA+9", "5004", "altForderung"], ["AJT", "4465", "antwortcode", "", "Begründung der Korrektheit"], ["AJT", "1082", "ebd", "", "Begründung der Korrektheit"]],
      felderBei: [{ codes: ["Z58"], felder: beleg("Z08", "zuordnungNr") }, { codes: ["Z62"], felder: beleg("Z07", "lieferscheinNr") }, { codes: ["A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }] },
    "33001_2": remadv(["L", 1, "10:00"], RE, "380", "alt", zahlt("alt")),
    "33003_2": remadv(["L", 1, "10:00"], RE, "380", "alt", NICHTS.concat(GRUND, [["RFF+ACW", "1154", "comdisNr"]]), FTX(["AC1"], "Nähere Erläuterung des Abweichungsgrundes")),
    "31004": stornorechnung(["L", 2, "13:00"]),
    "33001_3": remadv(["L", 1, "10:00"], STORNO, "457", "storno", [["MOA+12", "5004", "stornoForderung", "", "Überweisungsbetrag"], ["MOA+12", "5004", "stornoForderung", "", "Summenbetrag"]]),
    "33002": remadv(["L", 1, "10:00"], STORNO, "457", "storno", [["MOA+12", "5004", "=0", "", "Überweisungsbetrag"], ["MOA+12", "5004", "=0", "", "Summenbetrag"]].concat(GRUND), FTX(["A08", "A99"], "Nähere Erläuterung des Abweichungsgrundes")),
    "31001_2": invoic("abschlag", ["L", 3, "09:00"]),
    "31002_2": invoic("rechnung", ["L", 3, "09:00"], LS2.concat(LS)),
    "33001_4": remadv(["L", 3, "10:00"], RE2, "380", "neu", zahlt("neu"))
  };
  var ZAHL = function (max, stellen) { return new RegExp("^(0|[1-9]\\d{0," + (max - 1) + "})(\\.\\d{1," + stellen + "})?$"); };

  return {
    id: "netznutzung",
    titel: "Lieferschein und Netznutzungsabrechnung Strom",
    umfang: "verbrauchende Marktlokation: Messwerte, Lieferschein, Rechnung, Reklamation und Korrektur",
    seite: L.seite,
    kurz: { LFN: "LF" },
    rollen: { LFN: "Lieferant des Kunden, Zahler der Netznutzung", NB: "Netzbetreiber" },
    ohneRolle: {},
    faelle: [{ id: "turnus", text: "Jahresrechnung" }, { id: "monat", text: "Monatsrechnung mit Leistungspreis" }, { id: "abschlag", text: "Abschlagsrechnung" }, { id: "menge", text: "Falsche Menge im Lieferschein" }, { id: "preis", text: "Falscher Preis in der Rechnung" }],
    lage: {
      vergangen: ["von"], jeFall: ["menge", "mengeFalsch", "arbeitspreis", "preisFalsch"],
      termine: function (beginn, F, fall) {
        var art = fall === "monat" || fall === "abschlag" ? fall : "turnus", vormonat = F.plusTage(beginn, -1).slice(0, 8) + "01", bis = beginn, von = art === "turnus" ? (beginn.slice(0, 4) - 1) + beginn.slice(4) : vormonat;
        // Monatsrechnung nach einem Lieferbeginn im laufenden Jahr: nicht für den Januar
        if (art === "monat" && von.slice(5, 7) === "01") { von = beginn; bis = F.plusTage(beginn.slice(0, 8) + "28", 4).slice(0, 8) + "01"; }
        return { art: art, fehler: fall === "menge" || fall === "preis" ? fall : "keiner", von: von, bis: bis, versand: F.werktag(bis, art === "abschlag" ? -5 : 3), menge: art === "monat" ? "18500" : "3500", mengeFalsch: art === "monat" ? "19850" : "3850",
          leistung: "62.5", vorMenge: "171000", vorLeistung1: "58.1", vorLeistung2: "55.4", grundpreis: "0.1918", arbeitspreis: art === "monat" ? "0.0312" : "0.0871", preisFalsch: art === "monat" ? "0.0412" : "0.0971", leistungspreis: "0.2743", abschlag: "28.50", abschlagFalsch: "285.00" };
      },
      merkmale: function (l) {
        var f = l.fehler;
        return { turnus: l.art === "turnus", monat: l.art === "monat", abschlag: l.art === "abschlag", lieferschein: l.art !== "abschlag", mengenfehler: f === "menge" && l.art !== "abschlag", preisfehler: f === "preis", mengeStimmt: f !== "menge" };
      },
      // Zahlungsziel erst mit der Rechnung; `letzte`: Tag der letzten Nachricht
      laufend: function (l, m, angaben, F, gesendet) {
        var tag = function (pids) { return pids.map(function (p) { return (gesendet || {})[p]; }).find(Boolean); }, alle = Object.keys(gesendet || {}).map(function (p) { return gesendet[p]; }).sort(), r = tag(RE), n = tag(RE2);
        return { letzte: alle[alle.length - 1], zahlungsziel: r && F.werktag(r, ZIEL_WT), zahlungszielNeu: n && F.werktag(n, ZIEL_WT) };
      },
      // M = Messwerte am Werktag nach dem ersten Liefermonat, S = Lieferschein oder Abschlagsrechnung, L = letzte Nachricht
      anker: function (l, F) { return { M: F.werktag(l.bis, 1), S: l.versand, L: l.letzte || l.versand }; },
      // 13015: bis zum 10. Werktag des Monats nach dem Zuordnungsbeginn
      frist: function (l, F, aktion) { return aktion.teil === "M" && l.art === "monat" ? { art: "ÜT", bis: F.werktag(F.plusTage(l.von.slice(0, 8) + "28", 4).slice(0, 8) + "01", 10) } : null; },
      werte: function (l, alle, F, nachrichten) {
        var da = function (pids) { return pids.map(function (p) { return nachrichten.find(function (n) { return n.pid === p; }); }).find(Boolean); };
        var betrag = function (n, q) { return n ? (new RegExp("MOA\\+" + q + ":(-?[\\d.]+)").exec(n.text) || [])[1] : null; }, minus = function (x) { return x ? String(-x) === "0" ? x : "-" + x : null; };
        var zeit = function (n) { var t = n && F.deutsch(n.zeit); return n ? F.datum(t.tag) + " " + t.uhr : null; }, nr = function (n) { return n ? n.nummer : null; };
        var ls = da(LS2) || da(LS), alt = da(RE), neu = da(RE2), storno = da(STORNO), falsch = l.fehler === "menge" && !da(LS2), menge = falsch ? l.mengeFalsch : l.menge, r = rechnung(l, menge, l.fehler === "preis" && !storno);
        var von = F.datum(l.von), bis = F.datum(l.bis), hoechste = spitze(l), wann = [[l.leistung, 0], [l.vorLeistung1, 1], [l.vorLeistung2, 2]].slice(0, 1 + vormonate(l)).find(function (x) { return Number(x[0]) === hoechste; })[1];
        var lieferung = function (m) { return [{ nr: "1", obis: "1-1:1.9.0", wert: m, ab: von, ende: bis }].concat(l.art === "monat" ? [{ nr: "2", obis: "1-1:1.6.0", wert: String(hoechste), monat: monat(l, wann), monatsformat: "610" }] : []); };
        return Object.assign({ von: von, bis: bis, heute: F.datum(l.heute), ziel: F.datum(F.werktag(l.heute, ZIEL_WT)), zielStorno: F.datum(F.werktag(l.heute, ZIEL_WT)), rechnungstyp: { turnus: "JVR", monat: "MVR", abschlag: "ABS" }[l.art], preiseVon: l.von >= "2026-01-01" ? l.NB : null,
          nbUst: "DE123456788",
          positionen: r.positionen, Netto: r.netto, Steuer: r.steuer, Brutto: r.brutto, stornoBrutto: minus(betrag(alt, "77")), stornoNetto: minus(betrag(alt, "125")), stornoSteuer: minus(betrag(alt, "161")), rechnungsdatum: zeit(alt), rechnungsnr: nr(alt),
          altForderung: betrag(alt, "9"), altDatum: zeit(alt), stornoForderung: betrag(storno, "9"), stornoDatum: zeit(storno), neuForderung: betrag(neu, "9"), neuDatum: zeit(neu), strittigePosition: l.art === "abschlag" ? "1" : "2",
          lieferung: lieferung(menge), lieferungNeu: lieferung(l.menge), mengeRichtig: l.menge, leistung: String(hoechste), spitzeMonat: monat(l, wann), lieferscheinNr: nr(ls), lieferscheinArt: l.art === "monat" ? "Z42" : "Z41", lieferscheinBgm: l.art === "monat" ? "Z42" : "Z41",
          comdisNr: nr(da(["29001"])), zuordnungNr: "EDIGENZUORDNUNG1", aperak: "APERAK0000000001" },
          l.art === "monat" ? { vorwerte: [{ nr: "1", obis: "1-1:1.9.0", wert: l.vorMenge, ab: "01.01." + l.von.slice(0, 4), ende: von }].concat([l.vorLeistung1, l.vorLeistung2].slice(0, vormonate(l)).map(function (w, i) {
            return { nr: String(i + 2), obis: "1-1:1.6.0", wert: w, monat: monat(l, i + 1), monatsformat: "610" }; })) } : {});
      },
      angaben: function (l) { return { rollen: ["LFN", "NB"], verschieden: [["LFN", "NB"]], bilanzkreise: [], anker: ["M", "S"], termine: [["versand", l.art === "abschlag" ? "Rechnung am" : "Lieferschein am"], ["von", "Beginn des Abrechnungszeitraums"], ["bis", "Ende des Abrechnungszeitraums"]] }; },
      einwaende: function (l, feld, F) {
        feld("bis", l.von < l.bis, "Der Abrechnungszeitraum muss nach seinem Beginn enden.");
        if (l.art === "abschlag") feld("versand", F.werktag(l.versand, ZIEL_WT) > l.bis, "Das Zahlungsziel (14 Werktage nach der Rechnung) muss nach dem Ende des Abrechnungszeitraums liegen.");
        else feld("versand", l.versand > l.bis, "Der Lieferschein kommt nach dem Ende des Abrechnungszeitraums.");
        if (l.art === "monat") {
          feld("von", l.von.slice(5) > "01-31", "Der Lieferbeginn liegt im laufenden Jahr, frühestens am 1. Februar.");
          feld("bis", l.bis.slice(8) === "01" && F.plusTage(l.bis, -1).slice(0, 7) === l.von.slice(0, 7) && l.von.slice(8) === "01", "Eine Monatsrechnung umfasst genau einen Kalendermonat.");
          [["leistung", "Leistungsmaximum"], ["vorLeistung1", "Leistungsmaximum"], ["vorLeistung2", "Leistungsmaximum"]].forEach(function (x) { feld(x[0], ZAHL(6, 3).test(l[x[0]]) && Number(l[x[0]]) > 0, x[1] + ": Zahl in kW mit höchstens drei Nachkommastellen und Punkt."); });
          feld("vorMenge", ZAHL(9, 3).test(l.vorMenge), "Arbeit vor dem Lieferbeginn: Zahl in kWh mit höchstens drei Nachkommastellen und Punkt.");
          feld("leistungspreis", ZAHL(4, 6).test(l.leistungspreis), "Leistungspreis: Zahl mit höchstens sechs Nachkommastellen und Punkt.");
        }
        if (l.art === "abschlag") {
          feld("abschlag", ZAHL(9, 2).test(l.abschlag) && Number(l.abschlag) > 0, "Abschlag: Betrag in Euro mit höchstens zwei Nachkommastellen und Punkt.");
          feld("fehler", l.fehler !== "menge", "Eine Abschlagsrechnung hat keinen Lieferschein, also auch keine falsche Menge.");
          if (l.fehler === "preis") feld("abschlagFalsch", ZAHL(9, 2).test(l.abschlagFalsch) && Number(l.abschlagFalsch) !== Number(l.abschlag), "Der falsche Abschlag muss sich vom richtigen unterscheiden.");
          return;
        }
        feld("menge", ZAHL(9, 3).test(l.menge) && Number(l.menge) > 0, "Energiemenge: Zahl in kWh mit höchstens drei Nachkommastellen und Punkt.");
        feld("arbeitspreis", ZAHL(4, 6).test(l.arbeitspreis), "Arbeitspreis: Zahl mit höchstens sechs Nachkommastellen und Punkt.");
        if (l.art === "turnus") feld("grundpreis", ZAHL(4, 6).test(l.grundpreis), "Grundpreis: Zahl mit höchstens sechs Nachkommastellen und Punkt.");
        if (l.fehler === "menge") feld("mengeFalsch", ZAHL(9, 3).test(l.mengeFalsch) && Number(l.mengeFalsch) !== Number(l.menge), "Die falsche Menge muss sich von der richtigen unterscheiden.");
        if (l.fehler === "preis") feld("preisFalsch", ZAHL(4, 6).test(l.preisFalsch) && Number(l.preisFalsch) !== Number(l.arbeitspreis), "Der falsche Preis muss sich vom richtigen unterscheiden.");
      },
      kurz: function (l, F) { return { turnus: "Jahresrechnung", monat: "Monatsrechnung", abschlag: "Abschlagsrechnung" }[l.art] + " " + F.datum(l.von) + " bis " + F.datum(F.plusTage(l.bis, -1)) + { keiner: "", menge: ", falsche Menge", preis: ", falscher Preis" }[l.fehler]; },
      felder: [
        ["Abrechnung", "", "Preise sind Beispielwerte. Konzessionsabgabe, Umlagen und bezahlte Abschläge bleiben außen vor."], ["stand", "Formatstand"], ["art", "Rechnung", "breit"], ["fehler", "Fehler des NB"], ["von", "Beginn des Abrechnungszeitraums"], ["bis", "Ende (0 Uhr)"], ["versand", "Lieferschein oder Abschlagsrechnung am"],
        ["Mengen und Preise"], ["menge", "Energiemenge in kWh"], ["mengeFalsch", "Falsche Menge in kWh"], ["leistung", "Leistungsmaximum in kW"], ["grundpreis", "Grundpreis in €/Tag"], ["arbeitspreis", "Arbeitspreis in €/kWh"], ["preisFalsch", "Falscher Arbeitspreis in €/kWh"], ["leistungspreis", "Leistungspreis in €/(kW·Tag)"],
        ["abschlag", "Abschlag netto in €"], ["abschlagFalsch", "Falscher Abschlag netto in €"],
        ["Im laufenden Jahr vor dem Lieferbeginn"], ["vorMenge", "Arbeit in kWh"], ["vorLeistung1", "Maximum im Vormonat in kW"], ["vorLeistung2", "Maximum im Monat davor in kW"],
        ["Marktpartner (MP-ID)"], ["LFN", "LF"], ["NB", "NB"],
        ["Lieferstelle"], ["malo", "Marktlokation"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: {},
      auswahl: {
        art: [["turnus", "Jahresrechnung mit Grund- und Arbeitspreis (31002)", ["menge", "mengeFalsch", "grundpreis", "arbeitspreis", "preisFalsch"]], ["monat", "Monatsrechnung mit Leistungspreis nach Lieferbeginn im laufenden Jahr (31002)", ["menge", "mengeFalsch", "leistung", "arbeitspreis", "preisFalsch", "leistungspreis", "vorMenge", "vorLeistung1", "vorLeistung2"]],
          ["abschlag", "Abschlagsrechnung (31001)", ["abschlag", "abschlagFalsch"]]],
        fehler: [["keiner", "Kein Fehler", []], ["menge", "Falsche Menge im Lieferschein", ["mengeFalsch"]], ["preis", "Falscher Preis in der Rechnung", ["preisFalsch", "abschlagFalsch"]]] }
    },
    start: {},
    // `lsVorab`: Lieferschein vor der Rechnung berichtigt, `lsNach`: erst nach dem Storno der Rechnung
    abgeleitet: {
      storniert: [["storno", "preisfehler"], ["storno", "mengenfehler", "!lsVorab"]],
      lsKorrigiert: ["lsVorab", ["mengenfehler", "storniert", "!stornoAbgelehnt", "lsNach"]],
      rechnungReif: ["abschlag", "lsAngenommen", "lsWidersprochen", "lsNeuAngenommen"],
      mengeOffen: [["mengenfehler", "~lsKorrigiert"]],
      fehlerOffen: ["preisfehler", ["mengenfehler", "~lsKorrigiert"]],
      stornoWirksam: [["storniert", "!stornoNachZahlung"], "stornoAngenommen"],
      neuReif: [["storniert", "!stornoNachZahlung", "preisfehler"], ["stornoAngenommen", "preisfehler"], ["storniert", "!stornoNachZahlung", "lsNeuAngenommen"], ["stornoAngenommen", "lsNeuAngenommen"]]
    },
    reihenfolge: [["abschlag", ["R"]], ["monat", ["M", "S", "R"]], ["turnus", ["S", "R"]]],
    hauptteil: "R",
    weichen: { rechnungPruefen: UNENTDECKT, erneutPruefen: UNENTDECKT, neuenLieferscheinPruefen: [["lsVorab", "Rechnung steht noch aus", "Rechnung ist storniert"]] },
    schluss: [
      { wenn: "neuBezahlt", gut: true, titel: "Die berichtigte Rechnung ist bezahlt", text: "Storno und neue Rechnung ersetzen die ursprüngliche. Ein Unterschied wird im Zahlungsverkehr berücksichtigt." },
      { wenn: "stornoAbgelehnt", titel: "Der LF hat den Storno abgelehnt", text: "Der NB klärt den Grund und storniert die Rechnung bei Bedarf noch einmal." },
      { wenn: "endgueltigAbgelehnt", titel: "Der LF lehnt die Zahlung erneut ab", text: "Jetzt müssen beide den Fall bilateral klären (GPKE Teil 2, Kap. 3.3.2 Nr. 4)." },
      { wenn: ["bezahlt", "fehlerOffen"], titel: "Die Rechnung ist bezahlt, der Fehler bleibt", text: "Sobald er auffällt, storniert der NB die Rechnung und stellt eine neue." },
      { gut: true, titel: "Die Rechnung ist bezahlt", text: "Der LF hat die Zahlung bestätigt und überweist den Betrag bis zum Zahlungsziel." }],
    teile: [
      { id: "M", titel: "Bisher gemessene Arbeits- und Leistungswerte", quelle: "GPKE Teil 2, Kap. 3.2.1", diagramm: { rollen: ["NB", "LFN"], start: [], antwort: [], inhalt: ["1"] } },
      { id: "S", titel: "Lieferschein", quelle: "GPKE Teil 2, Kap. 3.2.3", diagramm: { rollen: ["NB", "LFN"], start: [], antwort: [], inhalt: ["1", "2",
        { art: "opt", zweige: [{ wenn: "wenn die Ablehnung des LF unberechtigt ist", inhalt: ["3"] }] }, { art: "opt", zweige: [{ wenn: "wenn eine Stornierung nötig ist", inhalt: ["4"] }] },
        { art: "opt", zweige: [{ wenn: "wenn der Lieferschein genehmigt ist oder der NB der Ablehnung widersprochen hat", inhalt: ["5"] }] }] } },
      { id: "R", titel: "Netznutzungsabrechnung", quelle: "GPKE Teil 2, Kap. 3.3", diagramm: { rollen: ["NB", "LFN"], start: ["3"], antwort: ["4"], inhalt: ["1", "2",
        { art: "opt", zweige: [{ wenn: "wenn die Ablehnung aus Sicht des NB unberechtigt ist", inhalt: ["3", "4"] }] },
        { art: "opt", zweige: [{ wenn: "wenn die Rechnung aus Sicht des NB falsch ist", inhalt: ["5", { art: "opt", zweige: [{ wenn: "wenn der LF die Zahlung bestätigt hatte", inhalt: ["6"] }] }, { art: "opt", zweige: [{ wenn: "wenn der Lieferschein falsch ist", inhalt: ["7"] }] }] }] }] } }],
    aktionen: aktionen,
    ebd: {
      E_0456: { fest: { "1": [true, "Die Marktlokation verbraucht Strom."], "2": [false, "Ergibt sich aus Versand und Zeitraum."], "4": ["turnus", "Ergibt sich aus dem Lieferschein."], "6": [false, "Die Marktlokation wird gemessen."], "11": [false, "Es gelten die Regeln der GPKE."], "14": [false, "Die Marktlokation wird gemessen."],
          "17": [false, "Es gelten die Regeln der GPKE."], "19": [false, "Die Marktlokation hat eine registrierende Leistungsmessung."] },
        normal: { "3": true, "5": false, "8": true, "9": false, "10": "mengeStimmt", "13": "mengeStimmt", "16": true, "21": true, "22": "mengeStimmt" } },
      E_0459: { fest: { "53": ["abschlag", "Steht als Rechnungstyp in der Rechnung."], "70": [true, "Der LF hat die Zahlung bestätigt."] },
        normal: { "10": true, "15": false, "17": true, "20": false, "30": true, "40": true, "50": true, "54": false, "60": false } }
    },
    wege: [
      { id: "ueblich", text: "Üblicher Weg", wahl: {} },
      { id: "genehmigt", text: "LF schweigt zum Lieferschein", wenn: "lieferschein", wahl: { lieferscheinPruefen: { option: "schweigt" } } },
      { id: "entkraeftet", text: "LF lehnt die Rechnung zu Unrecht ab", wenn: ["!preisfehler", "!mengenfehler"], wahl: { rechnungPruefen: { option: "zuordnung" } } },
      { id: "klaerung", text: "LF lehnt zweimal ab", wenn: ["!preisfehler", "!mengenfehler"], wahl: { rechnungPruefen: { option: "zuordnung" }, erneutPruefen: { option: "nein" } } },
      { id: "nachZahlung", text: "NB bemerkt den Fehler erst nach der Zahlung", wenn: "mengenfehler", wahl: { lieferscheinPruefen: { option: "schweigt" } } },
      { id: "nachZahlungPreis", text: "NB bemerkt den Fehler erst nach der Zahlung", wenn: "preisfehler", wahl: { rechnungPruefen: { option: "trotzdem" } } }
    ],
    aufgaben: aufgaben,
    nachrichten: nachrichten,
    namen: Object.assign({}, L.namen, { "1-1:1.9.0": "Wirkarbeit Bezug", "1-1:1.6.0": "Leistungsmaximum Bezug", "1-01-7-003": "Leistungspreis Niederspannung ab 2500 h/a", "1-01-7-004": "Arbeitspreis Niederspannung ab 2500 h/a", "1-02-0-001": "Grundpreis", "1-02-0-002": "Arbeitspreis", "9990001000376": "Abschlag" })
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufNetznutzung);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufNetznutzung;
