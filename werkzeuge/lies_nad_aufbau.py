#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_nad_aufbau.py — liest den qualifierabhängigen Aufbau der NAD-Segmente aus den
BDEW-MIG-Segmentlayouts (UTILMD Strom/Gas, beide Formatstände).

Hintergrund (Protokoll Abschnitt 33): Die Belegung der NAD-Datenelementgruppen hängt
vom Qualifier DE3035 ab — bei der Marktlokationsanschrift (DP/Z59/Z60/Z63) ist C058
benutzt (DE3124, 1. Wiederholung Muss) und C080 „Nicht benutzt", bei den
Kunden-Segmenten (Z09/Z47/Z48/Z65 …) genau umgekehrt. Die pauschale MIG-Feldliste
(mig-formate.js) kennt je Segment+DE nur EINEN Status und kann das nicht abbilden.

Grundlage ist der Segmentaufbau aus den MIG-Zwischendaten (mig.json): je NAD-Segment die
Qualifier-Codes des DE3035 und danach die Datenelementgruppen in Elementreihenfolge
(C082, C058, C080, C059, 3164, C819, 3251, 3207) mit dem BDEW-Status je
Wiederholung (M/R/D/N/O/C).

Ausgabe: _engine/daten/nad-aufbau.js
  var nadAufbau = { "<stand>": { "<format>": { "<qualifier>": {
      "elemente": { "<elementIndex ab 1 hinter dem Qualifier>":
          { "gruppe": "C058", "name": "…", "wdh": [ {"de": "3124", "st": "M"}, … ] } } } } } };

Der Validator (pruefeNadAufbau) prüft damit je NAD-Segment: benutzte/nicht benutzte
Gruppen, Anzahl der Wiederholungen und die Muss-Erstwiederholung.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from spiegel import STAENDE  # noqa: E402
from zwischendaten import mig_datei  # noqa: E402
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)

GENERATOR = Path("edigen/EdifactGenerator")
FORMATE = ("UTILMD_STROM", "UTILMD_GAS")


def aus_zwischendaten(stand: str, schluessel: str) -> dict | None:
    """NAD-Aufbau aus den MIG-Zwischendaten (zwischendaten.mig_datei); None, wenn sie fehlen."""
    datei = mig_datei(STAENDE[stand], schluessel)
    if not datei.exists():
        return None
    ergebnis: dict[str, dict] = {}
    for seg in json.loads(datei.read_text(encoding="utf-8")).get("segmente", []):
        if seg.get("tag") != "NAD" or not seg.get("elemente"):
            continue
        erstes = seg["elemente"][0]
        quals = [c[0] for k in ([erstes] if erstes.get("art") != "C" else erstes.get("komponenten", []))
                 for c in k.get("codes") or []]
        elemente: dict[str, dict] = {}
        for ei, e in enumerate(seg["elemente"][1:], start=1):
            ks = e.get("komponenten") if e.get("art") == "C" else [e]
            elemente[str(ei)] = {"gruppe": e["id"], "name": e.get("name", ""), "st": e.get("status", ""),
                                 "wdh": [{"de": k["id"], "st": k.get("status", "")} for k in ks or []]}
        for q in quals:
            ergebnis.setdefault(q, elemente)
    return ergebnis


if __name__ == "__main__":
    alles: dict[str, dict] = {}
    ziel = GENERATOR / "_engine" / "daten" / "nad-aufbau.js"
    bisher = jsdaten.lies_daten(ziel, name="nadAufbau")
    for stand in STAENDE:
        alles[stand] = {}
        for schluessel in FORMATE:
            bloecke = aus_zwischendaten(stand, schluessel)
            if bloecke:
                alles[stand][schluessel] = bloecke
                print(f"{stand} {schluessel}: {len(bloecke)} NAD-Qualifier")
            elif alt := bisher.get(stand, {}).get(schluessel):
                alles[stand][schluessel] = alt
                print(f"{stand} {schluessel}: keine Zwischendaten, beibehalten")
            else:
                print(f"!! fehlt: {stand} {schluessel}")

    jsdaten.schreibe(ziel, "nadAufbau", alles, tiefe=2, kopf=
        "// nad-aufbau.js - qualifierabhängiger Aufbau der NAD-Segmente laut BDEW-MIG.\n"
        "// Maschinell erzeugt (werkzeuge/lies_nad_aufbau.py) aus den Segmentlayouts der\n"
        "// MIG (UTILMD Strom/Gas, beide Formatstände) - nicht von Hand pflegen.\n"
        "// Je Qualifier (DE3035): Elemente hinter dem Qualifier mit Datenelementgruppe,\n"
        "// BDEW-Status und Status je Wiederholung (M/R/D/N/O/C).",
        nachsatz="if (typeof module !== 'undefined') module.exports = nadAufbau;\n")
    print(f"geschrieben: {ziel}")
