// ablauf-stoerung.js - Ablauf „Störungsbehebung Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau und Schreibweise
// wie in ablauf-lieferbeginn.js. Grundlage: WiM Strom Teil 2 (BK6-24-174), Kap. 1 Störungsbehebung in der Messlokation.
//
// Der MSB der Messlokation (MSB) prüft und behebt die Störung, der MSB der Marktlokation (MSBM) gibt die Information an NB, LF und
// ÜNB weiter. `melder` der Ausgangslage, im Diagramm die Rolle MELD:
//   LFN, NB, MSBM  Meldung, Antwort und Ergebnis per EDIFACT       andere  Kunde oder Dritter, diese drei Schritte laufen anders
//   selbst         Der MSB stellt die Störung selbst fest, diese drei Schritte entfallen.
// `technik` bestimmt die Fristen für Antwort und Ergebnis. „23011_L“ usw. sind dieselbe Prüf-ID an einen anderen Empfänger.
var ablaufStoerung = (function (L) {
  "use strict";
  // Werktage für Antwort (nach der Meldung) und Ergebnis (nach der Antwort)
  var FRISTEN = { mme: [3, 7], imsProfil: [1, 7], rlm: [1, 4], hoeher: [1, 2] };
  var perEdifact = function (l) { return l.melder === "LFN" || l.melder === "NB" || l.melder === "MSBM"; };
  var MELDER = [{ wenn: "vomLf", MELD: "LFN" }, { wenn: "vomNb", MELD: "NB" }, { wenn: "vomMsbm", MELD: "MSBM" }];
  var OHNE = [["selbst", "Der MSB hat die Störung selbst festgestellt."], "Mit dem Kunden oder einem Dritten läuft das nicht über EDIFACT."], NEIN = ["!stoerung", "Der MSB hat keine Störung bestätigt."], KEIN_LF = "Der Marktlokation ist kein LF zugeordnet.", KEIN_UENB = "Der ÜNB ist für die Aggregation nicht zuständig.";
  var aktion = function (nr, titel, von, an, pids, wenn, ohne, mehr) { return Object.assign({ teil: "S", nr: nr, titel: titel, von: von, an: an, pids: pids, wenn: wenn, ohne: ohne }, mehr); };
  var weiter = function (nr, titel, z, an, wenn, ohne, pid, nach) { return aktion(nr, titel, "MSBM", an, [pid + z], ["stoerung"].concat(wenn), ohne ? [NEIN, ohne] : NEIN[1], { frist: { art: "ÜT", nach: nach, wt: 1 } }); };
  var INFO = "Information über Störung an betroffener Marktlokation", ERGEBNIS = "Information über Ergebnis der betroffenen Marktlokation";
  var aktionen = [
    aktion("1", "Meldung einer Störung", "MELD", "MSB", ["23001"], "edifact", OHNE, { statt: MELDER, fristText: "keine", hinweis: "Mit der vermuteten oder festgestellten Störung." }),
    aktion("2", "Antwort", "MSB", "MELD", ["23003", "23004"], "edifact", OHNE, { statt: MELDER, hinweis: "Auch wenn die Prüfung noch läuft. Bei einer Störung nennt der MSB, soweit möglich, Ursache und voraussichtliches Ende." }),
    aktion("3", "Information über Störung an Messlokation", "MSB", "MSBM", ["23005"], "stoerung", NEIN[1], { fristText: "zeitgleich mit Nr. 2" }),
    weiter("4", INFO, "_N", "NB", [], "", "23011", "23005"), weiter("5", INFO, "_L", "LFN", "lf", KEIN_LF, "23011", "23005"), weiter("6", INFO, "_U", "UENB", "uenb", KEIN_UENB, "23011", "23005"),
    aktion("7", "Mitteilung Ergebnis", "MSB", "MELD", ["23008"], ["edifact", "stoerung"], OHNE.slice(0, 1).concat([["!edifact", OHNE[1]], NEIN[1]]), { statt: MELDER, hinweis: "Behoben mit oder ohne Gerätewechsel, keine Störung festgestellt oder vom MSB nicht zu beheben." }),
    aktion("8", "Information über Ergebnis an Messlokation", "MSB", "MSBM", ["23009"], "stoerung", NEIN[1], { fristText: "zeitgleich mit Nr. 7", hinweis: "Für „Reparatur ohne Gerätewechsel“ (ZS1) gibt es in der 23009 keinen Code, in 23008 und 23012 schon. Die Kette nennt hier „störungsfrei“ mit dem Anlass „Messeinrichtung defekt“." }),
    weiter("9", ERGEBNIS, "_N", "NB", [], "", "23012", "23009"), weiter("10", ERGEBNIS, "_L", "LFN", "lf", KEIN_LF, "23012", "23009"), weiter("11", ERGEBNIS, "_U", "UENB", "uenb", KEIN_UENB, "23012", "23009")];

  // ---- Aufgaben ----
  var verteilen = function (id, titel, pid, auf) { return { id: id, rolle: "MSBM", wenn: "stoerung", titel: titel, auf: auf, optionen: [{ id: "senden", text: "Informationen senden", nachrichten: [pid + "_N", pid + "_L", pid + "_U"], nurWenn: { [pid + "_L"]: "lf", [pid + "_U"]: "uenb" } }] }; };
  var ergebnis = function (id, text, angaben) { return { id: id, text: text, nachrichten: ["23008", "23009"], nurWenn: { "23008": "edifact" }, angaben: angaben, setzt: { behoben: angaben.status === "Z09" } }; };
  var aufgaben = [
    { id: "melden", rolle: "MELD", statt: MELDER, wenn: "edifact", titel: "Dem MSB die Störung melden", optionen: [{ id: "vermutet", text: "Vermutete Störung melden", nachrichten: ["23001"], angaben: { art: "Z12" } }, { id: "festgestellt", text: "Festgestellte Störung melden", nachrichten: ["23001"], angaben: { art: "Z11" } }] },
    { id: "pruefen", rolle: "MSB", titel: "Liegt eine Störung vor?", auf: "23001", hinweis: "Ist die Prüfung bis zum Ende der Frist nicht fertig, geht der MSB von einer Störung aus.", optionen: [
      { id: "ja", text: "Störung bestätigen", wenn: "edifact", nachrichten: ["23004", "23005"], setzt: { stoerung: true } }, { id: "jaOhne", text: "Störung bestätigen und den MSB der Marktlokation informieren", wenn: "!edifact", nachrichten: ["23005"], setzt: { stoerung: true } },
      { id: "neinZB8", text: "Ablehnen, keine Störung feststellbar", wenn: "edifact", nachrichten: ["23003"], angaben: { grund: "ZB8" }, setzt: { stoerung: false } }, { id: "neinZ29", text: "Ablehnen, Messlokation gehört nicht mehr zum MSB", wenn: "edifact", nachrichten: ["23003"], angaben: { grund: "Z29" }, setzt: { stoerung: false } },
      { id: "neinOhne", text: "Keine Störung feststellbar", wenn: ["!edifact", "!selbst"], nachrichten: [], setzt: { stoerung: false } }] },
    verteilen("informieren", "Störung an die Berechtigten weitergeben", "23011", "23005"),
    { id: "beheben", rolle: "MSB", wenn: "stoerung", titel: "Störung beheben", hinweis: "Nach einem Gerätewechsel folgen auch geänderte Stammdaten und Werte. Bei einem Zählwerksfehler übermittelt der MSB eine Korrekturenergiemenge.", optionen: [
      ergebnis("wechsel", "Behoben, Gerät gewechselt", { status: "Z09", anlass: "Z78", anlassMsbm: "Z78" }), ergebnis("reparatur", "Behoben, ohne Gerätewechsel", { status: "Z09", anlass: "ZS1", anlassMsbm: "Z81" }),
      ergebnis("keine", "Keine Störung festgestellt", { status: "Z09", anlass: "ZB8", anlassMsbm: "ZB8", einfach: true }),
      Object.assign(ergebnis("unmoeglich", "MSB kann die Störung nicht beheben", { status: "Z10", anlass: "ZC1", anlassMsbm: "ZC1", einfach: true }), { code: "ZC1", bemerkung: { ZC1: "Der Kunde verweigert den Zutritt zur Messlokation." } })] },
    verteilen("ergebnisWeiter", "Ergebnis an die Berechtigten weitergeben", "23012", "23009")];

  // ---- Nachrichten ----
  var GERAET = ["STS+Z06", "4405"], POS = "Positionsdaten", BGM = ["BGM+4", "1001", "=4"];
  var insrpt = function (von, an, zeit, doc, felder, pos, mehr) { return Object.assign({ format: "INSRPT", von: von, an: an, zeit: zeit, bezugFeld: false, ohneCode: true, felder: [BGM, ["DOC+" + doc, "1001", "=" + doc], ["DOC+" + doc, "1004", "vorgang" + (mehr && mehr.nr || 1)]].concat(felder),
    positionen: { aus: mehr && mehr.aus || "eine", felder: [["LIN", "1082", "nr", "", POS]].concat(pos) } }, mehr && mehr.rest); };
  var ANTWORT = function (nr) { return [["RFF+AAV", "1154", nr]]; }, ZU = function (nr) { return [["RFF+TN", "1154", nr]]; };
  var ort = function (feld) { return [["LOC+172", "3225", feld]]; }, SEIT = ["DTM+163", "2380", "seit"], ENDE = ["DTM+292", "2380", "voraussichtlich"], GESTOERT = [GERAET.concat("=Z10")];
  var ZEITEN = [["DTM+9", "2380", "ermittelt"], ["DTM+163", "2380", "ab"], ["DTM+164", "2380", "bis"], GERAET.concat("status"), ["STS+Z06", "9013", "anlass"], ["FTX+AAO", "4440", "text"]];
  var nachrichten = {
    "23001": insrpt("MELD", "MSB", ["M", 0, "10:00"], "21", [], [SEIT, GERAET.concat("art")].concat(ort("melo")), { rest: { statt: MELDER } }),
    "23003": insrpt("MSB", "MELD", ["A", 0, "10:00"], "22", ANTWORT("nr23001"), [["STS+E01", "9013", "grund"]].concat(ort("melo")), { rest: { statt: MELDER, bezug: "23001" } }),
    "23004": insrpt("MSB", "MELD", ["A", 0, "10:00"], "22", ANTWORT("nr23001"), [SEIT, ENDE].concat(GESTOERT, [["STS+E01", "9013", "=E15"]], ort("melo")), { rest: { statt: MELDER, bezug: "23001" } }),
    "23005": insrpt("MSB", "MSBM", ["A", 0, "10:05"], "23", [], [SEIT, ENDE].concat(GESTOERT, ort("melo")), { nr: 2 }),
    "23008": insrpt("MSB", "MELD", ["E", 0, "14:00"], "293", ZU("nr23004"), ZEITEN.concat(ort("melo")), { aus: "ergebnisMelder", rest: { statt: MELDER, bezug: "23004" } }),
    "23009": insrpt("MSB", "MSBM", ["E", 0, "14:05"], "293", ZU("nr23005"), ZEITEN.concat(ort("melo")), { nr: 2, aus: "ergebnisMsbm", rest: { bezug: "23005" } })
  };
  [["_N", "NB"], ["_L", "LFN"], ["_U", "UENB"]].forEach(function (x, i) {
    var z = x[0], uhr = "11:0" + i, melo = x[1] === "UENB" ? [] : [["RFF+Z21", "1154", "melo"]];
    nachrichten["23011" + z] = insrpt("MSBM", x[1], ["A", 1, uhr], "23", [], [SEIT, ENDE].concat(GESTOERT, ort("malo"), melo), { nr: i + 1, rest: { bezug: "23005" } });
    nachrichten["23012" + z] = insrpt("MSBM", x[1], ["E", 1, uhr], "23", ZU("nr23011" + z), ZEITEN.concat(ort("malo"), melo), { nr: i + 1, aus: "ergebnisWeiter", rest: { bezug: "23011" + z } });
  });

  var zweige = function () { return { art: "par", zweige: [].slice.call(arguments).map(function (z) { return { wenn: z[0], inhalt: [z[1]] }; }) }; }, LF = "wenn LF an Marktlokation / Tranche vorhanden", UENB = "wenn Datenaggregationsverantwortung beim ÜNB";
  var antwortTag = function (l, F) { return F.werktag(l.meldung, 1); }, ergebnisBis = function (l, F) { return F.werktag(antwortTag(l, F), FRISTEN[l.technik][1]); };
  return {
    id: "stoerung", titel: "Störungsbehebung Strom", gruppe: "WiM Strom", umfang: "Störung an einer Messlokation melden, beheben und alle Berechtigten informieren", seite: L.seite, hauptteil: "S",
    rollen: { MSB: "MSB der Messlokation", MSBM: "MSB der Marktlokation", NB: "Netzbetreiber", LFN: "Lieferant", UENB: "Übertragungsnetzbetreiber" }, kurz: { MSB: "MSB MeLo", MSBM: "MSB MaLo", LFN: "LF", UENB: "ÜNB", MELD: "Melder" },
    ohneRolle: { LFN: { wenn: "!lf", text: KEIN_LF }, UENB: { wenn: "!uenb", text: KEIN_UENB } },
    faelle: [{ id: "lf", text: "LF meldet, mME" }, { id: "nb", text: "NB meldet, RLM oder iMS" }, { id: "msbm", text: "MSB der Marktlokation meldet, Mittelspannung" }, { id: "kunde", text: "Kunde meldet" }, { id: "selbst", text: "MSB stellt Störung selbst fest" }],
    lage: {
      vergangen: ["seit"],
      termine: function (beginn, F, fall) {
        var technik = { nb: "rlm", msbm: "hoeher", selbst: "imsProfil" }[fall] || "mme", meldung = F.werktag(beginn, 2), l = { technik: technik, meldung: meldung };
        return { melder: { nb: "NB", msbm: "MSBM", kunde: "andere", selbst: "selbst" }[fall] || "LFN", technik: technik, meldung: meldung, seit: beginn, voraussichtlich: ergebnisBis(l, F), ergebnis: F.werktag(antwortTag(l, F), 2), lf: true, uenb: technik === "rlm" || technik === "hoeher", MSBM: "9900000000606", UENB: "9900000000909" };
      },
      merkmale: function (l) { return { edifact: perEdifact(l), selbst: l.melder === "selbst", vomLf: l.melder === "LFN", vomNb: l.melder === "NB", vomMsbm: l.melder === "MSBM", lf: !!l.lf, uenb: !!l.uenb }; },
      // M = Meldung, A = Antwort, E = Ergebnis
      anker: function (l, F) { return { M: l.meldung, A: antwortTag(l, F), E: l.ergebnis }; },
      frist: function (l, F, a) { return a.nr === "2" ? { art: "ÜT", bis: F.werktag(l.meldung, FRISTEN[l.technik][0]) } : a.nr === "7" ? { art: "ÜT", bis: ergebnisBis(l, F) } : null; },
      werte: function (l, alle, F, nachrichten) {
        var tag = F.datum(l.seit) + " 08:00", behebung = F.datum(l.ergebnis) + " 11:30", nur = alle.einfach, gestoert = alle.status === "Z10";
        var doc = function (pid) { var n = nachrichten.find(function (x) { return x.pid === pid; }); return n ? (/DOC\+\d+\+([^'+]*)/.exec(n.text) || [])[1] : null; };
        var nummer = "ST" + F.datum(l.heute).split(".").reverse().join(""), w = { vorgang1: nummer + "1", vorgang2: nummer + "2", vorgang3: nummer + "3", eine: [{ nr: "1" }], art: alle.art, grund: alle.grund, seit: tag, voraussichtlich: F.datum(l.voraussichtlich) + " 18:00", status: alle.status, text: gestoert ? alle.bemerkung : null };
        ["23001", "23004", "23005", "23011_N", "23011_L", "23011_U"].forEach(function (p) { w["nr" + p] = doc(p); });
        // Behoben: für den Melder zwei Positionen, die gestörte Zeit und der Zustand danach. Sonst eine mit dem Tag der Prüfung.
        var satz = function (anlass) { return { nr: "1", ermittelt: nur ? behebung : null, ab: tag, bis: behebung, status: alle.status, anlass: anlass }; };
        w.ergebnisMsbm = [satz(alle.anlassMsbm)]; w.ergebnisWeiter = [satz(alle.anlass)];
        w.ergebnisMelder = nur ? [Object.assign(satz(alle.anlass), gestoert ? {} : { bis: null })] : [{ nr: "1", ermittelt: null, ab: tag, bis: behebung, status: "Z10", anlass: "Z81" }, { nr: "2", ermittelt: null, ab: behebung, bis: null, status: "Z09", anlass: alle.anlass }];
        return w;
      },
      angaben: function (l) {
        return { rollen: ["MSB", "MSBM", "NB"].concat(l.lf || l.melder === "LFN" ? ["LFN"] : [], l.uenb ? ["UENB"] : []), verschieden: [["MSB", "MSBM"], ["MSBM", "NB"]].concat(perEdifact(l) ? [[l.melder, "MSB"]] : []), bilanzkreise: [], termine: [["meldung", "Meldung"], ["seit", "Beginn der Störung"], ["voraussichtlich", "Voraussichtliches Ende"], ["ergebnis", "Ergebnis"]] }; },
      einwaende: function (l, feld, F) {
        var antwort = antwortTag(l, F), ab = F.werktag(antwort, 1);
        feld("seit", l.seit <= l.meldung, "Die Störung beginnt spätestens am Tag der Meldung.");
        feld("ergebnis", l.ergebnis > ab, "Das Ergebnis folgt auf die Information der Berechtigten am " + F.datumMitTag(ab) + ".");
        feld("ergebnis", F.istWerktag(l.ergebnis), "Das Ergebnis geht an einem Werktag raus.");
        feld("voraussichtlich", l.voraussichtlich > antwort, "Das voraussichtliche Ende liegt nach der Antwort am " + F.datumMitTag(antwort) + ".");
        if (l.melder === "LFN") feld("lf", l.lf, "Meldet der LF, ist er der Marktlokation auch zugeordnet.");
      },
      kurz: function (l, F) { return { LFN: "Meldung des LF", NB: "Meldung des NB", MSBM: "Meldung des MSB der Marktlokation", andere: "Meldung eines Kunden", selbst: "Vom MSB festgestellt" }[l.melder] + " am " + F.datumMitTag(l.meldung); },
      felder: [["Störung"], ["stand", "Formatstand"], ["melder", "Störungsmelder", "breit"], ["technik", "Messtechnik (für die Fristen)", "breit"], ["seit", "Gestört seit"], ["meldung", "Meldung oder Feststellung am"], ["voraussichtlich", "Voraussichtlich behoben am"], ["ergebnis", "Ergebnis am"],
        ["Marktlokation"], ["lf", "Ein LF ist zugeordnet"], ["uenb", "Der ÜNB ist für die Datenaggregation verantwortlich"], ["Marktpartner (MP-ID)"], ["MSB", "MSB der Messlokation"], ["MSBM", "MSB der Marktlokation"], ["NB", "NB"], ["LFN", "LF"], ["UENB", "ÜNB"], ["Lokationen"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"]],
      schalter: { lf: ["LFN"], uenb: ["UENB"] },
      auswahl: { melder: [["LFN", "Lieferant", []], ["NB", "Netzbetreiber", []], ["MSBM", "MSB der Marktlokation", []], ["andere", "Kunde oder Dritter, nicht per EDIFACT", []], ["selbst", "Der MSB der Messlokation stellt die Störung selbst fest", []]],
        technik: [["mme", "kME ohne RLM oder mME: Antwort 3 Werktage, Ergebnis 7 Werktage", []], ["imsProfil", "iMS in Niederspannung, Bilanzierung mit Profilen: 1 und 7 Werktage", []], ["rlm", "kME mit RLM oder iMS mit Viertelstundenwerten in Niederspannung: 1 und 4 Werktage", []], ["hoeher", "kME mit RLM oder iMS in Mittel- oder Hochspannung: 1 und 2 Werktage", []]] }
    },
    start: {}, abgeleitet: {}, reihenfolge: [[[], ["S"]]], tatsachen: {},
    schluss: [
      { wenn: "!stoerung", gut: true, titel: "Es gibt keine weiteren Schritte", text: "Der MSB hat keine Störung bestätigt, NB, LF und ÜNB erfahren davon nichts." },
      { wenn: "!behoben", titel: "Die Störung besteht weiter", text: "Der MSB kann sie nicht selbst beheben, die Berechtigten kennen den Grund. Bis zur Behebung bildet er Ersatzwerte." },
      { gut: true, titel: "Die Messlokation arbeitet störungsfrei", text: "Alle Berechtigten kennen das Ergebnis. Fehlende Werte ersetzt der MSB, falsche korrigiert er." }],
    teile: [{ id: "S", titel: "Störungsbehebung in der Messlokation", quelle: "WiM Strom Teil 2, Kap. 1", diagramm: { rollen: ["MELD", "MSB", "MSBM", "NB", "LFN", "UENB"], stellen: [110, 215, 325, 450, 530, 610], start: ["1"], antwort: ["2"], inhalt: ["1", "2",
      { art: "alt", zweige: [{ wenn: "wenn eine Störung nicht ausgeschlossen werden kann", inhalt: ["3", zweige(["immer", "4"], [LF, "5"], [UENB, "6"]), "7", "8", zweige(["immer", "9"], [LF, "10"], [UENB, "11"])] }, { wenn: "else: keine weiteren Aktivitäten", inhalt: [] }] }] } }],
    aktionen: aktionen, ebd: {}, weichen: { ergebnisWeiter: [["behoben", "Messlokation ist störungsfrei", "MSB kann nicht beheben"]] },
    wege: [
      { id: "ueblich", text: "Gerät wird gewechselt", wahl: {} }, { id: "reparatur", text: "Reparatur ohne Gerätewechsel", wahl: { beheben: { option: "reparatur" } } }, { id: "keine", text: "Doch keine Störung", wahl: { beheben: { option: "keine" } } },
      { id: "unmoeglich", text: "MSB kann nicht beheben", wahl: { beheben: { option: "unmoeglich" } } }, { id: "abgelehnt", text: "MSB lehnt die Meldung ab", wenn: "edifact", wahl: { pruefen: { option: "neinZB8" } } }],
    aufgaben: aufgaben, nachrichten: nachrichten, namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufStoerung);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufStoerung;
