// ablauf-werte.js - Ablauf „Werte übermitteln Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau und Schreibweise wie in
// ablauf-lieferbeginn.js, Werte und Nachrichten aus ablauf-messwerte.js. Grundlage: WiM Strom Teil 2 (BK6-24-174), Kap. 2.4, 2.5 und 2.9.
//
// `anlass` der Ausgangslage ist der Auslöser nach Kap. 2.5.5, `technik` die messtechnische Einordnung der Marktlokation:
//   turnus  Turnusablesung (kME, mME)    monat  Monatswerte (iMS)    tag  Lastgang des Vortags (iMS, RLM)    beginn, ende  Zuordnung eines LF
// Mit `ablesung` LFN oder NB schickt dieser dem MSB der Messlokation vorher einen Zählerstand (nur kME ohne RLM und mME). Ein Zahlendreher
// wird storniert und neu gesendet. Vorläufige Werte gibt es hier nur im Lastgang, die endgültigen folgen im Zusatz „_2“ und überschreiben sie.
var ablaufWerte = (function (L, W) {
  "use strict";
  var PARTNER = [["L", "LFN", "LF", "vomLf"], ["N", "NB", "NB", "vomNb"]], KEINER = "Der MSB liest selbst ab.", STIMMT = "Der gesendete Zählerstand stimmt.", ENDE = "endgueltig";
  var STATT = { wenn: "!getrennt", MSB: "MSBM" };   // ein MSB für alles: Er empfängt den Zählerstand und übermittelt die Werte
  var vonPartner = function (x) {
    var a = function (teil, nr, titel, an, pids, wenn, ohne, mehr) { return Object.assign({ teil: teil + x[0], nr: nr, titel: titel, von: an ? x[1] : "MSB", an: an, pids: pids, wenn: [x[3]].concat(wenn), ohne: [["!" + x[3], KEINER]].concat(ohne) }, mehr); };
    var REF = { ref: true, anText: "MSB MaLo" };
    return [a("Z", "1", "Zählerstand (Messlokation)", "MSB", ["13017_Z" + x[0]], [], [], { statt: STATT, fristText: "unverzüglich" }), a("Z", "2", "ref Aufbereitung und Übermittlung von Werten vom MSB der Messlokation", undefined, [], [], [], Object.assign({ statt: STATT, hinweis: "Erst wenn ein Auslöser nach Kap. 2.5.5 vorliegt, hier die Turnusablesung." }, REF)),
      a("X", "1", "Stornierung", "MSB", ["13006_Z" + x[0]], "falsch", [STIMMT], { statt: STATT, fristText: "unverzüglich nach Feststellung des Stornierungsbedarfs" }),
      a("X", "2", "ref Stornierung Werte vom MSB der Messlokation", undefined, [], ["falsch", "schonWeiter"], [["!falsch", STIMMT], "Der Zählerstand ist noch nicht weitergegeben, deshalb ist dort nichts zu stornieren."], REF),
      a("Z", "1", "Richtiger Zählerstand (Messlokation)", "MSB", ["13017_Z" + x[0] + "2"], "falsch", [STIMMT], { statt: STATT, zusatz: "neu", fristText: "unverzüglich" })]; };
  var NICHT_VORLAEUFIG = ["!vorlaeufig", "Es gibt keine vorläufigen Werte."];
  var aktionen = [].concat.apply([], PARTNER.map(vonPartner)).concat(W.aktionen("", {}).map(function (a) { return a.teil === "A" && a.nr !== "3" ? Object.assign(a, { hinweis: "Monatswerte: 12:00 Uhr gilt für den Zählerstand, Arbeitsmenge und Maximalleistung (13016) haben bis zum 5. Tag Zeit." }) : a; }), W.aktionen("_2", { melo: "vorlaeufig", malo: "vorlaeufig", ohne: [NICHT_VORLAEUFIG], titel: "Endgültig: ", mehr: { zusatz: ENDE } }));

  // ---- Aufgaben ----
  var guete = function (rolle, zusatz, ende) {
    var o = function (id, text, wenn, angaben, setzt) { return W.sende(rolle, zusatz, { id: id, text: text, wenn: wenn, angaben: angaben, setzt: setzt }); }, k = ende ? { korrekturgrund: null } : {};
    return [o("wahr", ende ? "Wahre Werte liegen vor" : "Wahre Werte senden", undefined, Object.assign({ guete: "220" }, k), ende ? undefined : { vorlaeufig: false }),
      o("ersatz", ende ? "Keine wahren Werte mehr, Ersatzwerte bilden" : "Ersatzwert bilden, kein Zugang zum Zähler", ende ? undefined : "!lastgang", { guete: "67", grund: ende ? "Z75" : "Z74", korrekturgrund: ende ? "Z75" : null }, ende ? undefined : { vorlaeufig: false })].concat(ende ? [] :
      [o("vorlaeufig", "Kommunikation von 12 bis 14 Uhr gestört, dafür vorläufige Werte senden", "lastgang", { guete: "Z18", korrekturgrund: null }, { vorlaeufig: true })]); };
  var WEITER = function (zusatz) { return W.sende("MSBM", zusatz, { id: "weiter", text: "Marktlokation berechnen und Werte senden", wenn: "getrennt" }); };
  var selbst = function (liste) { return liste.map(function (o) { return Object.assign(o, { wenn: ["!getrennt"].concat(o.wenn || []) }); }); };
  var aufgaben = [].concat.apply([], PARTNER.map(function (x) { return [
    { id: "ablesen" + x[0], rolle: x[1], wenn: x[3], titel: "Zählerstand übermitteln", hinweis: "Selbst abgelesen oder vom Kunden. Der Wert zählt erst, wenn der MSB ihn an alle Berechtigten übermittelt hat.", optionen: [{ id: "senden", text: "Zählerstand senden", nachrichten: ["13017_Z" + x[0]], angaben: { dreher: false }, setzt: { falsch: false } },
      { id: "dreher", text: "Zählerstand mit Zahlendreher senden", nachrichten: ["13017_Z" + x[0]], angaben: { dreher: true }, setzt: { falsch: true } }] },
    { id: "nachsehen" + x[0], rolle: x[1], wenn: [x[3], "falsch"], titel: "Zahlendreher bemerkt", optionen: [{ id: "neu", text: "Zählerstand stornieren und neu senden", nachrichten: ["13006_Z" + x[0], "13017_Z" + x[0] + "2"] }] }]; })).concat([
    { id: "melo", rolle: "MSB", wenn: "getrennt", titel: "Werte der Messlokation 2 aufbereiten", optionen: guete("MSB", "") },
    { id: "malo", rolle: "MSBM", titel: "Werte aufbereiten und übermitteln", optionen: selbst(guete("MSBM", "")).concat(WEITER("")) },
    { id: "meloEnde", rolle: "MSB", wenn: ["getrennt", "vorlaeufig"], titel: "Endgültige Werte der Messlokation 2 senden", hinweis: "Ein Lastgang wird nicht storniert, die neuen Werte überschreiben die alten.", optionen: guete("MSB", "_2", true) },
    { id: "maloEnde", rolle: "MSBM", wenn: "vorlaeufig", titel: "Endgültige Werte senden", hinweis: "Ein Lastgang wird nicht storniert, die neuen Werte überschreiben die alten.", optionen: selbst(guete("MSBM", "_2", true)).concat(WEITER("_2")) }]);

  // ---- Nachrichten ----
  var nachrichten = Object.assign(W.nachrichten("", { MSB: ["S", 0, "09:00"], MSBM: ["S", 0, "10:30"] }), W.nachrichten("_2", { MSB: ["K", 0, "09:00"], MSBM: ["K", 0, "10:30"] }));
  PARTNER.forEach(function (x) {
    var stand = function (uhr, aus, mehr) { return Object.assign({ format: "MSCONS", von: x[1], an: "MSB", statt: STATT, zeit: ["P", 0, uhr], felder: [["BGM+7", "1001", "=7"], ["LOC+172", "3225", "meloPartner"], ["RFF+MG", "1154", "zaehlerPartner"]],
      positionen: { aus: aus, felder: [["LIN", "1082", "nr", "", "lfd. Position"], ["PIA+5", "7140", "obis"], ["QTY+220", "6063", "guete"], ["QTY+220", "6060", "wert"], ["DTM+9", "2380", "abgelesen"], ["DTM+9", "2379", "tagesgenau"], ["DTM+7", "2380", "zeitpunkt"], ["STS+Z33", "9013", "kunde"]] } }, mehr); };
    nachrichten["13017_Z" + x[0]] = stand("10:00", "standPartner");
    nachrichten["13006_Z" + x[0]] = { format: "MSCONS", von: x[1], an: "MSB", statt: STATT, zeit: ["P", 0, "14:00"], bezug: "13017_Z" + x[0], bezugFeld: "RFF+ACW", felder: [["BGM", "1001", "=7", "", "Beginn der Nachricht"], ["UNB", "0026", "=VL", "", "Nutzdaten-Kopfsegment"], ["LOC+172", "3225", "meloPartner"]] };
    nachrichten["13017_Z" + x[0] + "2"] = stand("14:05", "standPartner2");
  });
  var dreher = function (s) { return s.slice(0, -2) + s.slice(-1) + s.slice(-2, -1); };   // die letzten beiden Ziffern vertauscht
  var FALL = { turnus: "slp", monat: "monat", tag: "tag" }, fall = function (l) { return FALL[l.anlass] || (l.technik === "ims" ? "ims" : "slp"); }, PASST = { turnus: ["slp"], monat: ["ims"], tag: ["ims", "rlm"], beginn: ["slp", "ims"], ende: ["slp", "ims"] };
  var partner = function (l) { return l.anlass === "turnus" && l.ablesung !== "msb"; };
  var sdPartner = function (x) { return [{ id: "Z" + x[0], titel: "Zählerstand vom " + x[2], quelle: "WiM Strom Teil 2, Kap. 2.9.1", diagramm: { rollen: [x[1], "MSB"], start: [], antwort: [], inhalt: ["1", { art: "opt", zweige: [{ wenn: "wenn Zählerstände für einen Verwendungszweck benötigt werden", inhalt: ["2"] }] }] } },
    { id: "X" + x[0], titel: "Stornierung vom " + x[2], quelle: "WiM Strom Teil 2, Kap. 2.9.2", diagramm: { rollen: [x[1], "MSB"], start: [], antwort: [], inhalt: ["1", { art: "opt", zweige: [{ wenn: "wenn der Zählerstand schon weitergegeben ist", inhalt: ["2"] }] }] } }]; };

  return {
    id: "werte", titel: "Werte übermitteln Strom", gruppe: "WiM Strom", umfang: "der MSB bereitet Werte auf und schickt sie an NB, LF und ÜNB, auf Wunsch nach einer Ablesung durch LF oder NB", seite: L.seite, hauptteil: "A",
    rollen: W.ROLLEN, kurz: W.KURZ,
    ohneRolle: { MSB: { wenn: "!getrennt", text: "Hier betreibt der MSB der Marktlokation alle Messlokationen." }, UENB: { wenn: "!fuerUenb", text: "Der ÜNB erhält hier keine Werte." } },
    faelle: [{ id: "turnus", text: "Turnusablesung, mME" }, { id: "lf", text: "LF liest ab, mME" }, { id: "nb", text: "NB liest ab, zwei MSB" }, { id: "tag", text: "Lastgang des Vortags, iMS" }, { id: "tagGetrennt", text: "Lastgang, zwei MSB" }, { id: "monat", text: "Monatswerte, iMS" }, { id: "beginn", text: "Lieferbeginn, mME" }, { id: "ende", text: "Lieferende, iMS" }],
    lage: {
      vergangen: ["von"],
      termine: function (beginn, F, f) {
        var tag = f === "tag" || f === "tagGetrennt", stichtag = tag ? F.plusTage(beginn, 1) : beginn, ims = tag || f === "monat" || f === "ende", davor = F.plusTage(beginn, -1).slice(0, 8) + "01";
        return Object.assign({ anlass: tag ? "tag" : { monat: "monat", beginn: "beginn", ende: "ende" }[f] || "turnus", technik: ims ? "ims" : "slp", ablesung: f === "lf" ? "LFN" : f === "nb" ? "NB" : "msb", getrennt: f === "nb" || f === "tagGetrennt", uenb: tag,
          stichtag: stichtag, von: tag ? beginn : ims ? davor : String(beginn.slice(0, 4) - 1) + beginn.slice(4), partnerAm: F.werktag(beginn, 1), versand: tag || f === "monat" ? stichtag : ims ? F.plusTage(beginn, 3) : F.werktag(beginn, 3), endgueltig: F.werktag(stichtag, 2) }, W.STAENDE);
      },
      merkmale: function (l) {
        var a = l.anlass, ims = l.technik === "ims";
        return { getrennt: !!l.getrennt, standZwei: a !== "tag" && !!l.getrennt, gangEins: a === "tag" && !!l.getrennt, gangZwei: a === "tag" && !!l.getrennt, vomLf: partner(l) && l.ablesung === "LFN", vomNb: partner(l) && l.ablesung === "NB", partner: partner(l), schonWeiter: false, stand: a !== "tag", energie: a === "turnus" || a === "ende" && !ims, leistung: a === "monat" || a === "ende" && ims, lastgang: a === "tag", fuerNb: true, fuerLf: true, fuerUenb: a === "tag" && !!l.uenb }; },
      // P = Zählerstand des LF oder NB, S = Versand der Werte, K = Versand der endgültigen
      anker: function (l) { return { P: l.partnerAm, S: l.versand, K: l.endgueltig }; },
      frist: function (l, F, a) { return (a.teil === "E" && a.nr === "1" || a.teil === "A") && (a.zusatz !== ENDE || l.anlass === "tag") ? W.frist(l, F, fall(l), a.teil, a.zusatz === ENDE) : null; },
      werte: function (l, alle, F) {
        var melo = l.getrennt ? "2" : "", neu = l["zs" + melo], tag = F.datum(l.stichtag), satz = function (x) { return [{ nr: "1", obis: W.OBIS.stand, guete: "220", wert: x, zeitpunkt: tag, abgelesen: tag, tagesgenau: "102", kunde: l.ablesung === "LFN" ? "Z83" : null }]; };
        return Object.assign(W.werte(Object.assign({ lastgang: l.anlass === "tag" }, l), F, { guete: alle.guete, grund: alle.grund, korrekturgrund: alle.korrekturgrund, faktor: alle.guete === "Z18" ? 4 / 3 : 1 }), { meloPartner: l["melo" + melo], zaehlerPartner: l["zaehler" + melo], standPartner: satz(alle.dreher ? dreher(neu) : neu), standPartner2: satz(neu) }); },
      angaben: function (l) { return { rollen: ["MSBM", "NB", "LFN"].concat(l.getrennt ? ["MSB"] : [], l.anlass === "tag" && l.uenb ? ["UENB"] : []), verschieden: [["MSBM", "NB"], ["MSBM", "LFN"], ["NB", "LFN"]].concat(l.getrennt ? [["MSB", "MSBM"]] : []), bilanzkreise: [],
        termine: [["stichtag", "Stichtag"], ["von", "Beginn des Zeitraums"], ["versand", "Versand der Werte"]].concat(partner(l) ? [["partnerAm", "Zählerstand gesendet"]] : [], l.anlass === "tag" ? [["endgueltig", "Versand der endgültigen Werte"]] : []) }; },
      einwaende: function (l, feld, F) {
        feld("technik", PASST[l.anlass].indexOf(l.technik) >= 0, { turnus: "Die Turnusablesung gibt es bei kME und mME ohne Lastgang.", monat: "Monatswerte gibt es nur aus dem iMS.", tag: "Lastgänge liefern iMS und RLM." }[l.anlass] || "Bei Beginn und Ende der Zuordnung nennt die Tabelle nur iMS und Wirkarbeitsmessung.");
        feld("von", l.von < l.stichtag, "Der Zeitraum beginnt vor dem Stichtag."); feld("versand", l.versand >= l.stichtag, "Werte gibt es frühestens am Stichtag um 0 Uhr.");
        if (l.anlass === "tag") { feld("stichtag", l.stichtag === F.plusTage(l.von, 1), "Der Lastgang umfasst einen Tag: Das Ende ist der Tag nach dem Beginn."); feld("endgueltig", l.endgueltig > l.versand, "Die endgültigen Werte folgen nach den vorläufigen."); }
        if (l.anlass === "monat") feld("stichtag", l.von.slice(8) === "01" && l.stichtag === F.plusTage(l.von.slice(0, 8) + "28", 4).slice(0, 8) + "01", "Monatswerte umfassen einen Kalendermonat, vom Ersten bis zum nächsten Ersten.");
        if (partner(l)) { feld("partnerAm", l.partnerAm >= l.stichtag, "Der Zählerstand gilt am Stichtag und wird danach gesendet."); feld("versand", l.versand > l.partnerAm, "Der MSB sendet die Werte nach dem Zählerstand des " + (l.ablesung === "LFN" ? "LF" : "NB") + "."); var z = "zs" + (l.getrennt ? "2" : ""); feld(z, dreher(l[z]) !== l[z], "Für den Zahlendreher der Kette müssen sich die letzten beiden Ziffern unterscheiden."); }
        W.einwaende(Object.assign({ lastgang: l.anlass === "tag" }, l), feld);
      },
      kurz: function (l, F) { return { turnus: "Turnusablesung zum ", monat: "Monatswerte bis ", tag: "Lastgang bis ", beginn: "Lieferbeginn ", ende: "Lieferende " }[l.anlass] + F.datumMitTag(l.stichtag); },
      felder: [["Vorgang"], ["stand", "Formatstand"], ["anlass", "Auslöser", "breit"], ["technik", "Messtechnik der Marktlokation", "breit"], ["von", "Letzte Ablesung oder Beginn (0 Uhr)"], ["stichtag", "Stichtag oder Ende (0 Uhr)"], ["versand", "Versand der Werte am"], ["endgueltig", "Endgültige Werte am"],
        ["ablesung", "Wer liest ab?", "breit"], ["partnerAm", "Zählerstand gesendet am"], ["getrennt", "Eine zweite Messlokation betreibt ein anderer MSB"], ["uenb", "Der ÜNB ist für die Datenaggregation verantwortlich"]].concat(W.FELDER, [["Marktpartner (MP-ID)"], ["MSBM", "MSB der Marktlokation"], ["MSB", "MSB der Messlokation 2"], ["NB", "NB"], ["LFN", "LF"], ["UENB", "ÜNB"]]),
      schalter: { getrennt: ["MSB", "melo2", "zaehler2", "zsDavor2", "zs2"], uenb: ["UENB"] },
      auswahl: { anlass: [["turnus", "Turnusablesung", ["ablesung", "zsDavor", "zs"]], ["tag", "Lastgang des Vortags", ["uenb", "endgueltig"]], ["monat", "Monatswerte zum Monatswechsel", ["zsDavor", "zs"]], ["beginn", "Beginn der Zuordnung eines LF", ["zsDavor", "zs"]], ["ende", "Ende der Zuordnung eines LF", ["zsDavor", "zs"]]],
        technik: [["slp", "kME ohne RLM oder mME", []], ["ims", "iMS", []], ["rlm", "kME mit RLM", []]], ablesung: [["msb", "Der MSB", []], ["LFN", "Der LF oder sein Kunde", ["partnerAm"]], ["NB", "Der NB", ["partnerAm"]]] }
    },
    start: {}, abgeleitet: {}, tatsachen: {}, weichen: { malo: [["vorlaeufig", "Lastgang mit vorläufigen Werten", "endgültige Werte"]] },
    reihenfolge: [["vomLf", ["ZL", "XL", "E", "A"]], ["vomNb", ["ZN", "XN", "E", "A"]], [[], ["E", "A"]]],
    schluss: [
      { wenn: "vorlaeufig", gut: true, titel: "Die endgültigen Werte liegen vor", text: "Sie überschreiben die vorläufigen und fließen in Bilanzkreis- und Netznutzungsabrechnung ein." },
      { wenn: "lastgang", gut: true, titel: "Der Lastgang liegt vor", text: "Die Berechtigten verwenden ihn für die Abrechnung und die Bilanzierung." },
      { gut: true, titel: "Die Werte liegen vor", text: "Für die Abrechnung zählen die Werte der Marktlokation. Die Zählerstände der Messlokationen dienen der Plausibilisierung." }],
    teile: [].concat.apply([], PARTNER.map(sdPartner)).concat(W.TEILE), aktionen: aktionen, ebd: {},
    wege: [{ id: "ueblich", text: "Wahre Werte", wahl: {} }, { id: "dreher", text: "Zahlendreher, Storno", wenn: "partner", wahl: { ablesenL: { option: "dreher" }, ablesenN: { option: "dreher" } } }]
      .concat([["", "malo", "!getrennt"], ["Zwei", "melo", "getrennt"]].reduce(function (l, x) { return l.concat({ id: "ersatz" + x[0], text: "Ersatzwerte", wenn: ["!lastgang", x[2]], wahl: { [x[1]]: { option: "ersatz" } } }, { id: "vorlaeufig" + x[0], text: "Vorläufige, dann wahre Werte", wenn: ["lastgang", x[2]], wahl: { [x[1]]: { option: "vorlaeufig" } } }); }, [])),
    aufgaben: aufgaben, nachrichten: nachrichten, namen: Object.assign({}, L.namen, W.NAMEN)
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMesswerte === "undefined" ? require("./ablauf-messwerte.js") : ablaufMesswerte);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufWerte);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufWerte;
