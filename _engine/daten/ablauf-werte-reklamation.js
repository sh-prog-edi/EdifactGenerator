// ablauf-werte-reklamation.js - Ablauf „Werte reklamieren Strom“ für die Seite prozesskette.html. Von Hand gepflegt; Aufbau und Schreibweise
// wie in ablauf-lieferbeginn.js, Werte und Nachrichten aus ablauf-messwerte.js. Grundlage: WiM Strom Teil 2 (BK6-24-174), Kap. 2.7
// Reklamation und 2.8 Stornierung von Werten, dazu MSCONS AHB, Kap. 12.
//
// `anlass` der Ausgangslage: wer den Fehler bemerkt, NB, LFN oder UENB (Reklamation beim MSB der Marktlokation), MSBM oder MSB (stellen
// selbst fest). `wertart` stand (13017), energie (13019) oder lastgang (13025), `fehler` hoch, niedrig oder fehlt. Mit `getrennt` liegt die
// Ursache in Messlokation 2, der MSB der Marktlokation reklamiert dann beim dortigen MSB („17113_MN“ usw., je nach Auslöser).
// Zählerstände und Energiemengen werden storniert und neu gesendet, Lastgänge überschrieben. `nummer` steht für die MSCONS, die vor der
// Kette gesendet wurden; daraus entsteht je Empfänger und Wert eine eigene Nummer.
var ablaufWerteReklamation = (function (L, W) {
  "use strict";
  var PARTNER = [["N", "NB", "NB", "vomNb", "3"], ["L", "LFN", "LF", "vomLf", "4"], ["U", "UENB", "ÜNB", "vomUenb", "5"]], STAND = "Bearbeitungsstand bei Beendigung des Prozesses", LISTE = { NB: "S_0076", MSBM: "S_0077", LFN: "S_0078", UENB: "S_0079" };
  var ABGELEHNT = ["abgelehnt", "Der MSB der Marktlokation hat die Reklamation abgelehnt."], ABGELEHNT_MELO = ["abgelehntMelo", "Der MSB der Messlokation hat die Reklamation abgelehnt."], NICHT = "Der MSB hat nicht abgelehnt.";
  var EINER = ["!getrennt", "Der MSB der Marktlokation kann die Werte selbst berichtigen."], ZWEI = ["getrennt", "Dafür braucht er den MSB der Messlokation."], KEIN_STORNO = ["!storno", "Fehlende Werte und Lastgänge werden nicht storniert. Neue Lastgangwerte überschreiben die alten."];
  var A = "ref Aufbereitung und Übermittlung von Werten vom MSB der Marktlokation", E = "ref Aufbereitung und Übermittlung von Werten vom MSB der Messlokation", SA = "ref Stornierung Werte vom MSB der Marktlokation", SE = "ref Stornierung Werte vom MSB der Messlokation";
  var DREI = function (nach) { return { art: "ÜT", nach: nach, wt: 3 }; }, GRUND = "Entweder bleibt der Wert, wie er ist, oder eine weitere Prüfung ist veranlasst. Sie läuft außerhalb dieses Prozesses.";
  // Aktionen eines Teils mit gemeinsamer Bedingung
  var teil = function (t, bei, ohneBei, zeilen) { return zeilen.map(function (z) { return Object.assign({ teil: t, nr: z[0], titel: z[1], von: z[2], an: z[3], pids: z[4], wenn: [bei].concat(z[5]), ohne: [[bei[0] === "!" ? bei.slice(1) : "!" + bei, ohneBei]].concat(z[6]) }, z[3] ? {} : { ref: true, anText: z[2] === "MSB" ? "MSB MaLo" : "NB, LF und ÜNB" }, z[7]); }); };
  var selbst = ["!abgelehnt", "!getrennt"], zwei = ["getrennt", "!abgelehnt"], gut = zwei.concat("!abgelehntMelo");
  var teilAktionen = function (x) { var p = "_" + x[0], m = "_M" + x[0]; return teil("R" + x[0], x[3], "Der " + x[2] + " reklamiert hier nichts.", [
    ["1", "Reklamation Wert", x[1], "MSBM", ["17113" + p], [], [], { fristText: "unverzüglich nach Kenntnisnahme" }],
    ["2", STAND, "MSBM", x[1], ["19114" + p], "abgelehnt", [NICHT], { frist: DREI("17113" + p), hinweis: GRUND }],
    ["3", SA, "MSBM", undefined, [], selbst.concat("storno"), [ABGELEHNT, ZWEI, KEIN_STORNO]], ["4", A, "MSBM", undefined, [], selbst, [ABGELEHNT, ZWEI]],
    ["5", "Reklamation Wert einer Messlokation", "MSBM", "MSB", ["17113" + m], zwei, [EINER, ABGELEHNT], { frist: DREI("17113" + p) }],
    ["6", STAND, "MSB", "MSBM", ["19114" + m], zwei.concat("abgelehntMelo"), [EINER, ABGELEHNT, NICHT], { frist: DREI("17113" + m), hinweis: GRUND }],
    ["7", STAND, "MSBM", x[1], ["19114" + p + "2"], zwei.concat("abgelehntMelo"), [EINER, ABGELEHNT, NICHT], { frist: { art: "ÜT", nach: "19114" + m, wt: 1 }, hinweis: "Der MSB der Marktlokation reicht den Grund weiter." }],
    ["8", SE, "MSB", undefined, [], gut.concat("storno"), [EINER, ABGELEHNT, ABGELEHNT_MELO, KEIN_STORNO]], ["9", E, "MSB", undefined, [], gut, [EINER, ABGELEHNT, ABGELEHNT_MELO]]]); };
  var ANDERE = "Den Fehler hat jemand anderes bemerkt.", stornoAn = function (nr, r, name, pids, wenn, ohne) { return { teil: "Y", nr: nr, titel: "Stornierung an " + name, von: "MSBM", an: r, pids: pids, wenn: ["storno"].concat(wenn, "!abgelehnt", "!abgelehntMelo"), ohne: [KEIN_STORNO].concat(ohne || [], [ABGELEHNT, ABGELEHNT_MELO]), fristText: "unverzüglich nach Feststellung des Stornierungsbedarfs" }; };
  var aktionen = [].concat.apply([], PARTNER.map(teilAktionen)).concat(
    teil("RM", "vonMsbm", ANDERE, [["1", SA, "MSBM", undefined, [], ["!getrennt", "storno"], [ZWEI, KEIN_STORNO]], ["2", A, "MSBM", undefined, [], "!getrennt", [ZWEI]],
      ["3", "Reklamation Wert einer Messlokation", "MSBM", "MSB", ["17113_MM"], "getrennt", [EINER], { fristText: "unverzüglich, spätestens am 3. Werktag nach Kenntnisnahme" }],
      ["4", STAND, "MSB", "MSBM", ["19114_MM"], ["getrennt", "abgelehntMelo"], [EINER, NICHT], { frist: DREI("17113_MM"), hinweis: GRUND }],
      ["5", SE, "MSB", undefined, [], ["getrennt", "!abgelehntMelo", "storno"], [EINER, ABGELEHNT_MELO, KEIN_STORNO]], ["6", E, "MSB", undefined, [], ["getrennt", "!abgelehntMelo"], [EINER, ABGELEHNT_MELO]]]),
    teil("RE", "vonMsb", ANDERE, [["1", SE, "MSB", undefined, [], "storno", [KEIN_STORNO]], ["2", E, "MSB", undefined, [], [], []]]),
    { teil: "X", nr: "1", titel: "Stornierung", von: "MSB", an: "MSBM", pids: ["13006_M"], wenn: ["getrennt", "storno", "!abgelehnt", "!abgelehntMelo"], ohne: [EINER, KEIN_STORNO, ABGELEHNT, ABGELEHNT_MELO], fristText: "unverzüglich nach Feststellung des Stornierungsbedarfs" },
    { teil: "X", nr: "2", titel: SA, von: "MSBM", pids: [], ref: true, anText: "NB, LF und ÜNB", wenn: ["getrennt", "storno", "!abgelehnt", "!abgelehntMelo"], ohne: [EINER, KEIN_STORNO, ABGELEHNT, ABGELEHNT_MELO] },
    stornoAn("1", "NB", "NB", ["13006_NE", "13006_NS"], []), stornoAn("2", "LFN", "LF", ["13006_LE", "13006_LS"], []), stornoAn("3", "UENB", "ÜNB", [], "fuerUenb", [["!fuerUenb", "Der ÜNB hat keine stornorelevanten Werte erhalten."]]),
    W.aktionen("", { melo: ["!abgelehnt", "!abgelehntMelo"], malo: ["!abgelehnt", "!abgelehntMelo"], ohne: [ABGELEHNT, ABGELEHNT_MELO] }));

  // ---- Aufgaben ----
  var BEI = { N: "vomNb", L: "vomLf", U: "vomUenb", M: "vonMsbm" }, je = function (pid, wer) { return wer.reduce(function (r, k) { r.nachrichten.push(pid + k); r.nurWenn[pid + k] = BEI[k]; return r; }, { nachrichten: [], nurWenn: {} }); };
  var TEXT = { Z54: "Ablehnen, der Wert ist richtig", Z55: "Ablehnen, weitere Prüfung veranlasst" }, CODES = ["Z54", "Z55"];
  // Absage des MSB der Marktlokation an den Reklamierenden, je mit seiner Codeliste
  var absage = function (zusatz, text, setzt, bei) { return [].concat.apply([], CODES.map(function (c) { return PARTNER.map(function (x) { return { id: "nein" + c + x[0], text: text || TEXT[c], wenn: [x[3]].concat(bei ? bei[c] : []), nachrichten: ["19114_" + x[0] + zusatz], code: c, ebd: LISTE[x[1]], setzt: setzt }; }); })); };
  // Neue Werte: wahr oder als Ersatz, mit dem Grund der Korrektur
  var STORNO = { nachrichten: ["13006_NE", "13006_LE", "13006_NS", "13006_LS"], nurWenn: { "13006_NE": ["storno", "energie"], "13006_LE": ["storno", "energie"], "13006_NS": "storno", "13006_LS": "storno" } }, STORNO_MELO = { nachrichten: ["13006_M"], nurWenn: { "13006_M": "storno" } };
  var neu = function (rolle, storno, bei, setzt) { return [["wahr", "Richtige Werte senden", { guete: "220" }], ["ersatz", "Gerät war gestört, Ersatzwerte senden", { guete: "67", grund: "Z81" }]].map(function (x) { return W.sende(rolle, "", Object.assign({ id: x[0], text: x[1], wenn: bei, angaben: x[2], setzt: setzt }, storno)); }); };
  var LEER = { abgelehnt: false, abgelehntMelo: false };
  var aufgaben = PARTNER.map(function (x) { return { id: "reklamieren" + x[0], rolle: x[1], wenn: x[3], titel: "Wert beim MSB der Marktlokation reklamieren", optionen: [{ id: "senden", text: "Reklamation senden", nachrichten: ["17113_" + x[0]] }] }; }).concat([
    { id: "pruefen", rolle: "MSBM", wenn: "partner", titel: "Reklamation prüfen", auf: ["17113_N", "17113_L", "17113_U"], optionen: [
      { id: "ja", text: "Reklamation ist berechtigt", wenn: "!getrennt", nachrichten: [], setzt: LEER }, Object.assign({ id: "weiter", text: "Beim MSB der Messlokation 2 reklamieren", wenn: "getrennt", setzt: { abgelehnt: false } }, je("17113_M", ["N", "L", "U"]))].concat(absage("", "", { abgelehnt: true, abgelehntMelo: false })) },
    { id: "reklamierenM", rolle: "MSBM", wenn: ["vonMsbm", "getrennt"], titel: "Fehler in den Werten der Messlokation 2 bemerkt", optionen: [{ id: "senden", text: "Reklamation senden", nachrichten: ["17113_MM"], setzt: { abgelehnt: false } }] },
    { id: "melo", rolle: "MSB", wenn: ["getrennt", "!abgelehnt"], titel: "Werte der Messlokation 2 prüfen", auf: ["17113_MN", "17113_ML", "17113_MU", "17113_MM"], hinweis: "Zählerstände storniert der MSB vor dem Neuversand, Lastgänge überschreibt er.", optionen: neu("MSB", STORNO_MELO, undefined, { abgelehntMelo: false }).concat(CODES.map(function (c) {
      return Object.assign({ id: "nein" + c, text: TEXT[c], wenn: "!vonMsb", code: c, ebd: "S_0077", setzt: { abgelehntMelo: true, klaerung: c === "Z55" } }, je("19114_M", ["N", "L", "U", "M"])); })) },
    { id: "weitergeben", rolle: "MSBM", wenn: ["partner", "getrennt", "abgelehntMelo"], titel: "Ablehnung weitergeben", auf: ["19114_MN", "19114_ML", "19114_MU"], optionen: absage("2", "Ablehnung mit demselben Grund senden", undefined, { Z54: "!klaerung", Z55: "klaerung" }) },
    { id: "malo", rolle: "MSBM", wenn: ["!abgelehnt", "!abgelehntMelo"], titel: "Werte der Marktlokation berichtigen", hinweis: "Zählerstände und Mengen storniert der MSB vor dem Neuversand, Lastgänge überschreibt er.", optionen: neu("MSBM", STORNO, "!getrennt").concat([W.sende("MSBM", "", Object.assign({ id: "weiter", text: "Marktlokation neu berechnen und Werte senden", wenn: "getrennt" }, STORNO))]) }]);

  // ---- Nachrichten ----
  var BGM = ["BGM", "1001", "=Z34", "", "Beginn der Nachricht"], IMD = "Produkt-/Leistungsbeschreibung", AJT = "Einzelheiten zu einer Anpassung/Änderung";
  var orders = function (von, an, zeit, melo) { var m = melo ? "M" : ""; return { format: "ORDERS", von: von, an: an, zeit: zeit, felder: [BGM, ["IMD", "7081", "imd" + m, "", IMD], ["RFF+ACW", "1154", "nummer" + (m || von)], ["LOC+172", "3225", "ort" + m], ["LIN", "1082", "=1", "", "Positionsdaten"], ["PIA+5", "7140", "obis" + m],
    ["DTM+7", "2380", "zeitpunkt" + m], ["DTM+163", "2380", "beginn" + m], ["DTM+164", "2380", "ende" + m], ["FTX", "4451", "fehler" + m, "", "Beschreibung der Reklamation von Werten und Definitionen"], ["FTX", "4440", "beschreibung" + m, "", "Beschreibung der Reklamation von Werten und Definitionen"]] }; };
  var ordrsp = function (von, an, zeit, bezug, melo) { return { format: "ORDRSP", von: von, an: an, zeit: zeit, bezug: bezug, bezugFeld: "RFF+ON", felder: [BGM, ["IMD", "7081", "imd" + (melo ? "M" : ""), "", IMD], ["AJT", "4465", "antwortcode", "", AJT], ["AJT", "1082", "=" + LISTE[an], "", AJT]] }; };
  var storno = function (von, an, zeit, nummer, ort, art) { return { format: "MSCONS", von: von, an: an, zeit: zeit, wenn: art, felder: [["BGM", "1001", "=7", "", "Beginn der Nachricht"], ["UNB", "0026", art === "energie" ? "=EM" : "=VL", "", "Nutzdaten-Kopfsegment"], ["RFF+ACW", "1154", nummer], ["LOC+172", "3225", ort]] }; };
  var nachrichten = W.nachrichten("", { MSB: ["M", 0, "11:00"], MSBM: ["K", 0, "15:00"] });
  PARTNER.forEach(function (x) {
    var p = "_" + x[0], m = "_M" + x[0];
    nachrichten["17113" + p] = orders(x[1], "MSBM", ["R", 0, "10:00"]); nachrichten["17113" + m] = orders("MSBM", "MSB", ["R", 1, "10:00"], true);
    nachrichten["19114" + p] = ordrsp("MSBM", x[1], ["R", 1, "10:00"], "17113" + p); nachrichten["19114" + m] = ordrsp("MSB", "MSBM", ["R", 2, "10:00"], "17113" + m, true); nachrichten["19114" + p + "2"] = ordrsp("MSBM", x[1], ["R", 3, "10:00"], "17113" + p);
  });
  nachrichten["17113_MM"] = orders("MSBM", "MSB", ["R", 0, "10:00"], true); nachrichten["19114_MM"] = ordrsp("MSB", "MSBM", ["R", 1, "10:00"], "17113_MM", true);
  nachrichten["13006_M"] = storno("MSB", "MSBM", ["M", 0, "10:30"], "nummerM", "melo2", "standZwei");
  [["N", "NB"], ["L", "LFN"]].forEach(function (x) { nachrichten["13006_" + x[0] + "E"] = storno("MSBM", x[1], ["K", 0, "14:30"], "stornoE" + x[1], "malo", "energie"); nachrichten["13006_" + x[0] + "S"] = storno("MSBM", x[1], ["K", 0, "14:30"], "stornoS" + x[1], "ortStand"); });
  var OPT = { wenn: "wenn bereits versendete Werte falsch und zu stornieren sind" }, opt = function (nr) { return { art: "opt", zweige: [{ wenn: OPT.wenn, inhalt: [nr] }] }; };
  var sd = function (x) { return { id: "R" + x[0], titel: "Reklamation vom " + x[2], quelle: "WiM Strom Teil 2, Kap. 2.7." + x[4], diagramm: { rollen: [x[1], "MSBM", "MSB"], start: ["1"], antwort: [], inhalt: ["1", { art: "alt", zweige: [
    { wenn: "Auftrag wird abgelehnt", inhalt: ["2"] }, { wenn: "MSB der Marktlokation kann den Wert eigenständig beschaffen", inhalt: [opt("3"), "4"] }, { wenn: "Werte auf der Messlokation werden benötigt", inhalt: ["5", { art: "alt", zweige: [{ wenn: "Auftrag wird abgelehnt", inhalt: ["6", "7"] }, { wenn: "else", inhalt: [opt("8"), "9"] }] }] }] }] } }; };
  var par = function (r, i) { return { wenn: "wenn Stornierung für " + r + " notwendig ist", inhalt: [String(i + 1)] }; };
  var teile = PARTNER.map(sd).concat([
    { id: "RM", titel: "MSB der Marktlokation stellt selbst fest", quelle: "WiM Strom Teil 2, Kap. 2.7.7", diagramm: { rollen: ["MSBM", "MSB"], start: [], antwort: [], inhalt: [{ art: "alt", zweige: [{ wenn: "MSB der Marktlokation kann den Wert eigenständig beschaffen", inhalt: [opt("1"), "2"] }, { wenn: "Werte auf der Messlokation werden benötigt", inhalt: ["3", { art: "alt", zweige: [{ wenn: "Auftrag wird abgelehnt", inhalt: ["4"] }, { wenn: "else", inhalt: [opt("5"), "6"] }] }] }] }] } },
    { id: "RE", titel: "MSB der Messlokation stellt selbst fest", quelle: "WiM Strom Teil 2, Kap. 2.7.6", diagramm: { rollen: ["MSB", "MSBM"], start: [], antwort: [], inhalt: [opt("1"), "2"] } },
    { id: "X", titel: "Stornierung vom MSB der Messlokation", quelle: "WiM Strom Teil 2, Kap. 2.8.2", diagramm: { rollen: ["MSB", "MSBM"], start: [], antwort: [], inhalt: ["1", "2"] } },
    { id: "Y", titel: "Stornierung vom MSB der Marktlokation", quelle: "WiM Strom Teil 2, Kap. 2.8.3", diagramm: { rollen: ["MSBM", "NB", "LFN", "UENB"], start: [], antwort: [], inhalt: [{ art: "par", zweige: ["NB", "LF", "ÜNB"].map(par) }] } }], W.TEILE);
  var getrennt = function (l) { return l.anlass === "MSB" || !!l.getrennt; }, gang = function (l) { return l.wertart === "lastgang"; }, partner = function (l) { return !/^MSB/.test(l.anlass); };
  // Messlokation 2 wird abgezogen: Ist die Marktlokation zu hoch, ist dort der Wert zu niedrig (`fehlerM`)
  var FEHLT = "Für den Zeitraum liegen keine Werte vor.", FEHLER = { hoch: "Z04", niedrig: "Z05", fehlt: "Z06" };

  return {
    id: "werteReklamation", titel: "Werte reklamieren Strom", gruppe: "WiM Strom", umfang: "falsche oder fehlende Werte reklamieren, stornieren und neu senden", seite: L.seite, hauptteil: "A",
    rollen: { NB: W.ROLLEN.NB, LFN: W.ROLLEN.LFN, UENB: W.ROLLEN.UENB, MSBM: W.ROLLEN.MSBM, MSB: W.ROLLEN.MSB }, kurz: W.KURZ,
    ohneRolle: { MSB: { wenn: "!getrennt", text: "Der MSB der Marktlokation kann die Werte selbst berichtigen." }, UENB: { wenn: "!lastgang", text: "Der ÜNB erhält nur Lastgänge." } },
    faelle: [{ id: "lf", text: "LF, Zählerstand zu hoch" }, { id: "nb", text: "NB, Menge zu hoch, zwei MSB" }, { id: "uenb", text: "ÜNB, Lastgang fehlt" }, { id: "gang", text: "NB, Lastgang zu niedrig, zwei MSB" }, { id: "msbm", text: "MSB der Marktlokation bemerkt den Fehler" }, { id: "msb", text: "MSB der Messlokation bemerkt den Fehler" }],
    lage: {
      vergangen: ["von"], jeFall: ["falsch2"],
      termine: function (beginn, F, fall) {
        var g = fall === "uenb" || fall === "gang", stichtag = g ? F.plusTage(beginn, 1) : beginn;
        return Object.assign({ anlass: { nb: "NB", gang: "NB", uenb: "UENB", msbm: "MSBM", msb: "MSB" }[fall] || "LFN", wertart: g ? "lastgang" : fall === "nb" ? "energie" : "stand", fehler: fall === "uenb" ? "fehlt" : fall === "gang" ? "niedrig" : "hoch", getrennt: /^(nb|gang|msb|msbm)$/.test(fall),
          uenb: g, stichtag: stichtag, von: g ? beginn : String(beginn.slice(0, 4) - 1) + beginn.slice(4), reklamation: F.werktag(stichtag, 6), falsch: "13310", falsch2: fall === "nb" ? "4120" : "4616", nummer: "WERTE0001" }, W.STAENDE); },
      merkmale: function (l) {
        var g = gang(l), z = getrennt(l), a = l.anlass, nur = l.fehler === "fehlt" && partner(l);   // fehlt der Wert nur einem, erhält ihn auch nur dieser
        return { vomNb: a === "NB", vomLf: a === "LFN", vomUenb: a === "UENB", partner: partner(l), vonMsbm: a === "MSBM", vonMsb: a === "MSB", getrennt: z, storno: !g && l.fehler !== "fehlt", fehlt: l.fehler === "fehlt", stand: !g && !z, standZwei: !g && z, energie: !g, leistung: false, lastgang: g, gangEins: g && z && nur, gangZwei: g && z,
          abgelehnt: partner(l) ? undefined : false, abgelehntMelo: partner(l) || z ? undefined : false, fuerNb: !nur || a === "NB", fuerLf: !nur || a === "LFN", fuerUenb: g && !!(l.uenb || a === "UENB") && (!nur || a === "UENB") }; },
      // R = Reklamation oder Feststellung, M = neue Werte des MSB der Messlokation, K = neue Werte des MSB der Marktlokation
      anker: function (l, F) { var eigen = l.anlass === "MSB", d = eigen ? 0 : l.anlass === "MSBM" ? 2 : 3; return { R: l.reklamation, M: F.werktag(l.reklamation, d), K: F.werktag(l.reklamation, getrennt(l) ? d + 1 : partner(l) ? 2 : 0) }; },
      frist: function (l, F, a) {
        if (a.teil === "E" && a.nr === "1") return l.anlass === "MSB" ? null : { art: "ÜT", bis: F.werktag(l.reklamation, l.anlass === "MSBM" ? 4 : 5) };
        return a.teil === "A" && partner(l) ? { art: "ÜT", bis: F.werktag(l.reklamation, getrennt(l) ? 8 : 4) } : null; },
      werte: function (l, alle, F, nachrichten) {
        var nr = function (p) { var n = nachrichten.filter(function (x) { return x.pid === p; }).pop(); return n ? n.nummer : null; }, g = gang(l), z = getrennt(l), stand = l.wertart === "stand", fehlt = l.fehler === "fehlt", l2 = Object.assign({}, l, { getrennt: z, lastgang: g }), v = F.datum(l.von), b = F.datum(l.stichtag);
        var artCode = { stand: "S", energie: "E", lastgang: "G" }[l.wertart], gemeldet = z ? l.falsch2 : l.falsch, w = z ? "2" : "", falscheMenge = z ? (l.zs - l.zsDavor) - (l.falsch2 - l.zsDavor2) : l.falsch - l.zsDavor, menge = (l.zs - l.zsDavor) - (z ? l.zs2 - l.zsDavor2 : 0);
        var r = { auftragNB: nr("17113_N"), auftragLFN: nr("17113_L"), auftragUENB: nr("17113_U"), auftragMSBM: nr("17113_MN") || nr("17113_ML") || nr("17113_MU") || nr("17113_MM"), fehler: FEHLER[l.fehler], fehlerM: FEHLER[stand ? l.fehler : { hoch: "niedrig", niedrig: "hoch" }[l.fehler] || l.fehler], ortStand: z ? l.melo2 : l.melo,
          imd: g ? "Z11" : stand ? "Z12" : "Z35", ort: stand ? l["melo" + w] : l.malo, obis: g ? W.OBIS.gang : stand ? W.OBIS.stand : W.OBIS.menge, zeitpunkt: stand ? b : null, beginn: stand ? null : v, ende: stand ? null : b,
          imdM: g ? "Z11" : "Z12", ortM: l.melo2, obisM: g ? W.OBIS.gang : W.OBIS.stand, zeitpunktM: g ? null : b, beginnM: g ? v : null, endeM: g ? b : null, nummerM: fehlt ? null : l.nummer + "M" + (g ? "G" : "S"),
          beschreibung: fehlt ? FEHLT : g ? "Auffällig sind die Werte von 12 bis 14 Uhr." : stand ? "Zählerstand " + gemeldet + " kWh passt nicht zum bisherigen Verbrauch." : "Menge " + falscheMenge + " kWh, erwartet etwa " + menge + " kWh.",
          beschreibungM: fehlt ? FEHLT : g ? "Auffällig sind die Werte von 12 bis 14 Uhr." : "Zählerstand " + l.falsch2 + " kWh passt nicht zum bisherigen Verbrauch." };
        ["NB", "LFN", "UENB"].forEach(function (x) { r["nummer" + x] = fehlt ? null : l.nummer + x[0] + artCode; r["stornoE" + x] = l.nummer + x[0] + "E"; r["stornoS" + x] = l.nummer + x[0] + "S"; });
        return Object.assign(W.werte(l2, F, { guete: alle.guete, grund: alle.grund, korrekturgrund: fehlt ? null : alle.guete === "67" ? "Z81" : g ? "ZA1" : "ZA4" }), r); },
      angaben: function (l) { var g = gang(l); return { rollen: ["MSBM", "NB", "LFN"].concat(getrennt(l) ? ["MSB"] : [], g && (l.uenb || l.anlass === "UENB") ? ["UENB"] : []), verschieden: [["NB", "LFN"], ["MSBM", "NB"], ["MSBM", "LFN"]].concat(getrennt(l) ? [["MSB", "MSBM"]] : []), bilanzkreise: [], termine: [["reklamation", "Reklamation"], ["von", "Beginn des Zeitraums"], ["stichtag", "Ende des Zeitraums"]] }; },
      einwaende: function (l, feld, F) {
        var g = gang(l), z = getrennt(l), fehlt = l.fehler === "fehlt";
        feld("wertart", l.anlass !== "UENB" || g, "Der ÜNB erhält nur Lastgänge und kann nur sie reklamieren."); feld("von", l.von < l.stichtag, "Der Zeitraum beginnt vor seinem Ende.");
        if (g) feld("stichtag", l.stichtag === F.plusTage(l.von, 1), "Der Lastgang umfasst einen Tag: Das Ende ist der Tag nach dem Beginn.");
        feld("reklamation", l.reklamation > l.stichtag, "Reklamiert wird nach dem Ende des Zeitraums.");
        if (fehlt && !g && partner(l) && l.anlass !== "LFN") feld("reklamation", l.reklamation > F.plusTage(l.stichtag, 28), "Fehlende Werte reklamiert der NB erst, wenn die Frist vorbei ist, hier nach dem 28. Tag (" + F.datumMitTag(F.plusTage(l.stichtag, 28)) + ").");
        W.einwaende(Object.assign({}, l, { getrennt: z, lastgang: g }), feld);
        if (!g && !fehlt) { var k = z ? "falsch2" : "falsch", richtig = Number(z ? l.zs2 : l.zs), f = Number(l[k]), hoch = l.fehler === "hoch";
          // Eine zu hohe Menge der Marktlokation kommt von einem zu niedrigen Stand der Messlokation 2, die abgezogen wird
          var drueber = z && l.wertart === "energie" ? !hoch : hoch;
          feld(k, /^\d{1,8}$/.test(l[k]) && (drueber ? f > richtig : f < richtig), "Der falsche Stand liegt hier " + (drueber ? "über" : "unter") + " dem richtigen (" + richtig + ")."); }
      },
      kurz: function (l, F) { return { NB: "Reklamation des NB", LFN: "Reklamation des LF", UENB: "Reklamation des ÜNB", MSBM: "Fehler vom MSB der Marktlokation bemerkt", MSB: "Fehler vom MSB der Messlokation bemerkt" }[l.anlass] + ", " + F.datumMitTag(l.reklamation); },
      felder: [["Reklamation"], ["stand", "Formatstand"], ["anlass", "Wer bemerkt den Fehler?", "breit"], ["wertart", "Welche Werte?", "breit"], ["fehler", "Was ist falsch?", "breit"], ["reklamation", "Reklamiert oder bemerkt am"], ["von", "Beginn oder letzte Ablesung (0 Uhr)"], ["stichtag", "Ende oder Ablesung (0 Uhr)"], ["nummer", "Nummer der falschen MSCONS"],
        ["getrennt", "Der Fehler liegt bei Messlokation 2, die ein anderer MSB betreibt"], ["uenb", "Der ÜNB ist für die Datenaggregation verantwortlich"], ["falsch", "Falscher Stand, Messlokation 1"], ["falsch2", "Falscher Stand, Messlokation 2"]].concat(W.FELDER, [["Marktpartner (MP-ID)"], ["NB", "NB"], ["LFN", "LF"], ["UENB", "ÜNB"], ["MSBM", "MSB der Marktlokation"], ["MSB", "MSB der Messlokation 2"]]),
      schalter: { getrennt: ["MSB", "melo2", "zaehler2", "zsDavor2", "zs2", "falsch2"], uenb: ["UENB"] },
      auswahl: { anlass: [["NB", "Der NB", []], ["LFN", "Der LF", []], ["UENB", "Der ÜNB", []], ["MSBM", "Der MSB der Marktlokation", []], ["MSB", "Der MSB der Messlokation 2", []]], wertart: [["stand", "Zählerstand (13017)", ["zsDavor", "zs", "falsch"]], ["energie", "Energiemenge der Marktlokation (13019)", ["zsDavor", "zs", "falsch"]], ["lastgang", "Lastgang (13025)", ["uenb"]]],
        fehler: [["hoch", "Werte zu hoch", ["nummer"]], ["niedrig", "Werte zu niedrig", ["nummer"]], ["fehlt", "Werte fehlen", []]] }
    },
    start: {}, abgeleitet: {}, tatsachen: {}, weichen: {},
    reihenfolge: [].concat.apply([], [["vomNb", "RN"], ["vomLf", "RL"], ["vomUenb", "RU"], ["vonMsbm", "RM"], ["vonMsb", "RE"]].map(function (y) {
      return [[[y[0], "getrennt", "storno"], [y[1], "X", "E", "Y", "A"]], [[y[0], "getrennt"], [y[1], "E", "A"]], [[y[0], "storno"], [y[1], "Y", "A"]], [y[0], [y[1], "A"]]]; })),
    schluss: [
      { wenn: "abgelehnt", titel: "Der MSB hat die Reklamation abgelehnt", text: "Die Werte bleiben vorerst bestehen. Ist eine weitere Prüfung veranlasst, läuft sie außerhalb dieses Prozesses." },
      { wenn: "abgelehntMelo", titel: "Der MSB der Messlokation hat abgelehnt", text: "Die Werte bleiben vorerst bestehen. Ist eine weitere Prüfung veranlasst, läuft sie außerhalb dieses Prozesses." },
      { wenn: "fehlt", gut: true, titel: "Die fehlenden Werte liegen vor", text: "Sie gehen nur an die, denen sie gefehlt haben." },
      { wenn: "lastgang", gut: true, titel: "Der Lastgang ist berichtigt", text: "Die neuen Werte überschreiben die alten. Zu prüfen ist, ob Rechnungen auf Basis der falschen Werte zu korrigieren sind." },
      { gut: true, titel: "Die Werte sind berichtigt", text: "Die falschen Werte sind storniert. Zu prüfen ist, ob Rechnungen auf ihrer Basis zu korrigieren sind." }],
    teile: teile, aktionen: aktionen, ebd: {},
    wege: [{ id: "ueblich", text: "Werte werden berichtigt", wahl: {} }, { id: "ersatz", text: "Ersatzwerte", wenn: "!getrennt", wahl: { malo: { option: "ersatz" } } }, { id: "ersatzZwei", text: "Ersatzwerte", wenn: "getrennt", wahl: { melo: { option: "ersatz" } } }]
      .concat(PARTNER.map(function (x) { return { id: "abgelehnt" + x[0], text: "MSB der Marktlokation lehnt ab", wenn: x[3], wahl: { pruefen: { option: "neinZ54" + x[0] } } }; }), PARTNER.map(function (x) { return { id: "klaerung" + x[0], text: "MSB der Messlokation prüft weiter", wenn: [x[3], "getrennt"], wahl: { melo: { option: "neinZ55" } } }; }), { id: "klaerungM", text: "MSB der Messlokation prüft weiter", wenn: ["vonMsbm", "getrennt"], wahl: { melo: { option: "neinZ55" } } }),
    aufgaben: aufgaben, nachrichten: nachrichten, namen: Object.assign({}, L.namen, W.NAMEN)
  };
})(typeof require === "function" && typeof ablaufLieferbeginn === "undefined" ? require("./ablauf-lieferbeginn.js") : ablaufLieferbeginn,
  typeof require === "function" && typeof ablaufMesswerte === "undefined" ? require("./ablauf-messwerte.js") : ablaufMesswerte);
if (typeof ediAblaeufe !== "undefined") ediAblaeufe.push(ablaufWerteReklamation);
if (typeof module !== "undefined" && module.exports) module.exports = ablaufWerteReklamation;
