// ablauf-msb-abrechnung.js - Ablauf „Abrechnung Messstellenbetrieb Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau
// und Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: WiM Strom Teil 1 (BK6-24-174), Kap. 3.6.2.3 Preisblatt an den LF,
// 3.6.3.8 Abrechnung gegenüber dem LF, 3.7 Dienstleistungen, 5 Preisblatt an den NB und 6 Abrechnung gegenüber dem NB, dazu WiM Strom
// Teil 2, Kap. 4.5 Abrechnung einer für den ESA erbrachten Leistung.
//
// `art` nennt, was abgerechnet wird. Jede Art hat eigene Sequenzdiagramme, Entscheidungsbäume und Zusätze der Prüf-IDs:
//   lf       mME oder iMS an den LF, wenn er zahlt (31009)          Zusatz „_L“, E_0210 und E_0243
//   nb       Anteil des NB am iMS (31009)                           Zusatz „_N“, E_0566 bis E_0569
//   geraete  Geräte, die der MSBA dem MSBN überlassen hat (31003)   Zusatz „_G“, E_0259 und E_0261
//   esa      Werte für einen ESA (31009, Rechnungstyp KON)          Zusatz „_E“, E_0264 bis E_0267; `leistung`: Teil der Bestellung
// Der Zahl nach dem Zusatz folgt die zweite Fassung: „31009_L2“ ist die neue Rechnung nach dem Storno.
// `fehler`: Der Rechnungssteller hat sich beim Preis geirrt und merkt es erst durch eine Ablehnung oder nach der Zahlung.
var ablaufMsbAbrechnung = (function (L, M) {
  "use strict";
  var UST = 19, ZIEL_WT = 14, runde = function (x) { return Math.round((x + (x < 0 ? -1e-9 : 1e-9)) * 100) / 100; };
  var tage = function (l) { var t = function (s) { return Date.parse(s + "T00:00:00Z"); }; return Math.round((t(l.bis) - t(l.beginn)) / 864e5); };
  var istKauf = function (l) { return l.art === "geraete" && l.angebot === "Z07"; }, frei = function (l) { return l.art === "lf" && !!l.individuell; }, mitPreisblatt = function (l) { return l.art === "nb" || l.art === "lf" && !frei(l); };
  // Je Stück und nicht je Tag: gekaufte Geräte, dazu Einrichtung und einmalige Übermittlung für den ESA
  var jeStueck = function (l) { return istKauf(l) || l.art === "esa" && l.leistung !== "02"; }, ESA_PRODUKT = "9991000003056";

  // ---- Prüfweg einer Rechnung mit einer Position ----
  // Prüfschritte, die eine richtige Rechnung mit „ja“ beantwortet, je Baum; alle übrigen „nein“. `fehler`: Schritt mit anderer Antwort
  var JA = { E_0210: "10 20 40 50 80 110 120 130 301 302 303 304 309 310 345 510 520 540", E_0259: "10 20 40 50 80 100 110 120 300 310 320 345 350 510 520 540",
    E_0566: "10 20 40 50 75 77 80 100 115 125 130 301 302 303 304 310 345 510 520 540", E_0568: "1 10 20 40 50 75 77 80 100 115 125 130 301 302 303 304 310 345 510 520 540", E_0567: "",
    E_0264: "10 20 40 60 300 310 320 330 350 510 520 540", E_0266: "1 10 20 40 60 300 310 320 330 350 510 520 540", E_0265: "" }, POSITIONSFEHLER = { E_0264: "450", E_0266: "450" };
  var JE = { E_0210: { "95": "preisblatt", "100": "preisblatt", "300": "preisblatt" } };
  function geprueft(ebd, anders) {
    return [{ ebd: ebd, weg: function (lauf, baum) {
      var weg = [], ja = JA[ebd].split(" "), je = JE[ebd] || {}, nr = Object.keys(baum.verzweigungen).sort(function (x, y) { return x - y; })[0];
      while (baum.verzweigungen[nr] && weg.length < 99) {
        var a = nr in je ? !!lauf.merkmale[je[nr]] : nr === (POSITIONSFEHLER[ebd] || "390") ? !!anders : ja.indexOf(nr) >= 0;
        if (nr === anders) a = !a;
        weg.push(nr + (a ? "j" : "n")); nr = baum.verzweigungen[nr].find(function (v) { return v[0] === a; })[1];
      }
      return weg.join(" ");
    } }];
  }

  // ---- Je Art: wer stellt die Rechnung, wer zahlt ----
  var ARTEN = {
    lf: { z: "_L", von: "MSB", an: "LFN", teil: "L", pid: "31009", ebd: "E_0210", storno: "E_0243", kurz: "LF", anderer: "Hier geht die Rechnung nicht an den LF.", kopf: ["A13", "130", "Ablehnen: Abrechnung ist nicht vereinbart"] },
    nb: { z: "_N", von: "MSB", an: "NB", teil: "N", pid: "31009", ebd: "E_0566", storno: "E_0569", kurz: "NB", anderer: "Hier geht die Rechnung nicht an den NB.", kopf: ["AF0", "125", "Ablehnen: MSB ist nicht im ganzen Zeitraum zugeordnet"], nichtzahlung: "E_0567", erneut: ["E_0568", "AC1"] },
    esa: { z: "_E", von: "MSB", an: "ESA", teil: "E", pid: "31009", ebd: "E_0264", storno: "E_0267", kurz: "ESA", anderer: "Hier geht die Rechnung nicht an den ESA.", kopf: ["A04", "40", "Ablehnen: Rechnung ohne Bestellung"], nichtzahlung: "E_0265", erneut: ["E_0266", "A25"] },
    geraete: { z: "_G", von: "MSBA", an: "MSBN", teil: "D", pid: "31003", ebd: "E_0259", storno: "E_0261", kurz: "MSBN", anderer: "Hier geht es nicht um überlassene Geräte.", kopf: ["A05", "50", "Ablehnen: MSBN ist nicht im ganzen Zeitraum zugeordnet"] }
  };
  function strang(art) {
    var a = ARTEN[art], z = a.z, nb = !!a.nichtzahlung, p = function (pid, n) { return pid + z + (n || ""); }, wenn = function () { return [art].concat([].slice.call(arguments)); };
    var ohne = function () { return [["!" + art, a.anderer]].concat([].slice.call(arguments)); }, nur = a.anderer;
    var aktion = function (nr, titel, von, an, pids, w, o, mehr) { return Object.assign({ teil: a.teil, nr: nr, titel: titel, von: von, an: an, pids: pids, wenn: w, ohne: o }, mehr); };
    var ziel = function (feld, wt) { return { frist: { art: "ÜT", vor: feld, wt: wt }, fristText: wt ? "spätestens " + wt + ". Werktag vor dem Zahlungsziel" : "spätestens zum Zahlungsziel" }; };
    var KEIN_STORNO = ["~storniert", "Die Rechnung wird nicht storniert."], S = nb ? ["5", "6"] : ["3", "4"];
    var aktionen = [aktion("1", art === "lf" ? "Rechnung (Messstellenbetrieb)" : art === "esa" ? "Rechnung einer für den ESA erbrachten Leistung" : nb ? "Rechnung" : "Rechnung (Messstellenbetrieb / Geräteübernahme)", a.von, a.an, [p(a.pid)], art, nur, Object.assign({ hinweis: "Zahlungsziel mindestens 10 Werktage nach dem Empfang." }, nb ? { fristText: "unverzüglich" } : art === "lf" ? { fristText: "nach dem Rahmenvertrag" } : {})),
      aktion("2", "Antwort", a.an, a.von, [p("33001"), p("33003"), p("33004")], art, nur, Object.assign({ hinweis: "33001 bestätigt die Zahlung, 33003 lehnt im Kopfteil ab, 33004 je Position." }, ziel("zahlungsziel", nb ? 4 : 0)))].concat(nb ? [
      aktion("3", "Mitteilung, dass die ursprüngliche Rechnung korrekt war", a.von, a.an, [p("29001")], wenn("widersprochen"), ohne(["!abgelehnt", "Der " + a.kurz + " hat die Rechnung nicht abgelehnt."], "Der MSB storniert die Rechnung."), ziel("zahlungsziel", 2)),
      aktion("4", "Antwort", a.an, a.von, [p("33001", 2), p("33003", 2)], wenn("widersprochen"), ohne(["!abgelehnt", "Der " + a.kurz + " hat die Rechnung nicht abgelehnt."], "Der MSB storniert die Rechnung."), ziel("zahlungsziel", 0))] : [], [
      aktion(S[0], "Storno der ursprünglichen Rechnung", a.von, a.an, [p("31004")], wenn("storniert"), ohne(KEIN_STORNO[1]), { fristText: "unverzüglich nach der Feststellung" }),
      aktion(S[1], "Antwort", a.an, a.von, [p("33001", 3), p("33002")], wenn("storniert", "stornoNachZahlung"), ohne(KEIN_STORNO, "Die Zahlung war nicht bestätigt, der Storno braucht keine Antwort."), nb ? { fristText: "unverzüglich nach dem Storno" } : ziel("zahlungszielStorno", 0)),
      aktion("1", "Neue Rechnung", a.von, a.an, [p(a.pid, 2)], wenn("storniert", "~stornoAbgelehnt"), ohne(["stornoAbgelehnt", "Der Storno ist abgelehnt."], KEIN_STORNO[1]), { zusatz: "neu", fristText: "unverzüglich nach der Korrektur", hinweis: "Eine Korrektur besteht immer aus Storno und neuer Rechnung." }),
      aktion("2", "Antwort auf die neue Rechnung", a.an, a.von, [p("33001", 4)], wenn("storniert", "~stornoAbgelehnt"), ohne(["stornoAbgelehnt", "Der Storno ist abgelehnt."], KEIN_STORNO[1]), Object.assign({ zusatz: "neu" }, ziel("zahlungszielNeu", nb ? 4 : 0)))]);

    // Aufgaben
    var ABGELEHNT = { abgelehnt: true, bezahlt: false }, BEZAHLT = { bezahlt: true, abgelehnt: false, widersprochen: false }, id = function (x) { return x + a.teil; };
    var preis = function (code, schritt, w) { return { id: "preis" + code, text: "Ablehnen: Preis ist falsch", wenn: w, code: code, ebd: a.ebd, nachrichten: [p("33004")], pruefung: geprueft(a.ebd, schritt), setzt: ABGELEHNT }; };
    var kopf = Object.assign({ id: "kopf", text: a.kopf[2], code: a.kopf[0], ebd: a.ebd, nachrichten: [p("33003")], pruefung: geprueft(a.ebd, a.kopf[1]), setzt: ABGELEHNT }, art === "geraete" ? { bemerkung: { A05: function (l, F) { return "Erwartet: " + (istKauf(l) ? "Ausführungsdatum " + F.datum(F.plusTage(l.beginn, 14)) : "Abrechnungszeitraum ab " + F.datum(F.plusTage(l.beginn, 14))); } } } : {});
    var aufgaben = [
      { id: id("rechnung"), rolle: a.von, wenn: art, titel: "Rechnung stellen", hinweis: "Das Zahlungsziel liegt " + ZIEL_WT + " Werktage nach der Rechnung.", optionen: [{ id: "senden", text: "Rechnung senden", nachrichten: [p(a.pid)] }] },
      { id: id("pruefen"), rolle: a.an, wenn: art, titel: "Rechnung prüfen", auf: p(a.pid), hinweis: "Eine Rechnung wird ganz bezahlt oder ganz abgelehnt." + (art === "geraete" ? " Die Schritte 330 und 340 in E_0259 fragen auch nach gleichen Tagen, damit fiele jede Rechnung durch. Die Kette liest sie wie in E_0210: nach dem Ende, vor dem Beginn." : ""), optionen: [
        { id: "zahlen", text: "Zahlung bestätigen", wenn: "!fehler", nachrichten: [p("33001")], pruefung: geprueft(a.ebd), setzt: Object.assign({ storniert: false, stornoNachZahlung: false }, BEZAHLT) }].concat(
        art === "lf" ? [preis("A28", "304", "preisblatt"), preis("A29", "309", "!preisblatt")] : [art === "nb" ? preis("A28", "304") : art === "esa" ? preis("A11", "320") : preis("A16", "350")], kopf, { id: "trotzdem", text: "Fehler übersehen, Zahlung bestätigen", wenn: "fehler", nachrichten: [p("33001")], setzt: BEZAHLT }) },
      { id: id("nichtzahlung"), rolle: a.von, wenn: wenn("abgelehnt"), titel: "Ablehnung der Rechnung prüfen", auf: [p("33003"), p("33004")], optionen: [
        { id: "stornieren", text: "Fehler bestätigt, Rechnung stornieren", wenn: "fehler", nachrichten: [p("31004")], setzt: { storniert: true, stornoNachZahlung: false, stornoAbgelehnt: false, widersprochen: false } },
        nb ? { id: "widersprechen", text: "Rechnung ist richtig, widersprechen", nachrichten: [p("29001")], code: "A99", ebd: a.nichtzahlung, pruefung: geprueft(a.nichtzahlung), bemerkung: { A99: art === "esa" ? "Die Rechnung nennt die Nummer der Bestellung, Preis und Leistung entsprechen dem Angebot." : "Preis und Zeitraum entsprechen dem Preisblatt und den Stammdaten." }, setzt: { widersprochen: true, storniert: false } }
          : { id: "klaeren", text: "Rechnung ist richtig, bilateral klären", nachrichten: [], setzt: { widersprochen: false, storniert: false } }] }].concat(nb ? [
      { id: id("erneut"), rolle: a.an, wenn: wenn("widersprochen"), titel: "Rechnung erneut prüfen", auf: p("29001"), hinweis: "Lehnt der " + a.kurz + " noch einmal ab, klären beide den Fall bilateral.", optionen: [
        { id: "zahlen", text: "Einwände entkräftet, Zahlung bestätigen", nachrichten: [p("33001", 2)], pruefung: geprueft(a.erneut[0]), setzt: { bezahlt: true } },
        { id: "nein", text: "Erneut ablehnen", nachrichten: [p("33003", 2)], code: a.erneut[1], ebd: a.erneut[0], pruefung: geprueft(a.erneut[0], "1"), bemerkung: { [a.erneut[1]]: "Die Begründung entkräftet unseren Einwand nicht." }, setzt: { bezahlt: false } }] }] : [], [
      { id: id("nachZahlung"), rolle: a.von, wenn: wenn("bezahlt", "fehler"), titel: "Fehler in der bezahlten Rechnung bemerkt?", optionen: [
        { id: "stornieren", text: "Rechnung stornieren", nachrichten: [p("31004")], setzt: { storniert: true, stornoNachZahlung: true } }, { id: "nein", text: "Fehler bleibt unbemerkt", nachrichten: [], setzt: { storniert: false, stornoNachZahlung: false } }] },
      { id: id("stornoPruefen"), rolle: a.an, wenn: wenn("storniert", "stornoNachZahlung"), titel: "Stornorechnung prüfen", auf: p("31004"), baeume: [{ ebd: a.storno }], hinweis: "Eine Antwort braucht es, weil die Zahlung schon bestätigt war.", optionen: [
        { id: "ja", text: "Storno bestätigen", codes: [""], nachrichten: [p("33001", 3)], setzt: { stornoAbgelehnt: false } },
        { id: "nein", text: "Storno ablehnen", codes: ["A01", "A02", "A03", "A04", "A05", "A06", "A07", "A99"], nachrichten: [p("33002")], bemerkung: { A99: "Bitte das Problem hier beschreiben." }, setzt: { stornoAbgelehnt: true } }] },
      { id: id("neueRechnung"), rolle: a.von, wenn: wenn("storniert", "!stornoAbgelehnt"), titel: "Neue Rechnung stellen", optionen: [{ id: "senden", text: "Neue Rechnung senden", nachrichten: [p(a.pid, 2)] }] },
      { id: id("neuePruefen"), rolle: a.an, wenn: wenn("storniert", "!stornoAbgelehnt"), titel: "Neue Rechnung prüfen", auf: p(a.pid, 2), optionen: [{ id: "zahlen", text: "Zahlung bestätigen", nachrichten: [p("33001", 4)], pruefung: geprueft(a.ebd), setzt: { neuBezahlt: true } }] }]);

    // Nachrichten
    var STEUER = [["TAX+7", "5278", "=" + UST, "", "Umsatzsteuer der Rechnung"], ["TAX+7", "5305", "=S", "", "Umsatzsteuer der Rechnung"]];
    var summen = function (v) { return [["MOA+77", "5004", v + "Brutto"], ["MOA+9", "5004", v + "Brutto"], ["MOA+125", "5004", v + "Netto"], ["MOA+161", "5004", v + "Steuer"]].concat(STEUER); };
    var kopfteil = [["BGM", "1225", "=9", "", "Rechnungsnummer"], ["DTM+9", "2380", "heute"], ["RFF+VA", "1153", "=VA", "NAD+MS"], ["RFF+VA", "1154", "=DE123456788", "NAD+MS"], ["NAD+DP", "3042", "strasse"], ["NAD+DP", "3164", "ort"], ["NAD+DP", "3251", "plz"], ["NAD+DP", "3207", "=DE"], ["LOC+172", "3225", art === "geraete" ? "melo" : "malo"]];
    var tagDerLeistung = [["DTM+203", "2380", "von", "", "Ausführungsdatum"]], zeitraum = [["DTM+155", "2380", "von", "", "Abrechnungszeitraum Beginn"], ["DTM+156", "2380", "bis", "", "Abrechnungszeitraum Ende"]];
    var wann = [{ wenn: "kauf", felder: tagDerLeistung }, { wenn: "!kauf", felder: zeitraum }];
    var POSITION = [["LIN", "1082", "=1", "", "Positionsdaten"], ["LIN", "7140", "artikel", "", "Positionsdaten"], ["LIN", "7143", "artikelArt", "", "Positionsdaten"], ["QTY+47", "6060", "=1"], ["QTY+47", "6411", "=H87"], ["QTY+136", "6060", "tage"], ["QTY+136", "6411", "proTag"],
      ["DTM+155", "2380", "posVon"], ["DTM+156", "2380", "posBis"], ["DTM+203", "2380", "posTag"], ["MOA+203", "5004", "netto"], ["PRI+CAL", "5118", "preis"], ["PRI+CAL", "6411", "proTag"], ["TAX+7", "5278", "=" + UST], ["TAX+7", "5305", "=S"]];
    var typ = [["IMD", "7081", { geraete: "=WIM", esa: "=KON" }[art] || "=MSB", "", "Rechnungstyp"]];
    var invoic = function (zeit) { return { format: "INVOIC", von: a.von, an: a.an, zeit: zeit, positionen: { aus: "positionen", felder: POSITION }, felder: kopfteil.concat(typ, [["DTM+265", "2380", "ziel"]], art === "nb" ? [] : [["RFF+ACE", "1154", "vertrag"]], summen("")), felderBei: wann }; };
    var remadv = function (n, pid, bezug, doc, v, mehr, bei) { return Object.assign({ format: "REMADV", von: a.an, an: a.von, zeit: ["L", n, "10:00"], bezug: bezug, bezugFeld: ["DOC+" + doc, "1004"], felderBei: bei || [], felder: [["DOC+" + doc, "1001", "=" + doc], ["MOA+9", "5004", v + "Forderung"], ["DTM+137", "2380", v + "Datum", "", "Rechnungsdatum"]].concat(mehr) }); };
    var betrag = function (w) { return [["MOA+12", "5004", w, "", "Überweisungsbetrag"], ["MOA+12", "5004", w, "", "Summenbetrag"]]; }, NICHTS = betrag("=0"), GRUND = [["AJT", "4465", "antwortcode", "", "Abweichungsgrund"], ["AJT", "1082", "ebd", "", "Abweichungsgrund"]];
    var text = function (codes) { return [{ codes: codes, felder: [["FTX+ABO", "4440", "bemerkung", "", "Nähere Erläuterung des Abweichungsgrundes"]] }]; };
    var r = {};
    r[p(a.pid)] = invoic(["R", 0, "09:00"]); r[p(a.pid, 2)] = invoic(["L", 2, "09:00"]);
    r[p("33001")] = remadv(3, "33001", p(a.pid), "380", "alt", betrag("altForderung")); r[p("33001", 4)] = remadv(3, "33001", p(a.pid, 2), "380", "neu", betrag("neuForderung"));
    r[p("33003")] = remadv(3, "33003", p(a.pid), "380", "alt", NICHTS.concat(GRUND), text(["A05"]));
    r[p("33004")] = remadv(3, "33004", p(a.pid), "380", "alt", NICHTS.concat([["DLI", "1082", "=1", "", "Identifikation der Zeile/Position im Dokument"], ["AJT", "4465", "antwortcode", "", "Abweichungsgrund auf Positionsebene"], ["AJT", "1082", "ebd", "", "Abweichungsgrund auf Positionsebene"]]));
    if (nb) {
      r[p("29001")] = { format: "COMDIS", von: a.von, an: a.an, zeit: ["L", 1, "11:00"], bezug: [p("33003"), p("33004")], bezugFeld: false, felder: [["DOC", "1004", "rechnungsnr", "", "Dokument-/Nachricht-Einzelheiten"], ["MOA+9", "5004", "altForderung"], ["AJT", "4465", "antwortcode", "", "Begründung der Korrektheit"], ["AJT", "1082", "ebd", "", "Begründung der Korrektheit"], ["FTX+ACB", "4440", "bemerkung"]] };
      r[p("33001", 2)] = remadv(1, "33001", p(a.pid), "380", "alt", betrag("altForderung"));
      r[p("33003", 2)] = remadv(1, "33003", p(a.pid), "380", "alt", NICHTS.concat(GRUND, [["RFF+ACW", "1154", "comdisNr"]]), text([a.erneut[1]]));
    }
    r[p("31004")] = { format: "INVOIC", von: a.von, an: a.an, zeit: ["L", 1, "13:00"], bezug: p(a.pid), bezugFeld: "RFF+OI", felder: [["BGM+457", "1001", "=457"], ["DTM+171", "2380", "rechnungsdatum"], ["DTM+265", "2380", "ziel"]].concat(typ, kopfteil, summen("storno")), felderBei: wann };
    r[p("33001", 3)] = remadv(1, "33001", p("31004"), "457", "storno", betrag("stornoForderung"));
    r[p("33002")] = remadv(1, "33002", p("31004"), "457", "storno", NICHTS.concat(GRUND), text(["A99"]));
    return { aktionen: aktionen, aufgaben: aufgaben, nachrichten: r };
  }

  // ---- Preisblätter ----
  var preisblatt = function (an, aus) { return { format: "PRICAT", von: "MSB", an: an, zeit: ["P", 0, "10:00"], felder: [["BGM+Z32", "1001", "=Z32"], ["DTM+157", "2380", "von"], ["RFF+ACW", "1154", "=PREISBLATT0001"]],
    positionen: { aus: aus, felder: [["LIN", "1082", "nr", "", "Positionsdaten"], ["LIN", "7140", "artikel", "", "Positionsdaten"], ["LIN", "7143", "=Z09", "", "Positionsdaten"], ["PRI+CAL", "5118", "preis"]] } }; };
  var strenge = Object.keys(ARTEN).map(strang), alles = function (x) { return [].concat.apply([], strenge.map(function (s) { return s[x]; })); };
  var aktionen = [
    { teil: "PL", nr: "1", titel: "Preisblatt", von: "MSB", an: "LFN", pids: ["27002_L"], wenn: ["lf", "preisblatt"], ohne: [["!lf", "Hier geht die Rechnung nicht an den LF."], "Ein wMSB kann auf das Preisblatt verzichten. Der Preis steht im individuellen Angebot."], hinweis: "Neue Artikel-ID kommen ohne diese Vorlauffrist dazu, aber in einem eigenen Preisblatt vor der Preisänderung." },
    { teil: "PN", nr: "1", titel: "Preisblatt", von: "MSB", an: "NB", pids: ["27002_N"], wenn: "nb", ohne: "Hier geht die Rechnung nicht an den NB.", hinweis: "Beim ersten Mal spätestens am 3. Werktag, nachdem die Kommunikation aufgebaut ist. Wer keine Artikel-ID nutzt, schickt ein leeres Preisblatt." }].concat(alles("aktionen"));
  var aufgaben = [
    { id: "preisblattL", rolle: "MSB", wenn: ["lf", "preisblatt"], titel: "Dem LF das geänderte Preisblatt schicken", hinweis: "Mit dem Preis je Artikel-ID, gegen den der LF später die Rechnung prüft.", optionen: [{ id: "senden", text: "Preisblatt senden", nachrichten: ["27002_L"] }] },
    { id: "preisblattN", rolle: "MSB", wenn: "nb", titel: "Dem NB das geänderte Preisblatt schicken", hinweis: "Das Preisblatt „Messstellenbetrieb mit iMS gegenüber dem NB“.", optionen: [{ id: "senden", text: "Preisblatt senden", nachrichten: ["27002_N"] }] }].concat(alles("aufgaben"));
  var nachrichten = Object.assign.apply(Object, [{ "27002_L": preisblatt("LFN", "preise"), "27002_N": preisblatt("NB", "preise") }].concat(alles("nachrichten")));

  var opt = function (wenn) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: [].slice.call(arguments, 1) }] }; };
  var kurzesDiagramm = function (rollen) { return { rollen: rollen, start: [], antwort: [], inhalt: ["1", "2", opt("Rechnung ist aus Sicht MSB falsch", "3", opt("wenn erforderlich", "4"))] }; };
  var stornoBaum = { fest: { "70": ["bezahlt", "Die Zahlung war bestätigt."] }, normal: { "10": true, "15": false, "17": true, "20": false, "30": true, "40": true, "50": true, "60": false } };
  var PREISE = { lf: ["0.0691", "0.0791"], nb: ["0.0576", "0.0676"], kauf: ["48.50", "58.50"], nutzung: ["0.03", "0.04"], "01": ["25.00", "35.00"], "02": ["0.05", "0.06"], "03": ["4.50", "5.50"] }, ZAHL = /^\d{1,6}(\.\d{1,6})?$/;
  return {
    id: "msbAbrechnung", titel: "Abrechnung Messstellenbetrieb Strom", gruppe: "WiM Strom", umfang: "Preisblatt, Rechnung und Storno des MSB gegenüber LF und NB, zwischen zwei MSB und gegenüber dem ESA", seite: L.seite, hauptteil: "L",
    rollen: { MSB: "MSB der Marktlokation", LFN: "Lieferant", NB: "Netzbetreiber", MSBA: "Bisheriger MSB", MSBN: "Neuer MSB oder gMSB", ESA: "Energieserviceanbieter" }, kurz: { LFN: "LF" },
    ohneRolle: { MSB: { wenn: "geraete", text: "Hier rechnen zwei MSB der Messlokation miteinander ab." }, LFN: { wenn: "!lf", text: "Hier geht die Rechnung nicht an den LF." }, NB: { wenn: "!nb", text: "Hier geht die Rechnung nicht an den NB." },
      MSBA: { wenn: "!geraete", text: "Hier geht es nicht um überlassene Geräte." }, MSBN: { wenn: "!geraete", text: "Hier geht es nicht um überlassene Geräte." }, ESA: { wenn: "!esa", text: "Hier geht die Rechnung nicht an den ESA." } },
    faelle: [{ id: "lf", text: "An den LF" }, { id: "lfPreis", text: "An den LF, falscher Preis" }, { id: "individuell", text: "An den LF, individuelles Angebot" }, { id: "nb", text: "iMS an den NB" }, { id: "nbPreis", text: "iMS an den NB, falscher Preis" }, { id: "kauf", text: "Geräte verkauft" }, { id: "nutzung", text: "Geräte überlassen" }, { id: "esa", text: "Werte an den ESA" }, { id: "esaEinmalig", text: "ESA, einmalige Übermittlung" }, { id: "esaPreis", text: "ESA, falscher Preis" }],
    lage: {
      jeFall: ["preis", "preisFalsch"],
      termine: function (beginn, F, fall) {
        var art = /^nb/.test(fall) ? "nb" : fall === "kauf" || fall === "nutzung" ? "geraete" : /^esa/.test(fall) ? "esa" : "lf", leistung = fall === "esaEinmalig" ? "03" : "02", bis = M.monate(F, beginn, 1), kauf = fall === "kauf", preise = PREISE[art === "geraete" ? fall : art === "esa" ? leistung : art];
        return Object.assign({ art: art, fehler: /Preis$/.test(fall || "") ? "preis" : "keiner", individuell: fall === "individuell", angebot: fall === "nutzung" ? "Z08" : "Z07", bis: bis, versand: F.werktag(kauf ? beginn : bis, 3), preis: preise[0], preisFalsch: preise[1], MSBA: "9900000000505", MSBN: "9900000000606", ESA: "9900000000707", leistung: leistung },
          { blatt: art === "geraete" ? F.werktag(beginn, -5) : F.werktag(M.monate(F, beginn, -3), -3) });
      },
      merkmale: function (l) { return { lf: l.art === "lf", nb: l.art === "nb", geraete: l.art === "geraete", esa: l.art === "esa", kauf: istKauf(l), preisblatt: mitPreisblatt(l), fehler: l.fehler === "preis" }; },
      // Zahlungsziele erst mit der Rechnung; `letzte`: Tag der letzten Nachricht
      laufend: function (l, m, angaben, F, gesendet) {
        var z = ARTEN[l.art], tag = function (pid) { var t = (gesendet || {})[pid]; return t && F.werktag(t, ZIEL_WT); }, alle = Object.keys(gesendet || {}).map(function (p) { return gesendet[p]; }).sort();
        return { letzte: alle[alle.length - 1], zahlungsziel: tag(z.pid + z.z), zahlungszielNeu: tag(z.pid + z.z + "2"), zahlungszielStorno: tag("31004" + z.z) };
      },
      // P = Preisblatt, R = Rechnung, L = letzte Nachricht
      anker: function (l) { return { P: l.blatt, R: l.versand, L: l.letzte || l.versand }; },
      frist: function (l, F, a) {
        if (a.teil === "PL") return { art: "ÜT", bis: M.monate(F, l.beginn, -3) };
        if (a.teil === "PN") return { art: "ÜT", bis: F.werktag(l.beginn, -20) };
        return a.teil === "D" && a.nr === "1" && !a.zusatz ? { art: "ÜT", bis: F.werktag(istKauf(l) ? l.beginn : l.bis, 20) } : null;
      },
      werte: function (l, alle, F, nachrichten) {
        var z = ARTEN[l.art], da = function (pid) { return nachrichten.find(function (n) { return n.pid === pid + z.z; }); }, neu = nachrichten.find(function (n) { return n.pid === z.pid + z.z + "2"; }), alt = da(z.pid), storno = da("31004");
        var betrag = function (n, q) { return n ? (new RegExp("MOA\\+" + q + ":(-?[\\d.]+)").exec(n.text) || [])[1] : null; }, minus = function (x) { return x ? "-" + x : null; }, zeit = function (n) { var t = n && F.deutsch(n.zeit); return n ? F.datum(t.tag) + " " + t.uhr : null; };
        var kauf = jeStueck(l), d = tage(l), preis = l.fehler === "preis" && !storno ? l.preisFalsch : l.preis, netto = runde((kauf ? 1 : d) * preis), steuer = runde(netto * UST / 100), von = F.datum(l.beginn), bis = F.datum(l.bis);
        var artikel = l.art === "esa" ? ESA_PRODUKT + "-" + l.leistung : l.art === "geraete" ? "9990001000649" : frei(l) ? "4-02-0-021" : l.art === "lf" ? M.pog(l.verbrauch) : M.pogNb(l.verbrauch), comdis = da("29001");
        return { von: von, bis: bis, heute: F.datum(l.heute), ziel: F.datum(F.werktag(l.heute, ZIEL_WT)), MSBA: l.MSBA, MSBN: l.MSBN, ESA: l.ESA, vertrag: l.art === "geraete" || l.art === "esa" ? "BESTELLUNG0001" : "ANGEBOT0001",
          preise: [{ nr: "1", artikel: artikel, preis: l.preis }].concat(l.art === "lf" ? [{ nr: "2", artikel: "4-02-0-011", preis: "0.0576" }] : [{ nr: "2", artikel: "4-03-0-014", preis: "0.1151" }]),
          positionen: [{ artikel: artikel, artikelArt: l.art === "geraete" ? "Z01" : "Z09", tage: kauf ? null : String(d), proTag: kauf ? "" : "DAY", posVon: kauf ? null : von, posBis: kauf ? null : bis, posTag: kauf ? von : null, netto: netto.toFixed(2), preis: String(preis) }],
          Netto: netto.toFixed(2), Steuer: steuer.toFixed(2), Brutto: runde(netto + steuer).toFixed(2), stornoBrutto: minus(betrag(alt, "77")), stornoNetto: minus(betrag(alt, "125")), stornoSteuer: minus(betrag(alt, "161")), rechnungsdatum: zeit(alt), rechnungsnr: alt ? alt.nummer : null,
          altForderung: betrag(alt, "9"), altDatum: zeit(alt), neuForderung: betrag(neu, "9"), neuDatum: zeit(neu), stornoForderung: betrag(storno, "9"), stornoDatum: zeit(storno), comdisNr: comdis ? comdis.nummer : null };
      },
      angaben: function (l) {
        var z = ARTEN[l.art], p = mitPreisblatt(l);
        return { rollen: [z.von, z.an], verschieden: [[z.von, z.an]], bilanzkreise: [], anker: (p ? ["P"] : []).concat("R"), termine: [["versand", "Rechnung"], ["beginn", istKauf(l) ? "Übernahme" : "Beginn des Abrechnungszeitraums"]].concat(istKauf(l) ? [] : [["bis", "Ende des Abrechnungszeitraums"]], p ? [["blatt", "Preisblatt"]] : []) };
      },
      einwaende: function (l, feld, F) {
        if (!istKauf(l)) feld("bis", l.beginn < l.bis, "Der Abrechnungszeitraum muss nach seinem Beginn enden.");
        feld("versand", l.versand >= (istKauf(l) ? l.beginn : l.bis), "Die Rechnung kommt nach dem Ende des Abrechnungszeitraums oder nach der Übernahme.");
        if (mitPreisblatt(l)) { var bis = l.art === "lf" ? M.monate(F, l.beginn, -3) : F.werktag(l.beginn, -20); feld("blatt", l.blatt <= bis, "Geänderte Preise gelten erst nach der Vorlauffrist. Das Preisblatt geht spätestens am " + F.datumMitTag(bis) + " raus."); }
        feld("preis", ZAHL.test(l.preis) && Number(l.preis) > 0, "Preis: Zahl in EUR mit höchstens sechs Nachkommastellen und Punkt.");
        if (l.fehler === "preis") feld("preisFalsch", ZAHL.test(l.preisFalsch) && Number(l.preisFalsch) > 0 && Number(l.preisFalsch) !== Number(l.preis), "Der falsche Preis weicht vom richtigen ab.");
      },
      kurz: function (l, F) { return { lf: "Messstellenbetrieb an den LF", nb: "iMS an den NB", esa: "Werte an den ESA", geraete: istKauf(l) ? "Verkaufter Zähler" : "Überlassener Zähler" }[l.art] + (istKauf(l) ? " vom " + F.datumMitTag(l.beginn) : " vom " + F.datum(l.beginn) + " bis " + F.datum(l.bis)); },
      felder: [["Rechnung"], ["stand", "Formatstand"], ["art", "Abgerechnet wird", "breit"], ["angebot", "Geräte"], ["leistung", "Leistung aus der Bestellung", "breit"], ["beginn", "Beginn des Zeitraums oder Übernahme"], ["bis", "Ende des Zeitraums"], ["versand", "Rechnung am"], ["blatt", "Preisblatt am"], ["individuell", "Individuelles Angebot eines wMSB, kein Preisblatt"],
        ["preis", "Preis in EUR je Tag oder Stück"], ["fehler", "Fehler in der Rechnung", "breit"], ["preisFalsch", "Falscher Preis"], ["Marktpartner (MP-ID)"], ["MSB", "MSB"], ["LFN", "LF"], ["NB", "NB"], ["MSBA", "MSBA"], ["MSBN", "MSBN oder gMSB"], ["ESA", "ESA"],
        ["Lokation und Anschrift"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["verbrauch", "Vorjahresverbrauch in kWh (für die POG)"], ["strasse", "Straße"], ["hausnummer", "Hausnummer"], ["plz", "Postleitzahl"], ["ort", "Ort"]],
      schalter: { individuell: [] },
      auswahl: { art: [["lf", "Messstellenbetrieb gegenüber dem LF (31009)", ["LFN", "MSB", "malo", "verbrauch", "individuell", "blatt", "bis"]], ["nb", "Messstellenbetrieb mit iMS gegenüber dem NB (31009)", ["NB", "MSB", "malo", "verbrauch", "blatt", "bis"]], ["geraete", "Übernommener Zähler, MSBA an MSBN (31003)", ["MSBA", "MSBN", "melo", "angebot", "bis"]], ["esa", "Werte an einen ESA (31009)", ["ESA", "MSB", "malo", "leistung", "bis"]]],
        leistung: [["01", "Einrichtung, je Auftrag", []], ["02", "Betrieb des Abos, je Tag", []], ["03", "Einmalige Übermittlung", []]],
        angebot: [["Z07", "gekauft", []], ["Z08", "zur Nutzung überlassen", ["bis"]]], fehler: [["keiner", "keiner", []], ["preis", "falscher Preis", ["preisFalsch"]]] }
    },
    start: {}, abgeleitet: {}, reihenfolge: [[["lf", "preisblatt"], ["PL", "L"]], ["lf", ["L"]], ["nb", ["PN", "N"]], ["geraete", ["D"]], ["esa", ["E"]]], tatsachen: {},
    schluss: [
      { wenn: "neuBezahlt", gut: true, titel: "Die neue Rechnung ist bestätigt", text: "Die erste Rechnung ist storniert, gezahlt wird der richtige Betrag." },
      { wenn: "stornoAbgelehnt", titel: "Der Storno ist abgelehnt", text: "Die ursprüngliche Rechnung bleibt bestehen, bis beide den Fall geklärt haben." },
      { wenn: ["bezahlt", "fehler"], titel: "Die Rechnung ist bezahlt, der Fehler unentdeckt", text: "Fällt er später auf, folgen Storno und neue Rechnung." },
      { wenn: "bezahlt", gut: true, titel: "Die Zahlung ist bestätigt", text: "Der Betrag kommt zum Zahlungsziel." },
      { titel: "Die Rechnung bleibt strittig", text: "Die Beteiligten klären den Fall bilateral. Mahnung und Forderungsmanagement regelt die WiM nicht." }],
    teile: [
      { id: "PL", titel: "Preisblatt an LF", quelle: "WiM Strom Teil 1, Kap. 3.6.2.3", wenn: ["lf", "preisblatt"], diagramm: { rollen: ["MSB", "LFN"], start: [], antwort: [], inhalt: ["1"] } },
      { id: "PN", titel: "Preisblatt an NB", quelle: "WiM Strom Teil 1, Kap. 5", wenn: "nb", diagramm: { rollen: ["MSB", "NB"], start: [], antwort: [], inhalt: ["1"] } },
      { id: "L", titel: "Abrechnung gegenüber dem LF", quelle: "WiM Strom Teil 1, Kap. 3.6.3.8", wenn: "lf", diagramm: kurzesDiagramm(["MSB", "LFN"]) },
      { id: "N", titel: "Abrechnung iMS gegenüber dem NB", quelle: "WiM Strom Teil 1, Kap. 6", wenn: "nb", diagramm: { rollen: ["MSB", "NB"], start: ["3"], antwort: ["4"], inhalt: ["1", "2", opt("Nichtzahlungsavis ist aus Sicht des MSB unberechtigt", "3", "4"), opt("Rechnung aus Sicht des MSB falsch", "5", opt("wenn erforderlich", "6"))] } },
      { id: "D", titel: "Abrechnung von Dienstleistungen", quelle: "WiM Strom Teil 1, Kap. 3.7", wenn: "geraete", diagramm: kurzesDiagramm(["MSBA", "MSBN"]) },
      { id: "E", titel: "Abrechnung gegenüber dem ESA", quelle: "WiM Strom Teil 2, Kap. 4.5", wenn: "esa", diagramm: { rollen: ["MSB", "ESA"], start: ["3"], antwort: ["4"], inhalt: ["1", "2", opt("Nichtzahlungsavis ist aus Sicht des MSB unberechtigt", "3", "4"), opt("Rechnung aus Sicht des MSB falsch", "5", opt("wenn erforderlich", "6"))] } }],
    aktionen: aktionen, ebd: { E_0243: stornoBaum, E_0261: stornoBaum, E_0569: stornoBaum, E_0267: stornoBaum },
    wege: [
      { id: "ueblich", text: "Rechnung wird bezahlt", wenn: "!fehler", wahl: {} },
      { id: "abgelehnt", text: "Falscher Preis wird abgelehnt, neue Rechnung", wenn: "fehler", wahl: {} },
      { id: "nachZahlung", text: "Fehler fällt nach der Zahlung auf", wenn: "fehler", wahl: ["L", "N", "D", "E"].reduce(function (w, t) { w["pruefen" + t] = { option: "trotzdem" }; return w; }, {}) },
      { id: "widerspruch", text: "Ablehnung ist unberechtigt", wenn: "!fehler", wahl: ["L", "N", "D", "E"].reduce(function (w, t) { w["pruefen" + t] = { option: "kopf" }; return w; }, {}) }],
    aufgaben: aufgaben, nachrichten: nachrichten, namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMessstelle === "undefined" ? require("./ablauf-messstelle.js") : ablaufMessstelle);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufMsbAbrechnung);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufMsbAbrechnung;
