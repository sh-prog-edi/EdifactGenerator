# -*- coding: utf-8 -*-
"""
spiegel.py — gemeinsamer Zugriff auf den Dokumentspiegel (eem/edi_energy_de/FV…).

Ein Ort für die Frage „welche Fassung eines BDEW-Dokuments gilt?" — statt fester
Dateinamen in jedem Leser. Neue Fassungen (Fehlerkorrekturen), die
werkzeuge/mako_wache.py in den Spiegel legt, werden damit ohne Code-Änderung gelesen.

Auswahlregel: höchste fileId (die letzte Zahl im Dateinamen). Die Plattform vergibt
fileIds fortlaufend; die zuletzt veröffentlichte Fassung hat die höchste. Das
Stand-Datum im Namen taugt NICHT als Schlüssel: Eine Fehlerkorrektur, die vor
Gültigkeitsbeginn erscheint (z. B. MSCONS AHB 3.1g, Stand 02.03.2026, gültig ab
01.04.2026), trägt ein älteres Stand-Datum als die Originalfassung, deren Stand der
Scraper mit dem Gültigkeitsbeginn füllt.
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ARBEITSORDNER = Path(os.environ.get("EDIGEN_ARBEITSORDNER", REPO.parent.parent))
SPIEGEL = ARBEITSORDNER / "eem" / "edi_energy_de"

#: Formatstände: EINE Quelle für alle Werkzeuge (werkzeuge/formatstaende.json)
_FORMATSTAENDE = json.loads((Path(__file__).resolve().parent / "formatstaende.json").read_text(encoding="utf-8"))
#: Formatstand des Generators -> Ordner im Spiegel (und in ahbdaten/)
STAENDE = {e["stand"]: e["fv"] for e in _FORMATSTAENDE["staende"]}
#: Formatstand -> Version der Anwendungsübersicht der Prüfidentifikatoren
UEBERSICHT_VERSION = {e["stand"]: e["uebersicht"] for e in _FORMATSTAENDE["staende"]}
#: Kuratierte UTILMD-Ziele (Golden, Regeldateien) je Formatstand: [(stand, "stand/Pfad"), …]
UTILMD_ZIELE = [(st, f"{st}/{z}") for st in STAENDE for z in _FORMATSTAENDE["utilmdZiele"]]
#: Der jüngste Formatstand (Vorgabe für Werkzeuge mit einem Stand)
JUENGSTER = max(STAENDE)


def ahbdaten(stand: str) -> Path:
    """Ordner der AHB-Zwischendaten eines Formatstands (ahbdaten/FV…)."""
    return ARBEITSORDNER / "ahbdaten" / STAENDE[stand]

_FILEID_RE = re.compile(r"_(\d+)\.(?:docx|xlsx|pdf)$", re.I)


def file_id(pfad: Path) -> int:
    m = _FILEID_RE.search(pfad.name)
    return int(m.group(1)) if m else -1


def juengste_fassung(stand: str, muster: str) -> Path | None:
    """Jüngste Fassung (höchste fileId) zu einem glob-Muster im Ordner des Formatstands.

    stand:  „202604" / „202610" oder direkt „FV2610"
    muster: z. B. „MIG_UTILMD_S*.docx"
    """
    fv = STAENDE.get(stand, stand)
    kandidaten = [p for p in (SPIEGEL / fv).glob(muster) if file_id(p) >= 0]
    if not kandidaten:
        return None
    return max(kandidaten, key=lambda p: (file_id(p), p.name))


#: MIG-Dateimuster je Nachrichtenformat (Schlüssel wie in mig-formate.js / sts-struktur.js)
MIG_MUSTER = {
    "APERAK": "MIG_APERAK_*.docx",
    "COMDIS": "MIG_COMDIS_*.docx",
    "CONTRL": "MIG_CONTRL_*.docx",
    "IFTSTA": "MIG_IFTSTA_*.docx",
    "INSRPT": "MIG_INSRPT_*.docx",
    "INVOIC": "MIG_INVOIC_*.docx",
    "MSCONS": "MIG_MSCONS_*.docx",
    "ORDCHG": "MIG_ORDCHG_*.docx",
    "ORDERS": "MIG_ORDERS_*.docx",
    "ORDRSP": "MIG_ORDRSP_*.docx",
    "PARTIN": "MIG_PARTIN_*.docx",
    "PRICAT": "MIG_PRICAT_*.docx",
    "QUOTES": "MIG_QUOTES_*.docx",
    "REMADV": "MIG_REMADV_*.docx",
    "REQOTE": "MIG_REQOTE_*.docx",
    "UTILMD_STROM": "MIG_UTILMD_S*.docx",
    "UTILMD_GAS": "MIG_UTILMD_G*.docx",
    "UTILTS": "MIG_UTILTS_*.docx",
}


def mig(stand: str, format_: str) -> Path | None:
    """Jüngste MIG-Fassung eines Formats im Formatstand (None, wenn keine im Spiegel liegt)."""
    return juengste_fassung(stand, MIG_MUSTER[format_])


if __name__ == "__main__":
    for st in STAENDE:
        for fmt in MIG_MUSTER:
            p = mig(st, fmt)
            print(f"{st} {fmt:13s} {p.name if p else '— fehlt —'}")
