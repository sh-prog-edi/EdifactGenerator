#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ergaenze_bedingungstexte.py — sorgt dafür, dass die Bedingungs-Hilfe zu jedem im
Formular angezeigten Verweis [nn] auch den Klartext findet.

Zwei Befunde vom 28.07.2026:

1. Die vier UTILMD-Bedingungsdateien stellen ihre Texte nicht unter
   `window.EdiBedingungen` bereit — anders als alle übrigen Nachrichtentypen. Die
   Hilfe hätte dort selbst mit Fragezeichen-Symbol nur „Text noch nicht hinterlegt"
   angezeigt. Ergänzt wird eine Brücke, die `bedingungTexte`, die abgeleitete Art und
   die vorhandene Prüflogik übernimmt.

2. In den übrigen Ordnern fehlen einzelne Bedingungen, die in den Formularen
   referenziert werden. Ihre Texte stehen in den AHB-Rohdaten (Feld `conditions`) und
   werden von dort nachgetragen.
"""

from __future__ import annotations

import json
import os
from datetime import date
import re
import subprocess
import sys
from pathlib import Path

GENERATOR = Path("edigen/EdifactGenerator")
AHBDATEN = {"202604": Path("ahbdaten/FV2604"), "202610": Path("ahbdaten/FV2610")}

RE_NUMMER = re.compile(r"\[([0-9]{1,4}|UB[0-9]+|[0-9]+P[0-9.]+)\]")
RE_BEDINGUNG = re.compile(r"\[(\d+[A-Za-z]?)\]\s*(.*?)(?=\s*\[\d+[A-Za-z]?\]|\Z)", re.S)

BRUECKE = """
// Bedingungs-Hilfe (Fragezeichen-Symbol an den Bedingungsausdrücken): sie erwartet die
// Texte unter window.EdiBedingungen als { "nn": { text, art, check } }. Diese Datei
// führt sie in eigenen Strukturen; die folgende Brücke stellt sie bereit, ohne an der
// bestehenden Verwendung etwas zu ändern.
if (typeof window !== 'undefined') {
    window.EdiBedingungen = window.EdiBedingungen || {};
    Object.keys(bedingungTexte).forEach(function (nr) {
        if (window.EdiBedingungen[nr]) return;
        var eintrag = { text: bedingungTexte[nr] };
        try { eintrag.art = bedingungsart(nr); } catch (e) { eintrag.art = 'sonstige'; }
        if (typeof bedingungLogik !== 'undefined' && bedingungLogik[nr])
            eintrag.check = bedingungLogik[nr];
        window.EdiBedingungen[nr] = eintrag;
    });
}
"""


RE_ZEILENKOPF = re.compile(r"^\[(\d+[A-Za-z]?|UB\d+)\]\s*(.*)$")


def zerlege_bedingungen(roh: str) -> list[tuple[str, str]]:
    """Zerlegt den Inhalt einer AHB-Bedingungszelle in (Nummer, Text).

    Eine neue Bedingung beginnt nur dort, wo eine Zeile mit „[nn]" anfängt — nicht bei
    jedem „[nn]" im Fließtext. Sonst wird ein Verweis wie „… bei der die Bedingungen
    [266] ∧ [479] an der Segmentgruppe erfüllt ist" (UTILMD [2010]) zu einer eigenen,
    falschen Bedingung [479] mit dem Rest des Satzes als Text. Ebenfalls kein Neubeginn:
    auf die Nummer folgt ein Operator (∧ ∨ ⊻), oder die Vorzeile endet mit „Bedingung(en)".
    """
    roh = roh or ""
    # Einige Lesepfade (verschachteltes Tabellenlayout, z. B. REQOTE) liefern die Zelle
    # ohne Zeilenumbrüche: „[26] Wenn … angegeben ist. [2068] Diese SG27 …". Dort beginnt
    # eine neue Bedingung nach einem Satzende.
    if "\n" not in roh.strip():
        roh = re.sub(r"(?<=[.!?\"“”)])\s+(?=\[(?:\d+[A-Za-z]?|UB\d+)\]\s)", "\n", roh)
    eintraege: list[list[str]] = []
    vorzeile = ""
    for zeile in roh.splitlines():
        z = zeile.strip()
        if not z:
            vorzeile = ""
            continue
        kopf = RE_ZEILENKOPF.match(z)
        neu_beginn = bool(kopf) and not re.match(r"^[∧∨⊻]", kopf.group(2)) \
            and not re.search(r"Bedingung(en)?$", vorzeile)
        if neu_beginn:
            eintraege.append([kopf.group(1), kopf.group(2)])
        elif eintraege:
            eintraege[-1][1] += " " + z
        vorzeile = z
    return [(nr, " ".join(text.split())) for nr, text in eintraege if text.strip()]


def texte_aus_ahbdaten(pruefids: list[str], formatstand: str) -> dict[str, str]:
    """Sammelt Bedingungstexte aus den extrahierten AHB-Daten der Prüf-IDs.

    Dieselbe Bedingung steht in vielen Zeilen. Gewählt wird die häufigste Fassung
    (Konsens), bei Gleichstand die längere — so setzen sich einzelne Lesefehler einer
    Zelle (abgeschnitten, Seitenumbruch) nicht durch.
    """
    from collections import Counter
    quelle = AHBDATEN[formatstand]
    zaehler: dict[str, Counter] = {}
    for pruefi in pruefids:
        datei = quelle / f"{pruefi}.json"
        if not datei.exists():
            continue
        daten = json.loads(datei.read_text(encoding="utf-8"))
        gesehen: set[tuple[str, str]] = set()
        vorige = ""
        for zeile in daten["lines"]:
            zelle = (zeile.get("conditions") or "").strip()
            # Beginnt die Zelle nicht mit „[nn]", setzt sie nach einem Seitenumbruch die
            # letzte Bedingung der vorigen Zeile fort (REMADV [517] „Hinweis: Wenn in
            # dieser" | „SG5 in AJT DE4465 ein Code …"). Beide Teile gehören zusammen.
            if zelle and vorige and not RE_ZEILENKOPF.match(zelle.splitlines()[0].strip()):
                zelle = vorige + "\n" + zelle
            if zelle:
                vorige = zelle
            for nr, text in zerlege_bedingungen(zelle):
                if (nr, text) in gesehen:
                    continue
                gesehen.add((nr, text))
                zaehler.setdefault(nr, Counter())[text] += 1
    return {nr: max(c.items(), key=lambda kv: (kv[1], len(kv[0])))[0] for nr, c in zaehler.items()}


def vorhandene_nummern(bed_datei: Path) -> set[str]:
    if not bed_datei.exists():
        return set()
    ergebnis = subprocess.run(
        ["node", "-e", f"""
            global.window = {{}};
            const m = require({json.dumps(str(bed_datei.resolve()))});
            const b = (global.window && global.window.EdiBedingungen) || m || {{}};
            process.stdout.write(JSON.stringify(Object.keys(b)));"""],
        capture_output=True, text=True,
    )
    if ergebnis.returncode != 0 or not ergebnis.stdout.strip():
        return set()
    try:
        return set(json.loads(ergebnis.stdout))
    except json.JSONDecodeError:
        return set()


def vorhandene_texte(js_text: str) -> dict[str, str]:
    """Texte aller Bedingungen, wie die Seite sie sieht (window.EdiBedingungen)."""
    import tempfile
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
        tmp.write(js_text)
        pfad = tmp.name
    try:
        ergebnis = subprocess.run(
            ["node", "-e", f"""
                global.window = {{}};
                require({json.dumps(pfad)});
                const b = global.window.EdiBedingungen || {{}};
                const o = {{}};
                for (const k of Object.keys(b)) if (b[k] && typeof b[k].text === 'string') o[k] = b[k].text;
                process.stdout.write(JSON.stringify(o));"""],
            capture_output=True, text=True,
        )
    finally:
        os.unlink(pfad)
    try:
        return json.loads(ergebnis.stdout or "{}")
    except json.JSONDecodeError:
        return {}


def wesentlich_anders(alt: str, neu: str) -> bool:
    """Unterscheiden sich zwei Texte über Leerraum, Trennstriche, Groß-/Kleinschreibung
    und einen Schlusspunkt hinaus?"""
    norm = lambda s: re.sub(r"[\s\-‐.]+", "", s or "").lower()
    return norm(alt) != norm(neu)


def abgeschnitten(alt: str, neu: str) -> bool:
    """Ist der neue Text nur der Anfang des vorhandenen (Seitenumbruch mitten in der
    AHB-Zelle, z. B. „Es sind nur die" statt des ganzen Satzes)? Dann bleibt der
    vorhandene, vollständige Text stehen."""
    eng = lambda s: " ".join((s or "").split())
    if eng(alt).startswith(eng(neu)):
        rest = eng(alt)[len(eng(neu)):].strip()
        # Hängt am vorhandenen Text nur Tabellenrest (Statusspalte „X", ein Verweis,
        # eine Codezeile „DE3055: …"), ist der neue Text die Korrektur, nicht der Schnitt.
        if re.match(r"^(X|Muss|Soll|Kann)\b|^\[\d+\]|^DE\d{4}\b", rest):
            return False
    norm = lambda s: re.sub(r"[\s\-‐.„“\"]+", "", s or "").lower()
    a, n = norm(alt), norm(neu)
    if not (len(n) < len(a) and a.startswith(n)):
        return False
    # Ein Schnitt endet mitten im Satz: auf ein Füllwort, ein Gleichheitszeichen, einen
    # Trennstrich. Endet der neue Text vollständig, ist der Überhang des vorhandenen
    # Textes Fremdinhalt aus Nachbarzellen und der neue Text die Korrektur.
    letztes = eng(neu).rsplit(" ", 1)[-1].lower()
    return letztes in FUELLWOERTER or eng(neu).endswith(("=", "-", "/", ",", "("))


FUELLWOERTER = {
    "der", "die", "das", "des", "dem", "den", "ein", "eine", "einer", "eines", "einem",
    "in", "im", "am", "bei", "nach", "von", "vom", "zum",
    "zur", "für", "über", "und", "oder", "wenn", "dass", "ist", "so", "nicht", "nur",
    "dieser", "diese", "dieses", "derselben", "demselben", "selben",
}


def plausibel(neu: str) -> bool:
    """Grobe Plausibilität eines gelesenen Textes, bevor er einen vorhandenen ersetzt."""
    if len(neu) < 12:
        return False
    if re.match(r"^[∧∨⊻\])]", neu):                      # beginnt mitten im Ausdruck
        return False
    if re.search(r"\[\d+[A-Za-z]?\]\s*$", neu):          # endet auf einen Verweis
        return False
    return True


AKT_ANFANG = "// --- Aktualisierung aus der AHB-Extraktion (maschinell, nicht von Hand pflegen) ---"
AKT_ENDE = "// --- Ende Aktualisierung ---"


def referenzierte_nummern(meta_datei: Path) -> set[str]:
    treffer = re.search(r"var \w+ = (\{.*\});", meta_datei.read_text(encoding="utf-8"), re.S)
    if not treffer:
        return set()
    referenzen: set[str] = set()
    for eintrag in json.loads(treffer.group(1)).values():
        for inst in eintrag["instanzen"]:
            for feld in (inst.get("expr"), inst.get("sgExpr")):
                referenzen |= set(RE_NUMMER.findall(feld or ""))
            for de in inst["des"]:
                referenzen |= set(RE_NUMMER.findall(de.get("expr") or ""))
                for code in de.get("codes", []):
                    if len(code) > 2:
                        referenzen |= set(RE_NUMMER.findall(code[2] or ""))
    return referenzen


def art_aus_nummer(nr: str) -> str:
    """Grobe Einordnung analog zu den vorhandenen Bedingungsdateien."""
    if nr.startswith("UB"):
        return "zeitpunkt"
    if "P" in nr:
        return "wiederholbarkeit"
    try:
        zahl = int(nr)
    except ValueError:
        return "sonstige"
    if 900 <= zahl <= 999:
        return "format"
    if 2000 <= zahl <= 2999:
        return "wiederholbarkeit"
    return "voraussetzung"


def bearbeite_ordner(ordner: Path, formatstand: str) -> dict:
    bericht = {"ordner": str(ordner.relative_to(GENERATOR)), "bruecke": False, "ergaenzt": []}
    bed_datei = ordner / "_bedingungen.js"
    meta_datei = ordner / "_form-meta.js"
    if not bed_datei.exists() or not meta_datei.exists():
        return bericht

    inhalt = bed_datei.read_text(encoding="utf-8")

    # 1. Brücke zu window.EdiBedingungen, wo sie fehlt
    if "EdiBedingungen" not in inhalt and "bedingungTexte" in inhalt:
        inhalt = inhalt.rstrip() + "\n" + BRUECKE
        bed_datei.write_text(inhalt, encoding="utf-8")
        bericht["bruecke"] = True

    # Prüf-IDs des Ordners aus der Formular-Meta (die Regel-Einzeldateien <PID>.js
    # existieren seit dem Feldauswahl-Umbau nicht mehr).
    meta_treffer = re.search(r"var \w+ = (\{.*\});", meta_datei.read_text(encoding="utf-8"), re.S)
    pruefids = sorted(json.loads(meta_treffer.group(1)).keys()) if meta_treffer else []
    texte = texte_aus_ahbdaten(pruefids, formatstand)

    # 2. Fehlende Texte aus den AHB-Daten nachtragen
    vorhanden = vorhandene_nummern(bed_datei)
    referenzen = referenzierte_nummern(meta_datei)
    fehlend = sorted(referenzen - vorhanden, key=lambda x: (len(x), x))
    nachtrag = {nr: texte[nr] for nr in fehlend if nr in texte}
    if nachtrag:
        inhalt = schreibe_nachtrag(bed_datei, inhalt, nachtrag)
        bericht["ergaenzt"] = sorted(nachtrag)
        bericht["ohne_text"] = sorted(set(fehlend) - set(nachtrag))

    # 3. Geänderte Texte übernehmen. Bisher kamen nur FEHLENDE Bedingungen hinzu; eine
    # Fehlerkorrektur, die den Wortlaut einer vorhandenen Bedingung ändert (z. B. UTILMD
    # [292], Änd-ID 27785), erreichte den Katalog nie. Der Block wird bei jedem Lauf
    # vollständig neu geschrieben (Grundlage: die Datei OHNE diesen Block).
    bericht["aktualisiert"] = schreibe_aktualisierung(bed_datei, inhalt, texte)
    return bericht


def schreibe_aktualisierung(bed_datei: Path, inhalt: str, texte: dict[str, str]) -> list[str]:
    i, j = inhalt.find(AKT_ANFANG), inhalt.find(AKT_ENDE)
    basis = (inhalt[:i].rstrip() + "\n" + inhalt[j + len(AKT_ENDE):].lstrip()) if i >= 0 and j > i else inhalt
    basis_texte = vorhandene_texte(basis)
    neu = {nr: text for nr, text in texte.items()
           if nr in basis_texte and wesentlich_anders(basis_texte[nr], text) and plausibel(text)
           and not abgeschnitten(basis_texte[nr], text)}
    if not neu:
        ergebnis = basis.rstrip() + "\n"
    else:
        zeilen = [
            "", AKT_ANFANG,
            "// Wortlaut dieser Bedingungen weicht in der aktuellen AHB-Fassung ab (Fehlerkorrektur",
            "// oder Lesefehler der früheren Extraktion); die Texte stammen aus der AHB-Extraktion",
            "// desselben Formatstands und ersetzen den Text oben. Art und Prüflogik bleiben.",
            "if (typeof window !== 'undefined') {",
            "    window.EdiBedingungen = window.EdiBedingungen || {};",
            "    var _aktualisierung = {",
        ]
        for nr, text in sorted(neu.items(), key=lambda x: (len(x[0]), x[0])):
            zeilen.append(f"        {json.dumps(nr)}: {json.dumps(text, ensure_ascii=False)},")
        zeilen += [
            "    };",
            "    Object.keys(_aktualisierung).forEach(function (nr) {",
            "        var alt = window.EdiBedingungen[nr] || {};",
            "        var neu = {}; Object.keys(alt).forEach(function (k) { neu[k] = alt[k]; });",
            "        neu.text = _aktualisierung[nr];",
            "        window.EdiBedingungen[nr] = neu;",
            "    });",
            "}",
            AKT_ENDE, "",
        ]
        ergebnis = basis.rstrip() + "\n" + "\n".join(zeilen)
    if ergebnis != inhalt:
        bed_datei.write_text(ergebnis, encoding="utf-8")
    return sorted(neu, key=lambda x: (len(x), x))


def schreibe_nachtrag(bed_datei: Path, inhalt: str, nachtrag: dict[str, str]) -> str:
    # Ein vorhandener Aktualisierungsblock bleibt am Dateiende; der Nachtrag kommt davor.
    i = inhalt.find(AKT_ANFANG)
    kopf, fuss = (inhalt[:i], inhalt[i:]) if i >= 0 else (inhalt, "")

    zeilen = [
        "",
        f"// --- Nachtrag {date.today():%d.%m.%Y} -------------------------------------------------",
        "// Diese Bedingungen werden in den Formularen referenziert, fehlten aber in der",
        "// Bedingungsdatei; die Texte stammen aus der AHB-Extraktion desselben Stands.",
        "if (typeof window !== 'undefined') {",
        "    window.EdiBedingungen = window.EdiBedingungen || {};",
        "    var _nachtrag = {",
    ]
    for nr, text in sorted(nachtrag.items(), key=lambda x: (len(x[0]), x[0])):
        zeilen.append(f'        {json.dumps(nr)}: {{ text: {json.dumps(text, ensure_ascii=False)}, '
                      f'art: {json.dumps(art_aus_nummer(nr))} }},')
    zeilen += [
        "    };",
        "    Object.keys(_nachtrag).forEach(function (nr) {",
        "        if (!window.EdiBedingungen[nr]) window.EdiBedingungen[nr] = _nachtrag[nr];",
        "    });",
        "}",
        "",
    ]
    neu_inhalt = kopf.rstrip() + "\n" + "\n".join(zeilen) + ("\n" + fuss if fuss else "")
    bed_datei.write_text(neu_inhalt, encoding="utf-8")
    return neu_inhalt


if __name__ == "__main__":
    berichte = []
    for formatstand in ("202604", "202610"):
        for ordner in sorted((GENERATOR / formatstand).rglob("pruef-ids")):
            b = bearbeite_ordner(ordner, formatstand)
            if b["bruecke"] or b["ergaenzt"] or b.get("aktualisiert"):
                berichte.append(b)
                print(f"{b['ordner']:56s} Brücke={'ja' if b['bruecke'] else '--'} "
                      f"ergänzt={len(b['ergaenzt']):3d} ohne Text={len(b.get('ohne_text', [])):2d} "
                      f"aktualisiert={len(b.get('aktualisiert', [])):3d}")
    Path("protokoll_bedingungstexte.json").write_text(
        json.dumps(berichte, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n{len(berichte)} Dateien angepasst")
