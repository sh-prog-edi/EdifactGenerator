#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_ebd_schritte.py — zu welchem Prozessschritt gehört welches EBD?

Nennt das AHB an einer Stelle mehrere EBD oder Codelisten (REMADV 33002: 27), hängt das richtige
oft am Prozess und an den Marktrollen. Die Anwendungsübersicht der Prüfidentifikatoren nennt beides
je Prozessschritt. Dieses Werkzeug schreibt daraus `_engine/daten/ebd-schritte.js` für das
Auswahlfeld „Prozessschritt" im Formular:

    var ebdSchritte = { "202610": { "33002": [
        ["Kapazitätsabrechnung …", "3b", "Zahlungsablehnung", "KN", "NB", ["G_0079"]], … ] } };

Nur Prüf-IDs mit mehreren Verweisen an einer Stelle und nur Schritte, die einen dieser Verweise
nennen. Die Übersicht ist nicht vollständig (33004 E_0406 fehlt dort) — sie darf deshalb nur
vorauswählen, nie ausschließen.

Quelle: `prozessschritte` und `lines` der Zwischendaten `ahbdaten/<FV>/<Prüfi>.json`. Formatstände
ohne `prozessschritte` bleiben unverändert.

Aufruf (Arbeitsordner mit `ahbdaten/` über EDIGEN_ARBEITSORDNER):
    python3 werkzeuge/baue_ebd_schritte.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from baue_erlaubte_codes import ARBEITSORDNER, REPO, STAENDE
from jsdaten import lies_daten, schreibe

ZIEL = REPO / "_engine" / "daten" / "ebd-schritte.js"
VARIABLE = "ebdSchritte"
KOPF = """// ebd-schritte.js - Prozessschritte je Prüf-ID mit dem dort genannten EBD bzw. der Codeliste,
// maschinell erzeugt (werkzeuge/baue_ebd_schritte.py) aus der Anwendungsübersicht der
// Prüfidentifikatoren. Je Schritt: Sequenzdiagramm, Schrittnummer, Aktion, von, an, Verweise.
"""
NACHSATZ = f"""if (typeof window !== 'undefined') window.{VARIABLE} = {VARIABLE};
if (typeof module !== 'undefined') module.exports = {VARIABLE};
"""
RE_VERWEIS = re.compile(r"^(?:E|S|G|GS)_\d{3,4}$")


def mehrfach_verweise(zeilen: list[dict]) -> set[str]:
    """Verweise der Stellen (Segment-ID, Datenelement), die mehr als einen nennen."""
    stellen: dict[tuple, set[str]] = {}
    for z in zeilen:
        if z["data_element"] in ("1131", "1082") and RE_VERWEIS.match(z["value_pool_entry"] or ""):
            stellen.setdefault((z["segment_group_key"], z["segment_id"], z["data_element"]), set()).add(z["value_pool_entry"])
    return {v for s in stellen.values() if len(s) > 1 for v in s}


def schritte(daten: dict) -> list[list]:
    verweise = mehrfach_verweise(daten["lines"])
    ergebnis: list[list] = []
    for s in daten["prozessschritte"]:
        ebd = [v for v in [*s["ebd"], *s["codelisten"]] if v in verweise]
        if not ebd:
            continue
        kopf = [" ".join(str(s[k] or "").split()) for k in ("sequenzdiagramm", "prozessschritt", "aktion", "von", "an")]
        gleich = next((e for e in ergebnis if e[:5] == kopf), None)
        if gleich:
            gleich[5] += [v for v in ebd if v not in gleich[5]]
        else:
            ergebnis.append([*kopf, ebd])
    return ergebnis


def baue_stand(ordner: Path) -> dict | None:
    ergebnis, vorhanden = {}, False
    for datei in sorted(ordner.glob("*.json")):
        daten = json.loads(datei.read_text(encoding="utf-8"))
        if not isinstance(daten, dict) or "prozessschritte" not in daten:
            continue
        vorhanden = True
        if liste := schritte(daten):
            ergebnis[datei.stem] = liste
    return ergebnis if vorhanden else None


def main() -> int:
    ergebnis = lies_daten(ZIEL, leer={}, name=VARIABLE)
    for stand, fv in STAENDE.items():
        neu = baue_stand(ARBEITSORDNER / "ahbdaten" / fv)
        if neu is None:
            print(f"{stand}: keine Prozessschritte in ahbdaten/{fv} — unverändert")
            continue
        ergebnis[stand] = neu
        print(f"{stand}: {len(neu)} Prüf-IDs, {sum(map(len, neu.values()))} Prozessschritte")
    if not ergebnis:
        return 0
    geaendert = schreibe(ZIEL, VARIABLE, dict(sorted(ergebnis.items())), KOPF, NACHSATZ, tiefe=2)
    print(f"-> {ZIEL.relative_to(REPO)}{'' if geaendert else ' (unverändert)'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
