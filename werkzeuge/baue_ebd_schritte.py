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

Der zweite Block nennt je Prüf-ID mit mehreren Schritten, auf welche Nachricht welcher Schritt
antwortet. Damit wählt das Formular den Schritt vor, wenn eine Antwort aus einer Nachricht entsteht:

    var ebdAntwortAuf = { "202610": { "33002": { "31010": [["G", 0]], … } } };

Je Eintrag: Sparte (S, G, SG) und Nummer des Schritts in `ebdSchritte`; nennt die Übersicht zum
Schritt keinen der Verweise, steht statt der Nummer sein Sequenzdiagramm — der Schritt zählt mit,
sonst sähe der andere eindeutig aus. Ein Schritt antwortet auf die Prüf-ID der Spalte „Reaktion auf
Prüfidentifikator"; ohne Angabe auf den letzten Schritt der Gegenseite davor im selben
Sequenzdiagramm und in derselben Sparte.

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
from jsdaten import block, lies_daten, schreibe

ZIEL = REPO / "_engine" / "daten" / "ebd-schritte.js"
VARIABLE = "ebdSchritte"
ANTWORT_AUF = "ebdAntwortAuf"
KOPF = """// ebd-schritte.js - Prozessschritte je Prüf-ID mit dem dort genannten EBD bzw. der Codeliste,
// maschinell erzeugt (werkzeuge/baue_ebd_schritte.py) aus der Anwendungsübersicht der
// Prüfidentifikatoren. Je Schritt: Sequenzdiagramm, Schrittnummer, Aktion, von, an, Verweise.
// ebdAntwortAuf: Prüf-ID -> beantwortete Prüf-ID -> [Sparte, Nummer des Schritts oder, ohne
// Verweis, sein Sequenzdiagramm].
"""
NACHSATZ = f"""if (typeof window !== 'undefined') {{ window.{VARIABLE} = {VARIABLE}; window.{ANTWORT_AUF} = {ANTWORT_AUF}; }}
if (typeof module !== 'undefined') module.exports = {VARIABLE};
if (typeof module !== 'undefined') module.exports.antwortAuf = {ANTWORT_AUF};
"""
RE_VERWEIS = re.compile(r"^(?:E|S|G|GS)_\d{3,4}$")


def mehrfach_verweise(zeilen: list[dict]) -> set[str]:
    """Verweise der Stellen (Segment-ID, Datenelement), die mehr als einen nennen."""
    stellen: dict[tuple, set[str]] = {}
    for z in zeilen:
        if z["data_element"] in ("1131", "1082") and RE_VERWEIS.match(z["value_pool_entry"] or ""):
            stellen.setdefault((z["segment_group_key"], z["segment_id"], z["data_element"]), set()).add(z["value_pool_entry"])
    return {v for s in stellen.values() if len(s) > 1 for v in s}


def kopf(s: dict) -> list[str]:
    return [" ".join(str(s[k] or "").split()) for k in ("sequenzdiagramm", "prozessschritt", "aktion", "von", "an")]


def schritte(daten: dict) -> list[list]:
    verweise = mehrfach_verweise(daten["lines"])
    ergebnis: list[list] = []
    for s in daten["prozessschritte"]:
        ebd = [v for v in [*s["ebd"], *s["codelisten"]] if v in verweise]
        if not ebd:
            continue
        gleich = next((e for e in ergebnis if e[:5] == kopf(s)), None)
        if gleich:
            gleich[5] += [v for v in ebd if v not in gleich[5]]
        else:
            ergebnis.append([*kopf(s), ebd])
    return ergebnis


def sparten(s: dict) -> str:
    return ("S" if s["sparte_strom"] else "") + ("G" if s["sparte_gas"] else "")


def nummer(schritt: str) -> int | None:
    m = re.match(r"\d+", schritt)
    return int(m[0]) if m else None


def antwort_auf(ziel: str, liste: list[list], alle: dict[str, list[dict]]) -> dict[str, list[list]]:
    """Beantwortete Prüf-ID -> Schritte von `ziel`, die auf sie antworten."""
    ergebnis: dict[str, list[list]] = {}
    for s in alle[ziel]:
        seq, schritt, _, von, an = kopf(s)
        nr = nummer(schritt)
        if not seq or nr is None:
            continue
        for sparte in sparten(s):
            davor = [(nummer(k[1]), pid) for pid, andere in alle.items() if pid != ziel for a in andere
                     if sparte in sparten(a) and (k := kopf(a))[0] == seq and (k[3], k[4]) == (an, von)
                     and nummer(k[1]) is not None and nummer(k[1]) < nr]
            genannt = set(re.findall(r"\b\d{5}\b", str(s["reaktion_auf"] or "")))
            letzter = max((n for n, _ in davor), default=None)
            quellen = genannt or {pid for n, pid in davor if n == letzter}
            wo = next((i for i, e in enumerate(liste) if e[:5] == kopf(s) and set(e[5]) & {*s["ebd"], *s["codelisten"]}), seq)
            for quelle in quellen:
                eintraege = ergebnis.setdefault(quelle, [])
                gleich = next((e for e in eintraege if e[1] == wo), None)
                if not gleich:
                    eintraege.append([sparte, wo])
                elif sparte not in gleich[0]:
                    gleich[0] = "SG"
    return {q: ergebnis[q] for q in sorted(ergebnis) if any(isinstance(e[1], int) for e in ergebnis[q])}


def baue_stand(ordner: Path) -> tuple[dict, dict] | None:
    """(Schritte je Prüf-ID, beantwortete Nachrichten je Prüf-ID) oder None ohne Prozessschritte."""
    ergebnis, alle = {}, {}
    for datei in sorted(ordner.glob("*.json")):
        daten = json.loads(datei.read_text(encoding="utf-8"))
        if not isinstance(daten, dict) or "prozessschritte" not in daten:
            continue
        alle[datei.stem] = daten["prozessschritte"]
        if liste := schritte(daten):
            ergebnis[datei.stem] = liste
    antworten = {p: a for p, l in ergebnis.items() if len(l) > 1 and (a := antwort_auf(p, l, alle))}
    return (ergebnis, antworten) if alle else None


def main() -> int:
    ergebnis = lies_daten(ZIEL, leer={}, name=VARIABLE)
    antworten = lies_daten(ZIEL, leer={}, name=ANTWORT_AUF)
    for stand, fv in STAENDE.items():
        neu = baue_stand(ARBEITSORDNER / "ahbdaten" / fv)
        if neu is None:
            print(f"{stand}: keine Prozessschritte in ahbdaten/{fv} — unverändert")
            continue
        ergebnis[stand], antworten[stand] = neu
        print(f"{stand}: {len(neu[0])} Prüf-IDs, {sum(map(len, neu[0].values()))} Prozessschritte, "
              f"{sum(map(len, neu[1].values()))} Paare Nachricht/Antwort")
    if not ergebnis:
        return 0
    geaendert = schreibe(ZIEL, VARIABLE, dict(sorted(ergebnis.items())), KOPF,
                         block(ANTWORT_AUF, dict(sorted(antworten.items())), tiefe=2) + "\n" + NACHSATZ, tiefe=2)
    print(f"-> {ZIEL.relative_to(REPO)}{'' if geaendert else ' (unverändert)'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
