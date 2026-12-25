#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_pakete.py — übernimmt die Paketdefinitionen [nP] aus der Pakettabelle des AHB.

Die AHB-Ausdrücke verweisen auf Pakete („[4P0..1]": Paket 4, null- bis einmal). Was ein
Paket voraussetzt, steht in der Tabelle „Paket | Paketvoraussetzung(en) | Bedingungen"
vor den Anwendungsfällen. BDEW_Reader liest sie aus dem PDF und legt sie in die
Zwischendaten jeder Prüf-ID (`pakete`, `paket_texte`). Dieses Werkzeug schreibt sie als
eigenen, maschinell gepflegten Block in die `_bedingungen.js` des Ordners:

    var _ahbPakete = { "4": { "voraussetzung": "[92]", "text": "[92] Wenn SG10 QTY …" } };   // → window.EdiPakete

Ohne Zwischendaten aus dem PDF bleibt der bisherige Block stehen.

Aufruf (Arbeitsordner mit `ahbdaten/` über EDIGEN_ARBEITSORDNER):
    python3 werkzeuge/lies_pakete.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from spiegel import REPO, STAENDE  # noqa: E402
from zwischendaten import ORDNER  # noqa: E402

ANFANG = "// --- Paketdefinitionen aus der AHB-Pakettabelle (maschinell, nicht von Hand pflegen) ---"
ENDE = "// --- Ende Paketdefinitionen ---"


def pakete_aus(daten: dict) -> dict[str, dict] | None:
    """Pakete aus den Zwischendaten einer Prüf-ID; None, wenn sie nicht aus dem PDF stammen."""
    if "paket_texte" not in daten:
        return None
    return {nr.rstrip("P"): {"voraussetzung": "" if voraussetzung == "--" else voraussetzung,
                             "text": daten["paket_texte"][nr]}
            for nr, voraussetzung in daten["pakete"].items()}


def quellname(ahb: dict) -> str:
    """„AHB UTILMD S2.2“: UTILMD mit der Version des MIG, die Strom und Gas unterscheidet."""
    return f"AHB {ahb['format']} {ahb['stand_mig'] if ahb['format'] == 'UTILMD' else ahb['version']}"


def schreibe(datei: Path, pakete: dict[str, dict], quelle: str) -> bool:
    inhalt = datei.read_text(encoding="utf-8")
    i, j = inhalt.find(ANFANG), inhalt.find(ENDE)
    basis = (inhalt[:i].rstrip() + "\n" + inhalt[j + len(ENDE):].lstrip()) if i >= 0 and j > i else inhalt
    basis = basis.rstrip() + "\n"
    # In jeder Datei und als reine Daten auf oberster Ebene, auch ohne Pakete: Der Strukturwächter
    # der Formatwache lässt nur Wertänderungen in Daten zu.
    daten = json.dumps(dict(sorted(pakete.items(), key=lambda kv: int(kv[0]))), ensure_ascii=False, indent=2)
    basis += "\n".join([
        "", ANFANG,
        f"// Quelle: Pakettabelle im {quelle}. Je Paket die Voraussetzung (Ausdruck)",
        "// und die Texte der darin verwendeten Bedingungen.",
        f"var _ahbPakete = {daten};",
        "if (typeof window !== 'undefined') window.EdiPakete = Object.assign(window.EdiPakete || {}, _ahbPakete);",
        ENDE, "",
    ])
    if basis == inhalt:
        return False
    datei.write_text(basis, encoding="utf-8", newline="\n")
    return True


def main() -> int:
    for stand, fv in STAENDE.items():
        for ordner in sorted((REPO / stand).rglob("pruef-ids")):
            datei = ordner / "_bedingungen.js"
            if not datei.exists() or "Servicenachrichten" in ordner.parts:
                continue
            nachricht = ordner.parent.relative_to(REPO / stand)
            # die Pakettabelle gilt für das ganze AHB: jede Prüf-ID der Nachricht führt sie vollständig
            quelle = next(iter(sorted((ORDNER / fv / nachricht / "ahb").glob("*.json"))), None)
            daten = json.loads(quelle.read_text(encoding="utf-8")) if quelle else {}
            pakete = pakete_aus(daten)
            if pakete is None:
                print(f"{str(ordner.relative_to(REPO)):48s} keine Zwischendaten aus dem PDF — unverändert")
                continue
            neu = schreibe(datei, pakete, quellname(daten["quellen"]["ahb"]))
            print(f"{str(ordner.relative_to(REPO)):48s} {len(pakete):3d} Pakete{'  (geschrieben)' if neu else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
