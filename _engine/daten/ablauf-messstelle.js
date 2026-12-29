// ablauf-messstelle.js - gemeinsame Teile der Abläufe zum Messstellenbetrieb Strom für die Seite prozesskette.html:
// Gerätewechsel und Geräteübernahme (WiM Strom Teil 1, Kap. 3.1 und 3.2) und die Stammdaten der Messlokation, die der NB
// dem künftigen MSB schickt (55043, 55168) und die dieser bestätigt (55169). Dazu die Stammdatenänderung, mit der der NB dem LF den neuen MSB nennt. Von Hand gepflegt; Aufbau wie in ablauf-lieferbeginn.js.
//
// `teile(N, …)` liefert Sequenzdiagramme, Aktionen, Aufgaben und Nachrichten; N ist der Schlüssel des MSB, der die Messlokation
// übernimmt: MSBN beim Wechsel, GMSB bei der Verpflichtung des grundzuständigen MSB. `geraete` der Ausgangslage nennt den Umfang:
//   wechsel     alle Geräte werden getauscht          uebernahme  alle Geräte gehen auf den neuen MSB über
//   beides      der Zähler wird getauscht, die technische Steuereinrichtung übernommen
// Anker: G = Anzeige oder Anfrage beim MSBA, W = Tag des Wechsels oder der Übernahme. `wechselTag` ist dieser Tag, `ablesefrist` der
// 28. Tag danach.
var ablaufMessstelle = (function () {
  "use strict";
  var AJT = "Einzelheiten zu einer Anpassung/Änderung";
  var ajt = function () { return [["AJT", "4465", "antwortcode", "", AJT], ["AJT", "1082", "ebd", "", AJT]]; };

  // ---- Stammdaten der Messlokation, Lokationsbündel aus einer Marktlokation und einer Messlokation ----
  // Ist die Messlokation neu, gibt es noch keinen Zähler, keinen MSBA und keinen Ableseturnus (`neu`)
  var adresse = function (q, name) { return (name ? [["NAD+" + q, "3036", "kunde"], ["NAD+" + q, "3045", "=Z01"]] : []).concat([["NAD+" + q, "3042", "messstrasse"], ["NAD+" + q, "3164", "ort"], ["NAD+" + q, "3251", "plz"], ["NAD+" + q, "3207", "=DE"]]); };
  var betreiber = function (seq) { return [["CAV+Z91", "1131", "kuenftig", seq], ["CAV+Z91", "7110", "betreiberart", seq], ["CAV+Z91", "7110", "=Z19", seq]]; };
  var ZWECK = "Verwendungszweck des Wertes", STELLEN = "Vor- und Nachkommastellen des Zählwerks", OHNE_ZAEHLZEIT = "Zugeordnete Zählzeitdefinition";
  var stammdaten = [["LOC+Z16", "3225", "malo"], ["LOC+Z17", "3225", "melo"], ["RFF+Z50", "1154", "malo"],
    ["RFF+Z31", "1153", "=Z31", "SEQ+Z78"], ["RFF+Z31", "1154", "=9992000000026", "SEQ+Z78"],
    ["RFF+Z18", "1153", "=Z18", "SEQ+Z58"], ["RFF+Z18", "1154", "malo", "SEQ+Z58"], ["RFF+Z33", "1154", "=9992000001016", "SEQ+Z58"],
    ["RFF+Z18", "1154", "malo", "SEQ+Z01"], ["QTY+31", "6060", "verbrauch", "SEQ+Z01"], ["CCI+Z30", "7037", "=Z07"], ["CCI+ZA2", "7037", "=ZE9", "SEQ+Z01"], ["CAV+Z89", "1131", "LFN", "SEQ+Z01"], ["CAV+Z90", "1131", "UENB", "SEQ+Z01"]].concat(betreiber("SEQ+Z01"), [
    ["CAV+E06", "7111", "=E06", "SEQ+Z01"], ["CAV+Z53", "7111", "einordnung", "SEQ+Z01"], ["CCI+6", "7037", "=ZA8", "SEQ+Z01"], ["CCI+ZA6", "7037", "=ZA6", "SEQ+Z01"], ["CAV+E02", "7111", "=E02", "SEQ+Z01"],
    ["RFF+Z18", "1154", "malo", "SEQ+Z27"], ["PIA+5", "7140", "=9991000000044", "SEQ+Z27"], ["CCI", "7059", "=Z41", "SEQ+Z27", OHNE_ZAEHLZEIT],
    ["RFF+Z19", "1154", "melo", "SEQ+Z18"]], betreiber("SEQ+Z18"), [["CAV+ZF0", "1131", "grundzustaendig", "SEQ+Z18"], ["CAV+E06", "7111", "=E06", "SEQ+Z18"], ["CCI+Z01", "7037", "=Z82"], ["CCI+Z32", "7037", "=ZC3", "SEQ+Z18"],
    ["RFF+Z19", "1154", "melo", "SEQ+Z19"], ["PIA+5", "7140", "=9991000000151", "SEQ+Z19"], ["CAV+ZC9", "7110", "=Z07"], ["CAV+Z88", "7110", "=Z07", "SEQ+Z19"], ["CCI", "7059", "=Z41", "SEQ+Z19", OHNE_ZAEHLZEIT],
    ["RFF+Z18", "1154", "malo", "SEQ+Z21"], ["CCI+Z02", "7059", "=Z02", "SEQ+Z21"], ["CCI+Z02", "7037", "=E01", "SEQ+Z21"], ["CAV", "7111", "=H0", "SEQ+Z21", "Normiertes Profil"]],
    ["Z07", "Z08", "Z03", "Z05"].reduce(function (l, q) { return l.concat(q === "Z07" ? adresse(q, true).slice(0, 2) : adresse(q, q !== "Z03"), [["RFF+Z19", "1154", "melo", "NAD+" + q]]); }, []));
  var vorhanden = [["DTM+752", "2380", "=31.12.2026"], ["CAV+ZB4", "1131", "MSBA", "SEQ+Z18"],
    ["RFF+Z19", "1154", "melo", "SEQ+Z03"], ["CAV+MME", "7111", "=MME", "SEQ+Z03"], ["CAV+MME", "7110", "=Z04", "SEQ+Z03"], ["CAV+Z30", "7110", "zaehler", "SEQ+Z03"], 
    ["CAV+ETZ", "7111", "=ETZ", "SEQ+Z03"], ["CAV+ERZ", "7111", "=ERZ", "SEQ+Z03"], ["CAV+Z58", "7110", "=Z07", "SEQ+Z03"], ["CAV+DPA", "7111", "=DPA", "SEQ+Z03"], ["RFF+Z19", "1154", "melo", "SEQ+Z20"], ["PIA+5", "7140", "=1-0:1.8.0", "SEQ+Z20"], ["CAV+ZD9", "7111", "=ZD9", "SEQ+Z20"],
    ["CCI+11", "7037", "=Z33", "SEQ+Z20"], ["CAV", "7110", "=6:4", "SEQ+Z20", STELLEN]];   // sechs Stellen vor, vier nach dem Komma
  // Mit Gateway: Der Zähler verweist darauf, und die OBIS-Kennzahl gehört zum Gateway mit einer Konfigurations-ID
  var MME = [["CAV+MMR", "7111", "=MMR", "SEQ+Z03"], ["RFF+MG", "1153", "=MG", "SEQ+Z20"], ["RFF+MG", "1154", "zaehler", "SEQ+Z20"]];
  var IMS = [["RFF+Z14", "1154", "gateway", "SEQ+Z03"], ["CCI+E12", "7037", "-", "SEQ+Z03"], ["RFF+MG", "1153", "=Z14", "SEQ+Z20"], ["RFF+MG", "1154", "gateway", "SEQ+Z20"], ["RFF+Z18", "1154", "malo", "SEQ+Z20"], ["RFF+AGK", "1154", "=K0000000001", "SEQ+Z20"],
    ["CAV+Z30", "7110", "gateway", "SEQ+Z13"], ["RFF+MG", "1154", "zaehler", "SEQ+Z05"], ["CAV+Z30", "7110", "modem", "SEQ+Z05"], ["CAV+LTE", "7111", "=LTE", "SEQ+Z05"]];
  var zwecke = ["V05", "V06", "V15"].map(function (c, i) { return ["PIA+5", "7143", "=" + c, "SEQ+Z27", "", i + 1]; });
  // Inhalt einer Nachricht mit allen Stammdaten: eigene Felder dazu, `neu` = Merkmal der neuen Messlokation
  function mitStammdaten(nachricht, neu) {
    return Object.assign({}, nachricht, { felder: (nachricht.felder || []).concat(stammdaten), felderAb: { "202610": zwecke },
      felderBei: [[[], vorhanden], ["!ims", MME], ["ims", IMS]].map(function (x) { return { wenn: (neu ? ["!" + neu] : []).concat(x[0]), felder: x[1] }; }).concat({ vor: "202610", felder: [["RFF+Z16", "1154", "malo", "SEQ+Z18"], ["CAV", "7111", "=Z84", "CCI+ZA8", ZWECK], ["CAV", "7111", "=Z84", "CCI+ZA7", ZWECK]] }, neu ? { wenn: neu, felder: [["CAV+ZB4", "1131", "-", "SEQ+Z18"]] } : [], nachricht.felderBei || []),
      exemplare: [{ gruppe: "SEQ+Z58", saetze: [[["RFF+Z19", "1153", "=Z19", "SEQ+Z58"], ["RFF+Z19", "1154", "melo", "SEQ+Z58"], ["RFF+Z33", "1154", "=9992000001032", "SEQ+Z58"]]] }] });
  }

  // ---- Gerätewechsel und Geräteübernahme ----
  // bereit: Merkmal, ab dem N mit den Geräten beginnt; vorher: Texte für Aktionen, die gar nicht erst beginnen
  function teile(N, bereit, vorher, namen) {
    var w = [bereit, "msba", "wechsel"], u = [bereit, "msba", "uebernahme"];
    var ohneW = function (l) { return vorher.concat([["!wechsel", "Die Geräte werden nicht gewechselt, sondern übernommen."]], l); };
    var ohneU = function (l) { return vorher.concat([["!uebernahme", "Der neue MSB übernimmt keine Geräte, er wechselt sie."]], l); };
    var NEIN = ["wechselNein", "Der MSBA hat dem Gerätewechsel widersprochen."], ORT = ["ortNein", "Der Gerätewechsel ist vor Ort gescheitert."], KEIN = ["uebernahmeNein", "Die Geräteübernahme ist nicht zustande gekommen."];
    var IMS = "Bei einem iMS liest der MSBA selbst aus.";
    var aktion = function (teil, nr, titel, von, an, pids, wenn, ohne, mehr) { return Object.assign({ teil: teil, nr: nr, titel: titel, von: von, an: an, pids: pids, wenn: wenn, ohne: ohne }, mehr); };
    var werte = function (teil, nr, wer, wenn, ohne, text) { return aktion(teil, nr, "ref Aufbereitung und Übermittlung von Werten vom MSB der Messlokation", wer, undefined, [], wenn, ohne, { anText: "MSB der Marktlokation", ref: true, hinweis: text }); };
    var ABLESEN = { frist: { art: "ÜT", vor: "ablesefrist", wt: 3 } };
    var aktionen = [
      aktion("W", "1", "Anzeige Gerätewechselabsicht", N, "MSBA", ["17009"], w, ohneW("Der Gerätewechsel findet nicht statt."), { frist: { art: "ÜT", vor: "wechselTag", wt: 4 },
        hinweis: "Der Wechsel ist frühestens am 4. Werktag nach der Anzeige möglich und liegt höchstens 9 Werktage vor oder nach dem bestätigten Termin (Realisierungskorridor)." }),
      aktion("W", "2", "Antwort", "MSBA", N, ["19015", "19016"], w.concat("~stumm"), ohneW([["stumm", "Der MSBA hat nicht geantwortet."], "Der Gerätewechsel findet nicht statt."]), { frist: { art: "ÜT", vor: "wechselTag", wt: 2 } }),
      aktion("W", "3", "Zeitpunkt Übernahme des Messstellenbetriebs", N, "MSBA", ["21010_W"], w.concat("!wechselNein", "!ortNein"), ohneW([NEIN, ORT, "Der Gerätewechsel findet nicht statt."]), { fristText: "unverzüglich nach der Übernahme",
        hinweis: "Ab diesem Zeitpunkt, dem Beginn der ersten vollständig gemessenen Viertelstunde, ist der neue MSB für die Werte zuständig." }),
      aktion("W", "4", "ref Stammdatenänderung vom MSB (verantwortlich) ausgehend", N, undefined, [], w.concat("!wechselNein", "!ortNein"), ohneW([NEIN, ORT, "Der Gerätewechsel findet nicht statt."]), { anText: "NB und LF", ref: true, hinweis: "Mit den neuen Geräten. Steht in der Kette „Stammdatenänderung Strom“." }),
      aktion("W", "5", "Zählerstand und Zeitpunkt des Geräteausbaus", N, "MSBA", ["13017_W"], w.concat("!wechselNein", "!ortNein", "!ims", "!eigenausbau"), ohneW([NEIN, ORT, ["eigenausbau", "Der MSBA baut seine Geräte selbst aus und liest dabei ab."], IMS]), ABLESEN),
      aktion("W", "6", "Zeitpunkt des Geräteausbaus", N, "MSBA", ["21036"], w.concat("!wechselNein", "!ortNein", "ims", "!eigenausbau"), ohneW([NEIN, ORT, ["eigenausbau", "Der MSBA baut seine Geräte selbst aus."], "Bei einer mME mit Wirkarbeitsmessung nennt Nr. 5 den Zeitpunkt zusammen mit dem Zählerstand."]), { frist: { art: "ÜT", nach: "21010_W", wt: 3 } }),
      werte("W", "7", N, w.concat("!wechselNein", "!ortNein"), ohneW([NEIN, ORT, "Der Gerätewechsel findet nicht statt."]), "Werte ab der Übernahme."),
      werte("W", "8", "MSBA", w.concat("!wechselNein", "!ortNein"), ohneW([NEIN, ORT, "Der Gerätewechsel findet nicht statt."]), "Werte bis zur Übernahme."),
      aktion("U", "1", "Anforderung Geräteübernahmeangebot", N, "MSBA", ["35001"], u, ohneU("Die Geräteübernahme findet nicht statt."), { fristText: "keine", hinweis: "Der Übernahmetag liegt höchstens 9 Werktage vor oder nach dem bestätigten Termin." }),
      aktion("U", "2", "Geräteübernahmeangebot", "MSBA", N, ["15001"], u, ohneU("Die Geräteübernahme findet nicht statt."), { frist: { art: "ÜT", nach: "35001", wt: 4 }, hinweis: "Zu jedem Gerät eine Position mit eigenem Entgelt." }),
      aktion("U", "3", "Bestellung", N, "MSBA", ["17001"], u.concat("~angebotNein"), ohneU("Der neue MSB nimmt das Angebot nicht an."), { frist: { art: "ÜT", nach: "15001", wt: 3 }, hinweis: "Nicht bestellte Positionen gelten als abgelehnt." }),
      aktion("U", "4", "Bestellbestätigung", "MSBA", N, ["19001", "19002"], u.concat("~angebotNein"), ohneU("Es gibt keine Bestellung."), { frist: { art: "ÜT", nach: "17001", wt: 2 } }),
      aktion("U", "5", "Zählerstand zur Geräteübernahme", "MSBA", N, ["13017_U"], u.concat("!uebernahmeNein", "!wechsel", "!ims"), ohneU([KEIN, ["wechsel", "Der Zähler wird gewechselt und nicht übernommen."], IMS]), ABLESEN),
      werte("U", "6", "MSBA", u.concat("!uebernahmeNein", "!wechsel"), ohneU([KEIN, "Der Zähler wird gewechselt und nicht übernommen."]), "Werte bis zur Übernahme."),
      werte("U", "7", N, u.concat("!uebernahmeNein", "!wechsel"), ohneU([KEIN, "Der Zähler wird gewechselt und nicht übernommen."]), "Werte ab der Übernahme.")];

    var aufgaben = [
      { id: "anzeigen", rolle: N, wenn: w, titel: "Dem MSBA den Gerätewechsel anzeigen", hinweis: "Mit Tag und Uhrzeit des Wechsels und den betroffenen Geräten.", optionen: [{ id: "senden", text: "Anzeige senden", nachrichten: ["17009"] }] },
      { id: "anzeigePruefen", rolle: "MSBA", wenn: w, titel: "Baut der MSBA seine Geräte selbst aus?", auf: "17009", hinweis: "Die Antworten stehen in den Codelisten S_0065 und S_0066 (E_0204). Antwortet der MSBA nicht, darf der neue MSB die Geräte ausbauen.", optionen: [
        { id: "nein", text: "Kein Eigenausbau", wenn: "wechselRechtzeitig", code: "ZB5", ebd: "S_0066", nachrichten: ["19015"], setzt: { eigenausbau: false, stumm: false } },
        { id: "selbst", text: "Geräte selbst ausbauen", wenn: "wechselRechtzeitig", code: "ZB4", ebd: "S_0065", nachrichten: ["19015"], setzt: { eigenausbau: true, stumm: false } },
        { id: "spaet", text: "Ablehnen, Anzeige kommt zu spät", wenn: "!wechselRechtzeitig", code: "E17", ebd: "S_0066", nachrichten: ["19016"], setzt: { wechselNein: true, eigenausbau: false, stumm: false } },
        { id: "fremd", text: "Ablehnen, Geräte gehören einem anderen MSB", code: "Z07", ebd: "S_0066", nachrichten: ["19016"], setzt: { wechselNein: true, eigenausbau: false, stumm: false } },
        { id: "keine", text: "Nicht antworten", nachrichten: [], setzt: { eigenausbau: false, stumm: true } }] },
      { id: "anfragen", rolle: N, wenn: u, titel: "Beim MSBA ein Angebot für die Geräte anfragen", optionen: [{ id: "senden", text: "Anfrage senden", nachrichten: ["35001"] }] },
      { id: "anbieten", rolle: "MSBA", wenn: u, titel: "Geräte anbieten", auf: "35001", hinweis: "Das Angebot ist entgeltfrei. Verkauft wird je Stück, überlassen gegen ein Entgelt je Tag.", optionen: [
        { id: "kauf", text: "Zum Kauf anbieten", nachrichten: ["15001"], angaben: { angebot: "Z07" }, setzt: { angebotNein: false } },
        { id: "nutzung", text: "Zur Nutzung überlassen", nachrichten: ["15001"], angaben: { angebot: "Z08" }, setzt: { angebotNein: false } },
        { id: "fremd", text: "Nicht anbieten, Geräte gehören einem anderen MSB", nachrichten: ["15001"], angaben: { angebot: "Z07", fremd: true }, setzt: { angebotNein: true, uebernahmeNein: true } }] },
      { id: "bestellen", rolle: N, wenn: u.concat("!angebotNein"), titel: "Angebot annehmen?", auf: "15001", optionen: [
        { id: "ja", text: "Geräte bestellen", nachrichten: ["17001"] }, { id: "nein", text: "Nicht bestellen", nachrichten: [], setzt: { angebotNein: true, uebernahmeNein: true } }] },
      { id: "bestellungPruefen", rolle: "MSBA", wenn: u.concat("!angebotNein"), titel: "Bestellung prüfen", auf: "17001", hinweis: "Die Antworten stehen in den Codelisten S_0067 und S_0068 (E_0247).", optionen: [
        { id: "ja", text: "Bestellung bestätigen", code: "Z13", ebd: "S_0067", nachrichten: ["19001"] },
        { id: "umfang", text: "Ablehnen, mehr bestellt als angeboten", code: "Z32", ebd: "S_0068", nachrichten: ["19002"], setzt: { uebernahmeNein: true } },
        { id: "preis", text: "Ablehnen, Preis ist falsch", code: "5", ebd: "S_0068", nachrichten: ["19002"], setzt: { uebernahmeNein: true } }] },
      { id: "wechseln", rolle: N, wenn: w.concat("!wechselNein"), titel: "Geräte vor Ort wechseln", hinweis: "Nach dem Ausbau der alten baut der neue MSB seine Geräte ein und nimmt die Messlokation in Betrieb.", optionen: [
        { id: "ja", text: "Geräte sind gewechselt", nachrichten: ["21010_W", "13017_W", "21036"], nurWenn: { "13017_W": ["!ims", "!eigenausbau"], "21036": ["ims", "!eigenausbau"] } },
        { id: "nein", text: "Wechsel ist gescheitert", nachrichten: [], setzt: { ortNein: true } }] },
      { id: "ablesen", rolle: "MSBA", wenn: u.concat("!uebernahmeNein", "!wechsel", "!ims"), titel: "Zähler zur Übernahme ablesen", hinweis: "Empfohlen wird ein wahrer Wert unmittelbar vor der Übernahme.", optionen: [{ id: "senden", text: "Zählerstand senden", nachrichten: ["13017_U"] }] }];

    var mscons = function (von, an) { return { format: "MSCONS", von: von, an: an, zeit: ["W", 1, "11:00"], felder: [["BGM+7", "1001", "=7"], ["LOC+172", "3225", "melo"], ["RFF+MG", "1154", "zaehler"]],
      positionen: { aus: "ablesung", felder: [["LIN", "1082", "nr", "", "lfd. Position"], ["PIA+5", "7140", "obis"], ["QTY+220", "6063", "=220"], ["QTY+220", "6060", "wert"], ["DTM+7", "2380", "nutzung"], ["DTM+60", "2380", "ausbau"]] } }; };
    var iftsta = function (zeit, von, an, felder, mehr) { return Object.assign({ format: "IFTSTA", von: von, an: an, zeit: zeit, felder: [["LOC+172", "3225", "melo"]].concat(felder) }, mehr); };
    var ordrsp = function (zeit, bezug, felder, mehr) { return Object.assign({ format: "ORDRSP", von: "MSBA", an: N, zeit: zeit, bezug: bezug, bezugFeld: "RFF+ON", felder: ajt().concat(felder) }, mehr); };
    var nachrichten = {
      "17009": { format: "ORDERS", von: N, an: "MSBA", zeit: ["G", 0, "10:00"], felder: [["DTM+203", "2380", "wechselZeit"], ["IMD", "7081", "umfangWechsel", "", "Produkt-/Leistungsbeschreibung"], ["LOC+172", "3225", "melo"]],
        positionen: { aus: "tausch", felder: [["LIN", "1082", "nr", "", "Positionsdaten"], ["CCI", "7037", "art", "", "Geräteart"], ["RFF+Z09", "1154", "nummer"]] } },
      "19015": ordrsp(["G", 1, "10:00"], "17009", [], { felderBei: [{ codes: ["ZB5"], felder: [["NAD+Z22", "3036", "=Lager Messstellenbetrieb"], ["NAD+Z22", "3042", "strasse"], ["NAD+Z22", "3164", "ort"], ["NAD+Z22", "3251", "plz"], ["NAD+Z22", "3207", "=DE"]] }] }),
      "19016": ordrsp(["G", 1, "10:00"], "17009", [], { felderBei: [{ codes: ["Z07"], felder: [["NAD+VY", "3039", "EIGNER"]] }] }),
      "21010_W": iftsta(["W", 0, "15:00"], N, "MSBA", [["DTM+293", "2380", "uebernahmeZeit"]]),
      "13017_W": mscons(N, "MSBA"), "13017_U": mscons("MSBA", N),
      "21036": iftsta(["W", 1, "11:00"], N, "MSBA", [["DTM+293", "2380", "ausbauZeit"]]),
      "35001": { format: "REQOTE", von: N, an: "MSBA", zeit: ["G", 0, "10:30"], felder: [["DTM+76", "2380", "uebernahmeTag"], ["LOC+172", "3225", "melo"], ["LIN", "1082", "=1", "", "Positionsdaten"]] },
      "15001": { format: "QUOTES", von: "MSBA", an: N, zeit: ["G", 2, "10:00"], bezug: "35001", bezugFeld: "RFF+AAV", felder: [["DTM+76", "2380", "uebernahmeTag"], ["IMD+Z07", "7081", "angebot"], ["LOC+172", "3225", "melo"]],
        positionen: { aus: "angebote", felder: [["LIN", "1082", "nr", "", "Positionsdaten"], ["LIN", "7140", "artikel", "", "Positionsdaten"], ["IMD+Z09", "7081", "nichtMoeglich"], ["DTM+94", "2005", "baujahrArt"], ["DTM+94", "2380", "baujahr"], ["DTM+Z04", "2380", "eichung"],
          ["CCI+E13", "7037", "E13"], ["CAV+MME", "7111", "MME"], ["CAV+MME", "7110", "typ"], ["CAV+ETZ", "7111", "ETZ"], ["CAV+ERZ", "7111", "ERZ"], ["CCI+Z27", "7037", "Z27"], ["CAV+TSU", "7111", "TSU"],
          ["CCI+Z75", "7037", "Z75"], ["CAV+ZV8", "7110", "firmware"], ["CAV+ZV9", "7110", "geraetetyp"], ["CAV+ZW0", "7110", "sim"], ["CAV+ZW1", "7110", "imsi"], ["CAV+ZW2", "7110", "provider"], ["CAV+ZW3", "7110", "ip"],
          ["CCI+Z76", "7037", "Z76"], ["CCI+Z28", "7037", "Z28"], ["CAV+DPA", "7111", "DPA"], ["CCI+E12", "7037", "E12"], ["CAV+MMR", "7111", "erfassung"],
          ["PRI+CAL", "5118", "preis"], ["PRI+CAL", "5284", "menge"], ["PRI+CAL", "6411", "einheit"], ["RFF+Z09", "1154", "nummer"], ["NAD+VY", "3039", "eigner"]] } },
      "17001": { format: "ORDERS", von: N, an: "MSBA", zeit: ["G", 3, "10:00"], bezug: "15001", bezugFeld: "RFF+AAG", felder: [["DTM+203", "2380", "uebernahmeTag"]], positionen: { aus: "bestellt", felder: [["LIN", "1082", "nr", "", "Positionsdaten"], ["RFF+Z03", "1154", "position"]] } },
      "19001": ordrsp(["G", 4, "10:00"], "17001", [["DTM+203", "2380", "uebernahmeTag"]]),
      "19002": ordrsp(["G", 4, "10:00"], "17001", [["DTM+203", "2380", "uebernahmeTag"]])
    };
    return {
      teile: [
        { id: "W", titel: "Gerätewechsel", quelle: "WiM Strom Teil 1, Kap. 3.1", wenn: "wechsel", diagramm: { rollen: [N, "MSBA"], namen: namen, start: ["1"], antwort: ["2"], inhalt: ["1", "2", "3", "4",
          { art: "opt", zweige: [{ wenn: "wenn Messeinrichtung selbst von Wechsel betroffen ist", inhalt: [{ art: "opt", zweige: [{ wenn: "wenn kein Eigenausbau des MSBA", inhalt: [
            { art: "alt", zweige: [{ wenn: "bei kME oder mME mit Wirkarbeitsmessung", inhalt: ["5"] }, { wenn: "else", inhalt: ["6"] }] }] }] }, "7", "8"] }] }] } },
        { id: "U", titel: "Geräteübernahme", quelle: "WiM Strom Teil 1, Kap. 3.2", wenn: "uebernahme", diagramm: { rollen: [N, "MSBA"], namen: namen, start: ["1", "3"], antwort: ["2", "4"], inhalt: ["1", "2", "3", "4",
          { art: "opt", zweige: [{ wenn: "wenn Messeinrichtung selbst von Übernahme betroffen ist", inhalt: [{ art: "opt", zweige: [{ wenn: "bei kME oder mME mit Wirkarbeitsmessung", inhalt: ["5"] }] }, "6", "7"] }] }] } }],
      aktionen: aktionen, aufgaben: aufgaben, nachrichten: nachrichten };
  }

  // ---- Stammdatenänderung des NB an den LF (GPKE Teil 4, Kap. 1.4.2) ----
  // Der LF erfährt den neuen MSB der Markt- und der Messlokation. Die Zuordnung steht erst nach dem Wechsel fest, die Änderung gilt deshalb
  // rückwirkend und nennt nur einen Zeitraum. teil, nr: Stelle der „ref“-Aktion; wenn: Merkmal, ab dem der neue MSB zugeordnet ist;
  // ohne: Texte, wenn es dazu nicht kommt; zeit: Anker und Werktage bis zum Versand
  function anLf(teil, nr, wenn, ohne, zeit) {
    var RUECK = ["55622", "55626"], STAND = ["21047", "21047_M"], EBD = "E_0408", minute = function (i) { return String(i + 1).padStart(2, "0"); };
    var rueck = function (id, text, code, weg, setzt, mehr) { return Object.assign({ id: id, text: text, nachrichten: RUECK, code: code, ebd: EBD, pruefung: [{ ebd: EBD, weg: weg }], setzt: setzt }, mehr); };
    var malo = [["LOC+Z16", "3225", "malo"], ["STS+7", "9013", "=ZX6"], ["STS+7", "9013", "=ZW4"]], melo = [["LOC+Z17", "3225", "melo"], ["STS+7", "9013", "=ZX7"]];
    // Codes der Gruppen: gültige oder vom LF erwartete Daten
    var datenMalo = function (seq, nad, msb, art) { return [["SEQ+" + seq, "1229", "=" + seq], ["SEQ+" + seq, "1050", "zeitraum"], ["CAV+Z91", "1131", msb], ["CAV+Z91", "7110", art], ["CAV+Z91", "7110", "=Z19"], ["CAV+E06", "7111", "=E06"], ["CAV+Z53", "7111", "einordnung"],
      ["NAD+" + nad, "3035", "=" + nad], ["NAD+" + nad, "3042", "messstrasse"], ["NAD+" + nad, "3164", "ort"], ["NAD+" + nad, "3251", "plz"], ["NAD+" + nad, "3207", "=DE"], ["RFF+Z46", "1154", "zeitraum", "NAD+" + nad]]; };
    var anlage = function (seq) { return [["SEQ+" + seq, "1229", "=" + seq], ["SEQ+" + seq, "1050", "zeitraum"], ["CAV+ZH8", "7111", "=ZH8"]]; };
    var datenMelo = function (seq, msb, art) { return [["SEQ+" + seq, "1229", "=" + seq], ["SEQ+" + seq, "1050", "zeitraum"], ["RFF+Z05", "1154", "=NEIN"], ["CAV+Z91", "1131", msb], ["CAV+Z91", "7110", art], ["CAV+Z91", "7110", "=Z19"], ["CAV+ZF0", "1131", "grundzustaendig"]]; };
    var antwort = function (i, bezug, felder, erwartet) { return { von: "LFN", an: "NB", zeit: [zeit[0], zeit[1] + 1, "11:" + minute(i)], bezug: bezug, antwort: true, jeZeitraum: true, zeitscheiben: { codes: ["A02"], daten: "Z48" }, felder: felder, felderBei: erwartet }; };
    var stand = function (i, bezug) { return { format: "IFTSTA", von: "NB", an: "LFN", zeit: [zeit[0], zeit[1] + 3, "11:" + minute(i)], bezug: bezug, bezugFeld: "RFF+ACW", felder: [["STS+Z43", "9013", "antwortcode"], ["STS+Z43", "1131", "=E_0626"]],
      felderBei: [{ codes: ["A01"], felder: [["STS+Z43", "4405", "=Z47"]] }, { codes: ["A02"], felder: [["STS+Z43", "4405", "=Z48"]] }] }; };
    return {
      aktionen: [
        { teil: teil, nr: nr, titel: "ref Stammdatenänderung vom NB (verantwortlich) ausgehend", von: "NB", an: "LFN", ref: true, pids: ["55616", "55620"], wenn: wenn, ohne: ohne, fristText: "unverzüglich nach der Zuordnung",
          hinweis: "Erst damit steht für den LF fest, wer der neue MSB ist und ab wann. Der NB informiert auch den neuen MSB (55628) und bei Bedarf den ÜNB (55688), siehe Kette „Stammdatenänderung Strom“." },
        { teil: teil, nr: nr, zusatz: "Rückmeldung", titel: "Rückmeldung auf Stammdatenänderung", von: "LFN", an: "NB", ref: true, pids: RUECK, wenn: [wenn, "rueckmeldung"], ohne: ohne.slice(0, -1).concat([["!" + wenn, ohne[ohne.length - 1]], "Der LF meldet sich nicht zurück, die Daten gelten als akzeptiert."]), frist: { art: "ÜT", nach: "55616", wt: 2 } },
        { teil: teil, nr: nr, zusatz: "Bearbeitungsstand", titel: "Bearbeitungsstand zur Rückmeldung", von: "NB", an: "LFN", ref: true, pids: STAND, wenn: [wenn, "abweichung"], ohne: ohne.slice(0, -1).concat([["!" + wenn, ohne[ohne.length - 1]], "Der LF hat keinen anderen Inhalt erwartet."]), frist: { art: "ÜT", nach: "55622", wt: 2 } }],
      aufgaben: [
        { id: "stammdaten", rolle: "NB", wenn: wenn, titel: "Dem LF den neuen MSB mitteilen", hinweis: "Je eine Nachricht für die Marktlokation und die Messlokation, gültig ab dem Tag der Zuordnung.", optionen: [{ id: "senden", text: "Stammdaten senden", nachrichten: ["55616", "55620"] }] },
        { id: "rueckmelden", rolle: "LFN", wenn: wenn, titel: "Auf die Stammdaten zurückmelden?", auf: "55616", hinweis: "Ohne Rückmeldung gelten die Daten nach zwei Werktagen als akzeptiert.", optionen: [
          rueck("ja", "Ohne Anmerkung übernommen", "A01", "10n 30n", { rueckmeldung: true, abweichung: false }),
          { id: "keine", text: "Keine Rückmeldung", nachrichten: [], setzt: { rueckmeldung: false, abweichung: false } },
          rueck("nein", "Weiter den bisherigen MSB erwartet", "A02", "10j 30n", { rueckmeldung: true, abweichung: true }, { wenn: "msba" })] },
        { id: "bearbeitungsstand", rolle: "NB", wenn: [wenn, "abweichung"], titel: "Stammdaten nach der Rückmeldung anpassen?", baeume: [{ ebd: "E_0626" }], auf: "55622", hinweis: "Der LF hält den bisherigen MSB für richtig. Bis zu einer weiteren Änderung gelten die übermittelten Daten.", optionen: [
          { id: "bleiben", text: "Bei den Daten bleiben", codes: ["A02"], nachrichten: STAND, setzt: { korrektur: false } }, { id: "aendern", text: "Änderung ankündigen", codes: ["A01"], nachrichten: STAND, setzt: { korrektur: true } }] }],
      ebd: { E_0626: { fest: { "10": [false, "Der LF hat mit A02 geantwortet."] }, normal: { "20": false } } },
      nachrichten: {
        "55616": { von: "NB", an: "LFN", zeit: [zeit[0], zeit[1], "11:01"], zeitscheiben: true, felder: malo.concat(datenMalo("Z01", "DP", "kuenftig", "betreiberart")), felderAb: { "202610": anlage("ZH6") } },
        "55620": { von: "NB", an: "LFN", zeit: [zeit[0], zeit[1], "11:02"], zeitscheiben: true, felder: melo.concat(datenMelo("Z18", "kuenftig", "betreiberart")) },
        "55622": antwort(0, "55616", malo, [{ codes: ["A02"], felder: datenMalo("Z80", "Z59", "MSBA", "betreiberartAlt") }, { codes: ["A02"], ab: "202610", felder: anlage("ZH7") }]),
        "55626": antwort(1, "55620", melo, [{ codes: ["A02"], felder: datenMelo("ZG6", "MSBA", "betreiberartAlt") }]),
        "21047": stand(0, "55622"), "21047_M": stand(1, "55626")
      }
    };
  }

  // n Monate später (oder früher) am selben Tag; gibt es ihn nicht, der Monatsletzte
  function monate(F, tag, n) {
    var t = tag.split("-").map(Number), m = t[1] - 1 + n, erster = (t[0] + Math.floor(m / 12)) + "-" + String((m % 12 + 12) % 12 + 1).padStart(2, "0") + "-01", letzter = F.plusTage(F.plusTage(erster.slice(0, 8) + "28", 4).slice(0, 8) + "01", -1);
    return erster.slice(0, 8) + String(Math.min(t[2], Number(letzter.slice(8)))).padStart(2, "0");
  }
  // Artikel-ID der Preisobergrenze (POG) nach dem Jahresverbrauch der Marktlokation (Codeliste der Artikelnummern und Artikel-ID, Kap. 3.5.1)
  var POG = [[100000, "001"], [50000, "002"], [20000, "003"], [10000, "004"], [6000, "006"], [-1, "024"]];
  function pog(verbrauch) { return "4-02-0-" + POG.find(function (p) { return Number(verbrauch) > p[0]; })[1]; }
  // Dieselben Stufen gegenüber dem NB (Kap. 3.5.2), nur die unterste hat eine andere Nummer
  function pogNb(verbrauch) { return pog(verbrauch).replace("4-02", "4-03").replace(/024$/, "015"); }

  // ---- Ausgangslage ----
  var GERAETE = [["wechsel", "Alle Geräte wechseln", ["gateway"]], ["uebernahme", "Alle Geräte übernehmen", ["gateway"]], ["beides", "Zähler wechseln, technische Steuereinrichtung übernehmen", ["gateway", "steuergeraet"]]];
  var ALTGERAETE = [["mme", "moderne Messeinrichtung (mME)", []], ["ims", "intelligentes Messsystem (iMS)", ["gateway"]]];
  return {
    mitStammdaten: mitStammdaten, teile: teile, anLf: anLf, monate: monate, pog: pog, pogNb: pogNb, ajt: ajt, start: { wechselNein: false, ortNein: false, uebernahmeNein: false },
    // Scheitert ein Teil, ist der Gesamtvorgang gescheitert
    abgeleitet: { geraeteNein: ["wechselNein", "ortNein", "uebernahmeNein"] },
    // Bei „beides“ hängt der nächste Schritt davon ab, ob der MSBA dem Wechsel des Zählers widersprochen hat
    weichen: ["anbieten", "bestellen", "bestellungPruefen"].reduce(function (w, a) { w[a] = [["wechselNein", "Gerätewechsel ist abgelehnt", "Gerätewechsel ist möglich"]]; return w; }, {}),
    auswahl: { geraete: GERAETE, altgeraet: ALTGERAETE },
    termine: { geraete: "wechsel", altgeraet: "mme", zaehler: "1ESY1160987654", gateway: "EPPC0212345678", steuergeraet: "TRE0012345", EIGNER: "9900000001008", UENB: "9900000000909" },
    merkmale: function (l) { return { wechsel: l.geraete !== "uebernahme", uebernahme: l.geraete !== "wechsel", ims: l.altgeraet === "ims" }; },
    fristen: function (F, tag) { return { wechselTag: tag, ablesefrist: F.plusTage(tag, 28) }; },
    werte: function (l, alle, F) {
      var tag = F.datum(l.wechsel), ims = l.altgeraet === "ims", beides = l.geraete === "beides";
      var kauf = alle.angebot !== "Z08", jahr = Number(l.wechsel.slice(0, 4));
      var geraete = [{ art: "ZD4", nummer: l.zaehler, artikel: "9990001000649", eichung: String(jahr + 5), preis: kauf ? "48.5" : "0.03", geraet: "zaehler" }]
        .concat(ims ? [{ art: "Z75", nummer: l.gateway, artikel: "9990001000772", eichung: String(jahr + 6), preis: kauf ? "142" : "0.09", geraet: "gateway" }] : [], beides ? [{ art: "Z27", nummer: l.steuergeraet, artikel: "9990001000673", preis: kauf ? "31" : "0.02", geraet: "steuerung" }] : []);
      var nr = function (x, i) { return Object.assign({}, x, { nr: String(i + 1) }); };
      // Je Position die Angaben zu ihrem Gerät, die der übrigen bleiben weg (null)
      var LEER = {}, art = function (codes) { return codes.split(" ").reduce(function (o, c) { o[c] = c; return o; }, {}); };
      var ANGABEN = { zaehler: Object.assign(art("E13 MME ETZ ERZ Z28 DPA E12"), { typ: "Z04", erfassung: ims ? "AMR" : "MMR" }), steuerung: art("Z27 TSU"),
        gateway: Object.assign(art("Z75"),
        l.stand < "202610" ? {} : { firmware: "2.1", geraetetyp: "SMGW 20", sim: "89490200001234567890", imsi: "262011234567890", provider: "Beispielfunk", ip: "IPv4" }) };
      Object.keys(ANGABEN).forEach(function (g) { Object.keys(ANGABEN[g]).forEach(function (k) { LEER[k] = null; }); });
      ["nichtMoeglich", "eigner", "baujahrArt", "baujahr", "eichung", "preis", "menge", "einheit", "nummer", "Z76"].forEach(function (k) { LEER[k] = null; });
      var angebote = geraete.map(nr).map(function (x) {
        return Object.assign({}, LEER, { nr: x.nr, artikel: x.artikel, geraet: x.geraet }, alle.fremd ? { nichtMoeglich: "Z09", eigner: l.EIGNER }
          : Object.assign({ baujahrArt: "94", baujahr: String(jahr - 3), eichung: x.eichung || null, preis: x.preis, menge: "1", einheit: kauf ? "H87" : "DAY", nummer: x.nummer }, ANGABEN[x.geraet])); });
      return { EIGNER: l.EIGNER, UENB: l.UENB, zaehler: l.zaehler, gateway: l.gateway, modem: "LTE0098765", einordnung: ims ? "Z52" : "Z53", uebernahmeTag: tag, wechselZeit: tag + " 10:00", ausbauZeit: tag + " 10:00", uebernahmeZeit: tag + " 10:30",
        umfangWechsel: beides ? "Z59" : "Z58", tausch: geraete.filter(function (x) { return x.geraet !== "steuerung"; }).map(nr).map(function (x) { return { nr: x.nr, art: x.art, nummer: x.nummer }; }),
        angebot: alle.angebot || "Z07", angebote: angebote, bestellt: angebote.filter(function (x) { return !beides || x.geraet === "steuerung"; }).map(function (x, i) { return { nr: String(i + 1), position: x.nr }; }),
        ablesung: [{ nr: "1", obis: "1-0:1.8.0", wert: "18734", nutzung: tag, ausbau: tag + " 10:00" }] };
    },
    // Der Wechsel liegt im Realisierungskorridor um den bestätigten Termin
    einwaende: function (l, feld, F, termin) {
      var von = F.werktag(termin, -9), bis = F.werktag(termin, 9);
      feld("wechsel", F.istWerktag(l.wechsel) && l.wechsel >= von && l.wechsel <= bis, "Der Wechsel oder die Übernahme liegt an einem Werktag im Realisierungskorridor: " + F.datumMitTag(von) + " bis " + F.datumMitTag(bis) + ".");
      feld("zaehler", /^[^|]{1,35}$/.test(l.zaehler), "Zählernummer: 1 bis 35 Zeichen, ohne „|“.");
      if (l.altgeraet === "ims") feld("gateway", /^E[A-Z0-9]{13}$/.test(l.gateway), "Die Nummer des Gateways hat 14 Zeichen und beginnt mit E (DIN 43863-5).");
      if (l.geraete === "beides") feld("steuergeraet", /^[^|]{1,35}$/.test(l.steuergeraet), "Nummer der Steuereinrichtung: 1 bis 35 Zeichen, ohne „|“.");
    },
    namen: { "9990001000649": "Zähleinrichtung", "9990001000772": "Smartmeter-Gateway", "9990001000673": "Technische Steuereinrichtung", "9991000000044": "Jahreswert der Marktlokation", "1-0:1.8.0": "Zählerstand Bezug", H0: "Haushalt" }
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = ablaufMessstelle;
