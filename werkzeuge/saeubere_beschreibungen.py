#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
saeubere_beschreibungen.py — setzt die Bezeichnung je Prüf-ID in den `_form-meta.js`
aus der Anwendungsübersicht.

Die AHB drucken die Bezeichnungen in schmalen Spaltenköpfen, oft gekürzt oder getrennt
(„Bestätigun g Anmeldung", „Informations meldung"). Die Anwendungsübersicht führt
denselben Text in einer breiten Spalte. Da die Formular-Metas nach der Konsolidierung die
einzige Datenhaltung der AHB-Struktur sind, wird die Bezeichnung dort korrigiert —
Formular, Vollformular und Validator zeigen dann denselben, lesbaren Text.
"""

from __future__ import annotations

import re
from pathlib import Path

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)
from spiegel import STAENDE  # noqa: E402
from zwischendaten import anwendungsuebersicht  # noqa: E402

GENERATOR = Path("edigen/EdifactGenerator")


def lade_bezeichnungen(formatstand: str) -> dict[str, str]:
    """{Prüf-ID: Bezeichnung}; nennt die Übersicht mehrere, gilt die erste."""
    namen: dict[str, str] = {}
    for z in (anwendungsuebersicht(STAENDE[formatstand]) or {}).get("prozessschritte", []):
        if re.fullmatch(r"\d{5}", z["pruefi"]) and z["beschreibung"]:
            namen.setdefault(z["pruefi"], z["beschreibung"])
    return namen


def bearbeite(datei: Path, namen: dict[str, str]) -> int:
    try:
        name, daten, text = jsdaten.lies(datei)
    except SystemExit:
        return 0
    geaendert = 0
    for pruefi, eintrag in daten.items():
        sauber = namen.get(pruefi)
        if not sauber:
            # ohne Übersichtseintrag wenigstens Zeilenumbrüche normalisieren
            alt = " ".join((eintrag.get("beschreibung") or "").split())
            if alt != eintrag.get("beschreibung"):
                eintrag["beschreibung"] = alt
                geaendert += 1
            continue
        if eintrag.get("beschreibung") != sauber:
            eintrag["beschreibung"] = sauber
            geaendert += 1
    if not geaendert:
        return 0
    jsdaten.schreibe_zurueck(datei, text, name, daten)
    return geaendert


if __name__ == "__main__":
    gesamt = 0
    for stand in STAENDE:
        namen = lade_bezeichnungen(stand)
        for datei in sorted((GENERATOR / stand).rglob("pruef-ids/_*meta.js")):
            n = bearbeite(datei, namen)
            if n:
                print(f"{datei.relative_to(GENERATOR)}: {n} Bezeichnungen gesetzt")
            gesamt += n
    print(f"\nGesamt: {gesamt} Bezeichnungen aus der Anwendungsübersicht übernommen")
