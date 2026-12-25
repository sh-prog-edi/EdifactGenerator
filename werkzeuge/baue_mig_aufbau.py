#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
baue_mig_aufbau.py — Segmentaufbau aller Formate als eine Datenquelle (Audit CQ-01).

Liest die MIG-Zwischendaten `ahbdaten/<FV>/<Gruppierung>/<Nachricht>/mig.json` aller Formatstände und
schreibt `_engine/daten/mig-aufbau.js`:

    var migAufbau = {
      "segmente": { "CAV": [["7111", "1131", "3055", "7110", "7110"]], … },
      "ungenutzt": { "STS": [[1, 0], [1, 1]], … },
      "spaeteresVorkommen": { "CAV 7110": ["Z19", "Z20"], … }
    };

- `segmente`: je Segment die Elemente in MIG-Reihenfolge, je Element die Folge der
  Datenelemente (einfaches Datenelement = ein Eintrag). Daraus ergibt sich die Stelle
  [Element, Komponente] jedes Datenelements, 0-basiert hinter dem Segmentkennzeichen.
- `ungenutzt`: Stellen, die in keinem Format genutzt sind (MIG-Status „N“). Bei einem
  Datenelement, das im Segment mehrfach vorkommt (STS DE1131 in C555 und C556), zählt
  die erste genutzte Stelle.
- `spaeteresVorkommen`: für Datenelemente, die im Segment mehrfach stehen, die Codes, die
  nur an einem späteren Vorkommen stehen (CAV+Z91: erstes DE7110 Art des MSB Z39–Z41,
  zweites Art der Leistungserbringung Z19/Z20).

Daraus leiten ab: der DECODER des Validators, `ahb_form_meta` (Stellen wiederholter
Datenelemente) und `baue_contrl_regeln` (UNH/UCI/UCM/UCS/UCD). Ohne MIG-Zwischendaten
bleibt die vorhandene Datei unverändert (Hinweis, Exit 0).

Bearbeiter: Claude — 20.12.2026
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from jsdaten import lies_daten, schreibe  # noqa: E402
from spiegel import REPO, STAENDE  # noqa: E402
from zwischendaten import ORDNER, mig_dateien  # noqa: E402

ZIEL = REPO / "_engine" / "daten" / "mig-aufbau.js"
VARIABLE = "migAufbau"

KOPF = """// mig-aufbau.js - Segmentaufbau (Element -> Datenelementfolge) aus den MIG aller Formate.
// MASCHINELL ERZEUGT durch werkzeuge/baue_mig_aufbau.py - nicht von Hand pflegen.
// Stellen [Element, Komponente] sind 0-basiert hinter dem Segmentkennzeichen."""
NACHSATZ = "if (typeof module !== 'undefined') module.exports = migAufbau;\n"


def sammle(dateien: dict[str, Path]) -> tuple[dict, list[str]]:
    elemente: dict[str, dict[int, list[str]]] = {}
    genutzt: dict[str, set[tuple[int, int]]] = {}
    spaeter: dict[str, list[str]] = {}
    konflikte: list[str] = []
    for name, datei in dateien.items():
        for seg in json.loads(datei.read_text(encoding="utf-8")).get("segmente", []):
            tag = seg["tag"]
            el = elemente.setdefault(tag, {})
            gn = genutzt.setdefault(tag, set())
            je_vorkommen: dict[str, list[set[str]]] = {}
            for ei, e in enumerate(seg.get("elemente", [])):
                ks = e.get("komponenten") if e.get("art") == "C" else [e]
                ids = [k["id"] for k in ks or []]
                alt = el.get(ei)
                kurz, lang = sorted([alt or [], ids], key=len)
                if lang[:len(kurz)] != kurz:
                    konflikte.append(f"{name} {tag} Element {ei}: {alt} / {ids}")
                    continue
                el[ei] = lang
                for ki, k in enumerate(ks or []):
                    if k.get("status") != "N" and e.get("status") != "N":
                        gn.add((ei, ki))
                    je_vorkommen.setdefault(k["id"], []).append({c[0] for c in k.get("codes") or []})
            # Codes, die in dieser Segmentinstanz nur an einem späteren Vorkommen stehen
            for de, mengen in je_vorkommen.items():
                for c in sorted(set().union(*mengen[1:]) - mengen[0]) if len(mengen) > 1 else []:
                    liste = spaeter.setdefault(f"{tag} {de}", [])
                    if c not in liste:
                        liste.append(c)
    segmente = {t: [v[i] for i in sorted(v)] for t, v in sorted(elemente.items())}
    ungenutzt = {}
    for t, liste in segmente.items():
        frei = [[ei, ki] for ei, ks in enumerate(liste) for ki in range(len(ks)) if (ei, ki) not in genutzt[t]]
        if frei:
            ungenutzt[t] = frei
    return {"segmente": segmente, "ungenutzt": ungenutzt,
            "spaeteresVorkommen": dict(sorted(spaeter.items()))}, konflikte


# ---------------------------------------------------------------- Auswertung (auch für andere Werkzeuge)
def lade(pfad: Path = ZIEL) -> dict:
    return lies_daten(pfad, name=VARIABLE)


def stellen(tag: str, daten: dict | None = None) -> list[tuple[str, int, int]]:
    """[(DE, Element, Komponente)] des Segments in MIG-Reihenfolge."""
    daten = lade() if daten is None else daten
    return [(de, ei, ki) for ei, ks in enumerate((daten.get("segmente") or {}).get(tag, []))
            for ki, de in enumerate(ks)]


def zweites_vorkommen(daten: dict | None = None) -> dict[tuple[str, str], set[str]]:
    """{(Segment, DE): Codes, die laut MIG zu einem späteren Vorkommen gehören}."""
    daten = lade() if daten is None else daten
    return {tuple(k.split()): set(v) for k, v in daten.get("spaeteresVorkommen", {}).items()}


def main() -> int:
    dateien = {f"{fv}/{name}": datei for fv in STAENDE.values() for name, datei in mig_dateien(fv).items()}
    if not dateien:
        print(f"Hinweis: keine MIG-Zwischendaten unter {ORDNER} — "
              f"{ZIEL.name} bleibt unverändert")
        return 0
    daten, konflikte = sammle(dateien)
    for k in konflikte:
        print("WIDERSPRUCH", k)
    geaendert = schreibe(ZIEL, VARIABLE, daten, KOPF, NACHSATZ, tiefe=2)
    print(f"{len(dateien)} MIG-Dateien, {len(daten['segmente'])} Segmente, "
          f"{len(daten['spaeteresVorkommen'])} mehrfach belegte DE -> {ZIEL.relative_to(REPO)}"
          f"{'' if geaendert else ' (unverändert)'}")
    return 1 if konflikte else 0


if __name__ == "__main__":
    sys.exit(main())
