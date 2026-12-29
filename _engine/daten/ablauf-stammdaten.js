// ablauf-stammdaten.js - Ablauf „Stammdatenänderung Strom“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 4, Kap. 1.4 (Stammdatenänderung vom
// Verantwortlichen ausgehend) und 1.5 (Bestellung zur Stammdatenänderung), verbrauchende Marktlokation.
//
// `anlass` nennt das Stammdatum und damit den Verantwortlichen (`v`) und die Berechtigten (`an`). `melder` ist der Berechtigte, der die
// Änderung bestellt; bei „selbst“ ändert der Verantwortliche von sich aus.
//   - RICHTUNG: je Verantwortlichem und Berechtigtem die Aktionsnummern, Prüf-IDs und Entscheidungsbäume. Aktionen, Aufgaben und
//     Nachrichten entstehen daraus; ihre Kennung ist zum Beispiel „N_LFN“ (Verantwortlicher N = NB, L = LF, M = MSB, dann der Berechtigte).
//   - Merkmale: `vN` der NB ist verantwortlich, `an_LFN` der LF erhält die Änderung, `von_LFN` der LF hat sie bestellt, `malo` und `melo`
//     die Lokation, um deren Daten es geht.
//   - Zeiträume: bisherige Daten ab morgen, neue ab dem Änderungsdatum. Liegt es zurück, gibt es nur die neuen.
var ablaufStammdaten = (function (L) {
  "use strict";
  var ANLASS = {
    msb: { v: "N", lokation: "malo", an: ["LFN", "MSB", "UENB"], text: "neuer Messstellenbetreiber" },
    anschrift: { v: "N", lokation: "malo", an: ["LFN"], text: "andere Anschrift" },
    prognose: { v: "N", lokation: "malo", an: ["MSB"], text: "andere Verbrauchsprognose für den MSB" },
    kunde: { v: "L", lokation: "malo", an: ["NB", "MSB"], text: "anderer Name des Kunden" },
    zaehler: { v: "M", lokation: "melo", an: ["NB", "LFN", "WMSB"], text: "Zählerwechsel" },
    obis: { v: "M", lokation: "malo", an: ["NB", "LFN", "WMSB", "UENB"], text: "Viertelstundenwerte statt Jahreswerten" }
  };
  var ROLLE = { N: "NB", L: "LFN", M: "MSB" }, KURZ = { LFN: "LF", UENB: "ÜNB", WMSB: "weiterer MSB" };
  var DER = { NB: "Der NB", LFN: "Der LF", MSB: "Der MSB", WMSB: "Der weitere MSB", UENB: "Der ÜNB" }, DEN = { NB: "NB", LFN: "LF", MSB: "MSB", WMSB: "weiteren MSB", UENB: "ÜNB" };
  // [Berechtigter, erste Aktion der Änderung, erste Aktion der Bestellung, { Lokation: [Änderung, Rückmeldung] }, EBD zur Änderung, zur Rückmeldung, zur Bestellung]
  var RICHTUNG = {
    N: [["LFN", 1, 1, { malo: ["55616", "55622"] }, "E_0408", "E_0626", "E_0573"], ["MSB", 4, 3, { malo: ["55628", "55634"] }, "E_0409", "E_0627", "E_0576"],
      ["UENB", 8, 5, { malo: ["55688", "55689"] }, "E_0572", "E_0628", "E_0577"]],
    L: [["NB", 1, 1, { malo: ["55109", "55137"] }, "E_0410", "E_0629", "E_0588"], ["MSB", 4, 3, { malo: ["55110", "55136"] }, "E_0578", "E_0630", "E_0589"]],
    M: [["NB", 1, 1, { malo: ["55640", "55645"], melo: ["55643", "55648"] }, "E_0415", "E_0632", "E_0586"], ["LFN", 4, 3, { malo: ["55650", "55655"], melo: ["55653", "55658"] }, "E_0412", "E_0633", "E_0585"],
      ["WMSB", 7, 5, { malo: ["55660", "55665"], melo: ["55663", "55669"] }, "E_0583", "E_0634", "E_0584"], ["UENB", 11, 7, { malo: ["55684", "55685"] }, "E_0639", "E_0635", "E_0587"]]
  };
  // Obis: Mit Viertelstundenwerten aggregiert der ÜNB, er ist dann berechtigt
  var mitUenb = function (l) { return l.anlass === "obis" || l.anlass === "msb" && !!l.uenbAggregiert; };
  var berechtigte = function (l) { return ANLASS[l.anlass].an.filter(function (r) { return r === "WMSB" ? !!l.weiterer : r === "UENB" ? mitUenb(l) : true; }); };
  var rueckwirkend = function (l) { return l.aenderung <= l.ausloesung; };

  // ---- Inhalt: Gruppen je Verwendungszeitraum ----
  // Jede Gruppe hat einen Code für gültige, erwartete und im System vorhandene Daten
  var STUFEN = { DP: ["DP", "Z59", "Z60"], Z01: ["Z01", "Z80", "Z81"], Z02: ["Z02", "ZA1", "ZA2"], Z03: ["Z03", "ZA3", "ZA4"], Z04: ["Z04", "Z49", "Z50"], Z05: ["Z05", "Z45", "Z46"], Z07: ["Z07", "Z39", "Z40"], Z08: ["Z08", "Z41", "Z42"], Z09: ["Z09", "Z47", "Z48"],
    Z18: ["Z18", "ZG6", "ZG7"], Z20: ["Z20", "ZA5", "ZA6"], Z21: ["Z21", "Z85", "Z86"], Z50: ["Z50", "Z51", "Z52"], Z59: ["Z59", "ZB5", "ZB6"], Z75: ["Z75", "Z92", "Z93"], ZH6: ["ZH6", "ZH7", "ZH8"], MELO: ["Z03", "Z43", "Z44"] };
  var inhalt = function (pid, stufe) {
    var seq = function (k, felder, mehr) { var q = "SEQ+" + STUFEN[k][stufe]; return Object.assign({ gruppe: q, felder: [[q, "1229", "q" + k], [q, "1050", "zeitraum"]].concat(felder) }, mehr); };
    var nad = function (k, mitName, mitAdresse) {
      var q = "NAD+" + STUFEN[k][stufe];
      return { gruppe: q, felder: [[q, "3035", "q" + k]].concat(mitName ? [[q, "3036", "kundeJe"], [q, "3045", "=Z01"]] : [], mitAdresse ? [[q, "3042", "strasseJe"], [q, "3164", "ort"], [q, "3251", "plz"], [q, "3207", "=DE"]] : [], [["RFF+Z46", "1154", "zeitraum", q]]) };
    };
    var betreiber = [["CAV+Z91", "1131", "msbJe"], ["CAV+Z91", "7110", "=Z39"], ["CAV+Z91", "7110", "=Z19"]], ebene = [["CAV+E06", "7111", "=E06"], ["CAV+Z53", "7111", "technik"]];
    var kunde = [nad("Z09", true, false), nad("Z04", true, true)];
    // Verwendungszweck der Werte: ab 202610 je Marktrolle in PIA, davor als CCI und CAV für den Empfänger (ZA8 NB, ZA7 LF, ZA9 ÜNB; der MSB erhält alle)
    var obis = function (rolle) {
      var kern = [["PIA+5", "7140", "obisJe"], ["PIA+5", "7143", "=SRW"]].concat(rolle !== "ZA9" ? [["CCI+ZE4", "7037", "granularitaet"], ["CAV+ZD9", "7111", "intervall"]] : []), davor = rolle === "MSB" ? ["ZA8", "ZA7"] : [rolle];
      return [seq("Z02", kern.concat([["PIA+5", "7143", "zweckNb", "", "", 1], ["PIA+5", "7143", "zweckLf", "", "", 2], ["PIA+5", "7143", "zweckUenb", "", "", 3]]), { ab: "202610" }),
        seq("Z02", kern.concat(davor.map(function (c) { return ["CAV", "7111", "zweck" + c, "CCI+" + c, "Verwendungszweck der Werte"]; }),
          rolle === "MSB" ? [["CCI+ZA9", "7037", "zweckUenbCci"], ["CAV", "7111", "zweckZA9", "CCI+ZA9", "Verwendungszweck der Werte"]] : []), { vor: "202610" })]
        .concat(rolle !== "ZA9" ? [seq("Z59", [["CCI+11", "7037", "=ZF6"], ["PIA+5", "7140", "-", "SEQ+" + STUFEN.Z59[stufe]]].concat(rolle === "MSB" ? [["CCI", "7037", "beide", "SEQ+" + STUFEN.Z59[stufe], "Produkt-Daten für Marktrolle relevant"]] : []), { vor: "202610" })] : []);
    };
    var termine = function () { var q = "RFF+" + STUFEN.Z50[stufe]; return { gruppe: q, felder: [[q, "1153", "qZ50"], [q, "1154", "zeitraum"], ["DTM+752", "2380", "turnus"]] }; };
    var messlokation = function (alles) {
      var ohneLf = function (f) { return alles ? f : []; };
      return [seq("Z18", [["CAV+E06", "7111", "=E06"]]),
        seq("Z03", [["CAV+MME", "7111", "zaehlertyp"], ["CAV+MME", "7110", "zaehlerart"], ["CAV+Z30", "7110", "zaehlerJe"], ["CAV+ETZ", "7111", "=ETZ"], ["CAV+ERZ", "7111", "=ERZ"]].concat(ohneLf([["CAV+Z58", "7110", "=Z07"], ["CAV+DPA", "7111", "=DPA"], ["CAV+MMR", "7111", "=MMR"]]))),
        seq("Z20", [["RFF+MG", "1153", "=MG"], ["RFF+MG", "1154", "zaehlerJe"], ["PIA+5", "7140", "=1-0:1.8.0"], ["CAV+ZD9", "7111", "=ZD9"], ["CAV", "7110", "=6:0", "SEQ+" + STUFEN.Z20[stufe], "Vor- und Nachkommastellen des Zählwerks"]])]
        .concat(ohneLf([nad("Z07", true, false), nad("Z08", true, true), nad("MELO", false, true)]), [nad("Z05", true, true)]);
    };
    return {
      "55616": function () { return [seq("Z01", betreiber.concat(ebene)), seq("ZH6", [["CAV+ZH8", "7111", "=ZH8"]], { ab: "202610" }), nad("DP", false, true)]; },
      "55628": function () { return [seq("Z01", [["QTY+31", "6060", "verbrauchJe"], ["CAV+Z90", "1131", "UENB"]].concat(betreiber, ebene, [["CCI+ZA6", "7037", "prognose"], ["CAV+E02", "7111", "standardlastprofil"], ["CCI+ZA2", "7037", "=ZE9"]])),
        seq("Z21", [["CCI", "7059", "=Z02", "SEQ+" + STUFEN.Z21[stufe], "Normiertes Profil"], ["CCI", "7037", "=E01", "SEQ+" + STUFEN.Z21[stufe], "Normiertes Profil"], ["CAV", "7111", "=H0", "SEQ+" + STUFEN.Z21[stufe], "Normiertes Profil"]], { wenn: "profil" })]; },
      "55688": function () { return [seq("Z01", [["CAV+Z91", "1131", "msbJe"]])]; },
      "55109": function () { return [seq("Z01", [["CCI+Z15", "7037", "=Z15"]]), seq("Z75", [["CCI+Z61", "7037", "=ZG0"]])].concat(kunde); },
      "55110": function () { return kunde; },
      "55640": function () { return [termine()].concat(obis("ZA8")); },
      "55650": function () { return [termine()].concat(obis("ZA7")); },
      "55660": function () { return [termine()].concat(obis("MSB")); },
      "55684": function () { return obis("ZA9"); },
      "55643": function () { return messlokation(true); },
      "55653": function () { return messlokation(false); },
      "55663": function () { return messlokation(true); }
    }[pid]();
  };
  // Transaktionsgrund: Daten der Marktlokation (ZX6) oder Messlokation (ZX7); der ÜNB erhält keine Ergänzung
  var kopf = function (lokation, pid) {
    return lokation === "melo" ? [["LOC+Z17", "3225", "melo"], ["STS+7", "9013", "=ZX7"]] : [["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=ZX6"]].concat(["55688", "55684"].indexOf(pid) < 0 ? [["STS+7", "9013", "=ZW4"]] : []);
  };
  var utilmd = function (von, an, zeit, lokation, pid, stufe, mehr) { return Object.assign({ von: von, an: an, zeit: zeit, felder: kopf(lokation, pid), jeScheibe: inhalt(pid, stufe) }, mehr); };
  var iftsta = function (von, an, zeit, bezug, baum, ja, nein) {
    return { format: "IFTSTA", von: von, an: an, zeit: zeit, bezug: bezug, bezugFeld: "RFF+ACW", felder: [], felderBei: [[ja, "=Z47"], [nein, "=Z48"]].map(function (x) {
      return { codes: x[0], felder: [["STS+Z43", "4405", x[1]], ["STS+Z43", "9013", "antwortcode"], ["STS+Z43", "1131", "=" + baum]] }; }) };
  };

  // ---- Aktionen, Aufgaben und Nachrichten je Richtung ----
  var SELBST = ["!bestellt", "Der Verantwortliche ändert von sich aus."], NICHTS = ["!aenderung", "Der Verantwortliche ändert nichts."], KENNTNIS = "sofort nach Kenntnisnahme";
  var WERTE = "ref Aufbereitung und Übermittlung von Werten vom MSB der Messlokation", NUR_WERTE = "Diese Kette zeigt nur die Stammdaten. Werte übermittelt der MSB, wenn sie durch die Änderung erforderlich werden.";
  var SOLL_IST = "Die Bestellung nennt die Daten im eigenen System (Ist) und die erwarteten (Soll).";
  var aktionen = [], aufgaben = [], nachrichten = {}, ebd = {}, korrekturen = [];
  var merke = function () { var s = {}; for (var i = 0; i < arguments.length; i += 2) s[arguments[i]] = arguments[i + 1]; return s; };
  var ref = function (teil, nr, titel, von, wenn, ohne, mehr) { return Object.assign({ teil: teil, nr: String(nr), titel: titel, von: von, ref: true, pids: [], wenn: wenn, ohne: ohne }, mehr); };
  Object.keys(RICHTUNG).forEach(function (v) {
    var V = ROLLE[v], alle = [], nurWenn = {}, danach = [];
    RICHTUNG[v].forEach(function (x) {
      var r = x[0], id = v + "_" + r, nr = x[1], bestellNr = x[2], lokationen = Object.keys(x[3]), an = "an_" + r, von = "von_" + r, zurueck = "zurueck_" + id, anders = "anders_" + id;
      var aenderung = lokationen.map(function (l) { return x[3][l][0]; }), rueck = lokationen.map(function (l) { return x[3][l][1]; }), bestellung = rueck.map(function (p) { return p + "_1"; });
      var je = function (liste) { return lokationen.length < 2 ? undefined : liste.reduce(function (s, p, i) { s[p] = lokationen[i]; return s; }, {}); };
      var stand1 = "21047_" + id + "1", stand2 = "21047_" + id, nichtHier = ["!v" + v, DER[V] + " verantwortet dieses Stammdatum nicht."], nichtBestellt = [nichtHier, SELBST, DER[r] + " hat die Änderung nicht bestellt."], nichtAn = ["!" + an, DER[r] + " ist hier nicht berechtigt."];
      aktionen.push(
        { teil: "B" + v, nr: String(bestellNr), titel: "Bestellung einer Änderung von Stammdaten vom " + DEN[r] + " an " + DEN[V], von: r, an: V, pids: bestellung, wenn: ["v" + v, von], ohne: nichtBestellt, fristText: KENNTNIS, hinweis: SOLL_IST },
        { teil: "B" + v, nr: String(bestellNr + 1), titel: "Bearbeitungsstand zur Bestellung", von: V, an: r, pids: [stand1], wenn: ["v" + v, von], ohne: nichtBestellt, frist: { art: "ÜT", nach: bestellung[0], wt: 10 } },
        { teil: "S" + v, nr: String(nr), titel: "Änderung vom " + DEN[V] + " an " + DEN[r], von: V, an: r, pids: aenderung, wenn: ["v" + v, an, "aenderung"], ohne: [nichtHier, NICHTS, nichtAn[1]], fristText: KENNTNIS,
          hinweis: id === "M_NB" ? "Der MSB teilt dem NB zudem mit, welche Marktpartner die Änderung parallel erhalten haben." : undefined },
        { teil: "S" + v, nr: String(nr + 1), titel: "Rückmeldung auf Änderung", von: r, an: V, pids: rueck, wenn: ["v" + v, an, "aenderung", zurueck], ohne: [nichtHier, NICHTS, nichtAn, DER[r] + " meldet nichts zurück. Das gilt nach zwei Werktagen als „ohne Anmerkung“."], frist: { art: "ÜT", nach: aenderung[0], wt: 2 } },
        { teil: "S" + v, nr: String(nr + 2), titel: "Bearbeitungsstand zur Rückmeldung", von: V, an: r, pids: [stand2], wenn: ["v" + v, an, "aenderung", anders], ohne: [nichtHier, NICHTS, nichtAn, DER[r] + " erwartet keinen anderen Inhalt."], frist: { art: "ÜT", nach: rueck[0], wt: 2 } });
      ebd[x[6]] = { fest: { "20": [true, "Die Bestellung nennt auch die erwarteten Daten."], "40": [true, "Die Bestellung nennt auch die erwarteten Daten."] }, normal: { "10": true, "30": true, "50": true } };
      ebd[x[5]] = { fest: { "10": [false, DER[r] + " erwartet einen anderen Inhalt."] }, normal: { "20": false } };

      aufgaben.push({ id: "bestellen_" + id, rolle: r, wenn: ["v" + v, von], titel: "Beim " + DEN[V] + " eine Änderung der Stammdaten bestellen", hinweis: SOLL_IST, optionen: [{ id: "senden", text: "Bestellung senden", nachrichten: bestellung, nurWenn: je(bestellung) }] });
      // A06: Der Besteller hat andere Daten im System. Er erhält die unveränderten Daten noch einmal, die übrigen Berechtigten nicht.
      var nurIhm = { aenderung: true, eigene: true };
      RICHTUNG[v].forEach(function (y) { if (y[0] !== r) nurIhm["an_" + y[0]] = false; });
      aufgaben.push({ id: "pruefen_" + id, rolle: V, wenn: ["v" + v, von], titel: "Bestellung prüfen", baeume: [{ ebd: x[6] }], auf: bestellung, hinweis: "Der Verantwortliche vergleicht die Daten im System des Bestellers mit seinen eigenen.", optionen: [
        { id: "ja", text: "Änderung zusagen", codes: ["A02", "A05"], nachrichten: [stand1], setzt: { aenderung: true } }, { id: "nein", text: "Nicht ändern", codes: ["A03"], nachrichten: [stand1], setzt: { aenderung: false } },
        { id: "eigene", text: "Nicht ändern, eigene Daten erneut senden", codes: ["A06"], nachrichten: [stand1], setzt: nurIhm }] });
      danach.push({ id: "rueck_" + id, rolle: r, wenn: ["v" + v, an, "aenderung"], titel: "Auf die Änderung zurückmelden?", auf: aenderung, hinweis: "Ohne Rückmeldung gelten die Daten nach zwei Werktagen als akzeptiert.", optionen: [
        { id: "ja", text: "Ohne Anmerkung übernommen", nachrichten: rueck, nurWenn: je(rueck), code: "A01", ebd: x[4], pruefung: [{ ebd: x[4], weg: "10n 30n", jeZeitraum: "10n 30j" }], setzt: merke(zurueck, true, anders, false) },
        { id: "keine", text: "Keine Rückmeldung", nachrichten: [], setzt: merke(zurueck, false, anders, false) },
        { id: "nein", text: "Weiter die bisherigen Daten erwartet", wenn: ["!eigene", "!" + von], nachrichten: rueck, nurWenn: je(rueck), code: "A02", ebd: x[4], pruefung: [{ ebd: x[4], weg: "10j 30n", jeZeitraum: "10n 30j" }], setzt: merke(zurueck, true, anders, true) }] },
      { id: "stand_" + id, rolle: V, wenn: ["v" + v, an, anders], titel: "Stammdaten nach der Rückmeldung anpassen?", baeume: [{ ebd: x[5] }], auf: rueck, hinweis: DER[r] + " hält die bisherigen Daten für richtig. Bis zu einer weiteren Änderung gelten die übermittelten.", optionen: [
        { id: "aendern", text: "Änderung ankündigen", codes: ["A01"], nachrichten: [stand2], setzt: merke("korrektur_" + id, true) }, { id: "bleiben", text: "Bei den Daten bleiben", codes: ["A02"], nachrichten: [stand2], setzt: merke("korrektur_" + id, false) }] });
      korrekturen.push("korrektur_" + id);

      var minute = String(nr).padStart(2, "0");
      lokationen.forEach(function (l, i) {
        var pid = aenderung[i];
        nachrichten[bestellung[i]] = utilmd(r, V, ["A", 0, "10:00"], l, pid, 1, { zeitscheiben: { art: "bestellt", an: r } });
        nachrichten[bestellung[i]].felder = [["BGM+Z88", "1001", "=Z88"], ["STS+E01", "9013", "-"]].concat(nachrichten[bestellung[i]].felder);
        nachrichten[pid] = utilmd(V, r, ["D", 0, "11:" + minute], l, pid, 0, { zeitscheiben: { art: "gueltig", an: r } });
        nachrichten[rueck[i]] = utilmd(r, V, ["D", 1, "11:" + minute], l, pid, 1, { bezug: pid, antwort: true, jeZeitraum: "A01", zeitscheiben: { art: "erwartet", an: r, codes: ["A02"] } });
        alle.push(pid); nurWenn[pid] = [an, l];
      });
      nachrichten[stand1] = iftsta(V, r, ["A", 3, "10:00"], bestellung, x[6], ["A02", "A05", "A06"], ["A03"]);
      nachrichten[stand2] = iftsta(V, r, ["D", 3, "11:" + minute], rueck, x[5], ["A01"], ["A02"]);
    });
    aufgaben.push({ id: "aendern_" + v, rolle: V, wenn: ["v" + v, "aenderung"], titel: "Die Stammdaten schicken", hinweis: "Bis zum Änderungsdatum stehen die bisherigen Daten darin, danach die neuen.", optionen: [
      { id: "alle", text: "Änderung an alle Berechtigten senden", wenn: "!eigene", nachrichten: alle, nurWenn: nurWenn }, { id: "eigene", text: "Eigene Daten erneut an den Besteller senden", wenn: "eigene", nachrichten: alle, nurWenn: nurWenn }] });
    aufgaben = aufgaben.concat(danach);
    aktionen.push(ref("B" + v, v === "M" ? 9 : 7, "ref Stammdatenänderung vom " + DEN[V] + " (verantwortlich) ausgehend", V, ["v" + v, "bestellt", "aenderung"], [["!v" + v, DER[V] + " verantwortet dieses Stammdatum nicht."], SELBST, NICHTS[1]], { verweis: "S" + v + "1" }));
    aktionen.push(v === "M" ? ref("SM", 10, WERTE, "WMSB", "nie", NUR_WERTE) : ref("S" + v, 7, WERTE, "MSB", "nie", NUR_WERTE));
  });
  aktionen.push(ref("SM", 14, WERTE, "MSB", "nie", NUR_WERTE), ref("SM", 15, "ref Übermittlung von Werten nach Typ 2 vom MSB an NB oder LF", "MSB", "nie", NUR_WERTE));
  // Der ÜNB ist laut Anwendungsübersicht für kein Stammdatum des LF berechtigt; die Schritte stehen nur in der GPKE
  [["BL", "5", "Bestellung einer Änderung von Stammdaten vom ÜNB an LF", "UENB", "LFN"], ["BL", "6", "Bearbeitungsstand zur Bestellung", "LFN", "UENB"], ["SL", "8", "Änderung vom LF an ÜNB", "LFN", "UENB"],
    ["SL", "9", "Rückmeldung auf Änderung", "UENB", "LFN"], ["SL", "10", "Bearbeitungsstand zur Rückmeldung", "LFN", "UENB"]].forEach(function (x) {
    aktionen.push({ teil: x[0], nr: x[1], titel: x[2], von: x[3], an: x[4], pids: [], wenn: "nie", ohne: "Laut Anwendungsübersicht ist der ÜNB zurzeit für kein Stammdatum des LF berechtigt." }); });
  var TEILE = ["BN", "BL", "BM", "SN", "SL", "SM"];
  aktionen.sort(function (a, b) { return TEILE.indexOf(a.teil) - TEILE.indexOf(b.teil) || a.nr - b.nr; });

  // ---- Diagramme ----
  var opt = function (wenn, inhalt) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: inhalt }] }; };
  var dreier = function (r, nr) { return { wenn: "wenn Änderung für " + DEN[r] + " relevant", inhalt: [String(nr), String(nr + 1), opt("wenn " + (KURZ[r] || r) + " anderen Inhalt erwartet", [String(nr + 2)])] }; };
  var bestellt = function (r, nr, V) { return opt("wenn " + (KURZ[r] || r) + " eine Anfrage bzw. Bestellung an " + (KURZ[V] || V) + " richten möchte", [String(nr), String(nr + 1)]); };
  var teile = ["N", "L", "M"].map(function (v) {
    var V = ROLLE[v], rollen = { N: ["LFN", "MSB", "UENB"], L: ["NB", "MSB", "UENB"], M: ["NB", "LFN", "WMSB", "UENB"] }[v];
    return { id: "B" + v, titel: "Bestellung zur Stammdatenänderung an " + (KURZ[V] || V) + " (verantwortlich)", quelle: "GPKE Teil 4, Kap. " + { N: "1.5.2", L: "1.5.3", M: "1.5.4" }[v],
      diagramm: { rollen: rollen.concat(V), stellen: v === "M" ? [95, 180, 265, 345, 600] : [100, 210, 320, 600], start: rollen.map(function (r, i) { return String(2 * i + 1); }), antwort: rollen.map(function (r, i) { return String(2 * i + 2); }),
        inhalt: rollen.map(function (r, i) { return bestellt(r, 2 * i + 1, V); }).concat(opt("wenn " + (KURZ[V] || V) + " davon ausgehen muss, dass die angefragten Werte von Stammdaten einem oder mehreren Berechtigten nicht vorliegen", [String(2 * rollen.length + 1)])) } };
  }).concat(["N", "L", "M"].map(function (v) {
    var V = ROLLE[v], werte = opt("wenn durch Änderung Werteübermittlung erforderlich wird", [v === "M" ? "10" : "7"]);
    var zweige = { N: [dreier("LFN", 1), dreier("MSB", 4), dreier("UENB", 8)], L: [dreier("NB", 1), dreier("MSB", 4), dreier("UENB", 8)], M: [dreier("NB", 1), dreier("LFN", 4), dreier("WMSB", 7), dreier("UENB", 11)] }[v];
    zweige[v === "M" ? 2 : 1].inhalt.push(werte);
    return { id: "S" + v, titel: "Stammdatenänderung vom " + (KURZ[V] || V) + " (verantwortlich) ausgehend", quelle: "GPKE Teil 4, Kap. " + { N: "1.4.2", L: "1.4.3", M: "1.4.4" }[v],
      diagramm: { rollen: { N: ["NB", "LFN", "MSB", "UENB"], L: ["LFN", "NB", "MSB", "UENB"], M: ["MSB", "NB", "LFN", "WMSB", "UENB"] }[v], stellen: v === "M" ? [110, 275, 375, 510, 625] : [110, 300, 500, 610], start: [], antwort: [], inhalt: [{ art: "par", zweige: zweige }].concat(v === "M"
        ? [opt("wenn durch Änderung Übermittlung von Werten erforderlich wird", [{ art: "alt", zweige: [{ wenn: "bei einer Übermittlung von Werten nach Typ 1", inhalt: ["14"] }, { wenn: "else", inhalt: ["15"] }] }])] : []) } };
  }));

  var ids = Object.keys(RICHTUNG).reduce(function (s, v) { return s.concat(RICHTUNG[v].map(function (x) { return v + "_" + x[0]; })); }, []);
  var jede = function (vorsatz, wahl) { return ids.reduce(function (s, id) { s[vorsatz + id] = typeof wahl === "function" ? wahl(id) : wahl; return s; }, {}); };
  var bestellEbd = function (id) { return RICHTUNG[id[0]].find(function (x) { return id === id[0] + "_" + x[0]; })[6]; };
  return {
    id: "stammdaten",
    titel: "Stammdatenänderung Strom",
    umfang: "verbrauchende Marktlokation: Änderung durch NB, LF oder MSB, auf Bestellung oder von sich aus",
    seite: L.seite,
    kurz: KURZ,
    rollen: { NB: "Netzbetreiber", LFN: "Lieferant des Kunden", MSB: "Messstellenbetreiber der Marktlokation", WMSB: "MSB einer weiteren Messlokation", UENB: "Übertragungsnetzbetreiber" },
    ohneRolle: {
      WMSB: { wenn: "!an_WMSB", text: "Hier erhält kein weiterer MSB die Änderung. Es gibt ihn, wenn verschiedene MSB die Messlokationen betreiben; berechtigt ist er für Stammdaten des MSB." },
      UENB: { wenn: "!an_UENB", text: "Hier ist der ÜNB nicht berechtigt. Er erhält den MSB und die OBIS-Kennzahlen einer Marktlokation, die er aggregiert. Selbst verantwortet er zurzeit kein Stammdatum." },
      LFN: { wenn: "!lf", text: "Der LF ist für dieses Stammdatum nicht berechtigt." }, MSB: { wenn: "!msb", text: "Der MSB ist für dieses Stammdatum nicht berechtigt." }
    },
    faelle: [
      { id: "msb", text: "NB: neuer MSB" }, { id: "anschrift", text: "LF meldet falsche Anschrift" }, { id: "kunde", text: "LF: anderer Kundenname" }, { id: "kundeNb", text: "NB meldet anderen Kundennamen" },
      { id: "zaehler", text: "MSB: Zählerwechsel" }, { id: "obis", text: "MSB: Viertelstundenwerte" }],
    lage: {
      termine: function (beginn, F, fall) {
        var anlass = fall === "kundeNb" ? "kunde" : fall || "msb", zurueck = anlass === "zaehler" || anlass === "kunde";
        return { anlass: anlass, melder: { anschrift: "LFN", kundeNb: "NB" }[fall] || "selbst", ausloesung: F.werktag(beginn, zurueck ? 2 : -10), aenderung: beginn, uenbAggregiert: anlass === "msb", weiterer: anlass === "zaehler" || anlass === "obis",
          UENB: "9900000000909", MSBA: "9900000000606", WMSB: "9900000000707", hausnummerNeu: "12a", verbrauchNeu: "4200", nachnameNeu: "Beispiel", zaehler: "1EMH0012345678", zaehlerNeu: "1ESY1160987654" };
      },
      vergangen: ["aenderung"],
      merkmale: function (l) {
        var a = ANLASS[l.anlass], an = berechtigte(l), m = { bestellt: l.melder !== "selbst", malo: a.lokation === "malo", melo: a.lokation === "melo", eigene: false, profil: !mitUenb(l), rueckwirkend: rueckwirkend(l) };
        Object.keys(ROLLE).forEach(function (v) { m["v" + v] = a.v === v; });
        ["NB", "LFN", "MSB", "WMSB", "UENB"].forEach(function (r) { m["an_" + r] = an.indexOf(r) >= 0; m["von_" + r] = l.melder === r; });
        m.lf = a.v === "L" || m.an_LFN; m.msb = a.v === "M" || m.an_MSB;
        if (!m.bestellt) m.aenderung = true;
        return m;
      },
      // A = Auslöser, D = Versand der Änderung: am Werktag nach dem Bearbeitungsstand oder, ohne Bestellung, sofort
      anker: function (l, F) { return { A: l.ausloesung, D: l.melder === "selbst" ? l.ausloesung : F.werktag(l.ausloesung, 4) }; },
      zeitscheiben: function (l, F, morgen, spec, m) {
        var ab = morgen < l.aenderung ? morgen : l.aenderung, art = (spec || {}).art || "gueltig";
        // Dem ÜNB nennt der MSB die OBIS-Kennzahl erst, wenn er die Werte bekommt. Davor gibt es für ihn keine Daten.
        var ohneAlt = l.anlass === "obis" && (spec || {}).an === "UENB", LEER = { Z49: "Z53", Z48: "Z55", Z47: "Z54" };
        var alt = function (code, mehr) { return Object.assign({ code: ohneAlt ? LEER[code] : code, leer: ohneAlt, id: "1", ab: F.datum(ab), neu: false }, mehr); };
        if (m.eigene && art === "gueltig") return [alt("Z49")];
        if (art === "erwartet") return [alt("Z48")];
        var code = art === "gueltig" ? "Z49" : "Z48", z = art === "bestellt" ? [alt("Z47")] : [], spaeter = ab < l.aenderung;
        if (spaeter) z.push(alt(code, { bis: F.datum(l.aenderung) }));
        return z.concat({ code: code, id: spaeter ? "2" : "1", ab: F.datum(l.aenderung), neu: true });
      },
      werteJe: function (l, z) {
        var neu = function (anlass) { return l.anlass === anlass && z.neu; }, stufe = { Z49: 0, Z48: 1, Z47: 2 }[z.code], viertel = l.anlass === "obis" ? z.neu : mitUenb(l);
        var w = { zeitraum: z.id, beide: ["ZA8", "ZA7"], turnus: "01.01." + z.ab.slice(-4), msbJe: l.anlass === "msb" && !z.neu ? l.MSBA : l.MSB, strasseJe: l.strasse + "||" + (neu("anschrift") ? l.hausnummerNeu : l.hausnummer), kundeJe: (neu("kunde") ? l.nachnameNeu : l.nachname) + "|" + l.vorname,
          verbrauchJe: viertel ? null : neu("prognose") ? l.verbrauchNeu : l.verbrauch, zaehlerJe: neu("zaehler") ? l.zaehlerNeu : l.zaehler, zaehlertyp: neu("zaehler") ? "MME" : "AHZ", zaehlerart: neu("zaehler") ? "Z04" : "",
          obisJe: viertel ? "1-1:1.29.0" : "1-1:1.9.0", granularitaet: viertel ? null : "ZE4", intervall: viertel ? null : "ZD9" };
        Object.keys(STUFEN).forEach(function (k) { w["q" + k] = STUFEN[k][stufe]; });
        // Verwendungszwecke wie in ablauf-konfigurationen.js: mit Lastprofil Netznutzung, Mehr-/Mindermengen und Endkunde, mit Viertelstundenwerten auch Bilanzkreis
        return Object.assign(w, viertel ? { zweckNb: "V03", zweckLf: "V04", zweckUenb: "V16", zweckZA8: ["Z84", "Z85"], zweckZA7: ["Z47", "Z84", "Z85"], zweckZA9: "ZB5", zweckUenbCci: "ZA9" }
          : { zweckNb: "V05", zweckLf: "V06", zweckUenb: "V15", zweckZA8: ["Z84", "Z86"], zweckZA7: ["Z47", "Z84", "Z86"], zweckZA9: null, zweckUenbCci: null });
      },
      werte: function (l) { var u = mitUenb(l); return { UENB: l.UENB, technik: u ? "Z52" : "Z53", prognose: u ? "ZC0" : "ZA6", standardlastprofil: u ? null : "E02" }; },
      angaben: function (l) {
        var a = ANLASS[l.anlass], alle = [ROLLE[a.v]].concat(berechtigte(l)), mehr = a.v === "N" ? ["UENB"].concat(l.anlass === "msb" ? ["MSB", "MSBA"] : ["MSB"]) : [];
        var rollen = alle.concat(mehr).filter(function (r, i, x) { return x.indexOf(r) === i; });
        return { rollen: rollen, verschieden: alle.slice(1).map(function (r) { return [alle[0], r]; }).concat(l.anlass === "msb" ? [["MSBA", "MSB"]] : []), bilanzkreise: [], termine: [["ausloesung", "Auslösung"], ["aenderung", "Änderungsdatum"]] };
      },
      einwaende: function (l, feld) {
        var an = berechtigte(l);
        feld("melder", l.melder === "selbst" || an.indexOf(l.melder) >= 0, "Bestellen kann nur ein Berechtigter, hier " + an.map(function (r) { return KURZ[r] || r; }).join(", ").replace(/, ([^,]*)$/, " oder $1") + ".");
        var text = function (f, alt, name) { feld(f, !!l[f] && l[f].length <= 35 && l[f].indexOf("|") < 0 && l[f] !== l[alt], name + ": 1 bis 35 Zeichen ohne „|“, anders als bisher."); };
        if (l.anlass === "anschrift") text("hausnummerNeu", "hausnummer", "Neue Hausnummer");
        if (l.anlass === "kunde") text("nachnameNeu", "nachname", "Neuer Nachname");
        if (l.anlass === "zaehler") { text("zaehlerNeu", "zaehler", "Neuer Zähler"); feld("zaehler", !!l.zaehler && l.zaehler.length <= 35 && l.zaehler.indexOf("|") < 0, "Bisheriger Zähler: 1 bis 35 Zeichen ohne „|“."); }
        if (l.anlass === "prognose") feld("verbrauchNeu", /^(0|[1-9]\d{0,8})$/.test(l.verbrauchNeu) && l.verbrauchNeu !== l.verbrauch, "Die neue Prognose als ganze Zahl in kWh angeben, anders als die bisherige.");
      },
      kurz: function (l, F) { var t = ANLASS[l.anlass].text; return t[0].toUpperCase() + t.slice(1) + " ab " + F.datumMitTag(l.aenderung); },
      felder: [
        ["Änderung"], ["stand", "Formatstand"], ["anlass", "Stammdatum", "breit"], ["melder", "Bestellt von"], ["ausloesung", "Bestellt oder festgestellt am"], ["aenderung", "Änderungsdatum (0 Uhr)"],
        ["MSBA", "Bisheriger MSB (MP-ID)"], ["hausnummerNeu", "Neue Hausnummer"], ["verbrauch", "Bisherige Prognose in kWh"], ["verbrauchNeu", "Neue Prognose in kWh"], ["nachnameNeu", "Neuer Nachname"], ["zaehler", "Bisheriger Zähler"], ["zaehlerNeu", "Neuer Zähler"],
        ["uenbAggregiert", "Der ÜNB aggregiert die Marktlokation"], ["weiterer", "Ein weiterer MSB betreibt eine andere Messlokation"],
        ["Marktpartner (MP-ID)"], ["LFN", "LF"], ["NB", "NB"], ["MSB", "MSB"], ["WMSB", "weiterer MSB"], ["UENB", "ÜNB"],
        ["Lieferstelle"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["nachname", "Nachname"], ["vorname", "Vorname"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: { uenbAggregiert: [], weiterer: ["WMSB"] },
      auswahl: {
        anlass: [["msb", "NB: Messstellenbetreiber der Marktlokation", ["MSBA", "uenbAggregiert"]], ["anschrift", "NB: Anschrift der Marktlokation", ["hausnummerNeu"]], ["prognose", "NB: Jahresverbrauchsprognose für den MSB", ["verbrauch", "verbrauchNeu"]],
          ["kunde", "LF: Name des Kunden", ["nachnameNeu"]], ["zaehler", "MSB: Zähler der Messlokation", ["zaehler", "zaehlerNeu", "weiterer"]], ["obis", "MSB: OBIS-Kennzahl der Marktlokation (Viertelstundenwerte)", ["weiterer"]]],
        melder: [["selbst", "niemand, der Verantwortliche ändert selbst", []], ["LFN", "LF", []], ["NB", "NB", []], ["MSB", "MSB", []], ["WMSB", "weiterer MSB", []], ["UENB", "ÜNB", []]] }
    },
    start: {},
    abgeleitet: { korrektur: korrekturen },
    reihenfolge: ["N", "L", "M"].reduce(function (s, v) { return s.concat([[["v" + v, "bestellt"], ["B" + v, "S" + v]], ["v" + v, ["S" + v]]]); }, []),
    weichen: Object.assign(jede("rueck_", [["eigene", "Verantwortlicher blieb bei seinen Daten", "Daten sind geändert"], ["korrektur", "weitere Änderung angekündigt", "keine weitere Änderung angekündigt"]]),
      jede("stand_", [["korrektur", "weitere Änderung angekündigt", "keine weitere Änderung angekündigt"]])),
    schluss: [
      { wenn: "!aenderung", titel: "Die Stammdaten bleiben unverändert", text: "Die bisher übermittelten Daten gelten weiter. Der Besteller prüft den Grund." },
      { wenn: "eigene", gut: true, titel: "Der Verantwortliche bleibt bei seinen Daten", text: "Der Besteller hat sie noch einmal erhalten und kann den Datenschiefstand in seinem System beheben." },
      { wenn: "korrektur", gut: true, titel: "Der Verantwortliche ändert die Stammdaten noch einmal", text: "Er schickt eine neue Änderung mit Gültigkeit zum selben Termin an alle Berechtigten. Bis dahin gelten die übermittelten Daten." },
      { gut: true, titel: "Die geänderten Stammdaten gelten", text: "Alle Berechtigten arbeiten ab dem Änderungsdatum mit denselben Daten." }],
    hauptteil: "SN",
    teile: teile,
    aktionen: aktionen,
    ebd: ebd,
    wege: [
      { id: "ueblich", text: "Änderung wird übernommen", wahl: {} },
      { id: "unveraendert", text: "Bestellung wird abgelehnt", wenn: "bestellt", wahl: jede("pruefen_", function (id) { return { option: "nein", antworten: merke(bestellEbd(id), { "30": false }) }; }) },
      { id: "eigene", text: "Verantwortlicher schickt seine Daten erneut", wenn: "bestellt", wahl: jede("pruefen_", function (id) { return { option: "eigene", antworten: merke(bestellEbd(id), { "10": false, "50": false }) }; }) },
      { id: "abweichung", text: "Berechtigte halten die bisherigen Daten für richtig", wenn: "!bestellt", wahl: jede("rueck_", { option: "nein" }) },
      { id: "still", text: "Keine Rückmeldung", wahl: jede("rueck_", { option: "keine" }) }
    ],
    aufgaben: aufgaben,
    nachrichten: nachrichten,
    namen: Object.assign({}, L.namen, { "1-1:1.9.0": "Wirkarbeit Bezug", "1-1:1.29.0": "Wirkarbeit Bezug, Lastgang", "1-0:1.8.0": "Zählerstand Bezug", H0: "Haushalt" })
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufStammdaten);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufStammdaten;
