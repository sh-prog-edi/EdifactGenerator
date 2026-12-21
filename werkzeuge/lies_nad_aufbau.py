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

Gelesen wird das Segmentlayout der MIG-DOCX: Jeder NAD-Block beginnt mit der
Segmentkopfzeile „NAD", führt in der DE3035-Zeile die Qualifier-Codes (Spalte
Anwendung/Bemerkung) und danach die Datenelementgruppen in Elementreihenfolge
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
import re
import sys
from pathlib import Path

import docx

sys.path.insert(0, str(Path(__file__).resolve().parent))
from spiegel import ARBEITSORDNER, STAENDE, mig, tabellenfassung_gilt  # noqa: E402
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)

GENERATOR = Path("edigen/EdifactGenerator")
#: Quelle je Formatstand und Sparte: jüngste MIG-Fassung im Dokumentspiegel
#: (werkzeuge/spiegel.py) — Fehlerkorrekturen greifen ohne Code-Änderung.
QUELLEN = {
    stand: {"UTILMD": {"S": mig(stand, "UTILMD_STROM"), "G": mig(stand, "UTILMD_GAS")}}
    for stand in STAENDE
}

#: Zulässige Qualifier-Tokens (DE3035) — gegen das Code-Universum der AHB-Formular-
#: Metas geprüft, damit aus dem Bemerkungstext keine Wörter als Codes gelesen werden.
def lade_qualifier_universum() -> set[str]:
    codes: set[str] = set()
    for datei in GENERATOR.rglob("pruef-ids/_form-meta.js"):
        for eintrag in jsdaten.lies_daten(datei).values():
            for inst in eintrag.get("instanzen", []):
                if inst.get("seg") != "NAD":
                    continue
                for de in inst.get("des", []):
                    if de.get("de") == "3035":
                        codes.update(c[0] for c in (de.get("codes") or []))
    return codes


def dedupliziere(zellen: list[str]) -> list[str]:
    aus: list[str] = []
    for z in zellen:
        if not aus or aus[-1] != z:
            aus.append(z)
    return aus


def lies_bloecke(pfad: Path, universum: set[str]) -> dict:
    """Alle NAD-Blöcke eines MIG: Qualifier -> Elementaufbau."""
    dokument = docx.Document(str(pfad))
    ergebnis: dict[str, dict] = {}
    for tabelle in dokument.tables:
        zeilen = [dedupliziere([re.sub(r"\s+", " ", c.text).strip() for c in r.cells]) for r in tabelle.rows]
        i = 0
        while i < len(zeilen):
            z = zeilen[i]
            # Segmentkopf „NAD" (allein in der ersten Zelle, ohne Beispielapostroph)
            if not (z and z[0] == "NAD"):
                i += 1
                continue
            # Block einlesen bis zum nächsten Segmentkopf oder Beispiel („NAD+…'")
            block: list[list[str]] = []
            j = i + 1
            while j < len(zeilen):
                erste = zeilen[j][0] if zeilen[j] else ""
                if re.fullmatch(r"[A-Z]{3}", erste) or "'" in erste:
                    break
                block.append(zeilen[j])
                j += 1
            eintrag = lies_block(block, universum)
            if eintrag:
                quals, elemente = eintrag
                for q in quals:
                    # Führt ein MIG denselben Qualifier mehrfach (nicht erwartet),
                    # bleibt der erste Block maßgeblich.
                    ergebnis.setdefault(q, elemente)
            i = j
    return ergebnis


def lies_block(block: list[list[str]], universum: set[str]):
    """Ein NAD-Block: ([Qualifier …], {Element -> Aufbau})."""
    quals: list[str] = []
    elemente: dict[str, dict] = {}
    element = 0            # 0 = DE3035; dahinter zählt jedes Composite/Standalone +1
    aktuelle_gruppe: dict | None = None

    def bdew_st(z: list[str]) -> str:
        # Deduplizierte Zeile: [Nr, Name, StdSt, (StdFormat), BdewSt, (BdewFormat), (Bemerkung)]
        # Der BDEW-Status ist der zweite Status-Buchstabe in der Zeile.
        stati = [x for x in z[2:] if re.fullmatch(r"[MRCDONX]", x)]
        return stati[1] if len(stati) >= 2 else (stati[0] if stati else "")

    for z in block:
        if not z:
            continue
        kopf = z[0]
        if kopf == "3035":
            bem = z[-1]
            quals = [t for t in re.findall(r"\b([A-Z]{1,3}\d{0,2})\b", bem) if t in universum]
            continue
        if re.fullmatch(r"C\d{3}", kopf):
            element += 1
            aktuelle_gruppe = {"gruppe": kopf, "name": z[1] if len(z) > 1 else "", "st": bdew_st(z), "wdh": []}
            elemente[str(element)] = aktuelle_gruppe
            continue
        if re.fullmatch(r"\d{4}", kopf):
            # Gruppendatenelemente gehören nur dann zur laufenden Gruppe, wenn ihre
            # DE-Nummer Mitglied der Gruppe ist (C082: 3039/1131/3055; C080 auch
            # 3045); sonst beginnt ein eigenständiges Element (Ort, PLZ, Land …).
            MITGLIEDER = {"C082": {"3039", "1131", "3055"}, "C058": {"3124"},
                          "C080": {"3036", "3045"}, "C059": {"3042"}, "C819": {"3229"}}
            if (aktuelle_gruppe is not None
                    and kopf in MITGLIEDER.get(aktuelle_gruppe["gruppe"], set())):
                aktuelle_gruppe["wdh"].append({"de": kopf, "st": bdew_st(z)})
            else:
                element += 1
                elemente[str(element)] = {"gruppe": kopf, "name": z[1] if len(z) > 1 else "",
                                          "st": bdew_st(z), "wdh": [{"de": kopf, "st": bdew_st(z)}]}
                aktuelle_gruppe = None
            continue
        # sonstige Zeilen (Beschreibungstexte) beenden die laufende Gruppe nicht
    if not quals or not elemente:
        return None
    return quals, elemente


def aus_zwischendaten(stand: str, schluessel: str) -> dict | None:
    """NAD-Aufbau aus den MIG-Zwischendaten (ahbdaten/mig/<FV>/<FORMAT>.json), wenn
    vorhanden — dieselbe Ausgabe wie der DOCX-Leser, ohne Gruppen-Mitgliedertabelle."""
    datei = ARBEITSORDNER / "ahbdaten" / "mig" / STAENDE[stand] / f"{schluessel}.json"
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
    universum = lade_qualifier_universum()
    print(f"Qualifier-Universum aus den AHB-Metas: {len(universum)} Codes")
    alles: dict[str, dict] = {}
    ziel = GENERATOR / "_engine" / "daten" / "nad-aufbau.js"
    bisher = jsdaten.lies_daten(ziel, name="nadAufbau")
    # nad-aufbau.js führt keine Quelle; maßgeblich ist die MIG-Fassung, aus der
    # mig-formate.js (läuft vorher) gelesen wurde.
    mig_quellen = jsdaten.lies_daten(GENERATOR / "_engine" / "daten" / "mig-formate.js", name="migFormate")
    for stand, formate in QUELLEN.items():
        alles[stand] = {}
        for format_, sparten in formate.items():
            for sparte, pfad in sparten.items():
                schluessel = f"{format_}_{ 'STROM' if sparte == 'S' else 'GAS' }"
                bloecke = aus_zwischendaten(stand, schluessel)
                if bloecke:
                    alles[stand][schluessel] = bloecke
                    print(f"{stand} {schluessel}: {len(bloecke)} NAD-Qualifier (Zwischendaten)")
                    continue
                if pfad is None:
                    print(f"!! fehlt: {stand} {format_} {sparte}")
                    continue
                alt = bisher.get(stand, {}).get(schluessel)
                quelle_bisher = mig_quellen.get(stand, {}).get(schluessel, {}).get("quelle")
                if alt and not tabellenfassung_gilt(Path(pfad).name, quelle_bisher):
                    alles[stand][schluessel] = alt
                    print(f"{stand} {schluessel}: beibehalten ({quelle_bisher}; {Path(pfad).name} nicht jünger)")
                    continue
                bloecke = lies_bloecke(Path(pfad), universum)
                alles[stand][schluessel] = bloecke
                print(f"{stand} {schluessel}: {len(bloecke)} NAD-Qualifier "
                      f"({', '.join(sorted(bloecke)[:8])}{' …' if len(bloecke) > 8 else ''})")

    jsdaten.schreibe(ziel, "nadAufbau", alles, tiefe=2, kopf=
        "// nad-aufbau.js - qualifierabhängiger Aufbau der NAD-Segmente laut BDEW-MIG.\n"
        "// Maschinell erzeugt (werkzeuge/lies_nad_aufbau.py) aus den Segmentlayouts der\n"
        "// MIG-DOCX (UTILMD Strom/Gas, beide Formatstände) - nicht von Hand pflegen.\n"
        "// Je Qualifier (DE3035): Elemente hinter dem Qualifier mit Datenelementgruppe,\n"
        "// BDEW-Status und Status je Wiederholung (M/R/D/N/O/C).",
        nachsatz="if (typeof module !== 'undefined') module.exports = nadAufbau;\n")
    print(f"geschrieben: {ziel}")
