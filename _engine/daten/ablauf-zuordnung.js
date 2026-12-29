// ablauf-zuordnung.js - Ablauf „Herstellung einer 100-%-LF-Zuordnung Strom“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 2, Kap. 2.4, erzeugende Marktlokation.
//
// Der NB ordnet einer erzeugenden Marktlokation ohne (vollständige) Zuordnung einen Lieferanten zu. `fallNr` nennt das Sequenzdiagramm:
//   1  EEG oder KWKG ohne DV-Pflicht: LF des Netzbetreibers, Marktlokation oder Tranche (Restmenge)
//   2  EEG mit DV-Pflicht: LF des Netzbetreibers, immer die ganze Marktlokation
//   3  KWKG mit DV-Pflicht oder weder EEG noch KWKG: LF nach bilateraler Klärung, ganze Marktlokation
//   4  wie 3, aber tranchiert: dieses Sequenzdiagramm gilt je Tranche einmal
// Alle vier senden dieselben Prüf-IDs; „55607_2“ ist die 55607 im Fall 2, „55607_2z“ die Zuordnung ohne Antwort (Nr. 3).
// Frist I gilt, wenn der Beginn in der Zukunft liegt, sonst Frist II (`fristRueck`, `zeitRueck`).
var ablaufZuordnung = (function (L) {
  "use strict";
  var FAELLE = [
    { nr: "1", kap: "2.4.2.2", was: "Marktlokation bzw. Tranche", ebd: "E_0603", stufe: "ZW8", art: "Z33", form: "Z91", nbLf: true, text: "EEG oder KWKG ohne DV-Pflicht" },
    { nr: "2", kap: "2.4.2.3", was: "Marktlokation", ebd: "E_0604", stufe: "ZW9", art: "Z37", form: "Z91", nbLf: true, text: "EEG mit DV-Pflicht" },
    { nr: "3", kap: "2.4.2.4", was: "Marktlokation", ebd: "E_0605", stufe: "ZX0", art: "Z35", form: "Z92", text: "KWKG mit DV-Pflicht oder weder EEG noch KWKG, nicht tranchiert" },
    { nr: "4", kap: "2.4.2.5", was: "Tranche", ebd: "E_0606", stufe: "ZX1", art: "Z35", form: "Z92", text: "KWKG mit DV-Pflicht oder weder EEG noch KWKG, tranchiert" }];
  var fall = function (l) { return FAELLE[Number(l.fallNr) - 1]; }, mitTranche = function (l) { return l.fallNr === "4" || l.fallNr === "1" && !!l.restmenge; };
  var RUECK = { text: "unverzüglich, der Beginn liegt nicht in der Zukunft" };

  // ---- Zeitleiste je Fall ----
  function aktionen(f) {
    var w = "fall" + f.nr, t = "F" + f.nr, ohne = ["!" + w, "Es liegt ein anderer Fall vor."], p = function (pid) { return pid + "_" + f.nr; };
    var ref = function (nr, titel, pids, weiteres) { return Object.assign({ teil: t, nr: nr, titel: titel, von: "NB", an: "LFN", ref: true, pids: pids, wenn: [w, "zugeordnet"], ohne: [ohne, "Der LFN hat die Zuordnung abgelehnt."] }, weiteres); };
    var OHNE_LFA = [ohne, ["!lfa", "Es gibt keinen LFA, dessen Zuordnung zu einer Tranche endet."], "Der LFN hat die Zuordnung abgelehnt."];
    var liste = [
      { teil: t, nr: "1", titel: "Ankündigung der Zuordnung des LFN", von: "NB", an: "LFN", pids: [p("55607")], wenn: w, ohne: [ohne, "Es liegt ein anderer Fall vor."],
        frist: { art: "ÜZ", vor: "beginn", wt: 1, um: "13:00", fruehestensWt: 1, fruehestensUm: "00:00" }, fristRueck: RUECK },
      { teil: t, nr: "2", titel: "Antwort auf Ankündigung der Zuordnung", von: "LFN", an: "NB", pids: [p("55608"), p("55609")], wenn: [w, "~schweigt"], ohne: [ohne, "Der LFN hat nicht fristgerecht geantwortet."],
        frist: { art: "ÜZ", nach: p("55607"), tage: 0, um: "15:00" }, fristRueck: { art: "ÜZ", nach: p("55607"), wt: 1, um: "15:00" } },
      { teil: t, nr: "3", titel: "Zuordnung des LFN aufgrund fehlender Antwort", von: "NB", an: "LFN", pids: [p("55607") + "z"], wenn: [w, "schweigt"], ohne: [ohne, "Der LFN hat geantwortet."],
        frist: { art: "ÜZ", nach: p("55607"), tage: 0, um: "16:00", fruehestensUm: "15:00" }, fristRueck: { art: "ÜZ", nach: p("55607"), wt: 1, um: "16:00", fruehestensUm: "15:00" },
        hinweis: "Dieselbe Prüf-ID wie Nr. 1, mit der Kategorie Z89 „Zuordnung zur Lokation“ und Bezug auf Nr. 1." },
      ref("4", "ref Übermittlung der Berechnungsformel", ["25001"]),
      ref("5", "ref Abrechnungsdaten Bilanzkreisabrechnung, an LFN", ["55672"], { hinweis: "Mit dem Bilanzkreis aus der Antwort des LFN. Ohne Antwort gilt der, den er dem NB vorab genannt hat." }),
      ref("6", "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", ["55616", "55175", "55617", "55620", "55619"], { hinweis: "Dieselben Nachrichten wie beim Lieferantenwechsel einer erzeugenden Marktlokation." }),
      ref("7", "ref Einrichtung der Konfigurationen aufgrund einer Zuordnung eines LF", ["17134", "17135"], { an: undefined, anText: "MSB" })];
    if (f.nr !== "1") liste.push(
      { teil: t, nr: "8", titel: "Beendigung der Zuordnung des LFA zur Tranche", von: "NB", an: "LFA", pids: [p("55037")], wenn: [w, "zugeordnet", "lfa"], ohne: OHNE_LFA,
        frist: { art: "ÜZ", nach: p("55607"), tage: 0, um: "17:00" }, fristRueck: { art: "ÜZ", nach: p("55607"), wt: 1, um: "17:00" } },
      ref("9", "ref Abrechnungsdaten Bilanzkreisabrechnung, an LFA", ["55672"], { an: "LFA", wenn: [w, "zugeordnet", "lfa"], ohne: OHNE_LFA }));
    return liste.concat(ref(f.nr === "1" ? "8" : "10", "ref Stammdatenänderung vom LF (verantwortlich) ausgehend", ["55109"], { von: "LFN", an: "NB",
      frist: { art: "ÜZ", vor: "beginn", fruehestensWt: 1, fruehestensUm: "19:00" }, fristRueck: { text: "unverzüglich" } }));
  }
  function teil(f) {
    var frei = { art: "opt", zweige: [{ wenn: "wenn Antwort auf Ankündigung der Zuordnung des LFN zur " + f.was + " nicht fristgerecht eingeht", inhalt: ["3"] }] };
    var lfn = f.nr === "1" ? ["4", "5", "6", "7", "8"] : [{ art: "par", zweige: [{ wenn: "immer, gegenüber LFN durchführen", inhalt: ["4", "5", "6", "7"] },
      { wenn: f.nr === "4" ? "wenn bei einer bisher tranchierten Marktlokation die Beendigung der Zuordnung eines LFA einer Tranche der Marktlokation vorzunehmen ist, gegenüber LFA der Tranche durchführen"
        : "bei einer bisher tranchierten Marktlokation gegenüber LFA einer Tranche der Marktlokation durchführen", inhalt: ["8", "9"] }] }, "10"];
    return { id: "F" + f.nr, titel: "Fall " + f.nr + ": " + f.text, quelle: "GPKE Teil 2, Kap. " + f.kap, wenn: "fall" + f.nr,
      diagramm: { rollen: f.nr === "1" ? ["NB", "LFN"] : ["NB", "LFN", "LFA"], start: [], antwort: [], inhalt: ["1", "2", frei, { art: "opt", zweige: [{ wenn: "bei Zuordnung des LFN", inhalt: lfn }] }] } };
  }

  // ---- Aufgaben je Fall ----
  function aufgaben(f) {
    var w = "fall" + f.nr, p = function (pid) { return pid + "_" + f.nr; }, da = { zugeordnet: true, abgelehnt: false };
    return [
      { id: "ankuendigen" + f.nr, rolle: "NB", wenn: w, titel: "Dem LFN die Zuordnung ankündigen", hinweis: f.nbLf ? "LFN ist hier der LF des Unternehmens Netzbetreiber."
        : "Vorher hat der NB mit dem Erzeuger bilateral geklärt, wer die Energie abnimmt." + (f.nr === "4" ? " Der Vorgang gilt je Tranche einmal." : ""), optionen: [{ id: "senden", text: "Ankündigung senden", nachrichten: [p("55607")] }] },
      { id: "antworten" + f.nr, rolle: "LFN", wenn: w, titel: "Zuordnung annehmen?", baeume: [{ ebd: f.ebd }], auf: p("55607"), hinweis: "Mit der Zustimmung nennt der LFN seinen Bilanzkreis.", optionen: [
        { id: "ja", text: "Annehmen", codes: ["A01"], nachrichten: [p("55608")], setzt: Object.assign({ schweigt: false }, da) },
        { id: "nein", text: "Ablehnen", codes: ["A99"], nachrichten: [p("55609")], bemerkung: { A99: "Bitte das Problem hier beschreiben." }, setzt: { schweigt: false, zugeordnet: false, abgelehnt: true } },
        { id: "keine", text: "Nicht antworten", nachrichten: [], setzt: { schweigt: true } }] },
      { id: "zuordnen" + f.nr, rolle: "NB", wenn: [w, "schweigt"], titel: "Den LFN ohne Antwort zuordnen", hinweis: "Der LFN hat nicht fristgerecht geantwortet. Der NB ordnet ihn trotzdem zu.",
        optionen: [{ id: "senden", text: "Zuordnung senden", nachrichten: [p("55607") + "z"], setzt: da }] }
    ].concat(f.nr === "1" ? [] : [{ id: "beenden" + f.nr, rolle: "NB", wenn: [w, "zugeordnet", "lfa"], titel: "Dem LFA das Ende der Zuordnung zur Tranche mitteilen",
      hinweis: f.nr === "2" ? "Eine anteilige Zuordnung ist bei der Ausfallvergütung nicht erlaubt. Deshalb endet die Zuordnung jedes LFA zu einer Tranche." : undefined, optionen: [{ id: "senden", text: "Beendigung senden", nachrichten: [p("55037")] }] }]);
  }

  // ---- Nachrichten je Fall ----
  var nachrichten = {};
  FAELLE.forEach(function (f) {
    var p = function (pid) { return pid + "_" + f.nr; }, stufe = ["STS+7", "9013", "=" + f.stufe];
    var ankuendigung = function (kategorie) {
      return [["BGM+" + kategorie, "1001", "=" + kategorie], ["LOC+Z16", "3225", "malo"], ["LOC+Z20", "3225", "ressource"], ["LOC+Z21", "3225", "trancheNeu"], ["LOC+Z17", "3225", "melo"], ["DTM+92", "2380", "beginn"], ["STS+7", "9013", "=E03"], stufe,
        ["CAV+Z91", "1131", "MSB", "SEQ+Z98"], ["CAV+Z91", "7110", "=Z39", "SEQ+Z98"], ["CAV+Z91", "7110", "=Z19", "SEQ+Z98"], ["CAV", "7111", "=" + f.art, "", "Art der erzeugenden Marktlokation"], ["CCI+Z22", "7037", "=" + f.form],
        ["RFF+Z19", "1154", "melo"], ["CAV+Z91", "1131", "MSB", "SEQ+ZF3"], ["CAV+Z91", "7110", "=Z39", "SEQ+ZF3"], ["CAV+Z91", "7110", "=Z19", "SEQ+ZF3"], ["CAV+ZF0", "1131", "MSB"]];
    }, anteil = [{ wenn: "tranche", felder: [["QTY+11", "6060", "anteil"], ["CCI+Z37", "7037", "=ZD1"]] }];
    nachrichten[p("55607")] = { von: "NB", an: "LFN", zeit: ["G", 0, "12:00"], felder: ankuendigung("E01"), felderBei: anteil };
    nachrichten[p("55607") + "z"] = { von: "NB", an: "LFN", zeit: ["G", 0, "15:30"], zeitRueck: ["G", 1, "15:30"], bezug: p("55607"), felder: ankuendigung("Z89"), felderBei: anteil };
    // Bestellt wird nur der Bilanzkreis: Andere Produkte sieht die Codeliste der Konfigurationen, Kap. 6.1, hier nicht vor
    nachrichten[p("55608")] = { von: "LFN", an: "NB", zeit: ["G", 0, "14:00"], bezug: p("55607"), antwort: true, felder: [["DTM+92", "2380", "beginn"], ["STS+7", "9013", "=E03"], stufe,
      ["SEQ+Z79", "1050", "=1"], ["PIA+5", "7140", "=9991000002082"], ["CAV+ZH9", "7110", "-"], ["CAV+ZV4", "7110", "bilanzkreis"], ["SEQ+ZH0", "1050", "=1"], ["CCI+Z65", "4051", "=Z01"]] };
    nachrichten[p("55609")] = { von: "LFN", an: "NB", zeit: ["G", 0, "14:00"], bezug: p("55607"), antwort: true, felder: [["STS+7", "9013", "=E03"], stufe], felderBei: [{ codes: ["A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }] };
    if (f.nr !== "1") nachrichten[p("55037")] = { von: "NB", an: "LFA", zeit: ["G", 0, "16:30"], zeitRueck: ["G", 1, "16:30"], felder: [["LOC+Z16", "3225", "-"], ["LOC+Z21", "3225", "trancheAlt"], ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=ZC8"], ["STS+7", "9013", "=ZW3"]] };
  });

  var verbinde = function (g) { return FAELLE.reduce(function (l, f) { return l.concat(g(f)); }, []); };
  return {
    id: "zuordnung", titel: "100-%-LF-Zuordnung Strom, Erzeugung", umfang: "erzeugende Marktlokation ohne vollständige Zuordnung eines Lieferanten", seite: L.seite, hauptteil: "F1",
    rollen: { NB: "Netzbetreiber", LFN: "Lieferant, der zugeordnet wird", LFA: "Lieferant der bisherigen Tranche" },
    ohneRolle: { LFA: { wenn: "!lfa", text: "In dieser Ausgangslage endet keine Zuordnung zu einer Tranche. In den Fällen 2 bis 4 lässt sich unter „Ausgangslage“ ein LFA hinzufügen." } },
    faelle: [{ id: "ohnePflicht", text: "Fall 1: EEG ohne DV-Pflicht" }, { id: "rest", text: "Fall 1: nur der Rest" }, { id: "mitPflicht", text: "Fall 2: EEG mit DV-Pflicht" }, { id: "ganz", text: "Fall 3: nicht tranchiert" },
      { id: "tranchiert", text: "Fall 4: tranchiert" }, { id: "rueckwirkend", text: "Fall 1: rückwirkend" }],
    lage: {
      termine: function (beginn, F, fall) {
        var rueck = fall === "rueckwirkend";
        return { fallNr: { mitPflicht: "2", ganz: "3", tranchiert: "4" }[fall] || "1", restmenge: fall === "rest", mitLFA: /^(mitPflicht|ganz)$/.test(fall || ""), ankuendigung: rueck ? F.werktag(beginn, 3) : F.werktag(beginn, -1),
          tranche: "51238696806", trancheAlt: "51238696905", anteil: "40", ressource: "D417MLM8164" };
      },
      merkmale: function (l) { var m = { tranche: mitTranche(l), lfa: !!l.mitLFA && l.fallNr !== "1" }; FAELLE.forEach(function (f) { m["fall" + f.nr] = l.fallNr === f.nr; }); return m; },
      anker: function (l) { return { G: l.ankuendigung }; },
      rueckwirkend: function (l) { return l.beginn <= l.ankuendigung; },
      werte: function (l, alle, F) { return { beginn: F.datum(l.beginn), trancheNeu: mitTranche(l) ? l.tranche : null, trancheAlt: l.trancheAlt, anteil: l.anteil, ressource: l.ressource }; },
      angaben: function (l) { var lfa = l.mitLFA && l.fallNr !== "1"; return { rollen: ["NB", "LFN", "MSB"].concat(lfa ? ["LFA"] : []), verschieden: [["NB", "LFN"]].concat(lfa ? [["NB", "LFA"]] : []), bilanzkreise: ["bilanzkreis"], termine: [["beginn", "Zuordnungsbeginn"], ["ankuendigung", "Ankündigung"]] }; },
      einwaende: function (l, feld, F) {
        feld("ankuendigung", l.beginn <= l.ankuendigung ? F.istWerktag(l.ankuendigung) : l.ankuendigung === F.werktag(l.beginn, -1), "Der NB kündigt am letzten Werktag vor dem Beginn an, hier " + F.datumMitTag(F.werktag(l.beginn, -1)) + ". Liegt der Beginn nicht in der Zukunft, an einem beliebigen Werktag ab dem Beginn.");
        feld("restmenge", !(l.restmenge && l.fallNr !== "1"), "Eine Restmenge gibt es nur im Fall 1. Im Fall 4 geht es immer um eine Tranche.");
        feld("mitLFA", !(l.mitLFA && l.fallNr === "1"), "Im Fall 1 endet keine Zuordnung zu einer Tranche, die LFA der anderen Tranchen bleiben zugeordnet.");
        if (mitTranche(l)) {
          feld("tranche", /^[1-9]\d{10}$/.test(l.tranche) && l.tranche !== l.malo, "Die Tranche braucht eine eigene Marktlokations-ID mit 11 Ziffern.");
          feld("anteil", /^\d{1,2}([.,]\d{1,2})?$/.test(l.anteil) && Number(l.anteil.replace(",", ".")) > 0, "Den Anteil in Prozent angeben, größer als 0 und kleiner als 100.");
        }
        if (l.mitLFA) feld("trancheAlt", /^[1-9]\d{10}$/.test(l.trancheAlt) && l.trancheAlt !== l.malo && l.trancheAlt !== l.tranche, "Die bisherige Tranche braucht eine eigene Marktlokations-ID mit 11 Ziffern.");
        feld("ressource", /^D[0-9A-Z]{9}\d$/.test(l.ressource), "Die ID der Technischen Ressource braucht 11 Zeichen und beginnt mit D.");
      },
      kurz: function (l, F) { return "Fall " + l.fallNr + (mitTranche(l) ? ", Tranche mit " + l.anteil + " %" : "") + ", Beginn " + F.datumMitTag(l.beginn) + (l.beginn <= l.ankuendigung ? ", rückwirkend" : ""); },
      felder: [["Vorgang"], ["stand", "Formatstand"], ["fallNr", "Art der Marktlokation", "breit"], ["beginn", "Zuordnungsbeginn"], ["ankuendigung", "Ankündigung am"],
        ["Tranchen"], ["restmenge", "Zugeordnet wird nur der Rest, die übrigen Tranchen haben Lieferanten"], ["tranche", "Marktlokations-ID der Tranche"], ["anteil", "Anteil der Tranche in %"],
        ["mitLFA", "Bisher ist ein LFA einer Tranche zugeordnet, seine Zuordnung endet"], ["LFA", "LFA (MP-ID)"], ["trancheAlt", "Marktlokations-ID der bisherigen Tranche"],
        ["Marktpartner (MP-ID)"], ["NB", "NB"], ["LFN", "LFN"], ["MSB", "MSB (grundzuständig)"],
        ["Anlage"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["ressource", "Technische Ressource"], ["bilanzkreis", "Bilanzkreis des LFN (EIC)"]],
      schalter: { restmenge: ["tranche", "anteil"], mitLFA: ["LFA", "trancheAlt"] },
      auswahl: { fallNr: FAELLE.map(function (f) { return [f.nr, "Fall " + f.nr + ": " + f.text, f.nr === "4" ? ["tranche", "anteil"] : []]; }) }
    },
    start: {}, reihenfolge: FAELLE.map(function (f) { return ["fall" + f.nr, ["F" + f.nr]]; }), weichen: {},
    schluss: [
      { wenn: "abgelehnt", titel: "Der LFN hat die Zuordnung abgelehnt", text: "Die erzeugte Energie muss trotzdem einem Bilanzkreis zugeordnet sein. Der NB klärt das oder unterbricht die Anschlussnutzung (GPKE Teil 2, Kap. 2.4.2.1)." },
      { gut: true, titel: "Der LFN ist zugeordnet", text: "Ab dem Zuordnungsbeginn hat die Marktlokation oder Tranche wieder einen Lieferanten und damit einen Bilanzkreis." }],
    teile: FAELLE.map(teil), aktionen: verbinde(aktionen),
    ebd: { E_0603: { fest: {}, normal: { "10": false } }, E_0604: { fest: {}, normal: { "10": false } }, E_0605: { fest: {}, normal: { "10": false } }, E_0606: { fest: {}, normal: { "10": false } } },
    wege: [{ id: "zugeordnet", text: "LFN nimmt an", wahl: {} },
      { id: "schweigt", text: "LFN antwortet nicht", wahl: FAELLE.reduce(function (w, f) { w["antworten" + f.nr] = { option: "keine" }; return w; }, {}) },
      { id: "abgelehnt", text: "LFN lehnt ab", wahl: FAELLE.reduce(function (w, f) { var a = {}; a[f.ebd] = { "10": true }; w["antworten" + f.nr] = { option: "nein", antworten: a }; return w; }, {}) }],
    aufgaben: verbinde(aufgaben), nachrichten: nachrichten, namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufZuordnung);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufZuordnung;
