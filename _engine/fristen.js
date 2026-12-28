// fristen.js - Werktage und Fristen der Marktprozesse (global EdiFristen).
//
// Grundlage: GPKE Teil 1, Kap. 7 (BK6-24-174):
//   - Werktag ist jeder Tag außer Samstag, Sonntag und gesetzlichem Feiertag. Ist ein Tag in
//     EINEM Bundesland Feiertag, gilt er bundesweit. Der 24.12. und der 31.12. gelten als Feiertage.
//   - ÜT ist der Tag, ÜZ der Zeitpunkt, an dem die Übertragungsdatei beim Empfänger eingeht.
// Feiertage, die nur in einzelnen Gemeinden gelten (Augsburger Friedensfest), zählen nicht; sie fehlen
// auch im BDEW-Feiertagskalender nach GPKE und GeLi Gas.
//
// Tage sind Texte „JJJJ-MM-TT“, Uhrzeiten „HH:MM“ — immer deutsche Zeit, unabhängig von der Zeitzone
// des Rechners. Zeitpunkte sind Date-Objekte.
(function (global) {
  "use strict";

  function p2(n) { return String(n).padStart(2, "0"); }
  function iso(d) { return d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate()); }
  function tag(s) { var t = String(s).split("-").map(Number); return new Date(Date.UTC(t[0], t[1] - 1, t[2])); }
  function plusTage(s, n) { var d = tag(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
  function istTag(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && iso(tag(s)) === s; }

  // Ostersonntag (gregorianischer Kalender, Verfahren nach Meeus/Jones/Butcher)
  function ostersonntag(j) {
    var a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4;
    var g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    var l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var n = h + l - 7 * m + 114;
    return j + "-" + p2(Math.floor(n / 31)) + "-" + p2(n % 31 + 1);
  }

  var FEST = { "01-01": "Neujahr", "01-06": "Heilige Drei Könige", "03-08": "Frauentag", "05-01": "Tag der Arbeit",
    "08-15": "Mariä Himmelfahrt", "09-20": "Weltkindertag", "10-03": "Tag der Deutschen Einheit",
    "10-31": "Reformationstag", "11-01": "Allerheiligen", "12-24": "Heiligabend", "12-25": "1. Weihnachtstag",
    "12-26": "2. Weihnachtstag", "12-31": "Silvester" };
  var OSTERN = [[-2, "Karfreitag"], [0, "Ostersonntag"], [1, "Ostermontag"], [39, "Christi Himmelfahrt"],
    [49, "Pfingstsonntag"], [50, "Pfingstmontag"], [60, "Fronleichnam"]];
  var zwischenspeicher = {};
  // Feiertage eines Jahres: { "JJJJ-MM-TT": Name }
  function feiertage(jahr) {
    if (zwischenspeicher[jahr]) return zwischenspeicher[jahr];
    var f = {};
    Object.keys(FEST).forEach(function (k) { f[jahr + "-" + k] = FEST[k]; });
    var o = ostersonntag(jahr);
    OSTERN.forEach(function (x) { f[plusTage(o, x[0])] = x[1]; });
    var b = jahr + "-11-22";                       // Buß- und Bettag: Mittwoch vor dem 23.11.
    while (tag(b).getUTCDay() !== 3) b = plusTage(b, -1);
    f[b] = "Buß- und Bettag";
    return (zwischenspeicher[jahr] = f);
  }

  function istWerktag(s) {
    var w = tag(s).getUTCDay();
    return w !== 0 && w !== 6 && !feiertage(Number(s.slice(0, 4)))[s];
  }
  // n-ter Werktag nach bzw. vor einem Tag (der Tag selbst zählt nicht)
  function werktag(s, n) {
    if (!istTag(s)) throw new Error("Kein Datum: " + s);   // sonst endete die Suche nie
    var schritt = n < 0 ? -1 : 1;
    for (var rest = Math.abs(n); rest > 0;) { s = plusTage(s, schritt); if (istWerktag(s)) rest--; }
    return s;
  }
  // „spätester ÜT ist der Tag vor dem letzten WT vor dem Zuordnungsbeginn“
  function tagVorLetztemWerktag(s) { return plusTage(werktag(s, -1), -1); }

  // ---- Deutsche Zeit <-> Zeitpunkt -----------------------------------------
  // Sommerzeit: letzter Sonntag im März bis letzter Sonntag im Oktober, jeweils 01:00 Uhr UTC
  function umstellung(jahr, monat) {
    var d = new Date(Date.UTC(jahr, monat, 0, 1));
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.getTime();
  }
  function versatz(ms) {
    var j = new Date(ms).getUTCFullYear();
    return ms >= umstellung(j, 3) && ms < umstellung(j, 10) ? 2 : 1;
  }
  function zeitpunkt(s, uhr) {
    var u = String(uhr || "00:00").split(":").map(Number), t = tag(s).getTime() + (u[0] * 60 + u[1]) * 60000;
    var ms = t - 3600000;
    return new Date(versatz(ms) === 2 ? ms - 3600000 : ms);
  }
  function deutsch(d) {
    var x = new Date(d.getTime() + versatz(d.getTime()) * 3600000);
    return { tag: iso(x), uhr: p2(x.getUTCHours()) + ":" + p2(x.getUTCMinutes()) };
  }

  // ---- Anzeige -------------------------------------------------------------
  var TAGE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  function datum(s) { return s.slice(8, 10) + "." + s.slice(5, 7) + "." + s.slice(0, 4); }
  function datumMitTag(s) { return TAGE[tag(s).getUTCDay()] + " " + datum(s); }
  function ausDatum(s) {
    var m = /^\s*(\d{1,2})\.(\d{1,2})\.(\d{4})\s*$/.exec(String(s || ""));
    var t = m ? m[3] + "-" + p2(m[2]) + "-" + p2(m[1]) : "";
    return t && istTag(t) ? t : null;
  }

  var api = { feiertage: feiertage, istWerktag: istWerktag, werktag: werktag, plusTage: plusTage, istTag: istTag,
    tagVorLetztemWerktag: tagVorLetztemWerktag, zeitpunkt: zeitpunkt, deutsch: deutsch,
    datum: datum, datumMitTag: datumMitTag, ausDatum: ausDatum };
  global.EdiFristen = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
