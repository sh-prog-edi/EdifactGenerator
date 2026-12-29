// ablauf-msb-ende.js - Ablauf „Ende des Messstellenbetriebs Strom“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: WiM Strom Teil 1 (BK6-24-174),
// Kap. 2.4 Ende Messstellenbetrieb und 2.5 Verpflichtung gMSB; Gerätewechsel und Geräteübernahme aus ablauf-messstelle.js.
//
// Ein MSB (hier MSBA) meldet die Messlokation ab. Meldet sich kein neuer MSB an, fragt der NB den grundzuständigen (GMSB). Der übernimmt
// selbst oder verlangt, dass der MSBA weitermacht: höchstens einen Monat, nach einem Wechsel des Anschlussnutzers drei Monate.
// `grund` ist der Transaktionsgrund der Abmeldung:
//   E03 Vertrag beendet   E01 Ein- oder Auszug   Z33 Messlokation stillgelegt
//   ZG9, ZH1, ZH2 eine bestätigte, noch nicht begonnene Zuordnung wird aufgehoben
// Nach der Weiterverpflichtung (`nachher`) verschieben sich Anzeige und Wechsel auf das verschobene Ende (`laufend`).
var ablaufMsbEnde = (function (L, M) {
  "use strict";
  var STILL = "Z33", AUFHEBUNG = ["ZG9", "ZH1", "ZH2"], istAufhebung = function (l) { return AUFHEBUNG.indexOf(l.grund) >= 0; }, istNormal = function (l) { return l.grund !== STILL && !istAufhebung(l); };
  // n Monate später am selben Tag; gibt es ihn nicht, der Monatsletzte
  function monate(F, tag, n) {
    var t = tag.split("-").map(Number), m = t[1] - 1 + n, erster = (t[0] + Math.floor(m / 12)) + "-" + String(m % 12 + 1).padStart(2, "0") + "-01", letzter = F.plusTage(F.plusTage(erster.slice(0, 8) + "28", 4).slice(0, 8) + "01", -1);
    return erster.slice(0, 8) + String(Math.min(t[2], Number(letzter.slice(8)))).padStart(2, "0");
  }
  // Vom NB bestätigtes Ende: zu spät abgemeldet, dann 20 Werktage nach der Abmeldung
  function ende(l, F) {
    if (l.grund === STILL) return F.plusTage(l.ausbau, 1);
    var frueh = F.werktag(l.abmeldung, 20);
    return istNormal(l) && frueh > l.beginn ? frueh : l.beginn;
  }
  var laengstens = function (l, F) { return monate(F, ende(l, F), l.grund === "E01" ? 3 : 1); };
  var verschoben = function (l, F) { var m = laengstens(l, F); return l.verschoben > m ? m : l.verschoben; };
  var werktagAb = function (F, tag) { return F.istWerktag(tag) ? tag : F.werktag(tag, 1); };

  var KEIN_ENDE = ["abgelehnt", "Der NB hat die Abmeldung abgelehnt."], AUS = ["still", "Die Messlokation ist außer Betrieb und braucht keinen MSB."], AUF = ["aufhebung", "Die Zuordnung hat noch nicht begonnen. Der bisherige MSB bleibt zugeordnet."], NEUER = ["neuerMsb", "Ein neuer MSB hat sich angemeldet, es geht mit „Beginn Messstellenbetrieb“ weiter."];
  var VORHER = [KEIN_ENDE, AUS, AUF, NEUER], WEITER = ["weiterverpflichtet", "Der MSBA macht vorübergehend weiter."];
  var G = M.teile("GMSB", "gmsb", VORHER.concat([WEITER]));

  // ---- Zeitleiste ----
  var aktion = function (teil, nr, titel, von, an, pids, wenn, ohne, mehr) { return Object.assign({ teil: teil, nr: nr, titel: titel, von: von, an: an, pids: pids, wenn: wenn, ohne: ohne }, mehr); };
  var SELBST = "Der gMSB übernimmt selbst.", E = function (texte) { return VORHER.concat(texte); }, V = E([WEITER[1]]);
  var ref = function (teil, nr, titel, von, an, wenn, ohne, mehr) { return aktion(teil, nr, "ref " + titel, von, an, [], wenn, ohne, Object.assign({ ref: true }, mehr)); };
  var aktionen = [
    aktion("E", "1", "Abmeldung", "MSBA", "NB", ["55051"], undefined, undefined, { hinweis: "Spätestens 20 Werktage vor dem gewünschten Ende. Bei einer Stilllegung unverzüglich nach dem Ausbau, das Ende ist dann der Tag danach, 0 Uhr." }),
    aktion("E", "2", "Antwort auf Abmeldung", "NB", "MSBA", ["55052", "55053"], undefined, undefined, { frist: { art: "ÜT", nach: "55051", wt: 7 }, hinweis: "Bestätigt wird vorläufig. Zieht die Stilllegung auch die Marktlokation mit, nennt der NB kein Ende: Es folgt aus dem Lieferende von NB an LF." }),
    aktion("E", "3", "Verpflichtungsanfrage", "NB", "GMSB", ["55168"], "anfrage", E(["Der NB fragt nicht an."]), { hinweis: "Hat sich bis zum 8. Werktag vor dem Ende kein neuer MSB angemeldet, droht eine Lücke." }),
    aktion("E", "4", "Antwort auf Verpflichtungsanfrage", "GMSB", "NB", ["55169", "55170"], "anfrage", E(["Der NB fragt nicht an."]), { frist: { art: "ÜT", nach: "55168", wt: 1 }, hinweis: "Mit der Bestätigung übernimmt der gMSB selbst, mit der Ablehnung verlangt er die Weiterverpflichtung des MSBA." }),
    aktion("E", "5", "Weiterverpflichtung des MSB", "NB", "MSBA", ["17002"], "weiter", E([SELBST]), { frist: { art: "ÜT", nach: "55170", wt: 1 }, hinweis: "Höchstens ein Monat, nach einem Wechsel des Anschlussnutzers drei Monate." }),
    aktion("E", "6", "Antwort auf Weiterverpflichtung", "MSBA", "NB", ["19003"], "weiter", E([SELBST]), { frist: { art: "ÜT", nach: "17002", wt: 1 } }),
    aktion("E", "5", "Verlängerung der Weiterverpflichtung", "NB", "MSBA", ["17002_2"], ["weiter", "verlaengern"], E([["!weiter", SELBST], "Es gibt keine Verlängerung."]), { zusatz: "Verlängerung", fristText: "vor dem verschobenen Ende" }),
    aktion("E", "6", "Antwort auf die Verlängerung", "MSBA", "NB", ["19003_2", "19004"], ["weiter", "verlaengern"], E([["!weiter", SELBST], "Es gibt keine Verlängerung."]), { zusatz: "Verlängerung", frist: { art: "ÜT", nach: "17002_2", wt: 1 } }),
    aktion("E", "7", "Aufforderung zur Übernahme der einzelnen Messlokation durch den gMSB", "NB", "GMSB", ["55168_7"], "nachher", E([SELBST, WEITER]).concat([["!weiter", SELBST], WEITER[1]]), { fristText: "unverzüglich, wenn sonst kein MSB zugeordnet wäre", hinweis: "Dieselbe Prüf-ID wie Nr. 3, mit der Kategorie Z40 „Aufforderung“." }),
    aktion("E", "8", "ref Verpflichtung gMSB", "GMSB", "NB", ["21010"], "nachher", E([["!weiter", "Siehe Nr. 10."], WEITER[1]]), { ref: true, verweis: "V3", hinweis: "Steht im Abschnitt „Verpflichtung gMSB“." }),
    ref("E", "9", "Stammdatenänderung vom NB (verantwortlich) ausgehend", "NB", undefined, ["weiter", "~nachher"], E([["!weiter", SELBST], "Der MSBA macht nicht weiter."]), { anText: "alle Berechtigten", hinweis: "Der MSB ist „in der Ausübung der Weiterverpflichtung“." }),
    aktion("E", "10", "ref Verpflichtung gMSB", "GMSB", "NB", ["21010"], "selbst", E(["Der gMSB verlangt zuerst die Weiterverpflichtung."]), { ref: true, verweis: "V3", hinweis: "Steht im Abschnitt „Verpflichtung gMSB“." }),

    aktion("V", "1", "ref Gerätewechsel", "GMSB", "MSBA", ["17009"], ["gmsb", "wechsel"], VORHER.concat([WEITER, "Der gMSB übernimmt die Geräte."]), { ref: true, verweis: "W1", fristText: "spätestens 4 Werktage vor dem Ende", hinweis: "Steht im Abschnitt „Gerätewechsel“. Der gMSB handelt wie ein MSBN." }),
    aktion("V", "2", "ref Geräteübernahme", "GMSB", "MSBA", ["35001"], ["gmsb", "uebernahme"], VORHER.concat([WEITER, "Der gMSB wechselt die Geräte."]), { ref: true, verweis: "U1", fristText: "spätestens 4 Werktage vor dem Ende", hinweis: "Steht im Abschnitt „Geräteübernahme“. Der gMSB handelt wie ein MSBN." }),
    aktion("V", "3", "Bestätigung der Übernahme des Messstellenbetriebes", "GMSB", "NB", ["21010"], "gmsb", V, { fristText: "unverzüglich nach dem Abschluss", hinweis: "Geht weder Wechsel noch Übernahme, bestätigt der gMSB den letzten Tag des Realisierungskorridors und bildet bis zum Wechsel Ersatzwerte." }),
    aktion("V", "4", "Information über Neuzuordnung", "NB", "MSBA", ["21018"], "gmsb", V, { fristText: "unmittelbar nach Nr. 3", hinweis: "Damit endet die Zuordnung des MSBA." }),
    ref("V", "5", "Stammdatenänderung vom NB (verantwortlich) ausgehend", "NB", undefined, "gmsb", V, { anText: "alle Berechtigten", hinweis: "Nennt den gMSB und seinen Zuordnungsbeginn." }),
    ref("V", "6", "Übermittlung der Berechnungsformel", "NB", "GMSB", "gmsb", V, { hinweis: "Für jede Marktlokation im Lokationsbündel." }),
    ref("V", "7", "Beendigung der Übermittlung von Werten an ESA durch MSB", "MSBA", undefined, "gmsb", V, { hinweis: "Nur wenn der MSBA Werte an einen ESA übermittelt." }),
    ref("V", "8", "Beendigung einer Konfiguration vom MSB", "MSBA", undefined, "gmsb", V, { hinweis: "Nur wenn NB oder LF beim MSBA eine Konfiguration bestellt haben." }),
    ref("V", "9", "Bestellung Beendigung einer Konfiguration an MSB", "MSBA", undefined, "gmsb", V, { hinweis: "Nur wenn der MSBA weiterer MSB einer bestellten Konfiguration ist." })
  ].concat(G.aktionen);

  // ---- Aufgaben ----
  var FERTIG = { anfrage: false, neuerMsb: false, selbst: false, weiter: false, nachher: false, verlaengern: false, weiterverpflichtet: false, gmsb: false };
  var bestaetigen = function (id, text, code, wenn, setzt) { return { id: id, text: text, wenn: wenn, code: code, ebd: "S_0059", nachrichten: ["55052"], setzt: Object.assign({ abgelehnt: false }, setzt) }; };
  var ablehnen = function (code, text, wenn) { return { id: "nein" + code, text: text, wenn: wenn, code: code, ebd: "S_0060", nachrichten: ["55053"], setzt: Object.assign({}, FERTIG, { abgelehnt: true }) }; };
  var weiter = function (code, text) { return { id: "weiter" + code, text: text, code: code, ebd: "S_0064", nachrichten: ["55170"], setzt: { selbst: false, weiter: true } }; };
  var aufgaben = [
    { id: "abmelden", rolle: "MSBA", titel: "Messlokation beim NB abmelden", hinweis: "Zuständig bleibt der MSBA, bis der NB einen anderen MSB zugeordnet hat.", optionen: [{ id: "senden", text: "Abmeldung senden", nachrichten: ["55051"] }] },
    { id: "abmeldungPruefen", rolle: "NB", titel: "Abmeldung prüfen", auf: "55051", hinweis: "Die Antworten stehen in den Codelisten S_0059 und S_0060 (E_0202). Eine zu späte Abmeldung verschiebt der NB auf den nächstmöglichen Termin.", optionen: [
      bestaetigen("ja", "Vorläufig bestätigen", "E15", ["normal", "abmeldungRechtzeitig"]), bestaetigen("termin", "Zum nächstmöglichen Termin bestätigen", "Z01", ["normal", "!abmeldungRechtzeitig"]),
      bestaetigen("still", "Bestätigen, die Messlokation ist stillgelegt", "E15", "still", FERTIG), bestaetigen("aufheben", "Bestätigen, die künftige Zuordnung entfällt", "E15", "aufhebung", FERTIG),
      ablehnen("E17", "Ablehnen, Frist ist überschritten", "aufhebung"), ablehnen("Z09", "Ablehnen, Transaktionsgrund passt nicht")] },
    { id: "nachfolger", rolle: "NB", wenn: ["normal", "!abgelehnt"], titel: "Hat sich ein neuer MSB angemeldet?", hinweis: "Stand am 8. Werktag vor dem bestätigten Ende.", optionen: [
      { id: "nein", text: "Nein, den gMSB anfragen", nachrichten: ["55168"], setzt: { anfrage: true, neuerMsb: false } },
      { id: "ja", text: "Ja, die Anmeldung ist bestätigt", nachrichten: [], setzt: Object.assign({}, FERTIG, { neuerMsb: true }) }] },
    { id: "verpflichtungAntwort", rolle: "GMSB", wenn: "anfrage", titel: "Selbst übernehmen oder den MSBA weiterverpflichten?", auf: "55168", hinweis: "Die Antworten stehen in den Codelisten S_0063 und S_0064 (E_0240). Für „Weiterverpflichtung verlangt“ gibt es dort keinen eigenen Code.", optionen: [
      { id: "selbst", text: "Selbst übernehmen", code: "E15", ebd: "S_0063", nachrichten: ["55169"], setzt: { selbst: true, gmsb: true, weiter: false, nachher: false, verlaengern: false, weiterverpflichtet: false } },
      { id: "korrektur", text: "Selbst übernehmen und die Anschrift berichtigen", code: "Z44", ebd: "S_0063", nachrichten: ["55169"], eingabe: { feld: "hausnummerRichtig", text: "Richtige Hausnummer der Messlokation", vorschlag: ["hausnummer", "a"], max: 35 }, setzt: { selbst: true, gmsb: true, weiter: false, nachher: false, verlaengern: false, weiterverpflichtet: false } },
      weiter("Z09", "Weiterverpflichtung verlangen, Transaktionsgrund passt nicht"), weiter("E17", "Weiterverpflichtung verlangen, Anfrage kommt zu spät"), weiter("Z07", "Weiterverpflichtung verlangen, NB ist nicht berechtigt"), weiter("ZB6", "Weiterverpflichtung verlangen, Versicherung fehlt")] },
    { id: "verpflichten", rolle: "NB", wenn: "weiter", titel: "Den MSBA weiterverpflichten", hinweis: "Bis zum verschobenen Ende aus der Ausgangslage.", optionen: [{ id: "senden", text: "Weiterverpflichtung senden", nachrichten: ["17002"] }] },
    { id: "weiterAntwort", rolle: "MSBA", wenn: "weiter", titel: "Weiterverpflichtung prüfen", auf: "17002", hinweis: "Die Antworten stehen in den Codelisten S_0061 und S_0062 (E_0203). Ablehnen darf der MSBA nur eine Verlängerung über die Höchstdauer hinaus.", optionen: [
      { id: "ja", text: "Bestätigen", wenn: "!zuLang", code: "Z13", ebd: "S_0061", nachrichten: ["19003"] }, { id: "termin", text: "Nur bis zur Höchstdauer bestätigen", wenn: "zuLang", code: "Z14", ebd: "S_0061", nachrichten: ["19003"] }] },
    { id: "verlaengern", rolle: "NB", wenn: "weiter", titel: "Das verschobene Ende naht. Wie geht es weiter?", hinweis: "Hat sich bis dahin ein neuer MSB angemeldet, endet die Weiterverpflichtung mit dessen Zuordnung.", optionen: [
      { id: "verlaengern", text: "Weiterverpflichtung verlängern", nachrichten: ["17002_2"], setzt: { verlaengern: true } },
      { id: "neuer", text: "Ein neuer MSB ist angemeldet", nachrichten: [], setzt: { verlaengern: false, nachher: false, gmsb: false, weiterverpflichtet: true } }] },
    { id: "verlaengerungAntwort", rolle: "MSBA", wenn: ["weiter", "verlaengern"], titel: "Verlängerung prüfen", auf: "17002_2", optionen: [
      { id: "nein", text: "Ablehnen, Höchstdauer ist überschritten", wenn: "ueberHoechstdauer", code: "Z22", ebd: "S_0062", nachrichten: ["19004"], setzt: { nachher: true, gmsb: true, weiterverpflichtet: false } },
      { id: "ja", text: "Bestätigen", wenn: "!ueberHoechstdauer", code: "Z13", ebd: "S_0061", nachrichten: ["19003_2"], setzt: { nachher: false, gmsb: false, weiterverpflichtet: true } }] },
    { id: "auffordern", rolle: "NB", wenn: "nachher", titel: "Den gMSB zur Übernahme auffordern", hinweis: "Nach dem verschobenen Ende hätte die Messlokation sonst keinen MSB.", optionen: [{ id: "senden", text: "Aufforderung senden", nachrichten: ["55168_7"] }] }
  ].concat(G.aufgaben, [
    { id: "uebernehmen", rolle: "GMSB", wenn: "gmsb", titel: "Dem NB die Übernahme bestätigen", optionen: [
      { id: "ja", text: "Übernahme bestätigen", wenn: "!geraeteNein", nachrichten: ["21010"] },
      { id: "spaet", text: "Übernahme zum letzten Tag des Korridors bestätigen", wenn: "geraeteNein", nachrichten: ["21010"], angaben: { letzterTag: true } }] },
    { id: "informieren", rolle: "NB", wenn: "gmsb", titel: "Den MSBA über die Neuzuordnung informieren", optionen: [{ id: "senden", text: "Information senden", nachrichten: ["21018"] }] }]);

  // ---- Nachrichten ----
  var GRUND = ["STS+7", "9013", "grund"], MELO = ["LOC+Z17", "3225", "melo"], TERMIN = [{ wenn: "!aufhebung", felder: [["DTM+93", "2380", "ende"]] }, { wenn: "aufhebung", felder: [["DTM+92", "2380", "ende"]] }];
  var anfrage = function (kategorie, zeit, termin) { return M.mitStammdaten({ von: "NB", an: "GMSB", zeit: zeit, felder: [["BGM+" + kategorie, "1001", "=" + kategorie], ["DTM+76", "2380", termin], GRUND] }); };
  var weiterverpflichten = function (zeit, termin) { return { format: "ORDERS", von: "NB", an: "MSBA", zeit: zeit, felder: [["DTM+Z02", "2380", termin], ["LOC+172", "3225", "melo"], ["RFF+Z18", "1154", "malo"]] }; };
  var ordrsp = function (zeit, bezug, termin) { return { format: "ORDRSP", von: "MSBA", an: "NB", zeit: zeit, bezug: bezug, bezugFeld: "RFF+ON", felder: M.ajt().concat([["DTM+Z02", "2380", termin]]) }; };
  var iftsta = function (zeit, von, an, felder) { return { format: "IFTSTA", von: von, an: an, zeit: zeit, felder: [["LOC+172", "3225", "melo"], ["DTM+293", "2380", "zuordnung"]].concat(felder) }; };
  var nachrichten = Object.assign({
    "55051": { von: "MSBA", an: "NB", zeit: ["A", 0, "10:00"], felder: [GRUND, MELO], felderBei: [{ wenn: "!aufhebung", felder: [["DTM+93", "2380", "gewuenscht"]] }, { wenn: "aufhebung", felder: [["DTM+92", "2380", "ende"]] }] },
    "55052": { von: "NB", an: "MSBA", zeit: ["A", 4, "10:00"], bezug: "55051", antwort: true, felder: [GRUND, ["STS+7", "9013", "ergaenzung", "", "", 1], ["LOC+Z16", "3225", "malo"], MELO], felderBei: TERMIN.slice(1).concat({ wenn: ["!aufhebung", "!maloStill"], felder: TERMIN[0].felder }) },
    "55053": { von: "NB", an: "MSBA", zeit: ["A", 4, "10:00"], bezug: "55051", antwort: true, felder: [GRUND, MELO] },
    "55168": anfrage("E01", ["N", 0, "10:00"], "ende"), "55168_7": anfrage("Z40", ["V", -10, "10:00"], "verschoben"),
    "55169": M.mitStammdaten({ von: "GMSB", an: "NB", zeit: ["N", 1, "10:00"], bezug: "55168", antwort: true, felder: [["DTM+76", "2380", "ende"], GRUND] }),
    "55170": { von: "GMSB", an: "NB", zeit: ["N", 1, "10:00"], bezug: "55168", antwort: true, felder: [GRUND, MELO] },
    "17002": weiterverpflichten(["N", 2, "10:00"], "gefordert"), "17002_2": weiterverpflichten(["V", -12, "10:00"], "verlaengert"),
    "19003": ordrsp(["N", 3, "10:00"], "17002", "verschoben"), "19003_2": ordrsp(["V", -11, "10:00"], "17002_2", "verlaengert"), "19004": ordrsp(["V", -11, "10:00"], "17002_2", "verlaengert"),
    "21010": iftsta(["W", 1, "14:00"], "GMSB", "NB", []), "21018": iftsta(["W", 2, "10:00"], "NB", "MSBA", [["NAD+DEB", "3039", "GMSB"]])
  }, G.nachrichten);

  var reihenfolge = [];
  [["still", ["E"]], ["aufhebung", ["E"]]].forEach(function (x) { reihenfolge.push(x); });
  [["wechsel", "uebernahme", ["W", "U"]], ["wechsel", "!uebernahme", ["W"]], ["!wechsel", "uebernahme", ["U"]]].forEach(function (g) { reihenfolge.push([[g[0], g[1]], ["E", "V"].concat(g[2])]); });
  var opt = function (wenn, inhalt) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: inhalt }] }; };
  // Alle Termine, die auf das bestätigte oder das verschobene Ende zurückgehen
  var tage = function (l, F, nachher) { var v = verschoben(l, F); return nachher ? { anzeigeTag: F.werktag(v, -8), tag: werktagAb(F, v) } : { anzeigeTag: l.anzeige, tag: l.wechsel }; };

  return {
    id: "msbEnde", titel: "Ende des Messstellenbetriebs Strom", gruppe: "WiM Strom", umfang: "Abmeldung einer Messlokation, Weiterverpflichtung und Übernahme durch den grundzuständigen MSB", seite: L.seite, hauptteil: "E",
    kurz: { GMSB: "gMSB" }, rollen: { MSBA: "Messstellenbetreiber, der abmeldet", NB: "Netzbetreiber", GMSB: "Grundzuständiger Messstellenbetreiber" },
    ohneRolle: { GMSB: { wenn: "!normal", text: "Hier wird kein neuer MSB gebraucht: Die Messlokation ist stillgelegt oder der bisherige MSB bleibt zugeordnet." } },
    faelle: [{ id: "vertragsende", text: "Vertrag endet, Gerätewechsel" }, { id: "auszug", text: "Auszug, Geräteübernahme" }, { id: "verspaetet", text: "Zu spät abgemeldet" }, { id: "stilllegung", text: "Messlokation stillgelegt" }, { id: "stilllegungMalo", text: "Auch Marktlokation stillgelegt" }, { id: "aufhebung", text: "Künftige Zuordnung aufheben" }],
    lage: {
      termine: function (beginn, F, fall) {
        var spaet = fall === "verspaetet", still = /^stilllegung/.test(fall || ""), l = { beginn: beginn, grund: fall === "auszug" ? "E01" : still ? STILL : fall === "aufhebung" ? "ZH2" : "E03", ausbau: F.werktag(beginn, -5) };
        l.abmeldung = still ? F.werktag(l.ausbau, 1) : F.werktag(beginn, spaet ? -12 : -25);
        var e = still ? beginn : ende(l, F), hoechstens = monate(F, e, l.grund === "E01" ? 3 : 1);
        return Object.assign({}, M.termine, l, { maloStill: fall === "stilllegungMalo", verschoben: hoechstens, verlaengert: monate(F, hoechstens, 1), anzeige: F.werktag(e, -5), wechsel: werktagAb(F, e), geraete: fall === "auszug" ? "uebernahme" : "wechsel", MSBA: "9900000000606", GMSB: "9900000000505" });
      },
      vergangen: ["ausbau"],
      merkmale: function (l, F) {
        var gueltig = F.istTag(l.verschoben) && F.istTag(l.verlaengert) && F.istTag(l.abmeldung) && F.istTag(l.beginn);
        return Object.assign({ normal: istNormal(l), still: l.grund === STILL, aufhebung: istAufhebung(l), maloStill: l.grund === STILL && !!l.maloStill, msba: true, wechselRechtzeitig: true,
          zuLang: istNormal(l) && gueltig && l.verschoben > laengstens(l, F), ueberHoechstdauer: istNormal(l) && gueltig && l.verlaengert > laengstens(l, F) }, M.merkmale(l));
      },
      laufend: function (l, merkmale, angaben, F) { if (!istNormal(l)) return M.fristen(F, l.abmeldung); var t = tage(l, F, merkmale.nachher); return Object.assign({ anzeigeTag: t.anzeigeTag, tag: t.tag, nachher: !!merkmale.nachher }, M.fristen(F, t.tag)); },
      anker: function (l, F) {
        if (!istNormal(l)) return { A: l.abmeldung, N: l.abmeldung, V: l.abmeldung, G: l.abmeldung, W: l.abmeldung };   // nur die Abmeldung und ihre Antwort
        var t = tage(l, F, l.nachher), e = ende(l, F);
        return { A: l.abmeldung, N: F.werktag(e, -7), V: verschoben(l, F), G: l.anzeigeTag || t.anzeigeTag, W: l.tag || t.tag };
      },
      frist: function (l, F, a) {
        if (a.teil !== "E") return null;
        if (a.nr === "1") return istNormal(l) ? { art: "ÜT", bis: F.werktag(l.beginn, -20) } : null;
        return a.nr === "3" && istNormal(l) ? { art: "ÜT", von: F.werktag(ende(l, F), -8), bis: F.werktag(ende(l, F), -5) } : null;
      },
      werte: function (l, alle, F) {
        var w = { grund: l.grund, ergaenzung: l.grund !== STILL ? "" : l.maloStill ? "ZZB" : "ZZC", gewuenscht: F.datum(l.grund === STILL ? ende(l, F) : l.beginn), ende: F.datum(ende(l, F)), MSBA: l.MSBA, GMSB: l.GMSB };
        if (!istNormal(l)) return w;
        var t = tage(l, F, l.nachher), e = l.nachher ? verschoben(l, F) : ende(l, F);
        return Object.assign(M.werte(Object.assign({}, l, { wechsel: t.tag }), alle, F), w, { kuenftig: l.GMSB, betreiberart: "Z39", grundzustaendig: l.GMSB, gefordert: F.datum(l.verschoben), verschoben: F.datum(verschoben(l, F)), verlaengert: F.datum(l.verlaengert),
          zuordnung: F.datum(alle.letzterTag ? F.werktag(e, 9) : t.tag), messstrasse: l.strasse + "||" + (alle.hausnummerRichtig || l.hausnummer) });
      },
      angaben: function (l) {
        var n = istNormal(l);
        return { rollen: ["MSBA", "NB"].concat(n ? ["GMSB", "LFN", "UENB", "EIGNER"] : []), verschieden: [["MSBA", "NB"]].concat(n ? [["MSBA", "GMSB"]] : []), bilanzkreise: [], anker: n ? ["A", "N", "V", "G", "W"] : ["A"],
          termine: [["abmeldung", "Abmeldung"]].concat(l.grund === STILL ? [["ausbau", "Ausbau"]] : [["beginn", istAufhebung(l) ? "Bestätigter Beginn" : "Gewünschtes Ende"]], n ? [["verschoben", "Weiterverpflichtung bis"], ["verlaengert", "Verlängerung bis"], ["anzeige", "Anzeige oder Anfrage beim MSBA"], ["wechsel", "Wechsel oder Übernahme"]] : []) };
      },
      einwaende: function (l, feld, F) {
        if (l.grund === STILL) return feld("abmeldung", l.abmeldung >= l.ausbau, "Der MSB meldet nach dem Ausbau ab.");
        feld("abmeldung", l.abmeldung < l.beginn, istAufhebung(l) ? "Aufheben lässt sich nur eine Zuordnung, die noch nicht begonnen hat." : "Die Abmeldung muss vor dem gewünschten Ende liegen.");
        if (istAufhebung(l)) return;
        var e = ende(l, F), frueh = F.werktag(e, -6), spaet = F.werktag(l.wechsel, -4), v = verschoben(l, F);
        feld("verschoben", l.verschoben > e, "Die Weiterverpflichtung geht über das bestätigte Ende hinaus: nach dem " + F.datumMitTag(e) + ".");
        feld("verschoben", F.werktag(v, -12) > F.werktag(e, -4), "Für die Verlängerung braucht die Weiterverpflichtung mindestens neun Werktage.");
        feld("verlaengert", l.verlaengert > v, "Die Verlängerung geht über die Weiterverpflichtung hinaus: nach dem " + F.datumMitTag(v) + ".");
        M.einwaende(l, feld, F, e);
        feld("anzeige", l.anzeige > frueh && l.anzeige <= spaet, "Die Anzeige liegt nach der Antwort des gMSB am " + F.datumMitTag(frueh) + " und spätestens vier Werktage vor dem Wechsel, am " + F.datumMitTag(spaet) + ".");
        if (l.geraete !== "wechsel") feld("wechsel", F.werktag(l.anzeige, 4) < l.wechsel, "Angebot und Bestellung brauchen hier fünf Werktage. Den Wechsel später legen.");
      },
      kurz: function (l, F) { return ({ E03: "Vertragsende", E01: "Auszug", Z33: "Stilllegung" }[l.grund] || "Aufhebung der Zuordnung") + " zum " + F.datumMitTag(l.grund === STILL ? ende(l, F) : l.beginn); },
      felder: [["Vorgang"], ["stand", "Formatstand"], ["grund", "Anlass der Abmeldung", "breit"], ["abmeldung", "Abmeldung am"], ["beginn", "Gewünschtes Ende oder bestätigter Beginn"], ["ausbau", "Ausbau der Geräte am"], ["maloStill", "Auch die Marktlokation wird stillgelegt"],
        ["Weiterverpflichtung", "", "Gebraucht wird sie, wenn der gMSB nicht gleich selbst übernimmt."], ["verschoben", "Weiterverpflichtung bis"], ["verlaengert", "Verlängerung bis"],
        ["Geräte"], ["geraete", "Umfang", "breit"], ["altgeraet", "Bisheriger Zähler", "breit"], ["anzeige", "Anzeige oder Anfrage beim MSBA am"], ["wechsel", "Wechsel oder Übernahme am"], ["zaehler", "Zählernummer"], ["gateway", "Smartmeter-Gateway"], ["steuergeraet", "Technische Steuereinrichtung"], ["EIGNER", "Anderer MSB als Eigentümer (für Ablehnungen)"],
        ["Marktpartner (MP-ID)"], ["MSBA", "MSBA"], ["GMSB", "gMSB"], ["NB", "NB"], ["LFN", "LF"], ["UENB", "ÜNB"], ["Messlokation"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["verbrauch", "Vorjahresverbrauch in kWh"],
        ["Kunde und Anschrift"], ["nachname", "Nachname"], ["vorname", "Vorname"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: { maloStill: [] },
      auswahl: (function () {
        var mehr = ["beginn", "verschoben", "verlaengert", "geraete", "altgeraet", "anzeige", "wechsel", "zaehler", "GMSB", "LFN", "UENB", "EIGNER"];
        return Object.assign({ grund: [["E03", "Vertrag zwischen Kunde und MSB ist beendet", mehr], ["E01", "Ein- oder Auszug, Wechsel des Anschlussnutzers", mehr], [STILL, "Messlokation ist außer Betrieb genommen", ["ausbau", "maloStill"]],
          ["ZG9", "Aufhebung einer künftigen Zuordnung wegen Auszug des Kunden", ["beginn"]], ["ZH1", "Aufhebung einer künftigen Zuordnung wegen Stilllegung", ["beginn"]], ["ZH2", "Aufhebung einer künftigen Zuordnung wegen aufgehobenem Vertragsverhältnis", ["beginn"]]] }, M.auswahl);
      })()
    },
    start: M.start, abgeleitet: M.abgeleitet, reihenfolge: reihenfolge, tatsachen: { abmeldungRechtzeitig: "55051" }, weichen: M.weichen,
    schluss: [
      { wenn: ["abgelehnt", "aufhebung"], titel: "Die Aufhebung ist abgelehnt", text: "Die künftige Zuordnung bleibt bestehen. Der MSB klärt den Grund und meldet bei Bedarf neu." },
      { wenn: "abgelehnt", titel: "Die Abmeldung ist abgelehnt", text: "Der MSBA bleibt zugeordnet. Er klärt den Grund und meldet bei Bedarf neu ab." },
      { wenn: "maloStill", gut: true, titel: "Die Stilllegung ist bestätigt", text: "Die Zuordnung des MSB endet mit der Stilllegung der Marktlokation, siehe Kette „Lieferende von NB an LF“. Bis dahin liefert er weiter Werte, bei Bedarf Nullwerte." },
      { wenn: "still", gut: true, titel: "Die Zuordnung endet mit der Stilllegung", text: "Ab dem Tag nach dem Ausbau, 0 Uhr, ist der Messlokation kein MSB mehr zugeordnet." },
      { wenn: "aufhebung", gut: true, titel: "Die künftige Zuordnung ist aufgehoben", text: "Der bisherige MSB bleibt zugeordnet." },
      { wenn: "neuerMsb", gut: true, titel: "Ein neuer MSB folgt", text: "Seine Anmeldung hat Vorrang. Weiter geht es wie in der Kette „Messstellenbetreiberwechsel Strom“." },
      { wenn: ["weiterverpflichtet", "verlaengern"], gut: true, titel: "Der MSBA macht vorübergehend weiter", text: "Die Verlängerung ist bestätigt. Danach braucht es einen neuen MSB oder die Übernahme durch den gMSB." },
      { wenn: "weiterverpflichtet", gut: true, titel: "Nach der Weiterverpflichtung folgt ein neuer MSB", text: "Bis zu dessen Zuordnung hat der MSBA weitergemacht." },
      { gut: true, titel: "Der gMSB ist zugeordnet", text: "Die Zuordnung des MSBA ist beendet, ab demselben Zeitpunkt ist der gMSB zuständig." }],
    teile: [
      { id: "E", titel: "Ende Messstellenbetrieb", quelle: "WiM Strom Teil 1, Kap. 2.4", diagramm: { rollen: ["MSBA", "NB", "GMSB"], stellen: [110, 345, 570], start: ["1", "3", "5"], antwort: ["2", "4", "6"], inhalt: ["1", "2",
        { art: "alt", zweige: [{ wenn: "bei Zustimmung, wenn kein neuer MSB vorhanden und die Messlokation nicht außer Betrieb genommen werden soll", inhalt: ["3", "4",
          { art: "alt", zweige: [{ wenn: "gMSB verlangt die Weiterverpflichtung", inhalt: ["5", "6", { art: "alt", zweige: [{ wenn: "bei Ablehnung durch den wMSB", inhalt: ["7", "8"] }, { wenn: "else", inhalt: ["9"] }] }] }, { wenn: "else", inhalt: ["10"] }] }] },
          { wenn: "else: keine weiteren Verpflichtungen", inhalt: [] }] }] } },
      { id: "V", titel: "Verpflichtung gMSB", quelle: "WiM Strom Teil 1, Kap. 2.5", wenn: "normal", diagramm: { rollen: ["NB", "GMSB", "MSBA"], start: [], antwort: [], inhalt: [
        { art: "par", zweige: [{ wenn: "wenn gMSB Gerätewechsel beabsichtigt durchzuführen", inhalt: ["1"] }, { wenn: "wenn gMSB Geräteübernahme beabsichtigt durchzuführen", inhalt: ["2"] }] }, "3", "4", "5", "6",
        opt("wenn Übermittlung von Werten an ESA durchgeführt wird", ["7"]),
        opt("wenn eine vom NB oder LF bestellte Konfiguration zu beenden ist", [{ art: "alt", zweige: [{ wenn: "wenn MSBA der MSB der direkt betroffenen Lokation der zu beendenden Konfiguration ist", inhalt: ["8"] }, { wenn: "else", inhalt: ["9"] }] }])] } }].concat(G.teile),
    aktionen: aktionen, ebd: {},
    wege: [
      { id: "selbst", text: "gMSB übernimmt sofort", wenn: "normal", wahl: {} },
      { id: "weiter", text: "MSBA wird weiterverpflichtet, dann gMSB", wenn: ["normal", "ueberHoechstdauer"], wahl: { verpflichtungAntwort: { option: "weiterZ09" } } },
      { id: "neuer", text: "Neuer MSB hat sich angemeldet", wenn: "normal", wahl: { nachfolger: { option: "ja" } } },
      { id: "keinTermin", text: "MSBA widerspricht dem Gerätewechsel", wenn: ["normal", "wechsel"], wahl: { anzeigePruefen: { option: "fremd" } } },
      { id: "bestaetigt", text: "NB bestätigt", wenn: "!normal", wahl: {} },
      { id: "abgelehnt", text: "NB lehnt ab", wahl: { abmeldungPruefen: { option: "neinZ09" } } }],
    aufgaben: aufgaben, nachrichten: nachrichten, namen: Object.assign({}, L.namen, M.namen)
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMessstelle === "undefined" ? require("./ablauf-messstelle.js") : ablaufMessstelle);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufMsbEnde);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufMsbEnde;
