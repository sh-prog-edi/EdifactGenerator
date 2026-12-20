#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
saeubere_beschreibungen.py — setzt die Bezeichnung je Prüf-ID in den `_form-meta.js`
aus der Anwendungsübersicht.

Die Bezeichnungen der AHB-Extraktion tragen Trennartefakte aus dem DOCX-Zeilenumbruch
(„Bestätigun g Anmeldung", „Informations meldung"). Die Anwendungsübersicht führt
denselben Text sauber als Zellwert. Da die Formular-Metas nach der Konsolidierung die
einzige Datenhaltung der AHB-Struktur sind, wird die Bezeichnung dort korrigiert —
Formular, Vollformular und Validator zeigen dann denselben, lesbaren Text.
"""

from __future__ import annotations

import re
from pathlib import Path

import openpyxl
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)
from spiegel import STAENDE, UEBERSICHT_VERSION  # noqa: E402

GENERATOR = Path("edigen/EdifactGenerator")
REGELWERK = Path("wdb/Wissensdatenbank/Wissensdatenbank/regelwerk")
#: Version der Anwendungsübersicht je Formatstand. Gelesen wird die jüngste Fassung
#: (höchste fileId) — so greift eine Fehlerkorrektur, die mako_wache.py ablegt, ohne
#: dass hier ein Dateiname nachgezogen werden muss.


def _juengste_uebersicht(version: str) -> Path:
    kandidaten = sorted(REGELWERK.glob(f"Anwendungsuebersicht_{version}_LF_*.xlsx"),
                        key=lambda p: int(p.stem.rsplit("_", 1)[-1]))
    return kandidaten[-1] if kandidaten else REGELWERK / f"Anwendungsuebersicht_{version}_LF_fehlt.xlsx"


UEBERSICHT = {fs: _juengste_uebersicht(v) for fs, v in UEBERSICHT_VERSION.items()}


def lade_bezeichnungen(formatstand: str) -> dict[str, str]:
    pfad = UEBERSICHT.get(formatstand)
    if not pfad or not pfad.exists():
        return {}
    wb = openpyxl.load_workbook(pfad, read_only=True, data_only=True)
    ws = wb["Prüf-ID Prozessschritt"]
    zeilen = list(ws.iter_rows(values_only=True))
    kopf = zeilen[0]
    i_pid = next((i for i, k in enumerate(kopf) if k and str(k).startswith("Prüfidentifikator")), None)
    i_bez = next((i for i, k in enumerate(kopf) if k and str(k).startswith("Beschreibung des")), None)
    if i_pid is None or i_bez is None:
        return {}
    namen: dict[str, str] = {}
    for z in zeilen[1:]:
        pid = str(z[i_pid] or "").strip()
        bez = " ".join(str(z[i_bez] or "").split())
        if re.fullmatch(r"\d{5}", pid) and bez:
            namen.setdefault(pid, bez)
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
