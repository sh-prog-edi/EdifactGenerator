// ablauf-werte-anforderung.js - Ablauf „Werte anfordern Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau und Schreibweise
// wie in ablauf-lieferbeginn.js, Werte und Nachrichten aus ablauf-messwerte.js. Grundlage: WiM Strom Teil 2 (BK6-24-174), Kap. 2.6
// Anforderung und Übermittlung von Zwischenablesungswerten, dazu Kap. 2.2.2 zur Abgrenzung und MSCONS AHB, Kap. 13.
//
// `anlass` der Ausgangslage ist, wer Werte braucht: NB, LFN oder MSBM (der MSB der Marktlokation selbst). `grund`:
//   zwischen    Zwischenablesung: Zählerstand und Menge zum Termin (17004 mit Z49, Messlokation)
//   abgrenzung  Aufteilung der Menge zum Termin, geliefert zur nächsten regulären Ablesung (NB: Z46, Marktlokation; MSBM: Z47, Messlokation)
// Mit `getrennt` fehlt dem MSB der Marktlokation ein Wert der Messlokation 2, er fordert ihn beim dortigen MSB an. Nachrichten an ihn heißen
// nach dem Auslöser: „17004_MN“, „17004_ML“ und „17004_MM“; „19007_N2“ reicht dessen Ablehnung weiter.
var ablaufWerteAnforderung = (function (L, W) {
  "use strict";
  var PARTNER = [["N", "NB", "NB", "vomNb"], ["L", "LFN", "LF", "vomLf"]], STAND = "Bearbeitungsstand bei Beendigung des Prozesses", LISTE = { NB: "S_0073", LFN: "S_0075", MSBM: "S_0074" };
  var ABGELEHNT = ["abgelehnt", "Der MSB der Marktlokation hat abgelehnt."], ABGELEHNT_MELO = ["abgelehntMelo", "Der MSB der Messlokation hat abgelehnt."], ANGENOMMEN = "Der MSB hat nicht abgelehnt.", EINER = ["!getrennt", "Der MSB der Marktlokation betreibt alle Messlokationen und hat die Werte."], ZWEI = "Es fehlen Werte des anderen MSB.";
  var REF_A = "ref Aufbereitung und Übermittlung von Werten vom MSB der Marktlokation", REF_E = "ref Aufbereitung und Übermittlung von Werten vom MSB der Messlokation", BILATERAL = "Je nach Grund klären beide den Fall bilateral.";
  var teilAktionen = function (x) {
    var t = "R" + x[0], w = function (f, ohne) { return { wenn: [x[3]].concat(f), ohne: [["!" + x[3], "Der " + x[2] + " fordert hier nichts an."]].concat(ohne) }; };
    return [
      Object.assign({ teil: t, nr: "1", titel: "Anforderung Wert", von: x[1], an: "MSBM", pids: ["17004_" + x[0]], fristText: "keine" }, w([], [])),
      Object.assign({ teil: t, nr: "2", titel: STAND, von: "MSBM", an: x[1], pids: ["19007_" + x[0]], frist: { art: "ÜT", nach: "17004_" + x[0], wt: 2 }, hinweis: BILATERAL }, w("abgelehnt", [ANGENOMMEN])),
      Object.assign({ teil: t, nr: "3", titel: REF_A, von: "MSBM", pids: [], ref: true, anText: "NB und LF" }, w(["!abgelehnt", "!getrennt"], [ABGELEHNT, ZWEI])),
      Object.assign({ teil: t, nr: "4", titel: "Anforderung Wert einer Messlokation", von: "MSBM", an: "MSB", pids: ["17004_M" + x[0]], frist: { art: "ÜT", nach: "17004_" + x[0], wt: 2 } }, w(["getrennt", "!abgelehnt"], [EINER, ABGELEHNT[1]])),
      Object.assign({ teil: t, nr: "5", titel: STAND, von: "MSB", an: "MSBM", pids: ["19007_M" + x[0]], frist: { art: "ÜT", nach: "17004_M" + x[0], wt: 2 }, hinweis: BILATERAL }, w(["getrennt", "!abgelehnt", "abgelehntMelo"], [EINER, ABGELEHNT, ANGENOMMEN])),
      Object.assign({ teil: t, nr: "6", titel: STAND, von: "MSBM", an: x[1], pids: ["19007_" + x[0] + "2"], frist: { art: "ÜT", nach: "19007_M" + x[0], wt: 1 }, hinweis: "Der MSB der Marktlokation reicht den Grund weiter." }, w(["getrennt", "!abgelehnt", "abgelehntMelo"], [EINER, ABGELEHNT, ANGENOMMEN])),
      Object.assign({ teil: t, nr: "7", titel: REF_E, von: "MSB", pids: [], ref: true, anText: "MSB MaLo" }, w(["getrennt", "!abgelehnt", "!abgelehntMelo"], [EINER, ABGELEHNT, ABGELEHNT_MELO[1]]))]; };
  var SELBST = ["!vonMsbm", "Hier fordert der NB oder der LF an."];
  var aktionen = [].concat.apply([], PARTNER.map(teilAktionen)).concat([
    { teil: "RM", nr: "1", titel: "Anforderung Wert einer Messlokation", von: "MSBM", an: "MSB", pids: ["17004_MM"], fristText: "keine", wenn: "vonMsbm", ohne: SELBST[1] },
    { teil: "RM", nr: "2", titel: STAND, von: "MSB", an: "MSBM", pids: ["19007_MM"], frist: { art: "ÜT", nach: "17004_MM", wt: 2 }, wenn: ["vonMsbm", "abgelehntMelo"], ohne: [SELBST, ANGENOMMEN], hinweis: BILATERAL },
    { teil: "RM", nr: "3", titel: REF_E, von: "MSB", pids: [], ref: true, anText: "MSB MaLo", wenn: ["vonMsbm", "!abgelehntMelo"], ohne: [SELBST, ABGELEHNT_MELO[1]] }],
    W.aktionen("", { melo: ["!abgelehnt", "!abgelehntMelo"], malo: ["!abgelehnt", "!abgelehntMelo"], ohne: [ABGELEHNT, ABGELEHNT_MELO] }));

  // ---- Aufgaben ----
  var WAHR = { guete: "220" }, ersatz = function (o) { return Object.assign({ id: "ersatz", text: "Kein Zugang zum Zähler, Ersatzwert senden", angaben: { guete: "67", grund: "Z74" } }, o); };
  var FUER = { "17004_MN": "vomNb", "17004_ML": "vomLf", "17004_MM": "vonMsbm" }, FUER_NEIN = { "19007_MN": "vomNb", "19007_ML": "vomLf", "19007_MM": "vonMsbm" };
  // Ablehnung an den NB oder den LF, je mit seiner Codeliste
  var absage = function (zusatz, text, setzt) { return PARTNER.map(function (x) { return { id: "nein" + x[0], text: text, wenn: x[3], nachrichten: ["19007_" + x[0] + zusatz], code: "Z19", ebd: LISTE[x[1]], setzt: setzt }; }); };
  var aufgaben = PARTNER.map(function (x) { return { id: "anfordern" + x[0], rolle: x[1], wenn: x[3], titel: "Wert beim MSB der Marktlokation anfordern", optionen: [{ id: "senden", text: "Anforderung senden", nachrichten: ["17004_" + x[0]] }] }; }).concat([
    { id: "pruefen", rolle: "MSBM", wenn: "partner", titel: "Anforderung prüfen", auf: ["17004_N", "17004_L"], optionen: [
      { id: "annehmen", text: "Annehmen, die Werte liegen vor oder folgen", wenn: "!getrennt", nachrichten: [], setzt: { abgelehnt: false, abgelehntMelo: false } },
      { id: "weiter", text: "Wert der Messlokation 2 beim dortigen MSB anfordern", wenn: "getrennt", nachrichten: ["17004_MN", "17004_ML"], nurWenn: FUER, setzt: { abgelehnt: false } }].concat(absage("", "Ablehnen, Ablesezeitpunkt unzulässig", { abgelehnt: true, abgelehntMelo: false })) },
    { id: "anfordernM", rolle: "MSBM", wenn: "vonMsbm", titel: "Wert der Messlokation 2 anfordern", optionen: [{ id: "senden", text: "Anforderung senden", nachrichten: ["17004_MM"], setzt: { abgelehnt: false } }] },
    { id: "liefern", rolle: "MSB", wenn: ["getrennt", "!abgelehnt"], titel: "Anforderung prüfen", auf: ["17004_MN", "17004_ML", "17004_MM"], optionen: [
      W.sende("MSB", "", { id: "wahr", text: "Zählerstand senden", angaben: WAHR, setzt: { abgelehntMelo: false } }), W.sende("MSB", "", ersatz({ setzt: { abgelehntMelo: false } })),
      { id: "nein", text: "Ablehnen, Ablesezeitpunkt unzulässig", nachrichten: ["19007_MN", "19007_ML", "19007_MM"], nurWenn: FUER_NEIN, code: "Z19", ebd: "S_0074", setzt: { abgelehntMelo: true } }] },
    { id: "weitergeben", rolle: "MSBM", wenn: ["partner", "getrennt", "abgelehntMelo"], titel: "Ablehnung weitergeben", auf: ["19007_MN", "19007_ML"], optionen: absage("2", "Ablehnung mit demselben Grund senden") },
    { id: "malo", rolle: "MSBM", wenn: ["!abgelehnt", "!abgelehntMelo"], titel: "Werte aufbereiten und übermitteln", hinweis: "Alle Berechtigten erhalten die Werte. Nur wer sie angefordert hat, findet darin die Nummer seiner Anforderung.", optionen: [
      W.sende("MSBM", "", { id: "wahr", text: "Werte senden", wenn: ["!getrennt", "zwischen"], angaben: WAHR }), W.sende("MSBM", "", ersatz({ wenn: ["!getrennt", "zwischen"] })), W.sende("MSBM", "", { id: "abgrenzen", text: "Menge am Termin aufteilen und senden", wenn: "abgrenzung" }),
      W.sende("MSBM", "", { id: "weiter", text: "Marktlokation berechnen und Werte senden", wenn: ["getrennt", "zwischen"] })] }]);

  // ---- Nachrichten ----
  var BGM = ["BGM", "1001", "=7", "", "Beginn der Nachricht"], IMD = "Grund der Anforderung", AJT = "Einzelheiten zu einer Anpassung/Änderung";
  var orders = function (von, an, zeit, code, ort) { return { format: "ORDERS", von: von, an: an, zeit: zeit, felder: [BGM, ["LOC+172", "3225", ort], ["LIN", "1082", "=1", "", "Positionsdaten"], ["IMD", "7081", code, "", IMD], ["DTM+7", "2380", "termin"]] }; };
  var ordrsp = function (von, an, zeit, bezug) { return { format: "ORDRSP", von: von, an: an, zeit: zeit, bezug: bezug, bezugFeld: "RFF+ON", felder: [BGM, ["AJT", "4465", "antwortcode", "", AJT], ["AJT", "1082", "=" + LISTE[an], "", AJT]] }; };
  var nachrichten = W.nachrichten("", { MSB: ["V", 0, "10:00"], MSBM: ["V", 0, "15:00"] });
  PARTNER.forEach(function (x) {
    nachrichten["17004_" + x[0]] = orders(x[1], "MSBM", ["A", 0, "10:00"], "grundPartner", "ortPartner"); nachrichten["17004_M" + x[0]] = orders("MSBM", "MSB", ["A", 1, "10:00"], "grundMsb", "melo2");
    nachrichten["19007_" + x[0]] = ordrsp("MSBM", x[1], ["A", 1, "10:00"], "17004_" + x[0]); nachrichten["19007_M" + x[0]] = ordrsp("MSB", "MSBM", ["A", 2, "10:00"], "17004_M" + x[0]); nachrichten["19007_" + x[0] + "2"] = ordrsp("MSBM", x[1], ["A", 3, "10:00"], "17004_" + x[0]);
  });
  nachrichten["17004_MM"] = orders("MSBM", "MSB", ["A", 0, "10:00"], "grundMsb", "melo2"); nachrichten["19007_MM"] = ordrsp("MSB", "MSBM", ["A", 1, "10:00"], "17004_MM");
  var sd = function (x) { return { id: "R" + x[0], titel: "Anforderung Wert vom " + x[2], quelle: "WiM Strom Teil 2, Kap. 2.6." + (x[0] === "N" ? "3" : "4"), diagramm: { rollen: [x[1], "MSBM", "MSB"], start: ["1"], antwort: [], inhalt: ["1", { art: "alt", zweige: [
    { wenn: "Ablehnung des Auftrages", inhalt: ["2"] }, { wenn: "MSB der Marktlokation kann den Wert eigenständig beschaffen", inhalt: ["3"] }, { wenn: "Werte auf der Messlokation werden benötigt", inhalt: ["4", { art: "alt", zweige: [{ wenn: "Auftrag wird abgelehnt", inhalt: ["5", "6"] }, { wenn: "else", inhalt: ["7"] }] }] }] }] } }; };
  var spaeter = function (a, b) { return a > b ? a : b; }, getrennt = function (l) { return l.anlass === "MSBM" || !!l.getrennt; };

  return {
    id: "werteAnforderung", titel: "Werte anfordern Strom", gruppe: "WiM Strom", umfang: "Zwischenablesung oder Abgrenzung beim MSB anfordern und die Werte erhalten", seite: L.seite, hauptteil: "A",
    rollen: { NB: W.ROLLEN.NB, LFN: W.ROLLEN.LFN, MSBM: W.ROLLEN.MSBM, MSB: W.ROLLEN.MSB }, kurz: W.KURZ, ohneRolle: { MSB: { wenn: "!getrennt", text: EINER[1] } },
    faelle: [{ id: "nb", text: "NB, Abgrenzung" }, { id: "nbZwei", text: "NB, Abgrenzung, zwei MSB" }, { id: "lf", text: "LF, Zwischenablesung" }, { id: "lfZwei", text: "LF, Zwischenablesung, zwei MSB" }, { id: "msbm", text: "MSB der Marktlokation" }],
    lage: {
      vergangen: ["von", "termin"],
      termine: function (beginn, F, fall) {
        var nb = /^nb/.test(fall), grenze = F.plusTage(beginn, -31);
        return Object.assign({ anlass: nb || !fall ? "NB" : fall === "msbm" ? "MSBM" : "LFN", grund: nb || !fall ? "abgrenzung" : "zwischen", technik: "slp", getrennt: /Zwei$/.test(fall) || fall === "msbm", von: String(beginn.slice(0, 4) - 1) + beginn.slice(4), termin: nb || !fall ? grenze.slice(0, 8) + "01" : beginn, stichtag: beginn,
          auftrag: F.werktag(beginn, 1), versand: F.werktag(beginn, 5) }, W.STAENDE); },
      merkmale: function (l) { var g = getrennt(l), ab = l.grund === "abgrenzung", a = l.anlass; return { vomNb: a === "NB", vomLf: a === "LFN", partner: a !== "MSBM", vonMsbm: a === "MSBM", getrennt: g, abgrenzung: ab, zwischen: !ab, stand: !ab, standZwei: g, energie: true, leistung: false, lastgang: false, gangEins: false, gangZwei: false, fuerNb: true, fuerLf: true, fuerUenb: false }; },
      // A = Anforderung, V = Versand der Werte
      anker: function (l) { return { A: l.auftrag, V: l.versand }; },
      frist: function (l, F, a) { return a.teil === "E" && a.nr === "1" || a.teil === "A" ? W.frist(Object.assign({}, l, { stichtag: spaeter(l.auftrag, l.stichtag) }), F, l.technik, a.teil) : null; },
      werte: function (l, alle, F, nachrichten) {
        var nr = function (pid) { var n = nachrichten.filter(function (x) { return x.pid === pid; }).pop(); return n ? n.nummer : null; }, ab = l.grund === "abgrenzung", l2 = Object.assign({}, l, { getrennt: getrennt(l) });
        return Object.assign(W.werte(l2, F, { guete: alle.guete, grund: l.technik === "ims" ? "Z75" : alle.grund, grenze: ab ? l.termin : null }), { auftragNB: nr("17004_N"), auftragLFN: nr("17004_L"), auftragMSBM: nr("17004_MN") || nr("17004_ML") || nr("17004_MM"),
          termin: F.datum(l.termin), grundPartner: ab ? "Z46" : "Z49", grundMsb: ab ? "Z47" : "Z49", ortPartner: ab ? l.malo : l2.getrennt ? l.melo2 : l.melo }); },
      angaben: function (l) { return { rollen: ["NB", "LFN", "MSBM"].concat(getrennt(l) ? ["MSB"] : []), verschieden: [["NB", "LFN"], ["MSBM", "NB"], ["MSBM", "LFN"]].concat(getrennt(l) ? [["MSB", "MSBM"]] : []), bilanzkreise: [], termine: [["auftrag", "Anforderung"], ["termin", "Termin"], ["von", "Letzte Ablesung"], ["stichtag", "Nächste Ablesung"], ["versand", "Versand der Werte"]] }; },
      einwaende: function (l, feld, F) {
        var ab = l.grund === "abgrenzung";
        feld("grund", !ab || l.anlass !== "LFN", "Eine Abgrenzung bestellt nur der NB, der MSB der Marktlokation holt dafür Zählerstände."); feld("technik", !ab || l.technik === "slp", "Abgrenzungen gibt es nur bei kME mit Wirkarbeitsmessung und mME.");
        feld("termin", l.von < l.termin, "Der Termin liegt nach der letzten Ablesung.");
        if (ab) feld("termin", l.termin < l.stichtag, "Der Abgrenzungstermin liegt vor der nächsten regulären Ablesung."); else feld("stichtag", l.stichtag === l.termin, "Bei einer Zwischenablesung gelten die Werte zum angeforderten Termin.");
        feld("versand", l.versand >= spaeter(l.stichtag, F.werktag(l.auftrag, getrennt(l) ? 2 : 1)), "Werte gibt es nach der Ablesung und nach der Prüfung der Anforderung.");
        W.einwaende(Object.assign({}, l, { getrennt: getrennt(l), lastgang: false }), feld);
      },
      kurz: function (l, F) { return (l.grund === "abgrenzung" ? "Abgrenzung" : "Zwischenablesung") + " zum " + F.datumMitTag(l.termin); },
      felder: [["Vorgang"], ["stand", "Formatstand"], ["anlass", "Wer braucht Werte?", "breit"], ["grund", "Grund", "breit"], ["technik", "Messtechnik der Marktlokation", "breit"], ["auftrag", "Angefordert am"], ["termin", "Angeforderter Termin (0 Uhr)"], ["von", "Letzte Ablesung"], ["stichtag", "Nächste Ablesung (0 Uhr)"], ["versand", "Versand der Werte am"], ["getrennt", "Eine zweite Messlokation betreibt ein anderer MSB"]]
        .concat(W.FELDER, [["Marktpartner (MP-ID)"], ["NB", "NB"], ["LFN", "LF"], ["MSBM", "MSB der Marktlokation"], ["MSB", "MSB der Messlokation 2"]]),
      schalter: { getrennt: ["MSB", "melo2", "zaehler2", "zsDavor2", "zs2"] },
      auswahl: { anlass: [["NB", "Der NB", []], ["LFN", "Der LF", []], ["MSBM", "Der MSB der Marktlokation, für eine fremde Messlokation", []]], grund: [["abgrenzung", "Abgrenzung: Menge am Termin aufteilen", []], ["zwischen", "Zwischenablesung: Zählerstand und Menge zum Termin", []]], technik: [["slp", "kME ohne RLM oder mME", []], ["ims", "iMS", []]] }
    },
    start: {}, abgeleitet: {}, tatsachen: {}, weichen: {}, reihenfolge: [["vomNb", ["RN", "E", "A"]], ["vomLf", ["RL", "E", "A"]], [[], ["RM", "E", "A"]]],
    schluss: [
      { wenn: "abgelehnt", titel: "Der MSB hat die Anforderung abgelehnt", text: "Bei Bedarf klären beide den Termin bilateral, sonst folgt eine neue Anforderung." },
      { wenn: "abgelehntMelo", titel: "Der MSB der Messlokation hat abgelehnt", text: "Ohne seinen Wert kann der MSB der Marktlokation nicht liefern." },
      { wenn: "abgrenzung", gut: true, titel: "Die Mengen sind abgegrenzt", text: "Der NB kann beide Zeiträume mit ihrem Preis abrechnen. Die Kennzeichen Z38 und Z39 zeigen, dass die Menge der Marktlokation am Termin rechnerisch geteilt ist." },
      { gut: true, titel: "Die Zwischenablesung liegt vor", text: "NB und LF kennen Zählerstand und Menge zum Termin." }],
    teile: PARTNER.map(sd).concat({ id: "RM", titel: "Anforderung Wert vom MSB der Marktlokation", quelle: "WiM Strom Teil 2, Kap. 2.6.5", diagramm: { rollen: ["MSBM", "MSB"], start: ["1"], antwort: [], inhalt: ["1", { art: "alt", zweige: [{ wenn: "Auftrag wird abgelehnt", inhalt: ["2"] }, { wenn: "else", inhalt: ["3"] }] }] } }, W.TEILE),
    aktionen: aktionen, ebd: {},
    wege: [{ id: "ueblich", text: "Werte werden geliefert", wahl: {} }, { id: "ersatz", text: "Ersatzwert, kein Zugang", wenn: ["!getrennt", "zwischen"], wahl: { malo: { option: "ersatz" } } }, { id: "ersatzZwei", text: "Ersatzwert, kein Zugang", wenn: "getrennt", wahl: { liefern: { option: "ersatz" } } },
      { id: "abgelehntMelo", text: "MSB der Messlokation lehnt ab", wenn: "getrennt", wahl: { liefern: { option: "nein" } } }]
      .concat(PARTNER.map(function (x) { return { id: "abgelehnt" + x[0], text: "MSB der Marktlokation lehnt ab", wenn: x[3], wahl: { pruefen: { option: "nein" + x[0] } } }; })),
    aufgaben: aufgaben, nachrichten: nachrichten, namen: Object.assign({}, L.namen, W.NAMEN)
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMesswerte === "undefined" ? require("./ablauf-messwerte.js") : ablaufMesswerte);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufWerteAnforderung);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufWerteAnforderung;
