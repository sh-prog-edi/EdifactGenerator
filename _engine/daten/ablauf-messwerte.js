// ablauf-messwerte.js - Baustein für die Abläufe rund um Werte (WiM Strom Teil 2, Kap. 2): Nachrichten, Aktionen und Beispielwerte der
// Sequenzdiagramme „Aufbereitung und Übermittlung von Werten“ vom MSB der Messlokation (Teil E) und vom MSB der Marktlokation (Teil A).
// Keine eigene Kette; genutzt von ablauf-werte.js, ablauf-werte-anforderung.js, ablauf-werte-reklamation.js und ablauf-geschaeftsdaten.js.
//
// MSBM ist der MSB der Marktlokation, MSB der einer Messlokation. Mit `getrennt` betreibt der MSB die Messlokation 2; die Marktlokation ist
// dann Messlokation 1 abzüglich Messlokation 2. Merkmale, die der Ablauf setzt:
//   stand, standZwei          Zählerstand der Messlokation 1 und 2 (13017)          gangEins, gangZwei  deren Lastgang (13018)
//   energie, leistung, lastgang  Werte der Marktlokation (13019, 13016, 13025)      getrennt            siehe oben
//   fuerNb, fuerLf, fuerUenb            wer Werte erhält
// Schlüssel der Nachrichten: Prüf-ID, Empfänger (M = MSBM, N = NB, L = LF, U = ÜNB), „2“ für die Messlokation 2, dazu ein Zusatz des Ablaufs.
var ablaufMesswerte = (function () {
  "use strict";
  var OBIS = { stand: "1-0:1.8.0", menge: "1-1:1.9.0", spitze: "1-1:1.6.0", gang: "1-1:1.29.0" };
  var NAMEN = { "1-1:1.9.0": "Wirkarbeit Bezug", "1-1:1.6.0": "Leistungsmaximum Bezug", "1-1:1.29.0": "Wirkarbeit Bezug, Lastgang", "1-0:1.8.0": "Zählerstand Bezug" };
  // Der Bedarf einer Nachricht: { Schlüssel: [Von, An, Bedingungen, Positionsliste, Lokation] }
  var PLAN = { "13017_M": ["MSB", "MSBM", ["standZwei"], "stand2", "melo2"], "13018_M": ["MSB", "MSBM", ["gangZwei"], "gang2", "melo2"], "13025_U": ["MSBM", "UENB", ["lastgang", "fuerUenb"], "gangMalo", "malo"] };
  [["N", "NB", "fuerNb"], ["L", "LFN", "fuerLf"]].forEach(function (x) {
    [["13019_", "energie", "menge", "malo"], ["13016_", "leistung", "spitze", "malo"], ["13025_", "lastgang", "gangMalo", "malo"], ["13017_", "stand", "stand1", "melo"], ["13018_", "gangEins", "gang1", "melo"]].forEach(function (y) {
      PLAN[y[0] + x[0]] = ["MSBM", x[1], [x[2], y[1]], y[2], y[3]]; });
    PLAN["13017_" + x[0] + "2"] = ["MSBM", x[1], [x[2], "standZwei"], "stand2", "melo2"];
    PLAN["13018_" + x[0] + "2"] = ["MSBM", x[1], [x[2], "gangZwei"], "gang2", "melo2"];
  });
  var schluessel = function (an) { return Object.keys(PLAN).filter(function (k) { return PLAN[k][1] === an; }); };
  var mit = function (liste, zusatz) { return liste.map(function (k) { return k + (zusatz || ""); }); };
  var BGM = { "13016": "Z28", "13025": "Z48" }, UEBERTRAGUNG = [["DTM+163", "2380", "von", "", "Beginn Messperiode Übertragungszeitraum"], ["DTM+164", "2380", "bis", "", "Ende Messperiode Übertragungszeitraum"]];
  var ZEIT = { "13017": [["DTM+9", "2380", "abgelesen"], ["DTM+9", "2379", "tagesgenau"], ["DTM+7", "2380", "zeitpunkt"]] }, SPANNE = [["DTM+163", "2380", "ab"], ["DTM+164", "2380", "ende"]];
  // Jede Zeile eine Position; Ersatzwerte nennen Verfahren und Grund, korrigierte Werte den Korrekturgrund
  var POSITION = [["LIN", "1082", "nr", "", "lfd. Position"], ["PIA+5", "7140", "obis"], ["QTY+220", "6063", "guete"], ["QTY+220", "6060", "wert"]], STATUS = [["STS+Z32", "9013", "verfahren"], ["STS+Z34", "9013", "korrekturgrund"], ["STS+Z40", "9013", "ersatzgrund"]];
  // zeiten: { MSB: Zeit der Nachrichten an den MSBM, MSBM: Zeit der übrigen }; mehr: Zusätze je Nachricht oder Funktion(Schlüssel)
  function nachrichten(zusatz, zeiten, mehr) {
    var r = {};
    Object.keys(PLAN).forEach(function (k) {
      var p = PLAN[k], pid = k.split("_")[0], gang = pid === "13018" || pid === "13025", bgm = BGM[pid] || "7";
      var zeit = pid === "13017" ? ZEIT["13017"] : pid === "13016" ? SPANNE.concat([["DTM+306", "2380", "monat"], ["DTM+306", "2379", "monatsformat"]]) : SPANNE;
      r[k + (zusatz || "")] = Object.assign({ format: "MSCONS", von: p[0], an: p[1], wenn: p[2], zeit: zeiten[p[0]],
        felder: [["BGM+" + bgm, "1001", "=" + bgm], ["LOC+172", "3225", p[4]], ["RFF+AGI", "1154", "auftrag" + p[1]]].concat(gang ? UEBERTRAGUNG : [], pid === "13017" ? [["RFF+MG", "1154", p[4] === "melo2" ? "zaehler2" : "zaehler"]] : []),
        positionen: { aus: p[3], felder: POSITION.concat(zeit, STATUS, pid === "13019" ? [["STS+10", "4405", "beginnStand"]] : []) } }, typeof mehr === "function" ? mehr(k) : mehr);
    });
    return r;
  }
  // Option einer Aufgabe: sendet, was der Fall braucht
  function sende(rolle, zusatz, option) { var l = mit(Object.keys(PLAN).filter(function (k) { return PLAN[k][0] === rolle; }), zusatz), n = {}; l.forEach(function (k) { n[k] = PLAN[k.slice(0, zusatz ? -zusatz.length : undefined)][2]; });
    return Object.assign({}, option, { nachrichten: (option.nachrichten || []).concat(l), nurWenn: Object.assign(n, option.nurWenn) }); }

  // ---- Aktionen und Diagramme ----
  var TITEL = { NB: "Wert (Marktlokation / Messlokation) an NB", LFN: "Wert (Marktlokation / Messlokation) an LF", UENB: "Wert (Marktlokation) an ÜNB" }, KEINER = { NB: "Der NB braucht hier keine Werte.", LFN: "Der LF braucht hier keine Werte.", UENB: "Der ÜNB erhält nur Lastgänge, und nur wenn er für die Datenaggregation verantwortlich ist." };
  var EIN_MSB = ["!getrennt", "Ein MSB betreibt alle Messlokationen."];
  // o: { melo, malo: Bedingungen der Teile E und A; ohne: Gründe dazu; titel: Vorsatz; mehr: Zusätze }
  function aktionen(zusatz, o) {
    var a = function (teil, nr, titel, von, an, wenn, ohne) { return Object.assign({ teil: teil, nr: nr, titel: (o.titel || "") + titel, von: von, an: an, pids: mit(schluessel(an), zusatz), wenn: wenn, ohne: ohne }, o.mehr); };
    return [a("E", "1", "Wert (Messlokation)", "MSB", "MSBM", ["getrennt"].concat(o.melo || []), [EIN_MSB].concat(o.ohne || []))].concat(o.mehr && o.mehr.zusatz ? [] : [
      { teil: "E", nr: "2", titel: "ref Aufbereitung und Übermittlung von Werten vom MSB der Marktlokation", von: "MSBM", pids: [], ref: true, anText: "NB, LF und ÜNB", wenn: ["getrennt"].concat(o.melo || []), ohne: [EIN_MSB].concat(o.ohne || []), hinweis: "Steht im nächsten Diagramm." }],
      ["NB", "LFN", "UENB"].map(function (r, i) { var f = ["fuerNb", "fuerLf", "fuerUenb"][i]; return a("A", String(i + 1), TITEL[r], "MSBM", r, [f].concat(o.malo || []), [["!" + f, KEINER[r]]].concat(o.ohne || [])); }));
  }
  var WENN = "wenn gemäß Tabelle „Darstellung der zu übermittelnden Werte“ Werte an ";
  var TEILE = [{ id: "E", titel: "Werte vom MSB der Messlokation", quelle: "WiM Strom Teil 2, Kap. 2.4.2 und 2.5", diagramm: { rollen: ["MSB", "MSBM"], start: [], antwort: [], inhalt: ["1", "2"] } },
    { id: "A", titel: "Werte vom MSB der Marktlokation", quelle: "WiM Strom Teil 2, Kap. 2.4.3 und 2.5", diagramm: { rollen: ["MSBM", "NB", "LFN", "UENB"], start: [], antwort: [], inhalt: [{ art: "par", zweige: ["NB", "LF", "ÜNB"].map(function (r, i) { return { wenn: WENN + r + " zu übermitteln sind", inhalt: [String(i + 1)] }; }) }] } }];
  // Anwendungsübersicht: Namen dieser beiden Sequenzdiagramme
  var SD = { E: "Aufbereitung und Übermittlung von Werten vom MSB der Messlokation", A: "Aufbereitung und Übermittlung von Werten vom MSB der Marktlokation" };

  // ---- Werte ----
  // Viertelstunden von `von` bis `bis` (Tage) als eine Position: die erste steht in ihr, die übrigen folgen als Mengen. menge(i), art(i) je Viertelstunde
  function viertel(F, von, bis, menge, art) {
    var start = F.zeitpunkt(von).getTime(), anzahl = Math.round((F.zeitpunkt(bis).getTime() - start) / 900000);
    var uhr = function (i) { var t = F.deutsch(new Date(start + i * 900000)); return F.datum(t.tag) + " " + t.uhr; }, wie = function (i) { return art && art(i) || { guete: "220" }; };
    return [Object.assign({ nr: "1", obis: OBIS.gang, wert: menge(0), ab: uhr(0), ende: uhr(1), mehr: [{ gruppe: "QTY+220", saetze: Array.from({ length: anzahl - 1 }, function (x, k) {
      // Jede Menge baut auf der vorigen auf, deshalb stehen Güte und Status immer da (`nichts` lässt das Segment weg)
      var i = k + 1, w = wie(i), status = function (q, x) { return ["STS+" + q, "9013", x ? "=" + x : "nichts", "QTY+220"]; };
      return [["QTY+220", "6060", "=" + menge(i)], ["DTM+163", "2380", "=" + uhr(i), "QTY+220"], ["DTM+164", "2380", "=" + uhr(i + 1), "QTY+220"]].concat(art ? [["QTY+220", "6063", "=" + w.guete], status("Z32", w.verfahren), status("Z34", w.korrekturgrund), status("Z40", w.ersatzgrund)] : []); }) }] }, wie(0))];
  }
  var PROFIL = function (i) { return i >= 68 && i < 88 ? 21 : i >= 24 && i < 68 ? 9 : 4; };   // Haushalt mit Abendspitze, in 0,01 kWh
  var ERSATZ = { guete: "67", verfahren: "Z92" }, WAHR = { guete: "220" };
  // Liegt zum Ende der Energiemenge ein Zählerstand vor? Zweites STS+10 der Position, das erste gilt dem Beginn
  var ENDSTAND = function (code) { return [{ gruppe: "STS+10", saetze: [[["STS+10", "4405", "=" + code]]] }]; };
  // Alle Positionslisten zu einer Ausgangslage. o: { guete der Werte, die der Fall betrifft: "220" wahr, "67" Ersatz, "Z18" vorläufig; grund, korrekturgrund,
  //   auftragNB, auftragLFN, auftragMSBM: Nummer der ORDERS, auf die sich die Werte beziehen; faktor (vorläufige oder falsche Menge von 12 bis 14 Uhr, bezogen auf die richtige), grenze (Abgrenzungstag), ohneMenge }
  function werte(l, F, o) {
    var wie = Object.assign({}, o.guete === "67" ? Object.assign({ ersatzgrund: o.grund || "Z74" }, ERSATZ) : { guete: o.guete || "220" }, o.korrekturgrund ? { korrekturgrund: o.korrekturgrund } : {});
    var eigen = l.getrennt ? WAHR : wie, stichtag = F.datum(l.stichtag), menge = String(l.zs - l.zsDavor - (l.getrennt ? l.zs2 - l.zsDavor2 : 0));
    var stand = function (wert, art) { return [Object.assign({ nr: "1", obis: OBIS.stand, wert: String(wert), zeitpunkt: stichtag }, art.guete === "220" ? { abgelesen: stichtag, tagesgenau: "102" } : {}, art)]; };
    var zeile = function (nr, wert, von, bis, a, b) { return Object.assign({ nr: nr, obis: OBIS.menge, wert: String(wert), ab: F.datum(von), ende: F.datum(bis), beginnStand: a, mehr: ENDSTAND(b) }, wie); };
    var r = { auftragNB: null, auftragLFN: null, auftragUENB: null, auftragMSBM: null, nichts: null, zaehler: l.zaehler, zaehler2: l.zaehler2, melo2: l.melo2, von: F.datum(l.von), bis: stichtag, stand1: stand(l.zs, eigen), stand2: stand(l.zs2, wie) };
    if (o.grenze) {
      // Rechnerische Aufteilung nach Tagen: an der Grenze liegt kein Zählerstand vor
      var tage = function (a, b) { return Math.round((F.zeitpunkt(b) - F.zeitpunkt(a)) / 86400000); }, anteil = function (x) { return Math.round(x * tage(l.von, o.grenze) / tage(l.von, l.stichtag)); };
      // Messlokation 2 liefert den Zählerstand zum Abgrenzungstermin, für Messlokation 1 wird er gerechnet
      var stand2 = Number(l.zsDavor2) + anteil(l.zs2 - l.zsDavor2), erste = anteil(l.zs - l.zsDavor) - (l.getrennt ? stand2 - l.zsDavor2 : 0);
      r.stand2 = stand(stand2, wie); r.stand2[0].zeitpunkt = F.datum(o.grenze); if (r.stand2[0].abgelesen) r.stand2[0].abgelesen = F.datum(o.grenze);
      r.menge = [zeile("1", erste, l.von, o.grenze, "Z36", "Z39"), zeile("2", menge - erste, o.grenze, l.stichtag, "Z38", "Z37")];
    } else r.menge = [zeile("1", menge, l.von, l.stichtag, "Z36", "Z37")];
    r.spitze = [Object.assign({ nr: "1", obis: OBIS.menge, wert: menge, ab: r.von, ende: stichtag }, wie), Object.assign({ nr: "2", obis: OBIS.spitze, wert: "3.2", monat: l.von.slice(5, 7) + "." + l.von.slice(0, 4), monatsformat: "610" }, wie)];
    if (l.lastgang) {
      // Betroffen sind die Viertelstunden von 12 bis 14 Uhr
      var betroffen = function (art) { return function (i) { return i >= 48 && i < 56 ? art : WAHR; }; }, zahl = function (x) { return String(Math.round(x) / 100); }, f = function (i) { return o.faktor && i >= 48 && i < 56 ? o.faktor : 1; }, zwei = function (i) { return Math.round(3 * f(i)); };
      r.gang1 = viertel(F, l.von, l.stichtag, function (i) { return zahl(PROFIL(i) + 3); }, betroffen(eigen));
      r.gang2 = viertel(F, l.von, l.stichtag, function (i) { return zahl(zwei(i)); }, betroffen(wie));
      r.gangMalo = viertel(F, l.von, l.stichtag, function (i) { return zahl(l.getrennt ? PROFIL(i) + 3 - zwei(i) : PROFIL(i) * f(i)); }, betroffen(wie));
    }
    return r;
  }
  // Fristen nach der Tabelle „Darstellung der zu übermittelnden Werte“ (Kap. 2.5.5), T = Kalendertage nach dem Stichtag
  // fall: "slp" kME und mME, "ims" einmalige Werte aus dem iMS, "monat" Monatswerte, "tag" Lastgang des Vortags
  function frist(l, F, fall, teil, endgueltig) {
    var melo = teil === "E", t = function (n) { return F.plusTage(l.stichtag, n); };
    if (fall === "slp") return { art: "ÜT", bis: melo ? F.werktag(t(29), -2) : t(28) };
    if (fall === "tag" && !endgueltig) return { art: "ÜZ", bis: l.stichtag, um: melo ? "09:30" : "11:00" };
    if (fall === "tag") { var erster = F.plusTage(l.von.slice(0, 8) + "28", 4).slice(0, 8) + "01"; return { art: "ÜT", bis: F.plusTage(erster, melo ? 6 : 7) }; }
    if (fall === "monat") return { art: "ÜZ", bis: l.stichtag, um: melo ? "10:00" : "12:00" };   // für den Zählerstand; Menge und Maximum bis zum 5. Tag
    return { art: "ÜT", bis: t(endgueltig ? (melo ? 7 : 8) : melo ? 4 : 5) };
  }
  // ---- Ausgangslage ----
  var STAENDE = { zaehler: "1ESY1160987654", zaehler2: "1ESY1160987655", melo2: "DE0001454576800000000000000003055", zsDavor: "12034", zs: "12310", zsDavor2: "4100", zs2: "4176", MSBM: "9900000000606", UENB: "9900000000909" };
  var FELDER = [["Zählerstände in kWh"], ["zsDavor", "Messlokation 1, letzte Ablesung"], ["zs", "Messlokation 1, neu"], ["zsDavor2", "Messlokation 2, letzte Ablesung"], ["zs2", "Messlokation 2, neu"],
    ["Lokationen und Zähler"], ["malo", "Marktlokation"], ["melo", "Messlokation 1", "breit"], ["zaehler", "Zähler 1"], ["melo2", "Messlokation 2, wird abgezogen", "breit"], ["zaehler2", "Zähler 2"]];
  function einwaende(l, feld) {
    var zahl = function (k) { return /^\d{1,8}$/.test(l[k]); }, NAME = "Den Zählerstand als ganze Zahl in kWh angeben.";
    if (!l.lastgang) { ["zsDavor", "zs"].concat(l.getrennt ? ["zsDavor2", "zs2"] : []).forEach(function (k) { feld(k, zahl(k), NAME); });
      feld("zs", Number(l.zs) >= Number(l.zsDavor), "Der neue Stand ist mindestens so hoch wie der letzte.");
      if (l.getrennt) { feld("zs2", Number(l.zs2) >= Number(l.zsDavor2), "Der neue Stand ist mindestens so hoch wie der letzte."); feld("zs2", l.zs2 - l.zsDavor2 <= l.zs - l.zsDavor, "Messlokation 2 liegt hinter Messlokation 1 und misst höchstens deren Menge."); } }
    feld("zaehler", /^[A-Z0-9]{1,20}$/.test(l.zaehler), "Zählernummer: 1 bis 20 Großbuchstaben und Ziffern.");
    if (l.getrennt) { feld("zaehler2", /^[A-Z0-9]{1,20}$/.test(l.zaehler2), "Zählernummer: 1 bis 20 Großbuchstaben und Ziffern."); feld("melo2", /^DE[0-9A-Z]{31}$/.test(l.melo2) && l.melo2 !== l.melo, "Die zweite Messlokation braucht eine eigene ID mit 33 Zeichen, die mit DE beginnt."); }
  }
  return { OBIS: OBIS, NAMEN: NAMEN, viertel: viertel, ENDSTAND: ENDSTAND, PROFIL: PROFIL, PLAN: PLAN, schluessel: schluessel, nachrichten: nachrichten, sende: sende, aktionen: aktionen, TEILE: TEILE, SD: SD, werte: werte, frist: frist, STAENDE: STAENDE, FELDER: FELDER, einwaende: einwaende, EIN_MSB: EIN_MSB,
    ROLLEN: { MSB: "MSB der Messlokation", MSBM: "MSB der Marktlokation", NB: "Netzbetreiber", LFN: "Lieferant", UENB: "Übertragungsnetzbetreiber" }, KURZ: { MSB: "MSB MeLo", MSBM: "MSB MaLo", LFN: "LF", UENB: "ÜNB" } };
})();
if (typeof module !== "undefined" && module.exports) module.exports = ablaufMesswerte;
