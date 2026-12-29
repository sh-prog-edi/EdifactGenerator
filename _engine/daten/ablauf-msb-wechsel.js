// ablauf-msb-wechsel.js - Ablauf „Messstellenbetreiberwechsel Strom“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: WiM Strom Teil 1 (BK6-24-174),
// Kap. 2.2 Kündigung, 2.3 Beginn und 2.4 Ende Messstellenbetrieb; Gerätewechsel und Geräteübernahme aus ablauf-messstelle.js.
//
// Der neue MSB (MSBN) meldet die Messlokation beim NB an, einigt sich mit dem bisherigen (MSBA) über die Geräte und meldet dem NB
// das Ergebnis. Erst danach ordnet der NB ihn zu. `grund` ist der Transaktionsgrund der Anmeldung:
//   E03 Wechsel, mit oder ohne Kündigung durch den MSBN   E01 Ein- oder Auszug   E02 neue Messlokation, es gibt keinen MSBA
//   ZJ4 der grundzuständige MSB übernimmt, weil der bisherige kein iMS eingebaut hat
// Die Entscheidungsbäume E_0200 bis E_0204, E_0232 und E_0247 bestehen nur aus Codelisten (S_…), deshalb trägt jede Antwort ihren Code.
var ablaufMsbWechsel = (function (L, M) {
  "use strict";
  var NEU = "E02", ROLLOUT = "ZJ4";
  var bestaetigt = function (l) { return l.grund === NEU && l.inbetriebsetzung > l.beginn ? l.inbetriebsetzung : l.beginn; };
  var OHNE_KUENDIGUNG = "Der MSBN kündigt nicht. Der Kunde hat selbst gekündigt, zieht um oder es gibt keinen Vertrag.";
  var ENDE = ["ende", "Der MSBN verfolgt den Wechsel nach der abgelehnten Kündigung nicht weiter."], ABGELEHNT = ["abgelehnt", "Der NB hat die Anmeldung abgelehnt."];
  var KEIN_MSBA = ["erstmalig", "Die Messlokation ist neu, es gibt keinen MSBA."];
  var G = M.teile("MSBN", "angemeldet", [ENDE, ABGELEHNT, KEIN_MSBA]);
  var S = M.anLf("B", "9", "erfolgreich", [ENDE, ABGELEHNT, "Der Gesamtvorgang ist gescheitert, die Zuordnung ändert sich nicht."], ["W", 2]);

  // ---- Zeitleiste ----
  var beginn = function (nr, titel, von, an, pids, wenn, ohne, mehr) { return Object.assign({ teil: "B", nr: nr, titel: titel, von: von, an: an, pids: pids, wenn: wenn, ohne: ohne }, mehr); };
  var GEMELDET = ["schweigt", "Der MSBN hat sich nicht gemeldet, siehe Nr. 16."], OK = ["erfolgreich", "Der Gesamtvorgang ist erfolgreich abgeschlossen."], SCHEITERT = ["gescheitert", "Der Gesamtvorgang ist gescheitert."];
  var ref = function (nr, titel, von, an, mehr) { return beginn(nr, "ref " + titel, von, an, [], "erfolgreich", [ENDE, ABGELEHNT, "Der Gesamtvorgang ist gescheitert, die Zuordnung ändert sich nicht."], Object.assign({ ref: true }, mehr)); };
  var alt = function (nr, titel, hinweis) { return ref(nr, titel, "MSBA", undefined, { wenn: ["erfolgreich", "msba"], ohne: [ENDE, ABGELEHNT, KEIN_MSBA, "Der Gesamtvorgang ist gescheitert, der MSBA macht weiter."], anText: "", hinweis: hinweis }); };
  var NACH_ENDE = "Ein neuer MSB meldet sich an.";
  var spaeter = function (nr, titel, von, an) { return { teil: "E", nr: nr, titel: titel, von: von, an: an, ref: /^ref/.test(titel), pids: [], wenn: "nie", ohne: NACH_ENDE + (nr === "3" ? " Ohne ihn geht es weiter wie in der Kette „Ende des Messstellenbetriebs Strom“." : "") }; };
  var ABMELDUNG = [["erstmalig", "Die Messlokation ist neu, es gibt keinen MSBA."], ["rollout", "Der MSBA meldet nicht ab. Seine Zuordnung endet, sobald der NB den gMSB zuordnet."], "Der MSBA hat die Kündigung abgelehnt und meldet nicht ab."];
  var aktionen = [
    { teil: "K", nr: "1", titel: "Kündigung", von: "MSBN", an: "MSBA", pids: ["55039"], wenn: "kuendigung", ohne: OHNE_KUENDIGUNG, fristText: "keine", hinweis: "Zu einem festen Termin oder zum nächstmöglichen, jeweils 0 Uhr." },
    { teil: "K", nr: "2", titel: "Antwort der Kündigung", von: "MSBA", an: "MSBN", pids: ["55040", "55041"], wenn: "kuendigung", ohne: OHNE_KUENDIGUNG, frist: { art: "ÜT", nach: "55039", wt: 3 } },
    { teil: "K", nr: "3", titel: "ref Ende Messstellenbetrieb", von: "MSBA", an: "NB", ref: true, pids: ["55051"], wenn: ["kuendigung", "gekuendigt"], ohne: [["!kuendigung", OHNE_KUENDIGUNG], "Der MSBA hat die Kündigung abgelehnt."], hinweis: "Steht im nächsten Abschnitt.", verweis: "E1" },
    { teil: "K", nr: "4", titel: "ref Beendigung der Übermittlung von Werten an ESA durch MSB", von: "MSBA", anText: "ESA", ref: true, pids: [], wenn: ["kuendigung", "gekuendigt"], ohne: [["!kuendigung", OHNE_KUENDIGUNG], "Der MSBA hat die Kündigung abgelehnt."], hinweis: "Nur wenn der MSBA Werte an einen ESA übermittelt." },

    { teil: "E", nr: "1", titel: "Abmeldung", von: "MSBA", an: "NB", pids: ["55051"], wenn: "abmeldung", ohne: ABMELDUNG, frist: { art: "ÜT", vor: "beginn", wt: 20 }, hinweis: "Für den Wechsel nicht nötig: Der NB ordnet den MSBN auch ohne Abmeldung zu." },
    { teil: "E", nr: "2", titel: "Antwort auf Abmeldung", von: "NB", an: "MSBA", pids: ["55052", "55053"], wenn: "abmeldung", ohne: ABMELDUNG, frist: { art: "ÜT", nach: "55051", wt: 7 }, hinweis: "Bestätigt wird vorläufig. Mit der Anmeldung eines neuen MSB kann sich das Ende noch verschieben." },
    spaeter("3", "Verpflichtungsanfrage", "NB", "GMSB"), spaeter("4", "Antwort auf Verpflichtungsanfrage", "GMSB", "NB"), spaeter("5", "Weiterverpflichtung des MSB", "NB", "MSBA"), spaeter("6", "Antwort auf Weiterverpflichtung", "MSBA", "NB"),
    spaeter("7", "Aufforderung zur Übernahme der einzelnen Messlokation durch den gMSB", "NB", "GMSB"), spaeter("8", "ref Verpflichtung gMSB", "GMSB"), spaeter("9", "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", "NB"), spaeter("10", "ref Verpflichtung gMSB", "GMSB"),

    beginn("1", "Anmeldung", "MSBN", "NB", ["55042"], "~ende", ENDE[1], { hinweis: "Der MSBN versichert, dass ihn der Anschlussnutzer beauftragt hat. Bei einer neuen Messlokation genügen 7 Werktage Vorlauf." }),
    beginn("2", "Antwort auf Anmeldung", "NB", "MSBN", ["55043", "55044"], "~ende", ENDE[1], { frist: { art: "ÜT", nach: "55042", wt: 5 }, hinweis: "Mit der Bestätigung schickt der NB alle Daten, die der MSBN für seine Lokationen braucht. Die Bestätigung ist vorläufig." }),
    beginn("3", "Information über vorläufige Anmeldebestätigung", "NB", "MSBA", ["21007_A"], ["angemeldet", "msba"], [ENDE, KEIN_MSBA, ABGELEHNT[1]], { fristText: "gleichzeitig mit Nr. 2", hinweis: "Hält der MSBA die Zuordnung für unberechtigt, klärt er das direkt mit dem MSBN." }),
    beginn("4", "Information über vorläufige Anmeldebestätigung", "NB", "LFN", ["21007_L"], ["angemeldet", "msba"], [ENDE, KEIN_MSBA, ABGELEHNT[1]], { fristText: "gleichzeitig mit Nr. 2", hinweis: "Mit der Vorgangsnummer der Anmeldung. Damit kann der LF beim MSBN schon Konfigurationen bestellen, unter Vorbehalt." }),
    beginn("5", "ref Gerätewechsel", "MSBN", "MSBA", ["17009"], ["angemeldet", "msba", "wechsel"], [ENDE, ABGELEHNT, KEIN_MSBA, "Der MSBN übernimmt die Geräte."], { ref: true, verweis: "W1", hinweis: "Steht im Abschnitt „Gerätewechsel“." }),
    beginn("6", "ref Geräteübernahme", "MSBN", "MSBA", ["35001"], ["angemeldet", "msba", "uebernahme"], [ENDE, ABGELEHNT, KEIN_MSBA, "Der MSBN wechselt die Geräte."], { ref: true, verweis: "U1", hinweis: "Steht im Abschnitt „Geräteübernahme“." }),
    beginn("7", "Mitteilung über Gesamtvorgang", "MSBN", "NB", ["21010", "21009"], ["angemeldet", "~schweigt"], [ENDE, ABGELEHNT, "Der MSBN hat sich nicht gemeldet."], { hinweis: "Mit dem Tag, an dem der Wechsel oder die Übernahme abgeschlossen war, oder mit dem Scheitern." }),
    beginn("8", "Antwort auf Mitteilung über Gesamtvorgang", "NB", "MSBN", ["21012", "21011"], ["angemeldet", "~schweigt"], [ENDE, ABGELEHNT, "Der MSBN hat sich nicht gemeldet."], { frist: { art: "ÜT", nach: "21010", wt: 1 }, hinweis: "Der NB ordnet den MSBN ab 0 Uhr des gemeldeten Tages zu und beendet damit die Zuordnung des MSBA." }),
    S.aktionen[0], S.aktionen[1], S.aktionen[2],
    ref("10", "Übermittlung der Berechnungsformel", "NB", "MSBN", { hinweis: "Für jede Marktlokation im Lokationsbündel." }),
    alt("11", "Beendigung der Übermittlung von Werten an ESA durch MSB", "Nur wenn der MSBA Werte an einen ESA übermittelt."),
    alt("12", "Beendigung einer Konfiguration vom MSB", "Nur wenn NB oder LF beim MSBA eine Konfiguration bestellt haben."),
    alt("13", "Bestellung Beendigung einer Konfiguration an MSB", "Nur wenn der MSBA weiterer MSB einer bestellten Konfiguration ist."),
    beginn("14", "Information über Scheitern der Zuordnung", "NB", "MSBA", ["21011_A"], ["gescheitert", "msba"], [ENDE, ABGELEHNT, OK, GEMELDET, KEIN_MSBA[1]], { fristText: "unverzüglich nach Nr. 8", hinweis: "Der MSBA bleibt zugeordnet. Will er das nicht, meldet er mit „Ende Messstellenbetrieb“ ab." }),
    beginn("15", "Information über Scheitern der Zuordnung", "NB", "LFN", ["21011_L"], ["gescheitert", "msba"], [ENDE, ABGELEHNT, OK, GEMELDET, "Der LF war nicht über die Anmeldung informiert."], { fristText: "gleichzeitig mit Nr. 14" }),
    beginn("16", "Mitteilung über das Scheitern des Gesamtvorgangs", "NB", "MSBN", ["21013"], "schweigt", [ENDE, ABGELEHNT, OK, SCHEITERT[1]], { hinweis: "Der MSBN hat sich bis zum 10. Werktag nicht gemeldet." }),
    beginn("17", "Information über Scheitern der Zuordnung", "NB", "MSBA", ["21013_A"], ["schweigt", "msba"], [ENDE, ABGELEHNT, OK, SCHEITERT, KEIN_MSBA[1]], { fristText: "gleichzeitig mit Nr. 16" }),
    beginn("18", "Information über Scheitern der Zuordnung", "NB", "LFN", ["21013_L"], ["schweigt", "msba"], [ENDE, ABGELEHNT, OK, SCHEITERT, "Der LF war nicht über die Anmeldung informiert."], { fristText: "gleichzeitig mit Nr. 17" })
  ].concat(G.aktionen);

  // ---- Aufgaben ----
  var NICHT_GEKUENDIGT = { gekuendigt: false, kuendigungAbgelehnt: true };
  var kuendigungAblehnen = function (code, text) { return { id: "nein" + code, text: text, code: code, ebd: "S_0054", nachrichten: ["55041"], setzt: NICHT_GEKUENDIGT }; };
  var NICHT_ANGEMELDET = { angemeldet: false, abgelehnt: true, erfolgreich: false, gescheitert: false, schweigt: false };
  var ablehnen = function (code, text, wenn) { return { id: "nein" + code, text: text, wenn: wenn, code: code, ebd: "S_0056", nachrichten: ["55044"], setzt: NICHT_ANGEMELDET }; };
  var annehmen = function (id, text, code, wenn, mehr) { return Object.assign({ id: id, text: text, wenn: wenn, code: code, ebd: "S_0055", nachrichten: ["55043", "21007_A", "21007_L"], nurWenn: { "21007_A": "msba", "21007_L": "msba" }, setzt: { angemeldet: true, abgelehnt: false } }, mehr); };
  var korrektur = function () { return { feld: "hausnummerRichtig", text: "Richtige Hausnummer der Messlokation", vorschlag: ["hausnummer", "a"], max: 35 }; };
  var aufgaben = [
    { id: "kuendigen", rolle: "MSBN", wenn: "kuendigung", titel: "Vertrag des Kunden beim MSBA kündigen", hinweis: "Im Auftrag des Anschlussnutzers. Für den Wechsel selbst ist die Kündigung nicht nötig, sie beendet den Vertrag mit dem MSBA.", optionen: [{ id: "senden", text: "Kündigung senden", nachrichten: ["55039"] }] },
    { id: "kuendigungAntwort", rolle: "MSBA", wenn: "kuendigung", titel: "Kündigung prüfen", auf: "55039", hinweis: "Die Antworten stehen in den Codelisten S_0090 und S_0054 (E_0200). Eine fehlende Vertragsform allein ist kein Grund für eine Ablehnung.", optionen: [
      { id: "ja", text: "Bestätigen", wenn: "!naechstmoeglich", code: "E15", ebd: "S_0090", nachrichten: ["55040"], setzt: { gekuendigt: true } },
      { id: "termin", text: "Zum nächstmöglichen Termin bestätigen", wenn: "naechstmoeglich", code: "Z01", ebd: "S_0090", nachrichten: ["55040"], setzt: { gekuendigt: true } },
      { id: "korrektur", text: "Bestätigen und die Anschrift berichtigen", wenn: "!naechstmoeglich", code: "Z44", ebd: "S_0090", nachrichten: ["55040"], eingabe: korrektur(), setzt: { gekuendigt: true } },
      Object.assign(kuendigungAblehnen("Z12", "Ablehnen, Vertrag bindet noch"), { wenn: "!naechstmoeglich" }), kuendigungAblehnen("Z29", "Ablehnen, Vertrag ist schon beendet"),
      kuendigungAblehnen("Z34", "Ablehnen, schon anders gekündigt"), kuendigungAblehnen("ZC9", "Ablehnen, Messlokation nicht gefunden"), kuendigungAblehnen("E11", "Ablehnen, Messproblem")] },
    { id: "nachAblehnung", rolle: "MSBN", wenn: "kuendigungAbgelehnt", titel: "Die Kündigung ist abgelehnt. Trotzdem anmelden?", auf: "55039", hinweis: "Der NB prüft nicht, ob gekündigt ist. Den Streit um den Vertrag klären Kunde, MSBN und MSBA untereinander.", optionen: [
      { id: "anmelden", text: "Trotzdem anmelden", nachrichten: [], setzt: { ende: false } },
      { id: "ende", text: "Wechsel nicht weiterverfolgen", nachrichten: [], setzt: { ende: true, angemeldet: false, erfolgreich: false, gescheitert: false, schweigt: false } }] },
    { id: "abmelden", rolle: "MSBA", wenn: "abmeldung", titel: "Messlokation beim NB abmelden", hinweis: "Mit der Bestätigung der Kündigung muss der MSBA das Ende sofort anstoßen.", optionen: [{ id: "senden", text: "Abmeldung senden", nachrichten: ["55051"] }] },
    { id: "abmeldungPruefen", rolle: "NB", wenn: "abmeldung", titel: "Abmeldung prüfen", auf: "55051", hinweis: "Die Antworten stehen in den Codelisten S_0059 und S_0060 (E_0202). Eine zu späte Abmeldung bestätigt der NB zum nächstmöglichen Termin.", optionen: [
      { id: "ja", text: "Vorläufig bestätigen", wenn: "abmeldungRechtzeitig", code: "E15", ebd: "S_0059", nachrichten: ["55052"] },
      { id: "termin", text: "Zum nächstmöglichen Termin bestätigen", wenn: "!abmeldungRechtzeitig", code: "Z01", ebd: "S_0059", nachrichten: ["55052"] },
      { id: "nein", text: "Ablehnen, Transaktionsgrund passt nicht", code: "Z09", ebd: "S_0060", nachrichten: ["55053"] }] },
    { id: "anmelden", rolle: "MSBN", wenn: "~ende", titel: "Messlokation beim NB anmelden", optionen: [{ id: "senden", text: "Anmeldung senden", nachrichten: ["55042"] }] },
    { id: "anmeldungPruefen", rolle: "NB", wenn: "~ende", titel: "Anmeldung prüfen", auf: "55042", hinweis: "Die Antworten stehen in den Codelisten S_0055 und S_0056 (E_0201). Der NB prüft die Versicherung des MSBN, den Vorlauf und den Vertrag nach § 9 MsbG.", optionen: [
      annehmen("ja", "Bestätigen", "E15", ["anmeldungRechtzeitig", "!spaeterInBetrieb"]),
      annehmen("termin", "Zur späteren Inbetriebsetzung bestätigen", "Z01", ["anmeldungRechtzeitig", "spaeterInBetrieb"]),
      annehmen("korrektur", "Bestätigen und die Anschrift berichtigen", "Z44", ["anmeldungRechtzeitig", "!spaeterInBetrieb"], { eingabe: korrektur() }),
      ablehnen("E17", "Ablehnen, Vorlauffrist ist nicht eingehalten", "!anmeldungRechtzeitig"), ablehnen("ZB6", "Ablehnen, Versicherung fehlt"), ablehnen("Z09", "Ablehnen, Transaktionsgrund passt nicht"),
      ablehnen("Z29", "Ablehnen, kein Vertragsverhältnis"), ablehnen("ZC9", "Ablehnen, Messlokation nicht gefunden"), ablehnen("E11", "Ablehnen, Messproblem")] }
  ].concat(G.aufgaben, [
    { id: "melden", rolle: "MSBN", wenn: "angemeldet", titel: "Dem NB das Ergebnis des Gesamtvorgangs melden", hinweis: "Erfolgreich ist er, wenn der MSBN alle Geräte hat, die er für den Messstellenbetrieb braucht.", optionen: [
      { id: "ja", text: "Erfolgreich abgeschlossen", wenn: "!geraeteNein", nachrichten: ["21010"], setzt: { erfolgreich: true, gescheitert: false, schweigt: false } },
      { id: "nein", text: "Gescheitert", wenn: "kannScheitern", nachrichten: ["21009"], setzt: { erfolgreich: false, gescheitert: true, schweigt: false } },
      { id: "keine", text: "Nichts melden", nachrichten: [], setzt: { erfolgreich: false, gescheitert: false, schweigt: true } }] },
    { id: "zuordnen", rolle: "NB", wenn: "erfolgreich", titel: "Den MSBN zuordnen", auf: "21010", hinweis: "Ab 0 Uhr des gemeldeten Tages. Damit endet die Zuordnung des MSBA.", optionen: [{ id: "senden", text: "Zuordnung bestätigen", nachrichten: ["21012"] }] },
    { id: "scheitern", rolle: "NB", wenn: "gescheitert", titel: "Das Scheitern bestätigen", auf: "21009", hinweis: "Die Codeliste S_0057 (E_0232) kennt nur einen Code.", optionen: [
      { id: "senden", text: "Alle informieren", code: "Z66", ebd: "S_0057", nachrichten: ["21011", "21011_A", "21011_L"], nurWenn: { "21011_A": "msba", "21011_L": "msba" } }] },
    { id: "fristablauf", rolle: "NB", wenn: "schweigt", titel: "Der 10. Werktag ist vorbei, der MSBN hat nichts gemeldet", optionen: [
      { id: "senden", text: "Scheitern mitteilen", nachrichten: ["21013", "21013_A", "21013_L"], nurWenn: { "21013_A": "msba", "21013_L": "msba" } }] }], S.aufgaben);

  // ---- Nachrichten ----
  var GRUND = ["STS+7", "9013", "grund"], MELO = ["LOC+Z17", "3225", "melo"], NICHT_GEFUNDEN = [{ codes: ["ZC9"], felder: [["LOC+Z17", "3225", "-"]] }];
  var kunde = [["NAD+Z07", "3036", "kunde"], ["NAD+Z07", "3045", "=Z01"]], anschrift = function (q) { return [["NAD+" + q, "3042", "messstrasse"], ["NAD+" + q, "3164", "ort"], ["NAD+" + q, "3251", "plz"], ["NAD+" + q, "3207", "=DE"]]; };
  var name = function (q) { return [["NAD+" + q, "3036", "kunde"], ["NAD+" + q, "3045", "=Z01"]].concat(anschrift(q)); };
  var bezugMelo = function (q) { return [["RFF+Z19", "1154", "melo", q]]; };
  var iftsta = function (zeit, von, an, felder, mehr) { return Object.assign({ format: "IFTSTA", von: von, an: an, zeit: zeit, felder: [["LOC+172", "3225", "melo"]].concat(felder) }, mehr); };
  var info = function (an, mehr) { return iftsta(["A", 3, "10:00"], "NB", an, [["DTM+76", "2380", "bestaetigt"], ["NAD+DEB", "3039", "MSBN"]], Object.assign({ ohneCode: true }, mehr)); };
  // Bezug auf die Meldung, die der Empfänger kennt: der MSBN seine 21009 oder 21010, MSBA und LF die 21007
  var antwort = function (an, bezug, mehr) { return iftsta(["W", 2, "10:00"], "NB", an, [["RFF+ADY", "1154", "=1"]].concat(mehr || []), { bezug: bezug, bezugFeld: "RFF+ACW" }); };
  var STATUS = [["STS+Z10", "9013", "antwortcode"], ["STS+Z10", "1131", "ebd"]];
  var nachrichten = {
    "55039": { von: "MSBN", an: "MSBA", zeit: ["K", 0, "10:00"], felder: [["STS+7", "9013", "=E03"], MELO].concat(kunde, anschrift("Z03")),
      felderBei: [{ wenn: "!naechstmoeglich", felder: [["DTM+93", "2380", "beginn"]] }, { wenn: "naechstmoeglich", felder: [["DTM+471", "2380", "fruehestens"]] }] },
    "55040": { von: "MSBA", an: "MSBN", zeit: ["K", 2, "10:00"], bezug: "55039", antwort: true, felder: [["STS+7", "9013", "=E03"], MELO, ["CAV+Z30", "7110", "zaehler"], ["RFF+Z19", "1154", "melo", "SEQ+Z03"]].concat(kunde, bezugMelo("NAD+Z07"), anschrift("Z03"), bezugMelo("NAD+Z03")),
      felderBei: [{ wenn: "!naechstmoeglich", felder: [["DTM+93", "2380", "beginn"]] }, { wenn: "naechstmoeglich", felder: [["DTM+471", "2380", "beginn"]] }] },
    "55041": { von: "MSBA", an: "MSBN", zeit: ["K", 2, "10:00"], bezug: "55039", antwort: true, felder: [["STS+7", "9013", "=E03"], MELO],
      felderBei: NICHT_GEFUNDEN.concat({ codes: ["Z12"], felder: [["DTM+157", "2380", "naechsterTermin"], ["DTM+Z01", "2380", "kuendigungsfrist"]] }) },
    "55051": { von: "MSBA", an: "NB", zeit: ["E", 0, "10:00"], felder: [["DTM+93", "2380", "beginn"], GRUND, MELO] },
    "55052": { von: "NB", an: "MSBA", zeit: ["E", 4, "10:00"], bezug: "55051", antwort: true, felder: [["DTM+93", "2380", "endeBestaetigt"], GRUND, ["STS+7", "9013", "ergaenzung", "", "", 1], ["LOC+Z16", "3225", "malo"], MELO] },
    "55053": { von: "NB", an: "MSBA", zeit: ["E", 4, "10:00"], bezug: "55051", antwort: true, felder: [GRUND, MELO] },
    "55042": { von: "MSBN", an: "NB", zeit: ["A", 0, "10:00"], felder: [["DTM+76", "2380", "beginn"], GRUND].concat(kunde, name("Z08"), anschrift("Z03"), name("Z05")),
      felderBei: [{ wenn: "msba", felder: [MELO] }, { wenn: "!rollout", felder: [["AGR+9", "7433", "=Z04", "", "Beauftragung oder Beendigung liegt vor"]] }] },
    "55043": M.mitStammdaten({ von: "NB", an: "MSBN", zeit: ["A", 3, "10:00"], bezug: "55042", antwort: true, felder: [["DTM+76", "2380", "bestaetigt"], GRUND] }, "erstmalig"),
    "55044": { von: "NB", an: "MSBN", zeit: ["A", 3, "10:00"], bezug: "55042", antwort: true, felder: [GRUND, MELO], felderBei: NICHT_GEFUNDEN },
    "21007_A": info("MSBA"), "21007_L": info("LFN", { bezug: "55042" }),
    "21010": iftsta(["W", 1, "14:00"], "MSBN", "NB", [["DTM+293", "2380", "uebernahmeTag"]]), "21009": iftsta(["W", 1, "14:00"], "MSBN", "NB", []),
    "21012": antwort("MSBN", "21010", [["DTM+293", "2380", "uebernahmeTag"]]), "21011": antwort("MSBN", "21009", STATUS), "21011_A": antwort("MSBA", "21007_A", STATUS), "21011_L": antwort("LFN", "21007_L", STATUS),
    "21013": iftsta(["S", 0, "10:00"], "NB", "MSBN", []), "21013_A": iftsta(["S", 0, "10:00"], "NB", "MSBA", []), "21013_L": iftsta(["S", 0, "10:00"], "NB", "LFN", [])
  };
  Object.assign(nachrichten, G.nachrichten, S.nachrichten);

  // Sequenzdiagramme je Ausgangslage
  var reihenfolge = [["erstmalig", ["B"]]];
  [["kuendigung", ["K", "E", "B"]], ["rollout", ["B"]], ["msba", ["E", "B"]]].forEach(function (a) { [["wechsel", "uebernahme", ["W", "U"]], ["wechsel", "!uebernahme", ["W"]], ["!wechsel", "uebernahme", ["U"]]].forEach(function (g) {
    reihenfolge.push([[a[0], g[0], g[1]], a[1].concat(g[2])]); }); });
  var opt = function (wenn, inhalt) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: inhalt }] }; };

  return {
    id: "msbWechsel", titel: "Messstellenbetreiberwechsel Strom", gruppe: "WiM Strom", umfang: "eine Messlokation, mit Kündigung, Gerätewechsel und Geräteübernahme", seite: L.seite, hauptteil: "B",
    kurz: { LFN: "LF", GMSB: "gMSB" }, rollen: { MSBN: "Messstellenbetreiber neu", MSBA: "Messstellenbetreiber alt", NB: "Netzbetreiber", LFN: "Lieferant" },
    ohneRolle: { MSBA: { wenn: "erstmalig", text: "Die Messlokation ist neu, einen MSBA gibt es nicht." } },
    faelle: [{ id: "wechsel", text: "Kündigung und Gerätewechsel" }, { id: "uebernahme", text: "Geräteübernahme" }, { id: "beides", text: "Zähler wechseln, Rest übernehmen" }, { id: "einzug", text: "Neuer Anschlussnutzer, iMS wird ausgebaut" },
      { id: "erstmalig", text: "Neue Messlokation" }, { id: "rollout", text: "gMSB übernimmt für den iMS-Einbau" }],
    lage: {
      termine: function (beginn, F, fall) {
        var rollout = fall === "rollout", neu = fall === "erstmalig", kuendigung = F.werktag(beginn, -28);
        return Object.assign({}, M.termine, { grund: rollout ? ROLLOUT : neu ? NEU : fall === "einzug" ? "E01" : "E03", mitKuendigung: !/^(einzug|erstmalig|rollout)$/.test(fall || ""), naechstmoeglich: false, kuendigung: kuendigung,
          abmeldung: F.werktag(beginn, -25), anmeldung: F.werktag(beginn, -18), anzeige: F.werktag(beginn, -12), wechsel: F.istWerktag(beginn) ? beginn : F.werktag(beginn, 1), inbetriebsetzung: beginn,
          geraete: /^(uebernahme|beides)$/.test(fall || "") ? fall : "wechsel", altgeraet: fall === "einzug" ? "ims" : "mme", MSBN: rollout ? "9900000000505" : "9900000000606", MSBA: rollout ? "9900000000606" : "9900000000505", GMSB: "9900000000505" });
      },
      jeFall: ["MSBN", "MSBA"],
      merkmale: function (l) {
        var neu = l.grund === NEU, m = M.merkmale(l);
        return { kuendigung: l.grund === "E03" && !!l.mitKuendigung, naechstmoeglich: !!l.naechstmoeglich, erstmalig: neu, msba: !neu, rollout: l.grund === ROLLOUT, spaeterInBetrieb: bestaetigt(l) !== l.beginn, wechsel: !neu && m.wechsel, uebernahme: !neu && m.uebernahme, ims: m.ims };
      },
      laufend: function (l, merkmale, angaben, F) { return M.fristen(F, l.wechsel); },
      anker: function (l, F) { return { K: l.kuendigung, E: l.abmeldung, A: l.anmeldung, G: l.anzeige, W: l.wechsel, S: F.werktag(bestaetigt(l), 11) }; },
      frist: function (l, F, a) {
        if (a.teil !== "B") return null;
        return a.nr === "1" ? { art: "ÜT", bis: F.werktag(l.beginn, l.grund === NEU ? -7 : -15) } : a.nr === "7" ? { art: "ÜT", bis: F.werktag(bestaetigt(l), 10) } : a.nr === "16" ? { art: "ÜT", bis: F.werktag(bestaetigt(l), 11) } : null;
      },
      werte: function (l, alle, F) {
        var rollout = l.grund === ROLLOUT, naechster = F.plusTage(l.beginn.slice(0, 8) + "28", 4).slice(0, 8) + "01", frueh = F.werktag(l.abmeldung, 20);
        return Object.assign(M.werte(l, alle, F), { MSBN: l.MSBN, MSBA: l.MSBA, kuenftig: l.MSBN, betreiberart: rollout ? "Z39" : "Z40", betreiberartAlt: !rollout && l.MSBA === l.GMSB ? "Z39" : "Z40", grundzustaendig: rollout ? l.MSBN : l.GMSB, grund: l.grund, beginn: F.datum(l.beginn), bestaetigt: F.datum(bestaetigt(l)),
          endeBestaetigt: F.datum(frueh > l.beginn ? frueh : l.beginn), fruehestens: F.datum(F.plusTage(l.kuendigung, 1)), naechsterTermin: F.datum(naechster), ergaenzung: "", kuendigungsfrist: "01MM",
          messstrasse: l.strasse + "|" + "|" + (alle.hausnummerRichtig || l.hausnummer) });
      },
      angaben: function (l) {
        var neu = l.grund === NEU, k = l.grund === "E03" && l.mitKuendigung;
        return { rollen: ["MSBN", "NB", "LFN", "UENB"].concat(neu ? [] : ["MSBA", "EIGNER"], l.grund === ROLLOUT ? [] : ["GMSB"]), verschieden: [["MSBN", "NB"]].concat(neu ? [] : [["MSBN", "MSBA"]]), bilanzkreise: [],
          anker: ["A", "W", "S"].concat(k ? ["K"] : [], neu ? [] : ["G"], neu || l.grund === ROLLOUT ? [] : ["E"]),
          termine: [["anmeldung", "Anmeldung"], ["beginn", "Gewünschter Zuordnungsbeginn"], ["wechsel", "Wechsel, Übernahme oder Einbau"]].concat(k ? [["kuendigung", "Kündigung"]] : [], neu ? [["inbetriebsetzung", "Inbetriebsetzung"]] : [["anzeige", "Anzeige oder Anfrage beim MSBA"]], neu || l.grund === ROLLOUT ? [] : [["abmeldung", "Abmeldung durch den MSBA"]]) };
      },
      zuordnungsbeginn: function (l) { return l.wechsel; },
      einwaende: function (l, feld, F) {
        var neu = l.grund === NEU, k = l.grund === "E03" && l.mitKuendigung, antwort = F.werktag(l.anmeldung, 3);
        // Eine zu späte Anmeldung ist erlaubt: Der NB lehnt sie dann ab (E17)
        feld("anmeldung", l.anmeldung < l.beginn, "Die Anmeldung muss vor dem gewünschten Zuordnungsbeginn liegen.");
        if (k) feld("abmeldung", l.abmeldung >= F.werktag(l.kuendigung, 2), "Der MSBA meldet erst ab, wenn er die Kündigung bestätigt hat: frühestens am " + F.datumMitTag(F.werktag(l.kuendigung, 2)) + ".");
        if (k) feld("anmeldung", l.anmeldung >= F.werktag(l.kuendigung, 2), "Die Anmeldung folgt der Antwort auf die Kündigung: frühestens am " + F.datumMitTag(F.werktag(l.kuendigung, 2)) + ".");
        if (neu) feld("inbetriebsetzung", l.inbetriebsetzung >= l.beginn, "Die Inbetriebsetzung liegt am gewünschten Zuordnungsbeginn oder danach.");
        M.einwaende(l, feld, F, bestaetigt(l));
        if (!neu) {
          feld("anzeige", l.anzeige > antwort, "Anzeige oder Anfrage beim MSBA erst nach der Bestätigung des NB, also nach dem " + F.datumMitTag(antwort) + ".");
          feld("anzeige", l.anzeige < l.wechsel, "Anzeige oder Anfrage beim MSBA müssen vor dem Wechsel liegen.");
          if (l.geraete !== "wechsel") feld("anzeige", F.werktag(l.anzeige, 4) < l.wechsel, "Angebot und Bestellung brauchen hier fünf Werktage. Die Anfrage früher legen.");
        }
      },
      kurz: function (l, F) { return ({ E01: "Einzug", E02: "Neue Messlokation", E03: "Wechsel", ZJ4: "Übernahme durch den gMSB" })[l.grund] + " zum " + F.datumMitTag(l.beginn); },
      felder: [["Vorgang"], ["stand", "Formatstand"], ["grund", "Anlass der Anmeldung", "breit"], ["mitKuendigung", "Der MSBN kündigt für den Kunden beim MSBA"], ["naechstmoeglich", "Kündigung zum nächstmöglichen Termin"], ["kuendigung", "Kündigung am"], ["abmeldung", "Abmeldung durch den MSBA am"],
        ["anmeldung", "Anmeldung am"], ["beginn", "Gewünschter Zuordnungsbeginn"], ["inbetriebsetzung", "Inbetriebsetzung der Marktlokation"],
        ["Geräte"], ["geraete", "Umfang", "breit"], ["altgeraet", "Bisheriger Zähler", "breit"], ["anzeige", "Anzeige oder Anfrage beim MSBA am"], ["wechsel", "Wechsel, Übernahme oder Einbau am"], ["zaehler", "Zählernummer"], ["gateway", "Smartmeter-Gateway"], ["steuergeraet", "Technische Steuereinrichtung"], ["EIGNER", "Anderer MSB als Eigentümer (für Ablehnungen)"],
        ["Marktpartner (MP-ID)"], ["MSBN", "MSBN"], ["MSBA", "MSBA"], ["GMSB", "Grundzuständiger MSB"], ["NB", "NB"], ["LFN", "LF"], ["UENB", "ÜNB"],
        ["Messlokation"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["verbrauch", "Vorjahresverbrauch in kWh"],
        ["Kunde und Anschrift"], ["nachname", "Nachname"], ["vorname", "Vorname"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: { mitKuendigung: ["kuendigung", "naechstmoeglich"], naechstmoeglich: [] },
      auswahl: Object.assign({ grund: [["E03", "Wechsel des MSB, der Kunde bleibt", ["mitKuendigung", "kuendigung", "naechstmoeglich", "abmeldung", "geraete", "altgeraet", "anzeige", "MSBA", "GMSB", "EIGNER"]], ["E01", "Ein- oder Auszug, neuer Anschlussnutzer", ["abmeldung", "geraete", "altgeraet", "anzeige", "MSBA", "GMSB", "EIGNER"]],
        [NEU, "Einzug in Neuanlage, erstmalige Einrichtung", ["inbetriebsetzung", "GMSB"]], [ROLLOUT, "Übernahme durch den gMSB, weil kein iMS eingebaut wurde", ["geraete", "altgeraet", "anzeige", "MSBA", "EIGNER"]]] }, M.auswahl)
    },
    start: Object.assign({ kuendigungAbgelehnt: false }, M.start), reihenfolge: reihenfolge,
    abgeleitet: Object.assign({ abmeldung: [["msba", "!rollout", "!kuendigung"], ["kuendigung", "gekuendigt"]] }, M.abgeleitet, { kannScheitern: M.abgeleitet.geraeteNein.concat("erstmalig") }),
    tatsachen: { anmeldungRechtzeitig: "55042", abmeldungRechtzeitig: "55051", wechselRechtzeitig: "17009" },
    weichen: M.weichen,
    schluss: [
      { wenn: "ende", titel: "Der Wechsel wird nicht weiterverfolgt", text: "Der MSBA hat die Kündigung abgelehnt, der MSBN meldet die Messlokation nicht an." },
      { wenn: "abgelehnt", titel: "Die Anmeldung ist abgelehnt", text: "Der MSBN wird nicht zugeordnet. Er klärt den Grund und meldet die Messlokation bei Bedarf neu an." },
      { wenn: ["erfolgreich", "korrektur"], gut: true, titel: "Der MSBN ist zugeordnet, die Stammdaten ändern sich noch einmal", text: "Der NB schickt allen Berechtigten eine neue Stammdatenänderung. Bis dahin gelten die übermittelten Daten." },
      { wenn: ["erfolgreich", "erstmalig"], gut: true, titel: "Der MSBN ist zugeordnet", text: "Ab dem Tag des Einbaus betreibt der MSBN die neue Messlokation. Der LF kennt ihn aus den Stammdaten des NB." },
      { wenn: "erfolgreich", gut: true, titel: "Der MSBN ist zugeordnet", text: "Ab dem Tag des Wechsels oder der Übernahme, 0 Uhr, ist der MSBN zuständig. Zum selben Zeitpunkt endet die Zuordnung des MSBA. Der LF kennt den neuen MSB aus den Stammdaten des NB." },
      { wenn: "erstmalig", titel: "Der Einbau ist gescheitert", text: "Die neue Messlokation hat noch keinen MSB. Der MSBN meldet neu an oder der NB verpflichtet den gMSB." },
      { titel: "Der Wechsel ist gescheitert", text: "Der MSBA bleibt zugeordnet und setzt den Messstellenbetrieb fort. Will er das nicht, meldet er mit „Ende Messstellenbetrieb“ ab." }],
    teile: [
      { id: "K", titel: "Kündigung Messstellenbetrieb", quelle: "WiM Strom Teil 1, Kap. 2.2", wenn: "kuendigung", diagramm: { rollen: ["MSBN", "MSBA"], start: ["1"], antwort: ["2"], inhalt: ["1", "2", opt("bei Zustimmung", ["3", opt("wenn Übermittlung von Werten an ESA durchgeführt wird", ["4"])])] } },
      { id: "E", titel: "Ende Messstellenbetrieb", quelle: "WiM Strom Teil 1, Kap. 2.4", wenn: "abmeldung", diagramm: { rollen: ["MSBA", "NB", "GMSB"], start: ["1", "3", "5"], antwort: ["2", "4", "6"], inhalt: ["1", "2",
        { art: "alt", zweige: [{ wenn: "bei Zustimmung, wenn kein neuer MSB vorhanden und die Messlokation nicht außer Betrieb genommen werden soll", inhalt: ["3", "4",
          { art: "alt", zweige: [{ wenn: "gMSB verlangt die Weiterverpflichtung", inhalt: ["5", "6", { art: "alt", zweige: [{ wenn: "bei Ablehnung durch den wMSB", inhalt: ["7", "8"] }, { wenn: "else", inhalt: ["9"] }] }] }, { wenn: "else", inhalt: ["10"] }] }] },
          { wenn: "else: keine weiteren Verpflichtungen", inhalt: [] }] }] } },
      { id: "B", titel: "Beginn Messstellenbetrieb", quelle: "WiM Strom Teil 1, Kap. 2.3", diagramm: { rollen: ["MSBN", "NB", "MSBA", "LFN"], start: ["1", "7"], antwort: ["2", "8"], inhalt: ["1", "2",
        { art: "alt", zweige: [{ wenn: "bei Bestätigung der Anmeldung", inhalt: [
          opt("wenn nicht erstmalige Einrichtung oder wenn nicht Wiederinbetriebnahme des Messstellenbetriebs", ["3", "4"]),
          { art: "par", zweige: [{ wenn: "wenn MSBN Gerätewechsel beabsichtigt durchzuführen", inhalt: ["5"] }, { wenn: "wenn MSBN Geräteübernahme beabsichtigt durchzuführen", inhalt: ["6"] }] },
          { art: "alt", zweige: [{ wenn: "innerhalb der Durchführungsfrist", inhalt: ["7", "8",
            { art: "alt", zweige: [{ wenn: "im Erfolgsfall", inhalt: ["9", "10", opt("wenn Übermittlung von Werten an ESA durchgeführt wird", ["11"]),
              opt("wenn eine vom NB oder LF bestellte Konfiguration zu beenden ist", [{ art: "alt", zweige: [{ wenn: "wenn MSBA der MSB der direkt betroffenen Lokation der zu beendenden Konfiguration ist", inhalt: ["12"] }, { wenn: "else", inhalt: ["13"] }] }])] },
              { wenn: "bei Scheitern", inhalt: ["14", "15"] }] }] },
            { wenn: "else", inhalt: ["16", "17", "18"] }] }] }, { wenn: "else: keine weitere Aktion notwendig", inhalt: [] }] }] } }].concat(G.teile),
    aktionen: aktionen, ebd: S.ebd,
    wege: [
      { id: "erfolgreich", text: "Wechsel gelingt", wenn: "anmeldungRechtzeitig", wahl: {} },
      { id: "eigenausbau", text: "MSBA baut selbst aus", wenn: ["anmeldungRechtzeitig", "wechsel"], wahl: { anzeigePruefen: { option: "selbst" } } },
      { id: "gescheitert", text: "MSBA widerspricht dem Gerätewechsel", wenn: ["anmeldungRechtzeitig", "wechsel"], wahl: { anzeigePruefen: { option: "fremd" }, melden: { option: "nein" } } },
      { id: "keinAngebot", text: "Bestellung wird abgelehnt", wenn: ["anmeldungRechtzeitig", "uebernahme"], wahl: { bestellungPruefen: { option: "umfang" }, melden: { option: "nein" } } },
      { id: "abweichung", text: "LF erwartet weiter den bisherigen MSB", wenn: ["anmeldungRechtzeitig", "msba"], wahl: { rueckmelden: { option: "nein" } } },
      { id: "stumm", text: "MSBN meldet nichts", wenn: "anmeldungRechtzeitig", wahl: { melden: { option: "keine" } } },
      { id: "gebunden", text: "Kündigung abgelehnt", wenn: ["kuendigung", "!naechstmoeglich"], wahl: { kuendigungAntwort: { option: "neinZ12" }, nachAblehnung: { option: "ende" } } },
      { id: "abgelehnt", text: "NB lehnt ab", wenn: "anmeldungRechtzeitig", wahl: { anmeldungPruefen: { option: "neinZB6" } } },
      { id: "verspaetet", text: "NB lehnt die verspätete Anmeldung ab", wenn: "!anmeldungRechtzeitig", wahl: {} }],
    aufgaben: aufgaben, nachrichten: nachrichten, namen: Object.assign({}, L.namen, M.namen)
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMessstelle === "undefined" ? require("./ablauf-messstelle.js") : ablaufMessstelle);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufMsbWechsel);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufMsbWechsel;
