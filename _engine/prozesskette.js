// prozesskette.js - Simulation einer Prozesskette (global EdiProzesskette), Logik der Seite prozesskette.html.
//
// Der Ablauf (_engine/daten/ablauf-*.js) nennt die Aufgaben der Marktrollen in ihrer Reihenfolge. Jede Entscheidung
// löst Nachrichten aus; erzeugt werden sie mit derselben Engine wie im Vollformular (AhbFormEngine.setzeVorgabe),
// geprüft mit demselben Validator (EdiImportPruefung). Diese Datei kennt weder Prüf-IDs noch Fristen des Ablaufs.
//
// Ein Lauf: { ablauf, stand, lage, entscheidungen: [Entscheidung], nachrichten: [Nachricht], merkmale }
// Eine Entscheidung: { aufgabe, option, code, ebd, schritte (Prüfschritte mit Antwort), angaben: { bemerkung, ende } }
// Eine Nachricht: { pid, von, an, zeit (Date), text, vorgang, aufgabe, code, ebd, pruefung }
(function (global) {
  "use strict";
  var F = global.EdiFristen || (typeof require === "function" ? require("./fristen.js") : null);
  var TRENNER = "|";

  // ---- Ausgangslage --------------------------------------------------------
  // Beispieldaten: Lieferbeginn am Monatsersten, Kündigung am 13. und Anmeldung am 10. Werktag davor.
  // Gilt der Formatstand heute nicht, beginnt die Rechnung zwei Wochen nach seinem Geltungsbeginn.
  function beispiellage(stand, heute) {
    var gilt = function (tag) { return !global.EdiStand || global.EdiStand.standAm(tag) === stand; };
    var ab = F.plusTage(stand.slice(0, 4) + "-" + stand.slice(4, 6) + "-01", 14);
    var beginn = heute, kuendigung;
    var naechsterMonat = function () {
      do { beginn = F.plusTage(beginn.slice(0, 8) + "28", 4).slice(0, 8) + "01"; kuendigung = F.werktag(beginn, -13); }
      while (kuendigung < heute);
    };
    naechsterMonat();
    if (!gilt(kuendigung) || !gilt(beginn)) { heute = beginn = ab; naechsterMonat(); }
    return { beginn: beginn, kuendigung: kuendigung, anmeldung: F.werktag(kuendigung, 3), mitKuendigung: true,
      mitLFZ: false, lfzBeginn: monatserster(beginn, 2), LFZ: "9900000000404",
      LFN: "9900000000101", LFA: "9900000000202", NB: "9900000000303", MSB: "9900000000505",
      malo: "51238696781", melo: "DE0001454576800000000000000003054", bilanzkreis: "11XMUSTER-LFN--8",
      nachname: "Mustermann", vorname: "Erika", strasse: "Musterweg", hausnummer: "12", plz: "12345", ort: "Musterstadt",
      verbrauch: "3500" };
  }

  // Prüfziffer der Marktlokations-ID (BDEW, Identifikatoren in der Marktkommunikation)
  function maloGueltig(s) {
    if (!/^[1-9]\d{10}$/.test(s)) return false;
    var u = 0, g = 0;
    for (var i = 0; i < 10; i++) { if (i % 2) g += Number(s[i]); else u += Number(s[i]); }
    return (10 - (u + 2 * g) % 10) % 10 === Number(s[10]);
  }
  // Prüfzeichen des Energy Identification Code (ENTSO-E)
  function eicGueltig(s) {
    if (!/^[0-9A-Z-]{15}[0-9A-Z]$/.test(s)) return false;
    var z = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-", summe = 0;
    for (var i = 0; i < 15; i++) summe += z.indexOf(s[i]) * (16 - i);
    return z[36 - (summe - 1) % 37] === s[15];
  }

  // Einwände gegen die Ausgangslage: [{ feld, text }]. Leere Liste = die Kette kann beginnen.
  function pruefeLage(lage, ablauf, stand) {
    var e = [], feld = function (f, ok, text) { if (!ok) e.push({ feld: f, text: text }); };
    var rollen = ["LFN", "LFA", "NB", "MSB"].concat(lage.mitLFZ ? ["LFZ"] : []);
    rollen.forEach(function (r) { feld(r, /^\d{13}$/.test(lage[r]), "MP-ID " + r + ": 13 Ziffern angeben."); });
    [["LFN", "LFA"], ["LFN", "NB"], ["LFA", "NB"]].concat(lage.mitLFZ ? [["LFN", "LFZ"], ["NB", "LFZ"]] : []).forEach(function (p) {
      feld(p[1], lage[p[0]] !== lage[p[1]], p[0] + " und " + p[1] + " brauchen verschiedene MP-IDs."); });
    feld("malo", maloGueltig(lage.malo), "Die Marktlokations-ID braucht 11 Ziffern mit richtiger Prüfziffer.");
    feld("melo", /^DE[0-9A-Z]{31}$/.test(lage.melo), "Die Messlokations-ID braucht 33 Zeichen und beginnt mit DE.");
    feld("bilanzkreis", eicGueltig(lage.bilanzkreis), "Der Bilanzkreis braucht 16 Zeichen mit richtigem Prüfzeichen (EIC).");
    feld("plz", /^\d{5}$/.test(lage.plz), "Die Postleitzahl braucht fünf Ziffern.");
    feld("verbrauch", /^(0|[1-9]\d{0,8})$/.test(lage.verbrauch), "Den Vorjahresverbrauch als ganze Zahl in kWh angeben.");
    [["nachname", "Nachname", 70], ["vorname", "Vorname", 70], ["strasse", "Straße", 35], ["hausnummer", "Hausnummer", 35], ["ort", "Ort", 35]]
      .forEach(function (x) {
        var w = lage[x[0]] || "";
        feld(x[0], w.trim() && w.length <= x[2] && w.indexOf(TRENNER) < 0, x[1] + ": 1 bis " + x[2] + " Zeichen, ohne „|“.");
      });
    var termine = [["beginn", "Lieferbeginn"], ["anmeldung", "Anmeldung"]].concat(lage.mitKuendigung ? [["kuendigung", "Kündigung"]] : [],
      lage.mitLFZ ? [["lfzBeginn", "Zuordnungsbeginn des LFZ"]] : []);
    termine.forEach(function (t) { feld(t[0], F.istTag(lage[t[0]]), t[1] + ": Datum als TT.MM.JJJJ angeben."); });
    if (termine.some(function (t) { return !F.istTag(lage[t[0]]); })) return e;

    // Eine zu späte Anmeldung ist erlaubt: Der NB lehnt sie dann ab (E_0622, A07)
    feld("anmeldung", lage.anmeldung < lage.beginn, "Die Anmeldung muss vor dem Lieferbeginn liegen.");
    if (lage.mitLFZ) feld("lfzBeginn", lage.lfzBeginn > lage.beginn, "Der Zuordnungsbeginn des LFZ muss nach dem Lieferbeginn liegen.");
    if (lage.mitKuendigung) feld("kuendigung", lage.kuendigung < lage.beginn, "Die Kündigung muss vor dem Lieferbeginn liegen.");
    if (lage.mitKuendigung) {
      var frueh = F.werktag(lage.kuendigung, 2);
      feld("anmeldung", lage.anmeldung >= frueh, "Kündigung und Abmeldung brauchen zwei Werktage. Die Anmeldung hier frühestens auf den "
        + F.datumMitTag(frueh) + " legen.");
    }
    if (!e.length && global.EdiStand) {
      var tage = Object.keys(ablauf.nachrichten).map(function (pid) { return F.deutsch(planzeit(ablauf, lage, pid)).tag; }).sort();
      [tage[0], tage[tage.length - 1]].some(function (t) {
        var s = global.EdiStand.standAm(t);
        feld("beginn", s === stand, "Am " + F.datum(t) + " gilt der Formatstand " + s + ", gewählt ist " + stand + ".");
        return s !== stand;
      });
    }
    return e;
  }

  // ---- Termine und Fristen -------------------------------------------------
  function planzeit(ablauf, lage, pid) {
    var z = ablauf.nachrichten[pid].zeit;
    var tag = z[0] === "A" ? lage.anmeldung : (lage.mitKuendigung ? lage.kuendigung : F.werktag(lage.anmeldung, -3));
    return F.zeitpunkt(z[1] ? F.werktag(tag, z[1]) : tag, z[2]);
  }
  // Frist einer Aktion mit den Terminen dieser Lage: { text, art, spaetestens, fruehestens } (Zeitpunkte als Date,
  // `spaetestens` bei ÜT = Ende des Tages) oder null, wenn die GPKE keine nennt.
  function frist(ablauf, lage, aktion) {
    var f = aktion.frist;
    if (!f) return aktion.fristText ? { text: aktion.fristText } : null;
    var tag, r = { art: f.art };
    if (f.nach) {
      tag = F.deutsch(planzeit(ablauf, lage, f.nach)).tag;
      tag = f.wt ? F.werktag(tag, f.wt) : F.plusTage(tag, f.tage);
    } else {
      if (f.fruehestensWt) {
        var frueh = F.werktag(lage[f.vor], -f.fruehestensWt);
        r.fruehestens = F.zeitpunkt(frueh, f.fruehestensUm);
        r.text = "frühestens " + F.datumMitTag(frueh) + (f.fruehestensUm ? ", " + f.fruehestensUm + " Uhr" : "");
      }
      tag = f.tagVorLetztemWerktag ? F.tagVorLetztemWerktag(lage[f.vor]) : (f.wt ? F.werktag(lage[f.vor], -f.wt) : null);
    }
    if (tag) {
      r.spaetestens = f.um ? F.zeitpunkt(tag, f.um) : F.zeitpunkt(F.plusTage(tag, 1));
      r.text = (r.text ? r.text + ", " : "") + "spätestens " + F.datumMitTag(tag) + (f.um ? ", " + f.um + " Uhr" : "");
    }
    return r;
  }
  function fristGehalten(fr, zeit) {
    if (!fr || (!fr.spaetestens && !fr.fruehestens)) return null;
    if (fr.fruehestens && zeit < fr.fruehestens) return false;
    return !fr.spaetestens || (fr.art === "ÜT" ? zeit < fr.spaetestens : zeit <= fr.spaetestens);
  }

  // ---- Lauf ----------------------------------------------------------------
  function neu(ablauf, stand, lage) {
    var lauf = { ablauf: ablauf, stand: stand, lage: Object.assign({}, lage), entscheidungen: [], nachrichten: [] };
    lauf.merkmale = merkmale(lauf);
    return lauf;
  }
  function merkmale(lauf) {
    var m = Object.assign({ kuendigung: !!lauf.lage.mitKuendigung, lfz: !!lauf.lage.mitLFZ }, lauf.ablauf.start), t = lauf.ablauf.tatsachen || {};
    Object.keys(t).forEach(function (k) {
      m[k] = fristGehalten(frist(lauf.ablauf, lauf.lage, aktionZu(lauf.ablauf, t[k])), planzeit(lauf.ablauf, lauf.lage, t[k])) !== false; });
    lauf.entscheidungen.forEach(function (e) { Object.assign(m, option(lauf, e.aufgabe, e.option).setzt); });
    return m;
  }
  function aufgabe(lauf, id) { return lauf.ablauf.aufgaben.find(function (a) { return a.id === id; }); }
  function option(lauf, aufgabeId, optionId) {
    return aufgabe(lauf, aufgabeId).optionen.find(function (o) { return o.id === optionId; });
  }
  // true, false oder undefined (noch nicht entschieden); Schreibweise siehe Ablaufdaten
  function trifftZu(m, wenn) {
    if (!wenn) return true;
    if (Array.isArray(wenn)) {
      var w = wenn.map(function (x) { return trifftZu(m, x); });
      return w.indexOf(false) >= 0 ? false : w.indexOf(undefined) >= 0 ? undefined : true;
    }
    if (wenn === "nie") return false;
    if (wenn[0] === "~") return m[wenn.slice(1)] !== true;
    var nicht = wenn[0] === "!", v = m[nicht ? wenn.slice(1) : wenn];
    return v === undefined ? undefined : (nicht ? !v : v);
  }
  // Text aus einer Liste [[Bedingung, Text], …, Text] oder einfacher Text
  function textBei(m, liste) {
    if (!Array.isArray(liste)) return liste || "";
    var x = liste.find(function (e) { return typeof e === "string" || trifftZu(m, e[0]) === true; });
    return typeof x === "string" ? x : x ? x[1] : "";
  }
  function grund(lauf, aktion) { return textBei(lauf.merkmale, aktion.ohne); }
  function schluss(lauf) { return lauf.ablauf.schluss.find(function (x) { return trifftZu(lauf.merkmale, x.wenn) === true; }); }
  function naechste(lauf) {
    var fertig = lauf.entscheidungen.map(function (e) { return e.aufgabe; });
    return lauf.ablauf.aufgaben.find(function (a) {
      return fertig.indexOf(a.id) < 0 && trifftZu(lauf.merkmale, a.wenn) === true;
    }) || null;
  }

  // ---- Entscheidungsbäume --------------------------------------------------
  // Geht die Bäume einer Aufgabe durch. antworten: { EBD: { Prüfschritt: true|false } }; mit `ueblich` gelten für offene
  // Prüfschritte die üblichen Antworten. Ergebnis: { schritte: [{ ebd, nr, frage, antwort, fest, grund }],
  // offen: { ebd, nr, frage } oder null, code, ebd }; code "" = die Bäume enden ohne Code.
  function pruefe(lauf, a, antworten, ueblich) {
    var r = { schritte: [], offen: null, code: "", ebd: "" };
    (a.baeume || []).filter(function (b) { return trifftZu(lauf.merkmale, b.wenn) === true; }).some(function (b) {
      var baum = global.ebdPfade[lauf.stand][b.ebd], regel = lauf.ablauf.ebd[b.ebd], eigene = (antworten || {})[b.ebd] || {};
      var nr = Object.keys(baum.verzweigungen).sort(function (x, y) { return x - y; })[0], besucht = {};
      r.ebd = b.ebd;
      while (nr && !besucht[nr]) {
        besucht[nr] = true;
        var f = regel.fest[nr], antwort = f ? (typeof f[0] === "string" ? trifftZu(lauf.merkmale, f[0]) === true : f[0])
          : nr in eigene ? eigene[nr] : ueblich ? regel.normal[nr] : undefined;
        var frage = { ebd: b.ebd, nr: nr, frage: baum.schritte[nr] };
        if (antwort === undefined) { r.offen = frage; return true; }
        r.schritte.push(Object.assign(frage, { antwort: antwort, fest: !!f, grund: f ? f[1] || "" : "" }));
        var zweig = baum.verzweigungen[nr].find(function (v) { return v[0] === antwort; });
        r.code = zweig[2]; nr = zweig[1];
      }
      return !!r.code;
    });
    return r;
  }
  // Optionen, die zu einem Prüfergebnis passen; ohne Bäume alle. Solange ein Prüfschritt offen ist, nur die ohne Code.
  function moeglich(a, ergebnis) {
    return a.optionen.filter(function (o) {
      return !o.codes || (!ergebnis.offen && o.codes.indexOf(ergebnis.code) >= 0); });
  }
  // Vorschlag für eine Eingabe: Wert der Ausgangslage mit Zusatz
  function vorschlag(lauf, eingabe) { return lauf.lage[eingabe.vorschlag[0]] + eingabe.vorschlag[1]; }
  // Früheres Zuordnungsende (GPKE Teil 2, 2.1.2 Nr. 4, Fall b): mindestens ein Werktag nach dem Eingang der Anmeldung und
  // vor dem Lieferbeginn. null, wenn dazwischen kein Tag liegt.
  function fruehesEnde(lauf) {
    var von = F.werktag(lauf.lage.anmeldung, 1), bis = F.plusTage(lauf.lage.beginn, -1);
    if (von > bis) return null;
    var vorschlag = F.werktag(lauf.lage.anmeldung, 4);
    return { von: von, bis: bis, vorschlag: vorschlag <= bis ? vorschlag : von };
  }

  function nachricht(lauf, pid) { return lauf.nachrichten.find(function (n) { return n.pid === pid; }) || null; }
  function bisherige(lauf, a) {
    var e = lauf.entscheidungen.find(function (x) { return x.aufgabe === a.id; });
    return e ? Object.assign({}, e, { text: option(lauf, a.id, e.option).text, pruefung: option(lauf, a.id, e.option).pruefung }) : null;
  }

  // Stand einer Aktion der Zeitleiste: "entfaellt" | "fertig" | "teil" | "offen" | "verweis"
  // („verweis“: gehört dazu, die Nachrichten stehen in einem anderen Sequenzdiagramm und entstehen hier nicht)
  function aktionsstand(lauf, aktion) {
    var z = trifftZu(lauf.merkmale, aktion.wenn);
    if (z === false) return "entfaellt";
    if (aktion.verweis) return "verweis";
    var eigene = lauf.nachrichten.filter(function (n) { return gehoertZu(lauf.ablauf, aktion, n.pid); });
    if (eigene.length) return aktion.ref && eigene.length < aktion.pids.length ? "teil" : "fertig";
    if (aktion.pids.length && !aktion.pids.some(function (p) { return gehoertZu(lauf.ablauf, aktion, p); })) return z ? "verweis" : "offen";
    return "offen";
  }
  // Entsteht die Prüf-ID in dieser Aktion? Richtung und Bedarf müssen passen (55004 steht zweimal in der Zeitleiste)
  function gehoertZu(ablauf, aktion, pid) {
    var n = ablauf.nachrichten[pid];
    return !!n && !aktion.verweis && aktion.pids.indexOf(pid) >= 0 && n.von === aktion.von && n.an === aktion.an;
  }
  function aktionZu(ablauf, pid) { return ablauf.aktionen.find(function (a) { return gehoertZu(ablauf, a, pid); }) || null; }

  // Aktionen, die als Nächstes anstehen: Nachrichten der anstehenden Aufgabe, nach den bisherigen Antworten auf die
  // Prüfschritte und sonst nach den üblichen
  function aktuelleAktionen(lauf, antworten) {
    var a = naechste(lauf), o = a && moeglich(a, pruefe(lauf, a, antworten, true)).find(function (x) { return x.nachrichten.length; });
    return o ? o.nachrichten.map(function (pid) { return aktionZu(lauf.ablauf, pid); })
      .filter(function (x, i, alle) { return alle.indexOf(x) === i; }) : [];
  }

  // ---- Inhalt einer Nachricht ----------------------------------------------
  // Verwendungszeiträume nach UTILMD AHB, [131] und [401]: erst „keine Daten“ ab dem Tag nach dem Nachrichtendatum
  // bis zum Lieferbeginn (Z53), dann „gültige Daten“ ab Lieferbeginn (Z49). Beginnt die Lieferung schon am
  // Folgetag, bleibt nur der zweite.
  // Eine Rückmeldung nennt dieselben Zeiten mit eigenen Kennungen (`leer`, `daten`).
  function zeitscheiben(lauf, zeit, leer, daten) {
    var ab = F.plusTage(F.deutsch(zeit).tag, 1), beginn = lauf.lage.beginn, z = [];
    if (ab < beginn) z.push({ code: leer || "Z53", id: "1", ab: F.datum(ab), bis: F.datum(beginn) });
    z.push({ code: daten || "Z49", id: String(z.length + 1), ab: F.datum(beginn) });
    return z;
  }
  function monatserster(s, n) { return s.slice(0, 8) + "01" === s && !n ? s : monatserster(F.plusTage(s.slice(0, 8) + "28", 4).slice(0, 8) + "01", (n || 1) - 1); }
  function angaben(lauf) { return Object.assign.apply(Object, [{}].concat(lauf.entscheidungen.map(function (e) { return e.angaben || {}; }))); }
  function werte(lauf, zeit, e) {
    var l = lauf.lage, alle = Object.assign(angaben(lauf), (e || {}).angaben), heute = F.deutsch(zeit).tag;
    // Abgelehnte Kündigung: kürzeste Frist „n Monate zum Monatsende“, mit der der Vertrag erst nach dem Wunschtermin endet
    var n = 1, termin;
    while ((termin = monatserster(heute, n + 1)) <= l.beginn) n++;
    return { vertragsende: F.datum(e && e.code === "A05" ? termin : F.plusTage(l.beginn, -7)), naechsterTermin: F.datum(termin),
      kuendigungsfrist: String(n).padStart(2, "0") + "MM", zuordnungsende: F.datum(alle.ende || l.beginn), bemerkung: alle.bemerkung || "",
      wiederMoeglich: F.datum(F.plusTage(F.werktag(l.anmeldung, 1), 1)), LFN: l.LFN, LFA: l.LFA, NB: l.NB, MSB: l.MSB, malo: l.malo, melo: l.melo, beginn: F.datum(l.beginn),
      LFZ: l.LFZ, lfzBeginn: l.mitLFZ ? F.datum(l.lfzBeginn) : "", erwarteteStrasse: l.strasse + TRENNER + TRENNER + (alle.hausnummerErwartet || ""),
      eingangAnmeldung: F.datum(l.anmeldung), verbrauch: l.verbrauch, bilanzkreis: l.bilanzkreis,
      kunde: l.nachname + TRENNER + l.vorname, strasse: l.strasse + TRENNER + TRENNER + l.hausnummer, plz: l.plz, ort: l.ort,
      zeitraum: String(zeitscheiben(lauf, zeit).length) };
  }
  var QUAL_DE = { LOC: ["3227"], DTM: ["2005"], STS: ["9015"], RFF: ["1153"], SEQ: ["1229"], PIA: ["4347"], CAV: ["7111"],
    CCI: ["7059", "7037"], QTY: ["6063"], NAD: ["3035"], FTX: ["4451"] };
  function codesVon(inst, de) {
    return [].concat.apply([], (inst.des || []).filter(function (d) { return d.de === de; })
      .map(function (d) { return (d.codes || []).map(function (c) { return c[0]; }); }));
  }
  // ["CAV+Z91", "7110", "=Z39", "SEQ+Z98"] -> { seg, qualDe, qual, de, wert, unter: { seg, qual } }; Wert „-“: Segment weglassen
  function feld(eintrag, meta, w) {
    var k = eintrag[0].split("+"), des = QUAL_DE[k[0]];
    var qualDe = des.find(function (de) {
      return meta.instanzen.some(function (i) { return i.seg === k[0] && codesVon(i, de).indexOf(k[1]) >= 0; }); });
    var wert = eintrag[2][0] === "=" ? eintrag[2].slice(1) : eintrag[2] === "-" ? "" : w[eintrag[2]];
    if (!qualDe || wert === undefined) throw new Error("Ablaufdaten: " + eintrag.join(" ") + " passt nicht zum AHB.");
    var f = { seg: k[0], qualDe: qualDe, qual: k[1], de: eintrag[1], wert: wert };
    if (eintrag[2] === "-") f.weg = true;
    if (eintrag[3]) f.unter = { seg: eintrag[3].split("+")[0], qual: eintrag[3].split("+")[1] };
    return f;
  }
  function vorgabe(lauf, pid, meta, zeit, e) {
    var n = lauf.ablauf.nachrichten[pid], w = werte(lauf, zeit, e), zs = n.zeitscheiben, scheiben = [];
    if (zs && (!zs.codes || zs.codes.indexOf(e.code) >= 0)) scheiben = zeitscheiben(lauf, zeit, zs.leer, zs.daten);
    lauf.entscheidungen.forEach(function (x) { w["code:" + x.aufgabe] = x.code; });
    var baue = function (x) { return feld(x, meta, w); };
    var bei = Object.keys(n.felderAb || {}).map(function (s) { return { ab: s, felder: n.felderAb[s] }; }).concat(n.felderBei || []);
    var felder = bei.filter(function (x) {
      return (!x.codes || x.codes.indexOf(e.code) >= 0) && (!x.ab || lauf.stand >= x.ab) && (!x.vor || lauf.stand < x.vor);
    }).reduce(function (liste, x) { return liste.concat(x.felder); }, n.felder).map(baue);
    var wiederholungen = (n.exemplare || []).map(function (e) {
      var k = e.gruppe.split("+");
      return { seg: k[0], qualDe: QUAL_DE[k[0]][0], qual: k[1], exemplare: e.saetze.map(function (s) { return s.map(baue); }),
        de: QUAL_DE[k[0]][0] };
    });
    if (n.bezugFeld) felder.push(baue([n.bezugFeld, "1154", "=" + nachricht(lauf, n.bezug).nummer]));
    else if (n.bezug) felder.push(baue(["RFF+TN", "1154", "=" + nachricht(lauf, n.bezug).vorgang]));
    if (n.antwort) felder.push(baue(["STS+E01", "1131", "=" + e.ebd]), baue(["STS+E01", "9013", "=" + e.code]));
    if (n.jeZeitraum) {
      // Je Verwendungszeitraum der beantworteten Nachricht ein Status (AHB [2011]). Der Code der Entscheidung gilt dem
      // letzten, dem Zeitraum mit Daten; „keine Daten“ davor bleibt ohne Anmerkung (A01).
      var status = zeitscheiben(lauf, nachricht(lauf, n.bezug).zeit).map(function (z, i, alle) {
        return [baue(["STS+E01", "9012", "=" + z.id]), baue(["STS+E01", "9013", "=" + (i === alle.length - 1 ? e.code : "A01")])]; });
      felder = felder.concat(status[0]);
      wiederholungen.push({ seg: "STS", qualDe: "9015", qual: "E01", de: "9012", exemplare: status.slice(1) });
    }
    return { zeitpunkt: zeit, referenz: referenz(), trenner: TRENNER, wiederholungen: wiederholungen,
      vorbelegung: { pruefi: pid, absender: lauf.lage[n.von], empfaenger: lauf.lage[n.an], felder: felder,
        zeitscheiben: scheiben, positionen: [] } };
  }
  // Nachrichtenreferenz wie in den Generatorseiten (Millisekunden seit 2000), in einer Kette fortlaufend
  var letzteReferenz = 0;
  function referenz() {
    letzteReferenz = Math.max(letzteReferenz + 1, Date.now() - Date.UTC(2000, 0, 1));
    return String(letzteReferenz);
  }

  // ---- Erzeugen ------------------------------------------------------------
  // umgebung: { meta (Formular-Meta je Prüf-ID), stelleEin(format) (Engine und Bedingungen auf den Nachrichtentyp), pruefe(text) -> Promise(Ergebnis der Importprüfung) }
  function erzeuge(lauf, pid, e, umgebung) {
    var n = lauf.ablauf.nachrichten[pid], meta = umgebung.meta[pid], zeit = planzeit(lauf.ablauf, lauf.lage, pid);
    var E = global.AhbFormEngine, aus = global.document.getElementById("ediOut");
    if (!meta) return Promise.reject(new Error("Prüf-ID " + pid + " fehlt im Formatstand " + lauf.stand + "."));
    if (e.codeJe && e.codeJe[pid]) e = Object.assign({}, e, { code: e.codeJe[pid] });
    aus.value = "";
    umgebung.stelleEin(n.format || "UTILMD");
    try {
      E.setzeVorgabe(vorgabe(lauf, pid, meta, zeit, e));
      E.renderFor(pid, meta);
      if (!E.generate(pid, meta)) throw new Error(pid + ": " + global.document.getElementById("errorBox").textContent);
    } catch (f) { return Promise.reject(f); } finally { E.setzeVorgabe(null); }
    var text = aus.value;
    return umgebung.pruefe(text).then(function (p) {
      var stelle = function (tag) { return ((p.parsed.segmente.find(function (s) { return s.tag === tag; }) || { elemente: [] }).elemente[1] || [""])[0]; };
      var ide = stelle("IDE");
      return { pid: pid, von: n.von, an: n.an, zeit: zeit, text: text, vorgang: ide, nummer: stelle("BGM"), aufgabe: e.aufgabe,
        code: e.ebd ? e.code : "", ebd: e.ebd, pruefung: p };
    });
  }
  // Entscheidung treffen: erzeugt ihre Nachrichten und schreibt den Lauf fort.
  // wahl: { option, antworten (Prüfschritte), ueblich (offene Prüfschritte wie üblich), bemerkung, ende }; ohne `option` die
  // erste mögliche
  function entscheide(lauf, aufgabeId, wahl, umgebung) {
    var a = naechste(lauf);
    if (!a || a.id !== aufgabeId) return Promise.reject(new Error("Diese Entscheidung steht jetzt nicht an."));
    var erg = pruefe(lauf, a, wahl.antworten, wahl.ueblich);
    var o = moeglich(a, erg).find(function (x) { return !wahl.option || x.id === wahl.option; });
    if (!o) return Promise.reject(new Error("Das passt nicht zum Ergebnis der Prüfung" + (erg.code ? " (" + erg.code + ")." : ".")));
    var e = { aufgabe: aufgabeId, option: o.id, code: o.codes ? erg.code : o.code || "", ebd: o.codes ? erg.ebd : o.ebd || "",
      schritte: o.codes ? erg.schritte : [], codeJe: o.codeJe, angaben: {} };
    if (o.bemerkung && o.bemerkung[e.code]) {
      e.angaben.bemerkung = String(wahl.bemerkung === undefined ? o.bemerkung[e.code] : wahl.bemerkung).trim();
      if (!e.angaben.bemerkung || e.angaben.bemerkung.length > 512) return Promise.reject(new Error("Die Bemerkung braucht 1 bis 512 Zeichen."));
    }
    if (o.termin) {
      var t = fruehesEnde(lauf), tag = wahl.ende === undefined && t ? t.vorschlag : wahl.ende;
      if (!t) return Promise.reject(new Error("Zwischen der Anmeldung und dem Lieferbeginn liegt kein möglicher Tag."));
      if (!tag || tag < t.von || tag > t.bis) return Promise.reject(new Error(o.termin + ": " + F.datum(t.von) + " bis " + F.datum(t.bis) + " ist möglich."));
      e.angaben.ende = tag;
    }
    if (o.eingabe) {
      var i = o.eingabe, w = String(wahl[i.feld] === undefined ? vorschlag(lauf, i) : wahl[i.feld]).trim();
      if (!w || w.length > i.max || w.indexOf(TRENNER) >= 0) return Promise.reject(new Error(i.text + ": 1 bis " + i.max + " Zeichen, ohne „|“."));
      if (w === lauf.lage[i.vorschlag[0]]) return Promise.reject(new Error(i.text + ": Der Wert weicht nicht von der Ausgangslage ab."));
      e.angaben[i.feld] = w;
    }
    var kette = Promise.resolve(), neueNachrichten = [];
    o.nachrichten.forEach(function (pid) {
      kette = kette.then(function () { return erzeuge(lauf, pid, e, umgebung); }).then(function (n) { neueNachrichten.push(n); });
    });
    return kette.then(function () {
      lauf.nachrichten = lauf.nachrichten.concat(neueNachrichten);
      lauf.entscheidungen.push(e);
      lauf.merkmale = merkmale(lauf);
      return neueNachrichten;
    });
  }
  // Ab einer Entscheidung zurück: sie und alles danach entfällt
  function zurueckVor(lauf, aufgabeId) {
    var i = lauf.entscheidungen.findIndex(function (e) { return e.aufgabe === aufgabeId; });
    if (i < 0) return;
    var weg = lauf.entscheidungen.splice(i).map(function (e) { return e.aufgabe; });
    lauf.nachrichten = lauf.nachrichten.filter(function (n) { return weg.indexOf(n.aufgabe) < 0; });
    lauf.merkmale = merkmale(lauf);
  }

  // ---- Entscheidungsplan ---------------------------------------------------
  // Alle Wege ab dem Stand eines Laufs, ohne Nachrichten zu erzeugen: jede Antwort auf jeden freien Prüfschritt, jede Option.
  // Ergebnis je Übergang: { von, option, nach, codes, merkmale (die Fälle, in denen er vorkommt) }
  function uebergaenge(lauf) {
    var gesehen = {}, liste = {}, stapel = [lauf];
    var ergebnisse = function (l, a, antworten) {
      var e = pruefe(l, a, antworten, false);
      if (!e.offen) return [e];
      return [true, false].reduce(function (s, w) {
        var x = Object.assign({}, antworten); x[e.offen.ebd] = Object.assign({}, x[e.offen.ebd]); x[e.offen.ebd][e.offen.nr] = w;
        return s.concat(ergebnisse(l, a, x)); }, []);
    };
    while (stapel.length) {
      var l = stapel.pop(), a = naechste(l), da = {}, stand = JSON.stringify([l.merkmale, a && a.id]);
      if (!a || gesehen[stand]) continue;
      gesehen[stand] = true;
      ergebnisse(l, a, {}).forEach(function (e) {
        moeglich(a, e).forEach(function (o) {
          var code = o.codes ? e.code : o.code || "";
          if (da[o.id + "|" + code] || (o.termin && !fruehesEnde(l))) return;
          da[o.id + "|" + code] = true;
          var n = weiter(l, a.id, o.id), nach = zielVon(n), k = a.id + "|" + o.id + "|" + nach;
          var u = liste[k] = liste[k] || { von: a.id, option: o, nach: nach, codes: [], merkmale: [] };
          if (code && u.codes.indexOf(code) < 0) u.codes.push(code);
          u.merkmale.push(n.merkmale);
          stapel.push(n);
        });
      });
    }
    return liste;
  }
  function weiter(lauf, aufgabeId, optionId) {
    var n = Object.assign({}, lauf, { entscheidungen: lauf.entscheidungen.concat([{ aufgabe: aufgabeId, option: optionId }]) });
    n.merkmale = merkmale(n);
    return n;
  }
  function zielVon(lauf) { var a = naechste(lauf); return a ? a.id : "schluss:" + schluss(lauf).titel; }
  // Graph für den Entscheidungsplan (_engine/entscheidungsplan.js): alle Wege dieser Ausgangslage, dazu der gegangene Weg, der
  // anstehende Schritt und was von hier aus nicht mehr erreichbar ist (`fern`). Führt eine Option zu verschiedenen Schritten,
  // nennt `wenn` den Grund aus `weichen` der Ablaufdaten. `codes`: die von hier aus noch möglichen, auf dem Weg der erteilte.
  function ablaufgraph(lauf) {
    var anfang = neu(lauf.ablauf, lauf.stand, lauf.lage), alle = uebergaenge(anfang), offen = uebergaenge(lauf), weg = {}, dort = {};
    lauf.entscheidungen.reduce(function (l, e) {
      var n = weiter(l, e.aufgabe, e.option); weg[e.aufgabe + "|" + e.option + "|" + zielVon(n)] = dort[e.aufgabe] = e; return n; }, anfang);
    var jetzt = zielVon(lauf), knoten = [], kenne = {}, begonnen = lauf.entscheidungen.length > 0;
    var stand = function (id) {
      return id === jetzt ? (naechste(lauf) ? "aktuell" : "fertig") : dort[id] ? "fertig"
        : Object.keys(offen).some(function (k) { return offen[k].von === id || offen[k].nach === id; }) ? "" : "fern"; };
    var kanten = Object.keys(alle).map(function (k) {
      var u = alle[k];
      [u.von, u.nach].forEach(function (id) {
        if (kenne[id]) return;
        kenne[id] = true;
        if (id.indexOf("schluss:") === 0) knoten.push({ id: id, schluss: id.slice(8), gut: u.merkmale[0].zugeordnet === true, stand: stand(id) });
        else knoten.push({ id: id, aufgabe: aufgabe(lauf, id), stand: stand(id) });
      });
      var gleiche = Object.keys(alle).map(function (x) { return alle[x]; }).filter(function (x) { return x.von === u.von && x.option === u.option; }), w = lauf.ablauf.weichen[u.von];
      return { von: u.von, option: u.option, nach: u.nach, codes: weg[k] ? [weg[k].code].filter(Boolean) : (offen[k] || u).codes.slice().sort(), wenn: gleiche.length > 1 ? w[u.merkmale[0][w[0]] ? 1 : 2] : "",
        stand: weg[k] ? "fertig" : offen[k] ? "" : "fern" };
    });
    return { anfang: zielVon(anfang), knoten: knoten, kanten: kanten, weg: begonnen };
  }
  // ---- Nachricht lesbar ----------------------------------------------------
  // [{ abschnitt, wert }] in der Reihenfolge der Nachricht, ohne Rahmensegmente. Abschnitte und Codenamen stammen aus
  // dem AHB (Formular-Meta), die Zuordnung der Segmente aus dem Validator.
  function lesbar(lauf, n) {
    var namen = lauf.ablauf.namen || {}, zeilen = [], instanzen = n.pruefung.meta.instanzen;
    var partner = {};
    ["LFN", "LFA", "NB", "MSB"].concat(lauf.lage.mitLFZ ? ["LFZ"] : []).forEach(function (r) { partner[lauf.lage[r]] = (partner[lauf.lage[r]] ? partner[lauf.lage[r]] + "/" : "") + r; });
    n.pruefung.res.zeilen.forEach(function (z, i) {
      var inst = instanzen[z.instanz], seg = n.pruefung.parsed.segmente[i];
      if (!inst || inst.seg === "UNH") return;
      var stelle = global.AhbValidator.DECODER[inst.seg] || {}, werteListe = [], eigenerWert = false;
      inst.des.forEach(function (d) {
        if (d.de === "2379" || d.de === "3055" || d.de === "1131" && (d.codes || []).length) return;
        var ort = d.sub !== undefined && inst.seg !== "DTM" ? [d.pos, d.sub] : stelle[d.de];
        var w = ort ? ((seg.elemente[ort[0]] || [])[ort[1] || 0] || "") : "";
        if (!w) return;
        var c = (d.codes || []).find(function (x) { return x[0] === w; });
        if (c && d.codes.length === 1 && d.de !== "9013" && d.de !== "1001") return;     // Qualifier: steckt im Abschnitt
        eigenerWert = true;
        if (d.de === "3036" || d.de === "3042")
          w = (seg.elemente[ort[0]] || []).slice(0, d.de === "3036" ? 5 : 4).filter(Boolean).join(" ");
        werteListe.push(c ? c[1] + " (" + w + ")" : alsText(inst.seg, d, w, partner, namen));
      });
      if (eigenerWert) zeilen.push({ abschnitt: inst.section || inst.seg, wert: werteListe.join(", "), segment: i });
    });
    return zeilen;
  }
  function alsText(seg, d, w, partner, namen) {
    var m = seg === "DTM" && /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)\+00$/.exec(w);
    if (m) {
      var t = F.deutsch(new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])));
      return F.datum(t.tag) + ", " + t.uhr + " Uhr";
    }
    m = seg === "DTM" && /^(\d{4})(\d\d)(\d\d)$/.exec(w);
    if (m) return m[3] + "." + m[2] + "." + m[1];
    if (partner[w]) return partner[w] + " (" + w + ")";
    if (namen[w]) return namen[w] + " (" + w + ")";
    if (d.de === "1156" || d.de === "9012" || d.de === "3224") return "Zeitraum-ID " + w;
    return w;
  }

  // Nachrichten als Dateien für ein ZIP: je Nachricht ein Ordner mit laufender Nummer, darin die Übertragungsdatei mit dem
  // Namen nach den Allgemeinen Festlegungen (2.12), dazu eine Übersicht als CSV. bezeichnung(pid) -> Text
  function dateien(lauf, nachrichten, bezeichnung) {
    var zeilen = [["Nr", "Prüf-ID", "Bezeichnung", "Von", "An", "Datum", "Uhrzeit", "Vorgang", "Bezug", "Antwortcode", "Fehler im Validator", "Datei"]];
    var liste = nachrichten.map(function (n) {
      var nr = String(lauf.nachrichten.indexOf(n) + 1).padStart(2, "0"), d = global.EdiSpeichern.uebertragungsdatei(n.text), z = F.deutsch(n.zeit);
      if (d.fehler) throw new Error(n.pid + ": " + d.fehler);
      var pfad = nr + "_" + n.pid + "_" + n.von + "_an_" + n.an + "/" + d.name, b = lauf.ablauf.nachrichten[n.pid].bezug;
      zeilen.push([nr, n.pid, bezeichnung(n.pid), n.von, n.an, F.datum(z.tag), z.uhr, n.vorgang || n.nummer, b || "",
        n.code ? n.code + " (" + n.ebd + ")" : "", n.pruefung.res ? n.pruefung.res.zusammenfassung.fehler : "", pfad]);
      return { name: pfad, bytes: d.bytes };
    });
    var csv = zeilen.map(function (z) { return z.map(function (w) { return '"' + String(w).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n") + "\r\n";
    return [{ name: "Uebersicht.csv", bytes: new TextEncoder().encode("\ufeff" + csv) }].concat(liste);
  }

  // Antworten, die der Absender einer Nachricht erwarten kann: [{ aktion, frist, da: [Nachricht] }]
  function erwartet(lauf, n) {
    return lauf.ablauf.aktionen.filter(function (a) {
      return a.an === n.von && !a.verweis && trifftZu(lauf.merkmale, a.wenn) !== false && a.pids.some(function (p) {
        return (lauf.ablauf.nachrichten[p] || {}).bezug === n.pid && gehoertZu(lauf.ablauf, a, p); });
    }).map(function (a) {
      return { aktion: a, frist: frist(lauf.ablauf, lauf.lage, a),
        da: lauf.nachrichten.filter(function (x) { return gehoertZu(lauf.ablauf, a, x.pid) && lauf.ablauf.nachrichten[x.pid].bezug === n.pid; }) };
    });
  }
  // Prüfschritte einer getroffenen Entscheidung, je Baum: [{ ebd, schritte: [{ nr, frage, antwort, fest }], code }]
  function pruefweg(lauf, e) {
    var r = [];
    (e.schritte || []).forEach(function (x) {
      var letzter = r[r.length - 1];
      if (!letzter || letzter.ebd !== x.ebd) r.push(letzter = { ebd: x.ebd, schritte: [], code: "" });
      letzter.schritte.push(x);
    });
    if (r.length && r[r.length - 1].ebd === e.ebd) r[r.length - 1].code = e.code;
    // Fester Weg mit Schleife je Verwendungszeitraum (Rückmeldung nach E_0408)
    (e.pruefung || []).forEach(function (p) {
      var baum = global.ebdPfade[lauf.stand][p.ebd], weg = p.weg, erste = nachricht(lauf, aufgabe(lauf, e.aufgabe).auf);
      zeitscheiben(lauf, erste.zeit).slice(1).forEach(function () { weg = p.jeZeitraum + " " + weg; });
      r.push({ ebd: p.ebd, code: e.code, schritte: weg.split(" ").map(function (x) {
        return { nr: x.slice(0, -1), frage: baum.schritte[x.slice(0, -1)], antwort: x.slice(-1) === "j" }; }) });
    });
    return r;
  }

  var api = { beispiellage: beispiellage, pruefeLage: pruefeLage, planzeit: planzeit, frist: frist, fristGehalten: fristGehalten,
    neu: neu, merkmale: merkmale, naechste: naechste, nachricht: nachricht, bisherige: bisherige, aktionsstand: aktionsstand, aktionZu: aktionZu,
    aktuelleAktionen: aktuelleAktionen,
    trifftZu: trifftZu, zeitscheiben: zeitscheiben, entscheide: entscheide, zurueckVor: zurueckVor,
    lesbar: lesbar, dateien: dateien, ablaufgraph: ablaufgraph, erwartet: erwartet, pruefweg: pruefweg, pruefe: pruefe, moeglich: moeglich, fruehesEnde: fruehesEnde, vorschlag: vorschlag, grund: grund, schluss: schluss, option: option, aufgabe: aufgabe, gehoertZu: gehoertZu,
    maloGueltig: maloGueltig, eicGueltig: eicGueltig };
  global.EdiProzesskette = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
