// ablauf-lieferende.js - Ablauf „Lieferende von NB an LF, Strom, verbrauchende Marktlokation“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 2, Kap. 2.5.2.
// Der Teil „Beginn der Ersatz-/Grundversorgung“ (Kap. 2.3.2) steht in ablauf-versorgung.js.
//
// Der Fall: Der NB beendet die Zuordnung des Lieferanten (hier LF, Schlüssel LFA). `grund` ist der Transaktionsgrund:
//   Z33 Stilllegung: Danach enden auch die Zuordnungen des MSB, künftige Zuordnungen (LFZ, MSBZ) hebt der NB auf (`stillgelegt`).
//   ZQ7 Zuordnungsermächtigung deaktiviert, ZT0 keine Zuordnungsermächtigung für den neuen Zeitreihentyp:
//       Die Marktlokation bleibt bestehen. Schließt kein LFZ an, kommt der Ersatz-/Grundversorger (E/G) an die Reihe (`eg`).
var ablaufLieferende = (function (L, V) {
  "use strict";
  var RUECK = { text: "unverzüglich" }, NICHT_BEENDET = "Der LF hat abgelehnt und bleibt zugeordnet.";
  var OHNE_LF = ["!lfAktiv", "Die Zuordnung des LF endet schon aus anderem Grund."];
  var OHNE_STILL = ["!stilllegung", "Gilt nur bei einer Stilllegung."];
  // Erster Tag und letzter zulässiger Tag (5. Werktag) des Monats, in dem die Zuordnungsermächtigung endet
  function endmonat(l, F) {
    var erster = F.plusTage(l.ende, -1).slice(0, 8) + "01";
    return { erster: erster, fuenfter: F.werktag(F.plusTage(erster, -1), 5) };
  }
  // Gilt die Deaktivierung erst in mehr als einem Monat?
  function weitVoraus(l, F) {
    var t = l.deaktivierung, monat = F.plusTage(t.slice(0, 8) + "28", 4).slice(0, 8), tag = F.istTag(monat + t.slice(8)) ? monat + t.slice(8) : F.plusTage(F.plusTage(monat + "28", 4).slice(0, 8) + "01", -1);
    return l.ende > tag;
  }

  // ---- Zeitleiste ----
  var nachLf = { frist: { art: "ÜZ", nach: "55007", wt: 1, um: "07:00" }, fristRueck: RUECK };
  var ref = function (nr, titel, an, pids, wenn, ohne, hinweis) { return { teil: "L", nr: nr, titel: titel, von: "NB", an: an, ref: true, pids: pids, wenn: wenn, ohne: ohne, hinweis: hinweis }; };
  var OHNE_LFZ = [OHNE_STILL, ["!lfz", "Es gibt keinen LFZ."], NICHT_BEENDET], OHNE_MSBZ = [OHNE_STILL, ["!msbz", "Es gibt keinen MSBZ."], NICHT_BEENDET];
  var aktionen = [
    { teil: "L", nr: "1", titel: "Ankündigung der Beendigung der Zuordnung des LF", von: "NB", an: "LFA", pids: ["55007"], wenn: "lfAktiv", ohne: OHNE_LF[1],
      frist: { art: "ÜT", vor: "ende", tagVorLetztemWerktag: true }, hinweis: "Unverzüglich, sobald der Grund vorliegt. Die Frist hängt vom Grund ab." },
    { teil: "L", nr: "2", titel: "Antwort auf Ankündigung der Beendigung", von: "LFA", an: "NB", pids: ["55008", "55009"], wenn: ["lfAktiv", "~lfSchweigt"],
      ohne: [OHNE_LF, "Der LF hat nicht fristgerecht geantwortet."], frist: { art: "ÜZ", nach: "55007", wt: 1, um: "05:00" } },
    { teil: "L", nr: "3", titel: "Beendigung der Zuordnung des LF aufgrund fehlender Antwort", von: "NB", an: "LFA", pids: ["55007_3"], wenn: ["lfAktiv", "lfSchweigt"],
      ohne: [OHNE_LF, "Der LF hat geantwortet."], frist: { art: "ÜZ", nach: "55007", wt: 1, um: "06:00", fruehestensUm: "05:00" },
      hinweis: "Dieselbe Prüf-ID wie Nr. 1, mit der Kategorie Z90 „Beendigung der Zuordnung zur Lokation“ und Bezug auf Nr. 1." },
    ref("4", "ref Abrechnungsdaten Netznutzungsabrechnung", "LFA", ["55218"], ["lfAktiv", "beendet"], [OHNE_LF, NICHT_BEENDET], "Die Netznutzung mit dem LF endet. Nur wenn sie über ihn abgerechnet wurde."),
    ref("5", "ref Abrechnungsdaten Bilanzkreisabrechnung", "LFA", ["55126"], ["lfAktiv", "beendet"], [OHNE_LF, NICHT_BEENDET], "Die Bilanzierung mit dem LF endet. Bei Bedarf auch an den ÜNB, dem der NB zudem eine Stilllegung mitteilt."),
    Object.assign(ref("6", "ref Beginn der Ersatz-/Grundversorgung", undefined, ["55013", "55014", "55015"], "eg",
      [["stilllegung", "Eine stillgelegte Marktlokation braucht keine Versorgung."], ["!luecke", "Der LFZ schließt nahtlos an."], NICHT_BEENDET], "Steht im Abschnitt „Beginn der Ersatz-/Grundversorgung“."), { verweis: "G1" }),
    ref("7", "ref Herstellung einer 100-%-LF-Zuordnung", undefined, [], "nie", "Gilt nur für erzeugende Marktlokationen."),
    Object.assign({ teil: "L", nr: "8", titel: "Aufhebung der Zuordnung des LFZ", von: "NB", an: "LFZ", pids: ["55038"], wenn: ["stilllegung", "lfz", "stillgelegt"], ohne: OHNE_LFZ }, nachLf),
    ref("9", "ref Abrechnungsdaten Netznutzungsabrechnung", "LFZ", ["55218"], ["stilllegung", "lfz", "stillgelegt"], OHNE_LFZ, "Die Netznutzung mit dem LFZ findet nicht statt."),
    ref("10", "ref Abrechnungsdaten Bilanzkreisabrechnung", "LFZ", ["55126"], ["stilllegung", "lfz", "stillgelegt"], OHNE_LFZ, "Die Bilanzierung mit dem LFZ findet nicht statt. Bei Bedarf auch an den ÜNB."),
    Object.assign({ teil: "L", nr: "11", titel: "Beendigung der Zuordnung des MSB", von: "NB", an: "MSB", pids: ["55611", "55611_2"], wenn: ["stilllegung", "stillgelegt"], ohne: [OHNE_STILL, NICHT_BEENDET],
      hinweis: "Je eine Nachricht für die Marktlokation und die Messlokation." }, nachLf),
    { teil: "L", nr: "12", titel: "ref Aufbereitung und Übermittlung von Werten", von: "MSB", ref: true, pids: [], wenn: ["stilllegung", "stillgelegt"], ohne: [OHNE_STILL, NICHT_BEENDET],
      hinweis: "Der MSB der Messlokation schickt die Werte zum Zuordnungsende (WiM Teil 2, Kap. 2.5.5, Nr. 3)." },
    Object.assign({ teil: "L", nr: "13", titel: "Aufhebung der Zuordnung des MSBZ", von: "NB", an: "MSBZ", pids: ["55611_3", "55611_4"], wenn: ["stilllegung", "msbz", "stillgelegt"], ohne: OHNE_MSBZ,
      hinweis: "Dieselbe Prüf-ID wie Nr. 11, mit dem Grund ZH1 „Aufhebung einer zukünftigen Zuordnung wegen Stilllegung“." }, nachLf),
    ref("14", "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", undefined, [], "nie", [OHNE_STILL, "Mit der einzigen Marktlokation fällt hier das ganze Lokationsbündel weg."])
  ].concat(V.aktionen([["stilllegung", "Eine stillgelegte Marktlokation braucht keine Versorgung."], ["!luecke", "Der LFZ schließt nahtlos an."], NICHT_BEENDET]));

  // ---- Aufgaben ----
  var BEENDET = { lfSchweigt: false, beendet: true, abgelehnt: false };
  var aufgaben = [
    { id: "endeAnkuendigen", rolle: "NB", wenn: "lfAktiv", titel: "Dem LF das Ende der Zuordnung ankündigen", hinweis: "Der NB nennt das Zuordnungsende und den Grund, bei einer Stilllegung auch den Tag des Geräteausbaus.",
      optionen: [{ id: "senden", text: "Ankündigung senden", nachrichten: ["55007"] }] },
    { id: "antworten", rolle: "LFA", wenn: "lfAktiv", titel: "Beendigung der Zuordnung prüfen", baeume: [{ ebd: "E_0609" }], auf: "55007", hinweis: "Antwortet der LF nicht bis 5 Uhr am nächsten Werktag, beendet der NB die Zuordnung trotzdem.",
      optionen: [
        { id: "ja", text: "Zustimmen", codes: ["A10"], nachrichten: ["55008"], setzt: BEENDET },
        { id: "nein", text: "Ablehnen", codes: ["A02", "A03", "A04", "A05", "A06", "A07", "A09", "A99"], nachrichten: ["55009"],
          bemerkung: { A04: "Der Kunde nutzt den Anschluss weiter, der Zähler läuft.", A99: "Bitte das Problem hier beschreiben." }, setzt: { lfSchweigt: false, beendet: false, abgelehnt: true } },
        { id: "keine", text: "Nicht antworten", nachrichten: [], setzt: { lfSchweigt: true } }] },
    { id: "beenden", rolle: "NB", wenn: "lfSchweigt", titel: "Die Zuordnung ohne Antwort beenden", hinweis: "Der LF hat nicht fristgerecht geantwortet. Der NB beendet die Zuordnung zum angekündigten Termin.",
      optionen: [{ id: "senden", text: "Beendigung senden", nachrichten: ["55007_3"], setzt: { beendet: true, abgelehnt: false } }] },
    { id: "aufhebenLfz", rolle: "NB", wenn: ["stillgelegt", "lfz"], titel: "Die künftige Zuordnung des LFZ aufheben", hinweis: "Die Marktlokation gibt es ab dem Zuordnungsbeginn des LFZ nicht mehr.",
      optionen: [{ id: "senden", text: "Aufhebung senden", nachrichten: ["55038"] }] },
    { id: "beendenMsb", rolle: "NB", wenn: "stillgelegt", titel: "Die Zuordnung des MSB beenden", hinweis: "Mit der Stilllegung endet auch der Messstellenbetrieb an Marktlokation und Messlokation.",
      optionen: [{ id: "senden", text: "Beendigung senden", nachrichten: ["55611", "55611_2"] }] },
    { id: "aufhebenMsbz", rolle: "NB", wenn: ["stillgelegt", "msbz"], titel: "Die künftige Zuordnung des MSBZ aufheben", hinweis: "Der vorgesehene Wechsel des Messstellenbetreibers findet nicht mehr statt.",
      optionen: [{ id: "senden", text: "Aufhebung senden", nachrichten: ["55611_3", "55611_4"] }] }
  ].concat(V.aufgaben({ zusatz: "", wenn: "eg", hinweis: "Die Marktlokation hat nach dem Zuordnungsende keinen Lieferanten. Der NB ordnet sie dem E/G zu, bis ein LFZ übernimmt oder ein neuer Lieferant sie anmeldet." }));

  // ---- Nachrichten ----
  var STILL = { wenn: "stilllegung", felder: [["DTM+206", "2380", "ausbau"]] };
  var ankuendigung = function (kategorie) {
    return [["BGM+" + kategorie, "1001", "=" + kategorie], ["DTM+93", "2380", "ende"], ["STS+7", "9013", "grund"], ["STS+7", "9013", "=ZW4"], ["LOC+Z16", "3225", "malo"]]; };
  // An den MSB: eine Nachricht je Lokation (UTILMD AHB Strom [347], [349])
  var anMsb = function (an, minute, grund, lokation) {
    var malo = lokation === "malo";
    return { von: "NB", an: an, zeit: ["A", 1, "06:" + minute], zeitRueck: ["A", 0, "12:" + minute], zusatz: malo ? "Marktlokation" : "Messlokation",
      felder: [grund === "ZH1" ? ["DTM+92", "2380", "msbzBeginn"] : ["DTM+93", "2380", "ende"], ["STS+7", "9013", "=" + grund], malo ? ["LOC+Z16", "3225", "malo"] : ["LOC+Z17", "3225", "melo"]] };
  };
  var nachrichten = {
    "55007": { von: "NB", an: "LFA", zeit: ["A", 0, "12:00"], felder: ankuendigung("E02"), felderBei: [STILL] },
    "55008": { von: "LFA", an: "NB", zeit: ["A", 0, "16:00"], bezug: "55007", antwort: true, felder: [["DTM+93", "2380", "ende"], ["STS+7", "9013", "grund"]], felderBei: [STILL] },
    "55009": { von: "LFA", an: "NB", zeit: ["A", 0, "16:00"], bezug: "55007", antwort: true, felder: [["STS+7", "9013", "grund"]],
      felderBei: [{ codes: ["A04", "A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }] },
    "55007_3": { von: "NB", an: "LFA", zeit: ["A", 1, "05:30"], bezug: "55007", felder: ankuendigung("Z90"), felderBei: [STILL] },
    "55038": { von: "NB", an: "LFZ", zeit: ["A", 1, "06:30"], zeitRueck: ["A", 0, "12:30"], felder: [
      ["LOC+Z16", "3225", "malo"], ["DTM+92", "2380", "lfzBeginn"], ["STS+7", "9013", "=ZH1"], ["STS+7", "9013", "=ZW4"], ["NAD+VY", "3039", "NB"]] },
    "55611": anMsb("MSB", "31", "ZC8", "malo"), "55611_2": anMsb("MSB", "32", "ZC8", "melo"),
    "55611_3": anMsb("MSBZ", "33", "ZH1", "malo"), "55611_4": anMsb("MSBZ", "34", "ZH1", "melo")
  };
  // Übernimmt später der LFZ, ist die Zuordnung des E/G befristet
  var BEFRISTET = { wenn: "lfz", felder: [["STS+7", "9013", "=E03"], ["DTM+93", "2380", "lfzBeginn"]] };
  Object.assign(nachrichten, V.nachrichten("ZC7", { "55013": [BEFRISTET], "55014": [BEFRISTET], "55015": [{ wenn: "lfz", felder: [["STS+7", "9013", "=E03"]] }] }));

  return {
    id: "lieferende",
    titel: "Lieferende von NB an LF Strom",
    umfang: "verbrauchende Marktlokation: Stilllegung oder fehlende Zuordnungsermächtigung",
    seite: L.seite,
    hauptteil: "L",
    kurz: { LFA: "LF", EG: "E/G" },
    rollen: { NB: "Netzbetreiber", LFA: "Zugeordneter Lieferant", LFZ: "Lieferant mit künftiger Zuordnung", EG: "Ersatz-/Grundversorger", MSB: "Messstellenbetreiber", MSBZ: "MSB mit künftiger Zuordnung" },
    ohneRolle: {
      LFA: { wenn: "!lfAktiv", text: "In dieser Ausgangslage endet die Zuordnung des LF schon aus anderem Grund, zum Beispiel durch seine Abmeldung." },
      LFZ: { wenn: ["!lfz"], text: "In dieser Ausgangslage ist kein Lieferant für später zugeordnet. Unter „Ausgangslage“ lässt sich einer hinzufügen." },
      EG: { wenn: "stilllegung", text: "Eine stillgelegte Marktlokation braucht keine Ersatz- oder Grundversorgung." },
      MSB: { wenn: "!stilllegung", text: "Der MSB ist nur bei einer Stilllegung beteiligt." },
      MSBZ: { wenn: "!msbz", text: "In dieser Ausgangslage ist kein Messstellenbetreiber für später zugeordnet. Bei einer Stilllegung lässt sich unter „Ausgangslage“ einer hinzufügen." } },
    faelle: [
      { id: "stilllegung", text: "Marktlokation wird stillgelegt" }, { id: "stilllegungKuenftig", text: "Stilllegung mit künftigem LF und MSB" },
      { id: "ermaechtigung", text: "Zuordnungsermächtigung deaktiviert" }, { id: "zeitreihentyp", text: "Zeitreihentyp geändert" }],
    lage: {
      termine: function (beginn, F, fall) {
        var vormonat = F.plusTage(beginn, -1).slice(0, 8) + "01", dritter = F.werktag(F.plusTage(vormonat, -1), 3), spaeter = F.plusTage(beginn, 31).slice(0, 8) + "01";
        return { ende: beginn, grund: fall === "ermaechtigung" ? "ZQ7" : fall === "zeitreihentyp" ? "ZT0" : "Z33",
          ankuendigung: fall === "ermaechtigung" ? dritter : F.werktag(beginn, -8), deaktivierung: F.werktag(dritter, -8), ausbau: F.werktag(beginn, -1),
          lfAktiv: true, mitLFZ: fall === "stilllegungKuenftig", lfzBeginn: spaeter, mitMSBZ: fall === "stilllegungKuenftig", msbzBeginn: spaeter,
          LFZ: "9900000000404", MSBZ: "9900000000808", EG: "9900000000606", bilanzkreisEG: "11XMUSTER-EG---U" };
      },
      merkmale: function (l, F) {
        var still = l.grund === "Z33", m = l.grund === "ZQ7" && endmonat(l, F), an = l.ankuendigung;
        return { stilllegung: still, zeitreihentyp: l.grund === "ZT0", lfAktiv: !still || !!l.lfAktiv, lfz: !!l.mitLFZ, msbz: still && !!l.mitMSBZ, luecke: !(l.mitLFZ && l.lfzBeginn <= l.ende),
          monatserster: l.ende.slice(8) === "01", nachFuenftem: !!m && an > m.fuenfter,
          vorlauf: an <= F.tagVorLetztemWerktag(l.ende) && !(m && weitVoraus(l, F) && an < m.erster) };
      },
      laufend: function (l) { return { egBeginn: l.ende }; },
      // A = Nachricht des NB, G = Ankündigung beim E/G: am letzten Werktag vor dem Ende, frühestens nach der Antwort des LF
      anker: function (l, F) { return { A: l.ankuendigung, G: [F.werktag(l.ende, -1), F.werktag(l.ankuendigung, 1)].sort().pop() }; },
      // Im Teil L: Der NB muss nicht auf die Antwort des LF warten
      rueckwirkend: function (l, F, aktion) { return aktion.teil === "G" ? l.ende <= this.anker(l, F).G : l.grund === "Z33" && !l.lfAktiv; },
      // Nr. 1 bei deaktivierter Zuordnungsermächtigung (GPKE Teil 2, 2.5.2.2)
      frist: function (l, F, aktion) {
        if (l.grund !== "ZQ7" || aktion.teil + aktion.nr !== "L1") return null;
        var m = endmonat(l, F);
        return weitVoraus(l, F) ? { art: "ÜT", von: m.erster, bis: m.fuenfter } : { art: "ÜT", bis: F.werktag(l.deaktivierung, 1) };
      },
      werte: function (l, alle, F) {
        return Object.assign({ ende: F.datum(l.ende), grund: l.grund, ausbau: l.ausbau ? F.datum(l.ausbau) : "", msbzBeginn: l.msbzBeginn ? F.datum(l.msbzBeginn) : "", MSBZ: l.MSBZ }, V.werte(l, alle, F)); },
      angaben: function (l) {
        var still = l.grund === "Z33", lf = !still || l.lfAktiv, msbz = still && l.mitMSBZ;
        return { rollen: ["NB", "MSB"].concat(lf ? ["LFA"] : [], still ? [] : ["EG"], l.mitLFZ ? ["LFZ"] : [], msbz ? ["MSBZ"] : []), bilanzkreise: still ? [] : ["bilanzkreisEG"],
          verschieden: (lf ? [["LFA", "NB"]] : []).concat(still ? [["NB", "MSB"]] : [["NB", "EG"], ["LFA", "EG"]], l.mitLFZ ? [["NB", "LFZ"]] : [], l.mitLFZ && lf ? [["LFA", "LFZ"]] : [], msbz ? [["MSB", "MSBZ"], ["NB", "MSBZ"]] : []),
          anker: ["A"].concat(still ? [] : ["G"]),
          termine: [["ankuendigung", "Nachricht des NB"], ["ende", "Zuordnungsende"]].concat(still ? [["ausbau", "Geräteausbau"]] : [], l.grund === "ZQ7" ? [["deaktivierung", "Deaktivierungsmeldung"]] : [],
            l.mitLFZ ? [["lfzBeginn", "Zuordnungsbeginn des LFZ"]] : [], msbz ? [["msbzBeginn", "Zuordnungsbeginn des MSBZ"]] : []) };
      },
      einwaende: function (l, feld, F) {
        // Eine falsche Vorlauffrist oder ein Ende mitten im Monat ist erlaubt: Der LF lehnt dann ab (E_0609)
        feld("ankuendigung", l.ankuendigung < l.ende, "Die Nachricht des NB muss vor dem Zuordnungsende liegen.");
        if (l.grund === "Z33") feld("ausbau", l.ausbau <= l.ende, "Der Geräteausbau darf nicht nach dem Zuordnungsende liegen.");
        if (l.grund === "ZQ7") feld("deaktivierung", l.deaktivierung <= l.ankuendigung, "Die Deaktivierungsmeldung darf nicht nach der Nachricht des NB liegen.");
        if (l.mitLFZ) feld("lfzBeginn", l.lfzBeginn >= l.ende, "Der Zuordnungsbeginn des LFZ darf nicht vor dem Zuordnungsende liegen.");
        if (l.grund === "Z33" && l.mitMSBZ) feld("msbzBeginn", l.msbzBeginn >= l.ende, "Der Zuordnungsbeginn des MSBZ darf nicht vor dem Zuordnungsende liegen.");
      },
      kurz: function (l, F) { return { Z33: "Stilllegung", ZQ7: "Zuordnungsermächtigung deaktiviert", ZT0: "Zeitreihentyp geändert" }[l.grund] + ", Zuordnungsende " + F.datumMitTag(l.ende); },
      felder: [
        ["Beendigung"], ["stand", "Formatstand"], ["grund", "Grund", "breit"], ["ankuendigung", "Nachricht des NB am"], ["ende", "Zuordnungsende (0 Uhr)"],
        ["ausbau", "Geräteausbau"], ["deaktivierung", "Deaktivierungsmeldung beim NB"], ["lfAktiv", "Der LF ist bis zum Zuordnungsende zugeordnet"],
        ["Künftige Zuordnungen"], ["mitLFZ", "Für später ist schon ein anderer Lieferant (LFZ) zugeordnet"], ["LFZ", "LFZ (MP-ID)"], ["lfzBeginn", "Zuordnungsbeginn des LFZ"],
        ["mitMSBZ", "Für später ist schon ein anderer MSB (MSBZ) zugeordnet"], ["MSBZ", "MSBZ (MP-ID)"], ["msbzBeginn", "Zuordnungsbeginn des MSBZ"],
        ["Marktpartner (MP-ID)"], ["NB", "NB"], ["LFA", "LF"], ["EG", "E/G"], ["MSB", "MSB (grundzuständig)"],
        ["Lieferstelle"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["bilanzkreisEG", "Bilanzkreis des E/G (EIC)"], ["verbrauch", "Vorjahresverbrauch in kWh"],
        ["Kunde und Lieferanschrift"], ["nachname", "Nachname"], ["vorname", "Vorname"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: { lfAktiv: [], mitLFZ: ["LFZ", "lfzBeginn"], mitMSBZ: ["MSBZ", "msbzBeginn"] },
      auswahl: { grund: [["Z33", "Stilllegung der Marktlokation (Z33)", ["ausbau", "lfAktiv", "mitMSBZ"]], ["ZQ7", "Zuordnungsermächtigung vom BKV deaktiviert (ZQ7)", ["deaktivierung", "EG", "bilanzkreisEG"]],
        ["ZT0", "Zeitreihentyp geändert, keine Zuordnungsermächtigung (ZT0)", ["EG", "bilanzkreisEG"]]] }
    },
    start: {},
    abgeleitet: {
      stillgelegt: [["stilllegung", "beendet"], ["stilllegung", "!lfAktiv"]],
      eg: [["beendet", "!stilllegung", "luecke"]]
    },
    reihenfolge: [["stilllegung", ["L"]]],
    weichen: {},
    schluss: [
      { wenn: "abgelehnt", titel: "Der LF hat abgelehnt", text: "Er bleibt der Marktlokation zugeordnet. Der NB klärt den Grund und kündigt das Ende bei Bedarf neu an." },
      { wenn: "stilllegung", gut: true, titel: "Die Marktlokation ist stillgelegt", text: "Die Zuordnungen von LF und MSB enden zum Zuordnungsende, künftige Zuordnungen sind aufgehoben. Der MSB schickt noch die Werte zum Zuordnungsende." },
      { wenn: "egZugeordnet", gut: true, titel: "Der E/G übernimmt nach dem Zuordnungsende", text: "Die Zuordnung des LF endet. Ab dem Zuordnungsende versorgt der E/G die Marktlokation, bis ein anderer Lieferant übernimmt." },
      { wenn: "egAbgelehnt", titel: "Der E/G hat abgelehnt", text: "Nach dem Zuordnungsende hat die Marktlokation keinen Lieferanten. Findet sich keiner, muss der NB die Anschlussnutzung unterbrechen (GPKE Teil 2, Kap. 2.5.2.1)." },
      { gut: true, titel: "Der LFZ schließt nahtlos an", text: "Die Zuordnung des LF endet, am selben Tag beginnt die des LFZ. Der E/G wird nicht gebraucht." }],
    teile: [
      { id: "L", titel: "Lieferende von NB an LF", quelle: "GPKE Teil 2, Kap. 2.5.2",
        diagramm: { rollen: ["NB", "LFA", "LFZ", "MSB", "MSBZ"], start: [], antwort: [], inhalt: [
          { art: "opt", zweige: [{ wenn: "wenn keine Stilllegung oder die Zuordnung des LF nicht bereits zum Zuordnungsende beendet wurde", inhalt: ["1", "2",
            { art: "opt", zweige: [{ wenn: "wenn Antwort nicht fristgerecht eingeht", inhalt: ["3"] }] },
            { art: "opt", zweige: [{ wenn: "bei Beendigung der Zuordnung des LF (Durchführung unverzüglich)", inhalt: [
              { art: "opt", zweige: [{ wenn: "bei einer verbrauchenden Marktlokation und Abrechnung über den LF", inhalt: ["4"] }] }, "5"] }] },
            { art: "opt", zweige: [{ wenn: "bei Beendigung der Zuordnung des LF (Durchführung abhängig vom Zuordnungsende)", inhalt: [
              { art: "opt", zweige: [{ wenn: "bei einer verbrauchenden Marktlokation und wenn E/G erforderlich", inhalt: ["6"] }] },
              { art: "opt", zweige: [{ wenn: "bei einer erzeugenden Marktlokation bzw. einer Tranche", inhalt: ["7"] }] }] }] }] }] },
          { art: "opt", zweige: [{ wenn: "im Fall der Stilllegung einer Marktlokation", inhalt: [
            { art: "par", zweige: [
              { wenn: "gegenüber LFZ durchführen", inhalt: ["8", { art: "opt", zweige: [{ wenn: "bei einer verbrauchenden Marktlokation und Abrechnung über den LFZ", inhalt: ["9"] }] }, "10"] },
              { wenn: "gegenüber MSB durchführen", inhalt: ["11", "12"] },
              { wenn: "gegenüber MSBZ durchführen", inhalt: ["13"] },
              { wenn: "wenn das Lokationsbündel nicht stillgelegt wird", inhalt: ["14"] }] }] }] }] } },
      V.teil],
    aktionen: aktionen,
    ebd: {
      E_0609: { fest: { "10": [true], "20": [false, "In der Ankündigung steht „verbrauchende Marktlokation“."], "40": ["vorlauf", "Ergibt sich aus dem Eingang der Ankündigung."],
          "50": ["stilllegung", "Steht als Transaktionsgrund in der Ankündigung."], "80": ["zeitreihentyp", "Steht als Transaktionsgrund in der Ankündigung."],
          "85": ["monatserster", "Ergibt sich aus dem Zuordnungsende."], "120": ["nachFuenftem", "Ergibt sich aus dem Eingang der Ankündigung."] },
        normal: { "30": false, "60": false, "90": false, "100": true, "130": false } },
      E_0615: V.ebd
    },
    wege: [
      { id: "zustimmung", text: "LF stimmt zu", wenn: "lfAktiv", wahl: {} },
      { id: "ohneLf", text: "NB beendet die übrigen Zuordnungen", wenn: "!lfAktiv", wahl: {} },
      { id: "schweigt", text: "LF antwortet nicht", wenn: "lfAktiv", wahl: { antworten: { option: "keine" } } },
      { id: "ablehnung", text: "LF hält die Marktlokation für weiter genutzt", wenn: ["lfAktiv", "stilllegung"], wahl: { antworten: { option: "nein", antworten: { E_0609: { "60": true } } } } },
      { id: "ablehnungZrt", text: "LF sieht eine Zuordnungsermächtigung", wenn: "zeitreihentyp", wahl: { antworten: { option: "nein", antworten: { E_0609: { "90": true } } } } },
      { id: "ablehnungBkv", text: "LF weiß nichts von einer Deaktivierung", wenn: ["!stilllegung", "!zeitreihentyp"], wahl: { antworten: { option: "nein", antworten: { E_0609: { "100": false } } } } },
      { id: "egSchweigt", text: "E/G antwortet nicht", wenn: ["!stilllegung", "luecke"], wahl: { egAntwort: { option: "keine" } } },
      { id: "egLehntAb", text: "E/G lehnt ab", wenn: ["!stilllegung", "luecke"], wahl: { egAntwort: { option: "nein", antworten: { E_0615: { "50": false } } } } }
    ],
    aufgaben: aufgaben,
    nachrichten: nachrichten,
    namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufVersorgung === "undefined" ? require("./ablauf-versorgung.js") : ablaufVersorgung);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufLieferende);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufLieferende;
