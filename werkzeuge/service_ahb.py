#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
service_ahb.py — AHB der Servicenachrichten (APERAK, CONTRL) aus den Zwischendaten.

Beide AHB haben keine Prüfidentifikatoren, sondern Anwendungsfälle mit Namen („Fehlermeldung",
„Syntaxfehlermeldung in der Nachricht"). BDEW_Reader liest sie aus dem PDF und legt sie je Nachricht
in einer Datei ab (`ahbdaten/<FV>/Servicenachrichten/<Nachricht>/ahb_dokument.json`).

Gemeinsame Grundlage für baue_aperak_regeln, lies_aperak_ahb, lies_contrl_ahb und
korrigiere_service_bedingungen; kein eigener Aufruf.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import zwischendaten  # noqa: E402
from spiegel import STAENDE  # noqa: E402


def lade(stand: str, nachricht: str) -> dict | None:
    """AHB einer Nachricht im Formatstand („202610"); None ohne Zwischendaten."""
    datei = zwischendaten.ahb_dokument_datei(STAENDE[stand], nachricht)
    return json.loads(datei.read_text(encoding="utf-8")) if datei.exists() else None


def juengstes(nachricht: str) -> dict | None:
    """AHB aus dem jüngsten Formatstand, für den es Zwischendaten gibt."""
    return next((d for stand in sorted(STAENDE, reverse=True) if (d := lade(stand, nachricht))), None)


def instanzen(fall: dict) -> list[dict]:
    """Segmente eines Anwendungsfalls in Dokumentreihenfolge:
    {"sg", "seg", "expr", "section", "sgExpr", "des": [{"de", "name", "expr", "codes": [[Code, Name, Status]]}]}.

    `sgExpr` ist der Status der Gruppenwiederholung, zu der das Segment gehört. Ein Datenelement, das im
    Segment mehrfach steht (UCI DE0007 für Absender und Empfänger), ergibt mehrere Einträge."""
    ergebnis: list[dict] = []
    abschnitt, gruppen = "", {}
    akt: dict | None = None
    for z in fall["zeilen"]:
        status = z["status"]
        if z["art"] == "abschnitt":
            abschnitt = z["abschnitt"]
        elif z["art"] == "segmentgruppe":
            if status:
                gruppen[z["gruppe"]] = status
        elif z["art"] == "segment":
            akt = {"sg": z.get("gruppe"), "seg": z["segment"], "expr": status, "section": abschnitt, "des": []}
            if akt["sg"]:
                akt["sgExpr"] = gruppen.get(akt["sg"], "")
            ergebnis.append(akt)
        elif akt is not None:
            de = akt["des"][-1] if akt["des"] else None
            code = z.get("code")
            if (z["art"] == "datenelement" or de is None or de["de"] != z["de"]
                    or code in [c[0] for c in de["codes"]]):
                de = {"de": z["de"], "name": z.get("beschreibung", ""), "expr": status, "codes": []}
                akt["des"].append(de)
            if code:
                de["codes"].append([code, z.get("beschreibung", ""), status])
    return ergebnis
