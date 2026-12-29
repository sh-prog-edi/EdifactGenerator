// ablauf-konfigurationen.js - Ablauf „Konfiguration bestellen Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau und
// Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 3, Kap. 1.1 und 1.3 (Bestellung einer Konfiguration vom LF an NB,
// vom NB oder LF an MSB, Beendigung durch einen MSB), Messprodukte nach der Codeliste der Konfigurationen, Kap. 2 und 5.1.
//
// `vorgang` nennt die Bestellung: Bilanzierungsverfahren (17120) oder Zählzeit des NB (17123) über den NB, Bilanzierungsverfahren
// durch den NB selbst (17121), Zählzeit des LF direkt beim MSB (17123), einrichten oder abbestellen.
//   - Der Schlüssel WMSB steht für den weiteren MSB, der eine Messlokation der Marktlokation betreibt.
//   - 21043 beantwortet acht verschiedene Schritte; „21043_3“ usw. sind dieselbe Prüf-ID zwischen anderen Partnern.
//   - `danach`: Der MSB oder der weitere MSB beendet die Zählzeit des LF später (Kap. 1.3.5.4 und 1.3.6).
var ablaufKonfigurationen = (function (L) {
  "use strict";
  var GRUND = "Bitte den Grund hier beschreiben.";
  // ---- Zeitleiste ----
  var DIREKT = "Der LF bestellt direkt beim MSB.", NB_NEIN = ["!nbJa", "Der NB hat die Bestellung abgelehnt."], KOSTENFREI = "Nur bei einer kostenpflichtigen Konfiguration.";
  var MSB_NEIN = "Der MSB richtet die Konfiguration nicht ein.", KEIN_W = ["!weiterer", "Alle Lokationen haben denselben MSB."], GESCHEITERT = "Die Konfiguration wurde nicht eingerichtet.";
  var EIN_WT = function (nach) { return { art: "ÜT", nach: nach, wt: 1 }; };
  // SD „Bestellung einer Konfiguration … an MSB“: für NB (M) und LF (L) gleich aufgebaut; p: Prüf-IDs ab Aktion 4
  var bestellung = function (teil, wer, bestellt, sonst, p) {
    var wenn = function () { return [bestellt].concat([].slice.call(arguments)); }, ohne = function () { return [["!" + bestellt, sonst]].concat([].slice.call(arguments)); };
    return [
      { teil: teil, nr: "1", titel: "Anfrage einer Konfiguration auf Ebene der direkt betroffenen Lokation", von: wer, an: "MSB", pids: ["35004"], wenn: "nie", ohne: KOSTENFREI },
      { teil: teil, nr: "2", titel: "Angebot zur Anfrage oder Ablehnung", von: "MSB", an: wer, pids: ["15004", "21033"], wenn: "nie", ohne: KOSTENFREI },
      { teil: teil, nr: "3", titel: "Bestellung einer Konfiguration auf Ebene der direkt betroffenen Lokation", von: wer, an: "MSB", pids: ["17131"], wenn: "nie", ohne: KOSTENFREI },
      { teil: teil, nr: "4", titel: "Bestellung einer Konfiguration auf Ebene der direkt betroffenen Lokation", von: wer, an: "MSB", pids: [p.bestellung], wenn: bestellt, ohne: sonst, hinweis: "Mit allen betroffenen Lokationen." },
      { teil: teil, nr: "5", titel: "Mitteilung zum weiteren Vorgehen zur Bestellung", von: "MSB", an: wer, pids: [p.mitteilung], wenn: bestellt, ohne: sonst, frist: EIN_WT(p.bestellung) },
      { teil: teil, nr: "6", titel: "Bestellung einer Konfiguration für weiter betroffene Lokationen", von: "MSB", an: "WMSB", pids: [p.weiter], wenn: wenn("msbJa", "weiterer"), ohne: ohne(KEIN_W, MSB_NEIN), fristText: "parallel zu Nr. 5" },
      { teil: teil, nr: "7", titel: "Mitteilung zum weiteren Vorgehen zur Bestellung", von: "WMSB", an: "MSB", pids: [p.weiterMitteilung], wenn: wenn("msbJa", "weiterer"), ohne: ohne(KEIN_W, MSB_NEIN), frist: EIN_WT(p.weiter) },
      { teil: teil, nr: "8", titel: "Antwort auf Bestellung", von: "WMSB", an: "MSB", pids: [p.weiterAntwort], wenn: wenn("msbJa", "weiterer", "wJa"), ohne: ohne(KEIN_W, ["!msbJa", MSB_NEIN], "Der weitere MSB richtet nichts ein.") },
      { teil: teil, nr: "9", titel: "Antwort auf Bestellung", von: "MSB", an: wer, pids: [p.antwort], wenn: wenn("msbJa"), ohne: ohne(MSB_NEIN) },
      { teil: teil, nr: "10", titel: "Mitteilung über Gesamtvorgang", von: "MSB", an: "WMSB", pids: [p.gesamt], wenn: wenn("msbJa", "weiterer"), ohne: ohne(KEIN_W, MSB_NEIN), fristText: "parallel zu Nr. 9", hinweis: "Bei einem Fehlschlag stellt der weitere MSB den alten Zustand wieder her." },
      { teil: teil, nr: "11", titel: "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", von: "WMSB", ref: true, pids: [], wenn: wenn("eingerichtet", "weiterer"), ohne: ohne(KEIN_W, GESCHEITERT) },
      { teil: teil, nr: "12", titel: "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", von: "MSB", ref: true, pids: [], wenn: wenn("eingerichtet"), ohne: ohne(GESCHEITERT) },
      { teil: teil, nr: "13", titel: "ref Abrechnung Leistungen des Preisblatts A des MSB", von: "MSB", ref: true, pids: [], wenn: "nie", ohne: KOSTENFREI }];
  };
  var NICHT_W = ["!danachWeiterer", "Der weitere MSB beendet nichts."], NICHT_E = ["!danachMsb", "Der MSB beendet nichts."], NICHT_DA = ["!eingerichtet", GESCHEITERT], ENDE_NEIN = "Der MSB hat die Beendigung abgelehnt.", VOM_LF = "Die Konfiguration hat der LF bestellt.";
  var aktionen = [
    { teil: "N", nr: "1", titel: "Bestellung einer Konfiguration auf Ebene der direkt betroffenen Lokation", von: "LFN", an: "NB", pids: ["17120", "17123"], wenn: "ueberNb", ohne: DIREKT, hinweis: "Mit dem Beginn des Wirkungszeitraums. 17120 bestellt das Bilanzierungsverfahren, 17123 eine Zählzeit." },
    { teil: "N", nr: "2", titel: "Mitteilung zum weiteren Vorgehen zur Bestellung", von: "NB", an: "LFN", pids: ["19121", "19124"], wenn: "ueberNb", ohne: DIREKT, frist: { art: "ÜT", nach: ["17120", "17123"], wt: 1 }, fristText: "1 Werktag nach Nr. 1" },
    { teil: "N", nr: "3", titel: "ref Bestellung einer Konfiguration vom NB an MSB", von: "NB", anText: "MSB", ref: true, pids: ["17121"], wenn: ["ueberNb", "nbJa"], ohne: NB_NEIN[1], verweis: "M4" },
    { teil: "N", nr: "4", titel: "Weiterleitung der Mitteilung zum weiteren Vorgehen zur Bestellung vom MSB der direkt betroffenen Lokation", von: "NB", an: "LFN", pids: ["21043"], wenn: ["ueberNb", "nbJa", "!msbJa"], ohne: [NB_NEIN, "Der MSB richtet die Konfiguration ein."], frist: { art: "ÜT", nach: ["17120", "17123"], wt: 3 }, fristText: "3 Werktage nach Nr. 1", hinweis: "Nur bei Ablehnung oder wenn der Zustand schon vorliegt." },
    { teil: "N", nr: "5", titel: "Weiterleitung der Antwort auf Bestellung vom MSB der direkt betroffenen Lokation", von: "NB", an: "LFN", pids: ["21043_2"], wenn: ["ueberNb", "nbJa", "msbJa"], ohne: [NB_NEIN, MSB_NEIN] },
    { teil: "N", nr: "6", titel: "ref Abrechnungsdaten Netznutzungsabrechnung", von: "NB", anText: "LF", ref: true, pids: [], wenn: ["ueberNb", "nbJa", "eingerichtet"], ohne: [NB_NEIN, GESCHEITERT], hinweis: "Wenn sich Abrechnungsdaten ändern." },
    { teil: "N", nr: "7", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung", von: "NB", anText: "LF", ref: true, pids: [], wenn: ["ueberNb", "nbJa", "eingerichtet", "prognose"], ohne: [NB_NEIN, NICHT_DA, "Die Zählzeit betrifft die Bilanzkreisabrechnung nicht."] },
    { teil: "N", nr: "8", titel: "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", von: "NB", ref: true, pids: [], wenn: ["ueberNb", "nbJa", "eingerichtet"], ohne: [NB_NEIN, GESCHEITERT] }
  ].concat(bestellung("M", "NB", "vomNb", "Der NB bestellt nichts beim MSB.", { bestellung: "17121", mitteilung: "19120", weiter: "17118", weiterMitteilung: "19127", weiterAntwort: "21043_3", antwort: "21043_4", gesamt: "21043_5" }),
    bestellung("L", "LFN", "direkt", "Der LF bestellt nicht direkt beim MSB.", { bestellung: "17123_2", mitteilung: "19124_2", weiter: "17118_2", weiterMitteilung: "19127_2", weiterAntwort: "21043_6", antwort: "21043_7", gesamt: "21043_8" }), [
    { teil: "W", nr: "1", titel: "Bestellung Beendigung einer Konfiguration auf Ebene der direkt betroffenen Lokation", von: "WMSB", an: "MSB", pids: ["17118_3"], wenn: ["danachWeiterer", "eingerichtet"], ohne: [NICHT_W, GESCHEITERT], hinweis: "Mit dem Ende des Wirkungszeitraums." },
    { teil: "W", nr: "2", titel: "Antwort auf Bestellung", von: "MSB", an: "WMSB", pids: ["19127_3"], wenn: ["danachWeiterer", "eingerichtet"], ohne: [NICHT_W, GESCHEITERT], frist: EIN_WT("17118_3") },
    { teil: "W", nr: "3", titel: "Information über die Beendigung einer Konfiguration", von: "MSB", an: "NB", pids: [], wenn: "nie", ohne: VOM_LF },
    { teil: "W", nr: "4", titel: "Information über die Beendigung einer Konfiguration", von: "MSB", an: "LFN", pids: ["21044"], wenn: ["danachWeiterer", "eingerichtet", "endeJa"], ohne: [NICHT_W, NICHT_DA, ENDE_NEIN], fristText: "parallel zu Nr. 2" },
    { teil: "W", nr: "5", titel: "Beendigung einer Konfiguration für weiter betroffene Lokationen", von: "MSB", an: "WMSB", pids: ["17118_4"], wenn: ["danachWeiterer", "eingerichtet", "endeJa"], ohne: [NICHT_W, NICHT_DA, ENDE_NEIN], fristText: "parallel zu Nr. 2", hinweis: "Geht auch an den weiteren MSB, der die Beendigung bestellt hat." },
    { teil: "W", nr: "6", titel: "Antwort", von: "WMSB", an: "MSB", pids: ["19127_4"], wenn: ["danachWeiterer", "eingerichtet", "endeJa"], ohne: [NICHT_W, NICHT_DA, ENDE_NEIN], frist: EIN_WT("17118_4") },
    { teil: "W", nr: "7", titel: "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", von: "WMSB", ref: true, pids: [], wenn: ["danachWeiterer", "eingerichtet", "endeJa"], ohne: [NICHT_W, NICHT_DA, ENDE_NEIN] },
    { teil: "W", nr: "8", titel: "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", von: "MSB", ref: true, pids: [], wenn: ["danachWeiterer", "eingerichtet", "endeJa"], ohne: [NICHT_W, NICHT_DA, ENDE_NEIN] },
    { teil: "E", nr: "1", titel: "Information über die Beendigung einer Konfiguration", von: "MSB", an: "NB", pids: [], wenn: "nie", ohne: VOM_LF },
    { teil: "E", nr: "2", titel: "Information über die Beendigung einer Konfiguration", von: "MSB", an: "LFN", pids: ["21044_2"], wenn: ["danachMsb", "eingerichtet"], ohne: [NICHT_E, GESCHEITERT] },
    { teil: "E", nr: "3", titel: "Beendigung einer Konfiguration für weiter betroffene Lokationen", von: "MSB", an: "WMSB", pids: ["17129"], wenn: ["danachMsb", "eingerichtet", "weiterer"], ohne: [NICHT_E, KEIN_W, GESCHEITERT], fristText: "parallel zu Nr. 2" },
    { teil: "E", nr: "4", titel: "Antwort", von: "WMSB", an: "MSB", pids: ["19131"], wenn: ["danachMsb", "eingerichtet", "weiterer"], ohne: [NICHT_E, KEIN_W, GESCHEITERT], frist: EIN_WT("17129") },
    { teil: "E", nr: "5", titel: "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", von: "WMSB", ref: true, pids: [], wenn: ["danachMsb", "eingerichtet", "weiterer"], ohne: [NICHT_E, KEIN_W, GESCHEITERT] },
    { teil: "E", nr: "6", titel: "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", von: "MSB", ref: true, pids: [], wenn: ["danachMsb", "eingerichtet"], ohne: [NICHT_E, GESCHEITERT] }
  ]);

  // ---- Aufgaben ----
  var A99 = { A99: GRUND };
  // Optionen, die sich nur in den Nachrichten unterscheiden: je [Bedingung, Nachrichten] eine
  var je = function (o, faelle) { return faelle.map(function (f, i) { return Object.assign({}, o, { id: o.id + (i ? i + 1 : ""), wenn: f[0], nachrichten: f[1] }); }); };
  var msbOptionen = function (antwort, weiter) { return je({ id: "ja", text: "Einrichtung zusagen", codes: ["A07"], setzt: { msbJa: true, msbSchon: false } }, [["!weiterer", [antwort]], ["weiterer", [antwort, weiter]]]).concat([
    { id: "schon", text: "Zustand liegt schon vor", codes: ["A01"], nachrichten: [antwort], setzt: { msbJa: false, msbSchon: true } },
    { id: "nein", text: "Bestellung ablehnen", codes: ["A05", "A06", "A08", "A99"], nachrichten: [antwort], bemerkung: A99, setzt: { msbJa: false, msbSchon: false } }]); };
  var aufgaben = [
    { id: "lfBestellt", rolle: "LFN", wenn: "ueberNb", titel: "Konfiguration beim NB bestellen", hinweis: "Der NB verantwortet diese Konfiguration und bestellt sie beim MSB weiter.", optionen: je({ id: "senden", text: "Bestellung senden" }, [["prognose", ["17120"]], ["!prognose", ["17123"]]]) },
    { id: "nbPruefen", rolle: "NB", wenn: "ueberNb", titel: "Bestellung prüfen", auf: ["17120", "17123"], baeume: [{ ebd: "E_0523" }], optionen:
      je({ id: "ja", text: "Zustimmen", codes: ["A17"], setzt: { nbJa: true } }, [["prognose", ["19121"]], ["!prognose", ["19124"]]]).concat(
      je({ id: "nein", text: "Ablehnen", codes: ["A02", "A03", "A05", "A06", "A08", "A11", "A12", "A13", "A14", "A15", "A16", "A18", "A99"], bemerkung: A99, setzt: { nbJa: false } }, [["prognose", ["19121"]], ["!prognose", ["19124"]]])) },
    { id: "nbBestellt", rolle: "NB", wenn: "vomNb", titel: "Konfiguration beim MSB bestellen", hinweis: "Bestellt werden alle Messprodukte, die Markt- und Messlokation ab dem Termin brauchen.", optionen: [{ id: "senden", text: "Bestellung senden", nachrichten: ["17121"] }] },
    { id: "msbPruefen", rolle: "MSB", wenn: "vomNb", titel: "Bestellung des NB prüfen", auf: "17121", baeume: [{ ebd: "E_0526" }], optionen: msbOptionen("19120", "17118") },
    { id: "nbMitteilung", rolle: "NB", wenn: ["ueberNb", "vomNb", "!msbJa"], titel: "Mitteilung des MSB an den LF weiterleiten", optionen: [{ id: "senden", text: "Weiterleiten", nachrichten: ["21043"] }] },
    { id: "lfBestelltMsb", rolle: "LFN", wenn: "direkt", titel: "Konfiguration beim MSB bestellen", optionen: [{ id: "senden", text: "Bestellung senden", nachrichten: ["17123_2"] }] },
    { id: "msbPruefenLf", rolle: "MSB", wenn: "direkt", titel: "Bestellung des LF prüfen", auf: "17123_2", baeume: [{ ebd: "E_0533" }], optionen: msbOptionen("19124_2", "17118_2") },
    { id: "wPruefen", rolle: "WMSB", wenn: ["msbJa", "weiterer"], titel: "Bestellung des MSB prüfen", auf: ["17118", "17118_2"], baeume: [{ ebd: "E_0527" }], optionen:
      je({ id: "ja", text: "Einrichtung zusagen", codes: ["A03"], setzt: { wJa: true, wSchon: false } }, [["vomNb", ["19127"]], ["direkt", ["19127_2"]]]).concat(
      je({ id: "schon", text: "Zustand liegt schon vor", codes: ["A01"], setzt: { wJa: false, wSchon: true } }, [["vomNb", ["19127"]], ["direkt", ["19127_2"]]]),
      je({ id: "nein", text: "Bestellung ablehnen", codes: ["A02", "A99"], bemerkung: A99, setzt: { wJa: false, wSchon: false } }, [["vomNb", ["19127"]], ["direkt", ["19127_2"]]])) },
    { id: "wUmsetzen", rolle: "WMSB", wenn: ["msbJa", "weiterer", "wJa"], titel: "Konfiguration an der Messlokation einrichten", baeume: [{ ebd: "E_0528" }], optionen:
      je({ id: "ja", text: "Einrichtung bestätigen", codes: ["A02"], setzt: { wUmgesetzt: true } }, [["vomNb", ["21043_3"]], ["direkt", ["21043_6"]]]).concat(
      je({ id: "nein", text: "Fehlschlag melden", codes: ["A01", "A99"], bemerkung: A99, setzt: { wUmgesetzt: false } }, [["vomNb", ["21043_3"]], ["direkt", ["21043_6"]]])) },
    { id: "gesamt", rolle: "MSB", wenn: ["msbJa", "weitererOk"], titel: "Konfiguration einrichten und Gesamtvorgang bewerten", baeume: [{ ebd: "E_0529", wenn: "vomNb" }, { ebd: "E_0536", wenn: "direkt" }], optionen: [] },
    { id: "gesamtNein", rolle: "MSB", wenn: ["msbJa", "!weitererOk"], titel: "Gesamtvorgang ist gescheitert", hinweis: "Der weitere MSB hat seine Messlokation nicht eingerichtet. Damit entfällt die ganze Konfiguration (A01).", optionen: [["vomNb", ["21043_4", "21043_5"]], ["direkt", ["21043_7", "21043_8"]]].map(function (f, i) {
      return { id: "senden" + (i ? "2" : ""), text: "Fehlschlag melden", wenn: f[0], nachrichten: f[1], code: "A01", setzt: { gesamtJa: false } }; }) },
    { id: "nbAntwort", rolle: "NB", wenn: ["ueberNb", "msbJa"], titel: "Antwort des MSB an den LF weiterleiten", optionen: [{ id: "senden", text: "Weiterleiten", nachrichten: ["21043_2"] }] },
    { id: "wBeendet", rolle: "WMSB", wenn: ["danachWeiterer", "gesamtJa"], titel: "Beendigung beim MSB bestellen", hinweis: "Zum Beispiel, weil die Gerätetechnik die Zählzeit nicht mehr ermöglicht.", optionen: [{ id: "senden", text: "Bestellung senden", nachrichten: ["17118_3"] }] },
    { id: "endePruefen", rolle: "MSB", wenn: ["danachWeiterer", "gesamtJa"], titel: "Beendigung prüfen", auf: "17118_3", baeume: [{ ebd: "E_0539" }], optionen: [
      { id: "ja", text: "Bestätigen und die Beteiligten informieren", codes: ["A03"], nachrichten: ["19127_3", "21044", "17118_4"], setzt: { endeJa: true } }, { id: "nein", text: "Ablehnen", codes: ["A02", "A99"], nachrichten: ["19127_3"], bemerkung: A99, setzt: { endeJa: false } }] },
    { id: "wEndeAntwort", rolle: "WMSB", wenn: ["danachWeiterer", "endeJa"], titel: "Beendigung an der Messlokation prüfen", auf: "17118_4", baeume: [{ ebd: "E_0539" }], optionen: [
      { id: "ja", text: "Bestätigen", codes: ["A03"], nachrichten: ["19127_4"], setzt: { wEnde: true } }, { id: "nein", text: "Ablehnen", codes: ["A02", "A99"], nachrichten: ["19127_4"], bemerkung: A99, setzt: { wEnde: false } }] },
    { id: "msbBeendet", rolle: "MSB", wenn: ["danachMsb", "gesamtJa"], titel: "Konfiguration beenden", hinweis: "Zum Beispiel, weil der MSB den Messstellenbetrieb abgibt.", optionen: je({ id: "senden", text: "Beteiligte informieren", setzt: { endeJa: true } }, [["!weiterer", ["21044_2"]], ["weiterer", ["21044_2", "17129"]]]) },
    { id: "wBeendigungPruefen", rolle: "WMSB", wenn: ["danachMsb", "gesamtJa", "weiterer"], titel: "Beendigung an der Messlokation prüfen", auf: "17129", baeume: [{ ebd: "E_0539" }], optionen: [
      { id: "ja", text: "Bestätigen", codes: ["A03"], nachrichten: ["19131"], setzt: { wEnde: true } }, { id: "nein", text: "Ablehnen", codes: ["A02", "A99"], nachrichten: ["19131"], bemerkung: A99, setzt: { wEnde: false } }] }
  ];
  aufgaben.find(function (a) { return a.id === "gesamt"; }).optionen = [["ja", "Einrichtung bestätigen", ["A02"], true], ["nein", "Fehlschlag melden", ["A01", "A99"], false]].reduce(function (r, x) {
    return r.concat(je({ id: x[0], text: x[1], codes: x[2], bemerkung: A99, setzt: { gesamtJa: x[3] } }, [[["vomNb", "!weiterer"], ["21043_4"]], [["vomNb", "weiterer"], ["21043_4", "21043_5"]], [["direkt", "!weiterer"], ["21043_7"]], [["direkt", "weiterer"], ["21043_7", "21043_8"]]])); }, []);

  // ---- Nachrichten ----
  var AJT = "Einzelheiten zu einer Anpassung/Änderung", ZZ = "Zugeordnete Zählzeitdefinition", GID = "Sendungspositionseinzelheiten";
  var ordrsp = function (zeit, von, an, bezug) { return { format: "ORDRSP", von: von, an: an, zeit: zeit, bezug: bezug, bezugFeld: "RFF+ON", felder: [["AJT", "4465", "antwortcode", "", AJT], ["AJT", "1082", "ebd", "", AJT]], felderBei: [{ codes: ["A99"], felder: [["FTX+AAP", "4440", "bemerkung"]] }] }; };
  var orders = function (zeit, von, an, felder) { return { format: "ORDERS", von: von, an: an, zeit: zeit, felder: [["DTM+203", "2380", "beginn"]].concat(felder) }; };
  // Bestellung einer Zählzeit: Code der Zählzeitdefinition (Z39) oder keine Zählzeit (Z41)
  var zaehlzeit = [["LOC+172", "3225", "malo"], ["IMD", "7081", "imdArt", "", "Bestellung Zählzeitdefinition"], ["LIN+Z54", "1082", "=1"], ["PIA+5", "7140", "produktZz", "LIN+Z54"], ["CCI", "7059", "zzArt", "LIN+Z54", ZZ], ["CCI", "7037", "zzCode", "LIN+Z54", ZZ]];
  // Produkte der Messlokation; je Eintrag der Angabe eine Position
  var MELO = [["LIN+Z19", "1082", "melo"], ["PIA+5", "7140", "produkt", "LIN+Z19"], ["CAV+ZC9", "7110", "nein", "LIN+Z19"], ["CAV+Z88", "7110", "nein", "LIN+Z19"], ["CCI", "7059", "meloZz", "LIN+Z19", ZZ], ["CCI", "7037", "meloZzCode", "LIN+Z19", ZZ]];
  var weiter = function (zeit, von, an, tag, aus) { return Object.assign({ positionen: { aus: aus, felder: MELO } }, { format: "ORDERS", von: von, an: an, zeit: zeit, felder: [["DTM+203", "2380", tag], ["LOC+172", "3225", "melo2"], ["NAD+VY", "3039", "eigentuemer"], ["IMD+Z60", "7081", "imdWeg"]] }); };
  // Antwort auf die Bestellung (21043): Status, Codes und Entscheidungsbaum je Schritt
  var antwort = function (zeit, von, an, bezug, ebd, ja, nein) {
    return { format: "IFTSTA", von: von, an: an, zeit: zeit, bezug: bezug, bezugFeld: "RFF+AGI", felder: [["STS+Z21", "9013", "antwortcode"], ["STS+Z21", "1131", "=" + ebd], ["GID", "1496", "-", "STS+Z21", GID], ["FTX+ACB", "4440", "-", "STS+Z21"]],
      felderBei: [{ codes: ["A02"], felder: [["STS+Z21", "4405", "=" + ja], ["DTM+334", "2380", "beginn"]] }, { codes: ["A01", "A99"], felder: [["STS+Z21", "4405", "=" + nein], ["DTM+334", "2380", "heute"]] },
        { codes: ["A99"], felder: [["GID", "1496", "=1", "STS+Z21", GID], ["FTX+ACB", "4440", "bemerkung", "STS+Z21"]] }] }; };
  // Weiterleitung durch den NB mit Code und Text des MSB
  var weiterleitung = function (zeit, ebd) { return { format: "IFTSTA", von: "NB", an: "LFN", zeit: zeit, bezug: ["17120", "17123"], bezugFeld: "RFF+AGI", felder: [["STS+Z21", "9013", "msbCode"], ["STS+Z21", "1131", "=" + ebd], ["STS+Z21", "4405", "msbStatus"], ["DTM+334", "2380", "msbTag"], ["GID", "1496", "msbNr", "STS+Z21", GID], ["FTX+ACB", "4440", "msbText", "STS+Z21"]] }; };
  var beendet = function (zeit, bezug) { return { format: "IFTSTA", von: "MSB", an: "LFN", zeit: zeit, bezug: bezug, bezugFeld: "RFF+AGI", felder: [["DTM+334", "2380", "ende"]] }; };
  var nachrichten = {
    "17120": orders(["T", 0, "10:00"], "LFN", "NB", [["LOC+172", "3225", "malo"], ["LIN", "1082", "=1", "", "Positionsdaten"], ["CAV", "7111", "prognoseCode", "", "Prognosegrundlage"]]),
    "17123": orders(["T", 0, "10:00"], "LFN", "NB", zaehlzeit),
    "19121": ordrsp(["T", 1, "10:00"], "NB", "LFN", "17120"),
    "19124": ordrsp(["T", 1, "10:00"], "NB", "LFN", "17123"),
    "17121": { format: "ORDERS", von: "NB", an: "MSB", zeit: ["M", 0, "11:00"], felder: [["DTM+203", "2380", "beginn"], ["IMD+Z14", "7009", "=Z07"], ["LOC+172", "3225", "malo"]],
      positionen: { aus: "produkte", felder: [["LIN+Z54", "1082", "malo"], ["PIA+5", "7140", "produktMalo", "LIN+Z54"], ["PIA+5", "7143", "zweckNb", "LIN+Z54", "", 1], ["PIA+5", "7143", "zweckLf", "LIN+Z54", "", 2], ["PIA+5", "7143", "zweckUenb", "LIN+Z54", "", 3],
        ["CCI", "7059", "zzArtMalo", "LIN+Z54", ZZ], ["CCI", "7037", "zzCodeMalo", "LIN+Z54", ZZ], ["CAV", "7111", "altNb", "CCI+ZA8", "Verwendungszweck der Werte"], ["CAV", "7111", "altLf", "CCI+ZA7", "Verwendungszweck der Werte"], ["CCI+ZA9", "7037", "altUenbCci", "LIN+Z54"], ["CAV", "7111", "altUenb", "CCI+ZA9", "Verwendungszweck der Werte"],
        ["LIN+Z16", "1082", "tranche"], ["LIN+Z55", "1082", "nelo"]].concat(MELO, [["RFF+Z19", "1154", "meloId", "LIN+Z19"]]) } },
    "19120": ordrsp(["M", 1, "10:00"], "MSB", "NB", "17121"),
    "17118": weiter(["M", 1, "10:05"], "MSB", "WMSB", "beginn", "produkteWeiter"),
    "21043": Object.assign(weiterleitung(["M", 1, "14:00"], "E_0526")),
    "19127": ordrsp(["M", 2, "10:00"], "WMSB", "MSB", "17118"),
    "21043_3": antwort(["S", 0, "15:00"], "WMSB", "MSB", "17118", "E_0528", "Z43", "Z32"),
    "21043_4": antwort(["S", 1, "10:00"], "MSB", "NB", "17121", "E_0529", "Z43", "Z32"),
    "21043_5": antwort(["S", 1, "10:05"], "MSB", "WMSB", "17118", "E_0529", "Z14", "Z13"),
    "21043_2": weiterleitung(["S", 2, "10:00"], "E_0529"),
    "17123_2": orders(["M", 0, "10:00"], "LFN", "MSB", zaehlzeit),
    "19124_2": ordrsp(["M", 1, "10:00"], "MSB", "LFN", "17123_2"),
    "17118_2": weiter(["M", 1, "10:05"], "MSB", "WMSB", "beginn", "produkteWeiter"),
    "19127_2": ordrsp(["M", 2, "10:00"], "WMSB", "MSB", "17118_2"),
    "21043_6": antwort(["S", 0, "15:00"], "WMSB", "MSB", "17118_2", "E_0528", "Z43", "Z32"),
    "21043_7": antwort(["S", 1, "10:00"], "MSB", "LFN", "17123_2", "E_0536", "Z43", "Z32"),
    "21043_8": antwort(["S", 1, "10:05"], "MSB", "WMSB", "17118_2", "E_0536", "Z14", "Z13"),
    "17118_3": weiter(["E", -8, "10:00"], "WMSB", "MSB", "ende", "produkteDanach"),
    "19127_3": ordrsp(["E", -7, "10:00"], "MSB", "WMSB", "17118_3"),
    "21044": beendet(["E", -7, "10:05"], "17123_2"),
    "17118_4": weiter(["E", -7, "10:10"], "MSB", "WMSB", "ende", "produkteDanach"),
    "19127_4": ordrsp(["E", -6, "10:00"], "WMSB", "MSB", "17118_4"),
    "21044_2": beendet(["E", -8, "10:00"], "17123_2"),
    "17129": { format: "ORDERS", von: "MSB", an: "WMSB", zeit: ["E", -8, "10:05"], felder: [["DTM+203", "2380", "ende"], ["RFF+Z42", "1154", "antwortNr"], ["RFF+Z43", "1154", "=1"]] },
    "19131": ordrsp(["E", -7, "10:00"], "WMSB", "MSB", "17129")
  };

  // ---- Messprodukte ----
  // Produkte der Markt- und Messlokation nach dem Mindestumfang der Codeliste (Kap. 5.1): [Code, Zählzeit wählbar, Zweck NB, LF, ÜNB,
  // Zwecke vor dem 01.10.2026 für NB, LF und ÜNB]
  var MONAT = "9991000000060", LASTGANG = "9991000000078", SPITZE = "9991000000086", JAHR = "9991000000044";
  var NUTZUNG = ["V01", "V02", "V15", ["Z84"], ["Z47", "Z84"], null], BILANZ = ["V03", "V04", "V16", ["Z84", "Z85"], ["Z47", "Z84", "Z85"], ["ZB5"]], PROFIL = ["V05", "V06", "V15", ["Z84", "Z86"], ["Z47", "Z84", "Z86"], null];
  var produktliste = function (ims, werte) {
    if (werte) return ims ? { malo: [[MONAT, true].concat(NUTZUNG), [LASTGANG, false].concat(BILANZ), [SPITZE, false].concat(NUTZUNG)], melo: [["9991000000193", true], ["9991000000218", false]] } : { malo: [[LASTGANG, false].concat(BILANZ)], melo: [["9991000000218", false]] };
    return ims ? { malo: [[MONAT, true].concat(PROFIL)], melo: [["9991000000193", true]] } : { malo: [[JAHR, true].concat(PROFIL)], melo: [["9991000000151", true]] };
  };
  // Zuordnung der Zählzeit zu einem Produkt; `code` null: ohne Zählzeit
  var zuordnung = function (waehlbar, code) { return waehlbar ? code ? { art: "Z39", code: code } : { art: "Z41" } : { art: null }; };
  var meloPosition = function (nr, p, code, id) { var z = zuordnung(p[1], code), r = { melo: String(nr), produkt: p[0], nein: "Z07", meloZz: z.art, meloZzCode: z.code }; if (id) r.meloId = id; return r; };
  var OHNE_MELO = { melo: null, produkt: null, nein: null, meloZz: null };
  var ueberNb = function (l) { return l.vorgang === "prognose" || l.vorgang === "nbzeit"; }, direkt = function (l) { return l.vorgang === "lfzeit" || l.vorgang === "lfzeitWeg"; }, mitPrognose = function (l) { return l.vorgang === "prognose" || l.vorgang === "nbselbst"; };
  var mitIms = function (l) { return !!l.ims; }, mitWeiterem = function (l) { return !!l.weiterer || folge(l) === "weiterer"; }, folge = function (l) { return l.vorgang === "lfzeit" ? l.danach : ""; };
  // Vorlauf der ersten Bestellung in Werktagen vor dem Beginn: [frühestens, spätestens]
  var vorlauf = function (l) { return l.vorgang === "prognose" ? [22, 12] : l.vorgang === "nbselbst" ? [21, 11] : direkt(l) ? [16, 6] : l.ims ? [17, 7] : [42, 32]; };
  var zuerst = function (l) { return ueberNb(l) ? "N1" : direkt(l) ? "L4" : "M4"; };

  var opt = function (wenn) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: [].slice.call(arguments, 1) }] }; };
  var alt = function () { return { art: "alt", zweige: [].slice.call(arguments).map(function (z) { return { wenn: z[0], inhalt: z.slice(1) }; }) }; };
  var diagramm = function (wer) { return { rollen: [wer, "MSB", "WMSB"], start: ["1"], antwort: ["2"], inhalt: [
    alt(["bei einer kostenpflichtigen Konfiguration aus dem Preisblatt A", "1", "2", opt("wenn das Angebot angenommen wird", "3")], ["bei einer nicht kostenpflichtigen Konfiguration", "4"]), "5",
    opt("wenn die Einrichtung grundsätzlich möglich ist", opt("wenn Lokationen des weiteren MSB betroffen sind", "6", "7", opt("wenn die Einrichtung grundsätzlich möglich ist", "8")), "9",
      opt("wenn Lokationen des weiteren MSB betroffen sind", "10", opt("im Erfolgsfall, wenn sich Stammdaten ändern", "11"))),
    opt("wenn sich Stammdaten ändern", "12"), opt("bei einer kostenpflichtigen Konfiguration", "13")] }; };
  return {
    id: "konfigurationen",
    titel: "Konfiguration bestellen Strom",
    umfang: "Messprodukte und Zählzeiten einer verbrauchenden Marktlokation: Bilanzierungsverfahren, Zählzeit des NB oder LF, Einbindung eines weiteren MSB und Beendigung",
    seite: L.seite,
    kurz: { LFN: "LF", WMSB: "weiterer MSB" },
    rollen: { LFN: "Lieferant des Kunden", NB: "Netzbetreiber", MSB: "Messstellenbetreiber der Marktlokation", WMSB: "Messstellenbetreiber einer weiteren Messlokation" },
    ohneRolle: { WMSB: { wenn: "!weiterer", text: "Der MSB der Marktlokation betreibt alle Messlokationen. Einen weiteren MSB gibt es nur, wenn der Haken dazu in der Ausgangslage gesetzt ist." },
      NB: { wenn: "direkt", text: "Die Zählzeit des LF bestellt der LF direkt beim MSB, der NB ist nicht beteiligt." },
      LFN: { wenn: "nbselbst", text: "Hier bestellt der NB von sich aus. Der LF erfährt von der Änderung über die Abrechnungsdaten zur Bilanzkreisabrechnung." } },
    faelle: [{ id: "prognose", text: "Bilanzierungsverfahren ändern" }, { id: "nbzeit", text: "Zählzeit des NB" }, { id: "nbselbst", text: "NB bestellt selbst" }, { id: "lfzeit", text: "Zählzeit des LF" }, { id: "lfzeitWeg", text: "Zählzeit des LF abbestellen" }, { id: "msbEnde", text: "MSB beendet Zählzeit" }, { id: "weitererEnde", text: "Weiterer MSB beendet Zählzeit" }],
    lage: {
      termine: function (beginn, F, fall) {
        var vorgang = fall === "msbEnde" || fall === "weitererEnde" ? "lfzeit" : fall || "prognose", l = { vorgang: vorgang, ims: vorgang !== "prognose" && vorgang !== "nbzeit" };
        return Object.assign(l, { auftrag: F.werktag(beginn, -vorlauf(l)[1] - 4), ende: F.plusTage(beginn.slice(0, 8) + "28", 4).slice(0, 8) + "01", ziel: "Z39", zaehlzeit: "T01", eintarif: false,
          weiterer: fall !== "nbzeit" && fall !== "lfzeitWeg", danach: fall === "msbEnde" ? "msb" : fall === "weitererEnde" ? "weiterer" : "nichts", WMSB: "9900000000606", melo2: "DE0001454576800000000000000003055" });
      },
      merkmale: function (l, F) {
        var v = vorlauf(l);
        return { prognose: mitPrognose(l), ueberNb: ueberNb(l), direkt: direkt(l), nbselbst: l.vorgang === "nbselbst", ims: mitIms(l), imsFuerLf: !direkt(l) || mitIms(l), profil: l.ziel === "Z38", eintarif: l.vorgang === "nbzeit" && !!l.eintarif, weiterer: mitWeiterem(l),
          danachMsb: folge(l) === "msb", danachWeiterer: folge(l) === "weiterer", imVorlauf: l.auftrag >= F.werktag(l.beginn, -v[0]) && l.auftrag <= F.werktag(l.beginn, -v[1]) };
      },
      // T = Bestellung beim NB, M = Bestellung beim MSB, S = Antwort des weiteren MSB, E = Ende des Wirkungszeitraums
      anker: function (l, F) { var M = ueberNb(l) ? F.werktag(l.auftrag, 1) : l.auftrag, S = F.werktag(l.beginn, mitPrognose(l) ? -10 : -5), frueh = F.werktag(M, 3); return { T: l.auftrag, M: M, S: S > frueh ? S : frueh, E: l.ende }; },
      frist: function (l, F, aktion) {
        var k = aktion.teil + aktion.nr, v = vorlauf(l), p = mitPrognose(l) ? 5 : 0, bis = function (n) { return { art: "ÜT", bis: F.werktag(l.beginn, -n) }; };
        if (k === zuerst(l)) return { art: "ÜT", von: F.werktag(l.beginn, -v[0]), bis: F.werktag(l.beginn, -v[1]) };
        if (k === "M4") return { art: "ÜT", bis: F.werktag(l.auftrag, 1) };
        if (k === "M8" || k === "L8") return bis(3 + p);
        if (k === "M9" || k === "L9") return bis(2 + p);
        if (k === "N5") return bis(1 + p);
        if (k === "W1") return { art: "ÜT", von: F.werktag(l.ende, -14), bis: F.werktag(l.ende, -4) };
        if (k === "E2") return { art: "ÜT", von: F.werktag(l.ende, -13), bis: F.werktag(l.ende, -3) };
        return null;
      },
      werte: function (l, alle, F, nachrichten) {
        var alt = l.stand < "202610", abbestellt = l.vorgang === "lfzeitWeg", liste = produktliste(mitIms(l), mitPrognose(l) && l.ziel === "Z39"), code = mitPrognose(l) || l.eintarif && l.vorgang === "nbzeit" ? null : l.zaehlzeit;
        var gesendet = function (pid) { return nachrichten.find(function (n) { return n.pid === pid; }) || {}; }, nr = 0, positionen = [];
        liste.malo.forEach(function (p) {
          var z = zuordnung(p[1], code), e = Object.assign({ malo: String(++nr), produktMalo: p[0], zzArtMalo: z.art, zzCodeMalo: z.code, tranche: null, nelo: null }, OHNE_MELO);
          if (!alt) Object.assign(e, { zweckNb: p[2], zweckLf: p[3], zweckUenb: p[4] });
          else Object.assign(e, { altNb: p[5][0], altLf: p[6][0], altUenb: p[7] ? p[7][0] : null, altUenbCci: p[7] ? "ZA9" : null, mehr: [["CCI+ZA8", p[5]], ["CCI+ZA7", p[6]]].map(function (x) {
            return { gruppe: "CAV+" + x[1][0], unter: x[0], saetze: x[1].slice(1).map(function (c) { return [["CAV", "7111", "=" + c, x[0], "Verwendungszweck der Werte"]]; }) }; }) });
          positionen.push(e);
        });
        var alleMelo = [l.melo].concat(mitWeiterem(l) ? [l.melo2] : []);
        alleMelo.forEach(function (id) { liste.melo.forEach(function (p) { positionen.push(Object.assign(meloPosition(++nr, p, code, id), { malo: null, produktMalo: null, zzArtMalo: null, tranche: null, nelo: null }, alt ? { altNb: null, altLf: null, altUenb: null, altUenbCci: null } : {})); }); });
        var weiter = function (c) { return liste.melo.map(function (p, i) { return meloPosition(i + 1, p, c); }); };
        // Weiterleitung an den LF: Code und Begründung des MSB
        var ergebnis = gesendet("21043_4"), mitteilung = ergebnis.pid ? ergebnis : gesendet("19120"), gut = !!ergebnis.pid && ergebnis.code === "A02", sonst = mitteilung.code === "A99";
        return { beginn: F.datum(l.beginn), ende: F.datum(l.ende), heute: F.datum(l.heute), melo2: l.melo2, WMSB: l.WMSB, eigentuemer: direkt(l) ? l.LFN : l.NB, prognoseCode: l.ziel === "Z39" ? "Z39" : "Z38",
          imdArt: abbestellt ? "Z60" : "Z55", imdWeg: abbestellt ? "Z60" : null, produktZz: direkt(l) ? "9991000001498" : mitIms(l) ? MONAT : JAHR, zzArt: code ? "Z39" : "Z41", zzCode: code || "",
          produkte: positionen, produkteWeiter: abbestellt ? [OHNE_MELO] : weiter(code), produkteDanach: weiter(null),
          msbCode: mitteilung.code, msbStatus: ergebnis.pid ? gut ? "Z43" : "Z32" : mitteilung.code === "A01" ? "Z44" : "Z32", msbTag: F.datum(gut ? l.beginn : l.heute), msbNr: sonst ? "1" : null, msbText: sonst ? alle.bemerkung : null,
          antwortNr: (gesendet("21043_6").pid ? gesendet("21043_6") : gesendet("21043_8")).nummer };
      },
      angaben: function (l) {
        var w = mitWeiterem(l), danach = folge(l), e = danach === "msb" || danach === "weiterer";
        return { rollen: (direkt(l) ? ["LFN", "MSB"] : ueberNb(l) ? ["LFN", "NB", "MSB"] : ["NB", "MSB"]).concat(w ? ["WMSB"] : []), verschieden: [["LFN", "NB"], ["LFN", "MSB"]].concat(w ? [["MSB", "WMSB"]] : []), bilanzkreise: [], anker: (ueberNb(l) ? ["T"] : []).concat(["M", "S"], e ? ["E"] : []),
          termine: [["auftrag", "Bestellung"], ["beginn", "Beginn des Wirkungszeitraums"]].concat(e ? [["ende", "Ende des Wirkungszeitraums"]] : []) };
      },
      einwaende: function (l, feld, F) {
        feld("auftrag", l.auftrag < l.beginn, "Die Bestellung muss vor dem Beginn des Wirkungszeitraums liegen.");   // Falsche Vorläufe lehnen NB und MSB ab
        if (mitWeiterem(l)) feld("melo2", /^DE[0-9A-Z]{31}$/.test(l.melo2) && l.melo2 !== l.melo, "Die Messlokation des weiteren MSB braucht eine eigene ID mit 33 Zeichen, die mit DE beginnt.");
        if (l.vorgang === "nbzeit" && !l.eintarif || direkt(l)) feld("zaehlzeit", /^[0-9A-Z]{3}$/.test(l.zaehlzeit), "Der Code der Zählzeitdefinition hat drei Zeichen, Ziffern oder Großbuchstaben.");
        if (folge(l) === "msb" || folge(l) === "weiterer") feld("ende", l.ende > F.werktag(l.beginn, 8), "Das Ende muss mehr als 8 Werktage nach dem Beginn liegen, damit die Beendigung in den Wirkungszeitraum fällt.");
      },
      kurz: function (l, F) { return { prognose: "Bilanzierungsverfahren", nbselbst: "Bilanzierungsverfahren, NB bestellt selbst", nbzeit: l.eintarif ? "Rückkehr zur Eintariflogik" : "Zählzeit des NB", lfzeit: "Zählzeit des LF", lfzeitWeg: "Zählzeit des LF abbestellen" }[l.vorgang] + (mitPrognose(l) ? l.ziel === "Z39" ? " auf Werte" : " auf Profile" : "") + " ab " + F.datumMitTag(l.beginn) + (mitWeiterem(l) ? ", mit weiterem MSB" : ""); },
      felder: [
        ["Bestellung"], ["stand", "Formatstand"], ["vorgang", "Vorgang", "breit"], ["auftrag", "Bestellung am"], ["beginn", "Beginn des Wirkungszeitraums"], ["ziel", "Neue Prognosegrundlage"], ["zaehlzeit", "Code der Zählzeitdefinition"], ["eintarif", "Rückkehr zur Eintariflogik, ohne Zählzeit"], ["ims", "Alle Messlokationen haben ein intelligentes Messsystem"],
        ["weiterer", "Eine weitere Messlokation hat einen anderen MSB"], ["danach", "Nach der Einrichtung", "breit"], ["ende", "Ende des Wirkungszeitraums"],
        ["Marktpartner (MP-ID)"], ["LFN", "LF"], ["NB", "NB"], ["MSB", "MSB"], ["WMSB", "weiterer MSB"],
        ["Lokationen"], ["malo", "Marktlokation"], ["melo", "Messlokation des MSB"], ["melo2", "Messlokation des weiteren MSB"]],
      schalter: { eintarif: [], ims: [], weiterer: ["WMSB", "melo2"] },
      auswahl: { vorgang: [["prognose", "LF bestellt die Änderung des Bilanzierungsverfahrens beim NB (17120)", ["ziel"]], ["nbzeit", "LF bestellt eine Zählzeit des NB beim NB (17123)", ["zaehlzeit", "eintarif"]], ["nbselbst", "NB ändert das Bilanzierungsverfahren von sich aus (17121)", ["ziel"]], ["lfzeit", "LF bestellt eine eigene Zählzeit beim MSB (17123)", ["zaehlzeit", "danach"]], ["lfzeitWeg", "LF bestellt seine Zählzeit beim MSB ab (17123)", ["zaehlzeit"]]],
        ziel: [["Z39", "Prognose auf Basis von Werten", []], ["Z38", "Prognose auf Basis von Profilen", []]],
        danach: [["nichts", "Die Zählzeit bleibt bestehen", []], ["msb", "Der MSB beendet sie später (21044)", ["ende"]], ["weiterer", "Der weitere MSB bestellt später die Beendigung (17118)", ["ende", "WMSB", "melo2"]]] }
    },
    start: {},
    abgeleitet: {
      vomNb: ["nbselbst", ["ueberNb", "nbJa"]],
      eingerichtet: [["msbJa", "gesamtJa"]],
      weitererOk: ["!weiterer", "wSchon", ["wJa", "wUmgesetzt"]]
    },
    reihenfolge: [["ueberNb", ["N", "M"]], ["nbselbst", ["M"]], ["danachMsb", ["L", "E"]], ["danachWeiterer", ["L", "W"]], ["direkt", ["L"]]],
    weichen: { nbMitteilung: [["msbSchon", "Zustand liegt schon vor", "MSB hat abgelehnt"]], nbAntwort: [["gesamtJa", "MSB hat bestätigt", "Einrichtung ist gescheitert"]] },
    schluss: [
      { wenn: "!nbJa", titel: "Der NB hat die Bestellung abgelehnt", text: "Die bisherige Konfiguration bleibt. Der LF kann den Grund beheben und neu bestellen." },
      { wenn: "msbSchon", gut: true, titel: "Der bestellte Zustand liegt schon vor", text: "Es ändert sich nichts." },
      { wenn: "!msbJa", titel: "Der MSB hat die Bestellung abgelehnt", text: "Die bisherige Konfiguration bleibt bestehen." },
      { wenn: "!gesamtJa", titel: "Die Einrichtung ist gescheitert", text: "Alle beteiligten MSB stellen den Zustand vor der Bestellung wieder her." },
      { wenn: "!endeJa", titel: "Der MSB hat die Beendigung abgelehnt", text: "Die Zählzeit des LF bleibt eingerichtet." },
      { wenn: ["endeJa", "~wEnde"], gut: true, titel: "Die Zählzeit des LF endet", text: "Danach gelten die Messprodukte ohne Zählzeit weiter. Geänderte Stammdaten schicken die MSB zum Ende des Wirkungszeitraums." },
      { wenn: "endeJa", gut: true, titel: "Die Zählzeit des LF endet", text: "Danach gelten die Messprodukte ohne Zählzeit weiter. Geänderte Stammdaten schicken die MSB zum Ende des Wirkungszeitraums." },
      { gut: true, titel: "Die Konfiguration ist eingerichtet", text: "Sie wirkt ab dem bestellten Beginn. Geänderte Stamm- und Abrechnungsdaten schicken MSB und NB getrennt." }],
    hauptteil: "M",
    teile: [
      { id: "N", titel: "LF an NB", quelle: "GPKE Teil 3, Kap. 1.3.2.2", diagramm: { rollen: ["LFN", "NB"], start: [], antwort: [], inhalt: ["1", "2", opt("wenn die Einrichtung grundsätzlich möglich ist", "3", alt(["wenn der Zustand schon vorliegt oder der MSB abgelehnt hat", "4"],
        ["sonst", "5", opt("bei Bestätigung", opt("wenn sich Daten zur Netznutzungsabrechnung ändern", "6"), opt("wenn sich Daten zur Bilanzkreisabrechnung ändern", "7"), opt("wenn sich Stammdaten ändern", "8"))]))] } },
      { id: "M", titel: "NB an MSB", quelle: "GPKE Teil 3, Kap. 1.3.3.2", diagramm: diagramm("NB") },
      { id: "L", titel: "LF an MSB", quelle: "GPKE Teil 3, Kap. 1.3.3.3", diagramm: diagramm("LFN") },
      { id: "W", titel: "Beendigung durch weiteren MSB", quelle: "GPKE Teil 3, Kap. 1.3.5.4", diagramm: { rollen: ["WMSB", "MSB", "NB", "LFN"], start: [], antwort: [], inhalt: ["1", "2", opt("bei Bestätigung", alt(["wenn der NB die Konfiguration bestellt hat", "3"], ["sonst", "4"]), "5", "6", opt("wenn sich Stammdaten ändern", "7"), opt("wenn sich Stammdaten ändern", "8"))] } },
      { id: "E", titel: "Beendigung durch MSB", quelle: "GPKE Teil 3, Kap. 1.3.6.2", diagramm: { rollen: ["MSB", "NB", "LFN", "WMSB"], stellen: [112, 310, 480, 595], start: [], antwort: [], inhalt: [alt(["wenn der NB die Konfiguration bestellt hat", "1"], ["sonst", "2"]), opt("wenn Lokationen des weiteren MSB betroffen sind", "3", "4", opt("wenn sich Stammdaten ändern", "5")), opt("wenn sich Stammdaten ändern", "6")] } }],
    aktionen: aktionen,
    ebd: {
      E_0523: { fest: { "10": [false, "Kostenpflichtige Konfigurationen bestellt der LF direkt beim MSB."], "20": ["prognose", "Steht in der Bestellung."], "30": [true, "Steht in der Bestellung."], "50": ["imVorlauf", "Ergibt sich aus Eingang und Beginn des Wirkungszeitraums."], "60": [true, "Steht in den Stammdaten."], "80": ["profil", "Steht in der Bestellung."], "110": ["ims", "Steht in den Stammdaten."],
        "140": [true, "Steht in den Stammdaten."], "150": ["eintarif", "Steht in der Bestellung."], "210": ["imVorlauf", "Ergibt sich aus Eingang und Beginn des Wirkungszeitraums."] },
        normal: { "40": true, "70": true, "90": false, "100": true, "130": false, "160": true, "170": true, "180": true, "190": false, "200": true, "220": false } },
      E_0526: { fest: { "20": [true, "Es gibt kein Angebot zu dieser Bestellung."], "25": ["imVorlauf", "Ergibt sich aus Eingang und Beginn des Wirkungszeitraums."] }, normal: { "10": false, "70": true, "80": false, "90": false } },
      E_0533: { fest: { "20": [true, "Es gibt kein Angebot zu dieser Bestellung."], "25": ["imVorlauf", "Ergibt sich aus Eingang und Beginn des Wirkungszeitraums."] }, normal: { "10": false, "70": "imsFuerLf", "80": false, "90": false } },
      E_0527: { fest: {}, normal: { "10": false, "20": true, "30": false } },
      E_0528: { fest: {}, normal: { "10": true, "20": false } },
      E_0529: { fest: {}, normal: { "10": true, "20": false } },
      E_0536: { fest: {}, normal: { "10": true, "20": false } },
      E_0539: { fest: { "15": [true, "Ergibt sich aus Eingang und Ende des Wirkungszeitraums."], "20": [false, "Die Zählzeit ist nicht kostenpflichtig."] }, normal: { "30": true, "40": false } }
    },
    wege: [
      { id: "ueblich", text: "Üblicher Weg", wahl: {} },
      { id: "nbNein", text: "NB lehnt ab", wenn: "ueberNb", wahl: { nbPruefen: { option: "nein", antworten: { E_0523: { "70": false, "200": false } } } } },
      { id: "schon", text: "Zustand liegt schon vor", wahl: { msbPruefen: { option: "schon", antworten: { E_0526: { "10": true } } }, msbPruefenLf: { option: "schon", antworten: { E_0533: { "10": true } } } } },
      { id: "msbNein", text: "Gerätetechnik reicht nicht", wahl: { msbPruefen: { option: "nein", antworten: { E_0526: { "10": false, "70": false } } }, msbPruefenLf: { option: "nein", antworten: { E_0533: { "10": false, "70": false } } } } },
      { id: "scheitert", text: "Weiterer MSB scheitert", wenn: "weiterer", wahl: { wUmsetzen: { option: "nein", antworten: { E_0528: { "10": false } } } } }
    ],
    aufgaben: aufgaben,
    nachrichten: nachrichten,
    namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufKonfigurationen);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufKonfigurationen;
