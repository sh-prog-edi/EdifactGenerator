// ablauf-bilanzkreistreue.js - Ablauf „Stammdaten zur Bilanzkreistreue Strom“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 4, Kap. 2, verbrauchende Marktlokation.
//
// `anlass` nennt den Auslöser (Vorbedingung des Use-Case): Beginn und Änderung einer Bilanzierung mit Viertelstundenwerten oder ihr Ende.
//   - Merkmale: `ende` ab dem Änderungsdatum gibt es keine Daten mehr (Wechsel auf Profil oder Stilllegung).
//   - Zeiträume: `vorher` und `nachher` je Anlass, „keine Daten“ (Z53) oder gültige Daten (Z49).
var ablaufBilanzkreistreue = (function (L) {
  "use strict";
  var ANLASS = {
    neuanlage: { nachher: true, text: "Neuanlage mit Viertelstundenwerten" },
    werte: { nachher: true, text: "Wechsel auf Viertelstundenwerte" },
    bilanzkreis: { vorher: true, nachher: true, text: "anderer Bilanzkreis" },
    profil: { vorher: true, text: "Wechsel auf ein Profil" },
    stilllegung: { vorher: true, text: "Stilllegung der Marktlokation" }
  };
  var ZWEI_WT = function (nach) { return { art: "ÜT", nach: nach, wt: 2 }; };
  // Prüfwege in E_0574: Zeitraum mit Daten ohne Befund, Zeitraum ohne Daten
  var GUT = "10n 20j 30j 40j 60j 70j 80j 90j 100j 110n 120j", LEER = "10j 110n 120j", SCHLECHT = { A05: GUT.replace("80j", "80n").replace("120j", "120n"), A15: GUT.replace("60j", "60n").replace("120j", "120n") };
  // Rückmeldung mit dem Prüfweg je Zeitraum; der Code der Entscheidung gilt dem letzten
  var ergebnis = function (id, text, code, letzter, mehr) {
    return Object.assign({ id: id, text: text, nachrichten: ["55671"], code: code, ebd: "E_0574", setzt: { rueckmeldung: true, abweichung: code !== "A13" },
      pruefung: [{ ebd: "E_0574", weg: function (lauf) { return letzter(lauf.merkmale) + " 130n"; }, jeZeitraum: function (lauf) { return (lauf.merkmale.vorherDaten ? GUT : LEER) + " 130j"; } }] }, mehr); };
  var befund = function (id, text, code) { return ergebnis(id, text, code, function () { return SCHLECHT[code]; }, { wenn: "!ende" }); };
  var DATEN = [["CAV+Z89", "1131", "LFN"], ["CAV+Z91", "1131", "-"], ["CCI+Z19", "7037", "bilanzkreisJe"], ["CCI+Z20", "7037", "bilanzierungsgebiet"], ["CCI+15", "7037", "=Z21"], ["CAV", "7111", "=LGS", "", "Zeitreihentyp"]];
  var kopf = [["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=ZAM"], ["STS+7", "9013", "=ZW4"]];

  return {
    id: "bilanzkreistreue",
    titel: "Stammdaten zur Bilanzkreistreue Strom",
    umfang: "verbrauchende Marktlokation, Bilanzierung mit Viertelstundenwerten",
    seite: L.seite,
    kurz: { UENB: "ÜNB" },
    rollen: { NB: "Netzbetreiber", UENB: "Übertragungsnetzbetreiber" },
    ohneRolle: {},
    faelle: [{ id: "bilanzkreis", text: "Anderer Bilanzkreis" }, { id: "neuanlage", text: "Neuanlage" }, { id: "werte", text: "Wechsel auf Viertelstundenwerte" }, { id: "profil", text: "Wechsel auf ein Profil" }, { id: "stilllegung", text: "Stilllegung" }],
    lage: {
      termine: function (beginn, F, fall) { return { anlass: fall || "bilanzkreis", versand: F.werktag(beginn, -5), aenderung: beginn, UENB: "9900000000909", bilanzkreisNeu: "11XMUSTER-NEU--A", bilanzierungsgebiet: "11YMUSTER-BG---Y" }; },
      merkmale: function (l) { return { ende: !ANLASS[l.anlass].nachher, vorherDaten: !!ANLASS[l.anlass].vorher, stilllegung: l.anlass === "stilllegung" }; },
      anker: function (l) { return { A: l.versand }; },
      zeitscheiben: function (l, F, morgen) {
        var a = ANLASS[l.anlass], z = [], satz = function (daten, mehr) { z.push(Object.assign({ code: daten ? "Z49" : "Z53", leer: !daten, id: String(z.length + 1) }, mehr)); };
        if (morgen < l.aenderung) satz(a.vorher, { ab: F.datum(morgen), bis: F.datum(l.aenderung), neu: false });
        satz(a.nachher, { ab: F.datum(l.aenderung), neu: true });
        return z;
      },
      werteJe: function (l, z) { return { zeitraum: z.id, bilanzkreisJe: l.anlass === "bilanzkreis" && z.neu ? l.bilanzkreisNeu : l.bilanzkreis }; },
      werte: function (l) { return { UENB: l.UENB, bilanzierungsgebiet: l.bilanzierungsgebiet }; },
      angaben: function (l) {
        return { rollen: ["NB", "UENB", "LFN"].concat(ANLASS[l.anlass].nachher ? ["MSB"] : []), verschieden: [["NB", "UENB"], ["NB", "LFN"]], bilanzkreise: ["bilanzkreis", "bilanzierungsgebiet"].concat(l.anlass === "bilanzkreis" ? ["bilanzkreisNeu"] : []),
          termine: [["versand", "Versand"], ["aenderung", "Änderungsdatum"]] };
      },
      einwaende: function (l, feld) {
        feld("aenderung", l.aenderung > l.versand, "Das Änderungsdatum muss nach dem Versand liegen.");
        if (l.anlass === "bilanzkreis") feld("bilanzkreisNeu", l.bilanzkreisNeu !== l.bilanzkreis, "Der neue Bilanzkreis muss sich vom bisherigen unterscheiden.");
      },
      kurz: function (l, F) { var t = ANLASS[l.anlass].text; return t[0].toUpperCase() + t.slice(1) + " ab " + F.datumMitTag(l.aenderung); },
      felder: [["Änderung"], ["stand", "Formatstand"], ["anlass", "Auslöser", "breit"], ["versand", "Versand am"], ["aenderung", "Änderungsdatum (0 Uhr)"], ["bilanzkreis", "Bilanzkreis (EIC)"], ["bilanzkreisNeu", "Neuer Bilanzkreis (EIC)"],
        ["Marktpartner (MP-ID)"], ["NB", "NB"], ["UENB", "ÜNB"], ["LFN", "LF"], ["MSB", "MSB"], ["Lieferstelle"], ["malo", "Marktlokation"], ["bilanzierungsgebiet", "Bilanzierungsgebiet (EIC)"]],
      schalter: {},
      auswahl: { anlass: [["neuanlage", "Neuanlage: Bilanzierung von Anfang an mit Viertelstundenwerten", []], ["werte", "Wechsel von einem Profil auf Viertelstundenwerte", []], ["bilanzkreis", "Anderer Bilanzkreis", ["bilanzkreisNeu"]],
        ["profil", "Wechsel von Viertelstundenwerten auf ein Profil", []], ["stilllegung", "Stilllegung der Marktlokation", []]] }
    },
    start: {},
    reihenfolge: [],
    weichen: {},
    schluss: [
      { wenn: "korrektur", gut: true, titel: "Der NB passt die Stammdaten noch einmal an", text: "Er schickt eine neue Nachricht mit Gültigkeit zum selben Termin. Bis dahin gelten die übermittelten Daten." },
      { wenn: "abweichung", titel: "Der NB bleibt bei seinen Daten", text: "NB und ÜNB klären den Befund bilateral. Bis dahin gelten die übermittelten Daten." },
      { wenn: "ende", gut: true, titel: "Der ÜNB führt die Marktlokation nicht mehr", text: "Ab dem Änderungsdatum gibt es keine Stammdaten zur Bilanzkreistreue mehr." },
      { gut: true, titel: "Die Stammdaten zur Bilanzkreistreue sind ausgetauscht", text: "Ab dem Änderungsdatum ordnet der ÜNB die Werte der Marktlokation dem genannten Bilanzkreis zu." }],
    hauptteil: "T",
    teile: [{ id: "T", titel: "Stammdaten zur Bilanzkreistreue", quelle: "GPKE Teil 4, Kap. 2.2",
      diagramm: { rollen: ["NB", "UENB"], start: [], antwort: [], inhalt: ["1", "2", { art: "opt", zweige: [{ wenn: "wenn ÜNB anderen Inhalt der Daten erwartet", inhalt: ["3"] }] }] } }],
    aktionen: [
      { teil: "T", nr: "1", titel: "Stammdaten Bilanzkreistreue", von: "NB", an: "UENB", pids: ["55670"], fristText: "unverzüglich nach den Abrechnungsdaten zur Bilanzkreisabrechnung", hinweis: "Informativ nennt der NB auch den MSB, außer bei einem Wechsel auf ein Profil oder einer Stilllegung." },
      { teil: "T", nr: "2", titel: "Rückmeldung auf Stammdaten", von: "UENB", an: "NB", pids: ["55671"], wenn: "rueckmeldung", ohne: "Der ÜNB meldet nichts zurück. Das gilt nach zwei Werktagen als „ohne Anmerkung“.", frist: ZWEI_WT("55670") },
      { teil: "T", nr: "3", titel: "Bearbeitungsstand zur Rückmeldung", von: "NB", an: "UENB", pids: ["21047"], wenn: "abweichung", ohne: "Der ÜNB hat keinen Fehler gemeldet.", frist: ZWEI_WT("55671") }],
    ebd: { E_0616: { fest: { "10": [false, "Der ÜNB hat einen Befund gemeldet."] }, normal: { "20": true } } },
    wege: [
      { id: "ueblich", text: "ÜNB übernimmt die Daten", wahl: {} },
      { id: "befund", text: "Bilanzkreis ist nicht gültig", wenn: "!ende", wahl: { melden: { option: "bilanzkreis" } } },
      { id: "befundMsb", text: "MSB ist nicht registriert, NB bleibt dabei", wenn: "!ende", wahl: { melden: { option: "msb" }, stand: { option: "bleiben", antworten: { E_0616: { "20": false } } } } },
      { id: "still", text: "Keine Rückmeldung", wahl: { melden: { option: "keine" } } }],
    aufgaben: [
      { id: "senden", rolle: "NB", titel: "Dem ÜNB die Stammdaten zur Bilanzkreistreue schicken", hinweis: "Der NB schickt sie im Anschluss an die Abrechnungsdaten zur Bilanzkreisabrechnung.", optionen: [{ id: "senden", text: "Stammdaten senden", nachrichten: ["55670"] }] },
      { id: "melden", rolle: "UENB", titel: "Auf die Stammdaten zurückmelden?", auf: "55670", hinweis: "Ohne Rückmeldung gelten die Daten nach zwei Werktagen als akzeptiert.", optionen: [
        ergebnis("ja", "Ohne Befund übernommen", "A13", function (m) { return m.ende ? LEER : GUT; }),
        { id: "keine", text: "Keine Rückmeldung", nachrichten: [], setzt: { rueckmeldung: false, abweichung: false } },
        befund("bilanzkreis", "Bilanzkreis ist in der Regelzone nicht gültig", "A05"), befund("msb", "MSB ist nicht registriert", "A15")] },
      { id: "stand", rolle: "NB", wenn: "abweichung", titel: "Stammdaten nach der Rückmeldung anpassen?", baeume: [{ ebd: "E_0616" }], auf: "55671", hinweis: "Der ÜNB hat einen Befund gemeldet. Bis zu einer Änderung gelten die Daten der 55670.", optionen: [
        { id: "aendern", text: "Änderung ankündigen", codes: ["A01"], nachrichten: ["21047"], setzt: { korrektur: true } }, { id: "bleiben", text: "Bei den Daten bleiben", codes: ["A02"], nachrichten: ["21047"], setzt: { korrektur: false } }] }],
    nachrichten: {
      "55670": { von: "NB", an: "UENB", zeit: ["A", 0, "10:00"], felder: kopf, felderBei: [{ wenn: "stilllegung", felder: [["STS+7", "9013", "=ZZB"]] }], zeitscheiben: true,
        jeScheibe: [{ gruppe: "SEQ+Z01", felder: [["SEQ+Z01", "1229", "=Z01"], ["SEQ+Z01", "1050", "zeitraum"]].concat(DATEN) },
          { gruppe: "SEQ+Z01", einmal: true, wenn: "!ende", felder: [["SEQ+Z01", "1229", "=Z98"], ["SEQ+Z01", "1050", "="], ["CAV+Z89", "1131", "-"], ["CAV+Z91", "1131", "MSB"], ["CCI+Z19", "7037", "-"], ["CCI+Z20", "7037", "-"], ["CCI+15", "7037", "-"], ["CAV", "7111", "-", "", "Zeitreihentyp"]] }] },
      "55671": { von: "UENB", an: "NB", zeit: ["A", 1, "10:00"], bezug: "55670", antwort: true, jeZeitraum: "A13", felder: kopf },
      "21047": { format: "IFTSTA", von: "NB", an: "UENB", zeit: ["A", 3, "10:00"], bezug: "55671", bezugFeld: "RFF+ACW", felder: [], felderBei: [["A01", "=Z47"], ["A02", "=Z48"]].map(function (x) {
        return { codes: [x[0]], felder: [["STS+Z43", "4405", x[1]], ["STS+Z43", "9013", "antwortcode"], ["STS+Z43", "1131", "=E_0616"]] }; }) }
    },
    namen: Object.assign({}, L.namen, { LGS: "Lastgänge" })
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufBilanzkreistreue);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufBilanzkreistreue;
