#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_bdew_pdf.py — Zwischendaten `ahbdaten/` aus den PDF der BDEW-Dokumente (BDEW_Reader).

Erster Schritt der Pipeline. Nimmt je Formatstand die maßgeblichen PDF aus dem Spiegel
(`eem/edi_energy_de/<FV>/`, Auswahl: spiegel.aktuelle_dokumente), schreibt das Manifest und
ruft das Sammelkommando `formatstand` des BDEW_Reader auf (https://github.com/sh-prog-edi/BDEW_Reader,
eigenes Repository). Ergebnis: je Prüf-ID eine Datei mit `meta.vorrang`, dazu MIG, EBD und
Codelisten je Formatstand. Die DOCX-Leser ergänzen danach nur, was dort fehlt.

Ort des BDEW_Reader: Umgebungsvariable BDEW_READER (Ordner des Repositorys) oder installiertes
Paket `bdew_reader`. Ohne beides wird der Schritt mit Hinweis übersprungen, `ahbdaten/` bleibt.

Sind PDF und Leser dieselben wie beim letzten Lauf, wird nicht neu gelesen (--erzwingen).

Aufruf:  python3 werkzeuge/lies_bdew_pdf.py [--erzwingen] [--jobs N] [--nur-manifest]
Exit:    0 in Ordnung oder Befunde (Bericht: ausgabe/wache/pdf.md), 2 ein PDF ist nicht lesbar
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import zwischendaten  # noqa: E402
from spiegel import ARBEITSORDNER, REPO, STAENDE, UEBERSICHT_VERSION, aktuelle_dokumente, merkmale  # noqa: E402

ARBEIT = ARBEITSORDNER / "ausgabe" / "bdew_pdf"
AUSGABE = REPO / "ausgabe" / "wache"
STAND = zwischendaten.ORDNER / "bdew_pdf_stand.json"
#: Linie (spiegel.merkmale) → Dokumentart des Manifests; Dokumente anderer Linien liest niemand
ARTEN = (("AHB_", "ahb"), ("MIG_", "mig"), ("EBD", "ebd"), ("codeliste", "codeliste"),
         ("allgemeinefestlegungen", "af"), ("anwendungsbersicht", "pid"))
#: ab 0.20 Ablage nach zwischendaten.py, ab 0.21 Wortlaut der Pakettabelle (lies_pakete.py),
#: ab 0.22 Verweise und Hinweise der EBD-Codelisten (baue_ebd_daten.py),
#: ab 0.23 AHB von APERAK und CONTRL (service_ahb.py)
MINDESTENS = (0, 23)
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


def abweichende_fassungen() -> list[str]:
    """Dokumente, deren DOCX im Spiegel eine andere Fassung ist als das PDF — dann fehlt eine der beiden Dateien."""
    zeilen = []
    for stand, fv in STAENDE.items():
        pdf, docx = aktuelle_dokumente(stand, "pdf"), aktuelle_dokumente(stand, "docx")
        for linie in sorted(set(docx)):
            d = merkmale(docx[linie].name)
            if linie not in pdf:
                if pdf:
                    zeilen.append(f"{fv} {linie}: kein PDF im Spiegel (DOCX fileId {d['fileId']})")
                continue
            p = merkmale(pdf[linie].name)
            if any(d[k] != p[k] for k in ("version", "stand", "fehlerkorrektur", "ausserordentlich")):
                zeilen.append(f"{fv} {linie}: DOCX {d['version']} Stand {d['stand']} (fileId {d['fileId']}), "
                              f"PDF {p['version']} Stand {p['stand']} (fileId {p['fileId']})")
    return zeilen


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


def bericht_md(bericht: dict, version: str, abweichend: list[str]) -> str:
    z = [f"## Aus den PDF gelesen (BDEW_Reader {version})", ""]
    for fv, s in bericht["formatstaende"].items():
        n = sum(d["formatstand"] == fv for d in bericht["dokumente"])
        z.append(f"* {fv}: {n} Dokumente, {s['pruefis']} Prüf-IDs")
        z += [f"  * Befund: {b}" for b in s["befunde"]]
    auffaellig = {d["name"]: d for d in bericht["dokumente"] if d["ergebnis"] != "in Ordnung"}
    if auffaellig:
        z += ["", "Dokumente mit Befunden der Leser — Stellen im PDF ansehen:", ""]
        for name, d in auffaellig.items():
            z.append(f"* {name}: {d['ergebnis']}")
            z += [f"  * {b}" for b in d["befunde"][:12]]
    if abweichend:
        z += ["", "PDF und DOCX im Spiegel sind nicht dieselbe Fassung:", "", *(f"* {a}" for a in abweichend)]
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
    if bericht.exists():
        AUSGABE.mkdir(parents=True, exist_ok=True)
        text = bericht_md(json.loads(bericht.read_text(encoding="utf-8")), version, abweichende_fassungen())
        (AUSGABE / "pdf.md").write_text(text, encoding="utf-8", newline="\n")
        print("\n" + text)
    if code not in (0, 1) or not bericht.exists():
        print("ABBRUCH: BDEW_Reader hat keine Zwischendaten geschrieben.")
        return 2
    STAND.write_text(json.dumps(stand, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
