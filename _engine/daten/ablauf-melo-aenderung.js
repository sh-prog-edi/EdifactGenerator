// ablauf-melo-aenderung.js - Ablauf „Messlokationsänderung Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau und
// Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: WiM Strom Teil 1 (BK6-24-174), Kap. 3.3 Messlokationsänderung bei kME, mME
// inkl. iMS-Einbau, Erweiterung und Parametrierung.
//
// NB oder LF beauftragen den MSB, die Technik an einer Lokation zu ändern, der MSB bleibt derselbe. Beide Sequenzdiagramme sind gleich
// aufgebaut und unterscheiden sich im Entscheidungsbaum (E_0249, E_0250) und in der Meldung über das Scheitern (21027, 21025).
// `umfang` nennt die bestellten Produkte der Codeliste der Konfigurationen, Kap. 7. `spaeter`: Der MSB bestätigt den
// nächstmöglichen statt den gewünschten Termin.
var ablaufMeloAenderung = (function (L, M) {
  "use strict";
  // [Ebene, Produkt-Codes, bestellbar durch den LF]
  var UMFANG = { ims: ["melo", ["9991000002305"], true], rlm: ["melo", ["9991000002313"], true], imsErsatz: ["melo", ["9991000002305", "9991000002313"]], rlmWandler: ["melo", ["9991000002313", "9991000002321"]], imsEnergie: ["melo", ["9991000002305", "9991000002339"]],
    vergleich: ["melo", ["9991000002347"]], messebene: ["melo", ["9991000002355"]], steuerbox: ["sr", ["9991000002363"]], tr: ["sr", ["9991000002371"]], steuerboxNelo: ["nelo", ["9991000002389"]] };
  var vomLf = function (l) { return l.besteller === "LFN"; }, ebene = function (l) { return UMFANG[l.umfang][0]; }, termin = function (l) { return l.spaeter ? l.moeglich : l.beginn; };

  // ---- Je Besteller ein Sequenzdiagramm: wer, Kürzel des Abschnitts, Zusatz der Prüf-IDs, Prüfung, Scheitern, Bedingung ----
  function seite(wer, teil, z, ebd, scheitern, wenn) {
    var name = wer === "NB" ? "NB" : "LF", ANDERER = [wer === "NB" ? "vomLf" : "!vomLf", wer === "NB" ? "Hier beauftragt der LF die Änderung." : "Hier beauftragt der NB die Änderung."], NEIN = ["abgelehnt", "Der MSB hat den Auftrag abgelehnt."];
    var aktion = function (nr, titel, von, an, pids, bedingung, ohne, mehr) { return Object.assign({ teil: teil, nr: nr, titel: titel, von: von, an: an, pids: pids, wenn: bedingung, ohne: ohne }, mehr); };
    var pid = function (p) { return p + z; };
    var ablehnung = { code: wer === "NB" ? ["A01"] : ["A01", "A03", "A04"] };
    return {
      aktionen: [
        aktion("1", "Beauftragung Änderung", wer, "MSB", [pid("17011")], wenn, ANDERER[1], { hinweis: "Mit den gewünschten Produkten und dem gewünschten Termin. " + (wer === "NB" ? "Der NB muss dazu gesetzlich oder durch eine Vereinbarung berechtigt sein." : "Ist der LF im Umsetzungszeitraum nicht zugeordnet, braucht er eine Vollmacht des Kunden. Kontaktdaten des Kunden kann er mitschicken, hier fehlen sie.") }),
        aktion("2", "Antwort", "MSB", wer, [pid("19005"), pid("19006")], wenn, ANDERER[1], { frist: { art: "ÜT", nach: pid("17011"), wt: 10 }, hinweis: "Geht es zum gewünschten Termin nicht, nennt der MSB in der Bestätigung den nächstmöglichen." }),
        aktion("3", "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", "MSB", undefined, [], [wenn, "umgesetzt"], [ANDERER, NEIN, "Die Änderung ist gescheitert, die Stammdaten bleiben."], { anText: "alle Berechtigten", ref: true, fristText: "spätestens 3. Werktag nach der Änderung", hinweis: "Mit der neuen Technik. Steht in der Kette „Stammdatenänderung Strom“." }),
        aktion("4", "ref Aufbereitung und Übermittlung von Werten vom MSB der Messlokation", "MSB", undefined, [], [wenn, "umgesetzt"], [ANDERER, NEIN, "Die Änderung ist gescheitert."], { anText: "MSB der Marktlokation", ref: true, hinweis: "Nur wenn durch die Änderung Werte zu übermitteln sind. Eine eigene Beauftragung braucht es dafür nicht." }),
        aktion("5", "Scheitern der Änderung", "MSB", wer, [pid(scheitern)], [wenn, "gescheitert"], [ANDERER, NEIN, "Die Änderung ist durchgeführt."])],
      aufgaben: [
        { id: "beauftragen" + teil, rolle: wer, wenn: wenn, titel: "Änderung an der Lokation beauftragen", hinweis: "Zählzeiten und das Bilanzierungsverfahren bestellt der " + name + " über die Kette „Konfigurationen Strom“, hier geht es um die Technik.", optionen: [{ id: "senden", text: "Auftrag senden", nachrichten: [pid("17011")] }] },
        { id: "pruefen" + teil, rolle: "MSB", wenn: wenn, titel: "Auftrag prüfen", auf: pid("17011"), baeume: [{ ebd: ebd }], hinweis: "Die WiM nennt weitere Ablehnungsgründe, etwa zwingende technische Gründe. Der Entscheidungsbaum hat dafür keinen Code.", optionen: [
          { id: "ja", text: "Zum gewünschten Termin bestätigen", codes: ["A02"], nachrichten: [pid("19005")], setzt: { abgelehnt: false, spaeter: false } },
          { id: "spaeter", text: "Zum nächstmöglichen Termin bestätigen", codes: ["A02"], nachrichten: [pid("19005")], angaben: { spaeter: true }, setzt: { abgelehnt: false, spaeter: true } },
          { id: "nein", text: "Ablehnen", codes: ablehnung.code, nachrichten: [pid("19006")], setzt: { abgelehnt: true, umgesetzt: false } }] },
        { id: "durchfuehren" + teil, rolle: "MSB", wenn: [wenn, "!abgelehnt"], titel: "Änderung vor Ort durchführen", baeume: [{ ebd: "E_0286" }], hinweis: "Scheitert der bestätigte Termin, hat der MSB drei Werktage für die Meldung.", optionen: [
          { id: "ja", text: "Änderung ist durchgeführt", codes: [""], nachrichten: [], setzt: { umgesetzt: true } },
          { id: "nein", text: "Dem " + name + " das Scheitern melden", codes: ["A01", "A02", "A03", "A99"], nachrichten: [pid(scheitern)], bemerkung: { A99: "Der Zählerschrank entspricht nicht den Anforderungen, der Kunde lässt ihn umbauen." }, setzt: { umgesetzt: false } }] }],
      nachrichten: nachrichten(wer, z, scheitern)
    };
  }

  // ---- Nachrichten ----
  function nachrichten(wer, z, scheitern) {
    var ORT = ["LOC+172", "3225", "lokation"], ordrsp = { format: "ORDRSP", von: "MSB", an: wer, zeit: ["B", 5, "10:00"], bezug: "17011" + z, bezugFeld: "RFF+ON", felder: [["BGM+Z12", "1001", "=Z12"]].concat(M.ajt()) }, r = {};
    var produkt = function (qualifier, art, lokation) { return [["LIN", "1082", "nr" + art, "", "Erforderliches Produkt der " + lokation], ["PIA+5", "7140", "produkt" + art, "", "Erforderliches Produkt der " + lokation]]; };
    r["17011" + z] = { format: "ORDERS", von: wer, an: "MSB", zeit: ["B", 0, "10:00"], felder: [["BGM+Z12", "1001", "=Z12"], ["DTM+203", "2380", "wunsch"], ORT],
      felderBei: [{ wenn: "weitereEnergie", felder: [["RFF+Z18", "1154", "malo"], ["NAD+DEB", "3039", "MSBM"]] }, { wenn: "anschlussTr", felder: [["RFF+Z37", "1154", "tr"]] }],
      positionen: { aus: "produkte", felder: produkt("Z19", "Melo", "Messlokation").concat(produkt("Z55", "Nelo", "Netzlokation"), produkt("Z56", "Sr", "Steuerbaren Ressource")) } };
    r["19005" + z] = Object.assign({}, ordrsp, { felder: ordrsp.felder.concat([["DTM+203", "2380", "bestaetigt"]]) });
    r["19006" + z] = Object.assign({}, ordrsp, { felder: ordrsp.felder.concat([["DTM+203", "2380", "wunsch"]]) });
    r[scheitern + z] = { format: "IFTSTA", von: "MSB", an: wer, zeit: ["T", 1, "10:00"], felder: [ORT, ["STS+Z15", "9013", "antwortcode"], ["STS+Z15", "1131", "=E_0286"]],
      felderBei: [{ codes: ["A99"], felder: [["GID", "1496", "=1", "", "Sendungspositionseinzelheiten"], ["FTX+ACB", "4440", "bemerkung"]] }] };
    return r;
  }

  var N = seite("NB", "N", "", "E_0249", "21027", "!vomLf"), F = seite("LFN", "L", "_L", "E_0250", "21025", "vomLf");
  var opt = function (wenn, inhalt) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: inhalt }] }; };
  var diagramm = function (wer) { return { rollen: [wer, "MSB"], start: ["1"], antwort: ["2"], inhalt: ["1", "2", opt("wenn Beauftragung durch MSB bestätigt wurde", [
    { art: "alt", zweige: [{ wenn: "wenn Änderung an der Messlokation durchgeführt wurde", inhalt: ["3", opt("wenn durch Änderung Wertübermittlung erforderlich wird", ["4"])] }, { wenn: "else", inhalt: ["5"] }] }])] }; };

  return {
    id: "meloAenderung", titel: "Messlokationsänderung Strom", gruppe: "WiM Strom", umfang: "Auftrag des NB oder des LF an den MSB, die Technik an einer Lokation zu ändern", seite: L.seite, hauptteil: "N",
    rollen: { NB: "Netzbetreiber", LFN: "Lieferant", MSB: "Messstellenbetreiber" }, kurz: { LFN: "LF" },
    ohneRolle: { LFN: { wenn: "!vomLf", text: "Hier beauftragt der NB die Änderung. Der LF erfährt das Ergebnis aus der Stammdatenänderung des MSB." }, NB: { wenn: "vomLf", text: "Hier beauftragt der LF die Änderung. Der NB erfährt das Ergebnis aus der Stammdatenänderung des MSB." } },
    faelle: [{ id: "nbWandler", text: "NB: kME/RLM mit Wandler" }, { id: "nbEnergie", text: "NB: iMS für weitere Energieflussrichtung" }, { id: "nbSteuerbox", text: "NB: Steuerbox einbauen" }, { id: "lfIms", text: "LF: iMS einbauen" }, { id: "lfVollmacht", text: "Künftiger LF mit Vollmacht" }, { id: "spaet", text: "Auftrag kommt zu spät" }],
    lage: {
      termine: function (beginn, F, fall) {
        var lf = fall === "lfIms" || fall === "lfVollmacht";
        return { besteller: lf ? "LFN" : "NB", umfang: { nbWandler: "rlmWandler", nbEnergie: "imsEnergie", nbSteuerbox: "steuerbox", spaet: "vergleich" }[fall] || "ims", zugeordnet: fall !== "lfVollmacht", auftrag: F.werktag(beginn, fall === "spaet" ? -12 : -25), moeglich: F.werktag(beginn, 10),
          MSBM: "9900000000606", nelo: "E1234567892", sr: "C1234567893", tr: "D417MLM8164" };
      },
      merkmale: function (l) { return { vomLf: vomLf(l), lfZugeordnet: !!l.zugeordnet, steuerung: ebene(l) !== "melo", weitereEnergie: l.umfang === "imsEnergie", anschlussTr: l.umfang === "tr" }; },
      laufend: function (l, merkmale) { return { spaeter: !!merkmale.spaeter }; },
      anker: function (l) { return { B: l.auftrag, T: termin(l) }; },
      frist: function (l, F, a) { return a.nr === "1" ? { art: "ÜT", bis: F.werktag(l.beginn, -20) } : a.nr === "5" ? { art: "ÜT", bis: F.werktag(termin(l), 3) } : null; },
      werte: function (l, alle, F) {
        var art = { melo: "Melo", nelo: "Nelo", sr: "Sr" }[ebene(l)], leer = { nrMelo: null, produktMelo: null, nrNelo: null, produktNelo: null, nrSr: null, produktSr: null };
        return { wunsch: F.datum(l.beginn), bestaetigt: F.datum(alle.spaeter ? l.moeglich : l.beginn), lokation: l[ebene(l)], MSBM: l.MSBM, tr: l.tr,
          produkte: UMFANG[l.umfang][1].map(function (code, i) { var p = Object.assign({}, leer); p["nr" + art] = String(i + 1); p["produkt" + art] = code; return p; }) };
      },
      angaben: function (l) { return { rollen: [l.besteller, "MSB"].concat(l.umfang === "imsEnergie" ? ["MSBM"] : []), verschieden: [[l.besteller, "MSB"]], bilanzkreise: [], termine: [["auftrag", "Auftrag"], ["beginn", "Gewünschter Termin"], ["moeglich", "Nächstmöglicher Termin"]] }; },
      einwaende: function (l, feld) {
        feld("umfang", !vomLf(l) || UMFANG[l.umfang][2], "Das kann nur der NB bestellen. Dem LF stehen „Einbau iMS“ und „Einbau kME/RLM“ offen.");
        feld("auftrag", l.auftrag < l.beginn, "Der Auftrag muss vor dem gewünschten Termin liegen.");   // zu kurze Fristen lehnt der MSB ab
        feld("moeglich", l.moeglich > l.beginn, "Der nächstmögliche Termin liegt nach dem gewünschten.");
        if (ebene(l) === "sr") feld("sr", /^C[0-9A-Z]{9}\d$/.test(l.sr), "Die ID der Steuerbaren Ressource hat 11 Zeichen und beginnt mit C.");
        if (ebene(l) === "nelo") feld("nelo", /^E[0-9A-Z]{9}\d$/.test(l.nelo), "Die Netzlokations-ID hat 11 Zeichen und beginnt mit E.");
        if (l.umfang === "tr") feld("tr", /^D[0-9A-Z]{9}\d$/.test(l.tr), "Die ID der Technischen Ressource hat 11 Zeichen und beginnt mit D.");
      },
      kurz: function (l, F) { return "Auftrag des " + (vomLf(l) ? "LF" : "NB") + " zum " + F.datumMitTag(l.beginn); },
      felder: [["Auftrag"], ["stand", "Formatstand"], ["besteller", "Besteller", "breit"], ["umfang", "Bestellte Änderung", "breit"], ["auftrag", "Auftrag am"], ["beginn", "Gewünschter Termin"], ["moeglich", "Nächstmöglicher Termin des MSB"], ["zugeordnet", "Der LF ist im Umsetzungszeitraum zugeordnet"],
        ["Marktpartner (MP-ID)"], ["NB", "NB"], ["LFN", "LF"], ["MSB", "MSB"], ["MSBM", "MSB der Marktlokation (weitere Energieflussrichtung)"], ["Lokationen"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["sr", "Steuerbare Ressource"], ["nelo", "Netzlokation"], ["tr", "Technische Ressource"]],
      schalter: { zugeordnet: [] },
      auswahl: { besteller: [["NB", "Netzbetreiber (Kap. 3.3.1)", ["NB"]], ["LFN", "Lieferant (Kap. 3.3.2)", ["LFN", "zugeordnet"]]],
        umfang: [["ims", "Einbau iMS", ["melo"]], ["rlm", "Einbau kME/RLM", ["melo"]], ["imsErsatz", "Einbau iMS, ersatzweise kME/RLM (nur NB)", ["melo"]], ["rlmWandler", "Einbau kME/RLM und Wandler (nur NB)", ["melo"]], ["imsEnergie", "Einbau iMS und weitere Energieflussrichtung (nur NB)", ["melo", "malo", "MSBM"]], ["vergleich", "Vergleichsmessung (nur NB)", ["melo"]], ["messebene", "Änderung der Messebene (nur NB)", ["melo"]],
          ["steuerbox", "Einbau einer Steuerbox an der Steuerbaren Ressource (nur NB)", ["sr"]], ["tr", "Anschluss einer weiteren Technischen Ressource an die Steuerbox (nur NB)", ["sr", "tr"]], ["steuerboxNelo", "Einbau einer Steuerbox an der Netzlokation (nur NB)", ["nelo"]]] }
    },
    start: { spaeter: false }, abgeleitet: { rechtzeitig: [["!vomLf", "nbRechtzeitig"], ["vomLf", "lfRechtzeitig"]], gescheitert: [["!abgelehnt", "!umgesetzt"]] }, reihenfolge: [["!vomLf", ["N"]], ["vomLf", ["L"]]], tatsachen: { nbRechtzeitig: "17011", lfRechtzeitig: "17011_L" },
    schluss: [
      { wenn: "abgelehnt", titel: "Der MSB hat den Auftrag abgelehnt", text: "Die Technik bleibt, wie sie ist. Der Besteller kann den Grund beheben und neu beauftragen." },
      { wenn: "!umgesetzt", titel: "Die Änderung ist gescheitert", text: "Der Besteller kennt den Grund. Für einen neuen Versuch braucht es einen neuen Auftrag." },
      { gut: true, titel: "Die Änderung ist durchgeführt", text: "Der MSB schickt allen Berechtigten spätestens am dritten Werktag danach die geänderten Stammdaten." }],
    teile: [{ id: "N", titel: "Messlokationsänderung vom NB an MSB", quelle: "WiM Strom Teil 1, Kap. 3.3.1", wenn: "!vomLf", diagramm: diagramm("NB") }, { id: "L", titel: "Messlokationsänderung vom LF an MSB", quelle: "WiM Strom Teil 1, Kap. 3.3.2", wenn: "vomLf", diagramm: diagramm("LFN") }],
    aktionen: N.aktionen.concat(F.aktionen),
    ebd: {
      E_0249: { fest: { "1": ["nbRechtzeitig", "Ergibt sich aus Eingang und gewünschtem Termin."] }, normal: {} },
      E_0250: { fest: { "10": ["lfZugeordnet", "Steht in der Ausgangslage."], "40": ["lfRechtzeitig", "Ergibt sich aus Eingang und gewünschtem Termin."] }, normal: { "20": true, "30": true } },
      E_0286: { fest: { "40": ["steuerung", "Steht im Auftrag."] }, normal: { "10": true, "20": false, "30": true, "50": true, "60": false } } },
    wege: [
      { id: "ueblich", text: "Änderung gelingt", wahl: {} },
      { id: "spaeter", text: "MSB nennt einen späteren Termin", wenn: "rechtzeitig", wahl: { pruefenN: { option: "spaeter" }, pruefenL: { option: "spaeter" } } },
      { id: "vollmacht", text: "Vollmacht fehlt", wenn: ["vomLf", "!lfZugeordnet"], wahl: { pruefenL: { option: "nein", antworten: { E_0250: { "20": false } } } } },
      { id: "zugang", text: "Monteur kommt nicht an den Zähler", wenn: "rechtzeitig", wahl: { durchfuehrenN: { option: "nein", antworten: { E_0286: { "10": false } } }, durchfuehrenL: { option: "nein", antworten: { E_0286: { "10": false } } } } }],
    aufgaben: N.aufgaben.concat(F.aufgaben), nachrichten: Object.assign({}, N.nachrichten, F.nachrichten), namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMessstelle === "undefined" ? require("./ablauf-messstelle.js") : ablaufMessstelle);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufMeloAenderung);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufMeloAenderung;
