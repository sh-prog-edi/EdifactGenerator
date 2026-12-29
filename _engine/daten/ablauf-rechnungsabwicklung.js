// ablauf-rechnungsabwicklung.js - Ablauf „Rechnungsabwicklung Messstellenbetrieb Strom“ für die Seite prozesskette.html. Von Hand
// gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: WiM Strom Teil 1 (BK6-24-174), Kap. 3.6.3.4 bis 3.6.3.7.
//
// Üblich rechnet der MSB der Marktlokation mit dem Kunden ab. Bei mME und iMS kann statt dessen der LF zahlen:
//   anlass   msb  Der MSB bietet es dem LF an.        lf  Der LF fragt an, der MSB bietet an oder lehnt ab.
//   basis    Z33  Angebot auf Basis des Preisblatts   Z34 individuelles Angebot, das kann nur ein wMSB machen (Artikel-ID 4-02-0-021)
//   danach   Die Abwicklung bleibt bestehen, der MSB oder der LF beendet sie später.
// `bestehend`: Der MSB ändert ein schon angenommenes Angebot. Lehnt der LF ab, beendet der MSB die Abwicklung zum Termin des Angebots.
var ablaufRechnungsabwicklung = (function (L, M) {
  "use strict";
  var vomMsb = function (l) { return l.anlass === "msb"; };
  // Stichtag für eine Beendigung in der Vergangenheit: Eingang minus sechs Wochen und fünf Werktage
  var stichtag = function (tag, F) { return F.werktag(F.plusTage(tag, -42), -5); };
  var FRAGT = ["!vomMsb", "Hier fragt der LF an."], BIETET = ["vomMsb", "Hier bietet der MSB von sich aus an."], BLEIBT = ["~beendenMsb", "Die Rechnungsabwicklung über den LF bleibt oder kommt nicht zustande."];
  var aktion = function (teil, nr, titel, von, an, pids, wenn, ohne, mehr) { return Object.assign({ teil: teil, nr: nr, titel: titel, von: von, an: an, pids: pids, wenn: wenn, ohne: ohne }, mehr); };
  var OHNE_M = "Der MSB beendet die Rechnungsabwicklung nicht.", OHNE_L = "Der LF beendet die Rechnungsabwicklung nicht.", TITEL = "Beendigung Rechnungsabwicklung des Messstellenbetriebes über den LF";
  var aktionen = [
    aktion("A", "1", "Angebot zur Rechnungsabwicklung des Messstellenbetriebes über den LF", "MSB", "LFN", ["15002"], "vomMsb", FRAGT[1], { hinweis: "Nach dem Einbau von mME oder iMS, bei einem neuen LF oder wenn sich Leistungen oder POG ändern." }),
    aktion("A", "2", "Antwort auf das Angebot", "LFN", "MSB", ["17005", "21032"], "vomMsb", FRAGT[1], { frist: { art: "ÜT", nach: "15002", wt: 8 }, hinweis: "Der LF nimmt das Angebot vollständig an oder lehnt es ab." }),
    aktion("A", "3", "ref Beendigung Rechnungsabwicklung des Messstellenbetriebes über den LF durch den MSB", "MSB", "LFN", ["17006"], ["vomMsb", "nein", "bestehend"], [FRAGT, ["!nein", "Der LF hat das Angebot angenommen."], "Es gab noch keine Rechnungsabwicklung über den LF."], { ref: true, verweis: "M1", hinweis: "Steht im Abschnitt „Beendigung durch den MSB“. Danach folgt eine Abschlussrechnung." }),

    aktion("F", "1", "Anfrage Rechnungsabwicklung des Messstellenbetriebes über den LF", "LFN", "MSB", ["35002"], "!vomMsb", BIETET[1], { fristText: "frühestens am 9. Werktag nach der Zuordnung oder dem Einbau, wenn kein Angebot kam; im laufenden Betrieb unverzüglich", hinweis: "Damit bestätigt der LF, dass er das Messentgelt nach dem Liefervertrag abrechnen darf." }),
    aktion("F", "2", "Angebot / Ablehnung Anfrage", "MSB", "LFN", ["15002_F", "21033"], "!vomMsb", BIETET[1], { frist: { art: "ÜT", nach: "35002", wt: 5 } }),
    aktion("F", "3", "Antwort Angebot", "LFN", "MSB", ["17005_F", "21032_F"], ["!vomMsb", "angebotDa"], [BIETET, "Der MSB hat die Anfrage abgelehnt."], { frist: { art: "ÜT", nach: "15002_F", wt: 8 } }),

    aktion("M", "1", TITEL, "MSB", "LFN", ["17006"], "beendenMsb", OHNE_M, { fristText: "unverzüglich, wenn sich etwas ändert", hinweis: "Bei einem neuen LF braucht es das nicht, dann endet die Abwicklung von selbst." }),
    aktion("M", "2", "Antwort auf Beendigung", "LFN", "MSB", ["19009", "19010"], "beendenMsb", OHNE_M, { frist: { art: "ÜT", nach: "17006", wt: 8 } }),
    aktion("L", "1", TITEL, "LFN", "MSB", ["17006_L"], "beendenLf", OHNE_L, { fristText: "unverzüglich nach Wegfall des Grundes", hinweis: "Auch rückwirkend, höchstens sechs Wochen und fünf Werktage." }),
    aktion("L", "2", "Antwort auf Beendigung", "MSB", "LFN", ["19009_L", "19010_L"], "beendenLf", OHNE_L, { frist: { art: "ÜT", nach: "17006_L", wt: 8 } })];

  // ---- Aufgaben ----
  var JA = { nein: false, angenommen: true }, NEIN = { nein: true, angenommen: false };
  var antworten = function (ja, nein, codes) { return [{ id: "ja", text: "Angebot annehmen", codes: [""], nachrichten: [ja], setzt: JA }, { id: "nein", text: "Angebot ablehnen", codes: codes, nachrichten: [nein], setzt: NEIN }]; };
  var ende = function (z, codes) { return [{ id: "ja", text: "Beendigung bestätigen", codes: ["A02"], nachrichten: ["19009" + z], setzt: { beendet: true } }, { id: "nein", text: "Beendigung ablehnen", codes: codes, nachrichten: ["19010" + z], setzt: { beendet: false } }]; };
  var aufgaben = [
    { id: "anbieten", rolle: "MSB", wenn: "vomMsb", titel: "Dem LF die Rechnungsabwicklung anbieten", optionen: [{ id: "senden", text: "Angebot senden", nachrichten: ["15002"] }] },
    { id: "angebotPruefen", rolle: "LFN", wenn: "vomMsb", titel: "Angebot prüfen", auf: "15002", baeume: [{ ebd: "E_0205" }], optionen: antworten("17005", "21032", ["A01", "A02", "A03", "A04", "A05", "A06"]) },
    { id: "anfragen", rolle: "LFN", wenn: "!vomMsb", titel: "Rechnungsabwicklung über den LF anfragen", optionen: [{ id: "senden", text: "Anfrage senden", nachrichten: ["35002"] }] },
    { id: "anfragePruefen", rolle: "MSB", wenn: "!vomMsb", titel: "Anfrage prüfen", auf: "35002", baeume: [{ ebd: "E_0207" }], optionen: [
      { id: "ja", text: "Angebot senden", codes: [""], nachrichten: ["15002_F"], setzt: { angebotDa: true } },
      { id: "nein", text: "Anfrage ablehnen", codes: ["A01", "A02", "A03", "A04", "A05", "A06", "A07", "A08", "A09", "A10"], nachrichten: ["21033"], setzt: { angebotDa: false, nein: false, angenommen: false } }] },
    { id: "angebotPruefenF", rolle: "LFN", wenn: ["!vomMsb", "angebotDa"], titel: "Angebot prüfen", auf: "15002_F", baeume: [{ ebd: "E_0208" }], optionen: antworten("17005_F", "21032_F", ["A01", "A02", "A03"]) },
    { id: "beendenMsb", rolle: "MSB", wenn: "beendenMsb", titel: "Rechnungsabwicklung über den LF beenden", hinweis: "Künftig rechnet der MSB direkt oder über eine andere Marktlokation ab.", optionen: [["Z61", "Direkter Vertrag mit dem Anschlussnutzer"], ["Z62", "Direkter Vertrag mit dem Anschlussnehmer"], ["Z63", "Änderung im Lokationsbündel"]].map(function (g) {
      return { id: g[0], text: g[1], nachrichten: ["17006"], angaben: { grund: g[0] } }; }) },
    { id: "beendenMsbPruefen", rolle: "LFN", wenn: "beendenMsb", titel: "Beendigung prüfen", auf: "17006", baeume: [{ ebd: "E_0206" }], optionen: ende("", ["A01"]) },
    { id: "beendenLf", rolle: "LFN", wenn: "beendenLf", titel: "Rechnungsabwicklung beenden", hinweis: "Der LF rechnet das Messentgelt nicht mehr mit dem Kunden ab.", optionen: [{ id: "senden", text: "Beendigung senden", nachrichten: ["17006_L"] }] },
    { id: "beendenLfPruefen", rolle: "MSB", wenn: "beendenLf", titel: "Beendigung prüfen", auf: "17006_L", baeume: [{ ebd: "E_0209" }], optionen: ende("_L", ["A01", "A04"]) }];

  // ---- Nachrichten ----
  var BGM = ["BGM+Z29", "1001", "=Z29"], ORT = ["LOC+172", "3225", "malo"], POS = "Positionsdaten";
  var angebot = function (zeit, mehr) { return Object.assign({ format: "QUOTES", von: "MSB", an: "LFN", zeit: zeit, felder: [BGM, ["IMD", "7081", "basis", "", "Produkt-/Leistungsbeschreibung"], ORT],
    felderBei: [{ wenn: "!naechst", felder: [["DTM+203", "2380", "beginn"]] }, { wenn: "naechst", felder: [["DTM+203", "2380", "-"], ["DTM+469", "2380", "beginn"]] }],
    positionen: { aus: "angebot", felder: [["LIN", "1082", "nr", "", POS], ["LIN", "7140", "artikel", "", POS], ["LIN", "7143", "=Z09", "", POS], ["PRI+CAL", "5118", "preis"], ["PRI+CAL", "5284", "=1"], ["PRI+CAL", "6411", "=H87"]] } }, mehr); };
  var annahme = function (zeit, bezug) { return { format: "ORDERS", von: "LFN", an: "MSB", zeit: zeit, bezug: bezug, bezugFeld: "RFF+AAG", felder: [BGM, ["DTM+203", "2380", "beginn"], ["IMD", "7081", "=Z01", "", "Abonnement"], ORT] }; };
  var absage = function (von, an, zeit, bezug, feld, mehr) { return Object.assign({ format: "IFTSTA", von: von, an: an, zeit: zeit, bezug: bezug, bezugFeld: feld, felder: [ORT, ["STS+Z20", "9013", "antwortcode"], ["STS+Z20", "1131", "ebd"]] }, mehr); };
  var beenden = function (von, an, zeit) { return { format: "ORDERS", von: von, an: an, zeit: zeit, felder: [BGM, ["DTM+203", "2380", "ende"], ["IMD", "7081", "=Z02", "", "Abonnement"], ORT].concat(von === "MSB" ? [["LIN", "1082", "=1", "", POS], ["IMD", "7081", "grund", "", "Grund der Anforderung"]] : []) }; };
  var antwort = function (von, an, zeit, bezug) { return { format: "ORDRSP", von: von, an: an, zeit: zeit, bezug: bezug, bezugFeld: "RFF+ON", felder: M.ajt().concat([BGM, ["DTM+203", "2380", "ende"], ["IMD", "7081", "=Z02", "", "Abonnement"]]) }; };
  var nachrichten = {
    "15002": angebot(["V", 0, "10:00"]), "17005": annahme(["V", 5, "10:00"], "15002"), "21032": absage("LFN", "MSB", ["V", 5, "10:00"], "15002", "RFF+AAG"),
    "35002": { format: "REQOTE", von: "LFN", an: "MSB", zeit: ["V", 0, "10:00"], felder: [BGM, ORT, ["LIN", "1082", "=1", "", POS]], felderBei: [{ wenn: "!naechst", felder: [["DTM+203", "2380", "beginn"]] }, { wenn: "naechst", felder: [["DTM+469", "2380", "beginn"]] }] },
    "15002_F": angebot(["V", 3, "10:00"], { bezug: "35002", bezugFeld: "RFF+AAV" }),
    "21033": absage("MSB", "LFN", ["V", 3, "10:00"], "35002", "RFF+AAV", { felderBei: [{ codes: ["A07"], felder: [["DTM+469", "2380", "fruehestens"]] }] }),
    "17005_F": annahme(["V", 8, "10:00"], "15002_F"), "21032_F": absage("LFN", "MSB", ["V", 8, "10:00"], "15002_F", "RFF+AAG"),
    "17006": beenden("MSB", "LFN", ["E", 0, "10:00"]), "19009": antwort("LFN", "MSB", ["E", 5, "10:00"], "17006"), "19010": antwort("LFN", "MSB", ["E", 5, "10:00"], "17006"),
    "17006_L": beenden("LFN", "MSB", ["E", 0, "10:00"]), "19009_L": antwort("MSB", "LFN", ["E", 5, "10:00"], "17006_L"), "19010_L": antwort("MSB", "LFN", ["E", 5, "10:00"], "17006_L")
  };

  var opt = function (wenn, inhalt) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: inhalt }] }; };
  var versand = function (l, F) { return vomMsb(l) ? F.werktag(l.mitteilung, 2) : l.anfrage; };
  // Lehnt der LF ein geändertes Angebot ab, endet die Abwicklung zum Termin des Angebots
  var abschluss = function (l, F) { return l.geaendert ? { tag: F.werktag(versand(l, F), 8), ende: l.beginn } : { tag: l.beendigung, ende: l.ende }; };
  return {
    id: "rechnungsabwicklung", titel: "Rechnungsabwicklung Messstellenbetrieb Strom", gruppe: "WiM Strom", umfang: "der LF zahlt statt des Kunden das Entgelt für mME oder iMS: Angebot, Anfrage und Beendigung", seite: L.seite, hauptteil: "A",
    rollen: { MSB: "MSB der Marktlokation", LFN: "Lieferant" }, kurz: { LFN: "LF" }, ohneRolle: {},
    faelle: [{ id: "angebot", text: "MSB bietet an" }, { id: "individuell", text: "Individuelles Angebot des wMSB" }, { id: "geaendert", text: "MSB ändert sein Angebot" }, { id: "anfrage", text: "LF fragt an" }, { id: "msbEnde", text: "MSB beendet später" }, { id: "lfEnde", text: "LF beendet rückwirkend" }],
    lage: {
      termine: function (beginn, F, fall) {
        var spaeter = M.monate(F, beginn, 2), lf = fall === "anfrage" || fall === "lfEnde";
        return { anlass: lf ? "lf" : "msb", basis: fall === "individuell" ? "Z34" : "Z33", mitteilung: F.werktag(beginn, -15), anfrage: F.werktag(beginn, -15), naechst: false, fruehestens: M.monate(F, beginn, 1), bestehend: fall === "geaendert",
          danach: fall === "msbEnde" ? "msb" : fall === "lfEnde" ? "lf" : "nichts", ende: spaeter, beendigung: F.werktag(spaeter, fall === "lfEnde" ? 5 : -15) };
      },
      merkmale: function (l, F) {
        var b = l.beendigung && l.ende && F.istTag(l.beendigung) && F.istTag(l.ende);
        return { vomMsb: vomMsb(l), preisblatt: l.basis === "Z33", naechst: !vomMsb(l) && !!l.naechst, bestehend: vomMsb(l) && !!l.bestehend, danachMsb: l.danach === "msb", danachLf: l.danach === "lf", inFrist: !b || l.ende > stichtag(l.beendigung, F) };
      },
      laufend: function (l, merkmale) { return { geaendert: !!(merkmale.vomMsb && merkmale.nein && merkmale.bestehend) }; },
      // V = Angebot oder Anfrage, E = Beendigung
      anker: function (l, F) { return { V: versand(l, F), E: abschluss(l, F).tag }; },
      frist: function (l, F, a) { return a.teil + a.nr === "A1" ? { art: "ÜT", bis: F.werktag(l.mitteilung, 3) } : null; },
      werte: function (l, alle, F) {
        var frei = l.basis === "Z34", preis = "0.0685";
        return { beginn: F.datum(l.beginn), ende: F.datum(abschluss(l, F).ende), basis: l.basis, grund: alle.grund, fruehestens: F.datum(l.fruehestens),
          angebot: [Object.assign({ nr: "1", artikel: frei ? "4-02-0-021" : M.pog(l.verbrauch), preis: frei ? preis : "" }, frei ? { mehr: [{ gruppe: "PRI+CAL", saetze: [[["PRI+CAL", "5118", "=" + preis], ["PRI+CAL", "5284", "=1"], ["PRI+CAL", "6411", "=DAY"]]] }] } : {})] };
      },
      angaben: function (l) {
        var spaeter = l.danach !== "nichts";
        return { rollen: ["MSB", "LFN"], verschieden: [["MSB", "LFN"]], bilanzkreise: [], anker: ["V"].concat(spaeter ? ["E"] : []),
          termine: [vomMsb(l) ? ["mitteilung", "Mitteilung des neuen LF"] : ["anfrage", "Anfrage"], ["beginn", "Abrechnungsbeginn"]].concat(vomMsb(l) ? [] : [["fruehestens", "Frühester Beginn"]], spaeter ? [["beendigung", "Versand der Beendigung"], ["ende", "Ende der Abwicklung"]] : []) };
      },
      einwaende: function (l, feld, F) {
        if (!vomMsb(l)) feld("fruehestens", l.fruehestens > l.beginn, "Der früheste Beginn liegt nach dem angefragten.");
        if (l.danach === "nichts") return;
        var ab = F.werktag(versand(l, F), 8);
        feld("beendigung", l.beendigung > ab, "Die Beendigung folgt auf die Antwort zum Angebot, also nach dem " + F.datumMitTag(ab) + ".");
        feld("ende", l.ende > l.beginn, "Das Ende liegt nach dem Abrechnungsbeginn.");
        if (l.danach === "msb") feld("beendigung", l.beendigung < l.ende, "Rückwirkend geht es nur, wenn beide einverstanden sind. Der MSB beendet vor dem Ende.");
      },
      kurz: function (l, F) { return (vomMsb(l) ? "Angebot des MSB" : "Anfrage des LF") + " ab " + F.datumMitTag(l.beginn); },
      felder: [["Vorgang"], ["stand", "Formatstand"], ["anlass", "Anstoß", "breit"], ["basis", "Art des Angebots", "breit"], ["mitteilung", "Neuer LF mitgeteilt am"], ["anfrage", "Anfrage am"], ["beginn", "Abrechnungsbeginn"], ["fruehestens", "Frühester Beginn bei einer Ablehnung"], ["naechst", "LF fragt zum nächstmöglichen Termin an"], ["bestehend", "Der LF zahlt schon, der MSB ändert sein Angebot"],
        ["Beendigung"], ["danach", "Nach der Vereinbarung", "breit"], ["beendigung", "Versand der Beendigung am"], ["ende", "Ende der Abwicklung"],
        ["Marktpartner (MP-ID)"], ["MSB", "MSB"], ["LFN", "LF"], ["Marktlokation"], ["malo", "Marktlokation"], ["verbrauch", "Vorjahresverbrauch in kWh (für die POG)"]],
      schalter: { naechst: [], bestehend: [] },
      auswahl: { anlass: [["msb", "Der MSB bietet dem LF die Abwicklung an", ["mitteilung", "bestehend"]], ["lf", "Der LF fragt beim MSB an", ["anfrage", "fruehestens", "naechst"]]], basis: [["Z33", "Auf Basis des Preisblatts", ["verbrauch"]], ["Z34", "Individuelles Angebot eines wMSB", []]],
        danach: [["nichts", "Die Abwicklung läuft unbefristet weiter", []], ["msb", "Der MSB beendet sie später", ["beendigung", "ende"]], ["lf", "Der LF beendet sie später", ["beendigung", "ende"]]] }
    },
    start: {}, abgeleitet: { beendenMsb: [["angenommen", "danachMsb"], ["vomMsb", "nein", "bestehend"]], beendenLf: [["angenommen", "danachLf"]] },
    reihenfolge: [["vomMsb", "danachLf", ["A", "L"]], ["vomMsb", "~danachLf", ["A", "M"]], ["!vomMsb", "danachMsb", ["F", "M"]], ["!vomMsb", "danachLf", ["F", "L"]], ["!vomMsb", "~danachMsb", ["F"]]].map(function (r) { return [[r[0], r[1]], r[2]]; }), tatsachen: {},
    schluss: [
      { wenn: ["!vomMsb", "!angebotDa"], titel: "Der MSB hat die Anfrage abgelehnt", text: "Der LF ist nicht Zahler. Der MSB rechnet weiter wie bisher ab." },
      { wenn: ["nein", "beendet"], titel: "Die Rechnungsabwicklung endet", text: "Der LF hat das geänderte Angebot abgelehnt. Der MSB schickt eine Abschlussrechnung und rechnet dann mit dem Kunden ab." },
      { wenn: ["nein", "~beendenMsb"], titel: "Der LF hat das Angebot abgelehnt", text: "Der MSB rechnet das Entgelt mit dem Kunden ab." },
      { wenn: "beendet", gut: true, titel: "Die Rechnungsabwicklung ist beendet", text: "Bei Bedarf folgt eine Endrechnung. Danach rechnet der MSB mit dem Kunden ab." },
      { wenn: "!beendet", titel: "Die Beendigung ist abgelehnt", text: "Der LF bleibt Zahler, wenn eine Vereinbarung besteht. MSB und LF klären den Grund." },
      { gut: true, titel: "Der LF zahlt den Messstellenbetrieb", text: "Die Vereinbarung gilt unbefristet ab dem Abrechnungsbeginn. Die Rechnungen folgen in der Kette „Abrechnung Messstellenbetrieb Strom“." }],
    teile: [
      { id: "A", titel: "Angebot durch den MSB", quelle: "WiM Strom Teil 1, Kap. 3.6.3.4", wenn: "vomMsb", diagramm: { rollen: ["MSB", "LFN"], start: ["1"], antwort: ["2"], inhalt: ["1", "2", opt("wenn LF das Angebot abgelehnt hat und schon eine bestätigte Rechnungsabwicklung vereinbart ist", ["3"])] } },
      { id: "F", titel: "Anfrage durch den LF", quelle: "WiM Strom Teil 1, Kap. 3.6.3.6", wenn: "!vomMsb", diagramm: { rollen: ["LFN", "MSB"], start: ["1"], antwort: ["2"], inhalt: ["1", "2", opt("wenn vom MSB ein Angebot übermittelt wurde", ["3"])] } },
      { id: "M", titel: "Beendigung durch den MSB", quelle: "WiM Strom Teil 1, Kap. 3.6.3.5", wenn: "~danachLf", diagramm: { rollen: ["MSB", "LFN"], start: ["1"], antwort: ["2"], inhalt: ["1", "2"] } },
      { id: "L", titel: "Beendigung durch den LF", quelle: "WiM Strom Teil 1, Kap. 3.6.3.7", wenn: "danachLf", diagramm: { rollen: ["LFN", "MSB"], start: ["1"], antwort: ["2"], inhalt: ["1", "2"] } }],
    aktionen: aktionen,
    ebd: {
      E_0205: { fest: { "50": ["preisblatt", "Steht im Angebot."] }, normal: { "10": true, "20": false, "30": true, "40": true, "70": true, "80": true } },
      E_0208: { fest: { "20": ["preisblatt", "Steht im Angebot."] }, normal: { "10": true, "40": true, "50": true } },
      E_0207: { fest: { "12": ["naechst", "Steht in der Anfrage."] }, normal: { "1": true, "2": false, "3": false, "4": false, "5": false, "6": false, "7": false, "8": false, "9": false, "10": false, "11": false } },
      E_0206: { fest: {}, normal: { "1": true } }, E_0209: { fest: { "2": ["inFrist", "Ergibt sich aus Eingang und Ende der Abwicklung."] }, normal: { "1": true } } },
    wege: [
      { id: "ueblich", text: "LF nimmt an", wahl: {} },
      { id: "keinVertrag", text: "Kein Vertrag zwischen MSB und LF", wahl: { angebotPruefen: { option: "nein", antworten: { E_0205: { "10": false } } }, anfragePruefen: { option: "nein", antworten: { E_0207: { "1": false } } } } },
      { id: "lfNein", text: "LF lehnt das Angebot ab", wahl: { angebotPruefen: { option: "nein", antworten: { E_0205: { "80": false } } }, angebotPruefenF: { option: "nein", antworten: { E_0208: { "50": false } } } } },
      { id: "abgerechnet", text: "Zeitraum ist schon abgerechnet", wenn: ["!vomMsb", "!naechst"], wahl: { anfragePruefen: { option: "nein", antworten: { E_0207: { "11": true } } } } }],
    aufgaben: aufgaben, nachrichten: nachrichten, namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMessstelle === "undefined" ? require("./ablauf-messstelle.js") : ablaufMessstelle);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufRechnungsabwicklung);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufRechnungsabwicklung;
