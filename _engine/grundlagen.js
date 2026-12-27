// grundlagen.js — gemeinsame Grundfunktionen aller Seiten und Engine-Module.
//
// EINE Stelle für das Zerlegen von EDIFACT-Text und für das HTML-Escaping. Validator,
// Umbau, Speichern, Folgenachrichten und Generator benutzen dieselbe Zerlegung, damit
// sie an denselben Stellen trennen (Audit 4 BSEC-05, Audit 5 CSEC-03: „??'" ist ein
// freigestelltes „?" und danach ein echtes Segmentende; ein freigestellter
// Zeilenumbruch „?⏎" gehört zum Wert, nicht freigestellte Umbrüche sind Lesehilfe).
//
// Servicezeichen laut UNA, sonst die Standardwerte (Allgemeine Festlegungen Kap. 2.18):
// Komponente „:", Element „+", Dezimalzeichen „.", Freigabe „?", Segmentende „'".
(function (global) {
  "use strict";

  var STANDARD = { komponente: ":", element: "+", dezimal: ".", frei: "?", ende: "'" };

  // Servicezeichen der Übertragungsdatei. `start` ist die Länge des UNA-Vorspanns
  // (samt BOM/Leerraum davor), `una` der UNA-Text selbst oder null.
  function servicezeichen(text) {
    var s = String(text || "");
    var m = /^(\ufeff?\s*)UNA([^\r\n]{6})/.exec(s);
    if (!m) {
      var bom = /^\ufeff?\s*/.exec(s)[0].length;
      return { komponente: STANDARD.komponente, element: STANDARD.element, dezimal: STANDARD.dezimal,
        frei: STANDARD.frei, ende: STANDARD.ende, una: null, start: bom };
    }
    var z = m[2];
    return { komponente: z[0], element: z[1], dezimal: z[2], frei: z[3], ende: z[5],
      una: "UNA" + z, start: m[0].length };
  }

  // Trennt `s` an `trenner`. Das Freigabezeichen stellt IMMER das Folgezeichen frei —
  // auch ein weiteres Freigabezeichen; deshalb zeichenweise statt per Lookbehind.
  //   aufloesen:   Freigabezeichen entfernen (reiner Wert) statt stehen lassen
  //   ohneUmbruch: nicht freigestellte Zeilenumbrüche überspringen
  function teile(s, trenner, frei, aufloesen, ohneUmbruch) {
    var aus = [""];
    for (var i = 0; i < s.length; i++) {
      var z = s[i];
      if (z === frei && i + 1 < s.length) {
        aus[aus.length - 1] += (aufloesen ? "" : z) + s[i + 1];
        i++;
        continue;
      }
      if (ohneUmbruch && (z === "\n" || z === "\r")) continue;
      if (z === trenner) { aus.push(""); continue; }
      aus[aus.length - 1] += z;
    }
    return aus;
  }

  // Zerlegt eine Übertragungsdatei.
  //   segmente: [{ tag, elemente: [[Komponente, …], …] (Werte entschärft),
  //                roh: Segmenttext ohne Endezeichen (Freigaben erhalten) }]
  //   rest:     Text nach dem letzten Segmentende (unvollständiges Segment) oder ""
  //   sz:       Servicezeichen (siehe servicezeichen)
  function zerlege(text) {
    var sz = servicezeichen(text);
    var roh = String(text || "").slice(sz.start);
    var stuecke = teile(roh, sz.ende, sz.frei, false, true);
    var rest = stuecke.pop().trim();
    var segmente = [];
    stuecke.forEach(function (s) {
      s = s.trim();
      if (!s) return;
      var elemente = teile(s, sz.element, sz.frei, false, false).map(function (e) {
        return teile(e, sz.komponente, sz.frei, true, false);
      });
      var tag = (elemente.shift() || [""])[0];
      segmente.push({ tag: tag, elemente: elemente, roh: s });
    });
    return { sz: sz, segmente: segmente, rest: rest };
  }

  // Zahl der nicht freigestellten Segmentenden in einem einzelnen Segmenttext und ob das
  // einzige am Schluss steht (Generator-Abschlussprüfung, Audit 4 BSEC-01).
  function genauEinEnde(segment, frei, ende) {
    var teileListe = teile(String(segment), ende || "'", frei || "?", false, false);
    return teileListe.length === 2 && teileListe[1] === "";
  }

  // HTML-Escaping für Text und Attributwerte (doppelte und einfache Anführungszeichen;
  // Sicherheitsaudit SEC-01, 07.12.2026).
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // Codevergabestelle einer MP-ID (UNB DE0007, NAD DE3055) nach den Präfixregeln des
  // Formats (_format.js: codevergabe [{prefix, unb, nad, name}]); ohne Treffer `ersatz`,
  // sonst BDEW (Allgemeine Festlegungen: 14 GS1, 500 BDEW, 502 DVGW).
  var BDEW = { prefix: "99", unb: "500", nad: "293", name: "BDEW" };
  function codevergabe(mpId, regeln, ersatz) {
    var id = String(mpId == null ? "" : mpId).trim();
    var liste = Array.isArray(regeln) ? regeln : [];
    for (var i = 0; i < liste.length; i++) if (id.indexOf(liste[i].prefix) === 0) return liste[i];
    return ersatz || BDEW;
  }

  // ---- Codes der Codelisten ------------------------------------------------
  // Platzhalter als Muster: OBIS „7-b:99.84.ee", „1-b:1.8.e", Artikel-ID „1-08-1-AGS-KG-Z"
  // (Gemeindeschlüssel 8-stellig, Kundengruppe 01–03, Zone), „Messprodukt-Code-01" (Code der
  // Codeliste der Konfigurationen + Merkmal), „Produkt-Code-PD" (Preisdifferenzierung).
  // null: der Eintrag ist ein fertiger Code.
  var CODE_MUSTER = {};
  function codeMuster(eintrag) {
    if (Object.prototype.hasOwnProperty.call(CODE_MUSTER, eintrag)) return CODE_MUSTER[eintrag];
    var re = null;
    // Nur Zeichen der Codelisten: Alles andere hätte im regulären Ausdruck eine eigene Bedeutung
    // und wird deshalb wörtlich verglichen (Sicherheitsaudit 7, ESEC-05).
    if (!/^[\w:.-]+$/.test(eintrag)) re = null;
    else if (/^\d-(?:\d+|b):/.test(eintrag) && /[a-z]/.test(eintrag))
      re = new RegExp("^" + eintrag.replace(/\./g, "\\.").replace(/-b:/, "-\\d{1,2}:")
        .replace(/ee|e\d?/g, "\\d{1,3}") + "$");
    else if (/-AGS/.test(eintrag))
      re = new RegExp("^" + eintrag.replace("AGS", "\\d{8}").replace("-KG", "-0[1-3]").replace(/-Z$/, "-\\d{1,2}") + "$");
    else if (/^(?:Mess|Konfigurations)produkt-Code-\d\d$/.test(eintrag))
      re = new RegExp("^9991\\d{9}" + eintrag.slice(-3) + "$");
    else if (eintrag === "Produkt-Code-PD") re = /^9991\d{9}-\d{2,4}$/;
    CODE_MUSTER[eintrag] = re;
    return re;
  }
  // Ein stehengebliebener Platzhalter („1-08-1-AGS-KG") ist kein zulässiger Code.
  // formate: „n1-n2-n1-n8“ steht für Codes, die der AHB nur der Form nach beschreibt (Artikel-ID mit
  // Gemeindeschlüssel aus dem Preisblatt des Netzbetreibers).
  function formatPasst(v, format) {
    if (!/^n\d{1,2}(?:-n\d{1,2})*$/.test(format)) return false;
    return new RegExp("^" + format.replace(/n(\d+)/g, "\\d{$1}") + "$").test(v);
  }
  function codeErlaubt(v, menge, formate) {
    return (formate || []).some(function (f) { return formatPasst(v, f); }) || menge.some(function (c) { var re = codeMuster(c); return re ? re.test(v) : c === v; });
  }
  // „9990001 00005 3": In den Codelisten sind die Nummern der Lesbarkeit halber gegliedert,
  // in der Nachricht stehen sie ohne Leerzeichen (z. B. 9990001000053).
  var NUMMER_RE = /^(?:99[79]\d{10}(?:-\d{2,4})?|\d-\d{2}-\d(?:-\d{3})?)$/;
  function ohneLeerzeichen(v) {
    var k = String(v).replace(/\s+/g, "");
    return k !== v && NUMMER_RE.test(k) ? k : null;
  }

  // Betrag aus der Ausgangsnachricht mit umgekehrtem Vorzeichen, wenn ihr BGM DE1001 in `codes` steht:
  // Der Überweisungsbetrag zu einer selbst ausgestellten Rechnung ist negativ (REMADV-AHB [3]).
  function mitVorzeichen(wert, segmente, codes) {
    var bgm = (segmente || []).find(function (s) { return s.tag === "BGM"; });
    if (codes.indexOf(((bgm && bgm.elemente[0]) || [""])[0]) < 0 || !/[1-9]/.test(wert)) return wert;
    return wert.charAt(0) === "-" ? wert.slice(1) : "-" + wert;
  }
  // Sparte einer Nachricht aus der Codevergabestelle des Absenders bzw. Empfängers: „Strom“, „Gas“ oder "".
  // GS1-Nummern (9, 14) sagen nichts darüber; ihr Anfang (99 BDEW, 98 DVGW) entscheidet dann.
  function sparte(segmente) {
    var stellen = [], nummern = [];
    (segmente || []).forEach(function (s) {
      var teile = s.tag === "UNB" ? [s.elemente[1], s.elemente[2]] : s.tag === "NAD" && /^M[SR]$/.test((s.elemente[0] || [])[0]) ? [s.elemente[1]] : [];
      teile.forEach(function (t) { if (t) { nummern.push(String(t[0] || "")); stellen.push(s.tag === "UNB" ? t[1] : t[2]); } });
    });
    var strom = function (x) { return x === "500" || x === "293"; }, gas = function (x) { return x === "502" || x === "332"; };
    if (stellen.some(strom) !== stellen.some(gas)) return stellen.some(gas) ? "Gas" : "Strom";
    var s99 = nummern.some(function (n) { return /^99/.test(n); }), s98 = nummern.some(function (n) { return /^98/.test(n); });
    return s99 === s98 ? "" : s98 ? "Gas" : "Strom";
  }

  // ---- AHB-Status „Muss [n]“ -----------------------------------------------
  // Nummern ab 500 sind keine Voraussetzungen (Allgemeine Festlegungen Kap. 6.4): [500]–[899]
  // Hinweis, [900]–[999] Format, [2000] ff. Wiederholbarkeit. „Muss [2061]“ („genau einmal je
  // Vorgang“) und „Muss [567]“ („Hinweis: Neulieferant“) sind also Pflicht (Fachaudit 3, F3-02).
  // Ausgenommen sind Hinweise, die die Pflicht selbst einschränken: „werden keine OBIS-Kennzahlen
  // angegeben“, „Segment ist zu verwenden, wenn …“, „Wenn der gewünschte Änderungszeitpunkt …“
  var HINWEIS_SCHRAENKT_EIN = /\bkeine? .{0,40}(angegeben|enthalten)|nur dann|Ausnahme|zu verwenden, wenn|^Hinweis: Wenn der gewünschte/;
  var FESTE_ANZAHL = /^(?:Segment(?: bzw\. Segmentgruppe)?|Segmentgruppe) ist (?:genau|mind|nur|max|bis zu)|^Ist mindestens|^Pro .* ist |^Für die ID der |^Innerhalb dieser .* muss |ist mindestens einmal anzugeben/;
  // „Für jede ID im SG5 LOC+Z17“: hängt vom Inhalt der Nachricht ab
  var JE_VORKOMMEN = /^(?:Für jede[ns]?|Einmal für jede[ns]?|Je|Segment(?:gruppe)? ist (?:genau|mind\.|mindestens?n?) einmal für jede[ns]?)\b/;
  function ohneVoraussetzung(nr, text) {
    if (nr < 500) return false;
    if (nr >= 900 && nr < 1000) return true;
    if (!text) return false;
    return nr < 900 ? !HINWEIS_SCHRAENKT_EIN.test(text) : !JE_VORKOMMEN.test(text) && FESTE_ANZAHL.test(text);
  }

  // Nummern unter 500 an einem Datenelement, die nicht sagen, OB es anzugeben ist, sondern nur WAS
  // dort steht: „[22] Es ist der Wert „1“ einzutragen“, „[494] Das hier genannte Datum muss …“,
  // „Nur MP-ID aus Sparte Strom“, „Es sind nur die Messprodukte erlaubt, die …“. „X [22]“ ist also
  // Pflicht. Alles, was mit „Wenn“ beginnt oder ein „wenn/falls/sofern“ enthält, bleibt Voraussetzung —
  // auch der Verwendungszweck je Marktrolle in PIA DE7143 („Zulässig sind ausschließlich Codes …,
  // sofern in derselben Zeile …“): Nicht jede Rolle verwendet jeden Wert.
  var INHALT = new RegExp("^(?:Nur MP-ID aus|MP-ID (?:nur aus|mit Rolle)|Es (?:sind|ist) (?:weiterhin )?(?:nur|ausschließlich|alle)\\b"
    + "|Es (?:sind|ist) (?:der|die|das|eine?)\\b.*\\b(?:einzutragen|zu nennen|anzugeben|zu verwenden)\\b"
    + "|Es (?:sind|ist) (?:derselbe|dieselbe) .*einzutragen|Es muss der Code |Bis auf den Code "
    + "|(?:Zulässig|Erlaubt) sind (?:nur|ausschließlich)|Erlaubte Codes|Möglicher Wert:"
    + "|(?:Das hier genannte Datum|Das Bilanzierungs|Der (?:hier|in diesem|Zeitpunkt|Wert|Teil)\\b|Wert\\b).*\\b(?:muss|darf)\\b"
    + "|(?:Messprodukt-Code|Vorgangsnummer|Dokumentennummer|Rechenschrittidentifikator|A-Code) aus\\b|Angabe der )");
  function nurInhalt(nr, text) {
    return nr < 500 && INHALT.test(text || "") && !/\b(?:wenn|falls|sofern)\b/i.test(text);
  }

  var api = { STANDARD: STANDARD, servicezeichen: servicezeichen, teile: teile, zerlege: zerlege,
    genauEinEnde: genauEinEnde, esc: esc, codevergabe: codevergabe,
    codeMuster: codeMuster, codeErlaubt: codeErlaubt, formatPasst: formatPasst, ohneLeerzeichen: ohneLeerzeichen,
    mitVorzeichen: mitVorzeichen, sparte: sparte,
    JE_VORKOMMEN: JE_VORKOMMEN, ohneVoraussetzung: ohneVoraussetzung, nurInhalt: nurInhalt };
  global.EdiGrund = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
