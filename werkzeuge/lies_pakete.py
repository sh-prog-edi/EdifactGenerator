#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lies_pakete.py — übernimmt die Paketdefinitionen [nP] aus der Pakettabelle des AHB.

Die AHB-Ausdrücke verweisen auf Pakete („[4P0..1]": Paket 4, null- bis einmal). Was ein
Paket voraussetzt, steht in der Tabelle „Paket | Paketvoraussetzung(en) | Bedingungen"
vor den Anwendungsfällen. Bisher kannte das Projekt nur die Wiederholungsangabe; die
Bedingungs-Hilfe verwies auf das Dokument. Dieses Werkzeug liest die Tabelle der
jüngsten AHB-Fassung je Nachrichtentyp und Formatstand und schreibt sie als eigenen,
maschinell gepflegten Block in die `_bedingungen.js` des Ordners:

    var _ahbPakete = { "4": { "voraussetzung": "[92]", "text": "[92] Wenn SG10 QTY …" } };   // → window.EdiPakete

Aufruf (Arbeitsordner mit `eem/edi_energy_de/<FV>/` über EDIGEN_ARBEITSORDNER):
    python3 werkzeuge/lies_pakete.py
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import docx

sys.path.insert(0, str(Path(__file__).resolve().parent))
from spiegel import ARBEITSORDNER, file_id, REPO, STAENDE# noqa: E402

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
ANFANG = "// --- Paketdefinitionen aus der AHB-Pakettabelle (maschinell, nicht von Hand pflegen) ---"
ENDE = "// --- Ende Paketdefinitionen ---"
RE_PAKET = re.compile(r"^\[(\d+)P\]$")
RE_BED = re.compile(r"(?=\[\d+\]\s)")


def nachrichtentyp(ordner: Path) -> str:
    """'UTILMD_S' / 'UTILMD_G' / 'MSCONS' … aus dem Ordnerpfad …/<TYP>[/<Sparte>]/pruef-ids."""
    teile = ordner.parts
    if teile[-3] == "UTILMD":
        return "UTILMD_" + {"Strom": "S", "Gas": "G"}[teile[-2]]
    return teile[-2]


def juengstes_ahb(fv: str, typ: str) -> Path | None:
    ordner = ARBEITSORDNER / "eem" / "edi_energy_de" / fv
    muster = f"AHB_{typ}*.docx" if "_" in typ else f"AHB_{typ}_*.docx"
    kandidaten = sorted(ordner.glob(muster))
    return max(kandidaten, key=lambda p: (file_id(p), p.name)) if kandidaten else None


def zelle(tc) -> str:
    return "\n".join("".join(t.text or "" for t in p.iter(W + "t")) for p in tc.iter(W + "p")).strip()


def pakete_aus_docx(pfad: Path) -> dict[str, dict]:
    pakete: dict[str, dict] = {}
    for t in docx.Document(str(pfad)).tables:
        trs = t._tbl.findall(W + "tr")  # noqa: SLF001
        if not trs:
            continue
        kopf = [zelle(tc) for tc in trs[0].findall(W + "tc")]
        if not kopf or kopf[0] != "Paket":
            continue
        for tr in trs[1:]:
            zellen = [zelle(tc) for tc in tr.findall(W + "tc")]
            if len(zellen) < 3:
                continue
            m = RE_PAKET.match(zellen[0])
            if not m:
                continue
            voraussetzung = " ".join(zellen[1].split())
            # Die Bedingungsspalte reiht die Texte der Voraussetzungen ohne Trenner
            # aneinander („[301] Wenn … vorhanden[315] Wenn …"); getrennt wird an „[nn] ".
            text = " ".join(zellen[2].split())
            text = "\n".join(s.strip() for s in RE_BED.split(text) if s.strip())
            pakete[m.group(1)] = {
                "voraussetzung": "" if voraussetzung in ("--", "-", "") else voraussetzung,
                "text": text,
            }
    return pakete


def schreibe(datei: Path, pakete: dict[str, dict], quelle: str) -> bool:
    inhalt = datei.read_text(encoding="utf-8")
    i, j = inhalt.find(ANFANG), inhalt.find(ENDE)
    basis = (inhalt[:i].rstrip() + "\n" + inhalt[j + len(ENDE):].lstrip()) if i >= 0 and j > i else inhalt
    basis = basis.rstrip() + "\n"
    # In jeder Datei und als reine Daten auf oberster Ebene, auch ohne Pakete: Der Strukturwächter
    # der Formatwache lässt nur Wertänderungen in Daten zu.
    daten = json.dumps(dict(sorted(pakete.items(), key=lambda kv: int(kv[0]))), ensure_ascii=False, indent=2)
    basis += "\n".join([
        "", ANFANG,
        f"// Quelle: Pakettabelle im {quelle}. Je Paket die Voraussetzung (Ausdruck)",
        "// und die Texte der darin verwendeten Bedingungen.",
        f"var _ahbPakete = {daten};",
        "if (typeof window !== 'undefined') window.EdiPakete = Object.assign(window.EdiPakete || {}, _ahbPakete);",
        ENDE, "",
    ])
    if basis == inhalt:
        return False
    datei.write_text(basis, encoding="utf-8", newline="\n")
    return True


def quellname(pfad: Path) -> str:
    teile = pfad.stem.split("_")
    return f"AHB {teile[1]} {teile[2]}" if len(teile) > 2 else pfad.stem


def main() -> int:
    for stand, fv in STAENDE.items():
        for ordner in sorted((REPO / stand).rglob("pruef-ids")):
            datei = ordner / "_bedingungen.js"
            if not datei.exists() or "Servicenachrichten" in ordner.parts:
                continue
            ahb = juengstes_ahb(fv, nachrichtentyp(ordner))
            if ahb is None:
                print(f"{ordner.relative_to(REPO)}: kein AHB gefunden")
                continue
            pakete = pakete_aus_docx(ahb)
            neu = schreibe(datei, pakete, quellname(ahb))
            print(f"{str(ordner.relative_to(REPO)):48s} {len(pakete):3d} Pakete{'  (geschrieben)' if neu else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
