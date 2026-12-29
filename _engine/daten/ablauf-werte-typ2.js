// ablauf-werte-typ2.js - Ablauf „Werte nach Typ 2 und ESA Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau und
// Schreibweise wie in ablauf-lieferbeginn.js, der Lastgang kommt aus ablauf-messwerte.js. Grundlage: WiM Strom Teil 2 (BK6-24-174),
// Kap. 3.2 Werte nach Typ 2 an NB oder LF und Kap. 4.1 bis 4.4 Anfrage und Übermittlung von Werten durch und an den ESA, dazu die
// Codeliste der Konfigurationen, Kap. 4.6. Die Abrechnung (Kap. 4.5) steht in ablauf-msb-abrechnung.js.
//
// `anlass` der Ausgangslage ist, wer Werte erhält: ESA, NB oder LFN. Die Bestellung von NB und LF regelt GPKE Teil 3, hier folgt nur die
// Übermittlung. Der ESA fragt an (35003), erhält ein Angebot (15003), bestellt (17007) und kann vor dem Beginn stornieren (39002).
// `danach` nennt, wie es weitergeht: nichts, storno, esa (17008, der ESA beendet) oder msb (21042, der MSB beendet).
var ablaufWerteTyp2 = (function (L, W) {
  "use strict";
  // Messprodukte: Code, Text, Ebene, `pflicht` laut Codeliste, `smgw` direkt aus dem Gateway (die Werte kommen dann nicht per EDIFACT)
  var PRODUKTE = { maloPflicht: { code: "9991000003056", ebene: "malo", pflicht: true, text: "Marktlokation, Lastgang Wirkarbeit" }, meloPflicht: { code: "9991000000771", ebene: "melo", pflicht: true, text: "Messlokation, Lastgang Wirkarbeit Verbrauch" },
    meloRoh: { code: "9991000000416", ebene: "melo", text: "Messlokation, Rohdaten Lastgang Verbrauch (optional)" }, meloSmgw: { code: "9991000003121", ebene: "melo", pflicht: true, smgw: true, text: "Messlokation, Lastgang Verbrauch direkt aus dem SMGW" } };
  var KEIN_ESA = ["!esa", "Hier geht es nicht um den ESA."], KEIN_ANGEBOT = ["!angeboten", "Der MSB hat die Anfrage abgelehnt."], KEINE_BESTELLUNG = ["!bestellt", "Der ESA bestellt nicht."], NEIN = ["!angenommen", "Der MSB hat die Bestellung abgelehnt."], WEG = ["storniert", "Die Bestellung ist storniert."];
  var BINDUNG = 2, WT2 = function (nach) { return { art: "ÜT", nach: nach, wt: 2 }; }, INTERVALL = "Häufigkeit und Frist stehen im bestellten Messprodukt.";
  var a = function (teil, nr, titel, von, an, pids, wenn, ohne, mehr) { return Object.assign({ teil: teil, nr: nr, titel: titel, von: von, an: an, pids: pids, wenn: wenn, ohne: ohne }, mehr); };
  var KEIN_STORNO = "Der ESA storniert nicht.", LAEUFT = ["esa", "angeboten", "bestellt", "angenommen", "!storniert"], LAEUFT_NICHT = [KEIN_ESA, KEIN_ANGEBOT, KEINE_BESTELLUNG, NEIN, WEG];
  var aktionen = [
    a("B", "1", "Anfrage von Werten", "ESA", "MSB", ["35003"], "esa", KEIN_ESA[1], { fristText: "keine", hinweis: "Mit dem Wunschtermin für die erste Übermittlung. Vertrag und Einwilligung des Anschlussnutzers liegen dem MSB schon vor." }),
    a("B", "2", "Angebot zur / Ablehnung der Anfrage", "MSB", "ESA", ["15003", "21033"], "esa", KEIN_ESA[1], { frist: { art: "ÜT", nach: "35003", wt: 5 }, hinweis: "Das Angebot nennt Kosten, frühesten Beginn und Bindungsfrist." }),
    a("B", "3", "Bestellung", "ESA", "MSB", ["17007"], ["esa", "angeboten", "bestellt"], [KEIN_ESA, KEIN_ANGEBOT, KEINE_BESTELLUNG[1]]),
    a("B", "4", "Antwort auf Bestellung", "MSB", "ESA", ["19011", "19012"], ["esa", "angeboten", "bestellt"], [KEIN_ESA, KEIN_ANGEBOT, KEINE_BESTELLUNG[1]], { frist: WT2("17007") }),
    a("B", "5", "Stornierung einer bestätigten Bestellung", "ESA", "MSB", ["39002"], ["esa", "angeboten", "bestellt", "angenommen", "storno"], [KEIN_ESA, KEIN_ANGEBOT, KEINE_BESTELLUNG, NEIN, KEIN_STORNO], { fristText: "unverzüglich nach Feststellung des Stornierungsbedarfs", hinweis: "Nur solange die Übermittlung noch nicht begonnen hat." }),
    a("B", "6", "Antwort auf Stornierung einer bestätigten Bestellung", "MSB", "ESA", ["19013", "19014"], ["esa", "angeboten", "bestellt", "angenommen", "storno"], [KEIN_ESA, KEIN_ANGEBOT, KEINE_BESTELLUNG, NEIN, KEIN_STORNO], { frist: WT2("39002"), hinweis: "Bereits angefallenen Aufwand kann der MSB abrechnen." }),
    a("U", "1", "Werte", "MSB", "ESA", ["13027"], LAEUFT.concat("!smgw"), LAEUFT_NICHT.concat("Der ESA erhält die Werte per XML direkt aus dem iMS."), { fristText: "nach der Bestellung", hinweis: INTERVALL + " Gezeigt ist der erste Tag." }),
    a("E", "1", "Beendigung der Übermittlung von Werten", "ESA", "MSB", ["17008"], LAEUFT.concat("esaBeendet"), LAEUFT_NICHT.concat("Der ESA beendet die Übermittlung nicht."), { fristText: "unverzüglich nach dem Ende des Bedarfs" }),
    a("E", "2", "Antwort auf Beendigung", "MSB", "ESA", ["19011_E", "19012_E"], LAEUFT.concat("esaBeendet"), LAEUFT_NICHT.concat("Der ESA beendet die Übermittlung nicht."), { frist: WT2("17008") }),
    a("M", "1", "Information über die Beendigung der Übermittlung von Werten", "MSB", "ESA", ["21042"], LAEUFT.concat("msbBeendet"), LAEUFT_NICHT.concat("Der MSB beendet die Übermittlung nicht."), { fristText: "unverzüglich nach Kenntnis vom Ende", hinweis: "Etwa weil der Messstellenbetrieb endet oder die Technik es nicht mehr zulässt." }),
    a("T", "1", "Werte an NB", "MSB", "NB", ["13027_N"], "nb", "Hier erhält der NB keine Werte.", { fristText: "nach der bestellten Konfiguration" }),
    a("T", "2", "Werte an LF", "MSB", "LFN", ["13027_L"], "lf", "Hier erhält der LF keine Werte.", { fristText: "nach der bestellten Konfiguration" })];

  // ---- Aufgaben ----
  var SMGW = "Bei Werten aus dem SMGW nennt die Antwort die IP-Adresse des Gateways.";
  var aufgaben = [
    { id: "anfragen", rolle: "ESA", wenn: "esa", titel: "Werte beim MSB anfragen", optionen: [{ id: "senden", text: "Anfrage senden", nachrichten: ["35003"] }] },
    { id: "anfragePruefen", rolle: "MSB", wenn: "esa", titel: "Anfrage prüfen", auf: "35003", baeume: [{ ebd: "E_0252" }], optionen: [{ id: "ja", text: "Angebot senden", codes: [""], nachrichten: ["15003"], setzt: { angeboten: true } }, { id: "nein", text: "Anfrage ablehnen", codes: ["A02", "A03", "A04", "A05", "A06", "A07"], nachrichten: ["21033"], setzt: { angeboten: false } }] },
    { id: "bestellen", rolle: "ESA", wenn: ["esa", "angeboten"], titel: "Über das Angebot entscheiden", auf: "15003", optionen: [{ id: "ja", text: "Angebot annehmen und bestellen", nachrichten: ["17007"], setzt: { bestellt: true } }, { id: "nein", text: "Nicht bestellen", nachrichten: [], setzt: { bestellt: false } }] },
    { id: "bestellungPruefen", rolle: "MSB", wenn: ["esa", "bestellt"], titel: "Bestellung prüfen", auf: "17007", baeume: [{ ebd: "E_0256" }], hinweis: SMGW, optionen: [{ id: "ja", text: "Bestellung bestätigen", codes: ["A11"], nachrichten: ["19011"], setzt: { angenommen: true, storniert: false } }, { id: "nein", text: "Bestellung ablehnen", codes: ["A01", "A04", "A05", "A06", "A07", "A08", "A09", "A10"], nachrichten: ["19012"], setzt: { angenommen: false } }] },
    { id: "stornieren", rolle: "ESA", wenn: ["esa", "angenommen", "storno"], titel: "Bestellung stornieren", auf: "19011", optionen: [{ id: "senden", text: "Stornierung senden", nachrichten: ["39002"] }] },
    { id: "stornoPruefen", rolle: "MSB", wenn: ["esa", "angenommen", "storno"], titel: "Stornierung prüfen", auf: "39002", baeume: [{ ebd: "E_0257" }], optionen: [{ id: "ja", text: "Stornierung bestätigen", codes: ["A04"], nachrichten: ["19013"], setzt: { storniert: true } }, { id: "nein", text: "Stornierung ablehnen", codes: ["A02", "A03"], nachrichten: ["19014"], setzt: { storniert: false } }] },
    { id: "liefern", rolle: "MSB", wenn: ["esa", "angenommen", "!storniert", "!smgw"], titel: "Werte übermitteln", optionen: [{ id: "senden", text: "Werte des ersten Tages senden", nachrichten: ["13027"] }] },
    { id: "beenden", rolle: "ESA", wenn: ["esa", "angenommen", "!storniert", "esaBeendet"], titel: "Übermittlung beenden", hinweis: "Nur bei einem Abo.", optionen: [{ id: "senden", text: "Beendigung senden", nachrichten: ["17008"] }] },
    { id: "beendigungPruefen", rolle: "MSB", wenn: ["esa", "angenommen", "!storniert", "esaBeendet"], titel: "Beendigung prüfen", auf: "17008", baeume: [{ ebd: "E_0254" }], optionen: [{ id: "ja", text: "Beendigung bestätigen", codes: ["A05"], nachrichten: ["19011_E"], setzt: { beendet: true } }, { id: "nein", text: "Beendigung ablehnen", codes: ["A02", "A03", "A04"], nachrichten: ["19012_E"], setzt: { beendet: false } }] },
    { id: "msbBeendet", rolle: "MSB", wenn: ["esa", "angenommen", "!storniert", "msbBeendet"], titel: "ESA über das Ende informieren", optionen: [{ id: "senden", text: "Information senden", nachrichten: ["21042"], setzt: { beendet: true } }] },
    { id: "typ2", rolle: "MSB", wenn: "!esa", titel: "Bestellte Werte übermitteln", optionen: [{ id: "nb", text: "Werte an den NB senden", wenn: "nb", nachrichten: ["13027_N"] }, { id: "lf", text: "Werte an den LF senden", wenn: "lf", nachrichten: ["13027_L"] }] }];

  // ---- Nachrichten ----
  var BGM = ["BGM+Z57", "1001", "=Z57"], AJT = "Einzelheiten zu einer Anpassung/Änderung", ORT = ["LOC+172", "3225", "lokation"];
  // Das Messprodukt steht unter LIN mit Z67 (aus dem Backend) oder Z68 (aus dem SMGW)
  var produkt = function (mehr) { return [["!smgw", "LIN+Z67"], ["smgw", "LIN+Z68"]].map(function (x) { return { wenn: x[0], felder: [[x[1], "1082", "=1"], ["PIA+5", "7140", "produkt", x[1]], ["PIA+5", "7143", "=Z11", x[1]]].concat(mehr(x[1], x[0] === "smgw")) }; }); };
  var ordrsp = function (zeit, bezug, mehr, bei) { return { format: "ORDRSP", von: "MSB", an: "ESA", zeit: zeit, bezug: bezug, bezugFeld: "RFF+ON", felder: [BGM, ["AJT", "4465", "antwortcode", "", AJT], ["AJT", "1082", "ebd", "", AJT]].concat(mehr), felderBei: bei || [] }; };
  var abo = function (wert) { return [["IMD", "7081", wert, "", "Abonnement"]]; }, storno = function () { return { format: "ORDRSP", von: "MSB", an: "ESA", zeit: ["X", 1, "10:00"], bezug: "39002", bezugFeld: "RFF+ACW", felder: [BGM, ["AJT", "4465", "antwortcode", "", AJT], ["AJT", "1082", "ebd", "", AJT]] }; };
  var werte = function (an, bezug) { return Object.assign({ format: "MSCONS", von: "MSB", an: an, zeit: ["W", 0, "09:00"], felder: [["BGM+Z83", "1001", "=Z83"], ORT].concat(bezug ? [] : [["RFF+AGI", "1154", "nummer"]]), positionen: { aus: "gang", felder: [["LIN", "1082", "nr", "", "lfd. Position"], ["PIA+5", "7140", "obis"], ["QTY+220", "6063", "=220"], ["QTY+220", "6060", "wert"], ["DTM+163", "2380", "ab"], ["DTM+164", "2380", "ende"]] } }, bezug ? { bezug: bezug, bezugFeld: "RFF+AGI" } : {}); };
  var nachrichten = {
    "35003": { format: "REQOTE", von: "ESA", an: "MSB", zeit: ["A", 0, "10:00"], felder: [BGM, ["DTM+76", "2380", "beginn"], ORT], felderBei: produkt(function (u, smgw) { return smgw ? [["FTX+Z17", "4440", "uri4", u], ["FTX+Z17", "4440", "uri6", u, "", 1], ["FTX+Z24", "4440", "aussteller", u], ["FTX+Z23", "4440", "nutzer", u]] : []; }) },
    "15003": { format: "QUOTES", von: "MSB", an: "ESA", zeit: ["A", 3, "10:00"], bezug: "35003", bezugFeld: "RFF+AAV", felder: [BGM, ["DTM+469", "2380", "beginn"], ["DTM+273", "2380", "=" + BINDUNG + " Wochen"], ORT],
      felderBei: produkt(function (u, smgw) { return [["PIA+Z02", "7140", "artikel", u], ["PRI+CAL", "5118", "preis1", u], ["PRI+CAL", "5387", "preisart1", u], ["PRI+CAL", "5284", "=1", u], ["PRI+CAL", "6411", "=H87", u]].concat(smgw ? [] : [["PIA+5", "7140", "obis", u, "OBIS-Kennzahl für Werte nach Typ 2 Backend"], ["PIA+5", "7143", "=SRW", u, "OBIS-Kennzahl für Werte nach Typ 2 Backend"]]); }),
      exemplare: [["LIN+Z67", "!smgw"], ["LIN+Z68", "smgw"]].map(function (x) { return { gruppe: "PRI+CAL", unter: x[0], saetze: [{ wenn: ["abo", x[1]], felder: [["PRI+CAL", "5118", "preisBetrieb"], ["PRI+CAL", "5387", "=Z03"], ["PRI+CAL", "5284", "=1"], ["PRI+CAL", "6411", "=DAY"]] }] }; }) },
    "21033": { format: "IFTSTA", von: "MSB", an: "ESA", zeit: ["A", 3, "10:00"], bezug: "35003", bezugFeld: "RFF+AAV", felder: [ORT, ["STS+Z20", "9013", "antwortcode"], ["STS+Z20", "1131", "ebd"]] },
    "17007": { format: "ORDERS", von: "ESA", an: "MSB", zeit: ["O", 0, "10:00"], bezug: "15003", bezugFeld: "RFF+AAG", felder: [BGM, ["DTM+203", "2380", "beginn"]].concat(abo("aboCode")) },
    "19011": ordrsp(["O", 1, "10:00"], "17007", abo("aboCode"), [{ wenn: "smgw", felder: [["LIN", "1082", "=1", "", "Positionsdaten"], ["FTX+Z27", "4440", "ip"]] }]),
    "19012": ordrsp(["O", 1, "10:00"], "17007", abo("aboCode")),
    "39002": { format: "ORDCHG", von: "ESA", an: "MSB", zeit: ["X", 0, "10:00"], bezug: "17007", bezugFeld: "RFF+ON", felder: [BGM] },
    "19013": storno(), "19014": storno(),
    "13027": werte("ESA", "17007"), "13027_N": werte("NB"), "13027_L": werte("LFN"),
    "17008": { format: "ORDERS", von: "ESA", an: "MSB", zeit: ["E", 0, "10:00"], bezug: "17007", bezugFeld: "RFF+ACW", felder: [BGM, ["DTM+203", "2380", "ende"]].concat(abo("=Z02")) },
    "19011_E": ordrsp(["E", 1, "10:00"], "17008", abo("=Z02")), "19012_E": ordrsp(["E", 1, "10:00"], "17008", abo("=Z02")),
    "21042": { format: "IFTSTA", von: "MSB", an: "ESA", zeit: ["E", 0, "10:00"], bezug: "17007", bezugFeld: "RFF+AGI", felder: [["STS+Z21", "4405", "=105"], ["DTM+93", "2380", "ende"]] }
  };
  var zweier = function (von, an, inhalt, start, antwort) { return { rollen: [von, an], start: start, antwort: antwort, inhalt: inhalt }; }, opt = function (wenn, inhalt) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: inhalt }] }; };
  var angebotstag = function (l, F) { return F.werktag(l.anfrage, 3); }, bindungBis = function (l, F) { return F.plusTage(angebotstag(l, F), 7 * BINDUNG); }, PREIS = /^\d{1,6}(\.\d{1,6})?$/, beendet = function (l) { return l.danach === "esa" || l.danach === "msb"; };

  return {
    id: "werteTyp2", titel: "Werte nach Typ 2 und ESA Strom", gruppe: "WiM Strom", umfang: "der ESA fragt Werte beim MSB an, bestellt, storniert oder beendet, dazu bestellte Werte an NB und LF", seite: L.seite, hauptteil: "B",
    rollen: { ESA: "Energieserviceanbieter des Anschlussnutzers", MSB: "Messstellenbetreiber", NB: "Netzbetreiber", LFN: "Lieferant" }, kurz: { LFN: "LF" },
    ohneRolle: { ESA: { wenn: "!esa", text: KEIN_ESA[1] }, NB: { wenn: "!nb", text: "Hier erhält der NB keine Werte." }, LFN: { wenn: "!lf", text: "Hier erhält der LF keine Werte." } },
    faelle: [{ id: "abo", text: "ESA, Abo" }, { id: "einmalig", text: "ESA, einmalig" }, { id: "smgw", text: "ESA, direkt aus dem SMGW" }, { id: "storno", text: "ESA storniert" }, { id: "esa", text: "ESA beendet das Abo" }, { id: "msb", text: "MSB beendet das Abo" }, { id: "nb", text: "Werte an den NB" }, { id: "lf", text: "Werte an den LF" }],
    lage: {
      termine: function (beginn, F, fall) {
        var ende = F.plusTage(beginn.slice(0, 8) + "28", 4).slice(0, 8) + "01";
        return { anlass: fall === "nb" ? "NB" : fall === "lf" ? "LFN" : "ESA", art: fall === "einmalig" ? "Z03" : "Z01", produkt: fall === "smgw" ? "meloSmgw" : fall === "einmalig" ? "meloPflicht" : "maloPflicht", danach: { storno: "storno", esa: "esa", msb: "msb" }[fall] || "nichts",
          anfrage: F.werktag(beginn, -13), bestellung: F.werktag(beginn, -8), stornoAm: F.werktag(beginn, -4), endeAm: F.werktag(ende, -5), ende: ende, preisEinrichtung: "25.00", preisBetrieb: "0.05", preisEinmalig: "4.50", nummer: "BESTELLUNG0001", ESA: "9900000000707" }; },
      merkmale: function (l, F) { var p = PRODUKTE[l.produkt], e = l.anlass === "ESA"; return { esa: e, nb: l.anlass === "NB", lf: l.anlass === "LFN", abo: l.art === "Z01", smgw: e && !!p.smgw, pflicht: !!p.pflicht, malo: p.ebene === "malo", storno: e && l.danach === "storno", esaBeendet: e && l.danach === "esa", msbBeendet: e && l.danach === "msb", zuSpaet: e && l.bestellung > bindungBis(l, F) }; },
      // A = Anfrage, O = Bestellung, X = Stornierung, W = erste Werte, E = Mitteilung zum Ende
      anker: function (l, F) { return { A: l.anfrage, O: l.bestellung, X: l.stornoAm, W: F.plusTage(l.beginn, 1), E: l.endeAm }; },
      frist: function (l, F, x) { return x.teil === "B" && x.nr === "3" ? { art: "ÜT", bis: bindungBis(l, F) } : null; },
      werte: function (l, alle, F) {
        var p = PRODUKTE[l.produkt], ja = l.art === "Z01";
        return { beginn: F.datum(l.beginn), ende: F.datum(l.ende), lokation: l[p.ebene], produkt: p.code, obis: W.OBIS.gang, aboCode: l.art, nummer: l.nummer, artikel: ja ? [p.code + "-01", p.code + "-02"] : p.code + "-03", preis1: ja ? l.preisEinrichtung : l.preisEinmalig, preisart1: ja ? "Z01" : "Z02", preisBetrieb: l.preisBetrieb,
          uri4: "https://192.0.2.10:8443/werte", uri6: "https://[2001:db8::10]:8443/werte", aussteller: "CN=ESA.CA,O=SM-PKI-DE,C=DE", nutzer: "CN=BEISPIEL.ESA,O=SM-PKI-DE,C=DE", ip: "192.0.2.20", ESA: l.ESA, gang: W.viertel(F, l.beginn, F.plusTage(l.beginn, 1), function (i) { return String(W.PROFIL(i) / 100); }) }; },
      angaben: function (l) { var e = l.anlass === "ESA"; return { rollen: ["MSB", l.anlass], verschieden: [["MSB", l.anlass]], bilanzkreise: [], anker: e ? ["A", "O"].concat(l.danach === "storno" ? "X" : "W", beendet(l) ? "E" : []) : ["W"],
        termine: [["beginn", "Beginn"]].concat(e ? [["anfrage", "Anfrage"], ["bestellung", "Bestellung"]] : [], e && l.danach === "storno" ? [["stornoAm", "Stornierung"]] : [], e && beendet(l) ? [["endeAm", "Mitteilung"], ["ende", "Ende"]] : []) }; },
      einwaende: function (l, feld, F) {
        if (l.anlass !== "ESA") { feld("nummer", /^[A-Za-z0-9_-]{1,35}$/.test(l.nummer), "Nummer der Bestellung: 1 bis 35 Buchstaben und Ziffern."); feld("produkt", !PRODUKTE[l.produkt].smgw, "Werte aus dem SMGW kommen nicht per EDIFACT."); return; }
        var angebot = angebotstag(l, F);
        feld("bestellung", l.bestellung > angebot, "Bestellt wird nach dem Angebot am " + F.datumMitTag(angebot) + ".");
        feld("beginn", F.werktag(l.bestellung, 1) < l.beginn, "Die Kette zeigt einen Beginn nach der Antwort auf die Bestellung.");
        if (l.danach === "storno") feld("stornoAm", l.stornoAm > F.werktag(l.bestellung, 1) && F.werktag(l.stornoAm, 1) <= l.beginn, "Stornieren kann der ESA nach der Bestätigung und vor dem Beginn.");
        if (beendet(l)) { feld("danach", l.art === "Z01", "Nur ein Abo lässt sich beenden."); feld("ende", l.ende > l.endeAm, "Das Ende liegt nach der Mitteilung."); feld("endeAm", l.endeAm > F.plusTage(l.beginn, 1), "Beendet wird nach den ersten Werten, davor storniert der ESA."); }
        (l.art === "Z01" ? ["preisEinrichtung", "preisBetrieb"] : ["preisEinmalig"]).forEach(function (k) { feld(k, PREIS.test(l[k]), "Preis: Zahl in EUR mit höchstens sechs Nachkommastellen und Punkt."); });
      },
      lokation: function (l) { return PRODUKTE[l.produkt].ebene; },
      kurz: function (l, F) { return { ESA: "Anfrage des ESA, Beginn ", NB: "Werte an den NB ab ", LFN: "Werte an den LF ab " }[l.anlass] + F.datumMitTag(l.beginn); },
      felder: [["Vorgang"], ["stand", "Formatstand"], ["anlass", "Wer erhält die Werte?", "breit"], ["produkt", "Messprodukt", "breit"], ["art", "Umfang", "breit"], ["danach", "Wie geht es weiter?", "breit"], ["anfrage", "Anfrage am"], ["bestellung", "Bestellung am"], ["beginn", "Erste Werte ab"], ["stornoAm", "Stornierung am"], ["endeAm", "Beendigung mitgeteilt am"], ["ende", "Ende der Übermittlung"], ["nummer", "Nummer der Bestellung"],
        ["Preise in EUR"], ["preisEinrichtung", "Einrichtung, je Auftrag"], ["preisBetrieb", "Betrieb, je Tag"], ["preisEinmalig", "Einmalige Übermittlung"], ["Marktpartner (MP-ID)"], ["ESA", "ESA"], ["MSB", "MSB"], ["NB", "NB"], ["LFN", "LF"], ["Lokation"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"]],
      schalter: {},
      auswahl: { anlass: [["ESA", "Der ESA", ["ESA", "art", "danach", "anfrage", "bestellung"]], ["NB", "Der NB, aus einer bestellten Konfiguration", ["NB", "nummer"]], ["LFN", "Der LF, aus einer bestellten Konfiguration", ["LFN", "nummer"]]],
        produkt: Object.keys(PRODUKTE).map(function (k) { return [k, PRODUKTE[k].text, [PRODUKTE[k].ebene]]; }), art: [["Z01", "Abo, regelmäßige Übermittlung", ["preisEinrichtung", "preisBetrieb"]], ["Z03", "Einmalige Übermittlung", ["preisEinmalig"]]],
        danach: [["nichts", "Die Übermittlung läuft", []], ["storno", "Der ESA storniert vor dem Beginn", ["stornoAm"]], ["esa", "Der ESA beendet das Abo", ["endeAm", "ende"]], ["msb", "Der MSB beendet das Abo", ["endeAm", "ende"]]] }
    },
    start: {}, abgeleitet: {}, tatsachen: {}, weichen: {}, reihenfolge: [["esaBeendet", ["B", "U", "E"]], ["msbBeendet", ["B", "U", "M"]], ["esa", ["B", "U"]], [[], ["T"]]],
    schluss: [
      { wenn: "!esa", gut: true, titel: "Die bestellten Werte liegen vor", text: "Derzeit nennt die Codeliste der Konfigurationen für NB und LF kein Messprodukt aus dem Back-End des MSB (Kap. 4.5), nur solche direkt aus dem SMGW (Kap. 4.4). Der Ablauf zeigt, wie die 13027 dann aussieht." },
      { wenn: "!angeboten", titel: "Der MSB hat die Anfrage abgelehnt", text: "Bei Bedarf stimmen MSB und ESA das weitere Vorgehen bilateral ab." }, { wenn: "!bestellt", titel: "Der ESA bestellt nicht", text: "Mit Ablauf der Bindungsfrist verfällt das Angebot." },
      { wenn: "!angenommen", titel: "Der MSB hat die Bestellung abgelehnt", text: "Bei Bedarf stimmen MSB und ESA das weitere Vorgehen bilateral ab." }, { wenn: "storniert", gut: true, titel: "Die Bestellung ist storniert", text: "Angefallenen Aufwand kann der MSB in Rechnung stellen." },
      { wenn: "beendet", gut: true, titel: "Die Übermittlung endet zum genannten Termin", text: "Was bis dahin geliefert ist, rechnet der MSB ab (Kette „Abrechnung Messstellenbetrieb Strom“)." }, { wenn: "smgw", gut: true, titel: "Der ESA erhält Werte direkt aus dem Gateway", text: "Der MSB richtet die Übermittlung ein. Die Werte kommen per XML und nicht als MSCONS." },
      { gut: true, titel: "Der ESA erhält die bestellten Werte", text: "Die Leistung rechnet der MSB ab (Kette „Abrechnung Messstellenbetrieb Strom“)." }],
    teile: [{ id: "B", titel: "Anfrage und Bestellung", quelle: "WiM Strom Teil 2, Kap. 4.1", diagramm: zweier("ESA", "MSB", ["1", "2", opt("bei Annahme des Angebots", ["3", "4", opt("bei Stornierung", ["5", "6"])])], ["1", "3", "5"], ["2", "4", "6"]) },
      { id: "U", titel: "Übermittlung an ESA", quelle: "WiM Strom Teil 2, Kap. 4.2", diagramm: zweier("MSB", "ESA", ["1"], [], []) }, { id: "E", titel: "Beendigung durch ESA", quelle: "WiM Strom Teil 2, Kap. 4.3", diagramm: zweier("ESA", "MSB", ["1", "2"], ["1"], ["2"]) }, { id: "M", titel: "Beendigung durch MSB", quelle: "WiM Strom Teil 2, Kap. 4.4", diagramm: zweier("MSB", "ESA", ["1"], [], []) },
      { id: "T", titel: "Werte nach Typ 2 an NB oder LF", quelle: "WiM Strom Teil 2, Kap. 3.2", diagramm: { rollen: ["MSB", "NB", "LFN"], start: [], antwort: [], inhalt: [{ art: "alt", zweige: [{ wenn: "wenn Übermittlung an NB notwendig", inhalt: ["1"] }, { wenn: "wenn Übermittlung an LF notwendig", inhalt: ["2"] }] }] } }],
    aktionen: aktionen,
    ebd: {
      E_0252: { fest: { "1": ["pflicht", "Steht in der Codeliste der Konfigurationen."], "7": ["malo", "Steht in der Anfrage."] }, normal: { "2": true, "3": true, "4": true, "5": true, "6": true, "8": true } },
      E_0256: { fest: { "1": ["zuSpaet", "Ergibt sich aus Angebot und Bestellung."], "3": ["abo", "Steht in der Bestellung."], "10": ["malo", "Steht in der Anfrage."] }, normal: { "2": false, "4": true, "5": true, "6": true, "7": true, "8": true, "9": true, "11": true } },
      E_0257: { fest: { "1": [true, "Die Bestellung ist bestätigt."], "2": ["abo", "Steht in der Bestellung."] }, normal: { "3": false, "4": false } }, E_0254: { fest: { "1": [true, "Nur ein Abo lässt sich beenden."] }, normal: { "2": true, "3": false, "4": false } } },
    wege: [{ id: "ueblich", text: "Üblicher Weg", wahl: {} }, { id: "technik", text: "Gerätetechnik reicht nicht", wenn: "esa", wahl: { anfragePruefen: { option: "nein", antworten: { E_0252: { "6": false } } } } }, { id: "nichtBestellt", text: "ESA bestellt nicht", wenn: "esa", wahl: { bestellen: { option: "nein" } } },
      { id: "widerrufen", text: "Einwilligung widerrufen", wenn: "esa", wahl: { bestellungPruefen: { option: "nein", antworten: { E_0256: { "8": false } } } } }],
    aufgaben: aufgaben, nachrichten: nachrichten, namen: Object.assign({}, L.namen, W.NAMEN, Object.keys(PRODUKTE).reduce(function (n, k) { var p = PRODUKTE[k]; n[p.code] = p.text; [["-01", "Einrichtung"], ["-02", "Betrieb"], ["-03", "einmalige Übermittlung"]].forEach(function (x) { n[p.code + x[0]] = p.text + ", " + x[1]; }); return n; }, {}))
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMesswerte === "undefined" ? require("./ablauf-messwerte.js") : ablaufMesswerte);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufWerteTyp2);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufWerteTyp2;
