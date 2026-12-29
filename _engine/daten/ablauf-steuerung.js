// ablauf-steuerung.js - Ablauf „Steuerung bestellen und beenden Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau
// und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 3, Kap. 1.3.3 bis 1.3.6 (Bestellung einer Konfiguration vom
// NB oder LF an MSB, Reklamation, Beendigung), Produkte nach der Codeliste der Konfigurationen, Kap. 4.1 bis 4.3.
//
// Schaltzeit, Leistungskurve oder Ad-hoc-Steuerkanal an einer Steuerbaren Ressource. Eine solche Bestellung gilt nur für eine
// Lokation, einen weiteren MSB gibt es deshalb nicht.
//   - Besteller ist der LF oder der NB. Beide Sequenzdiagramme sind gleich aufgebaut, `fuer` erzeugt sie; Prüf-IDs mit „_nb“ gehören zum NB.
//   - Haken `angebot`: Die Konfiguration kostet etwas, der Besteller fragt vorher ein Angebot an.
//   - `danach`: Reklamation, Beendigung durch den Besteller oder durch den MSB.
var ablaufSteuerung = (function (L) {
  "use strict";
  var GRUND = "Bitte den Grund hier beschreiben.";
  var PRODUKTE = { Z64: ["9991000000713", "Schaltzeitdefinition"], Z65: ["9991000000721", "Leistungskurvendefinition"], Z66: ["9991000000739", "Ad-hoc-Steuerkanal"] };
  // Teile (Sequenzdiagramme), Entscheidungsbäume und Kapitel je Besteller
  var LF = { rolle: "LFN", bei: "vomLf", an: "", bestellung: "L", reklamation: "R", ende: "D", kapitel: ["1.3.3.3", "1.3.4.3", "1.3.5.3"], anfragen: "E_0531", bestellen: "E_0533", bewerten: "E_0536", beenden: "E_0540", reklamieren: "E_0553", kurz: "LF" };
  var NB = { rolle: "NB", bei: "vomNb", an: "_nb", bestellung: "M", reklamation: "Q", ende: "F", kapitel: ["1.3.3.2", "1.3.4.2", "1.3.5.2"], anfragen: "E_0524", bestellen: "E_0526", bewerten: "E_0529", beenden: "E_0538", reklamieren: "E_0552", kurz: "NB" };
  var fuer = function (f) { return [].concat.apply([], [LF, NB].map(f)); };

  // ---- Zeitleiste ----
  var KEIN_W = "Die Bestellung gilt nur für eine Lokation, es gibt keinen weiteren MSB.", KEINE_BESTELLUNG = ["!bestellt", "Es kommt zu keiner Bestellung."], ABGELEHNT = "Der MSB richtet die Konfiguration nicht ein.", GESCHEITERT = ["!eingerichtet", "Die Konfiguration wurde nicht eingerichtet."];
  var EIN_WT = function (nach) { return { art: "ÜT", nach: nach, wt: 1 }; };
  var ref = function (teil, nr, titel, von, wenn, ohne) { return { teil: teil, nr: nr, titel: "ref " + titel, von: von, ref: true, pids: [], wenn: wenn, ohne: ohne }; };
  var weiterer = function (teil, nr, titel, von, an) { return { teil: teil, nr: nr, titel: titel, von: von, an: an, pids: [], wenn: "nie", ohne: KEIN_W }; };
  var aktionen = fuer(function (b) {
    var r = b.rolle, x = b.an, M = b.bestellung, NICHT = ["!" + b.bei, "Der " + b.kurz + " bestellt hier nichts."];
    var FREI = ["!angebot", "Die Konfiguration kostet nichts, es braucht kein Angebot."], REKL = ["!reklamation", "Es gibt nichts zu reklamieren."], ENDE = ["!beenden", "Der " + b.kurz + " beendet die Konfiguration nicht."];
    return [
      { teil: M, nr: "1", titel: "Anfrage einer Konfiguration auf Ebene der direkt betroffenen Lokation", von: r, an: "MSB", pids: ["35004" + x], wenn: [b.bei, "angebot"], ohne: [NICHT, FREI[1]], hinweis: "Mit dem Beginn des Wirkungszeitraums." },
      { teil: M, nr: "2", titel: "Angebot zur Anfrage oder Ablehnung", von: "MSB", an: r, pids: ["15004" + x, "21033" + x], wenn: [b.bei, "angebot"], ohne: [NICHT, FREI[1]], frist: { art: "ÜT", nach: "35004" + x, wt: 2 }, hinweis: "Das Angebot nennt die Artikel-ID aus dem Preisblatt A." },
      { teil: M, nr: "3", titel: "Bestellung einer Konfiguration auf Ebene der direkt betroffenen Lokation", von: r, an: "MSB", pids: ["17131" + x], wenn: [b.bei, "angebot", "bestellt"], ohne: [NICHT, FREI, KEINE_BESTELLUNG[1]], frist: { art: "ÜT", nach: "35004" + x, wt: 3 }, hinweis: "Mit der Angebotsnummer." },
      { teil: M, nr: "4", titel: "Bestellung einer Konfiguration auf Ebene der direkt betroffenen Lokation", von: r, an: "MSB", pids: ["17130" + x], wenn: [b.bei, "!angebot"], ohne: [NICHT, "Die Konfiguration kostet etwas, bestellt wird das Angebot (Nr. 3)."] },
      { teil: M, nr: "5", titel: "Mitteilung zum weiteren Vorgehen zur Bestellung", von: "MSB", an: r, pids: ["19132" + x], wenn: [b.bei, "bestellt"], ohne: [NICHT, KEINE_BESTELLUNG[1]], frist: { art: "ÜT", nach: ["17131" + x, "17130" + x], wt: 1 }, fristText: "1 Werktag nach Nr. 3 oder 4" },
      weiterer(M, "6", "Bestellung einer Konfiguration für weiter betroffene Lokationen", "MSB", "WMSB"), weiterer(M, "7", "Mitteilung zum weiteren Vorgehen zur Bestellung", "WMSB", "MSB"), weiterer(M, "8", "Antwort auf Bestellung", "WMSB", "MSB"),
      { teil: M, nr: "9", titel: "Antwort auf Bestellung", von: "MSB", an: r, pids: ["21043" + x], wenn: [b.bei, "bestellt", "msbJa"], ohne: [NICHT, KEINE_BESTELLUNG, ABGELEHNT] },
      weiterer(M, "10", "Mitteilung über Gesamtvorgang", "MSB", "WMSB"), weiterer(M, "11", "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", "WMSB", "WMSB"),
      ref(M, "12", "Stammdatenänderung vom MSB (verantwortlich) ausgehend", "MSB", [b.bei, "eingerichtet"], [NICHT, GESCHEITERT[1]]),
      ref(M, "13", "Abrechnung Leistungen des Preisblatts A des MSB", "MSB", [b.bei, "eingerichtet", "angebot"], [NICHT, GESCHEITERT, FREI[1]]),
      { teil: b.reklamation, nr: "1", titel: "Reklamation einer Konfiguration", von: r, an: "MSB", pids: ["17128" + x], wenn: [b.bei, "reklamation", "eingerichtet"], ohne: [NICHT, REKL, GESCHEITERT[1]], fristText: "unverzüglich nach Kenntnisnahme", hinweis: "Mit dem Grund der Reklamation." },
      { teil: b.reklamation, nr: "2", titel: "Bearbeitungsstand zur Reklamation", von: "MSB", an: r, pids: ["19130" + x], wenn: [b.bei, "reklamation", "eingerichtet"], ohne: [NICHT, REKL, GESCHEITERT[1]], frist: { art: "ÜT", nach: "17128" + x, wt: 3 } },
      { teil: b.ende, nr: "1", titel: "Bestellung Beendigung einer Konfiguration auf Ebene der direkt betroffenen Lokation", von: r, an: "MSB", pids: ["17129" + x], wenn: [b.bei, "beenden", "eingerichtet"], ohne: [NICHT, ENDE, GESCHEITERT[1]], hinweis: "Mit dem Ende des Wirkungszeitraums und der Referenz auf die Bestellung." },
      { teil: b.ende, nr: "2", titel: "Antwort auf Bestellung", von: "MSB", an: r, pids: ["19131" + x], wenn: [b.bei, "beenden", "eingerichtet"], ohne: [NICHT, ENDE, GESCHEITERT[1]], frist: EIN_WT("17129" + x) },
      weiterer(b.ende, "3", "Beendigung einer Konfiguration für weiter betroffene Lokationen", "MSB", "WMSB"), weiterer(b.ende, "4", "Antwort", "WMSB", "MSB"), weiterer(b.ende, "5", "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", "WMSB", "WMSB"),
      ref(b.ende, "6", "Stammdatenänderung vom MSB (verantwortlich) ausgehend", "MSB", [b.bei, "beenden", "eingerichtet", "endeJa"], [NICHT, ENDE, GESCHEITERT, "Der MSB hat die Beendigung abgelehnt."])];
  });
  var KEIN_E = ["!msbBeendet", "Der MSB beendet die Konfiguration nicht."];
  aktionen = aktionen.concat([
    { teil: "E", nr: "1", titel: "Information über die Beendigung einer Konfiguration", von: "MSB", an: "NB", pids: ["21044_nb"], wenn: ["vomNb", "msbBeendet", "eingerichtet"], ohne: [KEIN_E, ["!vomNb", "Die Konfiguration hat der LF bestellt."], GESCHEITERT[1]] },
    { teil: "E", nr: "2", titel: "Information über die Beendigung einer Konfiguration", von: "MSB", an: "LFN", pids: ["21044"], wenn: ["vomLf", "msbBeendet", "eingerichtet"], ohne: [KEIN_E, ["!vomLf", "Die Konfiguration hat der NB bestellt."], GESCHEITERT[1]] },
    weiterer("E", "3", "Beendigung einer Konfiguration für weiter betroffene Lokationen", "MSB", "WMSB"), weiterer("E", "4", "Antwort", "WMSB", "MSB"), weiterer("E", "5", "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", "WMSB", "WMSB"),
    ref("E", "6", "Stammdatenänderung vom MSB (verantwortlich) ausgehend", "MSB", ["msbBeendet", "eingerichtet"], [KEIN_E, GESCHEITERT[1]])]);
  aktionen.forEach(function (a) { if (/^ref/.test(a.titel)) { a.ref = true; delete a.an; } });

  // ---- Aufgaben ----
  var A99 = { A99: GRUND }, KEIN_ANGEBOT = ["A01", "A03", "A04", "A06", "A07", "A99"];
  var aufgaben = fuer(function (b) {
    var r = b.rolle, x = b.an, id = function (n) { return n + (x ? "Nb" : ""); };
    return [
      { id: id("anfragen"), rolle: r, wenn: [b.bei, "angebot"], titel: "Angebot beim MSB anfragen", optionen: [{ id: "senden", text: "Anfrage senden", nachrichten: ["35004" + x] }] },
      { id: id("anfragePruefen"), rolle: "MSB", wenn: [b.bei, "angebot"], titel: "Anfrage prüfen", auf: "35004" + x, baeume: [{ ebd: b.anfragen }], optionen: [
        { id: "ja", text: "Angebot senden", codes: [""], nachrichten: ["15004" + x], setzt: { angeboten: true } }, { id: "nein", text: "Anfrage ablehnen", codes: KEIN_ANGEBOT, nachrichten: ["21033" + x], bemerkung: A99, setzt: { angeboten: false } }] },
      { id: id("angebotPruefen"), rolle: r, wenn: [b.bei, "angebot", "angeboten"], titel: "Über das Angebot entscheiden", auf: "15004" + x, optionen: [{ id: "ja", text: "Angebot annehmen und bestellen", nachrichten: ["17131" + x], setzt: { angenommen: true } }, { id: "nein", text: "Nicht bestellen", nachrichten: [], setzt: { angenommen: false } }] },
      { id: id("bestellen"), rolle: r, wenn: [b.bei, "!angebot"], titel: "Konfiguration beim MSB bestellen", optionen: [{ id: "senden", text: "Bestellung senden", nachrichten: ["17130" + x] }] },
      { id: id("bestellungPruefen"), rolle: "MSB", wenn: [b.bei, "bestellt"], titel: "Bestellung prüfen", auf: ["17131" + x, "17130" + x], baeume: [{ ebd: b.bestellen }], optionen: [
        { id: "ja", text: "Einrichtung zusagen", codes: ["A07"], nachrichten: ["19132" + x], setzt: { msbJa: true, msbSchon: false } }, { id: "schon", text: "Zustand liegt schon vor", codes: ["A01"], nachrichten: ["19132" + x], setzt: { msbJa: false, msbSchon: true } },
        { id: "nein", text: "Bestellung ablehnen", codes: ["A02", "A04", "A05", "A06", "A08", "A99"], nachrichten: ["19132" + x], bemerkung: A99, setzt: { msbJa: false, msbSchon: false } }] },
      { id: id("einrichten"), rolle: "MSB", wenn: [b.bei, "bestellt", "msbJa"], titel: "Konfiguration einrichten", baeume: [{ ebd: b.bewerten }], optionen: [
        { id: "ja", text: "Einrichtung bestätigen", codes: ["A02"], nachrichten: ["21043" + x], setzt: { umgesetzt: true } }, { id: "nein", text: "Fehlschlag melden", codes: ["A01", "A99"], nachrichten: ["21043" + x], bemerkung: A99, setzt: { umgesetzt: false } }] },
      { id: id("reklamieren"), rolle: r, wenn: [b.bei, "reklamation", "eingerichtet"], titel: "Konfiguration reklamieren", optionen: [{ id: "senden", text: "Reklamation senden", nachrichten: ["17128" + x] }] },
      { id: id("reklamationPruefen"), rolle: "MSB", wenn: [b.bei, "reklamation", "eingerichtet"], titel: "Reklamation prüfen", auf: "17128" + x, baeume: [{ ebd: b.reklamieren }], optionen: [
        { id: "behoben", text: "Behebung mitteilen", codes: ["A05", "A06"], nachrichten: ["19130" + x], setzt: { behoben: true } }, { id: "nein", text: "Zurückweisen", codes: ["A03", "A04"], nachrichten: ["19130" + x], bemerkung: { A04: "Bitte beschreiben, warum sich die Konfiguration nicht korrigieren lässt." }, setzt: { behoben: false } }] },
      { id: id("beenden"), rolle: r, wenn: [b.bei, "beenden", "eingerichtet"], titel: "Beendigung beim MSB bestellen", optionen: [{ id: "senden", text: "Bestellung senden", nachrichten: ["17129" + x] }] },
      { id: id("endePruefen"), rolle: "MSB", wenn: [b.bei, "beenden", "eingerichtet"], titel: "Beendigung prüfen", auf: "17129" + x, baeume: [{ ebd: b.beenden }], optionen: [
        { id: "ja", text: "Beendigung bestätigen", codes: ["A03"], nachrichten: ["19131" + x], setzt: { endeJa: true } }, { id: "nein", text: "Beendigung ablehnen", codes: ["A02", "A99"], nachrichten: ["19131" + x], bemerkung: A99, setzt: { endeJa: false } }] },
      { id: id("msbBeendet"), rolle: "MSB", wenn: [b.bei, "msbBeendet", "eingerichtet"], titel: "Konfiguration beenden", hinweis: "Zum Beispiel, weil der MSB den Messstellenbetrieb abgibt.", optionen: [{ id: "senden", text: "Information senden", nachrichten: ["21044" + x], setzt: { endeJa: true } }] }];
  });

  // ---- Nachrichten ----
  var AJT = "Einzelheiten zu einer Anpassung/Änderung", GID = "Sendungspositionseinzelheiten";
  // Produkt der Bestellung: Schaltzeit und Leistungskurve nennen den Code der Definition
  var produkt = function (mehr) { return [["schaltzeit", "Z64", "Z52"], ["leistungskurve", "Z65", "Z53"], ["adhoc", "Z66"]].map(function (p) {
    var u = "LIN+" + p[1]; return { wenn: p[0], felder: [[u, "1082", "=1"], ["PIA+5", "7140", "produktCode", u]].concat(p[2] ? [["CCI+" + p[2], "7037", "definition", u]] : [], mehr ? mehr(u) : []) }; }); };
  var ordrsp = function (zeit, an, bezug, felder, bei) { return { format: "ORDRSP", von: "MSB", an: an, zeit: zeit, bezug: bezug, bezugFeld: "RFF+ON", felder: [["AJT", "4465", "antwortcode", "", AJT], ["AJT", "1082", "ebd", "", AJT]].concat(felder || []), felderBei: bei || [{ codes: ["A99"], felder: [["FTX+AAP", "4440", "bemerkung"]] }] }; };
  var AUF_ANTWORT = [["RFF+Z42", "1154", "antwortNr"], ["RFF+Z43", "1154", "=1"]];
  var TEXT = [["GID", "1496", "=1", "STS+Z2x", GID], ["FTX+ACB", "4440", "bemerkung", "STS+Z2x"]], OHNE_TEXT = [["GID", "1496", "-", "STS+Z2x", GID], ["FTX+ACB", "4440", "-", "STS+Z2x"]];
  var mitStatus = function (liste, q) { return liste.map(function (f) { return f.map(function (y) { return y === "STS+Z2x" ? "STS+" + q : y; }); }); };
  var nachrichten = {};
  [LF, NB].forEach(function (b) {
    var r = b.rolle, x = b.an, setze = function (pid, n) { nachrichten[pid + x] = n; };
    setze("35004", { format: "REQOTE", von: r, an: "MSB", zeit: ["T", 0, "10:00"], felder: [["BGM+" + (x ? "Z74" : "Z82"), "1001", "=" + (x ? "Z74" : "Z82")], ["DTM+76", "2380", "beginn"], ["IMD+Z64", "7081", "=Z64"], ["LOC+172", "3225", "sr"]], felderBei: produkt() });
    setze("15004", { format: "QUOTES", von: "MSB", an: r, zeit: ["T", 1, "10:00"], bezug: "35004" + x, bezugFeld: "RFF+AAV", felder: [["IMD+Z64", "7081", "=Z64"], ["LOC+172", "3225", "sr"]], felderBei: produkt(function (u) { return [["PIA+Z02", "7140", "artikel", u]]; }) });
    setze("21033", { format: "IFTSTA", von: "MSB", an: r, zeit: ["T", 1, "10:00"], bezug: "35004" + x, bezugFeld: "RFF+AAV", felder: [["LOC+172", "3225", "sr"], ["STS+Z20", "9013", "antwortcode"], ["STS+Z20", "1131", "ebd"]].concat(mitStatus(OHNE_TEXT, "Z20")), felderBei: [{ codes: ["A99"], felder: mitStatus(TEXT, "Z20") }] });
    setze("17131", { format: "ORDERS", von: r, an: "MSB", zeit: ["O", 0, "10:00"], bezug: "15004" + x, bezugFeld: "RFF+AAG", felder: [] });
    setze("17130", { format: "ORDERS", von: r, an: "MSB", zeit: ["O", 0, "10:00"], felder: [["DTM+203", "2380", "beginn"], ["LOC+172", "3225", "sr"], ["RFF+Z41", "1154", "-"], ["NAD+DDM", "3039", "-"]], felderBei: produkt() });
    setze("19132", ordrsp(["O", 1, "10:00"], r, ["17131" + x, "17130" + x], [["BGM+Z73", "1001", "bgmBestellung"]]));
    setze("21043", { format: "IFTSTA", von: "MSB", an: r, zeit: ["S", 0, "10:00"], bezug: ["17131" + x, "17130" + x], bezugFeld: "RFF+AGI", felder: [["STS+Z21", "9013", "antwortcode"], ["STS+Z21", "1131", "ebd"]].concat(mitStatus(OHNE_TEXT, "Z21")),
      felderBei: [{ codes: ["A02"], felder: [["STS+Z21", "4405", "=Z43"], ["DTM+334", "2380", "beginn"]] }, { codes: ["A01", "A99"], felder: [["STS+Z21", "4405", "=Z32"], ["DTM+334", "2380", "heute"]] }, { codes: ["A99"], felder: mitStatus(TEXT, "Z21") }] });
    setze("17128", { format: "ORDERS", von: r, an: "MSB", zeit: ["R", 0, "10:00"], felder: AUF_ANTWORT, felderBei: produkt(function (u) { return [["FTX+Z19", "4451", "wirkung", u], ["FTX+Z19", "4440", "wirkungText", u]]; }) });
    setze("19130", ordrsp(["R", 2, "10:00"], r, "17128" + x, [], [{ codes: ["A04"], felder: [["FTX+AAP", "4440", "bemerkung"]] }, { codes: ["A06"], felder: [["DTM+292", "2380", "behebung"]] }]));
    setze("17129", { format: "ORDERS", von: r, an: "MSB", zeit: ["E", -8, "10:00"], felder: [["DTM+203", "2380", "ende"]].concat(AUF_ANTWORT) });
    setze("19131", ordrsp(["E", -7, "10:00"], r, "17129" + x));
    setze("21044", { format: "IFTSTA", von: "MSB", an: r, zeit: ["E", -8, "10:00"], bezug: ["17131" + x, "17130" + x], bezugFeld: "RFF+AGI", felder: [["DTM+334", "2380", "ende"]] });
  });

  var opt = function (wenn) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: [].slice.call(arguments, 1) }] }; };
  var alt = function () { return { art: "alt", zweige: [].slice.call(arguments).map(function (z) { return { wenn: z[0], inhalt: z.slice(1) }; }) }; };
  var teile = fuer(function (b) {
    var r = b.rolle, q = function (i) { return "GPKE Teil 3, Kap. " + b.kapitel[i]; };
    return [
      { id: b.bestellung, titel: b.kurz + " bestellt", quelle: q(0), diagramm: { rollen: [r, "MSB", "WMSB"], start: ["1"], antwort: ["2"], inhalt: [
        alt(["bei einer kostenpflichtigen Konfiguration aus dem Preisblatt A", "1", "2", opt("wenn das Angebot angenommen wird", "3")], ["bei einer nicht kostenpflichtigen Konfiguration", "4"]), "5",
        opt("wenn die Einrichtung grundsätzlich möglich ist", opt("wenn Lokationen des weiteren MSB betroffen sind", "6", "7", opt("wenn die Einrichtung grundsätzlich möglich ist", "8")), "9",
          opt("wenn Lokationen des weiteren MSB betroffen sind", "10", opt("im Erfolgsfall, wenn sich Stammdaten ändern", "11"))),
        opt("wenn sich Stammdaten ändern", "12"), opt("bei einer kostenpflichtigen Konfiguration", "13")] } },
      { id: b.reklamation, titel: "Reklamation", quelle: q(1), diagramm: { rollen: [r, "MSB"], start: [], antwort: [], inhalt: ["1", "2"] } },
      { id: b.ende, titel: "Beendigung", quelle: q(2), diagramm: { rollen: [r, "MSB", "WMSB"], start: [], antwort: [], inhalt: ["1", "2", opt("bei Bestätigung", opt("wenn Lokationen des weiteren MSB betroffen sind", "3", "4", opt("wenn sich Stammdaten ändern", "5")), opt("wenn sich Stammdaten ändern", "6"))] } }];
  }).concat([{ id: "E", titel: "Beendigung durch MSB", quelle: "GPKE Teil 3, Kap. 1.3.6.2", diagramm: { rollen: ["MSB", "NB", "LFN", "WMSB"], stellen: [112, 310, 480, 595], start: [], antwort: [], inhalt: [alt(["wenn der NB die Konfiguration bestellt hat", "1"], ["sonst", "2"]), opt("wenn Lokationen des weiteren MSB betroffen sind", "3", "4", opt("wenn sich Stammdaten ändern", "5")), opt("wenn sich Stammdaten ändern", "6")] } }]);

  // Entscheidungsbäume: für LF und NB gleich, mit eigenen Nummern
  var VORLAUF = ["imVorlauf", "Ergibt sich aus Eingang und Beginn des Wirkungszeitraums."], ebd = {};
  [LF, NB].forEach(function (b) {
    // Prüfschritt 80 endet in E_0524 bei „ja“, in E_0531 bei „nein“ mit dem Angebot
    ebd[b.anfragen] = { fest: { "20": [true, "Steht im Preisblatt A des MSB."], "60": [true, "Die Anfrage gilt nur für eine Lokation."], "75": VORLAUF }, normal: { "10": false, "30": false, "40": true, "50": true, "70": true, "80": b === NB } };
    ebd[b.bestellen] = { fest: { "20": ["kostenfrei", "Steht in der Bestellung."], "25": VORLAUF }, normal: { "10": false, "30": false, "40": true, "60": true, "70": true, "80": false, "90": false } };
    ebd[b.bewerten] = { fest: {}, normal: { "10": true, "20": false } };
    ebd[b.beenden] = { fest: { "15": [true, "Ergibt sich aus Eingang und Ende des Wirkungszeitraums."], "20": ["angebot", "Ergibt sich aus der Bestellung."] }, normal: { "30": true, "40": false } };
    ebd[b.reklamieren] = { fest: { "20": [true, "Ergibt sich aus dem Beginn des Wirkungszeitraums."] }, normal: { "30": true, "40": true, "50": true } };
  });
  var weg = function (aufgabe, option, schritte) { var w = {}; w[aufgabe[0]] = { option: option, antworten: {} }; w[aufgabe[0]].antworten[aufgabe[1]] = schritte; w[aufgabe[0] + "Nb"] = { option: option, antworten: {} }; w[aufgabe[0] + "Nb"].antworten[aufgabe[2]] = schritte; return w; };
  return {
    id: "steuerung",
    titel: "Steuerung bestellen und beenden Strom",
    umfang: "Schaltzeit, Leistungskurve oder Ad-hoc-Steuerkanal an einer Steuerbaren Ressource: Anfrage, Angebot, Bestellung, Reklamation und Beendigung",
    seite: L.seite,
    kurz: { LFN: "LF", WMSB: "weiterer MSB" },
    rollen: { LFN: "Lieferant des Kunden", NB: "Netzbetreiber", MSB: "Messstellenbetreiber" },
    ohneRolle: { NB: { wenn: "vomLf", text: "Die Konfiguration bestellt der LF, der NB erhält hier keine Nachricht." }, LFN: { wenn: "vomNb", text: "Die Konfiguration bestellt der NB, der LF erhält hier keine Nachricht." } },
    faelle: [{ id: "bestellen", text: "Kostenfrei bestellen" }, { id: "angebot", text: "Mit Angebot bestellen" }, { id: "nb", text: "NB bestellt" }, { id: "reklamation", text: "Reklamation" }, { id: "beenden", text: "Beendigung" }, { id: "msbEnde", text: "MSB beendet" }],
    lage: {
      termine: function (beginn, F, fall) {
        return { besteller: fall === "nb" ? "NB" : "LF", produkt: fall === "nb" ? "Z66" : "Z64", definition: "S01", angebot: fall === "angebot", auftrag: F.werktag(beginn, -14), sr: "C1234567893", danach: { reklamation: "reklamation", beenden: "beenden", msbEnde: "msb" }[fall] || "nichts",
          reklamiertAm: F.werktag(beginn, 3), wirkung: "Z19", ende: F.plusTage(beginn.slice(0, 8) + "28", 4).slice(0, 8) + "01" };
      },
      merkmale: function (l, F) {
        var frueh = l.angebot ? 19 : 16, spaet = l.angebot ? 9 : 6;
        return { vomLf: l.besteller === "LF", vomNb: l.besteller === "NB", angebot: !!l.angebot, kostenfrei: !l.angebot, schaltzeit: l.produkt === "Z64", leistungskurve: l.produkt === "Z65", adhoc: l.produkt === "Z66", reklamation: l.danach === "reklamation", beenden: l.danach === "beenden", msbBeendet: l.danach === "msb",
          imVorlauf: l.auftrag >= F.werktag(l.beginn, -frueh) && l.auftrag <= F.werktag(l.beginn, -spaet) };
      },
      // T = Anfrage oder Bestellung, O = Bestellung, S = Antwort des MSB, R = Reklamation, E = Ende des Wirkungszeitraums
      anker: function (l, F) { var O = l.angebot ? F.werktag(l.auftrag, 2) : l.auftrag, S = F.werktag(l.beginn, -5), frueh = F.werktag(O, 2); return { T: l.auftrag, O: O, S: S > frueh ? S : frueh, R: l.reklamiertAm, E: l.ende }; },
      frist: function (l, F, aktion) {
        var k = aktion.teil + aktion.nr, von = function (tag, a, b) { return { art: "ÜT", von: F.werktag(tag, -a), bis: F.werktag(tag, -b) }; };
        if (k === "L1" || k === "M1") return von(l.beginn, 19, 9);
        if (k === "L4" || k === "M4") return von(l.beginn, 16, 6);
        if (k === "L9" || k === "M9") return { art: "ÜT", bis: F.werktag(l.beginn, -2) };
        if (k === "D1" || k === "F1") return von(l.ende, 14, 4);
        if (k === "E1" || k === "E2") return von(l.ende, 13, 3);
        return null;
      },
      werte: function (l, alle, F, nachrichten) {
        var antwort = nachrichten.find(function (n) { return /^21043/.test(n.pid); }) || {};
        return { beginn: F.datum(l.beginn), ende: F.datum(l.ende), heute: F.datum(l.heute), sr: l.sr, produktCode: PRODUKTE[l.produkt][0], definition: l.definition, artikel: PRODUKTE[l.produkt][0] + "-01", bgmBestellung: l.angebot ? "Z74" : "Z73", antwortNr: antwort.nummer,
          wirkung: l.wirkung, wirkungText: l.wirkung === "Z20" ? "Die Steuerung wirkt nur zeitweise." : "Die Steuerung wirkt seit dem Beginn des Wirkungszeitraums nicht.", behebung: F.datum(F.werktag(l.heute, 5)) + " 12:00" };
      },
      angaben: function (l) {
        var e = l.danach === "beenden" || l.danach === "msb", r = l.danach === "reklamation";
        return { rollen: [l.besteller === "LF" ? "LFN" : "NB", "MSB"], verschieden: l.besteller === "LF" ? [["LFN", "MSB"]] : [], bilanzkreise: [], anker: ["T", "O", "S"].concat(r ? ["R"] : [], e ? ["E"] : []),
          termine: [["auftrag", "Bestellung"], ["beginn", "Beginn des Wirkungszeitraums"]].concat(r ? [["reklamiertAm", "Reklamation"]] : [], e ? [["ende", "Ende des Wirkungszeitraums"]] : []) };
      },
      einwaende: function (l, feld, F) {
        feld("auftrag", l.auftrag < l.beginn, "Die Bestellung muss vor dem Beginn des Wirkungszeitraums liegen.");   // Falsche Vorläufe lehnt der MSB ab
        feld("sr", /^C[0-9A-Z]{9}\d$/.test(l.sr), "Die ID der Steuerbaren Ressource hat 11 Zeichen und beginnt mit C.");
        if (l.produkt !== "Z66") feld("definition", /^[0-9A-Z]{3}$/.test(l.definition), "Der Code der Definition hat drei Zeichen, Ziffern oder Großbuchstaben.");
        if (l.danach === "reklamation") feld("reklamiertAm", l.reklamiertAm >= l.beginn, "Reklamieren kann der Besteller erst, wenn der Wirkungszeitraum begonnen hat.");
        if (l.danach === "beenden" || l.danach === "msb") feld("ende", l.ende > F.werktag(l.beginn, 8), "Das Ende muss mehr als 8 Werktage nach dem Beginn liegen, damit die Beendigung in den Wirkungszeitraum fällt.");
      },
      kurz: function (l, F) { return PRODUKTE[l.produkt][1] + " des " + l.besteller + " ab " + F.datumMitTag(l.beginn) + ", Steuerbare Ressource " + l.sr + (l.angebot ? ", mit Angebot" : ", kostenfrei") + { nichts: "", reklamation: ", mit Reklamation", beenden: ", Ende am " + F.datumMitTag(l.ende), msb: ", Ende durch den MSB am " + F.datumMitTag(l.ende) }[l.danach]; },
      felder: [
        ["Bestellung"], ["stand", "Formatstand"], ["besteller", "Besteller"], ["produkt", "Konfiguration"], ["definition", "Code der Definition"], ["auftrag", "Anfrage oder Bestellung am"], ["beginn", "Beginn des Wirkungszeitraums"], ["angebot", "Kostenpflichtig, mit Anfrage und Angebot"],
        ["danach", "Nach der Einrichtung", "breit"], ["wirkung", "Grund der Reklamation"], ["reklamiertAm", "Reklamation am"], ["ende", "Ende des Wirkungszeitraums"],
        ["Marktpartner (MP-ID)"], ["LFN", "LF"], ["NB", "NB"], ["MSB", "MSB"], ["Lokation"], ["sr", "Steuerbare Ressource"]],
      schalter: { angebot: [] },
      auswahl: { besteller: [["LF", "Lieferant", ["LFN"]], ["NB", "Netzbetreiber", ["NB"]]], produkt: [["Z64", "Schaltzeitdefinition", ["definition"]], ["Z65", "Leistungskurvendefinition", ["definition"]], ["Z66", "Ad-hoc-Steuerkanal", []]],
        wirkung: [["Z19", "Sie wirkt nicht", []], ["Z20", "Sie wirkt nur teilweise", []]],
        danach: [["nichts", "Die Konfiguration bleibt bestehen", []], ["reklamation", "Der Besteller reklamiert sie (17128)", ["wirkung", "reklamiertAm"]], ["beenden", "Der Besteller beendet sie (17129)", ["ende"]], ["msb", "Der MSB beendet sie (21044)", ["ende"]]] }
    },
    start: {},
    abgeleitet: { bestellt: ["!angebot", ["angeboten", "angenommen"]], eingerichtet: [["bestellt", "msbJa", "umgesetzt"]] },
    reihenfolge: fuer(function (b) { return [[[b.bei, "reklamation"], [b.bestellung, b.reklamation]], [[b.bei, "beenden"], [b.bestellung, b.ende]], [[b.bei, "msbBeendet"], [b.bestellung, "E"]], [b.bei, [b.bestellung]]]; }),
    weichen: {},
    schluss: [
      { wenn: ["angebot", "!angeboten"], titel: "Der MSB hat die Anfrage abgelehnt", text: "Der Besteller kann den Grund beheben und neu anfragen." },
      { wenn: ["angebot", "!angenommen"], titel: "Das Angebot wurde nicht angenommen", text: "Es gibt keine Bestellung, der MSB richtet nichts ein." },
      { wenn: "msbSchon", gut: true, titel: "Die Konfiguration liegt schon vor", text: "Es ändert sich nichts." },
      { wenn: "!msbJa", titel: "Der MSB hat die Bestellung abgelehnt", text: "Der Besteller kann den Grund beheben und neu bestellen." },
      { wenn: "!umgesetzt", titel: "Die Einrichtung ist gescheitert", text: "Die bisherige Konfiguration bleibt bestehen." },
      { wenn: ["reklamation", "behoben"], gut: true, titel: "Der MSB behebt den Fehler", text: "Mit der Behebung wirkt die Konfiguration wie bestellt." },
      { wenn: ["reklamation", "!behoben"], titel: "Der MSB hat die Reklamation zurückgewiesen", text: "Besteller und MSB klären das weitere Vorgehen bilateral." },
      { wenn: "endeJa", gut: true, titel: "Die Konfiguration endet", text: "Sie wirkt bis zum Ende des Wirkungszeitraums. Eine kostenpflichtige Konfiguration rechnet der MSB danach ab." },
      { wenn: "!endeJa", titel: "Der MSB hat die Beendigung abgelehnt", text: "Die Konfiguration bleibt eingerichtet." },
      { gut: true, titel: "Die Konfiguration ist eingerichtet", text: "Sie wirkt ab dem bestellten Beginn. Geänderte Stammdaten schickt der MSB getrennt." }],
    hauptteil: "L",
    teile: teile,
    aktionen: aktionen,
    ebd: ebd,
    wege: [
      { id: "ueblich", text: "Üblicher Weg", wahl: {} },
      { id: "keinAngebot", text: "MSB lehnt die Anfrage ab", wenn: "angebot", wahl: weg(["anfragePruefen", LF.anfragen, NB.anfragen], "nein", { "10": false, "30": false, "50": false }) },
      { id: "msbNein", text: "Gerätetechnik reicht nicht", wahl: weg(["bestellungPruefen", LF.bestellen, NB.bestellen], "nein", { "10": false, "30": false, "60": true, "70": false }) },
      { id: "scheitert", text: "Einrichtung scheitert", wahl: weg(["einrichten", LF.bewerten, NB.bewerten], "nein", { "10": false }) },
      { id: "unbegruendet", text: "Reklamation unbegründet", wenn: "reklamation", wahl: weg(["reklamationPruefen", LF.reklamieren, NB.reklamieren], "nein", { "30": false }) },
      { id: "spaeter", text: "MSB behebt später", wenn: "reklamation", wahl: weg(["reklamationPruefen", LF.reklamieren, NB.reklamieren], "behoben", { "30": true, "40": true, "50": false }) },
      { id: "endeNein", text: "MSB lehnt die Beendigung ab", wenn: ["beenden", "kostenfrei"], wahl: weg(["endePruefen", LF.beenden, NB.beenden], "nein", { "30": false }) }
    ],
    aufgaben: aufgaben,
    nachrichten: nachrichten,
    namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufSteuerung);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufSteuerung;
