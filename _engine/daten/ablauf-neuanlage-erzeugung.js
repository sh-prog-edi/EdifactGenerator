// ablauf-neuanlage-erzeugung.js - Ablauf „Neuanlage Strom, erzeugende Marktlokation“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 2, Kap. 2.2 Neuanlage.
// Ausgangslage und tägliche Suche kommen aus ablauf-neuanlage.js, Anlage und Stammdaten aus ablauf-erzeugung.js.
//
// `gv`: Geschäftsvorfall A (ganze Marktlokation, „1“) oder B (Tranche, „3“); in der Nachricht stehen ZW0 und ZW2 wie beim Lieferbeginn.
// Bleibt nach der Zuordnung ein Anteil oder nach einer Ablehnung alles ohne Lieferanten, folgt Kap. 2.4 (ablauf-zuordnung.js).
var ablaufNeuanlageErzeugung = (function (L, N, E) {
  "use strict";
  var kopie = function (x, paare) { return JSON.parse((paare || []).reduce(function (s, p) { return s.replace(p[0], p[1]); }, JSON.stringify(x))); };
  var NEU = [[/55600/g, "55601"], [/55602/g, "55603"], [/55604/g, "55605"], [/55126/g, "55672"]], NUR_VERBRAUCH = "Gilt nur für verbrauchende Marktlokationen.";
  var vormonat = function (s, F) { var letzter = F.plusTage(s.slice(0, 8) + "01", -1), t = letzter.slice(0, 8) + s.slice(8); return t < letzter ? t : letzter; };

  // ---- Zeitleiste ----
  var STAMMDATEN = { pids: ["55616", "55175", "55617", "55620", "55619"], nurWenn: { "55619": "tranche" } }, RUECK = { pids: ["55622", "55180", "55623", "55626", "55625"], nurWenn: { "55625": "tranche" } };
  var aktionen = kopie(N.aktionen.filter(function (a) { return a.teil === "N"; }), NEU).map(function (a) {
    if (a.nr === "4") Object.assign(a, { wenn: "nie", ohne: NUR_VERBRAUCH });
    if (a.nr === "6" && a.zusatz !== "Bearbeitungsstand") Object.assign(a, a.zusatz ? RUECK : STAMMDATEN, a.zusatz ? {} : { hinweis: "Dieselben Nachrichten wie beim Lieferantenwechsel einer erzeugenden Marktlokation." });
    if (a.nr === "9") Object.assign(a, { wenn: ["zugeordnet", "tranche"], ohne: [["!zugeordnet", "Der LF ist nicht zugeordnet."], "Der LF übernimmt die ganze Marktlokation."], pids: ["55607", "55608", "55609"], hinweis: "Für den Anteil, den der LF nicht übernimmt." });
    if (a.nr === "10") Object.assign(a, { pids: ["55109"], anText: undefined, hinweis: "Nur an den NB; 55110 an den MSB gibt es nur bei verbrauchenden Marktlokationen." });
    return a;
  });

  // ---- Aufgaben ----
  var auf = function (von, id) { return kopie(von.aufgaben.find(function (a) { return a.id === id; }), NEU.concat([[/LFN(?!")/g, "LF"], [/55078/g, "55603"]])); };
  var CODES = { ja: ["A18"], nein: ["A15", "A17", "A19", "A99"], neinOhne: ["A11", "A12", "A13", "A14"] };
  var pruefen = function (id, erste) {
    var a = auf(N, id);
    a.optionen.forEach(function (o) {
      if (CODES[o.id]) o.codes = (o.id === "nein" ? [erste ? "A10" : "A16"] : []).concat(CODES[o.id]);
      if (o.id === "nein") o.bemerkung = { A15: "Der angegebene Bilanzkreis ist dem LF nicht zugeordnet.", A99: "Bitte das Problem hier beschreiben." };
      if (o.setzt) delete o.setzt.egBedarf;
    });
    return a;
  };
  var anmelden = auf(N, "anmelden");
  anmelden.hinweis = "Die ID der Marktlokation kennt der LF noch nicht. Der NB sucht sie mit der Zählernummer, dem Namen des Erzeugers und der Anschrift.";

  // ---- Nachrichten ----
  var anmeldung = kopie(E.nachrichten["55077"]), nachrichten = {
    "55601": { von: "LFN", an: "NB", zeit: ["A", 0, "14:00"], felder: kopie(anmeldung.felder.filter(function (f) { return !/^LOC/.test(f[0]); }), [["=E03", "=E02"]]).concat([["LOC+Z16", "3225", "-"], ["CCI+E13", "7037", "=E13"], ["CAV+Z30", "7110", "zaehler"],
      ["NAD+Z09", "3036", "kunde"], ["NAD+Z09", "3045", "=Z01"], ["NAD+Z60", "3042", "strasse"], ["NAD+Z60", "3164", "ort"], ["NAD+Z60", "3251", "plz"], ["NAD+Z60", "3207", "=DE"]]),
      felderBei: anmeldung.felderBei, exemplare: anmeldung.exemplare },
    "55603": Object.assign(kopie(E.nachrichten["55078"], [[/"=E03"/, '"=E02"'], [/\["DTM\+92","2380","beginn"\]/, '["DTM+92","2380","zuordnungsbeginn"]']]), { zeit: ["P", 0, "10:30"], bezug: "55601" }),
    "55605": { von: "NB", an: "LFN", zeit: ["P", 0, "10:30"], bezug: "55601", antwort: true, felder: [["STS+7", "9013", "=E02"], ["STS+7", "9013", "=ZW3"]], felderBei: [
      { codes: ["A12", "A13"], felder: [["LOC+Z16", "3225", "malo"]] }, { codes: ["A14"], felder: [["NAD+VY", "3039", "NBN"]] },
      { codes: ["A15"], ab: "202610", felder: [["SEQ+Z79", "1050", "=1"], ["PIA+5", "7140", "=9991000002082"]] }, { codes: ["A15"], vor: "202610", felder: [["FTX+ACB", "4440", "bemerkung"]] },
      { codes: ["A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }] }
  };
  // Stammdaten und Rückmeldungen, gerechnet ab dem Tag der Antwort
  STAMMDATEN.pids.concat(RUECK.pids, "21047").forEach(function (p) { nachrichten[p] = kopie(E.nachrichten[p]); nachrichten[p].zeit = ["P", nachrichten[p].zeit[1] - 1, nachrichten[p].zeit[2]]; });

  return {
    id: "neuanlageErzeugung", titel: "Neuanlage Strom, Erzeugung", umfang: "neue erzeugende Marktlokation oder Tranche, Direktvermarktung ab der Inbetriebnahme", seite: L.seite, hauptteil: "N",
    kurz: { LFN: "LF" }, rollen: { LFN: "Lieferant des Erzeugers", NB: "Netzbetreiber" }, ohneRolle: {},
    faelle: [{ id: "sofort", text: "Ganze Marktlokation" }, { id: "anteil", text: "Tranche, 60 %" }, { id: "spaeter", text: "Marktlokation wird erst später angelegt" }, { id: "nichtGefunden", text: "Marktlokation wird nicht gefunden" }],
    lage: Object.assign({}, N.lage, {
      termine: function (beginn, F, fall) {
        var l = N.lage.termine(beginn, F, fall), anmeldung = F.werktag(vormonat(beginn, F), -2);
        return { gv: fall === "anteil" ? "3" : "1", form: "praemie", anmeldung: anmeldung, angelegt: fall === "spaeter" ? l.angelegt : F.werktag(anmeldung, -2), inbetriebnahme: l.inbetriebnahme, mitAnmeldung: true, mitAnlage: l.mitAnlage,
          zaehler: l.zaehler, NBN: l.NBN, tranche: "51238696806", anteil: "60", ressource: "D417MLM8164", nennleistung: "750" };
      },
      merkmale: function (l, F) { return Object.assign(N.lage.merkmale(l, F), { tranche: l.gv === "3", neueTranche: l.gv === "3", marktpraemie: l.form === "praemie" }); },
      frist: function (l, F, a) { return a.nr === "1" ? { art: "ÜT", bis: vormonat(l.beginn, F) } : null; },
      werte: function (l, alle, F) { return Object.assign(E.lage.werte(l), { zuordnungsbeginn: F.datum(l.inbetriebnahme), zaehler: l.zaehler, NBN: l.NBN }); },
      angaben: function (l) {
        return { rollen: ["NB", "MSB", "LFN", "NBN"], bilanzkreise: ["bilanzkreis"], verschieden: [["LFN", "NB"], ["NBN", "NB"]], anker: ["A", "P"],
          termine: [["anmeldung", "Anmeldung"], ["beginn", "Voraussichtlicher Beginn"]].concat(l.mitAnlage ? [["angelegt", "Anlage beim NB"], ["inbetriebnahme", "Inbetriebnahme"]] : []) }; },
      einwaende: function (l, feld, F) {
        N.lage.einwaende(l, feld, F);
        if (l.gv !== "1") {
          feld("tranche", /^[1-9]\d{10}$/.test(l.tranche) && l.tranche !== l.malo, "Die Tranche braucht eine eigene Marktlokations-ID mit 11 Ziffern.");
          feld("anteil", /^\d{1,2}([.,]\d{1,2})?$/.test(l.anteil) && Number(l.anteil.replace(",", ".")) > 0, "Den Anteil in Prozent angeben, größer als 0 und kleiner als 100.");
        }
        feld("ressource", /^D[0-9A-Z]{9}\d$/.test(l.ressource), "Die ID der Technischen Ressource braucht 11 Zeichen und beginnt mit D.");
        feld("nennleistung", /^[1-9]\d{0,6}$/.test(l.nennleistung), "Die Nennleistung als ganze Zahl in kW angeben.");
      },
      kurz: function (l, F) { return (l.gv === "1" ? "Ganze Marktlokation" : "Tranche mit " + l.anteil + " %") + ", " + N.lage.kurz(l, F); },
      felder: [["Anmeldung"], ["stand", "Formatstand"], ["gv", "Geschäftsvorfall", "breit"], ["form", "Veräußerungsform", "breit"], ["anmeldung", "Anmeldung durch den LF am"], ["beginn", "Voraussichtlicher Beginn"], ["tranche", "Marktlokations-ID der Tranche (vergibt der NB)"], ["anteil", "Anteil der Tranche in %"],
        ["Neue Marktlokation beim NB"], ["mitAnlage", "Der NB legt die Marktlokation an"], ["angelegt", "Angelegt und auffindbar ab"], ["inbetriebnahme", "Inbetriebnahme (Beginn ab 0 Uhr)"],
        ["Marktpartner (MP-ID)"], ["LFN", "LF"], ["NB", "NB"], ["MSB", "MSB (grundzuständig)"], ["NBN", "Anderer NB (für Ablehnung A14)"],
        ["Anlage"], ["malo", "Marktlokation (vergibt der NB)"], ["melo", "Messlokation", "breit"], ["zaehler", "Zählernummer"], ["ressource", "Technische Ressource"], ["nennleistung", "Nennleistung in kW"], ["bilanzkreis", "Bilanzkreis des LF (EIC)"],
        ["Erzeuger und Anschrift"], ["nachname", "Nachname"], ["vorname", "Vorname"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: { mitAnlage: ["angelegt", "inbetriebnahme"] },
      auswahl: { gv: [["1", "A: ganze Marktlokation", []], ["3", "B: Tranche", ["tranche", "anteil"]]], form: [["praemie", "EEG: Marktprämie", []], ["andere", "Weder EEG noch KWKG: sonstige Direktvermarktung", []]] }
    }),
    start: {}, tatsachen: { anmeldungRechtzeitig: "55601" }, abgeleitet: { gefunden: N.abgeleitet.gefunden, abgelaufen: N.abgeleitet.abgelaufen }, reihenfolge: [], weichen: {},
    schluss: [
      { wenn: ["abgelehnt", "abgelaufen"], titel: "Die Marktlokation wurde nicht gefunden", text: "Der NB hat 60 Werktage lang gesucht und dann abgelehnt. Der LF klärt das mit dem Erzeuger und meldet neu an." },
      { wenn: "abgelehnt", titel: "Die Anmeldung ist abgelehnt", text: "Der LF wird nicht zugeordnet. Er klärt den Grund und meldet bei Bedarf neu an. Für die neue Marktlokation stellt der NB die 100-%-LF-Zuordnung her." },
      { wenn: "tranche", gut: true, titel: "Der LF ist der Tranche zugeordnet", text: "Für den übrigen Anteil stellt der NB ab der Inbetriebnahme die 100-%-LF-Zuordnung her (Aktion 9)." },
      { wenn: "korrektur", gut: true, titel: "Die Neuanlage ist abgeschlossen", text: "Der LF ist ab der Inbetriebnahme zugeordnet. Der NB berichtigt die Anschrift und startet die Stammdatenänderung mit einer neuen 55616 noch einmal; bis dahin gelten die bisherigen Daten." },
      { gut: true, titel: "Die Neuanlage ist abgeschlossen", text: "Der LF ist ab der Inbetriebnahme zugeordnet." }],
    teile: [kopie(N.teile[0])], aktionen: aktionen,
    ebd: {
      E_0608: { fest: { "10": [false, "Es ist eine erzeugende Marktlokation."], "500": ["anmeldungRechtzeitig", "Ergibt sich aus dem Eingang der Anmeldung."], "510": ["gefunden", "Ergibt sich daraus, ab wann die Marktlokation beim NB angelegt ist."],
          "535": [false, "Die gesuchte Marktlokation ist noch nicht dabei."], "590": ["abgelaufen", "Ergibt sich aus dem Eingang der Anmeldung."] },
        normal: { "520": true, "530": false, "540": true, "545": true, "550": false, "560": true, "570": true, "610": false } },
      E_0626: kopie(L.ebd.E_0626, [[/LFN/g, "LF"]])
    },
    wege: [
      { id: "zugeordnet", text: "LF wird zugeordnet", wenn: ["anmeldungRechtzeitig", "auffindbar"], wahl: {} },
      { id: "nichtGefunden", text: "NB sucht 60 Werktage vergeblich", wenn: ["anmeldungRechtzeitig", "!auffindbar"], wahl: {} },
      { id: "verspaetet", text: "NB lehnt die verspätete Anmeldung ab", wenn: "!anmeldungRechtzeitig", wahl: {} },
      { id: "messung", text: "Viertelstundenmessung ist nicht möglich", wenn: ["anmeldungRechtzeitig", "auffindbar"], wahl: { pruefen: { option: "nein", antworten: { E_0608: { "545": false } } }, pruefenTaeglich: { option: "nein", antworten: { E_0608: { "545": false } } } } },
      { id: "abweichung", text: "LF erwartet andere Stammdaten", wenn: ["anmeldungRechtzeitig", "auffindbar"], wahl: { rueckmelden: { option: "nein" } } }],
    aufgaben: [anmelden, pruefen("pruefen", true), pruefen("pruefenTaeglich", false), auf(E, "stammdaten"), auf(E, "rueckmelden"), auf(E, "bearbeitungsstand")],
    nachrichten: nachrichten, namen: E.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufNeuanlage === "undefined" ? require("./ablauf-neuanlage.js") : ablaufNeuanlage,
  typeof require === "function" && typeof ablaufErzeugung === "undefined" ? require("./ablauf-erzeugung.js") : ablaufErzeugung);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufNeuanlageErzeugung);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufNeuanlageErzeugung;
