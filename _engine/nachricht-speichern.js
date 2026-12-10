// nachricht-speichern.js - erzeugte Nachricht als marktkonforme Übertragungsdatei sichern.
//
// Grundlage: Allgemeine Festlegungen zu den EDIFACT- und XML-Nachrichten, Abschnitt 2.12
// „Namenskonvention für Übertragungsdateien" (Fassung 6.1c für den Formatstand 202604,
// 6.1d für 202610 — beide wortgleich):
//
//     Nachrichtentyp_Anwendungsreferenz_von_an_yyyymmdd_DAR.txt
//
//   Nachrichtentyp        EDIFACT-Name des Nachrichtentyps    UNH DE0065
//   Anwendungsreferenz    VL, TL, (EM)                        UNB DE0026
//   von                   Absender-Kennung (MP-ID)            UNB DE0004
//   an                    Empfänger-Kennung (MP-ID)           UNB DE0010
//   yyyymmdd              Datumsstempel bei Erzeugung der Datei, in UTC
//   DAR                   Datenaustauschreferenz              UNB DE0020
//
// „Alle sechs Bestandteile sind MUSS-Angaben. Als Trennzeichen dient der Unterstrich."
// Führt eine Nachricht keine Anwendungsreferenz — bei UTILMD ist das der Regelfall —,
// bleibt der Platz leer und es stehen zwei Unterstriche nebeneinander; genau so zeigt es
// das Beispiel des Dokuments: UTILMD__9900123400007_4012345393651_20070131_A177.txt
//
// Alle Angaben werden aus der erzeugten Nachricht selbst gelesen, nicht aus
// Formularfeldern. Deshalb gilt dieselbe Funktion für jeden Nachrichtentyp, für
// Antwort- und Folgenachrichten und für eine im Validator eingelesene Datei.
(function (global) {
  "use strict";
  var doc = global.document;

  // ---- EDIFACT zerlegen ---------------------------------------------------
  // Trennzeichen laut UNA bzw. Standardvorgabe; das Freigabezeichen stellt das folgende
  // Zeichen frei. Die Zerlegung folgt dem Validator (ahb-validator.js parse), damit die
  // gespeicherte Datei an denselben Stellen getrennt wird wie die geprüfte Nachricht
  // (Audit 5, CSEC-03): Nicht freigestellte Zeilenumbrüche sind reine Lesehilfe; ein
  // freigestellter („?⏎“) gehört zum Wert.
  function servicezeichen(text) {
    var s = String(text || "");
    var una = /^(\ufeff?\s*)UNA([^\r\n]{6})/.exec(s);
    if (!una) return { komponente: ":", element: "+", frei: "?", ende: "'", start: 0 };
    var z = una[2];
    return { komponente: z[0], element: z[1], frei: z[3], ende: z[5], start: una[0].length };
  }

  function segmente(text) {
    var sz = servicezeichen(text);
    var roh = String(text || "").slice(sz.start);
    // Zerlegung mit Zustand statt Lookbehind (Audit 4, BSEC-05): „??'“ ist ein
    // freigestelltes „?“ und danach ein ECHTES Segmentende.
    var teile = function (s, t, umbruchWeg) {
      var aus = [""], f = false;
      for (var i = 0; i < s.length; i++) {
        var z = s[i];
        if (f) { aus[aus.length - 1] += z; f = false; continue; }
        if (z === sz.frei) { aus[aus.length - 1] += z; f = true; continue; }
        if (umbruchWeg && (z === "\n" || z === "\r")) continue;
        if (z === t) { aus.push(""); continue; }
        aus[aus.length - 1] += z;
      }
      return aus;
    };
    return teile(roh, sz.ende, true).map(function (s) {
      s = s.trim();
      if (!s) return null;
      var el = teile(s, sz.element).map(function (e) { return teile(e, sz.komponente); });
      return { tag: (el.shift() || [""])[0], elemente: el };
    }).filter(Boolean);
  }

  // Aufbau ohne Werte: Segmentname und Zahl der Komponenten je Element. Werte dürfen sich
  // beim Speichern ändern (Zeichensatz), der Aufbau nicht.
  function aufbau(text) {
    return segmente(text).map(function (s) {
      return s.tag + "(" + s.elemente.map(function (e) { return e.length; }).join(",") + ")";
    }).join(" ");
  }

  function wert(seg, elIdx, kompIdx) {
    if (!seg) return "";
    var el = seg.elemente[elIdx];
    if (!el) return "";
    var v = el[kompIdx || 0];
    return (v === undefined ? "" : String(v)).replace(/\?(.)/g, "$1").trim();
  }

  // Nur Zeichen, die in einem Dateinamen unbedenklich sind. MP-IDs und
  // Datenaustauschreferenzen sind ohnehin alphanumerisch; die Bereinigung fängt
  // ungewöhnliche Eingaben ab, damit der Speichern-Vorgang nicht scheitert.
  function sauber(s) { return String(s || "").replace(/[^A-Za-z0-9.\-]/g, ""); }

  function pad(n) { return String(n).padStart(2, "0"); }

  // ---- Dateiname ----------------------------------------------------------
  function dateiname(text, jetzt) {
    var segs = segmente(text);
    var unb = segs.find(function (s) { return s.tag === "UNB"; });
    var unh = segs.find(function (s) { return s.tag === "UNH"; });

    var typ = sauber(wert(unh, 1, 0)) || "EDIFACT";
    var anwendungsreferenz = sauber(wert(unb, 6, 0));   // DE0026 — meist leer
    var von = sauber(wert(unb, 1, 0)) || "ABSENDER";
    var an = sauber(wert(unb, 2, 0)) || "EMPFAENGER";
    var dar = sauber(wert(unb, 4, 0)) || "0";

    // „Datumsstempel bei Erzeugung der Datei in UTC" — also der Zeitpunkt des Speicherns,
    // nicht das Nachrichtendatum aus UNB DE0017.
    var d = jetzt || new Date();
    var stempel = "" + d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());

    return [typ, anwendungsreferenz, von, an, stempel, dar].join("_") + ".txt";
  }

  // ---- Inhalt -------------------------------------------------------------
  // In der Übertragungsdatei stehen die Segmente ohne Zeilenumbrüche hintereinander; die
  // Umbrüche im Ausgabefeld sind reine Lesehilfe (Schalter „Zeilenumbrüche im Editor").
  // Ein freigestellter Zeilenumbruch („?⏎“) bleibt stehen: Entfernt, stellte das
  // Freigabezeichen sonst das nächste Zeichen frei — aus „?⏎?'“ würde ein echtes
  // Segmentende, das die geprüfte Nachricht nicht hat (Audit 5, CSEC-03). speichere()
  // weist solche Nachrichten ab.
  function inhalt(text) {
    var s = String(text || ""), sz = servicezeichen(s);
    var aus = s.slice(0, sz.start).replace(/[\r\n]/g, ""), f = false;
    for (var i = sz.start; i < s.length; i++) {
      var z = s[i];
      if (f) { aus += z; f = false; continue; }
      if (z === sz.frei) { aus += z; f = true; continue; }
      if (z === "\n" || z === "\r") continue;
      aus += z;
    }
    return aus;
  }
  function freigestellterUmbruch(text) {
    var s = String(text || ""), sz = servicezeichen(s), f = false;
    for (var i = sz.start; i < s.length; i++) {
      var z = s[i];
      if (f) { if (z === "\n" || z === "\r") return true; f = false; continue; }
      if (z === sz.frei) f = true;
    }
    return false;
  }

  // UNB DE0001 führt den Zeichensatz, in der Marktkommunikation UNOC (ISO 8859-1).
  // Eine als UTF-8 geschriebene Datei läge damit neben der eigenen Vereinbarung: Umlaute
  // in Freitexten (FTX) kämen beim Empfänger falsch an. Deshalb wird zeichenweise nach
  // Latin-1 gewandelt. Typografische Zeichen, die eine Tastatur leicht einstreut, werden
  // vorher auf ihre ASCII-Entsprechung gebracht; alles darüber hinaus wird zu einem
  // Bindestrich — nie zu „?", denn das ist in EDIFACT das Freistellungszeichen.
  // Typografische Apostrophe werden zu „?'" (freigestellter Apostroph): Ein rohes „'"
  // ist das Segmentende — aus „Müller’s" in einem FTX würde sonst mitten im Text ein
  // neues Segment, und der Rest der Nachricht wäre verschoben. Der Generator stellt
  // nur das ASCII-Apostroph frei (edi()), die typografischen kommen erst hier dazu.
  var ERSATZ = { "–": "-", "—": "-", "‘": "'", "’": "'",
                 "‚": "'", "“": "\"", "”": "\"", "„": "\"",
                 "…": "...", " ": " ", "−": "-", "˝": "\"" };
  // Ersatzzeichen, die in dieser Nachricht ein Servicezeichen sind (Segmentende,
  // Element-/Komponententrenner, Freigabe — laut UNA, sonst Standard), werden
  // freigestellt: aus „Müller’s“ wird „Müller?'s“. Steht davor bereits eine UNGERADE Zahl
  // von Freigabezeichen, ist das Zeichen schon freigestellt („?’“) — dann nur das Zeichen
  // selbst einsetzen; aus „?’“ würde sonst „??'“, ein echtes Segmentende (Audit 4,
  // BSEC-05). Bei eigener UNA gelten deren Zeichen, nicht „?“ und „'“ (Audit 5, CSEC-03).
  function alsLatin1(text) {
    text = String(text || "");
    var sz = servicezeichen(text);
    var frei = sz.frei.charCodeAt(0);
    var dienst = {};
    [sz.komponente, sz.element, sz.frei, sz.ende].forEach(function (c) { dienst[c] = true; });
    var aus = [];
    var setze = function (zeichen) {
      for (var k = 0; k < zeichen.length; k++) {
        var c = zeichen[k];
        if (dienst[c]) {
          var n = 0;
          while (n < aus.length && aus[aus.length - 1 - n] === frei) n++;
          if (n % 2 === 0) aus.push(frei);
        }
        aus.push(c.charCodeAt(0));
      }
    };
    for (var i = 0; i < text.length; i++) {
      var z = text[i];
      if (i >= sz.start && ERSATZ[z]) { setze(ERSATZ[z]); continue; }
      var c = text.charCodeAt(i);
      if (c <= 0xFF) { aus.push(c); continue; }
      if (i >= sz.start) setze("-"); else aus.push(0x2D);   // 0x2D = '-'
    }
    return new Uint8Array(aus);
  }

  // ---- Speichern ----------------------------------------------------------
  // `quelle` ist die Element-ID des Ausgabefeldes oder unmittelbar der Nachrichtentext.
  function speichere(quelle, meldung) {
    var text = "";
    if (typeof quelle === "string" && doc && doc.getElementById(quelle)) {
      var el = doc.getElementById(quelle);
      text = ("value" in el) ? el.value : el.textContent;
    } else {
      text = String(quelle || "");
    }
    var roh = text;
    text = inhalt(text);
    var hinweisEl = meldung && doc ? doc.getElementById(meldung) : null;
    if (!text.trim()) {
      // Ohne erzeugte Nachricht gibt es nichts zu sichern. Der Hinweis erscheint neben der
      // Schaltfläche; nur wenn die Seite kein Meldungsfeld führt, tritt der Dialog ein.
      var text0 = "Es liegt keine Nachricht zum Speichern vor — bitte zuerst erzeugen.";
      if (hinweisEl) {
        hinweisEl.textContent = text0;
        hinweisEl.style.display = "inline-block";
      } else if (global.alert) {
        global.alert(text0);
      }
      return false;
    }
    var fehlertext = "";
    // Über api aufgerufen: So kann der Test eine fehlerhafte Umwandlung unterschieben und
    // nachweisen, dass die Abschlussprüfung sie abfängt (Audit 6, DSEC-03).
    var bytes = api.alsLatin1(text);
    if (freigestellterUmbruch(roh)) {
      fehlertext = "Nicht gespeichert: Die Nachricht enthält einen freigestellten Zeilenumbruch "
        + "(Freigabezeichen direkt vor dem Zeilenende) — bitte die Stelle bereinigen.";
    } else {
      // Abschlussprüfung (Audit 5, CSEC-03): Die Datei muss denselben Aufbau haben wie
      // die Nachricht im Ausgabefeld — gleiche Segmente, gleiche Elemente und Komponenten.
      var datei = "";
      for (var b = 0; b < bytes.length; b++) datei += String.fromCharCode(bytes[b]);
      if (aufbau(roh) !== aufbau(datei))
        fehlertext = "Nicht gespeichert: Beim Umwandeln in die Übertragungsdatei hätte sich der "
          + "Segmentaufbau geändert — bitte Sonderzeichen in den Werten prüfen.";
    }
    if (fehlertext) {
      if (hinweisEl) { hinweisEl.textContent = fehlertext; hinweisEl.style.display = "inline-block"; }
      else if (global.alert) global.alert(fehlertext);
      return false;
    }
    var name = dateiname(text);
    var blob = new Blob([bytes], { type: "text/plain;charset=ISO-8859-1" });
    var url = global.URL.createObjectURL(blob);
    var a = doc.createElement("a");
    a.href = url; a.download = name;
    doc.body.appendChild(a); a.click(); a.remove();
    // Der Objekt-URL darf erst nach dem Klick freigegeben werden.
    global.setTimeout(function () { global.URL.revokeObjectURL(url); }, 1000);
    if (hinweisEl) {
      hinweisEl.textContent = "Gespeichert: " + name;
      hinweisEl.style.display = "inline-block";
    }
    return name;
  }

  var api = {
    dateiname: dateiname,
    inhalt: inhalt,
    alsLatin1: alsLatin1,
    speichere: speichere,
    segmente: segmente,
    aufbau: aufbau,
    freigestellterUmbruch: freigestellterUmbruch
  };
  global.EdiSpeichern = api;
  // Unter Node (Regression) ist `this` in einem Modul nicht der globale Bereich —
  // deshalb zusätzlich als Modul ausgeben, damit `require()` die Funktionen liefert.
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis
   : (typeof window !== "undefined" ? window : this));
