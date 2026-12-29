// _engine/ahb-validator.js
// ------------------------------------------------------------------
// Universeller EDIFACT-Nachrichten-Validator (zentral, formatübergreifend).
//
// Prüfgrundlagen (werden per konfiguriere() übergeben):
//   meta        Formular-Meta der erkannten Prüf-ID (AHB-Struktur, Codes, Muss/Kann)
//   migFormat   _engine/daten/mig-formate.js[stand][format]  (Feldformate/-Status)
//   ebd         _engine/daten/ebd-antwortcodes.js[stand].ebds (Antwortcodes)
//   codelisten  _engine/daten/codelisten.js                   (OBIS, Artikel, Länder …)
//   erlaubteCodes  _engine/daten/erlaubte-codes.js[stand]     (zulässige Codes je Prüf-ID)
//   afRegeln    _engine/daten/af-regeln.js                    (Allg. Festlegungen)
//
// Ablauf: AhbValidator.parse(text) -> AhbValidator.erkenne(parsed, registry)
//         -> AhbValidator.validiere(parsed, kontext)
// Ergebnis je Segment: status 'ok' | 'fehler' (+ meldungen[], hinweise[]).
// ------------------------------------------------------------------
(function (global) {
  "use strict";

  // ---- EDIFACT-Parser ------------------------------------------------------
  // Zerlegung über die gemeinsame Grundfunktion (_engine/grundlagen.js), damit Validator,
  // Umbau, Speichern und Folgenachrichten an denselben Stellen trennen.
  const Grund = global.EdiGrund || (typeof require === "function" ? require("./grundlagen.js") : null);
  // Einschränkungen der Antwortcodes (gemeinsam mit der Auswahl im Formular)
  const Antwort = global.EdiAntwortcodes || (typeof require === "function" ? require("./antwortcode-auswahl.js") : null);

  function parse(text) {
    const fehler = [];
    const z = Grund.zerlege(text);
    const sz = z.sz;
    if (z.rest)
      fehler.push(`Unvollständiges Segment am Ende (fehlendes "${sz.ende}"): "${z.rest.slice(0, 40)}"`);
    const segmente = z.segmente.map(s => ({ raw: s.roh + sz.ende, tag: s.tag, elemente: s.elemente }));
    return { una: sz.una, servicezeichen: { comp: sz.komponente, elem: sz.element, dez: sz.dezimal,
             rel: sz.frei, segTrenn: sz.ende }, segmente, fehler };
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

  // ---- Decoder: Segment+DE -> [Element, Komponente] --------------------------
  // Die Stellen kommen aus dem MIG aller Formate (_engine/daten/mig-aufbau.js, erzeugt
  // von werkzeuge/baue_mig_aufbau.py) — hier steht nur, WELCHE Datenelemente je Segment
  // der Validator über den Decoder auswertet (Formatprüfung, Komponentenprüfung,
  // Muss-Präsenz ohne Instanzangabe). Bis 20.12.2026 standen die Stellen von Hand hier;
  // dabei lag FTX DE1131 auf der Stelle von DE4441 (C107: 4441:1131:3055).
  /* global migAufbau */
  const MIG_AUFBAU = global.migAufbau || (typeof migAufbau !== "undefined" ? migAufbau : null)
    || (typeof require === "function" ? require("./daten/mig-aufbau.js") : null) || {};
  const AUSGEWERTET = ohneProto({
    UNH: "0062 0065 0052 0054 0051 0057",
    BGM: "1001 1004 1225",
    DTM: "2005 2380 2379",
    RFF: "1153 1154 1156",
    NAD: "3035 3039 3055 3124 3036 3042 3164 3251 3207",
    LOC: "3227 3225",
    CTA: "3139 3412",
    COM: "3148 3155",
    IMD: "7077 7081 7009 7008",
    FTX: "4451 4453 1131 4440",
    LIN: "1082 1229 7140 7143",
    PIA: "4347 7140 7143",
    QTY: "6063 6060 6411",
    STS: "9015 4405 9013 1131 3055 9012",
    IDE: "7495 7402",
    SEQ: "1229 1050",
    CCI: "7059 7037",
    CAV: "7111 7110",
    MOA: "5025 5004",
    AGR: "7431 7433",
    AJT: "4465 1082",
    CUX: "6347 6345 6343",
    GIN: "7405 7402",
    PRI: "5125 5118 5375 5387 5284 6411",
    RNG: "6167 6411 6162 6152",
    ALC: "5463 1230 5189",
    CNI: "1490",
    DLI: "1073 1082",
    DOC: "1001 1004",
    EFI: "1508 7008",
    EQD: "8053 8260",
    FII: "3035 3194 3192 3433 3432",
    GEI: "9649 7365",
    GID: "1496",
    PCD: "5245 5482",
    PGI: "5379",
    PYT: "4279",
    TAX: "5283 5153 5278 5305",
    UNS: "0081",
    UNT: "0074 0062",
    ERC: "9321",
    UCI: "0020 0083",
    UCM: "0062 0083",
  });
  // Mehrfach im Segment stehende DE: maßgeblich ist das erste im MIG genutzte Vorkommen,
  // abweichend davon (Vorkommen 0-basiert):
  //   STS DE1131 — C556 (Codeliste des Entscheidungsbaums, „STS+E01++A01:E_0004"),
  //   nicht C555 (dort nur in IFTSTA genutzt).
  const VORKOMMEN = ohneProto({ "STS 1131": 1 });
  function baueDecoder() {
    const segmente = MIG_AUFBAU.segmente || {};
    const frei = new Set();
    for (const tag in (MIG_AUFBAU.ungenutzt || {}))
      for (const [e, k] of MIG_AUFBAU.ungenutzt[tag]) frei.add(tag + ":" + e + ":" + k);
    const dec = {};
    for (const tag in AUSGEWERTET) {
      const stellen = {};
      (segmente[tag] || []).forEach((ks, e) => ks.forEach((de, k) => (stellen[de] = stellen[de] || []).push([e, k])));
      const je = Object.create(null);
      for (const de of AUSGEWERTET[tag].split(" ")) {
        const liste = stellen[de] || [];
        const n = VORKOMMEN[tag + " " + de];
        const st = n != null ? liste[n] : (liste.find(([e, k]) => !frei.has(tag + ":" + e + ":" + k)) || liste[0]);
        if (st) je[de] = st;
      }
      dec[tag] = Object.freeze(je);
    }
    return dec;
  }
  const DECODER = ohneProto(baueDecoder());
  // Weitere Stellen der ausgewerteten DE: Wiederholungen in derselben Datenelementgruppe
  // (NAD C080 DE3036 ×5, C059 DE3042 ×4, FTX C108 DE4440 ×5, FII C078 DE3192 ×2,
  // PIA DE7140/7143, CAV DE7110 ×2). Der Decoder kennt je DE nur eine Stelle; die
  // Formatprüfung gilt laut MIG für jede Wiederholung (Fachaudit 21.12.2026, N-03:
  // eine zu lange zweite Straßenzeile blieb unbemerkt).
  const WEITERE_STELLEN = ohneProto((function () {
    const w = {};
    const segmente = MIG_AUFBAU.segmente || {};
    const frei = new Set();
    for (const tag in (MIG_AUFBAU.ungenutzt || {}))
      for (const [e, k] of MIG_AUFBAU.ungenutzt[tag]) frei.add(tag + ":" + e + ":" + k);
    for (const tag in AUSGEWERTET) {
      const dec = DECODER[tag] || {};
      const liste = [];
      (segmente[tag] || []).forEach((ks, e) => ks.forEach((de, k) => {
        const st = dec[de];
        if (!st || (st[0] === e && (st[1] || 0) === k) || frei.has(tag + ":" + e + ":" + k)) return;
        if (st[0] !== e) return;          // nur Wiederholungen innerhalb derselben Gruppe
        liste.push([de, e, k]);
      }));
      if (liste.length) w[tag] = liste;
    }
    // Nur zur Formatprüfung (nicht in den Decoder: dort zählte es für die Muss-Präsenz
    // ohne sichere Instanzzuordnung): CAV C889 DE1131 (Codeliste/MP-ID, „CAV+Z91:<MP-ID>"),
    // FTX C107 DE4441 (Freitextcode, an..17; Fachaudit 2, F2-06).
    const NUR_FORMAT = { CAV: ["1131"], FTX: ["4441"] };
    for (const tag in NUR_FORMAT)
      (segmente[tag] || []).forEach((ks, e) => ks.forEach((de, k) => {
        if (NUR_FORMAT[tag].indexOf(de) >= 0 && !frei.has(tag + ":" + e + ":" + k)) (w[tag] = w[tag] || []).push([de, e, k]);
      }));
    return w;
  })());
  if (!Object.keys(MIG_AUFBAU.segmente || {}).length && typeof console !== "undefined")
    console.warn("ahb-validator: _engine/daten/mig-aufbau.js nicht geladen — Decoder leer");

  // Zusätzliche belegbare Composite-Komponenten, die der Decoder (ein DE je Position)
  // nicht abbilden kann, weil sich ein DE innerhalb eines Composite hinter anderen DE
  // wiederholt — CAV C889 trägt am Ende ZWEI Merkmalswerte DE7110 (Komponenten 4 und 5).
  // Ein Wert an der zweiten (z. B. „CAV+:::6:1") ist laut MIG regelkonform und kein
  // Aufbaufehler. Gruppen, die mit dem wiederholten DE beginnen (NAD C058/C080/C059,
  // FTX C108), prüft WIEDERHOLUNGS_DE. Abgeleitet aus dem MIG-Aufbau.
  const KOMP_ZUSATZ = ohneProto((function () {
    const z = {};
    for (const tag in (MIG_AUFBAU.segmente || {}))
      MIG_AUFBAU.segmente[tag].forEach((ks, e) => {
        const wdh = ks.map((de, k) => k > 0 && ks[0] !== de && ks.indexOf(de) < k ? k : -1).filter(k => k >= 0);
        if (wdh.length) z[tag + ":" + e] = wdh;
      });
    return z;
  })());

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
                        "104": /^\d{4}-?\d{4}$/, "802": /^\d{1,2}$/, "803": /^\d{1,3}$/, "804": /^\d{1,3}$/, "602": /^\d{4}$/,
                        // 501 = HHMMHHMM laut MIG, gesetzliche deutsche Zeit — ohne Zonenanhang
                        // (bisher wurde „+00" geduldet; Fachaudit 21.12.2026, M-07)
                        "501": /^\d{8}$/,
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
    ["S05", /^Antwortcode .* gehört (?:im EBD|in der Codeliste)/, "Antwortcode falscher Cluster"],
    ["S06", /^Antwortcode .* passt hier nicht — laut AHB/,     "Antwortcode laut AHB-Bedingung nicht zulässig"],
    ["R24", /^NAD\+M[SR] DE3055 .* passt nicht zur Codevergabestelle/, "NAD-Codevergabestelle passt nicht zum UNB"],
    ["R25", /^MOA\+12 ".*": bei DOC\+\w+ ist der Betrag/,     "REMADV-Überweisungsbetrag mit falschem Vorzeichen"],
    ["R26", /^IDE\+\w+ ".*": dieselbe Nummer steht schon/,     "Vorgangs- oder Listennummer doppelt"],
    ["S07", /^EBD-Verweis .* passt nicht zum Inhalt/,          "EBD-Verweis passt nicht zum Nachrichteninhalt"],
    ["C01", /^NAD DE3207/,                                     "Ländercode unbekannt"],
    ["C02", /^DE7140 fehlt/,                                   "DE7140 fehlt"],
    ["C03", /OBIS-Kennzahl nicht in der Codeliste/,            "OBIS-Kennzahl unbekannt"],
    ["C04", /^DE7140 ".*": nicht in den hinterlegten/,         "Code nicht in Codelisten"],
    ["C05", /Artikel-ID nicht in der Codeliste/,               "Artikel-ID unbekannt"],
    ["C07", /^DE\d+ ".*": bei Prüf-ID \d+ nicht zulässig/,      "Code bei dieser Prüf-ID nicht zulässig"],
    ["C08", /^DE\d+ ".*": laut Codeliste befristet/,          "Code laut Codeliste befristet"],
    ["C09", /^DE\d+ ".*": enthält Leerzeichen/,               "Code mit Leerzeichen"],
    ["C06", /Codeliste der Verwendungszwecke/,                 "Verwendungszweck unbekannt"],
    ["C10", /^DE\d+ ".*": kein Code der Codeliste der Zeitreihentypen/, "Zeitreihentyp unbekannt"],
    ["C11", /^DE\d+ ".*": kein (Code der Codeliste der Standardlastprofile|zulässiger Code für ein netz)/, "Code des Lastprofils unzulässig"],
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
    ["A15", /^UC[MS]: Fehlerebene (falsch|unklar) —/,         "CONTRL-Fehlercode auf der falschen Ebene (UCM, UCS, UCD)"],
    ["A16", /^Segmentgruppe SG\d+ steht ohne die übergeordnete/, "Segmentgruppe ohne ihre übergeordnete Gruppe"],
    ["A17", /^Nach diesem Segment fehlt .* in jeder Wiederholung/, "Muss-Segment fehlt in einer Wiederholung der Gruppe"],
    ["A08", /— Bedingung erfüllt \(/,                          "Muss-Segment fehlt (Bedingung erfüllt)"],
    ["A09", /— bedingtes Muss|Pflicht nicht entscheidbar/,     "Bedingtes Muss-Segment"],
    ["Z01", /^DTM: Wert .* passt nicht zum Formatcode/,        "DTM-Wert passt nicht zum Format"],
    ["Z02", /^DTM: Format 303 verlangt/,                       "DTM ohne UTC-Suffix"],
    ["Z03", /\[UB[123]\]/,                                     "Tagesgrenze verletzt"],
    ["Z04", /Wert muss identisch mit DTM/,                     "DTM abweichend vom Bezugsdatum"],
    ["M10", /^DE\d+ ".*"(?: \(Element \d+, Komponente \d+\))?: /,                                   "Datenelement-Format (MIG)"],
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
    // ---- aus validiere() gehoben (Code-Qualitäts-Audit N-04): gemeinsamer Zustand in `pk` ----
  function deWert(pk, seg, de) {
    const pos = (DECODER[seg.tag] || {})[de];
    if (!pos) return null;   // Position unbekannt -> nicht prüfbar
    return wert(seg, pos[0], pos[1]);
  }

  // Wert eines Datenelements der Formular-Meta: mit Stellenangabe (pos/sub, gesetzt bei
  // wiederholten DE wie PIA DE7143 ×4, FTX DE4440 ×n, CAV DE7110 ×2) genau an dieser
  // Stelle, sonst über den Decoder (erstes Vorkommen).
  function deWertE(pk, seg, deE) {
    return deE.pos != null ? wert(seg, deE.pos, deE.sub || 0) : deWert(pk, seg, deE.de);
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
  function pruefeKomponenten(pk, i, seg) {
    const dec = DECODER[seg.tag];
    if (!dec) return;
    const posDe = {};
    let letztes = 0;
    for (const de of Object.keys(dec)) {
      posDe[dec[de][0] + ":" + (dec[de][1] || 0)] = de;
      letztes = Math.max(letztes, dec[de][0]);
    }
    // Elemente dahinter kennt der Decoder nicht; ohne die Grenze hielte ein Segment aus
    // Millionen Trennzeichen die Seite an (Sicherheitsaudit 7, ESEC-04).
    seg.elemente.slice(0, letztes + 1).forEach((el, e) => {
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
          pk.F(i, `${seg.tag} DE${wdh.de} (${wdh.was}): Wert "${v}" steht in Wiederholung ${k + 1}, `
             + `Wiederholung 1 ist leer — laut MIG ist die 1. Wiederholung Muss, sobald die Gruppe `
             + `${wdh.gruppe} genutzt wird; die Allg. Festlegungen (Kap. 2.17, 6.10) führen die `
             + `Information ab der 1. Wiederholung.`);
        } else {
          pk.F(i, `${seg.tag}: Wert "${v}" steht an Komponente ${k + 1} von Element ${e + 1}, `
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
  function pruefeNadAufbau(pk, i, seg) {
    const aufbau = pk.ctx.nadAufbau;
    if (!aufbau) return false;
    const q = deWert(pk, seg, "3035");
    const regeln = q && aufbau[q];
    if (!regeln) return false;
    seg.elemente.forEach((el, e) => {
      if (e === 0) return;   // Qualifier selbst
      const werte = el.map(x => String(x == null ? "" : x).replace(/\?(.)/g, "$1").trim());
      if (!werte.some(Boolean)) return;
      const r = regeln[String(e)];
      const name = r ? (r.name || r.gruppe) : "";
      if (!r) {
        pk.F(i, `NAD+${q}: Element ${e + 1} ist laut MIG bei diesem Qualifier nicht vorgesehen.`);
        return;
      }
      if (r.wdh.every(w => w.st === "N")) {
        pk.F(i, `NAD+${q}: ${name} (${r.gruppe}) ist laut MIG bei diesem Qualifier nicht benutzt.`);
        return;
      }
      werte.forEach((v, k) => {
        if (!v) return;
        const w = r.wdh[k];
        if (!w) pk.F(i, `NAD+${q}: ${name} — Komponente ${k + 1} übersteigt die im MIG vorgesehenen ${r.wdh.length} Angaben.`);
        else if (w.st === "N") pk.F(i, `NAD+${q}: ${name} — DE${w.de} (Komponente ${k + 1}) ist laut MIG nicht benutzt.`);
      });
      const w0 = r.wdh[0];
      if (w0 && w0.st === "M" && !werte[0]) {
        const belegtAb = werte.findIndex(Boolean);
        pk.F(i, `NAD+${q} DE${w0.de} (${name}): Wiederholung 1 ist leer, obwohl die Gruppe ${r.gruppe} `
           + `genutzt wird (belegt: "${werte[belegtAb]}" in Wiederholung ${belegtAb + 1}) — laut MIG `
           + `ist die 1. Wiederholung Muss; die Allg. Festlegungen (Kap. 2.17, 6.10) führen die `
           + `Information ab der 1. Wiederholung.`);
      }
    });
    return true;
  }

  // Feldformat laut MIG: zuerst je Qualifier des Segments (felderQ, z. B. LOC+Z16
  // DE3225 n11, LOC+Z18 an11), sonst das je Segment zusammengefasste Format.
  // DE, dessen Code das MIG-Layout neben dem Qualifier unterscheidet (PIA DE7143,
  // PRI DE5387); Schlüssel „<Seg> <Qualifier>#<Code> <DE>" (Fachaudit 2, F2-05).
  const UNTERSCHEIDER = ohneProto({ PIA: [1, 1], PRI: [0, 3] });
  function migFeld(pk, seg, de) {
    const qde = QUAL_DE[seg.tag];
    const q = qde ? deWert(pk, seg, qde) : "";
    const fq = pk.mig.felderQ || {};
    const u = UNTERSCHEIDER[seg.tag];
    const uc = u && q ? wert(seg, u[0], u[1]) : "";
    const jeU = uc && fq[`${seg.tag} ${q}#${uc} ${de}`];
    const jeQ = q && fq[`${seg.tag} ${q} ${de}`];
    return jeU || jeQ || pk.mig.felder[`${seg.tag} ${de}`];
  }

  function pruefeMig(pk, i, seg, inst) {
    const nadGeprueft = seg.tag === "NAD" && pruefeNadAufbau(pk, i, seg);
    if (!nadGeprueft) pruefeKomponenten(pk, i, seg);
    pruefeMpId(pk, i, seg, inst);
    const dec = DECODER[seg.tag];
    if (!dec) return;
    for (const de of Object.keys(dec)) {
      const v = deWert(pk, seg, de);
      if (!v) continue;
      const eintrag = migFeld(pk, seg, de);
      if (!eintrag) continue;
      if (eintrag.st === "N") { pk.F(i, `DE${de} "${v}": laut MIG "Nicht benutzt".`); continue; }
      // STS DE9012 trägt je Statuskategorie Unterschiedliches: in STS+E01 die
      // Zeitraum-ID, in STS+Z35 die ID der betroffenen Lokation. Das MIG-Feldformat
      // gilt je Segment, nicht je Kategorie — deshalb greift die Formatprüfung nur,
      // wo das Feld überhaupt vorgesehen ist.
      if (seg.tag === "STS" && de === "9012" && ["E01", "Z35"].indexOf(deWert(pk, seg, "9015")) < 0) continue;
      const chk = formatOk(eintrag.fmt, v, (pk.parsed.servicezeichen || {}).dez);
      if (!chk.ok) pk.F(i, `DE${de} "${v}": ${chk.grund}.`);
    }
    for (const [de, e, k] of (WEITERE_STELLEN[seg.tag] || [])) {
      const v = wert(seg, e, k);
      if (!v) continue;
      const eintrag = migFeld(pk, seg, de);
      if (!eintrag || !eintrag.fmt) continue;
      if (seg.tag === "STS" && de === "9012" && ["E01", "Z35"].indexOf(deWert(pk, seg, "9015")) < 0) continue;
      const chk = formatOk(eintrag.fmt, v, (pk.parsed.servicezeichen || {}).dez);
      if (!chk.ok) pk.F(i, `DE${de} "${v}" (Element ${e + 1}, Komponente ${k + 1}): ${chk.grund}.`);
    }
    // Weitere Vorkommen eines DE, die der AHB der Prüf-ID an eigener Stelle führt (PIA DE7143
    // der 2. bis 4. Kennzahl, STS+Z35 DE9012; Fachaudit 3, F3-36).
    for (const deE of (inst && inst.des) || []) {
      if (deE.pos == null || !dec[deE.de]) continue;
      const v = deWertE(pk, seg, deE), e = deE.pos, k = deE.sub || 0;
      if (!v || (dec[deE.de][0] === e && (dec[deE.de][1] || 0) === k)
        || (WEITERE_STELLEN[seg.tag] || []).some(w => w[0] === deE.de && w[1] === e && w[2] === k)) continue;
      const eintrag = migFeld(pk, seg, deE.de);
      if (!eintrag || !eintrag.fmt) continue;
      const chk = formatOk(eintrag.fmt, v, (pk.parsed.servicezeichen || {}).dez);
      if (!chk.ok) pk.F(i, `DE${deE.de} "${v}" (Element ${e + 1}, Komponente ${k + 1}): ${chk.grund}.`);
    }
  }

  // MP-ID außerhalb des NAD (CAV DE1131, RFF DE1154): Das MIG lässt an diesen Stellen teils
  // an..17 zu, weil dort je Merkmal auch anderes steht. Laut Allgemeinen Festlegungen ist eine
  // MP-ID eine BDEW- oder DVGW-Codenummer oder eine GLN — immer 13 Ziffern (Fachaudit 3, F3-36).
  function pruefeMpId(pk, i, seg, inst) {
    if (seg.tag === "NAD") return;
    for (const deE of (inst && inst.des) || []) {
      if (deE.name !== "MP-ID" || (deE.codes || []).length) continue;
      const v = deWertE(pk, seg, deE);
      if (v && !/^\d{13}$/.test(v)) pk.F(i, `DE${deE.de} "${v}": eine MP-ID besteht aus 13 Ziffern.`);
    }
  }

  // ---- Zulässige Codes je Prüf-ID (erlaubte-codes.js) ----------------------
  // Platzhalter und Schreibweise der Codelisten: gemeinsam mit der Codeauswahl (grundlagen.js)
  const { codeErlaubt, ohneLeerzeichen } = Grund;

  // Letzter Tag des Zeitraums (JJJJMMTT) einer Position: DTM+156 (Abrechnung) bzw. DTM+164
  // (Messperiode) bis zur nächsten Position, sonst der Zeitraum der Nachricht. Das Ende ist
  // als Zeitpunkt 00:00 bzw. 06:00 Uhr deutscher Zeit des Folgetags angegeben.
  function zeitraumEnde(pk, i) {
    const lies = (von, bis) => {
      for (let k = von; k <= bis; k++) {
        const s = pk.segs[k];
        if (k > von && s.tag === pk.segs[i].tag && von === i) return null;
        if (s.tag !== "DTM" || !["156", "164"].includes(wert(s, 0, 0))) continue;
        const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(wert(s, 0, 1));
        if (!m) continue;
        // 6 Stunden zurück: der letzte Tag, unabhängig von Sommerzeit und Gastag
        const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 6, +m[5]) - 60000);
        return d.toISOString().slice(0, 10).replace(/-/g, "");
      }
      return null;
    };
    return lies(i, pk.b) || lies(pk.a, i);
  }

  // Codes, die das AHB der Prüf-ID am Datenelement zulässt (z. B. INVOIC LIN DE7140 „X [40]").
  // Die Regel gilt je Ausdruck. Kommen mehrere Instanzen in Frage (ORDERS 17128: PIA+5 je
  // Produktart mit gleichem Qualifier), genügt eine, die den Code zulässt; hat eine davon keine
  // Regel, ist nichts entscheidbar. Ergebnis: Datenelemente, für die eine Regel galt.
  function pruefeErlaubteCodes(pk, i, seg, inst, kand) {
    const geprueft = new Set();
    const daten = pk.ctx.erlaubteCodes || (global.erlaubteCodes || {})[pk.ctx.stand];
    const regeln = daten && pk.ctx.pruefi && Object.prototype.hasOwnProperty.call(daten.pruefis, pk.ctx.pruefi)
      ? daten.pruefis[pk.ctx.pruefi].filter(r => r.seg === seg.tag) : [];
    if (!regeln.length) return geprueft;
    const regelVon = (instanz, deE) => {
      const d = (instanz.des || []).find(x => x.de === deE.de && x.pos === deE.pos && x.sub === deE.sub);
      return d && regeln.find(r => r.de === d.de && r.expr === d.expr);
    };
    for (const deE of inst.des) {
      const roh = deWertE(pk, seg, deE);
      if (!roh || !regelVon(inst, deE)) continue;
      const jeInstanz = kand.map(k => regelVon(pk.instanzen[k], deE));
      if (jeInstanz.some(r => !r)) continue;
      const alle = [...new Set(jeInstanz)];
      const v = ohneLeerzeichen(roh) || roh;
      geprueft.add(deE.de);
      const passend = alle.filter(r => codeErlaubt(v, daten.mengen[r.menge], r.formate));
      if (!passend.length) {
        const beleg = [...new Set(alle.flatMap(r => r.beleg.map(b => {
          const l = daten.listen[b[1]];
          return `[${b[0]}] ${l.name} ${l.version}${b[2] ? ", Kap. " + b[2] : ""}`;
        })))];
        const muster = [...new Set(alle.flatMap(r => daten.mengen[r.menge]))];
        const formate = [...new Set(alle.flatMap(r => r.formate || []))];
        const text = `DE${deE.de} "${v}": bei Prüf-ID ${pk.ctx.pruefi} nicht zulässig — laut AHB `
          + `${beleg.slice(0, 3).join("; ")}${beleg.length > 3 ? "; …" : ""}. `
          + (muster.length ? `Zulässig: ${muster.slice(0, 6).join(", ")}${muster.length > 6 ? `, … (${muster.length} Codes)` : ""}.`
                           : "Derzeit ist dort kein Code vorhanden.")
          + (formate.length ? ` Ebenso Codes der Form ${formate.join(" oder ")}.` : "");
        if (alle.every(r => r.hart)) pk.F(i, text);
        else pk.H(i, text + " Bitte fachlich prüfen: Die Bedingung ist nur zum Teil auswertbar.");
        continue;
      }
      const frist = passend.every(r => r.befristet && r.befristet[v]) ? passend[0].befristet[v] : null;
      // „Nur GPKE" betrifft allein die Sparte Strom
      if (frist && !(frist.nur === "GPKE" && pk.sparteEmpfaenger === "Gas")) {
        const ende = zeitraumEnde(pk, i);
        if (!ende || ende > frist.bis)
          pk.H(i, `DE${deE.de} "${v}": laut Codeliste befristet — ${frist.nur ? "in der " + frist.nur + " " : ""}`
            + `nur für Zeiträume bis einschließlich ${frist.bis.slice(6)}.${frist.bis.slice(4, 6)}.${frist.bis.slice(0, 4)} `
            + `anzuwenden${ende ? `, der Zeitraum endet am ${ende.slice(6)}.${ende.slice(4, 6)}.${ende.slice(0, 4)}` : ""}.`);
      }
    }
    return geprueft;
  }

  // inst: die zugeordnete AHB-Instanz (falls bekannt) — Regeln, die nur gelten, wo das
  // AHB das Datenelement überhaupt führt, fragen sie ab. erlaubt: Datenelemente, die
  // pruefeErlaubteCodes schon je Prüf-ID geprüft hat (genauer als die ganze Codeliste).
  function pruefeCodelisten(pk, i, seg, inst, erlaubt) {
    const land = seg.tag === "NAD" ? deWert(pk, seg, "3207") : "";
    if (land && pk.cl.laendercodes && !(land in pk.cl.laendercodes.codes))
      pk.F(i, `NAD DE3207 "${land}": kein Code der Codeliste europäischer Ländercodes.`);
    // Verwendungszwecke stehen auch in der 2. bis 4. Kennzahl („+:V08:Z16“); je Prüf-ID meldet
    // pruefeErlaubteCodes nur einen Hinweis, außerhalb der Codeliste ist der Code falsch.
    const vwz = pk.ctx.stand >= "202610" && seg.tag === "PIA" ? (pk.cl.verwendungszwecke || {}).codes : null;
    if (vwz) seg.elemente.slice(1).forEach(el => {
      const [, zweck, liste] = (el || []).map(x => String(x || "").trim());
      if (liste === "Z16" && zweck && !(zweck in vwz))
        pk.F(i, `DE7143 "${zweck}": kein Code der Codeliste der Verwendungszwecke (DE1131=Z16).`);
    });
    // Codelisten ohne Bedingung im AHB: Der Name des Datenelements nennt sie (Fachaudit 3, F3-30).
    for (const deE of (inst && inst.des) || []) {
      const name = deE.name || "";
      const wert = /^(Code des (Überführungsz|Z)eitreihentyps|Zeitreihentyp|Code des Lastprofils)$/.test(name) ? deWertE(pk, seg, deE) : "";
      if (!wert || (deE.codes || []).length) continue;
      if (/eitreihentyp/.test(name)) {
        const zrt = (pk.cl.zeitreihentypen || {}).codes;
        if (zrt && !zrt.includes(wert)) pk.F(i, `DE${deE.de} "${wert}": kein Code der Codeliste der Zeitreihentypen.`);
        continue;
      }
      const slp = pk.cl.slpRegeln, pflege = inst.des.find(d => d.de === "3055"), stelle = pflege ? deWertE(pk, seg, pflege) : "";
      if (!slp || !slp.codes) continue;
      if (stelle === "293" && !slp.codes.includes(wert))
        pk.F(i, `DE${deE.de} "${wert}": kein Code der Codeliste der Standardlastprofile (TU München, BDEW) — `
          + `netzbetreiberindividuelle Profile tragen DE3055 89 statt 293.`);
      if (stelle === "89" && (!/^[A-Z0-9]{1,3}$/i.test(wert) || slp.regeln.nbCode.verboteneAnfangszeichen.includes(wert[0].toUpperCase())))
        pk.F(i, `DE${deE.de} "${wert}": kein zulässiger Code für ein netzbetreiberindividuelles Lastprofil — laut Codeliste der `
          + `Standardlastprofile höchstens 3 Zeichen, nicht mit E, Y oder Z beginnend (Kap. 3).`);
    }
    if (seg.tag === "PIA" || seg.tag === "LIN") {
      let v = deWert(pk, seg, "7140");
      const liste = deWert(pk, seg, "7143");
      const kompakt = v ? ohneLeerzeichen(v) : null;
      if (kompakt) {
        pk.F(i, `DE7140 "${v}": enthält Leerzeichen — in der Nachricht steht der Code zusammengeschrieben: ${kompakt}.`);
        v = kompakt;
      }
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
        pk.F(i, `DE7140 fehlt, obwohl DE7143 "${liste}"${liste === "SRW" ? " (OBIS-Kennzahl)" : ""} `
          + `eine Kennzahlart angibt — die Kennzahl/Artikelnummer selbst (C212) ist Bestandteil `
          + `derselben Gruppe und muss mit angegeben werden.`);
      if (v && !(erlaubt && erlaubt.has("7140"))) {
        if (OBIS_RE.test(v)) {
          if (pk.cl.obis && !obisBekannt(v, pk.cl.obis.codes))
            pk.H(i, `DE7140 "${v}": OBIS-Kennzahl nicht in der Codeliste 2.5c (ggf. gerätespezifisch zulässig).`);
        } else if (ARTNR_RE.test(v)) {
          const bekannt = (pk.cl.artikelnummern && v in pk.cl.artikelnummern.codes) ||
            (pk.cl["konfigurationen_" + pk.ctx.stand] && pk.cl["konfigurationen_" + pk.ctx.stand].codes.includes(v)) ||
            (pk.cl.lokationsbuendel && pk.cl.lokationsbuendel.codes.includes(v));
          // Die hinterlegte Codeliste ist ein Auszug; eine formal gültige Nummer wird
          // deshalb nicht als Fehler, sondern als Hinweis geführt.
          if (!bekannt) pk.H(i, `DE7140 "${v}": nicht in den hinterlegten Codelisten `
            + `(Artikelnummern/Konfigurationen/Lokationsbündel) — Auszug, bitte fachlich prüfen.`);
        } else if (ARTID_RE.test(v)) {
          if (pk.cl.artikelIds && !(v in pk.cl.artikelIds.codes))
            pk.F(i, `DE7140 "${v}": Artikel-ID nicht in der Codeliste der Artikelnummern und Artikel-ID 5.6.`);
        }
        if (liste === "Z16" && pk.cl.verwendungszwecke && !(v in pk.cl.verwendungszwecke.codes))
          pk.F(i, `DE7140 "${v}": kein Code der Codeliste der Verwendungszwecke (DE7143=Z16).`);
      }
    }
  }

  // STS: Sitzt jeder Code in der richtigen Wiederholung der Gruppe C556?
  // Das MIG führt für UTILMD Strom drei Wiederholungen mit DE 9013:
  //   STS+7++<Transaktionsgrund>+<Ergänzung>+<Ergänzung befristetes Lieferende>
  // Ein Code an falscher Stelle (etwa STS+7++ZW4') ist ein Aufbaufehler, den die
  // reine Codelistenprüfung nicht sieht, weil alle drei dasselbe DE benennen.
  function pruefeSts(pk, i, seg) {
    const struktur = pk.ctx.stsStruktur;
    if (!struktur || !struktur.segmente || !struktur.segmente.length) return;
    const q = deWert(pk, seg, "9015");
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
        pk.F(i, `STS+${q}: Element ${el + 1} ("${v}") — das MIG sieht hier nur ${maxWdh} Statusanlass-Gruppe(n) vor.`);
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
      if (codeInReferenzliste(pk, v, (seg.elemente[el][1] || "").trim())) continue;
      const richtig = [];
      kandidaten.forEach(w => w.forEach((eintrag, j) => {
        if (j !== r && (v in eintrag.codes)) richtig.push({ el: j + 3, name: eintrag.name });
      }));
      if (richtig.length)
        pk.F(i, `STS+${q}: Code "${v}" steht in Element ${el + 1}, gehört laut MIG aber als `
           + `${richtig[0].name || "Statusanlass"} in Element ${richtig[0].el}.`);
      else
        pk.F(i, `STS+${q}: Code "${v}" ist in Element ${el + 1} (${(kandidaten[0][r] || {}).name || "Statusanlass"}) nicht vorgesehen.`);
    }
  }

  function codeInReferenzliste(pk, code, ref) {
    if (!pk.ctx.ebd || !ref) return false;
    let e = pk.ctx.ebd[ref];
    if (e && e.alias) e = pk.ctx.ebd[e.alias];
    return !!(e && e.codes && Object.prototype.hasOwnProperty.call(e.codes, code));
  }

  function pruefeEbd(pk, i, seg, inst) {
    // Antwortcode gegen das im Segment genannte EBD bzw. die Codeliste (E_, S_, G_, GS_):
    // STS DE9013 (ohne DE9013: DE4405) und FTX DE4441 mit DE1131, AJT DE4465 mit DE1082.
    // Bis 23.12.2026 nur E_ in DE1131 — AJT und die Codelisten blieben ungeprüft.
    if (!pk.ctx.ebd || !["STS", "AJT", "FTX"].includes(seg.tag)) return;
    const des = (inst && inst.des) || [];
    // Stelle laut AHB-Instanz, sonst die übliche des Segments
    const lies = de => { const d = des.find(x => x.de === de && (x.pos || 0) < 3); return (d && deWertE(pk, seg, d)) || deWert(pk, seg, de); };
    const eRef = lies(seg.tag === "AJT" ? "1082" : "1131");
    if (!eRef || !/^(?:E|S|G|GS)_\d{3,4}$/.test(eRef)) return;
    pruefeEbdVerweis(pk, i, seg, des.find(d => (d.codes || []).some(c => c[0] === eRef)), eRef);
    let e = pk.ctx.ebd[eRef];
    for (let n = 0; e && (e.alias || e.verweistAuf) && n < 3; n++) e = pk.ctx.ebd[e.alias || e.verweistAuf];
    if (!e || !Object.keys(e.codes || {}).length) return;
    const codeDe = seg.tag === "AJT" ? "4465" : seg.tag === "FTX" ? "4441"
      : des.length && !des.some(d => d.de === "9013") ? "4405" : "9013";
    const antwort = lies(codeDe);
    if (!antwort) return;
    const dokument = /^E_/.test(eRef) ? "im EBD" : "in der Codeliste";
    if (!Object.prototype.hasOwnProperty.call(e.codes, antwort)) {
      pk.F(i, `Antwortcode "${antwort}" ist ${dokument} ${eRef} (${e.titel || ""}) nicht vorgesehen. Zulässig: ${Object.keys(e.codes).join(", ")}.`);
      return;
    }
    const eintrag = e.codes[antwort];
    // Bedingungen des AHB am Datenelement: Cluster je Status, Kopf-/Positions-/Summenebene,
    // einzelne Codes ([45], [18], [14], [366] …; antwortcode-auswahl.js)
    const deE = des.find(d => d.de === codeDe && (d.pos || 0) < 3);
    const regeln = deE && Antwort ? Antwort.regelnAus(deE.expr, pk.ctx.bedingungen) : [];
    if (regeln.length && eintrag) {
      const stelle = { kategorie: seg.tag === "STS" ? deWert(pk, seg, "9015") : "", status: seg.tag === "STS" ? deWert(pk, seg, "4405") : "", ebd: eRef };
      const v = Antwort.verstoss(regeln, antwort, eintrag, stelle);
      if (v) {
        const passend = Object.keys(e.codes).filter(c => !Antwort.verstoss(regeln, c, e.codes[c], stelle));
        pk.F(i, `Antwortcode "${antwort}"${v.ist ? ` (${dokument} ${eRef}: Cluster ${v.ist})` : ""} passt hier nicht — laut AHB ${v.nr} ${v.soll}. `
           + `Zulässig: ${passend.join(", ") || "kein Code aus " + eRef}.`);
        return;
      }
      if (regeln.some(r => r.cluster)) return;
    }
    // Cluster abgleichen: Eine Bestätigung darf keinen Ablehnungscode tragen und
    // umgekehrt. Das Cluster steht im EBD am Code, die Art der Nachricht im AHB
    // bzw. in der Prozess-Meta (ctx.cluster: „Zustimmung" / „Ablehnung").
    const clusterCode = eintrag && eintrag.cluster;
    if (pk.ctx.cluster && clusterCode && clusterCode !== pk.ctx.cluster) {
      const passend = Object.keys(e.codes).filter(c => (e.codes[c] || {}).cluster === pk.ctx.cluster);
      pk.F(i, `Antwortcode "${antwort}" gehört ${dokument} ${eRef} zum Cluster ${clusterCode}, `
         + `die Nachricht ist eine ${pk.ctx.cluster === "Zustimmung" ? "Bestätigung" : "Ablehnung"}. `
         + `Zulässig: ${passend.join(", ") || "—"}.`);
    }
  }

  // Nennt das AHB mehrere EBD, gilt jedes nur unter seiner Bedingung (REMADV 33002: 27 Verweise nach
  // Sparte des Empfängers, UTILMD 55608 nach Transaktionsgrundergänzung). Gemeldet wird nur, was der
  // Nachrichteninhalt sicher ausschließt; Marktrollen stehen nicht in der Nachricht und bleiben offen.
  function pruefeEbdVerweis(pk, i, seg, deE, eRef) {
    const verweise = ((deE && deE.codes) || []).filter(c => /^(?:E|S|G|GS)_\d{3,4}$/.test(c[0]));
    if (!Antwort || !Antwort.verweisGilt || verweise.length < 2) return;
    const texte = pk.ctx.bedingungen || {};
    const pakete = pk.ctx.pakete || texte.pakete || global.EdiPakete || {};
    const sicht = nachrichtenSicht(pk, i);
    const pruefe = c => Antwort.verweisGilt(c[2], sicht, texte, pakete);
    const befund = pruefe(verweise.find(c => c[0] === eRef));
    if (befund.wert !== false) return;
    const passend = verweise.filter(c => pruefe(c).wert !== false).map(c => c[0]);
    pk.F(i, `EBD-Verweis "${eRef}" passt nicht zum Inhalt der Nachricht — laut AHB nur `
      + befund.falsch.map(f => `[${f[0]}] ${f[1]}`).join("; ") + ". "
      + `Danach möglich: ${passend.join(", ") || "keiner der genannten Verweise"}.`);
  }
  function nachrichtenSicht(pk, i) {
    const finde = (tag, von, bis) => { const l = []; for (let k = von; k <= bis; k++) if (pk.segs[k].tag === tag) l.push(pk.segs[k]); return l; };
    // Transaktionsgrund: STS+7 desselben Vorgangs (ab dem vorigen IDE)
    let von = i, bis = i;
    while (von > pk.a && pk.segs[von].tag !== "IDE") von--;
    while (bis < pk.b && pk.segs[bis + 1].tag !== "IDE") bis++;
    const nadMr = finde("NAD", pk.a, pk.b).find(s => qualWert(pk, s) === "MR");
    const bgm = finde("BGM", pk.a, pk.b)[0];
    return {
      sparte: nadMr ? { "293": "Strom", "332": "Gas" }[wert(nadMr, 1, 2)] || "" : "",
      bgm: bgm ? deWert(pk, bgm, "1001") || "" : "",
      imd: finde("IMD", pk.a, pk.b).filter(s => !wert(s, 0, 0)).map(s => wert(s, 1, 0)).filter(Boolean),
      grund: finde("STS", von, bis).filter(s => wert(s, 0, 0) === "7")
        .map(s => [wert(s, 2, 0), wert(s, 3, 0)]).filter(g => g[0] && g[1]).map(g => g.join("+"))
    };
  }

    // ---- aus validiereNachricht() gehoben (Code-Qualitäts-Audit N-04): gemeinsamer Zustand in `pk` ----
  function seqBlockAb(pk, idx, seg) {
    let ende = idx + 1;
    while (ende < pk.instanzen.length && pk.instanzen[ende].seg !== "SEQ"
           && (pk.instanzen[ende].sg === "SG8" || pk.SEQ_KINDER[pk.instanzen[ende].sg])) ende++;
    return { start: idx, ende, label: `SEQ+${qualWert(pk, seg)}`
             + (pk.instanzen[idx].section ? ` (${pk.instanzen[idx].section})` : "") };
  }

  function qualWert(pk, seg) {
    const de = QUAL_DE[seg.tag];
    return de ? deWert(pk, seg, de) : null;
  }

  function konflikte(pk, seg, inst) {
    // Anzahl der DE-Werte, die den Codelisten der Instanz widersprechen
    let n = 0;
    for (const deE of inst.des) {
      const codes = echteCodes(deE);
      if (!codes.length) continue;
      if (seg.tag === "RFF" && deE.de === "1154") continue;
      if (seg.tag === "STS" && deE.de === "9013") continue;
      const v = deWertE(pk, seg, deE);
      if (v && !codes.includes(v)) n++;
    }
    return n;
  }

  function instKandidaten(pk, seg) {
    const q = qualWert(pk, seg);
    let alle = [];
    pk.instanzen.forEach((inst, idx) => {
      if (inst.seg !== seg.tag) return;
      const qde = QUAL_DE[seg.tag];
      if (qde && q) {
        const deE = inst.des.find(d => d.de === qde);
        const codes = deE ? echteCodes(deE) : [];
        if (codes.length && !codes.includes(q)) return;
      }
      alle.push(idx);
    });
    pk.ausserhalbBlock = false;
    // Gemischte Kandidaten (z. B. RFF+Z19 als SG8-Segment unter SEQ+Z03 UND als
    // SG12-Segment unter NAD+Z03): SEQ-gebundene Instanzen einer ANDEREN SEQ
    // scheiden aus. Sonst hielt ein verwaistes SG12-RFF den Block der fehlenden
    // SEQ+Z03 für vorhanden und es folgten Meldungen zu deren SG10-Gruppen
    // (Audit W4, 07.12.2026).
    if (pk.seqBlock && alle.some(pk.seqGebunden) && !alle.every(pk.seqGebunden)) {
      const rest = alle.filter(k => !pk.seqGebunden(k) || (k > pk.seqBlock.start && k < pk.seqBlock.ende));
      if (rest.length) alle = rest;
    }
    if (pk.seqBlock && alle.length && alle.every(pk.seqGebunden)) {
      const imBlock = alle.filter(k => k > pk.seqBlock.start && k < pk.seqBlock.ende);
      // Außerhalb des Blocks, wenn im Block keine Instanz passt — weder dem Ort
      // nach noch (bei mehreren Kandidaten) widerspruchsfrei in den Codes, während
      // eine Instanz einer anderen SEQ widerspruchsfrei passen würde.
      // Codetreffer: ein belegter Wert steht in der Codeliste der Instanz. Eine
      // Instanz ohne Codeliste (z. B. CCI „Zählzeitdefinition", DE7037 frei)
      // widerspricht „CCI+++ZA8" nicht, trifft es aber auch nicht.
      const frei = k => konflikte(pk, seg, pk.instanzen[k]) === 0;
      const trifft = k => pk.instanzen[k].des.some(d => {
        const c = echteCodes(d), v = deWert(pk, seg, d.de);
        return c.length && v && c.includes(v);
      });
      // Eine Instanz ohne Codetreffer passt trotzdem, wenn sie keinen Qualifier
      // verlangt, den das Segment nicht hat (Referenzprofil unter SEQ+Z38: DE7059
      // ohne Codeliste, „CCI+Z05'" passt). Verlangt sie einen (Zählzeitdefinition:
      // DE7059 Z39/Z41) und fehlt er, passt sie nicht.
      const q = qualWert(pk, seg), qde = QUAL_DE[seg.tag];
      const passt = k => frei(k) && (trifft(k) || !(q === "" && qde
        && echteCodes(pk.instanzen[k].des.find(d => d.de === qde) || { codes: [] }).length));
      const aussen = alle.filter(k => imBlock.indexOf(k) < 0 && frei(k));
      if (!imBlock.length
          || (!imBlock.some(frei) && aussen.length)
          || (!imBlock.some(passt) && aussen.some(trifft))) {
        pk.ausserhalbBlock = true; return [];
      }
      alle.length = 0; imBlock.forEach(k => alle.push(k));
    }
    // konfliktfreie Instanzen bevorzugen (z.B. CCI ohne Qualifier: die
    // Instanz wählen, deren DE7037-Codeliste den Wert enthält). Unter den
    // konfliktfreien zusätzlich die mit den meisten POSITIVEN Codetreffern
    // voranstellen: „CCI+++ZB3" gehört zur Instanz, deren DE7037-Codeliste
    // ZB3 führt — nicht zu einer Instanz, die mangels belegter Werte bloß
    // keinen Widerspruch hat (belegt an UTILMD 55639, Leistungskurve Z53).
    const frei = alle.filter(idx => konflikte(pk, seg, pk.instanzen[idx]) === 0);
    const basis = frei.length ? frei : alle;
    const treffer = idx => {
      let n = 0;
      for (const deE of pk.instanzen[idx].des) {
        const codes = echteCodes(deE);
        if (!codes.length) continue;
        const v = deWert(pk, seg, deE.de);
        if (v && codes.includes(v)) n++;
      }
      return n;
    };
    const maxT = Math.max.apply(null, basis.map(treffer));
    return maxT > 0 ? basis.filter(idx => treffer(idx) === maxT) : basis;
  }

  // Belegte Zusatzsegmente aus den AHB-Kapiteln außerhalb der Prüf-ID-Tabelle
  function ergaenzung(pk, seg) {
    const liste = pk.ctx.ergaenzungen || global.ahbErgaenzungen || [];
    for (const gruppe of liste) {
      if (gruppe.pruefis && pk.ctx.pruefi && gruppe.pruefis.indexOf(pk.ctx.pruefi) < 0) continue;
      if (gruppe.formate && pk.ctx.format && gruppe.formate.indexOf(pk.ctx.format) < 0) continue;
      const treffer = (gruppe.segmente || []).find(s =>
        s.seg === seg.tag && (!s.qual || s.qual === qualWert(pk, seg)));
      if (treffer) return { was: treffer.was, quelle: gruppe.quelle, gruppe: gruppe.name };
    }
    return null;
  }

  // Codes je Datenelement der zugeordneten Instanz
  function pruefeDeCodes(pk, i, seg, inst) {
    // Codeprüfung je Datenelement der Instanz
    for (const deE of inst.des) {
      const v = deWertE(pk, seg, deE);
      if (v === null || v === "") continue;
      const codes = echteCodes(deE);
      if (!codes.length) continue;
      if (seg.tag === "RFF" && deE.de === "1154" && qualWert(pk, seg) === "Z13") {
        if (v !== pk.ctx.pruefi) pk.F(i, `RFF+Z13: Prüf-ID "${v}" ≠ erkannte Prüf-ID "${pk.ctx.pruefi}".`);
        continue;
      }
      if (seg.tag === "STS" && deE.de === "9013") continue; // gegen EBD geprüft
      if (!codes.includes(v))
        pk.F(i, `DE${deE.de} "${v}": laut AHB zulässig sind ${codes.slice(0, 12).join(", ")}${codes.length > 12 ? ", …" : ""}.`);
    }
  }

  // Muss-Präsenz je Datenelement
  function pruefeDeMuss(pk, i, seg, inst) {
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
    // Unbedingt ist auch ein Ausdruck, dessen Verweise nur Hinweise oder Formate sind
    // ([500]–[999], Unterbedingungen [UBn]): „X [911]" (Positionsnummer), „X [908][505]"
    // (Versionsnummer), „X [931]" (Datum in UTC). Bisher galt nur das nackte „X" —
    // „LIN+'" ohne Positionsnummer oder „RFF+ACW'" ohne Referenz blieben unbemerkt
    // (Fachaudit 21.12.2026, M-05). Ebenso Nummern unter 500, die nur den Inhalt vorgeben
    // („X [22]": Zeitraum-ID im SEQ, EdiGrund.nurInhalt; Block 4 zum Fachaudit 3) — auch
    // verknüpft, denn dann verlangt jede Alternative eine Angabe. Paket- ([nP…]) und
    // Voraussetzungen bleiben bedingt.
    const lokal = lokaleBedingungen(pk, inst.bedingungen);
    const inhalt = nr => Number(nr) >= 500
      || Grund.nurInhalt(Number(nr), lokal[nr] || (((pk.ctx.bedingungen || {})[nr] || {}).text) || "");
    const deUnbedingt = e => {
      const t = String(e == null ? "" : e).trim();
      if (!/^[XxM](?:\s|\[(?:\d+|UB\d+)\]|[()∧∨⊻])*$/.test(t)) return false;
      return (t.match(/\[(\d+)\]/g) || []).every(x => inhalt(x.slice(1, -1)));
    };
    // Postleitzahl „M [268]": Pflicht, wenn das Land laut Codeliste der europäischen
    // Ländercodes eine PLZ führt (Spalte „PLZ vorhanden") — maschinell entscheidbar
    // (Audit G3, 07.12.2026). Nur wenn die Anschrift (Ort oder Land) angegeben ist.
    if (seg.tag === "NAD") {
      const plzDe = inst.des.find(d => d.de === "3251" && /^M\s*\[268\]/.test(String(d.expr || "").trim()));
      const land = deWert(pk, seg, "3207"), ort = deWert(pk, seg, "3164");
      const ohne = (pk.cl.laendercodes && pk.cl.laendercodes.ohnePlz) || ["MD", "ME", "MK"];
      if (plzDe && (land || ort) && !deWert(pk, seg, "3251") && ohne.indexOf(land || "DE") < 0)
        pk.F(i, `NAD+${qualWert(pk, seg) || ""}: Pflichtangabe DE3251 (Postleitzahl) fehlt (Prüf-ID ${pk.ctx.pruefi}) — `
           + `[268] Das Land ${land || "(ohne Angabe)"} führt laut Codeliste der europäischen Ländercodes eine PLZ.`);
    }
    // Stelle für die Pflichtprüfung: positionsgenau, wo dieselbe DE-Nummer in der
    // Instanz mehrfach steht (STS C556, PIA, FTX, CAV …), sonst der DECODER — die
    // Prüfung bleibt damit auf die Datenelemente beschränkt, die der DECODER kennt
    // (unverändert seit 12/2026; die Stellen aller DE führt die Meta inzwischen).
    const mehrfach = new Set(inst.des.map(d => d.de).filter((de, k, a) => a.indexOf(de) !== k));
    // NAD-Anschrift (ab Element 5, C059 Straße …): Pflicht nur, wenn der Anschriftblock
    // überhaupt genutzt wird (dieselbe Regel wie bisher über den DECODER).
    const adresseGenutzt = seg.tag === "NAD" && (seg.elemente || []).slice(4).some(e => (e || []).some(Boolean));
    // Ersatzzuordnung ohne passenden Qualifier (z. B. „CAV+:::7:3" einer Nachricht nach
    // älterem AHB auf die CAV+Z91-Instanz): nur die bisherige, vorsichtige Prüfung.
    const sicher = sichereZuordnung(pk, seg, inst);
    for (const deE of inst.des) {
      // Stelle bevorzugt aus der Meta (pos/sub laut MIG — inzwischen für ≥ 99 % aller
      // Datenelemente vorhanden), sonst der DECODER (Fachaudit 21.12.2026, M-05).
      const genau = sicher && deE.pos != null && !deE.ergaenzt;
      const posPaar = genau ? [deE.pos, deE.sub || 0] : (DECODER[seg.tag] || {})[deE.de];
      if (!posPaar) continue;
      if (sicher ? !deUnbedingt(deE.expr) : !/^[XxM]$/.test(String(deE.expr == null ? "" : deE.expr).trim())) continue;
      const codeListe = deE.codes || [];
      // Codestatus bleibt streng: nur ein nacktes „X"/„M" am Code macht das DE zur
      // Pflicht (Hinweise wie „X [560]" am Code stehen für Auswahlregeln, z. B. die
      // optionale STS+7-Ergänzung ZW0/ZW2 in 55601).
      if (codeListe.length && !codeListe.some(c => /^[XxM]$/.test(String(c[2] == null ? "" : c[2]).trim()))) continue;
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
      if (!codeListe.length && !genau && posPaar[0] > 3) continue;
      if (seg.tag === "NAD" && posPaar[0] > 3 && !adresseGenutzt) continue;
      const roh = wert(seg, posPaar[0], posPaar[1]).replace(/\?(.)/g, "$1").trim();
      if (roh) continue;
      if (fehlenErlaubtDurchCode(pk, seg, inst, deE.de)) continue;
      const wo = deE.name ? ` (${deE.name})` : "";
      // Statt „im AHB nachschauen" die konkret erwartete Angabe nennen:
      // bei codierten DE die zulässigen Codes mit Klartext und — je Code —
      // die als [nnn] hinterlegte Abhängigkeit; bei freien Wert-DE Name und
      // MIG-Feldformat. Verweist eine Bedingung auf die Ursprungs-/Bezugs-
      // nachricht, wird deren Referenz (DAR/Datum) angehängt (konkreterBezug).
      let erwartet;
      const bedSammlung = [];
      const lokalBed = lokaleBedingungen(pk, inst.bedingungen);
      if (codeListe.length) {
        const teile = codeListe.slice(0, 12).map(function (c) {
          const bedText = bedingungsRefsText(pk, c[2], lokalBed);
          if (bedText) bedSammlung.push(bedText);
          return c[0] + (c[1] ? " (" + c[1] + ")" : "") + (bedText ? " — nur wenn " + bedText : "");
        });
        erwartet = "zulässige Angabe: " + teile.join("; ")
                 + (codeListe.length > 12 ? ", …" : "");
      } else {
        const feld = migFeld(pk, seg, deE.de);
        const fmt = feld && feld.fmt ? ` (Format ${feld.fmt})` : "";
        erwartet = "erwartet: " + (deE.name || ("DE" + deE.de)) + fmt;
      }
      const bezug = konkreterBezug(pk, bedSammlung.join(" "));
      pk.F(i, `${seg.tag}${qualWert(pk, seg) ? "+" + qualWert(pk, seg) : ""}: Pflichtangabe DE${deE.de}${wo} fehlt `
         + `(Prüf-ID ${pk.ctx.pruefi}) — ${erwartet}${bezug ? " → Bezug: " + bezug : ""}.`);
    }
  }

  // CAV: Vor- und Nachkommastellen des Zählwerks
  function pruefeVorNachkomma(pk, i, seg, inst) {
    // „Vor- und Nachkommastellen des Zählwerks": zwei DE7110 im C889 (MIG S2.2
    // 0520/00297, G1.2 0520/00115: „CAV+:::8:3"). Der Decoder kennt nur das erste
    // DE7110, daher hier eigens geprüft (Audit W5, 07.12.2026).
    if (seg.tag === "CAV" && /Vor- und Nachkommastellen/.test(inst.section || "")) {
      const c889 = seg.elemente[0] || [];
      const vk = String(c889[3] || "").trim(), nk = String(c889[4] || "").trim();
      if (!vk || !nk)
        pk.F(i, `CAV: Pflichtangabe DE7110 (${!vk ? "Vorkommastellen, 1." : "Nachkommastellen, 2."} Merkmalswert) fehlt `
           + `(Prüf-ID ${pk.ctx.pruefi}) — erwartet: zwei Zahlen, z. B. CAV+:::8:3.`);
      else if (!/^\d+$/.test(vk) || !/^\d+$/.test(nk))
        pk.F(i, `DE7110 "${vk}:${nk}": Vor- und Nachkommastellen müssen Zahlen sein (MIG n..35), z. B. CAV+:::8:3.`);
    }
  }

  // DTM: Wertformat, Tagesgrenze, Gleichheitsbedingungen
  // Kalendergültigkeit eines formatgerechten Werts (Fachaudit 21.12.2026, M-01):
  // Monat 1–12, Tag passend zu Monat und Schaltjahr, Stunde 0–23, Minute/Sekunde 0–59.
  // Bisher prüfte der Validator nur Länge und Ziffern („202613…" galt als gültig).
  function tageImMonat(j, m) { return new Date(Date.UTC(j, m, 0)).getUTCDate(); }
  function datumTeilFehler(j, m, t) {
    if (m < 1 || m > 12) return `Monat ${String(m).padStart(2, "0")} gibt es nicht`;
    if (t !== undefined && (t < 1 || t > tageImMonat(j === undefined ? 2024 : j, m)))
      return `Tag ${String(t).padStart(2, "0")} gibt es im Monat ${String(m).padStart(2, "0")}${j !== undefined ? "." + j : ""} nicht`;
    return null;
  }
  function zeitTeilFehler(h, mi, se) {
    if (h > 23) return `Stunde ${h} gibt es nicht`;
    if (mi > 59) return `Minute ${mi} gibt es nicht`;
    if (se !== undefined && se > 59) return `Sekunde ${se} gibt es nicht`;
    return null;
  }
  function kalenderFehler(fmt, v) {
    const n = (a, b) => Number(v.slice(a, b));
    if (fmt === "102" || fmt === "203" || fmt === "303" || fmt === "304") {
      const f = datumTeilFehler(n(0, 4), n(4, 6), n(6, 8));
      if (f || fmt === "102") return f;
      return zeitTeilFehler(n(8, 10), n(10, 12), fmt === "304" && /^\d{14}/.test(v) ? n(12, 14) : undefined);
    }
    if (fmt === "610") return datumTeilFehler(n(0, 4), n(4, 6));
    if (fmt === "501") {
      if (n(0, 2) > 24 || n(4, 6) > 24) return "Stunde über 24";
      if (n(2, 4) > 59 || n(6, 8) > 59) return "Minute über 59";
      return null;
    }
    if (fmt === "106") return datumTeilFehler(undefined, n(0, 2), n(2, 4));
    if (fmt === "104") {
      const z = v.replace("-", "");
      return datumTeilFehler(undefined, Number(z.slice(0, 2)), Number(z.slice(2, 4)))
        || datumTeilFehler(undefined, Number(z.slice(4, 6)), Number(z.slice(6, 8)));
    }
    return null;
  }

  function pruefeDtm(pk, i, seg, inst) {
    // DTM-Wertformat gegen Formatcode (2379)
    if (seg.tag === "DTM") {
      const fmt = deWert(pk, seg, "2379"), v = deWert(pk, seg, "2380");
      const kal = fmt && v && DTM_FORMATE[fmt] && DTM_FORMATE[fmt].test(v) ? kalenderFehler(fmt, v) : null;
      if (fmt && v && DTM_FORMATE[fmt] && !DTM_FORMATE[fmt].test(v))
        pk.F(i, `DTM: Wert "${v}" passt nicht zum Formatcode ${fmt}${fmt === "303" ? " (CCYYMMDDHHMM+00, UTC)" : ""}.`);
      else if (kal)
        pk.F(i, `DTM+${deWert(pk, seg, "2005")}: Wert "${v}" ist kein gültiger Zeitpunkt (${kal}).`);
      else if (fmt === "303" && v && !v.endsWith(pk.af ? pk.af.zeit.dtm303Suffix : "+00"))
        pk.F(i, `DTM: Format 303 verlangt UTC-Angabe mit Suffix "+00".`);
      else if (fmt === "303" && v) {
        const deV = (inst.des || []).find(d => d.de === "2380");
        const ub = deV ? ubNummer(deV.expr) : null;
        const fehler = ub ? pruefeUb(ub, v, pk.sparteEmpfaenger) : null;
        // Verletzt der Wert die Tagesgrenze, entscheidet der ganze Ausdruck: Ist er
        // damit sicher nicht erfüllt (Kleene „falsch"), ist das ein Fehler. Bleibt er
        // offen, weil eine Alternative von nicht auswertbaren Bedingungen abhängt
        // (z. B. Rolle des Empfängers), wird nichts gemeldet.
        const ergebnis = ub ? kleene(ubBaum(deV.expr), n => ubBlatt(pk, n, seg, v, i)) : null;
        if (fehler && ergebnis === false)
          pk.F(i, `DTM+${deWert(pk, seg, "2005")}: ${fehler}.`);
        else if (ergebnis === false) {
          // Tagesgrenze eingehalten, Ausdruck trotzdem sicher nicht erfüllt: Grund ist
          // eine Gleichheitsbedingung (55018 DTM+Z10 „[88] Wert muss identisch mit
          // DE2380 aus dem SG4 DTM+157 sein").
          const gleich = gleichheitsBefund(pk, deV.expr, seg, v, i);
          if (gleich) pk.F(i, `DTM+${deWert(pk, seg, "2005")}: ${gleich}.`);
        }
      }
    }
  }

  // NAD+MS/MR gegen den UNB
  function pruefeNadIdentitaet(pk, i, seg) {
    // NAD MS/MR: Identität mit UNB (Allg. Festlegungen)
    if (seg.tag === "NAD" && pk.af && pk.af.mpid.unbNadIdentisch) {
      const q = qualWert(pk, seg), id = deWert(pk, seg, "3039");
      if (q === "MS" && pk.mpAbs && id && id !== pk.mpAbs) pk.F(i, `NAD+MS "${id}" ≠ UNB-Absender "${pk.mpAbs}" (Allg. Festlegungen Kap. 2.13).`);
      if (q === "MR" && pk.mpEmp && id && id !== pk.mpEmp) pk.F(i, `NAD+MR "${id}" ≠ UNB-Empfänger "${pk.mpEmp}" (Allg. Festlegungen Kap. 2.13).`);
    }
  }

  // Dieselbe MP-ID hat im UNB (DE0007) und im NAD (DE3055) dieselbe vergebende Stelle, nur mit
  // anderem Code: GS1 14/9, BDEW 500/293, DVGW 502/332 (Fachaudit 3, F3-29).
  const VERGABESTELLE = ohneProto({ "14": "9", "500": "293", "502": "332" });
  function pruefeVergabestelle(pk, i, seg, inst) {
    if (seg.tag !== "NAD" || !pk.vergabe) return;
    const wer = { MS: "Absender", MR: "Empfänger" }[qualWert(pk, seg)], unb = pk.vergabe[wer];
    const nad = deWert(pk, seg, "3055");
    if (!wer || !unb || !nad || unb.id !== deWert(pk, seg, "3039")) return;
    const soll = VERGABESTELLE[unb.stelle];
    const erlaubt = echteCodes(inst.des.find(d => d.de === "3055") || {});
    if (erlaubt.length === 1 && erlaubt[0] === nad) return;   // 55074: das AHB lässt nur 9 zu
    if (soll && soll !== nad)
      pk.F(i, `NAD+${qualWert(pk, seg)} DE3055 "${nad}" passt nicht zur Codevergabestelle "${unb.stelle}" des ${wer}s im UNB — `
        + `dieselbe MP-ID, erwartet ${soll} (Allg. Festlegungen Kap. 2.13).`);
  }

  // REMADV: Der Überweisungsbetrag (SG5 MOA+12) hat bei einer selbst ausgestellten Rechnung (DOC+389/Z25)
  // das umgekehrte Vorzeichen des geforderten Betrags (MOA+9), sonst ist er gleich ([3]/[4], F3-10).
  const MINUS_RE = /Bei SG5 DOC\+([A-Z0-9]+(?: \/ [A-Z0-9]+)*) ist der Wert aus derselben SG5 MOA\+9 mit \(-1\) multipliziert/;
  function pruefeUeberweisungsbetrag(pk, i, seg, inst) {
    const m = seg.tag === "MOA" && MINUS_RE.exec(String(inst.bedingungen || ""));
    if (!m) return;
    let gefordert = "", beleg = "";
    for (let k = i - 1; k >= pk.a && !beleg; k--) {
      const s = pk.segs[k];
      if (s.tag === "MOA" && qualWert(pk, s) === "9") gefordert = deWert(pk, s, "5004");
      if (s.tag === "DOC") beleg = deWert(pk, s, "1001");
    }
    const betrag = deWert(pk, seg, "5004"), minus = m[1].split(" / ").includes(beleg);
    if (!beleg || gefordert === "" || betrag === "" || Number(betrag) === (minus ? -1 : 1) * Number(gefordert)) return;
    pk.F(i, `MOA+12 "${betrag}": bei DOC+${beleg} ist der Betrag aus MOA+9 ("${gefordert}") `
      + `${minus ? "mit (-1) multipliziert" : "unverändert"} anzugeben.`);
  }

  // Die Nummer im IDE DE7402 ist über Liste (IDE+Z01) und Vorgänge (IDE+24) hinweg eindeutig (MIG, F3-15).
  function pruefeVorgangsnummer(pk, i, seg) {
    if (seg.tag !== "IDE") return;
    const nr = deWert(pk, seg, "7402");
    if (nr && pk.vorgangsnummern.has(nr))
      pk.F(i, `IDE+${qualWert(pk, seg)} "${nr}": dieselbe Nummer steht schon im IDE+${pk.vorgangsnummern.get(nr)} — laut MIG ist sie je Liste und Vorgang eindeutig.`);
    else if (nr) pk.vorgangsnummern.set(nr, qualWert(pk, seg));
  }

  // Segmentreihenfolge (Fachaudit 21.12.2026, H-03): Die Instanzen der Prüfgrundlage
  // stehen in AHB- und damit MIG-Reihenfolge. Ein Segment darf hinter dem vorigen nur
  // dann auf eine frühere Instanz zurückspringen,
  //  - wenn es eine Segmentgruppe eröffnet (Instanz mit Gruppenausdruck sgExpr) und
  //    zwischen beiden Instanzen nur Segmentgruppen liegen (Wiederholung der Gruppe
  //    bzw. einer übergeordneten Gruppe), oder
  //  - wenn es dasselbe Segment derselben Gruppe ist (Qualifier-Varianten einer
  //    MIG-Stelle, z. B. DTM+164 vor DTM+163 — deren Reihenfolge ist frei).
  // Bisher prüfte der Validator die Reihenfolge nicht: ein BGM am Nachrichtenende
  // oder ein UNS hinter dem Lokationsteil (MSCONS) blieb unbemerkt.
  function rueckSprungErlaubt(pk, von, nach) {
    const I = pk.instanzen, ziel = I[nach], vor = I[von];
    if (!ziel || !vor) return true;
    if (ziel.seg === vor.seg && (ziel.sg || "") === (vor.sg || "")) return true;
    if (ziel.sgExpr === undefined || !ziel.sg) return false;
    for (let k = nach; k <= von; k++) if (!I[k].sg) return false;
    return true;
  }

  // Zuordnung verlässlich? Verlangt die Instanz einen Qualifier (Codeliste am
  // Qualifier-DE), muss das Segment ihn tragen. Sonst ist die Instanz nur eine
  // Ersatzzuordnung (z. B. „CCI+++E04" einer Nachricht nach älterem AHB) und taugt
  // nicht als Maßstab für die Reihenfolge.
  function sichereZuordnung(pk, seg, inst) {
    const qde = QUAL_DE[seg.tag];
    if (!qde) return true;
    const codes = echteCodes(inst.des.find(d => d.de === qde) || { codes: [] });
    return !codes.length || codes.includes(qualWert(pk, seg));
  }

  function pruefeReihenfolge(pk, i, seg, kand, idx) {
    const vor = pk.letzterIdx, vorSicher = pk.letzterSicher;
    const sicher = sichereZuordnung(pk, seg, pk.instanzen[idx]);
    pk.letzterIdx = idx;
    pk.letzterSicher = sicher;
    if (!sicher || !vorSicher) return;
    if (vor === undefined || vor < 0 || idx >= vor) return;
    if (kand.some(k => k >= vor || rueckSprungErlaubt(pk, vor, k))) return;
    const name = x => `${x.seg}${x.section ? " (" + x.section + ")" : ""}`;
    pk.F(i, `Reihenfolge: ${seg.tag}${qualWert(pk, seg) ? "+" + qualWert(pk, seg) : ""} steht laut AHB/MIG vor `
       + `${name(pk.instanzen[vor])}, in der Nachricht aber dahinter.`);
  }

  // Segmente, die eine Segmentgruppe eröffnen (Instanzen mit Gruppenstatus): SG4 -> IDE, SG10 -> CCI
  function gruppenOeffner(instanzen) {
    const o = Object.create(null);
    instanzen.forEach(x => { if (x.sg && x.sgExpr) (o[x.sg] = o[x.sg] || new Set()).add(x.seg); });
    return o;
  }

  // Ein Segment innerhalb einer Gruppe braucht deren eröffnendes Segment davor: DTM+92 vor dem
  // IDE, CAV vor dem CCI. pruefeReihenfolge hält das folgende IDE für einen neuen Vorgang und
  // schweigt (Fachaudit 3, F3-04). Die Schachtelung (Ebenen) kommt aus dem MIG.
  function pruefeGruppenanfang(pk, i, seg, kand, idx) {
    const ebenen = (pk.mig && pk.mig.gruppen) || {};
    const ebene = k => (ebenen[pk.instanzen[k].sg] || {}).ebene;
    const eroeffnet = k => (pk.oeffner[pk.instanzen[k].sg] || new Set()).has(seg.tag);
    // Gehört das Segment auch in die eröffnete Gruppe, bleibt sie offen: MOA+113 eröffnet in der
    // INVOIC die SG50 und folgt in der SG52 auf das TAX.
    const inOffener = k => (pk.offen[ebene(k)] || new Set()).has(pk.instanzen[k].sg) && !eroeffnet(k);
    if (!pk.instanzen[idx].sg || kand.some(k => ebene(k) && inOffener(k))) return;
    if (kand.every(k => pk.instanzen[k].sg && ebene(k) && pk.oeffner[pk.instanzen[k].sg] && !eroeffnet(k))) {
      const inst = pk.instanzen[idx];
      if (!pk.offenUnklar)
        pk.F(i, `Reihenfolge: ${seg.tag}${qualWert(pk, seg) ? "+" + qualWert(pk, seg) : ""} gehört laut AHB/MIG in die `
          + `Segmentgruppe ${inst.sg}, davor fehlt deren erstes Segment ${[...pk.oeffner[inst.sg]].join("/")}.`);
      return;
    }
    // Kommt das Segment als Anfang mehrerer Gruppen in Frage (TAX je Position und in der Summe),
    // gelten alle als eröffnet.
    const neu = kand.filter(k => eroeffnet(k) && ebene(k));
    if (!neu.length) return;
    pk.offen.length = Math.min(pk.offen.length, Math.min(...neu.map(ebene)));
    neu.forEach(k => { (pk.offen[ebene(k)] = pk.offen[ebene(k)] || new Set()).add(pk.instanzen[k].sg); });
    if (neu.some(k => ebene(k) === 1)) pk.offenUnklar = false;
  }

  // Ein Segment der Nachricht: Instanz zuordnen, dann die Prüfschritte.
  // CONTRL „Syntaxfehlermeldung in der Nachricht“: Der Fehlercode steht auf der Ebene des Fehlers
  // (AHB CONTRL 1.0). UCM DE0085 und DE0013 nur bei Fehlern in UNH oder UNT ([2] ∨ [3]);
  // sonst folgt SG2 („Muss [9]“) mit DE0085 im UCS oder einem UCD.
  function pruefeFehlerebene(pk) {
    let ucm = null, ucs = null;
    const el = (seg, k) => ((seg.elemente[k] || [])[0] || "").trim();
    const schluss = () => {
      if (ucs && !ucs.code && !ucs.ucd) pk.F(ucs.i, "UCS: Fehlerebene unklar — weder DE0085 (Segmentfehler, [5]) noch SG2 UCD (Datenelementfehler, [6]).");
      ucs = null;
      if (ucm && !ucm.dienst && !ucm.sg2) pk.F(ucm.i, "UCM: Fehlerebene unklar — ohne DE0013 (UNH/UNT) verlangt der AHB die Segment-Fehleranzeige SG2 UCS ([9]).");
    };
    for (let i = pk.a; i <= pk.b; i++) {
      const s = pk.segs[i];
      if (s.tag === "UCM") {
        schluss();
        ucm = { i, dienst: el(s, 4), sg2: false };
        if (el(s, 3) && !ucm.dienst)
          pk.F(i, `UCM: Fehlerebene falsch — DE0085 „${el(s, 3)}“ steht hier laut AHB nur bei Syntaxfehlern in UNH oder UNT ([2]/[3], DE0013).`);
      } else if (s.tag === "UCS" && ucm) {
        const merke = ucm; ucm = null; schluss(); ucm = merke;
        ucs = { i, code: el(s, 1), ucd: false };
        if (ucm.dienst && !ucm.sg2)
          pk.F(i, `UCS: Fehlerebene falsch — SG2 gibt es laut AHB nur, wenn SG1 UCM DE0013 fehlt ([9]); hier steht „${ucm.dienst}“.`);
        ucm.sg2 = true;
      } else if (s.tag === "UCD" && ucs) ucs.ucd = true;
    }
    schluss();
  }

  function pruefeSegment(pk, i) {
    const seg = pk.segs[i];
    if (seg.tag === "UNH" || seg.tag === "UNT") { pruefeMig(pk, i, seg); return; }
    const kand = instKandidaten(pk, seg);
    // Eine SEQ, die der AHB nicht führt, beginnt trotzdem eine neue Gruppe —
    // ihre Untersegmente gehören nicht mehr zur vorigen SEQ.
    if (!kand.length && seg.tag === "SEQ") pk.seqBlock = null;
    // Ein Segment ohne Instanz (nicht im AHB) unterbricht die Reihenfolgeprüfung: Die
    // folgenden Segmente gehören womöglich zu einer unbekannten Gruppe (z. B. eine SEQ,
    // die der AHB nicht mehr führt) — ihre Zuordnung ist dann kein verlässlicher Maßstab.
    if (!kand.length) { pk.letzterIdx = -1; pk.offenUnklar = true; }
    if (!kand.length) {
      // Manche Datengruppen beschreibt der AHB in eigenen Kapiteln statt in der
      // Prüf-ID-Tabelle (Produktpaket-Block, Kapitel 8.2). Sie stehen in
      // _engine/daten/ahb-ergaenzungen.js und gelten als belegt.
      const erg = ergaenzung(pk, seg);
      if (erg) {
        pk.H(i, `${seg.tag}${qualWert(pk, seg) ? "+" + qualWert(pk, seg) : ""}: ${erg.was || "Zusatzangabe"} `
           + `— nicht in der Prüf-ID-Tabelle, belegt durch ${erg.quelle}.`);
        pruefeMig(pk, i, seg);
        return;
      }
      const gleicherTyp = pk.instanzen.some(x => x.seg === seg.tag);
      if (pk.ausserhalbBlock) {
        const roh = (seg.elemente || []).map(e => (e || []).join(":")).join("+");
        pk.F(i, `${seg.tag}+${roh}: unter ${pk.seqBlock.label} sieht der AHB der Prüf-ID ${pk.ctx.pruefi} `
           + `dieses Segment nicht vor.`);
        pruefeMig(pk, i, seg);
        return;
      }
      pk.F(i, gleicherTyp
        ? `${seg.tag}+${qualWert(pk, seg) || ""}: Qualifier ist im AHB der Prüf-ID ${pk.ctx.pruefi} nicht vorgesehen.`
        : `Segment ${seg.tag} ist im AHB der Prüf-ID ${pk.ctx.pruefi} nicht vorgesehen.`);
      pruefeMig(pk, i, seg);
      return;
    }
    let idx = kand.find(k => k >= pk.cursor);
    if (idx === undefined) idx = kand[0]; // Wiederholung (neuer Vorgang/Position)
    pruefeReihenfolge(pk, i, seg, kand, idx);
    pruefeGruppenanfang(pk, i, seg, kand, idx);
    pk.cursor = idx;
    pk.matchZahl[idx]++;
    pk.zuordnung(i, idx);
    const inst = pk.instanzen[idx];
    if (inst.seg === "IDE" && inst.sg === "SG4") pk.vorgangNr++;
    pk.matchVorgang[idx].add(pk.vorgangNr);
    if (inst.seg === "SEQ" && inst.sg === "SG8") pk.seqBlock = seqBlockAb(pk, idx, seg);
    else if (inst.sg !== "SG8" && !pk.SEQ_KINDER[inst.sg]) pk.seqBlock = null;

    pruefeDeCodes(pk, i, seg, inst);
    pruefeDeMuss(pk, i, seg, inst);
    pruefeVorNachkomma(pk, i, seg, inst);
    pruefeDtm(pk, i, seg, inst);
    pruefeNadIdentitaet(pk, i, seg);
    pruefeVergabestelle(pk, i, seg, inst);
    pruefeUeberweisungsbetrag(pk, i, seg, inst);
    pruefeVorgangsnummer(pk, i, seg);
    pruefeMig(pk, i, seg, inst);
    pruefeCodelisten(pk, i, seg, inst, pruefeErlaubteCodes(pk, i, seg, inst, kand));
    if (seg.tag === "STS") pruefeSts(pk, i, seg);
    pruefeEbd(pk, i, seg, inst);
  }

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
  function vorgangsDtm(pk, i, qual) {
    let von = i, bis = i;
    while (von > pk.a && pk.segs[von].tag !== "IDE") von--;
    while (bis < pk.b && pk.segs[bis + 1].tag !== "IDE") bis++;
    for (let k = von; k <= bis; k++)
      if (k !== i && pk.segs[k].tag === "DTM" && qualWert(pk, pk.segs[k]) === qual) return deWert(pk, pk.segs[k], "2380");
    return null;
  }

  function gleichheitsBefund(pk, expr, seg, v, i) {
    for (const n of (String(expr).match(/\[(\d+)\]/g) || []).map(x => x.slice(1, -1))) {
      const bd = (pk.ctx.bedingungen || {})[n] || {};
      const m = GLEICH_RE.exec(String(bd.text || ""));
      if (!m) continue;
      const soll = vorgangsDtm(pk, i, m[1]);
      if (soll && soll !== v)
        return `Wert muss identisch mit DTM+${m[1]} des Vorgangs sein [${n}] — angegeben ${v}, DTM+${m[1]} ${soll}`;
    }
    return null;
  }

  function ubBlatt(pk, blatt, seg, v, i) {
    if (blatt.ub) return !pruefeUb(blatt.ub, v, pk.sparteEmpfaenger);
    const bd = (pk.ctx.bedingungen || {})[blatt.c] || {};
    const txt = String(bd.text || "").replace(/\s+/g, " ");
    if (bd.art === "hinweis" || /^Hinweis\b/.test(txt)) return true;
    if (/^Format: ZZZ = \+00$/.test(txt)) return /\+00$/.test(v);
    let m = /im selben Segment im DE2379 der Code (\d+) vorhanden/.exec(txt);
    if (m) return deWert(pk, seg, "2379") === m[1];
    m = /LOC\+172 DE3225 die ID der (Marktlokation|Messlokation) angegeben/.exec(txt);
    if (m) {
      let id = "";
      for (let k = pk.a; k <= pk.b; k++)
        if (pk.segs[k].tag === "LOC" && qualWert(pk, pk.segs[k]) === "172") { id = deWert(pk, pk.segs[k], "3225"); break; }
      if (!id) return false;
      return m[1] === "Marktlokation" ? /^\d{11}$/.test(id) : /^[A-Z]{2}[A-Z0-9]{31}$/.test(id);
    }
    m = GLEICH_RE.exec(txt);
    if (m && i != null) {
      const soll = vorgangsDtm(pk, i, m[1]);
      return soll ? soll === v : null;     // fehlt DTM+157, meldet das die Muss-Prüfung
    }
    if (bd.check) return segCheck(pk, bd.check);
    return null;
  }

  // Welches Datenelement meint „Wenn GEI+Z08 vorhanden“? Meist das Qualifier-DE; bei GEI den
  // Indikator (DE9649 ist stets Z01), bei BGM die Nachrichtenart, bei IMD Format oder Merkmal
  // („IMD+X“, „IMD++SOR“) (Fachaudit 3, F3-35).
  const CHECK_DE = ohneProto({ GEI: ["7365"], BGM: ["1001"], IMD: ["7077", "7081"] });
  function segCheck(pk, chk, bereich) {
    const des = CHECK_DE[chk.tag] || (QUAL_DE[chk.tag] ? [QUAL_DE[chk.tag]] : null);
    if (!des) return null;                   // Qualifier-Position unbekannt
    let vorhanden = false;
    const [von, bis] = bereich || [pk.a, pk.b];
    for (let i = von; i <= bis; i++) {
      const s = pk.segs[i];
      if (s.tag === chk.tag && des.some(de => deWert(pk, s, de) === chk.qual)) { vorhanden = true; break; }
    }
    return chk.neg ? !vorhanden : vorhanden;
  }

  // Bedingung eines (ggf. gemischten) Status-Ausdrucks auswerten: nur der
  // führende „Muss [...]"-Teil ist maßgeblich; ein nachfolgender Soll/Kann-Teil
  // (z. B. „Muss [47] Soll [19] ∧ [1]") wird abgeschnitten. Bedingungsausdrücke
  // enthalten nur Zahlen, Klammern und die Operatoren ∧ ∨ ⊻ — der Lauf endet am
  // ersten Buchstaben (nächstes Statuswort).
  function bedingungsAusdruck(pk, expr) {
    const m = /^Muss\s+([\[\]\d\s∧∨⊻()]+)/.exec(expr || "");
    return m ? m[1].trim() : null;
  }

  // Bedingungsnummer ab 500 (EdiGrund.ohneVoraussetzung): NEUTRAL, bei „für jede ID im SG5
  // LOC+Z17“ true/false je nach Vorkommen, sonst null.
  const NEUTRAL = "neutral";
  const JE_UNKLAR = /Bedingung|Anfrage|Ansicht|Objektcode|Kundenanlage|Code|welche|im PIA|SMGW|so oft/;

  function nichtVoraussetzung(pk, nr, text) {
    if (Grund.ohneVoraussetzung(nr, text)) return NEUTRAL;
    // [2090] der ORDERS 17118: „Für 33-stellige ID im SG2 LOC+172 (Meldepunkt) DE3225 mindestens einmal anzugeben“
    const laenge = /^Für (\d+)-stellige ID im SG\d+ LOC\+172 .*DE3225 mindestens einmal/.exec(text || "");
    if (laenge) return pk.segs.slice(pk.a, pk.b + 1).some(s => s.tag === "LOC" && qualWert(pk, s) === "172" && deWert(pk, s, "3225").length === Number(laenge[1]));
    if (nr < 1000 || !text || !Grund.JE_VORKOMMEN.test(text)) return null;
    const m = !JE_UNKLAR.test(text) && /\b([A-Z]{3})\+([A-Z0-9]{1,3}(?: ?\/ ?[A-Z0-9]{2,3})*)(?!\+)\b/.exec(text);
    if (!m || !QUAL_DE[m[1]]) return null;
    return m[2].split("/").some(q => segCheck(pk, { tag: m[1], qual: q.trim() }, pk.vorgangBereich));
  }

  function evalPflicht(pk, node) {
    if (!node) return null;
    if (node.c !== undefined) {
      if (pk.geschaltet && node.c in pk.geschaltet) return pk.geschaltet[node.c];
      const bd = (pk.ctx.bedingungen || {})[node.c];
      if (bd && bd.check && bd.check.tag) return segCheck(pk, bd.check);   // [2061] führt nur eine Zählregel
      return Number(node.c) >= 500 ? nichtVoraussetzung(pk, Number(node.c), String((bd && bd.text) || "").replace(/\s+/g, " ")) : null;
    }
    const vals = (node.nodes || []).map(n => evalPflicht(pk, n));
    if (vals.length && vals.every(v => v === NEUTRAL)) return NEUTRAL;
    if (node.op === "and") return vals.some(v => v === false) ? false : (vals.some(v => v === null) ? null : true);
    if (vals.some(v => v === NEUTRAL)) return vals.some(v => v === null || v === true) ? null : true;
    if (node.op === "or")  return vals.some(v => v === true)  ? true  : (vals.some(v => v === null) ? null : false);
    if (node.op === "xor") return vals.some(v => v === null) ? null : (vals.filter(v => v === true).length === 1);
    return null;
  }

  function pflichtWert(pk, expr) {
    if (!pk.ctx.condTree) return null;
    const a = bedingungsAusdruck(pk, expr);
    return a ? evalPflicht(pk, pk.ctx.condTree[a] || ubBaum(a)) : null;
  }

  function bedingungErfuellt(pk, expr) {
    const w = pflichtWert(pk, expr);
    return w === NEUTRAL ? true : w;
  }

  // Für die UTILMD-Maske, die ohne Nachricht entscheiden muss: Ist „Muss …“ unbedingte Pflicht?
  function istUnbedingtesMuss(expr, bedingungen) {
    return pflichtKlasse({ ctx: { condTree: {}, bedingungen: bedingungen || {} }, a: 0, b: -1, segs: [] }, expr) === "hart";
  }

  // Wie mussKlasse, aber „Muss“ nur mit Hinweis oder Wiederholbarkeit zählt als unbedingt.
  function pflichtKlasse(pk, expr) {
    const k = mussKlasse(expr);
    return k === "bedingt" && pflichtWert(pk, expr) === NEUTRAL ? "hart" : k;
  }

  // Klartext ausschließlich der als [nnn] referenzierten Bedingungen eines
  // (Code-)Ausdrucks — Paket-/Wiederholungsangaben wie [9P0..1] bleiben außen
  // vor (die eckige Klammer enthält dort keine reine Zahl). Für die Anzeige
  // fehlender Muss-Datenelemente samt ihrer Abhängigkeiten.
  function bedingungsRefsText(pk, expr, lokal) {
    const m = String(expr == null ? "" : expr).match(/\[(\d+)\]/g);
    if (!m) return "";
    return m.map(function (b) {
      const n = b.slice(1, -1);
      const bd = pk.ctx.bedingungen && pk.ctx.bedingungen[n];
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
  function fehlenErlaubtDurchCode(pk, seg, inst, de) {
    const muster = new RegExp("DE\\s*" + de + "\\s+nicht\\s+vorhanden", "i");
    const lokal = lokaleBedingungen(pk, inst.bedingungen);
    for (const andere of inst.des) {
      if (andere.de === de || !(andere.codes || []).length) continue;
      const pp = andere.pos != null ? [andere.pos, andere.sub || 0]
                                    : (DECODER[seg.tag] || {})[andere.de];
      if (!pp) continue;
      const w = wert(seg, pp[0], pp[1]).replace(/\?(.)/g, "$1").trim();
      const code = w && andere.codes.find(c => c[0] === w);
      if (!code) continue;
      for (const n of (String(code[2] || "").match(/\[(\d+)\]/g) || []).map(b => b.slice(1, -1))) {
        const bd = pk.ctx.bedingungen && pk.ctx.bedingungen[n];
        const txt = String((bd && bd.text) || lokal[n] || "").replace(/\s+/g, " ");
        if (muster.test(txt)) return true;
      }
    }
    return false;
  }

  function lokaleBedingungen(pk, text) {
    const karte = {};
    const re = /\[(\d+)\]\s*([\s\S]*?)(?=(?:\n\s*\n\s*\[\d+\])|(?:\n\s*\[\d+\])|$)/g;
    let t;
    while ((t = re.exec(String(text || "")))) karte[t[1]] = t[2].trim();
    return karte;
  }

  // Klartext der Bedingungen eines Ausdrucks (für die Warnung bei nicht
  // maschinell entscheidbaren Bedingungen — z. B. Verweise auf die
  // Ursprungs-/Stornorechnung, die aus dieser Nachricht nicht prüfbar sind).
  function bedingungsText(pk, expr) {
    const roh = bedingungsAusdruck(pk, expr) || String(expr || "");
    const nums = roh.match(/\d+/g) || [];
    return nums.map(function (n) {
      var bd = pk.ctx.bedingungen && pk.ctx.bedingungen[n];
      return bd && bd.text ? "[" + n + "] " + bd.text : "[" + n + "]";
    }).join("; ");
  }

  function bezugDatum(pk, idx) {
    const d = pk.segs[idx + 1];
    if (!d || d.tag !== "DTM") return "";
    const t = String((d.elemente[0] || [])[1] || "").replace(/\?(.)/g, "$1");
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(t);
    return m ? m[3] + "." + m[2] + "." + m[1] : "";
  }

  function konkreterBezug(pk, condText) {
    const teile = [];
    if (/Ursprung|Storno|zu stornierend|vorherig|vorangeg/i.test(condText || "")) {
      for (let i = pk.a; i <= pk.b; i++) {
        const s = pk.segs[i];
        if (!s || s.tag !== "RFF") continue;
        const q = (s.elemente[0] || [])[0];
        if (!pk.BEZUG_RFF[q]) continue;
        const wert = (s.elemente[0] || [])[1] || "";
        const dat = bezugDatum(pk, i);
        teile.push(pk.BEZUG_RFF[q] + " " + wert + (dat ? ", Belegdatum " + dat : ""));
      }
    }
    const ref = /\b([A-Z]{3})\+([A-Z0-9]{1,3})\b/.exec(condText || "");
    if (ref && QUAL_DE[ref[1]]) {
      const tag = ref[1], code = ref[2];
      let treffer = null;
      for (let j = pk.a; j <= pk.b; j++) {
        const sg = pk.segs[j];
        if (sg && sg.tag === tag && deWert(pk, sg, QUAL_DE[tag]) === code) { treffer = sg; break; }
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
  function schalterErfuellt(pk, inst) {
    const regeln = inst.schalter || [];
    if (!regeln.length) return null;
    return regeln.every(r => regelErfuellt(pk, r));
  }
  function regelErfuellt(pk, r) {
    const [von, bis] = pk.vorgangBereich || [pk.a, pk.b];
    const da = pk.segs.slice(von, bis + 1).some(seg => seg.tag === r.seg
      && (seg.elemente || []).some((el, k) => k > 0 && (r.mitEbd ? r.mitEbd.includes(el[0] + ":" + el[1]) : el.some(x => r.codes.includes(x)))));
    return r.art === "code_fehlt" ? !da : da;
  }
  // Damit sind auch die Bedingungsnummern der Regeln entschieden: { "480": true }. Eine Regel für
  // „[479] ⊻ [480]“ steht bei der ersten Nummer, die übrigen zählen als nicht erfüllt.
  // Bei mehreren Vorgängen ohne Bezug auf einen davon bleibt die Nummer offen.
  function geschalteteNummern(pk, inst) {
    const werte = {};
    if (pk.vorgangNr > 1 && !pk.vorgangBereich) return werte;
    (inst.schalter || []).filter(r => !r.abgeleitet).forEach(r =>
      String(r.nr).split("/").forEach((nr, k) => { werte[nr] = k === 0 && regelErfuellt(pk, r); }));
    return werte;
  }

  // Fehlendes Pflichtsegment; `gruppe`: Es eröffnet eine Segmentgruppe, die ganz fehlt.
  function fehlt(pk, inst, text, gruppe) {
    pk.fehlendeMuss.push(text);
    pk.fehlendeStellen.push({ inst, text, gruppe: !!gruppe });
  }

  function validiereNachricht(pk, a, b) {
    pk = Object.create(pk);
    pk.a = a;
    pk.b = b;
    const unh = pk.segs[pk.a];
    const kennung = [0, 1, 2, 3, 4].map(k => wert(unh, 1, k)).join(":");
    if (pk.ctx.unhSoll && kennung !== pk.ctx.unhSoll)
      pk.F(pk.a, `UNH-Kennung "${kennung}" ≠ erwartet "${pk.ctx.unhSoll}" (${pk.ctx.format} ${pk.ctx.stand}).`);
    // UNT-Kontrolle
    const unt = pk.segs[pk.b].tag === "UNT" ? pk.segs[pk.b] : null;
    if (unt) {
      const n = Number(wert(unt, 0, 0));
      if (n !== pk.b - pk.a + 1) pk.F(pk.b, `UNT DE0074: ${n} gemeldet, tatsächlich ${pk.b - pk.a + 1} Segmente (UNH bis UNT).`);
      if (wert(unt, 1, 0) !== wert(unh, 0, 0)) pk.F(pk.b, `UNT DE0062 "${wert(unt, 1, 0)}" ≠ UNH-Referenz "${wert(unh, 0, 0)}".`);
    }
    if (!pk.ctx.meta || !pk.ctx.meta.instanzen) {
      for (let i = pk.a; i <= pk.b; i++) { pruefeMig(pk, i, pk.segs[i]); pruefeCodelisten(pk, i, pk.segs[i]); }
      return;
    }

    pk.instanzen = pk.ctx.meta.instanzen;
    pk.matchZahl = new Array(pk.instanzen.length).fill(0);
    // Vorgang je Treffer (UTILMD: jedes SG4 IDE beginnt einen Vorgang; 0 = Kopf).
    // Die Ketten-Aktivierung wertet damit je Vorgang aus (Audit G4, 07.12.2026).
    pk.matchVorgang = pk.instanzen.map(() => new Set());
    pk.vorgangNr = 0;
    pk.vorgangsnummern = new Map();
    pk.cursor = 0;
    pk.letzterIdx = -1;
    pk.oeffner = gruppenOeffner(pk.instanzen);
    pk.offen = [];             // je MIG-Ebene die eröffneten Segmentgruppen (Set)
    pk.offenUnklar = false;    // nach einem Segment, das der AHB nicht führt
    // SEQ-Block (UTILMD: SG8 SEQ mit den Untergruppen SG9/SG10). Die Instanzen der
    // Formularstruktur stehen in AHB-Reihenfolge: Auf eine SG8-SEQ folgen ihre
    // SG8-Segmente (RFF, PIA …) und die SG9/SG10-Segmente bis zur nächsten SEQ.
    // Ein CCI/CAV/QTY einer SG9/SG10 gehört zu der SEQ, unter der es steht. Ohne
    // diese Bindung ordnete der Validator ein „CCI+++ZA8" unter SEQ+Z27 der
    // gleichnamigen Instanz einer ANDEREN SEQ zu und meldete dort fehlende
    // Pflichtangaben, statt zu sagen, dass der AHB das Segment unter SEQ+Z27
    // nicht (mehr) führt (conuti 55043/55168/55169, AHB S2.2 Änd-ID 27313).
    pk.SEQ_KINDER = ohneProto({ SG9: 1, SG10: 1 });
    pk.seqBlock = null;   // { start, ende, label }
    pk.ausserhalbBlock = false;

    // SEQ-gebunden: die Nicht-SEQ-Segmente der SG8 (RFF, PIA …) und die SG9/SG10 —
    // sie gehören zu der SEQ, unter der sie stehen.
    pk.seqGebunden = k => pk.SEQ_KINDER[pk.instanzen[k].sg]
      || (pk.instanzen[k].sg === "SG8" && pk.instanzen[k].seg !== "SEQ");








    for (let i = pk.a; i <= pk.b; i++) pruefeSegment(pk, i);

    // APERAK: Lage der Referenzen (15.12.2026). RFF+AGO und RFF+TN gibt es in SG2
    // (Anerkennungsmeldung) und in SG5 (Fehlermeldung); die Zuordnung über Tag und
    // Qualifier allein unterscheidet das nicht. In der Nachricht trennt das erste ERC
    // die Kopfreferenzen (SG2) von den Fehlerblöcken (SG4/SG5). Laut AHB APERAK:
    //   SG2 nur ACE (+ AGO, TN in der Anerkennung); SG5 ACW, AGO, TN, Z08;
    //   SG5 RFF+Z08 Muss [8] „Wenn SG4 ERC+Z16 vorhanden“.
    if (/^APERAK_/.test(String(pk.ctx.pruefi || ""))) {
      const qualVon = x => { const d = x.des.find(e => e.de === "1153"); return d ? echteCodes(d)[0] : ""; };
      const rffIn = sg => new Set(pk.instanzen.filter(x => x.sg === sg && x.seg === "RFF").map(qualVon).filter(Boolean));
      const sg2 = rffIn("SG2"), sg5 = rffIn("SG5");
      const bloecke = [];
      let block = null;
      for (let i = pk.a; i <= pk.b; i++) {
        const s = pk.segs[i];
        if (s.tag === "ERC") { block = { i, code: deWert(pk, s, "9321"), rff: new Set() }; bloecke.push(block); continue; }
        if (s.tag !== "RFF") continue;
        const q = qualWert(pk, s);
        if (!block) {
          if (!sg2.has(q) && sg5.has(q))
            pk.F(i, `RFF+${q} steht vor dem ersten ERC (SG2) — im AHB der Prüf-ID ${pk.ctx.pruefi} nur in SG5 vorgesehen.`);
          continue;
        }
        block.rff.add(q);
        if (!sg5.has(q) && sg2.has(q))
          pk.F(i, `RFF+${q} steht nach ERC (SG5) — im AHB der Prüf-ID ${pk.ctx.pruefi} nur in SG2 vorgesehen.`);
        if (q === "Z08" && sg5.has("Z08") && block.code !== "Z16")
          pk.F(i, `RFF+Z08 zu ERC ${block.code}: laut AHB nur bei ERC+Z16 vorgesehen ([8]).`);
      }
      const mussSg5 = pk.instanzen.filter(x => x.sg === "SG5" && x.seg === "RFF" && x.expr === "Muss"
        && x.sgExpr === "Muss").map(qualVon).filter(Boolean);
      bloecke.forEach(bl => mussSg5.forEach(q => {
        if (!bl.rff.has(q))
          pk.F(bl.i, `ERC ${bl.code}: Pflichtreferenz SG5 RFF+${q} fehlt (AHB der Prüf-ID ${pk.ctx.pruefi}).`);
      }));
    }

    if (/^CONTRL_/.test(String(pk.ctx.pruefi || ""))) pruefeFehlerebene(pk);

    // Wiederholungsprüfung auf Nachrichtenebene: eine Instanz OHNE Segmentgruppe
    // (BGM, DTM+137, RFF+Z13 …) darf laut MIG-Segmentlage (maxWdh = 1) nur einmal
    // vorkommen. Ein Duplikat (z. B. zweites BGM) blieb bisher unbeanstandet, weil
    // beide Vorkommen derselben Instanz zugeordnet wurden. Gruppen-Instanzen
    // bleiben außen vor — ihre Wiederholung ist die Wiederholung der Gruppe.
    pk.instanzen.forEach((inst, idx) => {
      if (inst.sg || pk.matchZahl[idx] <= 1) return;
      const wdh = (pk.mig.maxWdh || {})[inst.seg];
      if (wdh !== 1) return;
      const qde = QUAL_DE[inst.seg];
      const deE = qde ? inst.des.find(d => d.de === qde) : null;
      const ec = deE ? echteCodes(deE) : [];
      const q = ec.length === 1 ? "+" + ec[0] : "";
      pk.global_.meldungen.push(`${inst.seg}${q}: ${pk.matchZahl[idx]}× in der Nachricht, `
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
      for (let i = pk.a; i <= pk.b; i++) {
        if (pk.segs[i].tag === "NAD" && deWert(pk, pk.segs[i], "3035") === q) n++;
      }
      const imAhb = pk.instanzen.filter(inst => inst.seg === "NAD" && (inst.des || []).some(
        d => d.de === "3035" && (d.codes || []).some(c => c[0] === q))).length;
      const erlaubt = Math.max(1, imAhb);
      if (n > erlaubt) pk.global_.meldungen.push(`NAD+${q}: ${n}× in der Nachricht — laut Allg. `
        + `Festlegungen (Kap. 2.13) ist je Nachricht nur ein NAD+${q} (Marktpartner-Identität) vorgesehen`
        + (erlaubt > 1 ? ` (das AHB dieser Prüf-ID führt ${erlaubt})` : "") + `.`);
    }

    // Fehlende Muss-Instanzen: auf Nachrichtenebene (ohne SG) immer, innerhalb
    // von Gruppen nur in Blöcken (zusammenhängenden Gruppenläufen), die in der
    // Nachricht tatsächlich verwendet werden - optionale Zweige schlagen so
    // nicht an, fehlende Muss-Segmente aktiver Gruppen schon.
    const blockVon = new Array(pk.instanzen.length).fill(-1);
    let blockId = -1, prevSg = "__";
    // Ein Block ist EINE Segmentgruppe: Er beginnt beim Wechsel der Gruppe und
    // zusätzlich bei jedem Segment, das einen eigenen Gruppenstatus (sgExpr)
    // trägt — das ist im AHB das gruppeneröffnende Segment (11 869 von 11 870
    // Fällen). Ohne diese Trennung bildeten aufeinanderfolgende Gruppen gleicher
    // Nummer einen gemeinsamen Block: In UTILMD 55074 war SG8 SEQ+Z15 (Tranche,
    // „Muss [2307]") mit der vorhandenen SG8 SEQ+Z02 verschmolzen, und der
    // Validator verlangte RFF+Z20 auch ohne Tranche (Referenzlauf conuti 05.12.2026).
    pk.instanzen.forEach((inst, idx) => {
      if (inst.sg !== prevSg || (inst.sg && inst.sgExpr)) { blockId++; prevSg = inst.sg; }
      blockVon[idx] = blockId;
    });
    const aktiveBloecke = new Set();
    pk.instanzen.forEach((inst, idx) => { if (pk.matchZahl[idx]) aktiveBloecke.add(blockVon[idx]); });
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
    pk.instanzen.forEach((inst, idx) => { if (pk.matchZahl[idx]) bediente.add(signatur(inst)); });


    // Konkreter Bezug einer nicht auflösbaren Bedingung: Verweist sie auf eine
    // Ursprungs-/Vorgängernachricht, wird deren Referenz (RFF+OI/ACW/TN) samt
    // Belegdatum (folgendes DTM) ausgegeben — so hat der Prüfer die DAR und das
    // Erstellungsdatum der Bezugsnachricht direkt zur Hand. Nennt die Bedingung
    // ein Segment DIESER Nachricht (z. B. NAD+MR, MOA+113), wird dessen
    // Vorhandensein/Wert gezeigt.
    pk.BEZUG_RFF = ohneProto({ OI: "Ursprungsrechnung", ACW: "vorherige Nachricht", TN: "referenzierter Vorgang" });


    // Ein CAV (Merkmalswert) gehört zum vorangehenden CCI (Merkmal) derselben
    // Segmentgruppe; sein Pflichtstatus kann nie über dem des CCI liegen. Fehlt
    // dem CAV in der Extraktion die Gruppenangabe (sgExpr), erbt es die des
    // zugehörigen CCI im selben Block — sonst meldet der Validator ein hartes
    // CAV-Muss, obwohl das zugehörige Merkmal nur bedingt/Soll ist (belegt an
    // UTILMD 55218 CAV+Z22 „Verbrauchsaufteilung temperaturabhängige
    // Marktlokation": CCI trägt „Soll [166]", das CAV hatte keine sgExpr).
    const effSgExpr = pk.instanzen.map(i => i.sgExpr);
    const letztesCciSg = {};
    pk.instanzen.forEach((inst, idx) => {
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
    const gruppenStatusBekannt = pk.instanzen.some(i => i.sg && i.sgExpr) ||
      !pk.instanzen.some(i => i.sg);

    pk.instanzen.forEach((inst, idx) => {
      if (["UNH", "UNT", "UNB", "UNZ"].includes(inst.seg)) return;
      if (inst.sg && !aktiveBloecke.has(blockVon[idx])) return;
      if (inst.sg && bediente.has(signatur(inst)) && !pk.matchZahl[idx]) return;
      if (schalterErfuellt(pk, inst) === false) return;   // Bedingung trifft nicht zu
      pk.geschaltet = geschalteteNummern(pk, inst);
      const klasse = pflichtKlasse(pk, inst.expr);
      if (klasse && !pk.matchZahl[idx]) {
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
          pk.bedingteMuss.push(`${label} — Pflicht nicht entscheidbar: Der AHB-Status ` +
            `der Segmentgruppe ${inst.sg} ist in der Prüfgrundlage nicht hinterlegt ` +
            `(Extraktionslücke, betrifft APERAK/CONTRL). Bitte im AHB nachsehen.`);
          return;
        }
        const grpKlasse = sgExpr ? pflichtKlasse(pk, sgExpr) : "hart";
        if (klasse === "hart" && grpKlasse === "hart") { fehlt(pk, inst, label); return; }
        // Maßgeblichen Bedingungsausdruck bestimmen: die konditionale Ebene
        // (bevorzugt die Gruppe, sonst das Segment selbst) auswerten.
        const condExpr = grpKlasse === "bedingt" ? sgExpr
          : (klasse === "bedingt" ? inst.expr : sgExpr);
        const erg = bedingungErfuellt(pk, condExpr) !== null
          ? bedingungErfuellt(pk, condExpr)
          : bedingungErfuellt(pk, klasse === "bedingt" ? inst.expr : sgExpr); // true/false/null
        if (erg === true) fehlt(pk, inst, `${label} — Bedingung erfüllt (${condExpr})`);
        else if (erg === false) { /* Bedingung trifft nicht zu: Segment nicht erforderlich */ }
        else {
          const txt = bedingungsText(pk, condExpr);
          const bezug = konkreterBezug(pk, txt);
          pk.bedingteMuss.push(`${label} — bedingtes Muss${txt ? ", abhängig von: " + txt : ' (Gruppe „' + (sgExpr || inst.expr) + '")'}${bezug ? " → " + bezug : ""}`);
        }
      }
    });

    // Je Wiederholung einer Gruppe: Die Prüfung oben fragt nur, ob ein Segment irgendwo in der Nachricht steht. Fehlte das
    // RFF+Z46 nach einem von zwei NAD+DP, blieb das unbemerkt. Gemeldet werden nur unbedingte Muss-Segmente („Muss“ ohne Bedingung).
    const pruefeWiederholung = w => {
      if (!w || w.unklar) return;
      pk.instanzen.forEach((inst, idx) => {
        if (blockVon[idx] !== w.block || idx === w.start || inst.expr !== "Muss" || schalterErfuellt(pk, inst) === false) return;
        const qde = QUAL_DE[inst.seg], deE = qde ? inst.des.find(d => d.de === qde) : null, codes = deE ? echteCodes(deE) : [];
        if (w.stellen.some(i => pk.segs[i].tag === inst.seg && (!codes.length || codes.includes(qualWert(pk, pk.segs[i]))))) return;
        const label = `${inst.seg}${codes.length === 1 ? "+" + codes[0] : ""}${inst.section ? " (" + inst.section + ")" : ""}`;
        if (!pk.fehlendeMuss.some(m => m === label)) pk.F(w.stellen[0], `Nach diesem Segment fehlt ${label}: laut AHB in jeder Wiederholung der Segmentgruppe ${inst.sg} Muss.`);
      });
    };
    let wdh = null;
    for (let i = pk.a; i <= pk.b; i++) {
      const idx = pk.instanzVon(i);
      if (idx === undefined) { if (wdh) wdh.unklar = true; continue; }
      const block = blockVon[idx], start = blockVon.indexOf(block);
      if (pk.instanzen[idx].sg && idx === start) { pruefeWiederholung(wdh); wdh = { block, start, stellen: [i] }; }
      else if (wdh && wdh.block === block) wdh.stellen.push(i);
      else { pruefeWiederholung(wdh); wdh = null; }
    }
    pruefeWiederholung(wdh);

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
    const gruppenEbene = (pk.mig && pk.mig.gruppen) || {};
    // Mehrere Vorgänge (UTILMD, mehrere SG4 IDE): je Vorgang getrennt auswerten —
    // sonst „erfüllte" Vorgang 1 die Pflichtgruppen von Vorgang 2 (Audit G4). Der
    // Kopf (Vorgang 0) gilt für alle Vorgänge als vorhanden.
    const vorgaenge = pk.vorgangNr;
    const ersteIde = pk.instanzen.findIndex(x => x.seg === "IDE" && x.sg === "SG4");
    // Lauf 0 prüft den Kopf einmal für die ganze Nachricht: Ohne ihn blieb ab zwei Vorgängen
    // ein fehlendes NAD+MS oder NAD+MR unbemerkt (Fachaudit 3, F3-03).
    const kettenLaeufe = vorgaenge > 1 && ersteIde >= 0
      ? Array.from({ length: vorgaenge + 1 }, (_, n) => n) : [null];
    const ideStellen = [];
    for (let i = pk.a; i <= pk.b; i++) if (pk.segs[i].tag === "IDE") ideStellen.push(i);
    // Untergruppe ohne ihre übergeordnete Gruppe: SG30 (CCI, CAV) ohne ein LIN der SG29
    if (Object.keys(gruppenEbene).length && gruppenStatusBekannt) {
      const stapel = [], elternSg = {}, vorhanden = new Set();
      pk.instanzen.forEach((inst, idx) => {
        const ebene = inst.sg && (gruppenEbene[inst.sg] || {}).ebene;
        if (!ebene) return;
        stapel.length = ebene; stapel[ebene] = inst.sg;
        if (ebene > 1 && stapel[ebene - 1]) elternSg[inst.sg] = stapel[ebene - 1];
        if (pk.matchZahl[idx]) vorhanden.add(inst.sg);
      });
      vorhanden.forEach(sg => { if (elternSg[sg] && !vorhanden.has(elternSg[sg]))
        pk.global_.meldungen.push(`Segmentgruppe ${sg} steht ohne die übergeordnete Segmentgruppe ${elternSg[sg]} in der Nachricht.`); });
    }
    if (Object.keys(gruppenEbene).length && gruppenStatusBekannt) kettenLaeufe.forEach(vNr => {
      // „Für jede ID im SG5 LOC+Z17 …“ meint die ID desselben Vorgangs
      pk.vorgangBereich = vNr ? [ideStellen[vNr - 1], (ideStellen[vNr] || pk.b + 1) - 1] : null;
      const getroffen = idx => !vNr ? pk.matchZahl[idx] > 0
        : (pk.matchVorgang[idx].has(vNr) || pk.matchVorgang[idx].has(0));
      const aktiv = new Set(), bedient = new Set();
      pk.instanzen.forEach((inst, idx) => { if (getroffen(idx)) { aktiv.add(blockVon[idx]); bedient.add(signatur(inst)); } });
      const zusatz = vNr ? ` (Vorgang ${vNr})` : "";
      const stapel = [];
      let letzterBlock = -2;
      pk.instanzen.forEach((inst, idx) => {
        const blk = blockVon[idx];
        if (blk === letzterBlock) return;          // nur den Blockanfang betrachten
        letzterBlock = blk;
        if (!inst.sg) return;
        const ebene = (gruppenEbene[inst.sg] || {}).ebene;
        if (!ebene) return;
        const eltern = ebene === 1 ? -1 : stapel[ebene - 1];
        if (!inst.sgExpr) return;                  // Fortsetzung, kein Gruppenstart
        stapel[ebene] = blk; stapel.length = ebene + 1;
        // Kopfgruppen und die IDE selbst nur in Lauf 0: Eine Liste führt IDE+Z01 einmal und
        // danach je Eintrag ein IDE+24.
        if (vNr !== null && (idx < ersteIde || inst.seg === "IDE") !== (vNr === 0)) return;
        if (eltern === undefined) return;          // Elternteil unbekannt
        if (eltern !== -1 && !aktiv.has(eltern)) return;
        if (aktiv.has(blk)) return;                // Gruppe ist vorhanden
        if (bedient.has(signatur(inst))) return;   // gleichwertige Variante vorhanden
        if (schalterErfuellt(pk, inst) === false) return;
        pk.geschaltet = geschalteteNummern(pk, inst);
        // Pflicht der Gruppe UND ihres eröffnenden Segments: Im AHB kann der
        // Gruppenstatus „Muss" lauten, das Segment selbst aber bedingt sein — so
        // in Gas 44002 die SG6 („Muss", erfüllt durch RFF+Z13) mit RFF+Z18
        // „Muss [636]". Dann ist nur bei erfüllter Segmentbedingung zu melden.
        const kG = pflichtKlasse(pk, inst.sgExpr);
        const kS = inst.expr ? pflichtKlasse(pk, inst.expr) : "hart";
        if (!kG || !kS) return;
        const klasse = kG === "hart" && kS === "hart" ? "hart" : "bedingt";
        const qde = QUAL_DE[inst.seg];
        const deE = qde ? inst.des.find(d => d.de === qde) : null;
        const ec = deE ? echteCodes(deE) : [];
        const label = `${inst.seg}${ec.length === 1 ? "+" + ec[0] : ""}` +
          `${inst.section ? " (" + inst.section + ")" : ""}`;
        if (klasse === "hart")
          fehlt(pk, inst, `${label}${zusatz} — die Segmentgruppe ${inst.sg} fehlt vollständig (AHB: Muss)`, true);
        else {
          const ergG = kG === "hart" ? true : bedingungErfuellt(pk, inst.sgExpr);
          const ergS = kS === "hart" ? true : bedingungErfuellt(pk, inst.expr);
          if (ergG === true && ergS === true) {
            const ausdruck = [kG === "bedingt" ? inst.sgExpr : "", kS === "bedingt" ? inst.expr : ""]
              .filter(Boolean).join("; ");
            fehlt(pk, inst, `${label}${zusatz} — die Segmentgruppe ${inst.sg} fehlt vollständig, ` +
              `Bedingung erfüllt (${ausdruck})`, true);
          }
        }
      });
    });
    pk.vorgangBereich = pk.geschaltet = null;
  }

  function validiere(parsed, ctx) {
    const pk = {};   // Prüfkontext der gehobenen Funktionen
    pk.parsed = parsed;
    pk.ctx = ctx;
    const zeilen = pk.parsed.segmente.map((s, i) => ({
      index: i, raw: s.raw, tag: s.tag, meldungen: [], hinweise: [] }));
    pk.F = (i, txt) => zeilen[i].meldungen.push(txt);
    pk.H = (i, txt) => zeilen[i].hinweise.push(txt);
    pk.instanzVon = i => zeilen[i].instanz;
    pk.zuordnung = (i, idx) => { zeilen[i].instanz = idx; };   // Stelle im AHB, für lesbare Ansichten
    pk.global_ = { meldungen: [], hinweise: [] };
    pk.parsed.fehler.forEach(f => pk.global_.meldungen.push(f));

    pk.segs = pk.parsed.segmente;
    pk.cl = pk.ctx.codelisten || {};
    pk.mig = pk.ctx.migFormat || { felder: {}, maxWdh: {} };
    pk.af = pk.ctx.afRegeln || null;

    // ---- Rahmen: UNA/UNB/UNZ ----------------------------------------------
    const iUNB = pk.segs.findIndex(s => s.tag === "UNB");
    const iUNZ = pk.segs.findIndex(s => s.tag === "UNZ");
    let unbRef = ""; pk.mpAbs = ""; pk.mpEmp = "";
    // Sparte des Empfängers für [UB3] („Tagesgrenze nach Sparte des Empfängers"):
    // Codevergabestelle im UNB (500 BDEW → Strom, 502 DVGW → Gas); ersatzweise
    // NAD+MR DE3055 (293 → Strom, 332 → Gas). Sonst unbekannt.
    pk.sparteEmpfaenger = null;
    // Eine UNA mit anderen Trennzeichen ist zulässig (AF 6.1d, Kap. 5: „um den Empfänger
    // … darüber zu unterrichten, dass andere Trennzeichen als die Standardtrennzeichen
    // benutzt werden“; Kap. 2.18) — kein Befund mehr (bis 14.12.2026 Hinweis EG-R02).
    if (iUNB >= 0) {
      const unb = pk.segs[iUNB];
      const syntax = wert(unb, 0, 0), sver = wert(unb, 0, 1);
      if (pk.af && (syntax !== pk.af.zeichensatz.syntaxKennung || sver !== pk.af.zeichensatz.syntaxVersion))
        pk.F(iUNB, `UNB DE0001/0002: erwartet ${pk.af.zeichensatz.syntaxKennung}:${pk.af.zeichensatz.syntaxVersion}, gefunden ${syntax}:${sver}`);
      pk.mpAbs = wert(unb, 1, 0); pk.mpEmp = wert(unb, 2, 0);
      pk.sparteEmpfaenger = { "500": "Strom", "502": "Gas" }[wert(unb, 2, 1)] || null;
      for (const [wer, mp, el] of [["Absender", pk.mpAbs, 1], ["Empfänger", pk.mpEmp, 2]]) {
        if (!/^\d{13}$/.test(mp)) pk.F(iUNB, `MP-ID ${wer} "${mp}": MP-IDs sind 13-stellig numerisch (Allg. Festlegungen Kap. 2.13).`);
        else if (mp.startsWith("4") && pk.ctx.gs1Pruefziffer && pk.ctx.gs1Pruefziffer(mp.slice(0, 12)) !== mp[12])
          pk.F(iUNB, `MP-ID ${wer} "${mp}": GS1/GLN-Prüfziffer falsch (erwartet ${pk.ctx.gs1Pruefziffer(mp.slice(0, 12))}).`);
        const q = wert(unb, el, 1);
        (pk.vergabe = pk.vergabe || {})[wer] = { id: mp, stelle: q };
        if (q && !["14", "500", "502"].includes(q)) pk.H(iUNB, `UNB: unübliche Codevergabestelle "${q}" für ${wer} (14=GS1, 500=BDEW, 502=DVGW).`);
      }
      const dat = wert(unb, 3, 0), zeit = wert(unb, 3, 1);
      if (!/^\d{6}$/.test(dat) || !/^\d{4}$/.test(zeit)) pk.F(iUNB, `UNB S004: Datum/Zeit erwartet als JJMMTT:HHMM, gefunden "${dat}:${zeit}"`);
      unbRef = wert(unb, 4, 0);
      if (!unbRef) pk.F(iUNB, "UNB DE0020: Datenaustauschreferenz fehlt.");
      // UNB-Angaben der Prüf-ID (AHB MSCONS führt den UNB je Anwendungsfall: Anwendungs-
      // referenz DE0026 TL/EM/VL, Codevergabestelle DE0007 je Sparte), 18.12.2026.
      const unbInst = pk.ctx.meta && (pk.ctx.meta.instanzen || []).find(x => x.seg === "UNB");
      if (unbInst) {
        const d26 = unbInst.des.find(d => d.de === "0026");
        const c26 = d26 ? echteCodes(d26) : [];
        const v26 = wert(unb, 6, 0);
        if (c26.length && !v26)
          pk.F(iUNB, `UNB DE0026 (Anwendungsreferenz) fehlt — laut AHB der Prüf-ID ${pk.ctx.pruefi}: ${c26.join(", ")}.`);
        else if (c26.length && c26.indexOf(v26) < 0)
          pk.F(iUNB, `UNB DE0026 (Anwendungsreferenz) "${v26}": laut AHB der Prüf-ID ${pk.ctx.pruefi} zulässig sind ${c26.join(", ")}.`);
        const d07 = unbInst.des.filter(d => d.de === "0007");
        [["Absender", 1], ["Empfänger", 2]].forEach(([wer, el], k) => {
          const c07 = d07[k] ? echteCodes(d07[k]) : [];
          const q = wert(unb, el, 1);
          if (q && c07.length && c07.indexOf(q) < 0)
            pk.F(iUNB, `UNB DE0007 (Codevergabestelle ${wer}) "${q}": laut AHB der Prüf-ID ${pk.ctx.pruefi} zulässig sind ${c07.join(", ")}.`);
        });
      }
    } else {
      pk.global_.meldungen.push("Kein UNB-Segment (Nutzdaten-Kopf) gefunden.");
    }
    if (iUNZ >= 0) {
      const unz = pk.segs[iUNZ];
      const anzahl = Number(wert(unz, 0, 0));
      const nachrichten = pk.segs.filter(s => s.tag === "UNH").length;
      if (anzahl !== nachrichten) pk.F(iUNZ, `UNZ DE0036: ${anzahl} gemeldet, aber ${nachrichten} Nachricht(en) (UNH) enthalten.`);
      if (unbRef && wert(unz, 1, 0) !== unbRef) pk.F(iUNZ, `UNZ DE0020 "${wert(unz, 1, 0)}" ≠ UNB-Referenz "${unbRef}".`);
    } else if (iUNB >= 0) {
      pk.global_.meldungen.push("Kein UNZ-Segment (Nutzdaten-Ende) gefunden.");
    }

    // ---- Nachrichten (UNH..UNT) -------------------------------------------
    const nachrichten = [];
    let start = -1;
    pk.segs.forEach((s, i) => {
      if (s.tag === "UNH") start = i;
      if (s.tag === "UNT" && start >= 0) { nachrichten.push([start, i]); start = -1; }
    });
    if (start >= 0) { pk.global_.meldungen.push("UNH ohne abschließendes UNT."); nachrichten.push([start, pk.segs.length - 1]); }
    dateiBefunde(pk.parsed).forEach(m => pk.global_.meldungen.push(m));

    if (!pk.sparteEmpfaenger) {
      const nadMr = pk.segs.find(s => s.tag === "NAD" && wert(s, 0, 0) === "MR");
      pk.sparteEmpfaenger = nadMr ? ({ "293": "Strom", "332": "Gas" }[wert(nadMr, 1, 2)] || null) : null;
    }
    pk.fehlendeMuss = [];
    pk.fehlendeStellen = [];      // dazu die Stellen der Prüfgrundlage: { inst, text, gruppe }
    pk.bedingteMuss = [];
    for (const [a, b] of nachrichten) {
      validiereNachricht(pk, a, b);
    }











    // ---- Ergebnis ----------------------------------------------------------
    zeilen.forEach(z => { z.status = z.meldungen.length ? "fehler" : "ok"; });
    const fehlerSumme = zeilen.reduce((n, z) => n + z.meldungen.length, 0) +
      pk.global_.meldungen.length + pk.fehlendeMuss.length;
    return {
      zeilen, global: pk.global_, fehlendeMuss: pk.fehlendeMuss, fehlendeStellen: pk.fehlendeStellen, bedingteMuss: pk.bedingteMuss,
      zusammenfassung: {
        segmente: zeilen.length,
        fehler: fehlerSumme,
        hinweise: zeilen.reduce((n, z) => n + z.hinweise.length, 0) + pk.global_.hinweise.length,
        bedingteMuss: pk.bedingteMuss.length,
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
                befundId, befundListe, BEFUND_KATALOG, dateiBefunde, istUnbedingtesMuss, segCheck };
  global.AhbValidator = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
