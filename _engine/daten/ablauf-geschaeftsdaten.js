// ablauf-geschaeftsdaten.js - Ablauf „Geschäftsdatenanfrage Strom“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 4, Kap. 3, verbrauchende Marktlokation.
//
// `anlass` nennt, wer was anfragt: Stammdaten beim NB (LF, MSB, MSB Gas) oder Werte beim MSB (LF). `werteart` ist die Nachricht, mit
// der der MSB antwortet. Der Anfragende ist der Marktlokation im Zeitraum nicht zugeordnet und stützt sich auf eine Vollmacht:
// Zugeordnete LF reklamieren fehlende Werte nach WiM Strom Teil 2 (E_0442, A01).
var ablaufGeschaeftsdaten = (function (L) {
  "use strict";
  var ANLASS = {
    stammLf: { von: "LFN", an: "NB", lokation: "malo", text: "LF fragt Stammdaten an" }, stammMsb: { von: "MSB", an: "NB", lokation: "malo", text: "MSB fragt Stammdaten an" },
    smgw: { von: "MSBG", an: "NB", lokation: "melo", text: "MSB Gas fragt nach einem Smartmeter-Gateway" }, werte: { von: "LFN", an: "MSB", text: "LF fragt Werte an" }
  };
  // Anfrage: BGM und IMD der 17102; Antwort: Prüf-ID, Lokation, OBIS-Kennzahl
  var WERTE = {
    energie: { bgm: "7", imd: "Z35", pid: "13019", lokation: "malo", obis: "1-1:1.9.0" }, leistung: { bgm: "Z28", pid: "13016", lokation: "malo", obis: "1-1:1.9.0" },
    lastgang: { bgm: "Z48", pid: "13025", lokation: "malo", obis: "1-1:1.29.0", viertel: true }, stand: { bgm: "7", imd: "Z12", pid: "13017", lokation: "melo", obis: "1-0:1.8.0" },
    messlastgang: { bgm: "7", imd: "Z11", pid: "13018", lokation: "melo", obis: "1-0:1.29.0", viertel: true }
  };
  var ANTWORT = Object.keys(WERTE).map(function (k) { return WERTE[k].pid; });
  var TEILE = [{ id: "S", wenn: "stammLf", von: "LFN", an: "NB", nr: "1", anfrage: "17132", antwort: ["55035", "19101"], text: "LF an NB" }, { id: "M", wenn: "stammMsb", von: "MSB", an: "NB", nr: "1", anfrage: "17132_2", antwort: ["55060"], ohneAbsage: true, text: "MSB an NB" },
    { id: "G", wenn: "smgw", von: "MSBG", an: "NB", nr: "1", anfrage: "17104", antwort: ["55194", "19104"], text: "MSB Gas an NB Strom" }, { id: "W", wenn: "werte", von: "LFN", an: "MSB", nr: "3", anfrage: "17102", antwort: ANTWORT.concat("19102"), text: "LF an MSB" }];
  var KURZ = { LFN: "LF", MSBG: "MSB Gas" }, OHNE = "Gehört zu einer anderen Anfrage.";
  // 19101 an den MSB Strom: Entscheidungsbaum und Anwendungsübersicht nennen E_0443, das AHB lässt es nur bei einem MSB der Sparte Gas
  // zu ([14] ∧ [493]); E_3004 gehört dem NB Gas. Die Kette zeigt daher keine Nachricht, die einem der Dokumente widerspricht.
  var ABSAGE = "Ablehnung (19101): Für einen MSB der Sparte Strom lässt das ORDRSP AHB das EBD E_0443 nicht zu. Hier entsteht deshalb keine Nachricht.";
  var AJT = "Einzelheiten zu einer Anpassung/Änderung";
  var ablehnung = function (von, an, bezug, mehr) { return { format: "ORDRSP", von: von, an: an, zeit: ["A", 1, "09:00"], bezug: bezug, bezugFeld: "RFF+ON", felder: [["AJT", "4465", "antwortcode", "", AJT], ["AJT", "1082", "ebd", "", AJT]].concat(mehr || []) }; };
  // Antwort mit Werten: jede Zeile eine Position; ein Lastgang hat eine Position mit den Viertelstunden als Mengen darunter
  var mscons = function (bgm, felder, mehr) { return { format: "MSCONS", von: "MSB", an: "LFN", zeit: ["A", 1, "09:00"], felder: [["BGM+" + bgm, "1001", "=" + bgm], ["LOC+172", "3225", "lokation"]].concat(mehr || []),
    positionen: { aus: "zeilen", felder: [["LIN", "1082", "nr", "", "lfd. Position"], ["PIA+5", "7140", "obis"], ["QTY+220", "6063", "=220"], ["QTY+220", "6060", "wert"]].concat(felder) } }; };
  var ZEITRAUM = [["DTM+163", "2380", "ab"], ["DTM+164", "2380", "ende"]], ADRESSE = function (q) { return [["NAD+" + q, "3042", "strasse"], ["NAD+" + q, "3164", "ort"], ["NAD+" + q, "3251", "plz"], ["NAD+" + q, "3207", "=DE"]]; };
  var betreiber = function (seq, mitArt) { return [["CAV+Z91", "1131", "zustaendig", seq], ["CAV+Z91", "7110", "=Z39", seq]].concat(mitArt ? [["CAV+Z91", "7110", "=Z19", seq]] : []); };
  // Lokationsbündel aus einer Marktlokation und einer Messlokation, wie in 55175
  var buendel = [["RFF+Z31", "1153", "=Z31", "SEQ+ZD5"], ["RFF+Z31", "1154", "=9992000000026", "SEQ+ZD5"], ["RFF+Z18", "1153", "=Z18", "SEQ+ZD6"], ["RFF+Z18", "1154", "malo", "SEQ+ZD6"], ["RFF+Z33", "1154", "=9992000001016", "SEQ+ZD6"]];
  var BUENDEL_MELO = { gruppe: "SEQ+ZD6", saetze: [[["RFF+Z19", "1153", "=Z19", "SEQ+ZD6"], ["RFF+Z19", "1154", "melo", "SEQ+ZD6"], ["RFF+Z33", "1154", "=9992000001032", "SEQ+ZD6"]]] };
  var lokationen = [["LOC+Z16", "3225", "malo"], ["LOC+Z17", "3225", "melo"]];
  var marktlokation = [["QTY+31", "6060", "verbrauch", "SEQ+Z98"], ["CAV+Z90", "1131", "UENB", "SEQ+Z98"]].concat(betreiber("SEQ+Z98", true), [["CAV+E06", "7111", "=E06", "SEQ+Z98"], ["CAV+Z53", "7111", "=Z53", "SEQ+Z98"], ["CCI+ZA6", "7037", "=ZA6", "SEQ+Z98"], ["CAV+E02", "7111", "=E02", "SEQ+Z98"]]);
  var messlokation = [["RFF+Z19", "1154", "melo", "SEQ+ZF3"]].concat(betreiber("SEQ+ZF3", true), [["CAV+ZF0", "1131", "zustaendig", "SEQ+ZF3"]]);
  var geraet = [["RFF+Z19", "1154", "melo", "SEQ+ZF5"], ["CAV+MME", "7111", "=MME", "SEQ+ZF5"], ["CAV+MME", "7110", "=Z04", "SEQ+ZF5"], ["CAV+Z30", "7110", "zaehler", "SEQ+ZF5"], ["CAV+MMR", "7111", "=MMR", "SEQ+ZF5"],
    ["RFF+MG", "1153", "=MG", "SEQ+ZF6"], ["RFF+MG", "1154", "zaehler", "SEQ+ZF6"], ["PIA+5", "7140", "=1-0:1.8.0", "SEQ+ZF6"], ["CAV+ZD9", "7111", "=ZD9", "SEQ+ZF6"]];
  // An den anfragenden MSB: dazu Lieferrichtung, LF und die erforderlichen Messprodukte (Jahreswert, ohne Zählzeit)
  var ZZ = "Zugeordnete Zählzeitdefinition", fuerMsb = [["RFF+Z18", "1154", "malo", "SEQ+Z98"], ["CCI+Z30", "7037", "=Z07"], ["CAV+Z89", "1131", "LFN", "SEQ+Z98"], ["RFF+Z18", "1154", "malo", "SEQ+ZE2"], ["PIA+5", "7140", "=9991000000044", "SEQ+ZE2"], ["CCI", "7059", "=Z41", "SEQ+ZE2", ZZ],
    ["RFF+Z18", "1154", "malo", "SEQ+ZE3"], ["PIA+5", "7140", "=1-1:1.9.0", "SEQ+ZE3"], ["CAV+ZD9", "7111", "=ZD9", "SEQ+ZE3"], ["CAV+E06", "7111", "=E06", "SEQ+ZF3"], ["CCI+Z01", "7037", "=Z82"],
    ["RFF+Z19", "1154", "melo", "SEQ+ZF4"], ["PIA+5", "7140", "=9991000000151", "SEQ+ZF4"], ["CAV+ZC9", "7110", "=Z07"], ["CAV+Z88", "7110", "=Z07", "SEQ+ZF4"], ["CCI", "7059", "=Z41", "SEQ+ZF4", ZZ], ["RFF+Z19", "1154", "melo", "NAD+Z64"]];
  var zwecke = function (seq) { return ["V05", "V06", "V15"].map(function (c, i) { return ["PIA+5", "7143", "=" + c, seq, "", i + 1]; }); };
  var bericht = function (an, bezug, felder, mehr) { return Object.assign({ von: "NB", an: an, zeit: ["A", 1, "09:00"], bezug: bezug, bezugFeld: "RFF+AAV", felder: felder }, mehr); };

  return {
    id: "geschaeftsdaten",
    titel: "Geschäftsdatenanfrage Strom",
    umfang: "verbrauchende Marktlokation: Stammdaten beim NB oder Werte beim MSB anfragen",
    seite: L.seite,
    kurz: KURZ,
    rollen: { LFN: "Anfragender Lieferant", MSB: "Messstellenbetreiber Strom", MSBG: "Messstellenbetreiber Gas", NB: "Netzbetreiber Strom" },
    ohneRolle: { LFN: { wenn: "!lf", text: "Hier fragt nicht der LF an." }, MSB: { wenn: "!msb", text: "Der MSB ist an dieser Anfrage nicht beteiligt." }, MSBG: { wenn: "!smgw", text: "Der MSB Gas fragt nur, ob an einer Adresse schon ein Smartmeter-Gateway verbaut ist." }, NB: { wenn: "werte", text: "Werte liefert der MSB, der NB ist nicht beteiligt." } },
    faelle: [{ id: "stammLf", text: "LF fragt Stammdaten an" }, { id: "stammMsb", text: "MSB fragt Stammdaten an" }, { id: "smgw", text: "MSB Gas fragt nach Gateway" }, { id: "werte", text: "LF fragt Energiemenge an" }, { id: "lastgang", text: "LF fragt Lastgang an" }],
    lage: {
      termine: function (beginn, F, fall) {
        var viertel = fall === "lastgang", von = F.plusTage(beginn, -1).slice(0, 8) + "01";
        return { anlass: viertel ? "werte" : fall || "stammLf", werteart: viertel ? "lastgang" : "energie", anfrage: F.werktag(beginn, 1), von: von, bis: viertel ? F.plusTage(von, 1) : beginn, UENB: "9900000000909", MSBA: "9900000000606", MSBG: "9870000000806", zaehler: "1ESY1160987654", gateway: "EPPC0212345678" };
      },
      vergangen: ["von", "bis"],
      merkmale: function (l) { var a = l.anlass, m = { stammLf: a === "stammLf", stammMsb: a === "stammMsb", smgw: a === "smgw", werte: a === "werte", lf: a === "stammLf" || a === "werte", msb: a === "stammMsb" || a === "werte", stamm: a !== "werte" };
        Object.keys(WERTE).forEach(function (k) { m[k] = m.werte && l.werteart === k; }); return m; },
      anker: function (l) { return { A: l.anfrage }; },
      werte: function (l, alle, F) {
        var w = WERTE[l.werteart], ab = F.datum(l.von), ende = F.datum(l.bis), zeilen;
        if (w.viertel) {
          // Ein Tag in Viertelstunden, mit Abendspitze
          var start = F.zeitpunkt(l.von).getTime(), anzahl = Math.round((F.zeitpunkt(l.bis).getTime() - start) / 900000);
          var uhr = function (i) { var t = F.deutsch(new Date(start + i * 900000)); return F.datum(t.tag) + " " + t.uhr; }, menge = function (i) { return String(i >= 68 && i < 88 ? 0.21 : i >= 24 && i < 68 ? 0.09 : 0.04); };
          var satz = function (i) { return { wert: menge(i), ab: uhr(i), ende: uhr(i + 1) }; };
          zeilen = [Object.assign({ nr: "1", obis: w.obis, mehr: [{ gruppe: "QTY+220", saetze: Array.from({ length: anzahl - 1 }, function (x, i) { var s = satz(i + 1); return [["QTY+220", "6060", "=" + s.wert], ["DTM+163", "2380", "=" + s.ab, "QTY+220"], ["DTM+164", "2380", "=" + s.ende, "QTY+220"]]; }) }] }, satz(0))];
        } else if (l.werteart === "stand") zeilen = [["12034", l.von], ["12310", l.bis]].map(function (x, i) { return { nr: String(i + 1), obis: w.obis, wert: x[0], zeitpunkt: F.datum(x[1]) }; });
        else zeilen = [{ nr: "1", obis: w.obis, wert: "276", ab: ab, ende: ende }].concat(l.werteart === "leistung" ? [{ nr: "2", obis: "1-1:1.6.0", wert: "31", monat: l.von.slice(5, 7) + "." + l.von.slice(0, 4), monatsformat: "610" }] : []);
        return { UENB: l.UENB, MSBG: l.MSBG, zustaendig: l.anlass === "stammMsb" ? l.MSBA : l.MSB, gateway: l.gateway, zaehler: l.zaehler, bgm: w.bgm, imd: w.imd || null, lokation: w.lokation === "melo" ? l.melo : l.malo, von: ab, bis: ende, zeilen: zeilen };
      },
      angaben: function (l) {
        var a = ANLASS[l.anlass], werte = l.anlass === "werte";
        return { rollen: [a.von, a.an].concat(werte ? [] : l.anlass === "stammMsb" ? ["MSBA", "LFN"] : ["MSB"], a.lokation === "malo" ? ["UENB"] : []).filter(function (r, i, x) { return x.indexOf(r) === i; }), verschieden: [[a.von, a.an]].concat(l.anlass === "stammMsb" ? [["MSB", "MSBA"]] : []), bilanzkreise: [], termine: [["anfrage", "Anfrage"]].concat(werte ? [["von", "Beginn des Zeitraums"], ["bis", "Ende des Zeitraums"]] : []) };
      },
      einwaende: function (l, feld, F) {
        if (l.anlass === "smgw") feld("gateway", /^E[A-Z0-9]{13}$/.test(l.gateway), "Die Nummer des Gateways hat 14 Zeichen und beginnt mit E (DIN 43863-5).");
        if (l.anlass !== "werte") return;
        feld("bis", l.von < l.bis && l.bis <= l.anfrage, "Der Zeitraum muss nach seinem Beginn und spätestens am Tag der Anfrage enden.");
        if (WERTE[l.werteart].viertel) feld("bis", l.bis <= F.plusTage(l.von, 1), "Für einen Lastgang zeigt die Kette einen Tag: Das Ende auf den Tag nach dem Beginn legen.");
        if (l.werteart === "leistung") feld("von", l.von.slice(8) === "01" && l.bis.slice(8) === "01" && l.bis <= F.plusTage(l.von, 31), "Mit Leistungsmaximum einen Kalendermonat angeben.");
      },
      kurz: function (l, F) { return ANLASS[l.anlass].text + ", " + F.datumMitTag(l.anfrage); },
      felder: [["Anfrage"], ["stand", "Formatstand"], ["anlass", "Anfrage", "breit"], ["anfrage", "Angefragt am"], ["werteart", "Werte", "breit"], ["von", "Beginn des Zeitraums"], ["bis", "Ende des Zeitraums (0 Uhr)"],
        ["Marktpartner (MP-ID)"], ["LFN", "LF"], ["NB", "NB"], ["MSB", "MSB Strom"], ["MSBA", "Zuständiger MSB"], ["MSBG", "MSB Gas"], ["UENB", "ÜNB"],
        ["Lieferstelle"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["zaehler", "Zähler"], ["gateway", "Smartmeter-Gateway"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: {},
      auswahl: {
        anlass: [["stammLf", "LF fragt Stammdaten beim NB an (17132)", []], ["stammMsb", "MSB fragt Stammdaten beim NB an (17132)", ["MSBA"]], ["smgw", "MSB Gas fragt den NB Strom nach einem Smartmeter-Gateway (17104)", ["MSBG", "gateway"]], ["werte", "LF fragt Werte beim MSB an (17102)", ["werteart", "von", "bis"]]],
        werteart: [["energie", "Energiemenge der Marktlokation (13019)", []], ["leistung", "Energiemenge und Leistungsmaximum der Marktlokation (13016)", []], ["lastgang", "Lastgang der Marktlokation (13025)", []], ["stand", "Zählerstände der Messlokation (13017)", []], ["messlastgang", "Lastgang der Messlokation (13018)", []]] }
    },
    start: {},
    reihenfolge: TEILE.map(function (t) { return [t.wenn, [t.id]]; }),
    weichen: {},
    schluss: [{ wenn: "abgelehnt", titel: "Die Anfrage ist abgelehnt", text: "Der Anfragende erhält keine Daten. In begründeten Einzelfällen kann der Angefragte den Nachweis der Berechtigung anfordern." },
      { gut: true, titel: "Die angefragten Daten liegen vor", text: "Der Anfragende kann sie für die Folgeprozesse verwenden." }],
    hauptteil: "S",
    // Die GPKE zeichnet ein Sequenzdiagramm für alle Anfragenden, hier steht je Anfrage der betroffene Teil
    teile: TEILE.map(function (t) {
      return { id: t.id, titel: "Geschäftsdatenanfrage, " + t.text, quelle: "GPKE Teil 4, Kap. 3.2", wenn: t.wenn, diagramm: { rollen: [t.von, t.an], start: [t.nr], antwort: [],
        inhalt: [{ art: "opt", zweige: [{ wenn: t.wenn === "werte" ? "Möglichkeit Werte anzufragen" : "Möglichkeit Stammdaten anzufragen", inhalt: [t.nr, String(+t.nr + 1)] }] }] } }; }),
    aktionen: TEILE.reduce(function (l, t) {
      return l.concat({ teil: t.id, nr: t.nr, titel: "Geschäftsdatenanfrage", von: t.von, an: t.an, pids: [t.anfrage], wenn: t.wenn, ohne: OHNE, fristText: "keine" }, { teil: t.id, nr: String(+t.nr + 1), titel: "Antwort", von: t.an, an: t.von, pids: t.antwort, wenn: t.ohneAbsage ? [t.wenn, "!abgelehnt"] : t.wenn, ohne: t.ohneAbsage ? [["!" + t.wenn, OHNE], ABSAGE] : OHNE, frist: { art: "ÜZ", nach: t.anfrage, wt: 1 } }); }, []),
    ebd: {
      E_0441: { fest: {}, normal: { "1": false, "2": true } }, E_0442: { fest: {}, normal: { "1": false, "2": true, "3": true, "4": true } },
      E_0443: { fest: { "10": ["smgw", "Ergibt sich aus dem Absender."] }, normal: { "20": false, "30": true, "40": true, "50": true } }
    },
    wege: [{ id: "ueblich", text: "Anfrage wird beantwortet", wahl: {} },
      { id: "abgelehnt", text: "Keine Berechtigung", wenn: "!smgw", wahl: { pruefenLf: { option: "nein", antworten: { E_0441: { "2": false } } }, pruefenMsb: { option: "nein", antworten: { E_0443: { "30": false } } }, pruefenWerte: { option: "nein", antworten: { E_0442: { "2": false } } } } },
      { id: "keins", text: "Kein Smartmeter-Gateway verbaut", wenn: "smgw", wahl: { pruefenGas: { option: "nein", antworten: { E_0443: { "50": false } } } } },
      { id: "reklamation", text: "LF ist zugeordnet: falscher Prozess", wenn: "werte", wahl: { pruefenWerte: { option: "nein", antworten: { E_0442: { "1": true } } } } }],
    aufgaben: [
      { id: "anfragenLf", rolle: "LFN", wenn: "stammLf", titel: "Stammdaten beim NB anfragen", hinweis: "Etwa im Vorfeld eines Lieferbeginns, mit Vollmacht des Kunden.", optionen: [{ id: "senden", text: "Anfrage senden", nachrichten: ["17132"] }] },
      { id: "anfragenMsb", rolle: "MSB", wenn: "stammMsb", titel: "Stammdaten beim NB anfragen", hinweis: "Etwa im Vorfeld eines Wechsels des Messstellenbetreibers, mit Vollmacht des Kunden.", optionen: [{ id: "senden", text: "Anfrage senden", nachrichten: ["17132_2"] }] },
      { id: "anfragenGas", rolle: "MSBG", wenn: "smgw", titel: "Beim NB Strom nach einem Smartmeter-Gateway fragen", hinweis: "Ist eins verbaut, nennt der NB den verantwortlichen MSB.", optionen: [{ id: "senden", text: "Anfrage senden", nachrichten: ["17104"] }] },
      { id: "anfragenWerte", rolle: "LFN", wenn: "werte", titel: "Werte beim MSB anfragen", hinweis: "Für einen Zeitraum, in dem der LF der Marktlokation nicht zugeordnet war. Sonst reklamiert er fehlende Werte.", optionen: [{ id: "senden", text: "Anfrage senden", nachrichten: ["17102"] }] },
      { id: "pruefenLf", rolle: "NB", wenn: "stammLf", titel: "Anfrage prüfen", baeume: [{ ebd: "E_0441" }], auf: "17132", optionen: [
        { id: "ja", text: "Stammdaten senden", codes: [""], nachrichten: ["55035"], setzt: { abgelehnt: false } }, { id: "nein", text: "Ablehnen", codes: ["A01"], nachrichten: ["19101"], setzt: { abgelehnt: true } }] },
      { id: "pruefenMsb", rolle: "NB", wenn: "stammMsb", titel: "Anfrage prüfen", baeume: [{ ebd: "E_0443" }], auf: "17132_2", hinweis: ABSAGE, optionen: [
        { id: "ja", text: "Stammdaten senden", codes: [""], nachrichten: ["55060"], setzt: { abgelehnt: false } }, { id: "nein", text: "Ablehnen", codes: ["A01"], nachrichten: [], setzt: { abgelehnt: true } }] },
      { id: "pruefenGas", rolle: "NB", wenn: "smgw", titel: "Anfrage prüfen", baeume: [{ ebd: "E_0443" }], auf: "17104", optionen: [
        { id: "ja", text: "MSB und Gateway nennen", codes: [""], nachrichten: ["55194"], setzt: { abgelehnt: false } }, { id: "nein", text: "Ablehnen", codes: ["A02", "A03"], nachrichten: ["19104"], setzt: { abgelehnt: true } }] },
      { id: "pruefenWerte", rolle: "MSB", wenn: "werte", titel: "Anfrage prüfen", baeume: [{ ebd: "E_0442" }], auf: "17102", optionen: [
        { id: "ja", text: "Werte senden", codes: [""], nachrichten: ANTWORT, nurWenn: Object.keys(WERTE).reduce(function (s, k) { s[WERTE[k].pid] = k; return s; }, {}), setzt: { abgelehnt: false } },
        { id: "nein", text: "Ablehnen", codes: ["A01", "A02", "A03", "A04"], nachrichten: ["19102"], setzt: { abgelehnt: true } }] }],
    nachrichten: {
      "17132": { format: "ORDERS", von: "LFN", an: "NB", zeit: ["A", 0, "10:00"], felder: [["LOC+172", "3225", "malo"]] },
      "17132_2": { format: "ORDERS", von: "MSB", an: "NB", zeit: ["A", 0, "10:00"], felder: [["LOC+172", "3225", "malo"]] },
      "17104": { format: "ORDERS", von: "MSBG", an: "NB", zeit: ["A", 0, "10:00"], felder: [["LOC+172", "3225", "melo"]].concat(ADRESSE("Z03")) },
      "17102": { format: "ORDERS", von: "LFN", an: "MSB", zeit: ["A", 0, "10:00"], felder: [["BGM", "1001", "bgm", "", "Beginn der Nachricht"], ["IMD", "7081", "imd", "", "Produkt-/Leistungsbeschreibung"], ["LOC+172", "3225", "lokation"], ["LIN", "1082", "=1", "", "Positionsdaten"], ["DTM+163", "2380", "von"], ["DTM+164", "2380", "bis"]] },
      "55035": bericht("LFN", "17132", lokationen.concat([["STS+7", "9013", "=ZW4"]], buendel, marktlokation, [["PIA+Z02", "7140", "=1-02-0-001", "SEQ+ZE1"], ["PIA+Z02", "7143", "=Z09", "SEQ+ZE1"], ["QTY+Z16", "6060", "=0", "SEQ+ZE1"], ["QTY+Z37", "6063", "=Z37", "SEQ+ZE1"], ["QTY+Z37", "6060", "=0", "SEQ+ZE1"],
        ["PIA+5", "7140", "=1-1:1.9.0", "SEQ+ZE3"], ["CAV+ZD9", "7111", "=ZD9", "SEQ+ZE3"], ["CAV+ZH8", "7111", "=ZH8", "SEQ+ZH9"]], messlokation, geraet, [["CCI+Z02", "7037", "=E01", "SEQ+ZG1"], ["CAV", "7111", "=H0", "SEQ+ZG1", "Normiertes Profil"]], ADRESSE("Z63")),
        { felderAb: { "202610": zwecke("SEQ+ZE3") }, exemplare: [BUENDEL_MELO, { gruppe: "SEQ+ZE1", saetze: [[["PIA+Z02", "7140", "=1-02-0-002", "SEQ+ZE1"]]] }] }),
      "55060": bericht("MSB", "17132_2", lokationen.concat(buendel, marktlokation, messlokation, geraet, fuerMsb, ADRESSE("Z64")), { felderAb: { "202610": zwecke("SEQ+ZE2").concat(zwecke("SEQ+ZE3")) }, exemplare: [BUENDEL_MELO] }),
      "55194": bericht("MSBG", "17104", messlokation.concat([["CAV+Z30", "7110", "gateway", "SEQ+ZG0"]], ADRESSE("Z64"), [["RFF+Z19", "1154", "melo", "NAD+Z64"]])),
      "19101": ablehnung("NB", "LFN", "17132"),
      "19104": ablehnung("NB", "MSBG", "17104"),
      "19102": ablehnung("MSB", "LFN", "17102", [["BGM", "1001", "bgm", "", "Beginn der Nachricht"], ["IMD", "7081", "imd", "", "Produkt-/Leistungsbeschreibung"]]),
      "13019": mscons("7", ZEITRAUM),
      "13016": mscons("Z28", ZEITRAUM.concat([["DTM+306", "2380", "monat"], ["DTM+306", "2379", "monatsformat"]])),
      "13025": mscons("Z48", ZEITRAUM, [["DTM+163", "2380", "von", "", "Beginn Messperiode Übertragungszeitraum"], ["DTM+164", "2380", "bis", "", "Ende Messperiode Übertragungszeitraum"]]),
      "13017": mscons("7", [["DTM+7", "2380", "zeitpunkt"]], [["RFF+MG", "1154", "zaehler"]]),
      "13018": mscons("7", ZEITRAUM, [["DTM+163", "2380", "von", "", "Beginn Messperiode Übertragungszeitraum"], ["DTM+164", "2380", "bis", "", "Ende Messperiode Übertragungszeitraum"]])
    },
    namen: Object.assign({}, L.namen, { "1-1:1.9.0": "Wirkarbeit Bezug", "1-1:1.6.0": "Leistungsmaximum Bezug", "1-1:1.29.0": "Wirkarbeit Bezug, Lastgang", "1-0:1.29.0": "Wirkarbeit Bezug, Lastgang", "1-0:1.8.0": "Zählerstand Bezug", "1-02-0-001": "Grundpreis", "1-02-0-002": "Arbeitspreis", H0: "Haushalt" })
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufGeschaeftsdaten);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufGeschaeftsdaten;
