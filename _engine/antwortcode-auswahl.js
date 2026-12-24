// antwortcode-auswahl.js — Antwortcodes der Entscheidungsbaum-Diagramme (EBD)
// als Auswahlliste, gefiltert nach Cluster.
//
// Grundlage ist `_engine/daten/ebd-antwortcodes.js` (maschinell mit ebdamame aus der
// DOCX-Fassung des BDEW-Dokuments gelesen). Welche EBD für eine Prüf-ID gelten, sagt
// der AHB im STS DE1131 bzw. im AJT DE1082; ob eine Bestätigung oder eine Ablehnung vorliegt, sagen
// die AHB-Bedingungen am Antwortcode:
//
//     [359] Es sind nur Antwortcodes aus dem Cluster Ablehnung erlaubt
//     [360] Es sind nur Antwortcodes aus dem Cluster Zustimmung erlaubt
//
// Diese Datei wird von der zentralen Formular-Engine (`ahb-form-engine.js`) und den
// kuratierten UTILMD-Masken (`utilmd-maske.js`) gemeinsam genutzt — die Codeauswahl ist
// damit an einer Stelle geregelt.
(function (global) {
    "use strict";

    function ebdDaten(stand) {
        const alle = global.ebdAntwortcodes || (typeof ebdAntwortcodes !== 'undefined' ? ebdAntwortcodes : {});
        const gewaehlt = stand || standAusPfad();
        if (gewaehlt && alle[gewaehlt]) return alle[gewaehlt].ebds || {};
        const erste = Object.values(alle)[0] || {};
        return erste.ebds || {};
    }

    function standAusPfad() {
        // Formatstand der Seite: Stand-Modul (Phase 3, ?stand=…), sonst Seitenpfad.
        if (global.EdiStand) return global.EdiStand.aktiv();
        const pfad = (global.location && global.location.pathname) || "";
        const m = /\b(20\d{4})\b/.exec(pfad);
        return m ? m[1] : "";
    }

    // Cluster aus den AHB-Bedingungen: Der Ausdruck am Datenelement nennt die
    // Bedingungsnummer, der Bedingungstext das Cluster.
    function clusterAusBedingungen(ausdruck, bedingungstext) {
        const nummern = String(ausdruck || "").match(/\[(\d{1,4})\]/g) || [];
        const text = String(bedingungstext || "");
        for (const n of nummern) {
            const re = new RegExp("\\" + n + "[^\\[]{0,120}?Cluster\\s+(Zustimmung|Ablehnung)", "i");
            const t = re.exec(text);
            if (t) return t[1][0].toUpperCase() + t[1].slice(1).toLowerCase();
        }
        return "";
    }

    // ---- Einschränkungen der Antwortcodes durch AHB-Bedingungen --------------
    // Welche Codes eines EBD an einer Stelle stehen dürfen, sagt die Bedingung am
    // Datenelement (STS DE9013/4405, AJT DE4465) — oft abhängig vom Status daneben:
    //
    //     [359] Es sind nur Antwortcodes aus dem Cluster Ablehnung erlaubt
    //     [45]  Wenn STS+Z03+Z07 vorhanden, dann sind nur Codes aus dem EBD-Cluster "Zustimmung" möglich.
    //     [18]  Der hier angegebene Code des Prüfschritts muss im EBD dem Cluster Ablehnung zugeordnet sein
    //     [14]  A-Code aus Cluster Ablehnung auf Kopfebene
    //     [366] Bis auf den Code A30 sind alle Codes aus EBD E_0624 im Cluster Ablehnung erlaubt
    //     [99]  Wenn in diesem STS DE1131 = E_0487, dann ist nur der Code A01 möglich.
    //     [38]  Möglicher Wert: ZB4 oder ZB5
    //
    // Bis 23.12.2026 wurde nur die erste Form ausgewertet, und nur im Formular.
    const CLUSTER = "keine Änderung der Daten|Änderung der Daten|Zustimmung|Ablehnung|Abweisung|gescheitert|erfolgreich";
    const FORMEN = [
        [new RegExp(`Bis auf den Code (\\w+) sind alle Codes aus EBD (\\w+) im Cluster (${CLUSTER}) erlaubt`, "i"),
            m => ({ ausser: m[1], cluster: m[3] })],
        [/DE1131 = (\w+), dann ist nur der Code (\w+) möglich/i, m => ({ ebd: m[1], codes: [m[2]] })],
        [/Möglicher Wert:\s*(\w+(?:(?:,| oder)\s*\w+)*)/i, m => ({ codes: m[1].split(/,\s*|\s+oder\s+/) })],
        [new RegExp(`(?:Wenn STS\\+(\\w+)\\+(\\w+) vorhanden, dann sind )?nur (?:Antwortc|C)odes aus dem (?:EBD-)?Cluster "?(${CLUSTER})`, "i"),
            m => ({ kategorie: m[1] || "", status: m[2] || "", cluster: m[3] })],
        [new RegExp(`muss im EBD dem Cluster (${CLUSTER}) zugeordnet sein`, "i"), m => ({ cluster: m[1] })],
        [new RegExp(`Code aus Cluster (${CLUSTER}) auf (Kopf|Positions|Summen)ebene`, "i"), m => ({ cluster: m[1], ebene: m[2] })],
    ];

    // Regeln eines AHB-Ausdrucks. `texte`: Bedingungstexte { "45": { text } | "…" } (EdiBedingungen).
    function regelnAus(ausdruck, texte) {
        const nummern = [...new Set((String(ausdruck || "").match(/\[\s*\d{1,4}\s*\]/g) || []).map(n => n.replace(/\D/g, "")))];
        return nummern.map(nr => {
            const b = (texte || {})[nr];
            const text = String((b && b.text) || (typeof b === "string" ? b : "")).replace(/[„“”]/g, '"').replace(/\s+/g, " ");
            for (const [muster, regel] of FORMEN) {
                const m = muster.exec(text);
                if (m) return Object.assign({ nr: nr }, regel(m));
            }
            return null;
        }).filter(Boolean);
    }

    // Cluster und Ebene eines Codes: das Feld `cluster` (Zustimmung/Ablehnung), sonst der Beginn des
    // Hinweistexts („Cluster: gescheitert …"); Rechnungsprüfungen nennen dahinter die Ebene.
    function clusterDesCodes(eintrag) {
        const text = String((eintrag && eintrag.text) || "");
        const m = new RegExp(`^Cluster\\s*:?\\s*(${CLUSTER})`, "i").exec(text);
        const e = /^(?:Cluster\s*:?\s*\S+\s+)?auf (Kopf|Positions|Summen)ebene/i.exec(text);
        return { cluster: (eintrag && eintrag.cluster) || (m ? m[1] : ""), ebene: e ? e[1] : "" };
    }

    // Verstößt der Code gegen die Regeln? stelle: { kategorie, status, ebd } des Segments.
    // Ergebnis: null oder { nr, soll }. Nennt der Ausdruck mehrere Regeln ([14] ⊻ [16]), genügt eine;
    // Regeln zu einem anderen Status gelten nicht, eine Regel eigens zum EBD geht vor. Nennt das EBD
    // zum Code kein Cluster, ist nichts entscheidbar.
    function verstoss(regeln, code, eintrag, stelle) {
        let gueltig = (regeln || []).filter(r => (!r.ebd || r.ebd === stelle.ebd)
            && (!r.status || (r.kategorie === stelle.kategorie && r.status === stelle.status)));
        if (gueltig.some(r => r.ebd)) gueltig = gueltig.filter(r => r.ebd);
        if (!gueltig.length) return null;
        const ist = clusterDesCodes(eintrag);
        const passt = r => {
            if (r.codes) return r.codes.includes(code);
            if (r.ausser === code) return false;
            if (ist.cluster && ist.cluster.toLowerCase() !== r.cluster.toLowerCase()) return false;
            return !r.ebene || !ist.ebene || ist.ebene === r.ebene;
        };
        if (gueltig.some(passt)) return null;
        return { nr: gueltig.map(r => `[${r.nr}]`).join(", "), ist: ist.cluster,
            soll: gueltig.map(r => r.codes ? `nur ${r.codes.join(" oder ")}`
                : `nur Cluster ${r.cluster}${r.ebene ? ` auf ${r.ebene}ebene` : ""}${r.ausser ? ` ohne ${r.ausser}` : ""}`)
                .filter((x, i, a) => a.indexOf(x) === i).join(" bzw. ") };
    }

    // ---- Welches EBD gehört zur Nachricht? -----------------------------------
    // Nennt das AHB an einer Stelle mehrere EBD oder Codelisten, steht an jedem Verweis, wann er
    // gilt („X [492]", „X [10] ∧ ([15] ⊻ [4])", „X [8P0..1]"). Aus der Nachricht ablesbar sind die
    // Sparte des Empfängers, BGM, IMD und die Transaktionsgrundergänzung. Die Marktrolle steht nicht
    // darin — solche Bedingungen bleiben offen (null).
    //   sicht: { sparte: "Strom"|"Gas"|"", bgm: "Z12", imd: ["Z01"], grund: ["E03+ZW8"] }
    function merkmal(text, sicht) {
        const t = String(text || "").replace(/\s+/g, " ").trim();
        const enthaelt = (liste, wert) => (liste && liste.length ? liste.includes(wert) : null);
        let m = /^Wenn MP-ID in (?:SG\d+ )?NAD\+MR\b.* aus Sparte (Strom|Gas)$/i.exec(t);
        if (m) return sicht.sparte ? sicht.sparte.toLowerCase() === m[1].toLowerCase() : null;
        m = /^Wenn BGM\+(\w+)(?: \([^)]*\))? vorhanden$/i.exec(t);
        if (m) return enthaelt(sicht.bgm ? [sicht.bgm] : [], m[1]);
        m = /^Wenn IMD\+\+(\w+) vorhanden$/i.exec(t);
        if (m) return enthaelt(sicht.imd, m[1]);
        m = /^Wenn SG4 STS\+7\+\+(\w+\+\w+)(?: \([^)]*\))? vorhanden$/i.exec(t);
        if (m) return enthaelt(sicht.grund, m[1]);
        return null;
    }

    // Ausdruck am Verweis dreiwertig auswerten: { wert: true|false|null, falsch: [[nr, text], …] },
    // `falsch` sind die nicht erfüllten Bedingungen. ⊻ wie ∨: Eine erfüllte Alternative genügt.
    function verweisGilt(ausdruck, sicht, texte, pakete) {
        const falsch = [];
        const bedingung = nr => {
            const b = (texte || {})[nr], text = String((b && b.text) || "").replace(/\s+/g, " ").trim();
            const w = merkmal(text, sicht);
            if (w === false && !falsch.some(f => f[0] === nr)) falsch.push([nr, text]);
            return w;
        };
        const werte = (quelle, tiefe) => {
            const z = String(quelle || "").match(/\[\s*\d+\s*\]|\[\s*\d+P[^\]]*\]|[()∧∨⊻]/g) || [];
            let i = 0;
            const und = (a, b) => a === false || b === false ? false : (a === null || b === null ? null : true);
            const oder = (a, b) => a === true || b === true ? true : (a === null || b === null ? null : false);
            const atom = () => {
                const t = z[i++];
                if (t === "(") { const w = alternativen(); if (z[i] === ")") i++; return w; }
                if (!t || t[0] !== "[") return null;
                const nr = t.replace(/^\[\s*(\d+).*$/, "$1");
                if (!/\dP/.test(t)) return bedingung(nr);
                const p = (pakete || {})[nr];
                if (!p || tiefe > 2) return null;
                return /\[/.test(p.voraussetzung || "") ? werte(p.voraussetzung, tiefe + 1) : true;
            };
            const glied = () => {
                let w = atom();
                while (i < z.length && (z[i] === "∧" || z[i] === "(" || z[i][0] === "[")) { if (z[i] === "∧") i++; w = und(w, atom()); }
                return w;
            };
            const alternativen = () => {
                let w = glied();
                while (z[i] === "∨" || z[i] === "⊻") { i++; w = oder(w, glied()); }
                return w;
            };
            return z.length ? alternativen() : true;
        };
        return { wert: werte(ausdruck, 0), falsch: falsch };
    }

    // ---- Abhängigkeiten der Antwortcodes vom Geschäftsvorfall ---------------
    // Ein Entscheidungsbaum führt über Prüfschritte zu seinen Antwortcodes. Manche
    // dieser Schritte fragen nach etwas, das in der Nachricht selbst steht — dann ist
    // schon vor der Auswahl klar, welche Codes überhaupt erreichbar sind. Beispiel
    // E_0614 (Kündigung Vertrag prüfen):
    //
    //     Schritt 10: „Wurde im Geschäftsvorfall angegeben, dass es sich um eine
    //                  verbrauchende Marktlokation handelt?"
    //         ja   -> Schritt 20  (führt zu A01, A03 … A09)
    //         nein -> Schritt 500 (führt zu A10, A12, A17, A18)
    //
    // Wer im STS+7 die Ergänzung ZW4 („Verbrauchende Marktlokation") meldet, kann
    // A12/A17 also nicht erhalten. Die Wege je Code stehen in
    // `_engine/daten/ebd-pfade.js` (aus den EBD gelesen), die folgenden Muster
    // übersetzen die Fragen in Merkmale des Formulars.
    //
    // Grundsatz: Im Zweifel wird nicht gefiltert. Ausgewertet werden nur die Fragen
    // dieser Tabelle — sie stellen ausdrücklich fest, was im Geschäftsvorfall gemeldet
    // wurde, und lassen sich deshalb aus dem Formular beantworten. Alle übrigen Fragen
    // (Fristen, Vertragslage, Vollmacht, Systemstände des Empfängers) kann nur der
    // Absender beantworten; sie bleiben unbewertet, ihre Codes wählbar.
    //
    // Je Eintrag: `wahr` / `falsch` = Merkmalswerte, bei denen die Frage mit ja bzw.
    // nein zu beantworten ist. Werte, die in keiner der beiden Listen stehen, führen
    // bewusst zu „nicht bewertbar" — eine Tranche etwa kann verbrauchend oder
    // erzeugend sein, deshalb beantwortet sie die Frage nach der verbrauchenden
    // Marktlokation nicht.
    const FRAGEN = [
        { frage: "handelt es sich bei der marktlokation um eine verbrauchende marktlokation?",
          merkmal: "lokationsart", wahr: ["verbrauchend"], falsch: ["erzeugend"] },
        { frage: "wurde der anwendungsfall für eine verbrauchende marktlokation verwendet?",
          merkmal: "lokationsart", wahr: ["verbrauchend"], falsch: ["erzeugend"] },
        { frage: "wurde im geschäftsvorfall angegeben, dass es sich um eine verbrauchende marktlokation handelt?",
          merkmal: "lokationsart", wahr: ["verbrauchend"], falsch: ["erzeugend"] },
        { frage: "wurde der anwendungsfall für eine verbrauchende marktlokation oder ruhende marktlokation verwendet?",
          merkmal: "lokationsart", wahr: ["verbrauchend", "ruhend"], falsch: ["erzeugend"] },
        { frage: "wurde im geschäftsvorfall angegeben, dass es sich um eine verbrauchende marktlokation oder ruhende marktlokation handelt?",
          merkmal: "lokationsart", wahr: ["verbrauchend", "ruhend"], falsch: ["erzeugend"] },
        { frage: "handelt es sich um eine tranche?",
          merkmal: "lokationsart", wahr: ["tranche"], falsch: ["verbrauchend", "erzeugend", "ruhend"] },
        { frage: "handelt es sich um geschäftsvorfall 1?",
          merkmal: "geschaeftsvorfall", wahr: ["1"], falsch: ["2", "3"] },
        { frage: "handelt es sich um geschäftsvorfall 2?",
          merkmal: "geschaeftsvorfall", wahr: ["2"], falsch: ["1", "3"] },
        { frage: "handelt es sich um geschäftsvorfall 3?",
          merkmal: "geschaeftsvorfall", wahr: ["3"], falsch: ["1", "2"] },
        { frage: 'handelt es sich um eine marktlokation mit der messtechnischen einordnung "keine messung" (pauschale marktlokation)?',
          merkmal: "messtechnik", wahr: ["pauschal"], falsch: ["gemessen"] },
    ];

    // Fragen der EBD sind im Dokument teils getrennt („messtech-nischen") und mit
    // typografischen Anführungszeichen gesetzt — für den Vergleich normalisiert.
    function normFrage(text) {
        return String(text || "").toLowerCase()
            .replace(/[„“”‚‘’]/g, '"')
            .replace(/\s+/g, " ")
            .replace(/([a-zäöüß])-\s+([a-zäöüß])/g, "$1$2")
            .replace(/\s+([?.,;:])/g, "$1")
            .trim();
    }

    const FRAGE_INDEX = {};
    FRAGEN.forEach(f => { FRAGE_INDEX[normFrage(f.frage)] = f; });

    // Welche Antwort erwartet der aktuelle Geschäftsvorfall auf diese Frage?
    // Ergebnis: true / false / null (nicht bewertbar).
    function erwarteteAntwort(frage, kontext) {
        const eintrag = FRAGE_INDEX[normFrage(frage)];
        if (!eintrag) return null;
        const ist = kontext && kontext[eintrag.merkmal];
        if (!ist) return null;                           // Merkmal im Formular nicht bestimmt
        if (eintrag.wahr.indexOf(ist) >= 0) return true;
        if (eintrag.falsch.indexOf(ist) >= 0) return false;
        return null;                                     // Wert sagt zu dieser Frage nichts
    }

    // Ist der Code mit dem Geschäftsvorfall vereinbar? `bedingungen` enthält je Code
    // die Antworten, die auf JEDEM Weg des Entscheidungsbaums zu ihm gegeben werden.
    // Widerspricht eine davon dem Formular, ist der Code nicht erreichbar. Codes ohne
    // Bedingungen (mehrere Wege mit unterschiedlichen Antworten) bleiben wählbar.
    function codeErreichbar(eintrag, code, kontext) {
        const bed = eintrag && eintrag.bedingungen && eintrag.bedingungen[code];
        if (!bed || !bed.length || !eintrag.schritte) return true;
        return bed.every(([nr, antwort]) => {
            const erwartet = erwarteteAntwort(eintrag.schritte[nr], kontext);
            return erwartet === null || erwartet === !!antwort;
        });
    }

    // Begründung für einen ausgeblendeten Code (für den Hinweis im Formular).
    function grund(eintrag, code, kontext) {
        const bed = (eintrag && eintrag.bedingungen && eintrag.bedingungen[code]) || [];
        for (const [nr, antwort] of bed) {
            const frage = eintrag.schritte[nr];
            const erwartet = erwarteteAntwort(frage, kontext);
            if (erwartet !== null && erwartet !== !!antwort) return `Prüfschritt ${nr}: ${frage}`;
        }
        return "";
    }

    function pfadDaten(stand) {
        const alle = global.ebdPfade || (typeof ebdPfade !== 'undefined' ? ebdPfade : null);
        if (!alle) return null;
        const gewaehlt = stand || standAusPfad();
        return (gewaehlt && alle[gewaehlt]) || Object.values(alle)[0] || null;
    }

    // Auswahlliste zu einer Menge von EBD-Schlüsseln.
    //   schluessel  ["E_0614"] — die im AHB genannten EBD (DE1131)
    //   cluster     "Zustimmung" | "Ablehnung" | "" (keine Einschränkung)
    //   vorgabeCode bevorzugter Code (aus der Prozess-Meta), optional
    // Ergebnis: { optionen: [{v, t, ebd, code}], vorgabe, hinweis }
    //   kontext     Merkmale des Geschäftsvorfalls, z. B. { lokationsart: "verbrauchend" }
    //   pruefung    { regeln, kategorie, status }: AHB-Bedingungen am Datenelement (regelnAus) und
    //               die Werte des Segments, von denen sie abhängen; sie gehen dem cluster vor
    function auswahl(schluessel, cluster, vorgabeCode, stand, kontext, pruefung) {
        const leer = { optionen: [], vorgabe: "", hinweis: "" };
        const daten = ebdDaten(stand);
        const pfade = pfadDaten(stand);
        const keys = (schluessel || []).filter(Boolean);
        if (!keys.length || !Object.keys(daten).length) return leer;

        const optionen = [];
        const regeln = (pruefung && pruefung.regeln) || [];
        const nachRegel = regeln.some(r => r.cluster);
        const gruende = [];
        let ausserhalb = 0, unerreichbar = 0, beispiel = "", unpassend = 0;
        keys.forEach(k => {
            // Verweis-EBD auflösen („Es ist das EBD E_0527 zu nutzen.")
            let e = daten[k], gefolgt = k, tiefe = 0;
            while (e && e.verweistAuf && tiefe++ < 3) { gefolgt = e.verweistAuf; e = daten[gefolgt]; }
            if (!e) return;
            const baum = pfade ? pfade[gefolgt] : null;
            Object.keys(e.codes).sort().forEach(code => {
                const c = e.codes[code];
                if (!nachRegel && cluster && c.cluster && c.cluster !== cluster) { ausserhalb++; return; }
                const v = regeln.length && verstoss(regeln, code, c,
                    { kategorie: pruefung.kategorie, status: pruefung.status, ebd: gefolgt });
                if (v) {
                    unpassend++;
                    const g = `${v.nr} ${v.soll}`;
                    if (gruende.indexOf(g) < 0) gruende.push(g);
                    return;
                }
                const text = (c.text || c.cluster || "").replace(/\s+/g, " ").trim();
                // Prüfschritte des Entscheidungsbaums: Codes, die der Baum bei diesem
                // Geschäftsvorfall nicht erreichen kann, gehören nicht zur Auswahl.
                const erreichbar = !baum || codeErreichbar(baum, code, kontext);
                if (!erreichbar) {
                    unerreichbar++;
                    if (!beispiel) beispiel = grund(baum, code, kontext);
                }
                optionen.push({
                    v: `${code}:${gefolgt}`, code: code, ebd: gefolgt, erreichbar: erreichbar, titel: e.titel || "",
                    t: `${code} – ${text.slice(0, 90) || cluster || "ohne Hinweis"}`
                       + (keys.length > 1 ? ` (${gefolgt})` : ""),
                });
            });
        });
        if (!optionen.length) return leer;
        // Der Filter darf die Auswahl nicht leerräumen: Bliebe nichts übrig, ist die
        // Zuordnung offenbar nicht eindeutig — dann bleiben alle Codes wählbar.
        const erreichbare = optionen.filter(o => o.erreichbar);
        let filterHinweis = "";
        if (unerreichbar && erreichbare.length) {
            optionen.length = 0;
            erreichbare.forEach(o => optionen.push(o));
            filterHinweis = ` · ${unerreichbar} Code(s) im Entscheidungsbaum für diesen `
                          + `Geschäftsvorfall nicht erreichbar${beispiel ? " — " + beispiel : ""}`;
        } else if (unerreichbar) {
            filterHinweis = " · Prüfschritte des Entscheidungsbaums nicht eindeutig — alle Codes wählbar";
        }
        // „A**" steht im EBD für „alle festgestellten Antworten" und taugt nicht als
        // Vorgabe; es bleibt wählbar, rutscht aber ans Ende der Liste.
        optionen.sort((a, b) => (a.code === "A**" ? 1 : 0) - (b.code === "A**" ? 1 : 0));
        const vorgabe = optionen.find(o => o.code === vorgabeCode)
                     || optionen.find(o => o.code !== "A**") || optionen[0];
        const hinweis = `Antwortcodes aus ${keys.join(", ")}`
            + (cluster && !nachRegel ? `, Cluster ${cluster}` : "")
            + (gruende.length ? `; laut AHB ${gruende.join("; ")}` : "")
            + (ausserhalb ? ` (${ausserhalb} Code(s) des anderen Clusters ausgeblendet)` : "")
            + (unpassend ? ` (${unpassend} Code(s) ausgeblendet)` : "")
            + filterHinweis;
        return { optionen: optionen, vorgabe: vorgabe.v, hinweis: hinweis };
    }

    // Was eine Antwort von ihrer Ausgangsnachricht wissen muss (Vorbelegung `quelle`): Prüf-ID, genannte
    // EBD/Codelisten, BGM- und IMD-Code sowie je Vorgang die Codes des Transaktionsgrunds (STS+7).
    function ausgangsnachricht(segmente, pruefi) {
        const q = { pruefi: String(pruefi || ""), ebd: [], bgm: "", imd: "", grund: [] };
        const wert = (s, e) => String(((s.elemente || [])[e] || [])[0] || "").trim();
        (segmente || []).forEach(s => {
            if (s.tag === "BGM") q.bgm = q.bgm || wert(s, 0);
            else if (s.tag === "IMD") q.imd = q.imd || (wert(s, 0) ? "" : wert(s, 1));
            else if (s.tag === "IDE") q.grund.push([]);
            else if (s.tag === "STS" && wert(s, 0) === "7") {
                if (!q.grund.length) q.grund.push([]);
                q.grund[q.grund.length - 1] = s.elemente.slice(2).map(e => String((e || [])[0] || "").trim());
            }
            if (/^(AJT|STS|FTX)$/.test(s.tag)) [].concat(...(s.elemente || [])).forEach(k => {
                if (/^(E|S|G|GS)_\d{3,4}$/.test(k) && !q.ebd.includes(k)) q.ebd.push(k);
            });
        });
        return q;
    }

    const api = { ebdDaten, ausgangsnachricht, auswahl, clusterAusBedingungen, regelnAus, clusterDesCodes, verstoss, verweisGilt, standAusPfad, codeErreichbar, erwarteteAntwort };
    global.EdiAntwortcodes = api;
    // Auch am echten globalen Objekt hinterlegen: In der Testumgebung (VM-Sandbox des
    // Harness) ist `window` ein eigenes Objekt, und Skripte sehen dort nur, was im
    // globalen Scope steht.
    if (typeof globalThis !== 'undefined' && globalThis !== global) globalThis.EdiAntwortcodes = api;
    if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
