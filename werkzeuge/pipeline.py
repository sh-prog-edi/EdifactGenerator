#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
pipeline.py — fährt die Datenpipeline eines Extraktionslaufs am Stück
(Umbauplan Phase 4.1/4.4): die dokumentierte Werkzeug-Reihenfolge, dahinter die
Regression. Die Reihenfolge ist damit erzwungen — insbesondere laufen die
Nachbearbeitungen IMMER nach `baue_form_meta.py` (das alle 36 `_form-meta.js`
überschreibt; bekannte Falle: einmal gingen dabei die Zeitscheiben-Ergänzungen
von 31 Prüf-IDs verloren).

Zeitscheiben-Schutz (4.4): Vor dem Lauf wird je UTILMD-Ziel festgehalten, welche
Prüf-IDs Verwendungszeitraum-Felder führen (`RFF_VZ_QUALITAET` in
`pruef-ids/_regeln.js`); nach den Nachbearbeitungen darf diese Menge nicht
geschrumpft sein — sonst bricht die Pipeline mit Befund ab.

Aufruf (aus beliebigem Ordner; der Arbeitsordner mit den Geschwistern
`eem/edi_energy_de/<FV>/` und `ahbdaten/` wird über EDIGEN_ARBEITSORDNER
bestimmt, Standard: zwei Ebenen über dem Repository):

    python3 werkzeuge/pipeline.py                 # kompletter Lauf + Smoke
    python3 werkzeuge/pipeline.py --ab ergaenze_zeitscheiben
    python3 werkzeuge/pipeline.py --nur-pruefen   # nur Zeitscheiben-Bestand + Smoke
    python3 werkzeuge/pipeline.py --volle-regression

Die EBD-Kette läuft seit 05.12.2026 als Schritt `ebd_kette` mit (werkzeuge/ebd_kette.py):
blockweise in eigenen Prozessen, nur wenn im Spiegel eine neuere EBD-DOCX liegt als die
verarbeitete. Ohne das Paket ebdamame bleibt der EBD-Stand unverändert (Warnung).
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import regeln_io  # noqa: E402
import zwischendaten  # noqa: E402
from spiegel import REGELWERK as _REGELWERK, UTILMD_ZIELE  # noqa: E402

REPO = Path(__file__).resolve().parents[1]
ARBEITSORDNER = Path(os.environ.get("EDIGEN_ARBEITSORDNER", REPO.parent.parent))

#: Werkzeug-Reihenfolge des Extraktionslaufs (werkzeuge/LIESMICH.md, erweitert um
#: den Feldauswahl-Abgleich und den Registry-Neubau).
SCHRITTE: list[tuple[str, list[str]]] = [
    # Zwischendaten aus den PDF (BDEW_Reader) mit Vorrang; die DOCX-Leser danach nur für den Rest
    ("bdew_pdf",                 ["werkzeuge/lies_bdew_pdf.py"]),
    ("extrahiere_alle",          ["werkzeuge/extrahiere_alle.py"]),
    # Segmentaufbau aller Formate (ahbdaten -> _engine/daten/mig-aufbau.js); vor der
    # Formular-Meta, die daraus die Stellen wiederholter Datenelemente nimmt
    ("mig_aufbau",               ["werkzeuge/baue_mig_aufbau.py"]),
    ("baue_form_meta",           ["werkzeuge/baue_form_meta.py"]),
    # Vorstufe: liest den STS-Aufbau aus den MIG (ahbdaten/sts_struktur.json + sts-struktur.js)
    ("lies_sts_struktur",        ["werkzeuge/lies_sts_struktur.py"]),
    ("teile_sts_positionen",     ["werkzeuge/teile_sts_positionen.py"]),
    # MIG-Leser (jüngste Fassung je Format aus dem Spiegel, werkzeuge/spiegel.py)
    ("mig_formate",              ["scripts/mig_formate_extractor.py"]),
    ("lies_nad_aufbau",          ["werkzeuge/lies_nad_aufbau.py"]),
    ("saeubere_beschreibungen",  ["werkzeuge/saeubere_beschreibungen.py"]),
    ("aktualisiere_utilmd_regeln", ["werkzeuge/aktualisiere_utilmd_regeln.py"]),
    ("ergaenze_zeitscheiben",    ["werkzeuge/ergaenze_zeitscheiben.py"]),
    ("repariere_bedingungen",    ["werkzeuge/repariere_bedingungen.py"]),
    ("ergaenze_bedingungstexte", ["werkzeuge/ergaenze_bedingungstexte.py"]),
    # Paketdefinitionen [nP] aus der Pakettabelle des AHB (Bedingungs-Hilfe)
    ("pakete",                   ["werkzeuge/lies_pakete.py"]),
    # EBD: Antwortcodes und Prüfschritt-Wege (vor dem Abgleich der Prozess-Meta)
    ("ebd_kette",                ["werkzeuge/ebd_kette.py"]),
    ("korrigiere_prozess_meta",  ["werkzeuge/korrigiere_prozess_meta.py"]),
    ("baue_prozessketten",       ["werkzeuge/baue_prozessketten.py"]),
    # Codelisten (PDF der Formatwache -> pdftotext -layout -> codelisten.js)
    ("codelisten",               ["scripts/codelisten_extractor.py"]),
    # Zulässige Codes je Prüf-ID (ahbdaten -> erlaubte-codes.js), für den Validator
    ("erlaubte_codes",           ["werkzeuge/baue_erlaubte_codes.py"]),
    # Prozessschritte mit EBD je Prüf-ID (ahbdaten -> ebd-schritte.js), für das Formular
    ("ebd_schritte",             ["werkzeuge/baue_ebd_schritte.py"]),
    # Inhalt der AHB und EBD je Formatstand (ahbdaten -> _engine/daten/vergleich), Versionsvergleich
    ("vergleichsdaten",          ["werkzeuge/baue_vergleichsdaten.py"]),
    # Servicenachrichten und abgeleitete Daten (jüngste Fassung je Formatstand);
    # die Validator-Registry wird am Ende des Laufs neu gebaut (siehe main).
    # APERAK-Prüfgrundlagen spaltengetreu (Fehlermeldung/Anerkennungsmeldung) aus dem AHB;
    # vor aperak_ahb, das die ERC-Codes aus der Formular-Meta liest
    ("aperak_regeln",            ["werkzeuge/baue_aperak_regeln.py"]),
    ("aperak_ahb",               ["werkzeuge/lies_aperak_ahb.py"]),
    ("contrl_ahb",               ["werkzeuge/lies_contrl_ahb.py"]),
    # Segmentregeln der drei CONTRL-Anwendungsfälle aus contrl-ahb.js (der allgemeine
    # Tabellenleser erkennt die CONTRL-Tabelle nicht)
    ("contrl_regeln",            ["werkzeuge/baue_contrl_regeln.py"]),
    ("contrl_fehlercodes",       ["werkzeuge/lies_contrl_fehlercodes.py"]),
    # Bedingungstexte APERAK/CONTRL gegen die Bedingungszellen des AHB
    ("service_bedingungen",      ["werkzeuge/korrigiere_service_bedingungen.py"]),
    ("antwort_mappings",         ["scripts/baue_antwort_mappings.py"]),
]

#: Eingaben außerhalb des Repositorys je Schritt (Glob relativ zum Arbeitsordner; eine
#: Liste gilt als erfüllt, wenn mindestens ein Muster trifft). Fehlt eine Eingabe, wird
#: der Schritt übersprungen und am Ende gemeldet — die Daten im Repository bleiben dann
#: auf dem bisherigen Stand (Audit CQ-08).
SPIEGEL = "eem/edi_energy_de/FV*"
REGELWERK = _REGELWERK.as_posix()
EINGABEN: dict[str, list[str]] = {
    "bdew_pdf":                [f"{SPIEGEL}/*.pdf"],
    "extrahiere_alle":         [f"{SPIEGEL}/AHB_*.docx", "ahbdaten/FV*/**/ahb/*.json"],
    "baue_form_meta":          ["ahbdaten/FV*/**/ahb/*.json"],
    "lies_sts_struktur":       [f"{SPIEGEL}/MIG_*.docx", "ahbdaten/FV*/**/mig.json"],
    "teile_sts_positionen":    ["ahbdaten/sts_struktur.json"],
    "mig_formate":             [f"{SPIEGEL}/MIG_*.docx", "ahbdaten/FV*/**/mig.json"],
    "lies_nad_aufbau":         [f"{SPIEGEL}/MIG_UTILMD_*.docx", "ahbdaten/FV*/Stammdaten/UTILMD/*/mig.json"],
    "saeubere_beschreibungen": [f"{REGELWERK}/Anwendungsuebersicht_*.xlsx"],
    "pakete":                  ["ahbdaten/FV*/**/ahb/*.json"],
    "ebd_kette":               [f"{SPIEGEL}/EBD_*.docx"],
    "baue_prozessketten":      [f"{REGELWERK}/Anwendungsuebersicht_*.xlsx"],
    "codelisten":              [f"{REGELWERK}/codelisten/*.pdf", f"{REGELWERK}/codelisten/*.txt",
                                "regelwerk/codelisten/*.pdf", "regelwerk/codelisten/*.txt"],
    "erlaubte_codes":          ["ahbdaten/FV*/**/ahb/*.json"],
    "ebd_schritte":            ["ahbdaten/FV*/**/ahb/*.json"],
    "vergleichsdaten":         ["ahbdaten/FV*/**/ahb/*.json"],
    "aperak_ahb":              [f"{SPIEGEL}/AHB_APERAK*.docx"],
    "contrl_ahb":              [f"{SPIEGEL}/AHB_CONTRL*.docx"],
    "contrl_fehlercodes":      [f"{SPIEGEL}/AHB_CONTRL*.docx"],
    "service_bedingungen":     [f"{SPIEGEL}/AHB_APERAK*.docx", f"{SPIEGEL}/AHB_CONTRL*.docx"],
}


assert set(EINGABEN) <= {n for n, _ in SCHRITTE}, "EINGABEN nennt einen unbekannten Schritt"


def fehlende_eingabe(name: str) -> str | None:
    """Das erste nicht erfüllte Eingabemuster des Schritts (None = alles da)."""
    muster = EINGABEN.get(name)
    if not muster:
        return None
    if any(next(ARBEITSORDNER.glob(m), None) for m in muster):
        return None
    return " oder ".join(muster)


UTILMD_ZIELE = [
    *(rel for _, rel in UTILMD_ZIELE),
]


def zeitscheiben_bestand() -> dict[str, list[str]]:
    """Je UTILMD-Ziel die Prüf-IDs mit Verwendungszeitraum-Feldern in _regeln.js."""
    bestand: dict[str, list[str]] = {}
    for rel in UTILMD_ZIELE:
        pfad = REPO / rel / "pruef-ids" / "_regeln.js"
        if not pfad.exists():
            bestand[rel] = []
            continue
        daten = regeln_io.lade(pfad)[1]
        bestand[rel] = sorted(
            pid for pid, regel in daten.items()
            if any(s.get("id") == "RFF_VZ_QUALITAET" for s in regel.get("segments", []))
        )
    return bestand


def pruefe_zeitscheiben(vorher: dict[str, list[str]]) -> list[str]:
    befunde = []
    nachher = zeitscheiben_bestand()
    for rel, pids in vorher.items():
        fehlen = sorted(set(pids) - set(nachher.get(rel, [])))
        if fehlen:
            befunde.append(f"{rel}: Zeitscheiben-Felder verloren bei {len(fehlen)} "
                           f"Prüf-IDs ({', '.join(fehlen[:8])}{' …' if len(fehlen) > 8 else ''})")
    return befunde


def lauf(befehl: list[str], cwd: Path) -> None:
    print(f"\n=== {' '.join(befehl)}  (cwd={cwd})")
    # Unter Windows ist npm eine .cmd-Datei, die subprocess nur über den vollen Pfad findet
    if befehl and not Path(befehl[0]).is_absolute():
        befehl = [shutil.which(befehl[0]) or befehl[0]] + befehl[1:]
    # Python-Schritte im UTF-8-Modus: Ausgaben und Dateien UTF-8 auch unter Windows (cp1252)
    if befehl and befehl[0] == sys.executable and befehl[1:3] != ["-X", "utf8"]:
        befehl = [befehl[0], "-X", "utf8"] + befehl[1:]
    ergebnis = subprocess.run(befehl, cwd=cwd)
    if ergebnis.returncode != 0:
        sys.exit(f"ABBRUCH: {' '.join(befehl)} endete mit Exit {ergebnis.returncode}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Datenpipeline des EdifactGenerators")
    parser.add_argument("--ab", metavar="SCHRITT",
                        help="erst ab diesem Schritt laufen (Name aus der Reihenfolge)")
    parser.add_argument("--nur-pruefen", action="store_true",
                        help="keine Extraktion: nur Zeitscheiben-Bestand ausgeben und Smoke fahren")
    parser.add_argument("--volle-regression", action="store_true",
                        help="nach dem Lauf die volle Regression statt Smoke")
    parser.add_argument("--ohne-regression", action="store_true",
                        help="Regression am Ende überspringen")
    args = parser.parse_args()

    # Layout-Prüfung: die Werkzeuge erwarten <Arbeitsordner>/edigen/EdifactGenerator.
    erwartet = ARBEITSORDNER / "edigen" / "EdifactGenerator"
    if not args.nur_pruefen and erwartet.resolve() != REPO.resolve():
        sys.exit(
            f"ABBRUCH: Arbeitsordner-Layout nicht gefunden.\n"
            f"  erwartet: {erwartet} -> {REPO}\n"
            f"  Die Werkzeuge sprechen die Geschwisterordner eem/edi_energy_de/ und ahbdaten/\n"
            f"  relativ zum Arbeitsordner an (werkzeuge/LIESMICH.md). Arbeitsordner setzen mit\n"
            f"  EDIGEN_ARBEITSORDNER oder das Repository unter edigen/EdifactGenerator einhängen."
        )

    vorher = zeitscheiben_bestand()
    print("Zeitscheiben-Bestand (Prüf-IDs mit Verwendungszeitraum-Feldern):")
    for rel, pids in vorher.items():
        print(f"  {rel:38s} {len(pids)}")

    uebersprungen: list[tuple[str, str]] = []
    if not args.nur_pruefen:
        zwischendaten.stelle_um()
        aktiv = args.ab is None
        namen = [n for n, _ in SCHRITTE]
        if args.ab and args.ab not in namen:
            sys.exit(f"ABBRUCH: unbekannter Schritt {args.ab!r} (bekannt: {', '.join(namen)})")
        for name, befehl in SCHRITTE:
            if not aktiv and name == args.ab:
                aktiv = True
            if not aktiv:
                print(f"--- übersprungen: {name}")
                continue
            fehlt = fehlende_eingabe(name)
            if fehlt:
                print(f"--- übersprungen: {name} (Eingabe fehlt: {fehlt})")
                uebersprungen.append((name, fehlt))
                continue
            # Skriptpfad absolut (aus dem Repository), Arbeitsverzeichnis = Arbeitsordner:
            # so braucht der Arbeitsordner keinen verlinkten werkzeuge/-Ordner (CI, frische Klone).
            lauf([sys.executable, str(REPO / befehl[0])] + befehl[1:], ARBEITSORDNER)

        befunde = pruefe_zeitscheiben(vorher)
        if befunde:
            for b in befunde:
                print("BEFUND:", b)
            sys.exit("ABBRUCH: Zeitscheiben-Schutz hat Verluste festgestellt — "
                     "Stand prüfen (git diff), ergaenze_zeitscheiben.py erneut fahren.")
        print("\nZeitscheiben-Schutz: kein Verlust.")

        # Registry folgt der (neu gebauten) Formular-Meta.
        lauf([sys.executable, "scripts/baue_validator_registry.py"], REPO)

        if uebersprungen:
            print("\nÜbersprungene Schritte (Daten im Repository unverändert):")
            for name, fehlt in uebersprungen:
                print(f"  {name:26s} Eingabe fehlt: {fehlt}")

    if not args.ohne_regression:
        ziel = "regression" if args.volle_regression else "smoke"
        lauf(["npm", "run", ziel], REPO)


if __name__ == "__main__":
    main()
