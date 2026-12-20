// _engine/ahb-validator.js
// ------------------------------------------------------------------
// Universeller EDIFACT-Nachrichten-Validator (zentral, formatübergreifend).
//
// Prüfgrundlagen (werden per konfiguriere() übergeben):
//   meta        Formular-Meta der erkannten Prüf-ID (AHB-Struktur, Codes, Muss/Kann)
//   migFormat   _engine/daten/mig-formate.js[stand][format]  (Feldformate/-Status)
//   ebd         _engine/daten/ebd-antwortcodes.js[stand].ebds (Antwortcodes)
//   codelisten  _engine/daten/codelisten.js                   (OBIS, Artikel, Länder …)
//   afRegeln    _engine/daten/af-regeln.js                    (Allg. Festlegungen)
//
// Ablauf: AhbValidator.parse(text) -> AhbValidator.erkenne(parsed, registry)
//         -> AhbValidator.validiere(parsed, kontext)
// Ergebnis je Segment: status 'ok' | 'fehler' (+ meldungen[], hinweise[]).
// ------------------------------------------------------------------
(function (global) {
  "use strict";

  // ---- EDIFACT-Parser ------------------------------------------------------
  // Standard-Servicezeichen (UNA:+.? ') gemäß Allgemeinen Festlegungen.
  function parse(text) {
    const fehler = [];
    let comp = ":", elem = "+", dez = ".", rel = "?", segTrenn = "'";
    let una = null;
    let t = String(text || "").replace(/^﻿/, "").trim();
    if (t.startsWith("UNA")) {
      una = t.slice(0, 9);
      comp = t[3]; elem = t[4]; dez = t[5]; rel = t[6]; segTrenn = t[8];
      t = t.slice(9);
    }
    // Segmente trennen (Release-Zeichen beachten), Zeilenumbrüche zwischen
    // Segmenten sind zulässig und werden entfernt.
    const rohSegmente = [];
    let cur = "";
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c === rel && i + 1 < t.length) { cur += c + t[i + 1]; i++; continue; }
      if (c === segTrenn) { rohSegmente.push(cur); cur = ""; continue; }
      if (c === "\n" || c === "\r") { if (cur.trim() === "") cur = ""; else cur += ""; continue; }
      cur += c;
    }
    if (cur.trim() !== "") fehler.push(`Unvollständiges Segment am Ende (fehlendes "${segTrenn}"): "${cur.slice(0, 40)}"`);

    const segmente = [];
    for (const roh of rohSegmente) {
      const s = roh.trim();
      if (!s) continue;
      // Elemente/Komponenten mit Release-Logik trennen
      const elemente = [];
      let e = [], c = "";
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === rel && i + 1 < s.length) { c += s[i + 1]; i++; continue; }
        if (ch === elem) { e.push(c); elemente.push(e); e = []; c = ""; continue; }
        if (ch === comp) { e.push(c); c = ""; continue; }
        c += ch;
      }
      e.push(c); elemente.push(e);
      const tag = (elemente.shift() || [""])[0];
      segmente.push({ raw: s + segTrenn, tag, elemente });
    }
    return { una, servicezeichen: { comp, elem, dez, rel, segTrenn }, segmente, fehler };
  }

  function wert(seg, el, co) {
    const e = seg.elemente[el];
    if (!e) return "";
    return (e[co] || "").trim();
  }

  // ---- Erkennung -----------------------------------------------------------
  function erkenne(parsed, registry) {
    const unh = parsed.segmente.find(s => s.tag === "UNH");
    if (!unh) return { fehler: "Kein UNH-Segment gefunden - keine EDIFACT-Nachricht?" };
    const s009 = unh.elemente[1] || [];
    const typ = (s009[0] || "").trim();
    const version = (s009[4] || "").trim();
    const kennung = [s009[0], s009[1], s009[2], s009[3], s009[4]].map(x => (x || "").trim()).join(":");
    // Prüf-ID: RFF+Z13 in der ersten Nachricht
    let pruefi = "";
    for (const s of parsed.segmente) {
      if (s.tag === "RFF" && wert(s, 0, 0) === "Z13") { pruefi = wert(s, 0, 1); break; }
    }
    let kandidaten = registry.filter(r => r.format === typ);
    if (!kandidaten.length) return { typ, version, kennung, pruefi, fehler: `Nachrichtentyp "${typ}" ist nicht im Generator hinterlegt.` };
    // 1) exakte UNH-Kennung, 2) Version (0057), 3) Prüf-ID-Liste
    let treffer = kandidaten.filter(r => r.unh === kennung);
    if (!treffer.length) treffer = kandidaten.filter(r => r.unh.split(":").pop() === version);
    if (pruefi) {
      const mitPruefi = (treffer.length ? treffer : kandidaten).filter(r => r.pruefis.includes(pruefi));
      if (mitPruefi.length) treffer = mitPruefi;
    }
    if (!treffer.length) treffer = kandidaten;
    // bei identischem AHB in beiden Ständen: 202604 zuerst
    treffer.sort((a, b) => a.stand.localeCompare(b.stand));
    return { typ, version, kennung, pruefi, eintrag: treffer[0], alleTreffer: treffer };
  }

  // Wiederholte Gruppendatenelemente je Segment-Element (Allg. Festlegungen
  // Kap. 2.17/6.10): dieselbe DE-Nummer wiederholt sich als Komponenten.
  // Nachschlagetabellen ohne Objekt-Prototyp: Schlüssel kommen aus fremden Nachrichten.
  // In einem normalen Objektliteral liefert ein Wert wie „toString" oder „__proto__"
  // eine geerbte Funktion statt undefined — der Folgeaufruf brach die Auswertung ab,
  // und die Seite zeigte weiter das alte Ergebnis (Sicherheitsaudit SEC-03, 07.12.2026).
  const ohneProto = o => Object.freeze(Object.assign(Object.create(null), o));
  const WIEDERHOLUNGS_DE = ohneProto({
    "NAD:2": { de: "3124", gruppe: "C058", was: "Zusatzinformation zur Identifizierung" },
    "NAD:3": { de: "3036", gruppe: "C080", was: "Name des Beteiligten" },
    "NAD:4": { de: "3042", gruppe: "C059", was: "Straße/Postfach" },
    "FTX:3": { de: "4440", gruppe: "C108", was: "Freitext" },
  });

  // Zusätzliche belegbare Composite-Komponenten, die der Decoder (ein DE je
  // Position) nicht abbilden kann, weil sich ein DE im selben Composite
  // wiederholt: CAV C889 trägt am Ende ZWEI Merkmalswerte DE7110 (Komponenten 4
  // und 5). Der Decoder kennt nur die erste (7110 → [0,3]); ein Wert an der
  // zweiten (z. B. „CAV+:::6:1") ist laut MIG regelkonform und kein Aufbaufehler.
  const KOMP_ZUSATZ = ohneProto({ "CAV:0": [4] });   // Element 0, Komponente 4 (0-basiert) = 2. DE7110

  // ---- Decoder: Segment+DE -> Element/Komponente (BDEW-MIG-Layouts) --------
  const DECODER = ohneProto({
    UNH: { "0062": [0, 0], "0065": [1, 0], "0052": [1, 1], "0054": [1, 2], "0051": [1, 3], "0057": [1, 4] },
    BGM: { "1001": [0, 0], "1004": [1, 0], "1225": [2, 0] },
    DTM: { "2005": [0, 0], "2380": [0, 1], "2379": [0, 2] },
    // C506: 1153 Qualifier, 1154 Referenz, 1156 Zeitraum-ID (Verwendungszeitraum
    // der Daten, RFF+Z49::1) — ohne den Eintrag bliebe die ID unauswertbar.
    RFF: { "1153": [0, 0], "1154": [0, 1], "1156": [0, 2] },
    NAD: { "3035": [0, 0], "3039": [1, 0], "3055": [1, 2], "3124": [2, 0], "3036": [3, 0],
           "3042": [4, 0], "3164": [5, 0], "3251": [7, 0], "3207": [8, 0] },
    LOC: { "3227": [0, 0], "3225": [1, 0] },
    CTA: { "3139": [0, 0], "3412": [1, 1] },
    COM: { "3148": [0, 0], "3155": [0, 1] },
    // C273: 7009:1131:3055:7008 — DE7008 (Freitext-Beschreibung) ist die 4. Komponente
    // („IMD+F++:::Einbau kME / rLM", PRICAT 27002, Referenzlauf conuti 05.12.2026).
    IMD: { "7077": [0, 0], "7081": [1, 0], "7009": [2, 0], "7008": [2, 3] },
    FTX: { "4451": [0, 0], "4453": [1, 0], "1131": [2, 0], "4440": [3, 0] },  // 4441 teilt C107 mit 1131
    LIN: { "1082": [0, 0], "1229": [1, 0], "7140": [2, 0], "7143": [2, 1] },
    PIA: { "4347": [0, 0], "7140": [1, 0], "7143": [1, 1] },
    QTY: { "6063": [0, 0], "6060": [0, 1], "6411": [0, 2] },
    // STS: C601 (9015) + C555 (4405) + C556 (9013:1131:3055:9012). Die Gruppe C556
    // wiederholt sich — die Wiederholungen ab Element 4 tragen erneut ein DE 9013
    // (UTILMD Strom: Transaktionsgrundergänzung, Ergänzung für befristetes
    // Lieferende). Der Decoder liefert die erste Wiederholung; die weiteren prüft
    // pruefeSts() gegen den MIG-Aufbau (_engine/daten/sts-struktur.js).
    STS: { "9015": [0, 0], "4405": [1, 0], "9013": [2, 0], "1131": [2, 1], "3055": [2, 2], "9012": [2, 3] },
    IDE: { "7495": [0, 0], "7402": [1, 0] },
    SEQ: { "1229": [0, 0], "1050": [1, 0] },
    CCI: { "7059": [0, 0], "7037": [2, 0] },  // 7036 teilt sich C240 mit 7037
    CAV: { "7111": [0, 0], "7110": [0, 3] },
    MOA: { "5025": [0, 0], "5004": [0, 1] },
    // C543: 7431 Vereinbarungsart (Qualifier, „9" Vertrag) : 7433 Vereinbarungsart, Code
    // (z. B. Z04/Z06) — zweite Komponente, nicht dieselbe Position wie 7431.
    AGR: { "7431": [0, 0], "7433": [0, 1] },
    MEA: { "6311": [0, 0], "6313": [1, 0], "6411": [2, 0], "6314": [2, 1] },
    AJT: { "4465": [0, 0], "1082": [1, 0] },
    CUX: { "6347": [0, 0], "6345": [0, 1], "6343": [0, 2] },
    GIN: { "7405": [0, 0], "7402": [1, 0] },
    // C509 ist EINE Gruppe: 5125:5118:5375:5387:5284:6411 (MIG QUOTES 1.3c, INVOIC 2.8e;
    // Marktnachrichten „PRI+CAL::::1:H87“, „PRI+CAL:12.5::::DAY“). Bis 14.12.2026 standen
    // 5284/6411 auf eigenen Elementen — „DE6411 fehlt“ war ein Fehlalarm.
    PRI: { "5125": [0, 0], "5118": [0, 1], "5375": [0, 2], "5387": [0, 3], "5284": [0, 4], "6411": [0, 5] },
    RNG: { "6167": [0, 0], "6411": [1, 0], "6162": [1, 1], "6152": [1, 2] },
    ALC: { "5463": [0, 0], "1230": [1, 0], "5189": [1, 1] },
    CNI: { "1490": [0, 0] },
    DLI: { "1073": [0, 0], "1082": [1, 0] },
    DOC: { "1001": [0, 0], "1004": [1, 0] },
    EFI: { "1508": [0, 0], "7008": [0, 1] },
    EQD: { "8053": [0, 0], "8260": [1, 0] },
    FII: { "3035": [0, 0], "3194": [1, 0], "3192": [1, 1], "3433": [2, 0], "3432": [2, 6] },
    GEI: { "9649": [0, 0], "7365": [1, 0] },
    GID: { "1496": [0, 0] },
    PCD: { "5245": [0, 0], "5482": [0, 1] },
    PGI: { "5379": [0, 0] },
    PYT: { "4279": [0, 0] },
    TAX: { "5283": [0, 0], "5153": [1, 0], "5278": [4, 3], "5305": [5, 0] },
    UNS: { "0081": [0, 0] },
    UNT: { "0074": [0, 0], "0062": [1, 0] },
    ERC: { "9321": [0, 0] },
    UCI: { "0020": [0, 0], "0083": [3, 0] },
    UCM: { "0062": [0, 0], "0083": [2, 0] },
  });

  // Qualifier-DE je Segment (zur Zuordnung Segment -> AHB-Instanz)
  const QUAL_DE = ohneProto({ DTM: "2005", NAD: "3035", LOC: "3227", RFF: "1153", STS: "9015",
    SEQ: "1229", CCI: "7059", CTA: "3139", QTY: "6063", MEA: "6311", MOA: "5025",
    PYT: "4279", PCD: "5245", ALC: "5463", IMD: "7081", GEI: "9649", DOC: "1001",
    AJT: "4465", CUX: "6347", PRI: "5125", GIN: "7405", RNG: "6167", CAV: "7111",
    FII: "3035", PGI: "5379", EQD: "8053", EFI: "7008", TAX: "5283", FTX: "4451",
    LIN: "1229", IDE: "7495", PIA: "4347", DLI: "1073", ERC: "9321", UNS: "0081" });

  const OBIS_RE = /^\d-(?:\d{1,2}|b):\d{1,3}\.(?:\d{1,3}|[a-z])\.(?:\d{1,3}|[a-z])$/;
  // Echte EDIFACT-Codewerte (Großbuchstaben/Ziffern); filtert Namensfragmente
  // aus der AHB-Extraktion ("Identifikation" u.ä.), die keine Codes sind.
  const ECHTER_CODE_RE = /^[A-Z0-9_.]{1,18}$/;  // ohne "-": Platzhalter wie "MP-ID" sind keine Codes
  function echteCodes(deE) {
    return (deE.codes || []).map(c => c[0]).filter(c => ECHTER_CODE_RE.test(c));
  }
  const ARTNR_RE = /^99[79]\d{10}$/;
  const ARTID_RE = /^\d-\d{2}-\d(?:-\d{3})?$/;

  // Klassifikation eines AHB-Status-Ausdrucks bzgl. Muss-Pflicht:
  //   'hart'    = mindestens eine UNBEDINGTE "Muss"-Angabe  -> Segment ist Pflicht
  //   'bedingt' = nur konditionales Muss ("Muss [nn]")      -> Pflicht nur unter Bedingung
  //   null      = kein Muss (Soll/Kann/X/leer)
  // Der Status kann je Wiederholung mit "/" getrennt sein (z. B. "Muss / Muss",
  // "Muss / Soll [2] / Muss"). Beispiele: "Muss"->hart, "Muss [12]"->bedingt,
  // "Muss [31] ∧ [32]"->bedingt, "Muss / Muss"->hart.
  function mussKlasse(expr) {
    const teile = String(expr == null ? "" : expr).trim().split("/").map(s => s.trim());
    let hatMuss = false, hartesMuss = false;
    for (const t of teile) {
      if (/^Muss\b/.test(t)) { hatMuss = true; if (/^Muss\s*$/.test(t)) hartesMuss = true; }
    }
    return hatMuss ? (hartesMuss ? "hart" : "bedingt") : null;
  }

  // dez: Dezimalzeichen der Nachricht — laut Allgemeinen Festlegungen (6.1d, Kap. 2.18)
  // „immer das dafür im UNA-Segment definierte Zeichen“, ohne UNA der Standard „.“
  // (Kap. 5). Abgleich mit Marktnachrichten 14.12.2026: MSCONS mit „UNA:+,? '“ und
  // Mengen wie „1100,574“ sind korrekt.
  function formatOk(fmt, v, dez) {
    // "an..35", "an3", "n..17", "n1", "a3"
    dez = dez || ".";
    const m = /^(an|a|n)(\.\.)?(\d+)$/.exec(fmt || "");
    if (!m) return { ok: true };
    const [, art, offen, lenS] = m;
    const max = Number(lenS);
    if (offen ? v.length > max : v.length !== max)
      return { ok: false, grund: `Länge ${v.length}, erlaubt ${offen ? "max. " : "genau "}${max} (${fmt})` };
    const zahl = new RegExp("^-?\\d+(" + dez.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\d+)?$");
    if (art === "n" && !zahl.test(v))
      return { ok: false, grund: `kein numerischer Wert im Format ${fmt} (Dezimalzeichen „${dez}“)` };
    if (art === "a" && /\d/.test(v))
      return { ok: false, grund: `nur Buchstaben erlaubt (${fmt})` };
    return { ok: true };
  }

  // 304: CCYYMMDDHHMMSS+00 (mit Sekunden) — an echten MSCONS-Zeitstempeln belegt;
  //      12-stellige Form (ohne Sekunden) bleibt zugelassen.
  // 104: zwei MMDD-Grenzen für jahreszeitenabhängige Zeiträume (z. B. „02010204");
  //      der optionale Bindestrich bleibt zugelassen (Abwärtskompatibilität).
  // Übergreifende Zeitpunktbedingungen (Allgemeine Festlegungen, Kap. 3.8):
  //   UB1 Strom-Tag  00:00 Uhr gesetzlicher deutscher Zeit  -> UTC 2200 (MESZ) / 2300 (MEZ)
  //   UB2 Gas-Tag    06:00 Uhr                              -> UTC 0400 (MESZ) / 0500 (MEZ)
  //   UB3 nach Sparte des Empfängers: Strom- oder Gas-Tagesgrenze
  // Die MESZ gilt vom letzten Sonntag im März 01:00 UTC bis zum letzten Sonntag im
  // Oktober 01:00 UTC (gesetzliche Regel; identisch mit der BDEW-Tabelle, die der
  // Generator in ahb-form-engine.js führt).
  function letzterSonntagUtc(jahr, monat) {          // monat 1-basiert
    const d = new Date(Date.UTC(jahr, monat, 0));      // letzter Tag des Monats
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return Date.UTC(jahr, monat - 1, d.getUTCDate(), 1, 0);
  }
  function istMesz(ms) {
    const j = new Date(ms).getUTCFullYear();
    return ms >= letzterSonntagUtc(j, 3) && ms < letzterSonntagUtc(j, 10);
  }
  // "CCYYMMDDHHMM+00" -> { lokal: "HHMM", mesz } in gesetzlicher deutscher Zeit.
  function deutscheZeit(v) {
    const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})\+00$/.exec(v || "");
    if (!m) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    const mesz = istMesz(ms), l = new Date(ms + (mesz ? 2 : 1) * 3600000);
    const p = n => String(n).padStart(2, "0");
    return { lokal: p(l.getUTCHours()) + p(l.getUTCMinutes()), mesz };
  }
  const UB_GRENZEN = ohneProto({ "1": ["0000"], "2": ["0600"], "3": ["0000", "0600"] });
  // Steht die UB-Bedingung an erster Stelle eines DE-Ausdrucks ("X [UB1]",
  // "X [UB1] ∧ [495]"), gilt sie für jeden angegebenen Wert. Seit 06.12.2026 prüft der
  // Validator alle UB-Ausdrücke über ubBaum/kleene (auch Alternativen); ubPflicht bleibt
  // als einfache Einordnung für Tests und Auswertungen.
  function ubPflicht(expr) {
    const m = /^X\s*\[UB([123])\](?=\s|$)/.exec(expr || "");
    return m && !/[⊻∨]/.test(expr) ? m[1] : null;
  }
  // DE-Ausdruck („X ([UB2] ∧ [209]) ⊻ [44]") in einen Baum zerlegen. Rangfolge wie
  // ahbicht: ∧ (auch bloßes Nebeneinander „[931] [38]") vor ⊻ vor ∨.
  // Knoten: { ub: "1" } | { c: "209" } | { op: "and"|"xor"|"or", nodes: [...] }.
  function ubBaum(expr) {
    const toks = String(expr || "").replace(/^\s*X\s*/, "")
      .match(/\[UB[123]\]|\[\d+\]|[()∧∨⊻]/g) || [];
    let i = 0;
    const atom = () => {
      const t = toks[i++];
      if (t === "(") { const n = oder(); if (toks[i] === ")") i++; return n; }
      if (!t) return null;
      const ub = /^\[UB(\d)\]$/.exec(t);
      if (ub) return { ub: ub[1] };
      const c = /^\[(\d+)\]$/.exec(t);
      return c ? { c: c[1] } : null;
    };
    const und = () => {
      const nodes = [atom()];
      while (i < toks.length && toks[i] !== ")" && toks[i] !== "⊻" && toks[i] !== "∨") {
        if (toks[i] === "∧") i++;
        nodes.push(atom());
      }
      return nodes.length === 1 ? nodes[0] : { op: "and", nodes };
    };
    const xor = () => {
      const nodes = [und()];
      while (toks[i] === "⊻") { i++; nodes.push(und()); }
      return nodes.length === 1 ? nodes[0] : { op: "xor", nodes };
    };
    const oder = () => {
      const nodes = [xor()];
      while (toks[i] === "∨") { i++; nodes.push(xor()); }
      return nodes.length === 1 ? nodes[0] : { op: "or", nodes };
    };
    return toks.length ? oder() : null;
  }
  // Dreiwertige Auswertung (true/false/null = unbekannt), wie evalNode der Muss-Prüfung.
  function kleene(node, blatt) {
    if (!node) return null;
    if (!node.op) return blatt(node);
    const vals = node.nodes.map(n => kleene(n, blatt));
    if (node.op === "and") return vals.some(v => v === false) ? false : (vals.some(v => v === null) ? null : true);
    if (node.op === "or")  return vals.some(v => v === true)  ? true  : (vals.some(v => v === null) ? null : false);
    return vals.some(v => v === null) ? null : (vals.filter(v => v === true).length === 1);
  }
  const GLEICH_RE = /identisch mit DE2380 aus dem SG4 DTM\+(\w+)/;
  function ubNummer(expr) {
    const m = /\[UB([123])\]/.exec(expr || "");
    return m ? m[1] : null;
  }

  // sparte (optional, nur für UB3): „Strom" | „Gas" — die Sparte des Empfängers. Ist
  // sie bekannt, gilt nur deren Tagesgrenze; sonst beide (Audit G5, 07.12.2026).
  function pruefeUb(ub, v, sparte) {
    const z = deutscheZeit(v);
    const grenzen = ub === "3" && sparte === "Strom" ? ["0000"]
                  : ub === "3" && sparte === "Gas" ? ["0600"] : UB_GRENZEN[ub];
    if (!z || grenzen.indexOf(z.lokal) >= 0) return null;
    const soll = grenzen.map(h => {
      const utc = (parseInt(h.slice(0, 2), 10) - (z.mesz ? 2 : 1) + 24) % 24;
      return String(utc).padStart(2, "0") + "00";
    });
    const art = { "1": "Strom-Tagesbeginn 00:00 Uhr", "2": "Gas-Tagesbeginn 06:00 Uhr",
                  "3": sparte === "Strom" ? "Strom-Tagesbeginn 00:00 Uhr (Empfänger Sparte Strom)"
                     : sparte === "Gas" ? "Gas-Tagesbeginn 06:00 Uhr (Empfänger Sparte Gas)"
                     : "Tagesbeginn 00:00 (Strom) bzw. 06:00 Uhr (Gas)" }[ub];
    return `Zeitpunkt muss der ${art} deutscher Zeit sein [UB${ub}] — in UTC an der Stelle HHMM `
      + `${soll.join(" bzw. ")} (${z.mesz ? "MESZ" : "MEZ"}), angegeben ist ${v.slice(8, 12)} `
      + `(= ${z.lokal.slice(0, 2)}:${z.lokal.slice(2)} Uhr deutscher Zeit)`;
  }

  const DTM_FORMATE = ohneProto({ "303": /^\d{12}\+00$/, "304": /^\d{12}(\d{2})?\+00$/, "203": /^\d{12}$/,
                        "102": /^\d{8}$/, "610": /^\d{6}$/, "106": /^\d{4}$/,
                        "104": /^\d{4}-?\d{4}$/, "802": /^\d{1,2}$/, "602": /^\d{4}$/,
                        "501": /^\d{8}(\+00)?$/,
                        // Z01 = ZZRB (Kündigungsfrist, MIG UTILMD): Anzahl + Einheit T/W/M
                        // + Bezugszeitpunkt M/Q/H/J/T/R, z. B. 30TM
                        "Z01": /^\d{2}[TWM][MQHJTR]$/ });

  function obisBekannt(v, liste) {
    if (liste.includes(v)) return true;
    // Platzhaltertoleranz der Codeliste: b = Bilanzierungsgebiet, e/y = variable Stelle
    const varianten = [
      v.replace(/^(\d)-\d{1,2}:/, "$1-b:"),
      v.replace(/\.\d{1,3}$/, ".e"), v.replace(/\.\d{1,3}\./, ".y."),
      v.replace(/^(\d)-\d{1,2}:/, "$1-b:").replace(/\.\d{1,3}$/, ".e"),
    ];
    return varianten.some(x => liste.includes(x));
  }

  // ---- Übertragungsdatei (Allgemeine Festlegungen Kap. 2.9/5) --------------
  // UNG/UNE finden marktweit keine Verwendung; eine Übertragungsdatei enthält 1-n
  // Nachrichten desselben Typs, eine UTILMD-Übertragungsdatei genau eine UTILMD-Nachricht.
  // Die Prüfung braucht die ganze Datei — der Validator ruft sie bei der Prüfung einer
  // Datei auf, die Mehrfachansicht (validator.html) einmal für die Gesamtdatei.
  function dateiBefunde(parsed) {
    const segs = parsed.segmente || [];
    const out = [];
    const gruppen = segs.filter(s => s.tag === "UNG" || s.tag === "UNE").map(s => s.tag);
    if (gruppen.length)
      out.push(`Übertragungsdatei: ${[...new Set(gruppen)].join("/")} gefunden — die Segmente `
        + `UNG..UNE finden im deutschen Energiemarkt keine Verwendung (Allg. Festlegungen Kap. 2.9 und 5).`);
    const typen = segs.filter(s => s.tag === "UNH").map(s => ((s.elemente || [])[1] || [])[0] || "");
    const verschieden = [...new Set(typen.filter(Boolean))];
    if (verschieden.length > 1)
      out.push(`Übertragungsdatei mit verschiedenen Nachrichtentypen (${verschieden.join(", ")}) — `
        + `eine Übertragungsdatei enthält nur Nachrichten des gleichen Typs (Allg. Festlegungen Kap. 2.9).`);
    const utilmd = typen.filter(x => x === "UTILMD").length;
    if (utilmd > 1)
      out.push(`Übertragungsdatei mit ${utilmd} UTILMD-Nachrichten — eine UTILMD-Übertragungsdatei `
        + `enthält genau eine UTILMD-Nachricht; mehrere Vorgänge gehören als SG4 in eine Nachricht `
        + `(Allg. Festlegungen Kap. 2.9).`);
    return out;
  }

  // ---- Befundkennungen -------------------------------------------------------
  // Feste Kennung je Befundart, damit Befunde unabhängig vom Wortlaut referenzierbar
  // sind (Ticket, Rückfrage beim Marktpartner, Vergleich zweier Prüfläufe). Die
  // Meldungen bleiben Text; die Kennung ergibt sich aus diesem Katalog (erste
  // passende Zeile gewinnt, Reihenfolge ist deshalb wichtig). Kennungen werden nie
  // umnummeriert oder wiederverwendet — eine wegfallende Befundart bleibt als Lücke.
  //   R = Rahmen (UNA/UNB/UNH/UNT/UNZ, MP-ID)   M = MIG-Aufbau und Formate
  //   A = AHB (Segmente, Codes, Pflichtangaben) S = STS und Antwortcodes (EBD)
  //   C = Codelisten                             Z = Zeitangaben (DTM)
  const BEFUND_KATALOG = [
    ["R01", /^Unvollständiges Segment am Ende/,                "Segment ohne Endezeichen"],
    ["R02", /^UNA weicht vom Standard/,                        "UNA abweichend — seit 14.12.2026 nicht mehr gemeldet: andere Trennzeichen per UNA sind zulässig (AF Kap. 2.18 und 5)"],
    ["R03", /^UNB DE0001\/0002/,                               "Syntaxkennung/-version"],
    ["R04", /^MP-ID .*13-stellig/,                             "MP-ID nicht 13-stellig"],
    ["R05", /^MP-ID .*Prüfziffer/,                             "MP-ID Prüfziffer falsch"],
    ["R06", /^UNB: unübliche Codevergabestelle/,               "Codevergabestelle unüblich"],
    ["R07", /^UNB S004/,                                       "UNB Datum/Zeit"],
    ["R08", /^UNB DE0020/,                                     "Datenaustauschreferenz fehlt"],
    ["R09", /^Kein UNB-Segment/,                               "UNB fehlt"],
    ["R10", /^UNZ DE0036/,                                     "UNZ Nachrichtenzahl"],
    ["R11", /^UNZ DE0020/,                                     "UNZ Referenz"],
    ["R12", /^Kein UNZ-Segment/,                               "UNZ fehlt"],
    ["R13", /^UNH ohne abschließendes UNT/,                    "UNT fehlt"],
    ["R14", /^UNH-Kennung/,                                    "UNH-Kennung/Version"],
    ["R15", /^UNT DE0074/,                                     "UNT Segmentzahl"],
    ["R16", /^UNT DE0062/,                                     "UNT Referenz"],
    ["R17", /^NAD\+M[SR] .* ≠ UNB-/,                           "NAD+MS/MR ≠ UNB"],
    ["R18", /^NAD\+\w+: \d+× in der Nachricht/,                "NAD+MS/MR mehrfach"],
    ["R19", /^Übertragungsdatei: UN[GE]/,                      "UNG/UNE verwendet"],
    ["R20", /^Übertragungsdatei mit verschiedenen Nachrichtentypen/, "Nachrichtentypen gemischt"],
    ["R21", /^Übertragungsdatei mit \d+ UTILMD-Nachrichten/,    "mehrere UTILMD-Nachrichten"],
    ["R22", /^UNB DE0026 \(Anwendungsreferenz\)/,                "UNB-Anwendungsreferenz (DE0026) laut AHB der Prüf-ID"],
    ["R23", /^UNB DE0007 \(Codevergabestelle/,                    "UNB-Codevergabestelle (DE0007) laut AHB der Prüf-ID"],
    ["M01", /: Wert ".*" steht in Wiederholung \d+/,           "Wert in falscher Wiederholung"],
    ["M02", /: Wert ".*" steht an Komponente \d+/,             "Wert an falscher Komponente"],
    ["M03", /^NAD\+\w+: Element \d+ ist laut MIG/,             "NAD-Element nicht vorgesehen"],
    ["M04", /ist laut MIG bei diesem Qualifier nicht benutzt/, "NAD-Gruppe nicht benutzt"],
    ["M05", /übersteigt die im MIG vorgesehenen/,              "NAD zu viele Angaben"],
    ["M06", /— DE\d+ \(Komponente \d+\) ist laut MIG nicht/,   "NAD-Datenelement nicht benutzt"],
    ["M07", /Wiederholung 1 ist leer/,                         "NAD erste Wiederholung leer"],
    ["M08", /laut MIG "Nicht benutzt"/,                        "Datenelement nicht benutzt"],
    ["M09", /laut MIG ist an dieser Stelle nur 1 Wiederholung/, "Segment zu oft wiederholt"],
    ["S01", /Statusanlass-Gruppe\(n\) vor/,                    "STS zu viele Gruppen"],
    ["S02", /^STS\+.*steht in Element \d+, gehört laut MIG/,   "STS-Code im falschen Element"],
    ["S03", /^STS\+.*ist in Element \d+ .*nicht vorgesehen/,   "STS-Code nicht vorgesehen"],
    ["S04", /^Antwortcode .* nicht vorgesehen/,                "Antwortcode nicht im EBD"],
    ["S05", /^Antwortcode .* gehört im EBD/,                   "Antwortcode falscher Cluster"],
    ["C01", /^NAD DE3207/,                                     "Ländercode unbekannt"],
    ["C02", /^DE7140 fehlt/,                                   "DE7140 fehlt"],
    ["C03", /OBIS-Kennzahl nicht in der Codeliste/,            "OBIS-Kennzahl unbekannt"],
    ["C04", /^DE7140 ".*": nicht in den hinterlegten/,         "Code nicht in Codelisten"],
    ["C05", /Artikel-ID nicht in der Codeliste/,               "Artikel-ID unbekannt"],
    ["C06", /Codeliste der Verwendungszwecke/,                 "Verwendungszweck unbekannt"],
    ["A01", /nicht in der Prüf-ID-Tabelle, belegt durch/,      "AHB-Ergänzung (Hinweis)"],
    ["A02", /sieht der AHB der Prüf-ID .* dieses Segment nicht vor/, "Segment unter falscher SEQ"],
    ["A03", /: Qualifier ist im AHB der Prüf-ID .* nicht vorgesehen/, "Qualifier nicht vorgesehen"],
    ["A04", /^Segment \w+ ist im AHB der Prüf-ID .* nicht vorgesehen/, "Segment nicht vorgesehen"],
    ["A05", /^RFF\+Z13: Prüf-ID/,                              "Prüf-ID abweichend"],
    ["A06", /: laut AHB zulässig sind/,                        "Code laut AHB unzulässig"],
    ["A07", /Pflichtangabe DE\d+.* fehlt/,                     "Pflicht-Datenelement fehlt"],
    ["A11", /die Segmentgruppe SG\d+ fehlt vollständig/,      "Muss-Segmentgruppe fehlt"],
    ["A12", /^RFF\+\w+ steht (vor dem ersten|nach) ERC .* nur in SG\d vorgesehen/, "APERAK-Referenz in falscher Segmentgruppe (SG2 vor dem ersten ERC, SG5 danach)"],
    ["A13", /: laut AHB nur bei ERC\+Z16 vorgesehen/,          "APERAK RFF+Z08 ohne ERC Z16 (AHB [8])"],
    ["A14", /^ERC \w+: Pflichtreferenz SG5 RFF\+\w+ fehlt/,    "APERAK-Pflichtreferenz im Fehlerblock fehlt (SG5 RFF+ACW/RFF+AGO)"],
    ["A08", /— Bedingung erfüllt \(/,                          "Muss-Segment fehlt (Bedingung erfüllt)"],
    ["A09", /— bedingtes Muss|Pflicht nicht entscheidbar/,     "Bedingtes Muss-Segment"],
    ["Z01", /^DTM: Wert .* passt nicht zum Formatcode/,        "DTM-Wert passt nicht zum Format"],
    ["Z02", /^DTM: Format 303 verlangt/,                       "DTM ohne UTC-Suffix"],
    ["Z03", /\[UB[123]\]/,                                     "Tagesgrenze verletzt"],
    ["Z04", /Wert muss identisch mit DTM/,                     "DTM abweichend vom Bezugsdatum"],
    ["M10", /^DE\d+ ".*": /,                                   "Datenelement-Format (MIG)"],
  ];
  // Kennung und Kurztitel zu einem Befundtext. Fehlende Muss-Segmente (Liste
  // fehlendeMuss) haben keinen eigenen Satzbau — dafür art = "fehlendeMuss".
  function befundId(text, art) {
    // Nur den Anfang klassifizieren: Befundtexte enthalten Werte aus der geprüften Datei,
    // die Muster mit „.*“ liefen auf sehr langen Texten quadratisch (Sicherheitsaudit 3,
    // ASEC-06). Alle Satzbausteine stehen in den ersten Zeichen.
    text = String(text || "").slice(0, 2000);
    if (art === "fehlendeMuss" && !/— Bedingung erfüllt \(|fehlt vollständig/.test(text))
      return { id: "EG-A10", titel: "Muss-Segment fehlt" };
    for (const [id, re, titel] of BEFUND_KATALOG)
      if (re.test(text)) return { id: "EG-" + id, titel };
    return { id: "EG-X00", titel: "sonstiger Befund" };
  }
  // Alle Befunde eines Prüfergebnisses als flache Liste — Grundlage für Anzeige der
  // Kennung und den Export (CSV/JSON). stufe: Fehler | Hinweis | Warnung.
  function befundListe(res) {
    const out = [];
    const add = (stufe, text, z, art) => {
      const k = befundId(text, art);
      out.push({ id: k.id, titel: k.titel, stufe, segment: z ? z.index + 1 : null,
                 roh: z ? z.raw : "", text });
    };
    (res.global.meldungen || []).forEach(m => add("Fehler", m, null));
    (res.zeilen || []).forEach(z => {
      (z.meldungen || []).forEach(m => add("Fehler", m, z));
      (z.hinweise || []).forEach(m => add("Hinweis", m, z));
    });
    (res.fehlendeMuss || []).forEach(m => add("Fehler", m, null, "fehlendeMuss"));
    (res.bedingteMuss || []).forEach(m => add("Warnung", m, null, "bedingteMuss"));
    (res.global.hinweise || []).forEach(m => add("Hinweis", m, null));
    return out;
  }

  // ---- Kernvalidierung -----------------------------------------------------
  // kontext: { meta, pruefi, stand, format, unhSoll, migFormat, ebd, codelisten,
  //            afRegeln, gs1Pruefziffer }
  function validiere(parsed, ctx) {
    const zeilen = parsed.segmente.map((s, i) => ({
      index: i, raw: s.raw, tag: s.tag, meldungen: [], hinweise: [] }));
    const F = (i, txt) => zeilen[i].meldungen.push(txt);
    const H = (i, txt) => zeilen[i].hinweise.push(txt);
    const global_ = { meldungen: [], hinweise: [] };
    parsed.fehler.forEach(f => global_.meldungen.push(f));

    const segs = parsed.segmente;
    const cl = ctx.codelisten || {};
    const mig = ctx.migFormat || { felder: {}, maxWdh: {} };
    const af = ctx.afRegeln || null;

    // ---- Rahmen: UNA/UNB/UNZ ----------------------------------------------
    const iUNB = segs.findIndex(s => s.tag === "UNB");
    const iUNZ = segs.findIndex(s => s.tag === "UNZ");
    let unbRef = "", mpAbs = "", mpEmp = "";
    // Sparte des Empfängers für [UB3] („Tagesgrenze nach Sparte des Empfängers"):
    // Codevergabestelle im UNB (500 BDEW → Strom, 502 DVGW → Gas); ersatzweise
    // NAD+MR DE3055 (293 → Strom, 332 → Gas). Sonst unbekannt.
    let sparteEmpfaenger = null;
    // Eine UNA mit anderen Trennzeichen ist zulässig (AF 6.1d, Kap. 5: „um den Empfänger
    // … darüber zu unterrichten, dass andere Trennzeichen als die Standardtrennzeichen
    // benutzt werden“; Kap. 2.18) — kein Befund mehr (bis 14.12.2026 Hinweis EG-R02).
    if (iUNB >= 0) {
      const unb = segs[iUNB];
      const syntax = wert(unb, 0, 0), sver = wert(unb, 0, 1);
      if (af && (syntax !== af.zeichensatz.syntaxKennung || sver !== af.zeichensatz.syntaxVersion))
        F(iUNB, `UNB DE0001/0002: erwartet ${af.zeichensatz.syntaxKennung}:${af.zeichensatz.syntaxVersion}, gefunden ${syntax}:${sver}`);
      mpAbs = wert(unb, 1, 0); mpEmp = wert(unb, 2, 0);
      sparteEmpfaenger = { "500": "Strom", "502": "Gas" }[wert(unb, 2, 1)] || null;
      for (const [wer, mp, el] of [["Absender", mpAbs, 1], ["Empfänger", mpEmp, 2]]) {
        if (!/^\d{13}$/.test(mp)) F(iUNB, `MP-ID ${wer} "${mp}": MP-IDs sind 13-stellig numerisch (Allg. Festlegungen Kap. 2.13).`);
        else if (mp.startsWith("4") && ctx.gs1Pruefziffer && ctx.gs1Pruefziffer(mp.slice(0, 12)) !== mp[12])
          F(iUNB, `MP-ID ${wer} "${mp}": GS1/GLN-Prüfziffer falsch (erwartet ${ctx.gs1Pruefziffer(mp.slice(0, 12))}).`);
        const q = wert(unb, el, 1);
        if (q && !["14", "500", "502"].includes(q)) H(iUNB, `UNB: unübliche Codevergabestelle "${q}" für ${wer} (14=GS1, 500=BDEW, 502=DVGW).`);
      }
      const dat = wert(unb, 3, 0), zeit = wert(unb, 3, 1);
      if (!/^\d{6}$/.test(dat) || !/^\d{4}$/.test(zeit)) F(iUNB, `UNB S004: Datum/Zeit erwartet als JJMMTT:HHMM, gefunden "${dat}:${zeit}"`);
      unbRef = wert(unb, 4, 0);
      if (!unbRef) F(iUNB, "UNB DE0020: Datenaustauschreferenz fehlt.");
      // UNB-Angaben der Prüf-ID (AHB MSCONS führt den UNB je Anwendungsfall: Anwendungs-
      // referenz DE0026 TL/EM/VL, Codevergabestelle DE0007 je Sparte), 18.12.2026.
      const unbInst = ctx.meta && (ctx.meta.instanzen || []).find(x => x.seg === "UNB");
      if (unbInst) {
        const d26 = unbInst.des.find(d => d.de === "0026");
        const c26 = d26 ? echteCodes(d26) : [];
        const v26 = wert(unb, 6, 0);
        if (c26.length && !v26)
          F(iUNB, `UNB DE0026 (Anwendungsreferenz) fehlt — laut AHB der Prüf-ID ${ctx.pruefi}: ${c26.join(", ")}.`);
        else if (c26.length && c26.indexOf(v26) < 0)
          F(iUNB, `UNB DE0026 (Anwendungsreferenz) "${v26}": laut AHB der Prüf-ID ${ctx.pruefi} zulässig sind ${c26.join(", ")}.`);
        const d07 = unbInst.des.filter(d => d.de === "0007");
        [["Absender", 1], ["Empfänger", 2]].forEach(([wer, el], k) => {
          const c07 = d07[k] ? echteCodes(d07[k]) : [];
          const q = wert(unb, el, 1);
          if (q && c07.length && c07.indexOf(q) < 0)
            F(iUNB, `UNB DE0007 (Codevergabestelle ${wer}) "${q}": laut AHB der Prüf-ID ${ctx.pruefi} zulässig sind ${c07.join(", ")}.`);
        });
      }
    } else {
      global_.meldungen.push("Kein UNB-Segment (Nutzdaten-Kopf) gefunden.");
    }
    if (iUNZ >= 0) {
      const unz = segs[iUNZ];
      const anzahl = Number(wert(unz, 0, 0));
      const nachrichten = segs.filter(s => s.tag === "UNH").length;
      if (anzahl !== nachrichten) F(iUNZ, `UNZ DE0036: ${anzahl} gemeldet, aber ${nachrichten} Nachricht(en) (UNH) enthalten.`);
      if (unbRef && wert(unz, 1, 0) !== unbRef) F(iUNZ, `UNZ DE0020 "${wert(unz, 1, 0)}" ≠ UNB-Referenz "${unbRef}".`);
    } else if (iUNB >= 0) {
      global_.meldungen.push("Kein UNZ-Segment (Nutzdaten-Ende) gefunden.");
    }

    // ---- Nachrichten (UNH..UNT) -------------------------------------------
    const nachrichten = [];
    let start = -1;
    segs.forEach((s, i) => {
      if (s.tag === "UNH") start = i;
      if (s.tag === "UNT" && start >= 0) { nachrichten.push([start, i]); start = -1; }
    });
    if (start >= 0) { global_.meldungen.push("UNH ohne abschließendes UNT."); nachrichten.push([start, segs.length - 1]); }
    dateiBefunde(parsed).forEach(m => global_.meldungen.push(m));

    if (!sparteEmpfaenger) {
      const nadMr = segs.find(s => s.tag === "NAD" && wert(s, 0, 0) === "MR");
      sparteEmpfaenger = nadMr ? ({ "293": "Strom", "332": "Gas" }[wert(nadMr, 1, 2)] || null) : null;
    }
    const fehlendeMuss = [];
    const bedingteMuss = [];
    for (const [a, b] of nachrichten) {
      validiereNachricht(a, b);
    }

    function deWert(seg, de) {
      const pos = (DECODER[seg.tag] || {})[de];
      if (!pos) return null;   // Position unbekannt -> nicht prüfbar
      return wert(seg, pos[0], pos[1]);
    }
    // Wert eines Datenelements der Formular-Meta: mit Stellenangabe (pos/sub, gesetzt bei
    // wiederholten DE wie PIA DE7143 ×4, FTX DE4440 ×n, CAV DE7110 ×2) genau an dieser
    // Stelle, sonst über den Decoder (erstes Vorkommen).
    function deWertE(seg, deE) {
      return deE.pos != null ? wert(seg, deE.pos, deE.sub || 0) : deWert(seg, deE.de);
    }

    // Leere Erstwiederholung vor belegten Folgekomponenten. Mehrere
    // Datenelementgruppen führen dasselbe DE in Wiederholungen (Allg.
    // Festlegungen Kap. 2.17 und 6.10: C058 DE3124 bis 5-mal, C080 DE3036,
    // C059 DE3042 bis 4-mal, FTX C108 DE4440); im MIG trägt die 1. Wiederholung
    // den Status M, sobald die Gruppe genutzt wird, und laut Kap. 6.10 wird die
    // Information ab der 1. Wiederholung geführt. Ein Wert in einer späteren
    // Wiederholung bei LEERER erster (NAD+Z63++:LADEN — Zusatzinformation in
    // Wiederholung 2, Wiederholung 1 leer) verletzt genau das und wird als
    // Fehler gemeldet — die spätere Position selbst ist vorgesehen, gemeldet
    // wird die leere Muss-Erstwiederholung.
    //
    // Lücken NACH belegter 1. Wiederholung bleiben unbeanstandet — bei der
    // Straße (C059) sind sie der Normalfall, denn die Wiederholungen tragen dort
    // feste Bedeutungen (1/2 Straßenname, 3 Hausnummer, 4 Ortsteil; AF 2.17).
    // Bekannte eigenständige Folgepositionen (NAD DE3055, CTA DE3412,
    // STS-Gruppen …) bleiben ebenfalls unberührt.
    function pruefeKomponenten(i, seg) {
      const dec = DECODER[seg.tag];
      if (!dec) return;
      const posDe = {};
      for (const de of Object.keys(dec)) posDe[dec[de][0] + ":" + (dec[de][1] || 0)] = de;
      seg.elemente.forEach((el, e) => {
        const deErste = posDe[e + ":0"];
        if (!deErste) return;                          // erste Komponente hier unbekannt
        if (((el[0] || "") + "").replace(/\?(.)/g, "$1").trim()) return;   // belegt -> Aufbau in Ordnung
        const wdh = WIEDERHOLUNGS_DE[seg.tag + ":" + e];
        const zusatz = KOMP_ZUSATZ[seg.tag + ":" + e] || [];
        for (let k = 1; k < el.length; k++) {
          if (posDe[e + ":" + k]) continue;            // eigenständige bekannte Folgeposition
          if (zusatz.includes(k)) continue;            // bekannte Composite-Wiederholung (z. B. 2. DE7110 im CAV)
          const v = ((el[k] || "") + "").replace(/\?(.)/g, "$1").trim();
          if (!v) continue;
          if (wdh) {
            F(i, `${seg.tag} DE${wdh.de} (${wdh.was}): Wert "${v}" steht in Wiederholung ${k + 1}, `
               + `Wiederholung 1 ist leer — laut MIG ist die 1. Wiederholung Muss, sobald die Gruppe `
               + `${wdh.gruppe} genutzt wird; die Allg. Festlegungen (Kap. 2.17, 6.10) führen die `
               + `Information ab der 1. Wiederholung.`);
          } else {
            F(i, `${seg.tag}: Wert "${v}" steht an Komponente ${k + 1} von Element ${e + 1}, `
               + `während das führende DE${deErste} leer ist — im hinterlegten MIG-Auszug ist dort `
               + `kein benutztes Datenelement beschrieben; Aufbau prüfen.`);
          }
        }
      });
    }

    // Qualifierabhängiger NAD-Aufbau laut MIG-Segmentlayout (ctx.nadAufbau aus
    // _engine/daten/nad-aufbau.js): Die Belegung der Datenelementgruppen hängt am
    // Qualifier DE3035 — bei der Marktlokationsanschrift ist C058 benutzt und
    // C080 „Nicht benutzt", bei den Kunden-Segmenten umgekehrt. Geprüft wird je
    // belegtem Element: ist die Gruppe bei diesem Qualifier benutzt, bleibt die
    // Zahl der Wiederholungen im Rahmen, ist keine „N"-Position belegt, und trägt
    // die Muss-Erstwiederholung einen Wert, sobald die Gruppe genutzt wird
    // (Allg. Festlegungen Kap. 2.17/6.10). Liefert true, wenn der Qualifier
    // bekannt war — die generische Komponentenprüfung entfällt dann für das NAD.
    function pruefeNadAufbau(i, seg) {
      const aufbau = ctx.nadAufbau;
      if (!aufbau) return false;
      const q = deWert(seg, "3035");
      const regeln = q && aufbau[q];
      if (!regeln) return false;
      seg.elemente.forEach((el, e) => {
        if (e === 0) return;   // Qualifier selbst
        const werte = el.map(x => String(x == null ? "" : x).replace(/\?(.)/g, "$1").trim());
        if (!werte.some(Boolean)) return;
        const r = regeln[String(e)];
        const name = r ? (r.name || r.gruppe) : "";
        if (!r) {
          F(i, `NAD+${q}: Element ${e + 1} ist laut MIG bei diesem Qualifier nicht vorgesehen.`);
          return;
        }
        if (r.wdh.every(w => w.st === "N")) {
          F(i, `NAD+${q}: ${name} (${r.gruppe}) ist laut MIG bei diesem Qualifier nicht benutzt.`);
          return;
        }
        werte.forEach((v, k) => {
          if (!v) return;
          const w = r.wdh[k];
          if (!w) F(i, `NAD+${q}: ${name} — Komponente ${k + 1} übersteigt die im MIG vorgesehenen ${r.wdh.length} Angaben.`);
          else if (w.st === "N") F(i, `NAD+${q}: ${name} — DE${w.de} (Komponente ${k + 1}) ist laut MIG nicht benutzt.`);
        });
        const w0 = r.wdh[0];
        if (w0 && w0.st === "M" && !werte[0]) {
          const belegtAb = werte.findIndex(Boolean);
          F(i, `NAD+${q} DE${w0.de} (${name}): Wiederholung 1 ist leer, obwohl die Gruppe ${r.gruppe} `
             + `genutzt wird (belegt: "${werte[belegtAb]}" in Wiederholung ${belegtAb + 1}) — laut MIG `
             + `ist die 1. Wiederholung Muss; die Allg. Festlegungen (Kap. 2.17, 6.10) führen die `
             + `Information ab der 1. Wiederholung.`);
        }
      });
      return true;
    }

    // Feldformat laut MIG: zuerst je Qualifier des Segments (felderQ, z. B. LOC+Z16
    // DE3225 n11, LOC+Z18 an11), sonst das je Segment zusammengefasste Format.
    function migFeld(seg, de) {
      const qde = QUAL_DE[seg.tag];
      const q = qde ? deWert(seg, qde) : "";
      const jeQ = q && mig.felderQ && mig.felderQ[`${seg.tag} ${q} ${de}`];
      return jeQ || mig.felder[`${seg.tag} ${de}`];
    }

    function pruefeMig(i, seg) {
      const nadGeprueft = seg.tag === "NAD" && pruefeNadAufbau(i, seg);
      if (!nadGeprueft) pruefeKomponenten(i, seg);
      const dec = DECODER[seg.tag];
      if (!dec) return;
      for (const de of Object.keys(dec)) {
        const v = deWert(seg, de);
        if (!v) continue;
        const eintrag = migFeld(seg, de);
        if (!eintrag) continue;
        if (eintrag.st === "N") { F(i, `DE${de} "${v}": laut MIG "Nicht benutzt".`); continue; }
        // STS DE9012 trägt je Statuskategorie Unterschiedliches: in STS+E01 die
        // Zeitraum-ID, in STS+Z35 die ID der betroffenen Lokation. Das MIG-Feldformat
        // gilt je Segment, nicht je Kategorie — deshalb greift die Formatprüfung nur,
        // wo das Feld überhaupt vorgesehen ist.
        if (seg.tag === "STS" && de === "9012" && ["E01", "Z35"].indexOf(deWert(seg, "9015")) < 0) continue;
        const chk = formatOk(eintrag.fmt, v, (parsed.servicezeichen || {}).dez);
        if (!chk.ok) F(i, `DE${de} "${v}": ${chk.grund}.`);
      }
    }

    // inst: die zugeordnete AHB-Instanz (falls bekannt) — Regeln, die nur gelten, wo das
    // AHB das Datenelement überhaupt führt, fragen sie ab.
    function pruefeCodelisten(i, seg, inst) {
      const land = seg.tag === "NAD" ? deWert(seg, "3207") : "";
      if (land && cl.laendercodes && !(land in cl.laendercodes.codes))
        F(i, `NAD DE3207 "${land}": kein Code der Codeliste europäischer Ländercodes.`);
      if (seg.tag === "PIA" || seg.tag === "LIN") {
        const v = deWert(seg, "7140");
        const liste = deWert(seg, "7143");
        // C212 ist eine Wertepaar-Gruppe: DE7143 benennt NUR die Art der Kennzahl
        // (z. B. "SRW" = OBIS-Kennzahl, Standardqualifier dieses Generators für
        // PIA+5, siehe ahb-form-engine.js) — ohne DE7140 fehlt die Kennzahl selbst.
        // Ein Segment wie "PIA+5+:SRW" (Komponente 1 leer, Komponente 2 belegt)
        // ist deshalb unvollständig, auch wenn keine der übrigen, wertabhängigen
        // Prüfungen unten greift (die laufen nur, wenn v belegt ist).
        // Nur, wenn das AHB der Prüf-ID DE7140 an dieser Stelle führt (Abgleich mit
        // Marktnachrichten 14.12.2026: UTILMD 55073 „PIA+Z01+:Z04“ — dort sieht das AHB
        // nur DE4347 und DE7143 vor; die Meldung war ein Fehlalarm).
        const ahbOhne7140 = inst && Array.isArray(inst.des) && !inst.des.some(d => d.de === "7140");
        if (!v && liste && !ahbOhne7140)
          F(i, `DE7140 fehlt, obwohl DE7143 "${liste}"${liste === "SRW" ? " (OBIS-Kennzahl)" : ""} `
            + `eine Kennzahlart angibt — die Kennzahl/Artikelnummer selbst (C212) ist Bestandteil `
            + `derselben Gruppe und muss mit angegeben werden.`);
        if (v) {
          if (OBIS_RE.test(v)) {
            if (cl.obis && !obisBekannt(v, cl.obis.codes))
              H(i, `DE7140 "${v}": OBIS-Kennzahl nicht in der Codeliste 2.5c (ggf. gerätespezifisch zulässig).`);
          } else if (ARTNR_RE.test(v)) {
            const bekannt = (cl.artikelnummern && v in cl.artikelnummern.codes) ||
              (cl["konfigurationen_" + ctx.stand] && cl["konfigurationen_" + ctx.stand].codes.includes(v)) ||
              (cl.lokationsbuendel && cl.lokationsbuendel.codes.includes(v));
            // Die hinterlegte Codeliste ist ein Auszug; eine formal gültige Nummer wird
            // deshalb nicht als Fehler, sondern als Hinweis geführt.
            if (!bekannt) H(i, `DE7140 "${v}": nicht in den hinterlegten Codelisten `
              + `(Artikelnummern/Konfigurationen/Lokationsbündel) — Auszug, bitte fachlich prüfen.`);
          } else if (ARTID_RE.test(v)) {
            if (cl.artikelIds && !(v in cl.artikelIds.codes))
              F(i, `DE7140 "${v}": Artikel-ID nicht in der Codeliste der Artikelnummern und Artikel-ID 5.6.`);
          }
          if (liste === "Z16" && cl.verwendungszwecke && !(v in cl.verwendungszwecke.codes))
            F(i, `DE7140 "${v}": kein Code der Codeliste der Verwendungszwecke (DE7143=Z16).`);
        }
      }
    }

    // STS: Sitzt jeder Code in der richtigen Wiederholung der Gruppe C556?
    // Das MIG führt für UTILMD Strom drei Wiederholungen mit DE 9013:
    //   STS+7++<Transaktionsgrund>+<Ergänzung>+<Ergänzung befristetes Lieferende>
    // Ein Code an falscher Stelle (etwa STS+7++ZW4') ist ein Aufbaufehler, den die
    // reine Codelistenprüfung nicht sieht, weil alle drei dasselbe DE benennen.
    function pruefeSts(i, seg) {
      const struktur = ctx.stsStruktur;
      if (!struktur || !struktur.segmente || !struktur.segmente.length) return;
      const q = deWert(seg, "9015");
      if (!q) return;
      // Wiederholungen der Gruppe C556 je MIG-Segment: [{codes:{...}, name}]
      const wiederholungen = seg => {
        const out = [];
        let element = 0;
        (seg.komposita || []).forEach(k => {
          const de9013 = (k.des || []).find(d => d.de === "9013");
          if (element >= 2 && de9013) out.push({ name: de9013.name || "", codes: de9013.codes || {} });
          element++;
        });
        return out;
      };
      const kandidaten = struktur.segmente.filter(s => {
        const k9015 = (((s.komposita || [])[0] || {}).des || []).find(d => d.de === "9015");
        const codes = k9015 ? Object.keys(k9015.codes || {}) : [];
        return !codes.length || codes.indexOf(q) >= 0;
      }).map(wiederholungen).filter(w => w.length);
      if (!kandidaten.length) return;
      const maxWdh = Math.max.apply(null, kandidaten.map(w => w.length));
      for (let el = 2; el < seg.elemente.length; el++) {
        const v = (seg.elemente[el][0] || "").trim();
        if (!v) continue;
        const r = el - 2;
        if (r >= maxWdh) {
          F(i, `STS+${q}: Element ${el + 1} ("${v}") — das MIG sieht hier nur ${maxWdh} Statusanlass-Gruppe(n) vor.`);
          continue;
        }
        // zulässig, wenn irgendein Kandidat den Code an dieser Wiederholung führt
        // oder dort gar keine Codeliste hat (freier Antwortcode des EBD)
        const passt = kandidaten.some(w => !w[r] || !Object.keys(w[r].codes).length || (v in w[r].codes));
        if (passt) continue;
        // Verweist die Gruppe in DE1131 auf eine Codeliste bzw. ein EBD („Z66:S_0057"),
        // gilt dessen Codeliste: Das MIG nennt bei STS+Z10 nur Beispielcodes
        // (E17/ZI1/ZI2), S_0057 führt Z66 „MSB-Scheitermeldung liegt vor"
        // (Referenzlauf conuti 05.12.2026, IFTSTA 21011).
        if (codeInReferenzliste(v, (seg.elemente[el][1] || "").trim())) continue;
        const richtig = [];
        kandidaten.forEach(w => w.forEach((eintrag, j) => {
          if (j !== r && (v in eintrag.codes)) richtig.push({ el: j + 3, name: eintrag.name });
        }));
        if (richtig.length)
          F(i, `STS+${q}: Code "${v}" steht in Element ${el + 1}, gehört laut MIG aber als `
             + `${richtig[0].name || "Statusanlass"} in Element ${richtig[0].el}.`);
        else
          F(i, `STS+${q}: Code "${v}" ist in Element ${el + 1} (${(kandidaten[0][r] || {}).name || "Statusanlass"}) nicht vorgesehen.`);
      }
    }

    function codeInReferenzliste(code, ref) {
      if (!ctx.ebd || !ref) return false;
      let e = ctx.ebd[ref];
      if (e && e.alias) e = ctx.ebd[e.alias];
      return !!(e && e.codes && Object.prototype.hasOwnProperty.call(e.codes, code));
    }

    function pruefeEbd(i, seg, inst) {
      // STS/AJT: Antwortcode gegen den im Segment referenzierten EBD (DE1131 E_xxxx)
      if (!ctx.ebd) return;
      const eRef = deWert(seg, "1131");
      if (!eRef || !/^E_\d{4}$/.test(eRef)) return;
      let e = ctx.ebd[eRef];
      if (e && e.alias) e = ctx.ebd[e.alias];
      if (!e || !Object.keys(e.codes).length) return;
      const antwort = seg.tag === "STS" ? deWert(seg, "9013") : deWert(seg, "4465");
      if (!antwort) return;
      if (!(antwort in e.codes) && !("A**" in e.codes)) {
        F(i, `Antwortcode "${antwort}" ist im EBD ${eRef} (${e.titel || ""}) nicht vorgesehen. Zulässig: ${Object.keys(e.codes).join(", ")}.`);
        return;
      }
      // Cluster abgleichen: Eine Bestätigung darf keinen Ablehnungscode tragen und
      // umgekehrt. Das Cluster steht im EBD am Code, die Art der Nachricht im AHB
      // bzw. in der Prozess-Meta (ctx.cluster: „Zustimmung" / „Ablehnung").
      const eintrag = e.codes[antwort];
      const clusterCode = eintrag && eintrag.cluster;
      if (ctx.cluster && clusterCode && clusterCode !== ctx.cluster) {
        const passend = Object.keys(e.codes).filter(c => (e.codes[c] || {}).cluster === ctx.cluster);
        F(i, `Antwortcode "${antwort}" gehört im EBD ${eRef} zum Cluster ${clusterCode}, `
           + `die Nachricht ist eine ${ctx.cluster === "Zustimmung" ? "Bestätigung" : "Ablehnung"}. `
           + `Zulässig: ${passend.join(", ") || "—"}.`);
      }
    }

    function validiereNachricht(a, b) {
      const unh = segs[a];
      const kennung = [0, 1, 2, 3, 4].map(k => wert(unh, 1, k)).join(":");
      if (ctx.unhSoll && kennung !== ctx.unhSoll)
        F(a, `UNH-Kennung "${kennung}" ≠ erwartet "${ctx.unhSoll}" (${ctx.format} ${ctx.stand}).`);
      // UNT-Kontrolle
      const unt = segs[b].tag === "UNT" ? segs[b] : null;
      if (unt) {
        const n = Number(wert(unt, 0, 0));
        if (n !== b - a + 1) F(b, `UNT DE0074: ${n} gemeldet, tatsächlich ${b - a + 1} Segmente (UNH bis UNT).`);
        if (wert(unt, 1, 0) !== wert(unh, 0, 0)) F(b, `UNT DE0062 "${wert(unt, 1, 0)}" ≠ UNH-Referenz "${wert(unh, 0, 0)}".`);
      }
      if (!ctx.meta || !ctx.meta.instanzen) {
        for (let i = a; i <= b; i++) { pruefeMig(i, segs[i]); pruefeCodelisten(i, segs[i]); }
        return;
      }

      const instanzen = ctx.meta.instanzen;
      const matchZahl = new Array(instanzen.length).fill(0);
      // Vorgang je Treffer (UTILMD: jedes SG4 IDE beginnt einen Vorgang; 0 = Kopf).
      // Die Ketten-Aktivierung wertet damit je Vorgang aus (Audit G4, 07.12.2026).
      const matchVorgang = instanzen.map(() => new Set());
      let vorgangNr = 0;
      let cursor = 0;
      // SEQ-Block (UTILMD: SG8 SEQ mit den Untergruppen SG9/SG10). Die Instanzen der
      // Formularstruktur stehen in AHB-Reihenfolge: Auf eine SG8-SEQ folgen ihre
      // SG8-Segmente (RFF, PIA …) und die SG9/SG10-Segmente bis zur nächsten SEQ.
      // Ein CCI/CAV/QTY einer SG9/SG10 gehört zu der SEQ, unter der es steht. Ohne
      // diese Bindung ordnete der Validator ein „CCI+++ZA8" unter SEQ+Z27 der
      // gleichnamigen Instanz einer ANDEREN SEQ zu und meldete dort fehlende
      // Pflichtangaben, statt zu sagen, dass der AHB das Segment unter SEQ+Z27
      // nicht (mehr) führt (conuti 55043/55168/55169, AHB S2.2 Änd-ID 27313).
      const SEQ_KINDER = ohneProto({ SG9: 1, SG10: 1 });
      let seqBlock = null;   // { start, ende, label }
      function seqBlockAb(idx, seg) {
        let ende = idx + 1;
        while (ende < instanzen.length && instanzen[ende].seg !== "SEQ"
               && (instanzen[ende].sg === "SG8" || SEQ_KINDER[instanzen[ende].sg])) ende++;
        return { start: idx, ende, label: `SEQ+${qualWert(seg)}`
                 + (instanzen[idx].section ? ` (${instanzen[idx].section})` : "") };
      }
      let ausserhalbBlock = false;

      function qualWert(seg) {
        const de = QUAL_DE[seg.tag];
        return de ? deWert(seg, de) : null;
      }
      function konflikte(seg, inst) {
        // Anzahl der DE-Werte, die den Codelisten der Instanz widersprechen
        let n = 0;
        for (const deE of inst.des) {
          const codes = echteCodes(deE);
          if (!codes.length) continue;
          if (seg.tag === "RFF" && deE.de === "1154") continue;
          if (seg.tag === "STS" && deE.de === "9013") continue;
          const v = deWertE(seg, deE);
          if (v && !codes.includes(v)) n++;
        }
        return n;
      }
      // SEQ-gebunden: die Nicht-SEQ-Segmente der SG8 (RFF, PIA …) und die SG9/SG10 —
      // sie gehören zu der SEQ, unter der sie stehen.
      const seqGebunden = k => SEQ_KINDER[instanzen[k].sg]
        || (instanzen[k].sg === "SG8" && instanzen[k].seg !== "SEQ");
      function instKandidaten(seg) {
        const q = qualWert(seg);
        let alle = [];
        instanzen.forEach((inst, idx) => {
          if (inst.seg !== seg.tag) return;
          const qde = QUAL_DE[seg.tag];
          if (qde && q) {
            const deE = inst.des.find(d => d.de === qde);
            const codes = deE ? echteCodes(deE) : [];
            if (codes.length && !codes.includes(q)) return;
          }
          alle.push(idx);
        });
        ausserhalbBlock = false;
        // Gemischte Kandidaten (z. B. RFF+Z19 als SG8-Segment unter SEQ+Z03 UND als
        // SG12-Segment unter NAD+Z03): SEQ-gebundene Instanzen einer ANDEREN SEQ
        // scheiden aus. Sonst hielt ein verwaistes SG12-RFF den Block der fehlenden
        // SEQ+Z03 für vorhanden und es folgten Meldungen zu deren SG10-Gruppen
        // (Audit W4, 07.12.2026).
        if (seqBlock && alle.some(seqGebunden) && !alle.every(seqGebunden)) {
          const rest = alle.filter(k => !seqGebunden(k) || (k > seqBlock.start && k < seqBlock.ende));
          if (rest.length) alle = rest;
        }
        if (seqBlock && alle.length && alle.every(seqGebunden)) {
          const imBlock = alle.filter(k => k > seqBlock.start && k < seqBlock.ende);
          // Außerhalb des Blocks, wenn im Block keine Instanz passt — weder dem Ort
          // nach noch (bei mehreren Kandidaten) widerspruchsfrei in den Codes, während
          // eine Instanz einer anderen SEQ widerspruchsfrei passen würde.
          // Codetreffer: ein belegter Wert steht in der Codeliste der Instanz. Eine
          // Instanz ohne Codeliste (z. B. CCI „Zählzeitdefinition", DE7037 frei)
          // widerspricht „CCI+++ZA8" nicht, trifft es aber auch nicht.
          const frei = k => konflikte(seg, instanzen[k]) === 0;
          const trifft = k => instanzen[k].des.some(d => {
            const c = echteCodes(d), v = deWert(seg, d.de);
            return c.length && v && c.includes(v);
          });
          // Eine Instanz ohne Codetreffer passt trotzdem, wenn sie keinen Qualifier
          // verlangt, den das Segment nicht hat (Referenzprofil unter SEQ+Z38: DE7059
          // ohne Codeliste, „CCI+Z05'" passt). Verlangt sie einen (Zählzeitdefinition:
          // DE7059 Z39/Z41) und fehlt er, passt sie nicht.
          const q = qualWert(seg), qde = QUAL_DE[seg.tag];
          const passt = k => frei(k) && (trifft(k) || !(q === "" && qde
            && echteCodes(instanzen[k].des.find(d => d.de === qde) || { codes: [] }).length));
          const aussen = alle.filter(k => imBlock.indexOf(k) < 0 && frei(k));
          if (!imBlock.length
              || (!imBlock.some(frei) && aussen.length)
              || (!imBlock.some(passt) && aussen.some(trifft))) {
            ausserhalbBlock = true; return [];
          }
          alle.length = 0; imBlock.forEach(k => alle.push(k));
        }
        // konfliktfreie Instanzen bevorzugen (z.B. CCI ohne Qualifier: die
        // Instanz wählen, deren DE7037-Codeliste den Wert enthält). Unter den
        // konfliktfreien zusätzlich die mit den meisten POSITIVEN Codetreffern
        // voranstellen: „CCI+++ZB3" gehört zur Instanz, deren DE7037-Codeliste
        // ZB3 führt — nicht zu einer Instanz, die mangels belegter Werte bloß
        // keinen Widerspruch hat (belegt an UTILMD 55639, Leistungskurve Z53).
        const frei = alle.filter(idx => konflikte(seg, instanzen[idx]) === 0);
        const basis = frei.length ? frei : alle;
        const treffer = idx => {
          let n = 0;
          for (const deE of instanzen[idx].des) {
            const codes = echteCodes(deE);
            if (!codes.length) continue;
            const v = deWert(seg, deE.de);
            if (v && codes.includes(v)) n++;
          }
          return n;
        };
        const maxT = Math.max.apply(null, basis.map(treffer));
        return maxT > 0 ? basis.filter(idx => treffer(idx) === maxT) : basis;
      }

      // Belegte Zusatzsegmente aus den AHB-Kapiteln außerhalb der Prüf-ID-Tabelle
      function ergaenzung(seg) {
        const liste = ctx.ergaenzungen || global.ahbErgaenzungen || [];
        for (const gruppe of liste) {
          if (gruppe.pruefis && ctx.pruefi && gruppe.pruefis.indexOf(ctx.pruefi) < 0) continue;
          if (gruppe.formate && ctx.format && gruppe.formate.indexOf(ctx.format) < 0) continue;
          const treffer = (gruppe.segmente || []).find(s =>
            s.seg === seg.tag && (!s.qual || s.qual === qualWert(seg)));
          if (treffer) return { was: treffer.was, quelle: gruppe.quelle, gruppe: gruppe.name };
        }
        return null;
      }

      for (let i = a; i <= b; i++) {
        const seg = segs[i];
        if (seg.tag === "UNH" || seg.tag === "UNT") { pruefeMig(i, seg); continue; }
        const kand = instKandidaten(seg);
        // Eine SEQ, die der AHB nicht führt, beginnt trotzdem eine neue Gruppe —
        // ihre Untersegmente gehören nicht mehr zur vorigen SEQ.
        if (!kand.length && seg.tag === "SEQ") seqBlock = null;
        if (!kand.length) {
          // Manche Datengruppen beschreibt der AHB in eigenen Kapiteln statt in der
          // Prüf-ID-Tabelle (Produktpaket-Block, Kapitel 8.2). Sie stehen in
          // _engine/daten/ahb-ergaenzungen.js und gelten als belegt.
          const erg = ergaenzung(seg);
          if (erg) {
            H(i, `${seg.tag}${qualWert(seg) ? "+" + qualWert(seg) : ""}: ${erg.was || "Zusatzangabe"} `
               + `— nicht in der Prüf-ID-Tabelle, belegt durch ${erg.quelle}.`);
            pruefeMig(i, seg);
            continue;
          }
          const gleicherTyp = instanzen.some(x => x.seg === seg.tag);
          if (ausserhalbBlock) {
            const roh = (seg.elemente || []).map(e => (e || []).join(":")).join("+");
            F(i, `${seg.tag}+${roh}: unter ${seqBlock.label} sieht der AHB der Prüf-ID ${ctx.pruefi} `
               + `dieses Segment nicht vor.`);
            pruefeMig(i, seg);
            continue;
          }
          F(i, gleicherTyp
            ? `${seg.tag}+${qualWert(seg) || ""}: Qualifier ist im AHB der Prüf-ID ${ctx.pruefi} nicht vorgesehen.`
            : `Segment ${seg.tag} ist im AHB der Prüf-ID ${ctx.pruefi} nicht vorgesehen.`);
          pruefeMig(i, seg);
          continue;
        }
        let idx = kand.find(k => k >= cursor);
        if (idx === undefined) idx = kand[0]; // Wiederholung (neuer Vorgang/Position)
        cursor = idx;
        matchZahl[idx]++;
        const inst = instanzen[idx];
        if (inst.seg === "IDE" && inst.sg === "SG4") vorgangNr++;
        matchVorgang[idx].add(vorgangNr);
        if (inst.seg === "SEQ" && inst.sg === "SG8") seqBlock = seqBlockAb(idx, seg);
        else if (inst.sg !== "SG8" && !SEQ_KINDER[inst.sg]) seqBlock = null;

        // Codeprüfung je Datenelement der Instanz
        for (const deE of inst.des) {
          const v = deWertE(seg, deE);
          if (v === null || v === "") continue;
          const codes = echteCodes(deE);
          if (!codes.length) continue;
          if (seg.tag === "RFF" && deE.de === "1154" && qualWert(seg) === "Z13") {
            if (v !== ctx.pruefi) F(i, `RFF+Z13: Prüf-ID "${v}" ≠ erkannte Prüf-ID "${ctx.pruefi}".`);
            continue;
          }
          if (seg.tag === "STS" && deE.de === "9013") continue; // gegen EBD geprüft
          if (!codes.includes(v))
            F(i, `DE${deE.de} "${v}": laut AHB zulässig sind ${codes.slice(0, 12).join(", ")}${codes.length > 12 ? ", …" : ""}.`);
        }
        // Muss-Präsenzprüfung je Datenelement: ein im AHB unbedingt als „X"/„M"
        // geführtes Datenelement der genutzten Segmentinstanz muss belegt sein.
        // Positionsgenau über pos/sub geprüft, damit wiederholte DE-Nummern
        // getrennt betrachtet werden (STS C556: Transaktionsgrund pos 2 vs.
        // Transaktionsgrundergänzung pos 3 — beide DE9013). So fällt z. B.
        // „STS+7++ZC8'" auf, dem die Muss-Ergänzung (ZW3/ZW4) fehlt.
        //
        // Maßgeblich ist bei codierten Datenelementen NICHT der DE-Status allein
        // (er steht in der Extraktion oft pauschal auf „X"), sondern der Status
        // der Codes selbst: Nur wenn mindestens ein Code unbedingtes Muss ist, ist
        // das DE Pflicht. Sind alle Codes bedingt/Soll/Kann (z. B. die dritte
        // STS+7-Ergänzung „für Lieferende bei befristeter Anmeldung": E01/E03 mit
        // „S [9P0..1]"), bleibt das DE optional — sonst meldete der Validator ein
        // Muss, das der AHB gar nicht verlangt. Freie Wert-DE ohne Codeliste
        // (Datum, Betrag, Vorgangsnummer …) sind bei unbedingtem „X" stets Pflicht.
        // Bedingte DE-Marker („X [nnn]") bleiben außen vor — ihre Bedingungen sind
        // nicht durchgängig maschinell entscheidbar; die konditionale Muss-Prüfung
        // erfolgt auf Segment-/Gruppenebene weiter unten.
        // Position des DE: bevorzugt die Instanzangabe (pos/sub — nur STS trägt
        // sie), sonst der zentrale DECODER. Ohne den Fallback blieb die Prüfung
        // auf STS beschränkt: „IDE+24'" ohne Vorgangsnummer (DE7402) oder ein
        // NAD+MS ohne MP-ID (DE3039) rutschten grün durch (belegt an PID 55658).
        const deUnbedingt = e => /^[XxM]$/.test(String(e == null ? "" : e).trim());
        // Postleitzahl „M [268]": Pflicht, wenn das Land laut Codeliste der europäischen
        // Ländercodes eine PLZ führt (Spalte „PLZ vorhanden") — maschinell entscheidbar
        // (Audit G3, 07.12.2026). Nur wenn die Anschrift (Ort oder Land) angegeben ist.
        if (seg.tag === "NAD") {
          const plzDe = inst.des.find(d => d.de === "3251" && /^M\s*\[268\]/.test(String(d.expr || "").trim()));
          const land = deWert(seg, "3207"), ort = deWert(seg, "3164");
          const ohne = (cl.laendercodes && cl.laendercodes.ohnePlz) || ["MD", "ME", "MK"];
          if (plzDe && (land || ort) && !deWert(seg, "3251") && ohne.indexOf(land || "DE") < 0)
            F(i, `NAD+${qualWert(seg) || ""}: Pflichtangabe DE3251 (Postleitzahl) fehlt (Prüf-ID ${ctx.pruefi}) — `
               + `[268] Das Land ${land || "(ohne Angabe)"} führt laut Codeliste der europäischen Ländercodes eine PLZ.`);
        }
        for (const deE of inst.des) {
          const posPaar = deE.pos != null ? [deE.pos, deE.sub || 0]
                                          : (DECODER[seg.tag] || {})[deE.de];
          if (!posPaar) continue;
          if (!deUnbedingt(deE.expr)) continue;
          const codeListe = deE.codes || [];
          if (codeListe.length && !codeListe.some(c => deUnbedingt(c[2]))) continue;
          // Verlässlichkeitsgrenze des Status bei freien Wert-DE über den
          // DECODER-Fallback: „X"/„M" der AHB-Extraktion heißt beim ADRESSBLOCK
          // des NAD (Straße/Ort/Land, Elemente ab C059) nur „verwendet" bzw.
          // „Muss, WENN der Block genutzt wird" — die eigentliche Blockbedingung
          // steht dort an einem Geschwister-DE (PLZ „M [268] S [166]") und ging
          // je DE verloren (belegt am Kunden-NAD Z66–Z70: Name ohne Anschrift ist
          // zulässig). Als Pflicht gewertet wird ein freies DE über den Fallback
          // deshalb bis einschließlich Element 4 (Qualifier, Hauptwert und der
          // NAME C080/DE3036 — ein leeres „NAD+Z46'" ist ein Fehler, belegt an
          // PID 55658), NICHT aber die dahinterliegenden Anschrift-Elemente.
          // Positionsgenaue Instanzangaben (pos, STS-Pfad) und codierte DE
          // bleiben unverändert scharf.
          if (!codeListe.length && deE.pos == null && posPaar[0] > 3) continue;
          const roh = wert(seg, posPaar[0], posPaar[1]).replace(/\?(.)/g, "$1").trim();
          if (roh) continue;
          if (fehlenErlaubtDurchCode(seg, inst, deE.de)) continue;
          const wo = deE.name ? ` (${deE.name})` : "";
          // Statt „im AHB nachschauen" die konkret erwartete Angabe nennen:
          // bei codierten DE die zulässigen Codes mit Klartext und — je Code —
          // die als [nnn] hinterlegte Abhängigkeit; bei freien Wert-DE Name und
          // MIG-Feldformat. Verweist eine Bedingung auf die Ursprungs-/Bezugs-
          // nachricht, wird deren Referenz (DAR/Datum) angehängt (konkreterBezug).
          let erwartet;
          const bedSammlung = [];
          const lokalBed = lokaleBedingungen(inst.bedingungen);
          if (codeListe.length) {
            const teile = codeListe.slice(0, 12).map(function (c) {
              const bedText = bedingungsRefsText(c[2], lokalBed);
              if (bedText) bedSammlung.push(bedText);
              return c[0] + (c[1] ? " (" + c[1] + ")" : "") + (bedText ? " — nur wenn " + bedText : "");
            });
            erwartet = "zulässige Angabe: " + teile.join("; ")
                     + (codeListe.length > 12 ? ", …" : "");
          } else {
            const feld = migFeld(seg, deE.de);
            const fmt = feld && feld.fmt ? ` (Format ${feld.fmt})` : "";
            erwartet = "erwartet: " + (deE.name || ("DE" + deE.de)) + fmt;
          }
          const bezug = konkreterBezug(bedSammlung.join(" "));
          F(i, `${seg.tag}${qualWert(seg) ? "+" + qualWert(seg) : ""}: Pflichtangabe DE${deE.de}${wo} fehlt `
             + `(Prüf-ID ${ctx.pruefi}) — ${erwartet}${bezug ? " → Bezug: " + bezug : ""}.`);
        }
        // „Vor- und Nachkommastellen des Zählwerks": zwei DE7110 im C889 (MIG S2.2
        // 0520/00297, G1.2 0520/00115: „CAV+:::8:3"). Der Decoder kennt nur das erste
        // DE7110, daher hier eigens geprüft (Audit W5, 07.12.2026).
        if (seg.tag === "CAV" && /Vor- und Nachkommastellen/.test(inst.section || "")) {
          const c889 = seg.elemente[0] || [];
          const vk = String(c889[3] || "").trim(), nk = String(c889[4] || "").trim();
          if (!vk || !nk)
            F(i, `CAV: Pflichtangabe DE7110 (${!vk ? "Vorkommastellen, 1." : "Nachkommastellen, 2."} Merkmalswert) fehlt `
               + `(Prüf-ID ${ctx.pruefi}) — erwartet: zwei Zahlen, z. B. CAV+:::8:3.`);
          else if (!/^\d+$/.test(vk) || !/^\d+$/.test(nk))
            F(i, `DE7110 "${vk}:${nk}": Vor- und Nachkommastellen müssen Zahlen sein (MIG n..35), z. B. CAV+:::8:3.`);
        }
        // DTM-Wertformat gegen Formatcode (2379)
        if (seg.tag === "DTM") {
          const fmt = deWert(seg, "2379"), v = deWert(seg, "2380");
          if (fmt && v && DTM_FORMATE[fmt] && !DTM_FORMATE[fmt].test(v))
            F(i, `DTM: Wert "${v}" passt nicht zum Formatcode ${fmt}${fmt === "303" ? " (CCYYMMDDHHMM+00, UTC)" : ""}.`);
          else if (fmt === "303" && v && !v.endsWith(af ? af.zeit.dtm303Suffix : "+00"))
            F(i, `DTM: Format 303 verlangt UTC-Angabe mit Suffix "+00".`);
          else if (fmt === "303" && v) {
            const deV = (inst.des || []).find(d => d.de === "2380");
            const ub = deV ? ubNummer(deV.expr) : null;
            const fehler = ub ? pruefeUb(ub, v, sparteEmpfaenger) : null;
            // Verletzt der Wert die Tagesgrenze, entscheidet der ganze Ausdruck: Ist er
            // damit sicher nicht erfüllt (Kleene „falsch"), ist das ein Fehler. Bleibt er
            // offen, weil eine Alternative von nicht auswertbaren Bedingungen abhängt
            // (z. B. Rolle des Empfängers), wird nichts gemeldet.
            const ergebnis = ub ? kleene(ubBaum(deV.expr), n => ubBlatt(n, seg, v, i)) : null;
            if (fehler && ergebnis === false)
              F(i, `DTM+${deWert(seg, "2005")}: ${fehler}.`);
            else if (ergebnis === false) {
              // Tagesgrenze eingehalten, Ausdruck trotzdem sicher nicht erfüllt: Grund ist
              // eine Gleichheitsbedingung (55018 DTM+Z10 „[88] Wert muss identisch mit
              // DE2380 aus dem SG4 DTM+157 sein").
              const gleich = gleichheitsBefund(deV.expr, seg, v, i);
              if (gleich) F(i, `DTM+${deWert(seg, "2005")}: ${gleich}.`);
            }
          }
        }
        // NAD MS/MR: Identität mit UNB (Allg. Festlegungen)
        if (seg.tag === "NAD" && af && af.mpid.unbNadIdentisch) {
          const q = qualWert(seg), id = deWert(seg, "3039");
          if (q === "MS" && mpAbs && id && id !== mpAbs) F(i, `NAD+MS "${id}" ≠ UNB-Absender "${mpAbs}" (Allg. Festlegungen Kap. 2.13).`);
          if (q === "MR" && mpEmp && id && id !== mpEmp) F(i, `NAD+MR "${id}" ≠ UNB-Empfänger "${mpEmp}" (Allg. Festlegungen Kap. 2.13).`);
        }
        pruefeMig(i, seg);
        pruefeCodelisten(i, seg, inst);
        if (seg.tag === "STS") pruefeSts(i, seg);
        pruefeEbd(i, seg, inst);
      }

      // APERAK: Lage der Referenzen (15.12.2026). RFF+AGO und RFF+TN gibt es in SG2
      // (Anerkennungsmeldung) und in SG5 (Fehlermeldung); die Zuordnung über Tag und
      // Qualifier allein unterscheidet das nicht. In der Nachricht trennt das erste ERC
      // die Kopfreferenzen (SG2) von den Fehlerblöcken (SG4/SG5). Laut AHB APERAK:
      //   SG2 nur ACE (+ AGO, TN in der Anerkennung); SG5 ACW, AGO, TN, Z08;
      //   SG5 RFF+Z08 Muss [8] „Wenn SG4 ERC+Z16 vorhanden“.
      if (/^APERAK_/.test(String(ctx.pruefi || ""))) {
        const qualVon = x => { const d = x.des.find(e => e.de === "1153"); return d ? echteCodes(d)[0] : ""; };
        const rffIn = sg => new Set(instanzen.filter(x => x.sg === sg && x.seg === "RFF").map(qualVon).filter(Boolean));
        const sg2 = rffIn("SG2"), sg5 = rffIn("SG5");
        const bloecke = [];
        let block = null;
        for (let i = a; i <= b; i++) {
          const s = segs[i];
          if (s.tag === "ERC") { block = { i, code: deWert(s, "9321"), rff: new Set() }; bloecke.push(block); continue; }
          if (s.tag !== "RFF") continue;
          const q = qualWert(s);
          if (!block) {
            if (!sg2.has(q) && sg5.has(q))
              F(i, `RFF+${q} steht vor dem ersten ERC (SG2) — im AHB der Prüf-ID ${ctx.pruefi} nur in SG5 vorgesehen.`);
            continue;
          }
          block.rff.add(q);
          if (!sg5.has(q) && sg2.has(q))
            F(i, `RFF+${q} steht nach ERC (SG5) — im AHB der Prüf-ID ${ctx.pruefi} nur in SG2 vorgesehen.`);
          if (q === "Z08" && sg5.has("Z08") && block.code !== "Z16")
            F(i, `RFF+Z08 zu ERC ${block.code}: laut AHB nur bei ERC+Z16 vorgesehen ([8]).`);
        }
        const mussSg5 = instanzen.filter(x => x.sg === "SG5" && x.seg === "RFF" && x.expr === "Muss"
          && x.sgExpr === "Muss").map(qualVon).filter(Boolean);
        bloecke.forEach(bl => mussSg5.forEach(q => {
          if (!bl.rff.has(q))
            F(bl.i, `ERC ${bl.code}: Pflichtreferenz SG5 RFF+${q} fehlt (AHB der Prüf-ID ${ctx.pruefi}).`);
        }));
      }

      // Wiederholungsprüfung auf Nachrichtenebene: eine Instanz OHNE Segmentgruppe
      // (BGM, DTM+137, RFF+Z13 …) darf laut MIG-Segmentlage (maxWdh = 1) nur einmal
      // vorkommen. Ein Duplikat (z. B. zweites BGM) blieb bisher unbeanstandet, weil
      // beide Vorkommen derselben Instanz zugeordnet wurden. Gruppen-Instanzen
      // bleiben außen vor — ihre Wiederholung ist die Wiederholung der Gruppe.
      instanzen.forEach((inst, idx) => {
        if (inst.sg || matchZahl[idx] <= 1) return;
        const wdh = (mig.maxWdh || {})[inst.seg];
        if (wdh !== 1) return;
        const qde = QUAL_DE[inst.seg];
        const deE = qde ? inst.des.find(d => d.de === qde) : null;
        const ec = deE ? echteCodes(deE) : [];
        const q = ec.length === 1 ? "+" + ec[0] : "";
        global_.meldungen.push(`${inst.seg}${q}: ${matchZahl[idx]}× in der Nachricht, `
          + `laut MIG ist an dieser Stelle nur 1 Wiederholung vorgesehen.`);
      });

      // NAD+MS/NAD+MR (Marktpartner-Identität Absender/Empfänger, Allg.
      // Festlegungen Kap. 2.13): genau EIN Auftreten je Nachricht — anders als
      // die übrigen NAD-Qualifier (Kunden-/Lieferstellenanschrift), die in
      // Mehr-Vorgangs-Nachrichten je Vorgang wiederkehren dürfen. Die
      // Wiederholungsprüfung oben lässt gruppierte Instanzen (inst.sg gesetzt)
      // deshalb bewusst außen vor — NAD+MS/MR sitzen aber vor jeder
      // Vorgangsschleife (SG2) und dürfen unabhängig von ihrer SG-Zuordnung in
      // der AHB-Extraktion nicht mehrfach vorkommen; ein Duplikat blieb bislang
      // unbeanstandet, weil beide Vorkommen derselben Instanz zugeordnet wurden.
      // Ausnahme: Führt das AHB selbst mehrere NAD+MS/MR-Instanzen, sind entsprechend
      // viele zulässig — INSRPT nennt neben der MP-ID des Absenders (SG2) den
      // „Ansprechpartner beim Nachrichtenabsender" erneut als NAD+MS (SG5, Muss)
      // (Referenzlauf conuti 05.12.2026, INSRPT 23001).
      for (const q of ["MS", "MR"]) {
        let n = 0;
        for (let i = a; i <= b; i++) {
          if (segs[i].tag === "NAD" && deWert(segs[i], "3035") === q) n++;
        }
        const imAhb = instanzen.filter(inst => inst.seg === "NAD" && (inst.des || []).some(
          d => d.de === "3035" && (d.codes || []).some(c => c[0] === q))).length;
        const erlaubt = Math.max(1, imAhb);
        if (n > erlaubt) global_.meldungen.push(`NAD+${q}: ${n}× in der Nachricht — laut Allg. `
          + `Festlegungen (Kap. 2.13) ist je Nachricht nur ein NAD+${q} (Marktpartner-Identität) vorgesehen`
          + (erlaubt > 1 ? ` (das AHB dieser Prüf-ID führt ${erlaubt})` : "") + `.`);
      }

      // Fehlende Muss-Instanzen: auf Nachrichtenebene (ohne SG) immer, innerhalb
      // von Gruppen nur in Blöcken (zusammenhängenden Gruppenläufen), die in der
      // Nachricht tatsächlich verwendet werden - optionale Zweige schlagen so
      // nicht an, fehlende Muss-Segmente aktiver Gruppen schon.
      const blockVon = new Array(instanzen.length).fill(-1);
      let blockId = -1, prevSg = "__";
      // Ein Block ist EINE Segmentgruppe: Er beginnt beim Wechsel der Gruppe und
      // zusätzlich bei jedem Segment, das einen eigenen Gruppenstatus (sgExpr)
      // trägt — das ist im AHB das gruppeneröffnende Segment (11 869 von 11 870
      // Fällen). Ohne diese Trennung bildeten aufeinanderfolgende Gruppen gleicher
      // Nummer einen gemeinsamen Block: In UTILMD 55074 war SG8 SEQ+Z15 (Tranche,
      // „Muss [2307]") mit der vorhandenen SG8 SEQ+Z02 verschmolzen, und der
      // Validator verlangte RFF+Z20 auch ohne Tranche (Referenzlauf conuti 05.12.2026).
      instanzen.forEach((inst, idx) => {
        if (inst.sg !== prevSg || (inst.sg && inst.sgExpr)) { blockId++; prevSg = inst.sg; }
        blockVon[idx] = blockId;
      });
      const aktiveBloecke = new Set();
      instanzen.forEach((inst, idx) => { if (matchZahl[idx]) aktiveBloecke.add(blockVon[idx]); });
      // Hinweis: Kind-Gruppen optionaler Gruppen (z.B. SG41-PCD unter SG39-ALC)
      // werden nur geprüft, wenn in ihrem Block selbst Segmente vorliegen -
      // die AHB-Extraktion enthält keine Gruppenhierarchie/Gruppenstatus.
      // Signatur einer Instanz für „gleichwertige Variante bereits vorhanden": Segment,
      // Codes am Qualifier-DE und zusätzlich jedes weitere DE mit genau einem festen
      // Code. Ohne Letzteres hatten alle SG10-CCI, die ihren Code in DE7037 statt
      // DE7059 führen (CCI+++E13, CCI+++Z28 …), dieselbe Signatur „CCI|" — ein einziges
      // vorhandenes CCI galt dann für alle als „bedient", fehlende Pflichtgruppen
      // blieben stumm (Audit W2, 07.12.2026).
      const signatur = inst => {
        const qde = QUAL_DE[inst.seg];
        const deE = qde ? inst.des.find(d => d.de === qde) : null;
        const fest = inst.des
          .filter(d => d !== deE)
          .map(d => { const c = echteCodes(d); return c.length === 1 ? d.de + "=" + c[0] : ""; })
          .filter(Boolean);
        return inst.seg + "|" + (deE ? echteCodes(deE).join(",") : "") + (fest.length ? "|" + fest.join(";") : "");
      };
      const bediente = new Set();
      instanzen.forEach((inst, idx) => { if (matchZahl[idx]) bediente.add(signatur(inst)); });

      // ---- ahbicht-gestützte Auswertung konditionaler Muss-Bedingungen ---------
      // Dreiwertige Logik: true (Bedingung erfüllt -> Pflicht), false (nicht
      // erforderlich), null (nicht maschinell entscheidbar -> Warnung).
      // Präsenz-Check nur bei BEKANNTER Qualifier-Position (QUAL_DE), sonst null
      // -> so entstehen keine falsch-positiven harten Fehler.
      // Blatt eines DE-Ausdrucks mit Tagesgrenze auswerten (ubBaum/kleene). Nur was am
      // Segment bzw. in der Nachricht sicher feststellbar ist, wird true/false —
      // alles andere bleibt null und kann eine Meldung nur verhindern, nie auslösen.
      // „Wert muss identisch mit DE2380 aus dem SG4 DTM+157 …": DTM desselben Vorgangs
      // (zwischen den umgebenden IDE) mit diesem Qualifier suchen.
      function vorgangsDtm(i, qual) {
        let von = i, bis = i;
        while (von > a && segs[von].tag !== "IDE") von--;
        while (bis < b && segs[bis + 1].tag !== "IDE") bis++;
        for (let k = von; k <= bis; k++)
          if (k !== i && segs[k].tag === "DTM" && qualWert(segs[k]) === qual) return deWert(segs[k], "2380");
        return null;
      }
      function gleichheitsBefund(expr, seg, v, i) {
        for (const n of (String(expr).match(/\[(\d+)\]/g) || []).map(x => x.slice(1, -1))) {
          const bd = (ctx.bedingungen || {})[n] || {};
          const m = GLEICH_RE.exec(String(bd.text || ""));
          if (!m) continue;
          const soll = vorgangsDtm(i, m[1]);
          if (soll && soll !== v)
            return `Wert muss identisch mit DTM+${m[1]} des Vorgangs sein [${n}] — angegeben ${v}, DTM+${m[1]} ${soll}`;
        }
        return null;
      }
      function ubBlatt(blatt, seg, v, i) {
        if (blatt.ub) return !pruefeUb(blatt.ub, v, sparteEmpfaenger);
        const bd = (ctx.bedingungen || {})[blatt.c] || {};
        const txt = String(bd.text || "").replace(/\s+/g, " ");
        if (bd.art === "hinweis" || /^Hinweis\b/.test(txt)) return true;
        if (/^Format: ZZZ = \+00$/.test(txt)) return /\+00$/.test(v);
        let m = /im selben Segment im DE2379 der Code (\d+) vorhanden/.exec(txt);
        if (m) return deWert(seg, "2379") === m[1];
        m = /LOC\+172 DE3225 die ID der (Marktlokation|Messlokation) angegeben/.exec(txt);
        if (m) {
          let id = "";
          for (let k = a; k <= b; k++)
            if (segs[k].tag === "LOC" && qualWert(segs[k]) === "172") { id = deWert(segs[k], "3225"); break; }
          if (!id) return false;
          return m[1] === "Marktlokation" ? /^\d{11}$/.test(id) : /^[A-Z]{2}[A-Z0-9]{31}$/.test(id);
        }
        m = GLEICH_RE.exec(txt);
        if (m && i != null) {
          const soll = vorgangsDtm(i, m[1]);
          return soll ? soll === v : null;     // fehlt DTM+157, meldet das die Muss-Prüfung
        }
        if (bd.check) return segCheck(bd.check);
        return null;
      }
      function segCheck(chk) {
        const qd = QUAL_DE[chk.tag];
        if (!qd) return null;                    // Qualifier-Position unbekannt
        let vorhanden = false;
        for (let i = a; i <= b; i++) {
          const s = segs[i];
          if (s.tag === chk.tag && deWert(s, qd) === chk.qual) { vorhanden = true; break; }
        }
        return chk.neg ? !vorhanden : vorhanden;
      }
      function evalNode(node) {
        if (!node) return null;
        if (node.c !== undefined) {
          const bd = ctx.bedingungen && ctx.bedingungen[node.c];
          return bd && bd.check ? segCheck(bd.check) : null;
        }
        const vals = (node.nodes || []).map(evalNode);
        if (node.op === "and") return vals.some(v => v === false) ? false : (vals.some(v => v === null) ? null : true);
        if (node.op === "or")  return vals.some(v => v === true)  ? true  : (vals.some(v => v === null) ? null : false);
        if (node.op === "xor") return vals.some(v => v === null) ? null : (vals.filter(v => v === true).length === 1);
        return null;
      }
      // Bedingung eines (ggf. gemischten) Status-Ausdrucks auswerten: nur der
      // führende „Muss [...]"-Teil ist maßgeblich; ein nachfolgender Soll/Kann-Teil
      // (z. B. „Muss [47] Soll [19] ∧ [1]") wird abgeschnitten. Bedingungsausdrücke
      // enthalten nur Zahlen, Klammern und die Operatoren ∧ ∨ ⊻ — der Lauf endet am
      // ersten Buchstaben (nächstes Statuswort).
      function bedingungsAusdruck(expr) {
        const m = /^Muss\s+([\[\]\d\s∧∨⊻()]+)/.exec(expr || "");
        return m ? m[1].trim() : null;
      }
      function bedingungErfuellt(expr) {
        if (!ctx.condTree) return null;
        const a = bedingungsAusdruck(expr);
        return a ? evalNode(ctx.condTree[a]) : null;
      }
      // Klartext ausschließlich der als [nnn] referenzierten Bedingungen eines
      // (Code-)Ausdrucks — Paket-/Wiederholungsangaben wie [9P0..1] bleiben außen
      // vor (die eckige Klammer enthält dort keine reine Zahl). Für die Anzeige
      // fehlender Muss-Datenelemente samt ihrer Abhängigkeiten.
      function bedingungsRefsText(expr, lokal) {
        const m = String(expr == null ? "" : expr).match(/\[(\d+)\]/g);
        if (!m) return "";
        return m.map(function (b) {
          const n = b.slice(1, -1);
          const bd = ctx.bedingungen && ctx.bedingungen[n];
          const txt = (bd && bd.text) || (lokal && lokal[n]);
          return txt ? "[" + n + "] " + txt : "[" + n + "]";
        }).join(" ∧ ");
      }
      // Instanz-eigene Bedingungstexte („[519] Hinweis: …") aus dem Freitextfeld
      // inst.bedingungen als Nummernkarte lesen — sie ergänzen die globale
      // Bedingungsliste bei prüf-ID-lokalen Hinweisen.
      // Ein DE mit unbedingtem „X" darf trotzdem fehlen, wenn der in DIESEM Segment
      // gewählte Code eines anderen DE genau das zur Bedingung hat: IFTSTA 21025
      // STS+Z15+Z13+Z74 — Z74 „kein Zugang" gilt „[103] Wenn in diesem STS DE1131
      // nicht vorhanden", die EBD-Nummer E_0286 (DE1131) gehört nur zu den
      // Prüfschritt-Codes ([153]). Der AHB führt die Alternative nur über die
      // Bedingungen; ohne diese Prüfung verlangte der Validator E_0286 auch zu Z74
      // (Referenzlauf conuti 05.12.2026).
      function fehlenErlaubtDurchCode(seg, inst, de) {
        const muster = new RegExp("DE\\s*" + de + "\\s+nicht\\s+vorhanden", "i");
        const lokal = lokaleBedingungen(inst.bedingungen);
        for (const andere of inst.des) {
          if (andere.de === de || !(andere.codes || []).length) continue;
          const pp = andere.pos != null ? [andere.pos, andere.sub || 0]
                                        : (DECODER[seg.tag] || {})[andere.de];
          if (!pp) continue;
          const w = wert(seg, pp[0], pp[1]).replace(/\?(.)/g, "$1").trim();
          const code = w && andere.codes.find(c => c[0] === w);
          if (!code) continue;
          for (const n of (String(code[2] || "").match(/\[(\d+)\]/g) || []).map(b => b.slice(1, -1))) {
            const bd = ctx.bedingungen && ctx.bedingungen[n];
            const txt = String((bd && bd.text) || lokal[n] || "").replace(/\s+/g, " ");
            if (muster.test(txt)) return true;
          }
        }
        return false;
      }
      function lokaleBedingungen(text) {
        const karte = {};
        const re = /\[(\d+)\]\s*([\s\S]*?)(?=(?:\n\s*\n\s*\[\d+\])|(?:\n\s*\[\d+\])|$)/g;
        let t;
        while ((t = re.exec(String(text || "")))) karte[t[1]] = t[2].trim();
        return karte;
      }
      // Klartext der Bedingungen eines Ausdrucks (für die Warnung bei nicht
      // maschinell entscheidbaren Bedingungen — z. B. Verweise auf die
      // Ursprungs-/Stornorechnung, die aus dieser Nachricht nicht prüfbar sind).
      function bedingungsText(expr) {
        const roh = bedingungsAusdruck(expr) || String(expr || "");
        const nums = roh.match(/\d+/g) || [];
        return nums.map(function (n) {
          var bd = ctx.bedingungen && ctx.bedingungen[n];
          return bd && bd.text ? "[" + n + "] " + bd.text : "[" + n + "]";
        }).join("; ");
      }

      // Konkreter Bezug einer nicht auflösbaren Bedingung: Verweist sie auf eine
      // Ursprungs-/Vorgängernachricht, wird deren Referenz (RFF+OI/ACW/TN) samt
      // Belegdatum (folgendes DTM) ausgegeben — so hat der Prüfer die DAR und das
      // Erstellungsdatum der Bezugsnachricht direkt zur Hand. Nennt die Bedingung
      // ein Segment DIESER Nachricht (z. B. NAD+MR, MOA+113), wird dessen
      // Vorhandensein/Wert gezeigt.
      const BEZUG_RFF = ohneProto({ OI: "Ursprungsrechnung", ACW: "vorherige Nachricht", TN: "referenzierter Vorgang" });
      function bezugDatum(idx) {
        const d = segs[idx + 1];
        if (!d || d.tag !== "DTM") return "";
        const t = String((d.elemente[0] || [])[1] || "").replace(/\?(.)/g, "$1");
        const m = /^(\d{4})(\d{2})(\d{2})/.exec(t);
        return m ? m[3] + "." + m[2] + "." + m[1] : "";
      }
      function konkreterBezug(condText) {
        const teile = [];
        if (/Ursprung|Storno|zu stornierend|vorherig|vorangeg/i.test(condText || "")) {
          for (let i = a; i <= b; i++) {
            const s = segs[i];
            if (!s || s.tag !== "RFF") continue;
            const q = (s.elemente[0] || [])[0];
            if (!BEZUG_RFF[q]) continue;
            const wert = (s.elemente[0] || [])[1] || "";
            const dat = bezugDatum(i);
            teile.push(BEZUG_RFF[q] + " " + wert + (dat ? ", Belegdatum " + dat : ""));
          }
        }
        const ref = /\b([A-Z]{3})\+([A-Z0-9]{1,3})\b/.exec(condText || "");
        if (ref && QUAL_DE[ref[1]]) {
          const tag = ref[1], code = ref[2];
          let treffer = null;
          for (let j = a; j <= b; j++) {
            const sg = segs[j];
            if (sg && sg.tag === tag && deWert(sg, QUAL_DE[tag]) === code) { treffer = sg; break; }
          }
          if (treffer) {
            const id = tag === "NAD" ? ((treffer.elemente[1] || [])[0] || "") : "";
            teile.push(tag + "+" + code + (id ? ": " + id : " (vorhanden)"));
          } else {
            teile.push(tag + "+" + code + " nicht in dieser Nachricht");
          }
        }
        return teile.join("; ");
      }

      // Eine Segmentgruppe kann an einen Codewert einer anderen gebunden sein
      // (SG5 LOC+Z21 „Tranche" nur bei STS+7 mit ZW5). Ist dieser Code in der
      // Nachricht nicht gesetzt, ist das Segment nicht erforderlich — sonst meldete
      // der Validator ein Muss, das der AHB hier gar nicht verlangt.
      function schalterErfuellt(inst) {
        const regeln = inst.schalter || [];
        if (!regeln.length) return null;
        return regeln.every(r => {
          let da = false;
          for (let i = a; i <= b; i++) {
            const seg = parsed.segmente[i];
            if (!seg || seg.tag !== r.seg) continue;
            const treffer = (seg.elemente || []).some((el, k) => k > 0 && el.some(x => x === r.code));
            if (treffer) { da = true; break; }
          }
          return r.art === "code_fehlt" ? !da : da;
        });
      }

      // Ein CAV (Merkmalswert) gehört zum vorangehenden CCI (Merkmal) derselben
      // Segmentgruppe; sein Pflichtstatus kann nie über dem des CCI liegen. Fehlt
      // dem CAV in der Extraktion die Gruppenangabe (sgExpr), erbt es die des
      // zugehörigen CCI im selben Block — sonst meldet der Validator ein hartes
      // CAV-Muss, obwohl das zugehörige Merkmal nur bedingt/Soll ist (belegt an
      // UTILMD 55218 CAV+Z22 „Verbrauchsaufteilung temperaturabhängige
      // Marktlokation": CCI trägt „Soll [166]", das CAV hatte keine sgExpr).
      const effSgExpr = instanzen.map(i => i.sgExpr);
      const letztesCciSg = {};
      instanzen.forEach((inst, idx) => {
        const b = blockVon[idx];
        if (inst.seg === "CCI") letztesCciSg[b] = inst.sgExpr;
        else if (inst.seg === "CAV" && !inst.sgExpr && letztesCciSg[b] != null)
          effSgExpr[idx] = letztesCciSg[b];
      });

      // Führt diese Prüfgrundlage überhaupt Segmentgruppen-Status? Fehlt bei einem
      // Segment INNERHALB einer Segmentgruppe die sgExpr, gibt es zwei Ursachen:
      // (a) die Gruppe hat im AHB keinen eigenen Status — dann ist der Rückfall auf
      //     den Segment-Status richtig (Regelfall, 915 der 925 Varianten), oder
      // (b) der Gruppenstatus wurde für dieses Dokument gar nicht extrahiert — dann
      //     ist er schlicht UNBEKANNT und darf nicht als „Muss" gelesen werden.
      // Unterschieden wird datengetrieben: Trägt keine EINZIGE Instanz mit
      // Segmentgruppe eine sgExpr, ist die Gruppeninformation für diese Variante
      // nicht vorhanden (Fall b). Das traf auf die Servicenachrichten APERAK und
      // CONTRL in beiden Formatständen zu; die APERAK-Prüfgrundlagen tragen den
      // Gruppenstatus seit 15.12.2026 (werkzeuge/baue_aperak_regeln.py) — deren AHB
      // führt die Anwendungsfälle in nebeneinanderliegenden Spalten, die der
      // Extraktor nicht getrennt hat. Dort meldete der Validator z. B. an einer
      // gültigen positiven APERAK „Fehlende Muss-Segmente laut AHB: RFF+TN", obwohl
      // der AHB die zugehörige SG2 nur mit „Soll [16]" führt und dort RFF+AGO/ACE
      // die maßgeblichen Referenzen sind (Protokoll Abschnitt 74).
      const gruppenStatusBekannt = instanzen.some(i => i.sg && i.sgExpr) ||
        !instanzen.some(i => i.sg);

      instanzen.forEach((inst, idx) => {
        if (["UNH", "UNT", "UNB", "UNZ"].includes(inst.seg)) return;
        if (inst.sg && !aktiveBloecke.has(blockVon[idx])) return;
        if (inst.sg && bediente.has(signatur(inst)) && !matchZahl[idx]) return;
        if (schalterErfuellt(inst) === false) return;   // Bedingung trifft nicht zu
        const klasse = mussKlasse(inst.expr);
        if (klasse && !matchZahl[idx]) {
          const qde = QUAL_DE[inst.seg];
          const deE = qde ? inst.des.find(d => d.de === qde) : null;
          const ec = deE ? echteCodes(deE) : [];
          const q = ec.length === 1 ? "+" + ec[0] : "";
          const label = `${inst.seg}${q}${inst.section ? " (" + inst.section + ")" : ""}`;
          // Ein Segment ist nur dann UNBEDINGTE Pflicht, wenn sowohl das Segment
          // selbst („Muss") als auch seine Segmentgruppe („sgExpr") unbedingt Muss
          // sind. Trägt die Gruppe eine Bedingung (Muss [nn]) oder nur Soll/Kann,
          // richtet sich die Pflicht des Segments nach der Gruppe — sonst meldet
          // der Validator ein hartes Muss, das der AHB im konkreten Anwendungsfall
          // gar nicht verlangt (z. B. LOC+Z21 Tranche neben vorhandener LOC+Z16;
          // MSCONS RFF+AGI in einer Soll-Gruppe). Fehlt eine sgExpr (Segmente auf
          // Nachrichtenebene), bleibt es beim Segment-Status — Abwärtskompatibilität.
          const sgExpr = effSgExpr[idx];
          // Gruppenstatus für diese Prüfgrundlage gar nicht extrahiert (siehe
          // gruppenStatusBekannt): dann ist die Pflicht des Segments UNBEKANNT, nicht
          // „unbedingt". Als weiche Warnung führen statt als harter Fehler. Nur für
          // das UNBEDINGTE Segment-Muss nötig — trägt das Segment selbst eine
          // Bedingung („Muss [1]"), entscheidet ohnehin die Bedingungsauswertung
          // weiter unten, die keine sgExpr braucht.
          if (klasse === "hart" && inst.sg && !sgExpr && !gruppenStatusBekannt) {
            bedingteMuss.push(`${label} — Pflicht nicht entscheidbar: Der AHB-Status ` +
              `der Segmentgruppe ${inst.sg} ist in der Prüfgrundlage nicht hinterlegt ` +
              `(Extraktionslücke, betrifft APERAK/CONTRL). Bitte im AHB nachsehen.`);
            return;
          }
          const grpKlasse = sgExpr ? mussKlasse(sgExpr) : "hart";
          if (klasse === "hart" && grpKlasse === "hart") { fehlendeMuss.push(label); return; }
          // Maßgeblichen Bedingungsausdruck bestimmen: die konditionale Ebene
          // (bevorzugt die Gruppe, sonst das Segment selbst) auswerten.
          const condExpr = grpKlasse === "bedingt" ? sgExpr
            : (klasse === "bedingt" ? inst.expr : sgExpr);
          const erg = bedingungErfuellt(condExpr) !== null
            ? bedingungErfuellt(condExpr)
            : bedingungErfuellt(klasse === "bedingt" ? inst.expr : sgExpr); // true/false/null
          if (erg === true) fehlendeMuss.push(`${label} — Bedingung erfüllt (${condExpr})`);
          else if (erg === false) { /* Bedingung trifft nicht zu: Segment nicht erforderlich */ }
          else {
            const txt = bedingungsText(condExpr);
            const bezug = konkreterBezug(txt);
            bedingteMuss.push(`${label} — bedingtes Muss${txt ? ", abhängig von: " + txt : ' (Gruppe „' + (sgExpr || inst.expr) + '")'}${bezug ? " → " + bezug : ""}`);
          }
        }
      });

      // ---- Ketten-Aktivierung: ganz fehlende Muss-Segmentgruppen -----------------
      // Bis hierher werden Muss-Segmente nur in Blöcken geprüft, die in der Nachricht
      // vorkommen. Fehlt eine Pflicht-Gruppe vollständig (z. B. SG8 SEQ+Z01 unter
      // einem vorhandenen SG4 IDE), blieb das stumm. Die Schachtelung liefert das MIG
      // (mig-formate.js „gruppen": SGn -> Ebene, aus der Strukturtabelle): Eine Gruppe
      // der Ebene 1 hängt an der Nachricht, eine der Ebene k am zuletzt davor
      // eröffneten Block der Ebene k-1 (die Instanzen stehen in AHB-Reihenfolge).
      // Geprüft wird nur, wenn der Elternblock vorhanden ist, und nur das
      // gruppeneröffnende Segment (Instanz mit sgExpr) wird gemeldet:
      //   „Muss"          -> fehlendes Muss (harter Fehler)
      //   „Muss [n]"      -> nur wenn die Bedingung sicher erfüllt ist (true);
      //                      nicht entscheidbar (null) bleibt bewusst stumm, damit
      //                      optionale Zweige keine Warnflut auslösen.
      const gruppenEbene = (mig && mig.gruppen) || {};
      // Mehrere Vorgänge (UTILMD, mehrere SG4 IDE): je Vorgang getrennt auswerten —
      // sonst „erfüllte" Vorgang 1 die Pflichtgruppen von Vorgang 2 (Audit G4). Der
      // Kopf (Vorgang 0) gilt für alle Vorgänge als vorhanden.
      const vorgaenge = vorgangNr;
      const ersteIde = instanzen.findIndex(x => x.seg === "IDE" && x.sg === "SG4");
      const kettenLaeufe = vorgaenge > 1 && ersteIde >= 0
        ? Array.from({ length: vorgaenge }, (_, n) => n + 1) : [null];
      if (Object.keys(gruppenEbene).length && gruppenStatusBekannt) kettenLaeufe.forEach(vNr => {
        const getroffen = idx => vNr === null ? matchZahl[idx] > 0
          : (matchVorgang[idx].has(vNr) || matchVorgang[idx].has(0));
        const aktiv = new Set(), bedient = new Set();
        instanzen.forEach((inst, idx) => { if (getroffen(idx)) { aktiv.add(blockVon[idx]); bedient.add(signatur(inst)); } });
        const zusatz = vNr === null ? "" : ` (Vorgang ${vNr})`;
        const stapel = [];
        let letzterBlock = -2;
        instanzen.forEach((inst, idx) => {
          const blk = blockVon[idx];
          if (blk === letzterBlock) return;          // nur den Blockanfang betrachten
          letzterBlock = blk;
          if (!inst.sg) return;
          const ebene = (gruppenEbene[inst.sg] || {}).ebene;
          if (!ebene) return;
          const eltern = ebene === 1 ? -1 : stapel[ebene - 1];
          if (!inst.sgExpr) return;                  // Fortsetzung, kein Gruppenstart
          stapel[ebene] = blk; stapel.length = ebene + 1;
          if (vNr !== null && idx < ersteIde) return; // Kopfgruppen: nur einmal (global) prüfen
          if (eltern === undefined) return;          // Elternteil unbekannt
          if (eltern !== -1 && !aktiv.has(eltern)) return;
          if (aktiv.has(blk)) return;                // Gruppe ist vorhanden
          if (bedient.has(signatur(inst))) return;   // gleichwertige Variante vorhanden
          if (schalterErfuellt(inst) === false) return;
          // Pflicht der Gruppe UND ihres eröffnenden Segments: Im AHB kann der
          // Gruppenstatus „Muss" lauten, das Segment selbst aber bedingt sein — so
          // in Gas 44002 die SG6 („Muss", erfüllt durch RFF+Z13) mit RFF+Z18
          // „Muss [636]". Dann ist nur bei erfüllter Segmentbedingung zu melden.
          const kG = mussKlasse(inst.sgExpr);
          const kS = inst.expr ? mussKlasse(inst.expr) : "hart";
          if (!kG || !kS) return;
          const klasse = kG === "hart" && kS === "hart" ? "hart" : "bedingt";
          const qde = QUAL_DE[inst.seg];
          const deE = qde ? inst.des.find(d => d.de === qde) : null;
          const ec = deE ? echteCodes(deE) : [];
          const label = `${inst.seg}${ec.length === 1 ? "+" + ec[0] : ""}` +
            `${inst.section ? " (" + inst.section + ")" : ""}`;
          if (klasse === "hart")
            fehlendeMuss.push(`${label}${zusatz} — die Segmentgruppe ${inst.sg} fehlt vollständig (AHB: Muss)`);
          else {
            const ergG = kG === "hart" ? true : bedingungErfuellt(inst.sgExpr);
            const ergS = kS === "hart" ? true : bedingungErfuellt(inst.expr);
            if (ergG === true && ergS === true) {
              const ausdruck = [kG === "bedingt" ? inst.sgExpr : "", kS === "bedingt" ? inst.expr : ""]
                .filter(Boolean).join("; ");
              fehlendeMuss.push(`${label}${zusatz} — die Segmentgruppe ${inst.sg} fehlt vollständig, ` +
                `Bedingung erfüllt (${ausdruck})`);
            }
          }
        });
      });
    }

    // ---- Ergebnis ----------------------------------------------------------
    zeilen.forEach(z => { z.status = z.meldungen.length ? "fehler" : "ok"; });
    const fehlerSumme = zeilen.reduce((n, z) => n + z.meldungen.length, 0) +
      global_.meldungen.length + fehlendeMuss.length;
    return {
      zeilen, global: global_, fehlendeMuss, bedingteMuss,
      zusammenfassung: {
        segmente: zeilen.length,
        fehler: fehlerSumme,
        hinweise: zeilen.reduce((n, z) => n + z.hinweise.length, 0) + global_.hinweise.length,
        bedingteMuss: bedingteMuss.length,
        nachrichten: nachrichten.length,
      },
    };
  }

  // Beste Variante wählen (APERAK/CONTRL: kein RFF+Z13) - minimale Fehlerzahl
  function besteVariante(parsed, ctxBasis, metas) {
    let best = null;
    for (const [key, meta] of Object.entries(metas)) {
      const res = validiere(parsed, Object.assign({}, ctxBasis, { meta, pruefi: key }));
      if (!best || res.zusammenfassung.fehler < best.res.zusammenfassung.fehler)
        best = { key, meta, res };
    }
    return best;
  }

  const api = { parse, erkenne, validiere, besteVariante, DECODER, QUAL_DE, formatOk,
                ub: { deutscheZeit, ubPflicht, pruefeUb, ubBaum, kleene, ubNummer },
                befundId, befundListe, BEFUND_KATALOG, dateiBefunde };
  global.AhbValidator = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
