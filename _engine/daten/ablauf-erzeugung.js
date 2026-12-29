// ablauf-erzeugung.js - Ablauf „Lieferantenwechsel Strom, erzeugende Marktlokation oder Tranche“ für die Seite prozesskette.html.
// Von Hand gepflegt; Aufbau und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: GPKE Teil 2, Kap. 1.2, 2.5.1 und 2.1 mit der
// Tabelle „Fristen für die Anmeldung bei EEG-Marktlokationen“; UTILMD AHB Strom, Kap. 5.4.5 (Stammdaten nach der Zuordnung).
//
// `gv` ist der Geschäftsvorfall: 1 ganze Marktlokation, 2 bestehende Tranche, 3 neue Tranche. `form` nennt die Veräußerungsform vor und
// nach dem Wechsel. Vor dem Wechsel gehört alles einem LFA; bei einer gesetzlichen Vergütung ist das der LF des Netzbetreibers (`nbLf`),
// der weder gekündigt wird noch selbst abmeldet. Bei Geschäftsvorfall 3 bleibt ein Rest, für den der NB einen LF sucht (Kap. 2.4).
// Lokationsbündel: Erzeugung mit einer Messlokation und einer Technischen Ressource.
var ablaufErzeugung = (function (L) {
  "use strict";
  var kopie = function (x, paare) { return JSON.parse((paare || []).reduce(function (s, p) { return s.replace(p[0], p[1]); }, JSON.stringify(x))); };
  // Veräußerungsform: alt/neu, Art der Marktlokation (CAV unter CCI+Z34), DV-Pflicht
  var FORM = {
    praemie: { art: "Z37", pflicht: true }, einspeise: { art: "Z33", wechsel: true, nbLf: true }, ausfall: { art: "Z37", pflicht: true, wechsel: true, nbLf: true, verkuerzt: true },
    andere: { art: "Z35", pflicht: true, andere: true }
  };
  // „1 Monat vor dem Zuordnungsbeginn“: derselbe Tag im Vormonat, sonst dessen letzter Tag
  var vormonat = function (s, F) { var letzter = F.plusTage(s.slice(0, 8) + "01", -1), t = letzter.slice(0, 8) + s.slice(8); return t < letzter ? t : letzter; };
  // Spätester Tag der Anmeldung und der Abmeldung nach der GPKE
  var anmeldefrist = function (l, F) {
    var f = FORM[l.form];
    if (f.andere || l.form === "praemie" && l.gv !== "3") return F.tagVorLetztemWerktag(l.beginn);
    return f.verkuerzt ? F.werktag(l.beginn, -5) : vormonat(l.beginn, F);
  };
  var abmeldetag = function (l, F) { return F.werktag(l.mitKuendigung ? l.kuendigung : F.werktag(l.anmeldung, -3), 1); };

  // ---- Zeitleiste: wie beim Lieferbeginn, mit den Prüf-IDs der erzeugenden Marktlokation ----
  var NUR_VERBRAUCH = "Gilt nur für verbrauchende Marktlokationen.", NB_LF = ["nbLf", "Bisher ist die Marktlokation dem LF des Netzbetreibers zugeordnet."], DIREKT = ["direkt", "Der angemeldete Anteil ist frei, denn die Marktlokation war bisher nicht in der Direktvermarktung."];
  var ANDERS = {
    K3: { ohne: [["!kuendigung", "Die Kette beginnt ohne Kündigung."], "Der LFA hat die Kündigung abgelehnt."] },
    E4: { wenn: "nie", ohne: NUR_VERBRAUCH, hinweis: undefined }, E7: { wenn: "nie", ohne: NUR_VERBRAUCH }, E8: { wenn: "nie", ohne: "Der LFN meldet an. Einen Rest nach dem Wechsel klärt Nr. 20 beim Lieferbeginn.", pids: ["55607", "55608", "55609"] },
    B7: { wenn: "nie", ohne: NUR_VERBRAUCH }, B11: { wenn: "nie", ohne: NUR_VERBRAUCH, hinweis: undefined }, B14: { wenn: "nie", ohne: NUR_VERBRAUCH, hinweis: undefined }, B18: { wenn: "nie", ohne: NUR_VERBRAUCH, hinweis: undefined }, B19: { wenn: "nie", ohne: NUR_VERBRAUCH },
    B20: { wenn: ["zugeordnet", "rest"], ohne: [["!zugeordnet", "Der LFN ist nicht zugeordnet."], "Der LFN übernimmt die ganze Marktlokation oder Tranche."], pids: ["55607", "55608", "55609"], hinweis: "Für den Anteil, den der LFN nicht übernimmt." },
    B21: { pids: ["55109"], anText: undefined, hinweis: "Nur an den NB; 55110 an den MSB gibt es nur bei verbrauchenden Marktlokationen." }
  };
  var aktionen = kopie(L.aktionen, [[/55001/g, "55077"], [/55002/g, "55078"], [/55003/g, "55080"], [/55126/g, "55672"]]).map(function (a) {
    var k = a.teil + a.nr;
    if (/^E[1-5]$/.test(k)) a.ohne = [NB_LF].concat(a.ohne);
    if (/^B(2|3|4|10|12)$/.test(k)) a.ohne = [DIREKT].concat(a.ohne);
    if (k === "B9" && !a.zusatz) Object.assign(a, { pids: ["55616", "55175", "55617", "55620", "55619"], nurWenn: { "55619": "tranche" }, hinweis: "Umfang nach UTILMD AHB Strom, Kap. 5.4.5: 55617 je Technische Ressource, 55619 bei einer Tranche." });
    if (a.zusatz === "Rückmeldung") Object.assign(a, { pids: ["55622", "55180", "55623", "55626", "55625"], nurWenn: { "55625": "tranche" } });
    return Object.assign(a, ANDERS[k]);
  });

  // ---- Aufgaben ----
  // Der Zusatz der Tranche: 55619 und die Rückmeldung 55625 gibt es nur bei Geschäftsvorfall 2 und 3
  var STAMMDATEN = { nachrichten: ["55616", "55175", "55617", "55620", "55619"], nurWenn: { "55619": "tranche" } }, RUECK = { nachrichten: ["55622", "55180", "55623", "55626", "55625"], nurWenn: { "55625": "tranche" } };
  var auf = function (id) { return kopie(L.aufgaben.find(function (a) { return a.id === id; }), [[/55001/g, "55077"], [/55002/g, "55078"], [/55003/g, "55080"]]); };
  var opt = function (a, id, neu) { return Object.assign(a.optionen.find(function (o) { return o.id === id; }), neu); };
  var kuendigungAntwort = auf("kuendigungAntwort"), abmelden = auf("abmelden"), abmeldungAntwort = auf("abmeldungAntwort"), anfragen = auf("anfragen"), anfrageAntwort = auf("anfrageAntwort"), anmeldungAntwort = auf("anmeldungAntwort"),
    stammdaten = auf("stammdaten"), rueckmelden = auf("rueckmelden");
  opt(kuendigungAntwort, "ja", { codes: ["A17", "A12"] });
  opt(kuendigungAntwort, "nein", { codes: ["A13", "A14", "A15", "A16", "A18", "A99"], bemerkung: { A16: "Die Vollmacht trägt keine Unterschrift des Erzeugers.", A99: "Bitte das Problem hier beschreiben." } });
  Object.assign(abmelden, { wenn: ["!nbLf", "~kuendigungAbgelehnt"] });
  opt(abmeldungAntwort, "ja", { codes: ["A27"] });
  opt(abmeldungAntwort, "schon", { codes: ["A25", "A26"] });
  opt(abmeldungAntwort, "nein", { codes: ["A21", "A22", "A99"] });
  opt(anfragen, "nein", { codes: ["A21", "A24", "A25", "A27", "A28", "A29", "A30", "A31", "A32", "A34", "A35", "A44", "A45"], bemerkung: { A25: "Der angegebene Bilanzkreis ist dem LFN nicht zugeordnet." } });
  anfrageAntwort.optionen = anfrageAntwort.optionen.filter(function (o) { return o.id !== "frueher"; });
  opt(anfrageAntwort, "ja", { codes: ["A40", "A42"] });
  opt(anfrageAntwort, "nein", { codes: ["A39"] });
  opt(anfrageAntwort, "schon", { codes: ["A41"] });
  opt(anmeldungAntwort, "ja", { codes: ["A58", "A55", "A56"] });
  opt(anmeldungAntwort, "nein", { codes: ["A21", "A24", "A25", "A27", "A28", "A29", "A30", "A31", "A32", "A34", "A35", "A44", "A45", "A53", "A57", "A99"], bemerkung: { A25: "Der angegebene Bilanzkreis ist dem LFN nicht zugeordnet.", A99: "Bitte das Problem hier beschreiben." } });
  [anfragen, anmeldungAntwort].forEach(function (a) { a.hinweis = (a.hinweis ? a.hinweis + " " : "") + "Die GPKE erlaubt bei gleicher Veräußerungsform auch einen untermonatlichen Beginn mit kurzer Frist, E_0622 fragt trotzdem nach dem Monatsersten."; });
  Object.assign(stammdaten, { hinweis: "Art und Anzahl ergeben sich aus den Objekten in der 55078: Marktlokation, Messlokation und Technische Ressource, dazu bei Geschäftsvorfall 2 und 3 die Tranche." });
  Object.assign(stammdaten.optionen[0], STAMMDATEN);
  opt(rueckmelden, "ja", RUECK); opt(rueckmelden, "nein", RUECK);

  // ---- Nachrichten ----
  var OBJEKT = [["LOC+Z16", "3225", "wennMalo"], ["LOC+Z21", "3225", "wennTranche"]];
  // Die Marktlokation ersetzt durch „Marktlokation oder Tranche“, der Transaktionsgrund ergänzt um deren Art
  var wie = function (pid, art, paare) {
    var n = kopie(L.nachrichten[pid], paare);
    n.felder = n.felder.filter(function (f) { return !/^(NAD\+Z0|QTY)/.test(f[0]); }).reduce(function (l, f) { return l.concat(f[0] === "LOC+Z16" ? OBJEKT : [f[2] === "=ZW4" ? [f[0], f[1], art] : f]); }, []);
    return n;
  };
  var nachrichten = {};
  [["55016", "objektart"], ["55017", "objektart"], ["55018", "objektart"], ["55004", "objektart"], ["55005", "objektart"], ["55006", "objektart"], ["55010", "objektart"], ["55011", "objektart"], ["55012", "objektart"],
    ["55037", "=ZW3"], ["55038", "=ZW3"]].forEach(function (x) { nachrichten[x[0]] = wie(x[0], x[1], [[/55001/g, "55077"], [/"A04","A05"/, '"A13","A14"'], [/"A05","A06"/, '"A14","A15"'], [/"A08","A99"/, '"A16","A99"']]); });
  nachrichten["55036"] = wie("55036", "objektart", [[/55001/g, "55077"]]);
  var P = function (nr, wert) { return [["PIA+5", "7140", "=99910000" + nr], ["CAV+ZH9", "7110", wert || "-"], ["CAV+ZV4", "7110", "-"]]; };
  nachrichten["55077"] = { von: "LFN", an: "NB", zeit: ["A", 0, "14:00"], felder: [
    ["LOC+Z16", "3225", "anmeldeMalo"], ["LOC+Z21", "3225", "anmeldeTranche"], ["DTM+92", "2380", "beginn"], ["STS+7", "9013", "=E03"], ["STS+7", "9013", "vorfall"], ["SEQ+Z79", "1050", "=1"]].concat(P("02008", "=9991000002107"), [["SEQ+ZH0", "1050", "=1"], ["CCI+Z65", "4051", "=Z01"]]),
    felderBei: [{ wenn: "marktpraemie", felder: [["CCI+Z23", "7037", "=DE"]] }],
    exemplare: [{ gruppe: "SEQ+Z79", saetze: [
      [["PIA+5", "7140", "=9991000002082"], ["CAV+ZH9", "7110", "-"], ["CAV+ZV4", "7110", "bilanzkreis"]],
      P("02404", "veraeusserungsform"),
      { wenn: "marktpraemie", felder: P("02066", "=9991000002264") },
      { wenn: "neueTranche", felder: [["PIA+5", "7140", "=9991000002090"], ["CAV+ZH9", "7110", "=9991000003014"], ["CAV+ZV4", "7110", "anteil"]] }] }] };
  nachrichten["55078"] = { von: "NB", an: "LFN", zeit: ["A", 1, "10:30"], bezug: "55077", antwort: true, felder: [
    ["LOC+Z16", "3225", "malo"], ["LOC+Z20", "3225", "ressource"], ["LOC+Z21", "3225", "trancheNeu"], ["LOC+Z17", "3225", "melo"], ["DTM+92", "2380", "beginn"], ["STS+7", "9013", "=E03"], ["STS+7", "9013", "vorfall"],
    ["RFF+Z60", "1154", "=1"], ["RFF+Z19", "1154", "melo"], ["CAV+Z91", "1131", "MSB", "SEQ+Z98"], ["CAV+Z91", "7110", "=Z39", "SEQ+Z98"], ["CAV+Z91", "7110", "=Z19", "SEQ+Z98"],
    ["CAV+Z91", "1131", "MSB", "SEQ+ZF3"], ["CAV+Z91", "7110", "=Z39", "SEQ+ZF3"], ["CAV+Z91", "7110", "=Z19", "SEQ+ZF3"], ["CAV+ZF0", "1131", "MSB"]],
    felderBei: [{ wenn: "tranche", felder: [["QTY+11", "6060", "anteil"], ["CCI+Z37", "7037", "=ZD1"]] }] };
  nachrichten["55080"] = { von: "NB", an: "LFN", zeit: ["A", 1, "10:30"], bezug: "55077", antwort: true, felder: [["STS+7", "9013", "=E03"], ["STS+7", "9013", "=ZW3"]], felderBei: [
    { codes: ["A45"], felder: [["DTM+Z07", "2380", "beginn"], ["DTM+Z08", "2380", "wiederMoeglich"]] },
    { codes: ["A25"], ab: "202610", felder: [["SEQ+Z79", "1050", "=1"], ["PIA+5", "7140", "=9991000002082"]] },
    { codes: ["A25"], vor: "202610", felder: [["FTX+ACB", "4440", "bemerkung"]] },
    { codes: ["A57"], felder: [["STS+Z35", "1131", "=E_0624"], ["STS+Z35", "9013", "code:anfrageAntwort"], ["STS+Z35", "9013", "objektart", "", "", 1], ["STS+Z35", "9012", "objektId"], ["NAD+VY", "3039", "LFA"], ["RFF+" + "Z18", "1153", "objektCode", "NAD+VY"], ["RFF+Z18", "1154", "objektId", "NAD+VY"]] },
    { codes: ["A99"], felder: [["FTX+ACB", "4440", "bemerkung"]] }] };
  // Stammdaten: Marktlokation mit iMS in Mittelspannung, eine Solaranlage als Technische Ressource
  nachrichten["55616"] = { von: "NB", an: "LFN", zeit: ["A", 1, "13:00"], zeitscheiben: true, felder: [
    ["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=ZX6"], ["STS+7", "9013", "=ZW3"], ["SEQ+Z01", "1050", "zeitraum"], ["CAV+Z91", "1131", "MSB"], ["CAV+Z91", "7110", "=Z39"], ["CAV+Z91", "7110", "=Z19"],
    ["CAV+E05", "7111", "=E05"], ["CAV+Z52", "7111", "=Z52"], ["CAV", "7111", "maloArt", "", "Art der erzeugenden Marktlokation"], ["CAV", "7110", "=Z10", "", "Empfänger der Vergütung zur Einspeisung"],
    ["CCI+Z22", "7037", "gesetzlicheKategorie"], ["CCI+Z24", "7037", "=Z98"], ["SEQ+Z40", "1050", "zeitraum"],
    ["NAD+DP", "3042", "strasse"], ["NAD+DP", "3164", "ort"], ["NAD+DP", "3251", "plz"], ["NAD+DP", "3207", "=DE"], ["RFF+Z46", "1154", "zeitraum", "NAD+DP"]] };
  nachrichten["55175"] = { von: "NB", an: "LFN", zeit: ["A", 1, "13:01"], zeitscheiben: true, felder: [
    ["LOC+Z16", "3225", "malo"], ["LOC+Z16", "3224", "zeitraum"], ["LOC+Z20", "3225", "ressource"], ["LOC+Z20", "3224", "zeitraum"], ["LOC+Z17", "3225", "melo"], ["LOC+Z17", "3224", "zeitraum"],
    ["STS+7", "9013", "=ZY2"], ["SEQ+Z78", "1050", "zeitraum"], ["RFF+Z31", "1153", "=Z31"], ["RFF+Z31", "1154", "=9992000000034"],
    ["SEQ+Z58", "1050", "zeitraum"], ["RFF+Z18", "1153", "=Z18"], ["RFF+Z18", "1154", "malo"], ["RFF+Z33", "1154", "=9992000001066"]],
    exemplare: [{ gruppe: "SEQ+Z58", saetze: [
      [["RFF+Z19", "1153", "=Z19"], ["RFF+Z19", "1154", "melo"], ["RFF+Z33", "1154", "=9992000001214"]],
      [["RFF+Z37", "1153", "=Z37"], ["RFF+Z37", "1154", "ressource"], ["RFF+Z33", "1154", "=9992000001058"]]] }] };
  nachrichten["55617"] = { von: "NB", an: "LFN", zeit: ["A", 1, "13:02"], zeitscheiben: true, felder: [
    ["LOC+Z20", "3225", "ressource"], ["STS+7", "9013", "=ZY0"], ["SEQ+Z52", "1050", "zeitraum"], ["QTY+Z44", "6060", "nennleistung"], ["CCI", "7059", "=Z50", "", "Art und Nutzung der Technischen Ressource"], ["CAV+ZF5", "7111", "=ZF5"]],
    felderAb: { "202610": [["CCI+Z68", "7037", "verguetungspflicht"]] } };
  nachrichten["55620"] = Object.assign(kopie(L.nachrichten["55620"]), { zeit: ["A", 1, "13:03"] });
  nachrichten["55619"] = { von: "NB", an: "LFN", zeit: ["A", 1, "13:04"], zeitscheiben: true, felder: [
    ["LOC+Z21", "3225", "tranche"], ["STS+7", "9013", "=ZY1"], ["SEQ+Z15", "1050", "zeitraum"], ["CAV", "7110", "=Z10", "", "Empfänger der Vergütung zur Einspeisung"]] };
  nachrichten["55622"] = kopie(L.nachrichten["55622"], [[/"=ZW4"/, '"=ZW3"']]);
  nachrichten["55180"] = kopie(L.nachrichten["55180"]);
  nachrichten["55626"] = Object.assign(kopie(L.nachrichten["55626"]), { zeit: ["A", 2, "09:03"] });
  nachrichten["55623"] = { von: "LFN", an: "NB", zeit: ["A", 2, "09:02"], bezug: "55617", antwort: true, jeZeitraum: true, felder: [["LOC+Z20", "3225", "ressource"], ["STS+7", "9013", "=ZY0"]] };
  nachrichten["55625"] = { von: "LFN", an: "NB", zeit: ["A", 2, "09:04"], bezug: "55619", antwort: true, jeZeitraum: true, felder: [["LOC+Z21", "3225", "tranche"], ["STS+7", "9013", "=ZY1"]] };
  nachrichten["21047"] = kopie(L.nachrichten["21047"]);

  var AUS_LAGE = "Ergibt sich aus der Ausgangslage.", EINGANG = "Ergibt sich aus dem Eingang der Anmeldung.", BEGINN = "Ergibt sich aus dem Lieferbeginn.", fristgerecht = [["anmeldungRechtzeitig", EINGANG]][0];
  return {
    id: "erzeugung", titel: "Lieferantenwechsel Strom, Erzeugung", umfang: "erzeugende Marktlokation oder Tranche, Direktvermarktung", seite: L.seite,
    rollen: { LFN: "Lieferant neu", NB: "Netzbetreiber", LFA: "Lieferant alt", LFZ: "Lieferant mit künftiger Zuordnung" }, ohneRolle: kopie(L.ohneRolle),
    faelle: [{ id: "praemie", text: "Marktprämie, ganze Marktlokation" }, { id: "einspeise", text: "Aus der Einspeisevergütung" }, { id: "ausfall", text: "Aus der Ausfallvergütung, verkürzt" },
      { id: "tranche", text: "Bestehende Tranche" }, { id: "anteil", text: "Neue Tranche, 60 %" }, { id: "andere", text: "Weder EEG noch KWKG" }],
    lage: {
      termine: function (beginn, F, fall) {
        var l = { gv: fall === "tranche" ? "2" : fall === "anteil" ? "3" : "1", form: FORM[fall] ? fall : "praemie", beginn: beginn }, nbLf = !!FORM[l.form].nbLf, spaeter = beginn;
        for (var i = 0; i < 2; i++) spaeter = F.plusTage(spaeter.slice(0, 8) + "28", 4).slice(0, 8) + "01";
        // Auch die Abmeldung des LFA braucht einen Monat Vorlauf (E_0607, Nr. 520)
        var anmeldung = F.werktag(nbLf && FORM[l.form].verkuerzt ? F.werktag(beginn, -5) : vormonat(beginn, F), -2), kuendigung = F.werktag(anmeldung, -3);
        return Object.assign(l, { kuendigung: kuendigung, anmeldung: anmeldung, mitKuendigung: !nbLf, mitLFZ: false, lfzBeginn: spaeter, LFZ: "9900000000404", tranche: "51238696806", anteil: "60", ressource: "D417MLM8164", nennleistung: "750" });
      },
      merkmale: function (l, F) {
        var f = FORM[l.form], monat = l.anmeldung <= vormonat(l.beginn, F), m = {
          kuendigung: !!l.mitKuendigung, lfz: !!l.mitLFZ, nbLf: !!f.nbLf, gv1: l.gv === "1", gv2: l.gv === "2", neueTranche: l.gv === "3", tranche: l.gv !== "1", rest: l.gv === "3", marktpraemie: !f.andere,
          andere: !!f.andere, formwechsel: !!f.wechsel, verkuerzt: !!f.verkuerzt, dvPflicht: !!f.pflicht, monatserster: l.beginn.slice(8) === "01", monatVorlauf: monat, fuenfWerktage: l.anmeldung <= F.werktag(l.beginn, -5),
          abmeldungMonat: abmeldetag(l, F) <= vormonat(l.beginn, F), direkt: l.gv === "3" && !!f.nbLf };
        // Der Anteil ist frei, wenn vorher nichts in der Direktvermarktung war: Dann entfällt die Anfrage beim LFA
        return Object.assign(m, m.nbLf ? { abmeldung: false, abmeldungBestaetigt: false, abmeldungAbgelehnt: false, frei: m.direkt } : {}, m.direkt ? { angefragt: false } : {});
      },
      anker: L.lage.anker, endeAbWt: 1,
      frist: function (l, F, a) { return a.teil + a.nr === "B1" ? { art: "ÜT", bis: anmeldefrist(l, F) } : a.teil + a.nr === "E1" && !FORM[l.form].andere ? { art: "ÜT", bis: vormonat(l.beginn, F) } : null; },
      werte: function (l) {
        var t = l.gv === "2", f = FORM[l.form];
        return { wennMalo: t ? null : l.malo, wennTranche: t ? l.tranche : null, anmeldeMalo: t ? null : l.malo, anmeldeTranche: t ? l.tranche : null, objektart: t ? "ZW5" : "ZW3", objektId: t ? l.tranche : l.malo, objektCode: t ? "Z20" : "Z18",
          vorfall: { 1: "ZW0", 2: "ZW1", 3: "ZW2" }[l.gv], tranche: l.tranche, trancheNeu: l.gv === "1" ? null : l.tranche, anteil: l.anteil, ressource: l.ressource, nennleistung: l.nennleistung,
          veraeusserungsform: f.andere ? "9991000002446" : "9991000002420", maloArt: f.art, gesetzlicheKategorie: f.andere ? "Z92" : "Z91", verguetungspflicht: f.andere ? "ZH3" : "ZH2" };
      },
      angaben: function (l) { return Object.assign(L.lage.angaben(l), {}); },
      einwaende: function (l, feld, F) {
        L.lage.einwaende(l, feld, F);
        feld("mitKuendigung", !(l.mitKuendigung && FORM[l.form].nbLf), "Mit dem LF des Netzbetreibers gibt es keinen Stromabnahmevertrag, die Kündigung entfällt.");
        feld("gv", !(l.gv === "2" && l.form === "ausfall"), "Die Ausfallvergütung gilt nur für die ganze Marktlokation, eine Tranche gibt es dort nicht.");
        if (l.gv !== "1") {
          feld("tranche", /^[1-9]\d{10}$/.test(l.tranche) && l.tranche !== l.malo, "Die Tranche braucht eine eigene Marktlokations-ID mit 11 Ziffern.");
          feld("anteil", /^\d{1,2}([.,]\d{1,2})?$/.test(l.anteil) && Number(l.anteil.replace(",", ".")) > 0, "Den Anteil in Prozent angeben, größer als 0 und kleiner als 100.");
        }
        feld("ressource", /^D[0-9A-Z]{9}\d$/.test(l.ressource), "Die ID der Technischen Ressource braucht 11 Zeichen und beginnt mit D.");
        feld("nennleistung", /^[1-9]\d{0,6}$/.test(l.nennleistung), "Die Nennleistung als ganze Zahl in kW angeben.");
      },
      kurz: function (l, F) { return { 1: "Ganze Marktlokation", 2: "Bestehende Tranche", 3: "Neue Tranche" }[l.gv] + ", Lieferbeginn " + F.datumMitTag(l.beginn); },
      felder: [["Vorgang"], ["stand", "Formatstand"], ["gv", "Geschäftsvorfall", "breit"], ["form", "Veräußerungsform", "breit"], ["tranche", "Marktlokations-ID der Tranche"], ["anteil", "Anteil der Tranche in %"],
        ["Termine"], ["mitKuendigung", "LFN kündigt für den Erzeuger beim LFA"], ["kuendigung", "Kündigung am"], ["anmeldung", "Anmeldung am"], ["beginn", "Lieferbeginn"],
        ["Künftige Zuordnung"], ["mitLFZ", "Für später ist schon ein anderer Lieferant (LFZ) zugeordnet"], ["LFZ", "LFZ (MP-ID)"], ["lfzBeginn", "Zuordnungsbeginn des LFZ"],
        ["Marktpartner (MP-ID)"], ["LFN", "LFN"], ["LFA", "LFA"], ["NB", "NB"], ["MSB", "MSB (grundzuständig)"],
        ["Anlage"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["ressource", "Technische Ressource"], ["nennleistung", "Nennleistung in kW"], ["bilanzkreis", "Bilanzkreis des LFN (EIC)"],
        ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: L.lage.schalter,
      auswahl: {
        gv: [["1", "1: ganze Marktlokation", []], ["2", "2: bestehende Tranche", ["tranche", "anteil"]], ["3", "3: neue Tranche", ["tranche", "anteil"]]],
        form: [["praemie", "EEG: Marktprämie vorher und nachher", []], ["einspeise", "EEG: von der Einspeisevergütung in die Marktprämie", []], ["ausfall", "EEG: von der Ausfallvergütung in die Marktprämie", []], ["andere", "Weder EEG noch KWKG: sonstige Direktvermarktung", []]]
      }
    },
    start: { kuendigungAbgelehnt: false, luecke: false }, reihenfolge: undefined, tatsachen: { anmeldungRechtzeitig: "55077" },
    weichen: { anmelden: [["frei", "Marktlokation ist frei", "noch dem LFA zugeordnet"]], anmeldungAntwort: L.weichen.anmeldungAntwort },
    schluss: [
      { wenn: "ende", titel: "Der Wechsel wird nicht weiterverfolgt", text: "Der LFA hat die Kündigung abgelehnt, der LFN meldet nicht an." },
      { wenn: "abgelehnt", titel: "Die Anmeldung ist abgelehnt", text: "Der LFN wird nicht zugeordnet. Er klärt den Grund und meldet bei Bedarf neu an. Hat der LFA schon abgemeldet, stellt der NB die 100-%-LF-Zuordnung her." },
      { wenn: "rest", gut: true, titel: "Der LFN ist der neuen Tranche zugeordnet", text: "Für den übrigen Anteil stellt der NB ab dem Lieferbeginn die 100-%-LF-Zuordnung her (Aktion 20)." },
      { wenn: "korrektur", gut: true, titel: "Die Kette ist abgeschlossen", text: "Der LFN ist ab Lieferbeginn zugeordnet. Der NB berichtigt die Anschrift und startet die Stammdatenänderung mit einer neuen 55616 noch einmal; bis dahin gelten die bisherigen Daten." },
      { gut: true, titel: "Die Kette ist abgeschlossen", text: "Der LFN ist ab Lieferbeginn zugeordnet, die Zuordnung des LFA endet zum selben Zeitpunkt." }],
    teile: kopie(L.teile), aktionen: aktionen,
    ebd: {
      E_0614: { fest: { "10": [false, "Es ist eine erzeugende Marktlokation oder Tranche."], "505": [false, "Der Termin liegt in der Zukunft."], "570": [true, "Die 55016 nennt einen festen Termin."], "610": [true, "Gewartet wird, bis sie da ist."] },
        normal: { "500": true, "550": false, "560": false, "580": true, "590": false, "600": false, "620": true, "630": false } },
      E_0607: { fest: { "10": [false, "Es ist eine erzeugende Marktlokation oder Tranche."], "500": ["monatserster", BEGINN], "520": ["abmeldungMonat", "Ergibt sich aus dem Eingang der Abmeldung."], "530": ["gv2", AUS_LAGE], "540": [true, "Die Tranche ist in der Direktvermarktung."], "560": [false, "Der Grund ist die Kündigung durch Kunde/LFN (ZT5)."], "600": [false, "Es ist keine Stilllegung."] },
        normal: { "550": false, "580": false, "590": true, "610": false, "620": false } },
      E_0622: { fest: { "10": [false, "Es ist eine erzeugende Marktlokation oder Tranche."], "300": ["gv1", AUS_LAGE], "310": ["gv2", AUS_LAGE], "400": ["formwechsel", AUS_LAGE], "405": ["andere", AUS_LAGE], "406": fristgerecht, "410": ["monatserster", BEGINN],
          "420": ["verkuerzt", AUS_LAGE], "430": ["monatVorlauf", EINGANG], "440": ["fuenfWerktage", EINGANG], "600": ["formwechsel", AUS_LAGE], "605": ["andere", AUS_LAGE], "610": fristgerecht, "620": ["monatserster", BEGINN], "630": fristgerecht,
          "800": ["monatserster", BEGINN], "805": ["andere", AUS_LAGE], "806": fristgerecht, "810": ["monatVorlauf", EINGANG], "830": ["direkt", AUS_LAGE] },
        normal: { "220": false, "250": true, "260": true, "270": false } },
      E_0623: { fest: { "10": [false], "400": ["neueTranche", AUS_LAGE], "410": ["angefragt"], "420": ["!lfaSchweigt"], "430": ["lfaWiderspruch"], "440": ["lfaA30"], "500": ["angefragt"], "510": ["!lfaWiderspruch", "Schweigen gilt als Zustimmung."],
          "520": [true, "Der LFA war der ganzen Marktlokation zugeordnet."], "530": ["rest", AUS_LAGE], "540": ["dvPflicht", AUS_LAGE] }, normal: { "450": false, "600": false } },
      E_0624: { fest: { "5": [true, "Die Anfrage kam um 06:31 Uhr."], "10": [false, "Es ist eine erzeugende Marktlokation oder Tranche."] }, normal: { "200": true, "210": false, "220": false } },
      E_0626: kopie(L.ebd.E_0626)
    },
    wege: [
      { id: "abgemeldet", text: "LFA meldet selbst ab", wenn: "!nbLf", wahl: { abmelden: { option: "ja" } } },
      { id: "direkt", text: "NB ordnet ohne Anfrage zu", wenn: "direkt", wahl: {} },
      { id: "angefragt", text: "NB fragt LFA an", wenn: "!direkt", wahl: { abmelden: { option: "nein" }, anfrageAntwort: { option: "ja" } } },
      { id: "schweigt", text: "LFA antwortet nicht", wenn: "!direkt", wahl: { abmelden: { option: "nein" }, anfrageAntwort: { option: "keine" } } },
      { id: "widerspricht", text: "LFA widerspricht", wenn: "!direkt", wahl: { abmelden: { option: "nein" }, anfrageAntwort: { option: "nein", antworten: { E_0624: { "220": true } } } } },
      { id: "kuendigungAbgelehnt", text: "LFA lehnt schon die Kündigung ab", wenn: "kuendigung", wahl: { kuendigungAntwort: { option: "nein", antworten: { E_0614: { "580": false } } }, nachAblehnung: { option: "anmelden" }, anfrageAntwort: { option: "nein", antworten: { E_0624: { "220": true } } } } },
      { id: "messung", text: "Viertelstundenmessung ist nicht möglich", wahl: { anfragen: { option: "nein", antworten: { E_0622: { "250": false } } }, anmeldungAntwort: { option: "nein", antworten: { E_0622: { "250": false } } } } },
      { id: "abweichung", text: "LFN erwartet andere Stammdaten", wahl: { rueckmelden: { option: "nein" } } }],
    aufgaben: [auf("kuendigen"), kuendigungAntwort, auf("nachAblehnung"), abmelden, abmeldungAntwort, auf("anmelden"), anfragen, anfrageAntwort, anmeldungAntwort, auf("beenden"), auf("aufheben"), stammdaten, rueckmelden, auf("bearbeitungsstand")],
    nachrichten: nachrichten,
    namen: Object.assign({}, L.namen, { "9991000002107": "iMS", "9991000002404": "Veräußerungsform der erzeugenden Marktlokation", "9991000002420": "Marktprämie", "9991000002446": "Sonstige Direktvermarktung ohne gesetzliche Vergütung",
      "9991000002066": "Empfänger der Vergütung zur Einspeisung", "9991000002264": "Kunde", "9991000002090": "Tranchengröße", "9991000003014": "prozentuale Aufteilung", "9992000000034": "Erzeugung mit einer Messlokation",
      "9992000001066": "Marktlokation der Struktur", "9992000001214": "Messlokation der Struktur", "9992000001058": "Technische Ressource der Struktur" })
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufErzeugung);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufErzeugung;
