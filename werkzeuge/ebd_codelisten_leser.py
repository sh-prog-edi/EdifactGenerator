#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ebd_codelisten_leser.py — liest die reinen Codelisten-Kapitel (S_xxxx, G_xxxx,
GS_xxx) aus der DOCX-Fassung des BDEW-Dokuments „Entscheidungsbaum-Diagramme und
Codelisten für die Antwortnachrichten".

ebdamame liest nur die Entscheidungsbäume (Tabellen „Nr. | Prüfschritt | …").
Die Codelisten haben einen eigenen, einfachen Aufbau (Dokument, Abschnitt „Wie
sind die Codelisten zu lesen?"):

    Überschrift  „S_0059_Bestätigung Ende MSB"
    Tabelle      Code | Nutzung | [Bedingung |] Name
                 E15  | X       |              | Zustimmung ohne Korrekturen
                                                  Der Absender stimmt … zu.

Ergebnis je Kapitel im Format von ebd-antwortcodes.js:
    {"titel": …, "rolle": "", "codes": {Code: {"cluster": …, "text": …}}}
Cluster: „Zustimmung"/„Ablehnung", wenn der Codename damit beginnt (wie bisher
ebd_pdf_leser.py), sonst leer. Text: Name und Beschreibung, mit Leerzeichen verbunden.
Zusätzlich, nur wenn belegt: "nutzung" (X/O bzw. „X [7]"), "bedingung" (Spalte(n)
Bedingung, ohne „--"), "hinweis" (Hinweis unter der Tabelle) und "alias" für Kapitel,
die nur auf eine andere Codeliste verweisen („Es ist die Codeliste G_0079 zu nutzen.").
Eine Codeliste kann über einen Seitenumbruch in mehrere Tabellen zerfallen; die
Fortsetzung (gleiche Spaltenzahl, ohne Kopfzeile) wird angehängt.

Aufruf:  python3 werkzeuge/ebd_codelisten_leser.py <EBD.docx> [--ziel datei.json]
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import docx
from docx.table import Table
from docx.text.paragraph import Paragraph

SCHLUESSEL_RE = re.compile(r"^\s*((?:S|G)_\d{4}|GS_\d{3})[_\s]+(.+?)\s*$")
ANDERER_RE = re.compile(r"^\s*(?:E|S|G)_\d{4}|^\s*GS_\d{3}")
ALIAS_RE = re.compile(r"Es ist (?:die Codeliste|das EBD)\s+((?:S|G|E)_\d{4}|GS_\d{3})\s+zu nutzen")
CLUSTER_RE = re.compile(r"^(Zustimmung|Ablehnung)\b", re.I)


def _zelle(text: str) -> str:
    return " ".join(text.split())


def _ist_grenze(p: Paragraph) -> bool:
    """Ende eines Kapitels: nächste Überschrift oder nächster EBD-/Codelisten-Schlüssel."""
    stil = p.style.name if p.style is not None else ""
    return bool(ANDERER_RE.match(p.text)) or stil.startswith("Heading")


def _codes(tabellen: list[Table]) -> dict[str, dict]:
    kopf = [_zelle(c.text).lower() for c in tabellen[0].rows[0].cells]
    sp_name = kopf.index("name")
    sp_nutzung = kopf.index("nutzung") if "nutzung" in kopf else None
    sp_bed = [i for i, k in enumerate(kopf) if k.startswith("bedingung")]
    kopf_roh = [_zelle(c.text) for c in tabellen[0].rows[0].cells]
    codes: dict[str, dict] = {}
    for n, tabelle in enumerate(tabellen):
        zeilen = tabelle.rows[1:] if n == 0 else tabelle.rows
        for zeile in zeilen:
            zellen = zeile.cells
            if len(zellen) != len(kopf):
                continue
            code = _zelle(zellen[0].text)
            if not code or code.lower() == "code":
                continue
            teile = [" ".join(t.split()) for t in zellen[sp_name].text.split("\n") if t.strip()]
            text = " ".join(teile)
            c = CLUSTER_RE.match(text)
            eintrag = {"cluster": c.group(1).capitalize() if c else "", "text": text}
            if sp_nutzung is not None and _zelle(zellen[sp_nutzung].text):
                eintrag["nutzung"] = _zelle(zellen[sp_nutzung].text)
            beds = []
            for s in sp_bed:
                wert = _zelle(zellen[s].text)
                if wert and wert != "--":
                    beds.append(wert if len(sp_bed) == 1 else f"{kopf_roh[s]}: {wert}")
            if beds:
                eintrag["bedingung"] = " | ".join(beds)
            codes.setdefault(code, eintrag)
    return codes


def lies(pfad: Path) -> dict[str, dict]:
    d = docx.Document(str(pfad))
    folge = []
    for el in d.element.body.iterchildren():
        tag = el.tag.rsplit("}", 1)[-1]
        if tag == "p":
            folge.append(Paragraph(el, d))
        elif tag == "tbl":
            folge.append(Table(el, d))

    ergebnis: dict[str, dict] = {}
    for i, el in enumerate(folge):
        if not isinstance(el, Paragraph):
            continue
        m = SCHLUESSEL_RE.match(el.text)
        if not m:
            continue
        schluessel, titel = m.group(1), " ".join(m.group(2).split())
        # Kapitelinhalt bis zur nächsten Überschrift: Tabellen (eine Codeliste kann über
        # einen Seitenumbruch in mehrere Tabellen ohne Kopfzeile zerfallen), Hinweise,
        # Verweis „Es ist die Codeliste G_0079 zu nutzen."
        tabellen: list[Table] = []
        hinweise: list[str] = []
        alias = None
        for nach in folge[i + 1:]:
            if isinstance(nach, Paragraph):
                if _ist_grenze(nach):
                    break
                text = _zelle(nach.text)
                a = ALIAS_RE.search(text)
                if a and not tabellen:
                    alias = a.group(1)
                elif text.startswith("Hinweis"):
                    hinweise.append(text)
                continue
            kopf = [_zelle(c.text).lower() for c in nach.rows[0].cells]
            if not tabellen:
                if kopf and kopf[0] == "code" and "name" in kopf:
                    tabellen.append(nach)
                else:
                    break                  # kein Codelisten-Aufbau (Entscheidungsbaum)
            elif len(nach.columns) == len(tabellen[0].columns) and kopf[0] != "nr.":
                tabellen.append(nach)      # Fortsetzung nach Seitenumbruch
            else:
                break
        if alias and not tabellen:
            ergebnis[schluessel] = {"titel": titel, "rolle": "", "codes": {}, "alias": alias}
            continue
        if not tabellen:
            continue
        codes = _codes(tabellen)
        if codes:
            eintrag = {"titel": titel, "rolle": "", "codes": codes}
            if hinweise:
                eintrag["hinweis"] = " ".join(hinweise)
            ergebnis[schluessel] = eintrag
    return ergebnis


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("docx", type=Path)
    ap.add_argument("--ziel", type=Path)
    a = ap.parse_args()
    daten = lies(a.docx)
    text = json.dumps(daten, ensure_ascii=False, indent=1)
    if a.ziel:
        a.ziel.write_text(text, encoding="utf-8", newline="\n")
    else:
        sys.stdout.write(text)
    print(f"\n{len(daten)} Codelisten-Kapitel, {sum(len(e['codes']) for e in daten.values())} Codes",
          file=sys.stderr)


if __name__ == "__main__":
    main()
