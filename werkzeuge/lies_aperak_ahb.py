#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_aperak_ahb.py — Fehlercodes und Auswertungsregeln der APERAK aus dem
BDEW-AHB APERAK; erzeugt `_engine/daten/aperak-ahb.js`.

Hintergrund (Protokoll Abschnitt 78): Die negative APERAK meldet einen
Verarbeitbarkeitsfehler über SG4 ERC DE9321 (Codes Z10…Z44) und beschreibt den
Fehlerort über Freitextsegmente. Anders als bei der CONTRL gibt es keinen
numerischen Segment-/DE-Zeiger — der AHB definiert dafür aber ein AUSWERTBARES
Format der „Ortsangabe des AHB-Fehlers":

  FTX+Z02, erstes DE4440 : Bezeichnung des Segments, genau wie in der Spalte
                           „Name" der Nachrichtenbeschreibung.
  FTX+Z02, zweites DE4440: das fehlerhafte Segment aus dem Geschäftsvorfall —
                           „beginnt immer mit der Segmentbezeichnung und umfasst
                           alle Zeichen bis ausschließlich dem Segment-Endezeichen"
                           (MIG APERAK zu SG5 FTX+Z02).

Das zweite DE4440 ist damit roher Segmenttext und lässt sich unmittelbar in der
Ursprungsnachricht wiederfinden — die Grundlage für eine echte Positionsanzeige.

Die Ortsangabe ist bei sieben Fehlercodes Pflicht (Z21, Z29, Z35, Z38, Z39, Z40, Z41).
Das ergibt sich aus den Bedingungen am Segment SG5 FTX+Z02: „Muss [5] ∨ [7] ∨ …", dazu
[5] „Wenn SG4 ERC+Z29 vorhanden." usw.

Je Formatstand die Fassung aus den Zwischendaten (service_ahb.py; BDEW_Reader, PDF) —
FV2604 AHB APERAK 1.0, FV2610 AHB APERAK 1.1. Fehlen sie, bleibt der bisherige Stand.

Aufruf:  python3 werkzeuge/lies_aperak_ahb.py
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "werkzeuge"))
from spiegel import STAENDE  # noqa: E402
import service_ahb  # noqa: E402
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)
ZIEL = REPO / "_engine" / "daten" / "aperak-ahb.js"

RE_ERC = re.compile(r"^Wenn SG4 ERC\+(Z\d{2}) vorhanden\b")


def lies(ahb: dict) -> dict:
    """{"quelle", "fehlercodes": [[Code, Bezeichnung, Verwendung]], "mitOrtsangabe", "bedingungen"}"""
    fall = next(f for f in ahb["anwendungsfaelle"] if f["name"] == "Fehlermeldung")
    segmente = service_ahb.instanzen(fall)
    bedingungen = ahb["bedingungen"]
    codes = [c for s in segmente if s["seg"] == "ERC" for d in s["des"] if d["de"] == "9321" for c in d["codes"]]
    ortsangabe = set()
    for s in segmente:
        if s["seg"] == "FTX" and any(c[0] == "Z02" for d in s["des"] for c in d["codes"]):
            for nr in re.findall(r"\[(\d+)\]", s["expr"]):
                if m := RE_ERC.match(bedingungen.get(nr, "")):
                    ortsangabe.add(m[1])
    return {"quelle": ahb["meta"]["quelle"], "fehlercodes": sorted(codes), "mitOrtsangabe": sorted(ortsangabe),
            "bedingungen": dict(sorted(bedingungen.items(), key=lambda kv: int(kv[0])))}


def schreibe(daten: dict[str, dict]) -> None:
    neuester = max(daten)
    zeilen = [
        "// _engine/daten/aperak-ahb.js",
        "// " + "-" * 66,
        "// Fehlercodes und Auswertungsregeln der APERAK (SG4 ERC DE9321) aus dem",
        "// BDEW-AHB APERAK, je Formatstand.",
        "//",
        "// MASCHINELL ERZEUGT durch werkzeuge/lies_aperak_ahb.py — nicht von Hand pflegen.",
    ]
    for stand, d in sorted(daten.items()):
        zeilen.append(f"// Quelle {stand}: {d['quelle']}")
    zeilen += [
        "//",
        "// Anders als die CONTRL kennt die APERAK keinen numerischen Segment-/DE-Zeiger.",
        "// Der Fehlerort steht als Freitext im FTX+Z02 (Ortsangabe des AHB-Fehlers):",
        "//   erstes DE4440  = Segmentbezeichnung laut Nachrichtenbeschreibung,",
        "//   zweites DE4440 = das fehlerhafte Segment im Rohtext (ohne Endezeichen).",
        "// Das zweite DE4440 ist damit unmittelbar in der Ursprungsnachricht auffindbar.",
        "// " + "-" * 66,
        "// Je Formatstand: fehlercodes [code, Bezeichnung, Verwendungsmarke laut AHB],",
        "// mitOrtsangabe (Codes, bei denen der AHB FTX+Z02 verlangt), bedingungen.",
        jsdaten.block("aperakAhbStaende", daten),
        "",
        f"// Ohne Formatstand gilt der jüngste ({neuester}).",
        f"var aperakAhb = aperakAhbStaende[\"{neuester}\"];",
        "",
        "function _aperakDaten(stand) {",
        "  return (stand && aperakAhbStaende[stand]) || aperakAhb || {};",
        "}",
        "",
        "// Klartext zu einem ERC-Fehlercode; leer, wenn der AHB ihn nicht führt.",
        "function aperakFehlertext(code, stand) {",
        "  var liste = _aperakDaten(stand).fehlercodes || [];",
        "  for (var i = 0; i < liste.length; i++)",
        "    if (liste[i][0] === String(code)) return liste[i][1];",
        '  return "";',
        "}",
        "",
        "// Verlangt der AHB zu diesem Code eine Ortsangabe (FTX+Z02)?",
        "function aperakBrauchtOrtsangabe(code, stand) {",
        "  return (_aperakDaten(stand).mitOrtsangabe || []).indexOf(String(code)) >= 0;",
        "}",
        "",
        'if (typeof module !== "undefined")',
        "  module.exports = {",
        "    aperakAhb: aperakAhb,",
        "    aperakAhbStaende: aperakAhbStaende,",
        "    aperakFehlertext: aperakFehlertext,",
        "    aperakBrauchtOrtsangabe: aperakBrauchtOrtsangabe,",
        "  };",
        "",
    ]
    ZIEL.write_text("\n".join(zeilen), encoding="utf-8", newline="\n")


def main() -> None:
    argparse.ArgumentParser(description=__doc__,
                            formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    bisher = jsdaten.lies_daten(ZIEL, name="aperakAhbStaende")
    daten: dict[str, dict] = {}
    for stand in STAENDE:
        ahb = service_ahb.lade(stand, "APERAK")
        if ahb is None:
            # sonst fiele der Formatstand aus der Datei
            if stand in bisher:
                daten[stand] = bisher[stand]
            print(f"{stand}: keine Zwischendaten zum AHB APERAK — "
                  + ("bisheriger Stand bleibt" if stand in bisher else "übersprungen"))
            continue
        daten[stand] = d = lies(ahb)
        if not d["fehlercodes"] or not d["mitOrtsangabe"]:
            sys.exit(f"{stand}: ERC-Codes oder Pflicht-Ortsangaben fehlen in {d['quelle']}")
        print(f"{stand}: {d['quelle']} — {len(d['fehlercodes'])} ERC-Codes, Ortsangabe bei "
              f"{', '.join(d['mitOrtsangabe'])}, {len(d['bedingungen'])} Bedingungen")
    if not daten:
        sys.exit("Kein AHB APERAK gefunden")
    schreibe(daten)
    print(f"Ziel: {ZIEL.relative_to(REPO)}")


if __name__ == "__main__":
    main()
