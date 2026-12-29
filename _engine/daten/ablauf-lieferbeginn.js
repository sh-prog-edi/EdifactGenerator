// ablauf-lieferbeginn.js - Ablauf „Lieferantenwechsel Strom, verbrauchende Marktlokation“ für die Seite
// prozesskette.html. Von Hand gepflegt; scripts/test_prozesskette_ablauf.js vergleicht Prüf-ID, Richtung,
// Sequenzdiagramm und Schritt mit der Anwendungsübersicht (prozessketten.js) und jeden Antwortcode mit den EBD.
//
// Grundlage: GPKE Teil 2 (BK6-24-174), Kap. 1.2 Kündigung, 2.5.1 Lieferende von LF an NB, 2.1 Lieferbeginn;
// GPKE Teil 4, Kap. 1.4.2; WiM Strom Teil 2, Kap. 2.3; UTILMD AHB Strom, Kap. 5.4.5 (Stammdaten nach der Zuordnung).
//
// lage        Ausgangslage: Beispieltermine, Merkmale, Anker für `zeit`, Prüfregeln und Eingabefelder. `schalter`: Haken und die
//             Felder, die er freigibt. Nur bei Bedarf: `laufend` (Termine, die erst der Lauf ergibt), `werte` (eigene Angaben für die
//             Nachrichten), `zuordnungsbeginn` (wenn er nicht `beginn` ist), `rueckwirkend` (dann gelten `fristRueck` und `zeitRueck`),
//             `frist` (Frist einer Aktion aus der Ausgangslage), `auswahl` (Liste mit [Wert, Text, freigegebene Felder]),
//             `zeitscheiben` (eigene Verwendungszeiträume) und `werteJe` (Angaben je Zeitraum),
//             `vergangen` (Termine, die vor heute liegen dürfen), `jeFall` (Angaben, die ein fertiger Fall mitsetzt).
// kurz        Anzeigename einer Rolle, wenn er vom Schlüssel abweicht. `reihenfolge`: Folge der Sequenzdiagramme je Merkmal.
// abgeleitet  Merkmale aus anderen: Liste von Bedingungen, eine genügt.
// statt       An Aktion, Aufgabe oder Nachricht: { wenn, LFA: "EG" } setzt unter dieser Bedingung eine andere Rolle ein.
// aktionen    Zeitleiste: jede Aktion der drei Sequenzdiagramme in ihrer Reihenfolge. `ref`: verweist auf ein anderes SD.
// wenn        Bedingung über Merkmale des Laufs: „x“ trifft zu, „!x“ trifft nicht zu, „~x“ trifft nicht zu oder ist noch offen,
//             Liste = alle zusammen, „nie“. Merkmale setzen die Optionen der Aufgaben (`setzt`).
// nurWenn     An einer Aktion: { Prüf-ID: Bedingung }, die übrigen Prüf-IDs reichen für „erledigt“.
// ohne        Grund, wenn eine Aktion entfällt: Text oder Liste mit [Bedingung, Text] und einem Text am Schluss.
// aufgaben    Was die Rollen nacheinander tun oder entscheiden. Mit `baeume` ergibt sich der Antwortcode aus den Prüfschritten
//             der Entscheidungsbäume; möglich sind dann die Optionen mit diesem Code (`codes`, "" = Baum endet ohne Code) und
//             solche ohne `codes`. `nurWenn`: { Prüf-ID: Bedingung }, die Option sendet dann nur die zutreffenden Nachrichten.
//             `jeZeitraum` an einem Eintrag von `pruefung` darf eine Funktion des Laufs sein. `eingabe`: Feld, das nur diese Option braucht, mit Vorschlag aus der Ausgangslage.
// ebd         Je Entscheidungsbaum: `fest` = Antworten, die der Ablauf vorgibt (Wert oder Merkmal, dazu der Grund), `normal` =
//             übliche Antworten auf die freien Prüfschritte (Kette ohne Störung).
// tatsachen   Merkmale aus den Terminen: Ist die Nachricht rechtzeitig?
// weichen     Für den Entscheidungsplan, je Aufgabe, deren Option zu verschiedenen Schritten führt: [[Merkmal, Text wenn ja, Text wenn nein], …];
//             genannt werden die Merkmale, die das Ziel von den anderen trennen.
// hauptteil   Sequenzdiagramm, das die Seite zeigt, wenn gerade keine Aktion ansteht; ohne Angabe „B“.
// diagramm    Aufbau des Sequenzdiagramms wie in der GPKE, gezeichnet von _engine/prozessdiagramm.js: Aktionsnummern und
//             Rahmen { art: opt|alt|par, zweige: [{ wenn, inhalt }] }; `start`/`antwort`: Pfeilformen des Diagramms. `stellen`: eigene Plätze der Rollen (x).
// wege        Entscheidungen für „Durchspielen“; ohne Angabe gelten die üblichen Antworten und die erste mögliche Option.
// nachrichten Inhalt je Prüf-ID: [Segment+Qualifier, Datenelement, Wert]. „=X“ ist ein fester Wert, „-“ lässt
//             das Segment weg, sonst der Name einer Angabe (werte() in _engine/prozesskette.js). Viertes Element: Gruppe, zu
//             der das Feld gehört. `exemplare`: weitere Wiederholungen der Gruppe ({ wenn, felder } statt der Liste: nur unter einer Bedingung),
//             `felderAb`: Felder, die es erst ab einem Formatstand gibt, `felderBei`: Felder zu
//             bestimmten Antwortcodes (`ab`/`vor` Formatstand, `wenn` Merkmal). `antwort`: trägt den Antwortcode der Entscheidung,
//             `codeJe` einer Option den abweichenden Code einzelner Nachrichten. `format`: Nachrichtentyp, sonst UTILMD.
//             `zeitscheiben`: Verwendungszeiträume, bei Rückmeldungen mit eigenen Kennungen und nur zu bestimmten Codes.
//             `jeScheibe`: Gruppen, die sich je Zeitraum wiederholen (`je`: Angabe mit mehreren Werten, `einmal`: nur einmal am Schluss,
//             `ab`/`vor`: Formatstand). Gruppen ohne Daten im Zeitraum entfallen. Ist ein Wert eine Liste, folgt dasselbe Segment je weiterem Wert.
//             `positionen`: { aus, felder } wiederholt den Positionsteil je Eintrag der Angabe `aus` (Rechnung, Messwerte).
//             `mehr` am Eintrag: Gruppen, die sich nur in dieser Position wiederholen ({ gruppe, unter, saetze }).
//             `bezugFeld`: Bezug über die Nachrichtennummer (BGM) statt über die Vorgangsnummer (RFF+TN); [Segment, DE], wenn er nicht in einem RFF steht,
//             false ohne solches Feld.
// Fristen     art ÜT = Empfangstag, ÜZ = Empfangszeitpunkt; wt = Werktage, tage = Tage nach (`nach`) oder vor (`vor`).
var ablaufLieferbeginn = {
  id: "lieferbeginn",
  // Ausgangslage dieses Ablaufs. F: Kalender (_engine/fristen.js)
  lage: {
    // Beispieltermine zum Lieferbeginn: Kündigung am 13. und Anmeldung am 10. Werktag davor
    termine: function (beginn, F) {
      var kuendigung = F.werktag(beginn, -13), spaeter = beginn;
      for (var i = 0; i < 2; i++) spaeter = F.plusTage(spaeter.slice(0, 8) + "28", 4).slice(0, 8) + "01";
      return { kuendigung: kuendigung, anmeldung: F.werktag(kuendigung, 3), mitKuendigung: true, mitLFZ: false, lfzBeginn: spaeter, LFZ: "9900000000404" };
    },
    merkmale: function (l) { return { kuendigung: !!l.mitKuendigung, lfz: !!l.mitLFZ }; },
    anker: function (l, F) { return { A: l.anmeldung, K: l.mitKuendigung ? l.kuendigung : F.werktag(l.anmeldung, -3) }; },
    endeAbWt: 1,
    angaben: function (l) {
      return { rollen: ["LFN", "LFA", "NB", "MSB"].concat(l.mitLFZ ? ["LFZ"] : []), bilanzkreise: ["bilanzkreis"],
        verschieden: [["LFN", "LFA"], ["LFN", "NB"], ["LFA", "NB"]].concat(l.mitLFZ ? [["LFN", "LFZ"], ["NB", "LFZ"]] : []),
        termine: [["beginn", "Lieferbeginn"], ["anmeldung", "Anmeldung"]].concat(l.mitKuendigung ? [["kuendigung", "Kündigung"]] : [],
          l.mitLFZ ? [["lfzBeginn", "Zuordnungsbeginn des LFZ"]] : []) };
    },
    einwaende: function (l, feld, F) {
      // Eine zu späte Anmeldung ist erlaubt: Der NB lehnt sie dann ab (E_0622, A07)
      feld("anmeldung", l.anmeldung < l.beginn, "Die Anmeldung muss vor dem Lieferbeginn liegen.");
      if (l.mitLFZ) feld("lfzBeginn", l.lfzBeginn > l.beginn, "Der Zuordnungsbeginn des LFZ muss nach dem Lieferbeginn liegen.");
      if (!l.mitKuendigung) return;
      feld("kuendigung", l.kuendigung < l.beginn, "Die Kündigung muss vor dem Lieferbeginn liegen.");
      var frueh = F.werktag(l.kuendigung, 2);
      feld("anmeldung", l.anmeldung >= frueh, "Kündigung und Abmeldung brauchen zwei Werktage. Die Anmeldung hier frühestens auf den " + F.datumMitTag(frueh) + " legen.");
    },
    kurz: function (l, F) { return "Lieferbeginn " + F.datumMitTag(l.beginn); },
    felder: [
      ["Termine"], ["stand", "Formatstand"], ["mitKuendigung", "LFN kündigt für den Kunden beim LFA"],
      ["kuendigung", "Kündigung am"], ["anmeldung", "Anmeldung am"], ["beginn", "Lieferbeginn"],
      ["Künftige Zuordnung"], ["mitLFZ", "Für später ist schon ein anderer Lieferant (LFZ) zugeordnet"], ["LFZ", "LFZ (MP-ID)"], ["lfzBeginn", "Zuordnungsbeginn des LFZ"],
      ["Marktpartner (MP-ID)"], ["LFN", "LFN"], ["LFA", "LFA"], ["NB", "NB"], ["MSB", "MSB (grundzuständig)"],
      ["Lieferstelle", "", "Kennt der LFN die ID der Marktlokation nicht, fragt er sie vorher per API-Webdienst beim NB ab. Der NB antwortet spätestens nach 2 Stunden (GPKE Teil 2, Kap. 1.1)."], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["bilanzkreis", "Bilanzkreis des LFN (EIC)"], ["verbrauch", "Vorjahresverbrauch in kWh"],
      ["Kunde und Lieferanschrift"], ["nachname", "Nachname"], ["vorname", "Vorname"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
    schalter: { mitKuendigung: ["kuendigung"], mitLFZ: ["LFZ", "lfzBeginn"] }
  },
  schluss: [
    { wenn: "ende", titel: "Der Wechsel wird nicht weiterverfolgt", text: "Der LFA hat die Kündigung abgelehnt, der LFN meldet die Marktlokation nicht an." },
    { wenn: "abgelehnt", titel: "Die Anmeldung ist abgelehnt", text: "Die Marktlokation wird dem LFN nicht zugeordnet. Er klärt den Grund und meldet sie bei Bedarf neu an." },
    { wenn: "korrektur", gut: true, titel: "Die Kette ist abgeschlossen", text: "Die Marktlokation ist ab Lieferbeginn dem LFN zugeordnet. Der NB berichtigt die Anschrift und startet die Stammdatenänderung mit einer neuen 55616 noch einmal; bis dahin gelten die bisherigen Daten." },
    { wenn: "luecke", gut: true, titel: "Die Kette ist abgeschlossen", text: "Die Marktlokation ist ab Lieferbeginn dem LFN zugeordnet. Die Zuordnung des LFA endet früher; für die Zeit dazwischen beginnt der NB die Ersatz- oder Grundversorgung (Aktion 18)." },
    { gut: true, titel: "Die Kette ist abgeschlossen", text: "Die Marktlokation ist ab Lieferbeginn dem LFN zugeordnet, die Zuordnung des LFA endet zum selben Zeitpunkt." }],
  weichen: {
    anmelden: [["frei", "Marktlokation ist frei", "noch dem LFA zugeordnet"]],
    anmeldungAntwort: [["angefragt", "LFA war angefragt", "LFA war nicht angefragt"]] },
  start: { kuendigungAbgelehnt: false },
  tatsachen: { abmeldungRechtzeitig: "55004", anmeldungRechtzeitig: "55001" },
  titel: "Lieferantenwechsel Strom",
  umfang: "verbrauchende Marktlokation, ohne Umzug",
  seite: "Stammdaten/UTILMD/Strom",
  // Rollen, die in diesem Ausbaustand nicht mitspielen: Text für ihre Brille
  ohneRolle: { LFZ: { wenn: "!lfz", text: "In dieser Ausgangslage ist die Marktlokation keinem Lieferanten für später zugeordnet. Einen LFZ gibt es, wenn schon ein anderer Lieferant ab einem Termin nach dem Lieferbeginn zugeordnet ist. Unter „Ausgangslage“ lässt er sich hinzufügen." } },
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
    { teil: "K", nr: "3", titel: "ref Lieferende von LF an NB", von: "LFA", an: "NB", ref: true, pids: ["55004"], wenn: ["kuendigung", "gekuendigt"],
      ohne: [["!kuendigung", "Die Kette beginnt ohne Kündigung."], "Der LFA hat die Kündigung abgelehnt."], hinweis: "Steht im nächsten Abschnitt.", verweis: "E1" },

    { teil: "E", nr: "1", titel: "Abmeldung", von: "LFA", an: "NB", pids: ["55004"], wenn: "abmeldung",
      ohne: [["kuendigungAbgelehnt", "Der LFA hat die Kündigung abgelehnt, der Vertrag läuft weiter."], "Der LFA hat nicht abgemeldet."], frist: { art: "ÜT", vor: "beginn", tagVorLetztemWerktag: true } },
    { teil: "E", nr: "2", titel: "Beendigung der Zuordnung", von: "NB", an: "LFA", pids: ["55005"], wenn: "abmeldungBestaetigt",
      ohne: [["abmeldungAbgelehnt", "Der NB hat die Abmeldung abgelehnt."], "Der LFA hat nicht abgemeldet."], frist: { art: "ÜZ", nach: "55004", wt: 1, um: "06:00" } },
    { teil: "E", nr: "3", titel: "Ablehnung der Abmeldung", von: "NB", an: "LFA", pids: ["55006"], wenn: "abmeldungAbgelehnt",
      ohne: [["abmeldungBestaetigt", "Der NB hat die Abmeldung bestätigt."], "Der LFA hat nicht abgemeldet."], frist: { art: "ÜZ", nach: "55004", wt: 1, um: "06:00" } },
    { teil: "E", nr: "4", titel: "ref Abrechnungsdaten Netznutzungsabrechnung", von: "NB", an: "LFA", ref: true, pids: ["55218"],
      wenn: "abmeldungBestaetigt", ohne: "Es gibt keine bestätigte Abmeldung.", frist: { art: "ÜZ", nach: "55005", tage: 1, um: "00:00" },
      hinweis: "Wenn die Netznutzung über den LFA abgerechnet wurde." },
    { teil: "E", nr: "5", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung", von: "NB", an: "LFA", ref: true, pids: ["55126"],
      wenn: "abmeldungBestaetigt", ohne: "Es gibt keine bestätigte Abmeldung.", frist: { art: "ÜZ", nach: "55005", tage: 1, um: "00:00" } },
    { teil: "E", nr: "6", titel: "ref Lieferende von NB an LF", von: "NB", an: "LFA", ref: true, pids: ["55007", "55008", "55009"], wenn: "nie",
      ohne: "Die Marktlokation wird nicht stillgelegt." },
    { teil: "E", nr: "7", titel: "ref Beginn der Ersatz-/Grundversorgung", von: "NB", ref: true, pids: ["55013", "55014", "55015"], wenn: "nie",
      ohne: "Der LFN schließt nahtlos an." },
    { teil: "E", nr: "8", titel: "ref Herstellung einer 100-%-LF-Zuordnung", von: "NB", ref: true, pids: [], wenn: "nie",
      ohne: "Gilt nur für erzeugende Marktlokationen." },

    { teil: "B", nr: "1", titel: "Anmeldung einer Zuordnung des LFN", von: "LFN", an: "NB", pids: ["55001"], wenn: "~ende",
      ohne: "Der LFN verfolgt den Wechsel nicht weiter.", frist: { art: "ÜT", vor: "beginn", tagVorLetztemWerktag: true } },
    { teil: "B", nr: "2", titel: "Information über existierende Zuordnung", von: "NB", an: "LFN", pids: ["55036"], wenn: "angefragt",
      ohne: [["ende", "Der LFN verfolgt den Wechsel nicht weiter."], ["frei", "Die Marktlokation ist zum Lieferbeginn frei."], "Der NB hat die Anmeldung schon nach der ersten Prüfung abgelehnt."], frist: { art: "ÜZ", nach: "55001", wt: 1, um: "07:00" } },
    { teil: "B", nr: "3", titel: "Anfrage zur Beendigung der Zuordnung des LFA", von: "NB", an: "LFA", pids: ["55010"], wenn: "angefragt",
      ohne: [["ende", "Der LFN verfolgt den Wechsel nicht weiter."], ["frei", "Die Marktlokation ist zum Lieferbeginn frei."], "Der NB hat die Anmeldung schon nach der ersten Prüfung abgelehnt."], frist: { art: "ÜZ", nach: "55001", wt: 1, um: "07:00" }, hinweis: "Parallel zu Nr. 2." },
    { teil: "B", nr: "4", titel: "Antwort auf Anfrage zur Beendigung der Zuordnung", von: "LFA", an: "NB", pids: ["55011", "55012"], wenn: ["angefragt", "~lfaSchweigt"],
      ohne: [["lfaSchweigt", "Der LFA hat bis 09:00 Uhr nicht geantwortet, die Beendigung gilt als bestätigt."], "Der NB musste den LFA nicht anfragen."], frist: { art: "ÜZ", nach: "55001", wt: 1, um: "09:00" },
      hinweis: "Ohne fristgerechte Antwort gilt die Beendigung als bestätigt." },
    { teil: "B", nr: "5", titel: "Zuordnung des LFN zur Marktlokation", von: "NB", an: "LFN", pids: ["55002"], wenn: "zugeordnet",
      ohne: [["ende", "Der LFN verfolgt den Wechsel nicht weiter."], "Der NB hat die Anmeldung abgelehnt."], frist: { art: "ÜZ", nach: "55001", wt: 1, um: "11:00" } },
    { teil: "B", nr: "6", titel: "Ablehnung der Anmeldung", von: "NB", an: "LFN", pids: ["55003"], wenn: "abgelehnt",
      ohne: [["ende", "Der LFN verfolgt den Wechsel nicht weiter."], "Der NB hat die Anmeldung bestätigt."], frist: { art: "ÜZ", nach: "55001", wt: 1, um: "11:00" } },
    { teil: "B", nr: "7", titel: "ref Abrechnungsdaten Netznutzungsabrechnung, an LFN", von: "NB", an: "LFN", ref: true, pids: ["55218"],
      wenn: "zugeordnet", ohne: "Der LFN ist nicht zugeordnet.", frist: { art: "ÜZ", nach: "55002", tage: 1, um: "00:00" } },
    { teil: "B", nr: "8", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung, an LFN", von: "NB", an: "LFN", ref: true, pids: ["55126"],
      wenn: "zugeordnet", ohne: "Der LFN ist nicht zugeordnet.", frist: { art: "ÜZ", nach: "55002", tage: 1, um: "00:00" }, hinweis: "Der ÜNB erhält nichts, solange der NB aggregiert." },
    { teil: "B", nr: "9", titel: "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", von: "NB", an: "LFN", ref: true,
      pids: ["55616", "55175", "55620"], wenn: "zugeordnet", ohne: "Der LFN ist nicht zugeordnet.", fristText: "unverzüglich nach der Zuordnung",
      hinweis: "Umfang nach UTILMD AHB Strom, Kap. 5.4.5. 55615, 55617 und 55618 nur, wenn es die Objekte gibt; 55691 nur bei einem NB-Wechsel." },
    { teil: "B", nr: "9", zusatz: "Rückmeldung", titel: "Rückmeldung auf Stammdatenänderung", von: "LFN", an: "NB", ref: true,
      pids: ["55622", "55180", "55626"], wenn: ["zugeordnet", "rueckmeldung"], ohne: [["!zugeordnet", "Der LFN ist nicht zugeordnet."], "Der LFN meldet sich nicht zurück, die Daten gelten als akzeptiert."],
      frist: { art: "ÜT", nach: "55616", wt: 2 } },
    { teil: "B", nr: "9", zusatz: "Bearbeitungsstand", titel: "Bearbeitungsstand zur Rückmeldung", von: "NB", an: "LFN", ref: true,
      pids: ["21047"], wenn: ["zugeordnet", "abweichung"], ohne: [["!zugeordnet", "Der LFN ist nicht zugeordnet."], "Der LFN hat keinen anderen Inhalt erwartet."],
      frist: { art: "ÜT", nach: "55622", wt: 2 } },
    { teil: "B", nr: "10", titel: "Beendigung der Zuordnung des LFA", von: "NB", an: "LFA", pids: ["55037"], wenn: ["angefragt", "zugeordnet"],
      ohne: [["!zugeordnet", "Der LFN ist nicht zugeordnet, die Zuordnung des LFA bleibt."], "Der NB musste den LFA nicht anfragen."], frist: { art: "ÜZ", nach: "55001", wt: 1, um: "12:00" } },
    { teil: "B", nr: "11", titel: "ref Abrechnungsdaten Netznutzungsabrechnung, an LFA", von: "NB", an: "LFA", ref: true, pids: ["55218"],
      wenn: ["angefragt", "zugeordnet"], ohne: [["!zugeordnet", "Der LFN ist nicht zugeordnet, die Zuordnung des LFA bleibt."], "Der NB musste den LFA nicht anfragen."], frist: { art: "ÜZ", nach: "55037", tage: 1, um: "00:00" },
      hinweis: "Wenn die Netznutzung über den LFA abgerechnet wurde." },
    { teil: "B", nr: "12", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung, an LFA", von: "NB", an: "LFA", ref: true, pids: ["55126"],
      wenn: ["angefragt", "zugeordnet"], ohne: [["!zugeordnet", "Der LFN ist nicht zugeordnet, die Zuordnung des LFA bleibt."], "Der NB musste den LFA nicht anfragen."], frist: { art: "ÜZ", nach: "55037", tage: 1, um: "00:00" } },
    { teil: "B", nr: "13", titel: "Aufhebung der Zuordnung des LFZ", von: "NB", an: "LFZ", pids: ["55038"], wenn: ["zugeordnet", "lfz"],
      ohne: [["!lfz", "Es gibt keinen LFZ."], "Der LFN ist nicht zugeordnet, die Zuordnung des LFZ bleibt."], frist: { art: "ÜZ", nach: "55001", wt: 1, um: "12:00" } },
    { teil: "B", nr: "14", titel: "ref Abrechnungsdaten Netznutzungsabrechnung, an LFZ", von: "NB", an: "LFZ", ref: true, pids: ["55218"],
      wenn: ["zugeordnet", "lfz"], ohne: [["!lfz", "Es gibt keinen LFZ."], "Der LFN ist nicht zugeordnet, die Zuordnung des LFZ bleibt."],
      frist: { art: "ÜZ", nach: "55038", tage: 1, um: "00:00" }, hinweis: "Wenn die Netznutzung über den LFZ abgerechnet worden wäre." },
    { teil: "B", nr: "15", titel: "ref Abrechnungsdaten Bilanzkreisabrechnung, an LFZ", von: "NB", an: "LFZ", ref: true, pids: ["55126"],
      wenn: ["zugeordnet", "lfz"], ohne: [["!lfz", "Es gibt keinen LFZ."], "Der LFN ist nicht zugeordnet, die Zuordnung des LFZ bleibt."],
      frist: { art: "ÜZ", nach: "55038", tage: 1, um: "00:00" } },
    { teil: "B", nr: "16", titel: "ref Übermittlung der Berechnungsformel", von: "NB", an: "LFN", ref: true, pids: ["25001"], wenn: "zugeordnet", ohne: "Der LFN ist nicht zugeordnet.",
      frist: { art: "ÜZ", vor: "beginn", wt: 1, um: "17:00", fruehestensWt: 13 }, hinweis: "Keine Antwort des LFN vorgesehen." },
    { teil: "B", nr: "17", titel: "ref Einrichtung der Konfigurationen aufgrund einer Zuordnung eines LF", von: "NB", anText: "MSB", ref: true,
      pids: ["17134", "17135"], wenn: "zugeordnet", ohne: "Der LFN ist nicht zugeordnet.", frist: { art: "ÜZ", vor: "beginn", wt: 1, um: "17:00", fruehestensWt: 13 },
      hinweis: "Danach schickt der MSB dem LFN seine Stammdaten (55650, 55653)." },
    { teil: "B", nr: "18", titel: "ref Beginn der Ersatz-/Grundversorgung", von: "NB", ref: true, pids: ["55013", "55014", "55015"], wenn: ["zugeordnet", "luecke"],
      ohne: [["!zugeordnet", "Der LFN ist nicht zugeordnet."], "Zwischen LFA und LFN entsteht keine Lücke."], hinweis: "Für die Zeit zwischen dem Ende beim LFA und dem Lieferbeginn." },
    { teil: "B", nr: "19", titel: "ref Wiederherstellung der Anschlussnutzung bei Lieferbeginn", von: "NB", anText: "MSB", ref: true, pids: ["21040", "21039"],
      wenn: "nie", ohne: "Die Marktlokation ist nicht gesperrt." },
    { teil: "B", nr: "20", titel: "ref Herstellung einer 100-%-LF-Zuordnung", von: "NB", ref: true, pids: [], wenn: "nie",
      ohne: "Gilt nur für erzeugende Marktlokationen." },
    { teil: "B", nr: "21", titel: "ref Stammdatenänderung vom LF (verantwortlich) ausgehend", von: "LFN", an: "NB", anText: "NB und MSB", ref: true,
      pids: ["55109", "55110"], wenn: "zugeordnet", ohne: "Der LFN ist nicht zugeordnet.", frist: { art: "ÜZ", vor: "beginn", fruehestensWt: 1, fruehestensUm: "19:00" },
      hinweis: "55109 an den NB, 55110 an den MSB." }
  ],

  ebd: {
    E_0614: { fest: { "10": [true], "20": [false, "Der Termin liegt in der Zukunft."], "60": [true, "Die 55016 nennt einen festen Termin."],
        "100": [true, "Gewartet wird, bis sie da ist."], "500": [true] },
      normal: { "40": false, "50": false, "70": true, "80": false, "90": false, "110": true, "120": false } },
    E_0607: { fest: { "10": [true], "20": [false], "50": ["abmeldungRechtzeitig", "Ergibt sich aus dem Eingang der Abmeldung."], "60": [false, "Der Grund ist die Kündigung durch Kunde/LFN (ZT5)."],
        "70": [false], "120": [false, "Bei einer Kündigung ist der Kunde nicht ausgezogen."] },
      normal: { "100": false, "110": true, "140": false } },
    E_0622: { fest: { "10": [true], "15": ["anmeldungRechtzeitig", "Ergibt sich aus dem Eingang der Anmeldung."], "16": [false] },
      normal: { "30": true, "50": false, "60": true, "70": false } },
    E_0623: { fest: { "10": [true], "20": ["angefragt"], "30": ["!lfaSchweigt"], "40": ["lfaWiderspruch"], "50": ["lfaA30"] },
      normal: { "60": false } },
    E_0624: { fest: { "5": [true, "Die Anfrage kam um 06:31 Uhr."], "10": [true], "40": [false, "Es ist ein Wechsel (E03)."] },
      normal: { "20": true, "30": false, "70": false, "80": false, "90": false } },
    E_0626: { fest: { "10": [false, "Der LFN hat mit A02 geantwortet."] }, normal: { "20": true } }
  },

  wege: [
    { id: "abgemeldet", text: "LFA meldet selbst ab", wahl: { abmelden: { option: "ja" } } },
    { id: "angefragt", text: "NB fragt LFA an", wenn: "anmeldungRechtzeitig", wahl: { abmelden: { option: "nein" }, anfrageAntwort: { option: "ja" } } },
    { id: "schweigt", text: "LFA antwortet nicht", wenn: "anmeldungRechtzeitig", wahl: { abmelden: { option: "nein" }, anfrageAntwort: { option: "keine" } } },
    { id: "widerspricht", text: "LFA widerspricht", wenn: "anmeldungRechtzeitig", wahl: { abmelden: { option: "nein" }, anfrageAntwort: { option: "nein", antworten: { E_0624: { "90": true } } } } },
    { id: "kuendigungAbgelehnt", text: "LFA lehnt schon die Kündigung ab", wenn: "kuendigung", wahl: { kuendigungAntwort: { option: "nein", antworten: { E_0614: { "70": false } } },
      nachAblehnung: { option: "anmelden" }, anfrageAntwort: { option: "nein", antworten: { E_0624: { "90": true } } } } },
    { id: "abweichung", text: "LFN erwartet andere Stammdaten", wenn: "anmeldungRechtzeitig", wahl: { rueckmelden: { option: "nein" } } }
  ],

  aufgaben: [
    { id: "kuendigen", rolle: "LFN", wenn: "kuendigung", titel: "Bisherigen Vertrag beim LFA kündigen",
      optionen: [{ id: "senden", text: "Kündigung senden", nachrichten: ["55016"] }] },
    { id: "kuendigungAntwort", rolle: "LFA", wenn: "kuendigung", titel: "Kündigung annehmen?", baeume: [{ ebd: "E_0614" }], auf: "55016",
      optionen: [
        { id: "ja", text: "Bestätigen", codes: ["A09", "A03"], nachrichten: ["55017"], setzt: { gekuendigt: true } },
        { id: "nein", text: "Ablehnen", codes: ["A04", "A05", "A06", "A08", "A99"], nachrichten: ["55018"],
          bemerkung: { A08: "Die Vollmacht trägt keine Unterschrift des Kunden.", A99: "Bitte das Problem hier beschreiben." },
          setzt: { gekuendigt: false, kuendigungAbgelehnt: true, abmeldung: false, abmeldungBestaetigt: false, abmeldungAbgelehnt: false, frei: false } }] },
    { id: "nachAblehnung", rolle: "LFN", wenn: "kuendigungAbgelehnt", titel: "Die Kündigung ist abgelehnt. Trotzdem anmelden?", auf: "55016",
      hinweis: "Die GPKE verbietet die Anmeldung nicht. Der NB fragt dann den LFA an, und der kann wegen der Vertragsbindung widersprechen.",
      optionen: [
        { id: "ende", text: "Wechsel nicht weiterverfolgen", nachrichten: [], setzt: { ende: true, angefragt: false, zugeordnet: false, abgelehnt: false, luecke: false } },
        { id: "anmelden", text: "Trotzdem anmelden", nachrichten: [], setzt: {} }] },
    { id: "abmelden", rolle: "LFA", wenn: "~kuendigungAbgelehnt", titel: "Marktlokation beim NB abmelden?",
      hinweis: "Nach einer bestätigten Kündigung muss der LFA unmittelbar abmelden. Unterbleibt das, muss der NB ihn später anfragen.",
      optionen: [
        { id: "ja", text: "Abmeldung senden", nachrichten: ["55004"], setzt: { abmeldung: true } },
        { id: "nein", text: "Nicht abmelden (Versäumnis)", nachrichten: [], setzt: { abmeldung: false, abmeldungBestaetigt: false, abmeldungAbgelehnt: false, frei: false } }] },
    { id: "abmeldungAntwort", rolle: "NB", wenn: "abmeldung", titel: "Abmeldung bestätigen?", baeume: [{ ebd: "E_0607" }], auf: "55004",
      optionen: [
        { id: "ja", text: "Bestätigen", codes: ["A11"], nachrichten: ["55005"], setzt: { abmeldungBestaetigt: true, abmeldungAbgelehnt: false, frei: true, angefragt: false, luecke: false } },
        { id: "schon", text: "Ablehnen, Ende ist schon bestätigt", codes: ["A09"], nachrichten: ["55006"], setzt: { abmeldungBestaetigt: false, abmeldungAbgelehnt: true, frei: true, angefragt: false, luecke: false } },
        { id: "nein", text: "Ablehnen", codes: ["A02", "A99"], nachrichten: ["55006"], bemerkung: { A99: "Bitte das Problem hier beschreiben." },
          setzt: { abmeldungBestaetigt: false, abmeldungAbgelehnt: true, frei: false } }] },
    { id: "anmelden", rolle: "LFN", wenn: "~ende", titel: "Marktlokation beim NB anmelden",
      optionen: [{ id: "senden", text: "Anmeldung senden", nachrichten: ["55001"] }] },
    { id: "anfragen", rolle: "NB", wenn: ["!frei", "~ende"], titel: "Anmeldung prüfen, Marktlokation ist noch dem LFA zugeordnet", baeume: [{ ebd: "E_0622" }], auf: "55001",
      hinweis: "Ergibt die erste Prüfung keinen Ablehnungsgrund, informiert der NB den LFN und fragt den LFA an. Erst danach beantwortet er die Anmeldung.",
      optionen: [
        { id: "senden", text: "LFN informieren und LFA anfragen", codes: [""], nachrichten: ["55036", "55010"], setzt: { angefragt: true } },
        { id: "nein", text: "Anmeldung ablehnen", codes: ["A02", "A04", "A05", "A06", "A07"], nachrichten: ["55003"],
          bemerkung: { A05: "Der angegebene Bilanzkreis ist dem LFN nicht zugeordnet." },
          setzt: { angefragt: false, zugeordnet: false, abgelehnt: true, luecke: false } }] },
    { id: "anfrageAntwort", rolle: "LFA", wenn: "angefragt", titel: "Beendigung der Zuordnung bestätigen?", baeume: [{ ebd: "E_0624" }], auf: "55010",
      optionen: [
        { id: "ja", text: "Bestätigen", codes: ["A36", "A31", "A38"], nachrichten: ["55011"], setzt: { lfaSchweigt: false, lfaWiderspruch: false, lfaA30: false, luecke: false } },
        { id: "frueher", text: "Zu einem früheren Termin bestätigen", codes: ["A36"], nachrichten: ["55011"], termin: "Zuordnungsende",
          setzt: { lfaSchweigt: false, lfaWiderspruch: false, lfaA30: false, luecke: true } },
        { id: "nein", text: "Widersprechen", codes: ["A35"], nachrichten: ["55012"], setzt: { lfaSchweigt: false, lfaWiderspruch: true, lfaA30: false, luecke: false } },
        { id: "schon", text: "Ablehnen, Zuordnung ist schon beendet", codes: ["A30"], nachrichten: ["55012"], setzt: { lfaSchweigt: false, lfaWiderspruch: true, lfaA30: true, luecke: false } },
        { id: "keine", text: "Nicht antworten", nachrichten: [], setzt: { lfaSchweigt: true, luecke: false } }] },
    { id: "anmeldungAntwort", rolle: "NB", wenn: ["~ende", "~abgelehnt"], titel: "Anmeldung bestätigen?", auf: "55001",
      baeume: [{ ebd: "E_0622", wenn: "frei" }, { ebd: "E_0623" }],
      optionen: [
        { id: "ja", text: "Bestätigen", codes: ["A51"], nachrichten: ["55002"], setzt: { zugeordnet: true, abgelehnt: false } },
        { id: "nein", text: "Ablehnen", codes: ["A02", "A04", "A05", "A06", "A07", "A50", "A99"], nachrichten: ["55003"],
          bemerkung: { A05: "Der angegebene Bilanzkreis ist dem LFN nicht zugeordnet.", A99: "Bitte das Problem hier beschreiben." },
          setzt: { zugeordnet: false, abgelehnt: true, luecke: false } }] },
    { id: "beenden", rolle: "NB", wenn: ["angefragt", "zugeordnet"], titel: "Dem LFA das Ende der Zuordnung mitteilen",
      optionen: [{ id: "senden", text: "Beendigung senden", nachrichten: ["55037"] }] },
    { id: "aufheben", rolle: "NB", wenn: ["lfz", "zugeordnet"], titel: "Dem LFZ die Aufhebung seiner Zuordnung mitteilen",
      hinweis: "Die Anmeldung des LFN hat kein Zuordnungsende. Seine Zuordnung reicht deshalb über den Beginn des LFZ hinaus.",
      optionen: [{ id: "senden", text: "Aufhebung senden", nachrichten: ["55038"] }] },
    { id: "stammdaten", rolle: "NB", wenn: "zugeordnet", titel: "Dem LFN die Stammdaten schicken",
      hinweis: "Art und Anzahl ergeben sich aus den Objekten in der 55002: eine Marktlokation und eine Messlokation.",
      optionen: [{ id: "senden", text: "Stammdaten senden", nachrichten: ["55616", "55175", "55620"] }] },
    { id: "rueckmelden", rolle: "LFN", wenn: "zugeordnet", titel: "Auf die Stammdaten zurückmelden?", auf: "55616",
      hinweis: "Ohne Rückmeldung gelten die Daten nach zwei Werktagen als akzeptiert.",
      optionen: [
        { id: "ja", text: "Ohne Anmerkung übernommen", nachrichten: ["55622", "55180", "55626"], code: "A01", ebd: "E_0408",
          pruefung: [{ ebd: "E_0408", weg: "10n 30n", jeZeitraum: "10n 30j" }], setzt: { rueckmeldung: true, abweichung: false } },
        { id: "keine", text: "Keine Rückmeldung", nachrichten: [], setzt: { rueckmeldung: false, abweichung: false } },
        { id: "nein", text: "Andere Anschrift erwartet", nachrichten: ["55622", "55180", "55626"], code: "A01", codeJe: { "55622": "A02" }, ebd: "E_0408",
          eingabe: { feld: "hausnummerErwartet", text: "Erwartete Hausnummer", vorschlag: ["hausnummer", "a"], max: 35 },
          pruefung: [{ ebd: "E_0408", weg: "10j 30n", jeZeitraum: "10n 30j" }], setzt: { rueckmeldung: true, abweichung: true } }] },
    { id: "bearbeitungsstand", rolle: "NB", wenn: ["zugeordnet", "abweichung"], titel: "Stammdaten nach der Rückmeldung anpassen?", baeume: [{ ebd: "E_0626" }], auf: "55622",
      hinweis: "Der LFN erwartet eine andere Anschrift. Bis zu einer Änderung gelten die Daten der 55616.",
      optionen: [
        { id: "aendern", text: "Änderung ankündigen", codes: ["A01"], nachrichten: ["21047"], setzt: { korrektur: true } },
        { id: "bleiben", text: "Bei den Daten bleiben", codes: ["A02"], nachrichten: ["21047"], setzt: { korrektur: false } }] }
  ],

  // zeit: [Bezugstag, Werktage danach, Uhrzeit] — K = Tag der Kündigung, A = Tag der Anmeldung.
  //       Ohne Kündigung liegt K drei Werktage vor der Anmeldung.
  nachrichten: {
    "55016": { von: "LFN", an: "LFA", zeit: ["K", 0, "08:30"], felder: [
      ["LOC+Z16", "3225", "malo"], ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=E03"], ["STS+7", "9013", "=ZW4"]] },
    "55017": { von: "LFA", an: "LFN", zeit: ["K", 1, "10:00"], bezug: "55016", antwort: true, felder: [
      ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=E03"], ["STS+7", "9013", "=ZW4"], ["QTY+Z09", "6060", "verbrauch"]] },
    "55018": { von: "LFA", an: "LFN", zeit: ["K", 1, "10:00"], bezug: "55016", antwort: true, felder: [["STS+7", "9013", "=E03"]],
      felderBei: [
        { codes: ["A04", "A05"], felder: [["DTM+Z05", "2005", "=Z05"], ["DTM+Z05", "2380", "vertragsende"]] },
        { codes: ["A05", "A06"], felder: [["DTM+157", "2380", "naechsterTermin"], ["DTM+Z01", "2380", "kuendigungsfrist"]] },
        { codes: ["A08", "A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }] },
    "55004": { von: "LFA", an: "NB", zeit: ["K", 1, "10:30"], felder: [
      ["LOC+Z16", "3225", "malo"], ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=ZT5"], ["STS+7", "9013", "=ZW4"]] },
    "55005": { von: "NB", an: "LFA", zeit: ["K", 2, "05:30"], bezug: "55004", antwort: true, felder: [
      ["DTM+93", "2380", "beginn"], ["STS+7", "9013", "=ZT5"], ["STS+7", "9013", "=ZW4"]] },
    "55006": { von: "NB", an: "LFA", zeit: ["K", 2, "05:30"], bezug: "55004", antwort: true, felder: [["STS+7", "9013", "=ZT5"]],
      felderBei: [{ codes: ["A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }] },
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
    "55011": { von: "LFA", an: "NB", zeit: ["A", 1, "08:30"], bezug: "55010", antwort: true, felder: [
      ["DTM+93", "2380", "zuordnungsende"], ["STS+7", "9013", "=E03"]] },
    "55012": { von: "LFA", an: "NB", zeit: ["A", 1, "08:30"], bezug: "55010", antwort: true, felder: [["STS+7", "9013", "=E03"]] },
    "55003": { von: "NB", an: "LFN", zeit: ["A", 1, "10:30"], bezug: "55001", antwort: true, felder: [["STS+7", "9013", "=E03"], ["STS+7", "9013", "=ZW4"]],
      felderBei: [
        { codes: ["A06"], felder: [["DTM+Z07", "2380", "beginn"], ["DTM+Z08", "2380", "wiederMoeglich"]] },
        { codes: ["A05"], ab: "202610", felder: [["SEQ+Z79", "1050", "=1"], ["PIA+5", "7140", "=9991000002082"]] },
        { codes: ["A05"], vor: "202610", felder: [["FTX+ACB", "4440", "bemerkung"]] },
        { codes: ["A50"], felder: [["STS+Z35", "1131", "=E_0624"], ["STS+Z35", "9013", "code:anfrageAntwort"], ["NAD+VY", "3039", "LFA"]] },
        { codes: ["A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }] },
    "55002": { von: "NB", an: "LFN", zeit: ["A", 1, "10:30"], bezug: "55001", antwort: true, felder: [
      ["LOC+Z16", "3225", "malo"], ["LOC+Z17", "3225", "melo"], ["DTM+92", "2380", "beginn"], ["STS+7", "9013", "=E03"], ["STS+7", "9013", "=ZW7"],
      ["RFF+Z60", "1154", "=1"], ["RFF+Z19", "1154", "melo"], ["CAV+Z91", "1131", "MSB", "SEQ+Z98"], ["CAV+Z91", "7110", "=Z39", "SEQ+Z98"],
      ["CAV+Z91", "7110", "=Z19", "SEQ+Z98"], ["CAV+Z91", "1131", "MSB", "SEQ+ZF3"], ["CAV+Z91", "7110", "=Z39", "SEQ+ZF3"],
      ["CAV+Z91", "7110", "=Z19", "SEQ+ZF3"], ["CAV+ZF0", "1131", "MSB"]] },
    "55037": { von: "NB", an: "LFA", zeit: ["A", 1, "11:30"], felder: [
      ["LOC+Z16", "3225", "malo"], ["DTM+93", "2380", "zuordnungsende"], ["STS+7", "9013", "=ZC8"], ["STS+7", "9013", "=ZW4"]] },
    "55038": { von: "NB", an: "LFZ", zeit: ["A", 1, "11:31"], felder: [
      ["LOC+Z16", "3225", "malo"], ["DTM+92", "2380", "lfzBeginn"], ["STS+7", "9013", "=ZH0"], ["STS+7", "9013", "=ZW4"], ["NAD+VY", "3039", "LFN"]] },
    "55616": { von: "NB", an: "LFN", zeit: ["A", 1, "13:00"], zeitscheiben: true, felder: [
      ["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=ZX6"], ["STS+7", "9013", "=ZW4"], ["SEQ+Z01", "1050", "zeitraum"],
      ["CAV+Z91", "1131", "MSB"], ["CAV+Z91", "7110", "=Z39"], ["CAV+Z91", "7110", "=Z19"], ["CAV+E06", "7111", "=E06"], ["CAV+Z53", "7111", "=Z53"],
      ["NAD+DP", "3042", "strasse"], ["NAD+DP", "3164", "ort"], ["NAD+DP", "3251", "plz"], ["NAD+DP", "3207", "=DE"], ["RFF+Z46", "1154", "zeitraum", "NAD+DP"]],
      felderAb: { "202610": [["SEQ+ZH6", "1050", "zeitraum"], ["CAV+ZH8", "7111", "=ZH8"]] } },
    "55175": { von: "NB", an: "LFN", zeit: ["A", 1, "13:01"], zeitscheiben: true, felder: [
      ["LOC+Z16", "3225", "malo"], ["LOC+Z16", "3224", "zeitraum"], ["LOC+Z17", "3225", "melo"], ["LOC+Z17", "3224", "zeitraum"],
      ["STS+7", "9013", "=ZY2"], ["SEQ+Z78", "1050", "zeitraum"], ["RFF+Z31", "1153", "=Z31"], ["RFF+Z31", "1154", "=9992000000026"],
      ["SEQ+Z58", "1050", "zeitraum"], ["RFF+Z18", "1153", "=Z18"], ["RFF+Z18", "1154", "malo"], ["RFF+Z33", "1154", "=9992000001016"]],
      exemplare: [{ gruppe: "SEQ+Z58", saetze: [
        [["RFF+Z19", "1153", "=Z19"], ["RFF+Z19", "1154", "melo"], ["RFF+Z33", "1154", "=9992000001032"]]] }] },
    "55620": { von: "NB", an: "LFN", zeit: ["A", 1, "13:02"], zeitscheiben: true, felder: [
      ["LOC+Z17", "3225", "melo"], ["STS+7", "9013", "=ZX7"], ["SEQ+Z18", "1050", "zeitraum"], ["RFF+Z05", "1154", "=NEIN"],
      ["CAV+Z91", "1131", "MSB"], ["CAV+Z91", "7110", "=Z39"], ["CAV+Z91", "7110", "=Z19"], ["CAV+ZF0", "1131", "MSB"]] },
    "55622": { von: "LFN", an: "NB", zeit: ["A", 2, "09:00"], bezug: "55616", antwort: true, jeZeitraum: true, felder: [
      ["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=ZX6"], ["STS+7", "9013", "=ZW4"]],
      zeitscheiben: { codes: ["A02"], leer: "Z55", daten: "Z48" },
      felderBei: [{ codes: ["A02"], felder: [["NAD+Z59", "3035", "=Z59"], ["NAD+Z59", "3042", "erwarteteStrasse"], ["NAD+Z59", "3164", "ort"],
        ["NAD+Z59", "3251", "plz"], ["NAD+Z59", "3207", "=DE"], ["RFF+Z46", "1154", "zeitraum", "NAD+Z59"]] }] },
    "55180": { von: "LFN", an: "NB", zeit: ["A", 2, "09:01"], bezug: "55175", antwort: true, jeZeitraum: true, felder: [
      ["STS+7", "9013", "=ZY2"]] },
    "55626": { von: "LFN", an: "NB", zeit: ["A", 2, "09:02"], bezug: "55620", antwort: true, jeZeitraum: true, felder: [
      ["LOC+Z17", "3225", "melo"], ["STS+7", "9013", "=ZX7"]] },
    "21047": { format: "IFTSTA", von: "NB", an: "LFN", zeit: ["A", 4, "10:00"], bezug: "55622", bezugFeld: "RFF+ACW", felder: [],
      felderBei: [
        { codes: ["A01"], felder: [["STS+Z43", "4405", "=Z47"], ["STS+Z43", "9013", "=A01"], ["STS+Z43", "1131", "=E_0626"]] },
        { codes: ["A02"], felder: [["STS+Z43", "4405", "=Z48"], ["STS+Z43", "9013", "=A02"], ["STS+Z43", "1131", "=E_0626"]] }] }
  },

  // Klartext zu Codes, die in den Nachrichten nur als Nummer stehen
  namen: {
    "9991000002008": "Messtechnische Einordnung der Marktlokation", "9991000002115": "kME/mME",
    "9991000002024": "Netzentgelte Preissystem", "9991000002181": "Grundpreis-/Arbeitspreissystem", "9991000002082": "Bilanzkreis",
    "9992000000026": "Verbrauch mit einer Messlokation (Standard)", "9992000001016": "Marktlokation der Struktur", "9992000001032": "Messlokation der Struktur"
  }
};
// Alle Abläufe der Seite, in der Reihenfolge der Auswahl; weitere Dateien tragen sich hier ein
var ediAblaeufe = [ablaufLieferbeginn];
if (typeof module !== "undefined" && module.exports) module.exports = ablaufLieferbeginn;
