// ablauf-lieferbeginn.js - Ablauf „Lieferantenwechsel Strom, verbrauchende Marktlokation“ für die Seite
// prozesskette.html. Von Hand gepflegt; scripts/test_prozesskette_ablauf.js vergleicht Prüf-ID, Richtung,
// Sequenzdiagramm und Schritt mit der Anwendungsübersicht (prozessketten.js) und jeden Antwortcode mit den EBD.
//
// Grundlage: GPKE Teil 2 (BK6-24-174), Kap. 1.2 Kündigung, 2.5.1 Lieferende von LF an NB, 2.1 Lieferbeginn;
// GPKE Teil 4, Kap. 1.4.2; WiM Strom Teil 2, Kap. 2.3; UTILMD AHB Strom, Kap. 5.4.5 (Stammdaten nach der Zuordnung).
//
// aktionen    Zeitleiste: jede Aktion der drei Sequenzdiagramme in ihrer Reihenfolge.
//             `wenn`: Bedingung aus dem Sequenzdiagramm (Schlüssel der Lage, „!“ = nicht), `ohne`: Grund, wenn sie
//             nicht zutrifft; `ref`: verweist auf ein anderes Sequenzdiagramm.
// aufgaben    Was die Rollen nacheinander tun oder entscheiden. `spaeter`: noch nicht umgesetzt.
//             `pruefung`: Weg durch die Entscheidungsbäume, j/n = Antwort auf den Prüfschritt
//             (`jeZeitraum`: Schleife davor für jeden weiteren Verwendungszeitraum).
// diagramm    Aufbau des Sequenzdiagramms wie in der GPKE, gezeichnet von _engine/prozessdiagramm.js: Aktionsnummern und
//             Rahmen { art: opt|alt|par, zweige: [{ wenn, inhalt }] }; `start`/`antwort`: Pfeilformen des Diagramms.
// wege        Entscheidungen für „Durchspielen“; ohne Angabe gilt die erste Option.
// nachrichten Inhalt je Prüf-ID: [Segment+Qualifier, Datenelement, Wert]. „=X“ ist ein fester Wert, „-“ lässt
//             das Segment weg, sonst der Name einer Angabe (werte() in _engine/prozesskette.js). Viertes Element: Gruppe, zu
//             der das Feld gehört. `exemplare`: weitere Wiederholungen der Gruppe,
//             `felderAb`: Felder, die es erst ab einem Formatstand gibt.
// Fristen     art ÜT = Empfangstag, ÜZ = Empfangszeitpunkt; wt = Werktage, tage = Tage nach (`nach`) oder vor (`vor`).
var ablaufLieferbeginn = {
  id: "lieferbeginn",
  schluss: "Die Marktlokation ist ab Lieferbeginn dem LFN zugeordnet, die Zuordnung des LFA endet zum selben Zeitpunkt.",
  titel: "Lieferantenwechsel Strom",
  umfang: "verbrauchende Marktlokation, ohne Umzug",
  seite: "Stammdaten/UTILMD/Strom",
  // Rollen, die in diesem Ausbaustand nicht mitspielen: Text für ihre Brille
  ohneRolle: { LFZ: "In diesem Ablauf hat kein Lieferant eine künftige Zuordnung. Einen LFZ gibt es, wenn die Marktlokation für einen späteren Zeitpunkt schon einem anderen Lieferanten zugeordnet ist; der NB hebt diese Zuordnung dann mit der 55038 auf. Diese Variante ist noch nicht umgesetzt." },
  rollen: {
    LFN: "Lieferant neu", NB: "Netzbetreiber", LFA: "Lieferant alt", LFZ: "Lieferant mit künftiger Zuordnung"
  },
  teile: [
    { id: "K", titel: "Kündigung", quelle: "GPKE Teil 2, Kap. 1.2", wenn: "kuendigung",
      diagramm: { rollen: ["LFN", "LFA"], start: ["1"], antwort: ["2"], inhalt: ["1", "2",
        { art: "opt", zweige: [{ wenn: "wenn die Kündigung bestätigt und Lieferende noch nicht gestartet wurde", inhalt: ["3"] }] }] } },
    { id: "E", titel: "Lieferende von LF an NB", quelle: "GPKE Teil 2, Kap. 2.5.1",
      diagramm: { rollen: ["LFA", "NB"], namen: { LFA: "LF" }, start: ["1"], antwort: ["2", "3"], inhalt: ["1",
        { art: "alt", zweige: [{ wenn: "wenn Voraussetzungen erfüllt sind", inhalt: ["2"] }, { wenn: "else", inhalt: ["3"] }] },
        { art: "opt", zweige: [{ wenn: "bei Beendigung der Zuordnung des LF (Durchführung unverzüglich)", inhalt: [
          { art: "opt", zweige: [{ wenn: "bei einer verbrauchenden Marktlokation und wenn mit dem LF vereinbart wurde, dass die Netznutzungsabrechnung über diesen abgewickelt wird", inhalt: ["4"] }] },
          "5",
          { art: "opt", zweige: [{ wenn: "wenn eine Stilllegung der Marktlokation vorliegt", inhalt: ["6"] }] }] }] },
        { art: "opt", zweige: [{ wenn: "bei Beendigung der Zuordnung des LF (Durchführung abhängig vom Zuordnungsende)", inhalt: [
          { art: "opt", zweige: [{ wenn: "bei einer verbrauchenden Marktlokation und wenn E/G erforderlich", inhalt: ["7"] }] },
          { art: "opt", zweige: [{ wenn: "bei einer erzeugenden Marktlokation und wenn eine 100-%-LF-Zuordnung hergestellt werden muss", inhalt: ["8"] }] }] }] }] } },
    { id: "B", titel: "Lieferbeginn", quelle: "GPKE Teil 2, Kap. 2.1",
      diagramm: { rollen: ["LFN", "NB", "LFA", "LFZ"], start: ["1"], antwort: ["5", "6"], inhalt: ["1",
        { art: "opt", zweige: [{ wenn: "wenn Anfrage zur Beendigung der Zuordnung des LFA erforderlich", inhalt: ["2", "3", "4"] }] },
        { art: "alt", zweige: [{ wenn: "wenn Voraussetzungen erfüllt sind", inhalt: ["5"] }, { wenn: "else", inhalt: ["6"] }] },
        { art: "opt", zweige: [{ wenn: "bei Zuordnung des LFN (Durchführung unverzüglich)", inhalt: [
          { art: "par", zweige: [
            { wenn: "immer, gegenüber LFN durchführen", inhalt: [
              { art: "opt", zweige: [{ wenn: "bei einer verbrauchenden Marktlokation", inhalt: ["7"] }] }, "8", "9"] },
            { wenn: "wenn Anfrage zur Beendigung der Zuordnung des LFA versandt wurde, gegenüber LFA durchführen", inhalt: ["10",
              { art: "opt", zweige: [{ wenn: "bei einer verbrauchenden Marktlokation und wenn die Netznutzungsabrechnung über den LFA abgewickelt wird", inhalt: ["11"] }] }, "12"] },
            { wenn: "wenn der Zuordnungszeitraum des LFN über den Zuordnungsbeginn des LFZ andauert, gegenüber LFZ durchführen", inhalt: ["13",
              { art: "opt", zweige: [{ wenn: "bei einer verbrauchenden Marktlokation und wenn die Netznutzungsabrechnung über den LFZ abgewickelt wird", inhalt: ["14"] }] }, "15"] }] }] }] },
        { art: "opt", zweige: [{ wenn: "bei Zuordnung des LFN (Durchführung abhängig vom Zuordnungsbeginn)", inhalt: ["16", "17",
          { art: "opt", zweige: [{ wenn: "bei einer verbrauchenden Marktlokation", inhalt: [
            { art: "opt", zweige: [{ wenn: "wenn E/G erforderlich", inhalt: ["18"] }] },
            { art: "opt", zweige: [{ wenn: "bei einer gesperrten Marktlokation", inhalt: ["19"] }] }] }] },
          { art: "opt", zweige: [{ wenn: "bei einer erzeugenden Marktlokation und wenn eine 100-%-LF-Zuordnung hergestellt werden muss", inhalt: ["20"] }] },
          "21"] }] }] } }
  ],
  aktionen: [
    { teil: "K", nr: "1", titel: "Kündigung", von: "LFN", an: "LFA", pids: ["55016"], wenn: "kuendigung",
      ohne: "Die Kette beginnt ohne Kündigung.", fristText: "keine, die GPKE empfiehlt die Kündigung vor der Anmeldung" },
    { teil: "K", nr: "2", titel: "Antwort auf Kündigung", von: "LFA", an: "LFN", pids: ["55017", "55018"], wenn: "kuendigung",
      ohne: "Die Kette beginnt ohne Kündigung.", frist: { art: "ÜT", nach: "55016", wt: 1 } },
    { teil: "K", nr: "3", titel: "ref Lieferende von LF an NB", von: "LFA", an: "NB", ref: true, pids: ["55004"], wenn: "kuendigung",
      ohne: "Die Kette beginnt ohne Kündigung.", hinweis: "Steht im nächsten Abschnitt.", verweis: "E1" },

    { teil: "E", nr: "1", titel: "Abmeldung", von: "LFA", an: "NB", pids: ["55004"], wenn: "abgemeldet",
      ohne: "Der LFA hat nicht abgemeldet.", frist: { art: "ÜT", vor: "beginn", tagVorLetztemWerktag: true } },
    { teil: "E", nr: "2", titel: "Beendigung der Zuordnung", von: "NB", an: "LFA", pids: ["55005"], wenn: "abgemeldet",
      ohne: "Der LFA hat nicht abgemeldet.", frist: { art: "ÜZ", nach: "55004", wt: 1, um: "06:00" } },
    { teil: "E", nr: "3", titel: "Ablehnung der Abmeldung", von: "NB", an: "LFA", pids: ["55006"], wenn: "nie",
      ohne: "Der NB lehnt die Abmeldung nicht ab.", frist: { art: "ÜZ", nach: "55004", wt: 1, um: "06:00" } },
    { teil: "E", nr: "4", titel: "ref Abrechnungsdaten Netznutzungsabrechnung", von: "NB", an: "LFA", ref: true, pids: ["55218"],
      wenn: "abgemeldetBestaetigt", ohne: "Der LFA hat nicht abgemeldet.", frist: { art: "ÜZ", nach: "55005", tage: 1, um: "00:00" },
      hinweis: "Wenn die Netznutzung über den LFA abgerechnet wurde." },
    { teil: "E", nr: "5", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung", von: "NB", an: "LFA", ref: true, pids: ["55126"],
      wenn: "abgemeldetBestaetigt", ohne: "Der LFA hat nicht abgemeldet.", frist: { art: "ÜZ", nach: "55005", tage: 1, um: "00:00" } },
    { teil: "E", nr: "6", titel: "ref Lieferende von NB an LF", von: "NB", an: "LFA", ref: true, pids: ["55007", "55008", "55009"], wenn: "nie",
      ohne: "Die Marktlokation wird nicht stillgelegt." },
    { teil: "E", nr: "7", titel: "ref Beginn der Ersatz-/Grundversorgung", von: "NB", ref: true, pids: ["55013", "55014", "55015"], wenn: "nie",
      ohne: "Der LFN schließt nahtlos an." },
    { teil: "E", nr: "8", titel: "ref Herstellung einer 100-%-LF-Zuordnung", von: "NB", ref: true, pids: [], wenn: "nie",
      ohne: "Gilt nur für erzeugende Marktlokationen." },

    { teil: "B", nr: "1", titel: "Anmeldung einer Zuordnung des LFN", von: "LFN", an: "NB", pids: ["55001"],
      frist: { art: "ÜT", vor: "beginn", tagVorLetztemWerktag: true } },
    { teil: "B", nr: "2", titel: "Information über existierende Zuordnung", von: "NB", an: "LFN", pids: ["55036"], wenn: "!abgemeldet",
      ohne: "Die Marktlokation ist zum Lieferbeginn frei.", frist: { art: "ÜZ", nach: "55001", wt: 1, um: "07:00" } },
    { teil: "B", nr: "3", titel: "Anfrage zur Beendigung der Zuordnung des LFA", von: "NB", an: "LFA", pids: ["55010"], wenn: "!abgemeldet",
      ohne: "Die Marktlokation ist zum Lieferbeginn frei.", frist: { art: "ÜZ", nach: "55001", wt: 1, um: "07:00" }, hinweis: "Parallel zu Nr. 2." },
    { teil: "B", nr: "4", titel: "Antwort auf Anfrage zur Beendigung der Zuordnung", von: "LFA", an: "NB", pids: ["55011", "55012"], wenn: "!abgemeldet",
      ohne: "Der NB musste den LFA nicht anfragen.", frist: { art: "ÜZ", nach: "55001", wt: 1, um: "09:00" },
      hinweis: "Ohne fristgerechte Antwort gilt die Beendigung als bestätigt." },
    { teil: "B", nr: "5", titel: "Zuordnung des LFN zur Marktlokation", von: "NB", an: "LFN", pids: ["55002"],
      frist: { art: "ÜZ", nach: "55001", wt: 1, um: "11:00" } },
    { teil: "B", nr: "6", titel: "Ablehnung der Anmeldung", von: "NB", an: "LFN", pids: ["55003"], wenn: "nie",
      ohne: "Der NB lehnt die Anmeldung nicht ab.", frist: { art: "ÜZ", nach: "55001", wt: 1, um: "11:00" } },
    { teil: "B", nr: "7", titel: "ref Abrechnungsdaten Netznutzungsabrechnung, an LFN", von: "NB", an: "LFN", ref: true, pids: ["55218"],
      wenn: "zugeordnet", frist: { art: "ÜZ", nach: "55002", tage: 1, um: "00:00" } },
    { teil: "B", nr: "8", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung, an LFN", von: "NB", an: "LFN", ref: true, pids: ["55126"],
      wenn: "zugeordnet", frist: { art: "ÜZ", nach: "55002", tage: 1, um: "00:00" }, hinweis: "Der ÜNB erhält nichts, solange der NB aggregiert." },
    { teil: "B", nr: "9", titel: "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", von: "NB", an: "LFN", ref: true,
      pids: ["55616", "55175", "55620"], wenn: "zugeordnet", fristText: "unverzüglich nach der Zuordnung",
      hinweis: "Umfang nach UTILMD AHB Strom, Kap. 5.4.5. 55615, 55617 und 55618 nur, wenn es die Objekte gibt; 55691 nur bei einem NB-Wechsel." },
    { teil: "B", nr: "9", zusatz: "Rückmeldung", titel: "Rückmeldung auf Stammdatenänderung", von: "LFN", an: "NB", ref: true,
      pids: ["55622", "55180", "55626"], wenn: "rueckmeldung", ohne: "Der LFN meldet sich nicht zurück, die Daten gelten als akzeptiert.",
      frist: { art: "ÜT", nach: "55616", wt: 2 } },
    { teil: "B", nr: "10", titel: "Beendigung der Zuordnung des LFA", von: "NB", an: "LFA", pids: ["55037"], wenn: "!abgemeldet",
      ohne: "Der NB musste den LFA nicht anfragen.", frist: { art: "ÜZ", nach: "55001", wt: 1, um: "12:00" } },
    { teil: "B", nr: "11", titel: "ref Abrechnungsdaten Netznutzungsabrechnung, an LFA", von: "NB", an: "LFA", ref: true, pids: ["55218"],
      wenn: "beendet", ohne: "Der NB musste den LFA nicht anfragen.", frist: { art: "ÜZ", nach: "55037", tage: 1, um: "00:00" },
      hinweis: "Wenn die Netznutzung über den LFA abgerechnet wurde." },
    { teil: "B", nr: "12", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung, an LFA", von: "NB", an: "LFA", ref: true, pids: ["55126"],
      wenn: "beendet", ohne: "Der NB musste den LFA nicht anfragen.", frist: { art: "ÜZ", nach: "55037", tage: 1, um: "00:00" } },
    { teil: "B", nr: "13", titel: "Aufhebung der Zuordnung des LFZ", von: "NB", an: "LFZ", pids: ["55038"], wenn: "nie",
      ohne: "Es gibt keinen LFZ.", frist: { art: "ÜZ", nach: "55001", wt: 1, um: "12:00" } },
    { teil: "B", nr: "14", titel: "ref Abrechnungsdaten Netznutzungsabrechnung, an LFZ", von: "NB", an: "LFZ", ref: true, pids: ["55218"],
      wenn: "nie", ohne: "Es gibt keinen LFZ." },
    { teil: "B", nr: "15", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung, an LFZ", von: "NB", an: "LFZ", ref: true, pids: ["55126"],
      wenn: "nie", ohne: "Es gibt keinen LFZ." },
    { teil: "B", nr: "16", titel: "ref Übermittlung der Berechnungsformel", von: "NB", an: "LFN", ref: true, pids: ["25001"], wenn: "zugeordnet",
      frist: { art: "ÜZ", vor: "beginn", wt: 1, um: "17:00", fruehestensWt: 13 }, hinweis: "Keine Antwort des LFN vorgesehen." },
    { teil: "B", nr: "17", titel: "ref Einrichtung der Konfigurationen aufgrund einer Zuordnung eines LF", von: "NB", anText: "MSB", ref: true,
      pids: ["17134", "17135"], wenn: "zugeordnet", frist: { art: "ÜZ", vor: "beginn", wt: 1, um: "17:00", fruehestensWt: 13 },
      hinweis: "Danach schickt der MSB dem LFN seine Stammdaten (55650, 55653)." },
    { teil: "B", nr: "18", titel: "ref Beginn der Ersatz-/Grundversorgung", von: "NB", ref: true, pids: ["55013", "55014", "55015"], wenn: "nie",
      ohne: "Zwischen LFA und LFN entsteht keine Lücke." },
    { teil: "B", nr: "19", titel: "ref Wiederherstellung der Anschlussnutzung bei Lieferbeginn", von: "NB", anText: "MSB", ref: true, pids: ["21040", "21039"],
      wenn: "nie", ohne: "Die Marktlokation ist nicht gesperrt." },
    { teil: "B", nr: "20", titel: "ref Herstellung einer 100-%-LF-Zuordnung", von: "NB", ref: true, pids: [], wenn: "nie",
      ohne: "Gilt nur für erzeugende Marktlokationen." },
    { teil: "B", nr: "21", titel: "ref Stammdatenänderung vom LF (verantwortlich) ausgehend", von: "LFN", an: "NB", anText: "NB und MSB", ref: true,
      pids: ["55109", "55110"], wenn: "zugeordnet", frist: { art: "ÜZ", vor: "beginn", fruehestensWt: 1, fruehestensUm: "19:00" },
      hinweis: "55109 an den NB, 55110 an den MSB." }
  ],

  wege: [
    { id: "abgemeldet", text: "LFA meldet selbst ab", wahl: { abmelden: "ja" } },
    { id: "angefragt", text: "NB fragt LFA an", wahl: { abmelden: "nein" } }
  ],

  aufgaben: [
    { id: "kuendigen", rolle: "LFN", wenn: "kuendigung", titel: "Bisherigen Vertrag beim LFA kündigen",
      optionen: [{ id: "senden", text: "Kündigung senden", nachrichten: ["55016"] }] },
    { id: "kuendigungAntwort", rolle: "LFA", wenn: "kuendigung", titel: "Kündigung annehmen?", ebd: "E_0614", auf: "55016",
      optionen: [
        { id: "ja", text: "Bestätigen", nachrichten: ["55017"], code: "A09",
          pruefung: [{ ebd: "E_0614", weg: "10j 20n 40n 50n 60j 70j 90n 120n" }] },
        { id: "nein", text: "Ablehnen", spaeter: true }] },
    { id: "abmelden", rolle: "LFA", titel: "Marktlokation beim NB abmelden?",
      hinweis: "Nach einer bestätigten Kündigung muss der LFA unmittelbar abmelden. Unterbleibt das, muss der NB ihn später anfragen.",
      optionen: [
        { id: "ja", text: "Abmeldung senden", nachrichten: ["55004"], setzt: { abgemeldet: true, beendet: false } },
        { id: "nein", text: "Nicht abmelden (Versäumnis)", nachrichten: [], setzt: { abgemeldet: false, abgemeldetBestaetigt: false } }] },
    { id: "abmeldungAntwort", rolle: "NB", wenn: "abgemeldet", titel: "Abmeldung bestätigen?", ebd: "E_0607", auf: "55004",
      optionen: [
        { id: "ja", text: "Bestätigen", nachrichten: ["55005"], code: "A11", pruefung: [{ ebd: "E_0607", weg: "10j 20n 50j 60n 70n 100n 140n" }],
          setzt: { abgemeldetBestaetigt: true } },
        { id: "nein", text: "Ablehnen", spaeter: true }] },
    { id: "anmelden", rolle: "LFN", titel: "Marktlokation beim NB anmelden",
      optionen: [{ id: "senden", text: "Anmeldung senden", nachrichten: ["55001"] }] },
    { id: "anfragen", rolle: "NB", wenn: "!abgemeldet", titel: "Marktlokation ist noch dem LFA zugeordnet", ebd: "E_0622", auf: "55001",
      hinweis: "Kein Grund für eine sofortige Ablehnung. Bevor der NB die Anmeldung beantwortet, informiert er den LFN und fragt den LFA an.",
      optionen: [{ id: "senden", text: "LFN informieren und LFA anfragen", nachrichten: ["55036", "55010"],
        pruefung: [{ ebd: "E_0622", weg: "10j 15j 16n 30j 50n 60j 70n" }] }] },
    { id: "anfrageAntwort", rolle: "LFA", wenn: "!abgemeldet", titel: "Beendigung der Zuordnung bestätigen?", ebd: "E_0624", auf: "55010",
      optionen: [
        { id: "ja", text: "Bestätigen", nachrichten: ["55011"], code: "A36",
          pruefung: [{ ebd: "E_0624", weg: "5j 10j 20j 40n 70n 90n" }] },
        { id: "frueher", text: "Zu einem früheren Termin bestätigen", spaeter: true },
        { id: "nein", text: "Widersprechen", spaeter: true },
        { id: "keine", text: "Nicht antworten", spaeter: true }] },
    { id: "anmeldungAntwort", rolle: "NB", titel: "Anmeldung bestätigen?", ebd: "E_0623", auf: "55001",
      optionen: [
        { id: "ja", text: "Bestätigen", nachrichten: ["55002"], code: "A51",
          pruefung: [{ ebd: "E_0622", weg: "10j 15j 16n 30j 50n 60j 70n", wenn: "abgemeldet" },
            { ebd: "E_0623", weg: "10j 20n 60n", wenn: "abgemeldet" }, { ebd: "E_0623", weg: "10j 20j 30j 40n 60n", wenn: "!abgemeldet" }],
          setzt: { zugeordnet: true } },
        { id: "nein", text: "Ablehnen", spaeter: true }] },
    { id: "beenden", rolle: "NB", wenn: "!abgemeldet", titel: "Dem LFA das Ende der Zuordnung mitteilen",
      optionen: [{ id: "senden", text: "Beendigung senden", nachrichten: ["55037"], setzt: { beendet: true } }] },
    { id: "stammdaten", rolle: "NB", titel: "Dem LFN die Stammdaten schicken",
      hinweis: "Art und Anzahl ergeben sich aus den Objekten in der 55002: eine Marktlokation und eine Messlokation.",
      optionen: [{ id: "senden", text: "Stammdaten senden", nachrichten: ["55616", "55175", "55620"] }] },
    { id: "rueckmelden", rolle: "LFN", titel: "Auf die Stammdaten zurückmelden?", ebd: "E_0408", auf: "55616",
      hinweis: "Ohne Rückmeldung gelten die Daten nach zwei Werktagen als akzeptiert.",
      optionen: [
        { id: "ja", text: "Ohne Anmerkung übernommen", nachrichten: ["55622", "55180", "55626"], code: "A01", pruefung: [{ ebd: "E_0408", weg: "10n 30n", jeZeitraum: "10n 30j" }],
          setzt: { rueckmeldung: true } },
        { id: "keine", text: "Keine Rückmeldung", nachrichten: [], setzt: { rueckmeldung: false } },
        { id: "nein", text: "Anderen Inhalt erwartet", spaeter: true }] }
  ],

  // zeit: [Bezugstag, Werktage danach, Uhrzeit] — K = Tag der Kündigung, A = Tag der Anmeldung.
  //       Ohne Kündigung liegt K drei Werktage vor der Anmeldung.
  nachrichten: {
    "55016": { von: "LFN", an: "LFA", zeit: ["K", 0, "08:30"], felder: [
      ["LOC+Z16", "3225", "malo"], ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=E03"], ["STS+7", "9013", "=ZW4"]] },
    "55017": { von: "LFA", an: "LFN", zeit: ["K", 1, "10:00"], bezug: "55016", ebd: "E_0614", felder: [
      ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=E03"], ["STS+7", "9013", "=ZW4"], ["QTY+Z09", "6060", "verbrauch"]] },
    "55004": { von: "LFA", an: "NB", zeit: ["K", 1, "10:30"], felder: [
      ["LOC+Z16", "3225", "malo"], ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=ZT5"], ["STS+7", "9013", "=ZW4"]] },
    "55005": { von: "NB", an: "LFA", zeit: ["K", 2, "05:30"], bezug: "55004", ebd: "E_0607", felder: [
      ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=ZT5"], ["STS+7", "9013", "=ZW4"]] },
    "55001": { von: "LFN", an: "NB", zeit: ["A", 0, "14:00"], felder: [
      ["LOC+Z16", "3225", "malo"], ["DTM+92", "2380", "beginn"], ["STS+7", "9013", "=E03"], ["STS+7", "9013", "=ZW4"],
      ["SEQ+Z79", "1050", "=1"], ["PIA+5", "7140", "=9991000002008"], ["CAV+ZH9", "7110", "=9991000002115"], ["CAV+ZV4", "7110", "-"],
      ["SEQ+ZH0", "1050", "=1"], ["CCI+Z65", "4051", "=Z01"], ["CCI+Z15", "7037", "=Z15"], ["CCI+Z61", "7037", "=ZG0"],
      ["NAD+Z09", "3036", "kunde"], ["NAD+Z09", "3045", "=Z01"], ["NAD+Z04", "3036", "kunde"], ["NAD+Z04", "3045", "=Z01"],
      ["NAD+Z04", "3042", "strasse"], ["NAD+Z04", "3164", "ort"], ["NAD+Z04", "3251", "plz"], ["NAD+Z04", "3207", "=DE"]],
      exemplare: [{ gruppe: "SEQ+Z79", saetze: [
        [["PIA+5", "7140", "=9991000002024"], ["CAV+ZH9", "7110", "=9991000002181"]],
        [["PIA+5", "7140", "=9991000002082"], ["CAV+ZH9", "7110", "-"], ["CAV+ZV4", "7110", "bilanzkreis"]]] }] },
    "55036": { von: "NB", an: "LFN", zeit: ["A", 1, "06:30"], bezug: "55001", felder: [
      ["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=Z26"], ["NAD+VY", "3039", "LFA"]] },
    "55010": { von: "NB", an: "LFA", zeit: ["A", 1, "06:31"], felder: [
      ["LOC+Z16", "3225", "malo"], ["DTM+93", "2380", "beginn"], ["DTM+154", "2380", "eingangAnmeldung"],
      ["STS+7", "9013", "=E03"], ["STS+7", "9013", "=ZW4"], ["NAD+Z09", "3036", "kunde"], ["NAD+Z09", "3045", "=Z01"], ["NAD+VY", "3039", "LFN"]] },
    "55011": { von: "LFA", an: "NB", zeit: ["A", 1, "08:30"], bezug: "55010", ebd: "E_0624", felder: [
      ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=E03"]] },
    "55002": { von: "NB", an: "LFN", zeit: ["A", 1, "10:30"], bezug: "55001", ebd: "E_0623", felder: [
      ["LOC+Z16", "3225", "malo"], ["LOC+Z17", "3225", "melo"], ["DTM+92", "2380", "beginn"], ["STS+7", "9013", "=E03"], ["STS+7", "9013", "=ZW7"],
      ["RFF+Z60", "1154", "=1"], ["RFF+Z19", "1154", "melo"], ["CAV+Z91", "1131", "MSB", "SEQ+Z98"], ["CAV+Z91", "7110", "=Z39", "SEQ+Z98"],
      ["CAV+Z91", "7110", "=Z19", "SEQ+Z98"], ["CAV+Z91", "1131", "MSB", "SEQ+ZF3"], ["CAV+Z91", "7110", "=Z39", "SEQ+ZF3"],
      ["CAV+Z91", "7110", "=Z19", "SEQ+ZF3"], ["CAV+ZF0", "1131", "MSB"]] },
    "55037": { von: "NB", an: "LFA", zeit: ["A", 1, "11:30"], felder: [
      ["LOC+Z16", "3225", "malo"], ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=ZC8"], ["STS+7", "9013", "=ZW4"]] },
    "55616": { von: "NB", an: "LFN", zeit: ["A", 1, "13:00"], zeitscheiben: true, felder: [
      ["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=ZX6"], ["STS+7", "9013", "=ZW4"], ["SEQ+Z01", "1050", "zeitraum"],
      ["CAV+Z91", "1131", "MSB"], ["CAV+Z91", "7110", "=Z39"], ["CAV+Z91", "7110", "=Z19"], ["CAV+E06", "7111", "=E06"], ["CAV+Z53", "7111", "=Z53"],
      ["NAD+DP", "3042", "strasse"], ["NAD+DP", "3164", "ort"], ["NAD+DP", "3251", "plz"], ["NAD+DP", "3207", "=DE"], ["RFF+Z46", "1154", "zeitraum", "NAD+DP"]],
      felderAb: { "202610": [["SEQ+ZH6", "1050", "zeitraum"], ["CAV+ZH8", "7111", "=ZH8"],
        ["CCI+Z69", "7059", "-"], ["CAV+Z64", "7111", "-"]] } },
    "55175": { von: "NB", an: "LFN", zeit: ["A", 1, "13:01"], zeitscheiben: true, felder: [
      ["LOC+Z16", "3225", "malo"], ["LOC+Z16", "3224", "zeitraum"], ["LOC+Z17", "3225", "melo"], ["LOC+Z17", "3224", "zeitraum"],
      ["STS+7", "9013", "=ZY2"], ["SEQ+Z78", "1050", "zeitraum"], ["RFF+Z31", "1153", "=Z31"], ["RFF+Z31", "1154", "=9992000000026"],
      ["SEQ+Z58", "1050", "zeitraum"], ["RFF+Z18", "1153", "=Z18"], ["RFF+Z18", "1154", "malo"], ["RFF+Z33", "1154", "=9992000001016"]],
      exemplare: [{ gruppe: "SEQ+Z58", saetze: [
        [["RFF+Z19", "1153", "=Z19"], ["RFF+Z19", "1154", "melo"], ["RFF+Z33", "1154", "=9992000001032"]]] }] },
    "55620": { von: "NB", an: "LFN", zeit: ["A", 1, "13:02"], zeitscheiben: true, felder: [
      ["LOC+Z17", "3225", "melo"], ["STS+7", "9013", "=ZX7"], ["SEQ+Z18", "1050", "zeitraum"], ["RFF+Z05", "1154", "=NEIN"],
      ["CAV+Z91", "1131", "MSB"], ["CAV+Z91", "7110", "=Z39"], ["CAV+Z91", "7110", "=Z19"], ["CAV+ZF0", "1131", "MSB"]] },
    "55622": { von: "LFN", an: "NB", zeit: ["A", 2, "09:00"], bezug: "55616", ebd: "E_0408", jeZeitraum: true, felder: [
      ["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=ZX6"], ["STS+7", "9013", "=ZW4"]] },
    "55180": { von: "LFN", an: "NB", zeit: ["A", 2, "09:01"], bezug: "55175", ebd: "E_0408", jeZeitraum: true, felder: [
      ["STS+7", "9013", "=ZY2"]] },
    "55626": { von: "LFN", an: "NB", zeit: ["A", 2, "09:02"], bezug: "55620", ebd: "E_0408", jeZeitraum: true, felder: [
      ["LOC+Z17", "3225", "melo"], ["STS+7", "9013", "=ZX7"]] }
  },

  // Klartext zu Codes, die in den Nachrichten nur als Nummer stehen
  namen: {
    "9991000002008": "Messtechnische Einordnung der Marktlokation", "9991000002115": "kME/mME",
    "9991000002024": "Netzentgelte Preissystem", "9991000002181": "Grundpreis-/Arbeitspreissystem", "9991000002082": "Bilanzkreis",
    "9992000000026": "Verbrauch mit einer Messlokation (Standard)", "9992000001016": "Marktlokation der Struktur", "9992000001032": "Messlokation der Struktur"
  }
};
if (typeof module !== "undefined" && module.exports) module.exports = ablaufLieferbeginn;
