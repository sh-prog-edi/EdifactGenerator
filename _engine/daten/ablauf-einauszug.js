// ablauf-einauszug.js - Ablauf „Ein- und Auszug Strom, verbrauchende Marktlokation“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Lieferende (GPKE Teil 2, Kap. 2.5.1) und
// Lieferbeginn (Kap. 2.1) stammen von dort und werden hier auf den Transaktionsgrund E01 „Ein-/Auszug (Umzug)“ gestellt.
// Eigen ist der Teil „Beginn der Ersatz-/Grundversorgung“ (Kap. 2.3.2).
//
// Der Fall: Der bisherige Kunde zieht aus, sein Lieferant (LFA) meldet die Marktlokation ab. Steht sie danach leer, ordnet
// der NB sie dem Ersatz-/Grundversorger (E/G) zu. Zieht jemand ein, meldet dessen Lieferant (LFN) sie an.
//   - Kennt der NB den Einzug schon, bevor er den E/G ankündigen muss, ist dessen Zuordnung befristet (`eg` nach dem Lieferbeginn).
//   - Sonst ist der E/G beim Einzug zugeordnet und tritt an die Stelle des LFA (`egVorher`, `egAlsLfa`).
//   - Ohne Einzug bleibt es beim E/G.
var ablaufEinAuszug = (function (L) {
  "use strict";
  var kopie = function (x) { return JSON.parse(JSON.stringify(x)); };
  // Kopie mit ausgetauschten Feldern: [[alter Eintrag, neuer Eintrag], …] als JSON-Text
  var tausche = function (x, paare) {
    return JSON.parse(paare.reduce(function (s, p) {
      if (s.indexOf(p[0]) < 0) throw new Error("Ablaufdaten: " + p[0] + " fehlt.");
      return s.split(p[0]).join(p[1]);
    }, JSON.stringify(x)));
  };
  var UMZUG = ['["STS+7","9013","=E03"]', '["STS+7","9013","=E01"]'], AUSZUG = ['["STS+7","9013","=ZT5"]', '["STS+7","9013","=E01"]'];
  var EG = { wenn: "egAlsLfa", LFA: "EG" };
  var LUECKE = ["egSpaeter", "Lücke bis zum Einzug", "keine Lücke offen"], EG_NEIN = ["egAbgelehnt", "E/G hat abgelehnt", "E/G hat nicht abgelehnt"];
  var ZUGEORDNET = ["zugeordnet", "LFN ist zugeordnet", "Anmeldung ist abgelehnt"];
  var KEIN_EINZUG = ["!einzug", "Es zieht noch niemand ein."];

  // ---- Zeitleiste ----
  var aktionen = kopie(L.aktionen).filter(function (a) { return a.teil !== "K"; });
  var aktion = function (teil, nr, aend) { Object.assign(aktionen.find(function (a) { return a.teil === teil && a.nr === nr && !a.zusatz; }), aend); };
  aktion("E", "1", { frist: { art: "ÜT", vor: "auszug", tagVorLetztemWerktag: true }, ohne: "Der LFA hat den Auszug nicht gemeldet." });
  aktion("E", "7", { wenn: ["auszugOk", "eg"], verweis: "G1", hinweis: "Steht im Abschnitt „Beginn der Ersatz-/Grundversorgung“.",
    ohne: [["!auszugOk", "Die Zuordnung des LFA ist nicht durch eine Abmeldung beendet."], "Der LFN schließt nahtlos an."] });
  aktionen.filter(function (a) { return a.teil === "B"; }).forEach(function (a) {
    if (a.nr === "1") a.wenn = "einzug";
    a.ohne = a.nr === "1" ? KEIN_EINZUG[1] : [KEIN_EINZUG].concat([].concat(a.ohne).filter(function (o) { return o[0] !== "ende"; }));
    if (["2", "3", "4", "10", "11", "12"].indexOf(a.nr) >= 0) a.statt = EG;
  });
  aktion("B", "18", { wenn: ["zugeordnet", "luecke"], verweis: "G1",
    ohne: [KEIN_EINZUG, ["!zugeordnet", "Der LFN ist nicht zugeordnet."], "Zwischen dem bestätigten Ende beim LFA und dem Einzug entsteht keine neue Lücke."] });
  var OHNE_EG = [["egAlsLfa", "Der E/G ist zugeordnet."], ["!auszugOk", "Die Zuordnung des LFA endet nicht vor dem Einzug."], "Der LFN schließt nahtlos an den Auszug an."];
  var ref = function (nr, titel, pids, hinweis, von) {
    return { teil: "G", nr: nr, titel: titel, von: von || "NB", an: von ? "NB" : "EG", ref: true, pids: pids, wenn: ["eg", "egZugeordnet"],
      ohne: [["!eg", "Der E/G wird nicht gebraucht."], "Der E/G hat die Zuordnung abgelehnt."], hinweis: hinweis };
  };
  aktionen = aktionen.concat([
    { teil: "G", nr: "1", titel: "Ankündigung der Zuordnung des E/G", von: "NB", an: "EG", pids: ["55013"], wenn: "eg", ohne: OHNE_EG,
      frist: { art: "ÜZ", vor: "egBeginn", wt: 1, um: "13:00", fruehestensWt: 1, fruehestensUm: "00:00" } },
    { teil: "G", nr: "2", titel: "Antwort auf Ankündigung der Zuordnung des E/G", von: "EG", an: "NB", pids: ["55014", "55015"], wenn: ["eg", "~egSchweigt"],
      ohne: [["egSchweigt", "Der E/G hat bis 15:00 Uhr nicht geantwortet."]].concat(OHNE_EG), frist: { art: "ÜZ", nach: "55013", tage: 0, um: "15:00" } },
    { teil: "G", nr: "3", titel: "Zuordnung des E/G aufgrund fehlender Antwort", von: "NB", an: "EG", pids: ["55013_3"], wenn: ["eg", "egSchweigt"],
      ohne: [["!egSchweigt", "Der E/G hat geantwortet."]].concat(OHNE_EG), frist: { art: "ÜZ", nach: "55013", tage: 0, um: "16:00", fruehestensUm: "15:00" },
      hinweis: "Dieselbe Prüf-ID wie Nr. 1, mit der Kategorie Z89 „Zuordnung zur Lokation“ und Bezug auf Nr. 1." },
    ref("4", "ref Übermittlung der Berechnungsformel", ["25001"]),
    ref("5", "ref Abrechnungsdaten Netznutzungsabrechnung", ["55218"]),
    ref("6", "ref Abrechnungsdaten Bilanzkreisabrechnung", ["55126"], "Mit dem Bilanzkreis aus der Antwort des E/G. Ohne Antwort gilt der, den er dem NB vorab genannt hat."),
    ref("7", "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", ["55616", "55175", "55620"], "Wie beim LFN, siehe Lieferbeginn Nr. 9."),
    Object.assign(ref("8", "ref Einrichtung der Konfigurationen aufgrund einer Zuordnung eines LF", ["17134", "17135"]), { an: undefined, anText: "MSB" }),
    Object.assign(ref("9", "ref Stammdatenänderung vom LF (verantwortlich) ausgehend", ["55109", "55110"], "55109 an den NB, 55110 an den MSB.", "EG"),
      { anText: "NB und MSB", frist: { art: "ÜZ", vor: "egBeginn", fruehestensWt: 1, fruehestensUm: "19:00" } })
  ]);

  // ---- Aufgaben ----
  // Der E/G kommt vor oder nach dem Einzug an die Reihe. Vorher tritt er danach an die Stelle des LFA.
  function versorgung(zusatz, wenn, setzt) {
    var da = Object.assign({ egZugeordnet: true, egAbgelehnt: false }, setzt), wo = function (id) { return id + zusatz; };
    return [
      { id: wo("ankuendigen"), rolle: "NB", wenn: wenn, titel: "Dem E/G die Zuordnung ankündigen",
        hinweis: zusatz ? "Dem NB liegt nur der Auszug vor. Ohne Lieferanten fällt die Marktlokation dem E/G zu, die Zuordnung hat kein Ende."
          : "Zwischen den Lieferanten bleibt eine Lücke, oder der LFN ist nicht zugeordnet. Schließt der LFN an, endet die Zuordnung des E/G mit dem Einzug.",
        optionen: [{ id: "senden", text: "Ankündigung senden", nachrichten: ["55013"], setzt: { egAngekuendigt: true } }] },
      { id: wo("egAntwort"), rolle: "EG", wenn: ["egAngekuendigt"].concat(wenn), titel: "Zuordnung annehmen?", baeume: [{ ebd: "E_0615" }], auf: "55013",
        hinweis: "Nach drei Monaten wird aus der Ersatzversorgung ohne weitere Nachricht die Grundversorgung.",
        optionen: [
          { id: "ersatz", text: "Annehmen als Ersatzversorgung", codes: ["A09"], nachrichten: ["55014"], angaben: { versorgungsart: "ZC9" }, setzt: Object.assign({ egSchweigt: false }, da) },
          { id: "grund", text: "Annehmen als Grundversorgung", codes: ["A09"], nachrichten: ["55014"], angaben: { versorgungsart: "ZD0" }, setzt: Object.assign({ egSchweigt: false }, da) },
          { id: "nein", text: "Ablehnen", codes: ["A02", "A04", "A05", "A99"], nachrichten: ["55015"], bemerkung: { A99: "Bitte das Problem hier beschreiben." },
            setzt: { egSchweigt: false, egZugeordnet: false, egAbgelehnt: true, egAlsLfa: false } },
          { id: "keine", text: "Nicht antworten", nachrichten: [], setzt: { egSchweigt: true } }] },
      { id: wo("egZuordnen"), rolle: "NB", wenn: ["egSchweigt"].concat(wenn), titel: "Den E/G ohne Antwort zuordnen",
        hinweis: "Der E/G hat bis 15:00 Uhr nicht geantwortet. Der NB ordnet ihn trotzdem zu.",
        optionen: [{ id: "senden", text: "Zuordnung senden", nachrichten: ["55013_3"], setzt: da }] }];
  }
  var aus = {};
  L.aufgaben.forEach(function (a) { aus[a.id] = kopie(a); });
  Object.assign(aus.abmelden, { titel: "Marktlokation wegen Auszugs abmelden?", wenn: undefined,
    hinweis: "Endet der Vertrag, weil der Kunde auszieht, meldet der LFA die Marktlokation unverzüglich ab. Weiß er nichts vom Auszug, fragt ihn der NB beim Einzug des nächsten Kunden an.",
    optionen: [
      { id: "ja", text: "Abmeldung senden", nachrichten: ["55004"], setzt: { abmeldung: true } },
      { id: "nein", text: "Nicht abmelden (Auszug nicht bekannt)", nachrichten: [], setzt: { abmeldung: false, abmeldungBestaetigt: false, abmeldungAbgelehnt: false, auszugOk: false, frei: false } }] });
  aus.abmeldungAntwort.optionen = [
    { id: "ja", text: "Bestätigen", codes: ["A11"], nachrichten: ["55005"], setzt: { abmeldungBestaetigt: true, abmeldungAbgelehnt: false, auszugOk: true, frei: true, angefragt: false, luecke: false } },
    { id: "schon", text: "Ablehnen, Ende ist schon bestätigt", codes: ["A10"], nachrichten: ["55006"], setzt: { abmeldungBestaetigt: false, abmeldungAbgelehnt: true, auszugOk: true, frei: true, angefragt: false, luecke: false } },
    { id: "nein", text: "Ablehnen", codes: ["A02", "A99"], nachrichten: ["55006"], bemerkung: { A99: "Bitte das Problem hier beschreiben." },
      setzt: { abmeldungBestaetigt: false, abmeldungAbgelehnt: true, auszugOk: false, frei: false } }];
  Object.assign(aus.anmelden, { wenn: "einzug", titel: "Marktlokation zum Einzug anmelden" });
  Object.assign(aus.anfragen, { wenn: ["einzug", "!frei"], titel: "Anmeldung prüfen, Marktlokation ist noch einem Lieferanten zugeordnet",
    hinweis: "Ergibt die erste Prüfung keinen Ablehnungsgrund, informiert der NB den LFN und fragt den zugeordneten Lieferanten an. Erst danach beantwortet er die Anmeldung." });
  aus.anfragen.optionen[0].text = "LFN informieren, bisherigen Lieferanten anfragen";
  Object.assign(aus.anfrageAntwort, { statt: EG, hinweis: "Der NB fragt wegen des Einzugs an und nennt den neuen Kunden." });
  aus.anfrageAntwort.optionen.forEach(function (o) {
    if (o.id === "ja") o.codes = ["A34", "A31"];
    // Der E/G kennt nur den Einzug: Ein früheres Ende nennt der LFA, dessen Kunde schon ausgezogen ist
    if (o.id === "frueher") { o.codes = ["A34"]; o.wenn = "~egAlsLfa"; }
    if (o.id === "nein") o.codes = ["A32", "A33"];
  });
  // A31: Die eigene Abmeldung ist unterwegs, es gilt ihr Termin. Bei Leerstand liegt er vor dem Einzug.
  aus.anfrageAntwort.optionen.unshift(Object.assign(kopie(aus.anfrageAntwort.optionen.find(function (o) { return o.id === "frueher"; })),
    { id: "eigene", text: "Bestätigen zum Termin der eigenen Abmeldung", codes: ["A31"], wenn: ["leerstand", "~egAlsLfa"] }));
  aus.anmeldungAntwort.wenn = ["einzug", "~abgelehnt"];
  Object.assign(aus.beenden, { statt: EG, titel: "Dem bisherigen Lieferanten das Ende der Zuordnung mitteilen" });

  // ---- Nachrichten ----
  var N = L.nachrichten, nachrichten = {
    "55004": tausche(N["55004"], [AUSZUG, ['"beginn"', '"auszug"'], ['["K",1,"10:30"]', '["U",0,"10:30"]']]),
    "55005": tausche(N["55005"], [AUSZUG, ['"beginn"', '"auszug"'], ['["K",2,"05:30"]', '["U",1,"05:30"]']]),
    "55006": tausche(N["55006"], [AUSZUG, ['["K",2,"05:30"]', '["U",1,"05:30"]']]),
    // Gemessene Marktlokation in Niederspannung, Standardlastprofil, Haushaltskunde. Den Kunden kennt der NB nach einem Auszug nicht.
    "55013": { von: "NB", an: "EG", zeit: ["G", 0, "12:00"], felder: [
      ["BGM+E01", "1001", "=E01"], ["LOC+Z16", "3225", "malo"], ["LOC+Z17", "3225", "melo"], ["DTM+92", "2380", "egBeginn"], ["STS+7", "9013", "=Z36"], ["STS+7", "9013", "=ZW7"],
      ["QTY+31", "6060", "verbrauch"], ["CAV+Z91", "1131", "MSB", "SEQ+Z98"], ["CAV+Z91", "7110", "=Z39", "SEQ+Z98"], ["CAV+Z91", "7110", "=Z19", "SEQ+Z98"],
      ["CAV+E06", "7111", "=E06"], ["CCI+ZA6", "7037", "=ZA6"], ["CAV+E02", "7111", "=E02"], ["CCI+Z15", "7037", "=Z15"], ["CCI+ZD3", "7037", "=ZD3"],
      ["RFF+Z19", "1154", "melo"], ["CAV+Z91", "1131", "MSB", "SEQ+ZF3"], ["CAV+Z91", "7110", "=Z39", "SEQ+ZF3"], ["CAV+Z91", "7110", "=Z19", "SEQ+ZF3"], ["CAV+ZF0", "1131", "MSB"],
      ["NAD+Z63", "3042", "strasse"], ["NAD+Z63", "3164", "ort"], ["NAD+Z63", "3251", "plz"], ["NAD+Z63", "3207", "=DE"]],
      felderAb: { "202610": [["CAV+Z53", "7111", "=Z53"]] },
      felderBei: [{ wenn: "zugeordnet", felder: [["STS+7", "9013", "=E01"], ["DTM+93", "2380", "beginn"]] }] },
    // Der E/G bestellt nur seinen Bilanzkreis: Andere Produkte sieht die Codeliste der Konfigurationen, Kap. 6.1, hier nicht vor
    "55014": { von: "EG", an: "NB", zeit: ["G", 0, "14:00"], bezug: "55013", antwort: true, felder: [
      ["DTM+92", "2380", "egBeginn"], ["STS+7", "9013", "=Z36"], ["STS+7", "9013", "=ZW4"],
      ["SEQ+Z79", "1050", "=1"], ["PIA+5", "7140", "=9991000002082"], ["CAV+ZH9", "7110", "-"], ["CAV+ZV4", "7110", "bilanzkreisEG"],
      ["SEQ+ZH0", "1050", "=1"], ["CCI+Z65", "4051", "=Z01"], ["CCI+Z15", "7037", "=Z15"], ["CCI+Z36", "7037", "versorgungsart"], ["CCI+Z61", "7037", "=ZG0"]],
      felderBei: [{ wenn: "zugeordnet", felder: [["STS+7", "9013", "=E01"], ["DTM+93", "2380", "beginn"]] }] },
    "55015": { von: "EG", an: "NB", zeit: ["G", 0, "14:00"], bezug: "55013", antwort: true, felder: [["STS+7", "9013", "=Z36"], ["STS+7", "9013", "=ZW4"]],
      felderBei: [{ wenn: "zugeordnet", felder: [["STS+7", "9013", "=E01"]] }, { codes: ["A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }] }
  };
  nachrichten["55013_3"] = Object.assign(tausche(nachrichten["55013"], [['["BGM+E01","1001","=E01"]', '["BGM+Z89","1001","=Z89"]']]), { zeit: ["G", 0, "15:30"], bezug: "55013" });
  ["55001", "55002", "55003", "55010", "55011", "55012"].forEach(function (p) { nachrichten[p] = tausche(N[p], [UMZUG]); });
  ["55036", "55037", "55616", "55175", "55620", "55622", "55180", "55626", "21047"].forEach(function (p) { nachrichten[p] = kopie(N[p]); });
  ["55003", "55010", "55011", "55012", "55036", "55037"].forEach(function (p) { nachrichten[p].statt = EG; });

  var ebd = kopie(L.ebd), grund = "Der Grund ist Ein-/Auszug (E01).";
  delete ebd.E_0614;
  ebd.E_0607.fest["60"] = ebd.E_0607.fest["70"] = [false, grund];
  ebd.E_0607.fest["120"] = [true, grund];
  ebd.E_0607.normal["130"] = true;
  ebd.E_0624.fest["40"] = [true, grund];
  ebd.E_0624.normal = { "20": true, "30": false, "50": false, "60": false };
  ebd.E_0615 = { fest: { "30": [true, "Die Ankündigung kam am letzten Werktag vor dem Beginn, um 12:00 Uhr."] }, normal: { "20": true, "40": false, "50": true, "90": false } };

  var teil = {};
  L.teile.forEach(function (t) { teil[t.id] = Object.assign({}, t); });
  teil.E.titel = "Auszug: Lieferende von LF an NB";
  teil.B.titel = "Einzug: Lieferbeginn";
  teil.G = { id: "G", titel: "Beginn der Ersatz-/Grundversorgung", quelle: "GPKE Teil 2, Kap. 2.3.2",
    diagramm: { rollen: ["NB", "EG"], start: ["1"], antwort: ["2"], inhalt: ["1",
      { art: "alt", zweige: [{ wenn: "wenn der E/G fristgerecht antwortet", inhalt: ["2"] }, { wenn: "else", inhalt: ["3"] }] },
      { art: "opt", zweige: [{ wenn: "bei Zuordnung des E/G", inhalt: ["4", "5", "6", "7", "8", "9"] }] }] } };

  return {
    id: "einauszug",
    titel: "Ein- und Auszug Strom",
    umfang: "verbrauchende Marktlokation, mit Ersatz-/Grundversorgung bei Leerstand",
    seite: L.seite,
    kurz: { EG: "E/G" },
    rollen: { LFA: "Lieferant des alten Kunden", NB: "Netzbetreiber", EG: "Ersatz-/Grundversorger", LFN: "Lieferant des neuen Kunden" },
    ohneRolle: { LFN: { wenn: "!einzug", text: "In dieser Ausgangslage zieht noch niemand ein. Unter „Ausgangslage“ lässt sich ein neuer Kunde hinzufügen." } },
    // Fertige Ausgangslagen
    faelle: [
      { id: "leerstand", text: "Leerstand bis zum Einzug" }, { id: "nahtlos", text: "Einzug direkt nach dem Auszug" },
      { id: "spaeter", text: "Einzug wird erst nach dem Auszug gemeldet" }, { id: "nurAuszug", text: "Nur Auszug" }],
    lage: {
      termine: function (beginn, F, fall) {
        var auszug = fall === "nahtlos" ? beginn : F.plusTage(beginn, -14), anmeldung = F.werktag(auszug, -6);
        if (fall === "spaeter") anmeldung = F.werktag(beginn, -4);
        return { auszug: auszug, anmeldung: anmeldung, abmeldung: F.werktag(auszug, -9), mitEinzug: fall !== "nurAuszug",
          EG: "9900000000606", bilanzkreisEG: "11XMUSTER-EG---U" };
      },
      merkmale: function (l, F) {
        // Weiß der NB vom Einzug, bevor er den E/G ankündigen muss? Die Anmeldung ist am Werktag nach ihrem Eingang entschieden.
        var einzug = !!l.mitEinzug, vorher = !einzug || F.werktag(l.auszug, -1) < F.werktag(l.anmeldung, 1), leer = einzug && l.auszug < l.beginn;
        return Object.assign({ einzug: einzug, leerstand: leer, egVorher: vorher, egFall: !einzug || leer },
          einzug ? {} : { angefragt: false, zugeordnet: false, abgelehnt: false, luecke: false, abweichung: false });
      },
      anker: function (l, F) { return { U: l.abmeldung, A: l.anmeldung, G: F.werktag(l.egBeginn || l.auszug, -1) }; },
      endeAbWt: 2,
      angaben: function (l) {
        return { rollen: ["LFA", "NB", "EG", "MSB"].concat(l.mitEinzug ? ["LFN"] : []), bilanzkreise: ["bilanzkreisEG"].concat(l.mitEinzug ? ["bilanzkreis"] : []),
          verschieden: [["LFA", "NB"], ["NB", "EG"], ["LFA", "EG"]].concat(l.mitEinzug ? [["LFN", "LFA"], ["LFN", "NB"], ["LFN", "EG"]] : []),
          anker: l.mitEinzug ? null : ["U", "G"], termine: [["auszug", "Auszug"], ["abmeldung", "Abmeldung"]].concat(l.mitEinzug ? [["beginn", "Einzug"], ["anmeldung", "Anmeldung"]] : []) };
      },
      einwaende: function (l, feld, F) {
        // Eine zu späte Abmeldung oder Anmeldung ist erlaubt: Der NB lehnt sie dann ab (E_0607 A02, E_0622 A07)
        feld("abmeldung", l.abmeldung < l.auszug, "Die Abmeldung muss vor dem Auszug liegen.");
        if (!l.mitEinzug) return;
        feld("beginn", l.beginn >= l.auszug, "Der Einzug darf nicht vor dem Auszug liegen.");
        feld("anmeldung", l.anmeldung < l.beginn, "Die Anmeldung muss vor dem Einzug liegen.");
        var frueh = F.werktag(l.abmeldung, 1);
        feld("anmeldung", l.anmeldung >= frueh, "Der NB beantwortet die Abmeldung bis zum nächsten Werktag. Die Anmeldung hier frühestens auf den " + F.datumMitTag(frueh) + " legen.");
      },
      kurz: function (l, F) { return "Auszug zum " + F.datumMitTag(l.auszug) + (l.mitEinzug ? ", Einzug zum " + F.datumMitTag(l.beginn) : ", kein Einzug"); },
      felder: [
        ["Auszug (Termine gelten ab 0 Uhr)"], ["stand", "Formatstand"], ["abmeldung", "Abmeldung durch den LFA am"], ["auszug", "Auszug, Zuordnungsende"],
        ["Einzug"], ["mitEinzug", "Ein neuer Kunde zieht ein"], ["anmeldung", "Anmeldung durch den LFN am"], ["beginn", "Einzug, Lieferbeginn"],
        ["Marktpartner (MP-ID)"], ["LFA", "LFA"], ["LFN", "LFN"], ["EG", "E/G"], ["NB", "NB"], ["MSB", "MSB (grundzuständig)"],
        ["Lieferstelle"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["bilanzkreis", "Bilanzkreis des LFN (EIC)"], ["bilanzkreisEG", "Bilanzkreis des E/G (EIC)"], ["verbrauch", "Vorjahresverbrauch in kWh"],
        ["Neuer Kunde und Lieferanschrift"], ["nachname", "Nachname"], ["vorname", "Vorname"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: { mitEinzug: ["anmeldung", "beginn", "LFN", "bilanzkreis"] }
    },
    start: { lfz: false },
    tatsachen: { abmeldungRechtzeitig: "55004", anmeldungRechtzeitig: "55001" },
    abgeleitet: {
      // Nach der Entscheidung über den Einzug: Leerstand bis dahin, abgelehnte Anmeldung oder früheres Ende beim LFA
      egSpaeter: [["auszugOk", "!egVorher", "zugeordnet", "leerstand"], ["auszugOk", "!egVorher", "abgelehnt"], ["zugeordnet", "luecke"]],
      eg: [["auszugOk", "egVorher"], ["auszugOk", "!egVorher", "zugeordnet", "leerstand"], ["auszugOk", "!egVorher", "abgelehnt"], ["zugeordnet", "luecke"]]
    },
    reihenfolge: [["!einzug", ["E", "G"]], ["egVorher", ["E", "G", "B"]], ["", ["E", "B", "G"]]],
    weichen: {
      anmelden: [["frei", "Marktlokation ist frei", "noch zugeordnet"]],
      anmeldungAntwort: [["angefragt", "Lieferant war angefragt", "Marktlokation war frei"], LUECKE],
      rueckmelden: [LUECKE, EG_NEIN],
      egAntwort: [ZUGEORDNET],
      egZuordnen: [ZUGEORDNET],
      bearbeitungsstand: [LUECKE, EG_NEIN] },
    schluss: [
      { wenn: ["!einzug", "egAbgelehnt"], titel: "Der E/G hat abgelehnt", text: "Die Zuordnung des LFA endet mit dem Auszug, ein neuer Lieferant fehlt. Der NB muss die Entnahme einem Bilanzkreis zuordnen oder die Anschlussnutzung unterbrechen (GPKE Teil 2, Kap. 2.3.2.1)." },
      { wenn: ["!einzug", "egZugeordnet"], gut: true, titel: "Der Auszug ist abgeschlossen", text: "Ab dem Auszug ist die Marktlokation dem E/G zugeordnet, bis ein Lieferant sie anmeldet oder der E/G sie abmeldet." },
      { wenn: "!einzug", titel: "Der LFA bleibt zugeordnet", text: "Eine bestätigte Abmeldung fehlt. Der LFA beliefert die Marktlokation weiter, bis er sie abmeldet oder ein anderer Lieferant sie anmeldet." },
      { wenn: ["abgelehnt", "egAbgelehnt"], titel: "Die Anmeldung ist abgelehnt, auch der E/G hat abgelehnt", text: "Ab dem Auszug ist kein Lieferant zugeordnet. Der NB muss die Entnahme einem Bilanzkreis zuordnen oder die Anschlussnutzung unterbrechen. Der LFN meldet bei Bedarf neu an." },
      { wenn: ["abgelehnt", "egZugeordnet"], titel: "Die Anmeldung ist abgelehnt", text: "Die Marktlokation ist ab dem Auszug dem E/G zugeordnet. Der LFN klärt den Grund und meldet sie bei Bedarf neu an." },
      { wenn: "abgelehnt", titel: "Die Anmeldung ist abgelehnt", text: "Der LFA bleibt zugeordnet. Der LFN klärt den Grund und meldet die Marktlokation bei Bedarf neu an." },
      { wenn: "egAbgelehnt", titel: "Der Einzug ist abgeschlossen, der E/G hat abgelehnt", text: "Die Marktlokation ist ab dem Einzug dem LFN zugeordnet. Für die Zeit seit dem Ende beim LFA muss der NB die Entnahme einem Bilanzkreis zuordnen oder die Anschlussnutzung unterbrechen." },
      { wenn: "korrektur", gut: true, titel: "Die Kette ist abgeschlossen", text: "Die Marktlokation ist ab dem Einzug dem LFN zugeordnet. Der NB berichtigt die Anschrift und startet die Stammdatenänderung mit einer neuen 55616 noch einmal; bis dahin gelten die bisherigen Daten." },
      { wenn: "egZugeordnet", gut: true, titel: "Die Kette ist abgeschlossen", text: "Die Marktlokation ist ab dem Einzug dem LFN zugeordnet. Zwischen dem Ende beim LFA und dem Einzug versorgt sie der E/G." },
      { gut: true, titel: "Die Kette ist abgeschlossen", text: "Die Marktlokation ist ab dem Einzug dem LFN zugeordnet, die Zuordnung des LFA endet zum selben Zeitpunkt." }],
    teile: [teil.E, teil.B, teil.G],
    aktionen: aktionen,
    ebd: ebd,
    wege: [
      { id: "gemeldet", text: "LFA meldet den Auszug", wahl: { abmelden: { option: "ja" } } },
      { id: "nichtGemeldet", text: "LFA kennt den Auszug nicht", wenn: ["einzug", "anmeldungRechtzeitig"], wahl: { abmelden: { option: "nein" }, anfrageAntwort: { option: "ja" } } },
      { id: "frueher", text: "LFA nennt den früheren Auszug", wenn: ["leerstand", "anmeldungRechtzeitig"], wahl: { abmelden: { option: "nein" }, anfrageAntwort: { option: "frueher" } } },
      { id: "widerspricht", text: "Alter Kunde ist nicht ausgezogen", wenn: ["einzug", "anmeldungRechtzeitig"], wahl: { abmelden: { option: "nein" }, anfrageAntwort: { option: "nein", antworten: { E_0624: { "60": true } } } } },
      { id: "egSchweigt", text: "E/G antwortet nicht", wenn: ["egFall", "abmeldungRechtzeitig"], wahl: { egAntwort: { option: "keine" }, egAntwortVorher: { option: "keine" } } },
      { id: "egLehntAb", text: "E/G lehnt ab", wenn: ["egFall", "abmeldungRechtzeitig"], wahl: { egAntwort: { option: "nein", antworten: { E_0615: { "50": false } } }, egAntwortVorher: { option: "nein", antworten: { E_0615: { "50": false } } } } }
    ],
    aufgaben: [aus.abmelden, aus.abmeldungAntwort].concat(versorgung("Vorher", ["auszugOk", "egVorher"], { frei: false, egAlsLfa: true }),
      [aus.anmelden, aus.anfragen, aus.anfrageAntwort, aus.anmeldungAntwort, aus.beenden, aus.stammdaten, aus.rueckmelden, aus.bearbeitungsstand],
      versorgung("", ["egSpaeter"], {})),
    nachrichten: nachrichten,
    namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufEinAuszug);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufEinAuszug;
