#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
zwischendaten.py — Ablage der Zwischendaten `ahbdaten/`: Formatstand / Gruppierung / Nachricht.

    ahbdaten/FV2610/Stammdaten/UTILMD/Strom/ahb/55001.json     je Prüfidentifikator
    ahbdaten/FV2610/Servicenachrichten/APERAK/ahb_dokument.json  AHB ohne Prüfidentifikatoren (APERAK, CONTRL)
    ahbdaten/FV2610/Stammdaten/UTILMD/Strom/mig.json           Segmentaufbau des Formats
    ahbdaten/FV2610/Stammdaten/UTILMD/Strom/mig_dokument.json  MIG, wie es im Dokument steht
    ahbdaten/FV2610/Codelisten/codelisten.json                 eigenständige Codelisten
    ahbdaten/FV2610/Codelisten/EBD/ebd.json                    EBD-Dokument
    ahbdaten/FV2610/anwendungsuebersicht.json                  Anwendungsübersicht der Prüfidentifikatoren
    ahbdaten/FV2610/aenderungen.json                           Änderungshistorie (Änd-IDs) aller Dokumente

Dieselbe Gliederung wie die Datenordner des Repositorys (`202610/Stammdaten/UTILMD/Strom`). Alle
Werkzeuge lesen und schreiben über dieses Modul; BDEW_Reader legt seine Ausgabe genauso ab.

Bis 25.12.2026 lagen alle Prüf-IDs eines Formatstands in einem Ordner (`ahbdaten/FV2610/55001.json`),
MIG, EBD und Codelisten daneben. `stelle_um()` verschiebt einen solchen Bestand; Pipeline und
`lies_bdew_pdf.py` rufen es selbst auf.

Aufruf:  python3 werkzeuge/zwischendaten.py      alten Bestand umstellen
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from spiegel import ARBEITSORDNER, REPO, STAENDE  # noqa: E402

ORDNER = ARBEITSORDNER / "ahbdaten"
#: Nachricht ohne Datenordner im Repository
OHNE_GRUPPIERUNG = "Weitere"

_QUELLE_DOKUMENT = re.compile(r"^([A-Z]{6}) AHB (?:(Strom|Gas) )?")        # „UTILMD AHB Strom 2.2 …“ (PDF)
_QUELLE_DATEI = re.compile(r"^AHB_([A-Z]{6})_([SG]?)\d")                   # „AHB_UTILMD_S2.2_….docx“


def nachrichtenordner(formatname: str) -> Path:
    """„UTILMD_STROM“ → Stammdaten/UTILMD/Strom; Gruppierung aus den Datenordnern des Repositorys."""
    nachricht, _, sparte = formatname.partition("_")
    gruppe = next((p.parent.name for stand in STAENDE for p in sorted((REPO / stand).glob(f"*/{nachricht}"))), OHNE_GRUPPIERUNG)
    return Path(gruppe, nachricht, *([sparte.capitalize()] if sparte else []))


def formatname(quelle: str) -> str | None:
    """Format aus `meta.quelle` einer Prüf-ID-Datei: „UTILMD_STROM“, „ORDERS“; None, wenn nicht erkennbar."""
    m = _QUELLE_DOKUMENT.match(quelle) or _QUELLE_DATEI.match(quelle)
    if not m:
        return None
    sparte = {"Strom": "_STROM", "S": "_STROM", "Gas": "_GAS", "G": "_GAS"}.get(m[2] or "", "")
    return m[1] + sparte


def pruefi_dateien(fv: str) -> list[Path]:
    """Alle Prüf-ID-Dateien eines Formatstands, nach Prüf-ID sortiert."""
    return sorted((ORDNER / fv).glob("**/ahb/*.json"), key=lambda p: p.name)


def pruefi_datei(fv: str, pruefi: str) -> Path | None:
    """Datei einer Prüf-ID, gleich bei welcher Nachricht; None, wenn es keine gibt."""
    for tiefe in ("*/*", "*/*/*"):
        for datei in (ORDNER / fv).glob(f"{tiefe}/ahb/{pruefi}.json"):
            return datei
    return None


def neue_pruefi_datei(fv: str, quelle: str, pruefi: str) -> Path:
    """Ort für eine noch nicht vorhandene Prüf-ID-Datei aus dem Dokument `quelle`."""
    name = formatname(quelle)
    return ORDNER / fv / (nachrichtenordner(name) if name else Path(OHNE_GRUPPIERUNG)) / "ahb" / f"{pruefi}.json"


def ahb_dokument_datei(fv: str, name: str) -> Path:
    return ORDNER / fv / nachrichtenordner(name) / "ahb_dokument.json"


def mig_datei(fv: str, name: str) -> Path:
    return ORDNER / fv / nachrichtenordner(name) / "mig.json"


def mig_dateien(fv: str, art: str = "mig") -> dict[str, Path]:
    """{Formatname: Datei} aller MIG eines Formatstands (`art`: mig oder mig_dokument), nach Name sortiert."""
    gefunden = {}
    for datei in (ORDNER / fv).glob(f"**/{art}.json"):
        teile = datei.relative_to(ORDNER / fv).parts[1:-1]
        gefunden["_".join([teile[0], *(t.upper() for t in teile[1:])])] = datei
    return dict(sorted(gefunden.items()))


def codelisten_datei(fv: str) -> Path:
    return ORDNER / fv / "Codelisten" / "codelisten.json"


def ebd_datei(fv: str) -> Path:
    return ORDNER / fv / "Codelisten" / "EBD" / "ebd.json"


def aenderungen_datei(fv: str) -> Path:
    return ORDNER / fv / "aenderungen.json"


def uebersicht_datei(fv: str) -> Path:
    return ORDNER / fv / "anwendungsuebersicht.json"


def anwendungsuebersicht(fv: str) -> dict | None:
    """Anwendungsübersicht der Prüfidentifikatoren (BDEW_Reader, Kommando pid): `dokument` und
    `prozessschritte` in der Reihenfolge des Dokuments, leere Zellen als ""; None ohne Datei."""
    datei = uebersicht_datei(fv)
    return json.loads(datei.read_text(encoding="utf-8")) if datei.exists() else None


def stelle_um() -> int:
    """Bestand in der Ablage bis 25.12.2026 in die neue verschieben. Liefert die Zahl der Dateien;
    was schon am neuen Ort liegt oder nicht zuzuordnen ist, bleibt stehen und wird genannt."""
    ziele: list[tuple[Path, Path | None]] = []
    for fv in STAENDE.values():
        for datei in sorted((ORDNER / fv).glob("*.json")):
            if datei in (aenderungen_datei(fv), uebersicht_datei(fv)):
                continue
            quelle = (json.loads(datei.read_text(encoding="utf-8")).get("meta") or {}).get("quelle", "")
            ziele.append((datei, neue_pruefi_datei(fv, quelle, datei.stem) if formatname(quelle) else None))
        for art in ("mig", "mig_dokument"):
            for datei in sorted((ORDNER / art / fv).glob("*.json")):
                ziele.append((datei, ORDNER / fv / nachrichtenordner(datei.stem) / f"{art}.json"))
        for art, ziel in (("codelisten", codelisten_datei(fv)), ("ebd", ebd_datei(fv))):
            if (datei := ORDNER / art / f"{fv}.json").exists():
                ziele.append((datei, ziel))
    verschoben = 0
    geblieben = []
    for datei, ziel in ziele:
        if ziel is None or ziel.exists():
            geblieben.append(datei.relative_to(ORDNER).as_posix())
            continue
        ziel.parent.mkdir(parents=True, exist_ok=True)
        datei.rename(ziel)
        verschoben += 1
    for ordner in [*(ORDNER / a / fv for a in ("mig", "mig_dokument") for fv in STAENDE.values()),
                   *(ORDNER / a for a in ("mig", "mig_dokument", "codelisten", "ebd"))]:
        if ordner.is_dir() and not any(ordner.iterdir()):
            ordner.rmdir()
    if verschoben:
        print(f"ahbdaten/: {verschoben} Dateien nach Formatstand/Gruppierung/Nachricht umgestellt")
    if geblieben:
        print(f"ahbdaten/: {len(geblieben)} Dateien der früheren Ablage nicht umgestellt "
              f"({', '.join(geblieben[:6])}{' …' if len(geblieben) > 6 else ''})")
    return verschoben


if __name__ == "__main__":
    if not stelle_um():
        print("ahbdaten/: nichts umzustellen")
