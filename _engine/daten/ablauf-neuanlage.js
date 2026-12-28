// ablauf-neuanlage.js - Ablauf „Neuanlage Strom, verbrauchende Marktlokation“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 2, Kap. 2.2 Neuanlage und
// Teil 1, Kap. 6 (Identifikation); UTILMD AHB Strom, Kap. 5.4.5 (Stammdaten nach der Zuordnung) wie beim Lieferbeginn.
// Der Teil „Beginn der Ersatz-/Grundversorgung“ (Kap. 2.3.2) steht in ablauf-versorgung.js.
//
// Der Fall: Der Lieferant (hier LF, Schlüssel LFN) meldet eine Marktlokation an, die gerade entsteht. Ihre ID kennt er noch nicht.
//   - Findet der NB sie nicht gleich, sucht er 60 Werktage lang täglich weiter (`wartet`, zweite Prüfung `pruefenTaeglich`).
//   - Der LF nennt den voraussichtlichen Beginn; zugeordnet wird er zum Tag der Inbetriebnahme, auch rückwirkend.
//   - Bleibt die Marktlokation ohne Lieferanten, ordnet der NB sie dem Ersatz-/Grundversorger (E/G) zu (`eg`).
var ablaufNeuanlage = (function (L, V) {
  "use strict";
  // Kopie aus dem Lieferbeginn mit ausgetauschten Texten: [[Muster, neuer Text], …]
  var kopie = function (x, paare) {
    return JSON.parse((paare || []).reduce(function (s, p) { return s.replace(p[0], p[1]); }, JSON.stringify(x)));
  };
  var LF = [[/LFN(?!")/g, "LF"], [/55002/g, "55602"]];
  var werktagAb = function (F, tag) { return F.istWerktag(tag) ? tag : F.werktag(tag, 1); };
  // Tag, an dem der NB die Anmeldung beantwortet: am Werktag danach, sonst sobald die Marktlokation da ist, spätestens nach 60 Werktagen
  function antworttag(l, F, wartet) {
    var gleich = F.werktag(l.anmeldung, 1), letzter = F.werktag(l.anmeldung, 60);
    if (wartet === undefined) wartet = !l.mitAnlage || l.angelegt > gleich;
    return !wartet ? gleich : l.mitAnlage && l.angelegt <= letzter ? werktagAb(F, l.angelegt) : letzter;
  }

  // ---- Zeitleiste ----
  var NICHT = [["!anmeldung", "Kein Lieferant meldet an."], "Der LF ist nicht zugeordnet."], RUECK = { text: "unverzüglich, der Beginn liegt nicht in der Zukunft" };
  var ref = function (nr, titel, pids, weiteres) {
    return Object.assign({ teil: "N", nr: nr, titel: titel, von: "NB", an: "LFN", ref: true, pids: pids, wenn: "zugeordnet", ohne: NICHT }, weiteres);
  };
  var UNVERZUEGLICH = "unverzüglich nach der Zuordnung";
  // Rückmeldung und Bearbeitungsstand zu den Stammdaten, beim Lieferbeginn Nr. 9
  var ZUSATZ = L.aktionen.filter(function (a) { return a.teil === "B" && a.nr === "9" && a.zusatz; }).map(function (a) {
    return Object.assign(kopie(a, LF), { teil: "N", nr: "6", ohne: NICHT.slice(0, 1).concat(kopie([].concat(a.ohne), LF)) }); });
  var aktionen = [
    { teil: "N", nr: "1", titel: "Anmeldung einer Zuordnung des LF", von: "LFN", an: "NB", pids: ["55600"], wenn: "anmeldung", ohne: "Kein Lieferant meldet an.",
      frist: { art: "ÜT", vor: "beginn", tagVorLetztemWerktag: true }, hinweis: "Maßgebend ist der voraussichtliche Beginn, den der LF nennt." },
    { teil: "N", nr: "2", titel: "Zuordnung des LF", von: "NB", an: "LFN", pids: ["55602"], wenn: "zugeordnet", ohne: [["!anmeldung", "Kein Lieferant meldet an."], "Der NB hat die Anmeldung abgelehnt."],
      frist: { art: "ÜZ", nach: "55600", wt: 61, um: "00:00" }, hinweis: "Unverzüglich. Die Frist lässt dem NB 60 Werktage, die Marktlokation zu finden." },
    { teil: "N", nr: "3", titel: "Ablehnung der Anmeldung", von: "NB", an: "LFN", pids: ["55604"], wenn: "abgelehnt", ohne: [["!anmeldung", "Kein Lieferant meldet an."], "Der NB hat den LF zugeordnet."],
      frist: { art: "ÜZ", nach: "55600", wt: 61, um: "00:00" }, hinweis: "Wegen Nichtidentifikation erst nach 60 Werktagen." },
    ref("4", "ref Abrechnungsdaten Netznutzungsabrechnung", ["55218"], { fristText: UNVERZUEGLICH }),
    ref("5", "ref Abrechnungsdaten Bilanzkreisabrechnung", ["55126"], { fristText: UNVERZUEGLICH, hinweis: "Bestätigt dem LF den Bilanzkreis aus der Anmeldung. Bei Bedarf auch an den ÜNB." }),
    ref("6", "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", ["55616", "55175", "55620"], { fristText: UNVERZUEGLICH, hinweis: "Dieselben Nachrichten wie beim Lieferbeginn. Art und Anzahl ergeben sich aus den Objekten in der 55602." }),
    ZUSATZ[0], ZUSATZ[1],
    ref("7", "ref Übermittlung der Berechnungsformel", ["25001"], { frist: { art: "ÜZ", vor: "inbetriebnahme", wt: 1, um: "17:00", fruehestensWt: 13 }, fristRueck: RUECK, hinweis: "Keine Antwort des LF vorgesehen." }),
    ref("8", "ref Einrichtung der Konfigurationen aufgrund einer Zuordnung eines LF", ["17134", "17135"], { an: undefined, anText: "MSB",
      frist: { art: "ÜZ", vor: "inbetriebnahme", wt: 1, um: "17:00", fruehestensWt: 13 }, fristRueck: RUECK, hinweis: "Danach schickt der MSB dem LF seine Stammdaten (55650, 55653)." }),
    { teil: "N", nr: "9", titel: "ref Herstellung einer 100-%-LF-Zuordnung", von: "NB", ref: true, pids: [], wenn: "nie", ohne: "Gilt nur für erzeugende Marktlokationen." },
    { teil: "N", nr: "10", titel: "ref Stammdatenänderung vom LF (verantwortlich) ausgehend", von: "LFN", an: "NB", anText: "NB und MSB", ref: true, pids: ["55109", "55110"], wenn: "zugeordnet", ohne: NICHT,
      frist: { art: "ÜZ", vor: "inbetriebnahme", fruehestensWt: 1, fruehestensUm: "19:00" }, fristRueck: { text: "unverzüglich" }, hinweis: "55109 an den NB, 55110 an den MSB." }
  ].concat(V.aktionen([["zugeordnet", "Der LF ist zugeordnet."], ["!anlage", "Die Marktlokation ist beim NB nicht angelegt."], "Die Ablehnung lässt keine Marktlokation ohne Lieferanten zurück."]));

  // ---- Aufgaben ----
  var ABGELEHNT = { zugeordnet: false, abgelehnt: true, abweichung: false };
  // Die Vorlauffrist (A01) prüft der NB nur beim ersten Mal, nach 60 Werktagen (A07) endet nur der tägliche Prüflauf
  function antworten(erste) {
    var grund = [erste ? "A01" : "A07", "A06", "A08", "A99"];
    var setzt = function (x) { return Object.assign({}, erste ? { wartet: false } : {}, x); };
    return [
      { id: "ja", text: "Bestätigen", codes: ["A09"], nachrichten: ["55602"], setzt: setzt({ zugeordnet: true, abgelehnt: false, egBedarf: false }) },
      { id: "nein", text: "Ablehnen", codes: grund, nachrichten: ["55604"],
        bemerkung: { A06: "Das gewünschte Netzentgelt-Preissystem ist an dieser Marktlokation nicht möglich.", A99: "Bitte das Problem hier beschreiben." },
        setzt: setzt(Object.assign({ egBedarf: true }, ABGELEHNT)) },
      { id: "neinOhne", text: "Ablehnen, Marktlokation ist hier nicht zuzuordnen", codes: ["A02", "A03", "A04", "A05"], nachrichten: ["55604"], setzt: setzt(Object.assign({ egBedarf: false }, ABGELEHNT)) }];
  }
  var wie = function (id) { return kopie(L.aufgaben.find(function (a) { return a.id === id; }), LF); };
  var aufgaben = [
    { id: "anmelden", rolle: "LFN", wenn: "anmeldung", titel: "Neue Marktlokation beim NB anmelden",
      hinweis: "Die ID der Marktlokation kennt der LF noch nicht. Der NB sucht sie mit der Zählernummer, dem Namen des Kunden und der Anschrift.",
      optionen: [{ id: "senden", text: "Anmeldung senden", nachrichten: ["55600"] }] },
    { id: "pruefen", rolle: "NB", wenn: "anmeldung", titel: "Anmeldung prüfen", baeume: [{ ebd: "E_0608" }], auf: "55600",
      hinweis: "Findet der NB die Marktlokation nicht, darf er deshalb noch nicht ablehnen.",
      optionen: antworten(true).concat([{ id: "weiter", text: "Täglich weiter suchen", codes: [""], nachrichten: [], setzt: { wartet: true } }]) },
    { id: "pruefenTaeglich", rolle: "NB", wenn: "wartet", titel: "Ergebnis des täglichen Prüflaufs", baeume: [{ ebd: "E_0608" }], auf: "55600",
      hinweis: "Der NB prüft jeden Tag, ob er die Marktlokation gefunden hat. Nach 60 Werktagen lehnt er ab.", optionen: antworten(false) },
    wie("stammdaten"), wie("rueckmelden"), wie("bearbeitungsstand")
  ].concat(V.aufgaben({ zusatz: "", wenn: "eg", hinweis: "Die neue Marktlokation hat keinen Lieferanten. Der NB ordnet sie ab der Inbetriebnahme dem E/G zu." }));

  // ---- Nachrichten ----
  // Der LF nennt die ID nicht, sondern Zählernummer, Kunde und Anschrift (GPKE Teil 1, Kap. 6 b)
  var nachrichten = {
    "55600": { von: "LFN", an: "NB", zeit: ["A", 0, "14:00"], felder: [
      ["LOC+Z16", "3225", "-"], ["DTM+92", "2380", "beginn"], ["STS+7", "9013", "=E02"], ["STS+7", "9013", "=ZW4"],
      ["SEQ+Z79", "1050", "=1"], ["PIA+5", "7140", "=9991000002008"], ["CAV+ZH9", "7110", "=9991000002115"], ["CAV+ZV4", "7110", "-"],
      ["SEQ+ZH0", "1050", "=1"], ["CCI+Z65", "4051", "=Z01"], ["CCI+Z15", "7037", "=Z15"], ["CCI+E13", "7037", "=E13"], ["CAV+Z30", "7110", "zaehler"],
      ["NAD+Z09", "3036", "kunde"], ["NAD+Z09", "3045", "=Z01"], ["NAD+Z04", "3036", "kunde"], ["NAD+Z04", "3045", "=Z01"],
      ["NAD+Z04", "3042", "strasse"], ["NAD+Z04", "3164", "ort"], ["NAD+Z04", "3251", "plz"], ["NAD+Z04", "3207", "=DE"],
      ["NAD+Z60", "3042", "strasse"], ["NAD+Z60", "3164", "ort"], ["NAD+Z60", "3251", "plz"], ["NAD+Z60", "3207", "=DE"]],
      exemplare: kopie(L.nachrichten["55001"].exemplare) },
    "55602": Object.assign(kopie(L.nachrichten["55002"], [[/\["DTM\+92","2380","beginn"\]/, '["DTM+92","2380","zuordnungsbeginn"]'], [/=E03/, "=E02"]]),
      { zeit: ["P", 0, "10:30"], bezug: "55600" }),
    "55604": { von: "NB", an: "LFN", zeit: ["P", 0, "10:30"], bezug: "55600", antwort: true, felder: [["STS+7", "9013", "=E02"], ["STS+7", "9013", "=ZW4"]],
      felderBei: [{ codes: ["A05"], felder: [["NAD+VY", "3039", "NBN"]] }, { codes: ["A06", "A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }] }
  };
  // Stammdaten und Rückmeldungen wie beim Lieferbeginn, gerechnet ab dem Tag der Antwort (dort der erste Werktag nach der Anmeldung)
  ["55616", "55175", "55620", "55622", "55180", "55626", "21047"].forEach(function (p) {
    nachrichten[p] = kopie(L.nachrichten[p]);
    nachrichten[p].zeit = ["P", nachrichten[p].zeit[1] - 1, nachrichten[p].zeit[2]];
  });
  Object.assign(nachrichten, V.nachrichten("Z37"));

  return {
    id: "neuanlage",
    titel: "Neuanlage Strom",
    umfang: "neue verbrauchende Marktlokation, mit Ersatz-/Grundversorgung ohne Lieferanten",
    seite: L.seite,
    hauptteil: "N",
    kurz: { LFN: "LF", EG: "E/G" },
    rollen: { LFN: "Lieferant des Kunden", NB: "Netzbetreiber", EG: "Ersatz-/Grundversorger" },
    ohneRolle: {
      LFN: { wenn: "!anmeldung", text: "In dieser Ausgangslage meldet kein Lieferant an. Unter „Ausgangslage“ lässt sich einer hinzufügen." },
      EG: { wenn: "zugeordnet", text: "Der LF ist zugeordnet, der E/G wird nicht gebraucht." } },
    faelle: [
      { id: "sofort", text: "Marktlokation wird sofort gefunden" }, { id: "spaeter", text: "Marktlokation wird erst später angelegt" },
      { id: "nichtGefunden", text: "Marktlokation wird nicht gefunden" }, { id: "ohneLieferant", text: "Kein Lieferant meldet an" }],
    lage: {
      termine: function (beginn, F, fall) {
        var anmeldung = F.werktag(beginn, -10), spaeter = fall === "spaeter";
        return { anmeldung: anmeldung, angelegt: spaeter ? F.werktag(beginn, 4) : F.werktag(anmeldung, -2), inbetriebnahme: spaeter ? F.werktag(beginn, 2) : beginn,
          mitAnmeldung: fall !== "ohneLieferant", mitAnlage: fall !== "nichtGefunden", zaehler: "1MUS0012345678",
          EG: "9900000000606", NBN: "9900000000707", bilanzkreisEG: "11XMUSTER-EG---U" };
      },
      merkmale: function (l, F) {
        var an = !!l.mitAnmeldung, da = !!l.mitAnlage;
        return Object.assign({ anmeldung: an, anlage: da, sofort: da && l.angelegt <= F.werktag(l.anmeldung, 1), auffindbar: da && l.angelegt <= F.werktag(l.anmeldung, 60) },
          an ? {} : { wartet: false, zugeordnet: false, abgelehnt: false, egBedarf: true, abweichung: false });
      },
      laufend: function (l, merkmale, angaben, F) { return { antwort: l.mitAnmeldung ? antworttag(l, F, merkmale.wartet) : "", egBeginn: l.inbetriebnahme }; },
      // A = Anmeldung, P = Antwort des NB, G = Ankündigung beim E/G: am letzten Werktag vor dem Beginn oder, wenn der Grund erst später vorliegt, sofort
      anker: function (l, F) {
        var P = l.mitAnmeldung ? l.antwort || antworttag(l, F) : "";
        return { A: l.anmeldung, P: P, G: l.mitAnlage ? [F.werktag(l.inbetriebnahme, -1), werktagAb(F, l.angelegt), P].sort().pop() : "" };
      },
      rueckwirkend: function (l, F, aktion) { return l.inbetriebnahme <= this.anker(l, F)[aktion.teil === "G" ? "G" : "P"]; },
      zuordnungsbeginn: function (l) { return l.inbetriebnahme; },
      werte: function (l, alle, F) { return Object.assign({ zuordnungsbeginn: F.datum(l.inbetriebnahme), zaehler: l.zaehler, NBN: l.NBN }, V.werte(l, alle, F)); },
      angaben: function (l) {
        var an = l.mitAnmeldung, da = l.mitAnlage;
        return { rollen: ["NB", "EG", "MSB"].concat(an ? ["LFN", "NBN"] : []), bilanzkreise: ["bilanzkreisEG"].concat(an ? ["bilanzkreis"] : []),
          verschieden: [["NB", "EG"]].concat(an ? [["LFN", "NB"], ["LFN", "EG"], ["NBN", "NB"]] : []),
          anker: (an ? ["A", "P"] : []).concat(da ? ["G"] : []),
          termine: (an ? [["anmeldung", "Anmeldung"], ["beginn", "Voraussichtlicher Beginn"]] : []).concat(da || !an ? [["angelegt", "Anlage beim NB"], ["inbetriebnahme", "Inbetriebnahme"]] : []) };
      },
      einwaende: function (l, feld, F) {
        feld("mitAnlage", l.mitAnmeldung || l.mitAnlage, "Ohne Anmeldung und ohne angelegte Marktlokation gibt es nichts zu tun.");
        if (!l.mitAnmeldung) return;
        // Eine zu späte Anmeldung ist erlaubt: Der NB lehnt sie dann ab (E_0608, A01)
        feld("anmeldung", l.anmeldung < l.beginn, "Die Anmeldung muss vor dem voraussichtlichen Beginn liegen.");
        feld("zaehler", /^[^|]{1,35}$/.test(l.zaehler), "Zählernummer: 1 bis 35 Zeichen, ohne „|“.");
      },
      kurz: function (l, F) {
        return (l.mitAnmeldung ? "Voraussichtlicher Beginn " + F.datumMitTag(l.beginn) : "Keine Anmeldung") + (l.mitAnlage ? ", Inbetriebnahme " + F.datumMitTag(l.inbetriebnahme) : ", beim NB nicht angelegt"); },
      felder: [
        ["Anmeldung"], ["stand", "Formatstand"], ["mitAnmeldung", "Ein Lieferant meldet die neue Marktlokation an"], ["anmeldung", "Anmeldung durch den LF am"], ["beginn", "Voraussichtlicher Beginn"],
        ["Neue Marktlokation beim NB"], ["mitAnlage", "Der NB legt die Marktlokation an"], ["angelegt", "Angelegt und auffindbar ab"], ["inbetriebnahme", "Inbetriebnahme (Beginn ab 0 Uhr)"],
        ["Marktpartner (MP-ID)"], ["LFN", "LF"], ["EG", "E/G"], ["NB", "NB"], ["MSB", "MSB (grundzuständig)"], ["NBN", "Anderer NB (für Ablehnung A05)"],
        ["Lieferstelle"], ["malo", "Marktlokation (vergibt der NB)"], ["melo", "Messlokation", "breit"], ["zaehler", "Zählernummer"], ["bilanzkreis", "Bilanzkreis des LF (EIC)"], ["bilanzkreisEG", "Bilanzkreis des E/G (EIC)"], ["verbrauch", "Erwarteter Jahresverbrauch in kWh"],
        ["Kunde und Lieferanschrift"], ["nachname", "Nachname"], ["vorname", "Vorname"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: { mitAnmeldung: ["anmeldung", "beginn", "LFN", "NBN", "zaehler", "bilanzkreis"], mitAnlage: ["angelegt", "inbetriebnahme"] }
    },
    start: {},
    tatsachen: { anmeldungRechtzeitig: "55600" },
    abgeleitet: {
      gefunden: ["sofort", ["wartet", "auffindbar"]],
      abgelaufen: [["wartet", "!auffindbar"]],
      eg: [["egBedarf", "anlage"]]
    },
    reihenfolge: [["!anmeldung", ["G"]]],
    weichen: {},
    schluss: [
      { wenn: ["!anmeldung", "egZugeordnet"], gut: true, titel: "Die neue Marktlokation ist dem E/G zugeordnet", text: "Ab der Inbetriebnahme versorgt sie der E/G, bis ein Lieferant sie anmeldet oder der E/G sie abmeldet." },
      { wenn: ["!anmeldung", "egAbgelehnt"], titel: "Der E/G hat abgelehnt", text: "Die neue Marktlokation hat keinen Lieferanten. Der NB muss die Entnahme einem Bilanzkreis zuordnen oder die Anschlussnutzung unterbrechen (GPKE Teil 2, Kap. 2.3.2.1)." },
      { wenn: ["abgelehnt", "egAbgelehnt"], titel: "Die Anmeldung ist abgelehnt, auch der E/G hat abgelehnt", text: "Ab der Inbetriebnahme ist kein Lieferant zugeordnet. Der NB muss die Entnahme einem Bilanzkreis zuordnen oder die Anschlussnutzung unterbrechen. Der LF meldet bei Bedarf neu an." },
      { wenn: ["abgelehnt", "egZugeordnet"], titel: "Die Anmeldung ist abgelehnt, der E/G versorgt", text: "Ab der Inbetriebnahme ist die Marktlokation dem E/G zugeordnet. Der LF klärt den Grund und meldet sie bei Bedarf neu an, dann als Lieferbeginn." },
      { wenn: ["abgelehnt", "abgelaufen"], titel: "Die Marktlokation wurde nicht gefunden", text: "Der NB hat 60 Werktage lang gesucht und dann abgelehnt. Der LF prüft Zählernummer, Kunde und Anschrift und meldet neu an." },
      { wenn: "abgelehnt", titel: "Die Anmeldung ist abgelehnt", text: "Die Marktlokation wird dem LF nicht zugeordnet. Er klärt den Grund und meldet sie bei Bedarf im passenden Prozess neu an." },
      { wenn: "korrektur", gut: true, titel: "Die Neuanlage ist abgeschlossen", text: "Die Marktlokation ist ab der Inbetriebnahme dem LF zugeordnet. Der NB berichtigt die Anschrift und startet die Stammdatenänderung mit einer neuen 55616 noch einmal; bis dahin gelten die bisherigen Daten." },
      { gut: true, titel: "Die Neuanlage ist abgeschlossen", text: "Die Marktlokation ist ab der Inbetriebnahme dem LF zugeordnet." }],
    teile: [
      { id: "N", titel: "Neuanlage", quelle: "GPKE Teil 2, Kap. 2.2",
        diagramm: { rollen: ["LFN", "NB"], start: ["1"], antwort: ["2", "3"], inhalt: ["1",
          { art: "alt", zweige: [{ wenn: "wenn Voraussetzungen erfüllt sind", inhalt: ["2"] }, { wenn: "else", inhalt: ["3"] }] },
          { art: "opt", zweige: [{ wenn: "bei Zuordnung des LF (Durchführung unverzüglich)", inhalt: [
            { art: "opt", zweige: [{ wenn: "bei einer verbrauchenden Marktlokation", inhalt: ["4"] }] }, "5", "6"] }] },
          { art: "opt", zweige: [{ wenn: "bei Zuordnung des LF (Durchführung abhängig vom Zuordnungsbeginn)", inhalt: ["7", "8",
            { art: "opt", zweige: [{ wenn: "bei einer Tranche und wenn eine 100-%-LF-Zuordnung hergestellt werden muss", inhalt: ["9"] }] }, "10"] }] }] } },
      V.teil],
    aktionen: aktionen,
    ebd: {
      E_0608: { fest: { "10": [true], "20": ["anmeldungRechtzeitig", "Ergibt sich aus dem Eingang der Anmeldung."], "30": ["gefunden", "Ergibt sich daraus, ab wann die Marktlokation beim NB angelegt ist."],
          "55": [false, "Die gesuchte Marktlokation ist noch nicht dabei."], "110": ["abgelaufen", "Ergibt sich aus dem Eingang der Anmeldung."] },
        normal: { "40": true, "50": false, "60": true, "70": false, "80": true, "90": true, "130": false } },
      E_0615: V.ebd, E_0626: kopie(L.ebd.E_0626, LF)
    },
    wege: [
      { id: "zugeordnet", text: "LF wird zugeordnet", wenn: ["anmeldung", "anmeldungRechtzeitig", "auffindbar"], wahl: {} },
      { id: "nichtGefunden", text: "NB sucht 60 Werktage vergeblich", wenn: ["anmeldung", "anmeldungRechtzeitig", "!auffindbar"], wahl: {} },
      { id: "verspaetet", text: "NB lehnt die verspätete Anmeldung ab", wenn: ["anmeldung", "!anmeldungRechtzeitig"], wahl: {} },
      { id: "abweichung", text: "LF erwartet andere Stammdaten", wenn: ["anmeldung", "anmeldungRechtzeitig", "auffindbar"], wahl: { rueckmelden: { option: "nein" } } },
      { id: "abgelehnt", text: "NB kann eine Anforderung nicht erfüllen", wenn: ["anmeldung", "anmeldungRechtzeitig", "auffindbar"],
        wahl: { pruefen: { option: "nein", antworten: { E_0608: { "90": false } } }, pruefenTaeglich: { option: "nein", antworten: { E_0608: { "90": false } } } } },
      { id: "versorgt", text: "E/G nimmt an", wenn: "!anmeldung", wahl: {} },
      { id: "egSchweigt", text: "E/G antwortet nicht", wenn: "!anmeldung", wahl: { egAntwort: { option: "keine" } } },
      { id: "egLehntAb", text: "E/G lehnt ab", wenn: "!anmeldung", wahl: { egAntwort: { option: "nein", antworten: { E_0615: { "50": false } } } } }
    ],
    aufgaben: aufgaben,
    nachrichten: nachrichten,
    namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufVersorgung === "undefined" ? require("./ablauf-versorgung.js") : ablaufVersorgung);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufNeuanlage);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufNeuanlage;
