// ablauf-ersteinbau.js - Ablauf „Ersteinbau mME und iMS Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau und
// Schreibweise wie in ablauf-lieferbeginn.js. Grundlage: WiM Strom Teil 1 (BK6-24-174), Kap. 3.4 Ersteinbau einer mME und
// 3.5 Ersteinbau eines iMS in eine bestehende Messlokation.
//
// Der grundzuständige MSB (GMSB) kündigt den Einbau im Rollout an. `art` der Ausgangslage:
//   mme    Er nennt dem LF das Zeitfenster, höchstens zwölf Monate lang. Danach folgen keine weiteren Nachrichten.
//   ims    Er betreibt die Messlokation selbst und informiert LF und NB.
//   wmsb   Ein wettbewerblicher MSB (Schlüssel MSB) betreibt sie. Er wird zuerst gefragt und darf selbst einbauen.
// Ab dem geplanten Tag bleiben acht Wochen für den Einbau (`schluss8`). Klappt es nicht, meldet der gMSB „kein Gerätewechsel“ oder
// kündigt einen neuen Zeitpunkt an (Fortsetzung). „21029_L“ usw. sind dieselbe Prüf-ID an einen anderen Empfänger.
var ablaufErsteinbau = (function (L, M) {
  "use strict";
  var MME = ["mme", "Hier wird eine mME eingebaut."], GMSB = ["!wmsb", "Der gMSB betreibt die Messlokation selbst."], SCHUTZ = ["bestandsschutz", "Die Messlokation hat Bestandsschutz, der Prozess endet."], DRIN = ["eingebaut", "Das iMS ist eingebaut."];
  var aktion = function (teil, nr, titel, von, an, pids, wenn, ohne, mehr) { return Object.assign({ teil: teil, nr: nr, titel: titel, von: von, an: an, pids: pids, wenn: wenn, ohne: ohne }, mehr); };
  var VORAB = "Vorabinformation zum Gerätewechsel", KEIN = "Information kein Gerätewechsel auf iMS", BEGINN = "Mit dem Transaktionsgrund „Übernahme aufgrund nicht erfolgtem iMS-Einbau“, siehe Kette „Messstellenbetreiberwechsel Strom“, Fall „gMSB übernimmt für den iMS-Einbau“.";
  var ALLE_LF = "Zu informieren sind der aktuelle LF und alle schon bekannten künftigen LF.";
  var aktionen = [
    aktion("M", "1", VORAB, "GMSB", "LFN", ["21029_M"], "mme", "Hier wird ein iMS eingebaut.", { hinweis: "Mit dem Zeitfenster für den Einbau. " + ALLE_LF }),
    aktion("M", "1", VORAB, "GMSB", "LFZ", ["21029_Z"], ["mme", "lfWechsel"], [["!mme", "Hier wird ein iMS eingebaut."], "Der LF wechselt nicht oder erst nach dem Einbau."], { zusatz: "neuer LF", fristText: "unverzüglich nach dem LF-Wechsel, solange die mME nicht eingebaut ist" }),

    aktion("I", "1", VORAB, "GMSB", "MSB", ["21029"], "wmsb", [MME, GMSB[1]], { hinweis: "Nur wenn ein wMSB die Messlokation betreibt. Nach einer negativen eichrechtlichen Stichprobe oder bei einem Gerätedefekt darf die Frist kürzer sein." }),
    aktion("I", "2", "Information Bestandsschutz/Selbsteinbau iMS", "MSB", "GMSB", ["21030", "21031"], "wmsb", [MME, GMSB[1]], { frist: { art: "ÜT", nach: "21029", wt: 3 }, hinweis: "Bestandsschutz nach § 19 Abs. 5 MsbG, eigener Einbau, Verzicht oder noch keine Aussage. Auf den Bestandsschutz kann der MSB sich später nicht mehr berufen, wenn er hier darauf verzichtet." }),
    aktion("I", "3", VORAB, "GMSB", "LFN", ["21029_L"], ["ims", "!bestandsschutz"], [MME, SCHUTZ[1]], { hinweis: "Mit Marktlokation und Preisobergrenze (POG). " + ALLE_LF }),
    aktion("I", "4", VORAB, "GMSB", "NB", ["21029_N"], ["ims", "!bestandsschutz"], [MME, SCHUTZ[1]]),
    aktion("I", "5", "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", "MSB", undefined, [], ["ims", "eingebaut"], [MME, SCHUTZ, "Das iMS ist nicht eingebaut."], { statt: { wenn: "!wmsb", MSB: "GMSB" }, anText: "NB, LF und gMSB", ref: true, hinweis: "Mit den neuen Geräten. Der NB prüft danach, ob sich das Bilanzierungsverfahren ändert. Steht in der Kette „Stammdatenänderung Strom“." }),
    aktion("I", "6", "Information Scheitern des Gerätewechsels", "MSB", "GMSB", ["21027"], ["wmsb", "msbGescheitert"], [MME, GMSB, SCHUTZ, DRIN, "Der wMSB hat den Einbau nicht versucht."], { fristText: "unverzüglich nach dem Scheitern" }),
    aktion("I", "7", "ref Beginn Messstellenbetrieb", "GMSB", "NB", [], ["wmsb", "msbGescheitert", "uebernahme"], [MME, GMSB, SCHUTZ, DRIN, ["!msbGescheitert", "Der wMSB hat den Einbau nicht versucht, siehe Nr. 8."], "Der gMSB übernimmt den Messstellenbetrieb nicht."], { ref: true, hinweis: BEGINN }),
    aktion("I", "8", "ref Beginn Messstellenbetrieb", "GMSB", "NB", [], ["wmsb", "msbNichts", "uebernahme"], [MME, GMSB, SCHUTZ, DRIN, ["!msbNichts", "Der wMSB hat den Einbau versucht, siehe Nr. 7."], "Der gMSB übernimmt den Messstellenbetrieb nicht."], { ref: true, hinweis: BEGINN }),
    aktion("I", "3", VORAB, "GMSB", "LFN", ["21029_L2"], ["ims", "fortsetzung"], [MME, SCHUTZ, DRIN, "Es gibt keinen weiteren Einbauversuch."], { zusatz: "Fortsetzung", hinweis: "Mit dem neuen Zeitpunkt. Die Frist von drei Monaten gilt dann nicht noch einmal." }),
    aktion("I", "4", VORAB, "GMSB", "NB", ["21029_N2"], ["ims", "fortsetzung"], [MME, SCHUTZ, DRIN, "Es gibt keinen weiteren Einbauversuch."], { zusatz: "Fortsetzung" }),
    aktion("I", "9", KEIN, "GMSB", "LFN", ["21025"], ["ims", "kein"], [MME, SCHUTZ, DRIN, "Der Einbau ist weiter geplant."], { hinweis: "Soll das iMS später doch eingebaut werden, beginnt der Prozess wieder bei Nr. 1." }),
    aktion("I", "10", KEIN, "GMSB", "NB", ["21027_N"], ["ims", "kein"], [MME, SCHUTZ, DRIN, "Der Einbau ist weiter geplant."])];

  // ---- Aufgaben ----
  var OFFEN = { eingebaut: false, msbGescheitert: false, msbNichts: false, uebernahme: false, kein: false, fortsetzung: false }, setzt = function (x) { return Object.assign({}, OFFEN, x); };
  var MSB_NEIN = { eingebaut: false, msbGescheitert: true, msbNichts: false }, GRUENDE = [["Z74", "kein Zugang"], ["Z75", "Kommunikationsstörung"]];
  var absage = function (basis) { return GRUENDE.map(function (g) { return { id: "kein" + g[0], text: "Keinen Einbau mehr planen, " + g[1], nachrichten: ["21025", "21027_N"], angaben: { status: g[0] }, setzt: Object.assign({}, basis, { uebernahme: false, kein: true, fortsetzung: false }) }; }); };
  var fortsetzen = function (basis) { return { id: "spaeter", text: "Neuen Zeitpunkt ankündigen", nachrichten: ["21029_L2", "21029_N2"], setzt: Object.assign({}, basis, { uebernahme: false, kein: false, fortsetzung: true }) }; };
  var OHNE_MSB = { eingebaut: false, msbGescheitert: false, msbNichts: false };
  var aufgaben = [
    { id: "ankuendigenMme", rolle: "GMSB", wenn: "mme", titel: "Dem LF den Einbau der mME ankündigen", hinweis: "Der LF bekommt das Zeitfenster, einen festen Tag gibt es noch nicht.", optionen: [{ id: "senden", text: "Vorabinformation senden", nachrichten: ["21029_M"] }] },
    { id: "lfWechsel", rolle: "GMSB", wenn: "mme", titel: "Wechselt der LF vor dem Einbau?", hinweis: "Dann bekommt auch der neue LF die Vorabinformation.", optionen: [
      { id: "nein", text: "Nein", nachrichten: [], setzt: { lfWechsel: false } }, { id: "ja", text: "Ja, den neuen LF informieren", nachrichten: ["21029_Z"], setzt: { lfWechsel: true } }] },
    { id: "ankuendigenMsb", rolle: "GMSB", wenn: "wmsb", titel: "Dem wMSB den geplanten iMS-Einbau ankündigen", optionen: [{ id: "senden", text: "Vorabinformation senden", nachrichten: ["21029"] }] },
    { id: "schutzPruefen", rolle: "MSB", wenn: "wmsb", titel: "Bestandsschutz oder eigener Einbau?", auf: "21029", baeume: [{ ebd: "E_0233" }], optionen: [
      { id: "schutz", text: "Bestandsschutz melden", codes: ["A01"], nachrichten: ["21031"], setzt: setzt({ bestandsschutz: true }) },
      { id: "selbst", text: "Eigenen Einbau melden", codes: ["A02"], nachrichten: ["21031"], setzt: { bestandsschutz: false, verzicht: false } },
      { id: "verzicht", text: "Verzicht melden", codes: ["A03"], nachrichten: ["21030"], setzt: { bestandsschutz: false, verzicht: true, eingebaut: false, msbGescheitert: false, msbNichts: true } },
      { id: "offen", text: "Noch keine Aussage machen", codes: ["A04"], nachrichten: ["21031"], setzt: { bestandsschutz: false, verzicht: false } }] },
    { id: "ankuendigen", rolle: "GMSB", wenn: ["ims", "!bestandsschutz"], titel: "LF und NB den iMS-Einbau ankündigen", optionen: [{ id: "senden", text: "Vorabinformationen senden", nachrichten: ["21029_L", "21029_N"] }] },
    { id: "einbauMsb", rolle: "MSB", wenn: ["wmsb", "!bestandsschutz", "!verzicht"], titel: "Baut der wMSB das iMS ein?", hinweis: "Ab dem geplanten Zeitpunkt bleiben acht Wochen.", optionen: [{ id: "ja", text: "iMS ist eingebaut", nachrichten: [], setzt: setzt({ eingebaut: true }) }].concat(
      GRUENDE.map(function (g) { return { id: "nein" + g[0], text: "Einbau ist gescheitert, " + g[1], nachrichten: ["21027"], angaben: { status: g[0] }, setzt: MSB_NEIN }; }), { id: "nichts", text: "Einbau nicht versucht", nachrichten: [], setzt: { eingebaut: false, msbGescheitert: false, msbNichts: true } }) },
    { id: "uebernehmen", rolle: "GMSB", wenn: ["wmsb", "!bestandsschutz", "!eingebaut"], titel: "Das iMS ist nicht eingebaut. Wie geht es weiter?", hinweis: "Will der wMSB es noch einmal versuchen, beginnt der Prozess ohne neue Dreimonatsfrist bei der Vorabinformation an LF und NB.", optionen: [
      { id: "uebernehmen", text: "Messstellenbetrieb übernehmen", nachrichten: [], setzt: { uebernahme: true, kein: false, fortsetzung: false } }, Object.assign(fortsetzen({}), { wenn: "msbGescheitert", text: "wMSB versucht es noch einmal, neuen Zeitpunkt ankündigen" })].concat(absage({})) },
    { id: "einbauGmsb", rolle: "GMSB", wenn: ["ims", "!wmsb"], titel: "Ist das iMS eingebaut?", hinweis: "Ab dem geplanten Zeitpunkt bleiben acht Wochen.", optionen: [{ id: "ja", text: "iMS ist eingebaut", nachrichten: [], setzt: setzt({ eingebaut: true }) }, fortsetzen(OHNE_MSB)].concat(absage(OHNE_MSB)) }];

  // ---- Nachrichten ----
  var iftsta = function (von, an, zeit, felder, mehr) { return Object.assign({ format: "IFTSTA", von: von, an: an, zeit: zeit, felder: [["LOC+172", "3225", "melo"]].concat(felder) }, mehr); };
  var Z19 = "STS+Z19", Z24 = "STS+Z24", ohne = function (sts) { return [[sts, "9015", "-"]]; };
  // Dem LF nennt der gMSB auch die Marktlokation und die Artikel-ID der Preisobergrenze
  var ims = function (an, zeit, termin) { return iftsta("GMSB", an, zeit, [[Z19, "4405", "=Z17"], ["DTM+76", "2380", termin, Z19]].concat(an === "LFN" ? [["RFF+AVE", "1154", "malo", Z19], ["RFF+Z45", "1154", "pog", Z19]] : [])); };
  var mme = function (an, zeit) { return iftsta("GMSB", an, zeit, [[Z24, "4405", "=Z17"], ["RFF+AVE", "1154", "malo", Z24], ["DTM+469", "2380", "fensterVon", Z24], ["DTM+472", "2380", "fensterBis", Z24]]); };
  var antwort = function (status, felder) { return iftsta("MSB", "GMSB", ["I", 2, "10:00"], [[Z19, "4405", "=" + status], [Z19, "9013", "antwortcode"], [Z19, "1131", "=E_0233"], ["RFF+ADY", "1154", "=1"]].concat(felder), { bezug: "21029", bezugFeld: "RFF+ACW" }); };
  var scheitern = function (von, an, zeit) { return iftsta(von, an, zeit, [["STS+Z15", "9013", "status"], ["STS+Z15", "1131", "="]]); };
  var nachrichten = {
    "21029_M": mme("LFN", ["I", 0, "10:00"]), "21029_Z": mme("LFZ", ["I", 20, "10:00"]),
    "21029": ims("MSB", ["I", 0, "10:00"], "einbau"), "21030": antwort("Z30", [["DTM+76", "2380", "einbau", Z19]]), "21031": antwort("Z31", []),
    "21029_L": ims("LFN", ["V", 0, "10:00"], "einbau"), "21029_N": ims("NB", ["V", 0, "10:05"], "einbau"),
    "21027": scheitern("MSB", "GMSB", ["E", 10, "10:00"]), "21029_L2": ims("LFN", ["E", 12, "10:00"], "neuerEinbau"), "21029_N2": ims("NB", ["E", 12, "10:05"], "neuerEinbau"),
    "21025": scheitern("GMSB", "LFN", ["E", 20, "10:00"]), "21027_N": scheitern("GMSB", "NB", ["E", 20, "10:05"])
  };

  var alt = function () { return { art: "alt", zweige: [].slice.call(arguments).map(function (z) { return { wenn: z[0], inhalt: z.slice(1) }; }) }; };
  var opt = function (wenn) { return { art: "opt", zweige: [{ wenn: wenn, inhalt: [].slice.call(arguments, 1) }] }; };
  var mitWmsb = function (l) { return l.art === "wmsb"; }, istMme = function (l) { return l.art === "mme"; };
  var vorab = function (l, F) { return mitWmsb(l) ? F.werktag(l.info, 4) : l.info; };
  // Preisobergrenze nach dem Jahresverbrauch der Marktlokation (Codeliste der Artikelnummern und Artikel-ID, Kap. 3.5.1)
  var POG = [[100000, "001"], [50000, "002"], [20000, "003"], [10000, "004"], [6000, "006"], [-1, "024"]];

  return {
    id: "ersteinbau", titel: "Ersteinbau mME und iMS Strom", gruppe: "WiM Strom", umfang: "Rollout des grundzuständigen MSB an einer bestehenden Messlokation", seite: L.seite, hauptteil: "I",
    rollen: { GMSB: "Grundzuständiger Messstellenbetreiber", MSB: "Wettbewerblicher Messstellenbetreiber", LFN: "Lieferant", LFZ: "Neuer Lieferant", NB: "Netzbetreiber" }, kurz: { GMSB: "gMSB", MSB: "wMSB", LFN: "LF", LFZ: "LF neu" },
    ohneRolle: { MSB: { wenn: "!wmsb", text: "Hier betreibt der grundzuständige MSB die Messlokation selbst." }, NB: { wenn: "mme", text: "Den Einbau einer mME kündigt der gMSB nur dem LF an." }, LFZ: { wenn: "!mme", text: "Einen neuen LF nach der Vorabinformation sieht die WiM nur beim Einbau einer mME vor." } },
    faelle: [{ id: "wmsb", text: "iMS, wMSB betreibt die Messlokation" }, { id: "ims", text: "iMS, gMSB baut selbst ein" }, { id: "mme", text: "Moderne Messeinrichtung" }],
    lage: {
      termine: function (beginn, F, fall) {
        var art = fall || "wmsb", spaetestens = M.monate(F, beginn, -3);
        return { art: art, info: F.werktag(spaetestens, art === "wmsb" ? -8 : -5), fensterBis: M.monate(F, beginn, 6), neuerTermin: M.monate(F, beginn, 2), GMSB: "9900000000606", LFZ: "9900000000404" };
      },
      merkmale: function (l) { var m = { mme: istMme(l), ims: !istMme(l), wmsb: mitWmsb(l) }; if (!m.wmsb) m.bestandsschutz = false; return m; },
      // I = erste Vorabinformation, V = Vorabinformation an LF und NB, E = geplanter Einbau
      anker: function (l, F) { return { I: l.info, V: vorab(l, F), E: l.beginn }; },
      frist: function (l, F, a) {
        var bis = M.monate(F, l.beginn, -3), schluss8 = F.plusTage(l.beginn, 56);
        if (a.zusatz === "neuer LF") return null;
        if (a.zusatz === "Fortsetzung" || a.nr === "9" || a.nr === "10") return { art: "ÜT", bis: schluss8 };
        if (a.teil === "M") return { art: "ÜT", von: M.monate(F, l.beginn, -15), bis: bis };
        return a.nr === "1" ? { art: "ÜT", bis: F.werktag(bis, -3) } : a.nr === "3" || a.nr === "4" ? { art: "ÜT", bis: bis } : null;
      },
      werte: function (l, alle, F) { return { status: alle.status || "", einbau: F.datum(l.beginn), neuerEinbau: F.datum(l.neuerTermin), fensterVon: F.datum(l.beginn), fensterBis: F.datum(l.fensterBis), pog: "4-02-0-" + POG.find(function (p) { return Number(l.verbrauch) > p[0]; })[1] }; },
      angaben: function (l) {
        return { rollen: ["GMSB", "LFN"].concat(istMme(l) ? ["LFZ"] : ["NB"], mitWmsb(l) ? ["MSB"] : []), verschieden: [["GMSB", "LFN"]].concat(istMme(l) ? [["LFN", "LFZ"]] : [["GMSB", "NB"]], mitWmsb(l) ? [["GMSB", "MSB"]] : []), bilanzkreise: [], anker: istMme(l) ? ["I"] : ["I", "V", "E"],
          termine: [["info", "Vorabinformation"], ["beginn", "Geplanter Einbau"]].concat(istMme(l) ? [["fensterBis", "Ende des Zeitfensters"]] : [["neuerTermin", "Neuer Zeitpunkt"]]) };
      },
      einwaende: function (l, feld, F) {
        var bis = M.monate(F, l.beginn, -3), spaet = mitWmsb(l) ? F.werktag(bis, -4) : bis;
        feld("info", l.info <= spaet, "Der Einbau ist mindestens drei Monate vorher anzukündigen" + (mitWmsb(l) ? ", dem wMSB drei Werktage früher. Mit seiner Antwort passt das" : ", hier") + " bis zum " + F.datumMitTag(spaet) + ".");
        if (istMme(l)) { feld("info", l.info >= M.monate(F, l.beginn, -15), "Die Vorabinformation liegt höchstens 15 Monate vor dem Einbau."); feld("fensterBis", l.fensterBis > l.beginn && l.fensterBis <= M.monate(F, l.beginn, 12), "Das Zeitfenster dauert höchstens zwölf Monate."); }
        else feld("neuerTermin", l.neuerTermin > F.werktag(l.beginn, 12), "Der neue Zeitpunkt liegt nach der neuen Vorabinformation am " + F.datumMitTag(F.werktag(l.beginn, 12)) + ".");
      },
      kurz: function (l, F) { return istMme(l) ? "mME zwischen " + F.datum(l.beginn) + " und " + F.datum(l.fensterBis) : "iMS ab " + F.datumMitTag(l.beginn); },
      felder: [["Einbau"], ["stand", "Formatstand"], ["art", "Vorhaben", "breit"], ["info", "Erste Vorabinformation am"], ["beginn", "Geplanter Einbau, Beginn des Zeitraums"], ["fensterBis", "Ende des Zeitfensters (mME)"], ["neuerTermin", "Neuer Zeitpunkt bei einer Fortsetzung"],
        ["Marktpartner (MP-ID)"], ["GMSB", "gMSB"], ["MSB", "wMSB"], ["LFN", "LF"], ["LFZ", "LF neu"], ["NB", "NB"], ["Lokationen"], ["malo", "Marktlokation"], ["melo", "Messlokation", "breit"], ["verbrauch", "Vorjahresverbrauch in kWh (für die POG)"]],
      schalter: {},
      auswahl: { art: [["wmsb", "iMS, ein wettbewerblicher MSB betreibt die Messlokation", ["MSB", "NB", "neuerTermin", "verbrauch"]], ["ims", "iMS, der grundzuständige MSB betreibt die Messlokation", ["NB", "neuerTermin", "verbrauch"]], ["mme", "Moderne Messeinrichtung (mME)", ["fensterBis", "LFZ"]]] }
    },
    start: {}, abgeleitet: {}, reihenfolge: [["mme", ["M"]], ["ims", ["I"]]], tatsachen: {},
    weichen: { ankuendigen: [["wmsb", "wMSB betreibt die Messlokation", "gMSB betreibt sie selbst"], ["verzicht", "wMSB verzichtet auf den Einbau", "wMSB baut vielleicht selbst ein"]] },
    schluss: [
      { wenn: "mme", gut: true, titel: "Der Einbau der mME ist angekündigt", text: "Klappt er im Zeitfenster nicht und ist er weiter geplant, beginnt der Prozess von vorn." },
      { wenn: "bestandsschutz", gut: true, titel: "Die Messlokation hat Bestandsschutz", text: "Die vorhandenen Geräte bleiben, der gMSB baut hier kein iMS ein. LF und NB hat er noch nicht informiert." },
      { wenn: "eingebaut", gut: true, titel: "Das iMS ist eingebaut", text: "Der MSB schickt NB, LF und gMSB die geänderten Stammdaten. Der NB prüft, ob sich das Bilanzierungsverfahren ändert." },
      { wenn: "uebernahme", gut: true, titel: "Der gMSB übernimmt den Messstellenbetrieb", text: "Er meldet die Messlokation beim NB an und baut das iMS selbst ein. Der bisherige MSB kann das nicht ablehnen." },
      { wenn: "fortsetzung", gut: true, titel: "Der Einbauversuch geht weiter", text: "LF und NB kennen den neuen Zeitpunkt. Ab dann gelten wieder acht Wochen." },
      { titel: "Es ist kein iMS-Einbau mehr geplant", text: "Die vorhandenen Geräte bleiben. Für einen neuen Anlauf beginnt der Prozess wieder mit der ersten Vorabinformation." }],
    teile: [
      { id: "M", titel: "Ersteinbau einer mME", quelle: "WiM Strom Teil 1, Kap. 3.4", wenn: "mme", diagramm: { rollen: ["GMSB", "LFN"], start: [], antwort: [], inhalt: ["1"] } },
      { id: "I", titel: "Ersteinbau eines iMS", quelle: "WiM Strom Teil 1, Kap. 3.5", wenn: "ims", diagramm: { rollen: ["GMSB", "MSB", "LFN", "NB"], start: ["1"], antwort: ["2"], inhalt: ["1", "2", alt(["Bestandsschutz nach § 19 MsbG"], ["else", "3", "4",
        alt(["Gerätewechsel wird durch MSB erfolgreich durchgeführt", "5"], ["Gerätewechsel wird durch MSB angestoßen, scheitert aber", "6", opt("gMSB möchte Messstellenbetrieb übernehmen", "7")], ["MSB führt Gerätewechsel nicht durch", "8"]), opt("wenn kein Gerätewechsel möglich", "9", "10")])] } }],
    aktionen: aktionen, ebd: { E_0233: { fest: {}, normal: { "1": false, "2": true, "3": true, "4": false } } },
    wege: [
      { id: "ueblich", text: "Einbau gelingt", wenn: "ims", wahl: {} }, { id: "fenster", text: "LF bleibt", wenn: "mme", wahl: {} }, { id: "lfWechsel", text: "LF wechselt vor dem Einbau", wenn: "mme", wahl: { lfWechsel: { option: "ja" } } },
      { id: "schutz", text: "Bestandsschutz", wenn: "wmsb", wahl: { schutzPruefen: { option: "schutz", antworten: { E_0233: { "1": true, "2": false } } } } },
      { id: "verzicht", text: "wMSB verzichtet, gMSB übernimmt", wenn: "wmsb", wahl: { schutzPruefen: { option: "verzicht", antworten: { E_0233: { "3": false, "4": true } } } } },
      { id: "scheitert", text: "wMSB scheitert, gMSB übernimmt", wenn: "wmsb", wahl: { einbauMsb: { option: "neinZ74" } } },
      { id: "spaeter", text: "Neuer Zeitpunkt", wenn: "ims", wahl: { einbauMsb: { option: "neinZ74" }, uebernehmen: { option: "spaeter" }, einbauGmsb: { option: "spaeter" } } },
      { id: "kein", text: "Kein Einbau möglich", wenn: "ims", wahl: { einbauMsb: { option: "neinZ75" }, uebernehmen: { option: "keinZ75" }, einbauGmsb: { option: "keinZ75" } } }],
    aufgaben: aufgaben, nachrichten: nachrichten, namen: L.namen
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMessstelle === "undefined" ? require("./ablauf-messstelle.js") : ablaufMessstelle);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufErsteinbau);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufErsteinbau;
