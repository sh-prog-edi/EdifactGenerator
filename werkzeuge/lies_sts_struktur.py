#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_sts_struktur.py — liest den Aufbau des STS-Segments aus den MIG-DOCX.

Hintergrund: Das STS-Segment ist im BDEW-MIG so aufgebaut

    STS + C601 + C555 + C556 [+ C556 [+ C556 …]]
          9015    4405    9013:1131:3055:9012

Die Gruppe C556 („Statusanlaß") wiederholt sich. In UTILMD Strom trägt das
Segment „Transaktionsgrund / Ergänzung / Transaktionsgrund befristete Anmeldung"
drei Wiederholungen mit jeweils dem Datenelement 9013:

    1. Wiederholung: Transaktionsgrund                 (E01, E03, ZX6 …)
    2. Wiederholung: Transaktionsgrundergänzung        (ZW3, ZW4, ZW5 …)
    3. Wiederholung: Ergänzung für Lieferende bei befristeter Anmeldung (E01, E03)

    Beispiel des MIG:  STS+7++E01+ZW4+E03'

Weil alle drei dasselbe Datenelement 9013 führen, wirft die AHB-Auswertung sie in
einen Topf. Diese Datei stellt die Reihenfolge wieder her: Sie liefert je Segment
die C556-Wiederholungen mit ihren zulässigen Codes, sodass Formular, Generator und
Validator jedem Code seine Position zuweisen können.

Aufruf:  python3 werkzeuge/lies_sts_struktur.py [--ziel <js>]
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import docx

sys.path.insert(0, str(Path(__file__).resolve().parent))
from spiegel import STAENDE, juengste_fassung, tabellenfassung_gilt  # noqa: E402
from zwischendaten import mig_datei  # noqa: E402
import jsdaten  # noqa: E402  (gemeinsames Lesen/Schreiben der Daten-Dateien)

SPIEGEL = Path("eem/edi_energy_de")
ZIEL = Path("edigen/EdifactGenerator/_engine/daten/sts-struktur.js")

# Formatstand -> Nachricht -> Namensmuster der MIG im Spiegel
NACHRICHTEN = {
    "UTILMD_STROM": "MIG_UTILMD_S*.docx",
    "UTILMD_GAS": "MIG_UTILMD_G*.docx",
    "UTILTS": "MIG_UTILTS_*.docx",
    "IFTSTA": "MIG_IFTSTA_*.docx",
    "INSRPT": "MIG_INSRPT_*.docx",
    "MSCONS": "MIG_MSCONS_*.docx",
    "ORDRSP": "MIG_ORDRSP_*.docx",
    "COMDIS": "MIG_COMDIS_*.docx",
}

SEGKOPF_RE = re.compile(r"^\d{4}\s+\d{5}$")
CODE_RE = re.compile(r"^\t?([A-Z0-9][A-Z0-9_]{0,6})\t(.*)$")
KOPFZEILEN = {"Standard", "Bez", "Name", "St", "Format", "Bemerkung:", "Beispiel:"}
KOMPOSITA = {"C601", "C555", "C556"}
DATENELEMENTE = {"9015", "4405", "9013", "9012", "1131", "3055", "4404", "4295"}


def waehle_docx(ordner: Path, muster: str) -> Path | None:
    """Jüngste Fassung (höchste fileId) — gemeinsame Regel aus werkzeuge/spiegel.py.

    Früher: jüngstes Stand-Datum. Das wählte bei Fehlerkorrekturen, die vor
    Gültigkeitsbeginn erscheinen, die ältere Originalfassung (z. B. UTILTS 1.1e).
    """
    return juengste_fassung(ordner.name, muster)


def zeilen(dok: docx.Document) -> list[list[str]]:
    """Alle Tabellenzeilen als Liste von Zellen (waagerecht verbundene Zellen entdoppelt)."""
    out: list[list[str]] = []
    for tab in dok.tables:
        for reihe in tab.rows:
            zellen, gesehen = [], set()
            for zelle in reihe.cells:
                if id(zelle._tc) in gesehen:
                    continue
                gesehen.add(id(zelle._tc))
                zellen.append(zelle.text)
            out.append(zellen)
    return out


def codes_aus(text: str) -> dict[str, str]:
    """Codes einer MIG-Beschreibungszelle: Zeilen der Form ``\\t<CODE>\\t<Bedeutung>``."""
    treffer: dict[str, str] = {}
    for zeile in text.split("\n"):
        m = CODE_RE.match(zeile)
        if not m:
            continue
        code, bedeutung = m.group(1), " ".join(m.group(2).split())
        if code in treffer:
            continue
        treffer[code] = bedeutung
    return treffer


def kopf_aus(text: str) -> str:
    """Erste Zeile der Beschreibungszelle (der sprechende Name des Datenelements)."""
    for zeile in text.split("\n"):
        z = zeile.strip()
        if z and not CODE_RE.match(zeile):
            return z
        if z:
            break
    return ""


def lies(pfad: Path) -> list[dict]:
    reihen = zeilen(docx.Document(str(pfad)))
    segmente: list[dict] = []
    i = 0
    while i < len(reihen):
        z = reihen[i]
        if len(z) >= 2 and z[1].strip() == "STS" and SEGKOPF_RE.match(z[0].strip()):
            segment = {
                "id": z[0].split()[-1],
                "section": " ".join(z[3].split()) if len(z) > 3 else "",
                "komposita": [],
                "beispiel": "",
            }
            aktuell: dict | None = None
            letztes: dict | None = None
            j = i + 1
            while j < len(reihen):
                z2 = reihen[j]
                erste = z2[0].strip() if z2 else ""
                if SEGKOPF_RE.match(erste) and len(z2) >= 2 and z2[1].strip():
                    break
                text = z2[-1] if z2 else ""
                if erste in KOMPOSITA:
                    aktuell = {"komposit": erste, "st": z2[4].strip() if len(z2) > 4 else "", "des": []}
                    segment["komposita"].append(aktuell)
                    letztes = None
                elif erste in DATENELEMENTE:
                    if aktuell is None:                       # 4405 steht bei manchen MIG ohne C555
                        aktuell = {"komposit": "", "st": "", "des": []}
                        segment["komposita"].append(aktuell)
                    letztes = {
                        "de": erste,
                        "st": z2[4].strip() if len(z2) > 4 else "",
                        "fmt": z2[5].strip() if len(z2) > 5 else "",
                        "name": kopf_aus(text),
                        "codes": codes_aus(text),
                    }
                    aktuell["des"].append(letztes)
                elif letztes is not None and erste == "" and text and text.split("\n")[0].strip() not in KOPFZEILEN:
                    # Fortsetzung derselben Zelle nach einer eingeschobenen Kopfzeile
                    for code, bedeutung in codes_aus(text).items():
                        letztes["codes"].setdefault(code, bedeutung)
                for zelle in z2:
                    if zelle.strip().startswith("STS+") and not segment["beispiel"]:
                        segment["beispiel"] = " ".join(zelle.split())[:200]
                j += 1
            if segment["komposita"]:
                segmente.append(segment)
            i = j
            continue
        i += 1
    return segmente


def aus_zwischendaten(fv: str, nachricht: str) -> dict | None:
    """STS-Aufbau aus den MIG-Zwischendaten (zwischendaten.mig_datei), wenn
    vorhanden — dieselbe Ausgabe wie der DOCX-Leser."""
    datei = mig_datei(fv, nachricht)
    if not datei.exists():
        return None
    mig = json.loads(datei.read_text(encoding="utf-8"))
    segmente = []
    for seg in mig.get("segmente", []):
        if seg.get("tag") != "STS":
            continue
        komposita = []
        for e in seg.get("elemente", []):
            ks = e.get("komponenten") if e.get("art") == "C" else [e]
            komposita.append({
                "komposit": e["id"] if e.get("art") == "C" else "",
                "st": e.get("status", "") if e.get("art") == "C" else "",
                "des": [{"de": k["id"], "st": k.get("status", ""),
                         "fmt": k.get("format", "") if k.get("status") != "N" else "",
                         "name": "Nicht benutzt" if k.get("status") == "N" else k.get("name", ""),
                         "codes": {c[0]: c[1] for c in k.get("codes") or []}} for k in ks or []],
            })
        segmente.append({"id": seg.get("nummer", ""), "section": seg.get("name", ""),
                         "komposita": komposita, "beispiel": (seg.get("beispiel") or "")[:200]})
    return {"quelle": mig.get("quelle", nachricht), "segmente": segmente} if segmente else None


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--ziel", default=str(ZIEL))
    args = p.parse_args()

    ergebnis: dict[str, dict] = {}
    bisher = jsdaten.lies_daten(Path(args.ziel), name="stsStruktur")
    for stand, fv in STAENDE.items():
        ordner = SPIEGEL / fv
        ergebnis[stand] = {}
        for nachricht, muster in NACHRICHTEN.items():
            zwischen = aus_zwischendaten(fv, nachricht)
            if zwischen:
                ergebnis[stand][nachricht] = zwischen
                print(f"{stand} {nachricht}: {len(zwischen['segmente'])} STS-Segmente (Zwischendaten)")
                continue
            datei = waehle_docx(ordner, muster)
            if not datei:
                # Die MIG gilt formatstandübergreifend: Fassung eines anderen Stands nehmen
                datei = next((d for d in (waehle_docx(SPIEGEL / anderer, muster)
                                          for anderer in sorted(STAENDE.values()) if anderer != fv) if d), None)
            if not datei:
                print(f"{stand} {nachricht}: keine MIG im Spiegel")
                continue
            alt = bisher.get(stand, {}).get(nachricht)
            if alt and not tabellenfassung_gilt(datei.name, alt.get("quelle")):
                ergebnis[stand][nachricht] = alt
                print(f"{stand} {nachricht}: beibehalten ({alt.get('quelle')}; {datei.name} nicht jünger)")
                continue
            segmente = lies(datei)
            if not segmente:
                continue
            ergebnis[stand][nachricht] = {"quelle": datei.name, "segmente": segmente}
            mehrfach = [s for s in segmente
                        if sum(1 for k in s["komposita"] for d in k["des"] if d["de"] == "9013") > 1]
            print(f"{stand} {nachricht}: {len(segmente)} STS-Segmente, "
                  f"{len(mehrfach)} mit mehreren 9013-Positionen  ({datei.name})")
            for s in mehrfach:
                pos = [d["name"][:40] for k in s["komposita"] for d in k["des"] if d["de"] == "9013"]
                print(f"     {s['id']}: {' | '.join(pos)}")

    ziel = Path(args.ziel)
    # Zwischenstand als JSON: davon lebt werkzeuge/teile_sts_positionen.py
    roh = Path("ahbdaten/sts_struktur.json")
    roh.parent.mkdir(parents=True, exist_ok=True)
    roh.write_text(json.dumps(ergebnis, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    ziel.write_text(
        "// sts-struktur.js - Aufbau des STS-Segments je Nachricht und Formatstand.\n"
        "// Maschinell gelesen mit werkzeuge/lies_sts_struktur.py aus den BDEW-MIG.\n"
        "// Je Segment die Reihenfolge der Komposita (C601/C555/C556) mit ihren\n"
        "// Datenelementen und zulaessigen Codes. Entscheidend fuer UTILMD Strom:\n"
        "// C556 wiederholt sich (Transaktionsgrund / Ergaenzung / befristetes Lieferende),\n"
        "// alle drei mit DE 9013 - Beispiel des MIG: STS+7++E01+ZW4+E03'\n"
        + jsdaten.block("stsStruktur", ergebnis, tiefe=2) + "\n"
        "if (typeof module !== 'undefined') module.exports = stsStruktur;\n",
        encoding="utf-8", newline="\n",
    )
    print(f"-> {ziel} ({ziel.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
