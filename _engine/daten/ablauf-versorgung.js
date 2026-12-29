// ablauf-versorgung.js - Baustein „Beginn der Ersatz-/Grundversorgung“ (GPKE Teil 2, Kap. 2.3.2) für die Abläufe der Seite
// prozesskette.html. Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js.
//
// Der NB ordnet eine Marktlokation ohne Lieferanten dem Ersatz-/Grundversorger (E/G) zu. Frist I gilt, wenn der Beginn in
// der Zukunft liegt, sonst Frist II (`fristRueck`, `zeitRueck`); welche gilt, sagt `lage.rueckwirkend` des Ablaufs. Der Anker
// „G“ ist der Tag der Ankündigung.
//   ablaufVersorgung.aktionen(ohne)       Zeitleiste, Teil „G“; ohne: Gründe, wenn der E/G nicht gebraucht wird (Merkmal `eg`)
//   ablaufVersorgung.aufgaben(o)          ankündigen, antworten, ohne Antwort zuordnen; o: { zusatz, wenn, hinweis, setzt }
//   ablaufVersorgung.werte(lage, angaben, F)   Angaben für diese Nachrichten
//   ablaufVersorgung.nachrichten(grund, bei)   55013, 55014, 55015 und 55013_3; bei: weitere Felder je Merkmal und Prüf-ID
var ablaufVersorgung = (function () {
  "use strict";
  function aktionen(ohne) {
    var ref = function (nr, titel, pids, hinweis, von) {
      return { teil: "G", nr: nr, titel: titel, von: von || "NB", an: von ? "NB" : "EG", ref: true, pids: pids, wenn: ["eg", "egZugeordnet"],
        ohne: [["!eg", "Der E/G wird nicht gebraucht."], "Der E/G hat die Zuordnung abgelehnt."], hinweis: hinweis };
    };
    return [
      { teil: "G", nr: "1", titel: "Ankündigung der Zuordnung des E/G", von: "NB", an: "EG", pids: ["55013"], wenn: "eg", ohne: ohne,
        frist: { art: "ÜZ", vor: "egBeginn", wt: 1, um: "13:00", fruehestensWt: 1, fruehestensUm: "00:00" }, fristRueck: { text: "unverzüglich, der Beginn liegt nicht in der Zukunft" } },
      { teil: "G", nr: "2", titel: "Antwort auf Ankündigung der Zuordnung des E/G", von: "EG", an: "NB", pids: ["55014", "55015"], wenn: ["eg", "~egSchweigt"],
        ohne: [["egSchweigt", "Der E/G hat nicht fristgerecht geantwortet."]].concat(ohne),
        frist: { art: "ÜZ", nach: "55013", tage: 0, um: "15:00" }, fristRueck: { art: "ÜZ", nach: "55013", wt: 1, um: "15:00" } },
      { teil: "G", nr: "3", titel: "Zuordnung des E/G aufgrund fehlender Antwort", von: "NB", an: "EG", pids: ["55013_3"], wenn: ["eg", "egSchweigt"],
        ohne: [["!egSchweigt", "Der E/G hat geantwortet."]].concat(ohne),
        frist: { art: "ÜZ", nach: "55013", tage: 0, um: "16:00", fruehestensUm: "15:00" }, fristRueck: { art: "ÜZ", nach: "55013", wt: 1, um: "16:00", fruehestensUm: "15:00" },
        hinweis: "Dieselbe Prüf-ID wie Nr. 1, mit der Kategorie Z89 „Zuordnung zur Lokation“ und Bezug auf Nr. 1." },
      ref("4", "ref Übermittlung der Berechnungsformel", ["25001"]),
      ref("5", "ref Abrechnungsdaten Netznutzungsabrechnung", ["55218"]),
      ref("6", "ref Abrechnungsdaten Bilanzkreisabrechnung", ["55126"], "Mit dem Bilanzkreis aus der Antwort des E/G. Ohne Antwort gilt der, den er dem NB vorab genannt hat."),
      ref("7", "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", ["55616", "55175", "55620"], "Dieselben Nachrichten wie bei der Zuordnung eines anderen Lieferanten."),
      Object.assign(ref("8", "ref Einrichtung der Konfigurationen aufgrund einer Zuordnung eines LF", ["17134", "17135"]), { an: undefined, anText: "MSB" }),
      Object.assign(ref("9", "ref Stammdatenänderung vom LF (verantwortlich) ausgehend", ["55109", "55110"], "55109 an den NB, 55110 an den MSB.", "EG"),
        { anText: "NB und MSB", frist: { art: "ÜZ", vor: "egBeginn", fruehestensWt: 1, fruehestensUm: "19:00" }, fristRueck: { text: "unverzüglich" } })];
  }

  function aufgaben(o) {
    var da = Object.assign({ egZugeordnet: true, egAbgelehnt: false }, o.setzt), wo = function (id) { return id + o.zusatz; }, wenn = [].concat(o.wenn);
    return [
      { id: wo("ankuendigen"), rolle: "NB", wenn: wenn, titel: "Dem E/G die Zuordnung ankündigen", hinweis: o.hinweis,
        optionen: [{ id: "senden", text: "Ankündigung senden", nachrichten: ["55013"], setzt: { egAngekuendigt: true } }] },
      { id: wo("egAntwort"), rolle: "EG", wenn: ["egAngekuendigt"].concat(wenn), titel: "Zuordnung annehmen?", baeume: [{ ebd: "E_0615" }], auf: "55013",
        hinweis: "Nach drei Monaten wird aus der Ersatzversorgung ohne weitere Nachricht die Grundversorgung.",
        optionen: [
          { id: "ersatz", text: "Annehmen als Ersatzversorgung", codes: ["A09"], nachrichten: ["55014"], angaben: { versorgungsart: "ZC9" }, setzt: Object.assign({ egSchweigt: false }, da) },
          { id: "grund", text: "Annehmen als Grundversorgung", codes: ["A09"], nachrichten: ["55014"], angaben: { versorgungsart: "ZD0" }, setzt: Object.assign({ egSchweigt: false }, da) },
          { id: "nein", text: "Ablehnen", codes: ["A02", "A04", "A05", "A99"], nachrichten: ["55015"], bemerkung: { A99: "Bitte das Problem hier beschreiben." },
            setzt: { egSchweigt: false, egZugeordnet: false, egAbgelehnt: true, egAlsLfa: false } },
          { id: "keine", text: "Nicht antworten", nachrichten: [], setzt: { egSchweigt: true } }] },
      { id: wo("egZuordnen"), rolle: "NB", wenn: ["egSchweigt"].concat(wenn), titel: "Den E/G ohne Antwort zuordnen",
        hinweis: "Der E/G hat nicht fristgerecht geantwortet. Der NB ordnet ihn trotzdem zu.",
        optionen: [{ id: "senden", text: "Zuordnung senden", nachrichten: ["55013_3"], setzt: da }] }];
  }

  function nachrichten(grund, bei) {
    var g = "=" + grund, weitere = function (pid) { return ((bei || {})[pid] || []); };
    // Gemessene Marktlokation in Niederspannung, Standardlastprofil, Haushaltskunde
    var ankuendigung = function (kategorie) {
      return [["BGM+" + kategorie, "1001", "=" + kategorie], ["LOC+Z16", "3225", "malo"], ["LOC+Z17", "3225", "melo"], ["DTM+92", "2380", "egBeginn"], ["STS+7", "9013", g], ["STS+7", "9013", "=ZW7"],
        ["QTY+31", "6060", "verbrauch"], ["CAV+Z91", "1131", "MSB", "SEQ+Z98"], ["CAV+Z91", "7110", "=Z39", "SEQ+Z98"], ["CAV+Z91", "7110", "=Z19", "SEQ+Z98"],
        ["CAV+E06", "7111", "=E06"], ["CCI+ZA6", "7037", "=ZA6"], ["CAV+E02", "7111", "=E02"], ["CCI+Z15", "7037", "=Z15"], ["CCI+ZD3", "7037", "=ZD3"],
        ["RFF+Z19", "1154", "melo"], ["CAV+Z91", "1131", "MSB", "SEQ+ZF3"], ["CAV+Z91", "7110", "=Z39", "SEQ+ZF3"], ["CAV+Z91", "7110", "=Z19", "SEQ+ZF3"], ["CAV+ZF0", "1131", "MSB"],
        ["NAD+Z63", "3042", "strasse"], ["NAD+Z63", "3164", "ort"], ["NAD+Z63", "3251", "plz"], ["NAD+Z63", "3207", "=DE"]];
    };
    var ab = { "202610": [["CAV+Z53", "7111", "=Z53"]] };
    return {
      "55013": { von: "NB", an: "EG", zeit: ["G", 0, "12:00"], felder: ankuendigung("E01"), felderAb: ab, felderBei: weitere("55013") },
      "55013_3": { von: "NB", an: "EG", zeit: ["G", 0, "15:30"], zeitRueck: ["G", 1, "15:30"], bezug: "55013", felder: ankuendigung("Z89"), felderAb: ab, felderBei: weitere("55013") },
      // Der E/G bestellt nur seinen Bilanzkreis: Andere Produkte sieht die Codeliste der Konfigurationen, Kap. 6.1, hier nicht vor
      "55014": { von: "EG", an: "NB", zeit: ["G", 0, "14:00"], bezug: "55013", antwort: true, felder: [
        ["DTM+92", "2380", "egBeginn"], ["STS+7", "9013", g], ["STS+7", "9013", "=ZW4"],
        ["SEQ+Z79", "1050", "=1"], ["PIA+5", "7140", "=9991000002082"], ["CAV+ZH9", "7110", "-"], ["CAV+ZV4", "7110", "bilanzkreisEG"],
        ["SEQ+ZH0", "1050", "=1"], ["CCI+Z65", "4051", "=Z01"], ["CCI+Z15", "7037", "=Z15"], ["CCI+Z36", "7037", "versorgungsart"], ["CCI+Z61", "7037", "=ZG0"]],
        felderBei: weitere("55014") },
      "55015": { von: "EG", an: "NB", zeit: ["G", 0, "14:00"], bezug: "55013", antwort: true, felder: [["STS+7", "9013", g], ["STS+7", "9013", "=ZW4"]],
        felderBei: weitere("55015").concat([{ codes: ["A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }]) }
    };
  }

  return {
    teil: { id: "G", titel: "Beginn der Ersatz-/Grundversorgung", quelle: "GPKE Teil 2, Kap. 2.3.2",
      diagramm: { rollen: ["NB", "EG"], start: [], antwort: [], inhalt: ["1", "2",
        { art: "opt", zweige: [{ wenn: "wenn Antwort auf Ankündigung der Zuordnung des E/G zur Marktlokation nicht fristgerecht eingeht", inhalt: ["3"] }] },
        { art: "opt", zweige: [{ wenn: "bei Zuordnung des E/G", inhalt: ["4", "5", "6", "7", "8", "9"] }] }] } },
    ebd: { fest: { "30": [true, "Die Ankündigung kam fristgerecht."] }, normal: { "20": true, "40": false, "50": true, "90": false } },
    aktionen: aktionen, aufgaben: aufgaben, nachrichten: nachrichten,
    // Angaben für die Nachrichten: Ausgangslage mit `egBeginn`, alle Angaben der Entscheidungen
    werte: function (l, alle, F) { return { EG: l.EG, bilanzkreisEG: l.bilanzkreisEG, egBeginn: l.egBeginn ? F.datum(l.egBeginn) : "", versorgungsart: alle.versorgungsart }; }
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = ablaufVersorgung;
