#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_sts_struktur.py — liest den Aufbau des STS-Segments aus den MIG (Zwischendaten).

Hintergrund: Das STS-Segment ist im BDEW-MIG so aufgebaut

    STS + C601 + C555 + C556 [+ C556 [+ C556 …]]
          9015    4405    9013:1131:3055:9012

Die Gruppe C556 („Statusanlaß") wiederholt sich. In UTILMD Strom trägt das
Segment „Transaktionsgrund / Ergänzung / Transaktionsgrund befristete Anmeldung"
drei Wiederholungen mit jeweils dem Datenelement 9013:

    1. Wiederholung: Transaktionsgrund                 (E01, E03, ZX6 …)
    2. Wiederholung: Transaktionsgrundergänzung        (ZW3, ZW4, ZW5 …)
    3. Wiederholung: Ergänzung für Lieferende bei befristeter Anmeldung (E01, E03)

    Beispiel des MIG:  STS+7++E01+ZW4+E03'

Weil alle drei dasselbe Datenelement 9013 führen, wirft die AHB-Auswertung sie in
einen Topf. Diese Datei stellt die Reihenfolge wieder her: Sie liefert je Segment
die C556-Wiederholungen mit ihren zulässigen Codes, sodass Formular, Generator und
Validator jedem Code seine Position zuweisen können.

Aufruf:  python3 werkzeuge/lies_sts_struktur.py [--ziel <js>]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from spiegel import STAENDE  # noqa: E402
from zwischendaten import mig_datei  # noqa: E402
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)

ZIEL = Path("edigen/EdifactGenerator/_engine/daten/sts-struktur.js")

#: Nachrichten mit STS-Segment
NACHRICHTEN = ("UTILMD_STROM", "UTILMD_GAS", "UTILTS", "IFTSTA", "INSRPT", "MSCONS", "ORDRSP", "COMDIS")


def aus_zwischendaten(fv: str, nachricht: str) -> dict | None:
    """STS-Aufbau aus den MIG-Zwischendaten (zwischendaten.mig_datei); None, wenn sie fehlen."""
    datei = mig_datei(fv, nachricht)
    if not datei.exists():
        return None
    mig = json.loads(datei.read_text(encoding="utf-8"))
    segmente = []
    for seg in mig.get("segmente", []):
        if seg.get("tag") != "STS":
            continue
        komposita = []
        for e in seg.get("elemente", []):
            ks = e.get("komponenten") if e.get("art") == "C" else [e]
            komposita.append({
                "komposit": e["id"] if e.get("art") == "C" else "",
                "st": e.get("status", "") if e.get("art") == "C" else "",
                "des": [{"de": k["id"], "st": k.get("status", ""),
                         "fmt": k.get("format", "") if k.get("status") != "N" else "",
                         "name": "Nicht benutzt" if k.get("status") == "N" else k.get("name", ""),
                         "codes": {c[0]: c[1] for c in k.get("codes") or []}} for k in ks or []],
            })
        segmente.append({"id": seg.get("nummer", ""), "section": seg.get("name", ""),
                         "komposita": komposita, "beispiel": (seg.get("beispiel") or "")[:200]})
    return {"quelle": mig.get("quelle", nachricht), "segmente": segmente} if segmente else None


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--ziel", default=str(ZIEL))
    args = p.parse_args()

    ergebnis: dict[str, dict] = {}
    bisher = jsdaten.lies_daten(Path(args.ziel), name="stsStruktur")
    for stand, fv in STAENDE.items():
        ergebnis[stand] = {}
        for nachricht in NACHRICHTEN:
            zwischen = aus_zwischendaten(fv, nachricht)
            if zwischen:
                ergebnis[stand][nachricht] = zwischen
                print(f"{stand} {nachricht}: {len(zwischen['segmente'])} STS-Segmente")
            elif alt := bisher.get(stand, {}).get(nachricht):
                ergebnis[stand][nachricht] = alt
                print(f"{stand} {nachricht}: keine Zwischendaten, beibehalten ({alt.get('quelle')})")
            else:
                print(f"!! fehlt: {stand} {nachricht}")

    ziel = Path(args.ziel)
    # Zwischenstand als JSON: davon lebt werkzeuge/teile_sts_positionen.py
    roh = Path("ahbdaten/sts_struktur.json")
    roh.parent.mkdir(parents=True, exist_ok=True)
    roh.write_text(json.dumps(ergebnis, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    ziel.write_text(
        "// sts-struktur.js - Aufbau des STS-Segments je Nachricht und Formatstand.\n"
        "// Maschinell gelesen mit werkzeuge/lies_sts_struktur.py aus den BDEW-MIG.\n"
        "// Je Segment die Reihenfolge der Komposita (C601/C555/C556) mit ihren\n"
        "// Datenelementen und zulaessigen Codes. Entscheidend fuer UTILMD Strom:\n"
        "// C556 wiederholt sich (Transaktionsgrund / Ergaenzung / befristetes Lieferende),\n"
        "// alle drei mit DE 9013 - Beispiel des MIG: STS+7++E01+ZW4+E03'\n"
        + jsdaten.block("stsStruktur", ergebnis, tiefe=2) + "\n"
        "if (typeof module !== 'undefined') module.exports = stsStruktur;\n",
        encoding="utf-8", newline="\n",
    )
    print(f"-> {ziel} ({ziel.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
