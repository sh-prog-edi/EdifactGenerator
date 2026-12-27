// codeauswahl.js - Auswahl der zulässigen Codes einer Codeliste, mit Klartext und Suche.
//
// Wo das AHB der Prüf-ID auf eine Codeliste verweist (Artikelnummer, Artikel-ID, Messprodukt,
// OBIS-Kennzahl, Verwendungszweck …), stand im Formular bisher ein leeres Textfeld. Welche Codes
// die Prüf-ID zulässt und was sie bedeuten, steht in _engine/daten/erlaubte-codes.js — hier wird
// daraus ein Knopf neben dem Feld, der ein Auswahlblatt öffnet.
//
//   EdiCodeauswahl.angaben(stand, pruefi, inst, deE)  Einträge zum Feld oder null (keine Regel)
//   EdiCodeauswahl.feldHtml(id, angaben, artId)       Textfeld + Knopf + Klartextzeile
//   EdiCodeauswahl.aktualisiere()                     Klartextzeilen aller Felder neu setzen
//
// Das Textfeld bleibt Träger des Werts: Manche Einträge sind Bildungsvorschriften
// („1-08-1-AGS-KG", „1-b:1.8.e"), und ein Testfall darf auch absichtlich falsch sein. Die Zeile
// darunter nennt den Klartext oder sagt, dass der Code bei der Prüf-ID nicht zulässig ist.
(function (global) {
  "use strict";
  const Grund = global.EdiGrund || (typeof require === "function" ? require("./grundlagen.js") : null);
  const esc = Grund.esc;
  const doc = global.document;
  const RAND = 8, ABSTAND = 6;

  // ---- Angaben zum Feld (ohne DOM, auch für die Tests) ----------------------
  // Artikelnummern (Z01) sind 13-stellig, Artikel-ID (Z09) nicht. Lässt das AHB in DE7143 nur eine
  // Art zu, entfallen die Codes der anderen: INVOIC 31001 kennt nur Z01, die Bedingung [40] nennt
  // aber für alle Rechnungsarten auch die Artikel-ID.
  const ART = { Z01: c => /^\d{13}$/.test(c), Z09: c => !/^\d{13}$/.test(c) };

  function artenVon(inst, deE) {
    if (inst.seg !== "LIN" || deE.de !== "7140") return [];
    const d = (inst.des || []).find(x => x.de === "7143");
    return ((d && d.codes) || []).map(c => c[0]).filter(c => ART[c]);
  }

  const datum = d => `${d.slice(6)}.${d.slice(4, 6)}.${d.slice(0, 4)}`;

  function angaben(stand, pruefi, inst, deE) {
    const daten = (global.erlaubteCodes || {})[stand];
    if (!daten || !Object.prototype.hasOwnProperty.call(daten.pruefis, pruefi)) return null;
    const regel = daten.pruefis[pruefi].find(r => r.seg === inst.seg && r.de === deE.de && r.expr === deE.expr);
    if (!regel) return null;
    const arten = artenVon(inst, deE);
    const texte = daten.texte || {}, gruppen = daten.gruppen || [];
    const eintraege = daten.mengen[regel.menge]
      .filter(c => !arten.length || arten.some(a => ART[a](c)))
      .map(c => {
        const [text, gruppe] = texte[c] || ["", -1];
        const frist = (regel.befristet || {})[c];
        return { code: c, text, gruppe, vorlage: !!Grund.codeMuster(c),
          frist: frist ? `${frist.nur ? frist.nur + " " : ""}nur bis ${datum(frist.bis)}` : "" };
      })
      .sort((a, b) => a.gruppe - b.gruppe || !!a.frist - !!b.frist || (a.code < b.code ? -1 : 1));
    const kapitel = new Map();         // „Codeliste … 5.6" -> Kapitel der beteiligten Bedingungen
    regel.beleg.forEach(b => {
      const l = daten.listen[b[1]], name = `${l.name} ${l.version}`;
      kapitel.set(name, [...new Set([...(kapitel.get(name) || []), ...String(b[2] || "").split(", ").filter(Boolean)])]);
    });
    const quellen = [...kapitel].map(([name, k]) => name + (k.length ? `, Kap. ${k.join(", ")}` : ""));
    return { pruefi, de: deE.de, hart: regel.hart, formate: regel.formate || [], eintraege, arten, quellen,
      gruppen: gruppen.map(g => (g[0] ? `Kap. ${g[0]}: ` : "") + g[1]) };
  }

  // Suche: alle Wörter müssen in Code, Klartext oder Kapiteltitel vorkommen. Eine Nummer darf wie
  // in der Codeliste gegliedert sein („9990001 00005 3").
  function filtere(a, suche) {
    const s = String(suche || "").trim().toLowerCase();
    if (!s) return a.eintraege;
    const kompakt = s.replace(/\s+/g, "");
    const woerter = s.split(/\s+/);
    return a.eintraege.filter(e => {
      if (e.code.toLowerCase().includes(kompakt)) return true;
      const text = `${e.code} ${e.text} ${a.gruppen[e.gruppe] || ""}`.toLowerCase();
      return woerter.every(w => text.includes(w));
    });
  }

  const PLATZHALTER = [
    [/^\d-(?:\d+|b):/, /b(?=:)/, "b = Kanal"],
    [/^\d-(?:\d+|b):/, /ee|e\d?$/, "e = Tarif bzw. Zähler laut Codeliste"],
    [/AGS/, /AGS/, "AGS = Gemeindeschlüssel, 8-stellig"],
    [/-KG/, /KG/, "KG = Kundengruppe 01–03"],
    [/-Z$/, /Z$/, "Z = Zone"],
    [/Code-\d\d$/, /(?:Mess|Konfigurations)produkt-Code/, "Code aus der Codeliste der Konfigurationen, 13-stellig"],
    [/^Produkt-Code-PD$/, /Produkt-Code-PD/, "Produkt-Code und Preisdifferenzierung, z. B. 9991000002305-01"]
  ];
  // Offene Platzhalter eines Werts: [{ von, bis, text }]
  function platzhalter(wert) {
    return PLATZHALTER.filter(p => p[0].test(wert)).map(p => {
      const m = p[1].exec(wert);
      return m && { von: m.index, bis: m.index + m[0].length, text: p[2] };
    }).filter(Boolean);
  }

  // Zeile unter dem Feld: { art: "ok" | "offen" | "warnung" | "", text }
  function urteil(a, wert) {
    const roh = String(wert || "").trim();
    if (!roh) return { art: "", text: a.eintraege.length ? "" : "Die Codeliste enthält für diese Stelle derzeit keinen Code." };
    const richtig = Grund.ohneLeerzeichen(roh);
    if (richtig) return { art: "warnung", text: `Ohne Leerzeichen angeben: ${richtig}` };
    const e = a.eintraege.find(x => !x.vorlage && x.code === roh)
      || a.eintraege.find(x => x.vorlage && Grund.codeMuster(x.code).test(roh));
    if (e) return { art: "ok", text: [e.text, e.frist].filter(Boolean).join(" — ") };
    const vorlage = a.eintraege.find(x => x.vorlage && x.code === roh);
    if (vorlage) return { art: "offen", text: `Platzhalter ersetzen: ${platzhalter(roh).map(p => p.text).join("; ")}` };
    const form = (a.formate || []).find(f => Grund.formatPasst(roh, f));
    if (form) return { art: "ok", text: `Zulässig nach Format ${form}` };
    return { art: "warnung", text: a.hart ? `Bei Prüf-ID ${a.pruefi} nicht zulässig.`
      : `Bei Prüf-ID ${a.pruefi} nicht unter den zulässigen Codes, bitte fachlich prüfen.` };
  }

  // ---- Feld im Formular -----------------------------------------------------
  const FELDER = new Map();      // Feld-ID -> { angaben, artId }

  function feldHtml(id, a, artId, attribute) {
    FELDER.set(id, { a, artId });
    const n = a.eintraege.length;
    const knopf = n ? `<button type="button" class="code-knopf" data-code-knopf="${esc(id)}" aria-haspopup="dialog" `
      + `title="${n === 1 ? "Zulässigen Code" : n + " zulässige Codes"} anzeigen">Auswahl (${n})</button>` : "";
    const u = urteil(a, "");
    return `<div class="code-feld"><input id="${esc(id)}" data-code-feld="1"${attribute || ""} aria-describedby="${esc(id)}_klartext">${knopf}</div>`
      + `<div class="code-klartext" id="${esc(id)}_klartext" aria-live="polite">${esc(u.text)}</div>`;
  }

  function zeigeKlartext(feld) {
    const f = FELDER.get(feld.id), zeile = doc.getElementById(feld.id + "_klartext");
    if (!f || !zeile) return;
    const u = urteil(f.a, feld.value);
    zeile.textContent = u.text;
    zeile.className = "code-klartext" + (u.art ? " " + u.art : "");
  }
  function aktualisiere() {
    if (doc) doc.querySelectorAll("input[data-code-feld]").forEach(zeigeKlartext);
  }

  // ---- Auswahlblatt ---------------------------------------------------------
  let blatt = null, offen = null;       // offen: { feld, f, knopf, treffer, aktiv }

  // Eigene Regeln statt edigen.css: Die Vollformulare und Masken laden sie nicht alle.
  function stil() {
    if (doc.getElementById("edi-code-stil")) return;
    const s = doc.createElement("style");
    s.id = "edi-code-stil";
    s.textContent = `
.code-feld{display:flex;align-items:stretch;gap:6px;}
.code-feld input{flex:1 1 auto;min-width:0;}
.code-knopf{flex:0 0 auto;padding:0 12px;cursor:pointer;white-space:nowrap;font:inherit;font-size:13px;
  border:1px solid var(--border,#c9d2dc);border-radius:6px;background:var(--panel,var(--panel-bg,#fff));color:var(--text,#1a1a1a);}
.code-knopf:hover{background:var(--accent-bg,rgba(0,0,0,.06));}
.code-klartext{font-size:12.5px;line-height:1.4;margin-top:3px;color:var(--text,#1a1a1a);}
.code-klartext:empty{display:none;}
.code-klartext.warnung{color:var(--warn,#b3261e);}
.code-klartext.offen{color:var(--muted,#5b6b7c);}
.edi-code{position:fixed;z-index:9999;box-sizing:border-box;width:600px;max-width:calc(100vw - 16px);display:flex;
  flex-direction:column;background:var(--panel,var(--panel-bg,#fff));color:var(--text,#1a1a1a);font-family:inherit;
  border:1px solid var(--border,#c9d2dc);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);font-size:13px;line-height:1.4;}
.edi-code-kopf{padding:10px 10px 8px;border-bottom:1px solid var(--border,#c9d2dc);}
.edi-code-kopf input{width:100%;box-sizing:border-box;padding:7px 9px;font:inherit;font-size:14px;border:1px solid var(--border,#c9d2dc);
  border-radius:6px;background:var(--panel,var(--panel-bg,#fff));color:inherit;}
.edi-code-quelle{margin-top:6px;font-size:11.5px;color:var(--muted,#5b6b7c);}
.edi-code-liste{flex:1 1 auto;min-height:60px;overflow-y:auto;overscroll-behavior:contain;padding:0 0 6px;}
.edi-code-gruppe{position:sticky;top:0;padding:7px 10px 4px;font-size:11.5px;font-weight:700;color:var(--muted,#5b6b7c);
  background:var(--panel,var(--panel-bg,#fff));}
.edi-code-eintrag{display:grid;grid-template-columns:minmax(118px,auto) 1fr;gap:2px 12px;padding:5px 10px;cursor:pointer;}
.edi-code-eintrag code{font-size:12.5px;color:inherit;background:none;padding:0;white-space:nowrap;}
.edi-code-eintrag.aktiv{background:var(--accent-bg,rgba(0,0,0,.08));}
.edi-code-eintrag[aria-selected="true"] code{font-weight:700;}
.edi-code-frist{color:var(--muted,#5b6b7c);}
.edi-code-leer{padding:14px 10px;color:var(--muted,#5b6b7c);}`;
    doc.head.appendChild(s);
  }

  function positioniere() {
    if (!blatt) return;
    const a = offen.feld.closest(".code-feld").getBoundingClientRect();
    const fh = global.innerHeight, fb = doc.documentElement.clientWidth;
    const unten = fh - RAND - a.bottom - ABSTAND, oben = a.top - ABSTAND - RAND;
    const nachOben = unten < 320 && oben > unten;
    const hoehe = Math.max(200, Math.min(460, nachOben ? oben : unten));
    blatt.style.maxHeight = hoehe + "px";
    const h = blatt.offsetHeight, b = blatt.offsetWidth;
    const top = nachOben ? a.top - ABSTAND - h : a.bottom + ABSTAND;
    blatt.style.top = Math.round(Math.max(RAND, Math.min(top, fh - RAND - h))) + "px";
    blatt.style.left = Math.round(Math.max(RAND, Math.min(a.left, fb - RAND - b))) + "px";
  }

  function markiere(n, rolle) {
    const alle = blatt.querySelectorAll(".edi-code-eintrag");
    if (offen.aktiv >= 0 && alle[offen.aktiv]) alle[offen.aktiv].classList.remove("aktiv");
    offen.aktiv = Math.max(0, Math.min(n, alle.length - 1));
    const el = alle[offen.aktiv];
    const suche = blatt.querySelector("input");
    if (!el) { offen.aktiv = -1; suche.removeAttribute("aria-activedescendant"); return; }
    el.classList.add("aktiv");
    suche.setAttribute("aria-activedescendant", el.id);
    if (rolle) el.scrollIntoView({ block: "nearest" });
  }

  function zeichneListe(suche) {
    const { f, feld } = offen, liste = blatt.querySelector(".edi-code-liste");
    offen.treffer = filtere(f.a, suche);
    const wert = feld.value.trim();
    let gruppe = null, html = "";
    offen.treffer.forEach((e, i) => {
      if (e.gruppe !== gruppe) {
        gruppe = e.gruppe;
        if (f.a.gruppen[gruppe]) html += `<div class="edi-code-gruppe" role="presentation">${esc(f.a.gruppen[gruppe])}</div>`;
      }
      html += `<div class="edi-code-eintrag" role="option" id="edi-code-${i}" data-nr="${i}" aria-selected="${e.code === wert}">`
        + `<code>${esc(e.code)}</code><span>${esc(e.text)}${e.frist ? ` <span class="edi-code-frist">(${esc(e.frist)})</span>` : ""}</span></div>`;
    });
    liste.innerHTML = html || `<div class="edi-code-leer">Kein zulässiger Code passt zu „${esc(suche)}“.</div>`;
    offen.aktiv = -1;
    const gewaehlt = offen.treffer.findIndex(e => e.code === wert);
    markiere(gewaehlt >= 0 ? gewaehlt : 0, gewaehlt >= 0);
    positioniere();
  }

  const melde = el => ["input", "change"].forEach(t => el.dispatchEvent(new Event(t, { bubbles: true })));

  function waehle(e) {
    const { feld, f } = offen;
    schliesse();
    // Art der Nummer (DE7143) passend zum Code: Z01 Artikelnummer, Z09 Artikel-ID
    const art = f.artId && doc.getElementById(f.artId);
    const passend = f.a.arten.find(c => ART[c](e.code));
    if (art && art.tagName === "SELECT" && passend && [...art.options].some(o => o.value === passend)) {
      art.value = passend;
      melde(art);
    }
    feld.value = e.code;
    melde(feld);
    feld.focus();
    const p = platzhalter(e.code)[0];
    if (e.vorlage && p) feld.setSelectionRange(p.von, p.bis);
  }

  function schliesse(fokus) {
    if (!blatt) return;
    const { knopf } = offen;
    blatt.remove(); blatt = null; offen = null;
    doc.removeEventListener("mousedown", aussen, true);
    global.removeEventListener("resize", positioniere);
    global.removeEventListener("scroll", nachgefuehrt, true);
    knopf.setAttribute("aria-expanded", "false");
    if (fokus) knopf.focus();
  }
  function aussen(e) { if (blatt && !blatt.contains(e.target) && !offen.knopf.contains(e.target)) schliesse(); }
  function nachgefuehrt(e) { if (blatt && !blatt.contains(e.target)) positioniere(); }

  function oeffne(id) {
    const feld = doc.getElementById(id), f = FELDER.get(id);
    if (!feld || !f) return;
    const schon = offen && offen.feld === feld;
    schliesse();
    if (schon) return;
    const knopf = doc.querySelector(`[data-code-knopf="${id}"]`);
    offen = { feld, f, knopf, treffer: [], aktiv: -1 };
    blatt = doc.createElement("div");
    blatt.className = "edi-code";
    blatt.setAttribute("role", "dialog");
    blatt.setAttribute("aria-label", "Zulässige Codes");
    blatt.innerHTML = `<div class="edi-code-kopf"><input type="text" placeholder="Code oder Klartext suchen" aria-label="Code oder Klartext suchen" `
      + `role="combobox" aria-expanded="true" aria-controls="edi-code-liste" autocomplete="off">`
      + `<div class="edi-code-quelle">Prüf-ID ${esc(f.a.pruefi)}: ${esc(f.a.quellen.join("; "))}${f.a.hart ? ""
        : ". Die Bedingung ist nur zum Teil auswertbar, die Auswahl bitte fachlich prüfen."}</div></div>`
      + `<div class="edi-code-liste" id="edi-code-liste" role="listbox" aria-label="Zulässige Codes"></div>`;
    doc.body.appendChild(blatt);
    const suche = blatt.querySelector("input");
    suche.addEventListener("input", () => zeichneListe(suche.value));
    blatt.addEventListener("keydown", e => {
      const schritt = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key];
      if (schritt) { e.preventDefault(); markiere(offen.aktiv + schritt, true); }
      else if (e.key === "Enter") { e.preventDefault(); if (offen.treffer[offen.aktiv]) waehle(offen.treffer[offen.aktiv]); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); schliesse(true); }
      else if (e.key === "Tab") schliesse();
    });
    const eintrag = e => e.target.closest(".edi-code-eintrag");
    blatt.addEventListener("click", e => { const z = eintrag(e); if (z) waehle(offen.treffer[+z.dataset.nr]); });
    blatt.addEventListener("mousemove", e => { const z = eintrag(e); if (z && +z.dataset.nr !== offen.aktiv) markiere(+z.dataset.nr); });
    knopf.setAttribute("aria-expanded", "true");
    zeichneListe("");
    doc.addEventListener("mousedown", aussen, true);
    global.addEventListener("resize", positioniere);
    global.addEventListener("scroll", nachgefuehrt, true);
    suche.focus({ preventScroll: true });
  }

  if (doc && doc.addEventListener) {
    if (doc.head) stil();
    doc.addEventListener("click", e => {
      const k = e.target.closest && e.target.closest("[data-code-knopf]");
      if (k) { e.preventDefault(); oeffne(k.dataset.codeKnopf); }
    });
    doc.addEventListener("input", e => { if (e.target.matches && e.target.matches("input[data-code-feld]")) zeigeKlartext(e.target); });
  }

  const api = { angaben, filtere, urteil, platzhalter, feldHtml, aktualisiere, schliesse };
  global.EdiCodeauswahl = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
