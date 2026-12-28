// zip.js - mehrere Dateien als ZIP bündeln (global EdiZip), ohne fremde Bibliothek und ohne Netz.
//
// Aufbau nach der ZIP-Spezifikation (APPNOTE.TXT, PKWARE): je Datei ein lokaler Kopf mit den Daten, am Ende das
// zentrale Verzeichnis. Die Dateien liegen unverändert darin (Verfahren 0, „stored“); für eine Handvoll Nachrichten
// lohnt kein Packen. Dateinamen in UTF-8 (Kennbit 11).
//   baue([{ name: "01_55016/…txt", bytes: Uint8Array, zeit: Date }]) -> Uint8Array
(function (global) {
  "use strict";
  var TABELLE = [];
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    TABELLE[n] = c >>> 0;
  }
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = TABELLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  // Zahlen niederwertiges Byte zuerst: [[Wert, Breite], …]
  function kopf(felder) {
    var aus = [];
    felder.forEach(function (f) { for (var i = 0; i < f[1]; i++) aus.push(Math.floor(f[0] / Math.pow(256, i)) & 0xFF); });
    return new Uint8Array(aus);
  }
  // Nur Pfade innerhalb des Archivs: keine Laufwerke, keine Rückverweise
  function pruefeName(name) {
    if (!/^[^\\:*?"<>|\u0000-\u001f]+$/.test(name) || name[0] === "/" || name.split("/").some(function (t) { return !t || t === "." || t === ".."; }))
      throw new Error("ZIP: unzulässiger Dateiname " + name);
  }
  function baue(dateien) {
    var stuecke = [], verzeichnis = [], ort = 0, namen = {};
    dateien.forEach(function (d) {
      pruefeName(d.name);
      if (namen[d.name]) throw new Error("ZIP: Dateiname doppelt " + d.name);
      namen[d.name] = true;
      var name = new TextEncoder().encode(d.name), t = d.zeit || new Date();
      var uhr = t.getHours() << 11 | t.getMinutes() << 5 | t.getSeconds() >> 1;
      var tag = (Math.max(t.getFullYear(), 1980) - 1980) << 9 | (t.getMonth() + 1) << 5 | t.getDate();
      var gemeinsam = [[0x0800, 2], [0, 2], [uhr, 2], [tag, 2], [crc32(d.bytes), 4], [d.bytes.length, 4], [d.bytes.length, 4], [name.length, 2], [0, 2]];
      stuecke.push(kopf([[0x04034B50, 4], [20, 2]].concat(gemeinsam)), name, d.bytes);
      verzeichnis.push(kopf([[0x02014B50, 4], [20, 2], [20, 2]].concat(gemeinsam, [[0, 2], [0, 2], [0, 2], [0, 4], [ort, 4]])), name);
      ort += 30 + name.length + d.bytes.length;
    });
    var laenge = verzeichnis.reduce(function (s, x) { return s + x.length; }, 0);
    var alle = stuecke.concat(verzeichnis, kopf([[0x06054B50, 4], [0, 2], [0, 2], [dateien.length, 2], [dateien.length, 2], [laenge, 4], [ort, 4], [0, 2]]));
    var aus = new Uint8Array(alle.reduce(function (s, x) { return s + x.length; }, 0)), i = 0;
    alle.forEach(function (x) { aus.set(x, i); i += x.length; });
    return aus;
  }
  var api = { baue: baue, crc32: crc32 };
  global.EdiZip = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
