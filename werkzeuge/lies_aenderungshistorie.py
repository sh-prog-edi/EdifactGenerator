#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_aenderungshistorie.py — Änd-IDs aus der Änderungshistorie der BDEW-Dokumente.

Jedes Dokument der Plattform (AHB, MIG, EBD, Codelisten, Allgemeine Festlegungen,
Anwendungsübersicht) schließt mit der Tabelle „Änderungshistorie“: Änd-ID, Ort, Änderungen
(Bisher/Neu), Grund der Anpassung, Status. BDEW_Reader liest sie aus dem PDF nach
`ahbdaten/<FV>/aenderungen.json` (Schritt lies_bdew_pdf.py). Dieses Werkzeug wählt daraus aus
und gibt eine Übersicht, JSON oder Einträge für `_engine/daten/dokumentenstand.js` aus.

### Wozu --stand

**Die Historien verhalten sich nicht gleich.** Beim AHB MSCONS enthält die Korrekturfassung
NUR das Delta (Ausgangsfassung elf Änd-IDs, Korrekturfassung genau eine). Bei der
Anwendungsübersicht ist die Historie KUMULATIV — sie listet auch die Korrekturen vom
29.06.2026 und 12.08.2026 mit.

Maßgeblich ist deshalb allein das Feld **Status** (`Fehler (19.11.2026)`), nicht die
Anwesenheit in der Tabelle. Wer Zeilen zählt, schreibt sich alte Korrekturen als neue an.

### Aufrufe

    # Überblick über alle Dokumente beider Formatstände
    python3 werkzeuge/lies_aenderungshistorie.py

    # Nur die Änderungen einer Korrektur; Dokument nach Namensteil
    python3 werkzeuge/lies_aenderungshistorie.py --stand 19.11.2026
    python3 werkzeuge/lies_aenderungshistorie.py "UTILMD AHB Strom" --formatstand 202610

    # Einträge für dokumentenstand.js (zum Einfügen in aenderungen[])
    python3 werkzeuge/lies_aenderungshistorie.py --stand 19.11.2026 --formatstand 202610 --js

    # Maschinenlesbar
    python3 werkzeuge/lies_aenderungshistorie.py --json befunde.json

    # Selbsttest ohne BDEW-Dokumente
    python3 werkzeuge/lies_aenderungshistorie.py --selbsttest
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import zwischendaten  # noqa: E402
from spiegel import STAENDE, merkmale  # noqa: E402

SCHEMA = "bdew-reader/edigen-aenderungen/1"
#: Anfang der Linie (spiegel.merkmale) → Bezeichnung wie in dokumentenstand.js
BEZEICHNUNGEN = (
    ("EBD", "EBD und Codelisten"), ("allgemeinefestlegungen", "Allgemeine Festlegungen"),
    ("anwendungsbersicht", "Anwendungsuebersicht PI"), ("codelistederartikelnummern", "Codeliste Artikelnummern"),
    ("codelistederkonfigurationen", "Codeliste Konfigurationen"), ("codelistederverwendungszwecke", "Codeliste Verwendungszwecke"),
    ("codelistederobiskennzahlen", "Codeliste OBIS-Kennzahlen und Medien"), ("codelistederlokationsb", "Codeliste Lokationsbündelstrukturen"),
    ("codelistederzeitreihentypen", "Codeliste Zeitreihentypen"), ("codelistedertemperaturanbieter", "Codeliste Temperaturanbieter"),
    ("codelistederstandardlastprofile", "Codeliste Standardlastprofile TU München"),
    ("codelistedereurop", "Codeliste Europäische Ländercodes"))


def dokumente() -> list[tuple[str, dict]]:
    """(Formatstand-Ordner, Dokument) aller gelesenen Dokumente; Dokument: art, name, sha256, eintraege."""
    ergebnis = []
    for fv in STAENDE.values():
        datei = zwischendaten.aenderungen_datei(fv)
        if not datei.exists():
            continue
        daten = json.loads(datei.read_text(encoding="utf-8"))
        if daten.get("schema") != SCHEMA:
            sys.exit(f"ABBRUCH: {datei}: Schema {daten.get('schema')!r}, erwartet {SCHEMA!r}")
        ergebnis += [(fv, d) for d in daten["dokumente"]]
    return ergebnis


def mit_stand(eintraege: list[dict], stand: str) -> list[dict]:
    """Einträge, deren Status dieses Datum (TT.MM.JJJJ) nennt."""
    return [e for e in eintraege if stand in e["status"]]


def dokumentname(name: str) -> str:
    """„UTILMD_AHB_Strom_2_2_Fehlerkorrektur_20261119.pdf“ → „UTILMD AHB Strom 2.2“,
    „EBD_4.3_20261119_99991231_20261119_xoxo_12369.pdf“ → „EBD und Codelisten 4.3“."""
    m = re.match(r"([A-Z]{6})_(AHB|MIG)_(?:(Strom|Gas)_)?(\d+)_(\d+[a-z]?)_", name)
    if m:
        # Die MIG der UTILMD heißen im Dokument S2.2 und G1.2
        sparte = m[3] or ""
        return " ".join(filter(None, [m[1], m[2], sparte, (sparte[:1] if m[2] == "MIG" else "") + f"{m[4]}.{m[5]}"]))
    m = merkmale(name)
    if not m:
        return Path(name).stem
    return next((b for a, b in BEZEICHNUNGEN if m["linie"].startswith(a)), m["linie"]) + f" {m['version']}"


def waehle(suche: str, stand: str, formatstand: str) -> list[dict]:
    """Einträge nach Namensteil des Dokuments, Stand und Formatstand; ein Dokument, das in beiden
    Formatständen gilt, erscheint einmal (beim ersten)."""
    ergebnis, gesehen = [], set()
    fv_stand = {fv: st for st, fv in STAENDE.items()}
    for fv, d in dokumente():
        titel = dokumentname(d["name"])
        if (formatstand and fv_stand[fv] != formatstand) or d["sha256"] in gesehen:
            continue
        gesehen.add(d["sha256"])
        if suche.lower() not in titel.lower() and suche.lower() not in d["name"].lower():
            continue
        ergebnis += [{"dokument": titel, "datei": d["name"], "formatstand": fv_stand[fv], **e}
                     for e in (mit_stand(d["eintraege"], stand) if stand else d["eintraege"])]
    return ergebnis


# ------------------------------------------------------------------ Ausgaben

def als_tabelle(befunde: list[dict]) -> str:
    zeilen = []
    nach_datei: dict[str, list[dict]] = {}
    for b in befunde:
        nach_datei.setdefault(b["datei"], []).append(b)
    for datei, gruppe in nach_datei.items():
        zeilen.append(f"\n### {gruppe[0]['dokument']}   ({datei})")
        zeilen.append(f"    {len(gruppe)} Eintrag/Einträge")
        for b in gruppe:
            zeilen.append(f"    Änd-ID {b['id'] or 'ohne':<8} [{b['status'][:28]}]  S. {b['seite']}")
            if b["ort"]:
                zeilen.append(f"        Ort:    {b['ort'][:150]}")
            if b["grund"]:
                zeilen.append(f"        Grund:  {b['grund'][:150]}")
    return "\n".join(zeilen)


def als_js(befunde: list[dict], datum: str) -> str:
    """Einträge für `aenderungen[]` in _engine/daten/dokumentenstand.js."""
    # Alle Werte stammen aus dem PDF: als JSON-Strings einsetzen (Sicherheitsaudit 3,
    # ASEC-09) — Anführungszeichen, Backslashes und Zeilentrenner sind dann maskiert.
    def js(s: object) -> str:
        return json.dumps(str(s), ensure_ascii=False).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029").replace("</", "<\\/")

    aus = ["    // Maschinell gelesen: werkzeuge/lies_aenderungshistorie.py",
           "    // Vor der Übernahme je Eintrag entscheiden, ob er die Prüfgrundlage",
           "    // berührt — `kurz` ist der Rohtext des Dokuments, nicht die Bewertung."]
    for b in befunde:
        kurz = ": ".join(t for t in (b["ort"], b["grund"]) if t)
        aus.append(
            f'    {{ id: {js(b["id"])}, stand: {js(b["formatstand"])}, '
            f'dok: {js(b["dokument"])}, datum: {js(datum or b["status"])}, '
            f'eingearbeitet: false,\n      kurz: {js(kurz)} }},')
    return "\n".join(aus)


# ----------------------------------------------------------------- Selbsttest

def selbsttest() -> int:
    """Auswahl, Dokumentnamen und JS-Ausgabe an einem kleinen Bestand; deckt die Falle aus dem
    Kopfkommentar ab: eine kumulative Historie mit mehreren Ständen."""
    import tempfile
    fehler = 0

    def pruefe(bedingung: bool, text: str) -> None:
        nonlocal fehler
        print(("  OK  " if bedingung else " FAIL ") + text)
        fehler += 0 if bedingung else 1

    def eintrag(nr: str, status: str, ort: str = "Kapitel 6.4.1", grund: str = 'WiM "Gas"</script>') -> dict:
        return {"id": nr, "ort": ort, "bisher": "alt", "neu": "neu", "grund": grund, "status": status, "seite": 7}

    mscons = {"art": "ahb", "name": "MSCONS_AHB_3_2_Fehlerkorrektur_20261119.pdf", "sha256": "a" * 64,
              "eintraege": [eintrag("27776", "Fehler (19.11.2026)"), eintrag("27164", "Genehmigt")]}
    pid = {"art": "pid", "name": "anwendungsbersichtderprfidentifikatoren_4.0_20261119_99991231_20261119_xoxo_12349.pdf",
           "sha256": "b" * 64, "eintraege": [eintrag("27777", "Fehler (19.11.2026)"), eintrag("27523", "Fehler (12.08.2026)")]}
    ordner = zwischendaten.ORDNER
    with tempfile.TemporaryDirectory() as tmp:
        zwischendaten.ORDNER = Path(tmp)
        try:
            for fv, docs in {"FV2604": [mscons], "FV2610": [mscons, pid]}.items():
                datei = zwischendaten.aenderungen_datei(fv)
                datei.parent.mkdir(parents=True)
                datei.write_text(json.dumps({"schema": SCHEMA, "dokumente": docs}), encoding="utf-8", newline="\n")
            pruefe([b["id"] for b in waehle("", "", "")] == ["27776", "27164", "27777", "27523"],
                   "alle Änd-IDs, Dokument beider Formatstände nur einmal")
            neu = waehle("", "19.11.2026", "202610")
            pruefe([(b["id"], b["formatstand"]) for b in neu] == [("27776", "202610"), ("27777", "202610")],
                   "--stand trennt die neue Korrektur von der kumulativen Historie")
            pruefe([b["id"] for b in waehle("mscons ahb", "", "")] == ["27776", "27164"], "Auswahl nach Namensteil")
        finally:
            zwischendaten.ORDNER = ordner

    for name, soll in ((mscons["name"], "MSCONS AHB 3.2"), (pid["name"], "Anwendungsuebersicht PI 4.0"),
                       ("UTILMD_AHB_Strom_2_2_Fehlerkorrektur_20261119.pdf", "UTILMD AHB Strom 2.2"),
                       ("UTILMD_MIG_Gas_1_2_20261001.pdf", "UTILMD MIG Gas G1.2"),
                       ("ORDERS_AHB_1_1b_Fehlerkorrektur_20261119.pdf", "ORDERS AHB 1.1b"),
                       ("EBD_4.3_20261119_99991231_20261119_xoxo_12369.pdf", "EBD und Codelisten 4.3"),
                       ("codelistederkonfigurationen_1.4_20261119_99991231_20261119_xoxo_12342.pdf", "Codeliste Konfigurationen 1.4")):
        pruefe(dokumentname(name) == soll, f"Dokumentname {soll} ({dokumentname(name)})")
    js = als_js(neu, "19.11.2026")
    pruefe('id: "27776"' in js and "eingearbeitet: false" in js, "JS-Ausgabe trägt Änd-ID und eingearbeitet: false")
    pruefe('WiM \\"Gas\\"<\\/script>' in js, "Anführungszeichen und </ im Kurztext sind entschärft")

    print(f"\n{'SELBSTTEST OK' if fehler == 0 else str(fehler) + ' FEHLER'}")
    return 1 if fehler else 0


# ---------------------------------------------------------------------- CLI

def main() -> int:
    p = argparse.ArgumentParser(description="Änd-IDs der BDEW-Dokumente aus den Zwischendaten")
    p.add_argument("dokument", nargs="?", default="", help="Teil des Dokumentnamens, z. B. „UTILMD AHB“ (ohne: alle)")
    p.add_argument("--stand", default="", help="nur Einträge, deren Status dieses Datum nennt, z. B. 19.11.2026")
    p.add_argument("--formatstand", default="", choices=["", *STAENDE], help="nur Dokumente dieses Formatstands")
    p.add_argument("--js", action="store_true", help="Einträge für dokumentenstand.js aenderungen[] ausgeben")
    p.add_argument("--json", type=Path, help="Befunde als JSON in diese Datei")
    p.add_argument("--selbsttest", action="store_true", help="ohne BDEW-Dokumente prüfen")
    args = p.parse_args()

    if args.selbsttest:
        return selbsttest()
    if not dokumente():
        print("Keine Änderungshistorien in ahbdaten/ — zuerst werkzeuge/lies_bdew_pdf.py ausführen "
              "(BDEW_Reader ab 0.24).", file=sys.stderr)
        return 1
    befunde = waehle(args.dokument, args.stand, args.formatstand)
    if args.json:
        args.json.write_text(json.dumps(befunde, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"{len(befunde)} Eintrag/Einträge -> {args.json}")
    if args.js:
        print(als_js(befunde, args.stand))
    if not args.json and not args.js:
        print(f"{len(befunde)} Eintrag/Einträge" + (f" mit Status {args.stand}" if args.stand else "")
              + f" aus {len({b['datei'] for b in befunde})} Dokument(en)")
        print(als_tabelle(befunde))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
