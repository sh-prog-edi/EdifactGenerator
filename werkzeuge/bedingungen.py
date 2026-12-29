#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
bedingungen.py — wertet AHB-Bedingungen so weit maschinell aus, dass das Formular
Felder abhängig von anderen Feldern schalten kann.

Beispiel aus dem AHB (UTILMD Strom, Prüf-ID 55001):

    SG5 "Marktlokation"          Muss [2061] ∧ [67]
    SG5 "Ruhende Marktlokation"  Muss [2061] ∧ [96]

    [2061] Segment bzw. Segmentgruppe ist genau einmal je SG4 IDE (Vorgang) anzugeben
    [67]   Wenn in keinem SG8 SEQ+Z79 … CCI+Z66/CAV+ZH9 … der Code 9991000002933
           (Ruhende Marktlokation ausprägen) vorhanden ist
    [96]   Wenn SG4 STS+7++xxx+ZAP (Transaktionsgrundergänzung ruhende Marktlokation)
           vorhanden

Daraus folgt: Wird im STS+7 die Ergänzung ZAP gewählt, ist LOC+Z22 (ruhende
Marktlokation) zu füllen; andernfalls LOC+Z16. Genau diese Ableitung leistet dieses
Modul: aus dem Bedingungstext wird eine prüfbare Aussage der Form

    {"art": "code_vorhanden", "sg": "SG4", "seg": "STS", "qualifier": "7", "codes": ["ZAP"], "nr": "96"}

Nicht jede Bedingung ist so formuliert. Alles, was sich nicht eindeutig auflösen
lässt, bleibt unangetastet und wird weiterhin nur als Hinweistext geführt — lieber
keine Automatik als eine falsche.
"""

from __future__ import annotations

import re

# "[96] Wenn SG4 STS+7++xxx+ZAP (…) vorhanden"
RE_BEDINGUNG = re.compile(r"\[(\d+[A-Za-z]?)\]\s*(.*?)(?=\s*\[\d+[A-Za-z]?\]|\Z)", re.S)

# Verweis auf ein konkretes Segment mit Codewerten: SG4 STS+7++xxx+ZAP
RE_SEGMENTVERWEIS = re.compile(
    r"(?:(SG\d+)\s+)?([A-Z]{3})((?:\+[A-Za-z0-9x.]*)+)",
)

RE_WEITERE_CODES = re.compile(r"(?:\s*/\s*[A-Z][A-Z0-9]{1,2}\b)*")

RE_NUMMER = re.compile(r"\[(\d+[A-Za-z]?)\]")

VERNEINEND = re.compile(r"\b(nicht vorhanden|nicht angegeben|in keinem|in keiner|nicht genutzt)\b", re.I)
BEJAHEND = re.compile(r"\bvorhanden\b", re.I)


def zerlege_bedingungstexte(text: str) -> dict[str, str]:
    """'[67] Wenn … [96] Wenn …' -> {'67': 'Wenn …', '96': 'Wenn …'}"""
    if not text:
        return {}
    return {nr: " ".join(inhalt.split()) for nr, inhalt in RE_BEDINGUNG.findall(text)}


def nummern(ausdruck: str) -> list[str]:
    """Alle Bedingungsnummern eines AHB-Ausdrucks in Reihenfolge."""
    return RE_NUMMER.findall(ausdruck or "")


def deute_bedingung(text: str) -> dict | None:
    """Übersetzt einen Bedingungstext in eine prüfbare Aussage — oder None.

    Erkannt wird das im AHB durchgängige Muster „Wenn <SG> <SEG>+<qualifier>+<code>
    (…) vorhanden" samt verneinter Form. Alles andere bleibt bewusst unbehandelt.
    """
    if not text or not text.lower().startswith("wenn"):
        return None
    verneint = bool(VERNEINEND.search(text))
    if not verneint and not BEJAHEND.search(text):
        return None

    treffer = RE_SEGMENTVERWEIS.search(text)
    if not treffer:
        return None
    sg, segment, rest = treffer.group(1), treffer.group(2), treffer.group(3)
    roh = [t for t in rest.split("+")][1:]  # führendes Leerstück vor dem ersten '+'
    if not roh:
        return None

    qualifier = roh[0]
    # Position des Codes innerhalb des Segments: "STS+7++xxx+ZAP" meint die zweite
    # Wiederholung (Transaktionsgrundergänzung), "STS+7++xxx+xxx+E01/E03" die dritte
    # (Transaktionsgrund befristete Anmeldung). Nur die zweite hat im Formular ein
    # eigenes Feld; für tiefere Positionen wird bewusst keine Automatik abgeleitet.
    nach_qualifier = [t for t in roh[1:] if t != ""]
    if not nach_qualifier:
        # "Wenn SG7 STS+Z01 nicht vorhanden" — die Aussage betrifft das Segment selbst,
        # erkennbar an seinem Qualifier.
        nach_qualifier = [qualifier]
    letzte = nach_qualifier[-1]
    position = len(nach_qualifier)
    if letzte.lower() == "xxx":
        return None

    # Aufzählung, im AHB mit und ohne Leerzeichen: „STS+Z25+Z31+A06 / A09 / A10“, „ZW4 / ZAP“
    ende = RE_WEITERE_CODES.match(text, treffer.end())
    codes = [c for c in [letzte, *re.findall(r"[A-Za-z0-9]+", ende[0])] if re.fullmatch(r"[A-Za-z0-9]{1,17}", c)]
    if not codes:
        return None

    # Der Verweis muss vollständig erfasst sein. Steht im Text unmittelbar hinter dem
    # gefundenen Code noch etwas anderes (z. B. „AJT+A09+E_0470"), meint die Bedingung
    # einen genauer bezeichneten Wert, den das Formular so nicht führt.
    rest_im_text = text[ende.end(): ende.end() + 1]
    if rest_im_text and rest_im_text not in " ,.;:)(":
        return None

    # „STS+Z37+Z13+A04/ A05/A06:E_0472“: Der Code gilt nur zusammen mit diesem Entscheidungsbaum
    ebd = re.match(r"\s*:\s*(E_\d{4})\b", text[ende.end():])

    return {
        **({"ebd": ebd[1]} if ebd else {}),
        "art": "code_fehlt" if verneint else "code_vorhanden",
        "sg": sg,
        "seg": segment,
        "qualifier": qualifier,
        "codes": codes,
        "position": position,
        "text": text,
    }


def _glieder(ausdruck: str, trenner: str) -> list[str]:
    """Zerlegt einen Ausdruck an `trenner` außerhalb von Klammern."""
    teile, tiefe = [""], 0
    for z in ausdruck:
        tiefe += (z == "(") - (z == ")")
        if z == trenner and not tiefe:
            teile.append("")
        else:
            teile[-1] += z
    return [t.strip() for t in teile]


def schaltregeln(ausdruck: str, texte: dict[str, str]) -> tuple[list[dict], bool]:
    """(Schaltregeln eines AHB-Ausdrucks, bleibt eine Voraussetzung ungedeutet?).

    Jede Regel ist notwendig: Trifft sie nicht zu, entfällt das Segment. Deshalb zählen nur mit ∧ verbundene
    Glieder: eine einzelne Voraussetzung ([480]) oder eine Klammer aus Alternativen zu demselben Segment
    („[479] ⊻ [480]“: ZW3 oder ZW4). Gedeutet werden nur Codes *innerhalb* eines Segments (Position 2,
    „STS+7++xxx+ZAP“) und die Rechnungsart im Kopf („IMD++Z43“); ob ein Segment überhaupt vorkommt, lässt sich am Formular nicht zuverlässig prüfen.
    Zwei Vorgaben nebeneinander („Muss [96] Soll [46]“) ergeben keine Regel: Das Segment ist auch ohne [96] zulässig."""
    vorgaben = re.findall(r"\b(?:Muss|Soll|Kann|X|M|S|K)\b", ausdruck or "")
    rumpf = re.sub(r"^\s*(?:Muss|Soll|Kann)\b", "", ausdruck or "").strip()
    if len(vorgaben) > 1 or not rumpf:
        return [], False
    if len(_glieder(rumpf, "∧")) > 1 and any(len(_glieder(rumpf, t)) > 1 for t in "⊻∨"):
        return [], True       # ohne Klammer gemischt
    regeln, offen = [], False
    for glied in _glieder(rumpf, "∧"):
        innen = glied[1:-1] if glied.startswith("(") and glied.endswith(")") else glied
        voraussetzungen = [n for n in nummern(innen) if n.isdigit() and int(n) < 500]
        if not voraussetzungen:
            continue          # Hinweise [500-999] und Wiederholbarkeiten [2000+]
        einzeln = [deute_bedingung(texte.get(n) or "") for n in voraussetzungen]
        gleich = {(r["art"], r["sg"], r["seg"], r["qualifier"], r["position"]) if r else None for r in einzeln}
        if len(gleich) > 1 or None in gleich or einzeln[0]["position"] != (1 if einzeln[0]["seg"] == "IMD" else 2) or "∧" in innen \
                or (len(einzeln) > 1 and einzeln[0]["art"] == "code_fehlt"):
            offen = True
            continue
        regel = {**{k: einzeln[0][k] for k in ("art", "sg", "seg", "qualifier")},
                 "codes": list(dict.fromkeys(c for r in einzeln for c in r["codes"])), "nr": "/".join(voraussetzungen)}
        if all("ebd" in r for r in einzeln):     # sonst träfe A01 aus E_0501 auch auf A01 aus E_0472 zu
            regel["mitEbd"] = [f"{c}:{r['ebd']}" for r in einzeln for c in r["codes"]]
        regeln.append(regel)
    return regeln, offen
