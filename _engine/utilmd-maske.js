// _engine/utilmd-maske.js
// ------------------------------------------------------------------
// Kuratierte UTILMD-Maske als SICHT auf die zentrale Formular-Engine.
//
// Ergebnis des Feldauswahl-Umbaus (Phase 2, Protokoll Abschnitte 38-40):
// Die Feldauswahl (WELCHE Felder die Maske zeigt, Reihenfolge, Beschriftung)
// kommt als reine Datenschicht aus pruef-ids/_regeln.js; die Prüfgrundlage
// (Segmentinstanzen, Codelisten, Bedingungen) ist die Formular-Meta
// (pruef-ids/_form-meta.js). Dieses Modul ordnet jedes kuratierte Feld einer
// Instanz der Meta zu und meldet die Zuordnung der Engine
// (AhbFormEngine.setzeSicht). Die ERZEUGUNG der Nachricht übernimmt
// ausschließlich die Engine (_engine/ahb-form-engine.js) - derselbe Weg wie im
// Vollformular. Den früheren eigenen Erzeugungsweg (generator.js) gibt es
// nicht mehr.
//
// Erwartete Seiten-Daten: formatConfig, formMeta, prozessMeta,
// ahbRulesByPrufId, optional nutzdatenKatalog und die Produktpaket-Module.
// Erwartete DOM-IDs: prufId, dynamicForm, edifactOutput, errorBox, lineBreaks.
// ------------------------------------------------------------------
(function (global) {
    "use strict";

    const $ = id => document.getElementById(id);

    // Vorgangsnummer (SG4 IDE DE7402, an..35): <Präfix><DAR>, bei mehreren Vorgängen
    // "-<lfd. Nr.>". Derselbe Aufbau gilt in der zentralen Engine -
    // scripts/test_vorgangsnummer.js hält beide Stellen zusammen.
    const VORGANG_PRAEFIX = "EDIGEN{";
    function vorgangsNummer(dar, lfd) {
        const n = Number(lfd) || 1;
        return `${VORGANG_PRAEFIX}${dar}${n > 1 ? "-" + String(n).padStart(2, "0") : ""}`;
    }

    const FORMAT_DEFAULT = { sparte: 'STROM', unhKennung: 'UTILMD:D:11A:UN:S2.2' };
    function fmt() { return (typeof formatConfig !== 'undefined') ? formatConfig : FORMAT_DEFAULT; }

    // Ausstellende Codevergabestelle je MP-ID (Regeln aus _format.js -> codevergabe).
    function codevergabeStelle(mpId) {
        // Ohne Treffer gilt die erste Regel der Sparte (Gas: DVGW), ohne Regeln BDEW/GS1.
        const regeln = Array.isArray(fmt().codevergabe) ? fmt().codevergabe
            : [{ prefix: "99", unb: "500", nad: "293", name: "BDEW" },
               { prefix: "4", unb: "14", nad: "9", name: "GS1" }];
        return global.EdiGrund.codevergabe(mpId, regeln, regeln[0]);
    }

    function isoZuDe(iso) {
        const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return m ? `${m[3]}.${m[2]}.${m[1]}` : (iso || "");
    }

    // ---- Meta-Zugriff ------------------------------------------------------
    function metaVon(prufId) {
        return (typeof formMeta !== 'undefined' && formMeta[prufId]) ? formMeta[prufId] : null;
    }
    function deCodes(inst, de) {
        const alle = [];
        (inst.des || []).forEach(d => {
            if (d.de === de) (d.codes || []).forEach(c => alle.push(Array.isArray(c) ? c[0] : c));
        });
        return alle;
    }
    function hatCode(inst, de, code) { return deCodes(inst, de).indexOf(code) >= 0; }
    function deIdx(inst, de) { return (inst.des || []).findIndex(d => d.de === de); }

    // Qualitäten des Verwendungszeitraums (SG6 RFF DE1153) - wie in der Engine.
    const ZEITRAUM_CODES = ["Z47", "Z48", "Z49", "Z53", "Z54", "Z55"];

    // ---- Zustand des aktuellen Formulars -----------------------------------
    let Z = null;   // Zuordnung: { prufId, meta, kopf, pos, felder, stille, ebdJeCode, ... }

    // Instanzlisten mit Pfaden (kopf: k_<j>, eine Position: p1_<j>).
    function instanzPfade(meta) {
        const t = global.AhbFormEngine.teile(meta);
        const liste = [];
        t.kopf.forEach((inst, j) => liste.push({ inst, pfad: `k_${j}`, j, bereich: 'k' }));
        t.pos.forEach((inst, j) => liste.push({ inst, pfad: `p1_${j}`, j, bereich: 'p' }));
        t.schluss.forEach((inst, j) => liste.push({ inst, pfad: `s_${j}`, j, bereich: 's' }));
        return { liste, hatPos: t.pos.length > 0, pos: t.pos, kopf: t.kopf };
    }

    function sucheInstanz(liste, pred) { return liste.find(e => pred(e.inst)) || null; }

    // ---- Zuordnung Regel-Feld -> Meta-Instanzfeld --------------------------
    // Liefert je Regel einen Eintrag { regel, e (Instanz+Pfad), k (DE-Index), typ, … }
    // oder null (rein informative Felder wie UNH).
    // STS+7: Stellen der wiederholten Gruppe C556 (DE9013) — Grund / Ergänzung /
    // befristetes Lieferende (aus ordneRegelZu herausgelöst, Audit CQ-04).
    function sts7Zuordnung(regel, L, art) {
        const e = sucheInstanz(L, i => i.seg === 'STS' && hatCode(i, '9015', '7'));
        if (!e) return null;
        // Stellen der wiederholten Gruppe C556 (DE9013): Grund / Ergänzung / befristet.
        const treffer = [];
        (e.inst.des || []).forEach((d, k) => { if (d.de === '9013') treffer.push(k); });
        if (!treffer.length) return null;
        let k;
        if (art === '_grund') k = treffer[0];
        else if (art === '_befristet') k = treffer[2] !== undefined ? treffer[2] : treffer[treffer.length - 1];
        else {
            // "STS_7" ist die Ergänzung (2. C556); führt der AHB nur eine C556,
            // trägt das Feld den Grund. Maßgeblich ist, wo die kuratierten
            // Optionscodes in der Meta stehen.
            const optCodes = (regel.options || []).map(o => o.v).filter(Boolean);
            k = treffer.find(kk => {
                const codes = (e.inst.des[kk].codes || []).map(c => c[0]);
                return optCodes.some(c => codes.indexOf(c) >= 0);
            });
            if (k === undefined) k = treffer[1] !== undefined ? treffer[1] : treffer[0];
        }
        return { regel, e, k, typ: 'select', sts7Art: art };
    }

    function ordneRegelZu(regel, ip, prufId) {
        const id = regel.id;
        const L = ip.liste;
        let m;

        if (id === 'UNH') return { regel, typ: 'unh' };
        if (id === 'BGM') {
            const e = sucheInstanz(L, i => i.seg === 'BGM');
            return e ? { regel, e, k: deIdx(e.inst, '1004'), typ: 'text' } : null;
        }
        if (id === 'NAD_MS' || id === 'NAD_MR')
            return { regel, typ: 'mpid' };
        if (id === 'IDE') {
            // Das kuratierte Vorgangsfeld meint IDE+24 (Vorgangsnummer der Transaktion);
            // weitere IDE-Instanzen (z. B. IDE+Z01 der Listenübersicht) laufen automatisch.
            const e = sucheInstanz(L, i => i.seg === 'IDE' && hatCode(i, '7495', '24'))
                || sucheInstanz(L, i => i.seg === 'IDE');
            return e ? { regel, e, k: deIdx(e.inst, '7402'), typ: 'text' } : null;
        }
        if (id === 'FTX') {
            const e = sucheInstanz(L, i => i.seg === 'FTX');
            return e ? { regel, e, k: deIdx(e.inst, '4440'), typ: 'text' } : null;
        }
        // DE4441 im FTX (C107, z. B. Passwort zum Link der Abtretungserklärung, FTX+Z13
        // in 55077/55608): eigenes Feld neben dem Freitext (Fachaudit 21.12.2026, M-04).
        if (id === 'FTX_4441') {
            const e = sucheInstanz(L, i => i.seg === 'FTX');
            const k = e ? deIdx(e.inst, '4441') : -1;
            return k >= 0 ? { regel, e, k, typ: 'text' } : null;
        }
        if ((m = id.match(/^RFF_VZ_QUALITAET(_2)?$/))) {
            const e = sucheInstanz(L, i => i.seg === 'RFF'
                && deCodes(i, '1153').some(c => ZEITRAUM_CODES.indexOf(c) >= 0));
            return e ? { regel, e, k: deIdx(e.inst, '1153'), typ: 'select', wdh2: !!m[1] } : null;
        }
        if ((m = id.match(/^DTM_(.+?)(_2)?$/))) {
            const q = m[1];
            const e = sucheInstanz(L, i => i.seg === 'DTM' && hatCode(i, '2005', q));
            return e ? { regel, e, k: deIdx(e.inst, '2380'), typ: 'datum', wdh2: !!m[2], q,
                         stillQualifier: deCodes(e.inst, '2005').length > 1 ? { de: '2005', code: q } : null } : null;
        }
        if ((m = id.match(/^NAD_(.+)$/))) {
            const e = sucheInstanz(L, i => i.seg === 'NAD' && hatCode(i, '3035', m[1]));
            return e ? { regel, e, k: deIdx(e.inst, '3039'), typ: 'text' } : null;
        }
        if ((m = id.match(/^LOC_(.+)$/))) {
            const e = sucheInstanz(L, i => i.seg === 'LOC' && hatCode(i, '3227', m[1]));
            return e ? { regel, e, k: deIdx(e.inst, '3225'), typ: 'text', q: m[1],
                         stillQualifier: deCodes(e.inst, '3227').length > 1 ? { de: '3227', code: m[1] } : null } : null;
        }
        if (id === 'STS_E01') {
            // Antwort auf eine Liste (55066, 55196, 55202, 55224): Das STS+E01 der Liste steht nur ohne Vorgang ([238]),
            // sonst trägt es der Vorgang. `listenE`: die Stelle der Liste, siehe nurListe().
            const erste = sucheInstanz(L, i => i.seg === 'STS' && hatCode(i, '9015', 'E01'));
            if (!erste) return null;
            const zweite = /\[238\]/.test(erste.inst.expr || '')
                ? L.find(x => L.indexOf(x) > L.indexOf(erste) && x.inst.seg === 'STS' && hatCode(x.inst, '9015', 'E01')) : null;
            const e = zweite || erste;
            // Antwortcode = das DE9013 der Gruppe C556 (mit oder ohne AHB-Codeliste).
            const k = (e.inst.des || []).findIndex(d => d.de === '9013');
            return { regel, e, k, typ: 'antwort', listenE: zweite ? erste : null };
        }
        if ((m = id.match(/^STS_7(_grund|_befristet)?$/))) return sts7Zuordnung(regel, L, m[1] || '');
        if ((m = id.match(/^RFF_(.+?)(_2)?$/))) {
            const e = sucheInstanz(L, i => i.seg === 'RFF' && hatCode(i, '1153', m[1]));
            if (!e) return null;
            // Verwendungszeitraum-Instanzen bedient das Qualitäts-Auswahlfeld
            // (RFF_VZ_QUALITAET) - eine zweite Regel darauf wäre doppelt.
            if (deCodes(e.inst, '1153').some(c => ZEITRAUM_CODES.indexOf(c) >= 0)) return null;
            const k = deIdx(e.inst, '1154');
            // Führt der AHB am Qualifier mehrere Codes (z. B. RFF Z31/Z39), trägt die
            // Feldauswahl den konkreten Qualifier als stillen Wert bei.
            return { regel, e, k, typ: 'text', wdh2: !!m[2], q: m[1],
                     stillQualifier: (k >= 0 && deCodes(e.inst, '1153').length > 1) ? { de: '1153', code: m[1] } : null };
        }
        if ((m = id.match(/^SEQ_(.+)$/))) {
            const e = sucheInstanz(L, i => i.seg === 'SEQ' && hatCode(i, '1229', m[1]));
            return e ? { regel, e, k: -1, typ: 'info' } : null;
        }
        if ((m = id.match(/^CCI_(.+)$/))) {
            const e = sucheInstanz(L, i => i.seg === 'CCI'
                && (hatCode(i, '7037', m[1]) || hatCode(i, '7059', m[1])));
            if (!e) return null;
            const k7037 = deIdx(e.inst, '7037');
            const codes7037 = k7037 >= 0 ? (e.inst.des[k7037].codes || []).length : -1;
            const mehrere = codes7037 > 1;
            // DE7037 ohne Codeliste (Bilanzkreis, Bilanzierungsgebiet in 55071/55072) ist
            // eine Eingabe — bisher lief das Feld „automatisch" und „CCI+Z19'" blieb ohne
            // Wert (Fachaudit 21.12.2026, M-04).
            if (codes7037 === 0) return { regel, e, k: k7037, typ: 'text' };
            return { regel, e, k: mehrere ? k7037 : -1, typ: mehrere ? 'select' : 'info' };
        }
        return null;
    }

    // ---- Formular-Aufbau ---------------------------------------------------
    const esc = s => global.EdiGrund.esc(s);

    // AHB-Ausdruck eines Feldes aus der Meta (Gruppe · Segment · Datenelement) -
    // daran hängt die Bedingungs-Hilfe ihr Fragezeichen-Symbol (.expr-Span).
    function exprText(eintrag) {
        if (!eintrag.e) return '';
        const inst = eintrag.e.inst;
        const teile = [];
        if (inst.sgExpr && inst.sgExpr !== inst.expr && /\[|[∧∨⊻⊕]/.test(inst.sgExpr))
            teile.push(`${inst.sg || 'SG'}: ${inst.sgExpr}`);
        if (inst.expr && inst.expr.trim() !== 'Muss') teile.push(inst.expr.trim());
        const deE = eintrag.k >= 0 ? inst.des[eintrag.k] : null;
        if (deE && deE.expr && /\[|[∧∨⊻⊕]/.test(deE.expr)) teile.push(deE.expr.trim());
        // Zusätzlich am Regel-Eintrag vermerkte Bedingungsnummern, deren Klartext
        // sonst unerreichbar bliebe.
        (eintrag.regel.bedingungen || []).forEach(nr => {
            if (teile.join(' ').indexOf('[' + nr + ']') < 0) teile.push('[' + nr + ']');
        });
        const ausdruck = eintrag.regel.ahbExpr && !teile.length ? eintrag.regel.ahbExpr : teile.join(' · ');
        return ausdruck ? ` <span class="expr">${esc(ausdruck)}</span>` : '';
    }

    function feldHtml(eintrag, domId, vorbelegung) {
        const r = eintrag.regel;
        let html = `<label for="${domId}">${esc(r.name)}${exprText(eintrag)}</label>`;
        if (eintrag.typ === 'datum') {
            html += `<span class="dtm-feld">`
                + `<input type="text" id="${domId}" value="${esc(vorbelegung || '')}" `
                + `placeholder="TT.MM.JJJJ" pattern="\\d{2}\\.\\d{2}\\.\\d{4}" `
                + `inputmode="numeric" oninput="generateEdifact()">`
                + `<button type="button" class="dtm-kalender-btn" title="Kalender öffnen" `
                + `onclick="EdiKalender('${domId}','date')">&#128197;</button>`
                + `</span>`
                + `<div class="hint dtm-utc" id="${domId}_utc"></div>`;
        } else if (eintrag.typ === 'select') {
            html += `<select id="${domId}" onchange="generateEdifact()">${eintrag.optHtml || ''}</select>`;
        } else if (eintrag.typ === 'antwort') {
            html += eintrag.antwortHtml;
        } else if (eintrag.typ === 'unh' || eintrag.typ === 'info') {
            html += `<input type="text" id="${domId}" value="${esc(vorbelegung || '')}" readonly `
                + `style="background-color:var(--readonly-bg); color:var(--readonly-text);">`;
        } else {
            let ph = '';
            if (r.id === 'LOC_Z16') ph = ' placeholder="ID der Marktlokation (11-stellig)..."';
            else if (r.id === 'LOC_Z21') ph = ' placeholder="ID der Tranche..."';
            else if (r.id === 'FTX') ph = ' placeholder="Freitext / Bemerkung (optional)..."';
            else if (r.id === 'RFF_TN') ph = ' placeholder="Vorgangsnummer aus Anfrage..."';
            else if (eintrag.typ === 'mpid') ph = ` placeholder="${esc(eintrag.platzhalter || 'MP-ID (13-stellig)...')}"`;
            else if (eintrag.platzhalter) ph = ` placeholder="${esc(eintrag.platzhalter)}"`;
            html += `<input type="text" id="${domId}" value="${esc(vorbelegung || '')}"${ph} oninput="generateEdifact()">`;
        }
        if (r.rule) html += `<div class="hint">Regelhinweis: ${esc(r.rule)}</div>`;
        return html;
    }

    // Auswahlliste aus Meta-Codes eines Datenelements.
    function optionenAusMeta(inst, k, vorgabe, leerErlaubt) {
        const codes = (inst.des[k].codes || []);
        let html = leerErlaubt ? `<option value="">– keine Angabe –</option>` : '';
        codes.forEach(c => {
            const code = Array.isArray(c) ? c[0] : c;
            const name = Array.isArray(c) && c[1] ? ` - ${c[1].slice(0, 60)}` : '';
            html += `<option value="${esc(code)}"${code === vorgabe ? ' selected' : ''}>${esc(code + name)}</option>`;
        });
        return html;
    }

    // Optionsliste der Antwortcode-Auswahl: Code und zugehörige EBD-Nummer als Paar
    // im Optionswert - derselbe Code kann in mehreren EBD einer Prüf-ID vorkommen.
    function baueAntwortOptionen(a) {
        let html = '', vorgabeCode = '', vorgabePaar = '';
        const paare = [];
        a.optionen.forEach(o => {
            const code = o.code || String(o.v).split(':')[0];
            const ebd = o.ebd || String(o.v).split(':')[1] || '';
            const paar = ebd ? `${code}:${ebd}` : code;
            const gewaehlt = (o.v === a.vorgabe || code === a.vorgabe);
            if (gewaehlt) { vorgabeCode = code; vorgabePaar = paar; }
            paare.push(paar);
            html += `<option value="${esc(paar)}"${gewaehlt ? ' selected' : ''}>${esc(o.t)}</option>`;
        });
        return { html, vorgabeCode, vorgabePaar, paare };
    }

    // Antwortcode-Auswahl bei geändertem Geschäftsvorfall nachführen: Welche Codes
    // ein Entscheidungsbaum erreichen kann, hängt z. B. an der gemeldeten
    // Lokationsart (STS+7-Ergänzung). Der Kontext wird über die Engine gelesen
    // (die Sicht-Zuordnung muss dafür bereits gesetzt sein).
    function aktualisiereAntwortAuswahl() {
        const f = Z.felder.find(x => x.typ === 'antwort');
        if (!f) return;
        const kennung = JSON.stringify(global.AhbFormEngine.ebdKontext());
        if (kennung === Z.letzterEbdKontext) return;
        Z.letzterEbdKontext = kennung;
        const a = antwortAuswahl(Z.prufId, f.e);
        const sel = $(f.domId);
        if (!a || !sel) return;
        const alt = String(sel.value);
        const gebaut = baueAntwortOptionen(a);
        sel.innerHTML = gebaut.html;
        sel.value = gebaut.paare.indexOf(alt) >= 0 ? alt : gebaut.vorgabePaar;
    }

    // Antwortcode-Auswahl (EBD) - dieselbe Quelle wie Engine und Vollformular.
    function antwortAuswahl(prufId, e) {
        const A = global.EdiAntwortcodes || (typeof EdiAntwortcodes !== 'undefined' ? EdiAntwortcodes : null);
        const meta = (typeof prozessMeta !== 'undefined') ? prozessMeta[prufId] : null;
        if (!A || !meta || meta.art === 'anfrage') return null;
        let ebds = deCodes(e.inst, '1131').filter(c => /^(E|S|G|GS)_\d{3,4}$/.test(c));
        if (!ebds.length && meta.ebd) ebds = [meta.ebd];
        const cluster = meta.antwortcluster === 'ablehnung' ? 'Ablehnung'
            : (meta.antwortcluster === 'zustimmung' ? 'Zustimmung' : '');
        // Formatstand wie überall in der Maske (formatConfig, sonst EdiStand). Bisher
        // stand hier fmt().stand — das setzt _format.js nicht; die Antwortcode-Auswahl
        // fiel dann auf ihre eigene Standermittlung zurück (EdiStand, sonst Seitenpfad,
        // sonst den ERSTEN Stand der Daten) — im Browser richtig, aber nur zufällig.
        const stand = standAktuell();
        const kontext = global.AhbFormEngine.ebdKontext();
        const d9013 = (e.inst.des || []).find(d => d.de === '9013' && (d.pos || 0) < 3);
        const a = A.auswahl(ebds, cluster, meta.antwortcode, stand, kontext, {
            regeln: A.regelnAus(d9013 && d9013.expr, global.EdiBedingungen),
            kategorie: deCodes(e.inst, '9015')[0] || '', status: ''
        });
        return (a && a.optionen.length) ? a : null;
    }

    // ---- stille Vorbelegungen (versteckte Felder) --------------------------
    // Werte, die die Maske nicht als Eingabefeld zeigt, aber laut AHB/Prozesswissen
    // in der Nachricht stehen (Transaktionsgrund ohne eigenes Feld, Zeitraum-IDs,
    // Nutzdaten-Objektwerte, EBD-Nummer der Antwort). Sie werden als versteckte
    // Eingaben gerendert und der Engine über die Alias-Zuordnung gemeldet.
    function stillHtml(domId, wert) {
        return `<input type="hidden" id="${domId}" value="${esc(wert)}">`;
    }

    // ---- Nutzdaten (SG8/SG10, Objektdaten) ---------------------------------
    // Datenquelle wie bisher: rule.nutzdaten der Prüf-ID, sonst - für Anfragen -
    // der zentrale Objekt-Katalog je Transaktionsgrund. Gefiltert wird gegen die
    // Meta (nur AHB-geführte Objektcodes/Merkmale/Werte, Muster E3).
    function nutzGruppenFuer(prufId, regeln, meta) {
        const pm = (typeof prozessMeta !== 'undefined' && prozessMeta[prufId]) ? prozessMeta[prufId] : {};
        let gruppen = Array.isArray(regeln.nutzdaten) ? regeln.nutzdaten : null;
        if (!gruppen && pm.art === 'anfrage' && typeof nutzdatenKatalog !== 'undefined')
            gruppen = nutzdatenKatalog[pm.transaktionsgrund] || null;
        return gruppen || null;
    }

    // ---- Formular rendern --------------------------------------------------
    // Feste Vorbelegung eines kuratierten Feldes je Feld-ID bzw. Feldtyp (aus renderForm).
    function vorbelegungFuer(r, eintrag, pm, dar, heute) {
        if (r.id === 'UNH') return `Referenz: ${dar} | ${fmt().unhKennung}`;
        else if (r.id === 'BGM') return dar;
        // MP-IDs werden NICHT mehr vorbelegt: Test-Empfangssysteme prüfen auf
        // angelegte Marktpartnercodes (sonst negative CONTRL, Code 23) — hier
        // gehören die echten Test-MP-IDs hinein. Der Platzhalter zeigt das
        // sparten-/AHB-gerechte Beispiel (E6-Logik) nur noch als Hinweis.
        else if (r.id === 'IDE') return vorgangsNummer(dar, 1);
        else if (r.id === 'DTM_137') return heute;
        else if (r.id === 'RFF_TN') return 'REF' + Math.floor(100000 + Math.random() * 900000);
        else if (r.id === 'FTX' && pm.art === 'ablehnung') return 'Ablehnung - Begruendung (Beispiel)';
        else if (eintrag.typ === 'info') return `${r.name.split(':')[0]} (automatisch)`;
        return '';
    }

    // Vorgabewert eines Auswahlfeldes (Transaktionsgrund, Ergänzung, Qualität des
    // Verwendungszeitraums) (aus renderForm).
    function selectVorgabe(eintrag, pm, regeln) {
        if (eintrag.sts7Art === '_grund') return pm.transaktionsgrund || '';
        else if (eintrag.sts7Art === '') {
            const codes = (eintrag.e.inst.des[eintrag.k].codes || []).map(c => c[0]);
            // Trägt das Feld den Grund (einzige C556), gilt der Prozess-Grund;
            // sonst die bevorzugte Ergänzung (ZW4/ZW3/ZW5-Logik der Engine).
            return (pm.transaktionsgrund && codes.indexOf(pm.transaktionsgrund) >= 0)
                ? pm.transaktionsgrund
                : global.AhbFormEngine.bevorzugteErgaenzung(codes, regeln.bezeichnung || '');
        } else if (eintrag.k >= 0 && eintrag.e.inst.des[eintrag.k].de === '1153' && !eintrag.wdh2) {
            // Qualität des Verwendungszeitraums: Vorgabe Z49 („Gültige Daten"),
            // sonst die erste im AHB geführte Qualität. Die 2. Wiederholung
            // bleibt ohne Vorgabe — sie entsteht nur bei bewusster Eingabe.
            const codes = (eintrag.e.inst.des[eintrag.k].codes || []).map(c => c[0]);
            return codes.indexOf('Z49') >= 0 ? 'Z49' : (codes[0] || '');
        }
        return '';
    }

    // Hülle eines kuratierten Feldes mit Statusfarbe und Abhängigkeitshinweis (aus renderForm).
    function feldGruppeHtml(r, eintrag, domId, vorbelegung) {
        return `<div class="form-group status-${esc(r.status || 'Kann')}"`
            + (r.abhaengig ? ` data-abhaengig-feld="${esc(r.abhaengig.feld)}"`
                + ` data-abhaengig-code="${esc(r.abhaengig.codes.join('/'))}"`
                + ` data-abhaengig-negiert="${r.abhaengig.negiert ? '1' : '0'}"` : '')
            + `>${feldHtml(eintrag, domId, vorbelegung)}`
            + (r.abhaengig ? `<div class="hint">Gilt, wenn ${esc(r.abhaengig.feld)} den Code `
                + `<code>${esc(r.abhaengig.codes.join('/'))}</code> ${r.abhaengig.negiert ? 'nicht enthält' : 'enthält'}`
                + ` (Bedingung [${esc(r.abhaengig.bedingung || '')}]).</div>` : '')
            + `</div>`;
    }

    // Konkreten Qualifier still beitragen, wenn der AHB am Qualifier-DE mehrere Codes
    // führt (das Feld adressiert genau einen davon) (aus renderForm).
    function stillerQualifier(eintrag, domId) {
        const kQ = deIdx(eintrag.e.inst, eintrag.stillQualifier.de);
        if (kQ < 0) return '';
        const basis = eintrag.wdh2 ? `p1w2_${eintrag.e.j}` : eintrag.e.pfad;
        const qId = `still_q_${domId}`;
        Z.stille.push({ pfadKey: `${basis}_${kQ}`, domId: qId });
        return stillHtml(qId, eintrag.stillQualifier.code);
    }

    function renderForm() {
        const sel = $('prufId'), container = $('dynamicForm');
        if (!sel || !container) return;   // Seite (noch) ohne Formular-Grundgerüst
        const prufId = sel.value;
        const regeln = (typeof ahbRulesByPrufId !== 'undefined') ? ahbRulesByPrufId[prufId] : null;
        const meta = metaVon(prufId);
        container.innerHTML = '';
        Z = null;
        if (!regeln || !meta) {
            container.innerHTML = `<div class="error-box" style="display:block;">Für Prüf-ID ${esc(prufId)} `
                + `liegen keine Felddaten (pruef-ids/_regeln.js) oder keine Prüfgrundlage `
                + `(pruef-ids/_form-meta.js) vor.</div>`;
            const aus = $('edifactOutput'); if (aus) aus.value = '';
            return;
        }

        const E = global.AhbFormEngine;
        E.konfiguriere({
            formatConfig: fmt(),
            darPrefix: "EDIGEN",
            posSgRegex: /^SG([4-9]|1[0-2])$/,
            testmodus: true,
            makoDatum: true,
            ids: { ediOut: 'edifactOutput', absender: 'NAD_MS', empfaenger: 'NAD_MR' },
        });
        E.setzeSicht(null);
        E.setzeKontext(prufId, meta);
        const dar = E.neueReferenz();
        const pm = (typeof prozessMeta !== 'undefined' && prozessMeta[prufId]) ? prozessMeta[prufId] : {};
        const ip = instanzPfade(meta);

        Z = {
            prufId, meta, ip, dar,
            felder: [],          // { regel, e, k, typ, domId, wdh2 }
            stille: [],          // { pfadKey, domId, wert }
            ebdJeCode: {},       // Antwortcode -> EBD-Nummer (für die EBD-Nachführung)
            wdh2Felder: [],      // DOM-IDs der Felder der 2. Zeitraum-Wiederholung
            benutztePfade: new Set(),   // Instanz-Pfade mit Feld oder Vorbelegung
            zusatzNachPfad: {},  // pfad -> Funktion(ctx) für Zusatzsegmente (Produktpaket)
            pflichtPfade: new Set(),    // Instanz-Pfade der ergänzten Pflichtgruppen
            verlangt: new Set(),        // Instanzen, die der erzeugten Nachricht noch fehlen
            nachgeladen: new Map(),     // Pfad -> Pflichtgruppe, die erst durch Eingaben entsteht
        };

        // MP-ID-Vorbelegung je Sparte; an die Codevergabestellen des AHB gekoppelt
        // (Muster E6): Erlaubt der AHB die Sparten-Vorgabe nicht (nur 9 = GS1),
        // wird eine gültige Beispiel-GLN vorbelegt.
        const mpDefaults = {
            NAD_MS: fmt().defaultAbsender || "9900000000001",
            NAD_MR: fmt().defaultEmpfanger || "9900000000002",
        };
        [['MS', 'NAD_MS', '4012345000009'], ['MR', 'NAD_MR', '4012345000016']].forEach(([rolle, feld, gln]) => {
            const e = sucheInstanz(ip.liste, i => i.seg === 'NAD' && hatCode(i, '3035', rolle));
            if (!e) return;
            const codes = deCodes(e.inst, '3055');
            if (codes.length && codes.indexOf(codevergabeStelle(mpDefaults[feld]).nad) < 0 && codes.indexOf('9') >= 0)
                mpDefaults[feld] = gln;
        });
        Z.mpVorschlag = mpDefaults;   // Beispiel-IDs für Platzhalter und Test-Läufe

        const heute = isoZuDe(new Date().toISOString().split('T')[0]);

        let html = '';
        // Zusatzfeld DE4441 hinter dem FTX-Feld, wo der AHB es im FTX führt
        const ftxE = sucheInstanz(ip.liste, i => i.seg === 'FTX');
        const ftx4441 = ftxE ? (ftxE.inst.des || []).find(d => d.de === '4441') : null;
        const segmente = [];
        (regeln.segments || []).forEach(r => {
            segmente.push(r);
            if (r.id === 'FTX' && ftx4441)
                segmente.push({ id: 'FTX_4441', name: `${r.name.split(':')[0]}: ${ftx4441.name || 'DE4441'} (DE4441)`,
                                status: r.status, abhaengig: r.abhaengig, ahbExpr: r.ahbExpr });
        });
        segmente.forEach((r, idx) => {
            const eintrag = ordneRegelZu(r, ip, prufId);
            if (!eintrag) return;   // Feld ohne Grundlage in der Meta - nicht anbieten
            if (r.status !== 'Muss' && !r.abhaengig && strengerStatus(eintrag, ip)) {
                r = Object.assign({}, r, { status: 'Muss' });
                eintrag.regel = r;
            }
            const domId = r.id;
            eintrag.domId = domId;
            if (eintrag.typ === 'mpid')
                eintrag.platzhalter = `MP-ID ${r.id === 'NAD_MS' ? 'Absender' : 'Empfänger'}, `
                    + `13-stellig – z. B. ${mpDefaults[r.id]} ...`;

            // Vorbelegung und Optionslisten je Feldtyp
            let vorbelegung = vorbelegungFuer(r, eintrag, pm, dar, heute);

            if (eintrag.typ === 'select') {
                // Felder der 2. Zeitraum-Wiederholung sind stets optional - die
                // Wiederholung entsteht nur bei bewusster Eingabe.
                const leerErlaubt = eintrag.sts7Art === '_befristet' || eintrag.wdh2
                    || !/^Muss/.test(r.status || '');
                const vorgabe = selectVorgabe(eintrag, pm, regeln);
                eintrag.optHtml = optionenAusMeta(eintrag.e.inst, eintrag.k,
                    eintrag.sts7Art === '_befristet' ? '' : vorgabe, leerErlaubt);
            }
            if (eintrag.typ === 'antwort') {
                const a = antwortAuswahl(prufId, eintrag.e);
                if (a) {
                    const gebaut = baueAntwortOptionen(a);
                    eintrag.vorgabeCode = gebaut.vorgabeCode;
                    eintrag.antwortHtml = `<select id="${domId}" onchange="generateEdifact()">${gebaut.html}</select>`
                        + (a.hinweis ? `<div class="hint">${esc(a.hinweis)}</div>` : '');
                } else {
                    const info = pm.antwortcode ? `${pm.antwortcode}${pm.ebd ? ' (' + pm.ebd + ')' : ''}` : 'automatisch';
                    eintrag.typ = 'info';
                    vorbelegung = info;
                }
            }

            const div = feldGruppeHtml(r, eintrag, domId, vorbelegung);
            html += div;

            if (eintrag.wdh2) Z.wdh2Felder.push(domId);
            if (eintrag.e) Z.benutztePfade.add(eintrag.e.pfad);
            // Konkreten Qualifier still beitragen, wenn der AHB am Qualifier-DE
            // mehrere Codes führt (das Feld adressiert genau einen davon).
            if (eintrag.e && eintrag.stillQualifier) html += stillerQualifier(eintrag, domId);
            Z.felder.push(eintrag);
        });

        // ---- stille Vorbelegungen ergänzen ---------------------------------
        html += baueStilleVorbelegungen(prufId, regeln, meta, ip, pm, dar);
        // ---- Pflichtgruppen ohne kuratierte Felder ---------------------------
        html += bauePflichtgruppen(prufId, ip);
        // ---- Pflicht-Codes ohne Feld in genutzten Segmenten ------------------
        html += bauePflichtCodes(prufId, ip);
        html += `<div class="pflichtgruppen" id="pflichtNachgeladen" style="display:none">`
            + `<h3>Weitere Pflichtangaben zu diesen Eingaben</h3>`
            + `<div class="hint">Der AHB verlangt diese Segmentgruppen wegen der bisherigen Angaben, `
            + `zum Beispiel wegen des Transaktionsgrunds.</div></div>`;

        container.innerHTML = html;

        // Produktpaket-Block (SG8 SEQ+Z79/PIA/CCI/CAV …) nur für die Anmeldung
        // verbrauchende MaLo (55001) - eigener dynamischer Container wie bisher.
        if (prufId === '55001' && typeof renderProduktpaket === 'function') {
            const ppWrap = document.createElement('div');
            ppWrap.id = 'produktpaketContainer';
            container.appendChild(ppWrap);
            if (typeof initProduktpaketState === 'function' && !produktpaketState) initProduktpaketState();
            renderProduktpaket(ppWrap);
        }

        aktualisiereAbhaengigkeiten();
        generateEdifact();
    }

    const ZEITRAUM_DE = { SEQ: '1050', LOC: '3224' };
    // Stille Vorbelegungen als verstecktes HTML; registriert Alias-Ziele in Z.stille.
    function baueStilleVorbelegungen(prufId, regeln, meta, ip, pm, dar) {
        let html = '';
        let n = 0;
        const still = (e, k, wert) => {
            if (k < 0 || wert === undefined || wert === null || wert === '') return;
            const domId = `still_${prufId}_${n++}`;
            Z.stille.push({ pfadKey: `${e.pfad}_${k}`, domId });
            Z.benutztePfade.add(e.pfad);
            html += stillHtml(domId, wert);
        };

        // BGM-Dokumentenname (DE1001): AHB vor Prozess-Meta (Muster E7).
        const bgmE = sucheInstanz(ip.liste, i => i.seg === 'BGM');
        if (bgmE) {
            const codes = deCodes(bgmE.inst, '1001');
            if (codes.length > 1)
                still(bgmE, deIdx(bgmE.inst, '1001'), codes.indexOf(pm.bgm) >= 0 ? pm.bgm : codes[0]);
        }

        // Transaktionsgrund ohne eigenes Feld (STS+7, 1. C556 mehrcodiert).
        const stsE = sucheInstanz(ip.liste, i => i.seg === 'STS' && hatCode(i, '9015', '7'));
        if (stsE) {
            const hatGrundFeld = Z.felder.some(f => f.e === stsE && (f.sts7Art === '_grund'
                || (f.sts7Art === '' && (stsE.inst.des[f.k].codes || []).some(c => c[0] === pm.transaktionsgrund))));
            const treffer = [];
            (stsE.inst.des || []).forEach((d, k) => { if (d.de === '9013') treffer.push(k); });
            const kGrund = treffer[0];
            const belegt = Z.felder.some(f => f.e === stsE && f.k === kGrund);
            if (kGrund !== undefined && !belegt && !hatGrundFeld) {
                const codes = (stsE.inst.des[kGrund].codes || []).map(c => c[0]);
                if (codes.length > 1)
                    still(stsE, kGrund, codes.indexOf(pm.transaktionsgrund) >= 0 ? pm.transaktionsgrund : codes[0]);
            }
        }

        // Verwendungszeitraum: Zeitraum-IDs (DE1156) fortlaufend ([126]); die Antwort
        // referenziert die Zeitraum-ID in STS+E01 (DE9012). Ohne eigenes Auswahlfeld
        // entsteht die Gruppe nur, wo der AHB sie als Muss führt.
        const vzFeldDa = Z.felder.some(f => f.k >= 0 && f.e && f.e.inst.seg === 'RFF'
            && (f.e.inst.des[f.k] || {}).de === '1153' && !f.wdh2);
        const vzE = sucheInstanz(ip.liste, i => i.seg === 'RFF'
            && deCodes(i, '1153').some(c => ZEITRAUM_CODES.indexOf(c) >= 0)
            && (vzFeldDa || /^Muss\s*$/.test(i.expr || '')));
        if (vzE) {
            still(vzE, deIdx(vzE.inst, '1156'), '1');
            const stsAntwortE = sucheInstanz(ip.liste, i => i.seg === 'STS' && hatCode(i, '9015', 'E01'));
            if (stsAntwortE) still(stsAntwortE, deIdx(stsAntwortE.inst, '9012'), '1');
            // 2. Wiederholung: Zeitraum-ID 2 (nur wirksam, wenn deren Felder befüllt sind).
            const k1156 = deIdx(vzE.inst, '1156');
            if (k1156 >= 0) {
                const domId = `still_${prufId}_w2_1156`;
                Z.stille.push({ pfadKey: `p1w2_${vzE.j}_${k1156}`, domId });
                html += stillHtml(domId, '2');
            }
        }

        // Ablehnungsbegründung ohne eigenes FTX-Feld: Bei Ablehnungen verlangt der
        // AHB eine Begründung im Freitext ([23]) - Beispieltext, sofern der AHB der
        // Prüf-ID ein FTX führt (bisheriges Maskenverhalten).
        if (pm.art === 'ablehnung' && !Z.felder.some(f => f.regel.id === 'FTX')) {
            const ftxE = sucheInstanz(ip.liste, i => i.seg === 'FTX');
            if (ftxE) still(ftxE, deIdx(ftxE.inst, '4440'), 'Ablehnung - Begruendung (Beispiel)');
        }

        // Antwortcode und EBD-Nummer (DE9013/DE1131): Das Auswahlfeld trägt das Paar
        // "Code:EBD"; zwei stille Felder liefern die Einzelwerte an die Engine und
        // werden bei jeder Auswahländerung nachgeführt (siehe generateEdifact).
        const antwortFeld = Z.felder.find(f => f.typ === 'antwort');
        if (antwortFeld) {
            const codeId = `still_${prufId}_antwortcode`;
            Z.stille.push({ pfadKey: `${antwortFeld.e.pfad}_${antwortFeld.k}`, domId: codeId });
            Z.antwortCodeStillId = codeId;
            html += stillHtml(codeId, antwortFeld.vorgabeCode || pm.antwortcode || '');
            const k1131 = deIdx(antwortFeld.e.inst, '1131');
            if (k1131 >= 0 && (antwortFeld.e.inst.des[k1131].codes || []).length !== 1) {
                const domId = `still_${prufId}_ebd`;
                Z.stille.push({ pfadKey: `${antwortFeld.e.pfad}_${k1131}`, domId });
                Z.ebdStillId = domId;
                html += stillHtml(domId, pm.ebd || '');
            }
        } else if ((pm.art === 'bestaetigung' || pm.art === 'ablehnung') && pm.antwortcode) {
            // Antwortnachricht ohne Auswahlfeld: Antwortcode/EBD aus der Prozess-Meta.
            const stsAntw = sucheInstanz(ip.liste, i => i.seg === 'STS' && hatCode(i, '9015', 'E01'));
            if (stsAntw) {
                const k9013 = (stsAntw.inst.des || []).findIndex(d => d.de === '9013');
                still(stsAntw, k9013, pm.antwortcode);
                const k1131 = deIdx(stsAntw.inst, '1131');
                if (k1131 >= 0 && (stsAntw.inst.des[k1131].codes || []).length !== 1 && pm.ebd)
                    still(stsAntw, k1131, pm.ebd);
            }
        }

        // ---- Objektdaten (SG8/SG10): Vorbelegung aus Katalog/Regeln ---------
        // Nur Objektgruppen mit Datengrundlage werden erzeugt; alle übrigen
        // Instanzen der Segmentgruppen 8-12 ohne Feld und ohne Vorbelegung
        // unterdrückt die Sicht (bisheriges Maskenverhalten, Muster E3).
        const gruppen = nutzGruppenFuer(prufId, regeln, meta) || [];
        gruppen.forEach(g => {
            const seqE = sucheInstanz(ip.liste, i => i.seg === 'SEQ' && hatCode(i, '1229', g.seq));
            if (!seqE) return;   // Objektcode ohne AHB-Grundlage in dieser Prüf-ID
            Z.benutztePfade.add(seqE.pfad);
            // Instanzen der Objektgruppe: von SEQ bis zur nächsten SEQ-Instanz.
            const gr = gruppeVon(ip, seqE);
            (g.merkmale || []).forEach(mm => {
                // Zuerst in der Objektgruppe des SEQ suchen, sonst PID-weit (der
                // Katalog kennt die Gruppenzuordnung des jeweiligen AHB nicht).
                const cciE = gr.find(x => x.inst.seg === 'CCI' && hatCode(x.inst, '7037', mm.cci))
                    || sucheInstanz(ip.liste, i => i.seg === 'CCI' && hatCode(i, '7037', mm.cci));
                if (!cciE) return;
                Z.benutztePfade.add(cciE.pfad);
                if (deCodes(cciE.inst, '7037').length > 1)
                    still(cciE, deIdx(cciE.inst, '7037'), mm.cci);
                (mm.cav || []).forEach(v => {
                    const cavE = gr.find(x => x.inst.seg === 'CAV' && hatCode(x.inst, '7111', v.code))
                        || sucheInstanz(ip.liste, i => i.seg === 'CAV' && hatCode(i, '7111', v.code));
                    if (!cavE) return;
                    Z.benutztePfade.add(cavE.pfad);
                    if (deCodes(cavE.inst, '7111').length > 1)
                        still(cavE, deIdx(cavE.inst, '7111'), v.code);
                    if (v.wert === undefined) return;
                    // Zugeordnete-Marktpartner-CAV (Muster E4): MP-ID frei im DE1131,
                    // Art im DE7110 (erster AHB-Code) - sonst Wert im DE7110.
                    const k1131 = deIdx(cavE.inst, '1131');
                    const frei1131 = k1131 >= 0 && !(cavE.inst.des[k1131].codes || []).length;
                    const codes7110 = deCodes(cavE.inst, '7110');
                    const k7110 = deIdx(cavE.inst, '7110');
                    if (frei1131 && codes7110.length) {
                        still(cavE, k1131, v.wert);
                        still(cavE, k7110, codes7110[0]);
                        // Zweites DE7110 im C889 (CAV+Z91 „Grundlage der Zuordnung" Z19/Z20,
                        // MIG S2.2): als Muss mit eigener Codeliste ebenfalls vorbelegt.
                        cavE.inst.des.forEach((d, k) => {
                            if (k > k7110 && d.de === '7110' && /^[XM]\b/.test(d.expr || '') && (d.codes || []).length)
                                still(cavE, k, d.codes[0][0]);
                        });
                    } else if (k7110 >= 0) {
                        still(cavE, k7110, v.wert);
                    } else if (frei1131) {
                        // Der AHB führt den Wert im DE1131 (z. B. MP-ID) - dorthin,
                        // nicht blind in die 4. Komponente (Korrektur nach Meta).
                        still(cavE, k1131, v.wert);
                    }
                });
            });
        });

        // Produktpaket (55001): Block nach dem SG6-Bereich einspeisen (RFF+Z60
        // informativ zur 1. Produktpaket-ID, dann die SG8/SG10-Segmente des Blocks).
        if (prufId === '55001' && typeof buildProduktpaketSegments === 'function') {
            const z13E = sucheInstanz(ip.liste, i => i.seg === 'RFF' && hatCode(i, '1153', 'Z13'));
            const letzte = ip.liste[ip.liste.length - 1];
            const rffZ60 = ctx => {
                const st = (typeof produktpaketState !== 'undefined') ? produktpaketState : null;
                if (st && st.pakete && st.pakete.length > 0)
                    ctx.seg.push(`RFF+Z60:${global.AhbFormEngine.edi(String(st.pakete[0].paketId))}'`);
            };
            const ppBlock = ctx => { buildProduktpaketSegments().forEach(s => ctx.seg.push(s)); };
            // RFF+Z60 nur, wo der AHB der Prüf-ID es führt (UTILMD Strom: 55002, 55078,
            // 55602, 55603) — in 55001 steht das Paket allein in SEQ+Z79/ZH0 (Fachaudit
            // 21.12.2026, M-06).
            const z60E = sucheInstanz(ip.liste, i => i.seg === 'RFF' && hatCode(i, '1153', 'Z60'));
            if (z13E && z60E) Z.zusatzNachPfad[z13E.pfad] = rffZ60;
            if (letzte) {
                const vorher = Z.zusatzNachPfad[letzte.pfad];
                Z.zusatzNachPfad[letzte.pfad] = ctx => { if (vorher) vorher(ctx); ppBlock(ctx); };
            }
        }

        // Zeitraum-ID der genutzten Segmente (SEQ DE1050 „X [22]", LOC DE3224): der erste
        // Verwendungszeitraum, RFF+Z49::1. Ohne sie fehlt laut AHB eine Pflichtangabe.
        ip.liste.filter(e => Z.benutztePfade.has(e.pfad)).forEach(e => {
            const k = deIdx(e.inst, ZEITRAUM_DE[e.inst.seg]);
            if (k >= 0 && !feldBelegt(e.pfad, k) && deStatus(e.inst.des[k].expr) === 'pflicht') still(e, k, '1');
        });
        return html;
    }

    // ---- Pflichtgruppen ohne kuratierte Felder -------------------------------
    // Die Feldauswahl (_regeln.js, Nutzdaten-Katalog) deckt die Objektgruppen SG8–SG12
    // nicht vollständig ab. Instanzen dieser Gruppen ohne Feld unterdrückt die Sicht —
    // bisher auch dann, wenn der AHB die Gruppe als unbedingtes „Muss" führt (z. B.
    // 55001 SG12 NAD+Z09 „Kunde des Lieferanten", 55017 SG9 QTY+Z09). Die Nachricht
    // war dann laut AHB unvollständig, ohne dass die Maske etwas meldete.
    // Hier entstehen für jede solche Gruppe Eingabefelder direkt aus der Formular-Meta:
    //   - Gruppe: SG8–SG12, Gruppenstatus unbedingt „Muss", Elterngruppe vorhanden
    //     (SG4 immer; SG9–SG11 nur unter einer vorhandenen bzw. ergänzten SG8).
    //   - Segmente: die Muss-Segmente der Gruppe; bedingte Muss-Segmente als optionale
    //     Felder. Datenelemente mit genau einem AHB-Code setzt die Engine selbst.
    //   - Pflicht ist ein Datenelement mit „X"/„M"/„Muss" ohne Bedingung — Format-
    //     und Hinweisnummern [500]–[999] zählen nicht als Bedingung.
    // Bedingte Gruppen („Muss [n]") bleiben außen vor; fehlen sie bei erfüllter
    // Bedingung, ergänzt sie generateEdifact nach dem Validator-Abgleich (ergaenzeGruppen).
    const EBENE_ERSATZ = { SG4: 1, SG5: 2, SG6: 2, SG8: 2, SG9: 3, SG10: 3, SG11: 3, SG12: 2, SG13: 3 };
    function migFormatAktuell() {
        const mf = global.migFormate || (typeof migFormate !== 'undefined' ? migFormate : null);
        const key = String(fmt().sparte || '').toUpperCase() === 'GAS' ? 'UTILMD_GAS' : 'UTILMD_STROM';
        return ((mf || {})[standAktuell()] || {})[key] || null;
    }
    // Formatstand der Seite: aus der Formatkonfiguration, sonst aus EdiStand
    // (URL-Parameter bzw. Kalender-Zuständigkeit, siehe _engine/stand.js).
    function standAktuell() {
        if (fmt().stand) return fmt().stand;
        const S = global.EdiStand || (typeof EdiStand !== 'undefined' ? EdiStand : null);
        return (S && typeof S.aktiv === 'function') ? S.aktiv() : '';
    }
    function gruppenEbene(sg) {
        const g = (migFormatAktuell() || {}).gruppen;
        if (g && g[sg]) return g[sg].ebene;
        return EBENE_ERSATZ[sg] || 0;
    }
    // Auch „Muss [2061]“ (genau einmal je Vorgang) und „Muss [567]“ (nur Hinweis) sind
    // unbedingt — dieselbe Auslegung wie im Validator (Fachaudit 3, F3-01/F3-02).
    function hartesMuss(expr) {
        if (String(expr == null ? '' : expr).split('/').some(s => /^\s*Muss\s*$/.test(s))) return true;
        const V = global.AhbValidator || (typeof AhbValidator !== 'undefined' ? AhbValidator : null);
        return !!V && V.istUnbedingtesMuss(expr, global.EdiBedingungen);
    }
    // Datenelement-Ausdruck: 'pflicht' | 'bedingt' | null (Soll/Kann/nicht benutzt)
    function deStatus(expr) {
        const s = String(expr == null ? '' : expr).replace(/\[\d+P\d+\.\.\d+\]/g, '').trim();
        if (!/^(X|M|Muss)\b/.test(s)) return null;
        const nrn = (s.match(/\[(\d+)\]/g) || []).map(x => Number(x.slice(1, -1)));
        // „X [22]" („Es ist die Zeitraum-ID … einzutragen") sagt nur, was dort steht: Pflicht
        const text = n => ((global.EdiBedingungen || {})[n] || {}).text || '';
        if (nrn.every(n => (n >= 500 && n < 1000) || global.EdiGrund.nurInhalt(n, text(n)))) return 'pflicht';
        // „X (A) ⊻ (B)": genau eine Alternative trifft zu — der Wert selbst ist in jedem
        // Fall anzugeben (55035 QTY „Zuschlag oder Abschlag": Menge, Audit G2).
        if (/⊻/.test(s)) return 'pflicht';
        // „M [268]" (PLZ): Pflicht, wenn das Land eine PLZ führt — wird am Feld gegen den
        // Ländercode geprüft (Audit G3).
        if (/^M\s*\[268\]/.test(s)) return 'plz';
        return 'bedingt';
    }
    // Länder ohne Postleitzahl laut Codeliste (Bedingung [268])
    function ohnePlz() {
        const cl = global.codelisten || (typeof codelisten !== 'undefined' ? codelisten : null);
        return ((cl && cl.laendercodes && cl.laendercodes.ohnePlz) || ['MD', 'ME', 'MK']);
    }
    // Wahrscheinlichster Status eines kuratierten Feldes: Gehört es zu einer
    // unbedingten Muss-Gruppe (SG5–SG12) und ist das Datenelement dort Pflicht, gilt
    // „Muss", auch wenn _regeln.js eine andere AHB-Instanz mit „Soll" sah (55070
    // LOC+Z15: Liste „Muss", Vorgang „Soll [2075]", Audit G2).
    function strengerStatus(eintrag, ip) {
        const e = eintrag.e;
        if (!e || eintrag.k == null || eintrag.k < 0) return false;
        const inst = e.inst;
        if (!/^SG([5-9]|1[0-2])$/.test(inst.sg || '')) return false;
        const L = ip.liste, idx = L.indexOf(e);
        let oeffner = inst.sgExpr ? e : null;
        for (let x = idx - 1; !oeffner && x >= 0; x--)
            if (L[x].inst.sg === inst.sg && L[x].inst.sgExpr) oeffner = L[x];
        if (!oeffner || !hartesMuss(oeffner.inst.sgExpr)) return false;
        if (oeffner.inst.expr && !hartesMuss(oeffner.inst.expr)) return false;
        if (inst !== oeffner.inst && !hartesMuss(inst.expr)) return false;
        // Elterngruppe einer Ebene-3-Gruppe (SEQ) muss selbst unbedingt sein
        if (gruppenEbene(inst.sg) >= 3) {
            const oi = L.indexOf(oeffner);
            let eltern = null;
            for (let x = oi - 1; !eltern && x >= 0; x--)
                if (L[x].inst.sgExpr && gruppenEbene(L[x].inst.sg) === gruppenEbene(inst.sg) - 1) eltern = L[x];
            if (!eltern || !hartesMuss(eltern.inst.sgExpr) || (eltern.inst.expr && !hartesMuss(eltern.inst.expr))) return false;
        }
        const d = (inst.des || [])[eintrag.k];
        return !!d && deStatus(d.expr) === 'pflicht';
    }
    const QUAL_DE_MASKE = ['1229', '3035', '7059', '6063', '3227', '1153', '2005', '7111', '7037', '3139'];
    function qualifierVon(inst) {
        for (const de of QUAL_DE_MASKE) {
            const c = deCodes(inst, de);
            if (c.length === 1) return c[0];
        }
        return '';
    }
    // Hat das Segment ein Pflicht-Datenelement, das die Engine nicht selbst füllt?
    function brauchtEingabe(inst) {
        return (inst.des || []).some(d => (d.codes || []).length !== 1 && deStatus(d.expr) === 'pflicht');
    }
    function bauePflichtgruppen(prufId, ip) {
        const L = ip.liste;
        const offen = [];        // je Ebene: { aktiv } der zuletzt eröffneten Gruppe
        const ergaenzt = new Set();
        let html = '';
        L.forEach((e, idx) => {
            const inst = e.inst;
            if (!inst.sg || !inst.sgExpr) return;          // nur Gruppenöffner
            const sg = inst.sg, eb = gruppenEbene(sg);
            if (!eb) return;
            const unterdrueckbar = /^SG(8|9|1[0-2])$/.test(sg);
            // SG5/SG6 erzeugt die Engine stets selbst — ohne Feld aber ohne Objekt-ID
            // (z. B. SG5 LOC+Z15 MaBiS-Zählpunkt). Auch dort Felder ergänzen.
            const ergaenzbar = unterdrueckbar || /^SG[56]$/.test(sg);
            const elternAktiv = eb === 1 ? true : !!(offen[eb - 1] && offen[eb - 1].aktiv);
            // Produktpaket 55001: SEQ+Z79/ZH0 samt Untergruppen liefert der eigene Block.
            const ausPaket = prufId === '55001' && inst.seg === 'SEQ'
                && ['Z79', 'ZH0'].some(c => hatCode(inst, '1229', c));
            let aktiv = !unterdrueckbar || Z.benutztePfade.has(e.pfad);
            if (ausPaket) aktiv = false;
            else if (ergaenzbar && !Z.benutztePfade.has(e.pfad) && elternAktiv
                     && hartesMuss(inst.sgExpr) && (!inst.expr || hartesMuss(inst.expr))
                     && !(inst.schalter && inst.schalter.length)
                     && (unterdrueckbar || brauchtEingabe(inst))) {
                html += pflichtgruppeHtml(L, idx);
                ergaenzt.add(e.pfad);
                aktiv = true;
            }
            offen[eb] = { aktiv };
            offen.length = eb + 1;
        });
        if (!ergaenzt.size) return '';
        return `<div class="pflichtgruppen">`
            + `<h3>Weitere Pflichtangaben laut AHB</h3>`
            + `<div class="hint">Diese Segmentgruppen führt der AHB der Prüf-ID ${esc(prufId)} als „Muss". `
            + `Ohne die Angaben ist die Nachricht unvollständig; Speichern ist erst danach möglich.</div>`
            + html + `</div>`;
    }
    // Unbedingte Code-Datenelemente mit Auswahl (mehrere Codes) in Segmenten, die die
    // Nachricht ohnehin enthält, aber ohne kuratiertes Feld: Auswahlfeld mit dem ersten
    // Code als Vorgabe. Bisher entstand z. B. in UTILMD Gas 44001/44016 „IMD++Z36'" ohne
    // die Identifikationslogik DE7009 (Z12/Z13, laut AHB „X") — Fachaudit 2, F2-04.
    function bauePflichtCodes(prufId, ip) {
        let html = '';
        const still = new Set(Z.stille.map(x => x.pfadKey));
        ip.liste.forEach(e => {
            const inst = e.inst;
            if (Z.pflichtPfade.has(e.pfad) || inst.seg === 'STS') return;
            const genutzt = Z.benutztePfade.has(e.pfad)
                || (hartesMuss(inst.expr) && (!inst.sg || inst.sg === 'SG4') && !(inst.schalter && inst.schalter.length));
            if (!genutzt) return;
            (inst.des || []).forEach((d, k) => {
                if (k === 0 || (d.codes || []).length < 2) return;   // Qualifier bleibt beim Segment
                if (deStatus(d.expr) !== 'pflicht') return;
                if (feldBelegt(e.pfad, k) || still.has(`${e.pfad}_${k}`)) return;
                if ((d.codes || []).some(c => deStatus(c[2]) !== 'pflicht')) return;   // bedingte Codes: Auswahl bleibt beim Bearbeiter
                const domId = `pc_${e.pfad}_${k}`;
                const q = qualifierVon(inst);
                const eintrag = {
                    regel: { id: domId, name: `${inst.sg ? inst.sg + ' ' : ''}${inst.seg}${q ? '+' + q : ''}: ${d.name}`, status: 'Muss' },
                    e, k, domId, typ: 'select', pflichtgruppe: true,
                };
                const erster = Array.isArray(d.codes[0]) ? d.codes[0][0] : d.codes[0];
                eintrag.optHtml = optionenAusMeta(inst, k, erster, false);
                html += `<div class="form-group status-Muss">` + feldHtml(eintrag, domId, '') + `</div>`;
                Z.felder.push(eintrag);
                Z.benutztePfade.add(e.pfad);
            });
        });
        if (!html) return '';
        return `<div class="pflichtgruppen"><h3>Weitere Pflichtcodes laut AHB</h3>` + html + `</div>`;
    }
    // Gibt es für Instanz-Pfad + Datenelement-Index schon ein Feld (kuratiert)?
    function feldBelegt(pfad, k) {
        return Z.felder.some(f => f.e && f.e.pfad === pfad && f.k === k && !f.wdh2);
    }
    // Felder einer Pflichtgruppe: Öffner und die folgenden Segmente derselben Gruppe.
    // `gruppe`: nur bei nachgeladenen Gruppen, siehe ergaenzeGruppen.
    function pflichtgruppeHtml(L, start, gruppe) {
        const oeffner = L[start];
        const sg = oeffner.inst.sg;
        const glieder = [oeffner];
        for (let x = start + 1; !(gruppe && gruppe.einzeln) && x < L.length && L[x].inst.sg === sg && !L[x].inst.sgExpr; x++) glieder.push(L[x]);
        const qO = qualifierVon(oeffner.inst);
        let html = `<div class="pflichtgruppe"${gruppe ? ` id="${gruppe.domId}"` : ''}><h4>${sg ? esc(sg) + ' ' : ''}${esc(oeffner.inst.seg)}${qO ? '+' + esc(qO) : ''}`
            + `${oeffner.inst.section ? ' – ' + esc(oeffner.inst.section) : ''}</h4>`;
        glieder.forEach((g, gi) => {
            const inst = g.inst;
            const segHart = gi === 0 || hartesMuss(inst.expr);
            const segBedingt = !segHart && /^\s*Muss\b/.test(inst.expr || '');
            if (!segHart && !segBedingt) return;           // Soll/Kann: nicht anbieten
            const q = qualifierVon(inst);
            let felder = 0;
            (inst.des || []).forEach((d, k) => {
                const codes = d.codes || [];
                if (codes.length === 1) return;              // setzt die Engine selbst
                // zweites DE7110 der CAV „Vor- und Nachkommastellen": ein Feld „8:3"
                if (global.AhbFormEngine.zweitesCavFeld && global.AhbFormEngine.zweitesCavFeld(inst, d)) return;
                // Bedient schon ein kuratiertes Feld genau dieses Datenelement (z. B.
                // RFF+Z31 in 55043, das kuratiert unter dem Vorgang steht, im AHB aber
                // zur SG8-Gruppe gehört), kein zweites Feld: Im Alias gewönne sonst das
                // leere Pflichtgruppen-Feld, die Eingabe im kuratierten Feld ginge verloren
                // (Audit W1, 07.12.2026).
                if (feldBelegt(g.pfad, k)) { felder++; return; }
                const st = deStatus(d.expr);
                if (!st) return;
                const plzAbhaengig = segHart && st === 'plz';
                const pflicht = segHart && (st === 'pflicht' || plzAbhaengig);
                const domId = `pg_${g.pfad}_${k}`;
                const istDatum = inst.seg === 'DTM' && d.de === '2380';
                const eintrag = {
                    regel: { id: domId, name: `${inst.sg ? inst.sg + ' ' : ''}${inst.seg}${q ? '+' + q : ''}: ${d.name}`
                                 + (plzAbhaengig ? ' (Pflicht bei Ländern mit PLZ, [268])' : ''),
                             status: pflicht ? 'Muss' : 'Kann' },
                    e: g, k, domId,
                    typ: istDatum ? 'datum' : (codes.length > 1 ? 'select' : 'text'),
                    q: istDatum ? q : undefined,
                    pflichtgruppe: true, gruppe,
                    segBedingt,
                    // PLZ [268]: Pflicht je nach Ländercode im Feld DE3207 desselben NAD
                    plzLandFeld: plzAbhaengig
                        ? `pg_${g.pfad}_${(inst.des || []).findIndex(x => x.de === '3207')}` : undefined,
                };
                // Platzhalter mit dem MIG-Format (z. B. „an..35"); Ländercode mit DE vorbelegt.
                const migF = ((migFormatAktuell() || {}).felder || {})[`${inst.seg} ${d.de}`];
                if (eintrag.typ === 'text' && migF && migF.fmt) eintrag.platzhalter = `Format ${migF.fmt}`;
                if (global.AhbFormEngine.zweiWerteCav && global.AhbFormEngine.zweiWerteCav(inst) && d.de === '7110')
                    eintrag.platzhalter = 'Vorkomma:Nachkomma, z. B. 8:3';
                // DE1050: erster Zeitraum (RFF+Z49::1) bzw. erstes Produktpaket
                const vorbelegung = eintrag.typ !== 'text' ? '' : d.de === '3207' ? 'DE'
                    : ZEITRAUM_DE[inst.seg] === d.de ? '1' : '';
                if (eintrag.typ === 'select') {
                    const erster = Array.isArray(codes[0]) ? codes[0][0] : codes[0];
                    eintrag.optHtml = optionenAusMeta(inst, k, pflicht ? erster : '', !pflicht);
                }
                html += `<div class="form-group status-${pflicht ? 'Muss' : 'Kann'}">`
                    + feldHtml(eintrag, domId, vorbelegung) + `</div>`;
                Z.felder.push(eintrag);
                felder++;
            });
            // Unbedingte Segmente entstehen auch ohne Feld (nur feste Codes, z. B.
            // SEQ+Z75); bedingte nur, wenn es etwas einzugeben gibt.
            if (segHart || felder) {
                Z.benutztePfade.add(g.pfad); Z.pflichtPfade.add(g.pfad);
                if (gruppe) gruppe.pfade.push(g.pfad);
            }
        });
        return html + `</div>`;
    }
    // Pflichtgruppen, die erst durch die Eingaben entstehen (SEQ+Z01 „Muss [480]“ beim
    // Transaktionsgrund ZW4, SG10 zu einer solchen SEQ …): Der Validator nennt die fehlenden
    // Gruppen und einzelnen Segmente (DTM+157 im Kopf einer Liste), hier bekommen sie Felder. Einmal angelegte Felder behalten ihren Wert und werden
    // nur ausgeblendet, wenn die Gruppe wieder entfällt (Fachaudit 3, F3-01).
    // Rückgabe: Kam etwas hinzu? Dann ist die Nachricht neu zu erzeugen.
    function ergaenzeGruppen(fehlende) {
        let neu = false;
        fehlende.forEach(({ inst, gruppe }) => {
            const idx = Z.ip.liste.findIndex(e => e.inst === inst);
            if (idx < 0) return;
            const pfad = Z.ip.liste[idx].pfad;
            let g = Z.nachgeladen.get(pfad);
            if (g && g.aktiv) return;
            if (!g) {
                if (Z.benutztePfade.has(pfad)) return;       // Feld ist da, aber leer
                g = { domId: `ng_${pfad}`, pfade: [], aktiv: false, einzeln: !gruppe };
                Z.nachgeladen.set(pfad, g);
                const huelle = $('pflichtNachgeladen'), html = pflichtgruppeHtml(Z.ip.liste, idx, g);
                if (huelle) huelle.insertAdjacentHTML('beforeend', html);
            }
            g.aktiv = neu = true;
        });
        return neu;
    }
    function zeigeNachgeladene() {
        const huelle = $('pflichtNachgeladen');
        if (!huelle) return;
        let sichtbar = false;
        Z.nachgeladen.forEach(g => {
            const el = $(g.domId);
            if (el) el.style.display = g.aktiv ? '' : 'none';
            sichtbar = sichtbar || g.aktiv;
        });
        huelle.style.display = sichtbar ? '' : 'none';
    }

    // Instanzen der Objektgruppe eines SEQ (bis zur nächsten SEQ-Instanz).
    function gruppeVon(ip, seqE) {
        const alle = ip.liste;
        const start = alle.indexOf(seqE);
        const gr = [];
        for (let x = start + 1; x < alle.length; x++) {
            if (alle[x].inst.seg === 'SEQ') break;
            gr.push(alle[x]);
        }
        return gr;
    }

    // ---- Abhängige Formularblöcke (AHB-Bedingungen der Feldauswahl) --------
    function abhaengigkeitErfuellt(feld, codes, negiert) {
        const el = $(feld);
        let werte = [];
        if (el) {
            werte = el.multiple
                ? Array.from(el.selectedOptions).map(o => o.value)
                : (el.value ? [el.value] : []);
        }
        const vorhanden = werte.some(v => codes.includes(String(v).split(':')[0]));
        return negiert ? !vorhanden : vorhanden;
    }
    function aktualisiereAbhaengigkeiten() {
        if (typeof document.querySelectorAll !== 'function') return;
        document.querySelectorAll('#dynamicForm [data-abhaengig-feld]').forEach(block => {
            const aktiv = abhaengigkeitErfuellt(
                block.dataset.abhaengigFeld,
                block.dataset.abhaengigCode.split('/'),
                block.dataset.abhaengigNegiert === "1");
            block.style.display = aktiv ? '' : 'none';
            block.dataset.abhaengigAktiv = aktiv ? '1' : '0';
        });
        // Antwort zur gesamten Liste: Felder des Vorgangs ausblenden
        const ohneVorgang = !!nurListe();
        Z.felder.forEach(f => {
            const el = f.e && f.typ !== 'antwort' && $(f.domId), block = el && el.closest && el.closest('.form-group');
            if (block && !block.dataset.abhaengigFeld && imVorgang(f.e.pfad)) block.style.display = ohneVorgang ? 'none' : '';
        });
    }
    // Antwort „der gesamten Liste“: Die Nachricht nennt dann keinen Vorgang (IDE+24), der Antwortcode steht bei der Liste.
    function nurListe() {
        const f = Z.felder.find(x => x.typ === 'antwort' && x.listenE), el = f && $(f.domId);
        const o = el && el.selectedOptions && el.selectedOptions[0];
        return o && /^\w+ – der gesamten Liste\b/.test(o.textContent) ? f : null;
    }
    function imVorgang(pfad) {
        const L = Z.ip.liste, ab = L.findIndex(x => x.inst.seg === 'IDE' && hatCode(x.inst, '7495', '24'));
        return ab >= 0 && L.findIndex(x => x.pfad === pfad) >= ab;
    }
    function feldAktiv(f) {
        if (f.e && f.typ !== 'antwort' && imVorgang(f.e.pfad) && nurListe()) return false;
        if (f.gruppe && !f.gruppe.aktiv) return false;
        if (!f.regel.abhaengig) return true;
        const a = f.regel.abhaengig;
        return abhaengigkeitErfuellt(a.feld, a.codes, !!a.negiert);
    }

    // ---- Erzeugung ---------------------------------------------------------
    // Pfade, die die Engine nicht emittieren soll: Objektgruppen ohne Feld/Vorbelegung,
    // leere bedingte Pflichtgruppen-Segmente, Produktpaket 55001 (aus generateEdifact
    // herausgelöst, Audit CQ-04).
    function unterdrueckteSegmente(prufId, alias) {
        // Instanzen der Objektgruppen (SG8-SG12) ohne Feld und ohne Vorbelegung
        // werden nicht emittiert (bisheriges Maskenverhalten).
        const unterdrueckt = new Set();
        Z.ip.liste.forEach(e => {
            if (!/^SG(8|9|1[0-2])$/.test(e.inst.sg || '')) return;
            const benutzt = Z.benutztePfade.has(e.pfad)
                || Object.keys(alias).some(k => k.startsWith(e.pfad + '_'));
            if (!benutzt) unterdrueckt.add(e.pfad);
        });
        // Bedingte Segmente der ergänzten Pflichtgruppen (z. B. CAV „Muss [36]")
        // entstehen nur mit Eingabe — sonst setzte die Engine allein den festen
        // Qualifier ein (CAV+ZH9' ohne Wert).
        const bedingtLeer = {};
        Z.felder.forEach(f => {
            if (!f.pflichtgruppe || !f.segBedingt || !feldAktiv(f)) return;
            const el = $(f.domId);
            const belegt = !!(el && String(el.value || '').trim());
            bedingtLeer[f.e.pfad] = (bedingtLeer[f.e.pfad] !== false) && !belegt;
        });
        Object.keys(bedingtLeer).forEach(pfad => { if (bedingtLeer[pfad]) unterdrueckt.add(pfad); });
        Z.nachgeladen.forEach(g => { if (!g.aktiv) g.pfade.forEach(p => unterdrueckt.add(p)); });
        // Produktpaket 55001: Die SG8/SG10-Objektgruppen kommen aus dem eigenen
        // Block; die Meta-Instanzen dazu werden nicht zusätzlich emittiert.
        if (prufId === '55001') Z.ip.liste.forEach(e => {
            if (/^SG(8|9|1[0-2])$/.test(e.inst.sg || '') && !Z.pflichtPfade.has(e.pfad))
                unterdrueckt.add(e.pfad);
        });
        return unterdrueckt;
    }

    // Harte Fachregeln der Maske (aus generateEdifact herausgelöst, Audit CQ-04).
    function maskenRegelBefunde(prufId) {
        // Zusätzliche harte Fachregeln der Maske (unverändert aus der bisherigen
        // Prüf-Logik; sie warnen, die Testnachricht bleibt erzeugt):
        const fehler = [];
        const feldDa = id => Z.felder.some(f => f.domId === id);
        const wert = id => { const el = $(id); return el ? el.value.trim() : ''; };
        if ((prufId === '55016' || prufId === '55017') && feldDa('DTM_93') && feldDa('DTM_471')
            && !wert('DTM_93') && !wert('DTM_471'))
            fehler.push("<b>Regel verletzt:</b> Entweder DTM+93 oder DTM+471 muss befüllt sein.");
        const pm = (typeof prozessMeta !== 'undefined' && prozessMeta[prufId]) ? prozessMeta[prufId] : {};
        if (pm.kapitel && ['8.2', '8.9', '8.6'].includes(pm.kapitel) && pm.art === 'anfrage'
            && feldDa('DTM_92') && !wert('DTM_92'))
            fehler.push("<b>Regel verletzt:</b> In diesem Anwendungsfall ist DTM+92 (Beginn zum) anzugeben.");
        const sts7 = wert('STS_7');
        if ((sts7 === 'ZW4' || sts7 === 'ZW3') && (feldDa('LOC_Z16') || feldDa('LOC_Z21'))
            && !wert('LOC_Z16') && !wert('LOC_Z21'))
            fehler.push("<b>Regel verletzt [348]:</b> Es muss die Marktlokation (LOC+Z16) oder die Tranche (LOC+Z21) angegeben werden.");
        Z.felder.forEach(f => {
            if (!/^(LOC|RFF|DTM)_/.test(f.regel.id)) return;
            if (!f.regel.abhaengig || !feldAktiv(f)) return;
            if (!/^Muss/.test(f.regel.status || '')) return;
            if (!wert(f.domId))
                fehler.push(`<b>Pflichtangabe fehlt:</b> ${esc(f.regel.name)} (Bedingung [${esc(f.regel.abhaengig.bedingung || '')}] ist erfüllt).`);
        });
        return fehler;
    }

    // Ein Durchgang: Feldwerte zuordnen und die Nachricht erzeugen.
    function erzeugeAusFeldern() {
        const E = global.AhbFormEngine;
        const prufId = Z.prufId;
        const antwortFeld = Z.felder.find(f => f.typ === 'antwort');

        // Alias-Zuordnung aufbauen: sichtbare Felder (nur aktive) + stille Werte.
        const alias = {};
        Z.felder.forEach(f => {
            // Antwort-Auswahl liefert ihre Werte über die stillen Einzelfelder.
            if (!f.e || f.k < 0 || f.typ === 'info' || f.typ === 'unh' || f.typ === 'mpid' || f.typ === 'antwort') return;
            if (!feldAktiv(f)) return;   // AHB-Bedingung nicht erfüllt: Wert gehört nicht in die Nachricht
            const basisPfad = f.wdh2 ? `p1w2_${f.e.j}` : f.e.pfad;
            alias[`${basisPfad}_${f.k}`] = f.domId;
        });
        const liste = nurListe();
        Z.stille.forEach(s => { alias[liste ? s.pfadKey.replace(liste.e.pfad + '_', liste.listenE.pfad + '_') : s.pfadKey] = s.domId; });

        const unterdrueckt = unterdrueckteSegmente(prufId, alias);
        if (liste) Z.ip.liste.forEach(x => { if (imVorgang(x.pfad)) unterdrueckt.add(x.pfad); });

        E.setzeKontext(prufId, Z.meta);
        E.setzeSicht({
            alias,
            posAktiv: Z.ip.hatPos,
            unterdrueckt,
            zeitraumWdh: () => {
                const belegt = Z.wdh2Felder.some(id => { const el = $(id); return el && el.value; });
                return belegt ? ['2'] : [];
            },
            zusatzSegmente: (inst, pfad, ctx) => {
                const fn = Z.zusatzNachPfad[pfad];
                if (fn) fn(ctx);
            },
        });

        // 2. Verwendungszeitraum ohne gewählte Qualität: Es gilt das Gegenteil der
        // ersten (Praxis der Zeitscheiben: „Keine Daten" Z53 vor / „Gültige Daten"
        // Z49 ab dem Lieferbeginn - bisherige Vorgabe der Maske).
        const q2Feld = Z.felder.find(f => f.wdh2 && f.e && f.k >= 0 && (f.e.inst.des[f.k] || {}).de === '1153');
        if (q2Feld) {
            const el2 = $(q2Feld.domId);
            const w2aktiv = Z.wdh2Felder.some(id => { const e = $(id); return e && e.value; });
            if (el2 && !el2.value && w2aktiv) {
                const q1Feld = Z.felder.find(f => !f.wdh2 && f.e && f.k >= 0 && (f.e.inst.des[f.k] || {}).de === '1153');
                const v1 = (q1Feld && $(q1Feld.domId)) ? $(q1Feld.domId).value : '';
                el2.value = v1 === 'Z49' ? 'Z53' : 'Z49';
            }
        }

        // Antwortcode-Auswahl an den Geschäftsvorfall koppeln (liest die Feldwerte
        // über die soeben gesetzte Sicht-Zuordnung), danach Code/EBD nachführen.
        aktualisiereAntwortAuswahl();
        if (antwortFeld) {
            const sel2 = $(antwortFeld.domId);
            const teile2 = sel2 ? String(sel2.value).split(':') : [];
            const codeZiel2 = Z.antwortCodeStillId ? $(Z.antwortCodeStillId) : null;
            if (codeZiel2 && teile2[0]) codeZiel2.value = teile2[0];
            const ebdZiel2 = Z.ebdStillId ? $(Z.ebdStillId) : null;
            if (ebdZiel2 && teile2[1]) ebdZiel2.value = teile2[1];
        }

        return E.generate(prufId, Z.meta);
    }

    function generateEdifact() {
        if (!Z) return;
        const E = global.AhbFormEngine;
        const prufId = Z.prufId;
        aktualisiereAbhaengigkeiten();

        // Erzeugen, prüfen, fehlende Pflichtgruppen ergänzen — bis keine mehr hinzukommt
        // (eine ergänzte SEQ kann eigene Pflichtgruppen haben).
        Z.nachgeladen.forEach(g => { g.aktiv = false; });
        let ok, pg;
        do {
            ok = erzeugeAusFeldern();
            pg = pflichtgruppenBefunde();
        } while (ergaenzeGruppen(pg.stellen));
        zeigeNachgeladene();
        Z.verlangt = new Set(pg.stellen.map(s => s.inst));

        const fehler = maskenRegelBefunde(prufId);
        // Validator-Abgleich: Fehlt der erzeugten Nachricht eine ganze Pflicht-
        // Segmentgruppe (Kennung EG-A11), wird das gemeldet und das Speichern gesperrt
        // — auch wenn die Maske für diese Gruppe (noch) keine Felder anbietet.
        // Hat die Gruppe hier ein leeres Pflichtfeld, steht sie schon unter „Pflichtangaben fehlen“.
        const leereFelder = g => Z.felder.filter(f => f.e && f.e.inst === g.inst && feldAktiv(f)
            && $(f.domId) && !String($(f.domId).value || '').trim());
        const fehlend = pg.stellen.filter(g => !leereFelder(g).some(istPflichtfeld));
        fehlend.forEach(g => fehler.push(`<b>${g.gruppe ? 'Pflichtgruppe' : 'Pflichtsegment'} fehlt:</b> ${esc(g.text)}`));
        if (fehlend.some(g => !leereFelder(g).length)) fehler.push('Bietet diese Maske dafür kein Feld an, lässt sich die Nachricht im '
            + '<a href="vollformular.html' + (/^\d{6}$/.test(standAktuell()) ? '?stand=' + standAktuell() : '')
            + '#antwort=' + encodeURIComponent(JSON.stringify({ pruefi: String(prufId) })) + '">AHB-Vollformular</a> erzeugen.');
        // Scheitert der Abgleich selbst, wird nicht still freigegeben (Audit G6):
        if (pg.fehler) fehler.push(`<b>Prüfung nicht möglich:</b> Der Abgleich auf Pflichtgruppen `
            + `ist fehlgeschlagen (${esc(pg.fehler)}). Speichern bleibt gesperrt, bis die Prüfung wieder läuft.`);
        // Optische Feldprüfung (Ampel) und Speicherfreigabe; fehlende Pflichtangaben
        // und Formatverstöße erscheinen zusätzlich als Meldung über der Vorschau.
        const bewertung = bewerteFelder(fehler);
        const meldungen = fehler.slice();
        if (bewertung.fehlend.length)
            meldungen.push('<b>Pflichtangaben fehlen:</b> ' + bewertung.fehlend.map(esc).join(' · '));
        bewertung.fehlerhaft.forEach(m => meldungen.push('<b>Format:</b> ' + esc(m)));
        if (meldungen.length) {
            const box = $('errorBox');
            if (box) {
                box.style.display = 'block';
                box.innerHTML = meldungen.join('<br>') + (box.innerHTML ? '<br>' + box.innerHTML : '');
            }
        }
        if (meldungen.length || !speicherFrei) {
            // Unvollständige Quellnachricht: keine Folgenachrichten anbieten.
            const fn = $('folgeNachrichten'); if (fn) fn.style.display = 'none';
        }

        // Zeilenumbrüche gemäß Editor-Schalter.
        const aus = $('edifactOutput');
        const lb = $('lineBreaks');
        if (aus && lb && !lb.checked) aus.value = aus.value.replace(/\n/g, '');
        // Zeitangaben unter den Datumsfeldern nachführen.
        E.aktualisiereZeitanzeige();
        return ok;
    }

    // Prüft die erzeugte Nachricht mit dem zentralen Validator (wie die Importprüfung)
    // und liefert die fehlenden Pflichtgruppen und -segmente: { stellen, fehler }.
    // Ohne Validator auf der Seite: keine Prüfung. Wirft der Validator eine Ausnahme,
    // steht sie in „fehler" (Konsole + Meldung, Speichern gesperrt — Audit G6).
    function pflichtgruppenBefunde() {
        const V = global.AhbValidator || (typeof AhbValidator !== 'undefined' ? AhbValidator : null);
        const aus = $('edifactOutput');
        if (!V || !aus || !aus.value) return { stellen: [], fehler: null };
        try {
            const stand = standAktuell();
            const ctx = {
                meta: Z.meta, pruefi: Z.prufId, stand, format: 'UTILMD',
                migFormat: migFormatAktuell() || { felder: {}, maxWdh: {} },
                codelisten: global.codelisten || {},
                condTree: global.EdiCondTree || (typeof EdiCondTree !== 'undefined' ? EdiCondTree : {}),
                bedingungen: global.EdiBedingungen || {},
            };
            const res = V.validiere(V.parse(aus.value), ctx);
            return { stellen: res.fehlendeStellen, fehler: null };
        } catch (e) {
            if (typeof console !== 'undefined' && console.error)
                console.error('[EdiGen] Pflichtgruppen-Abgleich fehlgeschlagen:', e);
            return { stellen: [], fehler: (e && e.message) || String(e) };
        }
    }

    // ---- Optische Feldprüfung (Ampel) und Speicherfreigabe ------------------
    // Grün: befüllt und formatgültig. Rot: Pflichtangabe leer (Muss bzw. Muss mit
    // erfüllter Bedingung) oder Wert verletzt das Feldformat (MIG-Format bzw.
    // bekannte ID-Formate). Neutral: optionale Angabe ohne Wert. Die Vorschau
    // entsteht weiterhin immer; SPEICHERN ist erst freigegeben, wenn keine roten
    // Felder und keine harten Fachregel-Fehler vorliegen — Test-Empfangssysteme
    // quittieren unvollständige Nachrichten sonst mit negativer CONTRL (Code 23).
    let speicherFrei = false;

    function stileEinbinden() {
        if (typeof document.createElement !== 'function' || typeof document.head === 'undefined'
            || !document.head || $('utilmdAmpelStil')) return;
        const s = document.createElement('style');
        s.id = 'utilmdAmpelStil';
        s.textContent = '.feld-ok{background-color:rgba(92,184,92,.16) !important;}'
            + '.feld-fehler{background-color:rgba(217,83,79,.20) !important;}';
        document.head.appendChild(s);
    }

    // MIG-Feldformat (Zeichenart/Länge) eines Instanzfeldes, z. B. "an..35".
    function migFormat(seg, de) {
        const alle = (typeof migFormate !== 'undefined') ? migFormate : global.migFormate;
        if (!alle) return null;
        const stand = standAktuell();
        const schluessel = (String(fmt().sparte).toUpperCase() === 'GAS') ? 'UTILMD_GAS' : 'UTILMD_STROM';
        const felder = ((alle[stand] || {})[schluessel] || {}).felder || {};
        const f = felder[`${seg} ${de}`];
        const m = f && f.fmt && /^(an|a|n)(\.\.)?(\d+)$/.exec(f.fmt);
        if (!m) return null;
        return { art: m[1], variabel: !!m[2], laenge: Number(m[3]), fmt: f.fmt };
    }

    // Formatprüfung eines befüllten Feldes; liefert null (gültig) oder die Meldung.
    function formatBefund(f, wert) {
        if (f.typ === 'mpid')
            return /^\d{13}$/.test(wert) ? null : 'MP-ID muss 13-stellig numerisch sein';
        if (f.typ === 'datum') {
            const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(wert);
            if (!m) return 'Datum im Format TT.MM.JJJJ angeben';
            const t = Number(m[1]), mo = Number(m[2]);
            return (t >= 1 && t <= 31 && mo >= 1 && mo <= 12) ? null : 'kein gültiges Datum';
        }
        if (f.regel && f.regel.id === 'LOC_Z16')
            return /^\d{11}$/.test(wert) ? null : 'Marktlokations-ID muss 11-stellig numerisch sein';
        if (f.typ === 'select' || f.typ === 'antwort') return null;
        if (f.e && f.k >= 0) {
            const mig = migFormat(f.e.inst.seg, (f.e.inst.des[f.k] || {}).de);
            if (mig) {
                if (mig.art === 'n' && !/^-?\d+([.,]\d+)?$/.test(wert))
                    return `nur numerische Angabe erlaubt (MIG: ${mig.fmt})`;
                if (wert.length > mig.laenge)
                    return `zu lang: ${wert.length} von max. ${mig.laenge} Zeichen (MIG: ${mig.fmt})`;
                if (!mig.variabel && wert.length !== mig.laenge)
                    return `Länge muss genau ${mig.laenge} Zeichen sein (MIG: ${mig.fmt})`;
            }
        }
        return null;
    }

    // Muss ohne Abhängigkeit oder Muss(-bedingt) mit erfüllter Bedingung (nur für aktive Felder)
    // oder ein Segment, das die Prüfung der erzeugten Nachricht gerade als fehlend meldet
    function istPflichtfeld(f) {
        const verlangt = !!f.e && !f.wdh2 && Z.verlangt.has(f.e.inst)
            && !!deStatus(((f.e.inst.des || [])[f.k] || {}).expr);
        const pflicht = verlangt || f.typ === 'mpid' || (/^Muss/.test(f.regel.status || '')
            && (f.regel.status === 'Muss' || !!f.regel.abhaengig));
        if (!pflicht || !f.plzLandFeld) return pflicht;
        const land = String(($(f.plzLandFeld) || {}).value || '').trim().toUpperCase();
        return !!land && ohnePlz().indexOf(land) < 0;
    }
    // Bewertet alle sichtbaren Felder, färbt sie und schaltet das Speichern.
    function bewerteFelder(fachFehler) {
        stileEinbinden();
        const fehlend = [], fehlerhaft = [];
        Z.felder.forEach(f => {
            const el = $(f.domId);
            if (!el || f.typ === 'info' || f.typ === 'unh' || !el.classList) return;
            el.classList.remove('feld-ok', 'feld-fehler');
            if ('title' in el) el.title = '';
            if (!feldAktiv(f)) return;                    // ausgeblendet: neutral
            const wert = String(el.value || '').trim();
            const pflicht = istPflichtfeld(f);
            if (!wert) {
                if (pflicht) {
                    el.classList.add('feld-fehler');
                    if ('title' in el) el.title = 'Pflichtangabe fehlt';
                    fehlend.push(f.regel ? f.regel.name : f.domId);
                }
                return;
            }
            const befund = formatBefund(f, wert);
            if (befund) {
                el.classList.add('feld-fehler');
                if ('title' in el) el.title = befund;
                fehlerhaft.push(`${f.regel ? f.regel.name : f.domId}: ${befund}`);
            } else {
                el.classList.add('feld-ok');
            }
        });
        speicherFrei = !fehlend.length && !fehlerhaft.length && !(fachFehler && fachFehler.length);
        const knopf = (typeof document.querySelector === 'function')
            ? document.querySelector('button[onclick^="downloadEdifact"]') : null;
        if (knopf) {
            knopf.disabled = !speicherFrei;
            knopf.title = speicherFrei ? ''
                : 'Speichern gesperrt: erst alle Pflichtangaben korrekt füllen (rote Felder).';
        }
        return { fehlend, fehlerhaft };
    }

    // Erzeugte Nachricht als marktkonforme Übertragungsdatei sichern
    // (_engine/nachricht-speichern.js, Allgemeine Festlegungen 2.12).
    // Gesperrt, solange Pflichtangaben fehlen oder Feldformate verletzt sind.
    function downloadEdifact() {
        if (!speicherFrei || typeof EdiSpeichern === 'undefined') return;
        EdiSpeichern.speichere('edifactOutput', 'speicherHinweis');
    }

    // Prüf-ID-Auswahl an den geladenen Formatstand koppeln: Die Seite führt die
    // Obermenge aller Stände; Prüf-IDs ohne Felddaten des aktiven Stands werden
    // entfernt, leer gewordene Kapitelgruppen ausgeblendet (Phase 3 - eine Seite,
    // Formatstand als Parameter).
    function filterePruefIdAuswahl() {
        const sel = $('prufId');
        if (!sel || typeof ahbRulesByPrufId === 'undefined') return;
        if (typeof sel.querySelectorAll !== 'function') return;   // Test-Harness ohne DOM-Baum
        sel.querySelectorAll('option').forEach(o => {
            if (o.value && !ahbRulesByPrufId[o.value]) o.remove();
        });
        sel.querySelectorAll('optgroup').forEach(g => {
            if (!g.querySelector('option')) g.remove();
        });
        if (sel.value && !ahbRulesByPrufId[sel.value]) {
            const erste = sel.querySelector('option[value]');
            if (erste) sel.value = erste.value;
        }
    }

    // ---- Prüf-ID-Auswahl: Suchfeld und umschaltbare Sortierung --------------
    // Die Auswahlliste ist nach AHB-Kapiteln gruppiert; auf Wunsch sortiert sie
    // numerisch nach Prüf-ID. Das Suchfeld filtert live nach Prüf-ID-Anfang oder
    // Stichwort (Bezeichnung/Kapitel) — der erste Treffer wird sofort gerendert.
    let AUSWAHL = null;          // [{ pid, text, gruppe }] in Kapitel-Reihenfolge
    let sortiertNachPid = false;

    function baueAuswahlWerkzeuge() {
        const sel = $('prufId');
        if (!sel || typeof sel.querySelectorAll !== 'function' || !sel.parentNode
            || typeof document.createElement !== 'function') return;   // Test-Harness ohne DOM-Baum
        if ($('prufIdSuche')) return;                                  // bereits gebaut
        AUSWAHL = [];
        Array.from(sel.children).forEach(kind => {
            if (kind.tagName === 'OPTGROUP') {
                const gruppe = kind.getAttribute('label') || '';
                kind.querySelectorAll('option').forEach(o => {
                    if (o.value) AUSWAHL.push({ pid: o.value, text: o.textContent, gruppe });
                });
            } else if (kind.tagName === 'OPTION' && kind.value) {
                AUSWAHL.push({ pid: kind.value, text: kind.textContent, gruppe: '' });
            }
        });
        const leiste = document.createElement('div');
        leiste.style.cssText = 'display:flex; gap:6px; margin-bottom:6px;';
        leiste.innerHTML =
            '<input type="text" id="prufIdSuche" placeholder="Prüf-ID oder Stichwort suchen …" '
            + 'autocomplete="off" style="flex:1 1 auto;">'
            + '<button type="button" id="prufIdSortierung" class="btn-secondary" '
            + 'title="Sortierung der Liste umschalten" style="flex:0 0 auto; white-space:nowrap;">'
            + 'Sortierung: Kapitel</button>';
        sel.parentNode.insertBefore(leiste, sel);
        $('prufIdSuche').addEventListener('input', aktualisiereAuswahlListe);
        $('prufIdSortierung').addEventListener('click', () => {
            sortiertNachPid = !sortiertNachPid;
            $('prufIdSortierung').textContent = 'Sortierung: ' + (sortiertNachPid ? 'Prüf-ID' : 'Kapitel');
            aktualisiereAuswahlListe();
        });
    }

    function aktualisiereAuswahlListe() {
        const sel = $('prufId');
        if (!sel || !AUSWAHL) return;
        const alt = sel.value;
        const filter = (($('prufIdSuche') || {}).value || '').trim().toLowerCase();
        const passt = e => !filter || e.pid.startsWith(filter)
            || e.text.toLowerCase().indexOf(filter) >= 0
            || e.gruppe.toLowerCase().indexOf(filter) >= 0;
        const treffer = AUSWAHL.filter(passt);
        let html = '';
        if (!treffer.length) {
            // Kein Treffer: Liste zeigt den Hinweis, das Formular bleibt unverändert.
            sel.innerHTML = '<option value="" disabled>– kein Treffer –</option>';
            return;
        }
        if (sortiertNachPid) {
            treffer.slice().sort((a, b) => a.pid.localeCompare(b.pid, 'de', { numeric: true }))
                .forEach(e => {
                    // Kapitelnummer (erstes Wort der Gruppe) als kompakte Einordnung anhängen.
                    const kapitel = (e.gruppe.split(' ')[0] || '').trim();
                    html += `<option value="${esc(e.pid)}">${esc(e.text)}${kapitel ? '  [' + esc(kapitel) + ']' : ''}</option>`;
                });
        } else {
            let offen = null;
            treffer.forEach(e => {
                if (e.gruppe !== offen) {
                    if (offen !== null) html += '</optgroup>';
                    if (e.gruppe) html += `<optgroup label="${esc(e.gruppe)}">`;
                    offen = e.gruppe;
                }
                html += `<option value="${esc(e.pid)}">${esc(e.text)}</option>`;
            });
            if (offen) html += '</optgroup>';
        }
        sel.innerHTML = html;
        sel.value = treffer.some(e => e.pid === alt) ? alt : treffer[0].pid;
        if (sel.value !== alt) renderForm();
    }

    // ---- Start -------------------------------------------------------------
    function startGenerator() {
        if (typeof formMeta === 'undefined' || typeof ahbRulesByPrufId === 'undefined') {
            const box = $('errorBox');
            if (box) {
                box.style.display = 'block';
                box.innerHTML = '<b>Ladefehler:</b> Die Daten unter <code>pruef-ids/</code> '
                    + '(_form-meta.js, _regeln.js) wurden nicht gefunden. Bitte die Seite mit '
                    + 'erhaltener Ordnerstruktur öffnen.';
            }
            return;
        }
        // Standabhängige Beschriftungen (z. B. Kapitelnummern der optgroups) vor dem
        // Einsammeln der Auswahlliste anwenden (Phase 3, data-stand-…-label).
        if (global.EdiStand && typeof global.EdiStand.beschrifte === 'function')
            global.EdiStand.beschrifte({});
        filterePruefIdAuswahl();
        baueAuswahlWerkzeuge();
        renderForm();
    }

    // Öffentliche Seiten-Schnittstelle (identisch zur bisherigen Maske).
    global.renderForm = renderForm;
    global.generateEdifact = generateEdifact;
    global.downloadEdifact = downloadEdifact;
    global.aktualisiereAbhaengigkeiten = aktualisiereAbhaengigkeiten;
    // Test-/Werkzeug-Schnittstelle: Beispiel-MP-IDs der aktuellen Prüf-ID
    // (sparten-/AHB-gerecht, E6-Logik) — genutzt vom Test-Harness, um wie bisher
    // vollständige Testnachrichten zu erzeugen (Golden-Regression).
    global.EdiUtilmdMaske = {
        mpVorschlaege: () => (Z && Z.mpVorschlag) ? Z.mpVorschlag : null,
        speicherFrei: () => speicherFrei,
        // Für Tests: welche Felder bedienen welches Datenelement (Instanz-Pfad + Index)
        feldListe: () => Z.felder.map(f => ({ domId: f.domId, pfad: f.e ? f.e.pfad : null, k: f.k,
            wdh2: !!f.wdh2, pflichtgruppe: !!f.pflichtgruppe })),
    };

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', startGenerator);
        } else {
            startGenerator();
        }
    }
})(typeof window !== "undefined" ? window : this);
