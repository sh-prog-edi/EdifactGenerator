// _engine/ahb-form-engine.js
// ------------------------------------------------------------------
// Universelle AHB-Formular-Engine (zentral, formatübergreifend).
//
// Grundlage ist die "Formular-Meta" je Prüf-ID (erzeugt mit
// scripts/ahb_form_meta.py aus der AHB-Extraktion): die geordnete Liste aller
// Segmentinstanzen mit Datenelementen, Codelisten und Muss/Soll/Kann-Ausdrücken.
// Daraus werden Formular UND EDIFACT-Nachricht segmentgenau erzeugt.
//
// Verwendung (Seiten-Glue):
//   AhbFormEngine.konfiguriere({ formatConfig, darPrefix: "ORD",
//                                posSgRegex: /^SG(29|30|34|38)$/ });
//   AhbFormEngine.renderFor(pruefi, meta);     // baut #kopfFelder/#posListe auf
//   AhbFormEngine.generate(pruefi, meta);      // erzeugt Nachricht nach #ediOut
//
// Erwartete DOM-IDs: kopfFelder, posListe, panelPositionen, ediOut, errorBox,
// okBox, absender, empfaenger, kontaktMail. (Konvention aller Generator-Seiten.)
//
// Emitter decken die in den MaKo-AHBs vorkommenden Segmenttypen ab; unbekannte
// Typen werden als Hinweis gemeldet statt still verschluckt.
// ------------------------------------------------------------------
(function (global) {
  "use strict";

  const $ = id => document.getElementById(id);
  let CFG = { formatConfig: null, darPrefix: "EDI", posSgRegex: /^SG(29|30|34|38)$/ };
  let posCount = 0;
  let aktuelleMeta = null;
  let aktuellePruefi = null;
  let aktuelleRef = "";   // Nachrichtenreferenz (UNB/UNH/BGM/IDE/UNT/UNZ), je Formular neu

  // ---- Kuratierte Sicht (Feldauswahl-Umbau, Phase 2) ----------------------
  // Die kuratierten Masken rendern ihr Formular selbst (schlankes Profil-Modul,
  // _engine/utilmd-maske.js) und melden der Engine nur die Zuordnung ihrer
  // Feld-IDs auf die Instanzfelder der Formular-Meta. Die ERZEUGUNG läuft dann
  // ausschließlich hier — ein Erzeugungsweg für Vollformular und Maske.
  //   setzeSicht({
  //     alias:        { "<pfad>_<k>": "<DOM-Feld-ID>", … },
  //     posAktiv:     true,        // genau eine Position (SG4-Vorgang) emittieren
  //     zeitraumWdh:  () => [...], // weitere Verwendungszeitraum-Wiederholungen ("2", …)
  //     zusatzSegmente: (inst, pfad, ctx) => {…}, // z. B. Produktpaket nach einer Instanz
  //   })
  // setzeSicht(null) schaltet zurück auf das Vollformular-Verhalten.
  let SICHT = null;
  function setzeSicht(s) { SICHT = s || null; }
  // DOM-ID eines Instanzfeldes: im Sicht-Modus die gemeldete Feld-ID, sonst f_<pfad>_<k>.
  function feldId(pfad, k) {
    if (SICHT && SICHT.alias) {
      const a = SICHT.alias[`${pfad}_${k}`];
      if (a !== undefined) return a;
    }
    return `f_${pfad}_${k}`;
  }
  // Konfigurierbare DOM-IDs: die Generatorseiten nutzen die Engine-Konvention
  // (kopfFelder, ediOut, …), die kuratierten Masken ihre gewachsenen IDs
  // (dynamicForm, edifactOutput, NAD_MS als globales Absenderfeld, …).
  function EL(name) { return $(((CFG.ids || {})[name]) || name); }

  // Referenzvergabe wie im UTILMD-Generator: Millisekunden seit 01.01.2000 (UTC),
  // 12-stellig, passt in DE0020/DE0062 (an..14).
  function nachrichtRef() { return (VORGABE && VORGABE.referenz) || String(Date.now() - Date.UTC(2000, 0, 1)); }

  // ---- Vorgabe einer Prozesskette (_engine/prozesskette.js) ----------------
  // Die Kette füllt das Formular selbst und bestimmt Zeitpunkt und Referenz jeder Nachricht:
  //   setzeVorgabe({ vorbelegung,       // Aufbau wie #antwort=
  //                  zeitpunkt,         // Date: Erstellung (UNB, DTM+137) statt der Uhrzeit des Rechners
  //                  referenz,          // Nachrichtenreferenz (UNB/UNH/BGM/IDE)
  //                  trenner,           // trennt in Name und Straße die Teile der Datenelementgruppe
  //                  wiederholungen })  // weitere Exemplare einer Gruppe, siehe planeWiederholungen
  // Sie gilt ab dem nächsten renderFor(); setzeVorgabe(null) stellt das Verhalten der Generatorseiten her.
  let VORGABE = null;
  function setzeVorgabe(v) {
    VORGABE = v ? Object.assign({ weg: new Set(), weitere: new Map() }, v) : null;
    VORB = v ? pruefeVorbelegung(v.vorbelegung) : undefined;
    vorbAngewendet = false;
  }
  function jetzt() { return VORGABE && VORGABE.zeitpunkt ? new Date(VORGABE.zeitpunkt.getTime()) : new Date(); }

  // Vorgangsnummer (SG4 IDE DE7402, an..35): <Präfix><DAR>, bei mehreren Vorgängen je
  // Nachricht zusätzlich "-<lfd. Nr.>". Derselbe Aufbau gilt in den kuratierten
  // UTILMD-Masken (_engine/generator.js); scripts/test_vorgangsnummer.js hält beide
  // Stellen zusammen. So trägt jede erzeugte Nachricht — Anfrage wie Antwort — denselben,
  // als EdifactGenerator-Vorgang erkennbaren Namensaufbau.
  const VORGANG_PRAEFIX = "EDIGEN{";
  function vorgangsNummer(dar, lfd) {
    const n = Number(lfd) || 1;
    return `${VORGANG_PRAEFIX}${dar}${n > 1 ? "-" + String(n).padStart(2, "0") : ""}`;
  }
  // Eine Liste (IDE+Z01) braucht eine andere Nummer als ihre Vorgänge (IDE+24): Laut MIG ist
  // die Nummer über beide hinweg eindeutig (Fachaudit 3, F3-15).
  function listenNummer(dar) { return `${VORGANG_PRAEFIX}${dar}-L`; }
  function heuteDeutsch(ph) {
    const d = jetzt(); const p = n => String(n).padStart(2, "0");
    const datum = `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
    return /HH:MM/.test(ph || "") || (VORGABE && VORGABE.zeitpunkt) ? `${datum} ${p(d.getHours())}:${p(d.getMinutes())}` : datum;
  }

  // ---- MaKo-Terminumrechnung (deutsche Prozesszeit -> UTC) -----------------
  // Prozessuale Termine der Marktkommunikation meinen den Tagesbeginn deutscher
  // Zeit (Strom 00:00, Gas 06:00). EDIFACT führt sie in UTC (Format 303):
  // „zum 01.09.2026" ist das Tagesende des 31.08. -> 202608312200+00 (MESZ).
  // Gesetzliche MESZ-Tabelle laut BDEW-Vorgabe (identisch zur bisherigen Maske).
  const MESZ_TABELLE = {
    2000: ["2000-03-26", "2000-10-29"], 2001: ["2001-03-25", "2001-10-28"],
    2002: ["2002-03-31", "2002-10-27"], 2003: ["2003-03-30", "2003-10-26"],
    2004: ["2004-03-28", "2004-10-31"], 2005: ["2005-03-27", "2005-10-30"],
    2006: ["2006-03-26", "2006-10-29"], 2007: ["2007-03-25", "2007-10-28"],
    2008: ["2008-03-30", "2008-10-26"], 2009: ["2009-03-29", "2009-10-25"],
    2010: ["2010-03-28", "2010-10-31"], 2011: ["2011-03-27", "2011-10-30"],
    2012: ["2012-03-25", "2012-10-28"], 2013: ["2013-03-31", "2013-10-27"],
    2014: ["2014-03-30", "2014-10-26"], 2015: ["2015-03-29", "2015-10-25"],
    2016: ["2016-03-27", "2016-10-30"], 2017: ["2017-03-26", "2017-10-29"],
    2018: ["2018-03-25", "2018-10-28"], 2019: ["2019-03-31", "2019-10-27"],
    2020: ["2020-03-29", "2020-10-25"], 2021: ["2021-03-28", "2021-10-31"],
    2022: ["2022-03-27", "2022-10-30"], 2023: ["2023-03-26", "2023-10-29"],
    2024: ["2024-03-31", "2024-10-27"], 2025: ["2025-03-30", "2025-10-26"],
    2026: ["2026-03-29", "2026-10-25"], 2027: ["2027-03-28", "2027-10-31"],
    2028: ["2028-03-26", "2028-10-29"], 2029: ["2029-03-25", "2029-10-28"],
    2030: ["2030-03-31", "2030-10-27"], 2031: ["2031-03-30", "2031-10-26"],
    2032: ["2032-03-28", "2032-10-31"],
  };
  function istMESZ(jahr, monat, tag, stunde) {
    const regel = MESZ_TABELLE[jahr];
    if (!regel) return false;
    const p = n => String(n).padStart(2, "0");
    const t = new Date(`${jahr}-${p(monat)}-${p(tag)}T${p(stunde)}:00:00Z`);
    return t >= new Date(regel[0] + "T01:00:00Z") && t < new Date(regel[1] + "T01:00:00Z");
  }
  // TT.MM.JJJJ (deutscher Prozess-Tagesbeginn) -> "CCYYMMDDHHMM+00".
  function makoUtc(tag, monat, jahr, sparte) {
    const zielStunde = (String(sparte).toUpperCase() === "GAS") ? 6 : 0;
    const versatz = istMESZ(jahr, monat, tag, zielStunde) ? 2 : 1;
    let h = zielStunde - versatz, d = tag, m = monat, j = jahr;
    if (h < 0) {
      h += 24;
      const vortag = new Date(Date.UTC(jahr, monat - 1, tag - 1));
      d = vortag.getUTCDate(); m = vortag.getUTCMonth() + 1; j = vortag.getUTCFullYear();
    }
    const p = n => String(n).padStart(2, "0");
    return `${j}${p(m)}${p(d)}${p(h)}00+00`;
  }

  // ---- MIG-Feldformate (Länge/Zeichenart) für Feld-Hinweise ---------------
  let MIG_CACHE;   // undefined = noch nicht ermittelt, null = nicht verfügbar
  let MIG_GRUPPEN = {};
  function migGruppen() { migFelder(); return MIG_GRUPPEN; }
  function migFelder() {
    if (MIG_CACHE !== undefined) return MIG_CACHE;
    MIG_CACHE = null;
    try {
      const alle = global.migFormate;
      if (alle) {
        // Formatstand: aus der Format-Konfiguration bzw. dem Stand-Modul (Phase 3:
        // eine Seite je Typ, Stand als Parameter); Rückfall auf den Seitenpfad.
        const pfadStand = ((global.location || {}).pathname || "").match(/\b(20\d{4})\b/);
        const stand = (CFG.formatConfig || {}).stand
          || (global.EdiStand && global.EdiStand.aktiv())
          || (pfadStand && pfadStand[1]);
        let fmt = ((CFG.formatConfig || {}).unhKennung || "").split(":")[0];
        if (fmt === "UTILMD")
          fmt = /\/Gas\//.test((global.location || {}).pathname || "") ? "UTILMD_GAS" : "UTILMD_STROM";
        const s = stand && alle[stand];
        if (s && s[fmt] && s[fmt].felder) {
          MIG_CACHE = s[fmt].felder;
          MIG_Q_CACHE = s[fmt].felderQ || {};
          MIG_GRUPPEN = s[fmt].gruppen || {};
        }
      }
    } catch (e) { /* ohne MIG-Daten keine Hinweise */ }
    return MIG_CACHE;
  }
  // Qualifier-DE je Segment für das qualifierbezogene Feldformat (felderQ)
  // (gleiche Zuordnung wie im Validator, QUAL_DE)
  const QUALIFIER_DE = { DTM: "2005", NAD: "3035", LOC: "3227", RFF: "1153", STS: "9015",
    SEQ: "1229", CCI: "7059", CTA: "3139", QTY: "6063", MEA: "6311", MOA: "5025",
    PYT: "4279", PCD: "5245", ALC: "5463", IMD: "7081", GEI: "9649", DOC: "1001",
    AJT: "4465", CUX: "6347", PRI: "5125", GIN: "7405", RNG: "6167", CAV: "7111",
    FII: "3035", PGI: "5379", EQD: "8053", EFI: "7008", TAX: "5283", FTX: "4451",
    LIN: "1229", IDE: "7495", PIA: "4347", DLI: "1073", ERC: "9321", UNS: "0081" };
  let MIG_Q_CACHE = {};
  // Feldformat laut MIG: zuerst je Qualifier der Instanz (felderQ, z. B. RFF+AUU DE1154 an17,
  // CCI+Z37 DE7037 n13), sonst je Segment und DE. Bisher galt im Formular nur das allgemeine
  // DE-Format (an..70 bzw. an..3) — der Validator prüfte das genauere (Fachaudit 21.12.2026, N-01).
  function migInfo(seg, de, inst) {
    const felder = migFelder();
    const qDe = QUALIFIER_DE[seg];
    const qInst = inst && qDe ? (inst.des || []).find(d => d.de === qDe) : null;
    const allgemein = felder && felder[`${seg} ${de}`];
    // Format je Qualifier-Code der Instanz. Lässt die Instanz mehrere Qualifier zu
    // (ORDERS RFF Z18|Z20|Z59, QUOTES CAV MBW|MIW|MPW|MUW), gilt ein gemeinsames Format
    // direkt; bei unterschiedlichen Formaten nennt der Hinweis jedes Format mit seinen
    // Codes, maxlength ist die größte Länge (Fachaudit 21.12.2026, Nachprüfung zu N-01).
    // Unterscheider (PIA DE7143, PRI DE5387): Format je Code dieses DE (F2-05)
    const uDe = { PIA: "7143", PRI: "5387" }[seg];
    const uInst = uDe && inst ? (inst.des || []).find(d => d.de === uDe) : null;
    const uCodes = ((uInst && uInst.codes) || []).map(c => c[0]);
    const je = [];
    ((qInst && qInst.codes) || []).forEach(c => {
      (uCodes.length ? uCodes : [""]).forEach(u => {
        const fu = u && MIG_Q_CACHE[`${seg} ${c[0]}#${u} ${de}`];
        const fq = MIG_Q_CACHE[`${seg} ${c[0]} ${de}`];
        const f = (fu && fu.fmt) ? fu : ((fq && fq.fmt) ? fq : allgemein);
        if (!f || !f.fmt) return;
        const code = u && fu && fu.fmt ? u : c[0];
        const vorh = je.find(x => x.fmt === f.fmt);
        if (vorh) { if (vorh.codes.indexOf(code) < 0) vorh.codes.push(code); } else je.push({ fmt: f.fmt, codes: [code] });
      });
    });
    const zerlege = fmt => /^(an|a|n)(\.\.)?(\d+)$/.exec(fmt || "");
    const art = m => ({ a: "alphabetisch", an: "alphanumerisch", n: "numerisch" })[m[1]];
    const einzeln = fmt => {
      const m = zerlege(fmt);
      return m ? { fmt, laenge: Number(m[3]), variabel: !!m[2],
                   text: `${fmt} · ${art(m)}, ${m[2] ? "max." : "genau"} ${m[3]} Zeichen` } : null;
    };
    if (je.length === 1) return einzeln(je[0].fmt);
    if (je.length > 1 && je.every(x => zerlege(x.fmt))) {
      const laenge = Math.max(...je.map(x => Number(zerlege(x.fmt)[3])));
      return { fmt: je.map(x => x.fmt).join(" / "), laenge, variabel: true,
               text: je.map(x => `${x.fmt} bei ${x.codes.join(", ")}`).join(" · ") };
    }
    return einzeln(allgemein && allgemein.fmt);
  }

  function edi(s) {
    return String(s == null ? "" : s).replace(/\?/g, "??").replace(/\+/g, "?+").replace(/:/g, "?:").replace(/'/g, "?'");
  }
  function codevergabe(mpId) {
    const Grund = global.EdiGrund || (typeof require === "function" ? require("./grundlagen.js") : null);
    return Grund.codevergabe(mpId, (CFG.formatConfig || {}).codevergabe);
  }
  function istMuss(expr) { return /^Muss\s*$/.test(expr || ""); }
  // Pflicht nach dem AHB-Ausdruck: „Muss“ ohne Voraussetzung. Hinweise und feste Anzahlen („Muss
  // [2061]“) zählen nicht als solche; eine Schaltregel („[480] wenn STS+7 ZW4“) ist an dieser Stelle
  // schon erfüllt, sonst entfiele das Segment. Zwei Vorgaben („Muss [96] Soll [46]“): offen.
  function pflichtNachAusdruck(expr, inst, amDe) {
    const s = String(expr || "").trim();
    if (!/^Muss\b/.test(s) || /\b(Soll|Kann)\b/.test(s)) return false;
    const geschaltet = (inst.schalter || []).flatMap(r => String(r.nr).split("/"));
    return (s.match(/\[(\w+)\]/g) || []).map(x => x.slice(1, -1)).every(nr => {
      const text = (new RegExp(`^\\[${nr}\\] (.*)$`, "m").exec(inst.bedingungen || "") || [])[1] || "";
      return geschaltet.includes(nr) || global.EdiGrund.ohneVoraussetzung(Number(nr), text)
        || (!!amDe && global.EdiGrund.nurInhalt(Number(nr), text));
    });
  }
  // Dasselbe für ein Datenelement: „X [931]“ nennt nur ein Format, von „X (…) ⊻ (…)“ trifft immer
  // eine Alternative zu, „X [22]“ gibt nur den Inhalt vor (EdiGrund.nurInhalt), und ohne seinen Hauptwert entsteht das Segment nicht. Danach richtet sich
  // der Zusatz „(optional)“ der Eingabefelder.
  const HAUPTWERT = { DTM: "2380", LOC: "3225", MOA: "5004", PIA: "7140", PRI: "5118", QTY: "6060", RFF: "1154" };
  function wertPflicht(deE, inst) {
    const m = /^(?:X|M)\b(.*)$/.exec(String(deE.expr || "").trim());
    return !!m && (HAUPTWERT[inst.seg] === deE.de || /⊻/.test(m[1]) || m[1].split("∨").some(t => pflichtNachAusdruck("Muss " + t.replace(/\[UB\d\]/g, ""), inst, true)));
  }
  // Schachtelung der Segmentgruppen einer Instanzliste: je Instanz ihr Block { eltern, pflicht }.
  // `pflicht`: die Gruppe selbst ist unbedingt „Muss“ (ohne Gruppenstatus im AHB: ebenso).
  const BLOECKE = new WeakMap();
  function bloeckeVon(liste) {
    if (BLOECKE.has(liste)) return BLOECKE.get(liste);
    const gruppen = migGruppen(), stapel = [], karte = new Map();
    liste.forEach(inst => {
      if (!inst.sg) { stapel.length = 0; karte.set(inst, null); return; }
      let i = stapel.map(b => b.sg).lastIndexOf(inst.sg);
      if (inst.sgExpr || i < 0) {
        const ebene = (gruppen[inst.sg] || {}).ebene || 1;
        while (stapel.length && stapel[stapel.length - 1].ebene >= ebene) stapel.pop();
        stapel.push({ sg: inst.sg, ebene, eltern: stapel[stapel.length - 1] || null, inst,
                      pflicht: !inst.sgExpr || pflichtNachAusdruck(inst.sgExpr, inst) });
      } else stapel.length = i + 1;
      karte.set(inst, stapel[stapel.length - 1]);
    });
    BLOECKE.set(liste, karte);
    return karte;
  }
  // Ist das Segment schon ohne Eingaben Pflicht (Beschriftung „optional“, Vorgabe in Auswahlfeldern)?
  // Es muss samt allen übergeordneten Gruppen Muss sein (Fachaudit 3, F3-17).
  function immerPflicht(inst) { return pflichtNachAusdruck(inst.expr, inst) && gruppeImmerPflicht(inst); }
  function gruppeImmerPflicht(inst) {
    let block = [...LISTEN].map(l => bloeckeVon(l).get(inst)).find(Boolean) || null;
    for (; block; block = block.eltern) if (!block.pflicht) return false;
    return true;
  }
  // Kopf, Positionen und Summenteil der angezeigten Prüf-ID
  let LISTEN = [];
  function setzeListen(meta) { const t = teile(meta); LISTEN = [t.kopf, t.pos, t.schluss]; }

  // HTML-Kodierung für alle Texte aus Meta- und Datendateien (AHB-Bezeichnungen,
  // Codetexte, Bedingungsausdrücke, EBD-Antwortcodes). Sie stammen wörtlich aus den
  // BDEW-Dokumenten und kommen über die Formatwache ins Repository — ein Text mit
  // „<" darf nicht als HTML wirken (Sicherheitsaudit SEC-01, 07.12.2026).
  function escHtml(s) {
    const Grund = global.EdiGrund || (typeof require === "function" ? require("./grundlagen.js") : null);
    return Grund.esc(s);
  }
  // CAV mit zwei Merkmalswerten DE7110 (Vor-/Nachkommastellen des Zählwerks)
  function zweiWerteCav(inst) {
    return !!inst && inst.seg === "CAV" && /Vor- und Nachkommastellen/.test(inst.section || "");
  }
  // Die Formular-Meta führt beide DE7110 dieser CAV getrennt (Stellen laut MIG); das
  // Formular bietet dafür EIN Feld „8:3" an — das zweite DE7110 ist kein eigenes Feld.
  function zweitesCavFeld(inst, deE) {
    return zweiWerteCav(inst) && deE.de === "7110" && inst.des.find(d => d.de === "7110") !== deE;
  }

  function teile(meta) {
    // kopf | pos (wiederholbar) | schluss (Summenteil nach UNS, z.B. INVOIC/REMADV)
    const raw = meta.instanzen || [];
    const hatUNS = raw.some(i => i.seg === "UNS");
    const unsIdx = raw.findIndex(i => i.seg === "UNS");
    const posIdxRaw = raw.findIndex(i => CFG.posSgRegex.test(i.sg || ""));
    const ohneUNS = a => a.filter(i => i.seg !== "UNS");
    if (posIdxRaw < 0) {
      if (unsIdx >= 0 && unsIdx < raw.length - 1)
        return { kopf: raw.slice(0, unsIdx), pos: [], schluss: raw.slice(unsIdx + 1), hatUNS };
      return { kopf: ohneUNS(raw), pos: [], schluss: [], hatUNS };
    }
    if (unsIdx > posIdxRaw)
      return { kopf: ohneUNS(raw.slice(0, posIdxRaw)), pos: raw.slice(posIdxRaw, unsIdx),
               schluss: raw.slice(unsIdx + 1), hatUNS };
    // UNS vor den Positionen (MSCONS-artig): Im AHB stehen zwischen UNS und den Positionen
    // noch Segmentgruppen des Kopfes (MSCONS SG5 NAD+DP, SG6 LOC, SG7 RFF, SG8 CCI). Das
    // UNS gehört an seine AHB-Stelle, nicht hinter den ganzen Kopf — unsStelle ist der
    // Index in „kopf", vor dem es steht (Fachaudit 21.12.2026, H-01).
    return { kopf: ohneUNS(raw.slice(0, posIdxRaw)), pos: ohneUNS(raw.slice(posIdxRaw)),
             schluss: [], hatUNS, unsStelle: unsIdx >= 0 ? unsIdx : undefined };
  }

  // ---- Formular ----------------------------------------------------------
  const DATUM_DE = new Set(["2380"]);

  // Vorbelegung der Transaktionsgrundergänzung (2. Gruppe C556 im STS+7).
  // Der Regelfall der Marktkommunikation ist die verbrauchende Marktlokation (ZW4);
  // nennt der Anwendungsfall ausdrücklich eine Erzeugung oder eine Tranche, gilt
  // ZW3 bzw. ZW5. Ist keiner davon zulässig, bleibt der erste Code des AHB.
  function bevorzugteErgaenzung(codes, beschreibung) {
    const text = String(beschreibung !== undefined ? beschreibung
      : ((aktuelleMeta && aktuelleMeta.beschreibung) || "")).toLowerCase();
    const reihenfolge = /erzeug|erz\.|einspeis|eeg|kwk/.test(text) ? ["ZW3", "ZW4", "ZW5"]
      : (/tranche/.test(text) ? ["ZW5", "ZW4", "ZW3"] : ["ZW4", "ZW3", "ZW5"]);
    const treffer = reihenfolge.find(c => codes.indexOf(c) >= 0);
    return treffer || codes[0] || "";
  }

  // Auswahlfeld der EBD-Antwortcodes für ein STS-Statussegment. Liefert "" (kein
  // eigenes Feld), wenn die Prüf-ID kein EBD nennt oder die Codes nicht vorliegen —
  // dann bleibt es beim freien Eingabefeld.
  // STS mit eigener Codeliste in DE9013 UND einem bedingten EBD-Verweis in DE1131
  // (IFTSTA 21025: Z74/Z75 „X [103]" = nur ohne DE1131; mit DE1131 = E_0286 der
  // Antwortcode aus dem EBD, „X [153] ∧ [538]"). Liefert den EBD-Code, wenn DE1131
  // genau einen EBD nennt und nicht unbedingt ist (Fachaudit 2, F2-03).
  function bedingterEbd(inst) {
    const d = (inst.des || []).find(x => x.de === "1131");
    if (!d || (d.codes || []).length !== 1 || !/^(E|S|G|GS)_\d{3,4}$/.test(d.codes[0][0])) return "";
    return /^\s*(S|K|Soll|Kann)\b/.test(d.expr || "") ? d.codes[0][0] : "";
  }

  // Wo ein Segment Antwortcode und EBD-Nummer führt: { code, ebd, status } als Stellen in
  // inst.des, sonst null. STS: DE9013 (ohne DE9013 der Status DE4405, IFTSTA STS+Z04) mit
  // DE1131; AJT (ORDRSP, REMADV, COMDIS): DE4465 mit DE1082; FTX (ORDERS 17211): DE4441 mit DE1131.
  const EBD_NR = /^(E|S|G|GS)_\d{3,4}$/;
  function antwortStelle(inst) {
    const des = inst.des || [];
    const ebd = des.findIndex(d => (d.de === "1131" || d.de === "1082") && (d.codes || []).some(c => EBD_NR.test(c[0])));
    if (ebd < 0) return null;
    const suche = de => des.findIndex(d => d.de === de && (d.pos || 0) < 3);
    const status = suche("4405");
    const code = inst.seg === "AJT" ? suche("4465") : inst.seg === "FTX" ? suche("4441")
      : inst.seg === "STS" ? (suche("9013") >= 0 ? suche("9013") : status) : -1;
    return code < 0 ? null : { code, ebd, status: status === code ? -1 : status };
  }

  function antwortcodeFeld(id, inst, deE, pflicht, zusatzCodes, status, sicht) {
    const AC = global.EdiAntwortcodes || (typeof EdiAntwortcodes !== "undefined" ? EdiAntwortcodes : null);
    const stelle = antwortStelle(inst);
    if (!AC || !stelle || inst.des[stelle.code] !== deE) return "";
    // Von mehreren EBD nur die, die der Nachrichteninhalt zulässt (Sparte, BGM, IMD, Transaktionsgrund)
    const alleEbds = inst.des[stelle.ebd].codes.map(c => c[0]).filter(c => EBD_NR.test(c));
    const ebds = passendeEbds(inst, stelle, sicht);
    // Cluster: bevorzugt aus der AHB-Bedingung am Datenelement, ersatzweise aus der
    // Prozess-Meta der Seite (Bestätigung/Ablehnung).
    let cluster = AC.clusterAusBedingungen(deE.expr, inst.bedingungen || "");
    if (!cluster) {
      const pmm = global.prozessMeta || (typeof prozessMeta !== "undefined" ? prozessMeta : null);
      const m = pmm && aktuellePruefi ? pmm[aktuellePruefi] : null;
      cluster = m && m.antwortcluster === "ablehnung" ? "Ablehnung"
              : (m && m.antwortcluster === "zustimmung" ? "Zustimmung" : "");
    }
    if (!cluster) {
      // Letzter Rückgriff: die Bezeichnung des Anwendungsfalls im AHB. Sie benennt die
      // Art der Antwort („Bestätigung Kündigung", „Ablehnung Anmeldung erz. MaLo").
      const b = String((aktuelleMeta && aktuelleMeta.beschreibung) || "").toLowerCase();
      if (/ablehnung|abweisung|zurückweis/.test(b)) cluster = "Ablehnung";
      else if (/bestätigung|zustimmung|positive/.test(b)) cluster = "Zustimmung";
    }
    const pm = global.prozessMeta || (typeof prozessMeta !== "undefined" ? prozessMeta : null);
    const vorgabeCode = (pm && aktuellePruefi && pm[aktuellePruefi] || {}).antwortcode || "";
    const a = AC.auswahl(ebds, cluster, vorgabeCode, "", ebdKontext(), {
      regeln: AC.regelnAus(deE.expr, global.EdiBedingungen),
      kategorie: (((inst.des.find(d => d.de === "9015") || {}).codes || [])[0] || [])[0] || "",
      // Beim Aufbau steht das Statusfeld auf seinem ersten Code
      status: status !== undefined ? status : (((inst.des[stelle.status] || {}).codes || [])[0] || [])[0] || ""
    });
    if (!a.optionen.length) return "";
    // Vorgewählt nur, wo die Antwort in jedem Fall anzugeben ist: IFTSTA 21000 führt STS+Z01 und
    // STS+Z02, von denen laut [3]/[4] genau eines in der Nachricht steht.
    // Ebenso der Code des dritten Marktbeteiligten in 55003 (STS+Z35), den [356] nur zum Antwortcode A50 verlangt.
    const nurZuCode = (String(inst.expr || "").match(/\d+(?=\])/g) || []).some(nr => new RegExp(`^\\[${nr}\\] Wenn .*STS\\+E01\\+\\+.* vorhanden`, "m").test(inst.bedingungen || ""));
    const vorwahl = gruppeImmerPflicht(inst) && !nurZuCode ? a.vorgabe : "";
    const option = o => `<option value="${escHtml(o.code)}" data-ebd="${escHtml(o.ebd)}"${o.v === vorwahl ? " selected" : ""}>${escHtml(o.t)}</option>`;
    // Mehrere EBD: nach EBD gegliedert, mit dessen Titel (REMADV 33002 nennt 27)
    const gruppen = [...new Set(a.optionen.map(o => o.ebd))];
    const liste = gruppen.length < 2 ? a.optionen.map(option).join("") : gruppen.map(g => {
      const teil = a.optionen.filter(o => o.ebd === g);
      return `<optgroup label="${escHtml(`${g} – ${teil[0].titel}`)}">${teil.map(option).join("")}</optgroup>`;
    }).join("");
    const opts = (pflicht ? "" : `<option value="">– keine Angabe –</option>`) + liste +
      (zusatzCodes || []).map(([c, n]) => `<option value="${escHtml(c)}">${escHtml(c)}${n ? " – " + escHtml(n.slice(0, 60)) : ""} (ohne EBD-Verweis)</option>`).join("");
    return `<div class="field"><label>DE${escHtml(deE.de)}: ${escHtml(deE.name || "Antwortcode")}${bedingungsSpan(deE)}</label>`
         + `<select id="${id}">${opts}</select><div class="mighint">${escHtml(a.hinweis)}${ebds.length < alleEbds.length
           ? escHtml(` · ${alleEbds.length - ebds.length} EBD passen nicht zum Nachrichteninhalt und sind ausgeblendet`) : ""}</div></div>`;
  }

  // ---- Mehrere EBD: was passt zur Nachricht, was zum Prozessschritt? --------
  // sicht: siehe EdiAntwortcodes.verweisGilt; ohne sie (Formular entsteht erst) bleibt alles stehen.
  function passendeEbds(inst, stelle, sicht) {
    const AC = global.EdiAntwortcodes;
    const verweise = inst.des[stelle.ebd].codes.filter(c => EBD_NR.test(c[0]));
    const alle = verweise.map(c => c[0]);
    if (!sicht || verweise.length < 2) return alle;
    const passend = verweise.filter(c => AC.verweisGilt(c[2], sicht, global.EdiBedingungen, global.EdiPakete).wert !== false).map(c => c[0]);
    return passend.length ? passend : alle;
  }

  // Merkmale der Nachricht aus dem Formular; `pfad`: Stelle, deren Vorgang (Position) zählt.
  function formularSicht(pfad) {
    const sicht = { sparte: "", bgm: "", imd: [], grund: [] };
    const empfaenger = $('empfaenger');
    if (empfaenger && /^\d{13}$/.test(empfaenger.value.trim()))
      sicht.sparte = { "293": "Strom", "332": "Gas" }[codevergabe(empfaenger.value).nad] || "";
    const position = /^p\d+_/.exec(pfad || "");
    alleInstanzPfade(aktuelleMeta).forEach(([inst, p]) => {
      if (/^p\d+_/.test(p) && position && !p.startsWith(position[0])) return;
      const wertVon = pruefe => {
        const k = inst.des.findIndex(pruefe), v = k < 0 ? "" : deWertIdx(inst, p, k);
        return String((Array.isArray(v) ? v[0] : v) || "");
      };
      if (inst.seg === "BGM") sicht.bgm = sicht.bgm || wertVon(d => d.de === "1001");
      else if (inst.seg === "IMD") { const v = wertVon(d => d.de === "7081"); if (v) sicht.imd.push(v); }
      else if (inst.seg === "STS" && ((inst.des[0].codes || [])[0] || [])[0] === "7") {
        const a = wertVon(d => d.de === "9013" && d.pos === 2), b = wertVon(d => d.de === "9013" && d.pos === 3);
        if (a && b) sicht.grund.push(`${a}+${b}`);
      }
    });
    return sicht;
  }

  // Auswahl „Prozessschritt" unter der Prüf-ID (Daten: ebd-schritte.js aus der Anwendungsübersicht).
  // Sie stellt das dort genannte EBD ein. Ausgeschlossen wird damit nichts — die Übersicht nennt
  // nicht alle im AHB erlaubten Verweise.
  // Entsteht die Nachricht als Antwort (VORB.quelle), ist der Schritt vorgewählt, der laut
  // Übersicht auf die Ausgangsnachricht antwortet — aber nur, wenn alle möglichen Schritte dasselbe EBD nennen.
  const SCHRITT_HINWEIS = "Stellt das EBD ein, das die Anwendungsübersicht zum Schritt nennt.";
  let schrittVonHand = false, schrittText = SCHRITT_HINWEIS;
  function schritteDerPruefi() {
    const liste = ((global.ebdSchritte || {})[aktiverStand()] || {})[aktuellePruefi];
    return Array.isArray(liste) && liste.length > 1 ? liste : [];
  }
  function baueSchrittAuswahl() {
    const alt = $('prozessschrittFeld');
    if (alt) alt.remove();
    schrittVonHand = false; schrittText = SCHRITT_HINWEIS;
    const pruefi = $('pruefi'), schritte = SICHT ? [] : schritteDerPruefi();
    const nach = pruefi && pruefi.closest && pruefi.closest('.field');
    if (!schritte.length || !nach) return;
    const feld = document.createElement('div');
    feld.className = 'field'; feld.id = 'prozessschrittFeld';
    feld.innerHTML = `<label for="prozessschritt">Prozessschritt (optional)</label>`
      + `<select id="prozessschritt" aria-describedby="prozessschrittHinweis">${schrittOptionen([])}</select><div class="mighint" id="prozessschrittHinweis" aria-live="polite">${SCHRITT_HINWEIS}</div>`;
    nach.insertAdjacentElement('afterend', feld);
    $('prozessschritt').addEventListener('change', () => { schrittVonHand = true; schrittText = SCHRITT_HINWEIS; wendeSchrittAn(); });
  }
  // Je Sequenzdiagramm eine Gruppe; `vorn`: Schritte, die auf die Ausgangsnachricht antworten.
  function schrittOptionen(vorn) {
    const schritte = schritteDerPruefi().map((s, n) => ({ s, n, vorn: vorn.includes(n) }));
    const option = ({ s, n, vorn: v }) => `<option value="${n}">${v ? escHtml(s[0]) + ", " : ""}Schritt ${escHtml(s[1])}: `
      + `${escHtml(s[3])} → ${escHtml(s[4])}, ${escHtml(s[2])} (${escHtml(s[5].join(", "))})</option>`;
    const gruppe = (titel, liste) => liste.length ? `<optgroup label="${escHtml(titel)}">${liste.map(option).join("")}</optgroup>` : "";
    return `<option value="">– nicht festgelegt –</option>`
      + (vorn.length ? gruppe(`Antwort auf ${VORB.quelle.pruefi}`, schritte.filter(x => x.vorn)) : "")
      + [...new Set(schritte.map(x => x.s[0]))].map(g => gruppe(g, schritte.filter(x => !x.vorn && x.s[0] === g))).join("");
  }
  // Schritt aus der Ausgangsnachricht: Sparte des Empfängers, deren eigenes EBD (REMADV → COMDIS) und
  // der Nachrichteninhalt (Bedingung am Verweis) grenzen ein. Eine Wahl von Hand bleibt stehen.
  function waehleSchrittZurAusgangsnachricht() {
    const el = $('prozessschritt'), q = VORB && vorbAngewendet && VORB.pruefi === aktuellePruefi && VORB.quelle;
    if (!el || !q || schrittVonHand) return;
    const auf = ((((global.ebdAntwortAuf || {})[aktiverStand()] || {})[aktuellePruefi]) || {})[q.pruefi];
    if (!Array.isArray(auf)) return;
    const schritte = schritteDerPruefi(), sparte = formularSicht().sparte;
    // Kein Schritt in der Sparte des Empfängers: dann zählt nur ein EBD, das laut AHB gerade für sie gilt
    // („NB (Strom) an MSB (Gas)“, E_0443, steht in der Übersicht unter Strom).
    const inSparte = auf.filter(([sp]) => !sparte || sp.includes(sparte[0]));
    let liste = inSparte.length ? inSparte : auf;
    const eigenes = (((global.ebdSchritte || {})[aktiverStand()] || {})[q.pruefi] || [])
      .filter(s => s[5].some(v => Array.isArray(q.ebd) && q.ebd.includes(v))).map(s => s[0]);
    if (eigenes.length) liste = liste.filter(([, wo]) => eigenes.includes(typeof wo === "number" ? schritte[wo][0] : wo));
    const stellen = antwortstellen().map(x => Object.assign(x, { sicht: formularSicht(x.pfad) }));
    // EBD des Schritts, die der Nachrichteninhalt nicht ausschließt
    const andere = sparte === "Gas" ? "Strom" : "Gas";
    const gilt = (inst, st, v, sicht) => global.EdiAntwortcodes.verweisGilt(
      inst.des[st.ebd].codes.find(c => c[0] === v)[2], sicht, global.EdiBedingungen, global.EdiPakete).wert;
    const verweise = n => [...new Set([].concat(...stellen.map(({ inst, st, sicht }) => verweiseDesSchritts(schritte[n], inst, st)
      .filter(v => gilt(inst, st, v, sicht) !== false
        && (inSparte.length || gilt(inst, st, v, Object.assign({}, sicht, { sparte: andere })) === false)))))].sort().join();
    const ohne = liste.filter(([, wo]) => typeof wo !== "number").length;
    const moeglich = liste.map(([, wo]) => wo).filter(wo => typeof wo === "number" && verweise(wo));
    const eindeutig = moeglich.length && !ohne && new Set(moeglich.map(verweise)).size === 1;
    el.innerHTML = schrittOptionen(moeglich);
    el.value = eindeutig ? String(moeglich[0]) : "";
    schrittText = eindeutig ? `Vorgewählt als Antwort auf ${q.pruefi}`
        + (moeglich.length > 1 ? ` (${moeglich.length} Schritte mit demselben EBD)` : "") + ". "
      : moeglich.length ? `Als Antwort auf ${q.pruefi} ${moeglich.length > 1 ? `kommen ${moeglich.length} Schritte` : "kommt ein Schritt"} in Frage (oben in der Liste). Bitte wählen.`
        + (ohne ? ` In ${ohne} weiteren Prozess${ohne > 1 ? "en" : ""} nennt die Anwendungsübersicht kein EBD.` : "")
      : inSparte.length ? `Zur Antwort auf ${q.pruefi} nennt die Anwendungsübersicht kein passendes EBD.`
      : `Auf ${q.pruefi} antwortet ${aktuellePruefi} laut Anwendungsübersicht nur in der Sparte ${andere}.`;
  }
  function gewaehlterSchritt() {
    const el = $('prozessschritt');
    return el && el.value !== "" ? schritteDerPruefi()[Number(el.value)] || null : null;
  }
  function antwortstellen() {
    return alleInstanzPfade(aktuelleMeta).map(([inst, pfad]) => ({ inst, pfad, st: antwortStelle(inst) }))
      .filter(x => x.st && !(x.inst.des[x.st.code].codes || []).length);
  }
  // Verweise des Schritts an dieser Stelle; ein EBD ohne eigene Codes („Es ist das EBD E_0528 zu
  // nutzen", E_0535) steht für das genannte.
  function verweiseDesSchritts(s, inst, st) {
    const daten = ((global.ebdAntwortcodes || {})[aktiverStand()] || {}).ebds || {};
    const erlaubt = inst.des[st.ebd].codes.map(c => c[0]);
    return [...new Set(s[5].filter(c => erlaubt.includes(c)).map(c => {
      const ziel = (daten[c] || {}).verweistAuf;
      return ziel && erlaubt.includes(ziel) ? ziel : c;
    }))];
  }
  function wendeSchrittAn() {
    const s = gewaehlterSchritt(), hinweis = $('prozessschrittHinweis');
    if (!hinweis) return;
    if (!s) { hinweis.textContent = schrittText; return; }
    // gesperrt: Verweis -> nicht erfüllte Bedingungen; offen: EBD, das an mehreren Stellen passt, von
    // denen je nach Bedingung nur eine entsteht (IFTSTA 21000: STS+Z01 oder STS+Z02)
    const gesetzt = new Set(), offen = new Set(), gesperrt = new Map();
    const stellen = antwortstellen().map(x => Object.assign(x, { verweise: verweiseDesSchritts(s, x.inst, x.st) }));
    const passend = stellen.filter(x => x.verweise.length).length;
    stellen.forEach(({ inst, pfad, st, verweise }) => {
      const quelle = $(`f_${pfad}_${st.code}`);
      if (!verweise.length || !quelle || !quelle.options) return;
      const option = verweise.map(v => Array.from(quelle.options).find(o => o.getAttribute("data-ebd") === v)).find(Boolean);
      if (!option) {
        const sicht = formularSicht(pfad);
        verweise.forEach(v => gesperrt.set(v, global.EdiAntwortcodes.verweisGilt(
          inst.des[st.ebd].codes.find(c => c[0] === v)[2], sicht, global.EdiBedingungen, global.EdiPakete)
          .falsch.map(f => `[${f[0]}] ${f[1]}`).join("; ")));
        return;
      }
      const ebd = option.getAttribute("data-ebd");
      if (!quelle.value && passend > 1 && !gruppeImmerPflicht(inst)) { offen.add(ebd); return; }
      if (gewaehltesEbd(quelle) !== ebd && !waehleAntwort(quelle, quelle.value, ebd)) waehleAntwort(quelle, option.value, ebd);
      gesetzt.add(ebd);
    });
    synchronisiereEbd();
    const sperre = [...gesperrt].map(([v, grund]) => grund
      ? `${v} gilt laut AHB nur: ${grund}. Bitte die Angaben im Formular anpassen.`
      : `${v} hat beim gewählten Status keinen zulässigen Code.`).join(" ");
    hinweis.textContent = (schrittText === SCHRITT_HINWEIS ? "" : schrittText) + `${s[0]}, Schritt ${s[1]}: ` + (gesetzt.size
      ? `${[...gesetzt].join(", ")} eingestellt, alle anderen bleiben wählbar.${sperre ? " " + sperre : ""}`
      : offen.size ? `Bitte an der zutreffenden Stelle einen Antwortcode aus ${[...offen].join(", ")} wählen.`
      : sperre || `Diese Nachricht führt ${s[5].join(", ")} an keiner Stelle.`);
  }
  // Von Hand ein EBD gewählt, das nicht zum Schritt gehört: Schritt zurücknehmen.
  function pruefeSchritt(geaendert) {
    const s = gewaehlterSchritt();
    const fremd = antwortstellen().some(({ inst, pfad, st }) => {
      if (geaendert !== $(`f_${pfad}_${st.code}`) && geaendert !== $(`f_${pfad}_${st.ebd}`)) return false;
      schrittVonHand = true; schrittText = SCHRITT_HINWEIS;
      if (!s) return false;
      const verweise = verweiseDesSchritts(s, inst, st);
      const ebd = gewaehltesEbd($(`f_${pfad}_${st.code}`));
      return ebd && verweise.length && !verweise.includes(ebd);
    });
    if (fremd) { $('prozessschritt').value = ""; $('prozessschrittHinweis').textContent = "Zurückgesetzt: Das gewählte EBD gehört nicht zu diesem Schritt."; }
  }

  // Eingabefeld für Datum/Zeit/Frist: Platzhalter nach dem Formatcode (DE2379), Kalender
  // und der UTC-Hinweis (aus feldHtml herausgelöst, Audit CQ-04).
  function datumFeldHtml(id, inst, deE, pflicht) {
    const fmt = (inst.des.find(x => x.de === "2379") || { codes: [] }).codes.map(c => c[0]);
    // Z01 = ZZRB (Kündigungsfrist, MIG UTILMD): ZZ Anzahl, R Einheit (T/W/M),
    // B Bezugszeitpunkt (M/Q/H/J/T/R), z. B. 30TM = 30 Tage zum Monatsende.
    if (fmt.includes("Z01") && !fmt.some(c => /^\d/.test(c)))
      return `<div class="field"><label>${escHtml(deE.name || "Frist")}${pflicht ? "" : " (optional)"}${bedingungsSpan(deE)}</label><input id="${id}" placeholder="ZZRB, z. B. 30TM"></div>`;
    const hatZeit = fmt.includes("303") || fmt.includes("304") || fmt.includes("203") || !fmt.length;
    const ph = fmt.includes("803") || fmt.includes("804") ? "z. B. 2 Wochen"   // Zeitspanne in Monaten, Wochen oder Tagen (QUOTES)
      : fmt.includes("610") ? "MM.JJJJ"
      : (fmt.includes("102") && !hatZeit ? "TT.MM.JJJJ"
      : (fmt.includes("501") && !hatZeit ? "HH:MM-HH:MM"
      : (fmt.includes("602") && !hatZeit && !fmt.includes("106") && !fmt.includes("802") ? "JJJJ"
      : (fmt.includes("802") && !hatZeit && !fmt.includes("106") ? "MM"
      : (fmt.includes("106") && !hatZeit ? "TT.MM.JJJJ" : "TT.MM.JJJJ HH:MM")))));
    // Kalenderfunktion wie im UTILMD-Generator, als Alternative zur Texteingabe im
    // deutschen Format. Geöffnet wird das gemeinsame Kalenderblatt (_engine/kalender.js);
    // das native Feld bleibt als Rückfallweg und als Träger des erwarteten Typs stehen.
    const kalTyp = ph === "TT.MM.JJJJ HH:MM" ? "datetime-local"
      : ph === "TT.MM.JJJJ" ? "date" : ph === "MM.JJJJ" ? "month" : null;
    const eingabe = kalTyp
      ? `<div class="dtm-feld"><input id="${id}" placeholder="${ph}">` +
        `<button type="button" class="dtm-kalender-btn" title="Kalender öffnen" ` +
        `onclick="EdiKalender('${id}','${kalTyp}')">&#128197;</button>` +
        `<input type="${kalTyp}" class="dtm-kalender-input" id="${id}_kal" tabindex="-1"></div>`
      : `<input id="${id}" placeholder="${ph}">`;
    // Zeitangabe der Nachricht mitschreiben: EDIFACT führt Datum und Uhrzeit in UTC
    // (Format 303: CCYYMMDDHHMM+00). Ein Termin „zum 01.09.2026" ist damit das
    // Tagesende des 31.08.2026 — in der Nachricht steht 202608312200+00 (MESZ).
    // Ohne diesen Hinweis wirkt die Ausgabe wie ein anderer Tag als die Eingabe.
    // Tagesgrenze laut AHB ([UB1] Strom 00:00, [UB2] Gas 06:00 deutscher Zeit): Bei
    // Datum mit Uhrzeit bestimmt die Eingabe die Uhrzeit — der Hinweis nennt die
    // erwartete Tagesgrenze (Fachaudit 2, F2-07).
    const ub = /\[UB2\]/.test(deE.expr || "") ? "Gastag: Tagesgrenze 06:00 Uhr deutscher Zeit [UB2]"
      : (/\[UB1\]/.test(deE.expr || "") ? "Stromtag: Tagesgrenze 00:00 Uhr deutscher Zeit [UB1]" : "");
    const ubHinweis = ub && /HH:MM$/.test(ph) ? `<div class="mighint dtm-ub">${escHtml(ub)}</div>` : "";
    return `<div class="field"><label>${escHtml(deE.name || "Datum/Zeit")}${pflicht ? "" : " (optional)"}${bedingungsSpan(deE)}</label>${eingabe}`
         + ubHinweis + `<div class="mighint dtm-utc" id="${id}_utc"></div></div>`;
  }

  // Textfeld mit Auswahlblatt (codeauswahl.js) — "" ohne Angaben zum Formatstand oder Feld.
  function codeauswahlFeld(pfad, id, inst, deE, attribute) {
    const A = global.EdiCodeauswahl;
    const angaben = A && A.angaben(aktiverStand(), aktuellePruefi, inst, deE);
    if (!angaben) return "";
    const art = inst.seg === "LIN" ? inst.des.findIndex(d => d.de === "7143") : -1;
    return A.feldHtml(id, angaben, art >= 0 ? feldId(pfad.replace(/_\d+$/, ""), art) : "", attribute);
  }

  function feldHtml(pfad, inst, deE) {
    const id = `f_${pfad}`;
    const codes = deE.codes || [];
    const ersterCodierter = inst.des.find(d => (d.codes || []).length > 0);
    const pflicht = immerPflicht(inst) && (ersterCodierter === deE || !(deE.expr || "").trim() ||
                    codes.some(c => (c[2] || "").trim() === "X"));
    const eingabePflicht = pflicht || (immerPflicht(inst) && wertPflicht(deE, inst));
    // Wiederholte Gruppe C556 des STS-Segments (Transaktionsgrundergänzung und
    // Ergänzung für befristetes Lieferende): eigenes Auswahlfeld je Wiederholung,
    // denn jede trägt genau einen Code. Ihr MIG-Status ist „D" (bedingt), deshalb
    // ist „keine Angabe" wählbar — vorausgewählt bleibt der erste Code des AHB,
    // weil die Ergänzung in diesen Prüf-IDs zur Meldung gehört.
    // Antwortcode des Entscheidungsbaums (STS+E01/Z35, DE 9013 „Code des Prüfschritts"):
    // Der AHB führt hier keine Codeliste, sondern verweist über DE 1131 auf das EBD.
    // Die wählbaren Codes stehen im EBD selbst — gefiltert nach dem Cluster, das die
    // AHB-Bedingung nennt ([360] Zustimmung / [359] Ablehnung).
    // Ebenso AJT DE4465 (EBD in DE1082), IFTSTA STS+Z04 DE4405 und ORDERS 17211 FTX DE4441 —
    // bis 23.12.2026 leere Textfelder.
    if (!codes.length) {
        const feld = antwortcodeFeld(id, inst, deE, pflicht);
        if (feld) return feld;
    }
    if (inst.seg === "STS" && deE.de === "9013" && codes.length && (deE.pos || 0) < 3 && bedingterEbd(inst)) {
        const feld = antwortcodeFeld(id, inst, deE, pflicht, codes);
        if (feld) return feld;
    }
    if (inst.seg === "STS" && deE.de === "9013" && (deE.pos || 0) >= 3 && codes.length) {
      // „Soll“ steht am Transaktionsgrund für das Lieferende bei befristeter Anmeldung (55001, 55002, 55013 …):
      // Ohne Auswahl bleibt er weg. Bis 28.12.2026 war E01 vorausgewählt, jede Anmeldung galt damit als befristet.
      // Ebenso die Ergänzung der 55052 (ZZB, ZZC): Sie gehört nur zum „Auszug wegen Stilllegung“ (Paket [17P0..1], [79]).
      // Bis 29.12.2026 war ZZB fest dabei, jede Bestätigung meldete damit eine Stilllegung.
      const soll = codes.every(c => /^S\b/.test(c[2] || "") || /\[\d+P0\.\.\d+\]/.test(c[2] || ""));
      const bedingt = soll || (!/^[MR]$/.test(deE.migSt || "") && !pflicht);
      const vorgabe = soll ? "" : bevorzugteErgaenzung(codes.map(c => c[0]));
      const opts = (bedingt ? `<option value="">– keine Angabe –</option>` : "") +
        codes.map(([c, n]) => `<option value="${escHtml(c)}"${c === vorgabe ? " selected" : ""}>${escHtml(c)}${n ? " – " + escHtml(n.slice(0, 60)) : ""}</option>`).join("");
      return `<div class="field"><label>DE${escHtml(deE.de)}: ${escHtml(deE.name || "")} (Element ${(deE.pos || 0) + 1})${bedingungsSpan(deE)}</label><select id="${id}">${opts}</select></div>`;
    }
    // Die einzige Einheit des Preises steht unter einer Bedingung (PRICAT 27002: ANN nur bei einem Preisblatt vor dem 01.01.2024).
    // Bis 29.12.2026 stand sie in jeder Nachricht.
    const einheitBedingt = inst.seg === "PRI" && deE.de === "6411" && codes.length === 1 && /\[\d+\]/.test(codes[0][2] || "");
    if (codes.length > 1 || einheitBedingt) {
      const opts = (pflicht ? "" : `<option value="">– keine Angabe –</option>`) +
        codes.map(([c, n]) => `<option value="${escHtml(c)}">${escHtml(c)}${n ? " – " + escHtml(n.slice(0, 60)) : ""}</option>`).join("");
      return `<div class="field"><label>DE${escHtml(deE.de)}: ${escHtml(deE.name || "")}${bedingungsSpan(deE)}</label><select id="${id}">${opts}</select></div>`;
    }
    if (codes.length === 1) {
      return `<div class="fix">DE${escHtml(deE.de)} fest: <code>${escHtml(codes[0][0])}</code> ${codes[0][1] ? "– " + escHtml(codes[0][1].slice(0, 60)) : ""}${bedingungsSpan(deE)}</div>`;
    }
    if (DATUM_DE.has(deE.de)) return datumFeldHtml(id, inst, deE, eingabePflicht);
    // Freitextfeld: MIG-Feldformat (Zeichenart + Länge) als Hinweis + maxlength
    const mig = migInfo(inst.seg, deE.de, inst);
    if (zweiWerteCav(inst) && deE.de === "7110")
      return `<div class="field"><label>DE7110: Vor- und Nachkommastellen${eingabePflicht ? "" : " (optional)"}${bedingungsSpan(deE)}</label>`
           + `<input id="${id}" placeholder="Vorkomma:Nachkomma, z. B. 8:3">`
           + `<div class="mighint">MIG: zwei Merkmalswerte DE7110 (je n..35), in der Nachricht CAV+:::8:3</div></div>`;
    const maxAttr = mig ? ` maxlength="${mig.laenge}"` : "";
    const hinweis = mig ? `<div class="mighint">MIG: ${escHtml(mig.text)}</div>` : "";
    // Verweist das AHB der Prüf-ID auf eine Codeliste: Auswahl der zulässigen Codes mit Klartext
    const auswahl = codeauswahlFeld(pfad, id, inst, deE, maxAttr);
    if (auswahl)
      return `<div class="field"><label for="${id}">DE${escHtml(deE.de)}: ${escHtml(deE.name || "")}${eingabePflicht ? "" : " (optional)"}${bedingungsSpan(deE)}</label>${auswahl}${hinweis}</div>`;
    return `<div class="field"><label>DE${escHtml(deE.de)}: ${escHtml(deE.name || "")}${eingabePflicht ? "" : " (optional)"}${bedingungsSpan(deE)}</label><input id="${id}"${maxAttr}>${hinweis}</div>`;
  }

  // ---- Bedingungsausdrücke sichtbar machen -------------------------------
  // Die Bedingungs-Hilfe (bedingung-hilfe.js) hängt ihr Fragezeichen-Symbol an jedes
  // Element mit der Klasse "expr" und liest dessen Text als AHB-Ausdruck. Damit die
  // Hilfe überall dort erscheint, wo der AHB eine Bedingung führt, wird der Ausdruck
  // je Datenelement — einschließlich der an einzelnen Codewerten hängenden
  // Bedingungen — mit ausgegeben.
  function hatBedingung(ausdruck) {
    return /\[[0-9UP]/.test(ausdruck || "") || /[∧∨⊻⊕]/.test(ausdruck || "");
  }

  function bedingungsSpan(deE) {
    const teile = [];
    if (hatBedingung(deE.expr)) teile.push(deE.expr.trim());
    // Bedingungen, die nur an einzelnen Codewerten hängen, ergänzen
    const ausCodes = [];
    (deE.codes || []).forEach(c => {
      const ausdruck = (c[2] || "").trim();
      if (!hatBedingung(ausdruck)) return;
      const nummern = ausdruck.match(/\[[^\]]+\]/g) || [];
      nummern.forEach(n => { if (!teile.join(" ").includes(n) && !ausCodes.includes(`${c[0]} ${n}`)) ausCodes.push(`${c[0]} ${n}`); });
    });
    if (ausCodes.length) teile.push("Codes: " + ausCodes.join(", "));
    if (!teile.length) return "";
    return ` <span class="expr">${escHtml(teile.join(" · "))}</span>`;
  }

  // Instanzen ohne eigene Eingabefelder (Rahmen, globale Felder, automatisch belegt):
  // fertiges HTML oder "" — null, wenn die Instanz normale Felder bekommt (aus instanzHtml).
  function festeInstanzHtml(pfad, inst) {
    const seg = inst.seg;
    if (seg === "UNH" || seg === "UNS") return "";
    if (seg === "UNB") {
      // Nur die Anwendungsreferenz (DE0026) ist variabel; Rest wird automatisch erzeugt.
      const d26 = inst.des.find(d => d.de === "0026");
      if (d26 && (d26.codes || []).length > 1) {
        const opts = d26.codes.map(([c, n]) => `<option value="${escHtml(c)}">${escHtml(c)}${n ? " – " + escHtml(n.slice(0, 50)) : ""}</option>`).join("");
        return `<div class="segblock"><h3>UNB <span class="expr">Nutzdaten-Kopf</span></h3>
          <div class="field"><label>DE0026: Anwendungsreferenz</label><select id="f_${pfad}_unb26">${opts}</select></div></div>`;
      }
      return "";
    }
    if (seg === "NAD") {
      const q = ((inst.des.find(d => d.de === "3035") || {}).codes || [])[0];
      if (q && (q[0] === "MS" || q[0] === "MR"))
        return `<div class="fix">NAD+${escHtml(q[0])} – ${q[0] === "MS" ? "Absender" : "Empfänger"} (globales Feld)</div>`;
    }
    if (seg === "CTA" || seg === "COM") return "";
    if (seg === "RFF") {
      const q = ((inst.des.find(d => d.de === "1153") || {}).codes || [])[0];
      if (q && q[0] === "Z13")
        return `<div class="fix">${escHtml(inst.sg || "")} RFF+Z13 – Prüfidentifikator (automatisch)</div>`;
    }
    return null;
  }

  // Statusfarbe wie im UTILMD-Generator: Muss (rot) / bedingt+Soll (orange) / Kann (grün)
  function statusKlasse(ausdruck) {
    const expr = (ausdruck || "").trim();
    return expr === "Muss" ? " status-Muss"
      : (/^(Muss|Soll)/.test(expr) ? " status-Bedingt" : (/^Kann/.test(expr) ? " status-Kann" : ""));
  }

  // Schaltregel einer bedingten Segmentgruppe: Attribut für aktualisiereAbhaengigkeiten()
  // und lesbarer Hinweis ([Attribut, Hinweis-HTML]). Die Regel gilt für die ganze Gruppe,
  // der Hinweis steht nur am Segment, dessen Ausdruck die Bedingung trägt.
  function schalterHtml(pfad, inst) {
    const schalter = inst.schalter;
    if (!schalter || !schalter.length) {
      let b = [...LISTEN].map(l => bloeckeVon(l).get(inst)).find(Boolean) || null;
      while (b && !(b.inst.schalter || []).length) b = b.eltern;
      return [b ? ` data-instanz="${pfad}"` : "", ""];   // Untergruppe: folgt der Regel der übergeordneten Gruppe
    }
    return [` data-instanz="${pfad}" data-schalter='${JSON.stringify(schalter).replace(/'/g, "&#39;")}'`,
      !/\[/.test(inst.sgExpr || inst.expr || "") ? "" : `<div class="hint">Gilt, ${schalter.map(s => `wenn ${escHtml(s.sg ? s.sg + " " : "")}${escHtml(s.seg + (s.qualifier ? "+" + s.qualifier : ""))} den Code <code>${escHtml(s.codes.join("/"))}</code> ${s.art === "code_fehlt" ? "nicht enthält" : "enthält"} [${escHtml(s.nr)}]`).join(" und ")}.</div>`];
  }

  function instanzHtml(pfad, inst) {
    const seg = inst.seg;
    const fest = festeInstanzHtml(pfad, inst);
    if (fest !== null) return fest;
    // Der Bedingungsausdruck der Segmentgruppe steht im AHB an der Gruppe, nicht am
    // Segment (SG5 „Ruhende Marktlokation" = Muss [2061] ∧ [96], das LOC selbst nur
    // „Muss"). Ohne ihn bliebe genau die Bedingung unsichtbar, die den Anwendungsfall
    // unterscheidet — deshalb wird er vorangestellt, ebenso „Kann“ und „Soll“ der Gruppe.
    const gruppenAusdruck = (inst.sgExpr && inst.sgExpr !== inst.expr && inst.sgExpr.trim() !== "Muss")
      ? `${inst.sg || "Segmentgruppe"}: ${inst.sgExpr} · ` : "";
    const kopfzeile = `${escHtml(inst.sg ? inst.sg + " " : "")}${escHtml(seg)} <span class="expr">${escHtml(gruppenAusdruck + (inst.expr || "") + (inst.section ? " · " + inst.section : ""))}</span>`;
    let inner = "";
    const uebersprungen = [];
    inst.des.forEach((deE, k) => {
      // DE2379 (Datums-/Zeitformat) wird nicht als Feld angeboten, sondern aus der
      // Eingabe abgeleitet. Seine Bedingungen gelten trotzdem und dürfen nicht
      // verlorengehen — sie werden unten am Segment ausgewiesen.
      if (deE.de === "2379") { uebersprungen.push(deE); return; }
      if (zweitesCavFeld(inst, deE)) return;
      inner += feldHtml(`${pfad}_${k}`, inst, deE);
    });
    const restBedingungen = uebersprungen
      .map(deE => bedingungsSpan(deE).replace(/<\/?span[^>]*>/g, "").trim())
      .filter(Boolean);
    if (restBedingungen.length)
      inner += `<div class="fix">Format (DE2379): <span class="expr">${restBedingungen.join(" · ")}</span></div>`;
    const status = statusKlasse(inst.expr);
    // Bedingte Segmentgruppen tragen ihre Schaltregel am Block; die Anzeige wird
    // von aktualisiereAbhaengigkeiten() gesteuert.
    const [schalterAttr, schalterHinweis] = schalterHtml(pfad, inst);
    if (abwaehlbar(inst)) inner += `<label class="hint"><input type="checkbox" id="${feldId(pfad, "mit")}"${schliesstAus(inst) ? "" : " checked"}> Segment übermitteln</label>`;
    return `<div class="segblock${status}"${schalterAttr}><h3>${kopfzeile}</h3>${schalterHinweis}${inner || '<div class="fix">keine variablen Angaben</div>'}</div>`;
  }

  // ---- Verwendungszeitraum der Daten (SG6, wiederholbar) ------------------
  // Der AHB führt SG6 RFF+Z49/Z53 („Gültige Daten" / „Keine Daten") als Paket
  // [1P0..n]: je Zeitraum eine Wiederholung mit fortlaufender Zeitraum-ID im DE1156
  // (Bedingung [126]: erstes SG6 = „1", zweites = „2" …), dazu DTM+Z25 (Verwendung
  // der Daten ab) und DTM+Z26 (bis). Bedingung [471] verlangt das „bis" für jeden
  // Zeitraum, zu dem ein späterer existiert — der letzte bleibt offen.
  // Die Meta bildet jede Instanz genau einmal ab; weitere Zeiträume entstehen als
  // Duplikat des Blocks mit dem Pfad-Suffix „w<Nr>".
  // Qualitätsangaben des Verwendungszeitraums (DE1153): Übermittlung von Daten
  // führt Z49 „Gültige Daten" / Z53 „Keine Daten"; die Rückmeldungen des
  // Datenclearings führen Z47 „Im System vorhandene Daten", Z54 „Im System keine
  // Daten vorhanden", Z48 „Erwartete Daten" und Z55 „Keine Daten erwartet".
  const ZEITRAUM_CODES = ["Z47", "Z48", "Z49", "Z53", "Z54", "Z55"];

  function zeitraumGruppe(pos) {
    const start = pos.findIndex(i => i.seg === "RFF" &&
      ((i.des.find(d => d.de === "1153") || {}).codes || []).some(c => ZEITRAUM_CODES.indexOf(c[0]) >= 0));
    if (start < 0) return null;
    let ende = start;
    for (let j = start + 1; j < pos.length; j++) {
      const codes = pos[j].seg === "DTM"
        ? ((pos[j].des.find(d => d.de === "2005") || {}).codes || []).map(c => c[0]) : [];
      if (!codes.some(c => c === "Z25" || c === "Z26")) break;
      ende = j;
    }
    return { von: start, bis: ende };
  }

  // Feld-Index eines Datenelements innerhalb einer Instanz
  function deIndex(inst, de) { return inst.des.findIndex(d => d.de === de); }

  // Zeitraum-ID (DE1156) laut [126] fortlaufend setzen
  function setzeZeitraumId(pfad, inst, nr) {
    const k = deIndex(inst, "1156");
    const el = k >= 0 ? $(`f_${pfad}_${k}`) : null;
    if (el && !el.value) el.dataset.vorgabe = el.value = String(nr);
  }

  function zeitraumBloecke(i) {
    const wrap = $(`zrWdh${i}`);
    return wrap ? Array.from(wrap.children).map(el => el.dataset.wdh).filter(Boolean) : [];
  }

  function addZeitraum(i) {
    const meta = aktuelleMeta;
    if (!meta) return null;
    const { pos } = teile(meta);
    const zg = zeitraumGruppe(pos);
    const wrap = $(`zrWdh${i}`);
    if (!zg || !wrap) return null;
    const nr = zeitraumBloecke(i).reduce((m, w) => Math.max(m, Number(w)), 1) + 1;
    const div = document.createElement('div');
    div.className = 'zrblock'; div.id = `zr${i}_${nr}`; div.dataset.wdh = String(nr);
    let h = `<h3>Verwendungszeitraum ${nr}</h3>`;
    for (let j = zg.von; j <= zg.bis; j++) h += instanzHtml(`p${i}w${nr}_${j}`, pos[j]);
    h += `<button class="addrow" onclick="AhbFormEngine.removeZeitraum(${i},${nr})">– Zeitraum entfernen</button>`;
    div.innerHTML = h;
    wrap.appendChild(div);
    setzeZeitraumId(`p${i}w${nr}_${zg.von}`, pos[zg.von], nr);
    return nr;
  }
  function removeZeitraum(i, nr) { const el = $(`zr${i}_${nr}`); if (el) el.remove(); }

  // Listen (UTILMD 55065 …): Die Identifikation der Liste (IDE+Z01) samt ihren Angaben steht nur in der
  // ersten Position, weitere Positionen beginnen mit dem Eintrag (IDE+24). Ohne Liste: 0.
  function eintragStart(pos) {
    const ide = code => pos.findIndex(i => i.seg === "IDE" && i.des.some(d => d.de === "7495" && (d.codes || []).some(c => c[0] === code)));
    return ide("Z01") >= 0 ? Math.max(ide("24"), 0) : 0;
  }
  // ohneAntwortcodes: Der Aufrufer legt mehrere Positionen an und führt die Antwortcodes danach selbst nach.
  function addPos(ohneAntwortcodes) {
    const meta = aktuelleMeta;
    if (!meta) return;
    const { pos } = teile(meta);
    if (!pos.length) return;
    posCount++;
    const i = posCount;
    const zg = zeitraumGruppe(pos), start = eintragStart(pos), eintrag = start > 0 && $('posListe').children.length > 0;
    const div = document.createElement('div');
    if (eintrag) div.dataset.eintrag = "1";
    div.className = 'posblock'; div.id = `pos${i}`;
    let inner = `<h3>Position ${i}</h3>`;
    pos.forEach((inst, j) => {
      if (eintrag && j < start) return;
      inner += instanzHtml(`p${i}_${j}`, inst);
      if (zg && j === zg.bis)
        inner += `<div id="zrWdh${i}"></div>`
          + `<button class="addrow" onclick="AhbFormEngine.addZeitraum(${i})">+ weiterer Verwendungszeitraum</button>`;
    });
    if (!start || eintrag) inner += `<button class="addrow" onclick="AhbFormEngine.removePos(${i})">– Position entfernen</button>`;
    div.innerHTML = inner;
    $('posListe').appendChild(div);
    // Vorgangsnummer (IDE DE7402) je Position vorbelegen (wie UTILMD)
    pos.forEach((inst, j) => {
      if (inst.seg !== "IDE") return;
      const k = inst.des.findIndex(d => d.de === "7402");
      const el = k >= 0 ? $(`f_p${i}_${j}_${k}`) : null;
      const liste = ((inst.des.find(d => d.de === "7495") || {}).codes || []).some(c => c[0] === "Z01");
      if (el && !el.value) el.dataset.vorgabe = el.value = (liste ? listenNummer : vorgangsNummer)(aktuelleRef || nachrichtRef(), i);
    });
    if (zg) setzeZeitraumId(`p${i}_${zg.von}`, pos[zg.von], 1);
    // Weitere Position: Antwortcodes und Prozessschritt auch dort anwenden
    if (i > 1 && ohneAntwortcodes !== true) aktualisiereAntwortcodes();
  }
  function removePos(i) { const el = $(`pos${i}`); if (el) el.remove(); }

  // Standard-Vorbelegung wie im UTILMD-Generator: Nachrichtenreferenz für
  // BGM-Dokumentennummer (UNH/UNT/UNB/UNZ nutzen dieselbe Referenz bei der
  // Erzeugung), DTM+137 mit dem Tagesdatum im deutschen Format.
  function vorbelegeStandards(meta) {
    aktuelleRef = nachrichtRef();
    const { kopf } = teile(meta);
    kopf.forEach((inst, j) => {
      if (inst.seg === "BGM") {
        const k = inst.des.findIndex(d => d.de === "1004");
        const el = k >= 0 ? $(`f_k_${j}_${k}`) : null;
        if (el && !el.value) el.value = aktuelleRef;
      }
      if (inst.seg === "DTM") {
        const q = ((inst.des.find(d => d.de === "2005") || {}).codes || []);
        if (q.length === 1 && q[0][0] === "137") {
          const k = inst.des.findIndex(d => d.de === "2380");
          const el = k >= 0 ? $(`f_k_${j}_${k}`) : null;
          if (el && !el.value) el.value = heuteDeutsch(el.placeholder);
        }
      }
    });
  }

  // ---- Vorbelegung über URL-Fragment (#antwort=<JSON>) --------------------
  // Der Nachrichten-Validator öffnet Generatorseiten mit vorbefüllten Feldern
  // (Antwort auf eine importierte Nachricht). Format siehe antwort-mappings.js.
  let VORB;           // undefined = noch nicht gelesen, false = keine, sonst Objekt
  let vorbAngewendet = false;
  // Mehr Positionen übernimmt ein Link nicht (Sicherheitsaudit 7, ESEC-02)
  const MAX_POSITIONEN = 500;
  function leseVorbelegung() {
    try {
      const h = (global.location && global.location.hash) || "";
      const m = /[#&]antwort=([^&]+)/.exec(h);
      return pruefeVorbelegung(m ? JSON.parse(decodeURIComponent(m[1])) : null);
    } catch (e) { return false; }
  }
  // Der Link kann von überall kommen: nur den erwarteten Aufbau weitergeben
  function pruefeVorbelegung(v) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return false;
    const objekte = x => (Array.isArray(x) ? x : []).filter(o => o && typeof o === "object" && !Array.isArray(o));
    const alle = Array.isArray(v.positionen) ? v.positionen : [];
    return Object.assign({}, v, { felder: objekte(v.felder), zeitscheiben: objekte(v.zeitscheiben).slice(0, MAX_POSITIONEN),
      positionen: alle.slice(0, MAX_POSITIONEN).map(objekte), positionenImLink: alle.length });
  }
  // Wird dieselbe Generatorseite mit neuem #antwort=-Fragment geöffnet (kein
  // Reload bei reiner Hash-Navigation), Vorbelegung zurücksetzen und neu anwenden.
  if (typeof global.addEventListener === "function")
    global.addEventListener("hashchange", function () {
      VORB = undefined; vorbAngewendet = false;
      const sel = $('pruefi');
      if (sel && typeof sel.onchange === "function") sel.onchange();
    });
  function instPasst(inst, f) {
    if (inst.seg !== f.seg || (f.abschnitt && inst.section !== f.abschnitt)) return false;
    if (f.qual && f.qualDe) {
      const deE = inst.des.find(d => d.de === f.qualDe);
      const codes = deE ? (deE.codes || []).map(c => c[0]) : [];
      if (!codes.includes(f.qual)) return false;
    }
    return inst.des.some(d => d.de === f.de);
  }
  // `unter`: { seg, qual } — das Feld gehört zur Gruppe, die dieses Segment eröffnet (CAV+Z91 unter SEQ+Z98)
  function stehtUnter(liste, j, u) {
    if (!u) return true;
    let x = j;
    while (x >= 0 && liste[x].seg !== u.seg) x--;
    return x >= 0 && liste[x].des.some(d => (d.codes || []).some(c => c[0] === u.qual));
  }
  function setzeFeld(pfad, inst, f) {
    const haken = $(feldId(pfad, "mit"));
    if (haken) haken.checked = !f.weg;
    // Vorgabe einer Prozesskette: Segment mit festem Code weglassen (CAV+ZV4 bei Produkten ohne Wertedetails)
    if (VORGABE && VORGABE.weg) {
      if (f.weg) { VORGABE.weg.add(pfad); return true; }
      VORGABE.weg.delete(pfad);
      // Dasselbe Segment mit weiteren Werten: CAV+Z84 und CAV+Z86 unter einem CCI
      if (f.weitere) VORGABE.weitere.set(pfad, f);
    }
    // Dieselbe Datenelementnummer kann mehrfach vorkommen (STS: DE 9013 je
    // Wiederholung der Gruppe C556). Vorrang hat der Eintrag, dessen Codeliste den
    // zu setzenden Wert führt — sonst landete die Ergänzung ZW4 im Transaktionsgrund.
    const treffer = [];
    inst.des.forEach((d, i) => { if (d.de === f.de) treffer.push(i); });
    if (!treffer.length) return false;
    const k = treffer.find(i => (inst.des[i].codes || []).some(c => c[0] === f.wert));
    // `stelle`: das wievielte gleichnamige Datenelement (FTX: vier DE4440 mit eigener Bedeutung)
    return setzeFeldAn(pfad, inst, f, typeof k === "number" ? k : treffer[f.stelle || 0]);
  }
  function setzeFeldAn(pfad, inst, f, k) {
    const el = $(inst.seg === "UNB" ? `f_${pfad}_unb26` : feldId(pfad, k));   // im UNB ist nur DE 0026 wählbar
    if (!el) return false;
    if (el.multiple) {
      let ok = false;
      Array.from(el.options).forEach(o => { if (o.value === f.wert) { o.selected = true; ok = true; } });
      return ok;
    }
    if (el.tagName === "SELECT" && !Array.from(el.options).some(o => o.value === f.wert)) return false;
    el.value = f.wert;
    // Antwortcode, Status und EBD-Nummer hängen zusammen: Liste bzw. Code nachführen
    const st = antwortStelle(inst);
    if (st && k === st.status) { if (!f.ohneAntwortcodes) aktualisiereAntwortcodes(); }
    else if (st && (k === st.ebd || k === st.code)) synchronisiereEbd(el, [[inst, pfad]]);
    return true;
  }
  function wendeVorbelegungAn(meta) {
    const v = VORB;
    if (!v || vorbAngewendet) return;
    vorbAngewendet = true;
    // Nur gültige MP-IDs übernehmen (n13; Sicherheitsaudit 2, NSEC-05).
    const mpId = w => typeof w === "string" && /^\d{13}$/.test(w);
    if (mpId(v.absender) && $('absender')) $('absender').value = v.absender;
    if (mpId(v.empfaenger) && $('empfaenger')) $('empfaenger').value = v.empfaenger;
    aktualisiereAntwortcodes();      // Sparte des Empfängers: welche EBD gelten
    // Marktpartner, deren Rolle die Quellnachricht nicht führt (etwa der alte
    // Lieferant bei einer Anmeldung des neuen), bleiben leer und werden als
    // Ergänzungsbedarf gekennzeichnet — geraten wird hier nichts.
    (Array.isArray(v.offen) ? v.offen : []).forEach(id => {
      const el = typeof id === "string" ? $(id) : null;
      if (!el || el.tagName !== "INPUT") return;
      el.value = "";
      el.placeholder = "MP-ID ergänzen – aus der Quellnachricht nicht ableitbar";
      if (el.classList) el.classList.add("mp-offen");
    });
    const { kopf, pos, schluss } = teile(meta);
    // Antwort: BGM- und IMD-Code der Ausgangsnachricht, soweit das AHB der Antwort sie zulässt
    const q = v.quelle && typeof v.quelle === "object" ? v.quelle : {};
    [["BGM", "1001", q.bgm], ["IMD", "7081", q.imd]].forEach(([seg, de, wert]) => uebernimm("k", kopf, { seg, de, wert }));
    // Ohne Bereichsangabe wird auch der Positionsteil durchsucht: Bei UTILMD liegen
    // die fachlichen Angaben (Vorgang, Lokation, Termine) in SG4 und höher, also im
    // Positionsteil — eine feste Zuordnung auf "kopf" ginge dort ins Leere.
    const bloecke = [["k", kopf], ["s", schluss]];
    if (pos.length) {
      if (!posCount) addPos();
      bloecke.push(["p1", pos]);
    }
    // Antwortcode und EBD zuletzt: Welche zur Wahl stehen, hängt von den übrigen Feldern ab (ORDRSP 19117: BGM+Z51 E_0470, Z52
    // E_0497). Der Code vor dem EBD, denn mehrere EBD führen denselben Code; das EBD entscheidet dann.
    const rang = f => bloecke.reduce((r, [, liste]) => r || liste.reduce((x, inst) => {
      const st = !x && instPasst(inst, f) ? antwortStelle(inst) : null;
      return x || (!st ? 0 : inst.des[st.code].de === f.de ? 1 : inst.des[st.ebd].de === f.de ? 2 : 0);
    }, 0), 0);
    const felder = (v.felder || []).map((f, i) => ({ f, i, rang: rang(f) })).sort((a, b) => a.rang - b.rang || a.i - b.i);
    let antwortNeu = false;
    for (const { f, rang: r } of felder) {
      if (r && !antwortNeu) { antwortNeu = true; aktualisiereAntwortcodes(); }
      let gesetzt = false;
      for (const [prefix, liste] of bloecke) {
        if (f.bereich === "kopf" && prefix !== "k") continue;
        if (f.bereich === "schluss" && prefix !== "s") continue;
        if (f.bereich === "pos" && prefix !== "p1") continue;
        liste.forEach((inst, j) => {
          if (gesetzt && !f.alle) return;
          if (instPasst(inst, f) && stehtUnter(liste, j, f.unter) && setzeFeld(`${prefix}_${j}`, inst, f)) gesetzt = true;
        });
        if (gesetzt && !f.alle) break;
      }
    }
    // Verwendungszeiträume (SG6): je Zeitscheibe eine Wiederholung mit Code
    // (Z49 gültige Daten / Z53 keine Daten), Zeitraum-ID, „ab" und optional „bis".
    const zg = pos.length ? zeitraumGruppe(pos) : null;
    if (zg && (v.zeitscheiben || []).length) {
      v.zeitscheiben.forEach((z, idx) => {
        const nr = idx === 0 ? 1 : addZeitraum(1);
        if (!nr) return;
        const pfad = idx === 0 ? `p1_${zg.von}` : `p1w${nr}_${zg.von}`;
        const rff = pos[zg.von];
        const kCode = deIndex(rff, "1153"), kId = deIndex(rff, "1156");
        const elCode = kCode >= 0 ? $(`f_${pfad}_${kCode}`) : null;
        if (elCode && z.code) {
          if (elCode.multiple) Array.from(elCode.options).forEach(o => { if (o.value === z.code) o.selected = true; });
          else if (Array.from(elCode.options || []).some(o => o.value === z.code)) elCode.value = z.code;
        }
        const elId = kId >= 0 ? $(`f_${pfad}_${kId}`) : null;
        if (elId) elId.value = String(z.id || nr);
        for (let x = zg.von + 1; x <= zg.bis; x++) {
          const q = ((pos[x].des.find(d => d.de === "2005") || {}).codes || []).map(c => c[0]);
          const wert = q.includes("Z25") ? z.ab : (q.includes("Z26") ? z.bis : null);
          const k = deIndex(pos[x], "2380");
          const el = k >= 0 ? $(`f_${idx === 0 ? `p1_${x}` : `p1w${nr}_${x}`}_${k}`) : null;
          if (el && wert) el.value = wert;
        }
      });
    }

    // Führt die Prüf-ID keinen Positionsteil, legt addPos() nichts an (Fachaudit 3, F3-21)
    if (pos.length) setzePositionen(v, pos);
    // Transaktionsgrund und Ergänzung (STS+7) je Vorgang der Ausgangsnachricht
    (Array.isArray(q.grund) ? q.grund : []).slice(0, posCount).forEach((codes, i) => (Array.isArray(codes) ? codes : [])
      .forEach(wert => uebernimm(`p${i + 1}`, pos, { seg: "STS", qualDe: "9015", qual: "7", de: "9013", wert })));
    aktualisiereAbhaengigkeiten();
  }
  // Positionen aus der Vorbelegung. Die Antwortcodes hängen vom Status ab und werden für alle
  // Positionen zusammen nachgeführt: erst Positionen und übrige Felder, dann die Codes. Einzeln je
  // Feld käme die Seite bei hundert Positionen zum Stehen (Sicherheitsaudit 7, ESEC-02).
  function setzePositionen(v, pos) {
    const positionen = v.positionen || [];
    if (!positionen.length) return;
    while (posCount < positionen.length) addPos(true);
    if (v.positionenImLink > positionen.length) {
      const hinweis = document.createElement('div');
      hinweis.className = 'hint';
      hinweis.textContent = `Der Link enthält ${v.positionenImLink} Positionen. Übernommen sind die ersten ${positionen.length}.`;
      $('posListe').insertBefore(hinweis, $('posListe').firstChild);
    }
    const istAntwort = f => pos.some(inst => {
      const st = instPasst(inst, f) ? antwortStelle(inst) : null;
      return st && [st.code, st.ebd].some(k => inst.des[k].de === f.de);
    });
    const setze = welche => positionen.forEach((felder, i) => felder.forEach(f => {
      if (istAntwort(f) !== welche) return;
      pos.some((inst, j) => instPasst(inst, f) && stehtUnter(pos, j, f.unter) && setzeFeld(`p${i + 1}_${j}`, inst, Object.assign({}, f, { ohneAntwortcodes: true })));
    }));
    setze(false);
    aktualisiereAntwortcodes();
    setze(true);
  }
  // Einen Code setzen, wenn das AHB ihn an dieser Stelle führt; sonst bleibt die Vorgabe.
  function uebernimm(prefix, liste, f) {
    liste.forEach((inst, j) => {
      if (f.wert && instPasst(inst, f) && inst.des.some(d => d.de === f.de && (d.codes || []).some(c => c[0] === f.wert)))
        setzeFeld(`${prefix}_${j}`, inst, f);
    });
  }

  // Beispiel-MP-IDs passend zur Codevergabestelle des AHB: Lässt der UNB der Prüf-ID nur
  // GS1 (14) und DVGW (502) zu (MSCONS Gas, z. B. 13002/13007/13008/13009/13013), werden die
  // vorbelegten BDEW-Beispielnummern (99…) durch DVGW-Beispielnummern (98…) ersetzt — und
  // umgekehrt. Eigene Eingaben bleiben unberührt (Fachaudit 21.12.2026, N-02). Führt das AHB
  // keinen UNB, entscheidet DE3055 im NAD+MS: 332 ohne 293 heißt Sparte Gas (UTILMD Gas, 17103).
  const BEISPIEL_MP = { "9900000000001": "9800000000001", "9900000000002": "9800000000002" };
  function beispielMpIds(meta) {
    const alle = meta.instanzen || [];
    const codesVon = d => ((d || {}).codes || []).map(c => c[0]);
    const unb = ((alle.find(i => i.seg === "UNB") || {}).des || []).filter(d => d.de === "0007");
    [["absender", "MS"], ["empfaenger", "MR"]].forEach(([id, qual], k) => {
      const el = $(id);
      if (!el) return;
      let codes = codesVon(unb[k]);
      if (!codes.length) {
        const nad = alle.find(i => i.seg === "NAD" && codesVon(i.des.find(d => d.de === "3035")).includes(qual));
        codes = nad ? codesVon(nad.des.find(d => d.de === "3055")).map(c => ({ "293": "500", "332": "502" }[c])) : [];
      }
      const v = String(el.value || "").trim();
      if (codes.includes("500")) {   // Strom oder beide Sparten: Vorgabe 99…
        const zurueck = Object.keys(BEISPIEL_MP).find(x => BEISPIEL_MP[x] === v);
        if (zurueck) el.value = zurueck;
      } else if (codes.includes("502") && BEISPIEL_MP[v]) el.value = BEISPIEL_MP[v];
    });
  }

  function renderFor(pruefi, meta) {
    if (VORB === undefined) VORB = leseVorbelegung();
    // Vorbelegung verlangt eine andere Prüf-ID: Auswahl umstellen und die
    // Seiten-Logik (onchange) erneut rendern lassen
    if (VORB && !vorbAngewendet && VORB.pruefi && pruefi !== VORB.pruefi) {
      const sel = $('pruefi');
      if (sel && Array.from(sel.options).some(o => o.value === VORB.pruefi)) {
        sel.value = VORB.pruefi;
        if (typeof sel.onchange === "function") { sel.onchange(); return; }
      }
    }
    aktuellePruefi = pruefi; aktuelleMeta = meta;
    setzeListen(meta);
    baueSchrittAuswahl();
    const { kopf, pos, schluss } = teile(meta);
    let html = "";
    kopf.forEach((inst, j) => { html += instanzHtml(`k_${j}`, inst); });
    if (schluss.length) {
      html += `<div class="fix" style="margin-top:10px"><strong>Summenteil (nach UNS)</strong></div>`;
      schluss.forEach((inst, j) => { html += instanzHtml(`s_${j}`, inst); });
    }
    $('kopfFelder').innerHTML = html;
    $('panelPositionen').style.display = pos.length ? '' : 'none';
    $('posListe').innerHTML = ''; posCount = 0;
    vorbelegeStandards(meta);   // Referenz + DTM+137 vorbelegen (vor addPos: gleiche Referenz)
    beispielMpIds(meta);
    if (pos.length) addPos();
    // Abhängige Segmentgruppen sofort auswerten und bei jeder Eingabe nachführen
    ["kopfFelder", "posListe"].forEach(id => {
      const wurzel = $(id);
      if (!wurzel || wurzel.dataset.abhaengigkeitAktiv) return;
      wurzel.dataset.abhaengigkeitAktiv = "1";
      wurzel.addEventListener("change", aktualisiereAbhaengigkeiten);
      wurzel.addEventListener("input", aktualisiereAbhaengigkeiten);
    });
    aktualisiereAbhaengigkeiten();
    ["kopfFelder", "posListe"].forEach(id => {
      const wurzel = $(id);
      if (!wurzel || wurzel.dataset.zeitanzeigeAktiv) return;
      wurzel.dataset.zeitanzeigeAktiv = "1";
      wurzel.addEventListener("input", aktualisiereZeitanzeige);
      wurzel.addEventListener("change", aktualisiereZeitanzeige);
      wurzel.addEventListener("change", e => synchronisiereEbd(e.target));
      wurzel.addEventListener("change", e => pruefeSchritt(e.target));
      wurzel.addEventListener("change", () => aktualisiereAntwortcodes());
    });
    // Die Sparte des Empfängers entscheidet mit, welche EBD gelten
    const empfaenger = $('empfaenger');
    if (empfaenger && empfaenger.dataset && !empfaenger.dataset.ebdAktiv) {
      empfaenger.dataset.ebdAktiv = "1";
      empfaenger.addEventListener("change", () => aktualisiereAntwortcodes());
    }
    aktualisiereZeitanzeige();
    // Die Antwortcode-Listen entstehen erst, wenn das Formular im Dokument steht:
    // Welche Codes ein Entscheidungsbaum erreichen kann, hängt an den Feldwerten
    // (etwa der Transaktionsgrundergänzung), die beim Aufbau des HTML noch fehlen.
    letzterKontext = "";
    aktualisiereAntwortcodes(true);
    synchronisiereEbd();
    if (VORB && !vorbAngewendet && (!VORB.pruefi || VORB.pruefi === pruefi))
      wendeVorbelegungAn(meta);
    aktualisiereAntwortcodes(!!VORB);
    if (global.EdiCodeauswahl) global.EdiCodeauswahl.aktualisiere();
  }

  // Merkmale des Geschäftsvorfalls, die die Entscheidungsbäume abfragen. Bisher
  // ausgewertet: die Art der Lokation aus der Transaktionsgrundergänzung (STS+7,
  // 2. Gruppe C556) bzw. aus der betroffenen Lokation im STS+Z35.
  // ZAP = ruhende Marktlokation, ZW0–ZW2 = Geschäftsvorfall 1–3 der Zuordnung,
  // ZW6/ZW7 = pauschale bzw. gemessene Marktlokation.
  const ERGAENZUNG_MERKMAL = {
    ZW3: { lokationsart: "erzeugend" },   ZW4: { lokationsart: "verbrauchend" },
    ZW5: { lokationsart: "tranche" },     ZAP: { lokationsart: "ruhend" },
    ZW0: { geschaeftsvorfall: "1" },      ZW1: { geschaeftsvorfall: "2" },
    ZW2: { geschaeftsvorfall: "3" },
    ZW6: { messtechnik: "pauschal" },     ZW7: { messtechnik: "gemessen" },
  };
  function ebdKontext() {
    const meta = aktuelleMeta;
    const kontext = {};
    if (!meta) return kontext;
    alleInstanzPfade(meta).forEach(([inst, pfad]) => {
      if (inst.seg !== "STS") return;
      inst.des.forEach((deE, k) => {
        if (deE.de !== "9013" || (deE.pos || 0) < 3) return;
        const v = deWertIdx(inst, pfad, k);
        const merkmale = ERGAENZUNG_MERKMAL[Array.isArray(v) ? v[0] : v];
        if (merkmale) Object.keys(merkmale).forEach(m => { if (!kontext[m]) kontext[m] = merkmale[m]; });
      });
    });
    return kontext;
  }

  // Antwortcode-Auswahlfelder nachführen: Welche Codes ein Entscheidungsbaum
  // überhaupt erreichen kann, hängt vom Geschäftsvorfall ab (etwa der gemeldeten
  // Lokationsart). Ändert sich dort etwas, wird die Liste neu aufgebaut.
  let letzterKontext = "";
  function aktualisiereAntwortcodes(erzwingen) {
    const meta = aktuelleMeta;
    if (!meta || SICHT) return;   // kuratierte Sicht: das Profil-Modul führt die Auswahl nach
    const kontext = ebdKontext();
    const stellen = [];
    alleInstanzPfade(meta).forEach(([inst, pfad]) => {
      const st = antwortStelle(inst);
      if (!st || (inst.des[st.code].codes || []).length) return;
      const status = st.status >= 0 ? String(deWertIdx(inst, pfad, st.status) || "") : "";
      const sicht = formularSicht(pfad);
      stellen.push({ inst, pfad, st, k: st.code, status, sicht, ebds: passendeEbds(inst, st, sicht) });
    });
    const kennung = JSON.stringify([kontext, stellen.map(x => [x.pfad, x.status, x.sicht.sparte, x.ebds])]);
    if (!erzwingen && kennung === letzterKontext) return;
    letzterKontext = kennung;
    stellen.forEach(({ inst, pfad, st, k, status, sicht, ebds }) => {
      const ebdFeld = $(`f_${pfad}_${st.ebd}`);
      Array.from((ebdFeld && ebdFeld.options) || []).forEach(o => {
        if (EBD_NR.test(o.value)) o.hidden = o.disabled = !ebds.includes(o.value);
      });
      const id = `f_${pfad}_${k}`, el = $(id);
      if (!el || !el.options) return;
      const alt = el.value, altEbd = gewaehltesEbd(el);
      // feldHtml bildet die Feld-Kennung als `f_<pfad>_<index>` — beim Neuaufbau
      // muss sie erhalten bleiben, sonst findet die Erzeugung das Feld nicht mehr.
      const html = antwortcodeFeld(id, inst, inst.des[k], false, undefined, status, sicht);
      if (!html) return;
      const behaelter = el.parentNode;                         // das umgebende .field
      if (!behaelter || !behaelter.parentNode) return;
      behaelter.outerHTML = html;
      // Code nicht mehr zulässig: beim gewählten EBD bleiben, solange es passt
      const neu = $(id);
      if (alt && !waehleAntwort(neu, alt, altEbd) && altEbd) {
        const erster = Array.from(neu.options).find(o => o.getAttribute("data-ebd") === altEbd);
        if (erster) waehleAntwort(neu, erster.value, altEbd);
      }
    });
    synchronisiereEbd();
    waehleSchrittZurAusgangsnachricht();
    wendeSchrittAn();
  }

  function gewaehltesEbd(feld) {
    const opt = feld && feld.selectedOptions && feld.selectedOptions[0];
    return (opt && opt.getAttribute && opt.getAttribute("data-ebd")) || "";
  }
  // Code (und EBD) im Auswahlfeld einstellen; ohne Treffer bleibt die Vorgabe stehen.
  function waehleAntwort(feld, code, ebd) {
    if (!feld || !code) return false;
    const alle = Array.from(feld.options || []);
    const treffer = alle.find(o => o.value === code && (!ebd || o.getAttribute("data-ebd") === ebd));
    if (treffer) feld.selectedIndex = alle.indexOf(treffer);
    return !!treffer;
  }

  // Führt der AHB einer Prüf-ID mehrere EBD (DE 1131, AJT: DE 1082), gehört zum gewählten
  // Antwortcode genau eines davon — die EBD-Nummer wird deshalb nachgezogen. Wählt jemand
  // umgekehrt die EBD-Nummer (`geaendert`), folgt der Code: derselbe, sonst der erste des EBD.
  // `nur`: Stellen, die sich geändert haben können; ohne Angabe alle.
  function synchronisiereEbd(geaendert, nur) {
    const meta = aktuelleMeta;
    if (!meta || SICHT) return;   // kuratierte Sicht: EBD-Nummer kommt aus deren Auswahlfeld
    (nur || alleInstanzPfade(meta)).forEach(([inst, pfad]) => {
      const st = antwortStelle(inst);
      if (!st || (inst.des[st.code].codes || []).length) return;
      const quelle = $(`f_${pfad}_${st.code}`), ziel = $(`f_${pfad}_${st.ebd}`);
      if (!quelle || !ziel || !quelle.selectedOptions || !ziel.options) return;
      if (geaendert === ziel && ziel.value) {
        const erster = Array.from(quelle.options).find(o => o.getAttribute("data-ebd") === ziel.value);
        if (!waehleAntwort(quelle, quelle.value, ziel.value) && erster) waehleAntwort(quelle, erster.value, ziel.value);
      }
      const ebd = gewaehltesEbd(quelle);
      if (ebd && Array.from(ziel.options).some(o => o.value === ebd)) ziel.value = ebd;
    });
  }

  // ---- Zeitangabe der Nachricht unter jedem Datumsfeld --------------------
  // EDIFACT führt Zeitpunkte in UTC (Format 303: CCYYMMDDHHMM+00). Ein Termin
  // „zum 01.09.2026" ist das Tagesende des 31.08.2026; in der Nachricht steht
  // 202608312200+00, weil im Sommer MESZ (UTC+2) gilt. Der Hinweis zeigt genau
  // den Wert, der erzeugt wird, samt Lesart in deutscher Zeit.
  const ZEITZONE_KURZ = { 60: "MEZ", 120: "MESZ" };
  function zeitHinweis(roh, wert303, code) {
    if (!wert303) return "";
    // Wert genau so zeigen, wie er in der Nachricht steht — einschließlich der
    // EDIFACT-Maskierung des Pluszeichens (?+00).
    const teileWert = `${edi(wert303)}:${code}`;
    const m = String(roh).match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}):(\d{2}))?$/);
    if (!m || !/^\d{12}\+00$/.test(wert303)) return `EDIFACT: ${teileWert}`;
    // Reines Datum im MaKo-Modus: Der Termin meint den Tagesbeginn deutscher Zeit
    // (Strom 00:00 / Gas 06:00) — Lesart und Zone folgen der MESZ-Tabelle, nicht
    // der Zeitzone des Rechners.
    if (CFG.makoDatum && !m[4]) {
      const stunde = (String((CFG.formatConfig || {}).sparte).toUpperCase() === "GAS") ? 6 : 0;
      const zoneM = istMESZ(Number(m[3]), Number(m[2]), Number(m[1]), stunde) ? "MESZ" : "MEZ";
      const p = n => String(n).padStart(2, "0");
      let lesartM = `${m[1]}.${m[2]}.${m[3]} ${p(stunde)}:00 ${zoneM}`;
      if (stunde === 0) {
        const vortag = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]) - 1));
        lesartM += ` = Tagesende ${p(vortag.getUTCDate())}.${p(vortag.getUTCMonth() + 1)}.${vortag.getUTCFullYear()} 24:00`;
      } else {
        lesartM += " (Beginn des Gastages)";
      }
      return `EDIFACT: ${teileWert} · ${lesartM}`;
    }
    const std = Number(m[4] || 0), min = Number(m[5] || 0);
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), std, min);
    const versatz = -d.getTimezoneOffset();
    const zone = ZEITZONE_KURZ[versatz] || `UTC${versatz >= 0 ? "+" : "-"}${Math.abs(versatz) / 60}`;
    // 00:00 eines Tages ist zugleich das Ende des Vortages — so liest es der AHB
    // bei „Ende zum" / „Beginn zum".
    let lesart = `${m[1]}.${m[2]}.${m[3]} ${String(std).padStart(2, "0")}:${String(min).padStart(2, "0")} ${zone}`;
    if (std === 0 && min === 0) {
      const vortag = new Date(d.getTime() - 86400000);
      const p = n => String(n).padStart(2, "0");
      lesart += ` = Tagesende ${p(vortag.getDate())}.${p(vortag.getMonth() + 1)}.${vortag.getFullYear()} 24:00`;
    }
    return `EDIFACT: ${teileWert} · ${lesart}`;
  }
  function aktualisiereZeitanzeige() {
    const meta = aktuelleMeta;
    if (!meta) return;
    alleInstanzPfade(meta).forEach(([inst, pfad]) => {
      inst.des.forEach((deE, k) => {
        if (deE.de !== "2380") return;
        const ziel = $(feldId(pfad, k) + "_utc");
        if (!ziel) return;
        const roh = wert(pfad, k);
        if (!roh || Array.isArray(roh)) { ziel.textContent = ""; return; }
        const w = datumNach(inst, pfad, k, [], "");
        ziel.textContent = w ? zeitHinweis(roh, w[0], w[1]) : "";
      });
    });
  }

  // ---- Erzeugung ---------------------------------------------------------
  function wert(pfad, k) {
    const el = $(feldId(pfad, k));
    if (!el) return "";
    if (el.multiple) return Array.from(el.selectedOptions).map(o => o.value);
    return el.value.trim();
  }
  function deWert(inst, pfad, deNr) {
    const k = inst.des.findIndex(d => d.de === deNr);
    if (k < 0) return "";
    return deWertIdx(inst, pfad, k);
  }
  // Wert eines bestimmten Eintrags der Datenelementliste. Nötig, wo dieselbe
  // Datenelementnummer mehrfach vorkommt — im STS-Segment trägt jede Wiederholung
  // der Gruppe C556 erneut das DE 9013 (Transaktionsgrund, Ergänzung, …).
  function deWertIdx(inst, pfad, k) {
    const deE = inst.des[k];
    if (!deE) return "";
    const el = $(feldId(pfad, k));
    if (el) return wert(pfad, k);
    if ((deE.codes || []).length === 1) return deE.codes[0][0];
    return "";
  }
  // ---- Abhängige Segmente (AHB-Bedingungen) ------------------------------
  // Eine Segmentgruppe kann an einen Codewert einer anderen Segmentgruppe gebunden
  // sein. Beispiel UTILMD Strom 55001:
  //     SG5 LOC+Z16 (Marktlokation)          Muss [2061] ∧ [67]
  //     SG5 LOC+Z22 (Ruhende Marktlokation)  Muss [2061] ∧ [96]
  //     [96] Wenn SG4 STS+7++xxx+ZAP (Transaktionsgrundergänzung ruhende
  //          Marktlokation) vorhanden
  // Wird im STS+7 die Ergänzung ZAP gewählt, ist folglich LOC+Z22 zu füllen und
  // LOC+Z16 entfällt — und umgekehrt. Die auswertbaren Bedingungen stehen als
  // `schalter` an der Segmentinstanz (erzeugt von scripts/ahb_form_meta.py).

  function alleInstanzPfade(meta) {
    const { kopf, pos, schluss } = teile(meta);
    const paare = [];
    kopf.forEach((inst, j) => paare.push([inst, `k_${j}`]));
    schluss.forEach((inst, j) => paare.push([inst, `s_${j}`]));
    if (pos.length) {
      if (SICHT && SICHT.posAktiv) {
        // Kuratierte Sicht: genau eine Position (ein Vorgang), ohne posListe-DOM.
        pos.forEach((inst, j) => paare.push([inst, `p1_${j}`]));
      } else {
        Array.from((EL('posListe') || { children: [] }).children).forEach(div => {
          const i = div.id.replace('pos', '');
          pos.forEach((inst, j) => paare.push([inst, `p${i}_${j}`]));
        });
      }
    }
    return paare;
  }

  // Segment nur aus festen Codes, das der AHB nicht unbedingt verlangt (IMD+Z60 der 17118, „Soll [104] ∧ [105]“): Ohne Eingabefeld
  // braucht es einen eigenen Haken. Schließt es ein anderes Segment aus ([106]: Produkte nur ohne IMD+Z60), ist es anfangs abgewählt.
  function abwaehlbar(inst) {
    return !SICHT && !(inst.sg && inst.sgExpr) && /^(Soll|Kann)\b/.test(inst.expr || "") && inst.des.length > 0 && inst.des.every(d => (d.codes || []).length === 1);
  }
  function schliesstAus(inst) {
    const codes = inst.des.map(d => d.codes[0][0]);
    return ((aktuelleMeta || {}).instanzen || []).some(i => (i.schalter || []).some(x => x.art === "code_fehlt" && x.seg === inst.seg && x.codes.some(c => codes.includes(c))));
  }
  function abgewaehlt(pfad) {
    if (VORGABE && VORGABE.weg && VORGABE.weg.has(pfad)) return true;
    const el = $(feldId(pfad, "mit"));
    return !!el && !el.checked;
  }
  // Fehlt die übergeordnete Gruppe wegen ihrer Schaltregel? Dann entfallen auch ihre Untergruppen (SG30 ohne SG29).
  function elternAus(inst, meta) {
    let b = [...LISTEN].map(l => bloeckeVon(l).get(inst)).find(Boolean) || null;
    for (b = b && b.eltern; b; b = b.eltern) if (!schalterErfuellt(b.inst, meta)) return true;
    return false;
  }

  function codeIstGewaehlt(regel, meta) {
    let gefunden = false;
    alleInstanzPfade(meta).forEach(([inst, pfad]) => {
      if (inst.seg !== regel.seg || abgewaehlt(pfad)) return;
      if (regel.sg && (inst.sg || "") !== regel.sg) return;
      if (regel.mitEbd) {   // Code und Entscheidungsbaum desselben Status: „A04:E_0472“
        const des = inst.des || [], w = de => { const k = des.findIndex(d => d.de === de), v = k < 0 ? "" : wert(pfad, k); return String((Array.isArray(v) ? v[0] : v) || ((des[k] || {}).codes || []).length === 1 && des[k].codes[0][0] || "").split(":")[0]; };
        if (regel.mitEbd.includes(w("9013") + ":" + w("1131"))) gefunden = true;
        return;
      }
      (inst.des || []).forEach((deE, k) => {
        const w = wert(pfad, k);
        const werte = Array.isArray(w) ? w : (w ? [w] : []);
        // fest vorgegebene Einzelcodes zählen ebenfalls als gewählt
        if (!werte.length && (deE.codes || []).length === 1) werte.push(deE.codes[0][0]);
        if (werte.some(v => regel.codes.includes(String(v).split(":")[0]))) gefunden = true;
      });
    });
    return gefunden;
  }

  function schalterErfuellt(inst, meta) {
    const regeln = inst.schalter || [];
    if (!regeln.length) return true;
    return regeln.every(regel => {
      const da = codeIstGewaehlt(regel, meta);
      return regel.art === "code_fehlt" ? !da : da;
    });
  }

  function aktualisiereAbhaengigkeiten() {
    const meta = aktuelleMeta;
    if (!meta || SICHT) return;   // kuratierte Sicht: das Profil-Modul schaltet seine Blöcke selbst
    alleInstanzPfade(meta).forEach(([inst, pfad]) => {
      const block = document.querySelector(`[data-instanz="${pfad}"]`);
      if (!block) return;
      const aktiv = schalterErfuellt(inst, meta) && !elternAus(inst, meta);
      block.style.display = aktiv ? "" : "none";
      block.dataset.aktiv = aktiv ? "1" : "0";
    });
  }

  // Datum mit Uhrzeit (TT.MM.JJJJ HH:MM, deutsche Zeit) im Format des AHB (aus datumNach).
  function datumMitUhrzeit(m, fmt, zeitCode) {
    const pad = n => String(n).padStart(2, '0');
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]));
    const v = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
    if (fmt.includes("303") || fmt.includes("304") || !fmt.length) return [`${v}+00`, zeitCode];
    if (fmt.includes("203")) return [v, "203"];
    // 501 = HHMMHHMM (Zeitspanne) in gesetzlicher deutscher Zeit ([503]) — ohne
    // Zonenanhang und ohne UTC-Umrechnung (Fachaudit 21.12.2026, M-07).
    if (fmt.includes("501")) return [`${m[4]}${m[5]}2359`, "501"];
    if (fmt.includes("102")) return [`${m[3]}${m[2]}${m[1]}`, "102"];
    if (fmt.includes("106")) return [`${m[2]}${m[1]}`, "106"];   // MMDD
    if (fmt.includes("802")) return [m[2], "802"];               // Monat
    if (fmt.includes("602")) return [m[3], "602"];               // CCYY
    return [`${v}+00`, zeitCode];
  }

  // Reines Datum (TT.MM.JJJJ) im Format des AHB; kuratierte Masken (CFG.makoDatum)
  // setzen den prozessualen Tagesbeginn (aus datumNach).
  function reinesDatum(inst, m, fmt, zeitCode) {
    if (fmt.includes("102")) return [`${m[3]}${m[2]}${m[1]}`, "102"];
    // Reines Datum als prozessualer Termin (kuratierte Masken, CFG.makoDatum):
    // Tagesbeginn deutscher Zeit (Strom 00:00 / Gas 06:00) in UTC umgerechnet.
    // Ausnahme DTM+137 (Nachrichtendatum): Datum + Uhrzeit der Erstellung.
    if (CFG.makoDatum && (fmt.includes("303") || fmt.includes("304") || !fmt.length)) {
      if (((inst.des.find(x => x.de === "2005") || { codes: [] }).codes || []).some(c => c[0] === "137"))
        return nachrichtenzeitpunkt(m, zeitCode);
      return [makoUtc(Number(m[1]), Number(m[2]), Number(m[3]), (CFG.formatConfig || {}).sparte), zeitCode];
    }
    if (fmt.includes("303") || fmt.includes("304") || !fmt.length)
      return [`${m[3]}${m[2]}${m[1]}0000+00`, zeitCode];
    if (fmt.includes("203")) return [`${m[3]}${m[2]}${m[1]}0000`, "203"];
    if (fmt.includes("106")) return [`${m[2]}${m[1]}`, "106"];   // MMDD
    if (fmt.includes("802")) return [m[2], "802"];               // Monat
    if (fmt.includes("602")) return [m[3], "602"];               // CCYY
    return [`${m[3]}${m[2]}${m[1]}0000+00`, zeitCode];
  }

  // DTM+137 (Nachrichtendatum): Datum + Uhrzeit der Erstellung in UTC.
  function nachrichtenzeitpunkt(m, zeitCode) {
    const jetzt = new Date(); const p = n => String(n).padStart(2, "0");
    const tag = Number(m[1]), monat = Number(m[2]), jahr = Number(m[3]);
    const versatz = istMESZ(jahr, monat, tag, jetzt.getHours()) ? 2 : 1;
    let h = jetzt.getHours() - versatz, d = tag, mo = monat, j2 = jahr;
    if (h < 0) {
      h += 24;
      const vortag = new Date(Date.UTC(jahr, monat - 1, tag - 1));
      d = vortag.getUTCDate(); mo = vortag.getUTCMonth() + 1; j2 = vortag.getUTCFullYear();
    }
    return [`${j2}${p(mo)}${p(d)}${p(h)}${p(jetzt.getMinutes())}+00`, zeitCode];
  }

  function aktiverStand() {
    return (CFG.formatConfig || {}).stand || (global.EdiStand && global.EdiStand.aktiv());
  }

  // Beispiel-Artikelnummer (bzw. Artikel-ID) für eine Position ohne Eingabe: die erste laut AHB und Codeliste
  // bei der Prüf-ID zulässige, nicht befristete (erlaubte-codes.js); sonst „Leistung".
  // Bis 23.12.2026 stets 9990001000053 — bei QUOTES 15001 oder INVOIC 31001 unzulässig.
  function beispielArtikel(pruefi, inst) {
    const alle = global.erlaubteCodes || {};
    const stand = aktiverStand();
    // ohne Angaben zum Formatstand die des jüngsten (die Codeliste gilt standübergreifend)
    const daten = alle[stand] || alle[Object.keys(alle).sort().pop()];
    const d = (inst.des || []).find(x => x.de === "7140");
    const regeln = (daten && daten.pruefis[pruefi] || []).filter(x => x.seg === "LIN" && x.de === "7140");
    const r = regeln.find(x => d && x.expr === d.expr) || (alle[stand] ? null : regeln[0]);
    const moeglich = r ? daten.mengen[r.menge].filter(c => !(r.befristet || {})[c]) : [];
    // Artikelnummer, sonst (PRICAT 27003) eine vollständige Artikel-ID
    const nr = moeglich.find(c => /^\d{13}$/.test(c)) || moeglich.find(c => /^\d-\d{2}-\d-\d{3}$/.test(c));
    return nr || "9990001000053";
  }

  // Datum/Uhrzeit eines DTM im Format des AHB. Code 304 ist laut MIG CCYYMMDDHHMMSSZZZ:
  // die Sekunden (immer 00) werden ergänzt — bis 21.12.2026 entstand mit Code 304 ein Wert
  // ohne Sekunden (Fachaudit H-02: IFTSTA DTM+334, UTILTS/MSCONS DTM+293).
  function datumNach(inst, pfad, kIdx, errors, kontext) {
    const w = datumRoh(inst, pfad, kIdx, errors, kontext);
    if (w && w[1] === "304" && /^\d{12}[+-]\d{2}$/.test(w[0])) return [w[0].slice(0, 12) + "00" + w[0].slice(12), "304"];
    return w;
  }

  // Zeitspanne mit Einheit: 802 = Monat, 803 = Woche, 804 = Tag, ohne führende Null (MIG QUOTES: DTM+273:1:802).
  function zeitspanne(roh, fmt, errors, kontext) {
    const m = roh.match(/^0*([1-9]\d{0,2})\s*(Monate?|Wochen?|Tage?)?$/i);
    const code = m && { m: "802", w: "803", t: "804" }[(m[2] || "M")[0].toLowerCase()];
    if (code && fmt.includes(code)) return [m[1], code];
    errors.push(`${kontext}: Zeitspanne mit Einheit angeben, z. B. 1 Monat, 2 Wochen oder 10 Tage.`);
    return null;
  }

  function datumRoh(inst, pfad, kIdx, errors, kontext) {
    const roh = wert(pfad, kIdx);
    if (!roh || Array.isArray(roh)) return null;
    const fmt = ((inst.des.find(x => x.de === "2379") || { codes: [] }).codes).map(c => c[0]);
    // Z01 = ZZRB (Kündigungsfrist): 2-stellige Anzahl + Einheit (T/W/M) + Bezug (M/Q/H/J/T/R)
    if (fmt.includes("Z01")) {
      const z = roh.toUpperCase().match(/^(\d{1,2})([TWM])([MQHJTR])$/);
      if (z) return [`${z[1].padStart(2, "0")}${z[2]}${z[3]}`, "Z01"];
      if (!fmt.some(c => /^\d/.test(c))) {
        errors.push(`${kontext}: Frist im Format ZZRB angeben (z. B. 30TM = 30 Tage zum Monatsende).`);
        return null;
      }
    }
    // Zeitpunkt mit Zeitzone: der im AHB der Prüf-ID vorgegebene Code wird verwendet.
    // 303 = CCYYMMDDHHMMZZZ, 304 = CCYYMMDDHHMMSSZZZ (Sekunden ergänzt datumNach).
    const zeitCode = fmt.includes("303") || !fmt.length ? "303" : (fmt.includes("304") ? "304" : "303");
    let m = roh.match(/^(\d{2})\.(\d{4})$/);
    if (m && fmt.includes("610")) return [`${m[2]}${m[1]}`, "610"];
    m = roh.match(/^(\d{2}):?(\d{2})\s*[-–]\s*(\d{2}):?(\d{2})$/);
    if (m && fmt.includes("501")) return [`${m[1]}${m[2]}${m[3]}${m[4]}`, "501"];
    m = roh.match(/^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})$/);
    if (m) return datumMitUhrzeit(m, fmt, zeitCode);
    m = roh.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (m) return reinesDatum(inst, m, fmt, zeitCode);
    m = roh.match(/^(\d{4})$/);
    if (m && fmt.includes("602")) return [m[1], "602"];
    if (fmt.includes("803") || fmt.includes("804")) return zeitspanne(roh, fmt, errors, kontext);
    m = roh.match(/^(\d{1,2})$/);
    if (m && fmt.includes("802")) return [m[1].padStart(2, "0"), "802"];
    errors.push(`${kontext}: Datumsformat nicht erkannt.`);
    return null;
  }

  // Ein Ansprechpartner gehört zu dem Beteiligten (NAD) davor. Fehlt dieser in der Nachricht, etwa der Kunde des
  // Lieferanten (NAD+Z09) in der 17011, stünde der CTA sonst beim falschen Beteiligten.
  function beteiligterSteht(inst, ctx) {
    const vor = ctx.meta.instanzen.slice(0, Math.max(0, ctx.meta.instanzen.indexOf(inst))).filter(i => i.seg === "NAD").pop();
    const codes = vor ? ((vor.des.find(d => d.de === "3035") || {}).codes || []).map(c => c[0]) : [];
    const letzter = ctx.seg.filter(s => /^NAD\+/.test(s)).pop();
    return !codes.length || !letzter || codes.includes(letzter.split(/[+']/)[1]);
  }

  // Gehört der Ansprechpartner in diese Nachricht? Eingetragene Angaben zählen immer;
  // ohne Eingabe nur dort, wo der AHB die Segmentgruppe als „Muss" führt.
  function kontaktErzeugen(inst, ctx) {
    if (!beteiligterSteht(inst, ctx)) return false;
    if (ctx.mail || ctx.kontaktName) return true;
    const pflicht = ctx.kontaktPflichtSg && ctx.kontaktPflichtSg.indexOf(inst.sg || "") >= 0;
    if (pflicht && !ctx.kontaktHinweis) {
      ctx.kontaktHinweis = true;
      ctx.warn.push("Ansprechpartner (CTA/COM) ist in dieser Prüf-ID laut AHB anzugeben — "
                  + "ohne Eingabe stehen Beispielangaben in der Nachricht.");
    }
    return pflicht;
  }

  // SEQ-Gruppen (UTILMD: SG8 SEQ mit SG8-Segmenten und den Untergruppen SG9/SG10):
  // Entfällt die SEQ, entfallen auch die Segmente ihrer Gruppe. Sonst landete z. B.
  // ein vorbelegtes „CCI+++ZB3" (Auftraggebender Marktpartner, SEQ+Z60) unter der
  // vorigen SEQ+Z51 — eine nach AHB falsch geschachtelte Nachricht (55639/55649/55659,
  // aufgedeckt durch die SEQ-Bindung im Validator, 06.12.2026).
  const SEQ_GRUPPE = { SG8: 1, SG9: 1, SG10: 1 };
  function emittiere(inst, pfad, ctx) {
    const vorher = ctx.seg.length;
    if (inst.seg === "SEQ" && inst.sg === "SG8") {
      emittiereInstanz(inst, pfad, ctx);
      ctx.seqFehlt = ctx.seg.length === vorher;
      ctx.seqName = inst.section || "";
      return;
    }
    if (!SEQ_GRUPPE[inst.sg]) ctx.seqFehlt = false;
    // Übrige Segmentgruppen: Ein Gruppenöffner (Instanz mit Gruppenstatus) bestimmt,
    // ob die folgenden Segmente DERSELBEN Gruppe entstehen dürfen. Ohne NAD+Z03 kein
    // RFF+Z19 der SG12 (Audit W4, 07.12.2026: das verwaiste RFF landete hinter der
    // letzten SEQ und wurde einer fremden Gruppe zugeordnet).
    ctx.oeffnerFehlt = ctx.oeffnerFehlt || {};
    if (inst.sg && inst.sgExpr && !SEQ_GRUPPE[inst.sg]) {
      emittiereInstanz(inst, pfad, ctx);
      ctx.oeffnerFehlt[inst.sg] = ctx.seg.length === vorher ? (inst.section || inst.sg) : null;
      return;
    }
    emittiereInstanz(inst, pfad, ctx);
    if (ctx.seqFehlt && SEQ_GRUPPE[inst.sg] && ctx.seg.length > vorher) {
      const weg = ctx.seg.splice(vorher);
      ctx.warn.push(`${weg.map(s => s.replace(/'$/, "")).join(", ")} wurde nicht übernommen: `
        + `die zugehörige Segmentgruppe${ctx.seqName ? " „" + ctx.seqName + "“" : ""} (SEQ) ist nicht angegeben.`);
    } else if (!SEQ_GRUPPE[inst.sg] && inst.sg && ctx.oeffnerFehlt[inst.sg] && ctx.seg.length > vorher) {
      const weg = ctx.seg.splice(vorher);
      ctx.warn.push(`${weg.map(s => s.replace(/'$/, "")).join(", ")} wurde nicht übernommen: `
        + `das eröffnende Segment der Gruppe „${ctx.oeffnerFehlt[inst.sg]}“ fehlt.`);
    }
  }
  const STELLEN_SEGMENTE = { PIA: 1, FTX: 1, CAV: 1, CCI: 1, IMD: 1 };
  // Segment aus den Stellenangaben der Datenelemente. Ein Element (Datenelementgruppe)
  // entsteht nur, wenn darin ein Wert eingegeben ist oder es nur feste Werte (genau ein
  // Code, z. B. der Qualifier) trägt — sonst entstünde aus der festen Codeliste Z16
  // allein eine leere Verwendungszweck-Gruppe „::Z16".
  // Gilt das Datenelement nur zu einem anderen Code desselben Segments? „X [77]“ mit [77] „Wenn im selben CCI im DE7059 der Code
  // Z39 … vorhanden ist“: Bei Z41 (keine Zählzeit) entfällt der Code der Zählzeitdefinition.
  function entfaelltImSegment(inst, pfad, deE) {
    const nr = (/^X \[(\d+)\](?! *[∨⊻])/.exec(deE.expr || "") || [])[1];
    const m = nr && new RegExp(`^\\[${nr}\\] Wenn im selben ${inst.seg} im DE(\\d{4}) der Code (\\w+)\\b.*vorhanden`, "m").exec(inst.bedingungen || "");
    const k = m ? inst.des.findIndex(d => d.de === m[1]) : -1;
    return k >= 0 && deWertIdx(inst, pfad, k) !== m[2];
  }
  function baueNachStellen(inst, pfad, pflicht, errors, nurMitEingabe) {
    const el = [];
    const fest = deE => (deE.codes || []).length === 1 && !$(feldId(pfad, inst.des.indexOf(deE)));
    inst.des.forEach((deE, k) => {
      if (deE.pos == null) return;
      let v = deWertIdx(inst, pfad, k);
      // Testmodus (kuratierte Masken): Pflicht-Code ohne eigenes Auswahlfeld (z. B.
      // UTILMD Gas 44020 FTX+ABO DE4441 Z03/Z05) — erster Code des AHB als Beispielwert.
      if (!v && CFG.testmodus && pflicht && (deE.codes || []).length > 1 && !$(feldId(pfad, k))
          && /^[XM]\b/.test(String(deE.expr || "").trim()))
        v = deE.codes[0][0];
      if (Array.isArray(v)) v = v.filter(Boolean)[0] || "";
      const e = el[deE.pos] = el[deE.pos] || { werte: [], eingabe: false, nurFest: true };
      while (e.werte.length <= (deE.sub || 0)) e.werte.push("");
      e.werte[deE.sub || 0] = v ? edi(String(v)) : "";
      if (!fest(deE)) { e.nurFest = false; if (v) e.eingabe = true; }
    });
    if (nurMitEingabe && !pflicht && !el.some(e => e && e.eingabe)) return null;
    const genutzt = el.map(e => !!e && (e.eingabe || e.nurFest));
    // Pflichtsegment: erste frei einzugebende Angabe nach dem Qualifier muss belegt sein
    const ersteEingabe = inst.des.find(deE => deE.pos > 0 && !fest(deE) && /^[XM]\b/.test(deE.expr || ""));
    const kE = ersteEingabe ? inst.des.indexOf(ersteEingabe) : -1;
    const beispielCode = ersteEingabe && CFG.testmodus && pflicht && (ersteEingabe.codes || []).length > 1 && !$(feldId(pfad, kE));
    if (ersteEingabe && !deWertIdx(inst, pfad, kE) && !beispielCode && !entfaelltImSegment(inst, pfad, ersteEingabe)) {
      if (pflicht) errors.push(`${inst.seg}${inst.section ? " (" + inst.section + ")" : ""}: `
        + `Pflichtangabe ${ersteEingabe.name || "DE" + ersteEingabe.de} (DE${ersteEingabe.de}) fehlt.`);
      return null;
    }
    const teile = el.map((e, p) => genutzt[p] ? e.werte.join(":").replace(/:+$/, "") : "");
    while (teile.length && !teile[teile.length - 1]) teile.pop();   // auch Lücken: CCI+Z41 ohne Code der Zählzeitdefinition
    // Leer nur, wenn KEIN Element belegt ist — das erste darf leer sein (CCI+++ZB3:
    // DE7059 und C502 unbenutzt, Merkmal in C240).
    if (!teile.some(Boolean)) return null;
    return `${inst.seg}+${teile.join("+")}'`;
  }
  // Segmentbau je Segmentkennzeichen (früher ein switch in emittiereInstanz, Audit
  // CQ-04). Jede Funktion erhält den Kontext k = { inst, pfad, ctx, g, out, errors,
  // pflicht, seg } und legt das Segment in k.out ab oder meldet in k.errors/ctx.warn.
  const SEGMENTBAU = {
    UNB(k) {
      const { inst, pfad, ctx } = k;
      const el = $(`f_${pfad}_unb26`);
      if (el) ctx.unb0026 = el.value;
      else {
        const d26 = inst.des.find(d => d.de === "0026");
        if (d26 && (d26.codes || []).length === 1) ctx.unb0026 = d26.codes[0][0];
      }
      return;
    },
    BGM(k) {
      const { g, out, errors, pflicht } = k;
      const c = g("1001"), doc = g("1004") || "DOC-1", f1225 = g("1225");
      if (!c) { if (pflicht) errors.push("BGM: Nachrichtenart (DE1001) wählen."); return; }
      out.push(`BGM+${edi(c)}+${edi(doc)}${f1225 ? "+" + edi(f1225) : ""}'`); return;
    },
    DTM(k) {
      const { inst, pfad, ctx, g, out, errors, pflicht } = k;
      const q = g("2005");
      const kIdx = inst.des.findIndex(d => d.de === "2380");
      const w = kIdx >= 0 ? datumNach(inst, pfad, kIdx, errors, `DTM+${q}`) : null;
      if (!w) {
        if (q === "137") {
          const now = new Date(); const pad = n => String(n).padStart(2, '0');
          out.push(`DTM+137:${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}?+00:303'`);
        } else if (pflicht) errors.push(`DTM+${q} (${inst.section || ""}): Datum erforderlich.`);
        return;
      }
      out.push(`DTM+${edi(q)}:${edi(w[0])}:${edi(w[1])}'`);
      if (q === "163") ctx.hat163 = true;
      if (q === "164") ctx.hat164 = true;
      return;
    },
    IMD(k) {
      const { inst, g, out, errors, pflicht } = k;
      // IMD+7077+C272(7081)+C273(7009:1131:3055:7008). Bisher fehlten DE7077
      // (Beschreibungsformat C/F/X) und der Freitext DE7008 — eine PRICAT-Position
      // mit „IMD+F++:::Einbau kME / rLM" ließ sich nicht erzeugen.
      const fmt = g("7077"), c72 = g("7081"), c73 = g("7009"), txt = g("7008");
      if (!c72 && !c73 && !txt) { if (pflicht) errors.push(`IMD (${inst.section || ""}): Code wählen.`); return; }
      const c273 = (c73 || "") + (txt ? ":::" + edi(txt) : "");
      out.push(`IMD+${edi(fmt || "")}+${edi(c72 || "")}${c273 ? "+" + edi(c273) : ""}'`); return;
    },
    FTX(k) {
      const { g, out, errors, pflicht } = k;
      const q = g("4451"), txt = g("4440"), c1131 = g("1131");
      if (!q) { if (pflicht) errors.push("FTX: Qualifier (DE4451) wählen."); return; }
      if (!txt && !c1131 && !pflicht) return;
      out.push(`FTX+${q}++${c1131 ? edi(c1131) : ""}+${edi(txt || "Text")}'`); return;
    },
    RFF(k) {
      const { inst, ctx, g, out, errors, pflicht } = k;
      const q = g("1153");
      if (!q) return;
      if (q === "Z13") { out.push(`RFF+Z13:${ctx.pruefi}'`); return; }
      // DE1056 (Versionsnummer) steht als vierte Komponente der C506 (PARTIN RFF+AGK/ACW,
      // QUOTES RFF+APF). Bisher fiel sie weg: „RFF+AGK'" (Fachaudit 21.12.2026, M-04).
      const e1056 = inst.des.find(d => d.de === "1056");
      if (e1056) {
        const v1056 = g("1056");
        if (!v1056 && pflicht && /^[XM]\b/.test(String(e1056.expr || "").trim())) {
          errors.push(`RFF+${q} (${inst.section || ""}): Versionsnummer (DE1056) angeben.`);
          return;
        }
        const teile = [q, g("1154"), g("1156"), v1056].map(x => x ? edi(String(x)) : "");
        while (teile.length > 1 && !teile[teile.length - 1]) teile.pop();
        out.push(`RFF+${teile.join(":")}'`);
        return;
      }
      const hat1154 = inst.des.some(d => d.de === "1154");
      const ref = hat1154 ? g("1154") : "";
      // DE1156 (Zeitraum-ID) steht als dritte Komponente der C506: RFF+Z49::1'
      // (Verwendungszeitraum der Daten, Bedingung [126]).
      // In RFF+Z31/Z33 trägt sie dagegen die laufende Nummer des Lokationsbündels, laut [32]/[242] nur bei mehreren
      // Lokationsbündeln: ohne Eingabe „RFF+Z31:9992000000026“ (bis 28.12.2026 galt sie dort als Pflicht).
      const e1156 = inst.des.find(d => d.de === "1156"), hat1156 = !!e1156;
      const zeitraum = hat1156 ? g("1156") : "";
      if (hat1156 && (zeitraum || !hat1154 || !/\[(32|242)\]/.test(e1156.expr || ""))) {
        if (!zeitraum && pflicht) {
          // Testmodus: Muss-Referenz ohne Eingabe wie bisher als Platzhalter.
          if (CFG.testmodus && hat1154) { out.push(`RFF+${q}:${ref ? edi(ref) : "REF-" + q}'`); return; }
          errors.push(`RFF+${q} (${inst.section || ""}): Zeitraum-ID (DE1156) angeben.`);
          return;
        }
        if (!zeitraum && !ref) return;
        out.push(`RFF+${q}:${ref ? edi(ref) : ""}:${edi(zeitraum)}'`);
        return;
      }
      if (!ref) {
        if (!hat1154) { out.push(`RFF+${q}'`); return; }  // Qualifier-only-RFF laut AHB
        // Testmodus: Muss-Referenzen erhalten wie bisher einen Platzhalter, damit
        // die Testnachricht strukturell vollständig bleibt (REF-<Qualifier>).
        if (pflicht && CFG.testmodus) { out.push(`RFF+${q}:REF-${q}'`); return; }
        if (pflicht) errors.push(`RFF+${q}: Referenz (DE1154) angeben.`);
        return;
      }
      out.push(`RFF+${q}:${edi(ref)}'`); return;
    },
    NAD(k) {
      const { inst, ctx, g, out, errors, pflicht } = k;
      const q = g("3035");
      // Codevergabestelle (DE3055): Vorgabe aus MP-ID-Präfix, aber nur wenn der
      // AHB der Prüf-ID diesen Code zulässt (z.B. MSCONS Gas: nur 9/332)
      const nad3055 = vorgabe => {
        const codes = ((inst.des.find(d => d.de === "3055") || {}).codes || [])
          .map(c => c[0]).filter(c => /^[0-9]{1,3}$/.test(c));
        if (!codes.length || codes.includes(vorgabe)) return vorgabe;
        return codes[0];
      };
      // Wo der AHB der Prüf-ID im MS/MR-Segment zusätzlich Name/Anschrift als
      // unbedingtes Muss führt (INVOIC/REMADV: DE3036 Beteiligter, DE3164 Ort,
      // DE3251 PLZ …), entstehen Beispielangaben — wie beim Ansprechpartner
      // (CTA) weiter unten. Ohne sie wäre die erzeugte Testnachricht laut AHB
      // unvollständig und der eigene Validator meldete zu Recht ein fehlendes
      // Pflicht-Datenelement. Aufbau wie in echten Marktnachrichten:
      // NAD+MS+<MP-ID>::<3055>++<Name>:::::<3045>+<Straße>::<Nr>+<Ort>++<PLZ>+<Land>
      const brauchtAdresse = ["3036", "3164"].some(de => {
        const e = inst.des.find(d => d.de === de);
        return e && /^[XxM]$/.test(String(e.expr || "").trim());
      });
      const adresse = () => {
        if (!brauchtAdresse) return "";
        const c3045 = ((inst.des.find(d => d.de === "3045") || {}).codes || []).map(c => c[0]);
        const fmt = c3045.includes("Z02") ? "Z02" : (c3045[0] || "Z02");
        return `++Testfirma:::::${fmt}+Teststraße::1+Teststadt++12345+DE`;
      };
      if (q === "MS") { out.push(`NAD+MS+${ctx.abs}::${nad3055(ctx.absQ.nad)}${adresse()}'`); return; }
      if (q === "MR") { out.push(`NAD+MR+${ctx.emp}::${nad3055(ctx.empQ.nad)}${adresse()}'`); return; }
      const id = g("3039");
      const name = g("3036"), strasse = g("3042"), ort = g("3164"), plz = g("3251"), land = g("3207"), zusatz = g("3124");
      if (!q) { if (pflicht) errors.push(`NAD (${inst.section || ""}): Qualifier wählen.`); return; }
      if (!id && !name && !pflicht) return;
      // Reine Anschriften (z. B. NAD+Z63 Marktlokationsanschrift, NAD+DP) führen
      // weder MP-ID noch Namen — Straße, Ort oder PLZ genügen dort als Inhalt.
      if (!id && !name && !strasse && !ort && !plz && CFG.testmodus) {
        // Kuratierte Masken: Ohne MP-ID/Namen entstünde ein leeres Adresssegment
        // (DE3039 bzw. C080 sind dort Muss) - Hinweis statt Skelett.
        errors.push(`NAD+${q} (${inst.section || ""}): MP-ID bzw. Name angeben.`);
        return;
      }
      let s = `NAD+${q}`;
      if (id) s += `+${edi(id)}::${nad3055(codevergabe(id).nad)}`;
      else if (zusatz || name || strasse || ort || plz || land) s += "+";
      if (zusatz || name || strasse || ort || plz || land) {
        // C080: DE3036 (bis zu fünfmal) und an 6. Stelle DE3045 (Struktur von
        // Personennamen Z01/Z02) — wie bei MS/MR oben (Testfirma:::::Z02).
        const struktur = name ? g("3045") : "";
        // Eine Vorgabe kann die Teile einer Gruppe einzeln liefern (Familienname|Vorname, Straße||Hausnummer)
        const stellen = w => (VORGABE && VORGABE.trenner ? String(w || "").split(VORGABE.trenner) : [w || ""]).map(edi);
        const c080 = stellen(name);
        while (struktur && c080.length < 5) c080.push("");
        if (struktur) c080.push(struktur);
        s += `+${edi(zusatz || "")}+${c080.join(":")}+${stellen(strasse).join(":")}+${edi(ort || "")}++${edi(plz || "")}+${edi(land || "")}`;
      }
      // Leere Datenelemente am Segmentende entfallen (Syntaxregel: keine
      // abschließenden Trennzeichen) — „NAD+Z09+++Name'" statt „…+Name+++++'".
      // Ein maskiertes Pluszeichen (?+) am Ende bleibt erhalten.
      s = s.replace(/(^|[^?])\++$/, "$1");
      out.push(s + "'"); return;
    },
    LOC(k) {
      const { inst, g, out, errors, pflicht } = k;
      const q = g("3227"), id = g("3225");
      if (!q) return;
      if (!id) {
        // Ohne Objekt-ID nur, wo das AHB keine verlangt: DE3225 fehlt in der Instanz
        // oder ist nur ergänzt (Formular-Meta „ergaenzt“, z. B. MSCONS 13006 „LOC+172“).
        const de3225 = ((inst && inst.des) || []).find(d => d.de === "3225");
        const idPflicht = de3225 && !de3225.ergaenzt && /^[XxM]\b/.test(String(de3225.expr || "").trim());
        if (idPflicht) { if (pflicht) errors.push(`LOC+${q}: Objekt-ID (DE3225) angeben.`); return; }
        if (pflicht) { out.push(`LOC+${edi(q)}'`); }
        return;
      }
      // DE3223 (drittes Element, z. B. MSCONS LOC+237 „Bilanzkreis von") — bisher entfiel
      // es (Fachaudit 21.12.2026, M-04).
      const e3223 = ((inst && inst.des) || []).find(d => d.de === "3223");
      const v3223 = e3223 ? g("3223") : "";
      if (e3223 && !v3223 && pflicht && /^[XM]\b/.test(String(e3223.expr || "").trim())) {
        errors.push(`LOC+${q}: ${e3223.name || "DE3223"} (DE3223) angeben.`); return;
      }
      // DE3224 (C517, vierte Komponente): Zeitraum-ID in den UTILMD zum Lokationsbündel (55173 …)
      const zeitraum = inst.des.some(d => d.de === "3224") ? g("3224") : "";
      out.push(`LOC+${q}+${edi(id)}${zeitraum ? ":::" + edi(zeitraum) : ""}${v3223 ? "+" + edi(v3223) : ""}'`); return;
    },
    // Ansprechpartner (CTA/COM): In Testnachrichten ist er meist überflüssig, und der
    // AHB führt die Gruppe überwiegend als „Kann". Ohne Eingabe bleibt sie deshalb
    // weg. Nur wo der AHB sie als „Muss" führt (etwa SG7 der UTILMD-Vorgänge oder
    // SG5/SG14 im Bestellvorgang), entstehen Beispielangaben — sonst wäre die
    // Nachricht unvollständig; ein Hinweis weist darauf hin.
    CTA(k) {
      const { inst, ctx, out } = k;
      if (!kontaktErzeugen(inst, ctx)) return;
      out.push(`CTA+IC+:${edi(ctx.kontaktName || "Ansprechpartner")}'`); return;
    },
    COM(k) {
      const { inst, ctx, out } = k;
      if (!kontaktErzeugen(inst, ctx)) return;
      out.push(`COM+${edi(ctx.mail || "mako@beispiel.de")}:EM'`); return;
    },
    LIN(k) {
      const { inst, ctx, g, out } = k;
      ctx.lin++;
      const aktion = g("1229");
      // Artikel-Identifikation (C212): Wo der AHB der Prüf-ID DE7143 als
      // unbedingtes Muss führt (INVOIC/QUOTES: Artikelnummer, Code Z01),
      // gehört sie in die Positionszeile — Wert aus dem Formularfeld (DE7140),
      // sonst eine bei dieser Prüf-ID zulässige Artikelnummer als Beispielangabe.
      const e7143 = inst.des.find(d => d.de === "7143");
      const brauchtArtikel = e7143 && /^[XxM]$/.test(String(e7143.expr || "").trim())
        && (e7143.codes || []).some(c => /^[XxM]$/.test(String(c[2] || "").trim()));
      let artikel = "";
      // Eingegebene Artikelnummer bzw. Artikel-ID gehört immer in die Positionszeile —
      // auch wo der AHB sie nur bedingt führt (INVOIC 31002/31009, PRICAT 27002, QUOTES
      // 15002: „X ([50] ∧ ([67] ⊻ [68])) …"). Bisher entstand dort „LIN+1'" ohne C212
      // (Fachaudit 21.12.2026, M-04). Art der Nummer: Auswahl im Formular (DE7143), sonst
      // der erste Code des AHB.
      const eingabe7140 = e7143 ? g("7140") : "";
      if (eingabe7140 && !brauchtArtikel) {
        const code = g("7143") || (((e7143.codes || [])[0] || [])[0]) || "Z01";
        artikel = `${aktion ? "" : "+"}+${edi(eingabe7140)}:${edi(code)}`;
      }
      if (brauchtArtikel) {
        const nr = g("7140") || beispielArtikel(ctx.pruefi, inst);
        const code = (((e7143.codes || [])[0] || [])[0]) || "Z01";
        artikel = `${aktion ? "" : "+"}+${edi(nr)}:${code}`;
      }
      out.push(`LIN+${ctx.lin}${aktion ? "+" + aktion : ""}${artikel}'`); return;
    },
    PIA(k) {
      const { g, out, errors, pflicht } = k;
      const obis = g("7140"), liste = g("7143") || "SRW";
      const q4347 = g("4347") || "5";
      if (!obis) { if (pflicht) errors.push("PIA: OBIS/Produkt (DE7140) angeben."); return; }
      out.push(`PIA+${edi(q4347)}+${edi(obis)}:${edi(liste)}'`); return;
    },
    QTY(k) {
      const { g, out, errors, pflicht } = k;
      const q = g("6063"), w = g("6060"), e = g("6411");
      if (!w) { if (pflicht) errors.push("QTY: Menge (DE6060) angeben."); return; }
      const zahl = String(w).replace(",", ".");
      if (isNaN(Number(zahl))) { errors.push("QTY: Menge (DE6060) muss eine Zahl sein."); return; }
      out.push(`QTY+${edi(q || "220")}:${zahl}${e ? ":" + edi(e) : ""}'`); return;
    },
    // STS: Aufbau laut MIG   STS + C601 + C555 + C556 [+ C556 [+ C556]]
    //                              9015    4405    9013:1131:3055:9012
    // Die Gruppe C556 wiederholt sich. UTILMD Strom führt sie im Segment
    // „Transaktionsgrund / Ergänzung / Transaktionsgrund befristete Anmeldung"
    // dreimal — alle drei mit DE 9013 (MIG-Beispiel: STS+7++E01+ZW4+E03').
    // Die Formular-Meta trägt deshalb je Datenelement seine Stelle im Segment
    // (`pos` = Datenelement, `sub` = Stelle innerhalb der Gruppe), gesetzt von
    // werkzeuge/teile_sts_positionen.py aus dem MIG. Fehlt die Angabe (ältere
    // Meta), gilt die Standardbelegung eines einfachen STS.
    STS(k) {
      const { inst, pfad, out, errors, pflicht } = k;
      const STELLE = { "9015": [0, 0], "4405": [1, 0], "9013": [2, 0], "1131": [2, 1], "3055": [2, 2], "9012": [2, 3] };
      const elemente = [];
      const setze = (p, s, v) => {
        while (elemente.length <= p) elemente.push([]);
        const gruppe = elemente[p];
        while (gruppe.length <= s) gruppe.push("");
        gruppe[s] = v;
      };
      let hat9013 = false, hat4405 = false;
      // Bedingter EBD-Verweis (F2-03): DE1131 nur, wenn in DE9013 ein Antwortcode des
      // EBD gewählt ist — nicht bei den eigenen Codes des AHB (Z74/Z75 „nur ohne DE1131").
      const ebdBedingt = bedingterEbd(inst);
      const k9013 = inst.des.findIndex(d => d.de === "9013" && (d.pos || 0) < 3);
      const wahl9013 = k9013 >= 0 ? String(deWertIdx(inst, pfad, k9013) || "") : "";
      const eigene9013 = k9013 >= 0 ? (inst.des[k9013].codes || []).map(c => c[0]) : [];
      inst.des.forEach((deE, k) => {
        const stelle = (typeof deE.pos === "number") ? [deE.pos, deE.sub || 0] : STELLE[deE.de];
        if (!stelle) return;
        if (ebdBedingt && deE.de === "1131" && (!wahl9013 || eigene9013.indexOf(wahl9013) >= 0)) return;
        let v = deWertIdx(inst, pfad, k);
        if (Array.isArray(v)) v = v.filter(Boolean)[0] || "";     // Altbestand: Mehrfachauswahl
        if (!v) return;
        setze(stelle[0], stelle[1], edi(String(v)));
        // Die vorausgewählte Ergänzung (STS+Z35 der 55080: ZW5/ZW3) ist noch keine Angabe, erst der Antwortcode davor
        if (deE.de === "9013" && (k9013 < 0 || (deE.pos || 0) < 3)) hat9013 = true;
        if (deE.de === "4405") hat4405 = true;
      });
      if (!elemente.length || !elemente[0] || !elemente[0][0]) return;   // ohne Statuskategorie kein Segment
      if (!hat9013 && !hat4405) {
        if (pflicht && inst.des.some(d => d.de === "9013")) errors.push(`STS+${elemente[0][0]} (${inst.section || ""}): Grund (DE9013) wählen.`);
        else if (pflicht) errors.push(`STS+${elemente[0][0]} (${inst.section || ""}): Status (DE4405) wählen.`);
        return;
      }
      const teileEl = elemente.map(gruppe => (gruppe || []).map(x => x || "").join(":").replace(/:+$/, ""));
      while (teileEl.length && teileEl[teileEl.length - 1] === "") teileEl.pop();
      out.push(`STS+${teileEl.join("+")}'`); return;
    },
    IDE(k) {
      const { ctx, g, out } = k;
      const q = g("7495") || "24";
      let nr = g("7402");
      // Ohne Eingabe wird die Nummer nach demselben Namensaufbau gebildet wie die
      // Vorbelegung des Formulars (siehe vorgangsNummer) — sonst trüge eine Nachricht,
      // deren IDE nicht im Positionsteil vorbelegt wurde, einen abweichenden Aufbau.
      if (!nr && q === "Z01") nr = listenNummer(ctx.dar || nachrichtRef());
      if (!nr) { ctx.vorgang = (ctx.vorgang || 0) + 1; nr = vorgangsNummer(ctx.dar || nachrichtRef(), ctx.vorgang); }
      out.push(`IDE+${q}+${edi(nr)}'`); return;
    },
    SEQ(k) {
      const { g, out, pflicht } = k;
      const c = g("1229"), nr = g("1050");
      if (!c && !pflicht) return;
      out.push(`SEQ+${c || ""}${nr ? "+" + edi(nr) : ""}'`); return;
    },
    CCI(k) {
      const { g, out } = k;
      const q = g("7059"), c = g("7037"), frei = g("7036");
      if (!q && !c) return;
      const auspraegung = c ? edi(c) : (frei ? edi(frei) : "");
      out.push(auspraegung ? `CCI+${edi(q || "")}++${auspraegung}'` : `CCI+${edi(q)}'`); return;
    },
    CAV(k) {
      const { inst, g, out, errors } = k;
      // C889: DE7111 (Code) : DE1131 : DE3055 : DE7110. Regelfall ist der Wert im
      // DE7110 (CAV+ZH9:::<Wert>); die Zugeordnete-Marktpartner-CAV führen die
      // MP-ID frei im DE1131 und die Art im DE7110 (CAV+Z91:<MP-ID>::Z39 —
      // quellengeprüft am AHB S2.1, Entscheidungsliste Phase 2, Muster E4).
      // DE3055 nennt die Stelle, die den Code vergibt (Gas: Lastprofil CAV+HK3::293).
      const c = g("7111"), id1131 = g("1131"), stelle = g("3055"), z = g("7110");
      // „Vor- und Nachkommastellen des Zählwerks": C889 trägt hier ZWEI DE7110
      // (Vorkomma-, Nachkommastellen; MIG S2.2 0520/00297, G1.2 0520/00115,
      // Beispiel CAV+:::8:3). Eingabe im Feld als „8:3" (auch 8,3 / 8;3 / 8/3).
      if (zweiWerteCav(inst)) {
        if (!z) return;
        const m = String(z).match(/^\s*(\d+)\s*[:;,\/]\s*(\d+)\s*$/);
        if (!m) {
          errors.push(`CAV (${inst.section}): Vor- und Nachkommastellen als zwei Zahlen angeben, z. B. „8:3“ (ist „${String(z)}“).`);
          return;
        }
        out.push(`CAV+${edi(c || "")}:${edi(id1131 || "")}:${edi(stelle || "")}:${m[1]}:${m[2]}'`); return;
      }
      // Manche Merkmalswerte führt der AHB ohne DE7111, nur mit dem Wert im DE7110
      // (Gas „Zählergröße", Strom „Vor- und Nachkommastellen des Zählwerks",
      // „Empfänger der Vergütung zur Einspeisung") — diese CAV fielen bisher weg.
      if (!c && !z && !id1131) return;
      const komp = [c, id1131 || "", stelle || "", z || ""].map(x => edi(String(x)));
      while (komp.length && !komp[komp.length - 1]) komp.pop();
      out.push(`CAV+${komp.join(":")}'`); return;
    },
    MOA(k) {
      const { g, out, errors, pflicht } = k;
      const q = g("5025"), betrag = g("5004");
      if (!betrag) { if (pflicht) errors.push("MOA: Betrag (DE5004) angeben."); return; }
      // Betrag ist n..35 (MIG) — wie QTY/PRI als Zahl prüfen; sonst gelangten
      // Trennzeichen aus Eingabe oder #antwort=-Link in die Nachricht (Audit 4, BSEC-01).
      const zahl = String(betrag).trim().replace(",", ".");
      if (!/^-?\d+(\.\d+)?$/.test(zahl)) { errors.push(`MOA: Betrag (DE5004) muss eine Zahl sein (ist „${betrag}“).`); return; }
      out.push(`MOA+${edi(q || "9")}:${zahl}'`); return;
    },
    AGR(k) {
      const { g, out, errors, pflicht } = k;
      // C543 = 7431:7433 („AGR+9:Z04"). Bisher wurde nur EIN Code geschrieben und
      // DE7433 ging verloren, obwohl das MIG ihn mit R führt (UTILMD 55042/44042).
      // Die Vereinbarungsart DE7433 trägt die Aussage (Z04 „Vertrag zwischen AN und MSB“
      // ODER Z06 „Vertragsbeendigung liegt vor“) und wird bewusst NICHT vorbelegt — eine
      // Vorbelegung träfe eine fachliche Aussage, die niemand gewählt hat. DE7431 („9“
      // Vertrag) steht immer fest und zählt nicht als Eingabe: Ohne DE7433 entfällt das
      // (Kann-)Segment, statt als unvollständiges „AGR+9'“ in der Nachricht zu stehen.
      const art = g("7431") || "9", code = g("7433");
      if (!code) {
        if (pflicht) errors.push("AGR: Vereinbarungsart (DE7433, z. B. Z04/Z06) wählen.");
        return;
      }
      out.push(`AGR+${edi(art)}:${edi(code)}'`); return;
    },
    MEA(k) {
      const { g, out, pflicht } = k;
      const q = g("6311"), attr = g("6313"), einheit = g("6411"), w = g("6314");
      if (!w && !pflicht) return;
      // Freier Maßwert ohne Codeliste und ohne numerische Prüfung — wie RNG
      // (oben) über edi() escapen, sonst bricht ein Release-Zeichen im
      // Eingabefeld das Segment vorzeitig ab.
      out.push(`MEA+${q || "AAE"}+${edi(attr || "")}+${edi(einheit || "")}:${edi(w || "")}'`); return;
    },
    AJT(k) {
      const { g, out, errors, pflicht } = k;
      // Ablehnungsgrund (ORDRSP): DE4465 Grund-Code, DE1082 Positionsbezug/EBD-Code
      const grund = g("4465"), pos1082 = g("1082");
      // Ohne Code kein Segment: Bis 23.12.2026 rückte dann die EBD-Nummer an seine Stelle (AJT+E_0210').
      if (!grund) { if (pflicht) errors.push("AJT: Code des Prüfschritts (DE4465) wählen."); return; }
      out.push(`AJT+${edi(grund)}${pos1082 ? "+" + edi(pos1082) : ""}'`); return;
    },
    CUX(k) {
      const { g, out } = k;
      // Währungsangabe: C504 = 6347:6345:6343
      const q = g("6347") || "2", waehrung = g("6345") || "EUR", art = g("6343");
      out.push(`CUX+${edi(q)}:${edi(waehrung)}${art ? ":" + edi(art) : ""}'`); return;
    },
    GIN(k) {
      const { g, out, errors, pflicht } = k;
      const q = g("7405"), nr = g("7402");
      if (!nr) { if (pflicht) errors.push("GIN: Identifikationsnummer (DE7402) angeben."); return; }
      out.push(`GIN+${q || "BN"}+${edi(nr)}'`); return;
    },
    PRI(k) {
      const { g, out, errors, pflicht } = k;
      // Preisangabe: C509 ist EINE Datenelementgruppe 5125:5118:5375:5387:5284:6411
      // (MIG QUOTES 1.3c/INVOIC 2.8e; Marktnachrichten „PRI+CAL::::1:H87“,
      // „PRI+CAL:12.5::::DAY“). Bis 14.12.2026 standen Basis und Einheit als eigene
      // Elemente („PRI+CAL:12::art+1+H87“) — falsch.
      const q = g("5125") || "CAL", betrag = g("5118"), art = g("5387"), basis = g("5284"), einheit = g("6411");
      // Der Preis ist nicht überall Pflicht (QUOTES 15002: „M [21] ∧ [912]“, nur mit
      // IMD++Z34) — ohne Preis genügt Basis bzw. Einheit; die Bedingung prüft der Validator.
      if (!betrag && !basis && !einheit) { if (pflicht) errors.push("PRI: Preis (DE5118) angeben."); return; }
      const zahl = betrag ? String(betrag).replace(",", ".") : "";
      if (zahl && isNaN(Number(zahl))) { errors.push("PRI: Preis (DE5118) muss eine Zahl sein."); return; }
      // 5284/6411 sind i.d.R. codelistengeführt (Auswahlfeld); ohne Codeliste
      // rendert die Engine trotzdem ein freies Eingabefeld — deshalb wie jeder
      // andere freie Wert über edi() escapen (siehe RNG unten, selbe Ursache).
      const c509 = [edi(q), zahl, "", edi(art || ""), edi(basis || ""), edi(einheit || "")];
      while (c509.length > 1 && c509[c509.length - 1] === "") c509.pop();
      out.push(`PRI+${c509.join(":")}'`); return;
    },
    RNG(k) {
      const { g, out, errors, pflicht } = k;
      // Bereichsangabe: 6167 + C280 = 6411:6162:6152
      const q = g("6167"), einheit = g("6411"), von = g("6162"), bis = g("6152");
      if (!q) return;
      if (!von && !bis) { if (pflicht) errors.push(`RNG+${q}: Bereichswerte angeben.`); return; }
      // von/bis sind freie Werte OHNE Codeliste und ohne numerische Prüfung (im
      // Unterschied zu QTY/MOA/PRI/PCD/TAX, die vor der Ausgabe mit isNaN()
      // prüfen) — ein Release-Zeichen im Eingabefeld (z. B. ein Apostroph als
      // Tausendertrenner) gelangte bisher unescaped in die Ausgabe und brach
      // dort das Segment vorzeitig ab (belegt: RNG+Z03+H87:123'999' zerlegt
      // sich in zwei Fragmente). Wie jeder andere freie Wert über edi() escapen.
      out.push(`RNG+${q}+${einheit ? edi(einheit) : ""}:${von ? edi(von) : ""}${bis ? ":" + edi(bis) : ""}'`); return;
    },
    ALC(k) {
      const { g, out, errors, pflicht } = k;
      // Zu-/Abschlag (INVOIC SG39): 5463 + C552 (1230 unbenutzt, 5189) -> "ALC+A+:Z01"
      const q = g("5463"), art = g("5189");
      if (!q) { if (pflicht) errors.push("ALC: Zu-/Abschlag (DE5463) wählen."); return; }
      out.push(`ALC+${edi(q)}${art ? "+:" + edi(art) : ""}'`); return;
    },
    CNI(k) {
      const { ctx, g, out } = k;
      // Sendungsinformation (IFTSTA): 1490 = Vorgangsnummer -> "CNI+1"
      let nr = g("1490");
      if (!nr) { ctx.cni = (ctx.cni || 0) + 1; nr = String(ctx.cni); }
      out.push(`CNI+${edi(nr)}'`); return;
    },
    DLI(k) {
      const { ctx, g, out } = k;
      // Dokumentenzeile (REMADV): 1073 + 1082 -> "DLI+1+13"
      const c = g("1073") || "1";
      let nr = g("1082");
      if (!nr) { ctx.dli = (ctx.dli || 0) + 1; nr = String(ctx.dli); }
      out.push(`DLI+${c}+${edi(nr)}'`); return;
    },
    DOC(k) {
      const { g, out, errors, pflicht } = k;
      // Dokumentangaben (INSRPT/REMADV): C002=1001 + C503=1004 -> "DOC+21+Nr"
      const c = g("1001"), nr = g("1004");
      if (!c) { if (pflicht) errors.push("DOC: Dokumentenname (DE1001) wählen."); return; }
      if (!nr) { if (pflicht) errors.push(`DOC+${c}: Dokumentennummer (DE1004) angeben.`); return; }
      out.push(`DOC+${c}+${edi(nr)}'`); return;
    },
    EFI(k) {
      const { g, out, errors, pflicht } = k;
      // Datei-Identifikation (IFTSTA): C077 (1508 unbenutzt, 7008) -> "EFI+:Z01"
      const c = g("7008");
      if (!c) { if (pflicht) errors.push("EFI: Kennzeichnung (DE7008) wählen."); return; }
      out.push(`EFI+:${edi(c)}'`); return;
    },
    EQD(k) {
      const { ctx, g, out } = k;
      // Equipment (IFTSTA): 8053 + C237=8260 (Vorgangsnummer) -> "EQD+Z01+1"
      const q = g("8053") || "Z01";
      let nr = g("8260");
      if (!nr) nr = String(ctx.cni || 1);
      out.push(`EQD+${q}+${edi(nr)}'`); return;
    },
    FII(k) {
      const { inst, pfad, g, out, errors, pflicht } = k;
      // Bankverbindung (PARTIN): 3035 + C078(3194:3192[:3192]) + C088(3433::::::3432)
      // Beispiel MIG: FII+BK+DE..0:Kontoinhaber+BIC::::::Bankname
      const q = g("3035") || "BK", iban = g("3194"), bic = g("3433"), bank = g("3432");
      const i92 = inst.des.map((d, i) => d.de === "3192" ? i : -1).filter(i => i >= 0);
      const inhaber = i92.length ? wert(pfad, i92[0]) : "";
      const inhaber2 = i92.length > 1 ? wert(pfad, i92[1]) : "";
      if (!iban) { if (pflicht) errors.push("FII: IBAN (DE3194) angeben."); return; }
      let s = `FII+${edi(q)}+${edi(iban)}${inhaber ? ":" + edi(inhaber) : ""}${inhaber2 ? ":" + edi(inhaber2) : ""}`;
      if (bic || bank) s += `+${edi(bic || "")}${bank ? "::::::" + edi(bank) : ""}`;
      out.push(s + "'"); return;
    },
    GEI(k) {
      const { inst, g, out, errors, pflicht } = k;
      // Verarbeitungsinformation (INVOIC): 9649 + C012=7365 -> "GEI+Z01+Z01"
      const q = g("9649") || "Z01", c = g("7365");
      // Ohne Indikator kein GEI: DE7365 ist in jedem GEI Pflicht (Fachaudit 3, F3-31)
      if (!c && inst.des.some(d => d.de === "7365")) {
        if (pflicht) errors.push(`GEI+${q}: Verarbeitungsindikator (DE7365) wählen.`);
        return;
      }
      out.push(`GEI+${edi(q)}${c ? "+" + edi(c) : ""}'`); return;
    },
    GID(k) {
      const { ctx, g, out } = k;
      // Sendungsposition (IFTSTA): 1496 -> "GID+1"
      let nr = g("1496");
      if (!nr) { ctx.gid = (ctx.gid || 0) + 1; nr = String(ctx.gid); }
      out.push(`GID+${edi(nr)}'`); return;
    },
    PCD(k) {
      const { g, out, errors, pflicht } = k;
      // Prozentangabe (INVOIC SG41): C501 = 5245:5482 -> "PCD+3:10"
      const q = g("5245") || "3", w = g("5482");
      if (!w) { if (pflicht) errors.push("PCD: Prozentsatz (DE5482) angeben."); return; }
      const zahl = String(w).replace(",", ".");
      if (isNaN(Number(zahl))) { errors.push("PCD: Prozentsatz (DE5482) muss eine Zahl sein."); return; }
      out.push(`PCD+${q}:${zahl}'`); return;
    },
    PGI(k) {
      const { g, out, errors, pflicht } = k;
      // Produktgruppe (PRICAT): 5379 -> "PGI+9"
      const c = g("5379");
      if (!c) { if (pflicht) errors.push("PGI: Produktgruppen-Art (DE5379) wählen."); return; }
      out.push(`PGI+${edi(c)}'`); return;
    },
    PYT(k) {
      const { g, out } = k;
      // Zahlungsbedingungen (INVOIC): 4279 -> "PYT+3"
      out.push(`PYT+${edi(g("4279") || "3")}'`); return;
    },
    TAX(k) {
      const { inst, g, out, errors, pflicht } = k;
      // Steuerangaben (INVOIC): 5283 + C241=5153 + C533/5286 unbenutzt +
      // C243 (5278 als 4. Komponente) + 5305 -> "TAX+7+VAT+++:::19+S"
      const f = g("5283") || "7", art = g("5153") || "VAT", satz = g("5278"), kat = g("5305");
      if (!kat && pflicht && inst.des.some(d => d.de === "5305")) {
        errors.push("TAX: Steuerkategorie (DE5305) wählen."); return;
      }
      let satzTeil = "";
      if (satz) {
        const zahl = String(satz).replace(",", ".");
        if (isNaN(Number(zahl))) { errors.push("TAX: Steuersatz (DE5278) muss eine Zahl sein."); return; }
        satzTeil = `:::${zahl}`;
      }
      let s = `TAX+${edi(f)}+${edi(art)}+++${satzTeil}${kat ? "+" + edi(kat) : ""}`;
      s = s.replace(/\++$/, "");  // leere Endelemente kürzen
      out.push(s + "'"); return;
    },
  };
  // Segmente ohne eigenen Bau in emittiereInstanz (UNH/UNS: Rahmen der Seite)
  const OHNE_BAU = { UNH: 1, UNS: 1 };

  function emittiereInstanz(inst, pfad, ctx) {
    const { seg } = inst;
    if (abgewaehlt(pfad) || (!SICHT && elternAus(inst, ctx.meta || aktuelleMeta))) return;
    const g = de => deWert(inst, pfad, de);
    // Testmodus (kuratierte Masken): fehlende Eingaben verhindern die Testnachricht
    // nicht — das betroffene Segment entfällt mit Hinweis (bisheriges Maskenverhalten;
    // die Selbstvalidierung weist die fehlenden Muss-Segmente aus, offener Punkt D).
    const out = ctx.seg;
    const errors = CFG.testmodus
      ? { push: m => ctx.warn.push(m + " — Segment fehlt in der Testnachricht.") }
      : ctx.errors;
    // Eine an eine Bedingung geknüpfte Segmentgruppe wird nur erzeugt, wenn die
    // Bedingung erfüllt ist. Enthält sie trotzdem Eingaben, ist das ein Fehler:
    // die Kombination wäre nach AHB unzulässig.
    if (inst.schalter && inst.schalter.length && !schalterErfuellt(inst, ctx.meta || aktuelleMeta)) {
      const befuellt = (inst.des || []).some((d, k) => {
        if ((d.codes || []).length) return false;     // Vorgabe eines Auswahlfelds
        const w = wert(pfad, k);
        return Array.isArray(w) ? w.length > 0 : !!w;
      });
      if (befuellt) {
        const r = inst.schalter[0];
        // Kein harter Fehler: das Feld ist ausgeblendet, der Wert stammt aus einer
        // früheren Auswahl. Er wird verworfen, damit keine nach AHB unzulässige
        // Kombination in die Nachricht gelangt — der Hinweis macht das sichtbar.
        ctx.warn.push(
          `${inst.sg ? inst.sg + " " : ""}${seg}${inst.section ? " (" + inst.section + ")" : ""} wurde nicht übernommen: ` +
          `zulässig nur, wenn ${r.sg ? r.sg + " " : ""}${r.seg}+${r.qualifier} den Code ${r.codes.join("/")} ` +
          `${r.art === "code_fehlt" ? "nicht enthält" : "enthält"} (Bedingung [${r.nr}]).`
        );
      }
      return;
    }
    const geplant = ctx.plan && ctx.plan.get(pfad);     // weitere Verwendungszeiträume: vom Anwender angelegt
    const pflicht = geplant ? geplant.pflicht : istMuss(inst.expr);
    // Segmente mit wiederholtem Datenelement (PIA DE7143 Verwendungszweck NB/LF/ÜNB,
    // FTX DE4440 ×n, CAV DE7110 ×2, CCI DE7036 ×2, IMD DE7008 ×2): die Formular-Meta
    // trägt dann je Datenelement seine Stelle im Segment (pos/sub laut MIG,
    // scripts/ahb_form_meta.py). Aufbau allgemein nach diesen Stellen.
    // Positionsgenau nur, wenn ein Datenelement mehrfach vorkommt (PIA DE7143, FTX
    // DE4440, CAV DE7110 …); sonst gilt der Segmentbau unten (Testmodus: ein Segment mit
    // Qualifier, aber ohne Pflichtwert, bleibt wie bisher stehen).
    const mehrfach = inst.des.some((d, k) => inst.des.findIndex(x => x.de === d.de) !== k);
    // FTX und CCI immer positionsgenau, sobald die Meta Stellen führt: Die festen
    // Segmentbauten kannten DE4441/DE1131 im FTX (C107) und DE1131/DE3055 im CCI (C240)
    // nicht — „FTX+Z13+++Link" ohne Passwort, „CCI+Z23++DE" ohne „:LAND:293",
    // „FTX+AFH++E_0100+Text" statt „FTX+AFH++<Code>:E_0100" (Fachaudit 21.12.2026, M-04).
    const stellenVoll = inst.des.every(d => d.pos != null || d.ergaenzt);
    const stellenweise = mehrfach || ((seg === "FTX" || seg === "CCI") && stellenVoll);
    if (STELLEN_SEGMENTE[seg] && stellenweise && inst.des.some(d => d.pos != null) && !zweiWerteCav(inst)) {
      // Ein FTX ohne Pflicht entsteht nur mit Eingabe (wie bisher im festen Segmentbau)
      const s = baueNachStellen(inst, pfad, pflicht, errors, seg === "FTX");
      if (s) out.push(s);
      return;
    }
    if (OHNE_BAU[seg]) return;
    const bau = Object.prototype.hasOwnProperty.call(SEGMENTBAU, seg) ? SEGMENTBAU[seg] : null;
    if (bau) return bau({ inst, pfad, ctx, g, out, errors, pflicht, seg });
    ctx.warn.push(`${seg} (${inst.section || ""}) wird von der Engine noch nicht emittiert.`);
  }

  // Hat der Anwender etwas eingetragen? Vorgaben des Formulars zählen nicht.
  function eingetragen(el) {
    if (!el) return false;
    if (el.tagName === "SELECT") return Array.from(el.selectedOptions || []).some(o => o.value && !o.defaultSelected);
    const v = String(el.value || "").trim();
    return !!v && v !== el.dataset.vorgabe;
  }
  // Welche Segmentgruppen entstehen? Eine Gruppe ohne Eingabe entfällt, wenn der AHB sie nicht
  // unbedingt verlangt („Soll“, „Kann“, „Muss [n]“ mit offener Voraussetzung). Ist sie begonnen,
  // gelten ihre Pflichtangaben. Gruppen ohne Eingabefeld (nur feste Codes) bleiben wie bisher.
  // Ergebnis je Pfad: { aus, pflicht }; `offen` sammelt entfallene Gruppen mit bedingtem Muss.
  function planeGruppen(liste, praefix, meta, plan, offen) {
    const karte = bloeckeVon(liste), stand = new Map();
    liste.forEach((inst, j) => {
      for (let b = karte.get(inst); b; b = b.eltern) {
        const st = stand.get(b) || { felder: false, belegt: false };
        inst.des.forEach((d, k) => {
          const el = $(feldId(`${praefix}_${j}`, k));
          if (el) { st.felder = true; st.belegt = st.belegt || (schalterErfuellt(inst, meta) && eingetragen(el)); }
        });
        stand.set(b, st);
      }
    });
    // Gruppe ohne Eingabefeld, deren Bedingung einen Code derselben SG8 nennt ([82]: CCI+Z69 „Art und Nutzung der technischen
    // Einrichtung“ nur bei CAV+ZH7): Sie entsteht, wenn der Code gewählt ist. Bis 28.12.2026 entstand sie immer.
    const codeFehlt = inst => {
      const nr = (/^Muss \[(\d+)\]$/.exec(inst.sgExpr || "") || [])[1];
      const text = nr ? (new RegExp(`^\\[${nr}\\] (.*)$`, "m").exec(inst.bedingungen || "") || [])[1] || "" : "";
      const code = (/^Wenn in der ?selben SG8 .*CAV\+([A-Z0-9]+) \([^)]*\) vorhanden\.?$/.exec(text) || [])[1];
      if (!code) return false;
      const stellen = [];
      liste.forEach((x, j) => { if (x.seg === "CAV") x.des.forEach((d, k) => {
        const el = (d.codes || []).some(c => c[0] === code) && $(feldId(`${praefix}_${j}`, k));
        if (el) stellen.push(el); }); });
      return stellen.length > 0 && !stellen.some(el => el.value === code);
    };
    const lage = b => {
      if (!b) return { an: true, pflicht: true };
      const st = stand.get(b);
      if (!st.lage) {
        const oben = lage(b.eltern);
        const pflicht = oben.pflicht && (b.pflicht || st.belegt);
        st.lage = { pflicht, an: oben.an && (pflicht || st.belegt || (!st.felder && !codeFehlt(b.inst))) };
        if (oben.pflicht && !st.lage.an && /^Muss\b/.test(b.inst.sgExpr || "") && schalterErfuellt(b.inst, meta) && !codeFehlt(b.inst))
          offen.add(`${b.inst.seg}${qualifierText(b.inst)}${b.inst.section ? " (" + b.inst.section + ")" : ""}`);
      }
      return st.lage;
    };
    liste.forEach((inst, j) => {
      const l = lage(karte.get(inst));
      plan.set(`${praefix}_${j}`, { aus: !l.an, pflicht: l.pflicht && pflichtNachAusdruck(inst.expr, inst) });
    });
  }
  function qualifierText(inst) {
    const c = ((inst.des.find(d => d.de === QUALIFIER_DE[inst.seg]) || {}).codes || []).map(x => x[0]);
    return c.length ? "+" + c.join("/") : "";
  }

  // Segmentgruppen, in denen der Ansprechpartner (CTA) laut AHB Pflicht ist (aus generate).
  function kontaktPflichtGruppen(meta) {
    const kontaktPflichtSg = [];
    const letzteSgExpr = {};
    (meta.instanzen || []).forEach(i => {
      if (i.sg && i.sgExpr) letzteSgExpr[i.sg] = i.sgExpr;
      if (i.seg !== "CTA") return;
      const gruppe = i.sgExpr || letzteSgExpr[i.sg || ""] || "";
      if (/^Muss/.test(gruppe) && (i.sgExpr || istMuss(i.expr))) kontaktPflichtSg.push(i.sg || "");
    });
    return kontaktPflichtSg;
  }

  // Steht UNS+D vor den Positionen (MSCONS-artig) oder UNS+S danach (ORDERS-artig)?
  // Entscheidung über die UNS-Position im AHB (aus generate).
  function unsVorDenPositionen(meta) {
    const unsIdx = (meta.instanzen || []).findIndex(i => i.seg === "UNS");
    const posIdx = (meta.instanzen || []).findIndex(i => CFG.posSgRegex.test(i.sg || ""));
    // Ohne Positionsgruppe (z. B. MSCONS 13006 Storno: nur SG5/SG6 nach dem UNS)
    // entscheidet der AHB-Code am UNS selbst (DE0081 „D" bzw. „S") — bisher entstand
    // dort „UNS+S" statt „UNS+D".
    const unsInst = unsIdx >= 0 ? meta.instanzen[unsIdx] : null;
    const unsCodes = unsInst ? (((unsInst.des || []).find(d => d.de === "0081") || {}).codes || []).map(c => c[0]) : [];
    return unsIdx >= 0 && (posIdx >= 0 ? unsIdx < posIdx : unsCodes.length === 1 && unsCodes[0] === "D");
  }

  // Weitere Exemplare einer Gruppe aus der Vorgabe, etwa drei Produkte in einem Produktpaket:
  //   { seg, qualDe, qual, exemplare: [[{seg, qualDe, qual, de, wert}, …], …] }
  // `position`: nur in diesem Positionsblock.
  // Das erste Exemplar steht im Formular. Für jedes weitere werden dessen Felder kurz auf die Werte
  // des Exemplars gestellt und die Instanzen der Gruppe noch einmal ausgegeben.
  // Ergebnis: letzte Instanz der Gruppe -> [{ von, bis, exemplare }]
  function planeWiederholungen(pos) {
    const plan = new Map();
    ((VORGABE && VORGABE.wiederholungen) || []).forEach(w => {
      const von = pos.findIndex((inst, j) => instPasst(inst, Object.assign({ de: w.qualDe }, w)) && stehtUnter(pos, j, w.unter));
      if (von < 0) return;
      let bis = von;
      if (pos[von].seg === "SEQ")
        while (bis + 1 < pos.length && SEQ_GRUPPE[pos[bis + 1].sg] && pos[bis + 1].seg !== "SEQ") bis++;
      else if (pos[von].seg === "RFF" && pos[von].sg === "SG6")   // Termine der Marktlokation: RFF mit den DTM danach
        while (bis + 1 < pos.length && pos[bis + 1].sg === "SG6" && pos[bis + 1].seg !== "RFF") bis++;
      else if (pos[von].seg === "NAD" && pos[von].sg === "SG12")   // Beteiligter in UTILMD: NAD mit RFF, CTA und COM danach
        while (bis + 1 < pos.length && /^SG1[23]$/.test(pos[bis + 1].sg) && pos[bis + 1].seg !== "NAD") bis++;
      else if (pos[von].seg === "QTY" && pos[von].sg === "SG10")   // MSCONS: Menge mit ihren DTM und STS
        while (bis + 1 < pos.length && pos[bis + 1].sg === "SG10" && pos[bis + 1].seg !== "QTY") bis++;
      plan.set(bis, (plan.get(bis) || []).concat({ von, bis, position: w.position, exemplare: w.exemplare || [] }));
    });
    return plan;
  }
  function emittiereExemplare(w, praefix, pos, ctx, uebersprungen) {
    const felder = [], weg = new Set(VORGABE.weg), weitere = VORGABE.weitere, plan = ctx.plan;
    for (let x = w.von; x <= w.bis; x++) pos[x].des.forEach((d, k) => { const el = $(feldId(`${praefix}_${x}`, k)); if (el) felder.push([el, el.value]); });
    w.exemplare.forEach(satz => {
      VORGABE.weitere = new Map();
      satz.forEach(f => {
        for (let x = w.von; x <= w.bis; x++)
          if (instPasst(pos[x], f) && stehtUnter(pos, x, f.unter) && setzeFeld(`${praefix}_${x}`, pos[x], Object.assign({ ohneAntwortcodes: true }, f))) break;
      });
      // Welche bedingten Untergruppen dieses Exemplar hat, richtet sich nach seinen eigenen Werten
      if (plan) { ctx.plan = new Map(plan); planeGruppen(pos, praefix, ctx.meta || aktuelleMeta, ctx.plan, new Set()); }
      for (let x = w.von; x <= w.bis; x++) if (!uebersprungen(`${praefix}_${x}`)) emittiereAlle(pos[x], `${praefix}_${x}`, ctx);
    });
    felder.forEach(([el, wertVorher]) => { el.value = wertVorher; });
    VORGABE.weg = weg;
    VORGABE.weitere = weitere;
    ctx.plan = plan;
  }
  // Ein Segment und, wenn die Vorgabe weitere Werte nennt, je Wert dasselbe Segment noch einmal
  function emittiereAlle(inst, pfad, ctx) {
    emittiere(inst, pfad, ctx);
    const f = VORGABE && VORGABE.weitere.get(pfad);
    if (!f) return;
    const setze = wert => setzeFeld(pfad, inst, Object.assign({ ohneAntwortcodes: true }, f, { wert }));
    f.weitere.forEach(wert => { setze(wert); emittiere(inst, pfad, ctx); });
    setze(f.wert);
  }

  // Positionsteil: je Positionsblock alle Instanzen, weitere Verwendungszeiträume und
  // die Paarregel der Messperiode (aus generate).
  function emittierePositionen(pos, meta, ctx, uebersprungen, nachInstanz) {
    const errors = ctx.errors;
    // Kuratierte Sicht: genau eine Position (ein Vorgang), ohne posListe-DOM.
    const bloecke = (SICHT && SICHT.posAktiv)
      ? ["1"]
      : Array.from((EL('posListe') || { children: [] }).children).map(div => div.id.replace('pos', ''));
    if (!bloecke.length) errors.push("Mindestens eine Position angeben.");
    const zg = zeitraumGruppe(pos);
    const wdhListe = i => (SICHT && SICHT.posAktiv)
      ? ((typeof SICHT.zeitraumWdh === "function" ? SICHT.zeitraumWdh() : []) || [])
      : zeitraumBloecke(i);
    const exemplare = planeWiederholungen(pos);
    bloecke.forEach(i => {
      ctx.hat163 = ctx.hat164 = false;
      pos.forEach((inst, j) => {
        if (!uebersprungen(`p${i}_${j}`)) emittiereAlle(inst, `p${i}_${j}`, ctx);
        // Unterdrückt die Sicht eine SEQ, gehören auch ihre Gruppensegmente nicht
        // in die Nachricht (siehe emittiere, SEQ-Gruppen).
        else if (inst.seg === "SEQ" && inst.sg === "SG8") { ctx.seqFehlt = true; ctx.seqName = inst.section || ""; }
        // ebenso ein unterdrückter Öffner einer anderen Gruppe (siehe emittiere)
        else if (inst.sg && inst.sgExpr && !SEQ_GRUPPE[inst.sg])
          (ctx.oeffnerFehlt = ctx.oeffnerFehlt || {})[inst.sg] = inst.section || inst.sg;
        // Weitere Verwendungszeiträume unmittelbar nach dem ersten ausgeben —
        // die Zeiträume stehen im AHB als aufeinanderfolgende SG6-Wiederholungen.
        if (zg && j === zg.bis)
          wdhListe(i).forEach(nr => {
            for (let x = zg.von; x <= zg.bis; x++) emittiere(pos[x], `p${i}w${nr}_${x}`, ctx);
          });
        (exemplare.get(j) || []).filter(w => !w.position || String(w.position) === i).forEach(w => emittiereExemplare(w, `p${i}`, pos, ctx, uebersprungen));
        if (nachInstanz) nachInstanz(inst, `p${i}_${j}`, ctx);
      });
      // Regel [11]: Messperiode nur mit Beginn UND Ende
      // nur wenn 163/164 als getrennte Fest-Code-Segmente vorliegen (MSCONS),
      // nicht bei Auswahl 163 ODER 164 in einem DTM (z.B. PRICAT Preisstaffel)
      // Segmente, die durch eine AHB-Bedingung derzeit ausgeschlossen sind, zählen
      // nicht als "angeboten" — sonst verlangte die Paarregel ein Ende, das die
      // Bedingungslage gerade verbietet.
      const aktivesDtm = code => pos.some(x =>
        x.seg === "DTM" &&
        x.des.some(d => (d.codes || []).length === 1 && d.codes[0][0] === code) &&
        schalterErfuellt(x, meta));
      const bietet163 = aktivesDtm("163");
      const bietet164 = aktivesDtm("164");
      // INSRPT 23008: Beginn und Ende des Geräte-Status sind keine Messperiode. Ein störungsfreies Gerät hat nur einen Beginn ([7], [8]).
      const messperiode = !/^INSRPT/.test((CFG.formatConfig || {}).unhKennung || "");
      if (messperiode && bietet163 && bietet164 && (ctx.hat163 !== ctx.hat164))
        errors.push(`Position ${i}: Messperiode erfordert Beginn (DTM+163) UND Ende (DTM+164).`);
    });
  }

  // Abschlussprüfung (Audit 4, BSEC-01): jedes Segment endet an genau einem nicht
  // freigestellten Apostroph (aus generate).
  function pruefeSegmentenden(segmente, errors) {
    const Grund = global.EdiGrund || (typeof require === "function" ? require("./grundlagen.js") : null);
    segmente.forEach(s => {
      if (/^UNA/.test(s)) return;
      if (!Grund.genauEinEnde(s, "?", "'"))
        errors.push(`Segment ${s.slice(0, 3)}: Ein Wert enthält ein Segmentende (') oder Freigabezeichen an falscher Stelle — bitte Eingaben prüfen.`);
    });

  }

  function generate(pruefi, meta) {
    const errors = [], warn = [];
    const abs = (EL('absender') || { value: "" }).value.trim(), emp = (EL('empfaenger') || { value: "" }).value.trim();
    const mailEl = EL('kontaktMail'), nameEl = EL('kontaktName');
    const mail = mailEl ? mailEl.value.trim() : "";
    const kontaktName = nameEl ? nameEl.value.trim() : "";
    // Kuratierte Masken (Testmodus): Die Vorschau entsteht auch ohne MP-IDs —
    // die Speicherfreigabe der Maske sperrt, solange Pflichtangaben fehlen.
    if (!abs || !emp) (CFG.testmodus ? warn : errors).push("MP-ID Absender und Empfänger sind Pflicht.");
    // MP-ID ist n13 (UNB DE0004/DE0010, NAD DE3039). Ohne diese Prüfung gelangten
    // Trennzeichen aus einem #antwort=-Link als fremde Segmente in die Datei
    // (Sicherheitsaudit 2, NSEC-05).
    [["Absender", abs], ["Empfänger", emp]].forEach(([wer, id]) => {
      if (id && !/^\d{13}$/.test(id)) errors.push(`MP-ID ${wer} muss aus 13 Ziffern bestehen.`);
    });
    // Der Ansprechpartner ist in den meisten Prüf-IDs eine Kann-Angabe (SG3 „Kann").
    // Pflicht ist er nur in den Gruppen, die der AHB als „Muss" führt — welche das
    // sind, steht am CTA-Segment der jeweiligen Segmentgruppe.
    // Der Gruppenstatus steht am gruppeneröffnenden Segment: In COMDIS gehört der
    // CTA zur SG1 des Absenders (NAD+MS „Muss") und trägt selbst keine sgExpr —
    // bisher blieb der Ansprechpartner dort weg, obwohl der AHB CTA/COM als „Muss"
    // führt (29001/29002). Maßgeblich ist daher die sgExpr des CTA oder, wenn sie
    // fehlt, die des letzten Gruppenöffners derselben Gruppe davor — und der CTA
    // selbst muss unbedingt „Muss" sein.
    const kontaktPflichtSg = kontaktPflichtGruppen(meta);
    if (kontaktName && !mail && (meta.instanzen || []).some(i => i.seg === "COM"))
      errors.push("Zum Ansprechpartner gehört laut AHB eine Kommunikationsverbindung (COM) — E-Mail angeben.");

    const now = jetzt(); const pad = n => String(n).padStart(2, '0');
    const unbDate = `${String(now.getUTCFullYear()).slice(2)}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}`;
    const unbTime = `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}`;
    // Referenzvergabe wie UTILMD: eine 12-stellige Nachrichtenreferenz für
    // UNB-DAR, UNH, UNT und UNZ (DE0020/DE0062 an..14); vorbelegt auch in BGM/IDE.
    const dar = aktuelleRef || nachrichtRef();

    const ctx = { seg: [], errors, warn, pruefi, abs, emp, mail, meta, kontaktName, kontaktPflichtSg, dar,
                  absQ: codevergabe(abs), empQ: codevergabe(emp), lin: 0, unb0026: "" };
    const { kopf, pos, schluss, hatUNS, unsStelle } = teile(meta);
    // UNB-Instanz zuerst auswerten (Anwendungsreferenz), dann Rahmen aufbauen
    kopf.filter(i => i.seg === "UNB").forEach((inst) => emittiere(inst, `k_${kopf.indexOf(inst)}`, ctx));
    ctx.seg.push("UNA:+.? '");
    // UNB-Aufbau: S001+S002+S003+S004+0020+S005+0026+0029+0031+S008+0035 — die
    // Anwendungsreferenz (DE0026, „VL"/„TL") steht als SIEBTES Datenelement, unmittelbar
    // hinter Referenz/Passwort. Sie stand hier an zehnter Stelle; solange kein AHB das
    // Element führt, blieb der Fehler unsichtbar (die Ausgabe ist bei leerem Wert
    // zeichengleich), er hätte aber mit der ersten Fassung durchgeschlagen, die es füllt.
    // Die Anwendungsreferenz geht zudem in den Dateinamen der Übertragungsdatei ein
    // (Allgemeine Festlegungen 2.12, siehe _engine/nachricht-speichern.js).
    ctx.seg.push(`UNB+UNOC:3+${abs}:${ctx.absQ.unb}+${emp}:${ctx.empQ.unb}+${unbDate}:${unbTime}+${dar}++${ctx.unb0026 || ""}++++1'`);
    ctx.seg.push(`UNH+${dar}+${CFG.formatConfig.unhKennung}'`);

    // MSCONS-artige Nachrichten: UNS+D trennt Kopf- und Positionsteil VOR den Positionen,
    // ORDERS-artige: UNS+S nach dem Positionsteil. Entscheidung über die UNS-Position im AHB:
    const unsVorPositionen = unsVorDenPositionen(meta);

    const nachInstanz = (SICHT && typeof SICHT.zusatzSegmente === "function") ? SICHT.zusatzSegmente : null;
    // Instanzen, die die Sicht selbst bedient oder bewusst nicht erzeugt
    // (Objektgruppen ohne Datengrundlage), werden übersprungen.
    // Ohne Sicht entscheidet planeGruppen, welche Segmentgruppen entstehen.
    const offen = new Set();
    if (!SICHT) {
      ctx.plan = new Map();
      planeGruppen(kopf, "k", meta, ctx.plan, offen);
      planeGruppen(schluss, "s", meta, ctx.plan, offen);
      Array.from((EL('posListe') || { children: [] }).children)
        .forEach(div => {
          const p = `p${div.id.replace('pos', '')}`;
          planeGruppen(pos, p, meta, ctx.plan, offen);
          if (div.dataset.eintrag) for (let j = eintragStart(pos) - 1; j >= 0; j--) ctx.plan.set(`${p}_${j}`, { aus: true });
        });
    }
    const uebersprungen = pfad => VORGABE && VORGABE.weg.has(pfad) ? true : SICHT ? SICHT.unterdrueckt && SICHT.unterdrueckt.has(pfad) : (ctx.plan.get(pfad) || {}).aus;
    // UNS+D an seiner AHB-Stelle innerhalb des Kopfes (MSCONS), sonst nach dem Kopf
    const unsImKopf = hatUNS && unsVorPositionen && unsStelle !== undefined && unsStelle < kopf.length;
    kopf.forEach((inst, j) => {
      if (unsImKopf && j === unsStelle) ctx.seg.push("UNS+D'");
      if (inst.seg === "UNB") return;
      if (!uebersprungen(`k_${j}`)) emittiere(inst, `k_${j}`, ctx);
      else if (inst.sg && inst.sgExpr && !SEQ_GRUPPE[inst.sg])
        (ctx.oeffnerFehlt = ctx.oeffnerFehlt || {})[inst.sg] = inst.section || inst.sg;
      if (nachInstanz) nachInstanz(inst, `k_${j}`, ctx);
    });
    if (hatUNS && unsVorPositionen && !unsImKopf) ctx.seg.push("UNS+D'");
    if (pos.length) emittierePositionen(pos, meta, ctx, uebersprungen, nachInstanz);
    if (hatUNS && !unsVorPositionen) ctx.seg.push("UNS+S'");
    schluss.forEach((inst, j) => { if (!uebersprungen(`s_${j}`)) emittiere(inst, `s_${j}`, ctx); });
    if (offen.size) {
      const namen = [...offen], mehr = namen.length - 8;
      warn.push(`Ohne Eingabe weggelassen, laut AHB unter einer Bedingung Pflicht: ${namen.slice(0, 8).join(", ")}`
        + (mehr > 0 ? ` und ${mehr} weitere.` : "."));
    }

    // Abschlussprüfung (Audit 4, BSEC-01): Jedes Segment endet an genau EINEM nicht
    // freigestellten Apostroph. Steht eines mittendrin, hat eine Eingabe ein Segment-
    // ende eingeschleust (unmaskierter Wert) — dann keine Ausgabe.
    pruefeSegmentenden(ctx.seg, errors);

    const errBox = EL('errorBox');
    const meldungen = errors.concat(warn.map(w => "Hinweis: " + w));
    if (errBox) {
      errBox.style.display = meldungen.length ? 'block' : 'none';
      // Meldungen sind reiner Text, enthalten aber Nutzerwerte (z. B. „RFF+Z18:<Wert>
      // wurde nicht übernommen") — vor dem Einsetzen escapen (Audit G1, 07.12.2026).
      errBox.innerHTML = meldungen.map(escHtml).join('<br>');
    }
    const okBox = EL('okBox'), ediOut = EL('ediOut');
    if (errors.length) {
      if (okBox) okBox.style.display = 'none';
      if (ediOut) ediOut.value = '';
      const fn = document.getElementById('folgeNachrichten'); if (fn) fn.style.display = 'none';
      return false;
    }

    const unhIndex = ctx.seg.findIndex(s => s.startsWith('UNH'));
    ctx.seg.push(`UNT+${ctx.seg.length - unhIndex + 1}+${dar}'`);
    ctx.seg.push(`UNZ+1+${dar}'`);
    if (ediOut) ediOut.value = ctx.seg.join("\n");
    // Folgenachrichten des Geschäftsprozesses anbieten (vorbefüllt aus dieser Nachricht)
    if (global.EdiFolgenachrichten && ediOut)
      global.EdiFolgenachrichten.zeigeAutomatisch(pruefi, ediOut.value, ((CFG.ids || {}).ediOut) || 'ediOut');
    if (okBox) okBox.style.display = 'inline-block';
    return true;
  }

  ENGINE_EXPORT: {
    global.AhbFormEngine = {
      // Feldformate und Gruppen gehören zum Nachrichtentyp: Die Prozesskette wechselt ihn, dann neu ermitteln.
      konfiguriere: c => { CFG = Object.assign(CFG, c); MIG_CACHE = undefined; },
      renderFor, generate, addPos, removePos,
      addZeitraum, removeZeitraum,
      edi, codevergabe,
      // Schnittstelle der kuratierten Sicht (Feldauswahl-Umbau, Phase 2):
      setzeSicht, teile, ebdKontext, bevorzugteErgaenzung, zweiWerteCav, zweitesCavFeld,
      aktualisiereZeitanzeige, zeitraumGruppe,
      neueReferenz: () => { aktuelleRef = nachrichtRef(); return aktuelleRef; },
      setzeVorgabe,
      setzeKontext: (pruefi, meta) => { aktuellePruefi = pruefi; aktuelleMeta = meta; },
    };
  }
})(typeof window !== "undefined" ? window : this);
