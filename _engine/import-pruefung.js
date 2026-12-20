// _engine/import-pruefung.js
// -------------------------------------------------------------------------
// Importprüfung der Generator-Masken auf Basis des universellen Validators.
//
// Bis zur Konsolidierung hatten die UTILMD-Masken eine eigene Prüflogik
// (`_engine/validator.js`) neben `_engine/ahb-validator.js`. Dieselbe Fachregel
// musste damit zweimal gepflegt werden — mit den bekannten Folgen: die erwartete
// UNH-Kennung war hart verdrahtet, die Sparte für die Zeitzonenprüfung ebenso, und
// Änderungen am AHB-Verständnis kamen nur an einer Stelle an.
//
// Diese Datei ist der schlanke Ersatz: Sie erkennt Nachrichtentyp, Formatstand,
// Sparte und Prüf-ID über die Validator-Registry, lädt die zugehörige Formular-Meta
// nach und prüft mit `AhbValidator`. Damit prüft jede Maske jede Nachricht gegen
// deren eigenes AHB/MIG — auch wenn sie zu einem anderen Formatstand gehört; die
// Herkunft wird ausgewiesen.
//
// Erwartete Elemente auf der Seite (Konvention der Generator-Masken):
//   #importInput, #validationSummary, #coloredOutput, #validationResults
// -------------------------------------------------------------------------
(function (global) {
  "use strict";

  const $ = id => document.getElementById(id);
  const skriptCache = {};
  const metaCache = {};

  // HTML-Escaping: gemeinsame Grundfunktion (_engine/grundlagen.js)
  function esc(s) {
    var Grund = global.EdiGrund || (typeof require === "function" ? require("./grundlagen.js") : null);
    return Grund.esc(s);
  }

  // Pfad zur Projektwurzel aus der Seitenlage ableiten (die Masken liegen je nach
  // Nachrichtentyp unterschiedlich tief).
  // Projektwurzel aus der Lage dieses Skripts (Audit 5, CSEC-06): Die Seiten binden es als
  // "../../_engine/<name>.js" bzw. "../../../_engine/<name>.js" ein — das Präfix vor
  // "_engine/" ist der Weg zur Wurzel, gleich wie der Ordner heißt. Nur wenn das nicht geht
  // (Aufruf ohne <script src>, Tests unter Node), zählt der Ordnername wie bisher.
  const SKRIPT_SRC = (typeof document !== "undefined" && document.currentScript
    && document.currentScript.getAttribute("src")) || "";
  function wurzelAusSkript() {
    const m = /^((?:\.\.\/)*)_engine\/[A-Za-z0-9_-]+\.js(?:[?#].*)?$/.exec(SKRIPT_SRC);
    return m ? m[1] : null;
  }
  function wurzel() {
    const w = wurzelAusSkript();
    if (w !== null) return w || "./";
    const teile = (global.location ? global.location.pathname : "").split("/");
    const idx = teile.lastIndexOf("EdifactGenerator");
    // ohne Treffer relativ bleiben ("./") statt "" (Audit 5, CSEC-06)
    if (idx < 0) return "./";
    return new Array(teile.length - idx - 2).fill("..").join("/") + "/";
  }

  function ladeSkript(pfad) {
    if (!skriptCache[pfad]) skriptCache[pfad] = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = pfad;
      s.onload = () => res();
      s.onerror = () => rej(new Error("Prüfgrundlage nicht ladbar: " + pfad));
      document.body.appendChild(s);
    });
    return skriptCache[pfad];
  }

  // Die Meta-Dateien belegen alle dieselbe globale Variable (formMeta, msconsFormMeta …).
  // Nach dem Laden wird deshalb eine Momentaufnahme gesichert.
  // Registry-Einträge steuern, welches Skript geladen wird (Audit 4, BSEC-02)
  const REGISTRY_PFAD = /^20\d{4}\/[A-Za-z]+(\/[A-Za-z]+){1,2}\/pruef-ids\/_[a-z-]+\.js$/;
  const REGISTRY_VAR = /^[A-Za-z][A-Za-z0-9]{0,40}$/;
  // Seitenpfad: relativ, ohne führenden Schrägstrich, ohne „//“ und „..“ (Audit 5, CSEC-02)
  const SEITE = /^[A-Za-z0-9_][A-Za-z0-9_\/.\-]*\.html(\?stand=\d{6})?$/;
  const sichereSeite = s => SEITE.test(String(s)) && !/\/\//.test(s) && !/(^|\/)\.\.(\/|$)/.test(s);
  async function ladeMeta(eintrag) {
    if (!REGISTRY_PFAD.test(String(eintrag.metaPfad)) || !REGISTRY_VAR.test(String(eintrag.metaVar)))
      throw new Error("Registry-Eintrag ungültig: " + String(eintrag.metaPfad).slice(0, 80));
    const key = eintrag.metaPfad;
    if (!metaCache[key]) {
      const eigene = global[eintrag.metaVar];
      await ladeSkript(wurzel() + eintrag.metaPfad);
      metaCache[key] = global[eintrag.metaVar] || eigene || {};
    }
    return metaCache[key];
  }

  function registry() { return global.validatorRegistry || []; }

  // „zustimmung"/„ablehnung" aus _prozess-meta.js in die EBD-Schreibweise übersetzen
  function clusterVon(pruefi) {
    // `prozessMeta` ist auf den Seiten teils als const deklariert und liegt dann
    // nicht am window-Objekt — deshalb zusätzlich über den Bezeichner prüfen.
    const pm = global.prozessMeta || (typeof prozessMeta !== "undefined" ? prozessMeta : null);
    const m = pruefi && pm ? pm[pruefi] : null;
    if (!m || !m.antwortcluster) return "";
    return m.antwortcluster === "ablehnung" ? "Ablehnung"
         : (m.antwortcluster === "zustimmung" ? "Zustimmung" : "");
  }

  async function pruefe(rohtext) {
    const parsed = AhbValidator.parse(rohtext);
    const det = AhbValidator.erkenne(parsed, registry());
    if (det.fehler) return { parsed, det, fehler: det.fehler };

    const eintrag = det.eintrag;
    let meta = null, ladefehler = null;
    try {
      const alle = await ladeMeta(eintrag);
      meta = det.pruefi ? (alle[det.pruefi] || null) : null;
    } catch (e) { ladefehler = e.message; }

    const migKey = eintrag.format === "UTILMD"
      ? (eintrag.sparte === "Gas" ? "UTILMD_GAS" : "UTILMD_STROM") : eintrag.format;
    const ctx = {
      meta, pruefi: det.pruefi, stand: eintrag.stand, format: eintrag.format,
      unhSoll: eintrag.unh,
      migFormat: ((global.migFormate || {})[eintrag.stand] || {})[migKey] || { felder: {}, maxWdh: {} },
      // Aufbau des STS-Segments (Wiederholungen der Gruppe C556) laut MIG
      stsStruktur: ((global.stsStruktur || {})[eintrag.stand] || {})[migKey] || null,
      ebd: ((global.ebdAntwortcodes || {})[eintrag.stand] || {}).ebds || {},
      codelisten: global.codelisten || {},
      afRegeln: global.afRegeln || null,
      gs1Pruefziffer: global.gs1Pruefziffer,
      condTree: global.EdiCondTree || {},
      bedingungen: global.EdiBedingungen || {},
      // Cluster der Nachricht (Bestätigung/Ablehnung) für den Abgleich der
      // EBD-Antwortcodes; steht in der Prozess-Meta der Generatorseite.
      cluster: clusterVon(det.pruefi),
    };
    const res = AhbValidator.validiere(parsed, ctx);

    // Gehört die Nachricht zu dieser Seite? Die Prüfung erfolgt in jedem Fall gegen
    // das AHB der Nachricht — die Angabe dient der Einordnung.
    const eigeneKennung = (typeof formatConfig !== "undefined" && formatConfig.unhKennung) || "";
    const fremd = eigeneKennung && eintrag.unh !== eigeneKennung ? eintrag : null;

    return { parsed, det, eintrag, meta, res, fremd, ladefehler };
  }

  // ---- Darstellung --------------------------------------------------------
  function zeigeErgebnis(ergebnis) {
    const summary = $("validationSummary"), colored = $("coloredOutput"), results = $("validationResults");
    if (!summary) return;

    if (ergebnis.fehler) {
      summary.innerHTML = `<div class="v-head">${esc(ergebnis.fehler)}</div>`;
      if (colored) colored.innerHTML = "";
      if (results) results.innerHTML = "";
      return;
    }

    const { det, eintrag, res, fremd, parsed, meta, ladefehler } = ergebnis;
    const z = res.zusammenfassung;
    const bm = (res.bedingteMuss || []).length;

    let kopf = z.fehler
      ? `<div class="v-head">${z.fehler} Fehler · ${z.hinweise} Hinweise`
        + (bm ? ` · ${bm} bedingte Muss offen` : "") + `</div>`
      : `<div class="v-ok">✓ Keine Fehler gegen AHB, MIG und Allgemeine Festlegungen`
        + (bm ? ` · ${bm} bedingte Muss offen` : "") + `</div>`;

    kopf += `<div class="hint">Geprüft als <strong>${esc(eintrag.format)}`
      + `${eintrag.sparte ? " " + esc(eintrag.sparte) : ""}</strong>, Formatstand `
      + `<strong>${esc(eintrag.stand)}</strong> (${esc(det.kennung)})`
      + (det.pruefi ? ` · Prüf-ID ${esc(det.pruefi)}` : " · ohne Prüf-ID (RFF+Z13 fehlt)")
      + (meta && meta.beschreibung ? ` – ${esc(meta.beschreibung)}` : "")
      + `</div>`;

    if (fremd)
      kopf += `<div class="hint">Die Nachricht gehört nicht zu dieser Maske `
        + `(${esc((typeof formatConfig !== "undefined" && formatConfig.unhKennung) || "")}) — `
        + `geprüft wurde trotzdem gegen ihr eigenes AHB. `
        + (sichereSeite(fremd.seite)
          ? `<a href="${esc(wurzel() + fremd.seite)}" target="_blank" rel="noopener">zuständige Maske öffnen</a>` : "")
        + `</div>`;
    if (ladefehler)
      kopf += `<div class="hint">${esc(ladefehler)} — nur Rahmen- und Syntaxprüfung.</div>`;

    summary.innerHTML = kopf;

    // Farbige Nachricht: fehlerhafte Segmente rot
    if (colored) {
      let html = "";
      if (parsed.una) html += `<span class="seg-ok">${esc(parsed.una)}</span>\n`;
      (res.zeilen || []).forEach(zeile => {
        const cls = zeile.meldungen.length ? "seg-err" : "seg-ok";
        html += `<span class="${cls}">${esc(zeile.raw)}</span>\n`;
      });
      colored.innerHTML = '<div class="co-title">Nachricht (fehlerhafte Segmente rot markiert):</div>'
        + '<pre class="co-body">' + html + "</pre>";
    }

    // Befundtabelle
    if (results) {
      const zeilen = [];
      (res.global.meldungen || []).forEach(m => zeilen.push(["FEHLER", "—", m]));
      (res.fehlendeMuss || []).forEach(m => zeilen.push(["FEHLER", "AHB", "Fehlendes Muss-Segment: " + m]));
      (res.zeilen || []).forEach(zeile => {
        zeile.meldungen.forEach(m => zeilen.push(["FEHLER", zeile.tag, m]));
        zeile.hinweise.forEach(m => zeilen.push(["HINWEIS", zeile.tag, m]));
      });
      (res.bedingteMuss || []).forEach(m => zeilen.push(["HINWEIS", "AHB",
        "Bedingtes Muss (nur unter Bedingung Pflicht): " + m]));
      (res.global.hinweise || []).forEach(m => zeilen.push(["HINWEIS", "—", m]));

      if (!zeilen.length) { results.innerHTML = ""; return; }
      let html = '<table class="v-table"><thead><tr><th>Schwere</th><th>Segment</th><th>Befund</th></tr></thead><tbody>';
      zeilen.forEach(([art, tag, text]) => {
        html += `<tr class="${art === "FEHLER" ? "v-err" : "v-info"}">`
          + `<td>${art}</td><td>${esc(tag)}</td><td>${esc(text)}</td></tr>`;
      });
      results.innerHTML = html + "</tbody></table>";
    }
  }

  // Einstiegspunkt der Masken (ersetzt die frühere runValidation-Logik)
  async function pruefeUndZeige(rohtext) {
    const summary = $("validationSummary");
    if (!rohtext || !rohtext.trim()) {
      if (summary) summary.innerHTML = '<div class="hint">Bitte zuerst eine EDIFACT-Nachricht einfügen oder laden.</div>';
      if ($("coloredOutput")) $("coloredOutput").innerHTML = "";
      if ($("validationResults")) $("validationResults").innerHTML = "";
      return null;
    }
    // Obergrenze wie Validator, Umbau und Abgleich (Audit 4, BSEC-06)
    if (rohtext.length > 5000000) {
      if (summary) summary.innerHTML = `<div class="v-head">Eingabe zu groß: ${rohtext.length.toLocaleString("de-DE")} Zeichen (höchstens 5 000 000)</div>`;
      if ($("coloredOutput")) $("coloredOutput").innerHTML = "";
      if ($("validationResults")) $("validationResults").innerHTML = "";
      return null;
    }
    if (summary) summary.innerHTML = '<div class="hint">Prüfgrundlage wird geladen …</div>';
    if ($("coloredOutput")) $("coloredOutput").innerHTML = "";
    if ($("validationResults")) $("validationResults").innerHTML = "";
    let ergebnis;
    try { ergebnis = await pruefe(rohtext); zeigeErgebnis(ergebnis); }
    catch (e) {
      // Auch Fehler bei der Anzeige abfangen; nichts vom vorigen Ergebnis stehen lassen
      // (Sicherheitsaudit SEC-03).
      console.error("[EdiGen] Importprüfung abgebrochen:", e);
      if ($("coloredOutput")) $("coloredOutput").innerHTML = "";
      if ($("validationResults")) $("validationResults").innerHTML = "";
      if (summary) summary.innerHTML = `<div class="v-head">Prüfung nicht möglich: ${esc(e && e.message || e)}</div>`;
      return null;
    }
    return ergebnis;
  }

  global.EdiImportPruefung = { pruefe, zeigeErgebnis, pruefeUndZeige };
})(typeof window !== "undefined" ? window : this);
