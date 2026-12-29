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
  // Beispieldaten: Beginn am nächsten Monatsersten, dessen Termine (ablauf.lage.termine, je nach Fall) alle noch bevorstehen.
  // Gilt der Formatstand heute nicht, beginnt die Rechnung zwei Wochen nach seinem Geltungsbeginn.
  function beispiellage(stand, heute, ablauf, fall) {
    var gilt = function (tag) { return !global.EdiStand || global.EdiStand.standAm(tag) === stand; };
    var beginn = heute, frueh, termine;
    var naechsterMonat = function () {
      do {
        beginn = F.plusTage(beginn.slice(0, 8) + "28", 4).slice(0, 8) + "01"; termine = ablauf.lage.termine(beginn, F, fall);
        frueh = Object.keys(termine).filter(function (k) { return F.istTag(termine[k]) && (ablauf.lage.vergangen || []).indexOf(k) < 0; }).map(function (k) { return termine[k]; }).sort()[0];
      } while (frueh < heute);
    };
    naechsterMonat();
    if (!gilt(frueh) || !gilt(beginn)) { heute = beginn = F.plusTage(stand.slice(0, 4) + "-" + stand.slice(4, 6) + "-01", 14); naechsterMonat(); }
    return Object.assign({ beginn: beginn,
      LFN: "9900000000101", LFA: "9900000000202", NB: "9900000000303", MSB: "9900000000505",
      malo: "51238696781", melo: "DE0001454576800000000000000003054", bilanzkreis: "11XMUSTER-LFN--8",
      nachname: "Mustermann", vorname: "Erika", strasse: "Musterweg", hausnummer: "12", plz: "12345", ort: "Musterstadt",
      verbrauch: "3500" }, termine);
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
    var e = [], feld = function (f, ok, text) { if (!ok) e.push({ feld: f, text: text }); }, eigen = ablauf.lage.angaben(lage);
    eigen.rollen.forEach(function (r) { feld(r, /^\d{13}$/.test(lage[r]), "MP-ID " + kurz(ablauf, r) + ": 13 Ziffern angeben."); });
    eigen.verschieden.forEach(function (p) {
      feld(p[1], lage[p[0]] !== lage[p[1]], kurz(ablauf, p[0]) + " und " + kurz(ablauf, p[1]) + " brauchen verschiedene MP-IDs."); });
    feld("malo", maloGueltig(lage.malo), "Die Marktlokations-ID braucht 11 Ziffern mit richtiger Prüfziffer.");
    feld("melo", /^DE[0-9A-Z]{31}$/.test(lage.melo), "Die Messlokations-ID braucht 33 Zeichen und beginnt mit DE.");
    eigen.bilanzkreise.forEach(function (b) { feld(b, eicGueltig(lage[b]), ({ regelzone: "Die Regelzone", bilanzierungsgebiet: "Das Bilanzierungsgebiet" }[b] || "Der Bilanzkreis") + " braucht 16 Zeichen mit richtigem Prüfzeichen (EIC)."); });
    feld("plz", /^\d{5}$/.test(lage.plz), "Die Postleitzahl braucht fünf Ziffern.");
    feld("verbrauch", /^(0|[1-9]\d{0,8})$/.test(lage.verbrauch), "Den Vorjahresverbrauch als ganze Zahl in kWh angeben.");
    [["nachname", "Nachname", 70], ["vorname", "Vorname", 70], ["strasse", "Straße", 35], ["hausnummer", "Hausnummer", 35], ["ort", "Ort", 35]]
      .forEach(function (x) {
        var w = lage[x[0]] || "";
        feld(x[0], w.trim() && w.length <= x[2] && w.indexOf(TRENNER) < 0, x[1] + ": 1 bis " + x[2] + " Zeichen, ohne „|“.");
      });
    eigen.termine.forEach(function (t) { feld(t[0], F.istTag(lage[t[0]]), t[1] + ": Datum als TT.MM.JJJJ angeben."); });
    if (eigen.termine.some(function (t) { return !F.istTag(lage[t[0]]); })) return e;
    ablauf.lage.einwaende(lage, feld, F);
    if (!e.length && global.EdiStand) {
      var tage = Object.keys(ablauf.nachrichten).filter(function (pid) { return !eigen.anker || eigen.anker.indexOf(ablauf.nachrichten[pid].zeit[0]) >= 0; }).map(function (pid) { return F.deutsch(planzeit(ablauf, lage, pid)).tag; }).sort();
      [tage[0], tage[tage.length - 1]].some(function (t) {
        var s = global.EdiStand.standAm(t);
        feld(eigen.termine[0][0], s === stand, "Am " + F.datum(t) + " gilt der Formatstand " + s + ", gewählt ist " + stand + ".");
        return s !== stand;
      });
    }
    return e;
  }

  // ---- Termine und Fristen -------------------------------------------------
  // `zeit` einer Nachricht: [Anker, n-ter Werktag danach, Uhrzeit]; die Anker nennt der Ablauf.
  function planzeit(ablauf, lage, pid) {
    var n = ablauf.nachrichten[pid], z = n.zeitRueck && rueckwirkend(ablauf, lage, aktionZu(ablauf, pid)) ? n.zeitRueck : n.zeit, tag = ablauf.lage.anker(lage, F)[z[0]];
    return F.zeitpunkt(z[1] ? F.werktag(tag, z[1]) : tag, z[2]);
  }
  // Ausgangslage mit den Terminen, die erst der Lauf ergibt (`laufend` des Ablaufs)
  // e: Entscheidung, die gerade getroffen wird und im Lauf noch fehlt
  function stichtage(lauf, e) {
    var f = lauf.ablauf.lage.laufend, m = e ? Object.assign({}, lauf.merkmale, option(lauf, e.aufgabe, e.option).setzt) : lauf.merkmale;
    var gesendet = {};
    lauf.nachrichten.forEach(function (n) { gesendet[n.pid] = F.deutsch(n.zeit).tag; });
    return Object.assign({}, lauf.lage, f ? f(lauf.lage, m, angaben(lauf), F, gesendet) : {}, { gesendet: gesendet });
  }
  // Liegt der Beginn beim Versand nicht mehr in der Zukunft? Dann gelten `fristRueck` und `zeitRueck`.
  function rueckwirkend(ablauf, lage, aktion) { return !!ablauf.lage.rueckwirkend && ablauf.lage.rueckwirkend(lage, F, aktion); }
  // Anzeigename einer Marktrolle: der Schlüssel, wenn der Ablauf keinen anderen nennt (EG -> E/G)
  function kurz(ablauf, rolle) { return (ablauf.kurz || {})[rolle] || rolle; }
  // Prüf-ID einer Nachricht des Ablaufs. „55013_3“ ist dieselbe Prüf-ID in einem anderen Prozessschritt.
  function pruefId(pid) { return pid.split("_")[0]; }
  // Wer im Ablauf an der Stelle einer Rolle handelt: `statt: { wenn, LFA: "EG" }` an Aktion, Aufgabe oder Nachricht,
  // eine Liste, wenn je nach Lage verschiedene Rollen handeln
  function wer(merkmale, eintrag, rolle) {
    var s = [].concat(eintrag.statt || []).find(function (x) { return x[rolle] && trifftZu(merkmale, x.wenn) === true; });
    return s ? s[rolle] : rolle;
  }
  // Frist einer Aktion mit den Terminen dieser Lage: { text, art, spaetestens, fruehestens } (Zeitpunkte als Date,
  // `spaetestens` bei ÜT = Ende des Tages) oder null, wenn die GPKE keine nennt.
  function frist(ablauf, lage, aktion) {
    var f = aktion.fristRueck && rueckwirkend(ablauf, lage, aktion) ? aktion.fristRueck : aktion.frist, fest = ablauf.lage.frist && ablauf.lage.frist(lage, F, aktion);
    // Frist mit festen Tagen, die nur der Ablauf kennt: { art, von, bis, um }
    if (fest) return { art: fest.art, fruehestens: fest.von ? F.zeitpunkt(fest.von) : undefined, spaetestens: fest.um ? F.zeitpunkt(fest.bis, fest.um) : F.zeitpunkt(F.plusTage(fest.bis, 1)),
      text: (fest.von ? "frühestens " + F.datumMitTag(fest.von) + ", " : "") + "spätestens " + F.datumMitTag(fest.bis) + (fest.um ? ", " + fest.um + " Uhr" : "") };
    if (f && f.text) return { text: f.text };
    if (!f) return aktion.fristText ? { text: aktion.fristText } : null;
    var tag, r = { art: f.art };
    if (f.nach) {
      // Liste: die Nachricht, die es in diesem Lauf gibt. Ohne sie steht der Tag noch nicht fest.
      if (Array.isArray(f.nach)) {
        tag = f.nach.map(function (p) { return (lage.gesendet || {})[p]; }).find(Boolean);
        if (!tag) return { text: aktion.fristText };
      } else tag = F.deutsch(planzeit(ablauf, lage, f.nach)).tag;
      tag = f.wt ? F.werktag(tag, f.wt) : F.plusTage(tag, f.tage);
      if (f.fruehestensUm) { r.fruehestens = F.zeitpunkt(tag, f.fruehestensUm); r.text = "frühestens " + F.datumMitTag(tag) + ", " + f.fruehestensUm + " Uhr"; }
    } else {
      if (!lage[f.vor] && ablauf.lage.laufend) lage = Object.assign({}, lage, ablauf.lage.laufend(lage, {}, {}, F));
      if (!lage[f.vor] && aktion.fristText) return { text: aktion.fristText };   // steht erst mit einer späteren Nachricht fest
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
    var m = Object.assign({}, lauf.ablauf.start, lauf.ablauf.lage.merkmale(lauf.lage, F)), t = lauf.ablauf.tatsachen || {};
    Object.keys(t).forEach(function (k) {
      m[k] = fristGehalten(frist(lauf.ablauf, lauf.lage, aktionZu(lauf.ablauf, t[k])), planzeit(lauf.ablauf, lauf.lage, t[k])) !== false; });
    lauf.entscheidungen.forEach(function (e) { Object.assign(m, option(lauf, e.aufgabe, e.option).setzt); });
    // Abgeleitet: wahr, wenn eine der Bedingungen zutrifft; falsch, wenn keine mehr zutreffen kann
    Object.keys(lauf.ablauf.abgeleitet || {}).forEach(function (k) {
      var w = lauf.ablauf.abgeleitet[k].map(function (x) { return trifftZu(m, x); });
      m[k] = w.indexOf(true) >= 0 ? true : w.indexOf(undefined) >= 0 ? undefined : false;
    });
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
  // Sequenzdiagramme in der Reihenfolge, in der dieser Lauf sie durchläuft
  function teile(lauf) {
    var r = (lauf.ablauf.reihenfolge || []).find(function (x) { return trifftZu(lauf.merkmale, x[0]) === true; });
    return r ? r[1].map(function (id) { return lauf.ablauf.teile.find(function (t) { return t.id === id; }); }) : lauf.ablauf.teile;
  }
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
  function ueblicheAntwort(lauf, x) { return typeof x === "string" ? trifftZu(lauf.merkmale, x) === true : x; }   // Merkmal der Ausgangslage oder fester Wert
  function pruefe(lauf, a, antworten, ueblich) {
    var r = { schritte: [], offen: null, code: "", ebd: "", merkmale: lauf.merkmale };
    (a.baeume || []).filter(function (b) { return trifftZu(lauf.merkmale, b.wenn) === true; }).some(function (b) {
      var baum = global.ebdPfade[lauf.stand][b.ebd], regel = lauf.ablauf.ebd[b.ebd], eigene = (antworten || {})[b.ebd] || {};
      var nr = Object.keys(baum.verzweigungen).sort(function (x, y) { return x - y; })[0], besucht = {};
      r.ebd = b.ebd;
      while (baum.verzweigungen[nr] && !besucht[nr]) {   // Ziel „Ende“: der Baum endet ohne Code
        besucht[nr] = true;
        var f = regel.fest[nr], antwort = f ? (typeof f[0] === "string" ? trifftZu(lauf.merkmale, f[0]) === true : f[0])
          : nr in eigene ? eigene[nr] : ueblich ? ueblicheAntwort(lauf, regel.normal[nr]) : undefined;
        var frage = { ebd: b.ebd, nr: nr, frage: baum.schritte[nr] };
        if (antwort === undefined) { r.offen = frage; return true; }
        r.schritte.push(Object.assign(frage, { antwort: antwort, fest: !!f, grund: f ? f[1] || "" : "" }));
        var zweig = baum.verzweigungen[nr].find(function (v) { return v[0] === antwort; });
        r.code = zweig[2] || r.code; nr = zweig[1];   // der Code bleibt, wenn danach nur noch nach weiteren Zeiträumen gefragt wird
      }
      return !!r.code;
    });
    return r;
  }
  // Optionen, die zu einem Prüfergebnis passen; ohne Bäume alle. Solange ein Prüfschritt offen ist, nur die ohne Code.
  function moeglich(a, ergebnis) {
    return a.optionen.filter(function (o) {
      return trifftZu(ergebnis.merkmale, o.wenn) !== false && (!o.codes || !ergebnis.offen && o.codes.indexOf(ergebnis.code) >= 0); })
      .map(function (o) { return zutreffend(o, ergebnis.merkmale); });
  }
  // `nurWenn` einer Option: Nachrichten, die es nur unter einer Bedingung gibt. Dieselbe Auswahl ergibt immer dasselbe Objekt.
  function zutreffend(o, merkmale) {
    if (!o.nurWenn) return o;
    var l = o.nachrichten.filter(function (pid) { return trifftZu(merkmale, o.nurWenn[pid]) !== false; }), k = l.join();
    o.auswahl = o.auswahl || {};
    return o.auswahl[k] = o.auswahl[k] || Object.assign({}, o, { nachrichten: l });
  }
  // Vorschlag für die Begründung in der Nachricht: Text oder Funktion der Ausgangslage
  function bemerkungsvorschlag(lauf, o, code) { var b = (o.bemerkung || {})[code]; return typeof b === "function" ? b(lauf.lage, F) : b; }
  // Vorschlag für eine Eingabe: Wert der Ausgangslage mit Zusatz
  function vorschlag(lauf, eingabe) { return lauf.lage[eingabe.vorschlag[0]] + eingabe.vorschlag[1]; }
  // Früheres Zuordnungsende (GPKE Teil 2, 2.1.2 Nr. 4, Fall b): mindestens ein Werktag nach dem Eingang der Anmeldung und
  // vor dem Lieferbeginn. null, wenn dazwischen kein Tag liegt. Folgt der E/G, sind es hier zwei Werktage: Der NB kündigt ihm
  // die Zuordnung am Werktag davor an (2.3.2.2 Nr. 1, Frist I). Vorschlag ist der Tag des Auszugs, wenn er noch möglich ist.
  function fruehesEnde(lauf) {
    var l = lauf.lage, von = F.werktag(l.anmeldung, lauf.ablauf.lage.endeAbWt), bis = F.plusTage(l.beginn, -1);
    if (von > bis) return null;
    var vorschlag = l.auszug >= von ? l.auszug : F.werktag(l.anmeldung, 4);
    return { von: von, bis: bis, vorschlag: vorschlag <= bis ? vorschlag : von };
  }

  // Nachricht, auf die sich eine andere bezieht; `bezug` als Liste: die, die es in diesem Lauf gibt
  function bezugVon(lauf, n) { return [].concat(n.bezug).map(function (p) { return nachricht(lauf, p); }).find(Boolean); }
  // Nachricht, um die es in einer Aufgabe geht (`auf`, auch als Liste)
  function beantwortet(lauf, a) { return [].concat(a.auf || []).map(function (p) { return nachricht(lauf, p); }).find(Boolean) || null; }
  function beziehtSich(ablauf, pid, auf) { return [].concat((ablauf.nachrichten[pid] || {}).bezug || []).indexOf(auf) >= 0; }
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
    if (eigene.length) return aktion.ref && eigene.length < aktion.pids.filter(function (p) { return trifftZu(lauf.merkmale, (aktion.nurWenn || {})[p]) !== false; }).length ? "teil" : "fertig";
    if ((aktion.ref || aktion.pids.length) && !aktion.pids.some(function (p) { return gehoertZu(lauf.ablauf, aktion, p); })) return z ? "verweis" : "offen";
    return "offen";
  }
  // Entsteht die Prüf-ID in dieser Aktion? Richtung und Bedarf müssen passen (55004 steht zweimal in der Zeitleiste)
  function gehoertZu(ablauf, aktion, pid) {
    var n = ablauf.nachrichten[pid];
    return !!n && !aktion.verweis && aktion.pids.indexOf(pid) >= 0 && n.von === aktion.von && n.an === aktion.an;
  }
  // Prüf-IDs einer Aktion ohne die Nachrichten, die es in dieser Lage nicht gibt (`wenn` an der Nachricht)
  function pidsVon(lauf, aktion) { return aktion.pids.filter(function (p) { return trifftZu(lauf.merkmale, (lauf.ablauf.nachrichten[p] || {}).wenn) !== false; }); }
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
  function zuordnungsbeginn(lauf) { var f = lauf.ablauf.lage.zuordnungsbeginn; return f ? f(lauf.lage) : lauf.lage.beginn; }
  // spec: Angabe `zeitscheiben` der Nachricht, { leer, daten } oder was `lage.zeitscheiben` des Ablaufs versteht
  function zeitscheiben(lauf, zeit, spec) {
    var ab = F.plusTage(F.deutsch(zeit).tag, 1), z = [], leer = (spec || {}).leer, daten = (spec || {}).daten;
    if (lauf.ablauf.lage.zeitscheiben) return lauf.ablauf.lage.zeitscheiben(lauf.lage, F, ab, spec, lauf.merkmale);
    var beginn = zuordnungsbeginn(lauf);
    if (ab < beginn) z.push({ code: leer || "Z53", id: "1", ab: F.datum(ab), bis: F.datum(beginn) });
    z.push({ code: daten || "Z49", id: String(z.length + 1), ab: F.datum(beginn) });
    return z;
  }
  function monatserster(s, n) { return s.slice(0, 8) + "01" === s && !n ? s : monatserster(F.plusTage(s.slice(0, 8) + "28", 4).slice(0, 8) + "01", (n || 1) - 1); }
  function angaben(lauf) { return Object.assign.apply(Object, [{}].concat(lauf.entscheidungen.map(function (e) { return e.angaben || {}; }))); }
  function werte(lauf, zeit, e) {
    var l = lauf.lage, alle = Object.assign(angaben(lauf), (e || {}).angaben), heute = F.deutsch(zeit).tag, eigene = lauf.ablauf.lage.werte ? lauf.ablauf.lage.werte(Object.assign(stichtage(lauf), { heute: heute, stand: lauf.stand }), alle, F, lauf.nachrichten) : {};
    var immer = { NB: l.NB, MSB: l.MSB, LFN: l.LFN, LFA: l.LFA, LFZ: l.LFZ, lfzBeginn: l.mitLFZ ? F.datum(l.lfzBeginn) : "", malo: l.malo, melo: l.melo, verbrauch: l.verbrauch, bilanzkreis: l.bilanzkreis,
      kunde: l.nachname + TRENNER + l.vorname, strasse: l.strasse + TRENNER + TRENNER + l.hausnummer, plz: l.plz, ort: l.ort, bemerkung: alle.bemerkung || "" };
    if (e) { immer.antwortcode = e.code; immer.ebd = e.ebd; }
    if (!l.anmeldung) return Object.assign(immer, eigene);
    // Abgelehnte Kündigung: kürzeste Frist „n Monate zum Monatsende“, mit der der Vertrag erst nach dem Wunschtermin endet
    var n = 1, termin;
    while ((termin = monatserster(heute, n + 1)) <= l.beginn) n++;
    return Object.assign(immer, { vertragsende: F.datum(e && e.code === "A05" ? termin : F.plusTage(l.beginn, -7)), naechsterTermin: F.datum(termin),
      kuendigungsfrist: String(n).padStart(2, "0") + "MM", zuordnungsende: F.datum(alle.ende || l.beginn),
      wiederMoeglich: F.datum(F.plusTage(F.werktag(l.anmeldung, 1), 1)), beginn: F.datum(l.beginn), erwarteteStrasse: l.strasse + TRENNER + TRENNER + (alle.hausnummerErwartet || ""),
      eingangAnmeldung: F.datum(l.anmeldung), zeitraum: String(zeitscheiben(lauf, zeit).length) }, eigene);
  }
  var QUAL_DE = { BGM: ["1001"], LOC: ["3227"], DTM: ["2005"], STS: ["9015"], RFF: ["1153"], SEQ: ["1229"], PIA: ["4347"], CAV: ["7111"],
    CCI: ["7059", "7037"], QTY: ["6063"], NAD: ["3035"], FTX: ["4451"], LIN: ["1229"], IMD: ["7081"], DOC: ["1001"], MOA: ["5025"], TAX: ["5283"], PRI: ["5125"], CTA: ["3139"], COM: ["3155"], EFI: ["7008"], CUX: ["6347"], PYT: ["4279"], DLI: ["1073"], CNI: ["1490"], UNS: ["0081"] };
  function codesVon(inst, de) {
    return [].concat.apply([], (inst.des || []).filter(function (d) { return d.de === de; })
      .map(function (d) { return (d.codes || []).map(function (c) { return c[0]; }); }));
  }
  // ["CAV+Z91", "7110", "=Z39", "SEQ+Z98"] -> { seg, qualDe, qual, de, wert, unter: { seg, qual } }; Wert „-“ oder null: Segment weglassen.
  // Ohne festen Code nennt der fünfte Eintrag den Abschnitt: ["CAV", "7111", "zeitreihentyp", "", "Zeitreihentyp"],
  // der sechste zählt gleichnamige Datenelemente ab 0
  function feld(eintrag, meta, w) {
    var k = eintrag[0].split("+"), des = QUAL_DE[k[0]] || [];
    var qualDe = des.find(function (de) {
      return meta.instanzen.some(function (i) { return i.seg === k[0] && codesVon(i, de).indexOf(k[1]) >= 0; }); });
    var wert = eintrag[2][0] === "=" ? eintrag[2].slice(1) : eintrag[2] === "-" ? null : w[eintrag[2]];
    if (!(qualDe || eintrag[4]) || wert === undefined) throw new Error("Ablaufdaten: " + eintrag.join(" ") + " passt nicht zum AHB.");
    // Mehrere Werte: Das Segment steht je Wert einmal in der Nachricht
    var weitere = Array.isArray(wert) ? wert.slice(1) : [];
    if (Array.isArray(wert)) wert = wert[0];
    var f = { seg: k[0], qualDe: qualDe, qual: k[1], de: eintrag[1], wert: wert === null ? "" : wert };
    if (weitere.length) f.weitere = weitere;
    if (wert === null) f.weg = true;
    if (eintrag[4]) f.abschnitt = eintrag[4];
    if (eintrag[5]) f.stelle = eintrag[5];
    if (eintrag[3]) f.unter = { seg: eintrag[3].split("+")[0], qual: eintrag[3].split("+")[1] };
    return f;
  }
  function vorgabe(lauf, pid, meta, zeit, e) {
    var n = lauf.ablauf.nachrichten[pid], w = werte(lauf, zeit, e), zs = n.zeitscheiben, scheiben = [];
    if (zs && (!zs.codes || zs.codes.indexOf(e.code) >= 0)) scheiben = zeitscheiben(lauf, zeit, zs);
    // Partner, der hier an der Stelle einer anderen Rolle steht
    [].concat(n.statt || []).forEach(function (s) { Object.keys(s).forEach(function (r) { if (r !== "wenn") w[r] = lauf.lage[wer(lauf.merkmale, n, r)]; }); });
    lauf.entscheidungen.forEach(function (x) { w["code:" + x.aufgabe] = x.code; });
    var baue = function (x) { return feld(x, meta, w); };
    var bei = Object.keys(n.felderAb || {}).map(function (s) { return { ab: s, felder: n.felderAb[s] }; }).concat(n.felderBei || []);
    var felder = bei.filter(function (x) {
      return (!x.codes || x.codes.indexOf(e.code) >= 0) && (!x.ab || lauf.stand >= x.ab) && (!x.vor || lauf.stand < x.vor) && trifftZu(lauf.merkmale, x.wenn) === true;
    }).reduce(function (liste, x) { return liste.concat(x.felder); }, n.felder).map(baue);
    var wiederholungen = (n.exemplare || []).map(function (e) {
      var k = e.gruppe.split("+"), u = e.unter ? e.unter.split("+") : null;
      return { seg: k[0], qualDe: QUAL_DE[k[0]][0], qual: k[1], unter: u ? { seg: u[0], qual: u[1] } : undefined, exemplare: e.saetze.filter(function (s) { return Array.isArray(s) || trifftZu(lauf.merkmale, s.wenn) === true; }).map(function (s) { return (s.felder || s).map(baue); }),
        de: QUAL_DE[k[0]][0] };
    });
    // Gruppen je Verwendungszeitraum mit Daten: die erste steht im Formular, weitere folgen als Exemplare
    (scheiben.length ? n.jeScheibe || [] : []).filter(function (g) { return trifftZu(lauf.merkmale, g.wenn) === true && (!g.ab || lauf.stand >= g.ab) && (!g.vor || lauf.stand < g.vor); }).forEach(function (g) {
      var k = g.gruppe.split("+"), saetze = [], satz = function (werte) { saetze.push(g.felder.map(function (x) { return feld(x, meta, werte); })); };
      if (g.einmal) satz(w);
      else scheiben.filter(function (z) { return !z.leer; }).forEach(function (z) {
        var je = Object.assign({}, w, lauf.ablauf.lage.werteJe(lauf.lage, z));
        if (g.je) je[g.je].forEach(function (x) { satz(Object.assign({}, je, { [g.je]: x })); }); else satz(je);
      });
      var vorhanden = wiederholungen.find(function (x) { return x.gruppe === g.gruppe; });
      if (vorhanden) { vorhanden.exemplare = vorhanden.exemplare.concat(saetze); return; }
      if (!saetze.length) { felder.push(feld([g.gruppe, QUAL_DE[k[0]][0], "-"], meta, w)); return; }   // nur Zeiträume ohne Daten
      felder = felder.concat(saetze[0]);
      wiederholungen.push({ gruppe: g.gruppe, seg: k[0], qualDe: QUAL_DE[k[0]][0], qual: k[1], de: QUAL_DE[k[0]][0], exemplare: saetze.slice(1) });
    });
    // Gruppen, die sich nur in einer Position wiederholen (`mehr` am Eintrag der Positionsliste)
    (n.positionen ? w[n.positionen.aus] : []).forEach(function (p, i) { (p.mehr || []).forEach(function (g) {
      var k = g.gruppe.split("+"), u = g.unter ? g.unter.split("+") : null;
      wiederholungen.push({ position: i + 1, seg: k[0], qualDe: QUAL_DE[k[0]][0], qual: k[1], unter: u ? { seg: u[0], qual: u[1] } : undefined, exemplare: g.saetze.map(function (s) { return s.map(baue); }) });
    }); });
    var auf = n.bezug ? bezugVon(lauf, n) : null;
    if (n.bezugFeld) felder.push(baue([].concat(n.bezugFeld, Array.isArray(n.bezugFeld) ? [] : "1154").concat("=" + auf.nummer)));
    else if (auf && n.bezugFeld !== false) felder.push(baue(["RFF+TN", "1154", "=" + auf.vorgang]));
    if (n.antwort) felder.push(baue(["STS+E01", "1131", "=" + e.ebd]), baue(["STS+E01", "9013", "=" + e.code]));
    if (n.jeZeitraum) {
      // Je Verwendungszeitraum der beantworteten Nachricht ein Status (AHB [2011]). Der Code der Entscheidung gilt dem
      // letzten, dem Zeitraum mit Daten; „keine Daten“ davor bleibt ohne Anmerkung (A01).
      var status = zeitscheiben(lauf, auf.zeit, lauf.ablauf.nachrichten[auf.pid].zeitscheiben).map(function (z, i, alle) {
        return [baue(["STS+E01", "9012", "=" + z.id]), baue(["STS+E01", "9013", "=" + (i === alle.length - 1 ? e.code : typeof n.jeZeitraum === "string" ? n.jeZeitraum : "A01")])]; });
      felder = felder.concat(status[0]);
      wiederholungen.push({ seg: "STS", qualDe: "9015", qual: "E01", de: "9012", exemplare: status.slice(1) });
    }
    return { zeitpunkt: zeit, referenz: referenz(), trenner: TRENNER, wiederholungen: wiederholungen,
      vorbelegung: { pruefi: pruefId(pid), absender: lauf.lage[wer(lauf.merkmale, n, n.von)], empfaenger: lauf.lage[wer(lauf.merkmale, n, n.an)], felder: felder,
        zeitscheiben: scheiben, positionen: n.positionen ? w[n.positionen.aus].map(function (p) {
          return n.positionen.felder.filter(function (x) { return p[x[2]] !== undefined || x[2][0] === "=" || w[x[2]] !== undefined; }).map(function (x) { return feld(x, meta, Object.assign({}, w, p)); }); }) : [] } };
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
    var n = lauf.ablauf.nachrichten[pid], meta = umgebung.meta[pid], zeit = planzeit(lauf.ablauf, stichtage(lauf, e), pid), nr = pruefId(pid);
    var E = global.AhbFormEngine, aus = global.document.getElementById("ediOut");
    if (!meta) return Promise.reject(new Error("Prüf-ID " + pid + " fehlt im Formatstand " + lauf.stand + "."));
    if (e.codeJe && e.codeJe[pid]) e = Object.assign({}, e, { code: e.codeJe[pid] });
    aus.value = "";
    umgebung.stelleEin(n.format || "UTILMD");
    try {
      E.setzeVorgabe(vorgabe(lauf, pid, meta, zeit, e));
      E.renderFor(nr, meta);
      if (!E.generate(nr, meta)) throw new Error(pid + ": " + global.document.getElementById("errorBox").textContent);
    } catch (f) { return Promise.reject(f); } finally { E.setzeVorgabe(null); }
    var text = aus.value;
    return umgebung.pruefe(text).then(function (p) {
      var stelle = function (tag) { return ((p.parsed.segmente.find(function (s) { return s.tag === tag; }) || { elemente: [] }).elemente[1] || [""])[0]; };
      var ide = stelle("IDE");
      return { pid: pid, von: wer(lauf.merkmale, n, n.von), an: wer(lauf.merkmale, n, n.an), zeit: zeit, text: text, vorgang: ide, nummer: stelle("BGM"), aufgabe: e.aufgabe,
        code: e.ebd && !n.ohneCode ? e.code : "", ebd: n.ohneCode ? "" : e.ebd, pruefung: p };
    });
  }
  // Entscheidung treffen: erzeugt ihre Nachrichten und schreibt den Lauf fort.
  // wahl: { option, antworten (Prüfschritte), ueblich (offene Prüfschritte wie üblich), bemerkung, ende }; ohne `option` die
  // erste mögliche
  function entscheide(lauf, aufgabeId, wahl, umgebung) {
    var a = naechste(lauf);
    if (!a || a.id !== aufgabeId) return Promise.reject(new Error("Diese Entscheidung steht jetzt nicht an."));
    var erg = pruefe(lauf, a, wahl.antworten, wahl.ueblich);
    var o = moeglich(a, erg).find(function (x) { return wahl.option ? x.id === wahl.option : !x.termin || fruehesEnde(lauf); });
    if (!o) return Promise.reject(new Error("Das passt nicht zum Ergebnis der Prüfung" + (erg.code ? " (" + erg.code + ")." : ".")));
    var e = { aufgabe: aufgabeId, option: o.id, code: o.codes ? erg.code : o.code || "", ebd: o.codes ? erg.ebd : o.ebd || "",
      schritte: o.codes ? erg.schritte : [], codeJe: o.codeJe, angaben: Object.assign({}, o.angaben) };
    if (o.bemerkung && o.bemerkung[e.code]) {
      e.angaben.bemerkung = String(wahl.bemerkung === undefined ? bemerkungsvorschlag(lauf, o, e.code) : wahl.bemerkung).trim();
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
      // Nach der Zeit: Der E/G wird erst kurz vor seinem Beginn angekündigt, manchmal nach späteren Aufgaben
      lauf.nachrichten = lauf.nachrichten.concat(neueNachrichten).sort(function (x, y) { return x.zeit - y.zeit; });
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
    // Wer hier handelt, kann vom Weg dorthin abhängen; genannt wird, wer von hier aus noch möglich ist
    var rollenVon = function (id) {
      var a = aufgabe(lauf, id), l = [];
      if (dort[id] || id === jetzt) return [wer(lauf.merkmale, a, a.rolle)];
      [offen, alle].some(function (q) {
        Object.keys(q).forEach(function (k) { if (q[k].von === id) q[k].merkmale.forEach(function (m) { var r = wer(m, a, a.rolle); if (l.indexOf(r) < 0) l.push(r); }); });
        return l.length; });
      return l;
    };
    var kanten = Object.keys(alle).map(function (k) {
      var u = alle[k];
      [u.von, u.nach].forEach(function (id) {
        if (kenne[id]) return;
        kenne[id] = true;
        if (id.indexOf("schluss:") === 0) knoten.push({ id: id, schluss: id.slice(8), gut: !!lauf.ablauf.schluss.find(function (x) { return x.titel === id.slice(8); }).gut, stand: stand(id) });
        else knoten.push({ id: id, aufgabe: aufgabe(lauf, id), rollen: rollenVon(id), stand: stand(id) });
      });
      var gleiche = Object.keys(alle).map(function (x) { return alle[x]; }).filter(function (x) { return x.von === u.von && x.option === u.option; });
      return { von: u.von, option: u.option, nach: u.nach, codes: weg[k] ? [weg[k].code].filter(Boolean) : (offen[k] || u).codes.slice().sort(), wenn: gleiche.length > 1 ? weiche(lauf.ablauf.weichen[u.von], gleiche, u) : "",
        stand: weg[k] ? "fertig" : offen[k] ? "" : "fern" };
    });
    return { anfang: zielVon(anfang), knoten: knoten, kanten: kanten, kurz: lauf.ablauf.kurz, weg: begonnen };
  }
  // Bedingung zu einem von mehreren Zielen: die Texte der ersten Merkmale, die es von jedem anderen trennen
  function weiche(liste, gleiche, u) {
    var fest = function (x, m) { var w = x.merkmale.map(function (y) { return y[m] === true; }); return w.every(function (y) { return y === w[0]; }) ? w[0] : null; };
    var andere = gleiche.filter(function (x) { return x !== u; });
    return (liste || []).reduce(function (texte, w) {
      var hier = fest(u, w[0]), rest = andere.filter(function (x) { var dort = fest(x, w[0]); return hier === null || dort === null || dort === hier; });
      if (rest.length === andere.length) return texte;
      andere = rest;
      return texte.concat(w[hier ? 1 : 2]);
    }, []).join(", ");
  }

  // ---- Nachricht lesbar ----------------------------------------------------
  // [{ abschnitt, wert }] in der Reihenfolge der Nachricht, ohne Rahmensegmente. Abschnitte und Codenamen stammen aus
  // dem AHB (Formular-Meta), die Zuordnung der Segmente aus dem Validator.
  function lesbar(lauf, n) {
    var namen = lauf.ablauf.namen || {}, zeilen = [], instanzen = n.pruefung.meta.instanzen;
    var partner = {};
    lauf.ablauf.lage.angaben(lauf.lage).rollen.forEach(function (r) { partner[lauf.lage[r]] = (partner[lauf.lage[r]] ? partner[lauf.lage[r]] + ", " : "") + kurz(lauf.ablauf, r); });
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
    var ordner = function (r) { return kurz(lauf.ablauf, r).replace("/", ""); }, zeilen = [["Nr", "Prüf-ID", "Bezeichnung", "Von", "An", "Datum", "Uhrzeit", "Vorgang", "Bezug", "Antwortcode", "Fehler im Validator", "Datei"]];
    var liste = nachrichten.map(function (n) {
      var nr = String(lauf.nachrichten.indexOf(n) + 1).padStart(2, "0"), d = global.EdiSpeichern.uebertragungsdatei(n.text), z = F.deutsch(n.zeit);
      if (d.fehler) throw new Error(n.pid + ": " + d.fehler);
      var pfad = nr + "_" + pruefId(n.pid) + "_" + ordner(n.von) + "_an_" + ordner(n.an) + "/" + d.name, b = lauf.ablauf.nachrichten[n.pid].bezug && bezugVon(lauf, lauf.ablauf.nachrichten[n.pid]).pid;
      zeilen.push([nr, pruefId(n.pid), bezeichnung(n.pid), kurz(lauf.ablauf, n.von), kurz(lauf.ablauf, n.an), F.datum(z.tag), z.uhr, n.vorgang || n.nummer, b || "",
        n.code ? n.code + " (" + n.ebd + ")" : "", n.pruefung.res ? n.pruefung.res.zusammenfassung.fehler : "", pfad]);
      return { name: pfad, bytes: d.bytes };
    });
    var csv = zeilen.map(function (z) { return z.map(function (w) { return '"' + String(w).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n") + "\r\n";
    return [{ name: "Uebersicht.csv", bytes: new TextEncoder().encode("\ufeff" + csv) }].concat(liste);
  }

  // Antworten, die der Absender einer Nachricht erwarten kann: [{ aktion, frist, da: [Nachricht] }]
  function erwartet(lauf, n) {
    return lauf.ablauf.aktionen.filter(function (a) {
      return a.an === lauf.ablauf.nachrichten[n.pid].von && !a.verweis && trifftZu(lauf.merkmale, a.wenn) !== false && a.pids.some(function (p) {
        return beziehtSich(lauf.ablauf, p, n.pid) && gehoertZu(lauf.ablauf, a, p); });
    }).map(function (a) {
      return { aktion: a, frist: frist(lauf.ablauf, stichtage(lauf), a),
        da: lauf.nachrichten.filter(function (x) { return gehoertZu(lauf.ablauf, a, x.pid) && beziehtSich(lauf.ablauf, x.pid, n.pid); }) };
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
      var baum = global.ebdPfade[lauf.stand][p.ebd], weg = typeof p.weg === "function" ? p.weg(lauf, baum) : p.weg;
      var je = typeof p.jeZeitraum === "function" ? p.jeZeitraum(lauf) : p.jeZeitraum;
      if (je) zeitscheiben(lauf, beantwortet(lauf, aufgabe(lauf, e.aufgabe)).zeit).slice(1).forEach(function () { weg = je + " " + weg; });
      r.push({ ebd: p.ebd, code: e.code, schritte: weg.split(" ").map(function (x) {
        return { nr: x.slice(0, -1), frage: baum.schritte[x.slice(0, -1)], antwort: x.slice(-1) === "j" }; }) });
    });
    return r;
  }

  var api = { beispiellage: beispiellage, pruefeLage: pruefeLage, planzeit: planzeit, frist: frist, fristGehalten: fristGehalten,
    neu: neu, stichtage: stichtage, kurz: kurz, pruefId: pruefId, wer: wer, teile: teile, merkmale: merkmale, naechste: naechste, nachricht: nachricht, pidsVon: pidsVon, beantwortet: beantwortet, bisherige: bisherige, aktionsstand: aktionsstand, aktionZu: aktionZu,
    aktuelleAktionen: aktuelleAktionen,
    trifftZu: trifftZu, zeitscheiben: zeitscheiben, entscheide: entscheide, zurueckVor: zurueckVor,
    lesbar: lesbar, dateien: dateien, ablaufgraph: ablaufgraph, erwartet: erwartet, pruefweg: pruefweg, pruefe: pruefe, moeglich: moeglich, fruehesEnde: fruehesEnde, vorschlag: vorschlag, bemerkungsvorschlag: bemerkungsvorschlag, grund: grund, schluss: schluss, option: option, aufgabe: aufgabe, gehoertZu: gehoertZu,
    maloGueltig: maloGueltig, eicGueltig: eicGueltig };
  global.EdiProzesskette = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
