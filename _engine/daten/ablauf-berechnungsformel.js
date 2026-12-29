// ablauf-berechnungsformel.js - Ablauf „Berechnungsformel Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau und
// Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: WiM Strom Teil 2 (BK6-24-174), Kap. 2.3 Übermittlung der Berechnungsformel.
//
// Der NB sagt MSB und LF, wie sich die Energiemenge der Marktlokation aus den Messlokationen ergibt (25001). Der MSB prüft das und
// antwortet (25010), sonst gilt die Formel nach fünf Werktagen als angenommen. `anlass` der Ausgangslage:
//   aenderung  neue Formel, an MSB und LF    msb  ein MSB ist neu zugeordnet, nur an ihn    lf  ein LF ist neu zugeordnet, nur an ihn
// `formel` ist der Status der Berechnungsformel (STS+Z23):
//   Z33  Formel angefügt: Messlokation 1 abzüglich der Messlokation 2 dahinter, auf Wunsch mit Verlustfaktor des Trafos
//   Z40  keine Rechenoperation, eine Messlokation misst die ganze Menge      Z34  bilateral beim NB anfragen
//   Z41  nicht erforderlich, die Marktlokation hat keine Messlokation
// Lehnt der MSB ab, berichtigt der NB seine Stammdaten und schickt die Formel neu („25001_2“, „25001_L2“).
var ablaufBerechnungsformel = (function (L, M) {
  "use strict";
  var KEIN_MSB = ["!anMsb", "Ein neuer LF ändert nichts für den MSB."], KEIN_LF = ["!anLf", "Ein neuer MSB ändert nichts für den LF."], GUT = "Der MSB hat die Formel nicht abgelehnt.";
  var aktion = function (nr, titel, von, an, pids, wenn, ohne, mehr) { return Object.assign({ teil: "F", nr: nr, titel: titel, von: von, an: an, pids: pids, wenn: wenn, ohne: ohne }, mehr); };
  var FF = "Berechnungsformel", NEU = { zusatz: "neu", fristText: "unverzüglich nach der Berichtigung" };
  var aktionen = [
    aktion("1", FF, "NB", "MSB", ["25001"], "anMsb", KEIN_MSB[1], { hinweis: "Bei einer Änderung an alle MSB im Lokationsbündel, für jede Marktlokation eine Formel. Gezeigt sind eine Marktlokation und ein MSB." }),
    aktion("2", "Antwort auf Berechnungsformel", "MSB", "NB", ["25010"], ["anMsb", "antwortet"], [KEIN_MSB, "Der MSB antwortet nicht. Mit Ablauf der Frist gilt die Formel als angenommen."], { frist: { art: "ÜT", nach: "25001", wt: 5 } }),
    aktion("3", "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", "NB", undefined, [], ["anMsb", "berichtigt"], [KEIN_MSB, ["~abgelehnt", GUT], "Die Stammdaten des NB sind richtig."], { anText: "alle Berechtigten", ref: true, hinweis: "Steht in der Kette „Stammdatenänderung Strom“." }),
    aktion("1", FF, "NB", "MSB", ["25001_2"], ["anMsb", "berichtigt"], [KEIN_MSB, ["~abgelehnt", GUT], "Der NB klärt den Fall mit dem MSB."], NEU),
    aktion("2", "Antwort auf die neue Berechnungsformel", "MSB", "NB", ["25010_2"], ["anMsb", "berichtigt"], [KEIN_MSB, ["~abgelehnt", GUT], "Der NB klärt den Fall mit dem MSB."], { zusatz: "neu", frist: { art: "ÜT", nach: "25001_2", wt: 5 } }),
    aktion("4", FF, "NB", "LFN", ["25001_L"], "anLf", KEIN_LF[1], { frist: { art: "ÜZ", vor: "beginn", wt: 1, um: "17:00", fruehestensWt: 13 }, hinweis: "Bei einer Änderung auch an alle schon bekannten künftigen LF." }),
    aktion("4", FF, "NB", "LFN", ["25001_L2"], ["anLf", "berichtigt"], [KEIN_LF, ["!anMsb", "Bei einem neuen LF prüft der MSB die Formel nicht."], ["~abgelehnt", GUT], "Der NB klärt den Fall mit dem MSB."], NEU)];

  // ---- Aufgaben ----
  var ANGENOMMEN = { abgelehnt: false, berichtigt: false };
  var aufgaben = [
    { id: "senden", rolle: "NB", titel: "Berechnungsformel übermitteln", optionen: [{ id: "beide", text: "Formel an MSB und LF senden", wenn: ["anMsb", "anLf"], nachrichten: ["25001", "25001_L"] }, { id: "msb", text: "Formel an den neuen MSB senden", wenn: "!anLf", nachrichten: ["25001"] }, { id: "lf", text: "Formel an den neuen LF senden", wenn: "!anMsb", nachrichten: ["25001_L"], setzt: ANGENOMMEN }] },
    { id: "pruefen", rolle: "MSB", wenn: "anMsb", titel: "Berechnungsformel prüfen", auf: "25001", baeume: [{ ebd: "E_0218" }], hinweis: "Verglichen wird mit den Stammdaten, die der NB vorher übermittelt hat.", optionen: [
      { id: "ja", text: "Formel annehmen", codes: ["A09", "A11", "A12"], nachrichten: ["25010"], setzt: Object.assign({ antwortet: true }, ANGENOMMEN) },
      { id: "nein", text: "Formel ablehnen", codes: ["A02", "A04", "A05", "A06", "A07", "A10", "A99"], nachrichten: ["25010"], bemerkung: { A99: "Die Formel führt eine Messlokation doppelt." }, setzt: { antwortet: true, abgelehnt: true } },
      { id: "schweigt", text: "Nicht antworten", nachrichten: [], setzt: Object.assign({ antwortet: false }, ANGENOMMEN) }] },
    { id: "klaeren", rolle: "NB", wenn: ["anMsb", "abgelehnt"], titel: "Ablehnung prüfen", auf: "25010", optionen: [
      { id: "beide", text: "Stammdaten berichtigen, Formel neu an MSB und LF senden", wenn: "anLf", nachrichten: ["25001_2", "25001_L2"], setzt: { berichtigt: true } }, { id: "msb", text: "Stammdaten berichtigen, Formel neu an den MSB senden", wenn: "!anLf", nachrichten: ["25001_2"], setzt: { berichtigt: true } },
      { id: "richtig", text: "Formel ist richtig, mit dem MSB klären", nachrichten: [], setzt: { berichtigt: false } }] },
    { id: "erneutPruefen", rolle: "MSB", wenn: ["anMsb", "berichtigt"], titel: "Neue Berechnungsformel prüfen", auf: "25001_2", optionen: [["A12", "formel"], ["A11", "eine"], ["A09", "bilateral"], ["A12", "keine"]].map(function (x) { return { id: "ja" + x[1], text: "Formel annehmen", wenn: x[1], code: x[0], ebd: "E_0218", nachrichten: ["25010_2"] }; }) }];

  // ---- Nachrichten ----
  var Z36 = "SEQ+Z36", Z37 = "SEQ+Z37", OP = "Operator / Operation";
  var bestandteil = function (melo, operator) { return [[Z37, "1229", "=Z37"], [Z37, "1050", "=1"], ["RFF+Z46", "1154", "=1", Z37], ["RFF+Z19", "1154", melo, Z37], ["CCI+Z86", "7037", "=Z86", Z37], ["CAV", "7111", "=" + operator, "CCI+Z86", OP], ["CCI+Z87", "7037", "=Z87", Z37], ["CAV+Z71", "7111", "=Z71", "CCI+Z87"]]; };
  var formel = function (an, zeit) { return { format: "UTILTS", von: "NB", an: an, zeit: zeit, felder: [["LOC+172", "3225", "malo"], ["STS+Z23", "4405", "status"], ["STS+Z23", "9013", "=1"], ["RFF+Z49", "1153", "=Z49"], ["RFF+Z49", "1156", "=1"], ["DTM+Z25", "2380", "ab"]],
    felderBei: [{ wenn: "formel", felder: [[Z36, "1229", "=Z36"], ["RFF+Z46", "1154", "=1", Z36], ["RFF+Z23", "1154", "=1", Z36]].concat(bestandteil("melo", "Z69")) }, { wenn: ["formel", "verlust"], felder: [["CCI+Z16", "7037", "=Z16", Z37], ["CAV+Z28", "7110", "faktor", "CCI+Z16"]] }],
    exemplare: [{ gruppe: Z37, saetze: [{ wenn: "formel", felder: bestandteil("melo2", "Z70").concat([["CCI+Z16", "7037", "nichts", Z37], ["CAV+Z28", "7110", "nichts", "CCI+Z16"]]) }] }] }; };
  var antwort = function (zeit, bezug) { return { format: "UTILTS", von: "MSB", an: "NB", zeit: zeit, bezug: bezug, felder: [["STS+E01", "9013", "antwortcode"], ["STS+E01", "1131", "=E_0218"], ["STS+E01", "9012", "=1"]], felderBei: [{ codes: ["A99"], felder: [["FTX+ACB", "4441", "=1"], ["FTX+ACB", "4440", "bemerkung"]] }] }; };
  var nachrichten = { "25001": formel("MSB", ["S", 0, "10:00"]), "25001_L": formel("LFN", ["S", 0, "10:05"]), "25010": antwort(["S", 3, "10:00"], "25001"), "25001_2": formel("MSB", ["S", 5, "10:00"]), "25001_L2": formel("LFN", ["S", 5, "10:05"]), "25010_2": antwort(["S", 8, "10:00"], "25001_2") };

  return {
    id: "berechnungsformel", titel: "Berechnungsformel Strom", gruppe: "WiM Strom", umfang: "der NB teilt MSB und LF mit, wie die Werte einer Marktlokation aus den Messlokationen entstehen", seite: L.seite, hauptteil: "F",
    rollen: { NB: "Netzbetreiber", MSB: "MSB einer Messlokation", LFN: "Lieferant" }, kurz: { LFN: "LF" },
    ohneRolle: { MSB: { wenn: "!anMsb", text: KEIN_MSB[1] }, LFN: { wenn: "!anLf", text: KEIN_LF[1] } },
    faelle: [{ id: "aenderung", text: "Neue Formel, zwei Messlokationen" }, { id: "eine", text: "Eine Messlokation, keine Rechnung" }, { id: "msb", text: "MSB neu zugeordnet" }, { id: "lf", text: "LF neu zugeordnet" }, { id: "bilateral", text: "Formel bilateral anfragen" }],
    lage: {
      vergangen: ["ab"],
      termine: function (beginn, F, fall) {
        var lf = fall === "lf";
        return { anlass: lf ? "lf" : fall === "msb" ? "msb" : "aenderung", formel: { eine: "Z40", bilateral: "Z34" }[fall] || "Z33", verlust: fall === "lf" || fall === "msb", faktor: "1.02", ereignis: F.werktag(beginn, lf ? -9 : 1), versand: F.werktag(beginn, lf ? -8 : 2), ab: fall === "msb" || lf ? M.monate(F, beginn, -12) : beginn, melo2: "DE0001454576800000000000000003055" };
      },
      merkmale: function (l) { return { anMsb: l.anlass !== "lf", anLf: l.anlass !== "msb", formel: l.formel === "Z33", eine: l.formel === "Z40", bilateral: l.formel === "Z34", keine: l.formel === "Z41", verlust: !!l.verlust }; },
      anker: function (l) { return { S: l.versand }; },
      frist: function (l, F, a) { return (a.nr === "1" || a.nr === "4" && l.anlass !== "lf") && !a.zusatz ? { art: "ÜT", bis: F.werktag(l.ereignis, 3) } : null; },
      werte: function (l, alle, F) { return { status: l.formel, ab: F.datum(l.ab), melo2: l.melo2, faktor: l.faktor, nichts: null }; },
      angaben: function (l) { return { rollen: ["NB"].concat(l.anlass !== "lf" ? ["MSB"] : [], l.anlass !== "msb" ? ["LFN"] : []), verschieden: [["NB", "LFN"], ["NB", "MSB"]], bilanzkreise: [], termine: [["versand", "Versand der Formel"], ["ab", "Gültig ab"]].concat(l.anlass === "lf" ? [["beginn", "Zuordnungsbeginn des LF"]] : [["ereignis", "Anlass"]]) }; },
      einwaende: function (l, feld, F) {
        if (l.anlass === "lf") feld("versand", l.versand < l.beginn, "Die Kette zeigt den Versand vor dem Zuordnungsbeginn. Danach gilt „unverzüglich“."); else feld("versand", l.versand >= l.ereignis, "Der NB schickt die Formel nach dem Anlass.");
        feld("ab", l.ab <= F.plusTage(l.versand, 1), "Der erste Zeitraum der Formel beginnt spätestens am Tag nach dem Versand.");
        if (l.formel === "Z33") feld("melo2", /^DE[0-9A-Z]{31}$/.test(l.melo2) && l.melo2 !== l.melo, "Die zweite Messlokation braucht eine eigene ID mit 33 Zeichen, die mit DE beginnt.");
        if (l.formel === "Z33" && l.verlust) feld("faktor", /^\d{1,2}(\.\d{1,5})?$/.test(l.faktor) && Number(l.faktor) > 0, "Der Verlustfaktor ist eine Zahl mit höchstens fünf Nachkommastellen und Punkt, etwa 1.02.");
      },
      kurz: function (l, F) { return { aenderung: "Neue Formel", msb: "Neuer MSB, Formel", lf: "Neuer LF, Formel" }[l.anlass] + " gültig ab " + F.datumMitTag(l.ab); },
      felder: [["Vorgang"], ["stand", "Formatstand"], ["anlass", "Anlass", "breit"], ["ereignis", "Änderung oder Zuordnung bekannt am"], ["beginn", "Zuordnungsbeginn des LF"], ["versand", "Versand der Formel am"], ["ab", "Formel gültig ab"],
        ["Formel"], ["formel", "Status der Formel", "breit"], ["malo", "Marktlokation"], ["melo", "Messlokation 1", "breit"], ["melo2", "Messlokation 2, wird abgezogen", "breit"], ["verlust", "Verlustfaktor des Trafos an Messlokation 1"], ["faktor", "Verlustfaktor"], ["Marktpartner (MP-ID)"], ["NB", "NB"], ["MSB", "MSB"], ["LFN", "LF"]],
      schalter: { verlust: ["faktor"] },
      auswahl: { anlass: [["aenderung", "Die Formel ist neu oder ändert sich, an MSB und LF", ["ereignis", "MSB", "LFN"]], ["msb", "Ein MSB ist einer Messlokation neu zugeordnet", ["ereignis", "MSB"]], ["lf", "Ein LF wird der Marktlokation neu zugeordnet", ["beginn", "LFN"]]],
        formel: [["Z33", "Formel angefügt: Messlokation 1 minus Messlokation 2", ["melo2", "melo", "verlust"]], ["Z40", "Keine Rechenoperation: Eine Messlokation misst die ganze Menge", []], ["Z34", "Die Formel muss beim NB angefragt werden", []], ["Z41", "Nicht erforderlich: Die Marktlokation hat keine Messlokation", []]] }
    },
    start: {}, abgeleitet: {}, reihenfolge: [[[], ["F"]]], tatsachen: {},
    schluss: [
      { wenn: "!anMsb", gut: true, titel: "Der LF kennt die Berechnungsformel", text: "Damit kann er die Werte der Marktlokation prüfen." },
      { wenn: "berichtigt", gut: true, titel: "Die neue Formel ist angenommen", text: "Stammdaten und Berechnungsformel passen wieder zusammen." },
      { wenn: "abgelehnt", titel: "MSB und NB klären die Formel", text: "Bis dahin kann der MSB der Marktlokation ihre Werte nicht sicher bilden." },
      { wenn: "bilateral", gut: true, titel: "Die Formel wird bilateral ausgetauscht", text: "Die 25001 nennt dafür den Ansprechpartner beim NB." },
      { gut: true, titel: "Die Berechnungsformel gilt", text: "Der MSB der Marktlokation bildet damit aus den Werten der Messlokationen die Werte der Marktlokation." }],
    teile: [{ id: "F", titel: "Übermittlung der Berechnungsformel", quelle: "WiM Strom Teil 2, Kap. 2.3", diagramm: { rollen: ["NB", "MSB", "LFN"], start: [], antwort: [], inhalt: [
      { art: "par", zweige: [{ wenn: "wenn für MSB relevant", inhalt: ["1", "2", { art: "opt", zweige: [{ wenn: "bei Ablehnung aufgrund asynchroner Stammdaten mit NB-Verantwortung", inhalt: ["3"] }] }] }, { wenn: "wenn für LF relevant", inhalt: ["4"] }] }] } }],
    aktionen: aktionen, weichen: {},
    ebd: { E_0218: { fest: { "5": [true, "Steht in der Formel."], "15": [false, "Der Zeitraum hat den Status „gültige Daten“."], "20": ["bilateral", "Steht in der Formel."], "30": ["eine", "Steht in der Formel."], "120": [false, "Die Formel hat nur einen Zeitraum."] },
      normal: { "40": true, "50": false, "60": true, "70": false, "80": false, "90": true, "100": true, "110": false } } },
    wege: [
      { id: "ueblich", text: "Formel wird angenommen", wahl: {} }, { id: "schweigt", text: "MSB antwortet nicht", wenn: "anMsb", wahl: { pruefen: { option: "schweigt" } } },
      { id: "falsch", text: "Messlokationen passen nicht, neue Formel", wenn: ["anMsb", "formel"], wahl: { pruefen: { option: "nein", antworten: { E_0218: { "90": false } } } } }, { id: "falschEine", text: "Es sind zwei Messlokationen, neue Formel", wenn: ["anMsb", "eine"], wahl: { pruefen: { option: "nein", antworten: { E_0218: { "40": false } } } } }],
    aufgaben: aufgaben, nachrichten: nachrichten, namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMessstelle === "undefined" ? require("./ablauf-messstelle.js") : ablaufMessstelle);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufBerechnungsformel);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufBerechnungsformel;
