#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
extrahiere_alle.py — erzeugt für beide Formatstände eine einheitliche AHB-Datenbasis.

Für jede AHB-DOCX wird das Tabellenlayout bestimmt (klassisch tabulatorgetrennt oder
verschachtelte Tabellen) und der passende Leser angewendet. Ergebnis je Prüf-ID:

    ahbdaten/<FV>/<Gruppierung>/<Nachricht>/ahb/<PID>.json   { "meta": {...}, "lines": [...] }

Es werden ausschließlich die konsolidierten Lesefassungen (`_ooox_`) verwendet; nur
wenn für einen Nachrichtentyp keine Lesefassung vorliegt, wird auf die
Änderungsfassung (`_xoxx_` / `_oxox_`) zurückgegriffen.
"""

from __future__ import annotations

import json
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import docx  # noqa: E402

import nested_ahb_reader as NESTED  # noqa: E402
import tabs_ahb_reader as TABS  # noqa: E402
import zwischendaten  # noqa: E402
from spiegel import STAENDE  # noqa: E402

W = TABS.W


def layout_bestimmen(pfad: Path) -> str:
    """'nested', 'tabs' oder 'unbekannt' — anhand der Kopfzeilen der Tabellen."""
    try:
        d = docx.Document(str(pfad))
    except Exception as fehler:  # beschädigte/unlesbare DOCX: Layout unbekannt, Lauf geht weiter
        print(f"  {pfad.name}: nicht lesbar ({type(fehler).__name__}: {fehler})", file=sys.stderr)
        return "unbekannt"
    nested = tabs = 0
    for t in d.tables:
        trs = t._tbl.findall(W + "tr")  # noqa: SLF001
        if not trs:
            continue
        tcs = trs[0].findall(W + "tc")
        if len(tcs) < 2:
            continue
        if NESTED.read_head(trs[0]) is not None:
            nested += 1
            continue
        text = "".join(n.text or "" for n in tcs[-1].iter(W + "t"))
        if "Prüfidentifikator" in text:
            tabs += 1
    if nested and nested >= tabs:
        return "nested"
    if tabs:
        return "tabs"
    return "unbekannt"


def typ_und_version(name: str) -> tuple[str, str]:
    """('UTILMD_S', '2.1') aus dem Dateinamen."""
    m = re.match(r"AHB_([A-Z]+)_?([A-Z]?[\d.]+[a-z]?)_", name)
    if not m:
        return name, ""
    return m.group(1), m.group(2)


def waehle_dateien(ordner: Path) -> list[Path]:
    """Je Nachrichtentyp und Version die jüngste Fassung: höchste fileId (spiegel.py).

    Bis 05.12.2026 entschied das Stand-Datum im Dateinamen. Das übersah
    Fehlerkorrekturen, die vor Gültigkeitsbeginn erscheinen: Ihr Stand-Datum ist
    älter als das der Originalfassung, deren Stand der Scraper mit dem
    Gültigkeitsbeginn füllt (FV2604: MSCONS 3.1g Stand 02.03.2026, UTILMD G1.1,
    IFTSTA 2.0h, ORDRSP 1.1a, PARTIN 1.0f, APERAK 1.0; FV2610: REQOTE 1.2 Stand
    29.06.2026). Die Plattform vergibt fileIds fortlaufend — die zuletzt
    veröffentlichte Fassung hat die höchste.
    """
    from spiegel import file_id
    kandidaten: dict[str, list[Path]] = defaultdict(list)
    for pfad in sorted(ordner.glob("AHB_*.docx")):
        typ, version = typ_und_version(pfad.name)
        kandidaten[f"{typ}_{version}"].append(pfad)
    return [max(pfade, key=lambda p: (file_id(p), p.name)) for _, pfade in sorted(kandidaten.items())]


def _lies_dokument(pfad_text: str) -> tuple[str, dict]:
    """Layout bestimmen und ein AHB-Dokument lesen (läuft in einem eigenen Prozess)."""
    pfad = Path(pfad_text)
    layout = layout_bestimmen(pfad)
    if layout == "nested":
        return layout, NESTED.read_document(pfad)
    if layout == "tabs":
        return layout, TABS.read_document(pfad)
    return layout, {}


def _leser():
    """Jedes Dokument in einem frischen Prozess lesen.

    python-docx gibt den Speicher großer AHB (UTILMD Strom ≈ 2,4 GB je Dokument) im
    selben Prozess nicht zuverlässig frei; nacheinander gelesen stieg der Bedarf auf
    über 6 GB (Abbruch auf Rechnern mit 8 GB). Ein Prozess je Dokument hält die Spitze
    bei einem Dokument. Das Ergebnis ist unverändert.
    """
    from concurrent.futures import ProcessPoolExecutor
    return ProcessPoolExecutor(max_workers=1, max_tasks_per_child=1)


def extrahiere(ordner: Path, fv: str) -> dict:
    bericht: dict = {"dateien": [], "pruefids": 0}
    gesammelt: dict[str, dict] = {}

    leser = _leser()
    for pfad in waehle_dateien(ordner):
        try:
            layout, daten = leser.submit(_lies_dokument, str(pfad)).result()
        except Exception as fehler:  # pragma: no cover
            bericht["dateien"].append({"datei": pfad.name, "layout": "?", "fehler": str(fehler)})
            leser.shutdown(cancel_futures=True)
            leser = _leser()
            continue

        for pruefi, inhalt in daten.items():
            inhalt["meta"]["quelle"] = pfad.name
            inhalt["meta"]["layout"] = layout
            if pruefi not in gesammelt or len(inhalt["lines"]) > len(gesammelt[pruefi]["lines"]):
                gesammelt[pruefi] = inhalt

        bericht["dateien"].append({"datei": pfad.name, "layout": layout, "pruefids": len(daten)})
        print(f"   {pfad.name[:52]:54s} {layout:8s} {len(daten):4d} Prüf-IDs", flush=True)

    # Zweite Runde: Prüf-IDs, die in der jeweils jüngsten Fassung fehlen, aus den
    # übrigen Fassungen desselben Formatstands nachtragen (z. B. Anwendungsfälle, die
    # nur in der Änderungsfassung geführt werden).
    gewaehlt = {p.name for p in waehle_dateien(ordner)}
    for pfad in sorted(ordner.glob("AHB_*.docx")):
        if pfad.name in gewaehlt:
            continue
        try:
            layout, daten = leser.submit(_lies_dokument, str(pfad)).result()
        except Exception as fehler:  # Leserprozess abgestürzt: neu starten, Datei überspringen
            print(f"  {pfad.name}: übersprungen ({type(fehler).__name__}: {fehler})", file=sys.stderr)
            leser.shutdown(cancel_futures=True)
            leser = _leser()
            continue
        ergaenzt = 0
        for pruefi, inhalt in daten.items():
            if pruefi in gesammelt:
                continue
            inhalt["meta"]["quelle"] = pfad.name
            inhalt["meta"]["layout"] = layout
            inhalt["meta"]["ergaenzt"] = True
            gesammelt[pruefi] = inhalt
            ergaenzt += 1
        if ergaenzt:
            bericht["dateien"].append({"datei": pfad.name, "layout": layout, "ergaenzt": ergaenzt})
            print(f"   + {pfad.name[:52]:52s} {layout:8s} {ergaenzt:4d} ergänzt", flush=True)

    leser.shutdown()
    behalten = 0
    for pruefi, inhalt in gesammelt.items():
        datei = zwischendaten.pruefi_datei(fv, pruefi) or zwischendaten.neue_pruefi_datei(fv, inhalt["meta"]["quelle"], pruefi)
        if hat_vorrang(datei):
            behalten += 1
            continue
        datei.parent.mkdir(parents=True, exist_ok=True)
        datei.write_text(json.dumps(inhalt, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    if behalten:
        print(f"    {behalten} Prüf-IDs aus vorrangigen Zwischendaten beibehalten")

    bericht["pruefids"] = len(gesammelt)
    bericht["vorrang"] = behalten
    return bericht


def hat_vorrang(datei: Path) -> bool:
    """Zwischendaten mit meta.vorrang stammen aus einer strukturierten Fassung des
    Dokuments (mit Segmentaufbau und Stellen); der DOCX-Leser überschreibt sie nicht,
    er ergänzt nur, was dort fehlt."""
    if not datei.exists():
        return False
    try:
        return bool(json.loads(datei.read_text(encoding="utf-8")).get("meta", {}).get("vorrang"))
    except (OSError, ValueError):
        return False


if __name__ == "__main__":
    basis = Path("eem/edi_energy_de")
    gesamt = {}
    for fv in STAENDE.values():
        print(f"### {fv}")
        gesamt[fv] = extrahiere(basis / fv, fv)
        print(f"    -> {gesamt[fv]['pruefids']} Prüf-IDs\n")
    Path("ahbdaten/extraktionsbericht.json").write_text(json.dumps(gesamt, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
