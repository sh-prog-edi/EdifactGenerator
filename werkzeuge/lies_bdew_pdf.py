#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_bdew_pdf.py — Zwischendaten `ahbdaten/` aus den PDF der BDEW-Dokumente (BDEW_Reader).

Erster Schritt der Pipeline. Nimmt je Formatstand die maßgeblichen PDF aus dem Spiegel
(`eem/edi_energy_de/<FV>/`, Auswahl: spiegel.aktuelle_dokumente), schreibt das Manifest und
ruft das Sammelkommando `formatstand` des BDEW_Reader auf (https://github.com/sh-prog-edi/BDEW_Reader,
eigenes Repository). Ergebnis: je Prüf-ID eine Datei mit `meta.vorrang`, dazu MIG, EBD und
Codelisten je Formatstand und die Änd-IDs aller Dokumente (`aenderungen.json`).

Ort des BDEW_Reader: Umgebungsvariable BDEW_READER (Ordner des Repositorys) oder installiertes
Paket `bdew_reader`. Ohne beides wird der Schritt mit Hinweis übersprungen, `ahbdaten/` bleibt.

Sind PDF und Leser dieselben wie beim letzten Lauf, wird nicht neu gelesen (--erzwingen).

Aufruf:  python3 werkzeuge/lies_bdew_pdf.py [--erzwingen] [--jobs N] [--nur-manifest]
Exit:    0 in Ordnung oder Befunde (Bericht: ausgabe/wache/pdf.md), 2 ein PDF ist nicht lesbar —
         dann bleibt `ahbdaten/`, wie es war; Bericht und Job-Ausgabe `unlesbar` nennen das Dokument.
         Ebenso 2, wenn einem Format gegenüber dem Repository Prüf-IDs in größerer Zahl fehlen
         (`zu_viele`): Sonst entfielen ihre Daten, ohne dass ein Wächter anschlägt.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import jsdaten  # noqa: E402
import zwischendaten  # noqa: E402
from mako_wache import github_output  # noqa: E402
from spiegel import ARBEITSORDNER, REPO, STAENDE, UEBERSICHT_VERSION, aktuelle_dokumente, merkmale  # noqa: E402

ARBEIT = ARBEITSORDNER / "ausgabe" / "bdew_pdf"
AUSGABE = REPO / "ausgabe" / "wache"
STAND = zwischendaten.ORDNER / "bdew_pdf_stand.json"
#: Linie (spiegel.merkmale) → Dokumentart des Manifests; Dokumente anderer Linien liest niemand
ARTEN = (("AHB_", "ahb"), ("MIG_", "mig"), ("EBD", "ebd"), ("codeliste", "codeliste"),
         ("allgemeinefestlegungen", "af"), ("anwendungsbersicht", "pid"))
#: ab 0.20 Ablage nach zwischendaten.py, ab 0.21 Wortlaut der Pakettabelle (lies_pakete.py),
#: ab 0.22 Verweise und Hinweise der EBD-Codelisten (baue_ebd_daten.py),
#: ab 0.23 AHB von APERAK und CONTRL (service_ahb.py),
#: ab 0.24 Änderungshistorie aller Dokumente (lies_aenderungshistorie.py),
#: ab 0.25 Anwendungsübersicht (saeubere_beschreibungen.py, baue_prozessketten.py, baue_antwort_mappings.py)
#: ab 0.26 gilt ein Dokument ohne Inhalt als nicht lesbar, Zeit- und Speichergrenze je Dokument
MINDESTENS = (0, 26)
REGISTRY = REPO / "_engine" / "daten" / "validator-registry.js"
#: Die Anwendungsübersicht 3.3 nennt kein EBD je Prozessschritt; es kommt aus dieser Fassung
OHNE_EBD = {"3.3"}


def art(linie: str) -> str | None:
    return next((a for anfang, a in ARTEN if linie.startswith(anfang)), None)


def dokumentname(name: str) -> str:
    """Name, unter dem BDEW_Reader liest: MIG und AHB wie auf der Plattform veröffentlicht
    („UTILMD_AHB_Strom_2_2_Fehlerkorrektur_20261119.pdf“), übrige unverändert."""
    m = merkmale(name)
    if not m or not m["linie"].startswith(("AHB_", "MIG_")):
        return name
    typ, format_, *sparte = m["linie"].split("_")
    zusatz = ["Fehlerkorrektur"] if m["fehlerkorrektur"] else ["ausserordentliche"] if m["ausserordentlich"] else []
    return "_".join([format_, typ, *sparte, m["version"].lstrip("SG").replace(".", "_"), *zusatz, m["stand"]]) + ".pdf"


def sha256(pfad: Path) -> str:
    with pfad.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def baue_manifest() -> dict:
    """Manifest über alle Formatstände, deren Ordner PDF enthält (Pfade absolut)."""
    staende = {}
    for stand, fv in STAENDE.items():
        dokumente = [{"art": art(linie), "datei": str(p.resolve()), "name": dokumentname(p.name), "sha256": sha256(p)}
                     for linie, p in aktuelle_dokumente(stand, "pdf").items() if art(linie)]
        if dokumente:
            staende[fv] = {"dokumente": dokumente}
    # EBD je Prozessschritt aus dem nächsten Formatstand, dessen Übersicht es führt
    versionen = {fv: UEBERSICHT_VERSION[stand] for stand, fv in STAENDE.items() if fv in staende}
    for fv, version in versionen.items():
        if version in OHNE_EBD:
            vorlage = next((x for x, v in versionen.items() if x > fv and v not in OHNE_EBD), None)
            if vorlage:
                staende[fv]["ebd_je_schritt_aus"] = vorlage
    return {"schema": "bdew-reader/manifest/1", "formatstaende": staende}


def leser() -> tuple[dict, str] | None:
    """(Umgebung, Version) für den Aufruf des BDEW_Reader; None, wenn er nicht gefunden wird."""
    umgebung = dict(os.environ)
    ordner = os.environ.get("BDEW_READER")
    if ordner:
        quelle = Path(ordner) / "src"
        if not (quelle / "bdew_reader").is_dir():
            sys.exit(f"ABBRUCH: BDEW_READER={ordner}: Ordner src/bdew_reader nicht gefunden")
        umgebung["PYTHONPATH"] = str(quelle.resolve())
    elif importlib.util.find_spec("bdew_reader") is None:
        return None
    lauf = subprocess.run([sys.executable, "-X", "utf8", "-m", "bdew_reader.cockpit", "--version"], env=umgebung,
                          capture_output=True, text=True, encoding="utf-8")
    if lauf.returncode:
        sys.exit(f"ABBRUCH: BDEW_Reader startet nicht: {lauf.stderr.strip()[-400:]}")
    version = lauf.stdout.split()[-1]
    if tuple(map(int, version.split(".")[:2])) < MINDESTENS:
        sys.exit(f"ABBRUCH: BDEW_Reader {version} ist zu alt, gebraucht wird {'.'.join(map(str, MINDESTENS))} "
                 "oder neuer (im Ordner des BDEW_Reader: git pull)")
    return umgebung, version


def unlesbar(bericht: dict) -> dict[str, list[str]]:
    """{Dokumentname: Befunde} der Dokumente, die der BDEW_Reader nicht lesen konnte."""
    return {d["name"]: d["befunde"] for d in reversed(bericht["dokumente"]) if d["ergebnis"] == "nicht lesbar"}


def fehlende_pruefis(registry: list[dict], stand: str, vorhanden: set[str]) -> dict[str, tuple[list[str], int]]:
    """{Format: (fehlende Prüf-IDs, bisherige Anzahl)} — bisher im Repository, jetzt in keinem AHB gelesen."""
    ergebnis = {}
    for e in registry:
        bisher = {p for p in e["pruefis"] if re.fullmatch(r"\d{5}", p)}
        if e["stand"] == stand and (fehlt := sorted(bisher - vorhanden)):
            ergebnis[f"{e['format']} {e['sparte']}".strip()] = fehlt, len(bisher)
    return ergebnis


def zu_viele(fehlt: int, bisher: int) -> bool:
    """Einzelne Prüf-IDs streicht der BDEW mit einer Korrektur; fehlen alle oder mehr als ein Zehntel
    (mindestens drei), hat der Leser das AHB nicht verstanden."""
    return fehlt == bisher or (fehlt > 2 and fehlt * 10 > bisher)


def ahb_name(format_: str, dokumente: list[dict]) -> str:
    """Name des AHB zu „UTILMD Strom“ bzw. „ORDERS“ im Manifest."""
    typ, _, sparte = format_.partition(" ")
    anfang = f"{typ}_AHB_" + (f"{sparte}_" if sparte else "")
    return next((d["name"] for d in dokumente if d["art"] == "ahb" and d["name"].startswith(anfang)), format_)


def bericht_md(bericht: dict, version: str, fehlend: dict[str, dict] | None = None) -> str:
    z = []
    for fv, formate in (fehlend or {}).items():
        for format_, (pruefis, bisher) in formate.items():
            z.append(f"* {fv}, {format_}: {len(pruefis)} von {bisher} bisherigen Prüf-IDs fehlen"
                     + (" — **Lauf abgebrochen**" if zu_viele(len(pruefis), bisher) else "")
                     + f" ({', '.join(pruefis[:12])}{' …' if len(pruefis) > 12 else ''})")
    if z:
        z = ["## Prüf-IDs fehlen in den gelesenen AHB", "", *z, ""]
    if defekt := unlesbar(bericht):
        z += ["## PDF nicht lesbar — Daten bleiben auf dem bisherigen Stand", ""]
        for name in sorted(defekt):
            z += [f"* {name}", *(f"  * {b}" for b in defekt[name][:12])]
        z.append("")
    if bericht["formatstaende"]:
        z += [f"## Aus den PDF gelesen (BDEW_Reader {version})", ""]
    for fv, s in bericht["formatstaende"].items():
        n = sum(d["formatstand"] == fv for d in bericht["dokumente"])
        z.append(f"* {fv}: {n} Dokumente, {s['pruefis']} Prüf-IDs")
        z += [f"  * Befund: {b}" for b in s["befunde"]]
    auffaellig = {d["name"]: d for d in bericht["dokumente"] if d["ergebnis"] not in ("in Ordnung", "nicht lesbar")}
    if auffaellig:
        z += ["", "Dokumente mit Befunden der Leser — Stellen im PDF ansehen:", ""]
        for name, d in auffaellig.items():
            z.append(f"* {name}: {d['ergebnis']}")
            z += [f"  * {b}" for b in d["befunde"][:12]]
    return "\n".join(z) + "\n"


def main() -> int:
    p = argparse.ArgumentParser(description="Zwischendaten aus den BDEW-PDF (BDEW_Reader)")
    p.add_argument("--erzwingen", action="store_true", help="auch lesen, wenn PDF und Leser unverändert sind")
    p.add_argument("--jobs", type=int, default=os.cpu_count() or 1, help="gleichzeitig gelesene Dokumente")
    p.add_argument("--nur-manifest", action="store_true", help="nur das Manifest schreiben")
    a = p.parse_args()

    manifest = baue_manifest()
    if not manifest["formatstaende"]:
        print("Keine PDF im Spiegel — ahbdaten/ bleibt unverändert.")
        return 0
    ARBEIT.mkdir(parents=True, exist_ok=True)
    datei = ARBEIT / "manifest.json"
    datei.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    print(f"Manifest: {datei} ("
          + ", ".join(f"{fv} {len(s['dokumente'])} PDF" for fv, s in manifest["formatstaende"].items()) + ")")
    if a.nur_manifest:
        return 0
    gefunden = leser()
    if gefunden is None:
        print("ÜBERSPRUNGEN: BDEW_Reader nicht gefunden (Umgebungsvariable BDEW_READER auf den Ordner des "
              "Repositorys setzen) — ahbdaten/ bleibt unverändert.")
        return 0
    umgebung, version = gefunden
    # Pfade gehören nicht zum Stand: derselbe Bestand an anderer Stelle ist derselbe Stand
    stand = {"leser": version, "formatstaende": {
        fv: {"ebd_je_schritt_aus": s.get("ebd_je_schritt_aus"), "dokumente": {d["name"]: d["sha256"] for d in s["dokumente"]}}
        for fv, s in manifest["formatstaende"].items()}}
    if not a.erzwingen and STAND.exists() and json.loads(STAND.read_text(encoding="utf-8")) == stand:
        print(f"PDF und BDEW_Reader {version} unverändert seit dem letzten Lauf — nicht neu gelesen (--erzwingen).")
        return 0
    zwischendaten.stelle_um()
    STAND.unlink(missing_ok=True)
    bericht = ARBEIT / "bericht.json"
    bericht.unlink(missing_ok=True)
    code = subprocess.run([sys.executable, "-X", "utf8", "-m", "bdew_reader.cockpit", "formatstand", str(datei), "--ausgabe", str(zwischendaten.ORDNER),
                           "--arbeit", str(ARBEIT), "--jobs", str(a.jobs), "--bericht", str(bericht)], env=umgebung).returncode
    unvollstaendig: set[str] = set()
    if bericht.exists():
        AUSGABE.mkdir(parents=True, exist_ok=True)
        inhalt = json.loads(bericht.read_text(encoding="utf-8"))
        fehlend = {}
        if inhalt["formatstaende"]:                      # leer, wenn ein PDF nicht lesbar ist
            registry = jsdaten.lies_daten(REGISTRY, leer=[], name="validatorRegistry")
            for st, fv in STAENDE.items():
                if fv in manifest["formatstaende"]:
                    fehlend[fv] = fehlende_pruefis(registry, st, {p.stem for p in zwischendaten.pruefi_dateien(fv)})
                    unvollstaendig |= {ahb_name(f, manifest["formatstaende"][fv]["dokumente"])
                                       for f, (pruefis, bisher) in fehlend[fv].items() if zu_viele(len(pruefis), bisher)}
        text = bericht_md(inhalt, version, fehlend)
        github_output(unlesbar=",".join(sorted({*unlesbar(inhalt), *unvollstaendig})))
        (AUSGABE / "pdf.md").write_text(text, encoding="utf-8", newline="\n")
        print("\n" + text)
    if code not in (0, 1) or not bericht.exists():
        print("ABBRUCH: BDEW_Reader hat keine Zwischendaten geschrieben — ahbdaten/ bleibt auf dem bisherigen Stand.")
        return 2
    if unvollstaendig:
        print(f"ABBRUCH: unvollständig gelesen: {', '.join(sorted(unvollstaendig))}. ahbdaten/ ist unvollständig und wird "
              "beim nächsten Lauf neu gelesen; im Repository ändert sich nichts.")
        return 2
    STAND.write_text(json.dumps(stand, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
